// 踩踏與樂器：櫻花單車（綁腿踩踏）、樂器房（爵士鼓、吉他、一指琴、沙鈴）
(function (root) {
  'use strict';
  const { Game, text, rand, pick, clamp, W } = root.Kit, S = root.Sound, { HAPTICS } = root.HapticsLib;
  const box = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };

  // ── 櫻花單車：踏頻決定速度，跟在別人後面集氣，扣扳機衝刺 ──
  const RIDERS = ['#3ca0ff', '#ffb52e', '#5cffb0', '#c78bff', '#ff7a3c'];
  class Bike extends Game {
    constructor() { super(80); Object.assign(this, { v: 0, dist: 0, x: 0, lean: 0, curve: 0, goal: 0, ph: 0, rpm: 0, items: [], next: 30, stun: 0, draft: 0, boost: 0, passed: 0, paid: 0, far: 26, rivals: [] }); for (let i = 0; i < 3; i++) this.rival(); }
    rival() { this.far = Math.max(this.far, this.dist + 26); this.rivals.push({ z: this.far, x: pick([-.6, 0, .6]), v: 6.6 + Math.min(4, this.passed * .5) + rand(-.4, .4), color: pick(RIDERS), ph: rand(0, 6), done: false }); this.far += rand(24, 38); }
    slope(z) { return clamp((z - 40) / 40, 0, 1) * (.055 * Math.sin(z / 62) + .03 * Math.sin(z / 27 + 1)); } // 坡度，上坡為正
    event(e) { if (e.type === 'trigger' || e.type === 'attack') this.sprint(); }
    sprint() { if (this.draft < 1) return; this.draft = 0; this.boost = 4; this.shake = 8; this.pop('衝刺！', W / 2, 300, '#ffe45c', 72); this.freeze(.05); S.whoosh(1); S.tone(200, .6, { to: 900, type: 'sawtooth', vol: .3 }); this.rumbleAll(200, 1, 300); }
    update(dt, input) {
      this.rpm += (input.rpm - this.rpm) * Math.min(1, dt * 5); this.stun = Math.max(0, this.stun - dt); this.boost = Math.max(0, this.boost - dt); const up = this.grade = this.slope(this.dist);
      const want = Math.max(0, Math.min(this.rpm, 130) * .135 * (this.boost ? 1.45 : 1) - up * (this.rpm > 5 ? 45 : 90)) * (this.stun ? .35 : 1); this.v += (want - this.v) * dt * (want > this.v ? .9 : .5); if (this.v < .05) this.v = 0;
      this.dist += this.v * dt; const far = Math.floor(this.dist / 2); this.score += far - this.paid; this.paid = far; this.ph += this.rpm / 60 * Math.PI * 2 * dt; if (Math.random() < dt * .4) this.goal = rand(-1, 1); this.curve += (this.goal - this.curve) * dt * .6;
      this.lean += (input.steer - this.lean) * Math.min(1, dt * 10); const grip = Math.min(1, this.v / 5); this.x += (input.steer * 1.7 * grip - this.curve * this.v / 60) * dt; if (Math.abs(this.x) > 1) { this.x = clamp(this.x, -1, 1); this.v *= 1 - dt * .8; }
      let near = false; for (const r of this.rivals) { r.z += r.v * (1 - this.slope(r.z) * 3) * dt; r.ph += r.v * .62 * dt; const z = r.z - this.dist; if (z > 1.4 && z < 8 && Math.abs(r.x - this.x) < .34) near = true; if (z > 0 && z < 1.3 && Math.abs(r.x - this.x) < .3) { this.x += Math.sign(this.x - r.x || 1) * dt * 1.2; this.v = Math.min(this.v, r.v + 1); }
        if (z < -.6 && !r.done) { r.done = true; this.passed++; this.combo++; this.score += 40; this.pop('超車 +40', W / 2, 330, '#5cffb0', 52); S.whoosh(.8, r.x - this.x); S.good(); this.haptic(HAPTICS.graze()); if (this.onPass) this.onPass(r); this.rival(); } }
      this.rivals = this.rivals.filter((r) => r.z > this.dist - 14 || !r.done); if (near && this.v > 3 && this.draft < 1 && !this.boost) { this.draft = Math.min(1, this.draft + dt / 2.6); if (this.draft === 1) { this.pop('氣滿了，扣扳機衝刺！', W / 2, 240, '#7df9ff', 44); S.go(); } } this.near = near;
      while (this.dist + 80 > this.next) { const lane = pick([-.62, 0, .62]); if (Math.random() < .35 && this.next > 60) this.items.push({ z: this.next, x: lane, s: '🚧', bad: true }); else for (let i = 0; i < 4; i++) this.items.push({ z: this.next + i * 2.6, x: lane, s: '⭐' }); this.next += rand(17, 25); }
      this.items = this.items.filter((o) => { const z = o.z - this.dist; if (z > .5) return true; if (Math.abs(o.x - this.x) < (o.bad ? .26 : .32)) { if (this.onHit) this.onHit(o); if (o.bad) { this.combo = 0; this.stun = 1.2; this.shake = 16; this.freeze(.09); this.score = Math.max(0, this.score - 20); this.pop('撞到了 −20', W / 2, 430, '#ff6b6b'); S.hit(.9, 'iron'); S.bad(); this.haptic(HAPTICS.crash()); } else { this.score += 8; this.pop('+8', W / 2 + (o.x - this.x) * 260, 470, '#ffe45c', 34); S.tone(1100, .08, { vol: .2 }); } } return false; });
    }
    hud(c) {
      const k = clamp(this.rpm / 130, 0, 1), g = (this.grade || 0) * 100; box(c, 40, 640, 300, 30, 15, 'rgba(0,0,0,.55)'); box(c, 43, 643, 20 + 274 * k, 24, 12, k > .65 ? '#ff5a3c' : '#5cffb0'); text(c, `踏頻 ${Math.round(this.rpm)}`, 190, 615, 28, '#fff'); text(c, `${Math.round(this.v * 3.6)} km/h`, W - 40, 640, 48, '#ffe45c', 'right'); text(c, `${Math.round(this.dist)} 公尺　超車 ${this.passed}`, W - 40, 690, 24, '#7df9ff', 'right');
      box(c, W / 2 - 160, 650, 320, 24, 12, 'rgba(0,0,0,.55)'); if (this.boost || this.draft) box(c, W / 2 - 157, 653, 18 + 296 * (this.boost ? this.boost / 4 : this.draft), 18, 9, this.boost ? '#ffe45c' : '#7df9ff'); text(c, this.boost ? '衝刺中' : this.draft >= 1 ? '扣扳機衝刺' : this.near ? '跟車集氣中' : '跟在別人後面集氣', W / 2, 630, 24);
      if (Math.abs(g) > 2) text(c, g > 0 ? `上坡 ${g.toFixed(0)}%　用力踩` : `下坡 ${(-g).toFixed(0)}%`, 40, 575, 26, g > 0 ? '#ff9d6b' : '#7df9ff', 'left'); if (this.rpm < 8 && this.v < 1) text(c, '開始踩！', W / 2, 330, 64, '#ffe45c'); else if (this.t < 8) text(c, '踩越快跑越快，手傾斜轉彎，跟在別人後面集氣', W / 2, 200, 32);
    }
    proj(x, z) { const k = 1 / Math.max(z, .1); return [W / 2 + (x - this.x) * 900 * k + this.curve * z * z * .04, 290 + 620 * k, k]; }
  }

  // ── 樂器房 ──
  const CHORD = { C: [130.8, 164.8, 196, 261.6, 329.6], G: [98, 123.5, 146.8, 196, 246.9, 392], Am: [110, 164.8, 220, 261.6, 329.6], F: [87.3, 130.8, 174.6, 220, 261.6, 349.2] }, NOTE = [261.6, 293.7, 329.6, 349.2, 392, 440, 493.9, 523.3], PROG = ['C', 'G', 'Am', 'F'];
  const INST = [
    { id: 'drum', icon: '🥁', name: '爵士鼓', lanes: ['踩鑔', '小鼓', '落地鼓', '銅鈸', '中鼓', '疊音鈸', '大鼓'], color: ['#ffd75c', '#ff4f6d', '#5cffb0', '#ffb13c', '#3ca0ff', '#ff9dd2', '#c78bff'], lat: .03, how: '指左、中、右往下敲，手舉高是上排；大鼓踩腳或扣扳機', keys: '1～6 敲、空白鍵大鼓' },
    { id: 'guitar', icon: '🎸', name: '吉他', lanes: PROG, color: ['#ff4f6d', '#5cffb0', '#3ca0ff', '#ffd75c'], lat: .03, how: '按住方向鍵或 ABXY 選和弦（左 C、上 G、右 Am、下 F），另一手上下刷', keys: '1～4 選和弦、空白鍵刷' },
    { id: 'piano', icon: '🎹', name: '一指琴', lanes: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do'], color: ['#ff4f6d', '#ff9d3c', '#ffd75c', '#5cffb0', '#4fe0ff', '#3c7dff', '#c78bff', '#ff9dd2'], lat: 0, how: '左右指向琴鍵，扣扳機彈', keys: '1～8 彈，或滑鼠指、點左鍵' },
    { id: 'shaker', icon: '🎶', name: '沙鈴', lanes: ['搖'], color: ['#ffd75c'], lat: .07, how: '跟著拍子來回搖', keys: '空白鍵搖' },
  ];
  const TWINKLE = '1155665-4433221-5544332-5544332-1155665-4433221-', ODE = '33455432112332-233455432112321-1', // 一個字一拍，- 是延長
    HARM = 'CCFCFCGCCFCGCFCGCCFCFCGC' + 'CCGGCCCGCCGGCCGC';
  const CH = { left: 0, up: 1, right: 2, down: 3, Y: 0, X: 1, A: 2, B: 3 };
  class Band extends Game {
    constructor() { super(66); this.ins = clamp(root.Who ? root.Who.get('inst', 0) : 0, 0, 3) | 0; this.point = { L: null, R: null }; this.setup(); }
    get I() { return INST[this.ins]; }
    get beat() { return this.I.id === 'piano' ? .62 : .6; }
    setup() {
      this.t0 = this.t + 3.2; this.step = 0; this.notes = []; this.at = Array(8).fill(-9); this.chord = 0; this.judge = [0, 0, 0]; this.score = this.combo = 0; this.strum = -9; this.last = { hand: 1, lane: 0, t: -9 }; const n = this.notes, b = this.beat, put = (beat, lane) => n.push({ at: beat * b, lane });
      if (this.I.id === 'drum') for (let bar = 0; bar < 23; bar++) { const o = bar * 4, lv = Math.min(3, bar >> 2); if (bar % 4 === 3) { [[0, 1], [1, 4], [2, 2], [3, 3]].forEach(([k, l]) => put(o + k, l)); if (lv > 1) put(o + 2.5, 2); put(o, 6); continue; } put(o, 6); put(o + 1, 1); put(o + 3, 1); if (lv < 1) put(o + 2, 6); else { put(o + 2, 6); put(o + 2, lv > 2 ? 5 : 0); put(o, lv > 2 ? 5 : 0); } if (lv > 1 && this.dual) { put(o + 1, lv > 2 ? 5 : 0); put(o + 3, lv > 2 ? 5 : 0); } if (lv > 2) put(o + 2.5, 6); }
      if (this.I.id === 'guitar') for (let bar = 0; bar < 23; bar++) for (const k of [[0], [0, 2], [0, 1, 2], [0, 1, 2, 3], [0, 1, 1.5, 2.5, 3]][Math.min(4, bar >> 2)]) put(bar * 4 + k, bar % 4);
      if (this.I.id === 'piano') [...TWINKLE, ...ODE].forEach((k, i) => { if (k !== '-') put(i, k - 1); });
      if (this.I.id === 'shaker') for (let bar = 0; bar < 23; bar++) for (const k of [[0, 1, 2, 3], [0, 1, 2, 2.5, 3], [0, .5, 1, 2, 2.5, 3], [0, .5, 1, 1.5, 2, 2.5, 3, 3.5]][Math.min(3, bar >> 2)]) put(bar * 4 + k, 0);
      n.sort((p, q) => p.at - q.at); this.count = n.length;
    }
    change(d) { this.ins = (this.ins + d + 4) % 4; if (root.Who) root.Who.set('inst', this.ins); this.time = this.total; this.setup(); this.pop(`${this.I.icon} ${this.I.name}`, W / 2, 300, '#ffe45c', 64); S.tick(); } // 換樂器就從頭來
    laneOf(x, y) { return this.I.id === 'piano' ? clamp(Math.round(x * 3.5 + 3.5), 0, 7) : this.I.id === 'drum' ? (x < -.42 ? 0 : x > .42 ? 2 : 1) + (y > .7 ? 3 : 0) : 0; }
    event(e) {
      const id = this.I.id, p = e.power ?? .6, leg = e.from && e.from.leg;
      if (e.type === 'nav' && e.dir) return this.change(e.dir); if (leg) { if (id === 'drum' && (e.type === 'step' || e.type === 'kick')) this.play(6, .8, e.from); return; }
      if (e.type === 'key') { if (!e.down) return; const n = /^(?:Digit|Numpad)([1-8])$/.exec(e.code); if (e.code === 'KeyB') return this.change(1); if (n && n[1] <= this.I.lanes.length && id !== 'shaker') { if (id === 'guitar') this.chord = n[1] - 1; else this.play(n[1] - 1, .7); } if (e.code === 'Space') { if (id === 'drum') this.play(6, .8); else if (id === 'guitar') this.strumIt(.7); else if (id === 'shaker') this.play(0, .7); } return; }
      if (e.type === 'button' && e.down && id === 'guitar' && e.name in CH) { this.chord = CH[e.name]; return; }
      if (e.type === 'trigger') { if (!e.from) { const l = this.point.R ?? 0; if (id === 'guitar') this.strumIt(.7); else this.play(l, .7); } else if (id === 'drum') this.play(6, .8, e.from); else if (id === 'piano') this.play(this.point[e.from.hand] ?? 0, .7, e.from); return; }
      if (!e.from) return; if (id === 'drum' && e.type === 'hit') this.play(this.laneOf(e.x ?? 0, e.y ?? 0), p, e.from); else if (id === 'guitar' && (e.type === 'hit' || e.type === 'swing' && (e.dir === 'up' || e.dir === 'down'))) this.strumIt(p, e.from, e.dir === 'up'); else if (id === 'shaker' && e.type === 'stroke') this.play(0, p, e.from);
    }
    strumIt(p, from, up) { if (this.t - this.strum < .14) return; this.strum = this.t; this.up = up; this.play(this.chord, p, from); }
    sound(l, v) { const id = this.I.id; if (id === 'drum') S.drum(['hat', 'snare', 'floor', 'crash', 'tom', 'ride', 'kick'][l], v); else if (id === 'guitar') { const c = CHORD[PROG[l]]; (this.up ? [...c].reverse() : c).forEach((f, i) => S.pluck(f, v * .5, i * .012)); } else if (id === 'piano') S.piano(NOTE[l], v); else S.drum('shaker', v); }
    play(lane, power, from) {
      this.sound(lane, .45 + power * .55); this.at[lane] = this.t; this.last = { hand: from && from.hand ? (from.hand === 'L' ? -1 : 1) : lane % 3 === 0 ? -1 : 1, lane, t: this.t, power }; const s = this.t - this.t0 - this.I.lat, win = .19, near = this.notes.filter((q) => Math.abs(q.at - s) < win).sort((a, b) => Math.abs(a.at - s) - Math.abs(b.at - s)), n = near.find((q) => q.lane === lane);
      if (from) from.haptic(lane === 6 ? [[24 + 30 * power, 90, .3 + .7 * power, 150, .1 + .3 * power]] : HAPTICS.knock(.08 + power * .9)); if (!n) { if (near.length && this.ins && this.ins < 3) this.pop(this.ins === 1 ? '和弦不對' : '差一個鍵', W / 2, 250, '#aaa', 34); return; }
      this.notes.splice(this.notes.indexOf(n), 1); const good = Math.abs(n.at - s) < .085; this.combo++; this.judge[good ? 0 : 1]++; this.score += Math.round((good ? 1300 : 700) / this.count) + Math.min(4, Math.floor(this.combo / 10)); this.pop(good ? '完美' : '可以', W / 2, 250, good ? '#ffe45c' : '#fff', 46); if (this.onNote) this.onNote(n, good);
    }
    // 伴奏：你彈的那一種不放，其他的幫你墊
    back(k) {
      const id = this.I.id, h = k >> 1, q = k % 8, on = id === 'piano' ? HARM[k >> 2] === 'G' ? 'G' : HARM[k >> 2] || 'C' : PROG[(k >> 3) % 4], root0 = CHORD[on][0]; if (k % 2 === 0) S.tone(root0 / (root0 > 120 ? 2 : 1), .28, { type: 'triangle', vol: .34 });
      if (id !== 'drum') { if (q === 0 || q === 4) S.drum('kick', .5); if (q === 2 || q === 6) S.drum('snare', .32); if (id !== 'shaker') S.drum('hat', .16); } if (id === 'drum' || id === 'shaker') { if (k % 2 === 0) { const c = CHORD[on]; S.pluck(c[2 + h % 3], .28); } if (q % 3 === 0) S.piano(NOTE[[0, 2, 4, 7][(k * 5 >> 1) % 4]], .16); }
    }
    update(dt, input) {
      if (this.dual && !this.was) { this.was = true; this.setup(); } this.point = { L: null, R: null }; for (const g of input.guns) this.point[g.id ? g.id.hand : 'R'] = this.laneOf(g.aim.x, g.aim.y);
      const s = this.t - this.t0, e = this.beat / 2, end = this.notes.length || s < 5; if (s < 0) { const n = Math.ceil(-s / this.beat); if (n !== this.cd && n <= 4) S.tick(); this.cd = n; } while (this.step * e <= s && end) this.back(this.step++);
      this.notes = this.notes.filter((n) => { if (s - n.at < .24) return true; this.combo = 0; this.judge[2]++; return false; }); if (!this.notes.length && s > 5) this.time = Math.min(this.time, 1.5);
    }
    hud(c) {
      const I = this.I; if (!(this.sg?.age < 2)) text(c, `${I.icon} ${I.name}`, W / 2, 60, 38, '#ffe45c'); /* 開場那兩秒同一個位置在寫場景名 */ text(c, `完美 ${this.judge[0]}　可以 ${this.judge[1]}　漏 ${this.judge[2]}`, W / 2, 105, 26); if (this.t - this.t0 < 5) text(c, this.pads ? I.how : I.keys, W / 2, 160, 28, '#fff'); if (this.t - this.t0 < 2) text(c, '搖桿左右（鍵盤 B）換樂器', W / 2, 200, 24, '#7df9ff'); if (I.id === 'guitar') text(c, `按著 ${PROG[this.chord]}`, 40, 660, 40, I.color[this.chord], 'left');
    }
    tick(dt, input) { this.pads = input.pads; super.tick(dt, input); }
  }

  Object.assign(root.Kit, { Bike, Band, INST }); const G = root.Games, { tower, saber, run, ...more } = G; for (const k in G) delete G[k];
  Object.assign(G, { tower, saber, run,
    bike: { make: () => new Bike(), icon: '🚴', name: '櫻花單車', move: '踩踏', pedal: true, how: '原地踏步當踩踏，手傾斜轉彎，跟車集氣再扣扳機衝刺', howLeg: '坐著踩或騎健身車，手傾斜轉彎，跟車集氣再扣扳機衝刺', keys: '按住 ↑ 踩 · ← → 轉彎 · 空白鍵衝刺', par: 650 },
    band: { make: () => new Band(), icon: '🎸', name: '樂器房', move: '四種樂器', buttons: true, leak: .03, how: '搖桿左右換樂器，跟著音符敲、刷、彈、搖', keys: 'B 換樂器 · 數字鍵 · 空白鍵', par: 800 } }, more);
})(window);
