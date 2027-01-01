// 攤位四款的畫面：太鼓、擺姿勢、打地鼠、切水果
(function (root) {
  'use strict';
  const { text, clamp, W, H, look, rand, arrow, DEG, HEAVY } = root.Kit, G = root.Gfx, K = root.Kit3, { mat } = G, { add, sub, norm, mix, lerp, rgb } = K, PI = Math.PI;
  const RED = [1, .07, .13], BLUE = [.07, .38, 1], GOLD = [1, .62, .16], SKIN = [.8, .5, .34];
  const slab = (x, y, z, a, b, d, tint, o) => G.draw('slab', mat(x, y, z, 0, 0, 0, a, b, d), { tint, ...o });

  // ── 太鼓：音符沿著光軌飛向兩個大鼓 ──
  const DX = .62, DZ = 1.75, DY = .98, NS = 6.2;
  class Drum3D extends K.Mix(root.Kit.Drum) {
    pop(s, x, y, ...r) { super.pop(s, x === 300 ? W / 2 : x, x === 300 ? 300 : y, ...r); }
    event(e) {
      const j = [...this.judge], notes = [...this.notes]; super.event(e); const n = notes.find((q) => !this.notes.includes(q)), sg = this.sg; if (!n || this.judge[2] !== j[2]) return; const good = this.judge[0] > j[0], c = n.side < 0 ? RED : BLUE, p = [n.side * DX, DY + .06, DZ];
      sg.ring(p, good ? .95 : .6, c, .4, good ? 2.4 : 1.4, true); if (good) sg.ring(p, 1.5, GOLD, .55, 1.2, true); const pw = this.pw ?? .5; this.beatK = pw; sg.hit([p[0], p[1] + .1, p[2] - .06], good ? GOLD : c, (good ? .2 : .04) + pw * .6, { dir: [0, 1, .1], size: .7, feel: .3 }); if (pw >= HEAVY) sg.ring([p[0], .05, p[2]], 1.2 + pw, c, .5, 1.4, true); G.emit((good ? 6 : 2) + pw * 22, p, { dir: [0, 1, 0], spread: .5, speed: .9 + pw * 2.2, life: .7, size: .012, color: [1.8, 1.6, 1.3], g: 5, stretch: 0, jitter: .3 }); /* 鼓面震起來的粉塵 */
      if (this.combo > 0 && this.combo % 10 === 0) for (let i = 0; i < 3; i++) { const q = [rand(-4, 4), rand(4, 6), rand(9, 13)], k = [RED, BLUE, GOLD][i]; sg.ring(q, 2.4, k, .7, 2.4); G.emit(320, q, { speed: 7, life: 1.5, size: .035, color: k.map((v) => v * 9 + .8), g: 2.5, stretch: .02 }); } // 連擊煙火
    }
    draw(c) {
      this.begin(c); const t = this.t, sg = this.sg, beat = Math.pow(1 - (t / (this.eighth * 2) % 1), 3), hot = clamp(this.combo / 30, 0, 1);
      for (const s of [-1, 1]) {
        const col = s < 0 ? RED : BLUE, on = clamp(1 - (t - this.hitAt[s < 0 ? 0 : 1]) / .16, 0, 1), x = s * DX; const bk = this.beatK ?? .5; G.draw('taiko', mat(x, DY - .66 - on * .07 * bk, DZ, -.12, 0, on * Math.sin(t * 70) * .012 * bk, 1.12, 1.12 * (1 - on * .1 * bk), 1.12), { hit: on * .14 * bk }); G.fx(1, [x, DY + .05, DZ - .02], [.5 + beat * .05, 0, 0], [0, 0, .5 + beat * .05], col, .32 - on * .15, 1.5 + on * 3 + beat, 0); G.light([x - .2, DY + .5, DZ - .3], [x + .2, DY + .5, DZ - .3], [1.6 + col[0] * on * 5, 1.4 + col[1] * on * 5, 1.3 + col[2] * on * 5], 2, 0, 0);
        for (let i = 0; i < 9; i++) { const z = DZ + .6 + i * 2.2, y = DY + .02; G.quad([x - .33, y, z], [x - .29, y, z], [x - .29, y, z + 2], [x - .33, y, z + 2], .25, .25, col, .8 + beat * .8); G.quad([x + .29, y, z], [x + .33, y, z], [x + .33, y, z + 2], [x + .29, y, z + 2], .25, .25, col, .8 + beat * .8); } G.light([x, DY, 4], [x, DY, 13], col.map((v) => v * (1.6 + beat * 1.4)), 3.4, 0, .22);
        // 鼓棒與手
        const down = on > 0 ? Math.sin(Math.min(1, (1 - on) * 1.6 + .35) * PI) : 0, hand = [x + s * .34, DY + .42 - down * .2, .92], tip = [x + s * .03, DY + .72 - down * .64, DZ - .1]; K.bone(hand, tip, .021, { tint: [.75, .5, .25] }); G.draw('ball', mat(...tip, 0, 0, 0, .06), { tint: [.85, .6, .32] }); K.fpArm(hand, [x + s * .55, .85, .3], rgb(look().main), s); if (down > .1) sg.trail('d' + s, tip, mix(tip, hand, .3), t, col, 2.4, .12);
      }
      for (const n of this.notes) { const u = (n.at - t) * NS, z = DZ + u; if (z > 24 || z < 1) continue; const col = n.side < 0 ? RED : BLUE, y = DY + .16 + Math.max(0, u) * .012, x = n.side * DX, f = clamp((z - 19) / 5, 0, 1); G.draw('orb', mat(x, y, z, 0, 0, 0, .58, .2, .58), { tint: col, fade: f }); G.draw('glow', mat(x, y + .05, z, 0, 0, 0, .3, .16, .3), { tint: mix(col, [1, 1, 1], .3), glow: .9 + beat * .5, fade: f, ray: 0 }); G.fx(1, [x, y, z], [.36, 0, 0], [0, 0, .36], col, .25, 1.6 * (1 - f), 0); }
      if (hot > .3 && Math.random() < hot * .9) for (const s of [-1, 1]) G.emit(2, [s * (DX + .55), .5, DZ + rand(-.3, .3)], { dir: [0, 1, 0], spread: .25, speed: 2.4, life: .9, size: .03, color: [7, 2.6, .5], g: -1.5, jitter: .05 });
      K.world('stage', 0, t, { beat, hot }); sg.end({ eye: [0, 1.95, -.25], at: [0, .72, 5], scroll: 0, vignette: .85, energy: hot }, this.shake);
      for (const n of this.notes) { const u = (n.at - t) * NS; if (u < 9 && u > -.5) { const [x, y, k] = G.project([n.side * DX, DY + .3, DZ + u]); text(c, n.side < 0 ? '左' : '右', x, y, clamp(k * .17, 14, 56)); } }
      text(c, `良 ${this.judge[0]}　可 ${this.judge[1]}　不可 ${this.judge[2]}`, W / 2, 110, 28); if (this.t < 5) text(c, this.dual ? '紅色左手、藍色右手，往下敲！' : '音符碰到鼓面時往下敲！', W / 2, 160, 36, '#ffe45c');
    }
  }
  K.swap('drum', Drum3D);

  // ── 擺姿勢：一整面磚牆壓過來，牆上有人形的洞 ──
  const BW = .25, BH = .165, COLS = 18, ROWS = 17;
  const capsule = (x, y, ax, ay, bx, by, r) => { const dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - ax - dx * k, y - ay - dy * k) - r; };
  const holeAt = (x, y, L, R) => { const arm = (q, a) => { a = a * PI / 180; return capsule(x, y, q * .16, 1.26, q * (.2 + Math.cos(a) * .62), 1.26 + Math.sin(a) * .62, .14); }; return Math.min(capsule(x, y, 0, .8, 0, 1.3, .24), capsule(x, y, 0, 1.6, 0, 1.75, .24), capsule(x, y, -.08, .8, -.22, .05, .17), capsule(x, y, .08, .8, .22, .05, .17), arm(-1, L), arm(1, R)); };
  class Pose3D extends K.Mix(root.Kit.Pose) {
    constructor() { super(); this.bits3 = []; this.pass = null; this.hurt = 0; }
    bricks(w) { if (w.bricks) return w.bricks; const L = DEG[this.a.L ? w.L : w.R], R = DEG[this.a.R ? w.R : w.L]; w.tint = rgb('#' + [0, 8, 4].map((n) => { const k = (n + w.hue / 30) % 12, v = .48 - .3 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); }).join('')); w.bricks = []; for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) { const x = (q - COLS / 2 + .5 + (r % 2 ? .25 : -.25)) * BW, y = (r + .5) * BH, d = holeAt(x, y, L, R); if (d > .03) w.bricks.push({ x, y, d, s: Math.random() }); } return w.bricks; }
    update(dt, input) {
      const w = this.wall, s = this.combo; super.update(dt, input); this.hurt = Math.max(0, this.hurt - dt); if (!w || this.wall === w) return; const sg = this.sg, col = (this.bricks(w), w.tint);
      if (this.combo > s) { this.pass = { w, z: 0 }; const c = w.still ? GOLD : [.2, 1, .5]; sg.ring([0, 1.1, .2], 1.8, c, .5, 2.2); sg.fx(4, [0, .05, 0], [1.5, 0, 0], [0, 0, 1.5], c, .7, 2); sg.hit([0, 1.15, .3], c, w.still ? .8 : .45, { dir: [0, .2, -1], size: 1.3, feel: .8, sparks: 1.4 }); sg.dust([0, .03, .2], 1.2); for (let i = 0; i < 9; i++) { const a = i * .7 + rand(-.2, .2), x = Math.cos(a) * 1.5, y = 1.15 + Math.sin(a) * 1.2; if (y > .1) G.emit(6, [x, y, 1.6], { dir: [0, 0, -1], spread: .05, speed: 13, life: .4, size: .008, color: c.map((v) => v * 5 + 1), g: 0, stretch: .09, jitter: .1 }); } if (w.still) sg.nova([0, .02, 0], 1.9, GOLD, 'wind'); }
      else { this.hurt = .8; for (const b of w.bricks) { const d = Math.max(.2, b.d); this.bits3.push({ p: [b.x, b.y, 0], v: [b.x * rand(1, 3) / d * .5 + rand(-1, 1), rand(1, 4) + (b.y - 1) * 1.5, rand(-3.4, .8)], w: [rand(-7, 7), rand(-7, 7), rand(-7, 7)], c: col, s: b.s, t: 0 }); } sg.hit([0, 1.2, -.1], [1, .35, .15], .95, { dir: [0, .1, -1], size: 1.4 }); sg.boom([0, 1.1, .2], mix(col, [1, .4, .2], .4), .7); sg.dust([0, .03, 0], 1.8, [.12, .1, .1], 20); G.emit(70, [0, 1, 0], { speed: 3, life: 1.6, size: .5, color: [.1, .08, .09], g: -.2, stretch: 0, kind: 1, jitter: 1.2 }); }
    }
    draw(c) {
      const dt = this.begin(c), t = this.t, sg = this.sg, w = this.wall, a = this.a, one = a.L || a.R, wall = (q, z, f = 0, glow) => { for (const b of this.bricks(q)) { if (z < 0 && f > b.s * .8) continue; const v = .72 + b.s * .4, lit = glow && b.d < .17; G.draw(lit ? 'gslab' : 'slab', mat(b.x, b.y, z, 0, 0, 0, BW * .95, BH * .92, .3), { tint: lit ? glow : q.tint.map((k) => k * v), tex: lit ? 0 : K.TEX.carve, ts: .45, fade: z < 0 ? 0 : f, ray: 0, seed: b.s }); } };
      let k = 0, z = 99; if (w) { k = clamp(w.t / w.life, 0, 1); z = 17 * (1 - k); const g = w.ok ? [.1, 1, .4] : GOLD; wall(w, z, clamp((z - 13) / 4, 0, 1), g); if (w.ok && !w.was) { sg.ring([0, 1.1, Math.max(.4, z)], 1.4, [.2, 1, .5], .4, 2); } w.was = w.ok; G.light([-1.2, 1.4, z - 1.3], [1.2, 1.4, z - 1.3], [3.6, 3, 2.6], 4.5, 0, 0); G.light([0, .4, z + .5], [0, 1.8, z + .5], g.map((v) => v * 5), 3.6, 0, .9); for (const s of [-1, 1]) G.draw('torii', mat(0, 0, z + .3, 0, 0, 0, .78, .73, .8), { fade: clamp((z - 13) / 4, 0, 1), ray: 0 }); if (Math.random() < dt * 80) G.emit(2, [rand(-2.2, 2.2), .06, z - .2], { dir: [0, .6, -.6], spread: .5, speed: 1.6, life: .7, size: .1, color: [.12, .1, .11], g: -.1, stretch: 0, kind: 1 }); }
      if (this.pass) { const p = this.pass; p.z -= dt * 11; if (p.z < -4.4) this.pass = null; else wall(p.w, p.z, clamp((-p.z - .6) / 2.4, 0, 1)); }
      this.bits3 = this.bits3.filter((b) => { b.t += dt; b.v[1] -= 9 * dt; b.p = add(b.p, b.v, dt); if (b.p[1] < .08 && b.v[1] < 0) { b.p[1] = .08; b.v = [b.v[0] * .6, -b.v[1] * .35, b.v[2] * .6]; b.w = b.w.map((v) => v * .5); } G.draw('slab', mat(...b.p, b.w[0] * b.t, b.w[1] * b.t, b.w[2] * b.t, BW * .95, BH * .92, .3), { tint: b.c.map((v) => v * (.72 + b.s * .4)), fade: clamp((b.t - .8) / .5, 0, 1), ray: 0, seed: b.s }); return b.t < 1.3; });
      // 自己：手臂跟著手把
      const L = (a.L || one).p * PI / 180, R = (a.R || one).p * PI / 180, arm = (q, r) => [q * (.2 + Math.cos(r) * .54), 1.24 + Math.sin(r) * .54, -.03], fall = this.hurt / .8, tr = rgb(look().trail), me = K.actor([0, .02, -fall * .5], PI, 1, K.mirror({ hip: [0, .83 - fall * .18 + Math.sin(t * 2.6) * .008, 0], lean: -fall * .6, fL: [-.2, 0, 0], fR: [.2, 0, 0], hL: arm(-1, L), hR: arm(1, R), eL: [-.4, -1, .1], eR: [.4, -1, .1], roll: fall * Math.sin(t * 30) * .1 }), { head: 'headH', headTint: rgb(look().sub), coat: rgb(look().main), skin: SKIN, pants: [.03, .035, .1], hit: fall * .12 });
      for (const [h, key] of [[me.hR, 'L'], [me.hL, 'R']]) if (a[key]) { const ok = w && a[key].lv === w[key], q = ok ? [.15, 1, .45] : tr; G.fx(5, h, [.2, 0, 0], [0, .2, 0], q, .2, ok ? 2.4 : 1.2, 0); G.light(h, add(h, [0, .05, 0]), q.map((v) => v * 2.4), 1.8, 0, .4); sg.trail('h' + key, add(h, [0, .06, 0]), add(h, [0, -.06, 0]), t, q, 1.8, .25); }
      G.fx(4, [0, .04, 0], [.8, 0, 0], [0, 0, .8], w && w.ok ? [.15, 1, .45] : tr, .3, 1.1, 0); G.light([-1, 2.6, -1.6], [1, 2.6, -1.6], [2.4, 2.1, 1.9], 4, 0, 0);
      K.world('desert', 0, t); sg.end({ eye: [Math.sin(t * .5) * .1, 1.75, -3.5], at: [0, 1.12, 3], scroll: 6, vignette: .85, zoom: 1.06 }, this.shake); this.hud(c);
    }
  }
  K.swap('pose', Pose3D);

  // ── 打地鼠 ──
  const MCAM = { eye: [0, 2.7, 0], at: [0, .35, 3.5] }, MX = 1.12, MZ = [2.75, 4.25];
  class Mole3D extends K.Mix(root.Kit.Mole) {
    constructor() { super(); this.mal = {}; }
    spot(h) { return [h.lane * MX * (1 + h.row * .12), 0, MZ[h.row]]; }
    onHit(h, k, up) {
      const [x, , z] = this.spot(h), p = [x, .75, z], sg = this.sg; sg.kick = [0, -.008 - k * .02];
      if (!up) { sg.ring([x, .08, z], .8, [.8, .7, .6], .35, 1, true); sg.dust([x, .05, z], .5 + k * .3); G.emit(16, [x, .1, z], { dir: [0, .6, 0], speed: 1.5, life: .7, size: .16, color: [.12, .1, .08], g: -.1, stretch: 0, kind: 1 }); return; } if (h.kind === 'cat') { sg.ring(p, .8, RED, .5, 2); sg.hit(p, RED, .4, { dir: [0, .6, -.4], size: .8 }); sg.ca = 2; return; }
      const c = h.kind === 'gold' ? GOLD : k >= HEAVY ? [1, .5, .18] : [1, .75, .3]; const kk = sg.kick; sg.hit(p, c, .08 + k * .9, { dir: [0, .8, -.3], size: .8, feel: .5 }); sg.kick = kk; sg.ring([x, .08, z], 1.4, c, .5, 1.8, true); if (k > .3) sg.frost([x, .07, z], .3 + k * 1.1, [1, .6, .25], 1.3); sg.dust([x, .05, z], .35 + k * .9); if (k >= HEAVY) this.quake = { t: 0, x, z, k }; G.emit(10 + k * 14, [x, .1, z], { dir: [0, 1.1, 0], spread: .7, speed: 3.4, life: .9, size: .03, color: [.2, .12, .06], g: 9, stretch: 0, jitter: .3 }); /* 震起來的土塊 */ if (h.kind === 'gold') { sg.boom(p, GOLD, .5); this.coins = Array.from({ length: 9 }, () => ({ p: [...p], v: [rand(-2, 2), rand(3, 5.5), rand(-1.4, .6)], t: 0, s: rand(0, 6) })); }
    }
    draw(c) {
      const dt = this.begin(c), t = this.t, sg = this.sg, picks = Object.values(this.sel); slab(0, -.02, 3.5, 6.6, .1, 4, [.4, .25, .14], { tex: K.TEX.rock, ts: .5 }); slab(0, .1, 5.45, 6.8, .3, .12, [.62, .42, .25], { tex: K.TEX.plank }); slab(0, .06, 1.75, 6.8, .2, .12, [.62, .42, .25], { tex: K.TEX.plank });
      if (this.quake && (this.quake.t += dt) > .8) this.quake = null;
      this.holes.forEach((h, n) => {
        const [x, , z] = this.spot(h), sel = picks.includes(n), qk = this.quake, jump = qk ? Math.max(0, Math.sin((qk.t - Math.hypot(x - qk.x, z - qk.z) * .05) * 16)) * Math.exp(-qk.t * 7) * qk.k * .3 : 0; G.draw('hole', mat(x, .03, z, 0, 0, 0, 1.05)); for (let i = 0; i < 9; i++) { const a = i * .698 + n, u = Math.abs(Math.sin(i * 7.3 + n * 3)), r = .52 + u * .12, s = .045 + u * .055; G.draw('boulder', mat(x + Math.sin(a) * r, .03, z + Math.cos(a) * r, 0, i * 2, 0, s, s * .8, s), { tint: [.26 + u * .1, .14 + u * .06, .075], ray: 0 }); } /* 翻出來的土塊 */
        if (sel) { G.fx(1, [x, .1, z], [.66, 0, 0], [0, 0, .66], GOLD, .3 + .06 * Math.sin(t * 8), 2.2, 0); G.light([x - .2, 1.9, z - .8], [x + .2, 1.9, z - .8], [3.6, 2.9, 1.9], 2.6, 0, .25); } else G.light([x - .1, 1.9, z - .8], [x + .1, 1.9, z - .8], [1.5, 1.3, 1.2], 2.2, 0, 0); if (h.up <= 0) return;
        const hit = h.state === 'hit', cat = h.kind === 'cat', gold = h.kind === 'gold', hk = h.k ?? .5, sq = hit ? .86 - .5 * hk : 1 + Math.sin(t * 9 + n) * .025, fat = hit ? 1.04 + .3 * hk : 1, y = -1.12 * (1 - h.up) + .03 + (hit ? 0 : jump), tint = cat ? [1, 1, 1] : gold ? [1, .62, .08] : [.42, .2, .09]; G.draw(cat ? 'cat' : 'mole', mat(x, y, z, 0, Math.sin(t * 3 + n * 2) * .22, hit ? Math.sin(t * 40) * .06 : 0, fat, sq, fat), { tint, hit: hit ? .25 : 0, glow: 1 });
        if (gold && !hit) { G.light([x, .9, z - .6], [x, 1, z - .6], [3, 1.9, .5], 2, 0, .6); if (Math.random() < dt * 40) G.emit(1, [x + rand(-.4, .4), rand(.1, 1), z - .3], { dir: [0, 1, 0], spread: .2, speed: .8, life: .8, size: .014, color: [8, 5, 1], g: -.4 }); } if (cat && !hit) G.fx(1, [x, .12, z], [.6, 0, 0], [0, 0, .6], RED, .3, 1.8, 0); if (hit) for (let i = 0; i < 4; i++) { const a = t * 6 + i * PI / 2; G.draw('glow', mat(x + Math.cos(a) * .42, .95, z + Math.sin(a) * .3, 0, 0, 0, .08), { tint: GOLD, glow: 1.5, ray: 0 }); }
      });
      if (this.coins) { for (const q of this.coins) { q.t += dt; q.v[1] -= 9 * dt; q.p = add(q.p, q.v, dt); G.draw('coin', mat(...q.p, q.s, t * 9 + q.s, 0, .7), { fade: clamp((q.t - .7) / .3, 0, 1) }); } if (this.coins[0].t > 1) this.coins = null; }
      // 槌子：每隻手一把，懸在選到的洞前面，敲下去的力道與落點都看得到
      for (const hand in this.sel) {
        const s = hand === 'L' ? -1 : 1, hm = this.hammers[hand], k = hm ? Math.sin(Math.min(1, hm.t / .2) ** .7 * PI) : 0, [x, , z] = this.spot(this.holes[hm ? hm.i : this.sel[hand]]), m = this.mal[hand] ||= [x, z], f = 1 - Math.exp(-dt * 20); m[0] += (x - m[0]) * f; m[1] += (z - m[1]) * f; const a = lerp(-.28, 1.5, k), S = 1.2, p = [m[0] + s * lerp(.34, .03, k), lerp(1.35, 1, k), m[1] - lerp(1, .72, k)], tint = rgb(s < 0 ? look().sub : look().main); G.draw('mallet', mat(...p, a, 0, lerp(-.24 * s, 0, k), S), { tint: tint.map((v) => v * .85 + .02) }); const y = [0, Math.cos(a), Math.sin(a)], g = add(p, y, -.4 * S), head = add(p, y, .52 * S); K.fpArm(g, [m[0] * .5 + s * .45, 1.5, .5], tint, s, 1.9); if (k > .1) sg.trail('m' + hand, add(head, [-.2, 0, 0]), add(head, [.2, 0, 0]), t, rgb(look().trail), 2.6, .15); G.light(add(head, [-.2, .5, -.5]), add(head, [.2, .5, -.5]), [1.4, 1.2, 1.1], 1.8, 0, 0);
      }
      K.world('farm', 0, t); sg.end({ ...MCAM, scroll: 6, vignette: .85 }, this.shake); if (this.t < 7) text(c, '左右指選哪一行、抬高選遠的，往下敲！', W / 2, 670, 40);
    }
  }
  K.swap('mole', Mole3D);

  // ── 切水果：真的從刀口切成兩半 ──
  const FR = { '🍉': ['melon', [1, .04, .07], [.95, .04, .06]], '🍊': ['fruit', [1, .3, .02], [1, .36, .03]], '🍍': ['pine', [1, .7, .1], [1, .7, .1]], '🥝': ['fruit', [.28, .5, .05], [.35, .85, .08]], '🍎': ['fruit', [.85, .03, .04], [1, .75, .45]], '🥭': ['fruit', [1, .5, .05], [1, .55, .05]] }, FD = 3.1, WALL = 5.9, SCAM = { eye: [0, 1.45, 0], at: [0, 1.45, 10] };
  class Slice3D extends K.Mix(root.Kit.Slice) {
    constructor() { super(); this.bl = new K.Blades(); this.half = []; }
    at(o) { const [x, y] = this.pos(o); return K.cast(x, y, FD, [0, 1.45]); } // 刀在畫面上疊到哪裡，就切到哪裡
    onCut(b, o, s, k) {
      const sg = this.sg, p = this.at(o); if (o.bomb) { sg.boom(p, [1, .35, .08], 1.4); return; } const [name, tint, juice] = FR[o.s], v = [...s.v], n = [-v[1], v[0]], multi = s.n > 0;
      for (const q of [-1, 1]) this.half.push({ p: [...p], v: [n[0] * q * (.7 + 1.7 * k) + v[0] * (.4 + 3.4 * k * k), n[1] * q * (.7 + 1.7 * k) + v[1] * (.4 + 2.6 * k * k) + 1.2, rand(-.6, .2) + k * k * 1.6], clip: [n[0] * q, n[1] * q, 0, 0], w: [rand(-2, 2), rand(-3, 3), q * rand(1, 2.5) * (.6 + 2.4 * k)], name, tint, juice, S: .56, t: 0 });
      K.cutFx(sg, p, Math.atan2(v[1], v[0]), .9, k >= HEAVY ? [1, .5, .18] : rgb(look().trail), clamp(k + (multi ? .12 : 0), 0, 1)); G.emit(50 + 190 * k * k, p, { dir: [v[0] * (.5 + 1.4 * k), v[1] * (.5 + 1.4 * k) + .3, -.4], spread: 1 - .4 * k, speed: 2.4 + k * 6, life: 1, size: .026, color: juice.map((x) => x * 2.4 + .05), g: 8, stretch: .016 }); G.emit(20, p, { dir: [v[0], v[1], 0], spread: .8, speed: 1.4, life: .9, size: .26, color: juice.map((x) => x * .35), g: .2, stretch: 0, kind: 1, jitter: .2 }); sg.splat([p[0] * 1.9 + v[0] * .5, 1.5 + (p[1] - 1.45) * 1.9 + v[1] * .3, WALL], .3 + k * .85, juice, 3.4); if (multi) { sg.ring(p, .9 + s.n * .3, GOLD, .5, 2.2); sg.punch = Math.min(.7, .2 + s.n * .15); if (o.group.n > 2 && o.group.cut >= o.group.n - 1) sg.sever(p, Math.atan2(v[1], v[0]), .5); } if (this.combo && this.combo % 10 === 0) sg.boom(p, GOLD, .7);
    }
    draw(c) {
      const dt = this.begin(c), t = this.t, sg = this.sg; for (const s of [-1, 0, 1]) G.light([s * 1.5 - .4, 2.1, FD - 1.5], [s * 1.5 + .4, 2.1, FD - 1.5], [5, 4.5, 4.1], 3.6, 0, 0);
      const seen = new Set();
      for (const o of this.items) {
        const p = this.at(o), S = .56; if (o.bomb) { G.draw('bomb', mat(...p, t * 2, t * 1.4, 0, 1.25), { glow: 1.3 + Math.sin(t * 14) * .7 }); G.light(p, add(p, [0, .1, 0]), [4, 1, .2], 2.2, 0, .5); G.fx(1, add(p, [0, 0, -.1]), [.42, 0, 0], [0, .42, 0], RED, .3, 1.4 + Math.sin(t * 14) * .5, 0); if (Math.random() < dt * 60) G.emit(1, add(p, [0, .3, 0]), { dir: [0, 1, 0], spread: .7, speed: 1.6, life: .5, size: .012, color: [8, 4, 1] }); continue; }
        const [name, tint, juice] = FR[o.s], r = o.seed * 6; G.draw(name, mat(...p, Math.sin(t * 1.4 + r) * .3, t * 1.6 + r, Math.sin(t * 2 + r) * .2, S), { tint, seed: o.seed }); G.fx(5, add(p, [0, 0, .5]), [.55, 0, 0], [0, .55, 0], juice, .25, .6, 0);
        const g = o.group; if (this.t < 14 && g.n > 1 && !seen.has(g)) { seen.add(g); const l = this.items.filter((q) => q.group === g).map((q) => this.at(q)); if (l.length > 1) { const m = mix(l[0], l[l.length - 1], .5), L = g.n * .36 + .25; G.fx(5, add(m, [0, 0, -.3]), [Math.cos(g.a) * L, Math.sin(g.a) * L, 0], [-Math.sin(g.a) * .1, Math.cos(g.a) * .1, 0], [.4, .85, 1], .1, 1.2, 0); } } // 剛開始時畫出那條線
      }
      this.half = this.half.filter((h) => { h.t += dt; h.v[1] -= 7 * dt; h.p = add(h.p, h.v, dt); G.draw(h.name, mat(...h.p, h.w[0] * h.t, h.w[1] * h.t * .4, h.w[2] * h.t, h.S), { tint: h.tint, clip: h.clip, fade: clamp((h.t - .8) / .4, 0, 1), ray: 0 }); if (Math.random() < dt * 40 && h.t < .6) G.emit(1, h.p, { speed: .6, life: .8, size: .02, color: h.juice.map((v) => v * 2), g: 8 }); return h.t < 1.2; });
      // 前面的水果攤台
      slab(0, .28, 2.35, 5.4, .1, .8, [.5, .3, .16], { tex: K.TEX.plank }); slab(0, 0, 1.98, 5.4, .55, .05, [.42, .25, .14], { tex: K.TEX.plank }); const ks = Object.values(FR); for (let i = 0; i < 13; i++) { const [name, tint] = ks[i % 6]; G.draw(name, mat((i - 6) * .36, .41, 2.3 + (i % 2) * .12, 0, i * 1.7, 0, .19), { tint, ray: i % 2 ? 2 : 0 }); }
      this.bl.draw(sg, t, dt, this, { energy: clamp(this.combo / 20, 0, 1) }); K.world('dojo', 0, t); sg.end({ ...SCAM, scroll: 5, vignette: .85 + (this.lock ? .4 : 0) }, this.shake); this.tip(c);
    }
  }
  K.swap('slice', Slice3D);
})(window);
