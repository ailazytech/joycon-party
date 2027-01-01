// 第五批攤位：手把指哪、畫面就到哪。光劍、第一人稱夜釣、弓箭
(function (root) {
  'use strict';
  const { Game, text, rand, pick, clamp, W, H, DIR, grade, GRADE, HEAVY, heavy } = root.Kit, S = root.Sound, { HAPTICS } = root.HapticsLib, { powerOut } = root.MotionLib;
  const line = (c, x1, y1, x2, y2, w, color) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
  const lerp = (a, b, k) => a + (b - a) * k;
  // 第一人稱鏡頭：x 右、y 高度、z 往前（公尺）
  const EYE = 1.45, view = (x, y, z, f = 620, hy = 330) => { const k = f / Math.max(.22, z); return [W / 2 + x * k, hy - (y - EYE) * k, k]; };
  const unit = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
  const angle = (a, b) => Math.acos(clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1)) * 180 / Math.PI;
  const mix = (a, b, k) => unit({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });

  // ── 光劍：刀身跟著手把走，碰到方塊那一刻的揮動方向要對 ──
  const VEC = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }, BACK = { left: 'right', right: 'left', up: 'down', down: 'up' };
  const NEAR = 1.45, SPEED = 11;
  const BASS = [55, 55, 65, 49], LEAD = [440, 523, 659, 784, 659, 523, 587, 494];
  class Saber extends root.Kit.BladeGame {
    constructor() { super(75); this.beat = 60 / 122; this.step = 0; this.items = []; this.flow = { L: 'up', R: 'up' }; this.made = 6; this.cuts = 0; this.miss = 0; this.last = 'R'; this.kills = 0; this.energy = 0; this.ult = 0; this.ulted = 0; }
    onCut() {} onBossHit() {} onBossEnd() {} onUlt() {} onUltHit() {} // 給 3D 版掛特效
    // 奧義：砍中會集氣，滿了按扳機，看得到的方塊一次斬光
    event(e) { if ((e.type !== 'trigger' && e.type !== 'attack') || this.energy < 1 || this.ult > 0) return; this.energy = 0; this.ult = 1.7; this.ultAt = .25; this.ultN = 0; this.pop('奧義・滿月亂斬', W / 2, 300, '#ffe45c', 84); S.tone(90, 1.2, { to: 900, type: 'sawtooth', vol: .25 }); S.noise(.8, 1200, .6); this.rumbleAll(160, 1, 500); this.onUlt(); }
    ultimate(dt) {
      if (this.ult <= 0) return; this.ult -= dt; if ((this.ultAt -= dt) > 0) return; this.ultAt = .075; const list = this.items.filter((o) => !o.done && this.z(o) < 17 && this.z(o) > .6).sort((a, b) => this.z(a) - this.z(b)), o = list[0]; if (!o) return; this.ultN++; this.onUltHit(o, this.ultN); S.noise(.07, 3600, .6); S.tone(LEAD[this.ultN % 8] * 2, .1, { type: 'triangle', vol: .3 }); this.rumbleAll(280, .9, 45);
      if (o.boss) { o.hits++; this.score += 6; return; } o.done = true; if (o.bomb) { this.score += 5; return; } this.combo++; this.kills++; this.score += 20; this.onCut({ hand: o.h }, o, [VEC[o.dir][0], VEC[o.dir][1]], 900, true);
    }
    hud(c) {
      const x = W / 2 - 170, e = clamp(this.energy, 0, 1); c.fillStyle = 'rgba(8,4,24,.6)'; c.beginPath(); c.roundRect(x, 676, 340, 18, 9); c.fill(); c.fillStyle = e >= 1 ? '#ffe45c' : '#c78bff'; c.beginPath(); c.roundRect(x + 3, 679, Math.max(12, 334 * e), 12, 6); c.fill(); if (e >= 1) text(c, '按 ZL／ZR 發動奧義！', W / 2, 650, 32 + Math.sin(this.t * 9) * 2, '#ffe45c');
      const b = this.items.find((o) => o.boss && this.z(o) <= NEAR); if (b) text(c, `亂斬！ ${b.hits}`, W / 2, 590, 58, '#ffe45c');
    }
    // 第 n 拍要出什麼；同一隻手的方向一來一回，揮起來才順
    plan(n) {
      const at = n * this.beat, one = this.hands && this.hands.length === 1 ? this.hands[0] : null; if (at > this.total - 3) return;
      const cyc = n % 48; if (cyc >= 40) { if (cyc === 40) this.items.push({ boss: true, at: at + this.beat, s: pick(['👹', '🐲', '👺']), hits: 0, x: 0, y: 1.35 }); return; } // 每 48 拍一次亂斬
      if (at < 14 && n % 2) return; const both = !one && at > 22 && n % 8 === 0;
      const put = (h, dir, t) => {
        this.flow[h] = dir; const side = one ? pick([-1, 1]) : h === 'L' ? -1 : 1;
        const x = dir === 'left' || dir === 'right' ? side * pick([.2, .55]) : side * pick([.22, .55]), y = dir === 'up' ? pick([.95, 1.25]) : dir === 'down' ? pick([1.3, 1.65]) : pick([1, 1.3, 1.6]);
        this.items.push({ h, dir, at: t, x, y });
      };
      const turn = (h) => (Math.random() < .72 ? BACK[this.flow[h]] : pick(at < 14 ? ['up', 'down'] : Object.keys(VEC).filter((d) => d !== this.flow[h])));
      if (both) { const d = pick(['down', 'up']); put('L', d, at); put('R', d, at); return; }
      const h = one ? one.hand : Math.random() < .75 ? (this.last === 'L' ? 'R' : 'L') : this.last; this.last = h; put(h, turn(h), at);
      if (at > 34 && n % 4 === 2) { const o = one ? h : h === 'L' ? 'R' : 'L'; put(o, BACK[this.flow[o]], at + this.beat / 2); this.last = o; }
      if (at > 24 && Math.random() < .13) this.items.push({ bomb: true, at: at + this.beat / 2, x: pick([-1, 1]) * .85, y: pick([1, 1.5]) });
    }
    z(o, t = this.t) { return NEAR + (o.at - t) * SPEED; }
    cut(b, o, v, speed, off, d = b.d) {
      const [x, y] = view(o.x, o.y, NEAR), k = this.force(b, speed), side = o.x;
      if (o.bomb) { this.combo = 0; this.score = Math.max(0, this.score - 40); this.shake = 24; this.energy *= .5; this.feel(b, HAPTICS.boom()); this.onCut(b, o, v, speed, false, 1); this.pop('碰到炸彈 −40', x, y, '#ff6b6b', 48); S.thud(); S.bad(); return; }
      const l = Math.hypot(...v) || 1, good = (v[0] * VEC[o.dir][0] + v[1] * VEC[o.dir][1]) / l > .5; this.cuts++; this.feel(b, good ? HAPTICS.cut(k) : HAPTICS.dull()); this.bite(b, d, good ? .05 + .06 * k : .1); this.onCut(b, o, v, speed, good, k);
      if (!good) { this.combo = 0; this.score += 3; this.pop('方向不對', x, y - 40, '#aaa', 32); S.noise(.08, 700); S.tone(120, .1, { to: 70, type: 'sine', vol: .5 }); }
      else { this.combo++; this.kills++; if (this.ult <= 0) this.energy = Math.min(1, this.energy + .045); const p = 8 + Math.round(clamp((speed - 150) / 500, 0, 1) * 8) + Math.round(clamp(1 - off / 18, 0, 1) * 8) + Math.min(8, this.combo >> 2); this.score += p; this.pop(p >= 24 ? `完美 ${p}` : `${p}`, x, y - 40, p >= 24 ? '#ffe45c' : '#fff', p >= 24 ? 46 : 34); S.cut(k, side); S.tone(LEAD[this.combo % 8] * 2, .09, { type: 'triangle', vol: .3 }); }
    }
    update(dt, input) {
      this.hands = input.hands; this.ultimate(dt); while (this.made * this.beat < this.t + 2.4) this.plan(this.made++);
      while (this.step * this.beat / 2 <= this.t) { const s = this.step++; if (s % 2 === 0) S.tone(120, .12, { to: 42, type: 'sine', vol: .8 }); else S.noise(.03, 7000, .22); if (s % 4 === 2) S.noise(.08, 1900, .35); S.tone(BASS[(s >> 4) % 4] * (s % 4 === 3 ? 2 : 1), .16, { type: 'sawtooth', vol: .16 }); if (root.Music && Music.now === 'saber') Music.beat(s * 2); else if (s > 24 && s % 3 === 0) S.tone(LEAD[(s >> 1) % 8], .1, { type: 'square', vol: .05 }); }
      this.swords(input.hands); for (const b of Object.values(this.blades)) { const wind = clamp((b.speed - 220) / 900, 0, 1); S.hum('saber' + b.hand, 92 + wind * 95, .035 + wind * .1); if (b.pad && b.pad.hum) b.pad.hum(70 + wind * 60, wind * .13, 240 + wind * 200, wind * .1); } // 揮得越快，風切的聲音和震動越明顯
      this.items = this.items.filter((o) => {
        if (o.done) return false; if (o.boss) { if (this.t < o.at + this.beat * 6) return true; const p = o.hits * 4; this.onBossEnd(o); this.score += p; this.kills++; this.pop(`${o.hits} 連斬 +${p}`, W / 2, 260, '#ffe45c', 64); S.end(); this.shake = 20; this.rumbleAll(160, 1, 300); return false; }
        if (this.z(o) > .55) return true; if (!o.bomb) { this.combo = 0; this.miss++; this.pop('漏掉', ...view(o.x, o.y, 1.1).slice(0, 2), '#888', 28); } return false;
      });
    }
    touch(b, t, end, steps) {
      const from = b.was, d = b.d, v = b.v, speed = b.speed, from0 = this.hand(b.hand);
      if (speed < 60) return; // 刀沒在動，砍不到東西
      for (const o of this.items) {
        if (o.done || o.h && o.h !== b.hand) continue; const z = this.z(o, t); if (o.boss ? z > NEAR + .3 : z > 2.5 || z < .7) continue;
        const aim = unit({ x: o.x - from0.x, y: o.y - from0.y, z: Math.max(.75, (o.boss ? NEAR : z) - from0.z) }); let off = 99, at = d; for (let i = 0; i <= steps; i++) { const q = mix(from, d, i / steps), a = angle(aim, q); if (a < off) { off = a; at = q; } }
        if (o.boss) {
          if (off >= 34 || speed <= 230 || t - (b.hitAt || -9) <= .16) continue; const k = this.force(b, speed); b.hitAt = t; o.hits++; this.score += 6; const wx = o.x + rand(-.3, .3), wy = o.y + rand(-.3, .3), [x, y] = view(wx, wy, NEAR); this.onBossHit(b, o, wx, wy, k, v); this.pop('+6', x, y, '#ffe45c', 34); S.cut(.3 + k * .6, wx); S.tone(300 + o.hits * 30, .06); this.shake = 3 + k * 6; this.feel(b, HAPTICS.clang(k)); this.bite(b, at, .05 + .04 * k); continue;
        }
        if (off < (o.bomb ? 9 : 19) && speed > (o.bomb ? 60 : 130)) { o.done = true; this.cut(b, o, v, speed, off, at); }
      }
    }
  }

  root.Kit.Saber = Saber;

  // ── 夜釣：第一人稱，看魚影決定甩到哪 ──
  const FISH = [
    { s: '🦐', n: '泰國蝦', p: 30, pull: .10, len: .5 }, { s: '🐟', n: '吳郭魚', p: 50, pull: .15, len: .8 }, { s: '🐠', n: '熱帶魚', p: 80, pull: .20, len: .8 },
    { s: '🐡', n: '河豚', p: 110, pull: .26, len: 1 }, { s: '🦑', n: '大魷魚', p: 150, pull: .32, len: 1.5 }, { s: '🦈', n: '鯊魚', p: 240, pull: .40, len: 2.6 }];
  const LAKE = 300, water = (x, z) => { const k = 900 / Math.max(2, z); return [W / 2 + x * k, LAKE + 1.8 * k, k]; };
  class Fish extends Game {
    constructor() { super(100); this.state = 'ready'; this.clock = 0; this.d = { x: 0, y: .5, z: .86 }; this.yaw = 0; this.bob = { x: 0, z: 20 }; this.school = []; this.rod = null; this.reelT = 0; this.tension = 0; for (let i = 0; i < 6; i++) this.spawn(i); }
    spawn(i) { const k = i ?? Math.floor(clamp(rand(-.5, 5.5) + this.t / 50, 0, 5.99)), f = FISH[k], z = rand(9, 16) + k * rand(2, 4), x = rand(-.42, .42) * z; this.school.push({ f, x, z, a: rand(0, 6), v: rand(.4, .9) }); }
    set(s, clock = 0) { this.state = s; this.clock = clock; }
    event(e) {
      if (this.state === 'ready' && e.type === 'throw') {
        if (e.from) this.rod = e.from; const d = e.from ? e.from.motion.dir : this.d, yaw = d.z > .25 ? clamp(Math.atan2(d.x, d.z), -.5, .5) : this.yaw, dist = 7 + e.power * 32;
        this.goal = { x: Math.sin(yaw) * dist, z: Math.cos(yaw) * dist }; this.dist = dist; this.castK = e.power; this.set('fly', .9); this.blow(e.power * .7, null, { dir: [clamp(yaw * 2, -1, 1), .6], b: e.from, buzz: HAPTICS.knock, stop: 0 }); S.whoosh(e.power, yaw);
      } else if ((this.state === 'wait' || this.state === 'bite') && (e.type === 'swing' && e.dir === 'up' || e.type === 'stroke' && e.y > 22 && e.peak > 230)) {
        if (this.state === 'wait') { if (!this.mark) return; this.pop('太早拉，嚇跑了', W / 2, 300, '#ff9d6b'); S.bad(); this.mark.a += 3; this.mark.shy = this.t + 6; this.mark = null; return; }
        this.fish = this.mark; this.school = this.school.filter((f) => f !== this.mark); this.mark = null; this.run = pick([-1, 1]); this.turn = rand(1, 2); this.tension = .4; const k = e.power ?? .5; this.power = 1.06 - k * .22; /* 拉得越猛，魚被扯得越沒力 */ this.pop(k >= HEAVY ? '狠狠一扯，上鉤！' : '上鉤！', W / 2, 372, GRADE[grade(k)], 46 + k * 20); this.blow(.3 + k * .7, 'water', { dir: [0, 1], b: e.from, buzz: HAPTICS.punch, stop: 1.1 }); S.good(); this.hookK = k; this.set('fight', 28);
      }
    }
    update(dt, input) {
      this.clock -= dt; const hs = input.hands, h = hs.find((q) => q.pad && q.pad === this.rod) || hs.find((q) => q.hand === 'R') || hs[0], k = Math.min(1, dt * 18), old = this.d.x; this.d = mix(this.d, h.d, k);
      const crank = input.takeCrank(); if (crank > dt * .45 || crank > .1) this.reelT = .28; else this.reelT -= dt; const reel = this.reelT > 0 || hs.some((q) => q.trigger); this.reeling = reel;
      if (reel && this.state !== 'ready' && this.t - (this.ticked || 0) > .11) { this.ticked = this.t; S.tick(); this.rumble(240, .22, 26); }
      for (const f of this.school) { // 魚自己游；浮標附近的會被吸引
        const near = this.state === 'wait' && (!f.shy || f.shy < this.t) ? Math.hypot(f.x - this.bob.x, f.z - this.bob.z) : 99; let to = null;
        if (f === this.mark || !this.mark && near < 5) { if (!this.mark) this.mark = f; to = Math.atan2(this.bob.z - f.z, this.bob.x - f.x); }
        if (to !== null) { let q = to - f.a; q = Math.atan2(Math.sin(q), Math.cos(q)); f.a += clamp(q, -4 * dt, 4 * dt); } else f.a += Math.sin(this.t * .7 + f.v * 20) * dt; const v = to === null ? f.v : near > .5 ? 1.8 : 0; f.x += Math.cos(f.a) * v * dt; f.z += Math.sin(f.a) * v * dt;
        if (Math.abs(f.x) > f.z * .45 || f.z < 8 || f.z > 38) f.a = Math.atan2(20 - f.z, -f.x);
      }
      while (this.school.length < 6) this.spawn();
      if (this.state === 'ready') { if (this.d.z > .5) this.yaw += (clamp(Math.atan2(this.d.x, this.d.z), -.5, .5) - this.yaw) * Math.min(1, dt * 7); }
      else if (this.state === 'fly') { if (this.clock <= 0) { this.bob = { ...this.goal }; this.mark = null; this.nib = 0; const [x, y] = water(this.bob.x, this.bob.z); S.splash(); this.pop(`${this.dist.toFixed(1)} 公尺`, x, y - 50, GRADE[grade(this.castK)], 28 + this.castK * 22); this.rumble(160, .3, 60); this.set('wait', 14); } }
      else if (this.state === 'wait') {
        this.bob.x += (this.d.x - old) * this.bob.z * .25; if (reel) { const l = Math.hypot(this.bob.x, this.bob.z); this.bob.x -= this.bob.x / l * 3 * dt; this.bob.z -= this.bob.z / l * 3 * dt; }
        const m = this.mark, near = m ? Math.hypot(m.x - this.bob.x, m.z - this.bob.z) : 99; if (m && near > 7) this.mark = null;
        if (near < .8) { this.nib += dt; if (!m.bites) { m.bites = Math.random() < .5 ? 1 : 2; m.done = 0; } if (m.done < m.bites && this.nib > .55) { m.done++; this.nib = 0; this.dip = .16; this.rumble(200, .35, 60); S.tone(500, .05, { vol: .15 }); } else if (m.done >= m.bites && this.nib > rand(.5, 1.1)) { m.bites = 0; S.splash(); this.rumble(100, 1, 420); this.set('bite', 1.1); } }
        else if (this.bob.z < 5) { this.pop('收回來了', W / 2, 330, '#7df9ff', 36); this.set('ready'); } else if (this.clock <= 0 && !m) { this.pop('這裡沒魚，換個位置', W / 2, 330, '#ff9d6b', 36); this.set('ready'); }
      } else if (this.state === 'bite') { if (this.clock <= 0) { this.pop('跑掉了…', W / 2, 300, '#ff9d6b'); S.bad(); if (this.mark) this.mark.shy = this.t + 8; this.mark = null; this.set('ready'); } }
      else if (this.state === 'fight') {
        if ((this.turn -= dt) <= 0) { this.run = -this.run; this.turn = rand(1.3, 2.8); this.rumble(90, .8, 160); }
        this.power = Math.max(.45, this.power - dt * .035); const f = this.fish.f, side = clamp(-this.run * this.d.x * 2.6, -1, 1); this.side = side; // 竿子往反方向帶＝1
        const want = .2 + (reel ? .34 : 0) + f.pull * 1.7 * this.power * (1 - side); this.tension += (want - this.tension) * Math.min(1, dt * 2.6);
        const l = Math.hypot(this.bob.x, this.bob.z), v = reel ? 3.4 + side * 1.6 - f.pull * 3 * this.power : -f.pull * 5 * this.power * (1 - side * .7); this.bob.x += this.run * f.pull * 5 * this.power * (1 - side) * dt - this.bob.x / l * v * dt; this.bob.z -= this.bob.z / l * v * dt; this.bob.x = clamp(this.bob.x, -this.bob.z * .5, this.bob.z * .5);
        if (this.tension > .8 && this.t - (this.warn || 0) > .16) { this.warn = this.t; this.rumble(70, 1, 90); S.tone(1000, .04, { vol: .15 }); }
        const lost = (s) => { this.pop(s, W / 2, 300, '#ff9d6b', 56); this.combo = 0; S.bad(); this.set('ready'); };
        if (this.tension >= 1) { this.freeze(.06); S.tone(2200, .18, { to: 300, type: 'triangle', vol: .5 }); this.haptic(HAPTICS.clang(1)); lost('線斷了…'); } else if (this.clock <= 0 || this.bob.z > 48) lost('逃走了…');
        else if (this.bob.z < 4.5) { const cm = Math.round(f.len * 30 * rand(.8, 1.7)), big = cm > f.len * 42, p = Math.round(f.p * (big ? 1.5 : 1)); this.score += p; this.combo++; this.caught = { ...f, cm, big }; this.linger(big ? .8 : .5, .28); S.hit(big ? 1 : .7, 'water'); S.end(); this.pop(`${big ? '大尾 ' : ''}${f.n} ${cm} 公分 +${p}`, W / 2, 210, '#ffe45c', 52); this.rumble(200, .8, 250); this.set('show', 1.6); }
      } else if (this.state === 'show' && this.clock <= 0) this.set('ready');
      if (this.dip) this.dip = Math.max(0, this.dip - dt);
    }
    hud(c, bx, by) { // 張力、帶竿方向、提示
      const fight = this.state === 'fight'; if (this.state === 'bite') text(c, '！往上拉！', bx, by - 90, 74, '#ff4f6d');
      if (fight) {
        const x = 390, w = 500, t = this.tension; c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.roundRect(x, 140, w, 34, 17); c.fill(); c.fillStyle = t > .8 ? '#ff4f6d' : t > .62 ? '#ffb13c' : '#5cffb0'; c.beginPath(); c.roundRect(x + 4, 144, (w - 8) * clamp(t, .05, 1), 26, 13); c.fill(); text(c, '線的張力', W / 2, 157, 22);
        const to = -this.run; text(c, `${to < 0 ? '⬅ 竿子往左帶' : '竿子往右帶 ➡'}`, W / 2 + to * 250, 235, 44, this.side > .35 ? '#5cffb0' : '#ffe45c'); text(c, t > .75 ? '張力太高，先別捲！' : '按住 ZL／ZR 或畫圈捲線', W / 2, 650, 36, t > .75 ? '#ff9d6b' : '#fff');
      } else text(c, { ready: '釣竿指向魚影，往後拉再往前甩；甩越快越遠', fly: '', wait: this.mark ? '有魚靠過來了，等牠咬實…' : '捲線或擺竿可以移動浮標，引魚過來', bite: '', show: '' }[this.state], W / 2, 685, 34);
    }
  }

  // ── 弓箭：距離會下墜、風會吹偏，滿弓瞬間放開最強 ──
  const DROP = 3038, GOLD = [0, .45], POWER = { three: ['🏹', '三連箭'], bomb: ['🧨', '爆裂箭'], slow: ['⏳', '時間變慢'] };
  class Bow extends Game {
    constructor() { super(80); this.items = []; this.wait = .2; this.draw_ = 0; this.held = false; this.arrows = []; this.ax = W / 2; this.ay = 330; this.hold = 0; this.wind = 0; this.gust = 12; this.ammo = null; this.slow = 0; this.boss = null; this.bossAt = 34; this.kills = 0; }
    land(q, z) { return [q.x + q.wind * z * 1.4, q.y + DROP * z / (q.v * q.v)]; } // 飛到 z 公尺時在畫面上的位置
    event(e) {
      if (e.type === 'trigger') { this.held = true; this.draw_ = 0; this.hold = 0; this.tick_ = 0; }
      if (e.type === 'release' && this.held) {
        this.held = false; const k = this.draw_, gold = k >= 1 && this.hold <= GOLD[1]; this.draw_ = 0; if (k < .35) { if (k) this.pop('再拉滿一點', W / 2, 560, '#ff9d6b', 34); return; }
        const three = this.ammo && this.ammo.k === 'three', bomb = this.ammo && this.ammo.k === 'bomb'; if (this.ammo && --this.ammo.n <= 0) this.ammo = null;
        for (const o of three ? [-80, 0, 80] : [0]) this.arrows.push({ x: this.ax + o, y: this.ay, z: 0, v: gold ? 66 : 18 + 27 * k, wind: this.wind, gold, bomb, t: 0, hit: 0 });
        if (gold) this.pop('滿弓！穿透箭', this.ax, this.ay - 90, '#ffe45c', 36); S.whoosh(gold ? 1 : .4 + k * .3); S.pluck(gold ? 164.8 : 123.5, gold ? .7 : .5); S.hit(gold ? .7 : .35, 'wood'); this.haptic(HAPTICS.knock(gold ? 1 : k * .7));
      }
    }
    add() {
      const r = Math.random(), hard = 1 + this.t / 80, side = pick([-1, 1]), d = pick([14, 20, 28, 38]), k = 20 / d;
      if (r < .5) this.items.push({ s: '🎯', d, x: rand(200, 1080), y: 330 + 2200 / d - 40 * k + rand(-60, 0), r: 62 * k + 8, vx: this.t > 14 ? side * 70 * hard * k : 0, vy: 0, life: 8, p: Math.round(d) });
      else if (r < .68) this.items.push({ s: '🎈', d, x: rand(200, 1080), y: 600, r: 46 * k + 8, vx: 0, vy: -85 * hard, life: 9, p: 20 + d });
      else if (r < .8) { const g = pick(Object.keys(POWER)); this.items.push({ s: '🎁', gift: g, d: 20, x: rand(250, 1030), y: 600, r: 48, vx: 0, vy: -70, life: 9, p: 10 }); }
      else this.items.push({ s: '👻', d, x: side > 0 ? -40 : W + 40, y: rand(220, 420), r: 42 * k + 10, vx: side * 200 * hard, vy: 0, life: 9, p: 40 + d });
    }
    weak(b) { const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b.order[b.i]]; return [b.x + v[0] * 105, b.y + v[1] * 105]; }
    score_(o, x, y, q) {
      const mid = Math.hypot(o.x - x, o.y - y) < o.r * .35; this.combo++; q.hit++; this.kills++; const p = o.p + (mid ? 20 : 0) + (q.hit - 1) * 25 + Math.min(20, this.combo * 2); this.score += p; o.dead = true;
      this.pop(`${q.hit > 1 ? '一箭雙鵰 ' : mid ? '正中紅心 ' : ''}+${p}`, o.x, o.y - 50); this.freeze(mid || q.gold ? .06 : .03); if (mid && !this.boss) this.linger(.3, .4); S.hit(mid ? .9 : .5, o.s === '🎈' ? 'pop' : 'wood', (o.x - W / 2) / W); S.good(); this.haptic(HAPTICS.knock(mid ? 1 : .5));
      if (o.gift) { if (o.gift === 'slow') this.slow = 6; else this.ammo = { k: o.gift, n: 3 }; this.pop(`${POWER[o.gift].join(' ')}！`, W / 2, 250, '#7df9ff', 52); }
    }
    update(dt, input) {
      if (this.held) {
        if (input.pulled && this.draw_ < 1) this.draw_ = Math.min(1, this.draw_ + dt / .7); else if (this.draw_ >= 1) { if (!this.hold) { S.tone(1200, .08, { vol: .2 }); this.rumbleString(320, .8, 60); } this.hold += dt; }
        const n = Math.floor(this.draw_ * 6); if (n > this.tick_) { this.tick_ = n; S.tone(180 + n * 40, .04, { vol: .12 }); this.rumbleString(140 + n * 25, .2 + n * .1, 35); }
      }
      const sway = Math.max(0, this.hold - 1.5) * 14 * +this.held, a = input.aim, k = Math.min(1, dt * 16); this.ax += (W / 2 + a.x * 560 + Math.sin(this.t * 7) * sway - this.ax) * k; this.ay += (330 - a.y * 270 + Math.cos(this.t * 9) * sway - this.ay) * k;
      if ((this.gust -= dt) <= 0) { this.gust = rand(7, 11); this.wind = Math.round(rand(-1.6, 1.6) * 10) / 10; if (Math.abs(this.wind) > .3) this.pop(this.wind > 0 ? '起風了 ➡' : '⬅ 起風了', W / 2, 215, '#7df9ff', 36); }
      this.slow = Math.max(0, this.slow - dt); const st = dt * (this.slow ? .35 : 1);
      if (!this.boss && (this.wait -= st) <= 0 && this.items.length < 6) { this.add(); this.wait = rand(.7, 1.3) / (1 + this.t / 90); }
      if (!this.boss && this.t > this.bossAt && this.time > 12) { this.boss = { s: pick(['🐲', '👹', '👺']), x: W / 2, y: 320, d: 24, i: 0, life: 20, t: 0, order: Object.keys(DIR).sort(() => Math.random() - .5) }; this.pop('大妖怪來了，照順序射弱點！', W / 2, 220, '#ff4f6d', 50); S.bad(); this.rumbleAll(70, 1, 400); }
      const b = this.boss; if (b) { b.t += st; b.life -= dt; b.x = W / 2 + Math.sin(b.t * .8) * 300; b.y = 320 + Math.sin(b.t * 1.3) * 50; if (b.life <= 0) { this.pop('大妖怪跑掉了', W / 2, 250, '#ff9d6b'); this.boss = null; this.bossAt = this.t + 14; } }
      for (const o of this.items) { o.x += o.vx * st; o.y += o.vy * st; o.life -= st; if (o.s === '🎯' && (o.x < 150 || o.x > 1130)) o.vx = Math.abs(o.vx) * (o.x < 150 ? 1 : -1); }
      for (const q of this.arrows) {
        q.t += dt; if (q.done) continue; const z0 = q.z; q.z += q.v * 1.6 * dt; let stop = false;
        if (this.boss && z0 < this.boss.d && q.z >= this.boss.d) { const w = this.weak(this.boss), [x, y] = this.land(q, this.boss.d); if (Math.hypot(w[0] - x, w[1] - y) < (q.bomb ? 95 : 48)) { stop = true; this.combo++; q.hit++; this.score += 40; this.boss.i++; this.pop('弱點命中 +40', ...w); this.freeze(.08); S.hit(1, 'iron'); S.good(); this.haptic(HAPTICS.punch(1)); this.shake = 8; if (this.boss.i > 3) { this.score += 150; this.kills++; this.pop('打倒大妖怪 +150', W / 2, 260, '#ffe45c', 66); this.linger(1.2, .22); S.hit(1, 'rock'); S.end(); this.rumbleAll(180, 1, 400); this.boss = null; this.bossAt = this.t + 18; } } else if (Math.hypot(this.boss.x - x, this.boss.y - y) < 90) { stop = true; this.pop('要射發光的地方', x, y, '#aaa', 30); S.noise(.06, 500); } }
        for (const o of this.items.filter((i) => !i.dead && i.d > z0 && i.d <= q.z).sort((m, n) => m.d - n.d)) {
          if (stop) break; const [x, y] = this.land(q, o.d); if (Math.hypot(o.x - x, o.y - y) > o.r + 6) continue; this.score_(o, x, y, q);
          if (q.bomb) { for (const n of this.items) if (!n.dead && Math.hypot(n.x - x, n.y - y) < 210) this.score_(n, n.x, n.y + n.r, q); this.shake = 14; this.freeze(.07); S.hit(1, 'rock'); this.haptic(HAPTICS.boom()); } if (!q.gold) stop = true;
        }
        if (stop || q.z > 46) { q.done = true; q.t = 0; if (!q.hit) { this.combo = 0; S.noise(.06, 500); } }
      }
      this.arrows = this.arrows.filter((q) => !q.done || q.t < .8); this.items = this.items.filter((o) => !o.dead && o.life > 0 && o.y > 130 && o.x > -80 && o.x < W + 80);
    }
    hud(c) { // 準星、刻度、風向
      const d = this.draw_, gold = d >= 1 && this.hold <= GOLD[1], v = this.held ? (gold ? 66 : 18 + 27 * Math.max(.35, d)) : 45; c.strokeStyle = gold ? '#ffe45c' : '#fff'; c.lineWidth = gold ? 9 : 4; c.beginPath(); c.arc(this.ax, this.ay, 44 - d * 22, 0, 7); c.stroke(); c.fillStyle = '#ff3c5a'; c.beginPath(); c.arc(this.ax, this.ay, 5, 0, 7); c.fill();
      for (const m of [20, 40]) { const y = this.ay + DROP * m / (v * v); if (y > H - 60) continue; line(c, this.ax - 12, y, this.ax + 12, y, 3, '#ffb13c'); text(c, `${m}`, this.ax + 32, y, 18, '#ffb13c'); }
      text(c, `風 ${this.wind === 0 ? '無' : `${this.wind > 0 ? '➡' : '⬅'} ${Math.abs(this.wind).toFixed(1)}`}`, W - 40, 170, 30, '#7df9ff', 'right'); if (this.ammo) text(c, `${POWER[this.ammo.k].join(' ')} ×${this.ammo.n}`, W - 40, 660, 32, '#ffe45c', 'right'); if (this.slow) text(c, `⏳ ${Math.ceil(this.slow)}`, W - 40, 620, 32, '#ffe45c', 'right');
      if (this.t < 9) text(c, this.dual ? '一手瞄準，另一手按住 ZL／ZR 往後拉，圈圈變金色那一瞬間放開' : '按住 ZR 拉弓，圈圈變金色那一瞬間放開', W / 2, 500, 32); else if (this.t < 18) text(c, '數字是距離；遠的用下面的 20、40 刻度去對準', W / 2, 500, 32);
    }
  }

  Object.assign(root.Kit, { Fish, Bow, lakeAt: water });
  const G = root.Games, rest = { ...G }; for (const k in rest) delete G[k];
  const { tower, ...more } = rest;
  Object.assign(G, { tower,
    saber: { make: () => new Saber(), icon: '🗡️', name: '光劍夜斬', move: '雙手揮砍', leak: .04, how: '兩手就是兩把光劍，照箭頭砍方塊、避開炸彈；集滿氣按扳機放奧義', keys: '移動滑鼠揮劍 · 點左鍵放奧義', par: 1100 },
    fish: { swing: true, make: () => new Fish(), icon: '🎣', name: '夜釣', move: '甩竿', how: '竿子指向魚影往前甩；咬了往上拉，反方向帶竿再捲線', keys: '滑鼠瞄準 · 按住空白鍵再放開甩竿 · ↑ 拉竿 · 按住左鍵捲線', par: 350 },
    bow: { make: () => new Bow(), icon: '🏹', name: '弓箭', move: '雙手', how: '一手瞄準，另一手按住扳機往後拉；變金色瞬間放開', keys: '滑鼠瞄準，按住拉弓、放開射箭', par: 700 },
  }, more);
})(window);
