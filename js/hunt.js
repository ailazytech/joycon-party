// 獵妖行：左搖桿走路，右手把就是刀。揮的方向決定掃一排還是劈一個、把他打往哪邊；力道決定多痛、退多遠、能不能打斷他
// 這裡只有規則（不碰畫面，能離線測），畫面在 js/3d/hunt3d.js，場景在 js/places.js。座標和極限運動一樣：x 右、y 上、z 前（公尺），yaw 右轉為正
(function (root) {
  'use strict';
  const KIT = root.Kit, { text, rand, pick, clamp, W, grade, GRADE, HEAVY, heavy, BladeGame, Wild, Down } = KIT, { lerp, wrap, box, GOLD, CYAN, MINT, RED, LIST } = KIT.WILD, S = root.Sound, HP = root.HapticsLib.HAPTICS;
  const { PI, sin, cos, abs, min, max, hypot, atan2, exp, round, floor, sign } = Math, near = (v, to, k, dt) => v + (to - v) * (1 - exp(-dt * k)), between = (a, b) => hypot(a.x - b.x, a.z - b.z), toward = (a, b) => atan2(b.x - a.x, b.z - a.z);
  LIST.hunt = ['lane', 'yard', 'grove', 'crest'];
  const TIME = 200, RUN = 4.7, REACH = 1.75, G = 9.81, GAP = 32, LIFE = 100, GUARD = { h: '刀橫著擋', v: '刀豎起來擋', '': '閃開！' };

  // h 身高、r 身體半徑、w 多重（越重越打不動）、poise 吃多少力道才會踉蹌、v 走多快、p 打倒幾分
  const KIND = {
    '👻': { name: '遊魂', h: 1.5, r: .4, hp: 28, poise: 8, w: .6, v: 2.7, p: 30, does: ['lunge'] },
    '🧟': { name: '殭屍', h: 1.76, r: .4, hp: 52, poise: 20, w: 1, v: 1.8, p: 45, does: ['claw'] },
    '👺': { name: '天狗', h: 1.86, r: .42, hp: 62, poise: 20, w: .9, v: 3.2, p: 60, does: ['fan', 'gale'] },
    '👹': { name: '赤鬼', h: 2.35, r: .62, hp: 150, poise: 58, w: 2.4, v: 1.6, p: 120, does: ['smash', 'sweep'] },
    '🐲': { name: '夜叉王', h: 3.3, r: .95, hp: 620, poise: 150, w: 7, v: 1.9, p: 400, does: ['smash', 'sweep', 'stomp', 'rush'], boss: true },
  };
  // 招式。wind 預備幾秒、near／far 離多遠會用、reach 打得到多遠、arc 左右多寬（弧度）、way 刀怎麼擋、leap 出手時往前撲多遠、rest 收招幾秒
  const MOVE = {
    lunge: { wind: .66, far: 3.8, reach: 1.25, arc: 1, dmg: 9, way: 'h', leap: 3, rest: 1 },
    claw: { wind: .8, far: 2.7, reach: 1.7, arc: .9, dmg: 11, way: 'h', leap: 1.2, rest: 1.1 },
    fan: { wind: .66, far: 2.9, reach: 2.1, arc: 1.3, dmg: 12, way: 'v', leap: 1, rest: .9 },
    gale: { wind: .85, near: 4.2, far: 11, dmg: 10, shot: true, rest: 1.3 },
    smash: { wind: 1.05, far: 3, reach: 2.6, arc: .85, dmg: 22, way: 'h', leap: .8, rest: 1.6, quake: 1.8 },
    sweep: { wind: 1, far: 3, reach: 2.8, arc: 1.8, dmg: 18, way: 'v', leap: .4, rest: 1.5 },
    stomp: { wind: 1.2, far: 5, reach: 4.4, arc: 9, dmg: 20, way: '', leap: 0, rest: 1.9, quake: 4.4 },
    rush: { wind: .95, near: 5, far: 13, reach: 1.7, arc: 1.2, dmg: 20, way: 'h', leap: 8, rest: 1.8 },
  };
  const WAVES = [['👻', '👻'], ['🧟', '👻', '🧟'], ['👺', '🧟', '👻', '👻'], ['👹', '🧟', '🧟'], ['👺', '👺', '👻', '👻', '🧟'], ['👹', '👺', '👹', '👻'], ['🐲', '👻', '👻']];
  const DIR = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }, REST = (() => { const l = hypot(.42, .5, .76); return { x: .42 / l, y: .5 / l, z: .76 / l }; })(); // 沒接手把時刀擺在這

  class Hunt extends Wild {
    constructor() { super('hunt', TIME); this.blades = {}; this.clear_(); }
    clear_() { Object.assign(this, { foes: [], shots: [], moons: [], food: [], T: null, hp: LIFE, wi: 0, kills: 0, down: 0, safe: 0, roll: 0, rolled: -9, held: 0, boss: null, script: null, charmAt: -9, loose: 0, flow: 0, hurtT: 9, best: 0, clean: true, tempo: 1 }); } // tempo：妖怪多兇。一群打完沒受傷就變兇（分數也多），倒下就放軟
    start() {
      const L = this.L, z = 14, t = L.tk(z), yaw = this.road(z); this.clear_(); this.stairs = (L.s.marks || []).filter((m) => m.k === 'steps'); this.z0 = z; this.waves = WAVES.map((list, i) => ({ list, z: z + 24 + i * GAP + (i === WAVES.length - 1 ? 6 : 0), st: 0 })); this.goal = this.waves.at(-1).z + 13;
      this.b = { x: t[0], z, y: this.ground(t[0], z), vx: 0, vy: 0, vz: 0, px: 0, pz: 0, yaw, gone: 0, sp: 0 }; this.view = { yaw, pit: 0 };
    }
    idle(dt, input) { this.arm(dt, input); }
    road(z) { return Down.prototype.road.call(this, z); } stair(z) { return Down.prototype.stair.call(this, z); }
    // 腳踩到的高度：石階是一階一階的
    ground(x, z) { return Down.prototype.ground.call(this, x, z, 0); }
    get heat() { return this.foes.length ? .42 : .08; }
    get wave() { return this.waves[this.wi]; }
    get stopZ() { const w = this.wave; return w ? w.z + 13 : this.goal; }

    act(e) {
      if (this.down > 0 || this.done) return; if (e.type === 'trigger' || e.type === 'attack') return this.dash(); if (e.type === 'back' || e.type === 'reload' && !e.from) return this.charm(.6); /* 手把按 B（左手把 ↓）、鍵盤 R */
      if (e.type !== 'swing') return; if (!e.from) this.script = { v: DIR[e.dir], k: e.power, t: 0 }; else if (e.from.hand === 'L' && this.dual && !e.back && e.power > .2) this.charm(e.power);
    }

    update(dt, input) {
      this.gust(dt); this.dt = dt; this.safe = max(0, this.safe - dt); this.roll = max(0, this.roll - dt); this.hurtT += dt; this.keyGuard = !input.pads && input.guard; this.held = this.keyGuard ? this.held + dt : 0;
      if (this.down > 0) { this.down -= dt; if (this.down <= 0) this.rise(); } else { this.lock(dt, input); this.move(dt, input); this.arm(dt, input); }
      this.stage(); for (const m of [...this.foes]) if (!m.gone) this.think(m, dt); this.crowd(); this.fly(dt); this.eat();
      this.air(this.b.sp * .8, .7);
    }

    // ── 鎖定與鏡頭 ── 挑最近、最靠畫面中間的那隻；鏡頭慢慢轉過去，走路的「前」就跟著是他的方向
    lock(dt, input) {
      const b = this.b, V = this.view, turn = input.turn || 0; if (abs(turn) > .25) { this.loose = .9; V.yaw += turn * 2.7 * dt; } else this.loose = max(0, this.loose - dt);
      let best = 1e9, T = null; for (const m of this.foes) { if (m.st === 'rise' && m.t < .3) continue; const d = between(b, m), off = abs(wrap(toward(b, m) - V.yaw)); if (d > 13) continue; const c = d + off * 2 - (m === this.T ? 1.4 : 0) - (m.st === 'wind' && d < 5 ? .8 : 0); if (c < best) { best = c; T = m; } } this.T = T;
      const d = T ? between(b, T) : 0; if (this.loose > 0) return;
      if (T) { const e = wrap(toward(b, T) - V.yaw), k = d < 1.2 ? .35 : 1; V.yaw += clamp(e * (1 - exp(-dt * 3.6)), -3.4 * dt, 3.4 * dt) * k; }
      else if (b.sp > .6) { const go = atan2(b.vx, b.vz), e = wrap(go - V.yaw), r = wrap(this.road(b.z + 5) - V.yaw); V.yaw += (sin(e) * .85 * min(1, b.sp / RUN) + (cos(e) > .4 ? clamp(r, -.6, .6) * 1.1 : 0)) * dt; } // 往旁邊走時鏡頭慢慢跟過去；往前走時順著路轉
    }

    // ── 走路 ──
    move(dt, input) {
      const b = this.b, V = this.view, [ix, iy] = input.walk || [0, 0], m = clamp((hypot(ix, iy) - .18) / .74, 0, 1), dir = V.yaw + atan2(ix, iy), T = this.T, d = T ? between(b, T) : 99, cut = this.blades.R && this.blades.R.s && this.blades.R.speed > 260; this.want = m ? [m, dir] : null;
      // 推一點是走、推到底是跑；邊退邊打慢一點，揮刀時腳步會頓住
      let v = RUN * m ** 1.35; if (v && d < 9) v *= lerp(.62, 1, cos(dir - b.yaw) * .5 + .5); if (cut) v *= .55; if (v) { const e = .5, x = b.x + sin(dir) * e, z = b.z + cos(dir) * e, up = (this.L.base(x, z) - this.L.base(b.x, b.z)) / e; v *= clamp(1 - up * .5, .45, 1.14); }
      const wx = sin(dir) * v - b.vx, wz = cos(dir) * v - b.vz, l = hypot(wx, wz), a = min(1, (v > hypot(b.vx, b.vz) ? 21 : 30) * dt / (l || 1)); b.vx += wx * a; b.vz += wz * a; const x0 = b.x, z0 = b.z;
      b.x += (b.vx + b.px) * dt; b.z += (b.vz + b.pz) * dt; const f = exp(-dt * (this.roll > 0 ? 3.2 : 8)); b.px *= f; b.pz *= f; this.fence(b, .34); b.z = clamp(b.z, this.z0 - 7, this.stopZ - .5); if (b.z >= this.stopZ - .51 && this.want && cos(dir) > .3) this.sealed();
      for (const q of this.foes) { if (q.st === 'fly' || q.st === 'rise') continue; const e = between(b, q), R = q.r + .42; if (e < R && e > .01) { const k = (R - e) / e; b.x += (b.x - q.x) * k * .7; b.z += (b.z - q.z) * k * .7; q.x -= (b.x - q.x) * k * .3 / q.w; q.z -= (b.z - q.z) * k * .3 / q.w; } }
      const gy = this.ground(b.x, b.z); if (b.y > gy + .45) { b.vy -= G * 1.5 * dt; b.y = max(gy, b.y + b.vy * dt); } else { b.vy = 0; b.y = near(b.y, gy, 17, dt); }
      b.sp = near(b.sp, hypot(b.x - x0, b.z - z0) / max(dt, 1e-4), 20, dt); b.gone += hypot(b.x - x0, b.z - z0); const face = T && d < 9 ? toward(b, T) : b.sp > .5 && !cut ? atan2(b.vx, b.vz) : b.yaw; b.yaw = wrap(b.yaw + wrap(face - b.yaw) * (1 - exp(-dt * (T ? 13 : 9))));
    }
    // 兩排房子的牆、樹、石頭：推出來，回傳撞上去多快和從哪邊撞的
    fence(o, r) {
      const L = this.L, t = L.tk(o.z), yaw = this.road(o.z), cx = cos(yaw), off = (o.x - t[0]) * cx, lim = t[2] + (L.sides ? .1 : L.s.roam ?? 3) - r; let hit = null; const bump = (nx, nz) => { const vn = o.vx * nx + o.vz * nz; if (vn > 0) { o.vx -= nx * vn * 1.25; o.vz -= nz * vn * 1.25; if (!hit || vn > hit.v) hit = { v: vn, n: [-nx, -nz] }; } };
      if (abs(off) > lim) { const e = sign(off); o.x = t[0] + e * lim / cx; bump(cx * e, -sin(yaw) * e); }
      const a = L.solids; let lo = 0, hi = a.length; while (lo < hi) { const m = lo + hi >> 1; if (a[m][1] < o.z - 3) lo = m + 1; else hi = m; } for (let i = lo; i < a.length && a[i][1] < o.z + 3; i++) { const q = a[i], dx = q[0] - o.x, dz = q[1] - o.z, d = hypot(dx, dz), R = q[2] + r; if (d >= R || d < .001) continue; o.x = q[0] - dx / d * R; o.z = q[1] - dz / d * R; bump(dx / d, dz / d); } return hit;
    }
    // 扳機：往搖桿的方向閃一步，前 0.3 秒打不到你。沒推搖桿就往後跳
    dash() {
      if (this.t - this.rolled < .46) return; const b = this.b, w = this.want, dir = w ? w[1] : b.yaw + PI; this.rolled = this.t; this.roll = .3; this.rollA = dir; b.px = sin(dir) * 9.2; b.pz = cos(dir) * 9.2; S.whoosh(.55, clamp(sin(dir - this.view.yaw), -1, 1) * .5); this.haptic(HP.graze()); this.onDash(dir);
    }

    // ── 刀 ── 只有右手那支是刀；只接一支就用那支
    arm(dt, input) {
      const all = input.hands || [], h = all.find((q) => q.hand === 'R') || all[0]; if (!h) return; const q = this.script; let hand = { ...h, hand: 'R' }; this.mute = !h.pad && !q;
      if (!h.pad) { // 鍵盤：方向鍵演一刀，走同一套判定
        const from = this.key ||= { ...REST }; if (q) { if (!q.t) delete this.blades.R; /* 刀擺到起手的位置不算揮 */ const T = 185 / (150 + 900 * q.k), n = 8, path = []; for (let i = 1; i <= n; i++) { const u = clamp((q.t + dt * i / n) / T, 0, 1), a = (u * u * (3 - 2 * u) - .5) * 2.05, c = cos(a); path.push({ d: { x: q.v[0] * sin(a), y: q.v[1] * sin(a) - .04 * c, z: c }, ago: dt * (1 - i / n) }); } q.t += dt; hand = { hand: 'R', pad: null, d: path.at(-1).d, path }; Object.assign(from, hand.d); if (q.t >= T) this.script = null; }
        else { const k = 1 - exp(-dt * (this.keyGuard ? 14 : 4)), g = this.keyGuard ? { x: .98, y: .1, z: .2 } : REST; for (const e of ['x', 'y', 'z']) from[e] += (g[e] - from[e]) * k; const l = hypot(from.x, from.y, from.z) || 1; hand = { hand: 'R', pad: null, d: { x: from.x / l, y: from.y / l, z: from.z / l } }; }
      } this.swords([hand]);
    }
    touch(b, t, end) {
      const s = b.s || end; if (!s || this.mute || !this.b || this.phase !== 'run' || this.hold > 0 || this.down > 0) return; if (b.s && (b.speed < 200 || b.back())) return; s.gone = max(s.gone || 0, Math.acos(clamp(s.from.x * b.d.x + s.from.y * b.d.y + s.from.z * b.d.z, -1, 1))); s.done ||= new Set(); const k = this.force(b, b.s ? b.speed : s.peak);
      // 看準了踏一步：目標差一點才搆得到，揮下去時人會往前跨
      const T = this.T, p = this.b; if (T && !s.step && s.gone > .12 && k > .12) { s.step = true; const d = between(p, T) - T.r, w = this.want; if (d > REACH - .35 && d < 4 && !(w && cos(w[1] - toward(p, T)) < -.3)) { const a = toward(p, T), v = min(d - REACH + .7, 2.3) * 8; p.px += sin(a) * v; p.pz += cos(a) * v; } }
      if (k >= HEAVY && this.flow >= 1 && !s.moon && s.gone > .3) { s.moon = true; this.moon(s, k); }
      this.reap(b, s, k); if (end && b.s === null) this.late = { b, s, k: this.force(b, s.peak), until: this.t + .13 };
    }
    // 這一刀掃到誰。橫著揮：前面一整排，刀先到的先中；直著劈：只劈正前方那隻
    reap(b, s, k) {
      const p = this.b, flat = abs(s.v0[0]) > .5, far = REACH + .45 * k; if (s.gone < .33) return;
      for (const m of [...this.foes]) { if (s.done.has(m) || m.st === 'rise') continue; const d = between(p, m) - m.r; if (d > far || abs(m.y - p.y) > 2.2) continue; const rel = wrap(toward(p, m) - p.yaw); if (abs(rel) > (flat ? 1.6 : m === this.T ? 1 : .42)) continue; if (flat && s.gone < .33 + .5 * clamp(rel * sign(s.v0[0]) / 3.2 + .5, 0, 1)) continue; s.done.add(m); this.hit(m, s, k, b, flat); }
      for (const o of this.shots) if (!o.mine && !s.done.has(o) && between(p, o) < 2.3 && abs(wrap(toward(p, o) - p.yaw)) < 1.3) { s.done.add(o); this.reflect(o, s, k, b); }
    }
    hit(m, s, k, b, flat) {
      const p = this.b, v = s.v, a = atan2(v[1], v[0]), face = toward(p, m), f = [sin(face), cos(face)], r = [cos(face), -sin(face)], n = s.n++, x = clamp(wrap(face - this.view.yaw), -.8, .8), open = m.seam && abs(wrap((a - m.seam.a) * 2)) < 1.05;
      if (m.shield && !open && k < HEAVY && !['reel', 'fly', 'down'].includes(m.st)) { S.clang(); S.hit(.35, 'iron', x); this.bite(b, b.d, .07); this.blow(.2, null, { dir: v, b, buzz: HP.clang, stop: .6 }); this.pop('擋住了', ...this.at(m, 1.1), '#b8c6d8', 30, m); if (this.t - (this.tipAt ?? -9) > 3) { this.tipAt = this.t; this.pop('順著他身上的光砍，或用力砍破', W / 2, 560, CYAN, 32); } this.onGuard(m, a); return; }
      let say = open ? ['破綻！', CYAN] : null; if (m.shield && !open && k >= HEAVY) { m.shield = false; m.seam = null; say = ['砍破了！', GRADE[2]]; }
      const d = max(1, round((5 + 40 * k ** 1.3) * (open ? 2.1 : 1) * (flat ? 1 : 1.3) * (m.st === 'fly' || m.st === 'reel' ? 1.2 : 1) * (n ? .85 : 1))), was = m.st, hard = clamp(k + (open ? .25 : 0), 0, 1); m.hp -= d; m.hit = .16; m.poiseN -= (7 + 42 * k * k) * (open ? 2 : 1); this.combo++; this.comboT = this.t; this.best = max(this.best, this.combo); this.flow = min(1, this.flow + (.028 + .055 * k) * (open ? 1.7 : 1)); this.score += 1 + round(9 * k ** 1.5);
      const K = (1 + 7.5 * k * k) / m.w, up = v[1] > .55 && k > .42 && m.w < 1.5, brk = was === 'wind' && !m.boss && (k >= HEAVY || open || m.w < 1.2 && k > .3 + .6 * (m.w - .6)); m.vx += r[0] * v[0] * K * .8 + f[0] * K * (.5 + .4 * abs(v[1])); m.vz += r[1] * v[0] * K * .8 + f[1] * K * (.5 + .4 * abs(v[1])); m.kick = { v: [v[0], v[1]], k: hard, t: 0 };
      if (m.hp <= 0) return this.slay(m, { v, a, k: hard, open, b, x, d }); if (open) { m.shield = false; m.seam = null; }
      if (up) { this.to(m, 'fly'); m.vy = (2.6 + 4 * k) / Math.sqrt(m.w); m.lift = true; } else if (was === 'fly' && v[1] < -.6) { m.vy = -9; m.slam = true; } else if (was !== 'fly' && (brk || m.poiseN <= 0)) { if (m.poiseN <= 0) { m.poiseN = m.poise = min(m.poise * 1.22, KIND[m.s].poise * 2); /* 被打亂過會越站越穩，不能一直輕輕點到他動不了 */ if (m.w > 2) m.seam = { a: pick([0, 1, 2, 3]) * PI / 4, t: 2.6 }; } this.to(m, 'reel'); m.dur = m.boss ? 1.5 : .5 + .55 * k; if (brk) { say ||= ['打斷！', MINT]; this.flow = min(1, this.flow + .08); } }
      S.cut(k, x); this.bite(b, b.d, .02 + .07 * k); this.blow(hard, m.boss || m.w > 2 ? 'fist' : null, { dir: v, x, b, buzz: HP.cut, stop: n ? .4 : .9 }); this.pop(say ? say[0] + d : heavy(k, `${d}`), ...this.at(m, 1, 40), say ? say[1] : GRADE[grade(k)], 28 + hard * 30, m); this.onHit(m, { k: hard, a, v, open, d });
    }
    // 打倒：最後一刀越重，飛得越遠
    slay(m, o) {
      if (m.gone) return; m.gone = true; const { k = .5, v = [0, 0], b, x = 0, d = 0, open } = o; this.foes = this.foes.filter((q) => q !== m); if (this.boss === m) this.boss = null; this.kills++; const p = m.p + min(30, this.combo * 2) + (open ? 15 : 0) + round(20 * k * k); this.score += p; this.flow = min(1, this.flow + .06); if (d) S.cut(max(.5, k), x); this.blow(max(.35, k), 'fist', { dir: v, x, b, buzz: HP.cut, stop: 1.15 }); S.good(); this.pop(heavy(k, `${m.name} +${p}`), ...this.at(m, 1, 30), open ? CYAN : GRADE[grade(k)], 34 + k * 20, m);
      if (m.boss) { this.linger(1.4, .2); this.freeze(.14); this.shake = 26; this.rumbleAll(180, 1, 500); for (const q of [...this.foes]) this.slay(q, { k: .5, v: [0, .3], a: 0 }); } else if (this.foes.every((q) => q.st === 'rise') && !this.wave?.due?.length) this.linger(.55, .3); if (!m.boss && (this.hp < 60 ? Math.random() < .4 : Math.random() < .12)) this.food.push({ x: m.x, z: m.z, y: this.ground(m.x, m.z), t: 0 }); this.onKill(m, { ...o, k, v });
    }
    // 滿氣時大力揮：刀氣順著揮的方向飛出去。橫的掃一片，直的劈一條、更痛
    moon(s, k) { const p = this.b, a = atan2(s.v[1], s.v[0]), dir = this.T ? toward(p, this.T) : p.yaw; this.flow = 0; this.moons.push({ x: p.x + sin(dir) * .8, z: p.z + cos(dir) * .8, y: p.y + 1.05, dir, a, w: .55 + 1.9 * abs(cos(a)), dmg: 46 * (1 + .5 * abs(sin(a))), t: 0, done: new Set() }); this.pop('月牙斬！', W / 2, 230, GOLD, 74); this.freeze(.06); this.shake = 14; S.tone(160, .5, { to: 900, type: 'sawtooth', vol: .32 }); S.whoosh(1, 0); this.rumbleAll(190, 1, 260); this.onMoon(this.moons.at(-1)); }
    // 左手一甩丟符咒：追著目標飛。沒接左手把就按右鍵或 R
    charm(k) { if (this.t - this.charmAt < .7 || this.down > 0) return; const p = this.b, T = this.T, dir = T ? toward(p, T) : p.yaw; this.charmAt = this.t; this.shots.push({ mine: true, x: p.x + sin(dir) * .5 - cos(dir) * .25, z: p.z + cos(dir) * .5 + sin(dir) * .25, y: p.y + 1.3, vx: sin(dir) * 16, vz: cos(dir) * 16, vy: 0, T, dmg: 8 + round(16 * k), k, t: 0, s: '符' }); S.whoosh(.4 + k * .5, -.3); S.tone(700, .12, { to: 1200, type: 'triangle', vol: .16 }); this.onCharm(k); }
    // 風刃飛到面前時揮刀：打回去
    reflect(o, s, k, b) { const T = o.by && !o.by.gone ? o.by : this.T, v = 17 + 8 * k, dir = T ? toward(o, T) : this.b.yaw; Object.assign(o, { mine: true, T, vx: sin(dir) * v, vz: cos(dir) * v, dmg: 26 + round(24 * k), k: max(.5, k), t: 0 }); this.score += 12; this.flow = min(1, this.flow + .12); S.clang(); this.bite(b, b.d, .05); this.blow(.55, 'iron', { dir: s.v, b, buzz: HP.clang }); this.pop('打回去！+12', W / 2, 300, CYAN, 46); this.onReflect(o); }

    // ── 妖怪 ──
    stage() {
      const w = this.wave, b = this.b; if (!w) return; if (!w.st && b.z > w.z - 15) { w.st = 1; w.t = this.t; const last = w.list.includes('🐲'); w.due = w.list.map((s, i) => ({ s, at: this.t + .15 + (i < 3 ? i * .22 : 2.2 + (i - 3) * 1.6), i })); this.pop(last ? '夜叉王現身！' : `第 ${this.wi + 1} 群${this.tempo > 1.3 ? '　來勢更兇' : ''}`, W / 2, 200, last ? RED : GOLD, last ? 66 : 48); if (last) { S.bad(); this.rumbleAll(70, 1, 500); } this.onSeal(w); }
      if (w.st !== 1) return; const now = w.due.filter((q) => q.at <= this.t); w.due = w.due.filter((q) => q.at > this.t); for (const q of now) this.spawn(q.s, w, q.i);
      if (!w.due.length && !this.foes.length) { w.st = 2; this.wi++; const n = round((this.clean ? 40 : 20) * max(1, this.tempo)); if (this.clean) this.tempo = min(1.7, this.tempo * 1.2); this.score += n; this.hp = min(LIFE, this.hp + 12); S.good(); if (!this.wave) return this.finish('討伐成功', 150 + round(this.time) * 3); this.pop(`${this.clean ? '毫髮無傷' : '清空'} +${n}`, W / 2, 250, MINT, 54); this.clean = true; this.onOpen(w); }
    }
    spawn(s, w, i) {
      const K = KIND[s], z = w.z + (i % 2 ? 2.2 : -.6) + rand(-.6, .6) - (i > 2 ? 5 : 0), t = this.L.tk(z), e = [0, -1, 1, -1, 1][i % 5], x = t[0] + e * min(t[2] - .7, 2.6) * rand(.75, 1), m = { ...K, s, max: K.hp, poiseN: K.poise, x, z, y: this.ground(x, z), vx: 0, vy: 0, vz: 0, yaw: toward({ x, z }, this.b), st: 'rise', t: 0, cool: (rand(.4, 1.2) + i * .35) / this.tempo, hit: 0, seed: Math.random(), side: i % 2 ? 1 : -1, ring: rand(2.9, 3.9) };
      if (this.wi > 1 && (s === '👺' || s === '👹' && this.wi > 3)) { m.shield = true; m.seam = { a: pick([0, 1, 2, 3]) * PI / 4, t: 1e9 }; } if (K.boss) this.boss = m; this.foes.push(m); this.onSpawn(m); return m;
    }
    to(m, st) { m.st = st; m.t = 0; if (st !== 'wind' && st !== 'strike') m.mv = null; }
    think(m, dt) {
      const b = this.b, d = between(m, b), face = toward(m, b), out = this.down > 0; m.t += dt; m.hit = max(0, m.hit - dt); m.cool -= dt; if (m.kick && (m.kick.t += dt) > .8) m.kick = null; if (m.seam && (m.seam.t -= dt) <= 0) m.seam = null; let wx = 0, wz = 0, k = 7;
      const turn = (r) => { m.yaw = wrap(m.yaw + clamp(wrap(face - m.yaw), -r * dt, r * dt)); };
      if (m.st === 'rise') { if (m.t > (m.boss ? 1.4 : .75)) this.to(m, 'chase'); }
      else if (m.st === 'chase') {
        turn(6); const mv = this.plan(m, d), go = mv && !out && m.cool <= 0 && this.token(m) && d < mv.far && d > (mv.near || 0) && abs(wrap(face - m.yaw)) < .6; if (go) { this.to(m, 'wind'); m.mv = mv; m.a = m.yaw; this.onWind(m); }
        else { const close = m.cool <= 0 && this.token(m) && !out, want = close && mv && !mv.near ? mv.far * .8 : m.ring + (out ? 1.6 : 0) + (m.boss ? .8 : 0), v = d > want + .3 ? m.v * (d > 7 ? 1.5 : 1) : d < want - .5 ? -m.v * .7 : 0; wx = sin(face) * v; wz = cos(face) * v; if (d < want + 1.6 && !close) { wx += cos(face) * m.side * m.v * .42; wz -= sin(face) * m.side * m.v * .42; if (Math.random() < dt * .3) m.side *= -1; } if (m.kick && m.kick.t < .5) wx = wz = 0; /* 剛挨打，自己不走：退多遠只看你砍多重 */ }
      } else if (m.st === 'wind') { if (m.t < m.mv.wind * .72) turn(4.2); if (m.t >= m.mv.wind) { this.to(m, 'strike'); m.struck = false; m.rush = m.mv.leap > 5 ? 15 : min(m.mv.leap || 0, max(.3, d - m.r - .7)) / .105; if (m.mv.shot) this.gale(m); else S.whoosh(.75, 0); this.onStrike(m); } }
      else if (m.st === 'strike') { const D = m.mv.leap > 5 ? .5 : .17; if (m.mv.leap && !m.struck) { wx = sin(m.yaw) * m.rush; wz = cos(m.yaw) * m.rush; k = 60; } if (!m.struck && !m.mv.shot && (m.t > D * .62 || m.mv.leap > 5 && d < m.mv.reach + m.r)) { m.struck = true; this.land(m, d, face); } if (m.st === 'strike' && m.t > D) { m.dur = m.mv.rest * .55; m.cool = (m.mv.rest + rand(.2, 1.1)) / this.tempo; this.to(m, 'rest'); } }
      else if (m.st === 'rest') { if (m.t > m.dur) this.to(m, 'chase'); }
      else if (m.st === 'reel') { k = 3.2; if (m.t > m.dur) { m.cool = rand(.5, 1.1); this.to(m, 'chase'); } }
      else if (m.st === 'down') { k = 6; if (m.t > .75) { m.cool = rand(.6, 1.2); this.to(m, 'chase'); } }
      const gy = this.ground(m.x, m.z); if (m.st === 'fly') { m.vy -= G * dt; m.y += m.vy * dt; if (m.y <= gy) { m.y = gy; const v = -m.vy; if (m.slam || v > 5) { this.harm(m, round(m.slam ? 22 : 6), m.slam ? '砸地 ' : ''); S.thud(); this.shake = max(this.shake, m.slam ? 12 : 5); this.onQuake([m.x, gy, m.z], m.slam ? 1.5 : .8); } m.slam = false; m.vy = 0; if (!m.gone) this.to(m, 'down'); } } else { if (m.y > gy + .7) { this.to(m, 'fly'); } else m.y = near(m.y, gy, 14, dt); const f = 1 - exp(-dt * k); m.vx += (wx - m.vx) * f; m.vz += (wz - m.vz) * f; }
      m.x += m.vx * dt; m.z += m.vz * dt; const h = this.fence(m, m.r); if (h && h.v > 3.2 && ['fly', 'reel', 'down'].includes(m.st) && this.t - (m.bang || -9) > .5) { m.bang = this.t; S.hit(clamp(h.v / 8, .4, 1), 'wood', 0); this.shake = max(this.shake, 6 + h.v); this.harm(m, round(5 + h.v * 3), '撞牆 '); this.onSlam([m.x, m.y + m.h * .5, m.z], h.n, h.v); }
      m.sp = near(m.sp || 0, hypot(m.vx, m.vz), 9, dt);
    }
    // 挑招：目前的距離能用哪幾招就從裡面挑，挑好先記著，免得每格換
    plan(m, d) { if (m.next && this.t - m.nextAt < 1.6 && d < m.next.far + 2 && d > (m.next.near || 0) - .5) return m.next; const l = m.does.map((q) => MOVE[q]), ok = l.filter((q) => d < q.far + 2 && d > (q.near || 0)); m.nextAt = this.t; return m.next = ok.length ? pick(ok) : l[0]; }
    // 同時最多一兩隻出手，其他的在外圈繞，玩家才看得清楚誰要打
    token(m) { return this.foes.filter((q) => q !== m && (q.st === 'wind' || q.st === 'strike')).length < (this.wi < 2 ? 1 : 2) + (this.tempo > 1.4); }
    // 撞牆、摔落、被同伴撞到：直接扣血，不經過刀
    harm(m, d, why = '') { m.hp -= d; m.hit = .14; if (m.hp > 0) this.pop(`${why}${d}`, ...this.at(m, 1.05, 30), GRADE[1], 32, m); if (m.hp <= 0) this.slay(m, { k: .55, v: [0, .3], a: 0, soft: true }); }
    // 被打飛的撞到同伴：兩個都痛；平常走路則是互相讓開
    crowd() {
      const l = this.foes; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], c = l[j], dx = c.x - a.x, dz = c.z - a.z, d = hypot(dx, dz), R = a.r + c.r + .12; if (d >= R || d < .001 || a.gone || c.gone) continue; const nx = dx / d, nz = dz / d, v = (a.vx - c.vx) * nx + (a.vz - c.vz) * nz, wild = (q) => q.st === 'fly' || q.st === 'reel', q = R - d, s = a.w + c.w; a.x -= nx * q * c.w / s; a.z -= nz * q * c.w / s; c.x += nx * q * a.w / s; c.z += nz * q * a.w / s; if (v < 3.4 || !wild(a) && !wild(c)) continue; const J = v * 1.3 * a.w * c.w / s; a.vx -= nx * J / a.w; a.vz -= nz * J / a.w; c.vx += nx * J / c.w; c.vz += nz * J / c.w; S.hit(.5, 'fist'); this.onSlam([(a.x + c.x) / 2, a.y + .9, (a.z + c.z) / 2], [0, 0], v); for (const m of [a, c]) { if (!wild(m) && m.w < 2) { this.to(m, 'reel'); m.dur = .7; } this.harm(m, 7 + round(v), '撞 '); } }
    }
    // 震波不認人：旁邊的同伴也會被震傷、震飛。頭目只扣血，不會站不穩
    quake(m, x, z, R, dmg) {
      for (const q of [...this.foes]) {
        if (q === m || q.gone || q.st === 'rise' || hypot(q.x - x, q.z - z) > R + q.r) continue; const a = atan2(q.x - x, q.z - z), dead = q.hp <= dmg;
        this.harm(q, dmg, '自己人！'); if (dead) this.pop('自己人！', W / 2, 300, MINT, 50); if (q.gone || q.boss) continue; q.vx = sin(a) * 4 / q.w; q.vz = cos(a) * 4 / q.w; if (q.w < .8) { this.to(q, 'fly'); q.vy = 3.6; } else { this.to(q, 'reel'); q.dur = .9; }
      }
    }
    // 出手打到了沒：站位、方向、刀架對了沒、有沒有正在閃
    land(m, d, face) {
      const mv = m.mv, b = this.b, x = clamp(wrap(face + PI - this.view.yaw), -.8, .8); if (mv.quake) { const o = mv.arc > 4 ? 0 : 1.7, qx = m.x + sin(m.yaw) * o, qz = m.z + cos(m.yaw) * o; S.thud(); this.shake = max(this.shake, 9); this.onQuake([qx, m.y, qz], mv.quake); this.quake(m, qx, qz, mv.quake, round(mv.dmg * .6)); if (m.gone) return; } if (d > mv.reach + m.r + .3 || mv.arc < 4 && abs(wrap(face - m.yaw)) > mv.arc || this.down > 0) return;
      if (this.t - this.rolled < .34) { this.score += 10; this.flow = min(1, this.flow + .22); this.linger(.7, .28); this.pop('完美閃避 +10', W / 2, 330, CYAN, 48); S.good(); m.dur = 1.2; return this.onPerfect(m); } if (this.safe > 0) return;
      const front = abs(wrap(face + PI - b.yaw)) < 1.7, ok = front && mv.way && (this.stand(mv.way) || this.keyGuard && this.held < .4), some = front && mv.way && (this.stand('h') || this.stand('v') || this.keyGuard);
      if (ok) { this.score += 15; this.flow = min(1, this.flow + .2); this.to(m, 'reel'); m.dur = m.boss ? 1.6 : 1.25; m.shield = false; m.seam = { a: pick([0, 1, 2, 3]) * PI / 4, t: 2.4 }; m.vx = -sin(m.yaw) * 4 / m.w; m.vz = -cos(m.yaw) * 4 / m.w; S.clang(); S.hit(.9, 'iron', x); this.blow(.85, null, { dir: [0, .3], b: this.blades.R, buzz: HP.clang }); this.pop('架開！快砍', W / 2, 320, MINT, 54); return this.onParry(m); }
      if (some) { S.clang(); this.blow(.45, 'iron', { dir: [0, -.3], b: this.blades.R, buzz: HP.clang }); this.pop('擋到一半', W / 2, 330, '#dfe8f5', 36); this.onParry(m, true); return this.hurt(mv.dmg * .35, m, face, true); } this.hurt(mv.dmg, m, face);
    }
    gale(m) { const a = toward(m, this.b); this.shots.push({ x: m.x + sin(a) * .7, z: m.z + cos(a) * .7, y: m.y + 1.15, vx: sin(a) * 8.4, vz: cos(a) * 8.4, vy: 0, by: m, dmg: MOVE.gale.dmg, k: .5, t: 0, s: '風' }); S.whoosh(.9, 0); }
    hurt(d, m, face, soft) {
      if (this.safe > 0 || this.down > 0 || this.done) return; d = max(1, round(d * min(1, this.tempo))); const b = this.b; this.hp -= d; this.clean = false; this.hurtT = 0; this.hurtA = face + PI; this.combo = 0; this.flow = max(0, this.flow - .08); if (soft) { this.safe = .4; this.onHurt(d, face); } else { this.safe = .85; this.freeze(.05); this.shake = max(this.shake, 10 + d * .6); S.hit(.8, 'fist'); S.bad(); this.hapticAll(HP.crash()); b.px += sin(face) * (3 + d * .22); b.pz += cos(face) * (3 + d * .22); if (this.hp > 0) this.pop(`−${d}`, W / 2, 400, RED, 54); this.onHurt(d, face); }
      if (this.hp <= 0) { this.hp = 0; this.down = 1.9; this.tempo = max(.45, min(1, this.tempo) * .7); this.score = max(0, this.score - 80); this.pop('倒下了 −80', W / 2, 300, RED, 64); this.shake = 26; this.linger(.8, .3); this.onDown(); }
    }
    rise() { this.hp = 70; this.safe = 2.2; this.down = 0; for (const m of this.foes) { if (!['fly', 'rise'].includes(m.st)) this.to(m, 'reel'); m.dur = .8; const a = toward(this.b, m); m.vx = sin(a) * 6 / m.w; m.vz = cos(a) * 6 / m.w; m.cool = rand(1, 2.2); } this.pop('再站起來！', W / 2, 300, MINT, 54); S.go(); this.onRise(); }

    // ── 會飛的東西：符咒、風刃、刀氣 ──
    fly(dt) {
      if (this.late && this.t < this.late.until) { const q = this.late; this.reap(q.b, q.s, q.k); } else this.late = null;
      if (this.combo && this.t - (this.comboT || 0) > 3.2) this.combo = 0; const b = this.b;
      this.shots = this.shots.filter((o) => {
        o.t += dt; if (o.T && !o.T.gone) { const a = toward(o, o.T), v = hypot(o.vx, o.vz), c = 1 - exp(-dt * 7); o.vx += (sin(a) * v - o.vx) * c; o.vz += (cos(a) * v - o.vz) * c; o.y = near(o.y, o.T.y + o.T.h * .55, 6, dt); } o.x += o.vx * dt; o.z += o.vz * dt; const g = this.L.base(o.x, o.z); if (o.y < g + .3) o.y = g + .3; if (o.t > 2.4) return false;
        if (o.mine) { for (const m of this.foes) { if (m.st === 'rise' || between(o, m) > m.r + .4) continue; const a = toward(this.b, m), K = (2 + 3 * o.k) / m.w; m.hp -= o.dmg; m.hit = .15; m.poiseN -= 14 * o.k; m.vx += sin(a) * K; m.vz += cos(a) * K; this.combo++; this.comboT = this.t; this.flow = min(1, this.flow + .03); S.hit(.4 + o.k * .4, 'pop'); this.haptic(HP.punch(.25 + o.k * .3)); if (m.hp > 0) this.pop(`${o.dmg}`, ...this.at(m, 1, 30), GRADE[1], 32, m); this.onBoom([o.x, o.y, o.z], o); if (m.hp <= 0) this.slay(m, { k: .6, v: [0, .4], a: .3 }); else if (m.st === 'wind' && m.w < 1.2) { this.to(m, 'reel'); m.dur = .5; } return false; } return true; }
        if (between(o, b) > .75 || abs(o.y - b.y - 1) > 1.3) return true; if (this.t - this.rolled < .34) { if (!o.near) { o.near = 1; this.score += 5; this.pop('閃過', W / 2, 360, CYAN, 32); } return true; } this.onBoom([o.x, o.y, o.z], o); const face = atan2(o.vx, o.vz); if (this.stand('h') || this.stand('v') || this.keyGuard) { S.clang(); this.blow(.35, 'iron', { b: this.blades.R, buzz: HP.clang, stop: .6 }); this.pop('擋下', W / 2, 340, '#dfe8f5', 34); return false; } this.hurt(o.dmg, o.by, face); return false;
      });
      this.moons = this.moons.filter((o) => { o.t += dt; const v = 17 * dt; o.x += sin(o.dir) * v; o.z += cos(o.dir) * v; const g = this.L.base(o.x, o.z) + 1.05; o.y = near(o.y, g, 9, dt); const r = [cos(o.dir), -sin(o.dir)]; for (const m of [...this.foes]) { if (o.done.has(m) || m.st === 'rise') continue; const dx = m.x - o.x, dz = m.z - o.z; if (abs(dx * r[0] + dz * r[1]) > o.w + m.r || abs(dx * sin(o.dir) + dz * cos(o.dir)) > .6 + m.r) continue; o.done.add(m); const d = round(o.dmg); m.hp -= d; m.hit = .2; m.poiseN = 0; m.shield = false; m.seam = null; const K = 8 / m.w; m.vx += sin(o.dir) * K; m.vz += cos(o.dir) * K; this.combo++; this.comboT = this.t; const v2 = [cos(o.a), sin(o.a)]; if (m.hp > 0) this.pop(`${d}`, ...this.at(m, 1, 30), GOLD, 52, m); this.blow(.9, 'fist', { dir: v2, buzz: HP.cut, stop: .5 }); S.cut(1, 0); if (m.hp <= 0) { this.slay(m, { k: 1, v: v2, a: o.a }); continue; } this.onHit(m, { k: 1, a: o.a, v: v2, moon: true, d }); if (m.st !== 'fly') { this.to(m, 'reel'); m.dur = .9; } } for (const s of this.shots) if (!s.mine && between(s, o) < o.w + .4) s.t = 9; return o.t < .95; });
    }
    eat() { const b = this.b; this.food = this.food.filter((o) => { o.t += this.dt; if (o.t < .4 || hypot(o.x - b.x, o.z - b.z) > 1.05) return o.t < 25; this.hp = min(LIFE, this.hp + 18); this.pop('糰子！體力 +18', W / 2, 420, MINT, 38); S.good(); this.haptic(HP.pick()); this.onEat(o); return false; }); }
    sealed() { if (!this.wave || this.t - (this.sealT ?? -9) < 2.5) return; this.sealT = this.t; this.pop(this.wave.st ? '打倒這裡的妖怪，結界才會開' : '前面有動靜…', W / 2, 520, '#ffd9b0', 32); this.haptic(HP.dull()); }
    // 畫面上的位置：畫的那邊會換成真的投影
    at(m, k = 1, j = 0) { return [W / 2 + rand(-j, j), 330 - k * 40]; }
    onDash() {} onHit() {} onKill() {} onGuard() {} onMoon() {} onCharm() {} onReflect() {} onSpawn() {} onWind() {} onStrike() {} onSlam() {} onQuake() {} onPerfect() {} onParry() {} onHurt() {} onDown() {} onRise() {} onBoom() {} onEat() {} onSeal() {} onOpen() {}

    hud(c) {
      if (this.phase === 'pick') return; const k = clamp(this.hp / LIFE, 0, 1), low = k < .3 && sin(this.t * 10) > 0; this.hpA = near(this.hpA ?? k, k, 3.5, 1 / 60); box(c, 36, 646, 308, 28, 14, 'rgba(6,10,20,.62)'); if (this.hpA > k) box(c, 40, 650, max(20, 300 * this.hpA), 20, 10, '#fff'); box(c, 40, 650, max(20, 300 * k), 20, 10, low ? '#ff9d8a' : k < .3 ? RED : MINT); text(c, `體力 ${max(0, round(this.hp))}`, 46, 626, 24, '#fff', 'left');
      const f = this.flow, full = f >= 1; box(c, W / 2 - 150, 676, 300, 16, 8, 'rgba(6,10,20,.55)'); if (f > .02) box(c, W / 2 - 148, 678, 296 * f, 12, 6, full ? GOLD : CYAN); if (full && sin(this.t * 9) > -.4) text(c, this.pads ? '氣滿了！大力一揮放出月牙斬' : '氣滿了！Shift＋方向鍵放出月牙斬', W / 2, 652, 26, GOLD);
      const n = this.waves.length; for (let i = 0; i < n; i++) { const w = this.waves[i], x = W - 40 - (n - 1 - i) * 26, last = i === n - 1; c.beginPath(); c.arc(x, 166, last ? 10 : 7, 0, 7); c.fillStyle = w.st === 2 ? MINT : w.st === 1 && sin(this.t * 8) > 0 ? RED : 'rgba(6,10,20,.55)'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.75)'; c.stroke(); }
      const B = this.boss; if (B) { const u = clamp(B.hp / B.max, 0, 1); box(c, W / 2 - 254, 78, 508, 24, 12, 'rgba(6,10,20,.62)'); box(c, W / 2 - 250, 82, max(14, 500 * u), 16, 8, '#ff3c5a'); text(c, B.name, W / 2, 58, 26, '#fff'); }
      const h = this.hint(); const hy = B ? 138 : 128; if (h && this.hold <= 0 && !this.pops.some((p) => abs(p.y - p.t * 70 - hy) < 44)) text(c, h, W / 2, hy, 30, GOLD); // 跳出來的字經過時先讓開
    }
    // 一步一步教：先走、再砍、再閃、再擋
    hint() {
      const p = this.pads, one = !this.dual; if (this.wi === 0 && !this.wave.st) return this.b.gone < 6 ? (p ? (one ? '推搖桿走路，手把就是刀' : '左搖桿走路，右手把就是刀') : 'W A S D 走路，方向鍵砍') : '往前走，妖怪在前面'; if (this.wi === 0) return this.kills ? '橫著揮掃一排，直著劈更痛；越大力打越遠' : p ? '靠近他，用力揮！' : '方向鍵砍，按住 Shift 再按就是重砍';
      if (this.wi === 1 && this.wave.st === 1) return this.t - this.wave.t < 6 ? (p ? '他舉手就是要打：按扳機往搖桿方向閃' : '他舉手就是要打：空白鍵閃開') : p ? '也可以把刀橫著架住，擋開就能反擊' : 'Shift 架刀，快打到時才按就能擋開反擊'; if (this.wi === 2 && this.wave.st === 1 && this.t - this.wave.t < 7) return '身上有光的，要順著那道光砍'; if (this.wi === 3 && this.wave.st === 1 && this.t - this.wave.t < 7) return p ? (one ? '按 B 丟符咒，離遠也打得到' : '左手一甩丟符咒，離遠也打得到') : '按 R 丟符咒，離遠也打得到'; if (this.wi === 3 && this.wave.st === 1 && this.foes.some((m) => m.s === '👹') && this.foes.length > 1) return '引赤鬼砸地，旁邊的妖怪也會被震飛'; const b = this.b; if (!this.foes.length && this.wave && !this.wave.st && b.sp < .5 && this.t - (this.comboT || 0) > 6) return '繼續往前走'; return '';
    }
  }
  // 刀的判定、力道、卡刀、架刀和其他用刀的攤位共用一套
  for (const k of ['hand', 'force', 'feel', 'bite', 'shown', 'swords', 'stand']) Hunt.prototype[k] = BladeGame.prototype[k];
  Object.assign(KIT, { Hunt, HUNT: { KIND, MOVE, WAVES, REACH, RUN, LIFE, GUARD } });
  const G_ = root.Games, { tower, saber, run, ...more } = G_; for (const k in G_) delete G_[k];
  Object.assign(G_, { tower, saber, hunt: { land: true, swing: true, walk: true, leak: .04, make: () => new Hunt(), icon: '⛩️', name: '獵妖行', move: '走路＋砍', how: '左搖桿走路，右手把就是刀：橫揮掃一排、直劈更痛，越大力打越遠；按扳機閃開，左手一甩（單支按 B）丟符咒', keys: 'W A S D 走 · Q E 轉鏡頭 · 方向鍵砍（按住 Shift 重砍）· 空白鍵閃 · Shift 架刀 · R 丟符', par: 1900 }, run }, more);
})(window);
