// 第二批攤位：網球、保齡球的規則
(function (root) {
  'use strict';
  const { Game, text, rand, pick, clamp, W, grade, GRADE, heavy } = root.Kit, S = root.Sound, HAPTICS = root.HapticsLib.HAPTICS;
  const lerp = (a, b, k) => a + (b - a) * k;

  // ── 網球：自動跑位。揮的時機決定左右，揮的角度決定球路：高球往下壓＝殺球、低球要由下往上撈、往上揮＝挑高慢球。越大力越快也越容易出界 ──
  const HIGH = .78, LOW = .14, MID = .38;
  const wide = (p) => 1 / (1 - .45 * clamp((p - .5) * 2, 0, 1)); // 力道把落點往外推幾倍：半力以下不變，全力約 1.8 倍
  class Tennis extends Game {
    constructor() { super(75); this.px = 0; this.ox = 0; this.state = 'serve'; this.k = 0; this.wait = 1; this.sx = 0; this.tx = 0; this.T = 1.5; this.swingT = 1; this.rally = 0; this.aimX = 0; this.bh = MID; this.shot = ''; }
    shoot(state, from, to, T) { this.state = state; this.sx = from; this.tx = to; this.T = T; this.k = 0; if (state === 'in') { this.shot = ''; this.bh = this.t < 8 ? MID : pick([LOW, MID, MID, HIGH]); } }
    serve() { this.rally = 0; this.shoot('in', this.ox, rand(-.7, .7), 1.6); S.hit(.35, 'ball', this.ox * .6); }
    lose(why) { this.pop(why, W / 2, 400, '#ff9d6b'); S.bad(); this.combo = 0; this.state = 'serve'; this.wait = 1.2; }
    update(dt) {
      this.swingT += dt; const hard = this.t / 75;
      if (this.state === 'serve') { this.ox += -this.ox * dt * 3; if ((this.wait -= dt) <= 0) this.serve(); return; }
      this.k += dt / this.T;
      if (this.state === 'in') { this.px += clamp(this.tx - this.px, -dt * 1.8, dt * 1.8); this.ox += -this.ox * dt * .4; if ((this.k - 1) * this.T > .26) this.lose('沒打到'); }
      else {
        const v = (.55 + hard * .5) * dt; this.ox += clamp(this.tx - this.ox, -v, v); this.px += -this.px * dt;
        if (this.k >= 1) {
          if (Math.abs(this.tx) > 1) { this.score = Math.max(0, this.score - 10); this.lose('出界 −10'); return; }
          if (Math.abs(this.ox - this.tx) < (this.shot === 'smash' ? .13 : .3)) { this.rally++; this.shoot('in', this.tx, rand(-.85, .85), Math.max(.85, 1.45 - hard * .35 - this.rally * .03)); S.hit(.4, 'ball', this.ox * .6); }
          else { const p = 30 + Math.round(Math.abs(this.tx) * 50); this.score += p; this.pop(`${Math.abs(this.tx) > .7 ? '壓線' : ''}得分！+${p}`, W / 2, 260, '#ffe45c', 60); S.end(); this.haptic(HAPTICS.pick()); this.linger(.45, .3); this.state = 'serve'; this.wait = 1.2; }
        }
      }
    }
    event(e) {
      // 揮完才知道整下的力道：球還在飛，修正球速和落點
      if (e.type === 'force') { if (e.back || !this.fresh) return; this.fresh = false; if (this.state === 'out' && this.swingT < .35 && Math.abs(e.power - this.pw) > .04) { this.fly(e.power); if (e.power > this.pk + .15) this.haptic(HAPTICS.knock(e.power)); } return; }
      if (e.type !== 'swing' || e.back || this.swingT < .3) return; this.fresh = true;
      this.swingT = 0; this.way = e.x != null ? [e.x, e.y] : { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }[e.dir]; this.swingK = e.power; S.whoosh(e.power, this.px * .4); if (this.state !== 'in') return;
      const err = (this.k - 1) * this.T / .26; if (Math.abs(err) > 1) { if (err > -3.5) { this.haptic(HAPTICS.dull()); this.lose('太早揮，漏接了'); } return; }
      const good = Math.abs(err) < .3; this.combo++; this.score += (good ? 15 : 10) + Math.min(10, this.combo);
      this.pop(good ? '正中！' : err < 0 ? '← 早一點，往左' : '晚一點，往右 →', W / 2 + this.px * 400, 500, good ? '#ffe45c' : '#7df9ff', 34);
      const lift = e.y ?? ({ up: 1, down: -1 }[e.dir] || 0); if (this.bh === LOW && lift < -.35) { this.combo = 0; this.score = Math.max(0, this.score - 10); this.haptic(HAPTICS.dull()); return this.lose('低球往下壓，掛網 −10'); }
      this.shot = this.bh === HIGH && lift < -.35 ? 'smash' : lift > .6 && this.bh !== LOW ? 'lob' : ''; if (this.shot === 'smash') { this.score += 15; this.pop('殺球！', W / 2, 420, '#ff9d3c', 60); }
      this.aimX = clamp(err * 1.15 + rand(-.1, .1), -.95, .95); this.shoot('out', this.px, this.aimX, 1); const k = this.pk = this.shot === 'smash' ? Math.max(.75, e.power) : .08 + e.power * .85; this.fly(e.power); this.blow(k, 'ball', { dir: [clamp(this.aimX, -1, 1), this.shot === 'smash' ? -1 : this.shot === 'lob' ? 1 : .25], x: this.px * .4, buzz: HAPTICS.knock });
    }
    fly(p) {
      this.pw = p; const s = this.shot, kmh = Math.round((50 + p * 130) * (s === 'smash' ? 1.25 : s === 'lob' ? .6 : 1)); this.T = lerp(1.15, .7, p) * (s === 'smash' ? .75 : s === 'lob' ? 1.5 : 1); this.tx = this.aimX * (s === 'lob' ? 1 : wide(p));
      const str = heavy(p, `${kmh} km/h`), at = this.pops.find((q) => q.kmh); if (at && at.t < .35) Object.assign(at, { s: str, color: GRADE[grade(p)], size: 28 + p * 26 }); else { this.pop(str, clamp(W / 2 + this.px * 400 + 250, 200, W - 220), 580, GRADE[grade(p)], 28 + p * 26); this.pops[this.pops.length - 1].kmh = true; } // 球速：剛擊中是推估，揮到最快時改成實際值
    }
    // 球會落在多高：拿來提示該往下壓還是往上撈
    tip(c) { const q = this.state === 'in' && this.k > .35 && { [HIGH]: '高球，往下殺！', [LOW]: '低球，往上撈！' }[this.bh]; if (q) text(c, q, W / 2, 640, 44, this.bh === HIGH ? '#ff9d3c' : '#5cffb0'); else if (this.t < 5) text(c, '圈圈縮小時揮拍！早揮往左、晚揮往右', W / 2, 690, 36); else if (this.t < 9) text(c, '往對手不在的那邊打！大力球快，但打角落容易出界', W / 2, 690, 36); }
  }

  // ── 保齡球：真的算碰撞 ──
  const BR = .108, PR = .06, LANE = .53, SIDE = 5.2; // SIDE：手腕甩到底時，球的側面轉多快（公尺／秒）
  // 手腕甩不到 140 度／秒當作沒轉，擺臂時手稍微歪一下才不會亂彎
  const spinOf = (w) => (Math.abs(w) < 140 ? 0 : clamp((w - Math.sign(w) * 140) / 560, -1, 1));
  // 球道：前半段上了油很滑，後段是乾的，球到那裡才咬住地板。真的球道長 18.3 公尺，這裡縮成 10 公尺，摩擦力跟著放大，弧線的形狀才會一樣
  const grip = (z) => { const k = clamp((z - 5.2) / 1.8, 0, 1); return .09 + .53 * k * k * (3 - 2 * k); };
  // 摩擦力永遠跟「接觸點滑動的方向」相反：側旋的球在油上空轉，咬住以後就往側面勾，轉速和前進一致就變成純滾動
  function roll(b, dt) { const sx = b.vx + b.wz * BR, sz = b.vz - b.wx * BR, s = b.slip = Math.hypot(sx, sz), f = grip(b.z) * 9.81 * Math.min(1, s / .3) / (s || 1), ax = -sx * f, az = -sz * f; b.vx += ax * dt; b.vz += az * dt; b.wx -= az / (.4 * BR) * dt; b.wz += ax / (.4 * BR) * dt; b.x += b.vx * dt; b.z += b.vz * dt; }
  class Bowl extends Game {
    constructor() { super(1e9); this.frame = 1; this.ball2 = false; this.ax = 0; this.rack(); this.ready(); }
    rack() { this.pins = []; for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) this.pins.push({ x: (i - r / 2) * .305, z: 10 + r * .264, vx: 0, vz: 0, down: false }); }
    ready() { this.state = 'aim'; this.b = { x: this.px || 0, z: 0, vx: 0, vz: 0, wx: 0, wz: 0, q: 0, slip: 0 }; this.clock = 0; this.grab = null; this.wind = false; this.kq = 0; }
    get label() { return `第 ${Math.min(6, this.frame)}／6 局`; }
    // flick：放開瞬間手腕甩多快（度／秒），越快側旋越強；off：擺臂歪了幾度
    launch(power, flick = 0, off = 0) {
      const v = 6 + power * 4.5, q = spinOf(flick), side = Math.abs(off) < 4 ? 0 : clamp(off - Math.sign(off) * 4, -30, 30) * .012, b = this.b; this.toss(b, v, q, (this.ax * .5 + side) / 10 * v); this.state = 'roll'; this.wind = false; this.bitten = 0;
      this.up0 = this.pins.filter((p) => !p.down).length; this.blow(.1 + power * .6, 'wood', { dir: [q * .5, .2], x: b.x, buzz: HAPTICS.knock, stop: 0 }); if (q) S.whoosh(.3 + Math.abs(q) * .7, q * .3);
      const at = Math.round(v * 3.6) + ' km/h'; if (q) this.pop(`${q < 0 ? '↰ 左弧球' : '右弧球 ↱'}　${Math.round(Math.abs(q) * SIDE / BR * 9.55 * .55 / 10) * 10} 轉/分`, W / 2, 236, GRADE[grade(Math.abs(q))], 38 + Math.abs(q) * 22); this.pop(`${at}　${side ? `擺臂偏${side > 0 ? '右' : '左'}` : q ? '' : '直球'}`, W / 2, 292, '#7df9ff', 34);
    }
    // 出手：往前的滾動加上側旋。弧球先往外丟一點，再彎回來，和真的一樣
    toss(b, v, q, vx) { Object.assign(b, { vx, vz: v, wx: v / BR * (.86 - .42 * Math.abs(q)), wz: -q * SIDE / BR, q }); if (q) { const c = { ...b }; for (let i = 0; i < 900 && c.z < 9.8; i++) roll(c, 1 / 240); const t = 9.8 / v; b.vx -= (c.x - b.x - vx * t) / t * .55; } }
    event(e) {
      if (this.state !== 'aim') return;
      const off = (s) => Math.atan2(s.x, s.y) * 180 / Math.PI;
      if (e.type === 'trigger' && e.from) { this.grab = e.from; this.pop('握住球了，擺到前面放開', W / 2, 420, '#7df9ff', 34); return; } // 按住＝鎖定瞄準
      if (e.type === 'release' && this.grab) { const s = this.grab.motion.stroke || (this.last && this.t - this.last.t < .15 ? this.last.s : null); const w = this.grab.motion.flick || 0; this.grab = null; if (s && s.y > 15 && s.peak > 160) this.launch(clamp((s.peak - 200) / 700, 0, 1), w, off(s)); else this.pop('往前擺的時候放開才會丟出去', W / 2, 420, '#ff9d6b', 34); return; }
      if (this.grab) { if (e.type === 'stroke') this.last = { t: this.t, s: e }; return; }
      if (e.type === 'stroke' && e.y > 25 && e.y > Math.abs(e.x) * .7 && e.peak > 220) this.launch(e.power, e.flick, off(e));
      else if (e.type === 'attack' && !e.from) this.wind = true; else if (e.type === 'throw' && !e.from) this.launch(e.power, this.kq * 700);
    }
    update(dt, input) {
      if (this.state === 'aim') { if (this.wind) this.kq = clamp(this.kq + input.stickX * dt * 1.6, -1, 1); /* 鍵盤：按住空白鍵時，A D 變成調側旋 */ else this.px = clamp((this.px || 0) + input.stickX * dt * .35, -.4, .4); this.b.x = this.px; if (input.pads) { if (!this.grab && input.calm) this.ax += (clamp(input.aim.x * 1.2, -1, 1) - this.ax) * Math.min(1, dt * 8); } else this.ax = clamp(this.ax + input.keyX * dt * .9, -1, 1); return; }
      if (this.state === 'show') { if ((this.clock -= dt) <= 0) { if (this.frame > 6) this.time = 0; else this.ready(); } return; }
      for (let n = 0; n < 8; n++) this.physics(dt / 8);
      { const b = this.b, g = b.gutter ? 0 : grip(b.z) * Math.min(1, b.slip / 3), v = b.vz / 10; if (b.z < 11.2) { if (S.air) S.air('road', 150 + b.vz * 14 + g * 500, .06 + v * .1 + g * .3, .9); if (this.hum) this.hum(62 + b.vz * 5, .1 + v * .08 + g * .7, 190 + g * 160, .03 + g * .5); } if (!this.bitten && b.q && g > .2) { this.bitten = this.t; this.onBite(b); } }
      if (this.b.z > 11.6) { this.clock += dt; if (this.clock > 1.1) this.count(); }
    }
    physics(dt) {
      const b = this.b, hit = (p, q, mp, mq, r) => { // 圓盤碰撞
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d >= r || !d) return false;
        const nx = dx / d, nz = dz / d, v = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz, over = r - d;
        if (mp < 50) { p.x -= nx * over * mq / (mp + mq); p.z -= nz * over * mq / (mp + mq); } q.x += nx * over * mp / (mp + mq); q.z += nz * over * mp / (mp + mq);
        if (v <= 0) return false; const j = 1.75 * v / (1 / mp + 1 / mq); p.vx -= j / mp * nx; p.vz -= j / mp * nz; q.vx += j / mq * nx; q.vz += j / mq * nz; return v;
      };
      if (b.gutter || b.z > 11.2) { b.x += b.vx * dt; b.z += b.vz * dt; } else { roll(b, dt); if (Math.abs(b.x) > LANE) { b.gutter = true; b.x = Math.sign(b.x) * .64; b.vx = 0; S.bad(); this.haptic(HAPTICS.dull()); } }
      const fall = (p) => { if (!p.down) { p.down = true; p.spin = rand(-1, 1); S.tone(rand(700, 1100), .06, { type: 'triangle', vol: .5 }); S.noise(.05, 1800, .5); this.haptic(HAPTICS.knock(.7)); if (this.up0 > 1 && this.pins.every((q) => q.down)) this.linger(.9, .28); } };
      for (const p of this.pins) {
        if (p.gone) continue;
        if (!b.gutter && b.z < 11.6 && hit(b, p, 4, 1, BR + PR)) { if (!b.struck) { b.struck = true; const k = clamp((b.vz - 5) / 5, .2, 1); fall(p); this.freeze(.03 + k * .06); S.hit(k, 'wood', b.x); this.haptic(HAPTICS.punch(k)); } fall(p); }
        p.x += p.vx * dt; p.z += p.vz * dt; const v = Math.hypot(p.vx, p.vz); if (v) { const f = Math.max(0, 1 - 2.2 * dt / v); p.vx *= f; p.vz *= f; }
        for (const q of this.pins) if (q !== p && !q.gone && (p.vx || p.vz) && hit(p, q, 1, 1, p.down ? PR * 2.7 : PR * 2) > .15) fall(q);
      }
    }
    onBite() {}
    // 現在放開的話球會怎麼跑：每 0.6 公尺一點的左右位置，w 是手腕甩多快
    guide(w) { const b = { x: this.b.x, z: 0 }, o = [b.x]; this.toss(b, 8.2, spinOf(w), this.ax * .41); while (o.length < 17) { roll(b, 1 / 120); if (b.z > o.length * .6) o.push(b.x); } return o; }
    count() {
      const left = this.pins.filter((p) => !p.down).length, n = this.up0 - left; let s = `${n} 瓶 +${n * 10}`, end = this.ball2; this.score += n * 10;
      for (const p of this.pins) { if (p.down) p.gone = true; p.vx = p.vz = 0; }
      if (!left) { end = true; if (this.ball2) { this.score += 50; s = '補中！SPARE +50'; } else { this.score += 100; this.combo++; s = '全倒！STRIKE +100'; } S.end(); this.haptic(HAPTICS.rattle(9)); } else { if (end) this.combo = 0; if (n) S.good(); else s = '洗溝了…'; }
      this.pop(s, W / 2, 330, '#ffe45c', 60);
      if (end) { this.frame++; this.ball2 = false; this.rack(); } else this.ball2 = true;
      this.state = 'show'; this.clock = 1.5;
    }
  }


  Object.assign(root.Kit, { Tennis, Bowl });
  Object.assign(root.Games, {
    tennis: { swing: true, make: () => new Tennis(), icon: '🎾', name: '夜市網球', move: '揮拍', how: '圈圈縮小時揮拍，早揮往左、晚揮往右；高球往下殺、低球往上撈；越大力越容易出界', keys: '任一方向鍵揮拍 · 按住 Shift 大力揮' },
    bowl: { swing: true, make: () => new Bowl(), icon: '🎳', name: '保齡球', move: '擺臂＋甩腕', how: '搖桿站位、指向瞄準，按住扳機擺臂，擺到前面放開；放開瞬間甩手腕就是弧球，往左甩彎左、往右甩彎右', keys: 'A D 站位 · ← → 瞄準 · 按住空白鍵再放開丟球，按住時 A D 調弧球' },
    samurai: { swing: true, make: () => new root.Kit.Samurai(), icon: '⚔️', name: '拔刀斬', move: '真刀路', leak: .04, how: '順著妖怪身上發光的裂縫砍；他出刀就把刀橫著或豎著架住；居合按住扳機靜止，喊拔刀才拔', keys: '滑鼠揮刀 · 方向鍵砍 · 按住 Shift 擋／扶鞘' },
  });
})(window);
