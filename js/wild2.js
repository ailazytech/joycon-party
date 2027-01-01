// 極限運動（水上、空中）：划槳、衝浪、飛鼠裝、高空跳傘。共用的流程在 wild.js
(function (root) {
  'use strict';
  const { text, rand, clamp, W, H, Wild, Down } = root.Kit, { G0, lerp, sm, wrap, box, GOLD, CYAN, MINT, RED, ceil5 } = root.Kit.WILD, S = root.Sound, HP = root.HapticsLib.HAPTICS, { PI, sin, cos, abs, min, max, sqrt, hypot, atan2, sign, exp, floor, round } = Math;

  // ── 划槳：十個浮力點撐著船，河水照坡度決定流速（曼寧公式），槳葉照水的阻力推船 ──
  const HULL = [-1.12, -.56, 0, .56, 1.12].flatMap((s, i) => [-1, 1].map((e) => [s, e * [.13, .27, .31, .27, .13][i], [.1, .03, 0, .03, .1][i]])), RHO = 1000;
  class Kayak extends Wild {
    constructor() { super('kayak', 100); this.b = null; }
    start() {
      const L = this.L, z = 16, t = L.tk(z); this.b = { x: t[0], y: L.wave(t[0], z, 0) + .1, z, vx: 0, vy: 0, vz: 2, yaw: this.road(z), pit: 0, rol: 0, wy: 0, wp: 0, wr: 0, wet: 0, over: 0 }; this.z0 = z; this.goal = min(L.end - 170, L.s.goal || 1e9, z + 330); this.paid = 0; this.strokes = []; this.hand = { L: -9, R: -9 }; this.last = { side: 0, t: -9 }; this.beat = 0; this.gates = this.lay(); this.stones = L.solids.filter((o) => o[3] === 1 && L.deep(o[0], o[1]) > -1); this.rapid = 0; this.calmT = 0; this.passed = 0;
    }
    road(z) { const a = this.L.tk(z - 3), b = this.L.tk(z + 3); return atan2(b[0] - a[0], 6); }
    lay() { const L = this.L, R = root.Terrain ? root.Terrain.rng((L.s.seed || 1) + 9) : Math.random, o = []; for (let z = 62; z < this.goal - 30; z += 34 + R() * 22) { const t = L.tk(z), e = (R() - .5) * 1.25 * max(1, t[2] - 3), a = this.road(z); o.push({ x: t[0] + cos(a) * e, z: z - sin(a) * e, a, w: 1.75, gold: R() < .25 }); } return o; }
    // 河水：坡度越陡越快，靠岸和石頭後面慢（會形成回流）。o 收流速 x、z
    flow_(x, z, o) {
      const L = this.L, a = L.tk(z - 3), b = L.tk(z + 5), g = max(.002, (a[1] - b[1]) / 8), d = clamp(L.deep(x, z), 0, 3), t = L.tk(z), e = min(1, abs(x - t[0]) / (t[2] + 1)); let U = min(6.4, 27 * sqrt(g)) * (d / 2.2) ** .5 * (1 - .75 * e ** 3), dir = atan2(b[0] - a[0], 8), side = 0;
      for (const q of this.stones) { const dz = z - q[1], dx = x - q[0]; if (dz < -3 || dz > q[2] * 5) continue; const r = q[2]; if (dz > 0) { const k = exp(-((dx / (r * .9)) ** 2)) * (1 - dz / (r * 5)); U *= 1 - 1.35 * k; } else { const k = exp(-((dx / (r * 1.4)) ** 2)) * (1 + dz / 3); side += sign(dx || 1) * k * U * .55; U *= 1 - .5 * k; } }
      o[0] = sin(dir) * U + side; o[1] = cos(dir) * U; return U;
    }
    act(e) {
      if (this.done) return; const p = e.power ?? .6, h = e.from && e.from.hand; if (this.b.over) { if (['swing', 'stroke', 'attack', 'jump', 'trigger'].includes(e.type)) this.righting(p); return; }
      if (h && this.dual && (e.type === 'stroke' && e.peak > 170 || e.type === 'hit')) this.stroke(h === 'L' ? -1 : 1, p); else if (!e.from && e.type === 'swing' && (e.dir === 'left' || e.dir === 'right')) this.stroke(e.dir === 'left' ? -1 : 1, .7); else if (e.type === 'attack') this.stroke(this.last.side > 0 ? -1 : 1, .8); else if (e.type === 'jump') this.burst();
    }
    // 一槳：左右輪流、節奏穩，船才直又快；連划同一邊就轉向
    stroke(side, p) {
      if (this.t - this.last.t < .15 || (side === this.last.side && this.t - this.last.t < .34)) return; const gap = this.t - this.last.t, alt = side !== this.last.side; this.beat = alt && gap > .28 && gap < 1.05 ? min(8, this.beat + 1) : 0; this.last = { side, t: this.t }; const k = .72 + .5 * p + this.beat * .03; this.strokes.push({ side, t: 0, T: .52, k }); if (this.strokes.length > 3) this.strokes.shift();
      S.noise(.12 + p * .14, 600 + p * 700, .14 + p * .5); S.hit(p * .6, 'water', side * .4); this.blow(p * .85, null, { dir: [side * -.5, .1], buzz: (q) => [[20 + 20 * q, 130, .2 + .7 * q, 280, .15 + .4 * q], [40 + 60 * q, 105, .1 + .5 * q, 200, .06 + .16 * q]], stop: 0 }); /* 槳吃水：先頂一下，再拖過去 */ if (this.beat && this.beat % 8 === 0) { this.beat = 0; this.gain(20, '節奏漂亮', 460, MINT, 34); } this.onStroke(side, p);
    }
    righting(p) { const b = this.b; b.roll_ = (b.roll_ || 0) + .4 + p * .7; S.splash(); if (b.roll_ >= 1) { b.over = 0; b.roll_ = 0; b.rol = b.rol > 0 ? .9 : -.9; b.wr = -sign(b.rol) * 5; this.safe = 2; this.gain(40, '愛斯基摩翻滾', 330, MINT); this.onLand(1); } }
    update(dt, input) {
      const b = this.b, L = this.L; this.gust(dt); this.safe = max(0, this.safe - dt); this.rush = max(0, this.rush - dt); this.in = input.steer;
      // 一支手把橫握：像拿著槳一樣左右壓，壓過去就是一槳
      if (input.pads === 1) { const s = abs(input.steer) > .42 ? sign(input.steer) : 0; if (s && s !== this.dip) { this.dip = s; this.stroke(s, clamp(abs(input.steer), .4, 1)); } else if (!s && abs(input.steer) < .2) this.dip = 0; }
      const keys = !input.pads && input.keyX; if (keys && this.t - this.last.t > .62) this.stroke(keys, .7); // 按著不放＝同一邊一直划
      this.lean_ = input.pads === 1 || !input.pads ? 0 : input.steer; this.brace = !!input.boost; this.sub(dt, (h) => this.phys(h)); this.strokes = this.strokes.filter((s) => s.t < s.T);
      this.v = hypot(b.vx, b.vz); const far = floor((b.z - this.z0) / 2); if (far > this.paid) { this.score += (far - this.paid) * 2; this.paid = far; }
      for (const g of this.gates) { if (g.done || b.z < g.z - 1.2 || b.z > g.z + 6) continue; const u = (b.x - g.x) * cos(g.a) - (b.z - g.z) * sin(g.a), v = (b.x - g.x) * sin(g.a) + (b.z - g.z) * cos(g.a); if (v > 0) { g.done = 1; if (abs(u) < g.w) { g.ok = this.t; this.passed++; this.gain(g.gold ? 60 : 35, abs(u) < .5 ? '正中門' : '過門', 400, g.gold ? GOLD : MINT, 38); S.good(); this.haptic(HP.pick()); this.onRing(g); } else { this.combo = this.chain = 0; } } }
      const tag = L.tk(b.z)[3]; if (tag > .4) { this.rapid += dt; } else if (this.rapid > 1.2) { this.gain(45, '衝過急流', 330, CYAN); this.rapid = 0; } else this.rapid = 0;
      this.hits(); if (b.over) { b.over += dt; if (b.over > 5) { this.righting(1); } } if (b.z > this.goal) this.finish('划到終點', 100 + ceil5(this.time * 6)); if (L.deep(b.x, b.z) < -.6) { const t = L.tk(b.z); b.x += (t[0] - b.x) * dt * 1.5; }
      this.air(this.v * 1.5 + 4, .5); const r = clamp(tag, 0, 1), rel = hypot(b.vx - (this.u?.[0] || 0), b.vz - (this.u?.[1] || 0)); if (S.air) S.air('water', 480 + r * 500, .1 + r * .3 + this.v * .012, .6); if (this.hum) this.hum(50 + r * 20, r * .3 * (.4 + .6 * abs(sin(this.t * 9))) + rel * .02, 160, r * .12);
    }
    phys(h) {
      const b = this.b, L = this.L, m = 98, cy = cos(b.yaw), sy = sin(b.yaw), sp = sin(b.pit), cp = cos(b.pit), sr = sin(b.rol), cr = cos(b.rol), t = this.t; let Fx = 0, Fy = -m * G0, Fz = 0, Tp = 0, Tr = 0, Ty = 0, dip = 0; const u = this.u ||= [0, 0]; this.flow_(b.x, b.z, u);
      // 浮力：每一點沉多深就頂多少
      if (!b.over) for (const [s, w, up] of HULL) { const px = b.x + sy * s + cy * w * cr, pz = b.z + cy * s - sy * w * cr, py = b.y + sp * s - w * sr + up, d = clamp(L.wave(px, pz, t) - py, 0, .42); if (d <= 0) continue; const vy = b.vy + b.wp * s - b.wr * w; const F = max(0, RHO * G0 * .1 * d - vy * 95); Fy += F; Tp += F * s; Tr -= F * w; dip += d; } else { const y = L.wave(b.x, b.z, t) - .12; Fy += (y - b.y) * 5200 - b.vy * 500 + m * G0; dip = 1; }
      b.wet = dip; const rx = b.vx - u[0], rz = b.vz - u[1], vf = rx * sy + rz * cy, vs = rx * cy - rz * sy, q = dip > .05 ? 1 : 0;
      // 水的阻力：船身細長，往前滑很順、橫著推很重
      const Df = -.5 * RHO * .034 * abs(vf) * vf - vf * 5, Ds = -.5 * RHO * .42 * abs(vs) * vs - vs * 46; let P = 0; for (const s of this.strokes) { s.t += h; const e = sin(PI * clamp(s.t / s.T, 0, 1)), vb = 3.5 * s.k * (this.rush > 0 ? 1.4 : 1) - vf * .62, F = clamp(44 * max(0, vb) ** 2, 0, 640) * e * q; P += F; Ty -= s.side * F * .4; Tr += s.side * F * .035; }
      if (this.brace) P -= clamp(vf, -1, 1) * 150; Fx += (sy * (P + Df) + cy * Ds) * q; Fz += (cy * (P + Df) - sy * Ds) * q; Fx += this.wind[0] * 1.6; Fz += this.wind[2] * 1.6;
      // 壓船身：側過去吃水線變彎，船會往那邊切；側流頂到船舷會想翻，要往下游壓
      const want = this.lean_ * .42 + clamp(-b.wy * .1, -.12, .12), tip = clamp(Ds * .035, -65, 65) * (this.brace ? .3 : 1); Tr += -(b.rol - want) * 190 - b.wr * 30 + tip; Ty += b.rol * abs(vf) * vf * 7 - b.wy * abs(b.wy) * 26 - b.wy * 34; Ty += (this.pads === 1 || !this.pads ? 0 : this.lean_ * 40);
      // 水流會把船頭帶向下游
      Ty += clamp(wrap(atan2(u[0], u[1]) - b.yaw), -1, 1) * hypot(u[0], u[1]) * 7; b.vx += Fx / m * h; b.vy += Fy / m * h; b.vz += Fz / m * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.wy += Ty / 62 * h; b.yaw += b.wy * h; if (!b.over) { b.wp += (Tp - b.wp * 60) / 46 * h; b.pit += b.wp * h; b.wr += Tr / 13 * h; b.rol += b.wr * h; if (abs(b.rol) > 1.2 && !this.safe) { b.over = .01; b.roll_ = 0; this.fail('翻船了'); S.splash(); this.pop(this.pads ? '用力揮，把船捲起來' : '連按空白鍵，把船捲起來', W / 2, 250, CYAN, 40); this.onCrash([b.x, b.y, b.z], 6); } } else b.rol += clamp(sign(b.rol) * PI * .96 - b.rol, -3 * h, 3 * h);
    }
    hits() { const b = this.b; for (const o of this.stones) { if (abs(o[1] - b.z) > o[2] + 2.4) continue; const cx = clamp((o[0] - b.x) * sin(b.yaw) + (o[1] - b.z) * cos(b.yaw), -1.2, 1.2), px = b.x + sin(b.yaw) * cx, pz = b.z + cos(b.yaw) * cx, dx = px - o[0], dz = pz - o[1], d = hypot(dx, dz), R = o[2] * .92 + .3; if (d > R) { if (!o.seen && d < R + .7 && this.v > 3) { o.seen = 1; this.gain(12, '貼石而過', 450, CYAN, 32); this.haptic(HP.graze()); } continue; } const nx = dx / (d || 1), nz = dz / (d || 1), vn = -(b.vx * nx + b.vz * nz); b.x += nx * (R - d); b.z += nz * (R - d); if (vn <= 0) continue; b.vx += nx * vn * 1.35; b.vz += nz * vn * 1.35; b.wy += clamp(cx * (nx * cos(b.yaw) - nz * sin(b.yaw)) * vn * .7, -2.4, 2.4); b.wr += clamp(vn * .5, 0, 2.2) * -sign(nx * cos(b.yaw) - nz * sin(b.yaw)); o.seen = 1; if (vn > 1.4 && this.t - (this.bump || -9) > .5) { this.bump = this.t; this.shake = max(this.shake, 5 + vn * 4); S.thud(); this.haptic(vn > 3 ? HP.crash() : HP.dull()); if (vn > 3) { this.freeze(.05); this.score = max(0, this.score - 10); this.combo = this.chain = 0; this.pop('撞石頭 −10', W / 2, 430, RED, 40); } this.onScrape([px - nx * .3, b.y + .2, pz - nz * .3], [nx, .8, nz], vn * 2); } } }
    hud(c) {
      super.hud(c); if (!this.b || this.phase === 'pick') return; this.gauge(c, this.v * 3.6 || 0, 'km/h'); const k = clamp((this.b.z - this.z0) / (this.goal - this.z0), 0, 1); box(c, W - 26, 190, 8, 380, 4, 'rgba(6,10,20,.45)'); box(c, W - 26, 190, 8, max(8, 380 * k), 4, MINT); text(c, `過門 ${this.passed}`, W - 40, 690, 26, CYAN, 'right');
      // 左右槳的節奏：亮起來那邊就是下一槳
      for (const e of [-1, 1]) { const on = this.last.side === e ? clamp(1 - (this.t - this.last.t) / .3, 0, 1) : 0, next = this.last.side === -e || !this.last.side; box(c, W / 2 + e * 215 - 34, 660, 68, 32, 16, on ? `rgba(92,255,176,${.4 + on * .6})` : next ? 'rgba(255,255,255,.28)' : 'rgba(6,10,20,.4)'); text(c, e < 0 ? '左' : '右', W / 2 + e * 215, 677, 22, next ? '#fff' : '#9ab'); }
      if (this.time > this.total - 9 && this.hold <= 0) text(c, this.time > this.total - 4.5 ? (this.pads ? '左右輪流划，連划同一邊就轉彎' : '← 左槳、→ 右槳，輪流按就直直走') : (this.pads ? '身體往旁邊斜可以壓船轉彎，扳機＝煞車' : '連按同一邊就轉彎，空白鍵自動換邊'), W / 2, 190, 32, GOLD);
    }
  }

  // ── 衝浪：會破的大浪。浪往岸上走、破點沿著浪往前跑，人在兩者之間 ──
  // 浪的剖面（往前多少、多高；浪高＝1）：四個階段，中間內插。0 還沒破、1 直立、2 捲成管、3 塌成白水
  const PROF = [
    [[3.4, -.08], [2, -.05], [1.15, .08], [.62, .34], [.34, .62], [.2, .8], [.1, .92], [0, .985], [-.12, 1], [-.34, .95], [-.8, .72], [-1.65, .32], [-3.4, -.08]],
    [[3.2, -.08], [1.7, -.07], [.85, .06], [.32, .32], [.08, .62], [.03, .84], [.12, 1], [.3, 1.07], [.16, 1.1], [-.1, 1.07], [-.55, .84], [-1.45, .37], [-3.2, -.08]],
    [[3.2, -.08], [1.65, -.06], [.8, .02], [.2, .27], [0, .6], [.12, .9], [.62, .98], [1.22, .3], [.86, 1], [.2, 1.1], [-.4, .93], [-1.35, .42], [-3.2, -.08]],
    [[3.7, -.08], [2.5, 0], [2.15, .26], [1.85, .46], [1.5, .56], [1.15, .6], [.85, .62], [.5, .63], [.2, .61], [-.15, .56], [-.65, .45], [-1.55, .25], [-3.2, -.08]],
  ], NP = 13;
  const Wave = {
    // d：離破點多遠（正的在還沒破的那側）
    stage: (d) => (d > 0 ? 1 - sm(0, 30, d) : d > -9 ? 1 + sm(0, -9, d) * 1 : 2 + sm(-9, -17, d)),
    high: (d) => (d > 0 ? 1 - .62 * sm(8, 62, d) - .38 * sm(60, 92, d) : 1 - .3 * sm(-10, -28, d) - .6 * sm(-30, -60, d)),
    // 前後多寬：浪矮的地方不會跟著變窄，所以肩膀比較平、滑起來沒力
    wide: (d) => { const h = Wave.high(d); return d > 0 ? 1 + 1.1 * (1 - h) : max(h, .45); },
    // 這一段的 13 個控制點，寫進 o（x、y 交錯）
    ribs(k, o) { const i = min(2, floor(k)), f = k - i, a = PROF[i], b = PROF[i + 1]; for (let j = 0; j < NP; j++) { o[j * 2] = lerp(a[j][0], b[j][0], f); o[j * 2 + 1] = lerp(a[j][1], b[j][1], f); } return o; },
    // 剖面上的一點（0～12），順便回傳切線
    at(o, u, r) { const i = clamp(floor(u), 0, NP - 2), f = u - i, a = max(0, i - 1) * 2, b = i * 2, c = (i + 1) * 2, d = min(NP - 1, i + 2) * 2, q = (e) => { const A = o[a + e], B = o[b + e], C = o[c + e], D = o[d + e]; r[e] = B + .5 * f * (C - A + f * (2 * A - 5 * B + 4 * C - D + f * (3 * (B - C) + D - A))); r[2 + e] = .5 * (C - A + f * (2 * (2 * A - 5 * B + 4 * C - D) + 3 * f * (3 * (B - C) + D - A))); }; q(0); q(1); return r; },
  };
  class Surf extends Wild {
    constructor() { super('surf', 80); this.b = null; }
    start() {
      const s = this.L.s, big = s.id === 'dusk'; this.H = s.face || (big ? 4.6 : 3.1); this.c = big ? 7.4 : 6.2; this.vp = big ? 9.2 : 7.6; const a = atan2(this.c, this.vp); this.nw = [cos(a), sin(a)]; this.tw = [-sin(a), cos(a)]; this.O = [this.L.tk(0)[0] - 6, 40]; this.sb = 0; this.rib = new Float32Array(NP * 2); this.q = [0, 0, 0, 0]; this.L.calm = .3; this.tube = 0; this.tubeBest = 0; this.paid = 0; this.turnT = -9; this.pace = 1; this.spawn(20);
    }
    // 浪上的座標 ↔ 世界座標
    world(s, q) { return [this.O[0] + this.tw[0] * s + this.nw[0] * q, this.O[1] + this.tw[1] * s + this.nw[1] * q]; }
    spawn(ahead) { const s = this.sb + ahead, d = ahead, h = Wave.high(d) * this.H; Wave.at(Wave.ribs(Wave.stage(d), this.rib), 3.6, this.q); const p = this.world(s, this.q[0] * Wave.wide(d) * this.H), v = this.vp * 1.12; this.b = { x: p[0], y: this.q[1] * h + .1, z: p[1], vx: this.tw[0] * v + this.nw[0] * this.c, vy: 0, vz: this.tw[1] * v + this.nw[1] * this.c, u: 3.6, s, eta: -.45, lean: 0, air: 0, on: 1, spin: 0, crouch: 0, up: [0, 1, 0], hd: [this.tw[0], 0, this.tw[1]], wash: 0 }; this.safe = 2; this.turn_ = 0; }
    act(e) { if (this.down > 0) return; const b = this.b, up = e.type === 'jump' || (e.type === 'swing' && e.dir === 'up' && e.from && !e.back); if (up) { this.wantPop = this.t; this.popK = e.power ?? .5; } else if (e.type === 'attack' || (e.type === 'hit' || e.type === 'swing' && e.dir === 'down') && e.from && !e.back) this.burst(); }
    idle() { this.move(0); }
    move(dt) { this.O[0] += this.nw[0] * this.c * this.pace * dt; this.O[1] += this.nw[1] * this.c * this.pace * dt; this.sb += this.vp * this.pace * dt; }
    update(dt, input) {
      const b = this.b, L = this.L; this.gust(dt); this.safe = max(0, this.safe - dt); this.rush = max(0, this.rush - dt); this.in = input.steer; this.boost = !!input.boost; this.tilt = input.tilt || 0; this.pace = 1 + .2 * sm(0, 80, this.t);
      if (this.down > 0) { this.move(dt); this.down -= dt; if (this.down <= 0) this.spawn(24); return; }
      this.sub(dt, (h) => { this.move(h); this.phys(h); }); const d = b.s - this.sb, far = floor((this.t) * 4); if (far > this.paid && b.on) { const k = d < 12 && d > -9 ? 3 : d < 22 ? 2 : 1; this.score += (far - this.paid) * k; this.zone = k; } this.paid = far;
      b.crouch += ((this.boost || d < 1 ? 1 : 0) - b.crouch) * (1 - exp(-dt * 6)); b.lean += (this.in - b.lean) * (1 - exp(-dt * 9)); this.v = hypot(b.vx, b.vy, b.vz);
      // 進管：人在破點後面、浪唇蓋過頭頂
      const inTube = b.on && d < -1 && d > -10.5 && b.u > 1.5 && b.u < 5; if (inTube) { this.tube += dt; this.heat = .5; if (this.tube > .35) { this.score += round(dt * 60 * .9); if (!this.said_) { this.said_ = true; this.pop('進管！', W / 2, 270, GOLD, 72); S.go(); this.haptic(HP.boom()); } } } else if (this.tube > .8) { this.tubeBest = max(this.tubeBest, this.tube); this.gain(round(60 + this.tube * 55), `管浪 ${this.tube.toFixed(1)} 秒`, 300, GOLD, 56); this.tube = 0; this.said_ = false; this.heat = 0; S.good(); } else { this.tube = max(0, this.tube - dt * 2); this.said_ = false; this.heat = 0; }
      if (!this.safe && d < -11.5) return this.wipe('被浪吞了'); if (b.u > 9.6 && b.on || b.y < -2.5) { if (!this.safe) return this.wipe('沒跟上浪'); this.spawn(22); }
      this.air(this.v * 1.6, .7); const near = sm(26, -4, d); if (S.air) S.air('wave', 220 + near * 260, .1 + near * .38, .5); if (this.hum) this.hum(44 + near * 14, near * .3 + abs(b.lean) * .16 + (inTube ? .25 : 0), 150 + abs(b.lean) * 200, abs(b.lean) * .3); if (inTube) this.shake = max(this.shake, 4);
    }
    wipe(why) { if (this.down > 0) return; const b = this.b; this.fail(why, 25); this.down = 1.6; this.tube = 0; this.said_ = false; S.splash(); S.noise(.8, 300, .8); this.onCrash([b.x, b.y, b.z], 9); }
    phys(h) {
      const b = this.b, m = 82, t2 = this.tw, n2 = this.nw, dx = b.x - this.O[0], dz = b.z - this.O[1]; b.s = dx * t2[0] + dz * t2[1]; const q = dx * n2[0] + dz * n2[1], d = b.s - this.sb, k = Wave.stage(d), Hh = max(.2, Wave.high(d)) * this.H, Hw = Wave.wide(d) * this.H, r = this.q, o = Wave.ribs(k, this.rib);
      // 找剖面上最近的一點（從上一次的位置附近找，空中落下時找整條）
      let best = 1e9, u = b.u; const scan = (a, e, st) => { for (let i = a; i <= e; i += st) { const j = clamp(i, 0, 11.99); Wave.at(o, j, r); const D = (r[0] * Hw - q) ** 2 + (r[1] * Hh - b.y) ** 2; if (D < best) { best = D; u = j; } } }; if (b.on) { scan(b.u - .3, b.u + .3, .1); const c = u; scan(c - .06, c + .06, .02); } else { scan(.4, 6.4, .3); const c = u; scan(c - .2, c + .2, .05); } b.u = u; Wave.at(o, u, r);
      const e2 = r[2] * Hw, e3 = r[3] * Hh, l = hypot(e2, e3) || 1, Tq = e2 / l, Ty = e3 / l, Nq = Ty, Ny = -Tq, gap = (q - r[0] * Hw) * Nq + (b.y - r[1] * Hh) * Ny, es = [t2[0], 0, t2[1]], eu = [n2[0] * Tq, Ty, n2[1] * Tq], en = [n2[0] * Nq, Ny, n2[1] * Nq], c0 = this.c * this.pace;
      // 浪面上的水：跟著浪看，水是往上爬的；爬越高越慢（白努利）
      const U = sqrt(max(c0 * c0 - 2 * G0 * max(0, r[1] * Hh), c0 * c0 * .1)), wx = n2[0] * c0 + eu[0] * U, wy = eu[1] * U, wz = n2[1] * c0 + eu[2] * U; let Fx = 0, Fy = -m * G0, Fz = 0; const on = gap < .06 && !(k > 1.9 && u > 5.6);
      if (on) {
        const vn = b.vx * en[0] + b.vy * en[1] + b.vz * en[2] - (n2[0] * c0 * en[0] + n2[1] * c0 * en[2]), N = clamp((.06 - gap) * 11000 - vn * 950, 0, m * 60); Fx += en[0] * N; Fy += en[1] * N; Fz += en[2] * N; if (gap < -.25) { b.x += en[0] * (-.25 - gap); b.y += en[1] * (-.25 - gap); b.z += en[2] * (-.25 - gap); }
        const sx = b.vx - wx, sy = b.vy - wy, sz = b.vz - wz, vs = sx * es[0] + sz * es[2], vu = sx * eu[0] + sy * eu[1] + sz * eu[2], v = hypot(vs, vu), dir = atan2(vu, vs);
        // 板子的方向：手往左斜＝往浪頂切，往右＝衝下坡；放開手板子自己找能維持高度的角度
        const st = this.in, hold = clamp((3.7 - (this.boost ? .5 : 0) - u) * .35, -.5, .5), trim = atan2(-U * .93, max(3, vs)) + hold, want = st ? -st * 2.7 * clamp(v / 8, .5, 1.35) : clamp((trim - b.eta) * 3.2, -1.6, 1.6); b.wy = lerp(b.wy || 0, want, 1 - exp(-h * 14)); b.eta = clamp(b.eta + b.wy * h, -2.1, 1.5);
        const ch = cos(b.eta), sh = sin(b.eta), vf = vs * ch + vu * sh, vl = -vs * sh + vu * ch, slow = (this.tilt > .4 || this.boost && d > 2 ? 3.2 : 1) + (1 - min(1, abs(st) * 2)) * sm(9, 24, d) * 2.6, D = -.5 * RHO * .0036 * slow * abs(vf) * vf - vf * 3, lim = m * G0 * 2.6, R = clamp(-vl * 620, -lim, lim), push = this.rush > 0 ? 380 : 0; const A = D + push, fs = A * ch - R * sh, fu = A * sh + R * ch; Fx += es[0] * fs + eu[0] * fu; Fy += eu[1] * fu; Fz += es[2] * fs + eu[2] * fu; b.carve = abs(R) / lim; b.hd = [es[0] * ch + eu[0] * sh, eu[1] * sh, es[2] * ch + eu[2] * sh]; b.up = en; this.rail = -sign(R) * b.carve;
        // 切迴：從往下衝到往上切，轉得夠快就噴一片水
        if (abs(b.wy) > 1.5 && v > 6) { this.turn_ += abs(b.wy) * h; this.turnV = v; } else if (this.turn_ > .9) { const p = round(16 * this.turn_ * this.turnV / 8 * (u > 4.6 ? 1.6 : 1)); this.gain(p, u > 4.6 ? '浪頂甩尾' : this.turn_ > 1.7 ? '大切迴' : '漂亮轉彎', 440, u > 4.6 ? GOLD : CYAN, 36); S.splash(); this.haptic([[40, 70, .6, 300, .5], [60, 60, .3, 200, .2]]); this.turn_ = 0; } else this.turn_ = 0;
        if (b.air > .3) { const land = b.air; b.air = 0; this.shake = max(this.shake, 8); S.splash(); if (vn < -11) return this.wipe('落地失誤'); const n = round(abs(b.spin) / (2 * PI)); this.gain(round(50 + land * 60 + n * 90), n ? `空中 ${n * 360}` : '空中動作', 310, GOLD, 50); this.onLand(.8); this.haptic(HP.dull()); } b.air = 0; b.spin = 0; if (this.t - (this.wantPop ?? -9) < .22 && u > 4) { this.wantPop = -9; const f = this.popK ?? .5, up = 2.4 + 2 * f; this.popK = null; b.vy += up; b.vx -= n2[0] * .8; b.vz -= n2[1] * .8; this.blow(.2 + f * .6, null, { dir: [0, 1], buzz: HP.punch, stop: 0 }); S.whoosh(.3 + f * .7, 0); this.onPop(true, f); }
      } else { b.air += h; b.spin += (this.in || 0) * 7 * h; const a = b.eta + b.spin; b.hd = [es[0] * cos(a) + n2[0] * -sin(a), .1, es[2] * cos(a) + n2[1] * -sin(a)]; b.up = [0, 1, 0]; b.carve = 0; const w = n2[0] * b.vx + n2[1] * b.vz; const pull = (c0 * .96 - w) * 2.2 * m; Fx += n2[0] * pull; Fz += n2[1] * pull; } // 空中：浪的上升氣流會把人帶著走
      b.on = on ? 1 : 0; b.vx += Fx / m * h; b.vy += Fy / m * h; b.vz += Fz / m * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    }
    hud(c) { super.hud(c); if (!this.b || this.phase === 'pick') return; this.gauge(c, (this.v || 0) * 3.6, 'km/h'); const d = this.b.s - this.sb; if (this.tube > .35) text(c, `管浪 ${this.tube.toFixed(1)}`, W / 2, 606, 54, GOLD); else if (d < -3 && !this.safe) text(c, '浪要蓋過來了，加速！', W / 2, 610, 40, RED); else if (d > 34) text(c, '跑太前面，切回浪壁', W / 2, 610, 34, CYAN); if (this.tubeBest) text(c, `最長管浪 ${this.tubeBest.toFixed(1)} 秒`, W - 40, 690, 26, CYAN, 'right'); if (this.time > this.total - 10 && this.hold <= 0) text(c, this.time > this.total - 5 ? (this.pads ? '往左斜切上浪頂，往右斜衝下來加速' : '← 切上浪頂、→ 衝下來加速') : (this.pads ? '扳機壓低等浪蓋過來，浪頂往上揮就飛' : 'Shift 壓低進管，浪頂按 W 起飛'), W / 2, 130, 32, GOLD); }
  }

  // ── 飛鼠裝：升力與阻力照攻角算（低展弦比翼的公式），側傾就轉彎；拉太高會失速 ──
  const SUIT = { m: 86, S: 1.9 };
  const lift = (a) => { const s = sin(a), c = cos(a), k = a > .44 ? max(.32, 1 - (a - .44) * 2.4) : 1; const cl = (1.4 * s * c * c + PI * c * s * s) * k; return [cl, .07 + cl * abs(Math.tan(a)) + (a > .44 ? (a - .44) * 1.1 : 0)]; };
  class Wing extends Wild {
    constructor() { super('wing', 95); this.b = null; }
    clear(z) { const L = this.L, a = L.s.line; return a ? a[clamp(round((z - L.z0) / L.cell), 0, a.length - 1)] : -1e9; } // 真實地點：這裡至少要多高，才飄得到終點
    deck(x, z) { const w = this.L.s.water; return max(this.L.base(x, z), w ? w.y : -1e9); } // 海面也算地面
    road(z) { const a = this.L.tk(z - 5), b = this.L.tk(z + 5); return atan2(b[0] - a[0], 10); }
    start() { const L = this.L, z = (L.z0 || -200) + 90, t = L.tk(z), yaw = this.road(z); this.b = { x: t[0], y: max(this.deck(t[0], z) + 95, this.clear(z) + 25), z, vx: sin(yaw) * 30, vy: -12, vz: cos(yaw) * 30, bank: 0, aoa: .16, g: 1, yaw, chute: 0 }; this.goal = min(L.end - 420, L.s.flat ? L.s.flat - 40 : 1e9, L.s.goal || 1e9); this.z0 = z; this.rings = this.lay(); this.ri = 0; this.close = 0; this.low = 99; this.paid = 0; this.passed = 0; }
    lay() { const L = this.L, R = root.Terrain ? root.Terrain.rng((L.s.seed || 1) + 13) : Math.random, o = []; let e = 0; for (let z = this.z0 + 260; z < this.goal - 60; z += 120 + R() * 60) { const t = L.tk(z); e = clamp(e + (R() - .5) * 1.5, -1, 1); const x = t[0] + e * (t[2] + 16), y = L.s.line ? this.clear(z) + R() * 9 : max(this.deck(x, z), this.deck(x, z + 25), this.deck(x, z - 25)) + 11 + R() * 20; o.push({ x, y, z, r: 8.5, a: this.road(z) }); } return o; }
    act(e) { if (e.type === 'attack' || (e.type === 'hit' || e.type === 'swing' && e.dir === 'down') && e.from && !e.back) this.burst(); }
    update(dt, input) {
      const b = this.b, L = this.L; this.gust(dt); this.safe = max(0, this.safe - dt); this.rush = max(0, this.rush - dt); this.in = input.steer; this.tilt = input.tilt || 0; this.tuck = !!input.boost;
      if (this.down > 0) { this.down -= dt; if (this.down <= 0) this.reset(); return; } this.sub(dt, (h) => this.phys(h)); this.v = hypot(b.vx, b.vy, b.vz); const g = this.h = b.y - this.deck(b.x, b.z), wall = this.wall(); this.low = min(g, wall);
      const far = floor((b.z - this.z0) / 8); if (far > this.paid) { this.score += far - this.paid; this.paid = far; } // 越貼地越賺
      if (this.low < 14 && b.chute <= 0) { const k = 1 - this.low / 14; this.close += dt; this.near_ = k; this.pts = (this.pts || 0) + dt * (12 + 50 * k * k); const n = floor(this.pts); this.pts -= n; this.score += n; this.flow = min(1, this.flow + dt * .06 * (1 + k * 2)); this.shake = max(this.shake, 2 + k * 6); if (this.close > 2.2) { this.close = 0; this.gain(30, '貼地飛行', 440, CYAN, 38); this.haptic(HP.graze()); } } else { this.close = 0; this.near_ = 0; }
      if (g < 1.1 && b.chute <= 0) { if (!this.safe) return this.hit(); b.y = this.deck(b.x, b.z) + 2; b.vy = max(b.vy, 4); } else if (g < 1.5 && b.chute > 0) { b.y = this.deck(b.x, b.z) + 1.5; b.vy = 0; }
      for (; this.ri < this.rings.length && this.rings[this.ri].z < b.z; this.ri++) { const r = this.rings[this.ri], d = hypot((b.x - r.x) * cos(r.a), b.y - r.y); if (d < r.r) { r.ok = this.t; this.passed++; this.gain(d < 2.8 ? 60 : 40, d < 2.8 ? '正中環心' : '穿環', 330, GOLD, 44); S.good(); this.haptic(HP.pick()); this.flow = min(1, this.flow + .1); this.onRing(r); } else { r.miss = 1; this.combo = this.chain = 0; } }
      if (b.z > this.goal && b.chute <= 0) this.open(); if (b.chute > 0) b.chute += dt; this.air(this.v, 1.15); const k = this.near_ || 0; if (this.hum) this.hum(52 + this.v * .8, clamp((this.v - 28) / 60, 0, .4) * (.6 + .4 * sin(this.t * 31)) + k * .3 + (this.stall ? .5 : 0), 160 + this.v * 2, k * .3 + (this.stall ? .4 : 0));
    }
    // 左右岩壁離多近
    wall() { const b = this.b, L = this.L, a = atan2(b.vx, b.vz), rx = cos(a), rz = -sin(a); let m = 99; for (const e of [-1, 1]) for (const d of [4, 8, 13]) if (this.deck(b.x + rx * e * d, b.z + rz * e * d) > b.y) { m = min(m, d); break; } return m; }
    phys(h) {
      const b = this.b, P = SUIT, w = this.wind, vx = b.vx - w[0], vy = b.vy - w[1], vz = b.vz - w[2], v = hypot(vx, vy, vz) || 1, ux = vx / v, uy = vy / v, uz = vz / v, t = this.L.tk(b.z + v * .9), rd = this.road(b.z + v * .7), dir = atan2(b.vx, b.vz), out = clamp((b.x - t[0]) / (t[2] + 60), -1, 1);
      if (b.chute > 0) { const k = 1 - exp(-h * 1.6), f = 9; b.vx += (sin(rd) * f - b.vx) * k; b.vz += (cos(rd) * f - b.vz) * k; b.vy += (-5 - b.vy) * k; b.bank += (this.in * .4 - b.bank) * k; b.x += (b.vx + this.in * 5) * h; b.y += b.vy * h; b.z += b.vz * h; return; }
      // 側傾：手歪多少、人就歪多少；沒動作時順著山谷走
      const auto = clamp(wrap(rd - dir) * 1.5 - out * .45, -.6, .6) * (1 - min(1, abs(this.in) * 2)), bank = this.in * 1.12 + auto; b.bank += (bank - b.bank) * (1 - exp(-h * 5.5)); // 手放平：自己找剛好撐住體重的攻角（速度越快、角度越小）；往前壓變小、往後抬變大
      const need = clamp(2 * P.m * G0 * .93 / (1.225 * exp(-b.y / 8500) * v * v * P.S), .05, 1.1), trim = clamp((sqrt(1.96 + 12.4 * need) - 1.4) / 6.2, .06, .34), aim = this.tuck ? .04 : clamp(trim + this.tilt * (this.tilt > 0 ? .56 - trim : trim - .015), .015, .56); b.aoa += (aim - b.aoa) * (1 - exp(-h * 5)); this.stall = b.aoa > .46;
      const [cl, cd] = lift(b.aoa), rho = 1.225 * exp(-b.y / 8500), q = .5 * rho * v * v * P.S * (this.tuck ? .72 : 1), Lf = q * cl, D = q * (cd - (this.rush > 0 ? .05 : 0)), hl = hypot(ux, uz) || 1, px = -ux * uy / hl, py = hl, pz = -uz * uy / hl, rx = uz / hl, rz = -ux / hl, cb = cos(b.bank), sb = sin(b.bank), side = this.in * P.m * 3.2;
      // 越貼地升力越好（地面效應），順風面山坡有上升氣流
      const g = b.y - this.deck(b.x, b.z), ge = 1 + .12 * exp(-max(0, g) / 3), Lx = Lf * ge; let Fx = (px * cb + rx * sb) * Lx - ux * D + rx * side, Fy = py * cb * Lx - uy * D - P.m * G0, Fz = (pz * cb + rz * sb) * Lx - uz * D + rz * side; if (this.rush > 0) { Fx += ux * P.m * 5; Fy += uy * P.m * 5; Fz += uz * P.m * 5; } b.g += (Lx / (P.m * G0) - b.g) * .05;
      b.vx += Fx / P.m * h; b.vy += Fy / P.m * h; b.vz += Fz / P.m * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.yaw = atan2(b.vx, b.vz);
    }
    hit() { const b = this.b; this.fail('撞山'); this.down = 1.3; S.thud(); this.onCrash([b.x, b.y, b.z], this.v); }
    reset() { const b = this.b, L = this.L, z = min(b.z + 6, this.goal), t = L.tk(z), yaw = this.road(z); Object.assign(b, { x: t[0], z, y: max(this.deck(t[0], z) + 72, this.clear(z) + 20), vx: sin(yaw) * 40, vy: -17, vz: cos(yaw) * 40, bank: 0, aoa: .14, yaw }); this.safe = 1.6; while (this.ri < this.rings.length && this.rings[this.ri].z < z + 30) this.ri++; }
    open() { this.b.chute = .01; S.whoosh(1, 0); S.thud(); this.rumbleAll(90, 1, 400); this.freeze(.06); this.shake = 14; this.finish('安全開傘', 120 + ceil5(this.time * 5)); this.time = 4.2; }
    hud(c) { super.hud(c); if (!this.b || this.phase === 'pick') return; this.gauge(c, (this.v || 0) * 3.6, 'km/h'); text(c, `離地 ${round(max(0, this.h || 0))} m`, W - 40, 690, 28, this.h < 14 ? GOLD : CYAN, 'right'); text(c, `穿環 ${this.passed}／${this.rings.length}`, 40, 206 + (this.chain > 1 ? 34 : 0), 26, '#fff', 'left'); if (this.stall) text(c, '失速！往前壓', W / 2, 220, 46, RED); if (this.near_ > .1) text(c, `貼地 ×${(1 + this.near_ * 3).toFixed(1)}`, W / 2, 560, 34, GOLD); const g = this.b.g; if (g > 1.5) text(c, `${g.toFixed(1)} G`, W - 40, 580, 26, '#fff', 'right'); if (this.time > this.total - 10 && this.hold <= 0) text(c, this.time > this.total - 5 ? (this.pads ? '左右斜＝轉彎，往前壓俯衝、往後抬拉高' : '← → 轉彎，↓ 俯衝、↑ 拉高') : '越貼近山壁分數越高，穿過光環', W / 2, 260, 32, GOLD); }
  }

  // ── 高空跳傘：自由落體的終端速度由姿勢決定；開傘後是滑翔傘，落地前拉煞車 ──
  class Dive extends Wild {
    constructor() { super('dive', 130); this.b = null; this.label = ''; }
    start() { const L = this.L, t = L.tk(0), c = L.s.spot || [t[0], 0]; this.spot = [c[0], L.h(c[0], c[1]), c[1]]; const top = this.top = 2500; this.b = { x: c[0] - 90, y: this.spot[1] + top, z: c[1] - 640, vx: 0, vy: -6, vz: 34, yaw: 0, bank: 0, pit: -.2, wy: 0, open: 0, brake: 0, flare: 1, ground: 0, spin: 0 }; this.rings = this.lay(); this.ri = 0; this.passed = 0; this.puff = 0; this.label = ' '; }
    // 一路往下的光環：每一環都是下墜時移得到的距離
    lay() { const R = root.Terrain ? root.Terrain.rng((this.L.s.seed || 1) + 17) : Math.random, o = [], b = this.b; let x = b.x, z = b.z + 200, y = b.y - 330; const s = this.spot, end = s[1] + 640; while (y > end) { const k = (b.y - y) / (b.y - end), tx = lerp(b.x, s[0], k), tz = lerp(b.z + 200, s[2] - 150, k); x = clamp(tx + (R() - .5) * 70, x - 34, x + 34); z = clamp(tz + (R() - .5) * 60, z - 20, z + 46); o.push({ x, y, z, r: 9, flat: 1 }); y -= 118 + R() * 30; } return o; }
    act(e) { const b = this.b, dn = (e.type === 'hit' || e.type === 'swing' && e.dir === 'down') && e.from && !e.back; if (!b.open && (e.type === 'attack' || e.type === 'trigger' && this.agl < 1100 || e.type === 'jump')) this.pull(); else if (b.open && !b.ground && (dn || e.type === 'attack')) this.flare_ = this.t; if (!b.open && e.type === 'swing' && e.from && !e.back && (e.dir === 'left' || e.dir === 'right')) { const p = e.power ?? .5, k = e.dir === 'left' ? -1 : 1; this.twirl = { k, left: 2 * PI, p }; this.blow(p * .8, null, { dir: [k, 0], buzz: HP.knock, stop: 0 }); S.whoosh(.3 + p * .7, k * .3); } }
    pull() { const b = this.b; if (b.open || this.t < 3) return; if (this.agl > 1400) { this.pop('還太高', W / 2, 300, CYAN, 40); return; } b.open = .001; S.whoosh(1, 0); S.noise(.5, 500, .7); S.thud(); this.freeze(.05); this.shake = 18; this.rumbleAll(70, 1, 600); this.haptic(HP.boom()); const low = this.agl < 420; this.gain(low ? 60 : 30, low ? '低空開傘' : '開傘', 300, GOLD, 52); this.onPop(true); }
    get agl() { const b = this.b; return b.y - max(this.L.base(b.x, b.z), this.L.s.water ? this.L.s.water.y : -1e9); }
    update(dt, input) {
      const b = this.b, L = this.L; this.gust(dt); this.in = input.steer; this.tilt = input.tilt || 0; this.pullDn = !!input.boost || this.t - (this.flare_ ?? -9) < 1.3; this.rush = 0; if (b.ground) { b.ground += dt; b.vx *= exp(-dt * 6); b.vz *= exp(-dt * 6); b.x += b.vx * dt; b.z += b.vz * dt; return; }
      this.sub(dt, (h) => this.phys(h)); const a = this.agl; this.v = hypot(b.vx, b.vy, b.vz); this.label = `${round(max(0, a))} m`;
      for (; this.ri < this.rings.length && this.rings[this.ri].y > b.y; this.ri++) { const r = this.rings[this.ri], d = hypot(b.x - r.x, b.z - r.z); if (d < r.r) { r.ok = this.t; this.passed++; this.gain(d < 3 ? 60 : 40, d < 3 ? '正中環心' : '穿環', 330, GOLD, 44); S.good(); this.haptic(HP.pick()); this.onRing(r); } else { r.miss = 1; this.combo = this.chain = 0; } }
      if (!b.open) { if (abs(b.spin) > 2 * PI) { b.spin = 0; this.gain(18, '空中轉體', 440, CYAN, 34); } if (a < 330) { this.pull(); if (a < 320) this.pop('自動開傘', W / 2, 360, CYAN, 36); } } if (a < .4) this.touchDown(); if (this.time < 1 && !b.ground) this.time = 1; // 還沒落地就不結束
      this.air(this.v, b.open ? .55 : 1.25); if (this.hum) { const k = clamp(this.v / 75, 0, 1); this.hum(46 + k * 30, b.open ? .03 + abs(b.bank) * .1 : k * .34 * (.7 + .3 * sin(this.t * 37)), 150 + k * 120, b.open ? .02 : k * .2); } if (!b.open) this.shake = max(this.shake, clamp((this.v - 45) / 40, 0, 1) * 5);
    }
    phys(h) {
      const b = this.b, m = 88, rho = 1.225 * exp(-b.y / 8500), wd = this.wind;
      if (!b.open) { // 平趴 CdA 0.62、頭朝下 0.27：終端速度約 53 與 80 公尺／秒
        const t = this.tilt, st = this.in, cda = lerp(lerp(.62, .27, max(0, -t)), .8, max(0, t)), vx = b.vx - wd[0], vz = b.vz - wd[2], v = hypot(vx, b.vy, vz), q = .5 * rho * v, sp = clamp(-b.vy / 50, .15, 1.4), ax = st * 7.5 * sp, az = (t < 0 ? -t * 6.5 : -t * 5) * sp; b.vx += (-q * .95 * vx / m + ax) * h; b.vz += (-q * .95 * vz / m + az) * h; b.vy += (-G0 - q * cda * b.vy / m) * h; b.bank += (st * .75 - b.bank) * (1 - exp(-h * 6)); b.pit += ((t < 0 ? t * 1.05 : t * .5) - .08 - b.pit) * (1 - exp(-h * 5));
        const ws = 6 + 4.5 * (this.twirl?.p ?? .5), w = this.twirl ? this.twirl.k * ws : 0; if (this.twirl && (this.twirl.left -= ws * h) < 0) this.twirl = null; b.wy += (w - b.wy) * (1 - exp(-h * 10)); b.yaw += b.wy * h; b.spin += b.wy * h; if (!this.twirl) b.yaw += clamp(-wrap(b.yaw) * 2, -2, 2) * h;
      } else { // 傘：平常滑翔比約 2.7；往前壓加速下降、往後拉煞車；落地前全拉會短暫浮起來，拉太久就失速
        b.open = min(1, b.open + h / 2.1); const k = b.open, t = this.tilt, pull = this.pullDn ? 1 : 0; b.brake += (pull - b.brake) * (1 - exp(-h * 5)); b.flare = clamp(b.flare + (pull ? -h / 1.9 : h / 4), 0, 1); const f = b.brake, st = this.in; let vf = 11.5 + max(0, -t) * 5.5 - max(0, t) * 4 - f * 7, vd = 5.2 + max(0, -t) * 6.5 - max(0, t) * 1.2 - f * (b.flare > .05 ? 4.3 : -5) + b.bank * b.bank * 9; b.wy += (st * 1.25 * (1 - f * .5) - b.wy) * (1 - exp(-h * 2.6)); b.yaw += b.wy * h * k; b.bank += (st * .8 - b.bank) * (1 - exp(-h * 3)); b.pit += ((t < 0 ? t * .25 : f * .3) - b.pit) * (1 - exp(-h * 3)); const r = 1 - exp(-h * lerp(2.4, 1.5, k)), lo = lerp(.5, 1, k); b.vx += (sin(b.yaw) * vf * lo + wd[0] * .55 - b.vx) * r; b.vz += (cos(b.yaw) * vf * lo + wd[2] * .55 - b.vz) * r; b.vy += (-vd - b.vy) * r; }
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    }
    touchDown() {
      const b = this.b, L = this.L, wet = L.s.water && L.base(b.x, b.z) < L.s.water.y - .1, d = hypot(b.x - this.spot[0], b.z - this.spot[2]), v = -b.vy; b.ground = .01; b.y = max(L.h(b.x, b.z), wet ? L.s.water.y : -1e9); const near = d < 2.5 ? 400 : round(300 * exp(-d / 26)), soft = v < 2.4 ? 100 : v < 4 ? 50 : 0; this.score += near + soft; b.vy = 0; this.time = 3.4; this.done = true; const s = wet ? '落水了' : d < 2.5 ? '正中靶心！' : d < 12 ? '落在靶上' : d < 40 ? '差一點點' : '平安落地'; this.pop(`${s} +${near + soft}`, W / 2, 280, d < 12 && !wet ? GOLD : CYAN, 66); if (soft) this.pop(soft > 60 ? '輕輕落地 +100' : '穩穩落地 +50', W / 2, 370, MINT, 40); this.note = `離靶心 ${d.toFixed(1)} 公尺`; if (wet) S.splash(); else { S.thud(); if (d < 12) S.end(); } this.shake = 6 + v; this.haptic(v < 3 ? HP.dull() : HP.crash()); this.onLand(clamp(v / 8, 0, 1), d < 12);
    }
    hud(c) { super.hud(c); if (!this.b || this.phase === 'pick') return; const b = this.b, a = this.agl; if (b.ground) return; this.gauge(c, (this.v || 0) * 3.6, 'km/h'); if (!b.open) text(c, `穿環 ${this.passed}／${this.rings.length}`, 40, 206 + (this.chain > 1 ? 34 : 0), 26, '#fff', 'left'); else { const d = hypot(b.x - this.spot[0], b.z - this.spot[2]); text(c, `離靶心 ${round(d)} m`, W - 40, 690, 28, CYAN, 'right'); if (a < 14) text(c, b.brake > .5 ? '很好，撐住' : this.pads ? '扳機全拉！' : '按住 Shift 全拉！', W / 2, 230, 48, GOLD); } if (!b.open && a < 900) text(c, this.pads ? '按扳機開傘' : '空白鍵開傘', W / 2, 220, 48, sin(this.t * 10) > 0 ? GOLD : '#fff'); else if (this.t < 14 && this.hold <= 0 && !b.open) text(c, this.pads ? '往前壓頭朝下加速，左右斜移動，穿過光環' : '↓ 頭朝下加速，← → 移動，穿過光環', W / 2, 260, 32, GOLD); else if (b.open && b.open < 1) text(c, this.pads ? '左右斜轉彎，往前壓下降快、往後拉慢' : '← → 轉彎，↓ 快、↑ 慢，飛向靶心', W / 2, 260, 32, GOLD); }
  }

  Object.assign(root.Kit, { Kayak, Surf, Wing, Dive, Wave }); const G = root.Games, { tower, saber, run, ...more } = G; for (const k in G) delete G[k];
  Object.assign(G, { tower, saber, run,
    board: { swing: 'dial', make: () => new Down('board'), icon: '🏂', name: '極限滑板', move: '傾斜＋跳', leak: .04, sideways: true, how: '左右斜切彎，按住扳機（橫握用 SL／SR）蹲低、放開起跳，空中揮手翻跟斗、轉體', howUp: '左右轉手腕切彎，按住扳機蹲低、放開起跳，空中揮手翻跟斗、轉體', keys: '← → 轉彎 · 按住 Shift 蹲低放開起跳 · W 跳 · 空中方向鍵翻轉 · 空白鍵衝刺', par: 1500 },
    mtb: { swing: 'dial', make: () => new Down('mtb'), icon: '🚵', name: '百岳下坡車', move: '傾斜＋跳', leak: .04, sideways: true, how: '橫握手把當龍頭，左右斜轉彎，往上甩跳起來，按 SL／SR 煞車甩尾；綁腿踩踏會更快', howUp: '左右轉手腕當龍頭，往上甩跳起來，扳機煞車甩尾；綁腿踩踏會更快', keys: '← → 轉彎 · W 跳 · Shift 煞車甩尾 · 空中方向鍵翻轉 · 空白鍵衝刺', par: 1400 },
    moto: { swing: 'dial', make: () => new Down('moto'), icon: '🏍️', name: '山城飛車', move: '油門＋傾斜', leak: .04, sideways: true, how: '橫握手把當龍頭，按住 SL／SR 催油門，左右斜過彎，往上甩飛越石階', howUp: '左右轉手腕當龍頭，按住扳機催油門，往上甩飛越石階', keys: '← → 轉彎 · 按住 Shift 催油門 · W 跳 · 空中方向鍵翻轉 · 空白鍵衝刺', par: 1500 },
    kayak: { swing: 'dial', make: () => new Kayak(), icon: '🛶', name: '急流划槳', move: '左右划', leak: .04, how: '兩支手把像拿槳左右輪流划；一支就左右來回壓，連划同一邊會轉彎', keys: '← 左槳 · → 右槳 · 空白鍵自動換邊 · Shift 煞車', par: 1000 },
    surf: { swing: 'dial', make: () => new Surf(), icon: '🏄', name: '大浪衝浪', move: '傾斜壓板', leak: .04, sideways: true, how: '往左斜切上浪頂、往右斜衝下來加速，扳機壓低等浪蓋過來進管，浪頂往上揮起飛', keys: '← 切上浪頂 · → 衝下來 · Shift 壓低進管 · W 起飛', par: 900 },
    wing: { make: () => new Wing(), icon: '🦅', name: '飛鼠裝', move: '側傾滑翔', leak: .04, how: '手把當身體：左右斜轉彎，前端往下俯衝、往上拉高，貼著山壁飛分數高', keys: '← → 轉彎 · ↓ 俯衝 · ↑ 拉高 · Shift 收翼加速', par: 1300 },
    dive: { swing: 'dial', make: () => new Dive(), icon: '🪂', name: '高空跳傘', move: '姿勢控制', leak: .04, how: '左右斜移動、前端往下頭朝下加速，穿過光環；按扳機開傘，落地前再按住扳機', keys: '← → 移動 · ↓ 加速 · ↑ 減速 · 空白鍵開傘 · Shift 煞車落地', par: 900 } }, more);
  for (const k of ['board', 'mtb', 'moto', 'kayak', 'surf', 'wing', 'dive']) G[k].land = true; // 用地形引擎的：再玩一次就留著，不用重蓋
})(window);
