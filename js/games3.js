// 第三批攤位的規則：太鼓、拳擊、投籃機
(function (root) {
  'use strict';
  const { Game, text, emoji, rand, pick, clamp, W, DIR, steady, grade, GRADE, heavy } = root.Kit, S = root.Sound, HAPTICS = root.HapticsLib.HAPTICS;
  const box = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const bar = (c, x, y, w, h, k, f) => { box(c, x, y, w, h, h / 2, 'rgba(0,0,0,.55)'); if (k > 0) box(c, x + 3, y + 3, Math.max(h - 6, (w - 6) * clamp(k, 0, 1)), h - 6, h / 2 - 3, f); };
  const arrow = (c, x, y, dir, s, f) => { c.save(); c.translate(x, y); c.rotate(DIR[dir]); c.scale(s, s); c.fillStyle = f; c.strokeStyle = '#1a0f3a'; c.lineWidth = 8; c.beginPath(); c.moveTo(-60, -14); c.lineTo(18, -14); c.lineTo(18, -40); c.lineTo(70, 0); c.lineTo(18, 40); c.lineTo(18, 14); c.lineTo(-60, 14); c.closePath(); c.stroke(); c.fill(); c.restore(); };



  // ── 太鼓：音樂即時合成，左右手對應紅藍 ──
  const SCALE = [262, 294, 330, 392, 440, 523, 587, 659];
  class Drum extends Game {
    constructor() {
      super(62); this.bpm = 116; this.eighth = 30 / this.bpm; this.notes = []; this.step = 0; this.judge = [0, 0, 0]; this.tune = Array.from({ length: 32 }, (_, i) => (i % 2 && Math.random() < .5 ? 0 : pick(SCALE)));
      const bars = [[1, 0, 0, 0, 1, 0, 0, 0], [1, 0, 1, 0, 1, 0, 0, 0], [1, 0, 1, 0, 1, 0, 1, 0], [1, 0, 1, 1, 1, 0, 0, 0], [1, 1, 1, 0, 1, 0, 1, 0]]; let side = -1;
      for (let i = 8, n = 0; i * this.eighth < 58; i += 8, n++) bars[clamp(Math.floor(n / 5 + rand(0, 1.5)), 0, 4)].forEach((v, j) => { if (!v) return; side = Math.random() < .65 ? -side : side; this.notes.push({ at: (i + j) * this.eighth, side }); });
      this.total = this.notes.length; this.hitAt = [-9, -9];
    }
    event(e) {
      if (e.type !== 'hit') return; const side = !e.from ? (e.lane || 0) : this.dual ? (e.from.hand === 'L' ? -1 : 1) : 0; const pw = this.pw = e.power ?? .5; S.hit(.15 + pw * .85, 'skin', side * .35); if (side <= 0) this.hitAt[0] = this.t; if (side >= 0) this.hitAt[1] = this.t;
      const t = this.t - .03, n = this.notes.find((q) => Math.abs(q.at - t) < .17 && (!side || q.side === side)); if (!n) return; // 敲擊偵測比鼓點慢一點點，補 30 毫秒
      this.notes.splice(this.notes.indexOf(n), 1); const good = Math.abs(n.at - t) < .075; this.combo++; this.judge[good ? 0 : 1]++; this.score += (good ? 12 : 6) + Math.min(8, Math.floor(this.combo / 5));
      this.pop(good ? '良！' : '可', 300, 260, good ? '#ffe45c' : '#fff', 56); const buzz = e.from && e.from.haptic ? (s) => e.from.haptic(s) : this.haptic; buzz(HAPTICS.knock((good ? .35 : .1) + pw * .65));
    }
    update() {
      while (this.step * this.eighth <= this.t) { const s = this.step++, f = this.tune[s % 32]; if (s % 4 === 0) S.tone(110, .12, { to: 45, type: 'sine', vol: .8 }); if (s % 4 === 2) S.noise(.05, 5000, .25); if (f && s > 7) S.tone(f, .16, { type: 'triangle', vol: .3 }); if (s % 8 === 0) S.tone([131, 98, 110, 87][(s >> 3) % 4], .5, { type: 'sawtooth', vol: .12 }); }
      this.notes = this.notes.filter((n) => { if (this.t - n.at < .2) return true; this.combo = 0; this.judge[2]++; this.pop('不可', 300, 260, '#888', 36); return false; });
    }
  }

  // ── 拳擊：左右直拳、連打、閃避、格擋 ──
  class Boxing extends Game {
    // 對手先護頭，手放下（e.open）才打得到；打空、打錯手會扣分並鎖拳
    constructor() { super(60); this.wait = .6; this.e = null; this.fist = [9, 9]; this.stagger = 0; this.lock = 0; this.calmAt = -9; }
    get closed() { const e = this.e; return !!e && e.k === 'jab' && e.t < e.open; }
    whiff(s) { this.lock = .8; this.combo = 0; this.score = Math.max(0, this.score - 25); this.shake = 6; this.pop(`${s} −25`, W / 2, 560, '#ff9d6b', 40); S.clang(); this.haptic(HAPTICS.dull()); }
    side(ev) { return !ev.from ? (ev.lane || 0) : this.dual ? (ev.from.hand === 'L' ? -1 : 1) : 0; }
    event(ev) {
      if (ev.type !== 'punch' && !(ev.type === 'hit' && !ev.from)) return; if (this.lock) return; const s = this.side(ev), e = this.e; if (s <= 0) this.fist[0] = 0; if (s >= 0) this.fist[1] = 0; const pw = ev.power ?? .5; this.pw = pw; S.whoosh(pw, s * .3);
      if (e && e.t < .2 || this.t < this.calmAt) return; if (!e || e.k === 'hook' || e.k === 'heavy') return this.whiff('打空了'); if (this.closed) return this.whiff('打到手套');
      const hit = (p, m) => { this.combo++; p += Math.min(15, this.combo); this.score += p; this.stagger = .2; const k = this.hitK = Math.min(1, .08 + pw * .84 + this.combo * .008), fast = e.k === 'rush', w = s || e.side || 0; this.pop(heavy(pw, `${m}+${p}`), W / 2 + rand(-90, 90), 250, GRADE[grade(pw)], 34 + pw * 30); this.blow(k, 'fist', { dir: [-w * .8, e.low ? -.3 : .35], x: w * .3, b: ev.from, buzz: HAPTICS.punch, stop: fast ? .35 : 1.1 }); };
      if (e.k === 'jab') { if (s && s !== e.side) return this.whiff('換另一隻手'); if (ev.pitch != null && !!e.low !== ev.pitch < -14) return this.whiff(e.low ? '他護著頭，往下打身體' : '打高一點，打頭'); hit(12 + Math.round(pw * 24), ''); this.done(); } else if (e.k === 'rush') hit(6 + Math.round(pw * 6), '');
    }
    done() { if (this.e.k === 'rush') this.calmAt = this.t + .25; this.e = null; // 連打剛結束收不住手，不罰
      this.wait = Math.max(.25, .55 - this.t * .005); }
    update(dt, input) {
      this.fist = this.fist.map((v) => v + dt); this.lock = Math.max(0, this.lock - dt); this.stagger -= dt; const g = input.guard; if (g && !this.g) this.gAt = this.t; this.g = g; this.dodge = input.dodge;
      if (!this.e) { if ((this.wait -= dt) <= 0) { const k = pick(this.t < 8 ? ['jab'] : ['jab', 'jab', 'jab', 'rush', 'hook', 'hook', 'heavy']); this.e = { k, t: 0, side: pick([-1, 1]), life: { jab: 1.6, rush: 2.6, hook: 1.4, heavy: 1.4 }[k] * (1 - this.t * .004), open: 0, low: false }; if (k === 'jab') { this.e.low = this.t > 10 && Math.random() < .4; this.e.open = rand(.25, 1); this.e.life += this.e.open; } } return; }
      const e = this.e; if ((e.t += dt) < e.life) return; const bad = () => { this.combo = 0; this.score = Math.max(0, this.score - 15); this.shake = 22; this.freeze(.09); this.pop('被打中 −15', W / 2, 470, '#ff6b6b'); S.hit(1, 'fist', -e.side * .3); S.bad(); this.rumbleAll(70, 1, 260); };
      const ok = (p, m) => { this.combo++; this.score += p; this.pop(`${m} +${p}`, W / 2, 470, '#7df9ff'); S.good(); };
      if (e.k === 'jab') { this.combo = 0; this.pop('慢了', W / 2, 470, '#aaa', 34); } else if (e.k === 'hook') { if (this.dodge === e.side) { ok(30, '閃過'); this.linger(.4, .3); S.whoosh(1, -e.side * .6); this.haptic(HAPTICS.graze()); } else bad(); } else if (e.k === 'heavy') { if (g) { const just = this.t - this.gAt < .45; ok(just ? 45 : 25, '擋住'); this.freeze(just ? .1 : .05); S.clang(); this.haptic(HAPTICS.clang(just ? 1 : .5)); } else bad(); } this.done();
    }
    hud(c, x, y, lowY = y + 170) { if (this.e && this.e.low && !this.closed) y = lowY;
      const e = this.e, k = e ? clamp((e.t - e.open) / (e.life - e.open), 0, 1) : 0; if (this.closed) { emoji(c, '🛡️', x, y, 130); text(c, '等他放下手', W / 2, 190, 44, '#c9d2e8'); } else if (e && e.k === 'jab') { const tx = x + e.side * 70; c.strokeStyle = e.side < 0 ? '#ff4f6d' : '#3ca0ff'; c.lineWidth = 10; c.beginPath(); c.arc(tx, y, 62 + (1 - k) * 50, 0, 7); c.stroke(); text(c, e.side < 0 ? '左' : '右', tx, y + 2, 64); if (e.low) text(c, '↓ 往下打身體', W / 2, 190, 44, '#ff9d3c'); }
      if (e && e.k === 'rush') text(c, '連打！連打！', W / 2, 190, 74, '#ffe45c'); if (e && e.k === 'heavy') text(c, '按住扳機防禦！', W / 2, 650, 52, '#ffb13c'); if (e && e.k === 'hook') { arrow(c, W / 2 + e.side * 420, 420, e.side > 0 ? 'right' : 'left', 1.7, '#5cffb0'); text(c, e.side > 0 ? '往右傾閃開！' : '往左傾閃開！', W / 2, 650, 52, '#5cffb0'); }
      if (this.lock) text(c, '收拳中…', W / 2, 610, 34, '#ff9d6b'); else if (this.t < 6 && !this.closed) text(c, this.dual ? '露出空檔再打，左右要對！' : '露出空檔再往前出拳！', W / 2, 150, 36, '#ffe45c');
    }
  }

  // ── 投籃機：指著籃框定左右，力道定遠近。稍微太大力會擦板進，太偏就打鐵 ──
  class Hoops extends Game {
    constructor() { super(60); this.balls = []; this.cool = 0; this.at = {}; this.aim = 0; this.place(); this.last = null; }
    place() { const hard = this.t / 60; this.goal = rand(.25, .8); this.side = this.t < 6 ? 0 : rand(-15, 15); this.width = .17 - hard * .05; this.left = 3; }
    get gx() { return this.side + (this.t > 25 ? Math.sin(this.t * 1.3) * 7 : 0); } // 籃框在幾度的方向，右為正
    event(e) {
      if (e.type !== 'throw' || this.cool > 0) return; const a = this.at[e.from && e.from.hand || 'R']; this.cool = .55; this.last = e.power; if (a) this.aim = a.x;
      this.balls.push({ p: e.power, t: 0, a: this.aim, d: e.power - this.goal, D: this.goal, s: Math.sign(rand(-1, 1)) }); S.whoosh(e.power, this.aim / 40); this.haptic(HAPTICS.knock(e.power * .8));
    }
    update(dt, input) {
      steady(input, this.at); const h = (input.hands || [])[0]; if (h && this.cool <= .2) { const a = this.at[h.hand]; if (a) this.aim = a.x; } this.cool -= dt;
      for (const b of this.balls) { const old = b.t; b.t += dt / .85; if (old < 1 && b.t >= 1) {
        const q = b.q = b.a - this.gx, line = Math.abs(q) < 4.6, bank = b.d >= this.width && b.d < this.width + .13 && Math.abs(q) < 3; b.in = line && Math.abs(b.d) < this.width || bank; b.bank = bank;
        if (b.in) { this.combo++; const sw = !bank && Math.abs(b.d) < this.width * .35 && Math.abs(q) < 2.2, p = (sw ? 35 : bank ? 16 : 20) + Math.min(20, this.combo * 2); this.score += p; b.sw = sw; this.pop(`${sw ? '空心！' : bank ? '擦板進！' : '進！'}+${p}`, W / 2, 210); if (bank) S.hit(.6, 'wood'); else if (!sw) S.hit(.35, 'iron'); S.hit(.7, 'net'); S.good(); this.freeze(sw ? .05 : .03); this.haptic(HAPTICS.knock(sw ? 1 : .6)); if (--this.left <= 0) { this.place(); this.pop('籃框換位置！', W / 2, 430, '#7df9ff', 36); } }
        else { this.combo = 0; if (line) this.freeze(.03); S.hit(line ? .8 : .4, line ? 'iron' : 'wood', clamp(q * .06, -.7, .7)); this.haptic(HAPTICS.dull()); this.pop(!line ? (q > 0 ? '偏右了' : '偏左了') : b.d > 0 ? '太大力' : '太小力', W / 2, 210, '#ff9d6b', 38); } } }
      this.balls = this.balls.filter((b) => b.t < 1.7);
    }
    tip(c) { if (this.t < 8) text(c, '先指著籃框，再往前拋', W / 2, 660, 38); }
  }

  Object.assign(root.Kit, { Drum, Boxing, Hoops, box, bar, arrow });
  Object.assign(root.Games, {
    drum: { make: () => new Drum(), icon: '🥁', name: '夜市太鼓', move: '雙手', how: '跟著音樂往下敲；兩支手把時紅色左手、藍色右手', keys: '1 敲左 · 3 敲右', par: 800 },
    box: { swing: true, make: () => new Boxing(), icon: '🥊', name: '拳擊', move: '雙手', how: '等對手放下手再往前出拳，打空會扣分；空檔在身體就把手把往下傾再打；傾斜閃勾拳、按扳機擋重拳', keys: '1 左拳 · 3 右拳 · ← → 閃 · Shift 擋', par: 700 },
    hoops: { make: () => new Hoops(), icon: '🏀', name: '投籃機', move: '拋', leak: .04, how: '先指著籃框，再往前拋；左右看你指哪、遠近看力道', keys: '滑鼠指方向，按住空白鍵集氣、放開投籃', par: 500 },
  });
  const rest = { ...root.Games }; for (const k in rest) delete root.Games[k];
  Object.assign(root.Games, { tower: { swing: true, make: (ctx) => new root.Kit.Tower(ctx), tower: true, icon: '🏯', name: '百鬼塔', move: '練功主線', leak: .04, how: '三面有盾、一面空，刀要從空的那側砍進去；他出刀就把刀橫著或豎著架開，傾斜閃避；集滿氣二選一：按住扳機揮砍放必殺，或按 A／→ 喝珍奶回血。途中會停下來選加持', keys: '滑鼠揮刀 · 方向鍵砍 · 按住 ← → 閃 · Shift 格擋／必殺 · H 回血 · 1 2 3 選加持', par: 300 } }, rest);
  const PAR = { ride: 850, slice: 1800, mole: 2100, tennis: 450, bowl: 550, samurai: 1000 }; for (const k in PAR) root.Games[k].par = PAR[k];
})(window);
