// 飆車的規則：抓地力、路線、對手。只算數字，不碰畫面和聲音，node 也能跑（tests/ride.test.js）
(function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
  const rng = (seed) => { let a = (seed * 0x9e3779b1) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const EASE = 16; // 進出彎各用幾公尺轉過去

  // 路線：同一個種子永遠是同一條路，輸了可以背路線再來
  class Road {
    constructor(seed = 1) { this.seed = seed; this.r = rng(seed); this.q = rng(seed + 7777); this.bends = []; this.end = 110; this.next = 25; }
    // 彎道：直線和彎交替，越後面越急
    grow(z) { while (this.end < z) { const r = this.r, hard = clamp(this.end / 1400, 0, 1), k = (r() < .5 ? -1 : 1) * mix(.45 + .3 * r(), .7 + .3 * r(), hard), len = 45 + r() * 40; this.bends.push({ from: this.end, to: this.end + len, k }); this.end += len + 45 + r() * mix(70, 40, hard); } }
    // 這個位置的彎度，-1～1，正的往右彎
    at(z) { if (this.fixed != null) return this.fixed; this.grow(z + 90); for (let i = this.bends.length - 1; i >= 0; i--) { const b = this.bends[i]; if (z > b.from - EASE) return z < b.to + EASE ? b.k * step(b.from - EASE, b.from + EASE, z) * (1 - step(b.to - EASE, b.to + EASE, z)) : 0; } return 0; }
    // 急彎入口要立預告牌的地方
    signs(a, b) { this.grow(b + 90); return this.bends.filter((q) => Math.abs(q.k) > .6 && q.from > a && q.from < b).map((q) => ({ z: q.from, dir: Math.sign(q.k) })); }
    // 路上的東西：一路排到 z
    items(z) { const r = this.q, out = [], pick = (l) => l[Math.floor(r() * l.length)]; while (z > this.next) { const lane = pick([-.7, 0, .7]); if (r() < .5) { out.push({ z: this.next, x: lane, s: pick(['🚧', '🗑️', '🐕']), bad: true }); if (this.next > 550 && r() < .5) out.push({ z: this.next, x: lane > 0 ? -.7 : .7, s: '🚧', bad: true }); } else for (let i = 0; i < 3; i++) out.push({ z: this.next + i * 4, x: lane, s: pick(['🥤', '🍗', '🍜', '🍢']) }); this.next += 16 + r() * 8; } return out; }
  }

  // 彎道把人往外推多少（每秒，路寬一半為 1）
  const pull = (curve, v) => Math.abs(curve) * v / 45;
  // 輪胎離打滑多近，0～1。往前看 0.7 秒，所以會早一點抖：這是唯一的警告，讓人來得及放開扳機
  function strain(road, z, v, tuck) { let x = 0; for (const t of [0, .35, .7]) x = Math.max(x, pull(road.at(z + v * t), v)); return mix(.55 * step(.95, 1.5, x), step(.42, .72, x), tuck); }
  // 伏低時沒有空間壓車，超過 .5 之後會越滑越外面
  const carry = (curve, v, tuck) => { const p = pull(curve, v); return Math.sign(curve) * (p + tuck * Math.max(0, p - .5) * 5); };
  const top = (t, tuck) => (22 + t * .25) * (1 + .38 * tuck), turn = (tuck) => mix(2.3, 1.55, tuck);

  // 對手：照計畫騎，前段領先、後段變慢，最後三分之一讓人追得上。目標距離跟著玩家的最佳成績走
  const FIRST = 1760, PATIENCE = 3;
  const goalFor = (best, lost = 0) => (best ? clamp(best + mix(30, -12, step(1750, 2150, best)), 1500, 2350) : FIRST) - Math.min(8, Math.max(0, lost - PATIENCE)) * 15;
  class Rival {
    constructor(goal, T = 60, wait = false) { Object.assign(this, { goal, T, wait, given: 0, x: .35, v: 0, z: 9, lead: true }); }
    plan(t) { const u = clamp(t, 0, this.T), k = 22 * u + .125 * u * u, K = 22 * this.T + .125 * this.T * this.T; return 9 * (1 - step(0, 40, t)) + this.goal * k / K + 34 * step(3, 16, t) * (1 - step(.55 * this.T, .97 * this.T, t)); }
    step(dt, t, me, road, items) {
      if (this.wait && this.z - me.z > 60) this.given += Math.min(8, (this.z - me.z - 60) * .4) * dt; // 第一次玩：離太遠就等一下
      const z = this.plan(t) - this.given, was = this.z; this.z = Math.max(was, z); this.v = dt > 0 ? (this.z - was) / dt : this.v;
      let to = clamp(-road.at(this.z + 6) * .75, -.75, .75); if (Math.abs(to) < .15) to = .35; // 彎道被甩到外側：超他要走內側
      const bad = items.find((o) => o.bad && o.z > this.z && o.z < this.z + 22 && Math.abs(o.x - to) < .4); if (bad) { const free = [-.7, 0, .7].filter((l) => !items.some((o) => o.bad && Math.abs(o.z - bad.z) < 3 && Math.abs(o.x - l) < .4)); if (free.length) to = free.reduce((a, b) => (Math.abs(b - this.x) < Math.abs(a - this.x) ? b : a)); }
      if (Math.abs(this.z - me.z) < 5 && Math.abs(to - me.x) < .4) to = clamp(me.x + (this.x >= me.x ? .5 : -.5), -.95, .95);
      this.x += clamp(to - this.x, -1.3 * dt, 1.3 * dt); const gap = this.z - me.z; if (this.lead && gap < -1.6) { this.lead = false; return 'past'; } if (!this.lead && gap > 1.6) { this.lead = true; return 'lost'; } return '';
    }
  }
  const api = { Road, Rival, strain, carry, top, turn, goalFor, pull, FIRST };
  if (typeof module !== 'undefined') module.exports = api; else root.RideRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
