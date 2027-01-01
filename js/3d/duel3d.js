// 面對面的三款的畫面：百鬼塔、拔刀斬、拳擊。第一人稱，規則在 js/blade.js 與 js/games3.js
(function (root) {
  'use strict';
  const { text, clamp, W, H, look, rand, HEAVY } = root.Kit, G = root.Gfx, K = root.Kit3, { ZONE, NEAR } = root.Kit, { mat, basis } = G, { add, norm, cross, mix, lerp, rgb, along, bone } = K, PI = Math.PI;
  const ANG = { left: PI, right: 0, up: PI / 2, down: -PI / 2 }, ease = (u) => 1 - (1 - u) ** 3, GOLD = [1, .62, .16], AMBER = [1, .5, .1], OPEN = [.1, .75, 1];
  // 判定平面上的點，沿著視線推到 z 那麼遠：畫面上刀疊到哪裡，就是砍到哪裡
  const cast = (x, y, z, eye = [0, 1.5]) => [eye[0] + x * z / NEAR, eye[1] + (y - eye[1]) * z / NEAR, z];

  // 第一人稱武士刀：刀柄固定在腰前，刀身就是手把指的方向。鍵盤沒有方向，swing() 播一段固定的揮砍
  class Blades {
    constructor() { this.b = {}; }
    get(h) { return this.b[h] ||= { at: [h * .27, .5, .5], d: [0, 1, 0], sw: -1, v: [1, 0] }; }
    swing(hand, a) { Object.assign(this.get(hand), { sw: 0, v: [Math.cos(a), Math.sin(a)] }); }
    draw(sg, t, dt, game, o = {}) { // o：x 站位、sheath 收刀、energy、need 該架的姿勢、ok 架對了
      const E = o.energy || 0, X = o.x || 0, soft = 1 - Math.exp(-dt * 16), blades = Object.values(game.blades); if (!blades.length) blades.push({ hand: 'R', speed: 0, d: { x: 0, y: .5, z: .8 } });
      for (const q of blades) {
        const h = q.hand === 'L' ? -1 : 1, b = this.get(h), hl = game.hand(q.hand), sd = game.shown(q); let at = [hl.x, hl.y, hl.z], d = [sd.x, sd.y, sd.z], fast = q.speed > 230, k = 1, c = E >= 1 ? GOLD : rgb(look().trail);
        if (b.sw >= 0) { b.sw += dt / .2; const u = ease(clamp(b.sw, 0, 1)) * 2 - 1, [vx, vy] = b.v; d = [vx * u * 1.2 - h * .1, vy * u * 1.2 + .3, .8]; fast = true; if (b.sw > 1.15) b.sw = -1; }
        else if (o.sheath && q.speed < 330) { at = [h * .34, .98, .55]; d = [h * .75, -.28, -.3]; fast = false; k = soft; } // 刀收在腰邊
        b.at = mix(b.at, at, k); b.d = norm(mix(b.d, norm(d), k)); const p = add(b.at, [X, 0, 0]), e = add(p, b.d, 1.08), pow = clamp(q.speed / 1000, 0, 1), glow = .55 + E * 1.4 + (fast ? .5 + pow * 1.2 : 0);
        G.draw('katana', along(p, b.d, 1, 1, Math.abs(b.d[2]) > .9 ? [0, 1, 0] : [0, 0, 1]), { tint: c, glow }); K.fpArm(add(p, [0, -.02, 0]), [X + h * .5, .72, .16], rgb(look().main), h);
        G.light(add(p, b.d, .3), e, c.map((v) => v * (.9 + E * 2 + (fast ? 2 + pow * 3 : 0))), 4, 0, fast ? .7 : .25);
        if (fast && !q.stick) { sg.trail('k' + h, add(p, b.d, .62 - .34 * pow), add(p, b.d, 1.16), t, c, 1 + pow * 3.2, .1 + .09 * pow); if (pow > .55 && Math.random() < dt * 130 * pow) G.emit(2, e, { dir: [q.v ? q.v[0] * 3 : 0, q.v ? q.v[1] * 3 : 0, .2], spread: .3, speed: 3, life: .3, size: .009, color: c.map((v) => v * 6 + .8), g: 3, stretch: .03 }); }
        if (E >= 1 && Math.random() < dt * 60) G.emit(1, add(p, b.d, rand(.2, 1)), { dir: [0, 1, 0], spread: .3, speed: 1.2, life: .7, size: .01, color: [7, 4, 1], g: -1 });
      }
      this.g = lerp(this.g || 0, o.need ? 1 : 0, 1 - Math.exp(-dt * 14)); if (o.need) this.need = o.need;
      if (this.g > .03) { const v = this.need === 'v', c = o.ok ? [.2, 1, .5] : AMBER, L = .62 * this.g, p = [X, 1.42, 1.3]; G.fx(5, p, v ? [.16, 0, 0] : [L * 1.3, 0, 0], v ? [0, L * 1.3, 0] : [0, .16, 0], c, .15, (o.ok ? 1.8 : 1 + .4 * Math.sin(t * 14)) * this.g, 0); G.fx(4, p, [.5, 0, 0], [0, .5, 0], c, .4, (o.ok ? 1.8 : .5) * this.g, 0); } // 刀該擺在這條光上
    }
  }
  // 砍中的效果：月牙刀光、火花、衝擊波。k 力道 0～1：輕輕劃過只有一道細光，重砍才爆開。一瞬間砍中好幾個就各自收一點（m），疊起來才不會整片白掉
  function cutFx(sg, p, a, size, c, k = .5, lit = 1) {
    sg.cutN = (sg.cutN || 0) * Math.exp((sg.cutAt - sg.last || 0) * 9) + 1; sg.cutAt = sg.last; const m = sg.cutN ** -.8, v = [Math.cos(a), Math.sin(a)], q = k * k * m, L = size * (.75 + 1.05 * k), big = k >= HEAVY, R = sg.rg, W3 = (x, y, z) => [R[0] * x - R[2] * z, y, R[2] * x + R[0] * z]; sg.slash(p, a, size * (.7 + 1.1 * k), c, 2.4 + k, .2 + .26 * k); sg.fx(9, p, add(sg.side(v[0] * L), [0, v[1] * L, 0]), add(sg.side(-v[1] * L * .4), [0, v[0] * L * .4, 0]), c, .1 + .12 * k, (.8 + 1.6 * k) * m); /* 順著刀路拉長的尖刺 */ sg.flare(p, size * (.3 + .3 * k), c.map((x) => x * .4 + .6), .09, (1 + k) * m); sg.ring(p, size * (.4 + .75 * k), c, .28 + .12 * k, (.7 + 1.1 * k) * m);
    sg.sparks(p, Math.round(18 + 150 * q), c, { dir: W3(v[0] * (.8 + k), v[1] * (.8 + k) + .25, -.5), spread: .7, speed: 3.5 + 7.5 * k, jitter: size * .12 }); sg.sparks(p, Math.round(4 + 26 * q), [1, 1, 1], { dir: W3(v[0] * 2.6, v[1] * 2.6, -.2), spread: .28, speed: 6 + 9 * k, life: .3, size: .008, stretch: .06, g: 2 }); sg.lamp(p, c.map((x) => (x * (2 + 7 * k) + .5) * lit * m), 1.8 + 2 * k, .12 + .12 * k); if (big) { sg.ripple(p, .35 + .4 * k); sg.slash(p, a, size * 2.1, c.map((x) => x * .5 + .5), 1.6 * m, .16); }
  }
  // 招架：刀刃相擊的火花
  function clash(sg, x, perfect) { const p = [x, 1.42, 1.3]; sg.flare(p, perfect ? .62 : .4, AMBER, .16, 1.5); sg.ring(p, perfect ? 1.3 : .7, AMBER, .42, 1.1); sg.fx(9, p, sg.side(perfect ? 1.05 : .6), [0, perfect ? 1.05 : .6, 0], [1, .72, .36], .16, 1.2); sg.sparks(p, perfect ? 150 : 60, [1, .6, .2], { speed: 8, dir: [0, .4, -.4], g: 9, life: 1.1 }); sg.sparks(p, perfect ? 40 : 14, [1, 1, .9], { speed: 14, dir: [0, .2, -.3], life: .35, size: .008, stretch: .06 }); sg.lamp(p, [9, 5, 1.6], perfect ? 4 : 2.6, .26); if (perfect) { sg.punch = .7; sg.flash = .05; sg.ca = 1.4; sg.ripple(p, .6); } }
  // 被打中：紅色爪痕劃過眼前
  function claw(sg, x) { for (let i = -1; i <= 1; i++) sg.slash([x + i * .22, 1.4 + i * .05, 1.1], -.9, .8, [1, .06, .05], 2.4, .35); sg.kick = [rand(-.05, .05), -.05]; sg.ca = 2; }

  Object.assign(K, { Blades, cutFx, cast });

  class Tower3D extends K.Mix(root.Kit.Tower) {
    constructor(...a) { super(...a); this.bl = new Blades(); this.go = this.way = 0; this.ex = 0; this.sz = this.e.boss ? 3 : 1.9; }
    get spot() { const e = this.e, b = e.boss, i = 1 - ease(clamp(e.in * 1.4, 0, 1)), tk = this.tele, k = tk ? tk.t / tk.life : 0; return { p: [Math.sin(this.t * 1.1) * .12 + (tk && tk.k !== 'block' ? -tk.k * .5 * k : 0), 0, (b ? 4.7 : 3.2) + i * 7 - k * k * .9], h: b ? 3 : 1.85, k, i }; }
    // 盾擺在敵人前面多遠
    get wall() { return Math.min(this.spot.p[2] - .45, 2.9); }
    event(ev) { if (ev.type === 'swing' && !ev.from) this.bl.swing(1, ANG[ev.dir]); super.event(ev); }
    heal() { const ok = super.heal(); if (ok) { this.sg.ring([this.ex, .05, 1], 1.2, [.35, 1, .6], .5, 1.8, true); this.sg.ring([this.ex, .9, 1.2], .8, [.35, 1, .6], .4, 1.2, true); } return ok; }
    strike(side, power, b) {
      const e = this.e, hp = e.hp, stiff = this.stiff, sharp = this.read >= 2, ult = this.ready && this.guard, { p, h } = this.spot, sg = this.sg, at = cast(...ZONE[side], this.wall, [this.ex, 1.5]), a = b && b.s ? Math.atan2(b.s.v[1], b.s.v[0]) : ANG[side] + PI;
      super.strike(side, power, b); const v = [Math.cos(a), Math.sin(a)];
      if (this.stiff > 0 && stiff <= 0) { this.knock = { side, t: 0 }; sg.flare(at, .9, AMBER, .25, 2.4); sg.ring(at, .7, AMBER, .3, 1.6); sg.sparks(at, 140, [1, .7, .3], { speed: 7, dir: [-v[0], -v[1] + .3, -1] }); sg.kick = [-v[0] * .05, -v[1] * .05]; return; }
      if (e.hp >= hp) return; const f = clamp(power * .8 + (sharp ? .2 : 0), 0, 1); this.reel = { v, k: f, t: 0 }; const q = mix(at, [p[0], h * .58, p[2] - .45], .55), c = ult ? GOLD : sharp ? [1, .75, .25] : rgb(look().trail); cutFx(sg, q, a, h * .55, c, ult ? 1 : f); if (f >= HEAVY && !ult) sg.sever(q, a, .3 + .3 * f);
      if (ult) { for (let i = 0; i < 9; i++) { const w = i / 9 * PI + rand(-.1, .1), r = [q[0] + rand(-.5, .5), q[1] + rand(-.6, .6), q[2] - i * .03]; sg.slash(r, w, h * rand(.9, 1.4), i % 2 ? GOLD : [.45, .65, 1], 3.2, .3 + i * .07); } for (let i = 0; i < 4; i++) sg.bolt([q[0] + rand(-3, 3), 6, q[2] + 1], add(q, [rand(-.5, .5), rand(-.6, .4), 0]), [.6, .75, 1], .35 + i * .08); sg.fx(4, [q[0], .04, p[2]], [2.6, 0, 0], [0, 0, 2.6], GOLD, 1.1, 2.2); sg.boom(q, GOLD, .9); sg.nova([q[0], .02, p[2]], 2.7, [.5, .32, 1], 'bolt'); }
    }
    // 三面盾、一面空：盾是場景裡的實物，換架勢時會滑過去；空的那一面發光
    guards(t, dt) {
      const e = this.e, z = this.wall, m = z / NEAR; this.sh ||= {}; if (this.knock && (this.knock.t += dt * 5) > 1) this.knock = null; const fresh = clamp((t - this.set) / .3, 0, 1);
      for (const k in ZONE) {
        const s = this.sh[k] ||= { v: 0 }, open = e.gaps.includes(k), on = !open && e.in > .3 && e.stun <= 0; s.v += ((on ? 1 : 0) - s.v) * (1 - Math.exp(-dt * 14)); const [zx, zy] = ZONE[k], c = [zx - Math.sign(zx) * .1, 1.35 + (zy - 1.35) * .85], q = cast(...c, z, [this.ex, 1.5]), side = k === 'left' || k === 'right', kick = this.knock && this.knock.side === k ? Math.sin(this.knock.t * PI) : 0; q[1] = Math.max(.3, q[1]); q[2] += (1 - s.v) * .8 + kick * .25;
        if (s.v > .04) { const w = (side ? .23 : .62) * m, h = (side ? .62 : .2) * m, tilt = side ? -Math.sign(zx) * .35 : 0, o = { tint: [.13, .12, .16], ro: .25, fade: clamp(1 - s.v, 0, 1), hit: kick * .5 }; G.draw('slab', mat(q[0], q[1], q[2], side ? 0 : k === 'up' ? .3 : -.3, tilt, 0, w, h, .07 * m), o); for (const r of [-1, 1]) G.draw('slab', mat(q[0] + (side ? r * w * .46 : 0), q[1] + (side ? 0 : r * h * .44), q[2] - .05 * m, side ? 0 : k === 'up' ? .3 : -.3, tilt, 0, side ? .025 * m : w, side ? h : .025 * m, .06 * m), { ...o, tint: [.75, .1, .06], glow: 1.5 }); G.draw('orb', mat(q[0], q[1], q[2] - .06 * m, 0, 0, 0, .1 * m), { ...o, tint: [.9, .55, .12] }); }
        if (open && e.in > .5 && e.stun <= 0) { const g = cast(zx, zy, z, [this.ex, 1.5]), p = (.75 + .25 * Math.sin(t * 9)) * fresh, w = side ? .2 : .42, h = side ? .42 : .2; g[1] = Math.max(.25, g[1]); G.fx(5, g, [w * m, 0, 0], [0, h * m, 0], OPEN, .15, 2.6 * p, 0); G.light(add(g, [-.1, 0, -.3]), add(g, [.1, 0, -.3]), OPEN.map((v) => v * 4 * p), 2.4, 0, .4); if (Math.random() < dt * 40) G.emit(1, add(g, [rand(-w, w) * m * .6, rand(-h, h) * m * .6, 0]), { dir: [zx, zy - 1.35, 0], spread: .3, speed: 1, life: .5, size: .018, color: [2, 7, 9], g: 0 }); }
      }
    }
    kill() { const { p, h } = this.spot, b = this.e.boss, q = [p[0], h * .55, p[2]]; super.kill(); this.go += 7.8; const w = this.reel && this.reel.t < .1 ? this.reel : null; this.reel = null; this.sg.kill(this.e.s, p, h, { yaw: 0, run: 0, ...(w && { cut: Math.atan2(w.v[1], w.v[0]), k: w.k }) }); if (b) this.sg.boom(q, [1, .45, .15], 1.7); else this.sg.punch = Math.max(this.sg.punch, .45); }
    hurt(d) { const g = this.guard; super.hurt(d); if (g) clash(this.sg, this.ex, false); else claw(this.sg, this.ex); }
    update(dt, input) { const e = this.e, st = e.stun, m = this.tele && this.tele.k, hp = this.hp; super.update(dt, input); if (e.stun > 1 && st <= 0) clash(this.sg, this.ex, true); if (typeof m === 'number' && !this.tele && this.hp >= hp) { const { p } = this.spot; this.sg.slash([p[0] * .4 - m * .5, 1.2, 1.5], .15 * m, 1.3, [1, .1, .08], 2, .3); this.sg.ring([this.ex, .05, 1], 1.2, [.4, .9, 1], .4, 1.6, true); } }
    draw(c) {
      const dt = this.begin(c), t = this.t, sg = this.sg, e = this.e, was = this.way; this.way += (this.go - this.way) * (1 - Math.exp(-dt * 3.2)); const moved = this.way - was, run = clamp(moved / dt / 14 || 0, 0, 1);
      this.ex += ((this.dodge || 0) * .85 - this.ex) * (1 - Math.exp(-dt * 11)); const { p, h, k, i } = this.spot, tk = this.tele && this.tele.k, X = this.ex, cam = { eye: [X, 1.5 + Math.sin(this.way * 1.7) * .05 * run + Math.sin(t * 1.8) * .008, 0], at: [X * .45, 1.42, 10] };
      if (!this.dead) {
        const R = this.reel; if (R) { R.t += dt; const u = R.t, w = Math.exp(-u * 7) * Math.min(1, u * 26) * R.k; p[0] += R.v[0] * w * .95; p[1] += Math.max(0, R.v[1]) * w * .7; p[2] += w * (.5 + Math.max(0, -R.v[1]) * .3); if (u > .7) this.reel = null; } // 被砍退：越大力退越遠
        const stun = e.stun > 0, tint = K.yokai(e.s, stun ? [p[0] + Math.sin(t * 22) * .04, p[1], p[2]] : p, h, t, { hit: e.hurt > 0 ? .5 : 0, heat: e.boss ? 1 - e.hp / e.max : 0, atk: tk ? k : 0, run: i > .02 ? 1 : 0, fade: clamp(i * 1.5 - .5, 0, 1), seed: this.f * .37 % 1, yaw: Math.sin(t * 1.3) * .12 }), q = p[2] - h * .5, B = e.boss ? 2.6 : e.s === '👻' ? .45 : 1;
        G.light([p[0] - .5, h * .9, q], [p[0] + .5, h * .9, q], [2.6 * B, 2 * B, 1.7 * B], 3.4 * B, 0, 0); G.light([p[0], .4, p[2] + .8], [p[0], h * .8, p[2] + .8], tint.map((v) => v * 5 * B), 4, 0, .7);
        if (e.boss && Math.random() < dt * 50) G.emit(1, [p[0] + rand(-1, 1), .2, p[2]], { dir: [0, 1, 0], spread: .3, speed: 2.2, life: 1.2, size: .02, color: [6, 2, .5], g: -1 });
        if (this.burn && Math.random() < dt * 60) G.emit(1, [p[0] + rand(-.35, .35) * B, rand(.3, h), p[2] - .4], { dir: [0, 1, 0], spread: .4, speed: 1.6, life: .7, size: .03, color: [8, 2.6, .4], g: -1 }); // 燈油：身上著火
        if (stun) for (let j = 0; j < 4; j++) { const a = t * 4 + j * PI / 2; G.draw('glow', mat(p[0] + Math.cos(a) * .4, h + .22, p[2] + Math.sin(a) * .4, 0, 0, 0, .07), { tint: [1, .8, .2], glow: 1.4, ray: 0 }); }
        this.guards(t, dt);
        if (tk) { const w = typeof tk === 'number', col = tk === 'block' ? AMBER : [1, .07, .06], a = .3 + k * .5; G.fx(5, [p[0] + (w ? -tk * .5 : 0), h * .72, p[2] - .55], [.5 + k * .5, 0, 0], [0, .5 + k * .5, 0], col, .2, 1.6 * k, 0); if (w) for (let j = 0; j < 3; j++) G.fx(1, [-tk * .55 - tk * j * .12, .05, 1.8 + j * .35], [1.1, 0, 0], [0, 0, .55], col, .35 + .1 * Math.sin(t * 16 + j), 1.6 * a, 0); }
      }
      if (tk === 'block') { const v = this.tele.need === 'h', q = [p[0], h * (v ? .95 : .62), p[2] - .7]; G.fx(0, q, v ? [0, 1 + k, 0] : [1 + k, 0, 0], v ? [.5, 0, 0] : [0, .5, 0], [1, .12, .06], .3, .8 + 2 * k, .3); } // 他的刀會怎麼來：直劈或橫掃
      this.bl.draw(sg, t, dt, this, { x: X, need: tk === 'block' && this.tele.need, ok: this.tele && this.tele.ok, energy: this.ready ? 1 : this.meter * .4 });
      K.world('hell', this.way, t); sg.end({ ...cam, roll: -X * .07, zoom: 1 - k * .04, scroll: this.way, moved, blur: run > .3 ? (run - .3) * .03 : 0, vignette: .85 + (this.hp / this.st.hp < .3 ? .5 + .2 * Math.sin(t * 6) : 0), energy: this.meter }, this.shake, moved);
      if (typeof tk === 'number') { const g = c.createLinearGradient(tk > 0 ? 0 : W, 0, tk > 0 ? W * .7 : W * .3, 0); g.addColorStop(0, `rgba(255,30,50,${.2 + k * .35})`); g.addColorStop(1, 'rgba(255,30,50,0)'); c.fillStyle = g; c.fillRect(-40, -40, W + 80, H + 80); }
      const d = this.dodge; this.dodge = 0; this.hud(c); this.dodge = d;
    }
  }
  K.swap('tower', Tower3D);

  class Samurai3D extends K.Mix(root.Kit.Samurai) {
    constructor() { super(); this.bl = new Blades(); this.way = this.go = 0; this.dk = 0; }
    place(e) { const iai = e.type === 'iai', k = iai ? .55 : clamp(e.t / e.life, 0, 1); return { p: [0, 0, iai ? 4.4 : lerp(8, 2.5, 1 - (1 - k) ** 1.5) - (e.type === 'block' && k > .85 ? .3 : 0)], h: iai ? 2 : 1.85, k }; }
    event(ev) { if (ev.type === 'swing' && !ev.from) this.bl.swing(1, ANG[ev.dir]); super.event(ev); }
    onClang() { const e = this.e, { p, h } = this.place(e), q = [0, h * .6, p[2] - .5], a = this.cutA; this.sg.flare(q, .8, AMBER, .25, 2.4); this.sg.sparks(q, 110, [1, .7, .3], { speed: 7, dir: [-Math.cos(a), -Math.sin(a) + .3, -1] }); this.sg.kick = [-Math.cos(a) * .05, -Math.sin(a) * .05]; }
    win(p, s, big, k = .6, b) { const e = this.e, { p: at, h } = this.place(e), sg = this.sg, q = [at[0], h * .58, at[2] - .4], a = this.cutA || 0; super.win(p, s, big, k, b); this.go += 3; if (e.type === 'block') { clash(sg, 0, big); this.sg.slash(q, .6, 1.1, AMBER, 1.5, .3); } else cutFx(sg, q, a, h * .55, big ? GOLD : rgb(look().trail), k); if (e.type === 'both') { sg.slash(q, PI / 4, 1.8, [1, .15, .2], 2, .4); sg.slash(q, -PI / 4, 1.8, [.2, .5, 1], 2, .4); sg.punch = .7; } if (e.type === 'iai') { sg.slash([0, 1.4, 2.9], a, 2.1, [.16, .36, 1], .7, .42); sg.ring([0, .05, at[2]], 4, [.4, .62, 1], .8, 1.2, true); sg.flash = .04; sg.punch = 1; sg.ca = 2.4; } if (e.type === 'block') return sg.kill(e.s, [at[0], at[1], at[2] + .7], h, { run: 0, fly: 8 }); if (e.type === 'iai' || k >= HEAVY) sg.sever(q, a, e.type === 'iai' ? 1 : .2 + .35 * k); sg.kill(e.s, at, h, { run: 0, cut: a, k }); }
    fail(s) { const near = !/早/.test(s); super.fail(s); if (near) claw(this.sg, 0); }
    // 身上那道發光的裂縫：兩頭尖的光條，順著它砍
    crack(e, p, h, t, dt) { const x = Math.cos(e.a), y = Math.sin(e.a), L = h * .62, w = .035 + .012 * Math.sin(t * 16), c = [1, .5, .1], pw = 2.6 + Math.sin(t * 11) * .6, A = [p[0] - x * L, p[1] - y * L, p[2]], B = [p[0] + x * L, p[1] + y * L, p[2]], n = [-y * w, x * w, 0], m = p; for (const [a, b] of [[A, m], [B, m]]) { G.quad(a, add(a, n, .1), add(b, n), b, .1, .1, c, pw); G.quad(a, add(a, n, -.1), add(b, n, -1), b, .1, .1, c, pw); } G.fx(5, p, [x * L * 1.2, y * L * 1.2, 0], [-y * .22, x * .22, 0], c, .15, 1.2, 0); G.light(add(A, [0, 0, -.2]), add(B, [0, 0, -.2]), [5, 2.2, .5], 2.2, 0, .4); if (Math.random() < dt * 70) { const u = rand(-L, L); G.emit(1, [p[0] + x * u, p[1] + y * u, p[2]], { dir: [0, .6, -.5], spread: .4, speed: 1, life: .5, size: .012, color: [9, 4, 1], g: -.5 }); } }
    draw(c) {
      const dt = this.begin(c), t = this.t, sg = this.sg, e = this.e, iai = e && e.type === 'iai', still = iai && e.state !== 'idle', was = this.way; this.way += (this.go - this.way) * (1 - Math.exp(-dt * 3.5)); const moved = this.way - was; this.dk += ((still ? 1 : 0) - this.dk) * (1 - Math.exp(-dt * 6)); const cam = { eye: [0, 1.5 + Math.sin(t * 1.8) * .008, 0], at: [0, 1.42, 10] }; let at;
      if (e) {
        const { p, h, k } = this.place(e), tint = K.yokai(e.s, p, h, t, { atk: iai ? .2 : clamp(k * 2.2 - 1.2, 0, 1), run: iai ? 0 : 1, fade: iai ? clamp(1 - e.t * 3, 0, 1) : clamp(1 - k * 6, 0, 1), seed: this.kills * .31 % 1 }); at = [p, h, k];
        G.light([-.5, h * .9, p[2] - 1], [.5, h * .9, p[2] - 1], [2.4, 1.9, 1.7].map((v) => v * (1 - this.dk * .75)), 3.6, 0, 0); G.light([0, .4, p[2] + .8], [0, h, p[2] + .8], tint.map((v) => v * (5 + this.dk * 5)), 4.5, 0, .8);
        if (e.type === 'cut') this.crack(e, [0, h * .6, p[2] - h * .3], h, t, dt);
        if (e.type === 'both') for (const w of [1, -1]) this.crack({ ...e, a: PI / 4 * w }, [0, h * .6, p[2] - h * .3], h * .8, t, dt);
        if (e.type === 'block') { const v = e.need === 'h', q = [0, h * (v ? 1.05 : .65), p[2] - .6]; G.fx(0, q, v ? [0, 1 + k, 0] : [1 + k, 0, 0], v ? [.5, 0, 0] : [0, .5, 0], [1, .12, .06], .3, .8 + 2 * k, .3); }
        if (still && Math.random() < dt * 90) { const a = rand(0, 2 * PI), r = rand(1, 2.4); G.emit(1, [Math.cos(a) * r, rand(.1, 1.6), 2.2 + Math.sin(a) * r * .5], { dir: [-Math.cos(a), .1, -Math.sin(a)], spread: .1, speed: 1.6, life: 1, size: .012, color: e.state === 'go' ? [9, 1.2, .8] : [1.6, 3.2, 7], g: -.3 }); }
        if (still) G.fx(4, [0, .04, 1.4], [1.5, 0, 0], [0, 0, 1.5], e.state === 'go' ? [1, .1, .08] : [.3, .6, 1], .4, 1.5, 0); if (iai && e.state === 'go' && !e.lit) { e.lit = true; sg.flash = .35; sg.punch = .6; sg.flare([.35, 1, 1], 1.4, [.9, .95, 1], .3, 3); }
      }
      this.bl.draw(sg, t, dt, this, { need: e && e.type === 'block' && e.need, ok: e && e.ok, sheath: iai, energy: this.dk });
      K.world('moon', this.way, t); sg.end({ ...cam, zoom: 1 - this.dk * .14, scroll: this.way, moved, blur: moved / dt > 5 ? .012 : 0, vignette: .85 + this.dk * 1.1, energy: this.dk }, this.shake, moved);
      if (at) { const [p, h] = at, [x, y, k] = G.project([p[0], h * .58, p[2]], cam); this.hud(c, x, y, clamp(k * 1.05, 110, 300)); }
    }
  }
  K.swap('samurai', Samurai3D);

  // 拳擊：夜市裡搭的擂台，對手是熊
  class Boxing3D extends K.Mix(root.Kit.Boxing) {
    constructor() { super(); this.ex = 0; this.back = 0; this.hitSide = 1; this.now = {}; this.jolted = 0; }
    head() { return [this.bx || 0, 1.62, 1.95]; }
    event(ev) { const s0 = this.score, e = this.e, s = this.side(ev); if (ev.type === 'punch' || ev.type === 'hit') this.low = !!(ev.pitch != null ? ev.pitch < -14 : e && e.low && !this.closed); super.event(ev); if (this.score <= s0) return; const q = add(this.head(), [(e && e.side || s) * .06, this.low ? -.6 : 0, -.32]), rush = e && e.k === 'rush', c = rush ? [1, .75, .2] : [1, .35, .12], k = this.hitK || .5, sg = this.sg, w = s || (e && e.side) || 1; this.hitSide = w; this.back = Math.max(this.back, rush ? .25 + k * .4 : .2 + k * 1.35); this.jolted = .3 + k * .7; sg.hit(q, c, rush ? k * .6 : k, { dir: [-w * .6, this.low ? -.15 : .35, .8], size: .5 + k * .24, feel: rush ? .3 : .7 }); if (k >= HEAVY && !rush) sg.slash(q, w > 0 ? 2.6 : .55, 1.1, c, 2, .22); G.emit(rush ? 8 : 10 + k * 24, q, { dir: [-w * .9, .7, .3], spread: .5, speed: 3 + k * 2.5, life: .65, size: .011, color: [.9, 1.1, 1.35], g: 9, stretch: .016 }); /* 甩出去的汗水 */ if (this.combo % 10 === 0) sg.boom(q, GOLD, .5); }
    update(dt, input) { const e = this.e, n = this.combo, s = this.score; super.update(dt, input); if (!e || this.e || e.k === 'jab' || e.k === 'rush') return; const sg = this.sg; if (this.score > s) { if (e.k === 'heavy') clash(sg, 0, this.t - this.gAt < .45); else { for (let i = 0; i < 3; i++) sg.slash([-e.side * (.3 + i * .12), 1.38 + i * .07, 1.05 + i * .1], .08 * e.side, 1.2 - i * .15, [.6, .8, 1], 1.5 - i * .3, .3 + i * .07); sg.ring([this.ex, .05, .8], 1, [.4, .9, 1], .4, 1.4, true); sg.sparks([-e.side * .4, 1.42, 1], 40, [.6, .85, 1], { dir: [-e.side * 1.8, .1, 0], spread: .25, speed: 7, life: .5, g: 0, stretch: .05 }); sg.ca = 1.4; } } else { const p = [0, 1.45, .8], w = e.side || 0; sg.hit(p, [1, .2, .1], .95, { dir: [w * .5, .2, -1], size: .62 }); sg.kick = [w * .08, -.06]; sg.roll = w * .07; sg.ca = 2.6; sg.punch = .8; } }
    draw(c) {
      const dt = this.begin(c), t = this.t, sg = this.sg, e = this.e, k = e ? clamp(e.t / e.life, 0, 1) : 0, sm = 1 - Math.exp(-dt * 14); this.ex += ((this.dodge || 0) * .7 - this.ex) * (1 - Math.exp(-dt * 11)); this.back *= Math.exp(-dt * 7); this.jolted *= Math.exp(-dt * 16); const X = this.ex, cam = { eye: [X, 1.55 + Math.sin(t * 3.6) * .012, 0], at: [X * .4, 1.45, 10] };
      // 擂台
      G.draw('slab', mat(0, .01, 2, 0, 0, 0, 6, .06, 5.6), { tint: [.55, .6, .7], tex: K.TEX.cloth, ts: 1.4 }); G.draw('slab', mat(0, -.5, 2, 0, 0, 0, 6.3, .94, 5.9), { tint: [.05, .07, .2], tex: K.TEX.cloth }); G.fx(1, [0, .06, 2], [1.7, 0, 0], [0, 0, 1.7], [1, .15, .2], .4, .5, 0); for (const x of [-2.9, 2.9]) for (const z of [-.6, 4.6]) { G.draw('slab', mat(x, .75, z, 0, 0, 0, .16, 1.5, .16), { tint: x < 0 ? [.7, .03, .06] : [.03, .12, .7] }); G.draw('glow', mat(x, 1.56, z, 0, 0, 0, .1), { tint: x < 0 ? [1, .15, .15] : [.15, .4, 1], glow: 1 }); }
      [[.55, [.75, .04, .06]], [.92, [.8, .8, .82]], [1.29, [.04, .16, .8]]].forEach(([y, q]) => { bone([-2.9, y, 4.6], [2.9, y, 4.6], .028, { tint: q }); for (const x of [-2.9, 2.9]) bone([x, y, -.6], [x, y, 4.6], .028, { tint: q, ray: 0 }); });
      // 熊
      const hook = e && e.k === 'hook', heavy = e && e.k === 'heavy', rush = e && e.k === 'rush', wind = (hook || heavy) ? clamp(k / .72, 0, 1) : 0, go = (hook || heavy) ? clamp((k - .78) / .2, 0, 1) ** 2 : 0, B = this.back, bob = Math.sin(t * 5.5), tx = rush ? Math.sin(t * 7) * .1 : Math.sin(t * 2.4) * .16; this.bx = lerp(this.bx || 0, tx, sm); const G0 = { hL: [-.25, 1.02 + bob * .02, -.32], hR: [.25, 1.05 - bob * .02, -.32] }, P = { hip: [0, .8 + bob * .015, .02], lean: .12 - B * .45 + go * .35, twist: B * this.hitSide * .4, look: -B * this.hitSide * .7, nod: -B * .5, fL: [-.2, Math.max(0, bob) * .04, -.12], fR: [.2, Math.max(0, -bob) * .04, .1], ...G0 };
      if (rush) Object.assign(P, { hL: [-.36, .95, -.1], hR: [.36, .92, -.1], roll: Math.sin(t * 6) * .16, look: Math.sin(t * 9) * .3 }); if (hook) { const s = -e.side, h = mix(mix(G0[s > 0 ? 'hR' : 'hL'], [s * .72, 1.42, .16], ease(wind)), [-s * .05, 1.5, -.56], go); P[s > 0 ? 'hR' : 'hL'] = h; P.twist += s * (.55 * wind - 1.2 * go); } if (heavy) for (const s of [-1, 1]) P[s > 0 ? 'hR' : 'hL'] = mix(mix([s * .25, 1.03, -.32], [s * .16, 1.98, .05], ease(wind)), [s * .1, 1.32, -.56], go);
      const jab = e && e.k === 'jab' && !this.closed; if (this.closed) Object.assign(P, { hL: [-.13, 1.4, -.36], hR: [.13, 1.42, -.36] }); if (jab) { const s = e.side; if (e.low) Object.assign(P, { hL: [-.14, 1.46, -.34], hR: [.14, 1.48, -.34], [s > 0 ? 'hR' : 'hL']: [s * .5, 1.62, -.05], lean: -.1 }); else P[s > 0 ? 'hR' : 'hL'] = [s * .46, .82, -.1]; const q = [this.bx + s * .1, e.low ? 1.02 : 1.66, 1.5], c = s < 0 ? [1, .1, .15] : [.1, .4, 1]; G.fx(5, q, [.28, 0, 0], [0, .28, 0], c, .15, 1.3 + .4 * Math.sin(t * 12), 0); G.light(add(q, [-.1, 0, -.2]), add(q, [.1, 0, -.2]), c.map((v) => v * 4), 1.6, 0, .3); } // 放下手＝頭露出來；抬高手＝肚子露出來
      const S = 1.12, bz = 2 + B * .25 - go * .55, r = K.actor([this.bx, .04, bz], 0, S, P, { head: 'bear', headTint: [1, 1, 1], headS: .29, coat: [.16, .075, .035], skin: [.16, .075, .035], pants: [.5, .02, .04], shoe: [.5, .4, .1], glove: [.7, .02, .03], wide: 1.4, hit: this.jolted * .12 });
      for (const [q, s] of [[r.hL, -1], [r.hR, 1]]) { const f = norm([-s * .15 - (hook && -e.side === s ? -s * wind * .3 : 0), .25 - go * .3, -1]), x = norm(cross([0, 1, 0], [-f[0], -f[1], -f[2]])), z = f.map((v) => -v), y = cross(z, x), w = 1.25; G.draw('glove', basis(x.map((v) => v * w * -s), y.map((v) => v * w), z.map((v) => v * w), q), { tint: [.85, .03, .04] }); if ((hook && -e.side === s) || heavy) { G.fx(5, add(q, f, .1), [.3 + wind * .35, 0, 0], [0, .3 + wind * .35, 0], heavy ? AMBER : [1, .1, .06], .25, 1.8 * wind, 0); if (go > 0) sg.trail('g' + s, add(q, [0, .12, 0]), add(q, [0, -.12, 0]), t, [1, .2, .08], 2.6, .2); } }
      if (rush) for (let j = 0; j < 5; j++) { const a = t * 5 + j * PI * .4, h = this.head(); G.draw('glow', mat(h[0] + Math.cos(a) * .42, 2.12 + Math.sin(a * 2) * .04, bz + Math.sin(a) * .4, 0, 0, 0, .06), { tint: GOLD, glow: 1.5, ray: 0 }); }
      // 自己的拳套
      for (const i of [0, 1]) { const s = i ? 1 : -1, f = this.fist[i] < .24 ? Math.sin(this.fist[i] / .24 * PI) ** .7 : 0, rest = this.g ? [s * .2, 1.27, .82] : [s * .37, 1.1 + Math.sin(t * 5 + i * 2) * .015, .72], to = [(this.bx || 0) - X + s * .05, this.low ? 1.02 : 1.6, 1.62], q = add(mix(rest, to, f), [X, 0, 0]), d = norm(this.g ? [-s * .25, .9, .4] : mix([-s * .22, .25, 1], [0, .12, 1], f)), z = d.map((v) => -v), x = norm(cross([0, 1, 0], z)), y = cross(z, x), w = 1.1, col = i ? [.05, .2, .95] : [.95, .04, .06]; G.draw('glove', basis(x.map((v) => v * w * s), y.map((v) => v * w), z.map((v) => v * w), q), { tint: col }); bone(add(q, z, .1), [X + s * .46,   .85, .12], .06, { tint: rgb(look().main) }); if (f > .05) { sg.trail('f' + i, add(q, [0, .1, 0]), add(q, [0, -.1, 0]), t, col, 2.4, .14); G.light(q, add(q, d, .1), col.map((v) => v * 4 * f), 3, 0, .5); } if (this.combo >= 10 && Math.random() < dt * 70) G.emit(2, add(q, [0, .05, 0]), { dir: [0, .8, -.3], spread: .35, speed: 1.1, life: .5, size: .032, color: [7, 2.3, .45], g: -1.6, jitter: .05 }); }
      if (this.g) { G.fx(4, [X, 1.45, 1], [.55, 0, 0], [0, .55, 0], AMBER, .35, 1.3, 0); G.light([X - .2, 1.4, 1], [X + .2, 1.4, 1], [1.6, .8, .2], 2.5, 0, .2); }
      G.light([-1, 3.2, .8], [1, 3.2, .8], [5, 4.2, 3.6], 6.5, 0, .1); G.light([-.6, 2.1, .7], [.6, 2.1, .7], [2.4, 2.1, 1.8], 3, 0, 0); G.light([-1.2, 2, 4], [1.2, 2, 4], [1.4, .5, 2.6], 5, 0, 0); K.world('arena', 0, t, { hype: clamp(this.combo / 14 + this.back * .5, 0, 1) });
      sg.end({ ...cam, roll: -X * .1, scroll: 4, moved: 0, vignette: .9 }, this.shake);
      const [x, y] = G.project(add(this.head(), [0, 0, -.3]), cam); this.hud(c, x, y, G.project([this.bx || 0, 1.02, 1.6], cam)[1]);
    }
  }
  K.swap('box', Boxing3D);
})(window);
