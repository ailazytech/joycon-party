// 第四批攤位：擺姿勢穿牆、軌道射擊
(function (root) {
  'use strict';
  const { Game, text, emoji, rand, pick, clamp, W, H, look } = root.Kit, S = root.Sound, { HAPTICS } = root.HapticsLib;
  const line = (c, x1, y1, x2, y2, w, color) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
  // 人形：L、R 是手臂仰角（度，平舉 0、舉高正、放下負）
  function figure(c, x, y, s, L, R, color, w = 1, skin) {
    const t = 26 * s * w, sh = y - 150 * s, arm = 105 * s; line(c, x, y - 70 * s, x - 34 * s, y, t, color); line(c, x, y - 70 * s, x + 34 * s, y, t, color); line(c, x, sh, x, y - 75 * s, 44 * s * w, color);
    for (const [q, a] of [[-1, L], [1, R]]) { const r = a * Math.PI / 180; line(c, x + q * 10 * s, sh, x + q * (10 * s + Math.cos(r) * arm), sh - Math.sin(r) * arm, t, color); }
    c.fillStyle = skin || color; c.beginPath(); c.arc(x, y - 205 * s, 30 * s * (w > 1 ? 1.2 : 1), 0, 7); c.fill();
  }

  // ── 擺姿勢：牆到的那一刻，兩手角度要對，而且要停住 ──
  const DEG = { 1: 62, 0: 0, [-1]: -62 }, NAME = { 1: '舉高', 0: '平舉', [-1]: '放下' };
  class Pose extends Game {
    constructor() { super(60); this.wait = .4; this.wall = null; this.a = { L: { p: -62, lv: -1 }, R: { p: -62, lv: -1 } }; this.prev = ''; this.n = 0; }
    spawn() {
      const lv = () => pick([1, 0, -1]); let L, R; do { L = lv(); R = this.t < 10 && Math.random() < .6 ? L : lv(); } while (L + '/' + R === this.prev); this.prev = L + '/' + R;
      this.wall = { L, R, t: 0, life: Math.max(1.5, 3.2 - this.n * .07), hue: rand(0, 360) }; this.n++;
    }
    match() { const w = this.wall, a = this.a; return w && { L: !a.L || a.L.lv === w.L, R: !a.R || a.R.lv === w.R }; }
    update(dt, input) {
      this.a = input.arms; if (!this.wall) { if ((this.wait -= dt) <= 0) this.spawn(); return; }
      const w = this.wall; w.t += dt; const m = this.match(); if (m.L && m.R && !w.ok) { w.ok = true; S.tick(); } else if (!(m.L && m.R)) w.ok = false; if (w.t < w.life) return;
      if (m.L && m.R) { const still = input.steady; this.combo++; const p = (still ? 40 : 25) + Math.min(20, this.combo * 2); this.score += p; w.still = still; this.freeze(still ? .08 : .045); if (still) this.linger(.35, .35); this.pop(`${still ? '完美定格 ' : '穿過去了 '}+${p}`, W / 2, 230, '#ffe45c', 58); S.whoosh(1); S.good(); this.hapticAll(HAPTICS.knock(still ? 1 : .5)); }
      else { this.combo = 0; this.score = Math.max(0, this.score - 10); this.shake = 26; this.freeze(.11); this.pop('撞牆了！', W / 2, 230, '#ff6b6b', 64); S.bad(); S.hit(1, 'rock'); this.hapticAll(HAPTICS.rattle(7)); }
      this.wall = null; this.wait = .35;
    }
    hud(c) { // 小圖、左右手提示、倒數
      const w = this.wall; if (w) {
        const k = clamp(w.t / w.life, 0, 1), m = this.match(), L = this.a.L ? w.L : w.R, R = this.a.R ? w.R : w.L; c.fillStyle = 'rgba(10,4,30,.6)'; c.beginPath(); c.roundRect(60, 190, 220, 175, 20); c.fill(); figure(c, 170, 352, .62, DEG[L], DEG[R], '#ffe45c');
        const tag = (n, q, lv, ok) => text(c, `${n}${NAME[lv]}${ok ? ' ✔' : ''}`, W / 2 + q * 470, 400, 44, ok ? '#5cffb0' : '#fff'); if (this.a.L) tag('左手', -1, w.L, m.L); if (this.a.R) tag('右手', 1, w.R, m.R);
        c.strokeStyle = w.ok ? '#5cffb0' : '#ff9d6b'; c.lineWidth = 10; c.beginPath(); c.arc(W / 2, 128, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); c.stroke();
      }
      if (this.t < 6) text(c, '手把和手臂成一直線，擺成牆上的洞，停住！', W / 2, 695, 32, '#ffe45c');
    }
  }

  // ── 夜市驅魔：坐在車尾面向後方，車一直開走、怪物在後面追；中途停車守住，看完四周再開 ──
  const ROUTE = ['ride', 'stop', 'left', 'right', 'ride', 'stop', 'up', 'down', 'ride', 'boss'],
    CLOCK = { ride: 9, stop: 5, boss: 12 }, SPEED = { ride: -9, boss: -12 }, VIEW = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };
  const SIDE = { left: { n: '◀ 左邊！', bg: '#2a1c3e', in: '#0d0718', s: ['🧟', '👻', '👺'] }, right: { n: '右邊！ ▶', bg: '#1c2a40', in: '#070d18', s: ['🤡', '👻', '🧛'] }, up: { n: '▲ 上面！', bg: '#3e1c26', in: '#160709', s: ['🦇', '👺', '🦉'] }, down: { n: '▼ 下面！', bg: '#1a3028', in: '#04100c', s: ['🐀', '🐍', '🦂'] } };
  const SLOTS = []; for (const y of [285, 500]) for (const x of [230, 503, 777, 1050]) SLOTS.push([x, y]);
  const MAG = 8, GUN = ['#7df9ff', '#ff9dd2'];
  class Shoot extends Game {
    constructor() { super(100); Object.defineProperty(this, 'heat', { get: () => ({ boss: .5, ride: 0 }[this.phase] ?? .2) }); this.cam = 0; this.v = 0; this.phase = 'ride'; this.clock = 9; this.beat = 0; this.mobs = []; this.wait = .5; this.guns = new Map(); this.kills = 0; this.round = 0; this.shots = 0; this.flash = 0; this.look = [0, 0]; this.view = [0, 0]; this.at = 0; this.cover = 0; }
    off(v) { return [(v[0] - this.look[0]) * W, -(v[1] - this.look[1]) * H]; } // 那個方向的畫面現在偏離多少
    gun(id) { if (!this.guns.has(id)) this.guns.set(id, { ammo: MAG, x: W / 2, y: 330, load: 0, fire: 9, color: GUN[this.guns.size % 2] }); return this.guns.get(id); }
    P(m) { // 中心與大小
      const [ox, oy] = this.off(m.view || [0, 0]); if (m.peek) { const up = clamp(m.t / .25, 0, 1), [x, y] = SLOTS[m.slot]; return [ox + x, oy + y + 60 * (1 - up), 150 * (.4 + .6 * up)]; }
      const k = 1 / Math.max(.6, m.z); return [ox + W / 2 + m.x * 900 * k, oy + 300 + 520 * k - (m.h || 0) * 520 * k - m.size * 230 * k, m.size * 520 * k];
    }
    peek() { // 從窗口、屋頂、地洞冒出來，時間到就攻擊
      const free = SLOTS.map((_, i) => i).filter((i) => !this.mobs.some((m) => m.slot === i)); if (!free.length) return; const bomb = Math.random() < .1;
      this.add({ s: bomb ? '🧨' : pick(SIDE[this.phase].s), peek: true, bomb, slot: pick(free), view: this.view, t: 0, life: Math.max(1.5, 2.8 - this.t * .014), z: 5, p: 25 });
    }
    add(o) { this.mobs.push({ x: rand(-2.6, 2.6), z: 13, h: 0, size: 1, hp: 1, v: 1.9 + this.t * .014, p: 20, hurt: 0, ...o }); }
    wave() {
      if (this.v < -4 && Math.random() < .3) { const q = pick([-1, 1]); this.add({ s: pick(['🧟', '👺', '🐺']), x: q * 2.6, z: 4, v: -1.6, leap: 1.3, p: 30 }); return; } // 從路邊衝出來，先被甩開再追上來
      if (this.v < -4 && Math.random() < .18) { this.add({ s: '🧨', size: .7, x: rand(-1, 1), z: 1.8, v: -3, p: 10, bomb: true, drop: true }); return; } // 車上掉下去的炸藥，留給追兵
      const r = Math.random(); if (r < .5) this.add({ s: pick(['🧟', '👻', '👺']) }); else if (r < .75) this.add({ s: '🦇', h: rand(.5, 1.1), size: .6, v: 3.2 + this.t * .015, p: 30 }); else if (r < .92) this.add({ s: '🐗', size: 1.3, hp: 3, v: 1.6, p: 45 }); else this.add({ s: '🧨', size: .8, v: 1.4, p: 10, bomb: true }); }
    reload(id) { const g = this.gun(id); if (g.load > 0 || g.ammo === MAG) return; g.load = .35; S.tone(300, .06, { to: 500 }); (id || this).rumble(120, .5, 80); }
    event(e) {
      const id = e.from || null; if (e.type === 'reload') this.cover = .7; if (e.type === 'reload' || e.type === 'attack' && !e.from) return this.reload(id); if (e.type !== 'trigger') return;
      const g = this.gun(id), buzz = (f, a, ms) => (id || this).rumble(f, a, ms); if (g.load > 0) return; if (!g.ammo) { S.tone(900, .03, { vol: .2 }); this.pop(id ? '槍口往下壓，換子彈！' : '按 R 換子彈！', W / 2, 560, '#ff9d6b', 40); return; }
      g.ammo--; g.fire = 0; this.shots++; S.hit(.8, 'gun', (g.x - W / 2) / W); if (id && id.haptic) id.haptic(HAPTICS.shot()); else this.haptic(HAPTICS.shot());
      const m = this.mobs.filter((o) => { const [x, y, s] = this.P(o); return Math.hypot(x - g.x, y - g.y) < Math.max(26, s * .46); }).sort((a, b) => a.z - b.z)[0]; if (!m) { this.combo = 0; return; }
      const [, y, s] = this.P(m), head = g.y < y - s * .14, boss = m.boss; m.hp -= head ? 2 : 1; m.hurt = .12; m.head = head; this.freeze(head ? .035 : .018); if (!boss) m.z += .35; if (m.hp <= 0) this.kill(m, head); else this.score += 3;
    }
    kill(m, head) {
      const [x, y, s] = this.P(m); this.mobs = this.mobs.filter((o) => o !== m); this.kills++; this.combo++; const p = m.p + (head ? 10 : 0) + Math.min(20, this.combo); this.score += p; this.pop(`${head ? '爆頭 ' : ''}+${p}`, x, y - s * .4, head ? '#ff9d3c' : '#ffe45c', m.boss ? 70 : 42); S.good();
      if (m.bomb) { this.shake = 24; this.freeze(.08); S.hit(1, 'rock'); S.noise(.4, 400, 1); this.haptic(HAPTICS.boom()); this.pop('轟！', x, y, '#ff5a3c', 90); for (const o of [...this.mobs]) if (!o.boss && Math.abs(o.z - m.z) < 4) this.kill(o, false); else if (o.boss) o.hp -= 5; }
      if (m.boss) { S.end(); S.hit(1, 'rock'); this.freeze(.1); this.linger(1.1, .22); this.rumbleAll(180, 1, 400); this.next('ride'); }
    }
    next(to) {
      const was = this.phase; this.at = to ? ROUTE.indexOf(to) : (this.at + 1) % ROUTE.length; const ph = this.phase = ROUTE[this.at]; this.clock = CLOCK[ph] || 4.5; if (!this.at) this.round++;
      if (ph === 'stop') { this.pop('車卡住了，守住！', W / 2, 260, '#ffb13c', 64); S.tone(900, .5, { to: 200, type: 'sawtooth', vol: .25 }); S.noise(.4, 2500, .5); this.shake = 18; this.rumbleAll(90, 1, 300); }
      if (ph === 'ride' && was !== 'boss' && was !== 'ride') { this.pop('發動了，快走！', W / 2, 260, '#5cffb0', 64); S.tone(60, .7, { to: 170, type: 'sawtooth', vol: .35 }); this.rumbleAll(120, .8, 400); } const v = VIEW[ph] || [0, 0];
      if (v[0] !== this.view[0] || v[1] !== this.view[1]) { this.view = v; this.mobs = []; this.wait = .55; S.swish(); if (SIDE[ph]) { this.pop(SIDE[ph].n, W / 2, 330, '#ffe45c', 90); this.rumbleAll(160, .5, 100); } }
      if (ph === 'boss') { this.add({ s: pick(['👹', '🐲', '🦖']), x: 0, z: 9, size: 2.1, hp: 12 + this.round * 5, v: .9, p: 150, boss: true }); this.pop('大傢伙追上來了！', W / 2, 250, '#ff4f6d', 60); S.bad(); this.rumbleAll(70, 1, 400); }
    }
    update(dt, input) {
      this.flash = Math.max(0, this.flash - dt); const ids = new Set();
      for (const q of input.guns) { const g = this.gun(q.id), k = Math.min(1, dt * 22); ids.add(q.id); g.x += (W / 2 + q.aim.x * 600 - g.x) * k; g.y += (330 - q.aim.y * 300 - g.y) * k; g.fire += dt; if (q.down) { this.reload(q.id); this.cover = .15; } if (g.load > 0 && (g.load -= dt) <= 0) { g.ammo = MAG; S.tone(700, .06); S.tone(950, .07, { at: .06 }); (q.id || this).rumble(300, .7, 60); } }
      for (const id of this.guns.keys()) if (!ids.has(id)) this.guns.delete(id);
      this.cover = Math.max(0, this.cover - dt); for (const i of [0, 1]) this.look[i] += (this.view[i] - this.look[i]) * Math.min(1, dt * 7);
      const want = SPEED[this.phase] || 0; this.v += (want - this.v) * Math.min(1, dt * (want ? 1.6 : 4)); this.cam += this.v * dt;
      if ((this.beat -= dt) <= 0) { this.beat = .16; const k = -this.v / 12; S.tone(48 + k * 45, .15, { type: 'sawtooth', vol: .05 + k * .06 }); if (k > .5 && Math.random() < .06) { this.shake = 7; this.rumbleAll(80, .35, 60); } }
      if ((this.clock -= dt) <= 0 && !this.mobs.some((m) => m.boss)) this.next();
      if ((this.wait -= dt) <= 0 && this.mobs.length < 7) { if (SIDE[this.phase]) this.peek(); else this.wave(); this.wait = ({ ride: 1, stop: .7, boss: 1.9 }[this.phase] || .75) * Math.max(.55, 1 - this.t * .006); }
      for (const m of this.mobs.filter((o) => o.peek)) { m.t += dt; m.hurt -= dt; if (m.t < m.life) continue; m.gone = true; if (m.bomb) continue; const [x, y] = this.P(m); if (this.cover) { this.pop('躲過了！', x, y, '#5cffb0', 38); this.score += 5; continue; } this.combo = 0; this.score = Math.max(0, this.score - 25); this.flash = .4; this.shake = 20; this.pop('被打中 −25', x, y, '#ff6b6b', 46); S.bad(); this.rumbleAll(70, 1, 260); }
      for (const m of this.mobs) { if (m.peek) continue; m.hurt -= dt; if (m.leap > 0 && (m.leap -= dt) <= 0) m.v = 2.1 + this.t * .01; if (m.drop) m.v = this.v; m.z -= m.v * dt * (m.hurt > 0 && !m.boss ? .2 : this.phase === 'stop' ? 1.25 : 1); m.x += (-m.x * .22 + Math.sin(this.t * 3 + m.p) * .3) * dt; if (m.s === '🦇') m.h += Math.sin(this.t * 5 + m.x) * dt * .5; }
      for (const m of this.mobs.filter((o) => o.z < 1.3)) { if (m.bomb) { m.gone = true; continue; } this.combo = 0; this.score = Math.max(0, this.score - (m.boss ? 60 : 25)); this.flash = .4; this.shake = 26; this.pop(m.boss ? '被抓到了 −60' : '被咬了 −25', W / 2, 460, '#ff6b6b', 54); S.bad(); this.rumbleAll(70, 1, 320); if (m.boss) { m.z = 6; } else m.gone = true; } this.mobs = this.mobs.filter((m) => !m.gone && m.z < 18);
    }
    hud(c, own = true) { // own＝自己畫槍；3D 版的槍是模型
      [...this.guns.values()].forEach((g, i, all) => {
        const gx = all.length > 1 ? W / 2 + (i ? -1 : 1) * 330 : W / 2 + 260, dip = g.load > 0 ? 110 : 0, a = Math.atan2(g.y - 720, g.x - gx); if (own && g.fire < .06) { line(c, gx + Math.cos(a) * 150, 720 + Math.sin(a) * 150, g.x, g.y, 5, '#fff6b0'); c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(gx + Math.cos(a) * 160, 720 + Math.sin(a) * 160, 36, 0, 7); c.fill(); }
        if (own) { c.save(); c.translate(gx, 730 + dip); c.rotate(a + (g.fire < .1 ? (gx > g.x ? .12 : -.12) : 0)); c.fillStyle = '#8d86b0'; c.strokeStyle = '#15102a'; c.lineWidth = 6; c.beginPath(); c.roundRect(-30, -26, 190, 52, 12); c.fill(); c.stroke(); c.fillStyle = g.color; c.fillRect(20, -26, 110, 9); c.restore(); }
        c.strokeStyle = g.color; c.lineWidth = 4; c.beginPath(); c.arc(g.x, g.y, 24 + Math.max(0, .1 - g.fire) * 160, 0, 7); c.stroke(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(c, g.x + dx * 15, g.y + dy * 15, g.x + dx * 35, g.y + dy * 35, 4, g.color); c.fillStyle = '#ff3c5a'; c.beginPath(); c.arc(g.x, g.y, 4, 0, 7); c.fill();
        for (let n = 0; n < MAG; n++) { c.fillStyle = n < g.ammo ? '#ffe45c' : 'rgba(255,255,255,.18)'; c.beginPath(); c.roundRect(gx - 92 + n * 23, 684, 14, 28, 5); c.fill(); } if (g.load > 0) text(c, '換彈中', gx, 660, 30); else if (!g.ammo) text(c, '⬇ 往下壓換彈', gx, 655, 36, '#ff9d6b');
      });
      text(c, { ride: '🚚 逃跑中', stop: '■ 停車！守住', boss: '🚚 甩開牠！' }[this.phase] || SIDE[this.phase].n, W / 2, 150, 34, this.phase === 'boss' ? '#ff9d6b' : '#7df9ff'); if (this.t < 7) text(c, '怪物從後面追來了！瞄準按扳機，槍口往下壓換子彈', W / 2, 215, 36, '#ffe45c'); if (this.flash) { c.fillStyle = `rgba(255,20,50,${this.flash})`; c.fillRect(-40, -40, W + 80, H + 80); }
    }
  }

  Object.assign(root.Kit, { Shoot, Pose, DEG });
  Object.assign(root.Games, {
    shoot: { make: () => new Shoot(), icon: '🔫', name: '夜市驅魔', move: '射擊', how: '坐在車尾邊逃邊射，車會停下來守一波；槍口往下壓＝躲＋換彈', keys: '滑鼠瞄準、左鍵射擊 · 右鍵或 R 換彈', par: 900 },
    pose: { make: () => new Pose(), icon: '🧍', name: '擺姿勢', move: '雙手', how: '牆壁過來前，兩手擺成牆上的洞：舉高、平舉或放下，再停住', keys: '左手 Q 舉高 A 平舉 Z 放下 · 右手 E D C', par: 600 },
  });
})(window);
