// 極限運動的規則與物理：下坡（滑板、下坡車、摩托車）、划槳、衝浪、飛鼠裝、高空跳傘。畫面在 js/3d/wild3d.js，地形在 js/3d/land.js，場景在 js/places.js
// 物理每秒算 240 次：懸吊、輪胎摩擦圓、雪刃、浮力、槳力、升力與阻力都照真實公式，單位是公尺、公斤、牛頓，數值取自真實裝備
// 座標：x 右、y 上、z 前（路線一路往 +z）。yaw 右轉為正、pit 車頭往上為正、rol 往右倒為正
(function (root) {
  'use strict';
  const { Game, text, rand, clamp, W, H, grade, GRADE, heavy } = root.Kit, S = root.Sound, HP = root.HapticsLib.HAPTICS, { PI, sin, cos, tan, abs, min, max, sqrt, hypot, atan2, sign, exp, floor, round } = Math;
  const G0 = 9.81, HZ = 1 / 240, lerp = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = (a) => a - 2 * PI * round(a / (2 * PI)), near0 = (v, d) => (abs(v) < d ? 0 : v), past = (v, d) => sign(v) * max(0, abs(v) - d);
  const box = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const GOLD = '#ffe45c', CYAN = '#7df9ff', MINT = '#5cffb0', RED = '#ff6b6b';

  // 每種運動能去的地方（js/places.js 的代號）；最後一格是真實地點
  const LIST = { board: ['snow', 'alps', 'town', 'forest'], mtb: ['ridge', 'forest', 'town', 'snow'], moto: ['town', 'alley', 'forest', 'ridge'], kayak: ['gorge', 'jungle'], surf: ['reef', 'dusk'], wing: ['alps', 'fjord'], dive: ['isle', 'cloud'] };

  // ── 共用：選場景 → 起跑 → 計時 ──
  class Wild extends Game {
    constructor(id, time) {
      super(time); const q = root.Who ? root.Who.get('wild', {}) : {}; this.list = [...LIST[id]]; if (root.Geo) this.list.push('geo');
      Object.assign(this, { id, picks: true, phase: 'pick', sel: max(0, this.list.indexOf(q[id])), auto: 16, lean: 0, L: null, ready: null, flow: 0, rush: 0, down: 0, safe: 0, hold: 0, site: q[id + '@'] || null, chain: 0, chainT: -9, acc: 0, wind: [0, 0, 0], best: 0 });
    }
    get place() { return this.list[this.sel]; }
    way(z) { const c = this.cut; return c && z < c.end ? c.at(z) : this.L.tk(z); } // 正在騎的那條路：主路，或捷徑
    // 畫面那邊把地形蓋好後設 L 和 ready；選好了但還沒蓋完就等一下
    tick(dt, input) {
      this.pads = input.pads; if (this.phase === 'run' && this.hold <= 0) return super.tick(dt, input);
      this.t += dt; this.pops = this.pops.filter((p) => (p.t += dt) < .9); if (this.phase === 'pick') return this.choose(dt, input);
      this.hold -= dt; this.idle(dt, input); if (this.hold <= 0) { S.go(); this.pop('出發！', W / 2, 300, GOLD, 76); }
    }
    choose(dt, input) {
      if (this.busy) return; const k = abs(input.steer) > .62 ? sign(input.steer) : 0; this.lean = k && k === this.leanK ? this.lean + dt : 0; this.leanK = k; if (this.lean > .4) { this.lean = -.25; this.turn(k); } // 往旁邊斜著停一下＝換下一個
      if (this.ready === this.place && (this.sure || (this.auto -= dt) <= 0)) this.go();
    }
    turn(d) { this.sel = (this.sel + d + this.list.length) % this.list.length; this.auto = 16; this.sure = false; S.tick(); this.haptic(HP.pick()); }
    event(e) {
      if (this.phase === 'run') { if (this.hold <= 0 || e.type === 'button') this.act(e); return; } if (this.busy || this.phase !== 'pick') return;
      if (e.type === 'nav' && e.dir) this.turn(e.dir); else if (e.type === 'swing' && (e.dir === 'left' || e.dir === 'right') && !e.back) this.turn(e.dir === 'left' ? -1 : 1); else if (this.place === 'geo' && (e.dy < 0 || e.dir === 'up' && !e.from)) this.openGeo(); else if (['trigger', 'attack', 'confirm'].includes(e.type) && this.t > .3) { if (this.place === 'geo' && !this.site) this.openGeo(); else { this.sure = true; S.good(); } }
    }
    go() { this.phase = 'run'; this.sure = false; this.hold = 1.5; this.time = this.total; if (root.Who) { const q = root.Who.get('wild', {}); q[this.id] = this.place; if (this.place === 'geo') q[this.id + '@'] = this.site; root.Who.set('wild', q); } this.start(); this.recenter?.(); }
    act() {} start() {} idle() {}
    // 固定步長：畫面掉格也不會影響物理
    sub(dt, f) { this.acc = min(this.acc + dt, .1); while (this.acc >= HZ) { f(HZ); this.acc -= HZ; } }
    // 陣風：幾個不同週期的波疊起來，偶爾強一下
    gust(dt) { const s = this.L.s, k = s.wind ?? 2, a = (s.blow || 0) * PI / 180 + sin(this.t * .13) * .4, t = this.t, g = k * (.55 + .3 * sin(t * .71) + .25 * sin(t * 1.93 + 1) + .5 * max(0, sin(t * .29 + 2)) ** 4); this.wind = [sin(a) * g, sin(t * 1.3) * k * .08, cos(a) * g]; }
    link() { this.chain = this.t - this.chainT < 4 ? min(5, this.chain + 1) : 1; this.chainT = this.t; return this.chain; }
    gain(p, s, y = 330, color = GOLD, size = 46) { const k = this.link(), v = round(p * (1 + (k - 1) * .25)); this.score += v; this.combo = k; this.pop(`${s} +${v}`, W / 2, y, color, size + k * 3); this.flow = min(1, this.flow + p / 420); return k; }
    // 集滿後往下揮或按空白鍵：衝一段
    burst() { if (this.flow < 1 || this.rush > 0 || this.down > 0) return false; this.flow = 0; this.rush = 3; this.shake = max(this.shake, 9); this.pop('全力衝刺！', W / 2, 270, GOLD, 72); S.tone(180, .7, { to: 1100, type: 'sawtooth', vol: .3 }); S.whoosh(1, 0); this.rumbleAll(200, 1, 280); this.onRush(); return true; }
    fail(s, p = 30) { this.score = max(0, this.score - p); this.combo = this.chain = 0; this.flow *= .5; this.pop(`${s} −${p}`, W / 2, 420, RED, 50); S.bad(); this.shake = 24; this.freeze(.11); this.haptic(HP.crash()); }
    finish(s, p) { if (this.done) return; this.done = true; this.score += p; this.pop(`${s} +${p}`, W / 2, 280, GOLD, 72); S.end(); this.rumbleAll(220, .8, 350); this.time = min(this.time, 2.6); }
    // 風聲、路面聲、手把的低鳴：每格呼叫，停了就自己淡掉
    air(v, k = 1) { S.air && S.air('wind', 260 + v * 26, min(.5, (v / 46) ** 1.6 * .42) * k); }
    onRush() {} onCrash() {} onLand() {} onPop() {} onCoin() {} onNear() {} onScrape() {} onStroke() {} onRing() {}

    hud(c) { // 集氣條；各款自己再加速度、高度
      if (this.phase === 'pick') return; const k = this.rush > 0 ? this.rush / 3 : this.flow, full = this.flow >= 1; box(c, W / 2 - 150, 676, 300, 16, 8, 'rgba(6,10,20,.5)'); if (k > .02) box(c, W / 2 - 148, 678, 296 * k, 12, 6, this.rush > 0 || full ? GOLD : CYAN); if (full && sin(this.t * 9) > -.3) text(c, this.pads ? '往下揮，全力衝刺' : '空白鍵，全力衝刺', W / 2, 652, 26, GOLD); if (this.chain > 1 && this.t - this.chainT < 4) text(c, `倍率 ×${(1 + (this.chain - 1) * .25).toFixed(2)}`, 40, 206, 26, CYAN, 'left');
    }
    gauge(c, v, unit, x = W - 40, y = 640) { text(c, `${round(v)}`, x - 74, y, 66, '#fff', 'right'); text(c, unit, x, y + 12, 24, CYAN, 'right'); }
  }

  // ── 下坡：兩個接觸點的剛體（前輪、後輪，或板子的頭尾），懸吊＋輪胎摩擦圓；雪板換成鋼邊 ──
  // m 總重；a、b 重心到前後接觸點；hc 重心高；r 輪半徑；k、d 每輪彈簧與阻尼（壓、彈）；tr 行程（懸吊＋腿）；I 轉動慣量；cda 風阻面積；mu 抓地；C 側偏剛性；crr 滾阻
  const GEAR = {
    snow: { m: 82, a: .5, b: .5, hc: .98, r: 0, k: 3300, d: [420, 520], tr: .5, I: 9, Iy: 7, cda: .44, tuck: .25, mu: 1.12, C: 19, crr: .035, pop: 3.1, spin: 6.4, flip: 6.4, edge: 1, vmax: 34, follow: .45 },
    skate: { m: 84, a: .47, b: .47, hc: 1, r: .1, k: 3600, d: [430, 560], tr: .45, I: 9, Iy: 7, cda: .46, tuck: .27, mu: .95, C: 13, crr: .024, pop: 3.0, spin: 6, flip: 6, edge: 0, vmax: 26, follow: .8, push: 150 },
    mtb: { m: 92, a: .64, b: .6, hc: 1.06, r: .36, k: 3700, d: [430, 640], tr: .5, I: 15, Iy: 13, cda: .43, tuck: .36, mu: .95, C: 13, crr: .02, pop: 2.7, spin: 4.4, flip: 5.4, edge: 0, vmax: 27, follow: .85, power: 420, push: 260 },
    moto: { m: 184, a: .74, b: .72, hc: .98, r: .33, k: 8200, d: [860, 1350], tr: .5, I: 46, Iy: 34, cda: .56, tuck: .5, mu: 1.02, C: 14, crr: .025, pop: 2.6, spin: 3.6, flip: 4.8, edge: 0, vmax: 30, follow: .85, power: 26000, push: 2900 },
  };
  const TREAD = .42, TIME = 100, PACE = { board: [9, 18], mtb: [10, 16], moto: [16, 6] }; // PACE：平均每秒騎幾公尺（基本、每一份坡度多快），終點就放在騎得順大約 88 秒的地方

  class Down extends Wild {
    constructor(id) { super(id, TIME); this.b = null; this.key = {}; this.dialX = 100; /* 右邊是進度條，力道表往裡面讓 */ }
    start() {
      const L = this.L, s = L.s, z = 12, t = L.tk(z), kind = this.id === 'board' ? (s.road === 1 || (s.road === 3 && s.snow !== undefined) ? 'snow' : 'skate') : this.id; this.kind = kind; const P = this.P = GEAR[kind];
      this.stairs = (s.marks || []).filter((m) => m.k === 'steps'); this.kicks = (s.marks || []).filter((m) => m.k === 'kick'); this.goal = min(L.end - 170, s.goal || 1e9, z + (PACE[this.id][0] + PACE[this.id][1] * max(0, t[1] - L.tk(z + 1200)[1]) / 1200) * TIME * .88); this.z0 = z; this.coins = this.lay(); this.seenZ = z; this.stat = { dist: 0, tricks: 0, best: 0, top: 0, air: 0 }; this.paid = 0; this.si = 0;
      const h = L.h(t[0], z) + P.hc - .1, yaw = this.road(z); this.b = { x: t[0], y: h, z, vx: sin(yaw) * 5, vy: 0, vz: cos(yaw) * 5, yaw, pit: 0, rol: 0, wy: 0, wp: 0, c: [0, 0], on: [1, 1], gy: [0, 0], air: 0, d: 0, lat: 0, slip: 0, load: 1, tuck: 0, sw: 1, n: [0, 1, 0], spin: 0, turns: 0 }; this.land = null; this.idle(.016);
      this.cut = null; this.clk = 0; this.tape = new root.Ghost.Tape(this.snapshot()); this.ghost = this.place === 'geo' ? null : root.Ghost.load(this.id, this.place, this.goal); // 真實地點不做幽靈
    }
    road(z) { const a = this.way(z - 2), b = this.way(z + 2); return atan2(b[0] - a[0], 4); } // 路往哪個方向
    // 切進捷徑沒有；掉進斷口、半路摔了都要回到入口重來，所以失敗一定比走主路慢
    fork() {
      const c = this.L.s.cut, b = this.b; if (!c) return; if (b.z > c.end) { this.cut = null; return; } const t = this.L.tk(b.z), main = abs(b.x - t[0]) - t[2]; if (this.cut) { if (main < 0 && c.off(b.x, b.z) > 4) this.cut = null; else if (b.y - this.P.hc < c.at(b.z)[1] - 2.5) this.crash('掉下去了'); return; }
      if (b.z > c.z && main > 6 && b.y - this.P.hc < c.at(b.z)[1] - 6) return this.crash('掉下去了'); // 不然從谷底騎過去比主路還快
      if (c.off(b.x, b.z) > .5 || main < 1 || main < 8 && this.in * sign(c.at(b.z)[0] - t[0]) < .15) return; // 剛離開主路時手要往那邊斜才算，過彎滑出去的不算；離很遠了人還在土脊上就一定是
      this.cut = c; const q = root.Who.get('wild', {}); if (!q.cut) { q.cut = 1; root.Who.set('wild', q); this.pop('發現近路！', W / 2, 250, GOLD, 64); S.good(); this.rumbleAll(200, .7, 260); }
    }
    stair(z) { for (const m of this.stairs) if (z >= m.z && z < m.end) return m; return null; }
    // 輪子正下方的有效高度：石階是一階一階的，剛過的那個階沿會撐著輪子，所以下樓梯是一頓一頓的
    ground(x, z, r) {
      const L = this.L, m = this.stair(z); if (!m || L.edge(x, z) < -.4) return L.h(x, z);
      const i = floor((z - m.z) / TREAD), top = (k) => L.tk(m.z + k * TREAD)[1] + .02, d = z - m.z - i * TREAD, y = top(i); return d < r && i > 0 ? max(y, top(i - 1) + sqrt(r * r - d * d) - r) : y;
    }
    // 坡面朝哪：取樣距離和車身差不多，細碎的窟窿交給懸吊
    slope(x, z, e = .55) { const L = this.L, a = L.base(x - e, z) - L.base(x + e, z), b = L.base(x, z - e) - L.base(x, z + e), l = hypot(a, 2 * e, b); return [a / l, 2 * e / l, b / l]; }
    // 腳下是什麼：抓地力、滾阻、名稱
    soil(x, y, z) {
      const s = this.L.s, e = this.L.edge(x, z), P = this.P, snowy = s.road === 1 || (s.snow !== undefined && y > s.snow - 20); this.off = e < -.3;
      if (snowy) return P.edge ? (this.off ? [.86, .062, 'powder'] : [1.12, .035, 'snow']) : [this.off ? .42 : .56, this.off ? .075 : .035, 'snow'];
      if (this.off) return [.62, .06, 'grass']; if (s.road === 2) return [P.mu * (1 - .36 * (s.wet || 0)), P.crr * .8, 'stone']; return [P.mu * .92, P.crr, 'dirt'];
    }
    act(e) {
      const b = this.b; if (this.down > 0) return; const up = e.type === 'jump' || (e.type === 'swing' && e.dir === 'up' && e.from && !e.back), dn = (e.type === 'hit' || (e.type === 'swing' && e.dir === 'down')) && e.from && !e.back;
      const p = e.power ?? .5; if (up) { if (b.air > .16) this.roll(1, p); else { this.wantPop = this.t; this.popK = p; } } else if (dn) { if (b.air > .16) this.roll(-1, p); else this.burst(); } else if (e.type === 'attack') this.burst(); else if (e.type === 'swing' && e.from && !e.back && b.air > .16 && (e.dir === 'left' || e.dir === 'right')) this.spun(e.dir === 'left' ? -1 : 1, p);
    }
    // 空中揮上＝後翻、揮下＝前翻：甩一圈就自己收
    roll(k, p = .5) { if (!this.b.flip) { this.b.flip = k; this.b.flipped = 0; this.flipK = p; this.blow(p * .8, null, { dir: [0, k], buzz: HP.knock, stop: 0 }); S.whoosh(.3 + p * .7, 0); } }
    // 空中往旁邊揮：轉半圈，大力揮轉一整圈
    spun(k, p) { this.twirl = { k, left: PI * (p > .55 ? 2 : 1), p }; this.blow(p * .8, null, { dir: [k, 0], buzz: HP.knock, stop: 0 }); S.whoosh(.3 + p * .7, k * .3); }
    idle(dt) { const b = this.b, P = this.P; b.y = this.L.h(b.x, b.z) + P.hc - .11; b.pit = this.pitchOf(b.yaw, this.slope(b.x, b.z)); b.gy = [this.L.h(b.x + sin(b.yaw) * P.a, b.z + cos(b.yaw) * P.a), this.L.h(b.x - sin(b.yaw) * P.b, b.z - cos(b.yaw) * P.b)]; }
    pitchOf(yaw, n) { return -atan2(n[0] * sin(yaw) + n[2] * cos(yaw), n[1]); }
    snapshot() { const b = this.b; return [b.x, b.y, b.z, b.yaw, b.pit, b.rol, b.air > 0 ? 0 : clamp((max(0, b.c[0]) + max(0, b.c[1])) / 2, 0, .5)]; }
    update(dt, input) { this.clk += dt; this.ride(dt, input); if (!this.done) this.tape.add(this.clk, this.snapshot()); }
    // 抵達終點：比最佳快就換成新的幽靈
    finish(s, p) {
      if (this.done) return; super.finish(s, p); const b = this.b, T = this.clk - (b.z - this.goal) / max(1, b.vz), g = this.ghost, tape = this.tape, now = this.snapshot(); tape.add(this.clk, now); { const q = tape.n / 10 - this.clk; tape.put([b.x + b.vx * q, b.y, b.z + b.vz * q, ...now.slice(3)]); } // 照速度補一筆，終點後面也內插得到
      this.note = `${T.toFixed(1)} 秒`; if (this.place === 'geo') return; const d = g && g.T - T; if (g && d <= 0) { this.note += `，比最佳慢 ${(-d).toFixed(1)} 秒`; return; }
      if (!root.Ghost.save(this.id, this.place, this.goal, T, tape.d)) { this.note += '，瀏覽器空間不夠，幽靈沒有存'; return; } this.note += g ? `，最佳時間！快了 ${d.toFixed(1)} 秒` : '，下次有幽靈陪你跑'; this.pop(g ? `最佳時間！快了 ${d.toFixed(1)} 秒` : `${T.toFixed(1)} 秒，下次有幽靈陪你跑`, W / 2, 360, MINT, 40);
    }
    ride(dt, input) {
      const b = this.b; this.gust(dt); this.safe = max(0, this.safe - dt); this.rush = max(0, this.rush - dt); if (this.down > 0) return this.tumble(dt);
      this.steer(dt, input); this.sub(dt, (h) => this.phys(h)); if (this.down > 0) return; this.touchSolids(); this.fork(); this.pick(); this.voice(dt, input);
      const v = this.v = hypot(b.vx, b.vz), t = this.L.tk(b.z); this.stat.top = max(this.stat.top, v); const far = floor((b.z - this.z0) / 2); if (far > this.paid) { this.score += far - this.paid; this.paid = far; } if (b.y < t[1] - 34 || abs(b.x - t[0]) > 95) return this.crash('墜落'); if (b.z > this.goal) this.finish('抵達終點', 100 + ceil5(this.time * 6));
      if (v < 1.2 && b.air < .1) { if ((this.stuck = (this.stuck || 0) + dt) > 1.6) { this.stuck = 0; this.reset(); } } else this.stuck = 0;
    }
    // 手 → 想轉多少：彎道自己會帶一點，手往旁邊斜就多轉一點。側向力受抓地力限制，太快就是轉不過去
    steer(dt, input) {
      const b = this.b, P = this.P, L = this.L, v = max(3, hypot(b.vx, b.vz)), dir = atan2(b.vx, b.vz), st = this.in = input.steer, look = clamp(v * .5, 4, 17), t = this.way(b.z + look), rd = this.road(b.z + look), c = L.s.cut, m = L.tk(b.z), e = c && !this.cut && c.off(b.x, b.z) < 8 ? min(L.edge(b.x, b.z), m[2] - abs(b.x - m[0])) : L.edge(b.x, b.z), /* 沒要走捷徑的人滑到岔口，照樣幫忙拉回主路 */ lost = sm(.4, -2.5, e);
      const aim = atan2(t[0] - b.x, look), want = rd + wrap(aim - rd) * lerp(.22, .75, lost), help = lerp(P.follow, 1, lost) * (1 - .62 * abs(st)), g = clamp(this.load || G0, 5, 24), top = .96 * (this.mu || 1) * g;
      const lat = clamp(wrap(want - dir) * v * v / look * 1.7 * help, -top * .8, top * .8) + st * top * .92; this.latW = clamp(lat, -top, top); this.kap = clamp(this.latW / (v * v), -tan(.6) / (P.a + P.b), tan(.6) / (P.a + P.b));
      this.tilt = input.tilt || 0; this.hold_ = !!input.boost; b.tuck += ((this.hold_ ? 1 : 0) - b.tuck) * (1 - exp(-dt * 7)); if (input.squat) b.tuck = max(b.tuck, .8);
      // 起跳：蹲低蓄力，放開就彈；也可以直接往上揮。早按、晚按一點點都算
      if (this.id === 'board') { if (this.hold_) this.charge = min(1, (this.charge || 0) + dt * 1.6); else if (this.charge > .22) { this.wantPop = this.t; } else this.charge = 0; }
      if (this.t - (this.wantPop ?? -9) < .2 && (b.air < .13) && this.t - (this.popped ?? -9) > .35) this.leap(); this.rpm = input.rpm || 0;
      if (b.air > .2) this.land = this.fore(); else this.land = null;
    }
    leap() { const b = this.b, n = b.n, lip = this.L.tk(b.z - .5)[3] > 1.15 || this.L.tk(b.z + 2)[3] > 1.15, f = this.popK ?? .5, k = this.P.pop * (.76 + .5 * f) * (1 + .45 * (this.charge || 0)) * (lip ? 1.3 : 1) * (this.v < 4 ? .8 : 1); b.vx += n[0] * k; b.vy += n[1] * k; b.vz += n[2] * k; b.wp += .5; this.popped = this.t; this.wantPop = -9; this.popK = null; if (f > .7 && !lip) this.pop('大力起跳', W / 2, 470, GRADE[2], 34); this.charge = 0; if (lip) { this.pop('完美起跳', W / 2, 470, CYAN, 34); this.flow = min(1, this.flow + .06); } S.tone(180, .1, { to: 360, type: 'triangle', vol: .3 }); S.whoosh(.2 + f * .8, 0); this.blow(.15 + f * .6, null, { dir: [0, 1], buzz: HP.punch, stop: 0 }); this.onPop(lip, f); }
    // 會落在哪裡：照拋物線往前推，拿來對準落地的坡度、拉遠鏡頭
    fore() { const b = this.b, L = this.L; for (let t = .06; t < 3; t += .06) { const x = b.x + b.vx * t, y = b.y + b.vy * t - G0 / 2 * t * t - this.P.hc, z = b.z + b.vz * t; if (y < L.base(x, z)) return { t, x, z, y, pit: this.pitchOf(atan2(b.vx, b.vz), this.slope(x, z, 1.2)) }; } return { t: 3, pit: -.4 }; }

    phys(h) {
      const b = this.b, P = this.P, L = this.L, m = P.m, cy = cos(b.yaw), sy = sin(b.yaw), cp = cos(b.pit), sp = sin(b.pit), fx = sy * cp, fy = sp, fz = cy * cp, ux = -sy * sp, uy = cp, uz = -cy * sp;
      const ax = b.vx - this.wind[0], ay = b.vy, az = b.vz - this.wind[2], va = hypot(ax, ay, az), q = .5 * 1.08 * lerp(P.cda, P.tuck, b.tuck) * va, v = hypot(b.vx, b.vy, b.vz); let Fx = -q * ax, Fy = -q * ay - m * G0, Fz = -q * az, Tp = 0, Ty = 0, load = 0, hit = 0, slip = 0, lat = 0; if (this.rush > 0 && v < P.vmax + 9) { Fx += fx * m * 6; Fy += fy * m * 6; Fz += fz * m * 6; }
      const [mu, crr, name] = this.soil(b.x, b.y, b.z), wb = P.a + P.b, beta = v > 3 ? wrap(atan2(b.vx, b.vz) - b.yaw) : 0, dl = clamp(Math.atan(wb * this.kap) / (P.edge ? 1.6 : 1) + past(beta, .1) * .8, -.62, .62), brake = !P.edge && this.id === 'mtb' && this.hold_ ? 1 : 0; this.mu = mu; this.name = name;
      for (let i = 0; i < 2; i++) {
        const s = i ? -P.b : P.a, qx = b.x + fx * s - ux * P.hc, qy = b.y + fy * s - uy * P.hc, qz = b.z + fz * s - uz * P.hc, gy = this.ground(qx, qz, P.r); b.gy[i] = gy; const N = this.slope(qx, qz), c = (gy - qy) * N[1] / max(.45, ux * N[0] + uy * N[1] + uz * N[2]), cd = clamp((c - b.c[i]) / h, -14, 14); b.c[i] = c; b.on[i] = c > 0 ? 1 : 0; if (c <= 0) continue;
        // 懸吊：彈簧＋阻尼（撞得越快阻尼越不再增加，和真的避震器一樣），到底之後變很硬
        const over = max(0, c - P.tr); let F = P.k * c + over * P.k * 14 + (cd > 0 ? P.d[0] : P.d[1]) * cd / (1 + abs(cd) / 2.4) + (over > 0 ? cd * P.d[0] * 2.5 : 0); F = clamp(F, 0, m * 130); if (F <= 0) continue; load += F; hit = max(hit, over);
        const dn = fx * N[0] + fy * N[1] + fz * N[2]; let tx = fx - N[0] * dn, ty = fy - N[1] * dn, tz = fz - N[2] * dn; const l = 1 / (hypot(tx, ty, tz) || 1); tx *= l; ty *= l; tz *= l; const rx = N[1] * tz - N[2] * ty, ry = N[2] * tx - N[0] * tz, rz = N[0] * ty - N[1] * tx, a = i ? (P.edge ? -dl * .6 : 0) : dl, ca = cos(a), sa = sin(a), dx = tx * ca + rx * sa, dy = ty * ca + ry * sa, dz = tz * ca + rz * sa, ex = rx * ca - tx * sa, ey = ry * ca - ty * sa, ez = rz * ca - tz * sa;
        const vl = b.vx * dx + b.vy * dy + b.vz * dz, vt = b.vx * ex + b.vy * ey + b.vz * ez + b.wy * s * ca; let Fl = -clamp(vl * 3, -1, 1) * crr * F, Ft = -P.C * F * vt / max(abs(vl), 2.6);
        if (i && P.power) Fl += this.drive(vl) * (b.on[0] ? 1 : .8); else if (P.push && !P.power && vl < 7) Fl += P.push / 2; if (brake) Fl -= clamp(vl, -1, 1) * F * mu * (i ? .82 : .5); if (P.edge) Fl -= clamp(vl, -1, 1) * abs(Ft) * .05;
        // 摩擦圓：加速、煞車、過彎共用同一份抓地力，用完就開始滑
        const lim = mu * F, tot = hypot(Fl, Ft); if (tot > lim) { slip = max(slip, tot / lim - 1); Fl *= lim / tot; Ft *= lim / tot; } const wx = N[0] * F + dx * Fl + ex * Ft, wy = N[1] * F + dy * Fl + ey * Ft, wz = N[2] * F + dz * Fl + ez * Ft;
        Fx += wx; Fy += wy; Fz += wz; Tp += s * (wx * ux + wy * uy + wz * uz) + (P.hc - c) * (wx * fx + wy * fy + wz * fz); Ty += s * (wx * cy - wz * sy); lat += Ft; b.n = N;
      }
      const on = load > 0; b.load += (load / m - b.load) * .06; this.load = max(4, b.load); b.lat += (lat / m - b.lat) * .05; b.slip += (min(1, slip) - b.slip) * .08;
      if (on) { // 人用身體平衡：抬前輪、翹後輪超過一點就往回壓；車尾甩出去時扭腰拉回來（煞車甩尾時放鬆一點）
        Ty += P.Iy * (past(beta, .06) * (brake ? 9 : P.edge ? 42 : 20) - (b.wy - v * this.kap) * 3.5);
        const e = wrap(b.pit - this.pitchOf(b.yaw, b.n)); Tp -= (near0(e, .3) * 2600 + b.wp * 60 + e * 260) * P.I / 14; if (b.air > .22) this.touch(b.air); b.air = 0; this.spinOff();
        if (hit > .09 && b.vy < 0 && this.t - (this.bang || -9) > .5) { this.bang = this.t; this.shake = max(this.shake, 12); S.thud(); this.haptic(HP.dull()); }
      } else this.fly(h);
      b.vx += Fx / m * h; b.vy += Fy / m * h; b.vz += Fz / m * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.wp += Tp / P.I * h; b.wy += Ty / P.Iy * h; b.pit += b.wp * h; b.yaw += b.wy * h; const g = L.base(b.x, b.z) + .3; if (b.y < g) { b.y = g; if (b.vy < 0) b.vy = 0; }
      // 倒向彎內：側向力和重力平衡的角度（真的騎車就是這個角度）
      const to = on ? Math.atan(clamp(b.lat / max(6, this.load), -1.5, 1.5)) : (this.in || 0) * .35; b.rol += (to - b.rol) * (1 - exp(-h * (on ? 11 : 4)));
      if (P.edge && b.vx * sy + b.vz * cy < -1 && on) { b.yaw = wrap(b.yaw + PI); b.pit = -b.pit; b.sw *= -1; } // 轉半圈落地：倒滑，另一隻腳在前
      this.side();
    }
    // 引擎／踩踏：低速受扭力限制、高速受功率限制，接近極速漸漸沒力
    drive(v) { const P = this.P, u = max(v, 1.5); if (this.id === 'moto') { const th = this.throttle = this.hold_ ? 1 : v < 9 ? .55 : v < 15 ? .16 : -.12; return th * min(P.push, P.power / u) * (th > 0 ? max(0, 1 - (v / P.vmax) ** 6) : 1); } return this.hold_ ? 0 : min(P.push, (P.power + this.rpm * 6) / u) * (1 - sm(11, 15, v)); }
    // 空中：轉體、翻滾。蹲低縮起來轉得更快（角動量守恆），放開就自己對準落地的坡面
    fly(h) {
      const b = this.b, P = this.P, fast = 1 + .45 * b.tuck, st = this.in || 0, dir = atan2(b.vx, b.vz), L = this.land; b.air += h; if (this.twirl) { const w = this.twirl.k * P.spin * fast * (.82 + .42 * (this.twirl.p ?? .5)); b.wy += clamp(w - b.wy, -30 * h, 30 * h); this.twirl.left -= abs(b.wy) * h; if (this.twirl.left < .35) this.twirl = null; } else if (abs(st) > .3) b.wy += clamp(st * P.spin * fast - b.wy, -17 * h, 17 * h);
      else { const n = P.edge || this.kind === 'skate' ? PI : 2 * PI, e = dir - b.yaw, r = e - n * round(e / n); b.wy += clamp(clamp(r * 5.5, -5, 5) - b.wy, -26 * h, 26 * h); } b.spin += b.wy * h;
      if (b.flip) { b.wp += clamp(b.flip * P.flip * fast * (.86 + .34 * (this.flipK ?? .5)) - b.wp, -42 * h, 42 * h); b.flipped += b.wp * h; if (abs(b.flipped) > 2 * PI - .75) b.flip = 0; } else if (abs(this.tilt) > .35 && b.air > .15) b.wp += clamp(this.tilt * P.flip * .8 * fast - b.wp, -22 * h, 22 * h);
      else { const e = wrap((L ? L.pit : -.2) - b.pit); b.wp += clamp(clamp(e * 6, -5.5, 5.5) - b.wp, -30 * h, 30 * h); } b.turns += b.wp * h;
    }
    spinOff() { const b = this.b; b.spin = b.turns = 0; b.flip = 0; this.twirl = null; }
    // 落地：角度對不對、撞得多重
    touch(air) {
      const b = this.b, P = this.P, n = b.n, vn = -(b.vx * n[0] + b.vy * n[1] + b.vz * n[2]), half = P.edge || this.kind === 'skate' ? PI : 2 * PI, y = b.yaw - atan2(b.vx, b.vz), ey = abs(y - half * round(y / half)), ep = abs(wrap(b.pit - this.pitchOf(b.yaw, n))), go = hypot(b.vx, b.vz) > 4; b.wp *= .25; b.wy *= .15;
      if (!this.safe && (ep > .95 || (ey > .95 && go) || vn > 13.5)) return this.crash(vn > 13.5 ? '摔太重' : '沒站穩'); const spin = round(abs(b.spin) / PI) * 180, flip = round(abs(b.turns) / (2 * PI)), clean = ep < .24 && ey < .26 && vn < 8, hard = clamp((vn - 2) / 9, 0, 1); this.stat.air = max(this.stat.air, air);
      if (air > .95 || spin || flip) { const nm = [flip ? ['', '', '雙', '三', '四'][min(4, flip)] + (b.turns > 0 ? '後空翻' : '前空翻') : '', spin ? spin + ' 轉體' : '', b.grab ? '抓板' : ''].filter(Boolean).join('＋') || (air > 1.5 ? '大飛躍' : '騰空'), p = round((air * 22 + spin / 180 * 30 + flip * 95) * (b.grab ? 1.25 : 1) * (clean ? 1.35 : 1)); this.stat.tricks++; this.stat.best = max(this.stat.best, p); this.gain(p, clean ? '完美 ' + nm : nm, 320, clean ? GOLD : '#fff', 44); if (clean) S.good(); }
      b.grab = false; this.shake = max(this.shake, 3 + hard * 17); if (hard > .35) { this.freeze(.02 + hard * .04); S.thud(); } else S.noise(.12, 420, .25 + hard); this.haptic([[25, 60, .35 + hard * .6, 180, .3 + hard * .5], [40, 48, .2 + hard * .5, 110, .15], [40, 45, hard * .3, 90, .05]]); if (vn > 9.5) { const k = 1 - (vn - 9.5) * .06; b.vx *= k; b.vz *= k; } this.onLand(hard, clean, air);
    }
    // 街道兩側的牆：斜擦＝刮出火花，直直撞＝摔
    side() {
      const L = this.L, w = L.sides; if (!w || this.safe > .2) return; const b = this.b, t = L.tk(b.z), yaw = this.road(b.z), cx = cos(yaw), off = (b.x - t[0]) * cx, e = off > 0 ? 1 : -1, lim = t[2] + .12; if (abs(off) < lim) return; const a = w[e > 0 ? 1 : 0]; let k = this.si; while (k > 0 && a[k] && a[k][0] > b.z) k--; while (k < a.length - 1 && a[k][1] < b.z) k++; this.si = k; if (!a[k] || b.z < a[k][0] || b.z > a[k][1] || b.y > t[1] + 6) return;
      const nx = cx * e, nz = -sin(yaw) * e, vn = b.vx * nx + b.vz * nz; b.x = t[0] + e * lim / cx; if (vn <= 0) return; if (vn > 6.5) return this.crash('撞牆'); b.vx -= nx * vn * 1.3; b.vz -= nz * vn * 1.3; const k2 = 1 - min(.2, vn * .035); b.vx *= k2; b.vz *= k2; if (vn > .7 && this.t - (this.scraped || -9) > .12) { this.scraped = this.t; this.shake = max(this.shake, 4 + vn * 2); S.noise(.12, 1800, .35); this.haptic([[25, 150, .6, 420, .8], [25, 90, .3, 300, .3]]); this.onScrape([b.x + nx * .3, b.y - .3, b.z], [-nx, .4, -nz], vn); }
    }
    // 樹、石頭：只看附近那幾個
    touchSolids() {
      const a = this.L.solids, b = this.b; if (!a.length) return; let lo = 0, hi = a.length; while (lo < hi) { const m = lo + hi >> 1; if (a[m][1] < b.z - 3) lo = m + 1; else hi = m; }
      for (let i = lo; i < a.length && a[i][1] < b.z + 3; i++) { const o = a[i], dx = o[0] - b.x, dz = o[1] - b.z, d = hypot(dx, dz), R = o[2] + .32; if (d > R + 1.3) continue; const y = this.L.h(o[0], o[1]) + o[4]; if (b.y - .75 > y) { if (d < R + .4 && !o.jump && b.air > .2) { o.jump = 1; this.gain(24, '飛越', 440, CYAN, 34); } continue; }
        if (d < R) { const nx = -dx / (d || 1), nz = -dz / (d || 1), vn = -(b.vx * nx + b.vz * nz); if (vn > 5 && !this.safe) return this.crash(o[3] ? '撞石頭' : '撞樹', [o[0], b.y, o[1]]); b.x = o[0] + nx * R; b.z = o[1] + nz * R; if (vn > 0) { b.vx += nx * vn * 1.3; b.vz += nz * vn * 1.3; } } else if (!o.seen && dz < 0 && this.v > 11) { o.seen = 1; this.gain(12, '擦身', 450, CYAN, 32); this.haptic(HP.graze()); S.whoosh(.9, clamp(dx, -1, 1)); this.onNear([o[0], b.y, o[1]], sign(dx)); } }
    }
    // 金幣：直線、弧線，跳台上方有一道拋物線
    lay() {
      const L = this.L, o = [], R = root.Terrain ? root.Terrain.rng((L.s.seed || 1) + 5) : Math.random; for (const m of this.kicks) { const t = L.tk(m.end - 1), a = this.road(m.end), up = atan2(m.h * 1.15, m.end - m.z) - .14, v = 15, y0 = L.h(t[0], m.end - 1) + 1.1; for (let i = 0; i < 6; i++) { const q = .12 + i * .16, d = v * cos(up) * q; o.push({ x: t[0] + sin(a) * d, y: y0 + v * sin(up) * q - G0 / 2 * q * q, z: m.end - 1 + cos(a) * d }); } }
      for (let z = 70; z < this.goal - 40; z += 42 + R() * 46) { if (this.kicks.some((m) => z > m.z - 26 && z < m.end + 30)) continue; const e = (R() - .5) * 1.3, w = (R() - .5) * .7; for (let i = 0; i < 6; i++) { const q = z + i * 3, t = L.tk(q), x = t[0] + (e + w * sin(i * .7)) * max(.6, t[2] - .7); o.push({ x, y: L.h(x, q) + .95, z: q }); } }
      // 捷徑的線索：一排金幣照著主路走，最後一枚偏到岔口裡；斷口上方也有一道，看得出要跳
      const c = L.s.cut; if (c) { const at = ([x], z, up = .95) => o.push({ x, y: L.h(x, z) + up, z }); for (let i = o.length; i--;) if (o[i].z > c.z - 28 && o[i].z < c.z + 24) o.splice(i, 1); for (let i = 0; i < 5; i++) at(L.tk(c.z - 20 + i * 4), c.z - 20 + i * 4); at(c.at(c.z + 15), c.z + 15); const [g0, g1] = c.gap, y0 = c.at(g0 - 1)[1] + 1.1; for (let i = 0; i < 4; i++) { const k = i / 3, z = g0 - 1 + k * (g1 - g0 + 1); o.push({ x: c.at(z)[0], y: y0 + 4 * k * (1 - k) * .9 - k * 1.3, z }); } }
      return o.sort((p, q) => p.z - q.z);
    }
    pick() { const b = this.b; for (const o of this.coins) { if (o.z > b.z + 3) break; if (o.got || o.z < b.z - 3) continue; if (hypot(o.x - b.x, (o.y - b.y) * .8, o.z - b.z) < 1.35) { o.got = this.t; this.score += 8; this.flow = min(1, this.flow + .022); this.tone_ = this.t - (this.coinT || -9) < .5 ? min(9, (this.tone_ || 0) + 1) : 0; this.coinT = this.t; S.tone(880 * 2 ** (this.tone_ / 12), .09, { type: 'triangle', vol: .26 }); this.haptic(HP.pick()); this.onCoin([o.x, o.y, o.z]); } } }
    crash(why, p) { if (this.down > 0 || this.done) return; const b = this.b; this.fail(why); this.down = 1.5; this.boom = { x: b.x, y: b.y, z: b.z, vx: b.vx * .62 + rand(-1, 1), vy: max(b.vy * .2, 0) + 2.6 + this.v * .07, vz: b.vz * .62, a: 0, w: 5 + this.v * .25, yaw: b.yaw }; if (p) { this.boom.vx *= -.25; this.boom.vz *= -.25; } S.thud(); this.onCrash([b.x, b.y - .4, b.z], this.v || 0); }
    // 摔出去：身體滾，撞地彈一下；然後回到路上
    tumble(dt) { const o = this.boom; this.down -= dt; for (let i = 0; i < 4; i++) { const h = dt / 4; o.vy -= G0 * h; o.x += o.vx * h; o.y += o.vy * h; o.z += o.vz * h; o.a += o.w * h; const g = this.L.h(o.x, o.z) + .35; if (o.y < g) { o.y = g; if (o.vy < -2) { S.thud(); this.haptic(HP.dull()); } o.vy = abs(o.vy) * .32; const k = exp(-h * 5); o.vx *= k; o.vz *= k; o.w *= k; } } if (this.down <= 0) this.reset(); }
    reset() { const b = this.b, L = this.L, P = this.P, z = this.cut ? this.cut.z - 2 : clamp((this.boom ? this.boom.z : b.z) - 2, 8, this.goal), m = this.stair(z), z1 = m ? m.end + 1 : z, t = L.tk(z1); this.cut = null; const yaw = this.road(z1); this.boom = null; this.down = 0; this.safe = 1.8; Object.assign(b, { x: t[0], z: z1, y: L.h(t[0], z1) + P.hc, vx: sin(yaw) * 8, vy: -1, vz: cos(yaw) * 8, yaw, pit: this.pitchOf(yaw, this.slope(t[0], z1)), rol: 0, wy: 0, wp: 0, c: [0, 0], air: 0, slip: 0, lat: 0 }); this.spinOff(); this.wantPop = -9; }
    // 聲音和手把：路面、風、引擎都照速度和載重變
    voice(dt, input) {
      const b = this.b, v = this.v || 0, on = b.air < .06, r = clamp(v / 22, 0, 1.3), st = this.stair(b.z), g = clamp(b.slip, 0, 1); this.air(hypot(b.vx, b.vy, b.vz), b.air > .1 ? 1.25 : 1); this.bite = (this.bite || 0) + dt * (6 + v * .9) * (st ? 1.25 : 1); const tick = this.bite % 1 < .5 ? 1 : 0;
      if (on) { const rough = this.name === 'stone' ? .16 : this.name === 'dirt' ? .22 : this.name === 'grass' ? .3 : .12; if (S.air) S.air('road', this.name === 'snow' || this.name === 'powder' ? 1500 + abs(b.lat) * 140 : 260 + v * 9, clamp(r * (rough + abs(b.lat) * .012 + g * .4), 0, .5), .9); if (this.hum) this.hum(48 + v * 2, (st ? tick * .75 : rough * r * (.4 + tick * .5)) + g * tick * .5, 190 + v * 6, rough * r * .4 + g * .35 + min(.3, abs(b.lat) * .02)); if (st && tick && !this.tk0) { S.tone(90, .05, { to: 50, type: 'sine', vol: .35 }); this.shake = max(this.shake, 5); } this.tk0 = tick; if (g > .35) this.shake = max(this.shake, 3 + g * 4); }
      if (this.id === 'moto') { const gear = min(4, floor(v / 6.5)), rev = clamp(.35 + (v - gear * 6.5) / 6.5 * .5 + (on ? 0 : .3) + (this.throttle > 0 ? .1 : 0), .3, 1.15); if (gear !== this.gear) { this.gear = gear; if (v > 3) S.noise(.05, 700, .2); } this.rev = lerp(this.rev || .4, rev, 1 - exp(-dt * 14)); S.hum('moto', 46 + this.rev * 88, .07 + (this.throttle > 0 ? .06 : 0)); S.hum('moto2', (46 + this.rev * 88) * 2.02, .03 + (this.throttle > 0 ? .035 : 0), 'square'); } else if (this.id === 'mtb' && on && this.hold_ === false && v > 11) { this.pawl = (this.pawl || 0) + dt * v * 3; if (this.pawl > 1) { this.pawl %= 1; S.noise(.012, 4200, .05); } }
      if (input.boost && b.air > .3) b.grab = true;
    }
    hud(c) {
      super.hud(c); const b = this.b; if (!b || this.phase === 'pick') return; this.gauge(c, (this.v || 0) * 3.6, 'km/h'); const k = clamp((b.z - this.z0) / (this.goal - this.z0), 0, 1); box(c, W - 26, 190, 8, 380, 4, 'rgba(6,10,20,.45)'); box(c, W - 26, 190, 8, max(8, 380 * k), 4, MINT); text(c, '🏁', W - 22, 590, 24); text(c, `${round(b.y - this.P.hc)} m`, W - 40, 690, 26, CYAN, 'right');
      if (this.ghost && root.Ghost.on && this.hold <= 0 && !this.done) { const d = this.ghost.when(b.z) - this.clk, s = abs(d).toFixed(1); text(c, s === '0.0' ? '和最佳同速' : d > 0 ? `領先 ${s} 秒` : `落後 ${s} 秒`, W / 2, 118, 34, s === '0.0' ? '#fff' : d > 0 ? MINT : '#ffb52e'); }
      if (b.air > .5) text(c, `滯空 ${b.air.toFixed(1)}`, W / 2, 560, 30, CYAN); if (this.t < 26 && this.hold <= 0 && this.time > this.total - 9) text(c, this.hint(), W / 2, 190, 32, GOLD);
    }
    hint() { const p = this.pads, late = this.time < this.total - 4.5; return this.id === 'board' ? (late ? (p ? '空中往上、往下揮翻跟斗，左右揮轉體' : '空中 ↑ ↓ 翻跟斗、← → 轉體') : p ? '左右斜轉彎，按住扳機蹲低、放開起跳' : '← → 轉彎，按住 Shift 蹲低、放開起跳') : this.id === 'mtb' ? (late ? (p ? '往上揮跳起來，空中再揮就翻一圈' : 'W 跳，空中 ↑ ↓ 翻跟斗') : p ? '左右斜轉彎，扳機煞車甩尾' : '← → 轉彎，Shift 煞車甩尾') : late ? (p ? '往上揮跳起來，進彎先放油門' : 'W 跳，進彎先放開 Shift') : p ? '按住扳機催油門，左右斜轉彎' : '按住 Shift 催油門，← → 轉彎'; }
  }
  const ceil5 = (v) => Math.ceil(v / 5) * 5;

  Object.assign(root.Kit, { Wild, Down, GEAR, WILD: { G0, HZ, lerp, sm, wrap, box, GOLD, CYAN, MINT, RED, ceil5, LIST } });
})(window);
