// 夜市跑酷 3D 版：判定沿用 Kit.Run，這裡是第三人稱鏡頭、角色動作與斬擊特效
(function (root) {
  'use strict';
  const { text, clamp, W, H, look, rand, HEAVY } = root.Kit, G = root.Gfx, K = root.Kit3, { mat } = G, { lerp, rgb, along, norm, add } = K, PI = Math.PI, LANE = 2.4, ME = 2.75, AIR = .8;
  const HI = { '👻': 1.5, '👺': 1.75, '👹': 2.1 };
  class Run3D extends root.Kit.Run {
    constructor() { super(); this.st = new K.Stage(); this.waves = []; this.cx = 0; this.was = 0; }
    proj(x, z) { const [a, b, k] = G.project([x * LANE, 0, z - ME]); return [clamp(a, 80, W - 80), clamp(b, 440, 620), k / 1250]; }
    slash(power) {
      const k = this.charge, w = this.way || [-(this.side || 1), 0], side = this.side = Math.sign(w[0]) || -(this.side || 1), a = this.cutA = Math.atan2(w[1], w[0]); super.slash(power); const c = k >= 1 ? [1, .62, .16] : rgb(look().trail), x = this.x * LANE, st = this.st;
      this.waves.push({ x, z: .7, k, c, p: power, far: 12 + k * 12, tilt: Math.atan(Math.tan(a)) || 0 }); st.shove(power * .35, w); st.ca = .15 + power * .4 + k; if (k > .3) { st.punch = .4 + k * .6; st.ring([x, .05, .3], 1.6 + k * 2, c, .6, 2, true); st.sparks([x, .9, .6], 60 + k * 240, c, { dir: [0, .3, 1], spread: .7, speed: 9 }); } if (k >= 1) { st.flash = .3; st.fx(4, [x, .04, .2], [2, 0, 0], [0, 0, 2], c, .9, 2); }
    }
    hurt(m, dmg) { const h = HI[m.s] || 1.6, p = [m.lane * .62 * LANE, 0, m.z - this.dist - ME], q = [p[0], h * .55, p[2] - .2]; super.hurt(m, dmg); const a = this.cutA ?? rand(-.5, .5), k = this.hitK ?? .5, dead = m.hp <= 0; K.cutFx(this.st, q, a, 1.05, dead || k >= HEAVY ? [1, .62, .16] : rgb(look().trail), k); if (dead) this.st.kill(m.s, p, h, { seed: m.z % 1, cut: a, k }); else m.reel = { v: [Math.cos(a), Math.sin(a)], k, t: 0 }; }
    crash(s) { super.crash(s); const x = this.x * LANE; this.st.hit([x, .9, .5], [1, .45, .2], .85, { dir: [0, .3, -1], size: 1 }); this.st.dust([x, .03, .2], 1.1); this.st.ca = 2; }
    hunt() { super.hunt(); const x = this.x * LANE, st = this.st; st.flash = .25; st.ring([x, .05, .3], 3, [1, .35, .12], .6, 2.4, true); st.sparks([x, 1, .4], 220, [1, .4, .12], { dir: [0, .6, .6], spread: .9, speed: 8 }); st.punch = .7; }
    smash(o) { super.smash(o); const x = (o.kind === 'wall' ? o.lane * .62 : this.x) * LANE; this.st.hit([x, .8, .6], [1, .55, .2], .7, { dir: [0, .5, 1], size: 1 }); this.st.sparks([x, .8, .6], 90, [1, .6, .25], { dir: [0, .6, 1], spread: .8, speed: 7 }); this.st.dust([x, .03, .5], 1); }
    update(dt, input) {
      const n = this.items.length, sc = this.score, b = this.boss, bhp = b && b.hp, near = this.items.filter((o) => o.kind === 'coin' && o.z - this.dist < 3.4), was = this.air; super.update(dt, input);
      for (const o of near) if (!this.items.includes(o) && this.score > sc) { this.st.sparks([o.lane * .62 * LANE, .9, .1], 40, [1, .7, .2], { speed: 3 }); this.st.ring([o.lane * .62 * LANE, .9, .1], .5, [1, .7, .2], .3, 1.5); }
      if (this.air <= 0 && was > 0) { this.st.dust([this.x * LANE, .03, 0], .9); this.st.ring([this.x * LANE, .05, 0], .9, [.7, .75, .9], .3, 1, true); this.st.punch = Math.max(this.st.punch, .18); root.Sound.hit(.25, 'rock'); } /* 落地 */
      if (b && !this.boss) { const p = [b.x * LANE, 0, 5.2]; if (b.hp > 0) this.st.kill(b.s, p, 3.2); else { this.st.boom([p[0], 1.6, p[2]], [1, .5, .15], 1.6); this.st.sever([p[0], 1.6, p[2]], .3, .8); this.st.kill(b.s, p, 3.3, { cut: .3 }); } }
    }
    draw(c) {
      c.clearRect(-80, -80, W + 160, H + 160);
      const t = this.t, st = this.st, dt = st.step(t, this.vt), push = this.thrust, d = this.dist, moved = d - this.was, fast = clamp(this.v / 16, 0, 1), X = this.x * LANE, ch = this.charge, tr = rgb(look().trail), coat = rgb(look().main), sub = rgb(look().sub); this.was = d; this.cx += (X - this.cx) * Math.min(1, dt * 7); if (push) { this.thrust = null; st.shove(push.k, push.dir || [0, 0]); }
      const Z = (o) => o.z - d - ME, sorted = this.items.map((o) => [o, Z(o)]).filter(([, z]) => z < 62 && z > -3.4);
      // 主角
      const up = Math.sin(PI * clamp(this.air / AIR, 0, 1)), low = this.duck > 0, sw = this.cut < .3 ? this.cut / .3 : -1, ph = d * 1.55, run = clamp(this.v / 9, 0, 1); let P = K.runPose(ph, run);
      if (this.v < .4) P = { hip: [0, .8 + Math.sin(t * 3) * .012, 0], lean: .08, fL: [-.14, 0, -.08], fR: [.14, 0, .14] };
      if (up > 0) Object.assign(P, { fL: [-.12, .28, .22], fR: [.14, .36, -.3], pL: -.7, lean: .24, hL: [-.55, 1.3, .1] }); if (low) Object.assign(P, { hip: [0, .3, .1], lean: -.5, fL: [-.12, .02, -.72], fR: [.2, .05, -.2], hL: [-.45, .25, .4], kR: [.5, 1, -.2] }); // 滑壘
      const y = up * 1.05, s1 = this.side || 1, ease = sw < 0 ? 0 : 1 - (1 - sw) ** 3, sa = lerp(1.9, -1.9, ease) * s1; let dir;
      if (sw >= 0) { P.twist = (P.twist || 0) - Math.sin(sa) * -.7; P.hR = [Math.sin(sa) * .46 + .05, 1.12 + (1 - ease) * .22 * s1, -Math.cos(sa) * .46]; P.eR = [.6, -.4, .6]; dir = [Math.sin(sa * 1.25), .18 * (1 - ease * 2) * s1, -Math.cos(sa * 1.25)]; }
      else if (ch > 0) { P.hR = [.34, 1.02, .22]; P.hL = [.1, 1.02, .05]; P.twist = .5; dir = [.55, .1, .85]; } else dir = [.35, .62 + Math.sin(ph) * .08 * run, .7];
      if (this.stun) P.roll = Math.sin(t * 34) * .16;
      const me = K.actor([X, y, 0], PI + clamp((this.lane * .62 - this.x) * .9, -.5, .5), 1, K.mirror({ ...P, roll: (P.roll || 0) + (this.lane * .62 - this.x) * .5 }), { head: 'headH', headTint: sub, coat, skin: [.82, .52, .36], pants: [.025, .03, .1], ray: 2, wind: [(this.cx - X) * 6, fast * 5, -.6 - fast * 26], hit: this.stun ? .09 + .09 * Math.sin(t * 40) : 0 });
      const wd = me.dir([-dir[0], dir[1], dir[2]]), bigK = sw >= 0 ? this.big || 0 : ch, big = 1 + bigK * .25, bc = bigK >= 1 ? [1, .62, .16] : tr, base = me.hL, tip = add(base, norm(wd), 1.08 * big); G.draw('katana', along(base, wd, big, big, me.dir([0, 0, 1])), { tint: bc, glow: .5 + ch * 1.6 + (sw >= 0 ? 1.2 : 0) }); G.light(add(base, norm(wd), .3), tip, bc.map((v) => v * (1 + ch * 4 + (sw >= 0 ? 4 : 0))), 5, sw >= 0 || ch > .1 ? 1 : 0, .6);
      if (sw >= 0) st.trail('me', add(base, norm(wd), .25), add(base, norm(wd), 1.12 * big), t, bc, 3 + (this.big || 0) * 3, .16);
      if (ch > 0) { if (Math.random() < dt * 90 * (.4 + ch)) { const a = rand(0, 2 * PI), r = rand(.6, 1.4); G.emit(1, [X + Math.cos(a) * r, .1 + y, Math.sin(a) * r], { dir: [-Math.cos(a) * .7, 1, -Math.sin(a) * .7], spread: .15, speed: 2.2, life: .8, size: .014, color: bc.map((v) => v * 6 + .5), g: -2 }); } G.fx(4, [X, .03, 0], [1.1, 0, 0], [0, 0, 1.1], bc, .5 + .02 * Math.sin(t * 5), ch * 1.1, 0); }
      if (fast > .45 && !up) { if (Math.random() < dt * 60 * fast) G.emit(2, [X + rand(-.15, .15), .04, .1], { dir: [0, .5, -1], spread: .5, speed: 3, life: .5, size: .01, color: [1.2, 1.6, 2.6], g: 7 }); }
      // 障礙、金幣、妖怪
      let lit = 0; for (const [o, z] of sorted) {
        const x = o.lane * .62 * LANE, fade = clamp((z - 46) / 14, 0, 1);
        if (o.kind === 'coin') { G.draw('coin', mat(x, .95 + Math.sin(t * 4 + o.z) * .08, z, 0, t * 4 + o.z, 0, 1.15), { fade, ray: 2 }); if (z < 10 && lit < 3) { lit++; G.light([x, .95, z], [x, .96, z], [1.3, .8, .2], 1.6, 0, .5); } }
        else if (o.kind === 'lantern') { const y = 1.15 + Math.sin(t * 3) * .1; G.draw('lantern', mat(x, y, z, 0, t * 1.6, Math.sin(t * 2.4) * .12, 1.15), { fade, tint: [1, .12, .05], glow: 2.2 }); G.light([x, y, z - .3], [x, y + .1, z - .3], [9, 2.2, .7], 5, 0, .8); G.fx(4, [x, .04, z], [.9, 0, 0], [0, 0, .9], [1, .3, .1], .5, 1.4, 0); }
        else if (o.kind === 'wall') G.draw('barrel', mat(x, 0, z, 0, (o.z % 1) - .5, 0, .92), { fade, seed: o.z % 1 });
        else if (o.kind === 'low') { G.draw('fence', mat(0, 0, z), { fade, tint: [.2, 1, .45], glow: 1 }); if (z < 16) G.light([-2, .55, z], [2, .55, z], [.4, 1.8, .8], 3, 0, .5); }
        else if (o.kind === 'high') { G.draw('gate', mat(0, 0, z), { fade, tint: [1, .7, .15], glow: 1 }); if (z < 16) G.light([-2, 1.1, z], [2, 1.1, z], [2, 1.2, .3], 3, 0, .5); }
        else { const h = HI[o.s] || 1.6, R = o.reel; let rx = 0, ry = 0, rz = 0; if (R) { R.t += dt; const w = Math.exp(-R.t * 6) * Math.min(1, R.t * 24) * R.k; rx = R.v[0] * w * 1.1; ry = Math.max(0, R.v[1]) * w * .8; rz = w * .6; if (R.t > .8) o.reel = null; } const tint = K.yokai(o.s, [x + rx, ry, z + rz], h, t, { seed: (o.z * .37) % 1, hit: o.hit > 0 ? 1 : 0, fade, ...(this.fever > 0 ? { yaw: PI, run: 1 } : { atk: clamp(1 - z / 7, 0, 1) }), heat: 1 - o.hp / o.max }); if (z < 14 && lit < 6) { lit++; G.light([x, h * .5, z - .6], [x, h * .8, z - .6], tint.map((v) => v * 2.4 + .3), 3, 0, .5); } }
      }
      if (this.boss) { const b = this.boss, x = b.x * LANE; K.yokai(b.s, [x, 0, 5.6], 3.3, t, { hit: b.hit > 0 ? 1 : 0, heat: 1 - b.hp / b.max, atk: .3 + .3 * Math.sin(t * 3), run: 1 }); const q = K.KIND[b.s][1]; G.light([x - 1, 3, 4], [x + 1, 3, 4], [6, 3.8, 3], 6, 0, 0); G.light([x, .4, 6.6], [x, 2, 6.6], q.map((v) => v * 5), 5, 0, .8); if (Math.random() < dt * 60) G.emit(1, [x + rand(-1, 1), .3, 5.6], { dir: [0, 1, 0], spread: .3, speed: 2.4, life: 1.2, size: .02, color: [6, 2, .5], g: -1 }); }
      // 飛出去的斬擊波
      this.waves = this.waves.filter((w) => { const v = 34 * dt; w.z += v; const a = clamp(w.z / w.far, 0, 1), s = 1 + w.k * 1.5; const pw = w.p ?? .5; G.fx(0, [w.x, 1 + w.k * .2, w.z], [Math.cos(w.tilt) * s * (.7 + .6 * pw), Math.sin(w.tilt) * s * (.7 + .6 * pw), 0], [-Math.sin(w.tilt) * .25, .2, .75], w.c, a * .8, 1.5 + 2.2 * pw + w.k * 2.5, w.tilt); G.light([w.x - s * .7, 1, w.z], [w.x + s * .7, 1, w.z], w.c.map((q) => q * 4 * (1 - a)), 4.5, 0, .5); if (Math.random() < dt * 200) G.emit(2, [w.x + rand(-s, s), 1, w.z], { dir: [0, .2, .6], spread: .5, speed: 3, life: .5, size: .011, color: w.c.map((q) => q * 6 + .5) }); return w.z < w.far; });
      G.light([X - .6, 3, -1.4], [X + .6, 3, -1.4], [1.5, 1.2, 1.1], 5, 0, 0); K.world('maple', d, t);
      st.end({ eye: [this.cx * .62, 2.15 + y * .22 - (low ? .3 : 0), -3.5 - fast * .4], at: [this.cx * .8, 1.2 + y * .25, 4], roll: (this.cx - X) * .05, zoom: 1.02 - fast * .12, scroll: d, moved, blur: fast > .6 ? (fast - .6) * .035 : 0, ca: fast * .25, energy: Math.max(ch, this.fever > 0 ? .8 : 0), vignette: .8 + fast * .2 }, this.shake, moved);
      const lamp = sorted.find(([o, z]) => o.kind === 'lantern' && z > .3 && z < 30); if (lamp) { const [o, z] = lamp, [x, yy, k] = G.project([o.lane * .62 * LANE, 2, z]); text(c, '撿燈籠！', clamp(x, 160, W - 160), clamp(yy, 300, 540), clamp(k * .4, 26, 52), '#ff8a5c'); }
      const next = this.fever <= 0 && sorted.filter(([o, z]) => (o.kind === 'low' || o.kind === 'high') && z > .3 && z < 22)[0]; if (next) { const [o, z] = next, [x, yy, k] = G.project([0, o.kind === 'low' ? 1.25 : 2.1, z]); text(c, o.kind === 'low' ? '跳！' : this.leg ? '蹲！' : '往下揮，滑過去！', clamp(x, 200, W - 200), clamp(yy, 320, 560), clamp(k * .5, 26, 64), o.kind === 'low' ? '#5cffb0' : '#ffe45c'); }
      for (const [o, z] of sorted) if (o.kind === 'foe' && z > .3 && z < 21) { const [x, yy, k] = G.project([o.lane * .62 * LANE, (HI[o.s] || 1.6) + .25, z]), w = clamp(k * .9, 24, 150); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x - w / 2, yy, w, 8); c.fillStyle = o.hp <= this.atk ? '#5cffb0' : '#ff3c5a'; c.fillRect(x - w / 2, yy, w * clamp(o.hp / o.max, 0, 1), 8); }
      this.hud(c);
    }
  }
  K.swap('run', Run3D);
})(window);
