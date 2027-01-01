// 動作軌跡：手把約 15 毫秒才來一份資料，跟螢幕更新對不上。這裡把每筆取樣的時間排好，畫面要哪個時間點就給哪個
// 有資料的時間用補間；比最新資料還晚的，照目前的轉速往前推一點點
(function (root) {
  'use strict';
  const CAP = 128, F = 7, DEG = 180 / Math.PI; // 每筆：時間（毫秒）、方向 x y z、前端角速度、方向盤、累計轉動
  const MAX = 45, GONE = 100; // 最多往前推幾毫秒；資料停多久就不推了
  class Track {
    constructor() { this.b = new Float64Array(CAP * F); this.n = 0; this.t = 0; this.off = null; this.read = 0; this.turned = 0; this.arrived = 0; }
    // 每筆取樣呼叫一次（在 motion.sample 之後）
    push(m, dt) {
      if (!m.up || !m.fwd) return; const o = (this.n % CAP) * F, b = this.b, u = m.up, f = m.fwd; this.t += dt * 1000; this.turned += m.speed * dt;
      b[o] = this.t; b[o + 1] = f[1] * u[2] - f[2] * u[1]; b[o + 2] = u[0]; b[o + 3] = f[0]; b[o + 4] = m.speed; b[o + 5] = m.steer; b[o + 6] = this.turned; this.n++;
    }
    // 每份報告到達時呼叫。藍牙只會晚到不會早到，所以取最早的那條線當真正的時間，忽快忽慢就被抹平了
    arrive(now) { const d = now - this.t; this.arrived = now; if (this.off === null || d < this.off || d - this.off > 150) this.off = d; else this.off += (d - this.off) * 0.02; }
    _o(i) { return (((i % CAP) + CAP) % CAP) * F; }
    get age() { return this.off === null ? 0 : performance.now() - this.t - this.off; } // 最新一筆資料是幾毫秒前的動作
    // 上次拿過之後的新取樣，由舊到新。判定用這個，揮再快也不會跳過中間
    take() {
      const out = [], b = this.b; for (let i = Math.max(this.read, this.n - CAP + 1); i < this.n; i++) { const o = this._o(i); out.push({ t: b[o] + (this.off || 0), d: { x: b[o + 1], y: b[o + 2], z: b[o + 3] }, speed: b[o + 4], steer: b[o + 5] }); } this.read = this.n; return out;
    }
    // now：畫面時間（performance.now()）；lead：再往前預測幾毫秒。還沒有資料回傳 null
    at(now, lead = 0) {
      if (!this.n) return null; const b = this.b, l = this._o(this.n - 1), T = now + lead - (this.off ?? now - this.t), over = T - b[l];
      if (over <= 0) { // 補間
        let i = this.n - 1; const low = Math.max(0, this.n - CAP + 1); while (i > low && b[this._o(i - 1)] > T) i--; if (i === low) return this._out(this._o(i), 0, 0, 0, b[this._o(i) + 5]);
        const p = this._o(i - 1), q = this._o(i), k = Math.max(0, Math.min(1, (T - b[p]) / (b[q] - b[p] || 1))), v = [1, 2, 3].map((c) => b[p + c] + (b[q + c] - b[p + c]) * k), r = Math.hypot(...v) || 1; return { d: { x: v[0] / r, y: v[1] / r, z: v[2] / r }, speed: b[p + 4] + (b[q + 4] - b[p + 4]) * k, steer: b[p + 5] + (b[q + 5] - b[p + 5]) * k, ahead: 0 };
      }
      if (this.n < 6) return this._out(l, 0, 0, 0, b[l + 5]);
      const m = this._o(this.n - 3), e = this._o(this.n - 5), h = Math.min(over, MAX) * (over > GONE ? Math.max(0, 1 - (over - GONE) / 60) : 1), t1 = b[l] - b[m] || 1, t0 = b[m] - b[e] || 1;
      const ax = b[m + 2] * b[l + 3] - b[m + 3] * b[l + 2], ay = b[m + 3] * b[l + 1] - b[m + 1] * b[l + 3], az = b[m + 1] * b[l + 2] - b[m + 2] * b[l + 1], s = Math.hypot(ax, ay, az), w = Math.asin(Math.min(1, s)) / t1, w0 = Math.asin(Math.min(1, Math.hypot(b[e + 2] * b[m + 3] - b[e + 3] * b[m + 2], b[e + 3] * b[m + 1] - b[e + 1] * b[m + 3], b[e + 1] * b[m + 2] - b[e + 2] * b[m + 1]))) / t0;
      const slow = Math.min(0, (w - w0) / ((t1 + t0) / 2)), g = slow < 0 ? Math.min(h, -w / slow) : h, turn = Math.max(0, w * g + slow * g * g / 2), ds = (b[l + 5] - b[m + 5]) / t1; // 正在減速就照減速推，才不會衝過頭
      return this._out(l, s > 1e-6 ? turn : 0, ax / (s || 1), [ay / (s || 1), az / (s || 1)], Math.max(-1, Math.min(1, b[l + 5] + ds * h * 0.7)), h);
    }
    _out(o, a, x, yz, steer, ahead = 0) { // 把方向繞 (x, y, z) 轉 a 弧度
      const b = this.b, dx = b[o + 1], dy = b[o + 2], dz = b[o + 3]; if (!a) return { d: { x: dx, y: dy, z: dz }, speed: b[o + 4], steer, ahead }; const [y, z] = yz, c = Math.cos(a), s = Math.sin(a);
      return { d: { x: dx * c + (y * dz - z * dy) * s, y: dy * c + (z * dx - x * dz) * s, z: dz * c + (x * dy - y * dx) * s }, speed: b[o + 4], steer, ahead };
    }
  }
  const between = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z))) * DEG; // 兩個方向差幾度
  const api = { Track, between };
  if (typeof module !== 'undefined') module.exports = api; else root.TrackLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
