// 遊戲規則的底座＋飆車、切水果、打地鼠。這裡只有規則：update(dt, input)、event(e)；畫面在 js/3d/，字幕畫布固定 1280×720。
(function (root) {
  'use strict';
  const W = 1280, H = 720, S = root.Sound, HAPTICS = root.HapticsLib.HAPTICS;
  const rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const FONT = '"Microsoft JhengHei UI","PingFang TC",sans-serif';

  function text(c, s, x, y, size, color = '#fff', align = 'center') {
    c.font = `900 ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle';
    c.lineWidth = size / 6; c.lineJoin = 'round'; c.strokeStyle = 'rgba(20,8,40,.85)'; c.strokeText(s, x, y);
    c.fillStyle = color; c.fillText(s, x, y);
  }
  function emoji(c, s, x, y, size, rot = 0) {
    c.save(); c.translate(x, y); c.rotate(rot); c.font = `${size}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(s, 0, 0); c.restore();
  }
  // 力道分三級：輕、中、重。字的大小顏色、聲音、震動、停格、鏡頭都照它走，輕重才分得出來
  const HEAVY = .72, grade = (k) => (k < .34 ? 0 : k < HEAVY ? 1 : 2), GRADE = ['#9fe8ff', '#ffe45c', '#ff7a3c'], heavy = (k, s) => (k >= HEAVY ? '重擊 ' : '') + s;
  class Game {
    constructor(time) { this.time = time; this.total = time; this.t = 0; this.score = 0; this.combo = 0; this.pops = []; this.shake = 0; this.stop = 0; this.easeT = 0; this.vt = 0; this.dials = {}; this.thrust = null; this.haptic = this.hapticAll = () => {}; this.rumble = this.rumbleAll = this.rumbleString = () => {}; }
    // who：這行字在說誰。同一個對象只留最新的一行；不同的往上疊開，一刀砍中三隻也看得清楚
    pop(s, x, y, color = '#ffe45c', size = 44, who = null) {
      if (who) this.pops = this.pops.filter((p) => p.who !== who); const half = (t, z) => [...`${t}`].reduce((n, c) => n + (c > '\u2e80' ? .5 : .28), 0) * z, w = half(s, size);
      for (let i = 0; i < 6; i++) { const p = this.pops.find((q) => q.t < .5 && Math.abs(q.x - x) < half(q.s, q.size) + w && Math.abs(q.y - q.t * 70 - y) < (q.size + size) * .5); if (!p) break; y = p.y - p.t * 70 - (p.size + size) * .52; }
      this.pops.push({ s, x, y, color, size, t: 0, who });
    }
    // 短暫停格：撞到的那一瞬間人和球幾乎定住，火花照跑（vt 是特效的時間），才有重量。跟著音樂走的遊戲不要用（節拍會跑掉）
    freeze(sec) { this.stop = Math.max(this.stop, sec); }
    // 慢動作：關鍵的一擊放慢看清楚，後段慢慢回到正常速度。rate 是放到多慢；遊戲時間一起慢，不會少玩
    linger(sec, rate = .3) { this.easeT = this.easeAll = sec; this.easeTo = rate; }
    // 打中東西的手感都在這：停多久、晃多大、多大聲、震多重全照力道 k（0～1）走，鏡頭往揮的方向 dir（[右, 上]）頂過去
    // b：打中的那把刀或那支手把；buzz：震動曲線；stop：停格倍率，跟著音樂走的遊戲填 0
    blow(k, kind, { dir = [0, 0], x = 0, b, buzz = HAPTICS.punch, stop = 1 } = {}) {
      k = clamp(k, 0, 1); if (stop) this.freeze((.012 + .078 * k * k) * stop); this.shake = Math.max(this.shake, 2 + 15 * k * k); this.thrust = { k, dir }; if (kind) S.hit(k, kind, x);
      const pad = b && (b.pad || b); if (pad && pad.haptic) pad.haptic(buzz(k)); else this.haptic(buzz(k));
    }
    // 力道表：每隻手最近一下的方向和力道。出手先給推估值，揮到最快時補成實際值（sure）。同一個動作會來好幾個事件，合在一起
    swung(hand, dir, k, sure) {
      const d = this.dials[hand]; if (d && d.t < .3 && (!dir || !d.dir || dir[0] * d.dir[0] + dir[1] * d.dir[1] > 0 || Math.abs(k - d.k) < .015)) { d.k = d.sure ? Math.max(d.k, k) : k; d.sure = d.sure || sure; d.dir ||= dir; return; } // 同一下的預估值和確定值先後到，合在一起
      if (!d || d.t > .9 || k > d.k * .5) this.dials[hand] = { dir, k, sure, t: 0, at: 0 }; // 大力揮完手收回來的那一小下，不要蓋掉剛才的力道
    }
    dial(c, hand, d) {
      const e = this.dialX || 66, x = hand === 'L' ? e : W - e, y = 330, R = 38, k = d.at, col = GRADE[grade(d.k)], pop = 1 + (.06 + .3 * d.k * d.k) * Math.exp(-d.t * 9); c.save(); c.globalAlpha = Math.min(1, (1.15 - d.t) * 4); c.translate(x, y); c.scale(pop, pop);
      c.fillStyle = 'rgba(10,6,26,.6)'; c.beginPath(); c.arc(0, 0, R + 9, 0, 7); c.fill(); c.lineCap = 'round'; c.lineWidth = 8; c.strokeStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.arc(0, 0, R, Math.PI * .75, Math.PI * 2.25); c.stroke(); c.strokeStyle = col; c.beginPath(); c.arc(0, 0, R, Math.PI * .75, Math.PI * (.75 + 1.5 * Math.max(.03, k))); c.stroke();
      if (d.dir) { const L = 9 + 17 * k, w = 4 + 5 * k; c.rotate(-Math.atan2(d.dir[1], d.dir[0])); c.fillStyle = col; c.beginPath(); c.moveTo(-L, 0); c.lineTo(L * .25, -w * .55); c.lineTo(L * .1, -w * 1.5); c.lineTo(L, 0); c.lineTo(L * .1, w * 1.5); c.lineTo(L * .25, w * .55); c.closePath(); c.fill(); } else { c.fillStyle = col; c.beginPath(); c.arc(0, 0, 6 + 15 * k, 0, 7); c.fill(); } // 有方向畫箭頭；直直打出去的畫圓點
      c.restore(); c.globalAlpha = Math.min(1, (1.15 - d.t) * 4); text(c, d.k >= HEAVY ? `重 ${Math.round(k * 100)}` : `${Math.round(k * 100)}`, x, y + 60, d.k >= HEAVY ? 30 : 24, col); c.globalAlpha = 1;
    }
    tick(dt, input) {
      for (const h in this.dials) { const d = this.dials[h]; d.at += (d.k - d.at) * (1 - Math.exp(-dt * 26)); if ((d.t += dt) > 1.15) delete this.dials[h]; }
      if (this.stop > 0) { this.stop -= dt; this.vt += dt * .7; dt *= .06; } else { if (this.easeT > 0) { this.easeT -= dt; dt *= this.easeTo + (1 - this.easeTo) * Math.max(0, 1 - this.easeT / this.easeAll * 2.5); } this.vt += dt; }
      this.t += dt; this.time -= dt; this.shake = Math.max(0, this.shake - dt * 40);
      this.update(dt, input);
      this.pops = this.pops.filter((p) => (p.t += dt) < 0.9);
    }
    render(c) {
      c.save(); if (this.shake) { const [x, y] = jolt(this.shake); c.translate(x * 20, y * 20); }
      this.draw(c);
      for (const p of this.pops) { c.globalAlpha = Math.min(1, (0.9 - p.t) * 3); text(c, p.s, p.x, p.y - p.t * 70, p.size, p.color); }
      c.restore(); c.globalAlpha = 1; if (this.bare) return; // 還在選場景：不顯示分數和時間
      for (const h in this.dials) this.dial(c, h, this.dials[h]);
      text(c, `${this.score} 分`, 40, 118, 44, '#ffe45c', 'left');
      text(c, this.label || `${Math.max(0, Math.ceil(this.time))}`, W - 40, 118, this.label ? 36 : 52, this.time < 10 ? '#ff6b6b' : '#fff', 'right');
      if (this.combo > 1) text(c, `連續 ${this.combo}`, 40, 166, 28, '#7df9ff', 'left');
    }
    event() {}
  }

  // 鏡頭震動：s 是震度（0～26 以上）。平方後才放大，小碰撞只是輕輕一頂，重擊才真的晃；用連續的波，不是每格亂跳。回傳 -1～1 的 [左右, 上下, 傾斜]
  const calm = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function jolt(s) { const q = clamp(s / 26, 0, 1.15), k = (q * q * .85 + q * .15) * (calm.matches ? .25 : 1), t = (root.performance ? root.performance.now() : 0) / 1000, n = (a, b) => Math.sin(t * a + b) * .6 + Math.sin(t * a * 1.73 + b * 2.1) * .4; return [n(83, 0) * k, n(97, 1.3) * k, n(61, 2.6) * k]; }

  // 目前穿的造型，由主程式更新
  let cur = { main: '#ff4f6d', sub: '#3cc8b4', trail: '#7df9ff' }; const look = () => cur;
  root.Kit = { jolt, grade, GRADE, HEAVY, heavy, look, setLook: (l) => { cur = l; }, Game, text, emoji, rand, pick, clamp, W, H, DIR: { left: Math.PI, right: 0, up: -Math.PI / 2, down: Math.PI / 2 } };

  // 傾斜：外送飆車。抓地力、路線、對手的規則在 ride.js
  const RR = root.RideRules;
  class Ride extends Game {
    constructor() {
      super(60); const q = this.saved = { best: 0, lost: 0, seed: 1, ...(root.Who ? root.Who.get('rival', {}) : {}) }; this.road = new RR.Road(q.seed); this.rival = new RR.Rival(RR.goalFor(q.best, q.lost), 60, !q.best);
      Object.assign(this, { near: 0, x: 0, dist: 0, speed: 14, curve: 0, sight: 0, items: [], lean: 0, stun: 0, tuck: 0, strain: 0, chain: 0, chainT: -9, slid: -9, bite: 0 });
    }
    // 擦身、超車：4.5 秒內接下一個，倍率加一，最高三倍
    link() { this.chain = this.t - this.chainT < 4.5 ? Math.min(3, this.chain + 1) : 1; this.chainT = this.t; return this.chain; }
    fall(why) { this.combo = 0; this.chain = 0; this.stun = 1; this.speed = 6; this.shake = 18; this.freeze(.09); this.score = Math.max(0, this.score - 20); this.pop(why, W / 2, 430, '#ff6b6b'); S.hit(1, 'iron'); S.bad(); this.haptic(HAPTICS.crash()); }
    update(dt, input) {
      this.stun = Math.max(0, this.stun - dt); const down = !!input.boost && !this.stun; this.tuck += ((down ? 1 : 0) - this.tuck) * (1 - Math.exp(-dt * (down ? 4.5 : 7))); if (down && !this.wasDown) { S.whoosh(.5, 0); this.haptic([[25, 80, .35, 300, .2]]); } this.wasDown = down;
      this.speed += ((this.stun ? 9 : RR.top(this.t, this.tuck)) - this.speed) * dt * (this.speed > RR.top(this.t, this.tuck) ? 1.9 : 1.2);
      this.dist += this.speed * dt; this.curve = this.road.at(this.dist); this.sight = this.road.at(this.dist + 13);
      this.lean += (input.steer - this.lean) * Math.min(1, dt * 20); const out = RR.carry(this.curve, this.speed, this.tuck);
      this.x += (input.steer * RR.turn(this.tuck) - out) * dt; this.strain = this.stun ? 0 : RR.strain(this.road, this.dist, this.speed, this.tuck);
      if (Math.abs(this.x) > 1.05) {
        const wide = this.x * this.curve < 0; this.x = clamp(this.x, -1.05, 1.05);
        if (wide && this.tuck > .55 && this.strain > .6 && !this.stun) { this.x *= .8; this.fall('過彎太快 −20'); this.slid = this.t; if (this.onHit) this.onHit({ x: this.x, z: this.dist, s: '🚧', bad: true, slide: true }); }
        else { this.speed *= 1 - dt * 1.5; this.shake = Math.max(this.shake, 4); if (!this.edge || this.t - this.edge > .25) { this.edge = this.t; this.haptic([[20, 70, .45, 260, .5], [20, 60, .2, 200, .15], [20, 75, .4, 280, .45], [20, 60, .1, 200, .1]]); S.noise(.08, 500, .3); } }
      }
      { // 引擎低鳴；快打滑時輪胎一咬一放，越危險咬得越密。震動、聲音、鏡頭都看同一個 strain
        const k = this.strain, v = clamp((this.speed - 8) / 24, 0, 1.3), g = clamp(Math.abs(input.steer) - .35, 0, .65) / .65 * v; this.bite += dt * (5 + 9 * k); const on = this.bite % 1 < .5 ? 1 : 0;
        if (this.hum) this.hum(48 + v * 60, .035 + v * .05 + g * .12 + k * on * .42, 190 + g * 160 + k * 120, g * .16 + k * on * .3); S.hum('ride', 62 + v * 90 + g * 14, .05 + v * .05); this.grip = Math.max(g, k);
        if (k > .25 && this.bite - (this.bitten || 0) >= 1) { this.bitten = Math.floor(this.bite); S.noise(.05, 900 + k * 900, .06 + k * .2); } if (k > .5) this.shake = Math.max(this.shake, (k - .4) * 7); }
      this.items.push(...this.road.items(this.dist + 90));
      const R = this.rival, ev = R.step(dt, this.t, { z: this.dist, x: this.x }, this.road, this.items);
      if (ev === 'past') { const k = this.link(), p = 60 * k; this.score += p; this.pop(`超過阿豪 +${p}`, W / 2, 330, '#5cffb0', 52); S.good(); this.haptic(HAPTICS.graze()); if (this.onPast) this.onPast(); } else if (ev === 'lost' && !this.stun) this.pop('阿豪追過去了', W / 2, 330, '#ffb13c', 38);
      if (Math.abs(R.z - this.dist) < 1.7 && Math.abs(R.x - this.x) < .3 && !this.stun) { const q = Math.sign(this.x - R.x) || 1; this.x += q * dt * 2.4; R.x -= q * dt * 1.2; if (this.t - (this.rub || -9) > .4) { this.rub = this.t; this.shake = Math.max(this.shake, 6); S.hit(.4, 'iron', q * -.4); this.haptic([[25, 80, .6, 260, .4], [30, 70, .2, 200, .1]]); } }
      this.items = this.items.filter((o) => {
        const z = o.z - this.dist; if (z > 1.5) return true;
        if (Math.abs(o.x - this.x) < (o.bad ? .3 : .38)) { if (this.onHit) this.onHit(o);
          if (o.bad) this.fall('撞到了 −20');
          else { this.combo++; const p = 10 + Math.min(10, this.combo); this.score += p; this.pop(`+${p}`, W / 2 + (o.x - this.x) * 300, 470); S.good(); this.haptic(HAPTICS.pick()); }
        } else if (!o.bad) this.combo = 0; else if (Math.abs(o.x - this.x) < .46) { this.near++; const k = this.link(), p = 8 * k; this.score += p; this.pop(k > 1 ? `擦身 ×${k} +${p}` : '擦身 +8', W / 2 + (o.x - this.x) * 300, 440, '#7df9ff', 34 + k * 5); this.haptic(HAPTICS.graze()); S.whoosh(.8, o.x - this.x); if (this.onNear) this.onNear(o); } // 閃得越貼越賺：給細膩操作的獎勵
        return false;
      });
      if (this.time <= 0 && !this.over) this.settle();
    }
    // 時間到：比誰騎得遠。贏了換一條路線，輸了同一條再來
    settle() {
      this.over = true; const q = this.saved, gap = Math.round(this.dist - this.rival.z), win = gap > 0; if (win) { this.score += 150; q.seed++; q.lost = 0; } else q.lost++; q.best = Math.max(q.best, Math.round(this.dist)); if (root.Who) root.Who.set('rival', q);
      this.note = win ? `贏阿豪 ${gap} 公尺，下次換新路線` : `輸阿豪 ${-gap} 公尺，同一條路再來`;
    }
    // 對手差距與操作提示
    hud(c) {
      const gap = Math.round(this.rival.z - this.dist); text(c, gap > 0 ? `阿豪在前方 ${gap} 公尺` : `領先阿豪 ${-gap} 公尺`, W - 40, 632, 26, gap > 0 ? '#ffb13c' : '#5cffb0', 'right'); if (this.chain > 1 && this.t - this.chainT < 4.5) text(c, `倍率 ×${this.chain}`, 40, 206, 28, '#7df9ff', 'left');
      if (this.t < 5) text(c, '左右傾斜轉彎，撿外送、閃路障！', W / 2, 190, 36, '#ffe45c'); else if (this.t < 10) text(c, '直線按住扳機（橫握用 SL／SR）衝刺，進彎前放開', W / 2, 190, 36, '#ffe45c'); else if (this.t - this.slid < 3 && this.t - this.slid > .7) text(c, '手把開始抖，就先放開衝刺', W / 2, 190, 36, '#ffe45c');
    }
    proj(x, z) { const k = 1 / Math.max(z, .1), y = 280 + 1100 * k; return [W / 2 + (x - this.x) * 1000 * k * 1.25 + this.curve * z * z * .045 * Math.min(1, z / 10), y, k]; }
  }


  // 指著哪裡：手把停住或慢慢移時才更新，揮下去、丟出去的那段不算，才不會被動作帶歪。x、y 是度，右、上為正
  const steady = (input, to) => { for (const h of input.hands || []) if (!h.pad || h.pad.motion.speed < 90) to[h.hand] = { x: Math.atan2(h.d.x, h.d.z) * 180 / Math.PI, y: Math.asin(clamp(h.d.y, -1, 1)) * 180 / Math.PI }; return to; };

  // 打：打地鼠。近、遠各三個洞：左右指選哪一行，手把抬高＝遠的那排。遠的分數高、縮得快；兩支手把就有兩把槌子
  class Mole extends Game {
    constructor() { super(60); this.holes = [0, 1].flatMap((row) => [-1, 0, 1].map((lane) => ({ lane, row, up: 0, state: 'down', clock: 0 }))); this.wait = .4; this.at = {}; this.sel = { R: 1 }; this.hammers = {}; }
    aimed(h, a) { // 目前選的洞多給一點空間，才不會在邊界跳來跳去
      const o = this.holes[this.sel[h] ?? 1], cut = (v, m, on) => v > m - (on ? 3 : 0), lane = cut(a.x, 11, o.lane === 1) ? 1 : cut(-a.x, 11, o.lane === -1) ? -1 : 0, row = a.y > -6 - (o.row ? 3 : -3) ? 1 : 0; return row * 3 + lane + 1;
    }
    update(dt, input) {
      steady(input, this.at); const live = (input.hands || []).map((h) => h.hand); for (const h of live) this.sel[h] = this.aimed(h, this.at[h] || { x: 0, y: -20 }); for (const h in this.sel) if (live.length && !live.includes(h)) delete this.sel[h];
      const hard = this.t / 60;
      if ((this.wait -= dt) <= 0) {
        const free = this.holes.filter((h) => h.state === 'down'), n = this.t > 15 && Math.random() < .25 + hard * .3 ? 2 : 1;
        for (let i = 0; i < n && free.length; i++) { const h = free.splice(Math.floor(Math.random() * free.length), 1)[0], r = Math.random(); h.kind = r < .17 && this.t > 8 ? 'cat' : r > .9 ? 'gold' : 'mole'; h.state = 'up'; h.clock = (h.kind === 'gold' ? 1.15 : 1.7) - hard * .55 - h.row * .1; }
        this.wait = rand(.8, 1.15) - hard * .45;
      }
      for (const h of this.holes) {
        h.clock -= dt; h.up = clamp(h.up + (h.state === 'up' ? 7 : -7) * dt, 0, 1);
        if (h.state === 'up' && h.clock <= 0) { h.state = 'down'; if (h.kind !== 'cat') this.combo = 0; }
        if (h.state === 'hit' && h.clock <= 0) h.state = 'down';
      }
      for (const k in this.hammers) if ((this.hammers[k].t += dt) > .2) delete this.hammers[k];
    }
    event(e) {
      if (e.type !== 'hit' && !(e.type === 'trigger' && !e.from)) return; const hand = e.from && e.from.hand || 'R', i = !e.from && e.lane != null ? e.lane + 1 : this.sel[hand] ?? 1, h = this.holes[i], power = e.power ?? .5, buzz = (s) => (e.from && e.from.haptic ? e.from.haptic(s) : this.haptic(s)), good = h.state === 'up' && h.up >= .25 && h.kind !== 'cat';
      this.hammers[hand] = { i, t: 0, k: power }; this.blow(good ? .12 + power * .88 : power * .7, 'wood', { dir: [0, -1], x: h.lane * .5, b: e.from, buzz: good ? HAPTICS.punch : HAPTICS.knock, stop: good ? 1 : 0 }); h.k = power; this.onHit(h, power, h.state === 'up' && h.up >= .25);
      if (h.state !== 'up' || h.up < .25) { this.combo = 0; this.score = Math.max(0, this.score - 8); buzz(HAPTICS.dull()); return; }
      h.state = 'hit'; h.clock = .3; const at = [W / 2 + h.lane * 300, h.row ? 250 : 350];
      if (h.kind === 'cat') { this.score = Math.max(0, this.score - 50); this.combo = 0; this.pop('別打貓！−50', ...at, '#ff6b6b', 48); S.bad(); buzz(HAPTICS.crash()); return; }
      this.combo++; const p = (h.kind === 'gold' ? 60 : 20) + h.row * 10 + Math.min(20, this.combo) + Math.round(power * power * 20); this.score += p; this.pop(heavy(power, `+${p}`), ...at, GRADE[grade(power)], 42 + power * 26); S.good();
    }
    onHit() {}
  }

  Object.assign(root.Kit, { Ride, Mole, steady });
  root.Games = {
    ride: { make: () => new Ride(), icon: '🛵', name: '外送飆車', move: '傾斜', sideways: true, how: '橫握手把當方向盤，左右轉閃障礙、吃宵夜；按住 SL／SR 伏低衝刺，手把一抖就放開', howUp: '直握，像轉門把一樣左右轉；按住扳機伏低衝刺，手把一抖就放開', keys: '← → 轉向，按住 Shift 衝刺' },
    slice: { swing: true, make: () => new root.Kit.Slice(), icon: '🍉', name: '切水果', move: '真刀路', leak: .04, how: '手把就是刀：看水果排成哪條線，一刀穿過去，越多顆分數越高；避開旁邊的炸彈', keys: '移動滑鼠揮刀' },
    mole: { swing: true, make: () => new Mole(), icon: '🔨', name: '打地鼠', move: '指＋敲', leak: .04, how: '左右指選哪一行、手把抬高選遠的那排，再往下敲；兩支手把就有兩把槌子，別打到貓', keys: '滑鼠指、左鍵敲' },
  };
})(window);
