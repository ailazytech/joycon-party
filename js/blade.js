// 用刀的攤位：手把指哪、刀就在哪，用真的刀路判定（手把每 5 毫秒一筆）。底座 Edge／BladeGame，加上切水果、拔刀斬、百鬼塔的規則
// 座標：x 右、y 高度、z 往前（公尺），眼睛在 (0, 1.45, 0)。這裡只有規則，畫面在 js/3d/
(function (root) {
  'use strict';
  const { Game, text, rand, pick, clamp, W, H, grade, GRADE, HEAVY, heavy } = root.Kit, S = root.Sound, P = root.Progress, { HAPTICS } = root.HapticsLib, { powerOut } = root.MotionLib;
  const PI = Math.PI, DEG = 180 / PI, NEAR = 1.45, lerp = (a, b, k) => a + (b - a) * k;
  const unit = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
  const angle = (a, b) => Math.acos(clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1)) * DEG, mix = (a, b, k) => unit({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });
  const screen = (x, y, z = NEAR) => { const k = 620 / Math.max(.22, z); return [W / 2 + x * k, 330 - (y - 1.45) * k]; };
  const hilt = (h) => ({ x: h === 'L' ? -.27 : .27, y: 1.02, z: .62 });

  // 一把刀的軌跡。s＝正在揮的這一刀，last＝上一刀
  class Edge {
    constructor(hand) { Object.assign(this, { hand, d: null, was: null, log: [], fresh: [], speed: 0, v: [0, 0], s: null, last: null, pad: null, at: 0 }); }
    // 刀走到 d（t＝這筆取樣的時間）。剛好揮完一刀時，回傳那一刀
    move(d, t) {
      let end = null; if (t - this.at > .1) { if (this.s) { this.last = end = this.s; end.end = this.at; this.s = null; } this.log = []; this.was = this.d = d; } // 訊號斷了一段：那一刀在斷掉時就結束
      this.was = this.d || d; this.d = d; this.at = t; this.log.push({ d, t }); this.fresh.push({ d, t }); while (this.log.length > 2 && t - this.log[0].t > .13) this.log.shift();
      let ref = this.log[0]; for (let i = this.log.length - 1; i >= 0; i--) if (t - this.log[i].t >= .035) { ref = this.log[i]; break; }
      this.speed = angle(ref.d, d) / Math.max(.012, t - ref.t); const v = this.v = [d.x - ref.d.x, d.y - ref.d.y], l = Math.hypot(...v) || 1; let s = this.s;
      if (s && (this.speed < 110 || (v[0] * s.v0[0] + v[1] * s.v0[1]) / l < .4)) { this.last = end = s; s.end = t; s = this.s = null; }
      if (!s && this.speed > 170) { this.was = ref.d; s = this.s = { at: t, from: ref.d, v0: [v[0] / l, v[1] / l], v: [v[0] / l, v[1] / l], peak: 0, n: 0, prev: this.last }; } // v0：起手的方向。一刀是直的，偏超過六十幾度就算另一刀，繞圈不會變成無限長的一刀
      if (s) { s.peak = Math.max(s.peak, this.speed); const x = lerp(s.v[0], v[0] / l, .15), y = lerp(s.v[1], v[1] / l, .15), q = Math.hypot(x, y) || 1; s.v = [x / q, y / q]; }
      return end;
    }
    // 揮完順勢收手：馬上往回、又慢很多
    back(s = this.s) { const p = s && s.prev; return !!p && s.at - p.end < .4 && s.peak < p.peak * .55; }
    // 刀身這一小段離某個點最近幾度
    off(x, y, z = NEAR, steps = 2, from = this.was) { const h = hilt(this.hand), aim = unit({ x: x - h.x, y: y - h.y, z: Math.max(.75, z - h.z) }); let best = 99; for (let i = 0; i <= steps; i++) best = Math.min(best, angle(aim, mix(from, this.d, steps && i / steps))); return best; }
    // 架刀：橫著（擋劈砍）或豎著（擋橫掃）
    get pose() { const d = this.d; return !d || this.speed > 260 ? '' : d.y > .72 ? 'v' : Math.abs(d.y) < .5 && Math.abs(d.x) > .6 ? 'h' : ''; }
  }

  class BladeGame extends Game {
    constructor(time) { super(time); this.blades = {}; }
    touch() {} // (刀, 時間, 剛揮完的那一刀, 細分幾格)：每一筆取樣呼叫一次
    hand(h) { return hilt(h); }
    // 這一下的力道 0～1，用玩家自己在手感設定調的範圍與曲線
    // 刀常常在還沒揮到最快時就碰到東西，所以看「這一下預估會到多快」，不是只看碰到那一刻
    force(b, speed) { const m = b.pad && b.pad.motion; return m ? powerOut(m.T, Math.max(speed, m.ahead || 0)) : clamp((speed - 150) / 900, 0, 1); }
    feel(b, steps) { if (b && b.pad && b.pad.haptic) b.pad.haptic(steps); else this.haptic(steps); }
    // 刀卡在東西裡：畫面上的刀停一瞬間再追上手，判定照常走
    bite(b, d, sec) { b.stick = { d, t: this.t, sec }; }
    shown(b) { const q = b.stick; if (!q) return b.view || b.d; const k = (this.t - q.t) / q.sec; if (k >= 1.6 || k < 0) { b.stick = null; return b.view || b.d; } const e = clamp((k - .45) / 1.15, 0, 1); return mix(q.d, b.view || b.d, .08 * Math.min(1, k * 2) + .92 * e * e * (3 - 2 * e)); }
    // 手把的軌跡逐筆判定；滑鼠沒有軌跡，就用這一格的位置再細分
    swords(hands = []) {
      this.hands = hands; const live = new Set();
      for (const h of hands) {
        live.add(h.hand); const b = this.blades[h.hand] ||= new Edge(h.hand); b.pad = h.pad; b.view = h.d; b.fresh = []; b.d ||= h.d; const path = h.path || [{ d: h.d, ago: 0 }], steps = h.path ? 2 : 6;
        for (const q of path) { const t = Math.max(b.at || 0, this.t - q.ago), end = b.move(q.d, t); if (b.speed > 380 && t - (b.woosh || -9) > .22) { b.woosh = t; S.whoosh(clamp((b.speed - 380) / 900, 0, 1), hilt(b.hand).x); } this.touch(b, t, end, steps); }
      }
      for (const k in this.blades) if (!live.has(k)) delete this.blades[k];
    }
    // 目前架刀的姿勢（任一把對就算），poseAt＝什麼時候擺好的
    stand(want) { return Object.values(this.blades).some((b) => b.pose === want); }
  }

  // ── 切水果：一次飛起一排，找出那條線、一刀穿過去。第 n 顆 n 倍分；炸彈就在旁邊；揮空刀會鈍一下 ──
  const FRUIT = ['🍉', '🍊', '🍍', '🥝', '🍎', '🥭'], AIR = .95;
  class Slice extends BladeGame {
    constructor() { super(60); this.items = []; this.wait = .3; this.lock = 0; }
    pos(o, t = this.t) { const u = t - o.at; return [o.x + o.vx * u, o.y - 1.5 * u * u, NEAR]; } // at＝飛到最高點的時間
    toss() {
      const hard = this.t / 60, n = this.t < 8 ? pick([1, 2]) : pick(hard < .5 ? [2, 2, 3] : [2, 3, 3, 4]), a = this.t < 8 ? pick([0, PI / 2]) : this.t < 28 ? pick([0, 1, 2, 3]) * PI / 4 : rand(0, PI), x = rand(-.3, .3), y = rand(1.25, 1.4), at = this.t + AIR, vx = rand(-.12, .12), group = { n, cut: 0, s: null, a };
      for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * .28; this.items.push({ x: x + Math.cos(a) * q, y: y + Math.sin(a) * q, vx, at, group, s: pick(FRUIT), seed: Math.random() }); }
      if (this.t > 10 && Math.random() < .4 + hard * .3) { const side = pick([-1, 1]) * .42, q = rand(-.2, .2); this.items.push({ x: x - Math.sin(a) * side + Math.cos(a) * q, y: y + Math.cos(a) * side + Math.sin(a) * q, vx, at, s: '💣', bomb: true, group: { n: 0 }, seed: 0 }); }
      this.wait = 1.95 - hard * .65;
    }
    update(dt, input) {
      this.lock = Math.max(0, this.lock - dt); if ((this.wait -= dt) <= 0) this.toss(); this.swords(input.hands);
      this.items = this.items.filter((o) => { if (o.gone) return false; if (this.t - o.at < AIR) return true; if (!o.bomb) { this.combo = 0; this.pop('漏掉了', ...screen(o.x, 1), '#aaa', 28); } return false; });
    }
    touch(b, t, end, steps) {
      if (end) this.ended(b, end, t); const s = b.s; if (this.lock > 0 || !s || b.speed < 230 || b.back()) return;
      for (const o of this.items) { if (o.gone || Math.abs(t - o.at) > .72) continue; const [x, y, z] = this.pos(o, t); if (b.off(x, y, z, steps) < (o.bomb ? 7 : 12)) this.cut(b, o, s, x, y); }
    }
    cut(b, o, s, x, y) {
      const k = this.force(b, b.speed), at = screen(x, y); o.gone = true; this.onCut(b, o, s, k);
      if (o.bomb) { s.bomb = true; this.score = Math.max(0, this.score - 50); this.combo = 0; this.lock = .5; this.shake = 24; this.pop('−50', ...at, '#ff6b6b', 60); this.freeze(.1); S.bad(); S.hit(1, 'rock'); this.feel(b, HAPTICS.boom()); return; }
      s.n++; this.combo++; const g = o.group, p = (10 + Math.min(10, this.combo) + Math.round(k * k * 18)) * s.n, hard = clamp(k + (s.n - 1) * .1, 0, 1); if (g.s !== s) { g.s = s; g.cut = 0; } g.cut++; this.score += p; this.bite(b, b.d, .02 + .06 * k); this.pop(heavy(k, s.n > 1 ? `×${s.n} +${p}` : `+${p}`), at[0], at[1] - 60, s.n > 1 && k < HEAVY ? '#ffe45c' : GRADE[grade(k)], 28 + s.n * 7 + k * 20); S.cut(k, x); this.blow(hard, null, { dir: s.v, b, buzz: HAPTICS.cut, stop: .55 });
      if (g.n > 1 && g.cut === g.n) { this.score += g.n * 15; this.pop(`一刀全切！+${g.n * 15}`, W / 2, 210, '#7df9ff', 60); this.freeze(.03 + g.n * .01 + k * .03); if (g.n > 2) this.linger(.35, .35); this.shake = 5 * g.n; S.hit(1, 'pop'); S.good(); }
    }
    ended(b, s, t) { // 用力揮卻什麼都沒切到。剛切中之後把刀收回來不算
      if (s.n || s.bomb || s.peak < 380 || b.back(s) || s.prev && (s.prev.n || s.prev.bomb) && s.at - s.prev.end < .5 || this.lock > 0 || !this.items.some((o) => !o.bomb && Math.abs(s.end - o.at) < .72)) return;
      this.combo = 0; this.lock = .45; this.pop('揮空，刀鈍了一下', W / 2, 580, '#ff9d6b', 34); S.clang(); this.feel(b, HAPTICS.dull());
    }
    onCut() {}
    tip(c) { if (this.lock) text(c, '收刀…', W / 2, 640, 34, '#ff9d6b'); else if (this.t < 8) text(c, '手把就是刀！看水果排成哪條線，一刀穿過去', W / 2, 640, 38); }
  }

  // ── 拔刀斬：妖怪身上有一道發光的裂縫，刀要順著它砍；他出刀時把刀架成擋得住的方向 ──
  const POSE = { h: '刀橫著擋！', v: '刀豎起來擋！' }, CORE = [0, 1.35];
  class Samurai extends BladeGame {
    constructor() { super(75); this.wait = .5; this.e = null; this.was = false; this.kills = 0; this.lock = 0; this.hits = []; }
    spawn() {
      const n = this.t, kinds = n < 8 ? ['cut'] : n < 18 ? ['cut', 'block'] : ['cut', 'cut', 'block', 'both', 'iai']; let type = pick(kinds); if (n > 18 && !this.seenIai) { type = 'iai'; this.seenIai = true; }
      this.e = { type, t: 0, a: n < 6 ? pick([0, 2]) * PI / 4 : pick([0, 1, 2, 3]) * PI / 4, need: pick(['h', 'v']), bad: 0, s: pick(['👹', '👺', '👻', '💀']), life: { cut: 1.9, both: 2.3, block: 1.8, iai: 9 }[type] - n * .006, state: 'idle' }; this.hits = [];
    }
    // k：這一刀的力道。刀路準（big）是準度，重不重看 k，兩件事分開回饋
    win(p, s, big, k = .6, b) {
      this.combo++; this.kills++; p += Math.min(20, this.combo); this.score += p; const guard = this.e.type === 'block', iai = this.e.type === 'iai'; this.pop(guard ? `${s} +${p}` : heavy(k, `${s} +${p}`), W / 2, 210, guard ? '#ffe45c' : GRADE[grade(k)], 44 + k * 22); if (guard) S.clang(); else S.cut(k); S.good();
      this.blow(k, guard ? 'iron' : 'fist', { dir: guard ? [0, -.3] : [Math.cos(this.cutA || 0), Math.sin(this.cutA || 0)], b, buzz: guard ? HAPTICS.clang : HAPTICS.cut, stop: big ? 1.15 : 1 }); if (iai) this.linger(.75, .16); else if (big && k >= HEAVY) this.linger(.3, .4); if (guard) this.hapticAll(HAPTICS.clang(k)); else if (iai || this.e.both) this.hapticAll([...HAPTICS.cut(k), [60, 90, .3 + .6 * k, 160, .4 * k], [90, 60, .35 * k, 110, .1]]); this.e = null; this.wait = .55;
    }
    fail(s) { this.combo = 0; this.score = Math.max(0, this.score - 10); this.pop(s, W / 2, 230, '#ff6b6b', 46); this.freeze(.06); S.hit(.8, 'fist'); S.bad(); this.shake = 14; this.rumbleAll(70, .8, 220); this.e = null; this.wait = .8; }
    touch(b, t, end, steps) {
      const s = b.s, e = this.e; if (!s || s.done || !e || this.lock > 0) return;
      if (e.type === 'iai') { if (b.speed > 330 && !(this.dual && b.pad && b.pad === e.sheath)) { s.done = true; this.draw_(b, s); } return; }
      if (b.speed < 260 || b.back() || b.off(...CORE, NEAR, steps) > 18) return; s.done = true; this.hit(Math.atan2(b.v[1], b.v[0]), this.force(b, b.speed), b);
    }
    event(ev) { if (ev.type !== 'swing' || ev.from || this.lock > 0 || !this.e) return; const a = { left: PI, right: 0, up: PI / 2, down: -PI / 2 }[ev.dir]; if (this.e.type === 'iai') this.draw_(null, { v: [Math.cos(a), Math.sin(a)] }); else this.hit(a, ev.power, null); } // 鍵盤
    hit(a, power, b) {
      const e = this.e; if (e.t < .3) return; this.cutA = a; this.cutK = power;
      if (e.type === 'cut') { const off = Math.abs(((a - e.a) % PI + PI * 1.5) % PI - PI / 2) * DEG; if (off < 27) return this.win(14 + Math.round(power * 26) + (off < 10 ? 10 : 0), off < 10 ? '一刀兩斷！' : '斬！', off < 10, power, b); if (++e.bad > 1) return this.fail('刀路不對，被反擊'); this.combo = 0; this.lock = .5; e.t += .3; this.pop('刀路不對', W / 2, 250, '#ffb13c', 42); S.clang(); this.blow(power * .8, null, { dir: [-Math.cos(a), -Math.sin(a)], b, buzz: HAPTICS.clang }); this.onClang(b); }
      else if (e.type === 'both') { const was = this.hits[this.hits.length - 1]; this.hits.push({ t: this.t, b, k: power }); if (was && this.t - was.t < (this.dual ? .28 : .7) && (!this.dual || was.b !== b)) { e.both = true; this.win(50, '雙手斬！', true, Math.max(power, was.k), b); } }
    }
    draw_(b, s) { const e = this.e; this.cutA = Math.atan2(s.v[1], s.v[0]); if (e.state === 'armed') this.fail('太早拔刀！'); else if (e.state === 'go') { const ms = Math.round((this.t - e.go) * 1000), k = this.cutK = b ? this.force(b, b.speed) : .8; this.win(ms < 350 ? 100 : ms < 550 ? 70 : 40, `拔刀 ${ms} 毫秒`, true, .5 + k * .5, b); } }
    onClang() {}
    update(dt, input) {
      this.dual = input.dual; this.lock = Math.max(0, this.lock - dt); const g = input.guard; if (g && !this.was) this.guardAt = this.t; this.was = g; this.swords(input.hands);
      if (!this.e) { if ((this.wait -= dt) <= 0) this.spawn(); return; }
      const e = this.e; e.t += dt;
      if (e.type === 'iai') {
        if (e.state === 'idle') { e.hold = g && input.calm ? (e.hold || 0) + dt : 0; if (e.hold > .5) { e.state = 'armed'; e.sheath = input.guardPad; e.go = this.t + rand(1, 2.6); S.tick(); this.rumbleAll(200, .3, 60); } }
        else if (e.state === 'armed') { if (!g) { e.state = 'idle'; e.hold = 0; } else if (this.t >= e.go) { e.state = 'go'; S.go(); this.rumbleAll(250, 1, 100); } }
        else if (this.t - e.go > 1.2) return this.fail('慢了一步');
        if (e.t > e.life && e.state === 'idle') { this.e = null; this.wait = .3; } return;
      }
      if (e.type === 'block') { e.ok = this.stand(e.need); } if (e.t < e.life) return;
      if (e.type === 'block') { if (e.ok || !input.pads && g && this.t - this.guardAt < .45) this.win(45, '架住了', true, .9); else if (g) this.win(20, '勉強擋住', false, .4); else this.fail('沒擋住！'); } else this.fail('被打中了');
    }
    hud(c, x, y) {
      const e = this.e; if (!e) return; const iai = e.type === 'iai';
      if (e.type === 'cut') { if (this.t < 9) text(c, '順著發光的裂縫砍下去！', W / 2, 640, 40, '#ffe45c'); else if (this.lock) text(c, '刀卡住了', W / 2, 640, 34, '#ff9d6b'); }
      if (e.type === 'both') text(c, this.dual ? '兩手一起砍！' : '快速連砍兩刀！', W / 2, 640, 50, '#ffe45c');
      if (e.type === 'block') text(c, e.ok ? '擺好了，撐住！' : POSE[e.need], W / 2, 640, 50, e.ok ? '#5cffb0' : '#ffb13c');
      if (iai) text(c, { idle: this.dual ? '一手按住扳機扶刀鞘，另一手靜止' : '按住扳機，靜止不動', armed: '等……', go: '拔刀！！' }[e.state], W / 2, e.state === 'go' ? 250 : 640, e.state === 'go' ? 130 : 44, e.state === 'go' ? '#ff4f6d' : '#ffe45c');
    }
  }

  // ── 百鬼塔：三面有盾、一面空。刀先碰到哪一面就算砍哪一面，所以要繞過盾、從空的那側砍進去 ──
  // 每砍中一刀就換架勢。砍到盾會彈刀，連續第二次挨反擊；連續看對，傷害從 35% 爬到 100%
  const SIP = .2; // 喝一口珍奶回多少體力（上限的幾成）
  const STANCE = { grace: .4, stiff: .9, counter: 2, bite: .15, low: .35, full: 3 }, SIDES = ['left', 'right', 'up', 'down']; // grace：剛換架勢那一下砍錯不罰
  const ZONE = { left: [-.52, 1.38], right: [.52, 1.38], up: [0, 1.8], down: [0, .86] }, REACH = 15; // 四面的位置；刀離它 15 度內算碰到
  const MOB = ['👻', '🦝', '🐍', '🕷️', '🧟', '🦂', '🐗', '🦇', '👺', '🤡'], BOSS = ['👹', '🐲', '🦖', '🐙', '💀'];
  const REST = { every: 2, lock: 3, boss: 8, first: 1, fork: 1.5, wait: 25 }; // 每打倒幾隻選一次加持；停幾秒才能選（一般、頭目後、出發前、下塔或繼續）；多久沒選就自動選
  class Tower extends BladeGame {
    constructor(ctx) { super(180); this.st = { ...ctx.stats }; this.own = []; this.since = 0; this.bosses = 0; this.banked = false; this.riposte = -9; this.swift = false; this.burn = null; this.begun = 0; this.hp = this.st.hp; this.f = ctx.floor; this.first = ctx.floor; this.floors = 0; this.kills = 0; this.chests = []; this.meter = 0; this.cool = 0; this.lag = this.hp; this.read = 0; this.clangs = 0; this.stiff = 0; this.used = { ult: 0, heal: 0 }; this.next(); this.dead = .01; this.pause(true); }
    get top() { return this.floors ? this.f - 1 : 0; }
    has(k) { return this.own.includes(k); }
    get need() { return this.has('haste') ? .7 : 1; } // 集多少氣才能放必殺、喝珍奶
    get ready() { return this.meter >= this.need; }

    // ── 選加持：這段時間 dead 保持大於 0，所以砍不到、他也不會出招 ──
    pause(first) { const boss = !first && this.e.boss; this.since = 0; this.sels = {}; this.rest = { cards: root.Boon.draw(this.own, { hp: this.hp / this.st.hp, first }), t: 0, lock: first ? REST.first : boss ? REST.boss : REST.lock, first, boss, sel: 1 }; if (!first) S.good(); }
    // 頭目後選完加持，再選下塔或繼續。兩邊的結果都直接寫在牌上
    fork() {
      const say = (q) => [`金幣經驗 +${q.k * 100}%`, `多 ${q.mins.length} 個寶箱`], now = P.bank(this.bosses), then = P.bank(this.bosses + 1);
      this.sels = {}; this.rest = { fork: true, t: 0, lock: REST.fork, sel: 0, cards: [{ icon: '🏠', name: '下塔', lines: ['現在平安結束', ...say(now)] }, { icon: '⛩️', name: '繼續', lines: [`打過第 ${Math.ceil(this.f / 5) * 5} 層`, ...say(then), '倒下就沒有'] }] };
    }
    resting(dt, input) {
      const r = this.rest; this.time += dt; this.guard = false; this.dodge = 0; r.t += dt; // tick() 剛扣掉的時間補回來
      for (const h of input.hands || []) if ((!h.pad || h.pad.motion.speed < 90) && Math.abs(h.d.y) < .8) { const a = Math.atan2(h.d.x, h.d.z) * DEG, n = r.cards.length, k = n > 2 ? (a < -10 ? 0 : a > 10 ? 2 : 1) : n < 2 ? 0 : Math.abs(a) < 4 ? this.sels[h.hand] ?? r.sel : +(a > 0); if (this.sels[h.hand] !== k) { this.sels[h.hand] = k; r.sel = k; } } // 揮的時候不換，劈下去手會歪
      this.swords(input.hands); if (this.rest === r && r.t >= REST.wait) this.take(r.fork ? 0 : Math.min(1, r.cards.length - 1)); // 沒選：加持拿中間那張，下塔或繼續就平安下塔
    }
    take(i) {
      const r = this.rest, k = r.cards[i]; if (r.t < r.lock || !k) return; if (r.fork) { this.rest = null; this.dials = {}; S.good(); this.rumbleAll(220, .6, 160); if (i) this.next(); else { this.banked = true; this.time = 0; } return; }
      const b = root.Boon.BOONS[k], st = this.st;
      if (k === 'snack') this.hp = Math.min(st.hp, this.hp + Math.ceil(st.hp * .4)); else this.own.push(k); if (k === 'haste') { st.hp = Math.round(st.hp * .8); this.hp = Math.min(this.hp, st.hp); }
      this.rest = null; this.dials = {}; if (r.first) this.begun = this.t; this.pop(`${b.icon} ${b.name}`, W / 2, 330, '#ffe45c', 60); S.end(); this.rumbleAll(220, .6, 160); if (r.boss) this.fork(); else this.next();
    }
    next() { const e = P.enemy(this.f); this.e = { ...e, max: e.hp, s: e.boss ? BOSS[(this.f / 5 - 1) % BOSS.length] : MOB[(this.f - 1) % MOB.length], hurt: 0, stun: 0, in: 0 }; this.stance(); this.tele = null; this.wait = rand(2.2, 3.2); this.dead = 0; if (e.boss) { this.pop('頭目出現！', W / 2, 260, '#ff4f6d', 70); S.bad(); this.rumbleAll(70, 1, 500); } }
    stance() { const e = this.e, d = SIDES.filter((k) => !e.gaps || !e.gaps.includes(k) || e.stun > 0).sort(() => Math.random() - .5); e.gaps = d.slice(0, e.stun > 0 ? 2 : 1); this.set = this.t; }
    touch(b, t, end, steps) {
      const s = b.s; if (!s || s.done) return; if (this.rest) { if (b.pad && b.speed > 300 && s.v0[1] < -.62) { s.done = true; this.take(this.sels[b.hand] ?? this.rest.sel); } return; } // 往下劈＝選
      const near = (k) => b.off(...ZONE[k], NEAR, steps) < REACH;
      if (!s.skip) s.skip = SIDES.filter((k) => b.off(...ZONE[k], NEAR, 0, s.from) < REACH); else s.skip = s.skip.filter(near); // 起手時刀本來就擺在那一面，不算砍到
      if (b.speed < 240 || b.back()) return; const k = SIDES.find((q) => !s.skip.includes(q) && near(q)); if (k) { s.done = true; this.strike(k, this.force(b, b.speed), b); }
    }
    event(ev) {
      if (this.rest) { if (ev.type === 'hit' && !ev.from) this.take(ev.lane + 1); else if (ev.type === 'trigger' || ev.type === 'heal' && ev.from) this.take(this.sels[ev.from ? ev.from.hand : 'R'] ?? this.rest.sel); return; } // 鍵盤 1、2、3 送來的是 hit；手把按 A 也算確定
      if (ev.type === 'heal') this.heal(); else if (ev.type === 'swing' && !ev.from) this.strike(ev.dir, ev.power, null); // 鍵盤
    }
    // 集滿的氣二選一：放必殺，或喝珍奶回血。回傳有沒有喝到
    heal() {
      if (this.over) return false; if (!this.ready || this.hp >= this.st.hp) { this.pop(!this.ready ? '氣還沒集滿' : '體力是滿的', W / 2, 520, '#c9c4da', 34); return false; }
      const d = Math.ceil(Math.min(this.st.hp - this.hp, this.st.hp * SIP)); this.meter = 0; this.hp = Math.min(this.st.hp, this.hp + d); this.used.heal++; this.pop(`🧋 體力 +${d}`, W / 2, 520, '#5cffb0', 54); S.good(); this.rumbleAll(220, .5, 180); return true;
    }
    blocked(b) {
      if (this.t - this.set < STANCE.grace) return; // 盾正在移動：砍到只是沒用
      this.stiff = STANCE.stiff; this.read = 0; this.combo = 0; S.clang(); this.blow(.2 + this.cutK * .7, 'iron', { b, buzz: HAPTICS.clang }); if (b) this.bite(b, b.d, .16);
      if (++this.clangs >= STANCE.counter) { this.pop('反擊！', W / 2, 250, '#ff6b6b', 54); this.hurt(Math.ceil(this.e.atk * STANCE.bite)); } else this.pop('鏘！彈刀', W / 2, 250, '#ffb13c', 46);
    }
    strike(side, power, b) {
      const e = this.e; if (this.over || this.stiff > 0 || this.cool > 0 || this.dead || e.in < .5) return; this.cutK = power; if (!e.gaps.includes(side)) return this.blocked(b); this.cool = .26; this.clangs = 0;
      const ult = this.ready && this.guard, sharp = Math.min(1, this.read / STANCE.full), crit = this.t < this.riposte || Math.random() * 100 < this.st.crit;
      let d = this.st.atk * (.62 + power * .82) * 1.5 * (STANCE.low + (1 - STANCE.low) * sharp); if (crit) d *= 2; if (e.stun > 0) d *= 1.4; if (ult) d *= 4; if (this.swift) d *= 2; if (this.burn && this.has('lion')) d *= 1.4; d = Math.max(1, Math.round(d)); this.riposte = -9; this.swift = false;
      if (crit && this.has('oil')) this.burn = { d: Math.max(d * .05, this.burn ? this.burn.d : 0), n: 6, t: .5, r: 0 }; // 每半秒燒一次，共六次＝三成；r＝取整數剩下的零頭，留到下一次
      e.hp -= d; e.hurt = .18; this.score += Math.round(d / 5) + 5; this.hp = Math.min(this.st.hp, this.hp + d * this.st.steal / 100); const k = clamp(power * .8 + sharp * .2, 0, 1), way = b && b.s ? b.s.v : { left: [1, 0], right: [-1, 0], up: [0, -1], down: [0, 1] }[side]; if (b) this.bite(b, b.d, .03 + .08 * k);
      if (ult) { this.used.ult++; this.meter = 0; this.shake = 30; this.pop('必殺・百鬼斬！', W / 2, 200, '#ffe45c', 66); S.end(); this.freeze(.1); this.rumbleAll(160, 1, 450); } else { this.meter = Math.min(1, this.meter + .13 * (sharp === 1 && this.has('chain') ? 1.5 : 1)); this.blow(k, 'fist', { dir: way, x: ZONE[side][0], b, buzz: HAPTICS.cut }); }
      this.pop(heavy(power, `${crit ? '暴擊 ' : sharp === 1 ? '看穿 ' : ''}${d}`), W / 2 + rand(-120, 120), 330 + rand(-50, 40), crit ? '#ff9d3c' : GRADE[grade(power)], ult ? 80 : 30 + 24 * power + 12 * Math.max(sharp, crit ? 1 : 0));
      S.cut(k, ZONE[side][0]); this.combo++; if (e.stun <= 0) this.read++; // 破防時亂砍不算看對
      if (e.hp <= 0) this.kill(); else this.stance();
    }
    kill() {
      const e = this.e; this.dead = .01; this.burn = null; this.since++; if (e.boss) this.bosses++; this.floors++; this.kills++; this.score += 50 + this.f * 5; this.tele = null; this.hp = Math.min(this.st.hp, this.hp + this.st.hp * .2);
      const luck = 1 + this.st.luck / 100; if (e.boss || Math.random() < .35 * luck) { this.chests.push({ ilvl: this.f, min: e.boss ? 2 : 0 }); this.pop(e.boss ? '🎁 頭目寶箱！' : '🎁 掉寶了！', W / 2, 450, '#ffe45c', 50); }
      S.end(); this.rumbleAll(200, .8, 250); this.f++;
    }
    hurt(d) { this.hp -= d; this.combo = 0; this.shake = 24; this.flash = .3; this.pop(`−${d}`, W / 2, 560, '#ff6b6b', 60); S.bad(); this.rumbleAll(70, 1, 300); if (this.hp <= 0) { this.hp = 0; this.over = 1.6; this.pop(this.bosses ? '倒下了…寶物還在，下塔獎勵沒了' : '倒下了…寶物都還在', W / 2, 330, '#ff9d6b', this.bosses ? 48 : 56); } }
    update(dt, input) {
      if (this.over) { this.over -= dt; if (this.over <= 0) this.time = 0; this.over = Math.max(.001, this.over); return; }
      this.cool -= dt; this.flash = Math.max(0, (this.flash || 0) - dt); this.lag += (this.hp - this.lag) * dt * 4;
      this.pads = input.pads; if (this.rest) return this.resting(dt, input);
      const g = input.guard, e = this.e; if (g && !this.guard) this.gAt = this.t; this.guard = g; this.dodge = input.dodge; this.stiff -= dt; e.in += dt; e.hurt -= dt; const broken = e.stun > 0; e.stun -= dt; if (broken && e.stun <= 0) this.stance(); this.swords(input.hands);
      if (this.dead) { if ((this.dead += dt) > 1.1) { if (e.boss || this.since >= REST.every) this.pause(); else this.next(); } return; }
      const f = this.burn; if (f && (f.t -= dt) <= 0) { const w = f.d * (this.has('lion') ? 1.4 : 1) + f.r, d = Math.round(w); f.r = w - d; f.t += .5; if (--f.n <= 0) this.burn = null; e.hp -= d; e.hurt = .1; this.score += Math.round(d / 5); this.pop(`🔥${d}`, W / 2 + 150, 300, '#ff9d3c', 28, f); if (e.hp <= 0) return this.kill(); }
      if (this.tele) {
        const q = this.tele; q.t += dt; q.ok = q.k === 'block' && this.stand(q.need); if (q.t < q.life) return; const k = q.k; this.tele = null; this.wait = rand(2, 3.4) * (e.boss ? .75 : 1);
        if (k === 'block') { // 刀架對方向＝架開破防；只按扳機＝擋掉大半
          if (q.ok || !input.pads && g && this.t - this.gAt < .45) { e.stun = this.has('crack') ? 3.5 : 2.5; if (this.has('riposte')) this.riposte = this.t + 3; this.stance(); this.meter = Math.min(1, this.meter + .3); this.score += 30; this.pop('架開了！破防', W / 2, 480, '#ffe45c', 52); S.clang(); S.good(); this.rumbleAll(250, 1, 120); } else this.hurt(g ? Math.ceil(e.atk * .25) : e.atk); }
        else if (this.dodge === k) { this.swift = this.has('swift'); this.meter = Math.min(1, this.meter + .15); this.score += 20; this.pop('閃過！', W / 2 + k * 260, 520, '#7df9ff', 50); S.good(); } else this.hurt(e.atk);
      } else if (e.stun <= 0 && (this.wait -= dt) <= 0) { this.tele = { k: pick(['block', -1, 1]), need: pick(['h', 'v']), t: 0, life: Math.max(1.1, 1.6 - this.f * .012) }; S.tone(330, .15, { to: 220 }); this.rumbleAll(100, .4, 80); }
    }
    hud(c) { // 血條與提示。盾和空檔是場景裡的實物，不畫在這裡
      const { box, bar } = root.Kit, e = this.e, q = this.tele, tk = q && q.k;
      if (!this.dead) { bar(c, W / 2 - 250, 96, 500, 30, e.hp / e.max, e.boss ? '#ff3c5a' : '#ff9d3c'); text(c, `${Math.max(0, e.hp)}`, W / 2, 111, 22); if (e.stun > 0) text(c, '破防！快砍', W / 2, 190, 40, '#ffe45c'); }
      if (this.read && !this.rest && !(e.stun > 0)) for (let i = 0; i < STANCE.full; i++) { c.fillStyle = i < this.read ? '#ffe45c' : 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(W / 2 + (i - 1) * 30, 150, 9, 0, 7); c.fill(); }
      if (tk === 'block') text(c, q.ok ? '擺好了，撐住！' : POSE[q.need], W / 2, 600, 46, q.ok ? '#5cffb0' : '#ffb13c'); else if (tk) text(c, tk > 0 ? '往右傾閃開！' : '往左傾閃開！', W / 2, 600, 46, '#5cffb0'); else if (this.stiff > 0) text(c, '刀被彈開', W / 2, 608, 36, '#ffb13c'); else if (!this.rest && this.t - this.begun < 9) text(c, '繞過盾，從空的那一面砍進去！', W / 2, 608, 36);
      bar(c, 40, 640, 420, 36, this.lag / this.st.hp, '#ffb3b3'); if (this.hp > 0) box(c, 43, 643, Math.max(30, 414 * this.hp / this.st.hp), 30, 15, this.hp / this.st.hp < .3 ? '#ff3c5a' : '#5cffb0'); text(c, `❤ ${Math.ceil(this.hp)}／${this.st.hp}`, 250, 658, 24);
      bar(c, W - 460, 640, 420, 36, Math.min(1, this.meter / this.need), this.ready ? '#ffe45c' : '#c78bff'); text(c, !this.ready ? '集氣' : (this.pads ? '扳機＋揮砍＝必殺' : 'Shift＋砍＝必殺') + (this.hp < this.st.hp ? (this.pads ? '　A／→＝回血' : '　H＝回血') : ''), W - 250, 658, 22); text(c, `第 ${this.dead && this.floors ? this.f - 1 : this.f} 層　⚔️${this.st.atk}　🎁${this.chests.length}`, W / 2, 658, 28, '#ffe45c');
      this.own.forEach((k, i) => root.Kit.emoji(c, root.Boon.BOONS[k].icon, 62 + i * 46, 610, 34));
      if (this.bosses && !this.rest) { const q = P.bank(this.bosses); text(c, `平安下塔 +${q.k * 100}%　🎁${q.mins.length}`, W - 250, 612, 22, '#ffe45c'); }
      if (this.flash) { c.fillStyle = `rgba(255,30,60,${this.flash})`; c.fillRect(-40, -40, W + 80, H + 80); }
      if (this.rest) this.deck(c);
    }
    deck(c) { // 三張加持牌，或下塔／繼續兩張
      const { box, emoji } = root.Kit, r = this.rest, left = r.lock - r.t, n = r.cards.length; c.fillStyle = 'rgba(8,4,24,.55)'; c.fillRect(-40, -40, W + 80, 670);
      text(c, r.fork ? '要帶著獎勵下塔，還是繼續？' : r.first ? '出發前，選一張加持' : r.boss ? '頭目倒下！喘口氣，選一張加持' : '休息一下，選一張加持', W / 2, 176, 40, '#ffe45c');
      r.cards.forEach((k, i) => { const b = root.Boon.BOONS[k] || k, on = r.sel === i && left <= 0, x = W / 2 + (i - (n - 1) / 2) * 300, y = on ? 224 : 236; box(c, x - 134, y - 4, 268, 308, 24, on ? '#ffe45c' : '#4a3a8c'); box(c, x - 129, y + 1, 258, 298, 20, '#1b1140'); c.globalAlpha = left > 0 ? .6 : 1; emoji(c, b.icon, x, y + 66, 76); text(c, b.name, x, y + 142, 40, on ? '#ffe45c' : '#fff'); if (b.tag) text(c, b.tag, x, y + 180, 20, '#9f93d8'); b.lines.forEach((s, j) => text(c, s, x, y + (b.tag ? 218 + j * 32 : 180 + j * 29), 25, '#d8d2ff')); if (!this.pads) text(c, `${i + 1}`, x - 104, y + 30, 26, '#9f93d8'); c.globalAlpha = 1; });
      text(c, left > 0 ? `手放鬆，${Math.ceil(left)} 秒後可以選` : `${r.fork ? '時間到也算平安下塔。' : ''}${this.pads ? '指著牌，往下劈或扣扳機' : r.fork ? '按 1、2，或用滑鼠點' : '按 1、2、3，或用滑鼠點'}　${Math.ceil(REST.wait - r.t)}`, W / 2, 580, 30, left > 0 ? '#7df9ff' : '#fff');
    }
  }
  Object.assign(root.Kit, { Edge, BladeGame, Slice, Samurai, Tower, ZONE, NEAR, STANCE });
})(window);
