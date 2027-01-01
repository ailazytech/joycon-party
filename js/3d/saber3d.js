// 光劍夜斬的場景、鏡頭與特效。規則在 Kit.Saber
(function (root) {
  'use strict';
  const { text, clamp, W, H, rand } = root.Kit, G = root.Gfx, { mat, basis } = G, PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k;
  const ROT = { up: 0, right: -PI / 2, down: PI, left: PI / 2 }, COL = { L: [1, .07, .13], R: [.07, .38, 1] }, SPEED = 11, STREET = 9, NEARZ = 1.45;
  const wrap = (v, n) => ((v % n) + n) % n, hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
  const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);

  // 夜市參道：兩側町屋與攤位、鳥居、燈籠串、石燈籠、櫻花樹、遠方的塔。d＝走了多遠
  function street(d, t, beat = 0, back = 0) { // back＝鏡頭後面也要多鋪幾格
    G.env = G.TOWN;
    const each = (gap, far, f) => { const first = Math.floor(d / gap) - back; for (let i = first; i * gap - d < far; i++) f(i, i * gap - d + 1); };
    G.draw('ground', mat(0, 0, 0), { ray: 0 });
    each(6.6, 44, (i, z) => { for (const q of [-1, 1]) { const n = i * 2 + q, s = hash(n); if (s < .78) G.draw('house', mat(q * 4.9, 0, z + 3, 0, q > 0 ? 0 : PI), { seed: s }); else { G.draw('cherry', mat(q * 5.6, 0, z + 2.4, 0, s * 40, 0, 1 + s * .2), { seed: s }); G.draw('stoneLamp', mat(q * 4.1, 0, z + 4.6), { seed: s }); if (z < 20) G.light([q * 4.1, 1.13, z + 4.6], [q * 4.1, 1.15, z + 4.6], [1.2, .7, .3], 3, 0, .6); } } });
    each(5.2, 30, (i, z) => { for (const q of [-1, 1]) { const s = hash(i * 7 + q * 3.3); if (s < .62) { G.draw('stall', mat(q * 3.15, 0, z + 2 + s, 0, q > 0 ? 0 : PI), { seed: s }); if (z > -1 && z < 12) G.light([q * 3, 1.8, z + 1.3 + s], [q * 3, 1.8, z + 2.7 + s], [2.1, 1.05, .42], 3.6, 0, .35); } } });
    each(15.6, 48, (i, z) => G.draw('torii', mat(0, 0, z + 5), { seed: hash(i) }));
    each(5.2, 34, (i, z) => { G.draw('rope', mat(0, 3.95, z + .4), {}); for (let k = -2; k <= 2; k++) { const s = hash(i * 5 + k), x = k * 1.35, y = 3.95 + x * x * .035 - .46, w = Math.sin(t * 1.3 + s * 20) * .09; G.draw('lantern', mat(x + w * .3, y, z + .4, w, 0, w), { seed: s, glow: .85 + beat * .6 }); } if (z > -2 && z < 17) G.light([-2, 3.5, z + .4], [2, 3.5, z + .4], [2.6 + beat, .72 + beat * .25, .2], 6.5, 0, .12); });
    G.draw('pagoda', mat(-17, -.5, 62, 0, .5, 0, 1.5), { ray: 0 }); G.draw('pagoda', mat(24, -.5, 78, 0, 1.1, 0, 1.25), { ray: 0 });
  }

  class Saber3D extends root.Kit.Saber {
    constructor() { super(); this.trails = {}; this.fx3 = []; this.halves = []; this.punch = 0; this.kick = [0, 0]; this.flash = 0; this.ca = 0; this.wave = null; this.last3 = 0; this.heat = 0; }
    add3(kind, p, x, y, color, life, power = 1) { if (this.fx3.length < 200) this.fx3.push({ kind, p, x, y, color, life, power, t: 0, seed: Math.random() }); }
    ring(p, size, color, life = .5, power = 2, flat = false) { this.add3(1, p, [size, 0, 0], flat ? [0, 0, size] : [0, size, 0], color, life, power); }
    onCut(b, o, v, speed, good, pw = clamp((speed - 150) / 900, 0, 1)) {
      const l = Math.hypot(...v) || 1, d = [v[0] / l, v[1] / l, 0], n = [-d[1], d[0], 0], p = [o.x, o.y, clamp(this.z(o), .95, 1.8)], c = o.bomb ? [1, .35, .08] : COL[o.h], k = .4 + pw * 1.05;
      if (o.bomb) { this.boom(p, [1, .4, .1], 1.4); return; }
      const r = ROT[o.dir], loc = [Math.cos(r) * n[0] + Math.sin(r) * n[1], -Math.sin(r) * n[0] + Math.cos(r) * n[1], 0]; // 切面換到方塊自己的座標
      for (const q of [-1, 1]) this.halves.push({ p: [...p], v: [n[0] * q * (1.1 + k) + d[0] * 1.6 * k, n[1] * q * (1.1 + k) + d[1] * 1.6 * k + .6, 1.2 + k * 1.5], r, w: [rand(-3, 3), rand(-3, 3), q * rand(2, 6)], a: [0, 0, 0], clip: [loc[0] * q, loc[1] * q, 0, 0], c, t: 0, hold: good ? .035 + pw * .055 : .02 }); // hold：切開的瞬間兩半還黏著
      const len = .55 + k * .8, up = [n[0] * .3, n[1] * .3, 0]; this.add3(0, [p[0], p[1], p[2] - .12], [d[0] * len, d[1] * len, 0], up, c, .2 + pw * .16, good ? 1.8 + pw * 3 : .8); this.add3(2, [p[0], p[1], p[2] - .16], [d[0] * .62, d[1] * .62, 0], [n[0] * .42, n[1] * .42, 0], c, .22, good ? 1.7 : .6); if (good) { this.add3(9, [p[0], p[1], p[2] - .14], [d[0] * len, d[1] * len, 0], [n[0] * len * .45, n[1] * len * .45, 0], c, .12 + pw * .06, 1 + pw * 1.6); (this.film ||= new root.Kit3.Stage()).lamp(p, c.map((x) => x * (3 + pw * 5) + .4), 2 + pw * 1.4, .16); } if (good) this.ring([p[0], p[1], p[2] - .05], .55 + k * .25, c, .38, 1.5);
      if (good && pw > .75) { this.ring([p[0], p[1], p[2] - .08], .9 + pw * .5, [1, 1, 1], .26, 1.8); this.punch = Math.max(this.punch, .16 * pw); G.emit(40, p, { dir: [d[0] * 2, d[1] * 2, -.1], spread: .25, speed: 9, life: .35, size: .008, color: [9, 9, 9], g: 2, stretch: .05 }); } // 重砍才有的白光與鏡頭一頓
      G.emit(good ? 40 + Math.round(pw * 170) : 24, p, { dir: [d[0] * 1.4, d[1] * 1.4 + .25, -.25], spread: .75, speed: 3 + k * 3.4, life: .85, size: .011, color: [c[0] * 7 + 1.4, c[1] * 7 + 1.2, c[2] * 7 + 1.2], g: 6, stretch: .02 }); G.emit(20, p, { dir: d, spread: .8, speed: 1.1, life: 1, size: .17, color: c.map((x) => x * .35 + .06), g: -.25, stretch: 0, kind: 1, jitter: .1 });
      this.kick = [this.kick[0] + d[0] * .034 * pw, this.kick[1] + d[1] * .034 * pw]; this.ca = Math.max(this.ca, .12 + .75 * pw); if (good && this.combo > 0 && this.combo % 10 === 0) { this.ring([0, .05, 2.4], 4.5, [1, .7, .25], .8, 2.4, true); G.emit(200, [0, .2, 2.4], { dir: [0, 1.2, 0], spread: .9, speed: 5, life: 1.4, size: .013, color: [8, 4.5, 1.4], jitter: 1.6 }); this.punch = .5; }
    }
    boom(p, c, s = 1) { this.ring(p, 1.7 * s, c, .6, 3); this.ring([p[0], .04, p[2]], 3.2 * s, c, .8, 2, true); this.add3(5, p, [1.4 * s, 0, 0], [0, 1.4 * s, 0], c, .35, 6); for (let i = 0; i < 3; i++) { const a = rand(0, PI); this.add3(2, p, [Math.cos(a) * 1.7 * s, Math.sin(a) * 1.7 * s, 0], [-Math.sin(a) * .9 * s, Math.cos(a) * .9 * s, 0], c, .4, 4); } G.emit(700, p, { speed: 9 * s, life: 1.3, size: .017, color: c.map((v) => v * 9 + 1), g: 5, stretch: .022 }); G.emit(70, p, { speed: 3 * s, life: 1.6, size: .42 * s, color: c.map((v) => v * .28 + .05), g: -.5, stretch: 0, kind: 1, jitter: .2 }); this.punch = 1; this.flash = .22; this.ca = 2; this.wave = { p, t: 0, s }; }
    onBossHit(b, o, x, y, pw = .5, v = [rand(-1, 1), rand(-1, 1)]) { const c = COL[b.hand], d = norm([v[0], v[1], 0]); this.heat = Math.min(1, this.heat + .09); this.bossHit = 1; this.add3(0, [x, y, NEARZ - .1], [d[0] * (.9 + pw * .8), d[1] * (.9 + pw * .8), 0], [-d[1] * .5, d[0] * .5, 0], c, .3, 1.6 + pw * 2); this.add3(2, [x, y, NEARZ - .2], [.6, 0, 0], [0, .6, 0], [1, .75, .4], .2, 1.2); G.emit(40 + Math.round(pw * 110), [x, y, NEARZ - .1], { dir: [d[0], d[1] + .3, -.5], spread: .9, speed: 7, life: .7, size: .009, color: [6, 3, .9], stretch: .02 }); this.punch = Math.max(this.punch, .15 + pw * .35); this.ca = Math.max(this.ca, .3 + pw * .6); this.kick = [this.kick[0] + d[0] * .02 * pw, this.kick[1] + d[1] * .02 * pw]; }
    onBossEnd(o) { this.boom([0, 1.35, 1.9], [1, .5, .15], 1.7); G.emit(1000, [0, 1.35, 2.4], { speed: 7, life: 2.6, size: .014, color: [7, 3, .9], g: 1.2, drag: 1.6, jitter: .45, stretch: .01 }); this.heat = 0; this.bossSeen = false; }
    onUlt() { (this.film ||= new root.Kit3.Stage()).nova([0, .02, 9.5], 3.6, [.5, .32, 1], 'bolt', { life: 2, sky: 1, crawl: 5 }); this.punch = 1.2; this.flash = .5; this.ca = 2.4; this.wave = { p: [0, 1.3, 3], t: 0, s: 1.6 }; this.add3(4, [0, .03, 2.6], [2.7, 0, 0], [0, 0, 2.7], [1, .62, .2], 1.7, 2); this.add3(4, [0, 1.6, 6], [2.6, 0, 0], [0, 2.6, 0], [.45, .6, 1], 1.7, 1.6); G.emit(900, [0, .1, 3.6], { dir: [0, 1.6, 0], spread: .7, speed: 6, life: 1.8, size: .013, color: [8, 4.6, 1.5], g: -1, jitter: 2.2 }); }
    onUltHit(o, i) { const p = [o.x || 0, o.y || 1.35, Math.max(1, this.z(o))], a = rand(-.9, .9) + (i % 2 ? PI / 2 : 0), c = i % 2 ? [.35, .6, 1] : [1, .6, .2], L = 1.8; this.add3(0, p, [Math.cos(a) * L, Math.sin(a) * L, 0], [-Math.sin(a) * .5, Math.cos(a) * .5, 0], c, .4, 3.6); const top = [rand(-2.5, 2.5), 4.6, p[2] + 1]; this.film.bolt(top, p, [.5, .6, 1], .4, 4); G.emit(110, p, { speed: 6, life: 1, size: .013, color: c.map((v) => v * 8 + 1) }); this.kick = [rand(-.03, .03), rand(-.03, .03)]; this.ca = 1; }

    draw(c) {
      c.clearRect(-80, -80, W + 160, H + 160);
      const t = this.t, dt = clamp(t - this.last3, 0, .05); this.last3 = t; const k = Math.exp(-dt * 9), beat = Math.pow(1 - (t / this.beat % 1), 3), dist = t * SPEED * .55, hot = clamp(this.combo / 30, 0, 1), E = clamp(this.energy, 0, 1);
      this.punch *= Math.exp(-dt * 4.5); this.kick = this.kick.map((v) => v * k); this.flash *= Math.exp(-dt * 7); this.ca *= Math.exp(-dt * 5); this.bossHit = (this.bossHit || 0) * k; if (this.wave && (this.wave.t += dt * 1.5) > 1) this.wave = null;
      root.Kit3.world('neon', dist, t, { beat });
      // 方塊、炸彈、頭目
      for (const o of this.items) {
        const z = this.z(o); if (z > 34 || (z < .3 && !o.boss)) continue; const fade = clamp((z - 27) / 7, 0, 1);
        if (o.boss) { this.boss3(o, z, t, dt); continue; }
        if (o.bomb) { G.draw('bomb', mat(o.x, o.y + Math.sin(t * 4 + o.at) * .03, z, t * 1.3, t * 1.7, 0), { fade, glow: .6 + beat }); if (z < 12) G.light([o.x, o.y, z], [o.x, o.y + .01, z], [2.2, .45, .08], 2.2, 0, 1); continue; }
        const col = COL[o.h], spin = clamp((z - 9) / 12, 0, 1); G.draw('block', mat(o.x, o.y + spin * .5, z, 0, spin * spin * 3, ROT[o.dir] + spin * 2.2), { tint: col, fade, glow: 1 + beat * .7, seed: hash(o.at) }); if (z < 7) G.light([o.x, o.y, z - .2], [o.x, o.y + .01, z - .2], col.map((v) => v * .8), 1.7, 0, .25);
        if (z < 14 && Math.random() < dt * 24) G.emit(1, [o.x, o.y, z + .15], { dir: [0, 0, 1], spread: .4, speed: 1, life: .5, size: .012, color: col.map((v) => v * 4 + .3), g: 0, jitter: .14 });
      }
      this.halves = this.halves.filter((h) => { const real = dt; { const dt = h.hold > 0 ? real * .08 : real; h.hold -= real; h.t += dt; for (let i = 0; i < 3; i++) { h.p[i] += h.v[i] * dt; h.a[i] += h.w[i] * dt; } h.v[1] -= 8 * dt; } if (h.p[1] < .15 && h.v[1] < 0) { h.p[1] = .15; h.v[1] *= -.35; h.v[0] *= .7; } h.p[2] -= SPEED * .25 * dt; const f = clamp((h.t - .45) / .55, 0, 1); G.draw('block', mat(...h.p, h.a[0], h.a[1], h.r + h.a[2]), { tint: h.c, clip: h.clip, fade: f, glow: 1.4, hit: Math.max(0, .2 - h.t * 1.5) }); return h.t < 1; });
      // 光劍本體與刀光
      for (const b of Object.values(this.blades)) {
        const h = this.hand(b.hand), sd = this.shown(b), d = [sd.x, sd.y, sd.z], y = norm(d), ref = Math.abs(y[1]) > .95 ? [0, 0, 1] : [0, 1, 0], x = norm(cross(ref, y)), z = cross(x, y), p = [h.x, h.y, h.z], pw = this.force(b, b.speed || 0), sp = clamp((b.speed || 0) / 1100, 0, .7) + pw * .6, col = COL[b.hand].map((v, i) => lerp(v, [1, .62, .16][i], hot * .35 + (this.ult > 0 ? .5 : 0))), fl = .92 + .08 * Math.sin(t * 70), M = (s) => basis(x.map((v) => v * s), y, z.map((v) => v * s), p);
        G.draw('hilt', M(1), {}); G.draw('saber', M(1 + E * .35), { tint: col.map((v) => v * .9 + .1), glow: (1.25 + sp * .5 + E * .5) * fl, ray: 1 }); const a = add(p, y, .08), e = add(p, y, .98); G.light(a, e, col.map((v) => v * (2.3 + sp * 2.4 + E * 1.6) * fl), 5.5, 1, 1.1);
        const T = this.trails[b.hand] ||= []; T.length = Math.max(0, T.length - (b.tip ? 1 : 0)); for (const f of b.fresh || []) { if (T.length && f.t - T[T.length - 1].t < .009) continue; const u = norm([f.d.x, f.d.y, f.d.z]); T.push({ a: add(p, u, .16), b: add(p, u, .98), t: f.t }); } T.push({ a: add(p, y, .16), b: e, t: Math.max(t, T.length ? T[T.length - 1].t : 0) }); b.tip = true; const keep = .11 + pw * .1; while (T.length > 3 && t - T[0].t > keep) T.shift(); const cr = (q, w, r, s, u) => q.map((v, i) => { const A = v, B = w[i], C = r[i], D = s[i]; return B + .5 * u * (C - A + u * (2 * A - 5 * B + 4 * C - D + u * (3 * (B - C) + D - A))); }), power = .8 + sp * 3.6, fine = T.length > 12 ? 2 : 4; // 樣條補間，揮再快也是圓弧
        for (let i = 0; i < T.length - 1; i++) { const P0 = T[Math.max(0, i - 1)], P1 = T[i], P2 = T[i + 1], P3 = T[Math.min(T.length - 1, i + 2)]; let la = P1.a, lb = P1.b; for (let s = 1; s <= fine; s++) { const u = s / fine, na = cr(P0.a, P1.a, P2.a, P3.a, u), nb = cr(P0.b, P1.b, P2.b, P3.b, u), ag = (q) => clamp((t - lerp(P1.t, P2.t, q)) / keep, 0, 1); G.quad(la, lb, nb, na, ag((s - 1) / fine), ag(u), col, power * clamp(sp * 1.6, .1, 1.2)); la = na; lb = nb; } }
        if (sp > .45) G.emit(Math.ceil(sp * 3), add(p, y, rand(.5, .98)), { dir: [0, .2, 0], spread: 1, speed: 1.1, life: .5, size: .008, color: col.map((v) => v * 6 + .6), g: 1, jitter: .03 }); if (E >= 1 && Math.random() < dt * 50) G.emit(1, add(p, y, rand(.1, .95)), { dir: [0, 1, 0], spread: .3, speed: 1.2, life: .7, size: .012, color: [7, 4, 1], g: -1 });
      }
      this.fx3 = this.fx3.filter((f) => { f.t += dt / f.life; if (f.t >= 1) return false; G.fx(f.kind, f.p, f.x, f.y, f.color, f.t, f.power, f.seed); return true; });
      const wv = this.wave, eye = [this.kick[0] + Math.sin(t * .7) * .012, 1.45 + this.kick[1] + Math.sin(t * 1.9) * .008, -this.punch * .06], sh = root.Kit.jolt(this.shake); let wave = [0, 0, 0, 0]; if (wv) { const z = wv.p[2] + .2; wave = [.5 + wv.p[0] / z * .484, .458 - (wv.p[1] - 1.45) / z * .861, wv.t, (1 - wv.t) * wv.s]; }
      const film = this.film ||= new root.Kit3.Stage(); film.step(t); film.volts(dt, SPEED * .25 * dt); G.end(film.film({ eye: [eye[0] + sh[0] * .034, eye[1] + sh[1] * .034, eye[2]], at: [this.kick[0] * 2.2, 1.45 + this.kick[1] * 2.2, 10], roll: -this.kick[0] * .5, zoom: 1 - this.punch * .035, t, dt, scroll: dist, moved: SPEED * .55 * dt, energy: E, blur: this.punch * .02 + (this.ult > 0 ? .012 : 0), ca: this.ca + (this.ult > 0 ? .5 : 0), flash: this.flash * .3, vignette: .8 + (this.ult > 0 ? .5 : 0), wave }, dt));
      this.hud(c); if (this.t < 5) text(c, this.hands && this.hands.length > 1 ? '紅色左手、藍色右手，照箭頭方向砍過去！' : '照箭頭方向砍過去！', W / 2, 200, 36, '#ffe45c');
    }
    boss3(o, z, t, dt) {
      const zz = Math.max(NEARZ + .75, z), fight = z <= NEARZ, name = o.s === '👺' ? 'tengu' : 'oni', tint = o.s === '🐲' ? [.05, .16, .85] : [.85, .06, .035], j = (this.bossHit || 0) * .05, s = .52, ry = Math.sin(t * 1.7) * .16 + rand(-j, j), y = 1.38 + Math.sin(t * 2.4) * .05;
      if (!this.bossSeen) { this.bossSeen = true; this.heat = 0; } G.draw(name, mat(o.x + rand(-j, j), y + rand(-j, j), zz, Math.sin(t * 2.1) * .07 - (this.bossHit || 0) * .22, ry, Math.sin(t * 1.3) * .06, s), { tint, fade: clamp((z - 24) / 9, 0, 1), hit: (this.bossHit || 0) * .22, heat: this.heat });
      G.light([o.x - .8, y + .7, zz - .9], [o.x + .8, y + .7, zz - .9], [1.5, .9, .65], 3.2, 0, 0); G.light([o.x, y - .2, zz + .5], [o.x, y + .5, zz + .5], tint.map((v) => v * 5), 3.5, 0, 1.2);
      if (Math.random() < dt * 70) for (const q of [-1, 1]) G.emit(1, [o.x + q * .15, y + .06, zz - .42], { dir: [q * .3, .9, -.2], spread: .3, speed: .9, life: .7, size: .03, color: [5, 1.6, .3], g: -1.2, jitter: .02, stretch: .03 }); if (fight && Math.random() < dt * 60) G.emit(1, [o.x + rand(-.6, .6), y - .6, zz], { dir: [0, 1, 0], spread: .3, speed: 1.4, life: 1, size: .014, color: [6, 2.2, .5], g: -1 });
      if (fight) this.bossText = o.hits;
    }
  }
  root.Kit.Saber3D = Saber3D; root.Kit.street = street; root.Games.saber.make = () => new Saber3D();
  // 大廳背景：慢慢走過同一條街
  root.drawBackdrop = (c, t) => { c.clearRect(0, 0, W, H); const dt = clamp(t - (root.drawBackdrop.t || t), 0, .05); root.drawBackdrop.t = t; street(t * .7, t, 0); G.end({ eye: [Math.sin(t * .13) * .5, 1.6, 0], at: [Math.sin(t * .1) * 1.2, 1.9, 10], t, dt, scroll: t * .7, moved: .7 * dt, vignette: 1 }); };
})(window);
