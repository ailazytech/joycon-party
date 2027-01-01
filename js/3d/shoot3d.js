// 夜市驅魔 3D 版：坐在貨車後斗往後看，停車時鏡頭真的轉向左右上下。命中改用 3D 投影的位置與大小
(function (root) {
  'use strict';
  const { text, clamp, W, H, rand } = root.Kit, G = root.Gfx, K = root.Kit3, { mat } = G, { add, norm, sub, mix, along } = K, PI = Math.PI, DZ = 1.72, EYE = 2.05;
  const COL = [[.1, .55, 1], [1, .2, .6]], VIEWS = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };
  class Shoot3D extends root.Kit.Shoot {
    constructor() { super(); this.st = new K.Stage(); this.tracers = []; this.shells = []; this.was = 0; this.c3 = this.lens([0, 0]); this.bump = 0; }
    lens(v) { const y = v[0] * 1.45, p = v[1] > 0 ? v[1] * .8 : v[1] * .72, e = [0, EYE + (this.bump || 0), .1]; return { eye: e, at: [e[0] + Math.sin(y) * Math.cos(p) * 10, e[1] + Math.sin(p) * 10 - .25, e[2] + Math.cos(y) * Math.cos(p) * 10] }; }
    // 妖怪在世界裡的位置：腳底與身高
    place(m) {
      if (m.peek) { if (!m.p3) { const at = super.P(Object.assign({}, m, { t: 1, view: this.look })), cam = this.lens(m.view), sx = clamp(at[0], 150, W - 150), one = sub(G.unproject(sx, at[1], 1, cam), cam.eye), dk = m.view[1] < 0 ? clamp((1.22 - EYE) / Math.min(-.1, one[1]), .9, 2.1) : 2.4, h = m.h3 = dk * .285, c = add(cam.eye, one, dk); m.p3 = [c[0], c[1] - h / 2, c[2]]; m.yaw = m.view[0] * 1.45; } const up = clamp(m.t / .3, 0, 1); return { p: add(m.p3, [0, -.55 * m.h3 * (1 - up), 0]), h: m.h3, yaw: m.yaw, fade: m.t < .3 ? 1 - up : 0 }; }
      const h = m.size * (m.s === '🐗' || m.s === '🐺' ? 1 : m.s === '🦇' ? 1.1 : m.s === '🧨' ? .8 : 1.55); return { p: [clamp(m.x, -3.2, 3.2) * 1.2, (m.h || 0) * 1.5, Math.max(.4, m.z * DZ)], h, yaw: 0, fade: clamp((m.z - 14) / 4, 0, 1) };
    }
    P(m) { const { p, h } = this.place(m), [x, y, k] = G.project([p[0], p[1] + h * .55, p[2]], this.c3); return [x, y, h * k]; }
    event(e) {
      const n = this.shots, g0 = this.guns, id = e.from || null; super.event(e); if (this.shots === n) return; const g = g0.get(id), i = [...g0.keys()].indexOf(id); let d = 14, hit = null; for (const m of this.mobs) if (m.hurt >= .12) { const q = this.place(m); d = Math.max(.8, G.project([q.p[0], q.p[1], q.p[2]], this.c3)[2] ? 620 / G.project(add(q.p, [0, q.h * .55, 0]), this.c3)[2] : 8); hit = m; }
      const to = G.unproject(g.x, g.y, d, this.c3), c = COL[i % 2]; this.tracers.push({ i, to, c, t: 0 }); this.st.kick = [rand(-.008, .008), .012]; if (g.muz) this.shells.push({ p: [...g.muz], v: [(i ? -1 : 1) * rand(1.1, 1.7), rand(1.5, 2.3), rand(-.3, .3)], w: rand(8, 20), t: 0 });
      if (hit) this.st.hit(to, hit.head ? [1, .7, .2] : c, hit.head ? .7 : .3, { dir: [0, .5, -.7], size: .35 + d * .09, feel: .35 }); else if (d > 9) { this.st.sparks(to, 18, c, { speed: 4 }); this.st.flare(to, .5, c, .12, 1.4); }
    }
    kill(m, head) { const { p, h, yaw } = this.place(m), q = [p[0], p[1] + h * .6, p[2]]; super.kill(m, head); if (m.bomb) this.st.boom(q, [1, .42, .1], 1.1); else { this.st.kill(m.s, p, h, { yaw, seed: m.p % 1 }); if (head) { this.st.ring(q, .9, [1, .7, .2], .4, 2.4); this.st.ripple(q, .35); } if (m.boss) { this.st.boom(q, [1, .45, .15], 1.8); for (let i = 0; i < 6; i++) this.st.bolt([q[0] + rand(-3, 3), 9, q[2]], add(q, [rand(-1, 1), rand(-1, 1), 0]), [.6, .75, 1], .3 + i * .1); } } }
    draw(c) {
      c.clearRect(-80, -80, W + 160, H + 160);
      const t = this.t, st = this.st, dt = st.step(t, this.vt), d = this.cam * DZ, moved = d - this.was, k = -this.v / 12, turned = Math.max(Math.abs(this.look[0]), Math.abs(this.look[1])); this.was = d; this.bump = Math.sin(t * 31) * .012 * k + Math.sin(t * 13) * .01 * k; const cam = this.c3 = this.lens(this.look); let lit = 0;
      // 貨車與煞車燈
      const on = this.phase === 'stop' || turned > .3; G.draw('truck', mat(0, this.bump * .6, 0, Math.sin(t * 17) * .003 * k, 0, 0), { tint: on ? [1, .05, .03] : [.3, .02, .02], glow: on ? 1.6 : .4 }); G.light([-.9, .78, 2.6], [.9, .78, 2.6], on ? [5, .35, .2] : [1, .08, .05], 5, 0, .35);
      if (k > .3 && Math.random() < dt * 50 * k) for (const q of [-1, 1]) G.emit(1, [q * .9, .08, 2.4], { dir: [0, .4, 1], spread: .3, speed: 4, life: .9, size: .14, color: [.05, .05, .07], g: -.2, stretch: 0, kind: 1 });
      // 妖怪
      for (const m of this.mobs) {
        const { p, h, yaw, fade } = this.place(m), left = m.peek ? 1 - m.t / m.life : 1, tint = K.yokai(m.s, p, h, t, { yaw, fade, seed: (m.p3 ? m.p3[0] * 3.7 + 9 : m.p + m.x) % 1, hit: m.hurt > 0 ? 1 : 0, heat: m.boss ? 1 - m.hp / (12 + this.round * 5) : 0, atk: m.peek ? clamp(1 - left * 2.4, 0, 1) : clamp(1.6 - m.z * .4, 0, 1), run: m.peek ? 0 : 1 });
        if (m.peek && m.view[1] <= 0) { const f = sub(cam.at, cam.eye).map((v) => v / 10), flat = m.view[1] < 0; G.fx(4, add(m.p3, flat ? [0, -.02, 0] : [f[0] * .4, h * .5, f[2] * .4]), flat ? [h * .8, 0, 0] : [f[2] * h * .75, 0, -f[0] * h * .75], flat ? [0, 0, h * .8] : [0, h * .75, 0], left < .35 ? [1, .1, .1] : tint, clamp(m.t / m.life, .12, .85), 1.2, 0); }
        if (lit < 5) { lit++; const b = m.boss ? 4 : 1, f = norm(sub(cam.eye, p)), q = add([p[0], p[1] + h * .6, p[2]], f, h * .55); G.light(add(q, [-.2, .2, 0]), add(q, [.2, .2, 0]), [1.2 * b, .9 * b, .8 * b], 2.6 * b, 0, 0); if (m.hurt > 0 || m.boss) G.light(q, add(q, [0, .1, 0]), tint.map((v) => v * 4), 3, 0, .8); }
      }
      // 槍、火光、曳光
      const [r, u, f] = G.axes(cam), all = [...this.guns.values()], V = (x, y, z) => cam.eye.map((e, i) => e + r[i] * x + u[i] * y + f[i] * z);
      all.forEach((g, i) => {
        const side = all.length > 1 ? (i ? -1 : 1) : 1, dip = g.load > 0 ? Math.sin(clamp(g.load / .35, 0, 1) * PI) : 0, rec = Math.max(0, .1 - g.fire) * 10, at = V(side * .24, -.26 - dip * .16, .62 - rec * .06), aim = norm(sub(G.unproject(g.x, g.y, 9, cam), at)), dir = norm(add(aim, u, rec * .22 - dip * .9)), x = norm(K.cross(u, dir)), y = K.cross(dir, x), col = COL[i % 2], muz = add(add(at, dir, .52), y, .025), full = g.ammo / 8; G.draw('gun', G.basis(x, y, dir, at), { tint: col, glow: g.load > 0 ? .3 + Math.sin(t * 50) * .2 : .15 + full * .9 + rec * 2 }); g.muz = muz;
        if (g.fire < .07) { G.fx(2, muz, r.map((v) => v * .34), u.map((v) => v * .34), col, g.fire * 9, 3, 0); G.light(muz, add(muz, dir, .3), col.map((v) => v * 9 + 2), 6, 0, .8); if (g.fire < dt * 1.5) G.emit(24, muz, { dir, spread: .35, speed: 7, life: .35, size: .007, color: col.map((v) => v * 7 + 1), stretch: .02 }); }
        const lp = add(at, u, .35); if (!i) G.light(lp, add(lp, r, .1), [.5, .45, .5], 1.2, 0, 0);
      });
      this.shells = this.shells.filter((s) => { s.t += dt; s.v[1] -= 9.8 * dt; s.p = add(s.p, s.v, dt); G.draw('slab', mat(...s.p, s.t * s.w, s.t * s.w * .7, 0, .011, .011, .034), { tint: [.95, .62, .18], ray: 0 }); return s.t < .8; }); // 拋出來的彈殼
      this.tracers = this.tracers.filter((q) => { q.t += dt / .14; const g = all[q.i]; if (!g || !g.muz || q.t >= 1) return false; q.from ||= g.muz; const w = .035 * (1 - q.t), n = norm(K.cross(sub(q.to, q.from), f)), a = mix(q.from, q.to, q.t * .8), b = q.to; for (const e of [-1, 1]) { G.quad(add(a, n, e * w), a, b, add(b, n, e * w * 1.6), .3 + q.t * .6, q.t * .7, q.c, 9); } return true; });
      K.world('storm', d, t); if (turned > .5 && this.look[1] > .3) G.light([-2, 5, 3], [2, 5, 3], [2, 1, .6], 7, 0, 0);
      st.end({ ...cam, scroll: d, moved, blur: k > .5 && turned < .1 ? (k - .5) * .016 : 0, roll: Math.sin(t * 9) * .003 * k, vignette: .85 }, this.shake, turned > .5 ? 0 : moved);
      // 標記與計分
      for (const m of this.mobs) { const [x, y, s] = this.P(m); if (m.peek && !m.bomb) { const left = 1 - m.t / m.life; c.strokeStyle = left < .35 ? '#ff3c5a' : '#ffe45c'; c.lineWidth = left < .35 ? 9 : 4; c.beginPath(); c.arc(x, y, s * (.45 + left * .35), 0, 7); c.stroke(); } else if (m.boss) { const q = m.hp / (12 + this.round * 5); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(W / 2 - 220, 96, 440, 22); c.fillStyle = '#ff3c5a'; c.fillRect(W / 2 - 217, 99, 434 * clamp(q, 0, 1), 16); } else if (!m.peek && m.z < 3.2 && x > -999) { c.strokeStyle = '#ff4f6d'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, s * .45, 0, 7); c.stroke(); } }
      if (this.mobs.some((m) => m.peek && !m.bomb && m.t / m.life > .7) && !this.cover) text(c, '要攻擊了！打掉，或往下壓躲', W / 2, 610, 34, '#ff9d6b'); this.hud(c, false);
    }
  }
  K.swap('shoot', Shoot3D);
})(window);
