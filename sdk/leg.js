// 綁在大腿上的手把：跑、跳、左右跳、蹲。綁的角度不限，左右方向靠校正學
(function (root) {
  'use strict';
  const { vec } = typeof require !== 'undefined' ? require('./motion.js') : root.MotionLib;
  const { translator } = typeof require !== 'undefined' ? require('./i18n.js') : root.I18nLib;
  const { dot, add, norm, len } = vec, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DEG = 180 / Math.PI;
  const TUNING = {
    lift: 12,          // 跑：大腿抬起幾度算一次
    air: 0.16,         // 跳：離地多久（秒）
    side: 0.7,         // 左右跳：側向速度（公尺／秒）
    squat: 45,         // 蹲：大腿彎下幾度
    kickSpeed: 330, kickAngle: 40, // 踢：大腿甩起來的角速度、至少抬幾度
    pedal: 14,         // 踩踏：大腿上下幾度算一圈
    S: [0, 0, -1],     // 玩家右邊在手把座標的方向（預設：按鍵面朝左）
  };
  // 使用者的細部設定，倍率越大越靈敏
  function tune(T, m) { const k = (n) => m[n] || 1; return { ...T, lift: T.lift / k('run'), air: Math.max(0.06, T.air / k('jump')), side: T.side / k('hop'), squat: clamp(T.squat / k('squat'), 25, 85), kickSpeed: T.kickSpeed / k('kick'), kickAngle: Math.max(15, T.kickAngle / k('kick')), pedal: T.pedal / k('pedal') }; }
  class Leg {
    constructor(onEvent) { this.onEvent = onEvent || (() => {}); this.T = TUNING; this.cal = null; this.mods = null; this.N = null; this.clock = 0; this.reset(); }
    reset() { this.low = 0; this.high = 0; this.rising = false; this.liftAt = -9; this.gaps = []; this.air = 0; this.ground = 1; this.vel = [0, 0, 0]; this.peak = 0; this.hopAt = -9; this.jumpAt = -9; this.jumped = false; this.bent = 0; this.squat = false; this.angle = 0; this.calm = 0; this.rate = 0; this.kick = null; this.kickAt = -9; this.turns = []; this.turnAt = -9; this.pLow = 90; this.pHigh = 0; this.pUp = false; }
    setCal(cal) { this.cal = cal; this._build(); if (cal && cal.N) this.N = cal.N; this.reset(); }
    tune(mods) { this.mods = mods; this._build(); }
    _build() { const T = this.cal ? { ...TUNING, ...this.cal } : TUNING; this.T = this.mods ? tune(T, this.mods) : T; }
    recenter(up) { if (up && (!this.N || this.calm > 0.4)) this.N = [...up]; } // 站穩時才更新站姿
    get cadence() { return this.clock - this.liftAt > 1 || !this.gaps.length ? 0 : 120 / (this.gaps.reduce((a, b) => a + b) / this.gaps.length); } // 這條腿抬一次＝兩步
    // 騎車模式：坐著踩，只看大腿上下，不判跑跳蹲踢
    set mode(m) { this._mode = m; this.reset(); } get mode() { return this._mode || 'stand'; }
    get rpm() { return this.clock - this.turnAt > 2 || !this.turns.length ? 0 : 60 / (this.turns.reduce((a, b) => a + b) / this.turns.length); }
    _pedal(a) {
      const T = this.T, now = this.clock;
      if (this.pUp) { this.pHigh = Math.max(this.pHigh, a); if (a < this.pHigh - T.pedal * 0.6) { this.pUp = false; this.pLow = a; } return; }
      this.pLow = Math.min(this.pLow, a); if (a < this.pLow + T.pedal) return;
      this.pUp = true; this.pHigh = a; const gap = now - this.turnAt; this.turnAt = now; if (gap > 2) this.turns = []; else if (gap > 0.3) { this.turns.push(gap); if (this.turns.length > 3) this.turns.shift(); } else return;
      this.onEvent({ type: 'pedal', rpm: this.rpm });
    }
    // 踢：很快甩起來、又馬上放下。跑步中的抬腿、蹲下（會停在底部）都不算
    _kick(a, up, dt) {
      const T = this.T, now = this.clock; let k = this.kick;
      if (!k) { if (this.rate > T.kickSpeed * 0.5 && !(this.gaps.length > 1 && this.gaps.reduce((p, q) => p + q) / this.gaps.length < 1) && !this.air && now - this.kickAt > 0.4) this.kick = { t: 0, from: Math.max(0, a - 10), top: a, peak: this.rate, up: [...up] }; return; }
      k.t += dt; k.peak = Math.max(k.peak, this.rate); if (a > k.top) { k.top = a; for (let i = 0; i < 3; i++) k.up[i] = up[i]; }
      if (k.t > 0.7 || this.air > 0.06) { this.kick = null; return; }
      if (a > k.top - 12) return; this.kick = null; if (k.peak < T.kickSpeed || k.top - k.from < T.kickAngle) return;
      const side = dot(add(k.up, this.N, -dot(k.up, this.N)), T.S), whole = Math.sin(k.top / DEG); this.kickAt = now; // 腿抬高時，大腿往哪邊倒就是往哪踢
      this.onEvent({ type: 'kick', dir: Math.abs(side) > whole * 0.7 ? 'side' : 'front', angle: k.top, speed: k.peak, power: clamp((k.peak - T.kickSpeed) / 700, 0, 1) });
    }
    sample(acc, up, dt = 0.005) {
      if (!up) return; const T = this.T, now = this.clock += dt, g = len(acc); if (!this.N) this.N = [...up];
      this.calm = Math.abs(g - 1) < 0.12 ? this.calm + dt : 0;
      this.angle = Math.acos(clamp(dot(up, this.N), -1, 1)) * DEG; const a = this.angle; this.rate += (((a - (this.was ?? a)) / dt) - this.rate) * 0.25; this.was = a;
      if (this.mode === 'pedal') { this._pedal(a); if (this.tap) this.tap(g, dt); return; }
      // 離地：幾乎感覺不到重力
      if (g < 0.45) { this.air += dt; this.ground = 0; } else { this.ground += dt; if (this.ground > 0.03) { this.air = 0; this.jumped = false; } }
      // 側向速度：蹬出去時累積；離地時保持，落地煞車剛好抵消
      const vert = dot(acc, up) - dot(up, up), keep = this.air ? 1 : 1 - dt / 0.35, vel = this.vel;
      for (let i = 0; i < 3; i++) vel[i] = vel[i] * keep + (acc[i] - up[i] - up[i] * vert) * 9.8 * dt;
      const s = dot(vel, T.S);
      if (Math.abs(s) > Math.abs(this.peak) || s * this.peak < 0) this.peak = s;
      if (Math.abs(this.peak) > T.side && now - this.hopAt > 0.6 && now - this.jumpAt > 0.5 && (Math.abs(s) < Math.abs(this.peak) * 0.9 || this.air > 0.04)) {
        this.hopAt = now; this.jumped = true; this.onEvent({ type: 'hop', dir: this.peak > 0 ? 1 : -1, v: Math.abs(this.peak) }); this.peak = 0;
      }
      if (this.air >= T.air && !this.jumped && now - this.hopAt > 0.6 && now - this.jumpAt > 0.4) { this.jumped = true; this.jumpAt = now; this.onEvent({ type: 'jump' }); }
      this._kick(a, up, dt);
      // 蹲：彎著停住，跑步抬腿很快就放下所以不算
      this.bent = a > T.squat ? this.bent + dt : 0;
      if (!this.squat && this.bent > 0.3) { this.squat = true; this.onEvent({ type: 'squat' }); } else if (this.squat && a < T.squat * 0.65) { this.squat = false; this.onEvent({ type: 'stand' }); }
      // 跑：大腿一抬一放
      if (this.rising) { this.high = Math.max(this.high, a); if (a < this.high - T.lift * 0.6) { this.rising = false; this.low = a; } }
      else { this.low = Math.min(this.low, a); if (a > this.low + T.lift && !this.squat && !this.air) {
        this.rising = true; this.high = a; const gap = now - this.liftAt; this.liftAt = now;
        if (gap > 1.4) this.gaps = []; else if (gap > 0.2) { this.gaps.push(gap); if (this.gaps.length > 3) this.gaps.shift(); }
        this.onEvent({ type: 'step', n: 2 }); } }
      if (this.tap) this.tap(g, dt);
    }
  }

  // ── 綁腿校正：站好 → 跑 → 跳 → 左跳 → 右跳 → 蹲 → 試用 ──
  const STEPS = [
    { id: 'still', icon: '🧍' },
    { id: 'run', icon: '🏃', need: 6 },
    { id: 'jump', icon: '⬆️', prep: 1, need: 2 },
    { id: 'left', icon: '⬅️', prep: 1, need: 2 },
    { id: 'right', icon: '➡️', prep: 1, need: 2 },
    { id: 'squat', icon: '⬇️', prep: 1, need: 1 },
    { id: 'try', icon: '✅' },
  ], REST = 2, CALM = 0.5;
  class LegCal {
    constructor(leg, t = translator('zh-TW')) { this.t = t; this.leg = leg; this.old = leg.cal; this.leg.setCal(null); this.i = 0; this.note = ''; this.d = { air: [], lifts: [], left: [], right: [], runVel: [], runAir: 0 }; this.total = STEPS.length; this.rest = REST; leg.tap = (g, dt) => this.tap(g, dt); this.enter(); }
    get step() { const s = STEPS[this.i], o = { ...s, title: this.t('leg.' + s.id) }; if (s.prep) o.prep = this.t(`leg.${s.id}.prep`); return o; } get need() { return STEPS[this.i].need || 0; }
    relax() { this.resting = true; this.restT = 0; this.act = null; }
    enter() { this.count = 0; this.stillT = 0; this.resting = false; this.act = null; this.bent = 0; this.lastHigh = 0; if (this.step.prep) this.relax(); }
    next() { this.i++; this.enter(); if (this.step.id === 'try') this.leg.setCal(this.result()); }
    back(id, note) { this.i = STEPS.findIndex((s) => s.id === id); this.note = note; if (this.d[id]) this.d[id] = []; if (id === 'left') this.d.right = []; if (id === 'jump') this.d.air = []; this.enter(); }
    cancel() { this.leg.tap = null; this.leg.setCal(this.old); }
    stroke() {}
    done() { this.note = ''; if (++this.count >= this.need) this.next(); else this.relax(); }
    tap(g, dt) {
      const id = STEPS[this.i].id, L = this.leg, d = this.d; if (this.resting) { this.restT += dt; if (this.restT > REST && L.calm > CALM) this.resting = false; return; }
      if (id === 'still') { this.stillT = L.calm > 0 && L.angle < 6 ? this.stillT + dt : 0; if (!this.stillT) L.N = null; if (this.stillT > 1.2) this.next(); }
      else if (id === 'run') {
        d.runVel.push([...L.vel]); if (d.runVel.length > 4000) d.runVel.shift(); d.runAir = Math.max(d.runAir, L.air); if (L.rising) this.lastHigh = Math.max(this.lastHigh, L.angle); else if (this.lastHigh) { d.lifts.push(this.lastHigh); this.lastHigh = 0; if (++this.count >= this.need) this.next(); }
      } else if (id === 'squat') { this.bent = L.angle > 30 ? this.bent + dt : 0; if (this.bent) this.deep = Math.max(this.deep || 0, L.angle); if (this.bent > 0.6) { d.deep = this.deep; this.done(); } }
      else if (id !== 'try') { // 跳：從一動到站穩算一次
        if (!this.act) { if (L.calm > 0) return; this.act = { air: 0, v: [0, 0, 0], t: 0 }; }
        const a = this.act; a.t += dt; a.air = Math.max(a.air, L.air); if (len(L.vel) > len(a.v)) a.v = [...L.vel]; if (L.calm < 0.35) return; this.act = null;
        if (id === 'jump') { if (a.air < 0.1) { if (a.t > 0.6) this.note = this.t('leg.note.high'); return this.relax(); } d.air.push(a.air); return this.done(); }
        if (len(a.v) < 0.5) { if (a.t > 0.6) this.note = this.t('leg.note.far'); return this.relax(); }
        d[id].push(a.v); if (id === 'right' && this.count + 1 >= this.need) { const [l, r] = ['left', 'right'].map((k) => d[k].reduce((p, q) => add(p, q, 1), [0, 0, 0])); if (dot(norm(l), norm(r)) > -0.4) return this.back('left', this.t('leg.note.sides')); } this.done();
      }
    }
    update() {} // 感測資料一筆一筆從 tap 進來
    confirm() { if (this.step.id !== 'try') return null; this.leg.tap = null; return this.leg.cal; }
    result() {
      const d = this.d, sum = (k) => d[k].reduce((p, q) => add(p, q, 1), [0, 0, 0]), S = norm(add(sum('right'), sum('left'), -1)), hop = Math.min(...[...d.left, ...d.right].map((v) => Math.abs(dot(v, S)))), run = Math.max(0, ...d.runVel.map((v) => Math.abs(dot(v, S)))), lift = [...d.lifts].sort((a, b) => a - b)[d.lifts.length >> 1], jump = Math.min(...d.air);
      return { v: 1, S, N: [...this.leg.N], side: Math.min(Math.max(hop * 0.55, run * 1.25, 0.35), hop * 0.85), air: Math.min(Math.max(jump * 0.5, d.runAir * 1.25, 0.08), jump * 0.85), lift: clamp(lift * 0.4, 6, 20), squat: clamp(d.deep * 0.7, 30, 60) };
    }
  }
  const api = { Leg, LegCal, STEPS, TUNING };
  if (typeof module !== 'undefined') module.exports = api; else root.LegLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
