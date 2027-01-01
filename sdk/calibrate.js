// 校正流程：靜置 → 指向中左右 → 四方向各揮兩下 → 轉彎中左右（照選的握法）→ 試用確認
(function (root) {
  'use strict';
  const { TUNING, vec } = typeof require !== 'undefined' ? require('./motion.js') : root.MotionLib;
  const { translator } = typeof require !== 'undefined' ? require('./i18n.js') : root.I18nLib;
  const { dot, add, norm, len } = vec;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const STEPS = [
    { id: 'still', icon: '🎮' },
    { id: 'aimC', pose: 1, icon: '⏺️' },
    { id: 'aimL', pose: 1, icon: '⬅️' },
    { id: 'aimR', pose: 1, icon: '➡️' },
    { id: 'left', swing: 1, icon: '⬅️' },
    { id: 'right', swing: 1, icon: '➡️' },
    { id: 'up', swing: 1, icon: '⬆️' },
    { id: 'down', swing: 1, icon: '⬇️' },
    { id: 'wheelC', pose: 1, icon: '🚗' },
    { id: 'wheelL', pose: 1, icon: '↩️' },
    { id: 'wheelR', pose: 1, icon: '↪️' },
    { id: 'try', pose: 1, icon: '✅' },
  ];
  // 直握的人全程不用換握法，說明文字不同。文字都在 i18n.js
  const UP = {
    wheelC: { icon: '✊' },
    wheelL: {},
    wheelR: {},
    try: {},
  };
  const REST = 2, CALM = 0.5; // 每一下之前留給玩家移回來的時間（秒），之後要停穩這麼久才開始收
  const NEED = 2, QUIET = 0.6; // 每個方向揮幾下；停多久算揮完

  class Calibrator {
    constructor(motion, grip = 'up', t = translator('zh-TW')) { this.t = t; this.m = motion; this.grip = grip; this.old = motion.cal; motion.setCal(null); this.i = 0; this.note = ''; this.d = {}; this.enter(); }
    get step() { const s = STEPS[this.i], up = this.grip === 'up' && UP[s.id], o = { ...s, ...up, title: this.t(`cal.${s.id}${up ? '.up' : ''}`) }; if (s.swing) o.prep = this.t(`cal.${s.id}.prep`); return o; }
    relax() { this.resting = true; this.restT = this.calm = 0; this.best = null; }
    enter() { this.resting = false; if (this.step.swing) this.relax(); this.count = 0; this.best = null; this.quiet = 0; this.sum = [0, 0]; if (this.step.id === 'still') this.m.still = 0; }
    next() { this.i++; this.enter(); }
    back(id, note) { this.i = STEPS.findIndex((s) => s.id === id); this.note = note; this.enter(); }
    cancel() { this.m.setCal(this.old); }

    stroke(s) { // 往回拉和收手也會有動作，取最快的那一下
      if (!this.step.swing || this.resting || s.peak < 200) return;
      this.quiet = 0; if (!this.best || s.peak > this.best.peak) this.best = s;
    }
    update(dt) {
      if (this.step.id === 'still' && this.m.still > 200) { this.m.bias = [...this.m.mean]; this.note = ''; this.next(); return; }
      if (this.resting) { // 移回起點，這段時間怎麼動都不算
        this.restT += dt; this.calm = this.m.speed < 70 ? this.calm + dt : 0; if (this.restT >= REST && this.calm >= CALM) this.resting = false; return;
      }
      if (!this.best || (this.quiet += dt) < QUIET) return;
      const s = this.best, l = Math.hypot(s.x, s.y) || 1; this.best = null; this.quiet = 0; this.note = '';
      this.sum[0] += s.x / l; this.sum[1] += s.y / l; (this.d.peaks ||= []).push(s.peak);
      if (++this.count < NEED) return this.relax();
      const id = this.step.id, k = Math.hypot(...this.sum);
      if (k < NEED * 0.7) { this.d.peaks.splice(-NEED); this.back(id, this.t('cal.note.twice')); return; }
      this.d[id] = this.sum.map((v) => v / k);
      if (id === 'down') {
        const { left, right, up, down } = this.d, o = (a, b) => a[0] * b[0] + a[1] * b[1];
        if (o(left, right) > -0.3 || o(up, down) > -0.3 || [[left, up], [left, down], [right, up], [right, down]].some(([a, b]) => o(a, b) > 0.8)) {
          this.d.peaks = []; this.back('left', this.t('cal.note.four')); return;
        }
      }
      this.next();
    }
    // 按下確認鍵：記住目前姿勢。回傳校正結果代表完成
    confirm() {
      const d = this.d, m = this.m, id = this.step.id;
      if (!this.step.pose) return null;
      if (id === 'try') return m.cal;
      this.note = '';
      if (id === 'aimC') m.recenter();
      if (id === 'aimL') d.aimL = m.yawRaw;
      if (id === 'aimR') {
        d.aimR = m.yawRaw;
        if (d.aimL * d.aimR >= 0 || Math.min(Math.abs(d.aimL), Math.abs(d.aimR)) < 6) { this.back('aimC', this.t('cal.note.aim')); return null; }
      }
      if (id === 'wheelC') d.wheelC = [...m.up];
      if (id === 'wheelL') d.wheelL = [...m.up];
      if (id === 'wheelR') {
        const C = d.wheelC, free = this.grip === 'up', side = add(m.up, d.wheelL, -1); let L = add(side, C, -dot(side, C));
        if (free && Math.abs(norm(L)[1]) > 0.8 && len(L) > 0.1) L = [0, Math.sign(L[1]), 0]; // 轉的時候手有點抬高也不算進去
        const N = norm(L), raw = (u) => { const l = dot(u, N); return Math.atan2(l, free ? len(add(u, N, -l)) : dot(u, C)) * 180 / Math.PI; }, angle = (u) => raw(u) - raw(C);
        const l = len(L) > 0.1 ? -angle(d.wheelL) : 0, r = len(L) > 0.1 ? angle(m.up) : 0;
        if (l < 10 || r < 10) { this.back('wheelC', this.t('cal.note.wheel')); return null; }
        d.wheel = { playerLeft: N, steerL: clamp(l * 0.9, 12, 80), steerR: clamp(r * 0.9, 12, 80) };
        m.setCal(this.result()); m.recenter(N, free); m.neutral = { L: N, U: C, offset: raw(C) * Math.PI / 180, free };
      }
      this.next(); return null;
    }
    result() {
      const d = this.d, p = [...d.peaks].sort((a, b) => a - b), T = TUNING;
      const swingSpeed = clamp(p[0] * 0.6, 220, 600), k = swingSpeed / T.swingSpeed;
      const laneAngle = clamp(Math.min(Math.abs(d.aimL), Math.abs(d.aimR)) / 2, 5, 25);
      return {
        v: 1, ...d.wheel, dirs: { left: d.left, right: d.right, up: d.up, down: d.down },
        swingSpeed, throwSpeed: T.throwSpeed * k, hitSpeed: Math.max(T.strokeStart + 20, T.hitSpeed * k),
        powerMin: swingSpeed * 0.75, powerMax: clamp(p[p.length >> 1] * 1.4, swingSpeed * 1.8, 2200),
        laneAngle, laneClamp: laneAngle * 2.4, laneSign: d.aimR > 0 ? 1 : -1,
      };
    }
  }
  const api = { Calibrator, STEPS, NEED, REST };
  if (typeof module !== 'undefined') module.exports = api; else root.CalLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
