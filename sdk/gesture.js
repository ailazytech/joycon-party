// 自錄動作：把一次動作切成一段、轉成跟身體對齊的特徵，再跟錄過的範本比對（DTW）。姿勢（平舉、舉高）另外比角度。
(function (root) {
  'use strict';
  const { vec } = typeof require !== 'undefined' ? require('./motion.js') : root.MotionLib;
  const { translator } = typeof require !== 'undefined' ? require('./i18n.js') : root.I18nLib;
  const { dot, len, add, norm } = vec, DEG = 180 / Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const N = 24, C = 9, BAND = 5; // 每段縮成 24 格 × 9 個數：角速度（上、左、前）、加速度（上、左、前）、重力在手把上的方向
  const CUT = { start: 1, end: 0.5, calm: 0.15, min: 0.12, max: 2, pre: 24 }, MAX = 1024; // MAX：一段最多幾筆
  const r3 = (v) => Math.round(v * 1000) / 1000;

  // 一筆一筆餵感測值，切出「從一動到停」的片段
  class Cutter {
    constructor(onSegment) { this.onSegment = onSegment || (() => {}); this.pre = new Float64Array(CUT.pre * C); this.buf = new Float64Array(MAX * C); this.reset(); this.t = 0; }
    get rows() { return this.on; } // 正在記錄一段動作
    // up、fwd：手把座標裡的單位向量。傳進來的陣列都只讀不存
    sample(acc, gyro, up, fwd, dt = 0.005) {
      this.t += dt;
      let lx = up[1] * fwd[2] - up[2] * fwd[1], ly = up[2] * fwd[0] - up[0] * fwd[2], lz = up[0] * fwd[1] - up[1] * fwd[0], n = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1; lx /= n; ly /= n; lz /= n; // 左
      let fx = ly * up[2] - lz * up[1], fy = lz * up[0] - lx * up[2], fz = lx * up[1] - ly * up[0]; n = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1; fx /= n; fy /= n; fz /= n; // 前
      const x = acc[0] - up[0], y = acc[1] - up[1], z = acc[2] - up[2], g0 = gyro[0], g1 = gyro[1], g2 = gyro[2], speed = len(gyro), a = Math.sqrt(x * x + y * y + z * z);
      this.e += ((speed / 250 + a / 0.6) - this.e) * 0.2; this.calm = this.e < CUT.end ? this.calm + dt : 0; this.up = up;
      const b = this.on ? this.buf : this.pre, o = (this.on ? this.n : this.head) * C;
      b[o] = g0 * up[0] + g1 * up[1] + g2 * up[2]; b[o + 1] = g0 * lx + g1 * ly + g2 * lz; b[o + 2] = g0 * fx + g1 * fy + g2 * fz; b[o + 3] = x * up[0] + y * up[1] + z * up[2]; b[o + 4] = x * lx + y * ly + z * lz; b[o + 5] = x * fx + y * fy + z * fz; b[o + 6] = up[0]; b[o + 7] = up[1]; b[o + 8] = up[2];
      if (!this.on) {
        this.head = (this.head + 1) % CUT.pre; if (this.count < CUT.pre) this.count++; if (this.e <= CUT.start) return;
        for (let i = 0; i < this.count; i++) { const s = (this.head - this.count + i + CUT.pre) % CUT.pre * C; for (let c = 0; c < C; c++) this.buf[i * C + c] = this.pre[s + c]; } // 把動作開始前一小段接在前面
        this.on = true; this.n = this.count; this.count = this.head = 0; this.t0 = this.t; this.pw = this.pa = 0; this.sat = false;
      } else this.n++;
      if (speed > this.pw) this.pw = speed; if (a > this.pa) this.pa = a;
      for (let i = 0; i < 3; i++) if (Math.abs(acc[i]) > 7.7 || Math.abs(gyro[i]) > 1930) this.sat = true;
      const dur = this.t - this.t0;
      if (this.calm >= CUT.calm || dur >= CUT.max || this.n >= MAX) {
        this.on = false; const tail = Math.round(this.calm / dt) - 6; if (tail > 0) this.n -= tail;
        if (dur - this.calm >= CUT.min && this.n > 0) this.onSegment(segment(this.buf, this.n, dt, this.pw, this.pa, this.sat));
      }
    }
    reset() { this.on = false; this.n = this.count = this.head = 0; this.e = 0; this.calm = 0; }
  }

  // rows：n 列 × C 個數，攤平成一條
  function segment(rows, n, dt, speed, acc, sat) {
    const f = new Float32Array(N * C); let w = 0, a = 0, far = 0, x = 0, y = 0, z = 0;
    for (let i = 0, o = 0; i < n; i++, o += C) {
      w += rows[o] * rows[o] + rows[o + 1] * rows[o + 1] + rows[o + 2] * rows[o + 2]; a += rows[o + 3] * rows[o + 3] + rows[o + 4] * rows[o + 4] + rows[o + 5] * rows[o + 5];
      x += rows[o] * dt; y += rows[o + 1] * dt; z += rows[o + 2] * dt; far = Math.max(far, x * x + y * y + z * z); // 離起點最遠轉了幾度
    }
    w = Math.max(60, Math.sqrt(w / n)); a = Math.max(0.3, Math.sqrt(a / n));
    for (let i = 0; i < N; i++) { // 每格取平均，才不會漏掉尖峰
      const s = Math.floor(i * n / N), e = Math.max(s + 1, Math.floor((i + 1) * n / N)); for (let k = s; k < e; k++) for (let c = 0; c < C; c++) f[i * C + c] += rows[k * C + c] / (e - s) / (c < 3 ? w : c < 6 ? a : 1);
    }
    return { f, w, a, dur: n * dt, speed, acc, angle: Math.sqrt(far), sat: !!sat };
  }
  // 兩段動作差多少：0＝一樣，約 1 以上就是不同動作。limit：確定超過就提早放棄，回傳 Infinity
  const W = N + 1, D = new Float32Array(W * W);
  function distance(p, q, limit = Infinity) {
    const rest = 0.3 * Math.abs(Math.log(p.w / q.w)) + 0.15 * Math.abs(Math.log(p.a / q.a)) + 0.25 * Math.abs(Math.log(p.dur / q.dur)), A = p.f, B = q.f; if (rest >= limit) return Infinity;
    D.fill(1e9); D[0] = 0;
    for (let i = 1; i <= N; i++) {
      let low = 1e9; const to = Math.min(N, i + BAND), o = (i - 1) * C, a0 = A[o], a1 = A[o + 1], a2 = A[o + 2], a3 = A[o + 3], a4 = A[o + 4], a5 = A[o + 5], a6 = A[o + 6], a7 = A[o + 7], a8 = A[o + 8];
      for (let j = Math.max(1, i - BAND); j <= to; j++) {
        const k = (j - 1) * C, d0 = a0 - B[k], d1 = a1 - B[k + 1], d2 = a2 - B[k + 2], d3 = a3 - B[k + 3], d4 = a4 - B[k + 4], d5 = a5 - B[k + 5], d6 = a6 - B[k + 6], d7 = a7 - B[k + 7], d8 = a8 - B[k + 8], c = i * W + j;
        const v = D[c] = Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2 + (d3 * d3 + d4 * d4 + d5 * d5) * 0.5 + (d6 * d6 + d7 * d7 + d8 * d8) * 1.2) + Math.min(D[c - W], D[c - 1], D[c - W - 1]); if (v < low) low = v;
      }
      if (low / N * 0.7 + rest > limit + 1e-6) return Infinity; // 之後只會更大
    }
    return D[W * W - 1] / N * 0.7 + rest;
  }

  const pack = (s) => ({ f: Array.from(s.f, (v) => Math.round(v * 100)), w: r3(s.w), a: r3(s.a), dur: r3(s.dur), speed: r3(s.speed), acc: r3(s.acc), angle: r3(s.angle), sat: s.sat });
  const unpack = (s) => ({ ...s, f: Float32Array.from(s.f, (v) => v / 100) });

  // 一組動作範本。part：'hand'／'leg'，只跟同一種部位的動作比
  class GestureSet {
    constructor() { this.items = {}; this.dirty = true; }
    get names() { return Object.keys(this.items); }
    has(name) { return !!this.items[name]; }
    add(name, sample, { part = 'hand', kind = 'move', label } = {}) { const g = this.items[name] ||= { part, kind, label: label || name, list: [] }; g.list.push(sample); this.dirty = true; return g.list.length; }
    remove(name) { delete this.items[name]; this.dirty = true; }
    same(part, kind) { return Object.entries(this.items).filter(([, g]) => g.part === part && g.kind === kind && g.list.length); }
    // 每個動作可接受的誤差：看自己幾次之間差多少，再用「離別的動作多遠」收緊
    train() {
      for (const [name, g] of Object.entries(this.items)) {
        if (g.kind === 'pose') continue;
        const own = g.list.map((s, i) => Math.min(...g.list.filter((_, k) => k !== i).map((q) => distance(s, q)))), spread = own.length > 1 ? Math.max(...own) : 0.5;
        const far = Math.min(1e9, ...this.same(g.part, 'move').filter(([n]) => n !== name).flatMap(([, o]) => o.list.flatMap((q) => g.list.map((s) => distance(s, q)))));
        g.limit = clamp(Math.min(spread * 1.6 + 0.15, Math.max(far * 0.85, spread * 1.1)), 0.3, 1.4);
      }
      this._poses(); this.ready();
    }
    _poses() {
      for (const g of Object.values(this.items)) if (g.kind === 'pose') g.u = norm(g.list.reduce((s, v) => add(s, v, 1), [0, 0, 0]));
      for (const [name, g] of Object.entries(this.items)) if (g.kind === 'pose') { const near = Math.min(180, ...this.same(g.part, 'pose').filter(([n]) => n !== name).map(([, o]) => Math.acos(clamp(dot(g.u, o.u), -1, 1)) * DEG)); g.tol = clamp(near * 0.45, 8, 28); }
    }
    // 依部位和種類分好，比對時不用每次重新篩
    ready() { this.index = {}; for (const [name, g] of Object.entries(this.items)) if (g.list.length) (this.index[g.part + g.kind] ||= []).push([name, g]); this.dirty = false; }
    // 回傳 { name, score 0～1, distance } 或 null（不像任何一個）。skip：驗證時略過自己；loose：放寬倍率
    classify(seg, part = 'hand', skip, loose = 1) {
      if (this.dirty) this.train(); const all = [];
      for (const [name, g] of this.index[part + 'move'] || []) { let a = Infinity, b = Infinity, n = 0; for (const s of g.list) { if (s === skip) continue; n++; const d = distance(seg, s, b); if (d < a) { b = a; a = d; } else if (d < b) b = d; } if (n) all.push({ name, d: n > 1 ? a * 0.7 + b * 0.3 : a, limit: g.limit * loose }); } // 只需要最像的兩次
      all.sort((a, b) => a.d - b.d); const b = all[0]; if (!b || b.d > b.limit) return null;
      return { name: b.name, label: this.items[b.name].label, distance: b.d, score: clamp(1 - b.d / b.limit * 0.6, 0, 1), second: all[1] ? all[1].name : null };
    }
    pose(up, part = 'hand', loose = 1) {
      if (this.dirty) this.train(); const l = this.index[part + 'pose']; if (!l) return null; let best = null, low = 180;
      for (const p of l) { const a = Math.acos(clamp(dot(up, p[1].u), -1, 1)) * DEG; if (a < p[1].tol * loose && a < low) { best = p; low = a; } }
      return best && { name: best[0], label: best[1].label, angle: low };
    }
    // 輪流拿一次出來考自己：每個動作認得幾次、認錯成什麼
    evaluate() {
      const out = {}; if (this.dirty) this.train();
      for (const [name, g] of Object.entries(this.items)) { const r = out[name] = { label: g.label, total: g.list.length, hit: 0, miss: 0, wrong: {} }; for (const s of g.list) { const c = g.kind === 'pose' ? this.pose(s, g.part) : this.classify(s, g.part, s); if (!c) r.miss++; else if (c.name === name) r.hit++; else r.wrong[c.name] = (r.wrong[c.name] || 0) + 1; } }
      return out;
    }
    toJSON() { const o = {}; for (const [n, g] of Object.entries(this.items)) o[n] = { part: g.part, kind: g.kind, label: g.label, limit: g.limit, list: g.list.map((s) => (g.kind === 'pose' ? s.map(r3) : pack(s))) }; return o; }
    static from(json) { const g = new GestureSet(); for (const [n, x] of Object.entries(json || {})) g.items[n] = { part: x.part, kind: x.kind, label: x.label, limit: x.limit, list: x.list.map((s) => (x.kind === 'pose' ? s : unpack(s))) }; g.dirty = Object.values(g.items).some((x) => x.kind !== 'pose' && !(x.limit > 0)); if (!g.dirty) { g._poses(); g.ready(); } return g; } // 誤差值跟著存檔，載入時不用重算
  }

  // 錄一個動作 n 次。時間全靠感測資料推進，所以離線重播也能用。
  // 狀態：rest（回到起點）→ go（做動作）→ 自動收下 → … → done
  class Recorder {
    constructor({ kind = 'move', count = 5, seconds = 6, rest = 0.9, t = translator('zh-TW') } = {}) { Object.assign(this, { t, kind, count, seconds, rest, taken: [], state: 'rest', t: 0, best: null, note: '', on: () => {} }); }
    set(state) { this.state = state; this.t = 0; this.on(state, this); }
    segment(seg) { if (this.state !== 'go' || this.kind !== 'move') return; const v = (s) => s.speed / 500 + s.acc; if (!this.best || v(seg) > v(this.best)) this.best = seg; this.quiet = 0; }
    sample(cutter, dt = 0.005) {
      this.t += dt; const calm = cutter.calm;
      if (this.state === 'rest') { if (this.t > this.rest && calm > 0.35) { this.best = null; this.quiet = 0; this.moved = false; this.sum = [0, 0, 0]; this.set('go'); } return; }
      if (this.state !== 'go') return;
      if (this.kind === 'move') { if (this.best && !cutter.rows && (this.quiet += dt) > 0.3) { if (this.best.speed < 90 && this.best.acc < 0.35) { this.note = this.t('rec.small'); this.best = null; return this.set('rest'); } this.take(this.best); } }
      else if (this.kind === 'pose') { if (cutter.e > 0.8) this.moved = true; if (this.t > 1 && calm > 0.6) this.take([...cutter.up]); }
      else if (this.t >= this.seconds) this.take({ seconds: this.t });
    }
    take(v) { this.note = ''; this.taken.push(v); this.on('take', this, v); this.set(this.taken.length >= this.count ? 'done' : 'rest'); }
  }

  const api = { Cutter, GestureSet, Recorder, distance, segment };
  if (typeof module !== 'undefined') module.exports = api; else root.GestureLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
