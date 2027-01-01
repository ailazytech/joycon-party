// 夜市跑酷：跑越快砍越痛，按住扳機蓄力。腿綁手把時用真的跑、跳、左右跳、蹲；沒綁腿就用手部動作
(function (root) {
  'use strict';
  const { Game, text, rand, pick, clamp, W, grade, GRADE, heavy } = root.Kit, S = root.Sound, { HAPTICS } = root.HapticsLib;
  const box = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const FOES = [{ s: '👻', hp: 18, p: 25 }, { s: '👺', hp: 32, p: 40 }, { s: '👹', hp: 55, p: 70 }], AIR = .8, FULL = 1.2;
  class Run extends Game {
    constructor() { super(90); this.v = 0; this.dist = 0; this.x = 0; this.lane = 0; this.items = []; this.next = 30; this.steps = 0; this.kills = 0; this.cut = 1; this.stun = 0; this.air = 0; this.duck = 0; this.charge = 0; this.keep = 0; this.bossAt = 30; this.boss = null; this.top = 0; }
    get heat() { return this.v / 40; } // 跑越快配樂越熱
    get atk() { return 10 * (1 + this.v / 8); } // 速度越快越痛：停著 10，全速 30
    jump() { if (this.air > 0 || this.stun) { this.early = this.t; return; } this.early = -9; this.air = AIR; // 還在空中就按，落地前後會補跳
      this.duck = 0; S.tone(300, .2, { to: 700, vol: .2 }); }
    move(d) { const to = clamp(this.lane + d, -1, 1); if (to !== this.lane) { this.lane = to; S.tone(500, .06, { to: 800, vol: .15 }); } }
    event(e) {
      if (e.type === 'step') { this.steps += e.n || 1; return; } if (e.type === 'jump') return this.jump(); if (e.type === 'hop') return this.move(e.dir);
      if (e.type === 'swing' && !this.leg && (e.dir === 'up' || e.dir === 'down')) { if (!e.from) return; if (e.dir === 'up') this.jump(); else this.duck = .8; return; } // 沒綁腿：往上揮＝跳，往下揮＝滑
      if (!(e.type === 'attack' || e.type === 'swing' && e.from)) return; const way = e.x != null ? [e.x, e.y] : [this.wayX = -(this.wayX || 1), 0]; if (this.cut < .25) { if (this.cut > .12) { this.next2 = e.power || .5; this.way2 = way; } return; } this.way = way; this.slash(e.power ?? .5); // 上一刀快收完時揮的，收完自動接上；.12 秒內的是同一下，不算
    }
    slash(power) {
      const k = this.charge, full = k >= 1; this.next2 = 0; this.charge = this.keep = 0; this.cut = 0; this.big = k; this.pw = power; S.whoosh(clamp(power + k * .4, 0, 1), this.way ? this.way[0] * .3 : 0); if (k > .3) { S.tone(200, .3, { to: 60, type: 'sawtooth', vol: .3 }); this.rumble(120, 1, 200); }
      const dmg = Math.round(this.atk * (.66 + power * .8) * (1 + k * 2)), far = 12 + k * 12, wide = full || k > .6; this.dmg = dmg;
      const hits = this.items.filter((o) => o.kind === 'foe' && (wide || o.lane === this.lane) && o.z - this.dist < far && o.z - this.dist > 1.5).sort((a, b) => a.z - b.z); for (const m of wide ? hits : hits.slice(0, 1)) this.hurt(m, dmg);
      if (full) this.items = this.items.filter((o) => { if (o.kind !== 'wall' || o.z - this.dist > far) return true; const [x, y] = this.proj(o.lane * .62, o.z - this.dist); this.score += 5; return false; }); // 滿蓄力連障礙都砍碎
      const b = this.boss; if (b && (wide || b.lane === this.lane)) { b.hp -= dmg; b.hit = .15; const f = clamp(power * .7 + k * .5, 0, 1), [x, y] = this.proj(b.x, 8); this.pop(heavy(f, `${dmg}`), x + rand(-50, 50), y - 150, full ? '#ffe45c' : GRADE[grade(f)], 30 + f * 34); S.cut(f, b.x * .5); this.blow(f, 'fist', { dir: this.way, x: b.x * .5, buzz: HAPTICS.cut }); this.score += 3; if (b.hp <= 0) { this.boss = null; this.bossAt = this.t + 26; this.score += 200; this.kills++; this.pop('打倒大妖怪 +200', W / 2, 260, '#ffe45c', 66); this.freeze(.1); this.linger(1, .25); S.end(); this.rumbleAll(180, 1, 400); } }
    }
    hurt(m, dmg) {
      const [x, y] = this.proj(m.lane * .62, m.z - this.dist); m.hp -= dmg; m.hit = .15; const k = this.hitK = clamp((this.pw ?? .5) * .75 + (this.big || 0) * .45 + this.v / 90, 0, 1); S.cut(k, m.lane * .4); this.blow(k, 'fist', { dir: this.way, x: m.lane * .4, buzz: HAPTICS.cut, stop: m.hp > 0 ? .8 : 1.1 });
      if (m.hp > 0) { m.z += 2 + 5 * k; /* 越大力退越遠 */ this.pop(heavy(k, `${dmg}`), x, y - 80, GRADE[grade(k)], 28 + k * 24); return; } this.items = this.items.filter((o) => o !== m); this.combo++; this.kills++; const p = m.p + Math.min(20, this.combo * 2); this.score += p; this.pop(heavy(k, `${dmg}！ +${p}`), x, y - 80, GRADE[grade(k)], 34 + k * 24); S.good();
    }
    spawn() {
      const z = this.next, lanes = [-1, 0, 1].sort(() => Math.random() - .5), r = Math.random(), wall = (l) => this.items.push({ z, lane: l, kind: 'wall', s: pick(['🚧', '🛒', '🗑️']) });
      if (this.boss) { if (r < .6) wall(lanes[0]); this.next += 20; return; }
      if (r < .2) { wall(lanes[0]); if (this.t > 12) wall(lanes[1]); }
      else if (r < .4 && this.t > 6) this.items.push({ z, lane: 0, kind: 'low' }); else if (r < .55 && this.t > 14) this.items.push({ z, lane: 0, kind: 'high' });
      else { const f = FOES[clamp(Math.floor(rand(0, 1.2 + this.t / 30)), 0, 2)]; this.items.push({ z, lane: lanes[0], kind: 'foe', ...f, max: f.hp }); if (this.t > 20 && Math.random() < .5) this.items.push({ z, lane: lanes[1], kind: 'foe', ...FOES[0], max: FOES[0].hp }); }
      if (Math.random() < .5) for (let i = 0; i < 4; i++) this.items.push({ z: z + 5 + i * 2, lane: lanes[2], kind: 'coin', s: '💰' }); this.next += rand(17, 23);
    }
    crash(s) { this.freeze(.08); S.hit(.9, 'wood'); this.haptic(HAPTICS.crash()); this.stun = .9; this.v = 2; this.combo = 0; this.charge = 0; this.score = Math.max(0, this.score - 20); this.shake = 18; this.pop(`${s} −20`, W / 2, 400, '#ff6b6b'); S.bad(); }
    update(dt, input) {
      this.leg = input.leg; this.cad = input.cadence; this.cut += dt; this.stun = Math.max(0, this.stun - dt); this.air = Math.max(0, this.air - dt); this.duck = input.squat ? .15 : Math.max(0, this.duck - dt);
      const want = this.stun ? 2 : clamp(this.cad / 170 * 12, 0, 16), soft = this.duck > 0 || this.air > 0; if (!(soft && want < this.v)) this.v += (want - this.v) * dt * (want > this.v ? 3 : 2); this.top = Math.max(this.top, this.v); // 跳和蹲的時候不掉速
      if (input.guard) { const was = this.charge; this.charge = Math.min(1, this.charge + dt / FULL); this.keep = 1; if (Math.floor(was * 5) < Math.floor(this.charge * 5)) { S.tone(250 + this.charge * 500, .07, { vol: .15 }); this.rumble(150 + this.charge * 150, .2 + this.charge * .5, 50); } } else if ((this.keep -= dt) <= 0) this.charge = Math.max(0, this.charge - dt * 2); // 放開後 1 秒內揮出去都算
      const d = this.v * dt; this.dist += d; this.run = (this.run || 0) + d; if (this.run > 5) { this.run -= 5; this.score += 2; }
      if (!this.leg && input.dodge !== this.lane) { this.lane = input.dodge; S.tone(500, .06, { to: 800, vol: .15 }); } this.x += (this.lane * .62 - this.x) * Math.min(1, dt * 14);
      if (!this.boss && this.t > this.bossAt && this.time > 18) { this.boss = { s: pick(['🐲', '👹', '🦖']), hp: 320, max: 320, lane: 0, x: 0, t: 16, turn: 3, hit: 0 }; this.pop('大妖怪！跑快一點砍更痛', W / 2, 230, '#ff4f6d', 52); S.bad(); this.rumbleAll(70, 1, 400); }
      const b = this.boss; if (b) { b.t -= dt; b.hit -= dt; if ((b.turn -= dt) <= 0) { b.turn = rand(2.2, 3.4); b.lane = pick([-1, 0, 1].filter((l) => l !== b.lane)); } b.x += (b.lane * .62 - b.x) * Math.min(1, dt * 5); if (b.t <= 0) { this.boss = null; this.bossAt = this.t + 20; this.pop('大妖怪跑掉了', W / 2, 260, '#ff9d6b'); } }
      if (this.air <= 0 && !this.stun && this.t - (this.early ?? -9) < .16) this.jump(); if (this.next2 && this.cut >= .25) { this.way = this.way2; this.slash(this.next2); }
      while (this.dist + 90 > this.next) this.spawn();
      this.items = this.items.filter((o) => {
        if (o.hit) o.hit = Math.max(0, o.hit - dt); const z = o.z - this.dist; if (z > 2.9) return true; if (o.seen) return z > 1.4;
        // 寬限：碰到的那一刻差一點點才跳、才閃，.09 秒內補上都算過
        const solid = o.kind === 'low' || o.kind === 'high' || o.kind === 'wall', clear = o.kind === 'high' ? this.duck > 0 : this.air > 0 || o.kind === 'wall' && Math.abs(o.lane * .62 - this.x) > .3; if (solid && !clear) { o.late ??= this.t + .09; if (this.t < o.late && z > 1.5) return true; } o.seen = true;
        if (o.kind === 'low' || o.kind === 'high') { const ok = o.kind === 'low' ? this.air > 0 : this.duck > 0; if (ok) { this.combo++; this.score += 15; this.pop(o.kind === 'low' ? '跳過 +15' : '鑽過 +15', W / 2, 420, '#5cffb0', 40); S.good(); } else this.crash(o.kind === 'low' ? '絆倒了' : '撞到頭'); return true; }
        if (Math.abs(o.lane * .62 - this.x) > .3) return true; if (o.kind === 'coin') { this.score += 5; S.tone(1200, .07, { vol: .2 }); this.rumble(320, .2, 30); return false; } if (o.kind === 'wall' && this.air > 0) { this.score += 5; return true; }
        this.crash(o.kind === 'foe' ? '被打到了' : '撞到了'); return false;
      });
    }
    proj(x, z) { const k = 1 / Math.max(z, .1); return [W / 2 + x * 1250 * k, 270 + 1130 * k, k]; }
    hud(c) {
      const fast = clamp(this.v / 16, 0, 1); if (this.boss) { const b = this.boss; box(c, W / 2 - 254, 92, 508, 30, 12, 'rgba(0,0,0,.6)'); box(c, W / 2 - 250, 96, Math.max(12, 500 * b.hp / b.max), 22, 10, '#ff3c5a'); text(c, `還有 ${Math.ceil(b.t)} 秒`, W / 2, 142, 26); }
      box(c, 40, 640, 300, 30, 15, 'rgba(0,0,0,.55)'); box(c, 43, 643, 20 + 274 * fast, 24, 12, fast > .7 ? '#ff5a3c' : '#7df9ff'); text(c, `攻擊力 ${Math.round(this.atk * (1 + this.charge * 2))}`, 190, 615, 28, '#ffe45c'); text(c, `速度 ${Math.round(this.v * 3.6 / 2)} km/h`, 190, 655, 20);
      if (this.charge > 0) { box(c, W - 340, 640, 300, 30, 15, 'rgba(0,0,0,.55)'); box(c, W - 337, 643, 20 + 274 * this.charge, 24, 12, this.charge >= 1 ? '#ffe45c' : '#c78bff'); text(c, this.charge >= 1 ? '滿！揮出去' : '蓄力中', W - 190, 615, 28, this.charge >= 1 ? '#ffe45c' : '#fff'); }
      text(c, `步頻 ${Math.round(this.cad || 0)}　${Math.round(this.dist)} 公尺　${this.steps} 步`, W - 40, 172, 26, '#7df9ff', 'right');
      if (this.v < 1 && !this.stun) text(c, '原地跑起來！', W / 2, 330, 64, '#ffe45c'); else if (this.t < 7) text(c, this.leg ? '左右跳換跑道、跳過矮欄、蹲過布條，揮手砍怪' : '左右傾換跑道、往上揮＝跳、往下揮＝滑，橫劈砍怪', W / 2, 240, 32); else if (this.t < 14) text(c, '跑越快攻擊越高；按住 ZL／ZR 蓄力再砍', W / 2, 240, 34);
    }
  }
  root.Kit.Run = Run; const G = root.Games, { tower, saber, ...more } = G; for (const k in G) delete G[k];
  Object.assign(G, { tower, saber, run: { swing: true, make: () => new Run(), icon: '🏃', name: '夜市跑酷', move: '跑跳蹲＋砍', how: '原地跑、左右傾換道、往上揮跳、往下揮滑、橫劈；按住扳機蓄力', howLeg: '真的跑、跳、左右跳、蹲，手拿刀砍；跑越快越痛，按住扳機蓄力', keys: '按住 ↑ 跑 · ← → 閃 · W 跳 · S 蹲 · 空白鍵砍 · 按住 Shift 蓄力', par: 800 } }, more);
})(window);
