// 法師塔：第一人稱魔法塔防＋肉鴿抽法術。怪從東南西北四條路來，鏡頭跟著法杖轉，塔頂和四座浮台之間可以瞬移
// 開局選流派，之後每波抽牌；沒抽到的法術放不出來。每個法術有自己的動作，資料在 js/arcana.js
// 座標：塔在原點，x 右、z 往北（公尺）。角度 0＝北、90＝東。這裡只有規則，畫面在 js/3d/mage3d.js
(function (root) {
  'use strict';
  const { BladeGame, text, emoji, rand, pick, clamp, W, H } = root.Kit, S = root.Sound, { HAPTICS } = root.HapticsLib;
  const DEG = 180 / Math.PI, lerp = (a, b, k) => a + (b - a) * k, asin = (v) => Math.asin(clamp(v, -1, 1)) * DEG, wrap = (a) => ((a % 360) + 540) % 360 - 180;
  const NEAR = 6, FAR = 30, GATE = 3, SPAWN = 35, { SCHOOLS, SPELLS, RELICS, SLOTS, WAVES, PICKS, FOCUS } = root.Arcana;
  const CAST = { raise: 38, hold: .12, full: 1.25, force: .65, span: [35, 120], r: [1.75, 2.75], dmg: [15, 48], snap: 1.7 }; // raise：手舉過幾度開始詠唱；force：遠近有幾成看力道，其餘看劈的幅度
  const LEVEL = { low: -36, high: 28, still: 120, sec: .8, near: 14 }; // 平舉詠唱：仰角範圍、每秒動不到幾度算停住、停幾秒、離怪幾度內算指到
  const WAG = { peak: 300, span: 16, gap: .5, n: 3 };                 // 快甩：每一下多快、多大、隔多久內要接上、來回幾下
  const SWEEP = { peak: 480, span: 62 }, CURL = { turn: 335, r: 7, slow: 95 }; // 大橫斬多快多大；畫圈要轉滿幾度、圈至少幾度大、多慢就算停筆
  const TWIST = { on: 42, off: 24, sec: .36, speed: 170, shake: 35, gap: .5 };            // 翻手腕：翻過幾度、停幾秒算數；靠重力量，不會飄
  const DUO = { hp: 2.2, more: 1.7, hold: 1.1, hen: 2.6, prank: 11, joint: 1.5, slots: 8 }; // 兩人：怪多壯、多幾隻；搶到鏡頭後幾秒內不能再搶；變雞幾秒、隔幾秒能再搗蛋；多久內接著放算合體；兩人共帶幾個法術
  const HEAVY = { meteor: 1, strike: 1.8, spike: 1.8, quake: 1.8, gale: 1.1 }, CRACK = { ...HEAVY, wall: 1.1, twister: 1.2, zap: .7, bliz: .9 }; // 重招打冰住的怪更痛；CRACK：對甲的效率，其餘 .5。每個體系都有辦法破甲
  const TURN = { dead: 18, gain: 5.5, max: 150, stick: 165 };         // 轉鏡頭：手往旁邊偏超過 dead 度開始轉，偏越多轉越快（度／秒）
  const PADS = [[0, 0], [6.2, 6.2], [6.2, -6.2], [-6.2, -6.2], [-6.2, 6.2]]; // 能站的地方：塔頂和四座浮台，浮台在兩條路中間
  // 妖怪：hp 血、v 每秒走幾公尺、hit 撞塔扣多少、p 分數
  const MOBS = {
    zombie: { s: '🧟', h: 1.9, hp: 26, v: 1.5, hit: 8, p: 10 }, wolf: { s: '🐺', h: 1.25, hp: 14, v: 2.9, hit: 6, p: 12 },
    ghost: { s: '👻', h: 1.7, hp: 22, v: 1.9, hit: 8, p: 16, thin: true }, // 圖騰打不到，怕雷
    caster: { s: '🧛', h: 2, hp: 24, v: 1.8, hit: 8, p: 22, caster: true }, // 停在遠處，對你腳下施咒
    guard: { s: '👺', h: 2.3, hp: 34, v: 1.25, hit: 14, p: 26, armor: true }, // 帶甲：先冰凍才打得破
    ogre: { s: '🐲', h: 3.6, hp: 170, v: .85, hit: 30, p: 90, boss: true },
    boss: { s: '👹', h: 4.6, hp: 430, v: .74, hit: 60, p: 200, boss: true },
  };
  const spot = (a, d, o = [0, 0]) => [o[0] + Math.sin(a / DEG) * d, o[1] + Math.cos(a / DEG) * d];
  // 四條彎路：第 l 條路上離塔 z 公尺、往路邊偏 off 公尺的位置
  const path = (l, z, off = 0) => { const x = Math.sin(z * .22 + l * 2) * 1.6 * clamp((z - 7) / 8, 0, 1) + off, a = l * Math.PI / 2, s = Math.sin(a), c = Math.cos(a); return [x * c + z * s, z * c - x * s]; };

  class Mage extends BladeGame {
    constructor() {
      super(1e9); Object.assign(this, { hp: 100, wave: 0, phase: 'rest', wait: 1.9, mobs: [], shots: [], bolts: [], fires: [], zones: [], totems: [], curses: [], up: { bolt: 1 }, queue: [], clock: 0, mana: 0, cd: { bolt: 0, blink: 0 }, cdMax: {}, casts: {}, stock: 1, refill: 0, last: null, kills: 0, over: 0, cards: null, picks: 0, rolls: 2, learn: [], tried: 0, sel: 1, key: 0, auto: null, yaw: 0, spin: 0, pad: 0, lane: 0, slowT: 0, ward: null, lastK: '', duo: null, own2: {}, hen: {}, prank: {}, holder: null, holdT: 0, aimYaw: 0, sels: {}, done: {}, grabs: { L: 0, R: 0 }, pranks: { L: 0, R: 0 }, kos: { L: 0, R: 0 }, joint: null, regen: 0 });
    }
    lv(k) { return this.up[k] || 0; }
    get label() { return this.phase === 'try' ? '練習' : this.wave ? `第 ${this.wave}／${WAVES} 波` : '選流派'; }
    get own() { return Object.keys(SPELLS).filter((k) => k !== 'bolt' && this.lv(k)); } // 帶著的法術（魔彈以外），順序就是數字鍵 1～6
    get slots() { return Math.max(1, this.lv('totem')); }
    get full() { return CAST.full * .78 ** this.lv('quick'); }
    get still() { return LEVEL.sec * .78 ** this.lv('quick'); }
    get me() { return PADS[this.pad]; }
    get live() { return this.phase === 'wave' || this.phase === 'try'; }
    // 兩人玩時，法術歸抽到的人；b 是哪支法杖（鍵盤沒有）。變成雞的什麼都放不出來
    can(k, b) { return this.lv(k) > 0 && !(b && this.duo && (this.hen[b.hand] > this.t || k !== 'bolt' && this.own2[k] !== b.hand)); }
    who(h) { return h === 'L' ? '1P' : '2P'; }
    // 共鳴：同體系的等級加起來夠多，整系變強
    tier(school) { let n = 0; for (const k in SPELLS) if (SPELLS[k].school === school) n += this.lv(k); return FOCUS.filter((v) => n >= v).length; }
    power(k) { return [1, 1.25, 1.55][this.tier(SPELLS[k].school)] * (this.lv('swap') && this.lastK && this.lastK !== k ? 1.3 : 1); }
    get size() { return 1 + this.lv('giant') * .14; }
    at(e, z = e.z) { return path(e.lane, z, e.off); }
    // 從玩家看過去：離正前方幾度（右為正）、多遠
    see([x, z]) { const X = x - this.me[0], Z = z - this.me[1]; return [wrap(Math.atan2(X, Z) * DEG - this.yaw), Math.hypot(X, Z)]; }
    pace(e) { return e.stun > 0 || e.post ? 0 : e.v * (e.ice > 0 ? .3 : 1) * (e.chill > 0 ? .5 : 1) * (this.slowT > 0 ? .35 : 1); }
    say(s, color, size = 46, y = 250) { this.pop(s, W / 2, y, color, size); }
    // ── 波次 ──
    nextWave() { this.wave++; this.phase = 'wave'; this.clock = 0; this.queue = root.Arcana.plan(this.wave, this.duo ? DUO.more : 1); const big = this.wave === WAVES || this.wave === WAVES / 2; this.say(this.wave === WAVES ? '最後一波！鬼王來了' : big ? '龍將帶隊！' : `第 ${this.wave} 波`, '#ffe45c', 64); S.go(); this.rumbleAll(big ? 70 : 180, .7, big ? 500 : 160); }
    spawn(kind, n, lane, quiet) {
      if (lane === undefined) lane = this.lane = (this.lane + pick([1, 2, 3])) % 4; const m = MOBS[kind], k = (m.boss ? 1 : 1 + Math.max(0, this.wave - 1) * .2) * (this.duo ? DUO.hp : 1);
      for (let i = 0; i < n; i++) this.mobs.push({ kind, ...m, hp: m.hp * k, max: m.hp * k, armor: m.armor ? 38 * k : 0, lane, off: m.boss ? 0 : (i % 2 ? .75 : -.55) * (n > 1 ? 1 : 0) + rand(-.15, .15), z: SPAWN + (i >> 1) * 1.5 + (i % 2) * .5, ice: 0, stun: 0, hurt: 0, spell: m.boss ? 9 : 1.2, casts: 0, seed: Math.random() });
      const a = this.see(path(lane, SPAWN))[0]; if (!quiet && Math.abs(a) > 45) { S.whoosh(.5, clamp(a / 60, -1, 1)); S.tone(210, .25, { to: 150 }); this.rumbleAll(90, .3, 120); } // 視野外出怪：聲音從那一邊來
    }
    // ── 抽牌：指左、中、右選，往下劈或扣扳機確定；搖桿往後推重抽 ──
    headcount() { this.cards = ['solo', null, 'duo']; this.phase = 'pick'; this.picks = 1; this.wait = 25; this.lockPick = .7; this.sel = 0; this.sels = {}; S.good(); } // 接著兩支手把：先問幾個人玩
    offer() { this.picks = this.duo ? 1 : PICKS[this.wave]; if (this.wave) this.hp = Math.min(100, this.hp + 8); this.deal(); }
    deal() { this.cards = root.Arcana.draw(this.up, { start: !this.wave, hp: this.hp, slots: this.duo ? DUO.slots : 0 }); this.done = {}; this.sels = {}; this.phase = 'pick'; this.wait = 18; this.lockPick = .7; this.sel = 1; this.curses = []; this.zones = []; S.good(); }
    card(id) { return root.Arcana.card(id, this.up); }
    reroll() { if (this.phase !== 'pick' || this.lockPick > 0 || this.rolls < 1 || this.duo === null && this.cards[1] === null || Object.keys(this.done).length) return; this.rolls--; this.deal(); this.say('重抽！', '#c9b6ff', 40, 540); S.whoosh(.6, 0); this.rumbleAll(200, .5, 90); }
    // 拿牌。b：誰拿的。兩人玩時三張攤在桌上，一人拿一張，先劈的先拿
    take(b, i = b && this.sels[b.hand] !== undefined ? this.sels[b.hand] : this.sel) {
      if (this.phase !== 'pick' || this.lockPick > 0) return; const id = this.cards[i], me = this.duo && b ? b.hand : null; if (!id) { if (me && !this.done[me]) { S.tick(); this.say('那張被拿走了！', '#ff9d6b', 36, 540); } return; } if (me && this.done[me]) return;
      if (id === 'solo' || id === 'duo') { this.duo = id === 'duo'; this.onTake(i); S.end(); this.rumbleAll(240, .7, 160); this.cards = null; this.phase = 'rest'; this.wait = .5; this.aimYaw = this.yaw = 0; return; }
      const q = this.card(id), was = q.k && SPELLS[q.k] ? this.tier(SPELLS[q.k].school) : 0; if (q.t === 'heal') this.hp = Math.min(100, this.hp + 35); else { this.up[q.k] = this.lv(q.k) + 1; if (q.t === 'new') { this.learn.push(q.k); if (this.duo) this.own2[q.k] = me || (this.own.filter((k) => this.own2[k] === 'L').length > this.own.filter((k) => this.own2[k] === 'R').length ? 'R' : 'L'); } if (q.k === 'totem') this.stock = this.slots; }
      this.say(`${me ? this.who(me) + '　' : ''}${q.icon} ${q.name}　${q.text}`, '#ffe45c', 44, me === 'R' ? 310 : 250); if (q.k && SPELLS[q.k] && this.tier(SPELLS[q.k].school) > was) this.say(`${SCHOOLS[SPELLS[q.k].school].name}系共鳴！傷害、冷卻都變強`, SCHOOLS[SPELLS[q.k].school].color, 40, 370); S.end(); this.rumbleAll(240, .7, 160); this.onTake(i);
      if (me) { this.done[me] = true; this.cards[i] = null; const other = me === 'L' ? 'R' : 'L'; if (!this.done[other] && this.blades[other]) { this.wait = Math.min(this.wait, 9); return; } } if (--this.picks > 0) return this.deal(); this.cards = null; this.practice();
    }
    // 時間到還沒選：替還沒拿的人拿
    timeout() { if (!this.duo) return this.take(null, this.cards[this.sel] ? this.sel : this.cards.findIndex((c) => c)); for (const h of ['L', 'R']) if (this.phase === 'pick' && !this.done[h]) this.take({ hand: h }, this.cards.findIndex((c) => c)); }
    // 抽到新法術：眼前站兩隻木頭怪，照示範放一次才開打。放不出來，等一下或搖桿往後推就跳過
    practice() {
      this.mobs = []; this.zones = []; this.fires = []; this.shots = []; this.tried = 0; const k = this.learn[0]; if (!k) { this.phase = 'rest'; this.wait = 1.4; for (const q in this.cd) this.cd[q] = 0; return; }
      this.phase = 'try'; this.wait = 16; this.cd[k] = 0; const l = (Math.round(this.yaw / 90) + 4) % 4; for (const [z, off] of k === 'shock' ? [[7, -.8], [8, .8]] : [[12, -.8], [13, .8]]) { this.spawn('zombie', 1, l, true); Object.assign(this.mobs[this.mobs.length - 1], { z, off, v: 0, dummy: true, hp: 40, max: 40 }); }
      const [x, z] = path(l, 12), a = Math.atan2(x - this.me[0], z - this.me[1]) * DEG; this.turnTo = a;
    }
    mark(k, b) { if (this.duo) { const h = b ? b.hand : this.own2[k]; if (h) this.kos[h]++; } this.casts[k] = (this.casts[k] || 0) + 1; if (this.phase === 'try' && k === this.learn[0] && !this.tried) { this.tried = this.t; this.wait = 1.7; this.say(`學會 ${SPELLS[k].name}！`, '#ffe45c', 56, 300); S.good(); this.rumbleAll(220, .8, 200); } }
    // 能不能放：還在冷卻就講一聲
    ready(k, b) { if (this.over || this.phase === 'pick' || !this.can(k, b)) return false; if (this.cd[k] > 0) { if (this.cd[k] > .4 && this.t - (this.nag || -9) > 1) { this.nag = this.t; this.say(`${SPELLS[k].name}還沒好`, '#9fd4ff', 28, 540); S.tick(); } return false; } return true; }
    // 放法術的共同手續：冷卻、共鳴、魔力滿了就超載。不能放回傳 null
    pay(k, b) {
      if (!this.ready(k, b)) return null; const T = this.tier(SPELLS[k].school); let m = this.power(k), size = this.size, big = this.mana >= 1; if (big) { this.mana = 0; m *= 1.8; size *= 1.25; this.say(`${this.duo && b ? this.who(b.hand) + ' 搶到魔力！' : ''}超載・${SPELLS[k].name}！`, '#ffb13c', 60, 210); this.shake = Math.max(this.shake, 8); }
      m *= this.team(k, b); this.cdMax[k] = SPELLS[k].cd * [1, .85, .72][T] * .86 ** this.lv('focus') * (k === 'shock' && this.lv(k) > 1 ? .8 : 1); this.cd[k] = this.lv('echo') && Math.random() < .2 ? .3 : this.cdMax[k]; this.lastK = k; this.mark(k, b); return { m, size, big, L: this.lv(k) };
    }
    // 合體：隊友剛放完，馬上接一個不同體系的，更痛
    team(k, b) { if (!this.duo || !b) return 1; const j = this.joint; this.joint = { h: b.hand, school: SPELLS[k].school, t: this.t }; if (!j || j.h === b.hand || j.school === SPELLS[k].school || this.t - j.t > DUO.joint || this.phase !== 'wave') return 1; this.joint = null; this.score += 10; this.say(`合體！${SCHOOLS[j.school].icon}＋${SPELLS[k].icon}　+10`, '#ff9df0', 46, 340); S.good(); return 1.5; }
    // 離所指方向最近的怪
    near(az, m = 14, far = 27) { let best = null; for (const e of this.mobs) { if (e.gone) continue; const [a, d] = this.see(this.at(e)), q = Math.abs(wrap(a - az)); if (d < far && q < m) { m = q; best = e; } } return best; }
    // ── 法術。az 一律是「離鏡頭正前方幾度」 ──
    // 魔彈：飛向最靠近所指方向的怪
    bolt(az, power, b) {
      const slot = this.duo && b ? 'bolt' + b.hand : 'bolt'; if (this.cd[slot] > 0 || this.over || this.phase === 'pick') return; if (b && this.hen[b.hand] > this.t) { this.onCluck(b); S.tone(700, .08, { to: 1100 }); this.cd[slot] = .3; return; } this.cd[slot] = .26; const P = this.power('bolt'); this.lastK = 'bolt'; this.mark('bolt'); const near = this.mobs.filter((e) => !e.gone).map((e) => { const [a, d] = this.see(this.at(e)); return [Math.abs(wrap(a - az)) - (e.boss ? 5 : 0), d, e]; }).filter((q) => q[0] < 13 && q[1] < 34).sort((p, q) => p[0] + p[1] * .15 - q[0] - q[1] * .15);
      for (let i = 0; i < this.lv('bolt'); i++) { const q = near[i] || near[0], p = spot(this.yaw + az, 22, this.me); this.bolts.push({ e: q ? q[2] : null, p, t: -.09 * i, T: .14 + (q ? q[1] : 22) * .011, dmg: (7 + 7 * power) * P, b, i }); }
      S.tone(760 - power * 260, .08 + power * .1, { to: 1500 }); S.whoosh(.1 + power * .7, 0); this.blow(power * .7, null, { b, buzz: HAPTICS.punch, stop: 0 }); this.onBolt(this.bolts[this.bolts.length - 1]);
    }
    // 流星：k 0～1＝遠近，hold＝詠唱幾秒
    meteor(az, k, hold, b) {
      if (!this.can('meteor', b) || this.over || this.phase === 'pick') return; const L = this.lv('meteor'), c = clamp((hold - CAST.hold) / (this.full - CAST.hold), 0, 1), storm = c >= 1 && this.mana >= 1, d = lerp(NEAR, FAR, k), T = .4 + d * .013; let [x, z] = spot(this.yaw + clamp(az, -44, 44), d, this.me), best = null, near = CAST.snap;
      for (const e of this.mobs) { const [ex, ez] = this.at(e, Math.max(GATE, e.z - this.pace(e) * T)), q = Math.hypot(ex - x, ez - z); if (q < near) { near = q; best = [ex, ez]; } } if (best) { x = lerp(x, best[0], .6); z = lerp(z, best[1], .6); } // 差一點就幫忙靠過去；算的是落下時牠會在哪
      const r = lerp(...CAST.r, c) * this.size * (L > 1 ? 1.18 : 1), dmg = lerp(...CAST.dmg, c) * (L > 1 ? 1.4 : 1) * this.power('meteor') * this.team('meteor', b); this.lastK = 'meteor'; this.mark('meteor'); this.last = { x, z, t: this.t, k }; this.shots.push({ x, z, t: 0, T, r, dmg, c, b, main: true });
      if (storm) { this.mana = 0; this.say('隕石雨！', '#ffb13c', 72, 210); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + rand(-.3, .3), q = rand(2.5, 5.5); this.shots.push({ x: x + Math.cos(a) * q, z: z + Math.sin(a) * q, t: -.12 * (i + 1), T, r: r * .8, dmg: dmg * .8, c: .8, b }); } }
      S.whoosh(.4 + c * .6, 0); S.tone(180 + c * 60, .3, { to: 70 }); this.feel(b, HAPTICS.cut(.3 + c * .7)); this.onCast(this.shots[this.shots.length - 1], c);
    }
    // 火牆：橫在路上。f 力道＝遠近，會往最近那群怪的前面靠
    wall(az, f, b) {
      const q = this.pay('wall', b); if (!q) return; const e = this.near(az, 16), d = e ? lerp(lerp(7, 20, f), Math.max(5, this.see(this.at(e))[1] - 1.5), .65) : lerp(7, 20, f), [x, z] = spot(this.yaw + az, d, this.me); this.zones.push({ k: 'wall', x, z, A: this.yaw + az, w: (q.L > 1 ? 5.2 : 4) * q.size, dps: 17 * q.m, t: 0, life: q.L > 1 ? 7.5 : 5.5, v: q.L > 2 ? 1.5 : 0 });
      S.noise(.6, 500, .5); S.tone(120, .5, { to: 260 }); this.feel(b, HAPTICS.cut(.9)); this.onWall(this.zones[this.zones.length - 1]);
    }
    // 冰封：指的方向一整片
    ice(az, b) {
      const q = this.pay('ice', b); if (!q) return; const w = (q.L > 1 ? 23 : 16) * q.size, reach = 27; let n = 0;
      for (const e of this.mobs) { const [a, d] = this.see(this.at(e)); if (Math.abs(wrap(a - az)) < w && d < reach) { e.ice = (e.boss ? 1.6 : 3.4) + (q.L - 1) * .7 + (q.big ? 1.5 : 0); this.hurt(e, 6 * q.m, 'ice'); n++; } }
      S.noise(.4, 2600, .35); S.tone(1200, .3, { to: 500 }); this.feel(b, HAPTICS.clang(.3)); if (n) this.say(`冰住 ${n} 隻`, '#9fe6ff', 36, 540); this.onIce(az, w, reach, n);
    }
    // 暴風雪：以自己為中心的一大圈
    bliz(b) { const q = this.pay('bliz', b); if (!q) return; const [x, z] = this.me; this.zones.push({ k: 'bliz', x, z, r: (q.L > 1 ? 16 : 13) * q.size, dps: 7.5 * q.m, t: 0, life: q.L > 1 ? 7 : 5, freeze: q.L > 2 }); S.noise(1.2, 1800, .4); S.tone(900, .8, { to: 300 }); this.feel(b, HAPTICS.boom()); this.onBliz(this.zones[this.zones.length - 1]); }
    // 雷鏈：正面一大片，近的先電。冰住的會導電、幽靈怕雷
    zap(az, b) {
      const q = this.pay('zap', b); if (!q) return; const l = this.mobs.filter((e) => !e.gone).map((e) => [...this.see(this.at(e)), e]).filter(([a, d]) => Math.abs(wrap(a - az)) < 40 && d < 24 * q.size).sort((p, o) => p[1] - o[1]).slice(0, q.L > 1 ? 6 : 4); let from = null, n = 0;
      for (const [, , e] of q.L > 2 ? [...l, ...[...l].reverse()] : l) { if (e.gone) continue; this.onZap(from, e); from = this.at(e); if (!e.boss) e.stun = Math.max(e.stun, .5); if (this.hurt(e, 17 * q.m * (e.ice > 0 ? 1.7 : 1), 'zap')) n++; }
      S.noise(.3, 3800, .5); S.tone(90, .35, { to: 45 }); this.feel(b, HAPTICS.clang(1)); this.shake = Math.max(this.shake, 9); if (n > 1) this.multi(n); if (!l.length) this.say('前面沒有怪', '#c9b6ff', 28, 540); this.onStorm(az, l.length);
    }
    // 落雷：前面最壯的那隻
    strike(az, b) {
      const q = this.pay('strike', b); if (!q) return; const l = this.mobs.filter((e) => { const [a, d] = this.see(this.at(e)); return !e.gone && Math.abs(wrap(a - az)) < 38 && d < 28; }).sort((p, o) => o.hp + (o.armor || 0) - p.hp - (p.armor || 0)).slice(0, q.L > 2 ? 3 : 1); let n = 0;
      for (const e of l) { const [x, z] = this.at(e), d = 50 * q.m * (q.L > 1 ? 1.45 : 1); this.onStrike(x, z, e); if (!e.boss) e.stun = 1; for (const o of this.mobs) if (o !== e && !o.gone) { const [X, Z] = this.at(o); if (Math.hypot(X - x, Z - z) < 2 * q.size && this.hurt(o, d * .4, 'strike')) n++; } if (this.hurt(e, d, 'strike')) n++; }
      S.thud(); S.noise(.5, 3000, .6); S.tone(70, .5, { to: 35 }); this.feel(b, HAPTICS.boom()); this.shake = Math.max(this.shake, 15); if (n > 1) this.multi(n); if (!l.length) this.say('前面沒有怪', '#c9b6ff', 28, 540);
    }
    // 龍捲風：往外走，把碰到的怪捲在一起帶走；穿過火牆就變火龍捲
    twister(az, b) { const q = this.pay('twister', b); if (!q) return; for (const o of q.L > 2 ? [-13, 13] : [0]) { const [x, z] = spot(this.yaw + az + o, 4, this.me); this.zones.push({ k: 'twister', x, z, A: this.yaw + az + o, v: 4.4, r: (q.L > 1 ? 3.3 : 2.6) * q.size, dps: 15 * q.m, t: 0, life: q.L > 1 ? 5.5 : 4.4 }); } S.noise(1, 700, .5); S.whoosh(1, 0); this.feel(b, HAPTICS.boom()); this.onTwister(); }
    // 震波：把身邊的推開，也震散腳下的詛咒
    shock(b) { const q = this.pay('shock', b); if (!q) return; const n = this.burst(this.me, (q.L > 1 ? 14 : 11) * q.size, (q.L > 2 ? 24 : 9) * q.m, q.L > 2 ? 2.2 : 1.1, 'shock'), c = this.curses.length; this.curses = []; this.feel(b, HAPTICS.boom()); this.say(c ? '震散詛咒！' : n ? `震開 ${n} 隻` : '震波', '#c9ffe6', 38, 540); }
    burst(p, R, d, stun, how) { let n = 0; for (const e of this.mobs) { const [x, z] = this.at(e); if (e.gone || Math.hypot(x - p[0], z - p[1]) > R) continue; n++; e.z = Math.min(SPAWN, e.z + (e.boss ? 1.5 : 6)); e.stun = Math.max(e.stun, e.boss ? .4 : stun); this.hurt(e, d, how); } S.thud(); S.noise(.5, 240, .6); this.shake = Math.max(this.shake, 14); this.onShock(R, p); return n; }
    // 風刃：一道往外飛的弧，切過整排
    gale(az, f, b) { const q = this.pay('gale', b); if (!q) return; for (const o of q.L > 2 ? [-20, 0, 20] : [0]) this.zones.push({ k: 'gale', x: this.me[0], z: this.me[1], A: this.yaw + az + o, d: 2, v: 27, reach: 19 * q.size, w: 19, dmg: 15 * (.55 + f * .8) * q.m * (q.L > 1 ? 1.4 : 1), hit: new Set(), t: 0, life: 2, b }); S.whoosh(1, 0); S.noise(.25, 1500, .4); this.feel(b, HAPTICS.cut(.4 + f * .6)); this.onGale(az, f); }
    // 石刺：從指的地方頂上來
    spike(p, b) {
      const q = this.pay('spike', b); if (!q) return; const e = this.mobs.map((o) => [Math.hypot(this.at(o)[0] - p[0], this.at(o)[1] - p[1]), o]).filter((o) => o[0] < 3).sort((a, o) => a[0] - o[0])[0]; if (e) p = this.at(e[1]); const r = (q.L > 1 ? 3 : 2.4) * q.size; let n = 0;
      for (const o of this.mobs) { const [x, z] = this.at(o); if (o.gone || Math.hypot(x - p[0], z - p[1]) > r + (o.boss ? .8 : 0)) continue; if (!o.boss) { o.stun = 1.3; o.air = .9; } if (this.hurt(o, 27 * q.m * (q.L > 1 ? 1.4 : 1), 'spike')) n++; }
      this.zones.push({ k: 'thorn', x: p[0], z: p[1], r, dps: q.L > 2 ? 6 * q.m : 0, slow: q.L > 2, t: 0, life: q.L > 2 ? 6 : 1.2 }); if (n > 1) this.multi(n); S.thud(); S.noise(.4, 260, .6); this.feel(b, HAPTICS.boom()); this.shake = Math.max(this.shake, 10); this.onSpike(p, r);
    }
    // 地裂：從腳下一直線裂出去
    quake(az, b) { const q = this.pay('quake', b); if (!q) return; this.zones.push({ k: 'quake', x: this.me[0], z: this.me[1], A: this.yaw + az, d: 2, v: 32, reach: 25, w: (q.L > 1 ? 2.2 : 1.6) * q.size, dmg: 23 * q.m * (q.L > 1 ? 1.4 : 1), hit: new Set(), t: 0, life: 2, lava: q.L > 2, b }); S.thud(); S.noise(.8, 160, .7); this.feel(b, HAPTICS.boom()); this.shake = Math.max(this.shake, 16); this.onQuake(az); }
    // 聖癒：塔回血，也把變成雞的隊友變回來
    mend(b) { const q = this.pay('mend', b); if (!q) return; const was = this.hp, n = Math.round((q.L > 1 ? 24 : 15) * (q.big ? 1.6 : 1) * [1, 1.15, 1.3][this.tier('light')]); this.hp = Math.min(100, this.hp + n); this.hen = {}; if (q.L > 2) { this.regen = 6; this.curses = []; } S.good(); S.tone(520, .7, { to: 780 }); this.feel(b, HAPTICS.pick()); this.say(`聖癒 +${Math.ceil(this.hp - was)}`, '#9dffb0', 48, 500); this.onMend(); }
    // 兩人玩：鏡頭鎖住，推搖桿左右就搶過來、轉 90 度。剛搶到的一秒內搶不走
    grab(h, dir) {
      if (!this.live || this.over || this.turnTo != null) return; if (this.holdT > 0 && this.holder !== h) { S.tick(); this.say(`${this.who(this.holder)} 還抓著鏡頭！`, '#ff9d6b', 32, 540); return; } const steal = this.holder && this.holder !== h; this.holder = h; this.holdT = DUO.hold; this.grabs[h]++; this.aimYaw = wrap(this.aimYaw + dir * 90); S.whoosh(.7, dir); S.tone(steal ? 880 : 520, .1, { to: steal ? 440 : 660 }); this.rumbleAll(200, .5, 80); if (steal) { this.shake = Math.max(this.shake, 7); this.say(`${this.who(h)} 搶走鏡頭！`, h === 'L' ? '#7df9ff' : '#ff9df0', 44, 300); }
    }
    // 搗蛋：把隊友的法杖變成雞。快甩幾下可以提早甩掉
    hex(h) {
      if (!this.live || this.over) return; const o = h === 'L' ? 'R' : 'L', b = this.blades[o]; if (!b) return; if (this.prank[h] > this.t) { S.tick(); this.say(`再等 ${Math.ceil(this.prank[h] - this.t)} 秒才能搗蛋`, '#c9b6ff', 28, 540); return; }
      this.prank[h] = this.t + DUO.prank; this.pranks[h]++; this.hen[o] = this.t + DUO.hen; Object.assign(b, { hold: 0, level: 0, tw: 0, put: null, putT: 0, used: true, wag: null, shakes: 0 }); this.say(`${this.who(h)} 把 ${this.who(o)} 的法杖變成雞！`, '#ffe45c', 44, 300); S.tone(600, .12, { to: 1300 }); S.tone(1200, .15, { to: 500 }); this.feel(b, HAPTICS.dull()); this.onHen(b);
    }
    // 護盾與時緩
    guard(b) { const q = this.pay('ward', b); if (!q) return; this.ward = { n: (q.L > 1 ? 3 : 2) + (q.big ? 2 : 0), t: 14 }; S.good(); S.tone(520, .5, { to: 1040 }); this.feel(b, HAPTICS.pick()); this.onWard(true); }
    slowly(b) { const q = this.pay('slow', b); if (!q) return; this.slowT = (q.L > 1 ? 6 : 4) + (q.big ? 2 : 0); S.tone(900, .9, { to: 180 }); this.feel(b, HAPTICS.pick()); this.say('時間慢下來', '#ffe88a', 40, 540); this.onSlow(); }
    // 瞬移：跳到最靠近所指方向的另一個落腳處
    blink(az) {
      if (this.cd.blink > 0 || this.over || this.phase === 'pick') return; const l = PADS.map((p, i) => [i, i === this.pad ? 999 : Math.abs(wrap(this.see(p)[0] - az)) + this.see(p)[1] * .8]).sort((p, q) => p[1] - q[1])[0], from = this.me; if (this.lv('blast')) this.burst(from, 6.5, 14, .8, 'blast'); this.pad = l[0]; this.cd.blink = 1; S.whoosh(.9, 0); S.tone(400, .2, { to: 1200 }); this.rumbleAll(200, .6, 90); this.onBlink(from, this.me);
    }
    plant(p, b) {
      if (!this.can('totem', b) || this.over || this.phase === 'pick') return; if (this.stock < 1) { this.say('圖騰還在充能', '#c9b6ff', 28, 540); S.tick(); return; } this.stock--; if (this.totems.length >= this.slots) this.totems.shift(); const q = { x: p[0], z: p[1], t: 0, cd: .5, life: 20 }; this.totems.push(q); this.lastK = 'totem'; this.mark('totem'); S.thud(); S.good(); this.feel(b, HAPTICS.pick()); this.onPlant(q);
    }
    multi(n) { const p = n * n * 6; this.score += p; this.say(`一次 ${n} 隻！+${p}`, '#7df9ff', 40 + n * 5); this.freeze(.05); S.good(); }
    hurt(e, d, how) {
      if (e.gone) return; const cold = e.ice > 0, heavy = HEAVY[how]; if (cold && heavy) { d *= 1.7; e.ice = 0; S.clang(); } // 冰過再用重招打＝碎冰
      if (e.thin) d *= { zap: 1.6, strike: 1.6, spike: .45, quake: .45 }[how] || 1; // 幽靈怕雷，土系打不太到
      if (e.armor > 0) { e.armor -= d * (CRACK[how] || .5) * (cold ? 2.5 : 1); if (e.armor <= 0) { e.armor = 0; d *= .5; this.onBreak(e); } else { d *= .2; if (heavy && this.t - (this.nagA || -9) > 2) { this.nagA = this.t; S.clang(); this.say('有甲！再打、或先冰住', '#9fe6ff', 34, 540); } } }
      e.hp -= d; e.hurt = .16; if (e.hp > 0) return; e.gone = true; if (e.dummy) { this.onKill(e, how); return; } this.kills++; this.combo++; const p = e.p + Math.min(10, this.combo); this.score += p; this.mana = Math.min(1, this.mana + (e.boss ? .6 : .062) * (1 + .45 * this.lv('well'))); if (this.lv('leech') && this.kills % 8 === 0) { this.hp = Math.min(100, this.hp + 4); this.say('+4 血', '#9dffb0', 30, 620); }
      this.onKill(e, how); if (cold && this.lv('ice') > 2) { const [x, z] = this.at(e); this.onBreak(e, true); for (const o of this.mobs) { const [X, Z] = this.at(o); if (!o.gone && Math.hypot(X - x, Z - z) < 3.2) this.hurt(o, 15 * this.power('ice'), 'burst'); } } return true;
    }
    land(s) {
      let n = 0, hits = 0; s.done = true;
      for (const e of this.mobs) { if (e.gone) continue; const [x, z] = this.at(e), d = Math.hypot(x - s.x, z - s.z) - (e.boss ? .9 : 0); if (d > s.r) continue; hits++; if (this.hurt(e, s.dmg * (1 - .55 * clamp((d / s.r - .35) / .65, 0, 1)), 'meteor')) n++; }
      if (s.main && this.lv('meteor') > 2) for (let i = 0; i < 3; i++) { const a = rand(0, 6.283), d = s.r * 1.1; this.shots.push({ x: s.x + Math.cos(a) * d, z: s.z + Math.sin(a) * d, t: 0, T: .32, r: s.r * .65, dmg: s.dmg * .4, c: .2, b: s.b, small: true }); }
      if (n > 1) this.multi(n); else if (s.main && !hits) this.combo = 0;
      this.shake = Math.max(this.shake, 4 + s.c * 10 + n * 2); S.thud(); S.noise(.35, 320, .3 + s.c * .3); if (s.main) this.feel(s.b, hits ? HAPTICS.boom() : HAPTICS.dull()); this.onLand(s, hits);
    }
    // 留在場上的法術：火牆、暴風雪、龍捲風、風刃、地裂、石刺
    field(dt) {
      this.zones = this.zones.filter((q) => {
        q.t += dt; const s = Math.sin(q.A / DEG), c = Math.cos(q.A / DEG); if (q.v && (q.k === 'wall' || q.k === 'twister')) { q.x += s * q.v * dt; q.z += c * q.v * dt; } if (q.d) { const was = q.d; q.d += q.v * dt; if (q.lava && Math.floor(q.d / 4) > Math.floor(was / 4)) this.fires.push({ x: q.x + s * q.d, z: q.z + c * q.d, r: q.w * 1.1, t: 0, life: 4 }); if (q.d > q.reach) { if (q.hit.size > 1 && q.kills > 1) this.multi(q.kills); return false; } }
        if (q.k === 'twister') q.hot = q.hot || this.zones.some((o) => o.k === 'wall' && Math.hypot(o.x - q.x, o.z - q.z) < o.w) && !!(this.say('火龍捲！', '#ffb13c', 48, 300), 1);
        for (const e of this.mobs) {
          if (e.gone) continue; const [x, z] = this.at(e), X = x - q.x, Z = z - q.z, n = X * s + Z * c, w = X * c - Z * s, r = Math.hypot(X, Z);
          if (q.k === 'wall') { if (Math.abs(n) < 1.3 && Math.abs(w) < q.w) { e.chill = .2; this.hurt(e, q.dps * dt, 'wall'); } } else if (q.k === 'thorn') { if (q.slow && r < q.r) { e.chill = .2; this.hurt(e, q.dps * dt, 'thorn'); } }
          else if (q.k === 'bliz') { if (r < q.r) { e.chill = .2; this.hurt(e, q.dps * dt, 'bliz'); if (q.freeze && !e.boss && (e.cold = (e.cold || 0) + dt) > 1.6) { e.cold = -3; e.ice = 2.4; } } }
          else if (q.k === 'twister') { if (r < q.r) { if (!e.boss) { e.z = Math.min(SPAWN, e.z + q.v * .85 * dt); e.off = lerp(e.off, 0, dt * 2); e.stun = Math.max(e.stun, .12); e.air = .3; } this.hurt(e, q.dps * (q.hot ? 2 : 1) * dt, 'twister'); } }
          else if (!q.hit.has(e) && r < q.d && (q.k === 'quake' ? Math.abs(w) < q.w + (e.boss ? .8 : 0) && n > 0 : Math.abs(wrap(Math.atan2(X, Z) * DEG - q.A)) < q.w)) { q.hit.add(e); if (!e.boss) { if (q.k === 'quake') e.stun = 1; else e.z = Math.min(SPAWN, e.z + 1); } if (this.hurt(e, q.dmg, q.k)) q.kills = (q.kills || 0) + 1; this.feel(q.b, [[22, 140, .6, 380, .5]]); this.onSlice(e, q.k); }
        } return q.t < q.life;
      });
    }
    // ── 手勢 ──
    // 舉高時手把往左右偏幾度，就往哪邊放（舉到頭頂也讀得穩）；平舉時就是所指的方向
    lean(d) { return clamp(asin(d.x) * 1.35, -44, 44); }
    aim(d) { return Math.abs(d.y) > .6 ? this.lean(d) : clamp(Math.atan2(d.x, d.z) * DEG, -60, 60); }
    // 掀過頭頂或急轉彎時，舊的一揮剛結束、新的一揮就開始：舊的要先結算，不能漏掉
    touch(b, t, end) { if (end && b.s && !end.done) { const next = b.s; b.s = null; this.stroke(b, t, end); b.s = next; end = null; } this.stroke(b, t, end); }
    stroke(b, t, end) {
      const dt = clamp(t - (b.seen || t), 0, .05), el = asin(b.d.y), h = this.hands.find((q) => q.hand === b.hand) || {}, s = b.s || end; b.seen = t;
      if (this.over) return; this.curl(b, dt, h.trigger); const round = Math.abs(b.arc || 0) > 130;
      if (!s && el > CAST.raise && b.speed < 320 && !h.trigger && !round) { const a = this.lean(b.d); b.az = b.hold ? lerp(b.az, a, 1 - Math.exp(-dt * 11)) : a; b.hold = (b.hold || 0) + dt; b.rest = 0; if (b.hold > CAST.hold) b.wag = null; }
      else if (!s && el < CAST.raise - 8 && b.hold) { b.rest = (b.rest || 0) + dt; if (b.rest > .22) { if (b.hold >= this.full && this.can('bliz', b) && this.live) this.bliz(b); b.hold = 0; } } // 慢慢放下＝取消；詠唱滿了、又帶著暴風雪，就放暴風雪
      if (!s) return; b.moved = t; if (!s.set) { s.set = true; s.hold = b.hold || 0; s.az = b.az || 0; s.put = h.trigger ? b.put || this.ground(s.from) : null; }
      if (t < (b.hush || 0)) { s.done = true; return; } const span = Math.acos(clamp(s.from.x * b.d.x + s.from.y * b.d.y + s.from.z * b.d.z, -1, 1)) * DEG, down = s.v0[1] < -.62, side = Math.abs(s.v0[0]) > .74;
      if (!s.wag && s.peak > WAG.peak && span > WAG.span && s.hold < CAST.hold && !s.put && !round && !b.back(s) && this.phase !== 'pick' && !(b.rn > 1 && t - b.rt < TWIST.gap && this.can('mend', b))) this.wag(b, s, t);
      if (s.done || s !== end && !(b.speed < s.peak * .55 && t - s.at > .05)) return; // 劈到底、開始慢下來的那一刻放
      if (this.phase === 'pick') { if (down && span > 28 && s.peak > 260) { s.done = true; b.hold = 0; this.take(b); } return; }
      const cast = () => { s.done = true; b.hold = 0; b.wag = null; };
      if (s.put) { if (span < 24 || s.peak < 300 || !down && s.v0[1] < .62) return; const k = down ? 'quake' : 'spike'; if (!this.can(k, b)) return; cast(); b.used = true; b.put = null; b.putT = 0; if (down) this.quake(clamp(this.aim(b.d), -44, 44), b); else this.spike(s.put, b); return; } // 按著扳機：往上掀＝石刺、往下砸＝地裂
      if (round) return;
      if (s.hold >= CAST.hold) {
        const [a, z] = CAST.span, k = CAST.force * this.force(b, s.peak) + (1 - CAST.force) * clamp((span - a) / (z - a), 0, 1); if (!(down || side) || span < 26) return; const id = down ? 'meteor' : 'wall';
        if (!this.can(id, b)) { if (s.hold > .3 && down && !this.can('wall', b) && !this.can('bliz', b)) this.say('還沒抽到流星', '#c9b6ff', 28, 540); if (down) cast(); return; } cast(); if (down) this.meteor(s.az, k, s.hold, b); else if (s.peak > 240) this.wall(s.az, k, b); return;
      }
      if (side && span > SWEEP.span && s.peak > SWEEP.peak && this.can('gale', b) && !(this.cd.gale > 0) && !b.back(s)) { s.done = true; this.gale(this.wide(b), this.force(b, s.peak), b); }
    }
    // 畫圈：刀尖的行進方向一路往同一邊轉，轉滿一圈就放。順時針為正；急轉彎（來回甩）會歸零
    curl(b, dt, trig) {
      if (trig || b.speed < CURL.slow) { b.lull = (b.lull || 0) + dt; if (b.lull > .1 || trig) b.arc = b.len = 0; b.way = null; return; } b.lull = 0; const a = Math.atan2(b.v[0], b.v[1]) * DEG;
      if (b.way != null) { const q = wrap(a - b.way); if (Math.abs(q) > 60) b.arc = b.len = 0; else { if (q * b.arc < 0 && Math.abs(q) > .5) { b.arc *= .85; b.len *= .85; } b.arc = (b.arc || 0) + q; b.len = (b.len || 0) + b.speed * dt; } } b.way = a; const n = Math.abs(b.arc || 0); if (n < 130) { b.half = false; return; } b.hold = 0; b.wag = null;
      if (this.phase === 'pick' || b.len / n * DEG < CURL.r) return; const k = b.arc > 0 ? 'twister' : 'shock'; if (!b.half && n > 190) { b.half = true; if (this.can(k, b) && !(this.cd[k] > 0)) { this.feel(b, [[18, 150, .35, 420, .35]]); S.tone(420, .06, { to: 640 }); } }
      if (n < CURL.turn) return; b.arc = b.len = 0; b.hush = this.t + .3; if (!this.can(k, b)) return; if (k === 'twister') this.twister(this.wide(b), b); else this.shock(b);
    }
    // 快甩：同一條線上來回幾下。每接上一下，手就震一下，知道還差幾下
    // 收手（往回又慢很多）不算一下，不然拉手、橫斬、收手會湊成三下
    wag(b, s, t) {
      s.wag = true; if (this.hen[b.hand] > this.t && (b.shakes = (b.shakes || 0) + 1) >= 5) { this.hen[b.hand] = 0; this.say(`${this.who(b.hand)} 甩掉了！`, '#9dffb0', 38, 540); S.good(); } const [x, y] = s.v0, axis = Math.abs(x) > .75 ? 'x' : Math.abs(y) > .75 ? 'y' : ''; if (!axis) { b.wag = null; return; } const g = Math.sign(axis === 'x' ? x : y), w = b.wag, go = w && w.axis === axis && w.g !== g && t - w.t < WAG.gap, k = axis === 'x' ? 'zap' : 'strike';
      b.wag = { axis, g, t, n: go ? w.n + 1 : 1 }; if (b.wag.n < WAG.n) { if (b.wag.n > 1 && this.can(k, b) && !(this.cd[k] > 0)) { this.feel(b, [[18, 150, .35, 420, .35]]); S.tone(500, .06, { to: 700 }); } return; } b.wag = null; if (this.can(k, b)) { this[k](this.wide(b), b); b.hush = t + .12; }
    }
    // 大動作沒有準確的指向：一個人玩朝鏡頭正前方；兩人玩鏡頭鎖著，朝最近一群怪的方向
    wide() { if (!this.duo) return 0; const e = this.mobs.map((o) => [...this.see(this.at(o)), o]).filter((o) => Math.abs(o[0]) < 44 && o[1] < 28).sort((a, o) => a[1] - o[1])[0]; return e ? e[0] * .7 : 0; }
    // 平舉詠唱：杖尖指著怪停住，圈圈滿了就冰。翻手腕：翻過去停一下，右＝護盾、左＝時緩
    chant(dt) {
      for (const b of Object.values(this.blades)) {
        const el = asin(b.d.y), h = this.hands.find((q) => q.hand === b.hand) || {}, az = this.aim(b.d), M = h.pad && h.pad.motion, roll = b.roll = h.roll ?? (M ? wrap(M.rollAbs - M.roll0) : 0), calm = this.live && !this.over && !h.trigger && !b.hold && !this.key && this.t - (b.moved ?? -9) > .12;
        // 手腕來回翻三下＝聖癒。翻的時候杖尖一定會晃，所以不要求停住
        { const g = Math.abs(roll) > TWIST.shake ? Math.sign(roll) : 0; if (g && g !== b.rs) { b.rn = this.t - (b.rt ?? -9) < TWIST.gap ? (b.rn || 0) + 1 : 1; b.rs = g; b.rt = this.t; if (b.rn > 1 && this.can('mend', b) && !(this.cd.mend > 0)) { this.feel(b, [[18, 150, .35, 420, .35]]); S.tone(560, .06, { to: 760 }); } if (b.rn >= 3) { b.rn = 0; if (this.live && !h.trigger && !b.hold && Math.abs(el) < 48 && this.can('mend', b)) { this.mend(b); b.flip = true; b.wag = null; b.hush = this.t + .3; } } } else if (!g && this.t - (b.rt ?? -9) > TWIST.gap) b.rs = 0; }
        if (Math.abs(roll) < TWIST.off) b.flip = false; const k = roll > 0 ? 'ward' : 'slow', tw = calm && !b.flip && Math.abs(roll) > TWIST.on && Math.abs(el) < 42 && b.speed < TWIST.speed && this.can(k, b) && !(this.cd[k] > 0); b.tw = tw ? (b.twk === k ? b.tw || 0 : 0) + dt : 0; b.twk = k; if (b.tw > TWIST.sec) { b.tw = 0; b.flip = true; if (k === 'ward') this.guard(b); else this.slowly(b); }
        const ok = calm && !tw && Math.abs(roll) < TWIST.on && this.can('ice', b) && !(this.cd.ice > 0) && el > LEVEL.low && el < LEVEL.high && b.speed < LEVEL.still && this.t - (b.moved ?? -9) > .15 && Math.abs(this.spin) < 60 && !!this.near(az, LEVEL.near);
        b.level = ok ? (b.level || 0) + dt : Math.max(0, (b.level || 0) - dt * 3); const n = Math.floor(b.level / this.still * 4); if (ok && n > (b.tick || 0) && n < 4) { this.feel(b, [[18, 260, .1 + n * .07, 620 + n * 60, .12 + n * .08]]); S.tone(700 + n * 160, .08); } b.tick = n;
        if (b.level >= this.still) { b.level = 0; this.ice(az, b); }
      }
    }
    // 轉鏡頭：搖桿，或把手往旁邊偏。正在揮的時候不轉，免得一劈畫面就跑掉
    look(dt, input) {
      if (this.duo) { this.holdT = Math.max(0, this.holdT - dt); if (this.turnTo != null) return; const q = wrap(this.aimYaw - this.yaw), was = this.yaw; this.yaw = wrap(this.yaw + q * (1 - Math.exp(-dt * 9))); this.spin = wrap(this.yaw - was) / Math.max(dt, .001); return; }
      let v = (input.stickX || 0) * TURN.stick; if (Math.abs(v) < 20) v = 0; if (!v && this.phase !== 'pick') for (const b of Object.values(this.blades)) { if (b.s || this.t - (b.moved ?? -9) < .16 || b.speed > 260) continue; const a = asin(b.d.x), q = clamp((Math.abs(a) - TURN.dead) * TURN.gain, 0, TURN.max) * Math.sign(a); if (Math.abs(q) > Math.abs(v)) v = q; }
      if (this.phase === 'pick') v = 0; this.spin = lerp(this.spin, v, 1 - Math.exp(-dt * 10)); if (Math.abs(this.spin) < .5 && !v) this.spin = 0; this.yaw = wrap(this.yaw + this.spin * dt);
    }
    // 指地面：越低越近。照眼睛高度算視線打到哪，畫面上指哪就是哪
    ground(d) { const down = lerp(34, 8.5, clamp((asin(d.y) + 30) / 40, 0, 1)); return spot(this.yaw + clamp(this.aim(d), -44, 44), clamp(4.5 / Math.tan(down / DEG), NEAR, FAR), this.me); }
    // 扳機：點一下＝魔彈；帶著土系法術時，按住會出現地上的標記，放開＝圖騰、往上掀＝石刺、往下砸＝地裂
    trigger(input, dt) {
            for (const h of input.hands || []) {
        const b = this.blades[h.hand]; if (!b) continue; const earth = this.can('totem', b) || this.can('spike', b) || this.can('quake', b); if (h.trigger && !b.trig && this.phase === 'pick') { this.take(b); b.used = true; }
        if (h.trigger && this.phase !== 'pick' && !b.used && !this.over) { b.putT = (b.putT || 0) + dt; if (b.putT > .24 && earth && !b.s) { const p = this.ground(h.d), k = 1 - Math.exp(-dt * 14); b.put = b.put ? [lerp(b.put[0], p[0], k), lerp(b.put[1], p[1], k)] : p; } }
        else if (b.putT) { if (this.phase !== 'pick' && !this.over) { if (b.put) this.plant(b.put, b); else this.bolt(this.aim(h.d), .25, b); } b.put = null; b.putT = 0; }
        if (!h.trigger) b.used = false; b.trig = h.trigger;
      }
    }
    get point() { const h = (this.hands || [])[0]; return h ? this.aim(h.d) : 0; }
    event(e) { // 手把：前刺＝魔彈、搖桿往前或往後推＝瞬移。鍵盤：數字鍵放法術、空白鍵流星、W 或 ↑ 瞬移
      if (this.over) return; const pick_ = this.phase === 'pick';
      if (e.type === 'punch') { const b = e.from && this.blades[e.from.hand] || Object.values(this.blades)[0]; if (b && !b.s && !b.hold && !b.trig && this.t - (b.moved ?? -9) > .12) this.bolt(this.aim(b.d), .4 + .6 * (e.power ?? .5), b); return; }
      if (this.duo && e.type === 'nav' && !pick_ && e.from) { const h = e.from.hand; if (e.dir) return this.grab(h, e.dir); if (this.phase !== 'try' && e.dy > 0) return this.hex(h); if (e.dy < 0 && this.blades[h]) return this.blink(this.aim(this.blades[h].d)); }
      if (e.type === 'nav' && e.dy) return pick_ ? e.dy > 0 && this.reroll() : this.phase === 'try' && e.dy > 0 ? this.skip() : this.blink(e.dy < 0 ? this.point : 180); if (e.from) return;
      if (pick_) { if (e.type === 'digit' && e.n < 4) { this.sel = e.n - 1; this.take(null); } else if (e.type === 'swing') { if (e.dir === 'down') return this.reroll(); this.sel = { left: 0, up: 1, right: 2 }[e.dir]; this.take(null); } else if (e.type === 'throw') this.take(null); this.key = 0; return; }
      if (e.type === 'digit') { const k = this.own[e.n - 1]; if (k) this.keyCast(k); } else if (e.type === 'attack' && !this.can('meteor')) { if (this.own[0]) this.keyCast(this.own[0]); }
      else if (e.type === 'attack') this.key = this.t || .001; else if (e.type === 'throw') { if (this.key && !this.auto) { this.meteor(this.point, e.power, .75, null); this.key = 0; } }
      else if (e.type === 'jump' || e.type === 'swing' && e.dir === 'up') this.blink(this.point); else if (e.type === 'swing' && e.dir === 'down' && this.phase === 'try') this.skip();
    }
    skip() { if (this.phase === 'try' && !this.tried) { this.tried = this.t; this.wait = .1; } }
    // 鍵盤放法術：往滑鼠指的方向，距離自動抓最近的怪
    keyCast(k) {
      const e = this.near(this.point, 18, 30), h = this.hands[0], b = null, [az, d] = e ? this.see(this.at(e)) : [this.point, 14], p = e ? this.at(e) : h ? this.ground(h.d) : spot(this.yaw, d, this.me);
      if (k === 'meteor') { if (!this.auto) { this.key = this.t || .001; this.auto = { at: this.t + .75 }; } } else if (k === 'wall') this.wall(az, .5, b); else if (k === 'gale') this.gale(az, .5, b); else if (k === 'totem') this.plant(p, b); else if (k === 'spike') this.spike(p, b); else if (k === 'ward') this.guard(b); else if (k === 'slow') this.slowly(b); else if (k === 'bliz' || k === 'shock') this[k](b); else this[k](az, b);
    }
    // 目前高舉詠唱的樣子，給畫面用：az 方向、c 0～1、k 鍵盤的遠近
    chargeOf(b) { return b.hold >= CAST.hold * .6 ? { b, az: b.az, c: clamp((b.hold - CAST.hold) / (this.full - CAST.hold), 0, 1) } : null; }
    get charge() { for (const b of Object.values(this.blades)) { const q = this.chargeOf(b); if (q) return q; } if (this.key) return { b: null, az: this.point, c: .5, k: clamp((this.t - this.key) / .9, 0, 1) }; return null; }
    // ── 每格 ──
    update(dt, input) {
      if (this.over) { if ((this.over -= dt) <= 0) this.time = 0; this.over = Math.max(.001, this.over); }
      const lazy = this.slowT > 0 ? .35 : 1, hot = this.slowT > 0 && this.lv('slow') > 2 ? 3 : 1; this.slowT = Math.max(0, this.slowT - dt); this.lockPick = Math.max(0, (this.lockPick || 0) - dt); for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt * hot); if (this.stock < this.slots && (this.refill += dt * hot) > 9) { this.refill = 0; this.stock++; } if (this.ward && (this.ward.t -= dt) <= 0) this.ward = null;
      this.swords(input.hands); this.trigger(input, dt); this.look(dt, input); this.chant(dt);
      if (this.auto && this.t >= this.auto.at) { const e = this.near(this.point, 18, 30), [az, d] = e ? this.see(this.at(e, Math.max(GATE, e.z - this.pace(e) * .7))) : [this.point, 14]; this.auto = null; this.key = 0; this.meteor(az, clamp((d - NEAR) / (FAR - NEAR), 0, 1), .75, null); }
      if (this.regen > 0 && !this.over) { this.regen -= dt; this.hp = Math.min(100, this.hp + 2 * dt); }
      for (const o of Object.values(this.blades)) { const q = this.chargeOf(o); if (q) { const n = q.c >= 1 ? 4 : Math.floor(q.c * 4); if (n > (q.b.step || 0)) { this.feel(q.b, n === 4 ? HAPTICS.pick() : [[18, 90 + n * 30, .15 + n * .1, 300 + n * 60, .15 + n * .08]]); S.tone(300 + n * 110, .09, { to: 340 + n * 120 }); } q.b.step = n; } else o.step = 0; }
      if (this.phase === 'pick') { for (const h of input.hands || []) if (!h.pad || h.pad.motion.speed < 90) { const a = Math.atan2(h.d.x, h.d.z) * DEG; if (Math.abs(h.d.y) < .8) this.sels[h.hand] = this.duo === null && this.cards[1] === null ? (a < 0 ? 0 : 2) : a < -10 ? 0 : a > 10 ? 2 : 1; } const h = (input.hands || [])[0]; if (h && (!h.pad || h.pad.motion.speed < 90)) { const a = Math.atan2(h.d.x, h.d.z) * DEG; if (Math.abs(h.d.y) < .8) this.sel = a < -10 ? 0 : a > 10 ? 2 : 1; } if (this.cards[1] === null && this.duo === null) this.sel = this.sels[(h || {}).hand] ?? 0; if ((this.wait -= dt) <= 0) this.timeout(); }
      if (this.phase === 'rest' && !this.over && (this.wait -= dt) <= 0) { if (this.wave || this.own.length) this.nextWave(); else if (this.duo === null && input.dual) this.headcount(); else { this.duo ??= false; this.offer(); } }
      if (this.phase === 'try') { if (this.turnTo != null) { const q = wrap(this.turnTo - this.yaw); this.yaw = wrap(this.yaw + q * (1 - Math.exp(-dt * 7))); if (Math.abs(q) < 2) { this.turnTo = null; this.aimYaw = Math.round(this.yaw / 90) * 90; } } if (!this.tried && !this.mobs.length) { const k = this.wait; this.practice(); this.wait = k; } if ((this.wait -= dt) <= 0) { this.learn.shift(); this.practice(); } }
      if (this.phase === 'wave') {
        this.clock += dt; while (this.queue.length && this.queue[0][0] <= this.clock) { const [, k, n, l] = this.queue.shift(); this.spawn(k, n, l); }
        if (!this.queue.length && !this.mobs.length && !this.over) { const p = 20 * this.wave; this.score += p; if (this.wave >= WAVES) { const q = Math.round(this.hp * 3); this.score += q; this.won = true; this.over = 3.4; this.say(`守住了！塔血加分 +${q}`, '#ffe45c', 64); this.say(this.build, '#9fe6ff', 40, 330); if (this.duo) this.say(this.awards, '#ff9df0', 34, 400); S.end(); this.rumbleAll(200, 1, 500); } else { this.say(`守住第 ${this.wave} 波 +${p}`, '#5cffb0', 50); this.offer(); } }
      }
      this.bolts = this.bolts.filter((s) => { if (s.e && !s.e.gone) s.p = this.at(s.e); if ((s.t += dt) < s.T) return true; if (s.e && !s.e.gone) { const e = s.e; this.hurt(e, s.dmg * (e.ice > 0 ? 1.3 : 1), 'bolt'); this.feel(s.b, [[18, 180, .35, 460, .4]]); } this.onSpark(s); return false; });
      this.shots = this.shots.filter((s) => { if ((s.t += dt) >= s.T) this.land(s); return !s.done; }); this.field(dt);
      this.fires = this.fires.filter((f) => { f.t += dt; for (const e of this.mobs) { const [x, z] = this.at(e); if (!e.gone && Math.hypot(x - f.x, z - f.z) < f.r) this.hurt(e, 11 * dt, 'burn'); } return f.t < f.life; });
      this.totems = this.totems.filter((q) => { q.t += dt; if ((q.cd -= dt) <= 0) { let best = null, bd = 9; for (const e of this.mobs) { if (e.thin || e.gone) continue; const [x, z] = this.at(e), d = Math.hypot(x - q.x, z - q.z); if (d < bd) { bd = d; best = e; } } if (best) { q.cd = this.lv('totem') > 2 ? .7 : 1.05; this.onZap([q.x, q.z], best, true); S.tone(700, .06, { to: 300 }); this.hurt(best, 8 * this.power('totem'), 'totem'); } else q.cd = .15; } return q.t < q.life; }); // 圖騰打不到幽靈
      // 詛咒：落在被瞄準的那個落腳處，換地方站或用震波震散就沒事
      this.curses = this.curses.filter((q) => { if ((q.t += dt * lazy) < q.T) return true; const hit = q.pad === this.pad && !this.over; this.onCurse(q, hit); if (hit) { if (!this.ward) for (const b of Object.values(this.blades)) b.hold = b.level = 0; this.damage(9, '被詛咒打中'); } else { this.score += 15; this.say('躲開了 +15', '#7df9ff', 34, 540); S.good(); } return false; });
      for (const e of this.mobs) {
        if (e.gone) continue; e.z -= this.pace(e) * dt; e.ice -= dt; e.stun -= dt; e.hurt -= dt; e.chill = (e.chill || 0) - dt; e.air = (e.air || 0) - dt; if (e.caster) e.post = e.z < 17 && e.casts < 3; if (e.dummy) continue;
        if ((e.post || e.boss) && e.ice <= 0 && e.stun <= 0 && !this.over && (e.spell -= dt * lazy) <= 0) { e.spell = e.boss ? 8 : 5; e.casts++; if (!this.curses.some((q) => q.pad === this.pad)) { this.curses.push({ pad: this.pad, t: 0, T: 2, e }); S.tone(140, .5, { to: 420 }); this.rumbleAll(80, .6, 260); this.onHex(e); } }
        const a = Math.abs(this.see(this.at(e))[0]); if (e.z < 13 && !e.warned) { e.warned = true; if (a > 50) { S.whoosh(.8, clamp(this.see(this.at(e))[0] / 60, -1, 1)); this.rumbleAll(110, .5, 140); } }
        if (e.z <= GATE && !this.over) { e.gone = true; this.onGate(e); this.damage(e.hit, '塔被撞'); }
      }
      this.mobs = this.mobs.filter((e) => !e.gone); this.flash = Math.max(0, (this.flash || 0) - dt);
    }
    // 這局的流派：等級加起來最多的體系
    get build() { const n = {}; for (const k of this.own) n[SPELLS[k].school] = (n[SPELLS[k].school] || 0) + this.lv(k); const s = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; return s ? `這局流派：${SCHOOLS[s].icon} ${SCHOOLS[s].name}系　${this.own.map((k) => SPELLS[k].icon).join('')}` : ''; }
    get awards() { const top = (o) => (o.L === o.R ? '平手' : this.who(o.L > o.R ? 'L' : 'R')); return `搶鏡王 ${top(this.grabs)}　搗蛋王 ${top(this.pranks)}　最多施法 ${top(this.kos)}`; }
    damage(n, why) {
      if (this.ward) { this.ward.n--; this.say('護盾擋下！', '#ffe88a', 46, 500); S.clang(); this.rumbleAll(260, .8, 120); if (this.lv('ward') > 2) this.burst(this.me, 10, 14, 1, 'ward'); if (this.ward.n < 1) this.ward = null; this.onWard(false); return; }
      this.hp = Math.max(0, this.hp - n); this.combo = 0; this.shake = 20; this.flash = .3; this.say(`${why} −${n}`, '#ff6b6b', 48, 500); S.bad(); S.thud(); this.rumbleAll(65, 1, 280); if (this.hp <= 0) { this.over = 3; this.say(`塔倒了…守到第 ${this.wave} 波`, '#ff9d6b', 60, 330); this.say(this.build, '#9fe6ff', 38, 400); if (this.duo) this.say(this.awards, '#ff9df0', 34, 460); }
    }
    onBolt() {} onSpark() {} onCast() {} onIce() {} onStorm() {} onShock() {} onBlink() {} onHex() {} onCurse() {} onPlant() {} onLand() {} onKill() {} onBreak() {} onZap() {} onGate() {} onTake() {} onWall() {} onBliz() {} onStrike() {} onTwister() {} onGale() {} onSpike() {} onQuake() {} onWard() {} onSlow() {} onSlice() {} onMend() {} onHen() {} onCluck() {}
    get tip() {
      const pad = (this.hands || []).some((h) => h.pad), t = this.clock; if (this.over) return ''; if (this.phase === 'pick') { if (this.cards[1] === null && this.duo === null) return '兩支手把：指左邊自己玩，指右邊兩人一起，往下劈確定'; if (this.duo) return `一人拿一張，先劈先拿！${this.rolls && !Object.keys(this.done).length ? `　搖桿往後推＝重抽（剩 ${this.rolls} 次）` : ''}`; return `${pad ? '指左、中、右選一張，往下劈或扣扳機確定' : '按 1、2、3 選一張'}${this.rolls ? `　${pad ? '搖桿往後推' : '按 ↓'}＝重抽（剩 ${this.rolls} 次）` : ''}`; }
      if (this.phase === 'try') { const k = this.learn[0]; return this.tried ? '' : this.duo ? `${this.who(this.own2[k])} 試放一次：${SPELLS[k].how}` : pad ? `試放一次：${SPELLS[k].how}` : `試放一次 ${SPELLS[k].name}：按數字鍵 ${this.own.indexOf(k) + 1}`; }
      if (this.curses.some((q) => q.pad === this.pad) && !this.ward) return pad ? '腳下有詛咒！搖桿往前推＝瞬移' : '腳下有詛咒！按 W 瞬移'; const q = this.charge; if (this.phase === 'rest') return this.wave ? '' : this.duo ? '鏡頭鎖住了：搖桿左右推，把鏡頭搶過來' : pad ? '手往旁邊偏，鏡頭就跟著轉' : '滑鼠移到旁邊（或按 A、D）轉鏡頭'; if (this.mana >= 1 && t % 12 < 4) return '魔力滿了！下一個法術會超載';
      if (this.duo && this.wave < 3) { if (this.wave === 1 && t < 14) return t < 7 ? '搖桿左右推＝搶鏡頭，轉到有怪的那一邊' : '隊友放完，馬上接一招不同體系的＝合體'; if (this.wave === 2 && t < 7) return '搖桿往後拉＝把隊友的法杖變成雞（別太過分）'; }
      if (this.wave === 1) return t < 5 ? (pad ? '法杖指著怪，往前刺＝魔彈' : '滑鼠指著怪，點左鍵＝魔彈') : t < 12 && !q ? '沒抽到的法術放不出來，下面是你帶著的' : t < 18 ? '看雷達，怪會從旁邊來' : ''; if (this.wave === 4 && t < 9 && this.mobs.some((e) => e.armor)) return '帶甲的：用重招連打，或先冰住再打'; return '';
    }
    hud(c) {
      const { bar } = root.Kit, pad = (this.hands || []).some((h) => h.pad); bar(c, 28, 654, 218, 32, this.hp / 100, this.hp < 30 ? '#ff3c5a' : '#5cffb0'); text(c, `🏰 ${Math.ceil(this.hp)}${this.ward ? `　🛡️${this.ward.n}` : ''}`, 137, 670, 23); bar(c, W - 246, 654, 218, 32, this.mana, this.mana >= 1 ? '#ffe45c' : '#c78bff'); text(c, this.mana >= 1 ? '下一招超載！' : '魔力', W - 137, 670, 22);
      if (this.phase !== 'pick') {
        const l = this.duo ? [...this.own.filter((k) => this.own2[k] === 'L'), 'bolt', ...this.own.filter((k) => this.own2[k] !== 'L')] : ['bolt', ...this.own], w = l.length > 7 ? 86 : 106, bw = w - 6; l.forEach((k, i) => { // 法術列：只列帶著的。圖示、怎麼放、等級、冷卻
          const s = SPELLS[k], x = W / 2 + (i - (l.length - 1) / 2) * w, cd = k === 'totem' ? (this.stock > 0 ? 0 : 1 - this.refill / 9) : clamp((this.cd[k] || 0) / (this.cdMax[k] || 1e9), 0, 1), ok = cd <= 0, C = SCHOOLS[s.school].color, hot = this.phase === 'try' && k === this.learn[0]; const box = () => { c.beginPath(); c.roundRect(x - bw / 2, 626, bw, 80, 12); };
          c.fillStyle = 'rgba(16,8,44,.8)'; box(); c.fill(); c.lineWidth = hot ? 5 : 2.5; c.strokeStyle = hot ? '#fff' : ok ? C : '#5a4c88'; c.stroke(); emoji(c, s.icon, x, 652, 32); text(c, pad || this.duo || !i ? (pad || this.duo ? s.tag : '左鍵') : `按 ${i}`, x, 686, w < 100 ? 14 : 17, ok ? '#fff' : '#b9add8'); if (this.duo && k !== 'bolt') text(c, this.who(this.own2[k]), x - bw / 2 + 15, 639, 16, this.own2[k] === 'L' ? '#7df9ff' : '#ff9df0'); for (let n = 0; n < this.lv(k); n++) { c.fillStyle = C; c.beginPath(); c.arc(x + bw / 2 - 12, 638 + n * 11, 3.6, 0, 7); c.fill(); }
          if (cd > 0) { c.save(); box(); c.clip(); c.fillStyle = 'rgba(8,4,24,.72)'; c.fillRect(x - bw / 2, 626, bw, 80 * cd); c.restore(); }
        }); if (!(this.sg?.age < 2)) this.radar(c); let x = W - 40; for (const k in RELICS) for (let i = 0; i < this.lv(k); i++) { emoji(c, RELICS[k].icon, x, 168, 28); x -= 38; }
        let y = 200; for (const s in SCHOOLS) { const n = this.tier(s); if (n) { text(c, `${SCHOOLS[s].icon} ${SCHOOLS[s].name}系共鳴${n > 1 ? ' II' : ''}`, 40, y, 22, SCHOOLS[s].color, 'left'); y += 30; } }
      }
      if (this.duo && this.phase !== 'pick') { const h = this.holder; text(c, h ? `🎥 ${this.who(h)}${this.holdT > 0 ? ' 抓著' : '　可以搶'}` : '🎥 沒人拿', W / 2 + 160, 60, 24, !h ? '#c9b6ff' : h === 'L' ? '#7df9ff' : '#ff9df0'); }
      if (this.slowT > 0) { c.fillStyle = 'rgba(255,220,120,.07)'; c.fillRect(-40, -40, W + 80, H + 80); text(c, `⏳ ${this.slowT.toFixed(1)}`, W / 2, 190, 28, '#ffe88a'); }
      const s = this.tip; if (s) text(c, s, W / 2, 598, 34, '#ffe45c'); if (this.flash) { c.fillStyle = `rgba(255,30,60,${this.flash})`; c.fillRect(-40, -40, W + 80, H + 80); }
    }
    // 雷達（上方是鏡頭正前方）和畫面邊緣的箭頭
    radar(c) {
      const X = W / 2, Y = 96, R = 66; c.fillStyle = 'rgba(12,6,36,.66)'; c.beginPath(); c.arc(X, Y, R, 0, 7); c.fill(); c.strokeStyle = '#7a63c8'; c.lineWidth = 2; c.stroke(); c.fillStyle = 'rgba(150,130,255,.22)'; c.beginPath(); c.moveTo(X, Y); c.arc(X, Y, R, -Math.PI / 2 - .8, -Math.PI / 2 + .8); c.fill(); const put = (p) => { const [a, d] = this.see(p), r = Math.min(R - 6, Math.sqrt(d / 38) * R); return [X + Math.sin(a / DEG) * r, Y - Math.cos(a / DEG) * r]; };
      { const [x, y] = put([0, 0]); c.fillStyle = '#5cffb0'; c.fillRect(x - 4, y - 4, 8, 8); } PADS.forEach((p, i) => { if (!i || i === this.pad) return; const [x, y] = put(p); c.strokeStyle = '#8fb8ff'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.stroke(); }); let L = 99, Q = 99;
      for (const e of this.mobs) { const p = this.at(e), [x, y] = put(p), [a, d] = this.see(p); c.fillStyle = e.boss ? '#ff3c5a' : e.caster ? '#ff8bf0' : e.ice > 0 ? '#7fd8ff' : '#ff9d3c'; c.beginPath(); c.arc(x, y, e.boss ? 7 : 4, 0, 7); c.fill(); if (a < -46) L = Math.min(L, e.z); else if (a > 46) Q = Math.min(Q, e.z); }
      for (const [z, q] of [[L, -1], [Q, 1]]) { if (z > 90) continue; const hot = z < 14, x = q < 0 ? 46 : W - 46, s = (hot ? 34 : 24) * (1 + (hot ? .15 * Math.sin(this.t * 12) : 0)); c.fillStyle = hot ? '#ff3c5a' : 'rgba(255,190,90,.75)'; c.beginPath(); c.moveTo(x + q * s, 340); c.lineTo(x - q * s * .5, 340 - s); c.lineTo(x - q * s * .5, 340 + s); c.fill(); text(c, `${Math.round(z)} m`, x - q * 4, 340 + s + 20, 22, hot ? '#ffb3b3' : '#ffe0b0'); }
    }
  }
  Object.assign(root.Kit, { Mage, MAGE: { NEAR, FAR, GATE, CAST, SPELLS, MOBS, PADS, TURN, path, spot, wrap, WAVES } });
  const G = root.Games, { tower, ...more } = G; for (const k in G) delete G[k];
  Object.assign(G, { tower, mage: { swing: true, make: () => new Mage(), icon: '🧙', name: '法師塔', move: '姿勢施法', leak: .04, how: '每局抽法術，一種體系一種動法：舉高劈、停住、快甩、畫圈、翻手腕；手往旁邊偏就轉鏡頭', keys: 'A、D 轉鏡頭 · 左鍵魔彈 · 1～6 放法術 · 空白鍵流星 · W 瞬移', par: 1800 } }, more);
})(window);
