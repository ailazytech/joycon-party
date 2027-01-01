// MotionKit：對外的入口。連手把、指定誰的哪個部位、收動作事件、校正、錄動作、換身分
(function (root) {
  'use strict';
  const R = (f, g) => (typeof require !== 'undefined' ? require(f) : root[g]);
  const { JoyCon, Stream, VENDOR, KINDS } = R('./joycon.js', 'JoyConLib'), { Motion, TUNING, powerOut } = R('./motion.js', 'MotionLib'), { Leg, LegCal, TUNING: LEG } = R('./leg.js', 'LegLib'), { Calibrator, REST } = R('./calibrate.js', 'CalLib'), G = R('./gesture.js', 'GestureLib'), { Profiles, memory } = R('./profile.js', 'ProfileLib'), I18n = R('./i18n.js', 'I18nLib'), { Settings, SCHEMA } = R('./settings.js', 'SettingsLib'), { Track } = R('./track.js', 'TrackLib'), { HAPTICS } = R('./haptics.js', 'HapticsLib');
  const BODY = { leftHand: 'L', rightHand: 'R', leftThigh: 'H', rightThigh: 'G' }, NAME = { leftHand: '左手', rightHand: '右手', leftThigh: '左腿', rightThigh: '右腿' };
  const bare = (k) => k.slice(k.indexOf(':') + 1), bodyOf = (h) => Object.keys(BODY).find((k) => BODY[k] === h) || null, isLeg = (b) => /Thigh$/.test(b || '');
  const SPACED = new Set(['swing', 'throw', 'hit', 'punch', 'kick', 'gesture']), OFF = Object.fromEntries(SCHEMA.filter((s) => s.key.startsWith('on.')).map((s) => [s.key.slice(3), s.key])); // SPACED：受「兩次動作最短間隔」管的事件
  OFF.force = OFF.swing; OFF.stand = OFF.squat; OFF.poseend = OFF.pose;

  class MotionKit {
    // hid：預設 navigator.hid；storage：預設 localStorage；max：最多幾支；locale：預設語言，不給就看瀏覽器；settings：這個遊戲的預設手感
    constructor({ hid, storage, prefix = 'motionkit', max = 8, autoReconnect = true, locale, settings } = {}) {
      this._locale = I18n.match(locale ? [locale] : (root.navigator && (root.navigator.languages || [root.navigator.language])) || []); this.t = (key, vars) => I18n.text(this.locale, key, vars); this.seats = new Map(); this.sets = new Map();
      this.hid = hid || (root.navigator && root.navigator.hid) || null; this.max = max; this.pads = new Map(); this.serial = 0; this.fns = new Map();
      this.profiles = new Profiles(storage, prefix, this.t); this.profiles.onChange = (p) => { this.sets.clear(); for (const [n, id] of this.seats) if (!this.profiles.has(id)) this.seats.delete(n); for (const q of this.pads.values()) this.apply(q); this.emit({ type: 'profile', profile: p }); };
      this.settings = new Settings({ t: this.t, data: (id) => this.profiles.open(id), where: (pad) => ({ part: this.part(pad), profile: this.profileOf(pad) }), save: (id) => { const ok = id === null || this.profiles.save(id); for (const q of this.pads.values()) this.tune(q); this.emit({ type: 'settings' }); return ok; } }, settings);
      void this.gestures; // 先把範本準備好，不要等到第一個動作才算
      if (this.hid && autoReconnect) this.watch();
    }
    get supported() { return !!this.hid; }
    // ── 語言：這個身分選過的優先，其次是建構時給的，再來看瀏覽器 ──
    get locale() { const own = this.profiles && this.profiles.data.locale; return own && I18n.has(own) ? own : this._locale; }
    set locale(code) { const c = I18n.match([code], null); if (!c) throw new Error('locale: ' + code); this.profiles.data.locale = c; this.profiles.save(); this.emit({ type: 'locale', locale: c }); }
    // ── 誰坐第幾個位子：兩個人同時玩時各用各的身分（校正、設定、動作）。沒指定的都用目前身分 ──
    seat(player, id) { if (id && !this.profiles.has(id)) throw new Error('profile: ' + id); if (id) this.seats.set(player, id); else this.seats.delete(player); for (const p of this.pads.values()) if (p.player === player) this.apply(p); }
    profileOf(pad) { return this.seats.get(pad.player) || this.profiles.index.current; }
    gesturesOf(pad) { return this._set(this.profileOf(pad)); }
    get gestures() { return this._set(this.profiles.index.current); }
    _set(id) { let g = this.sets.get(id); if (!g) { this.sets.set(id, g = G.GestureSet.from(this.profiles.open(id).gestures)); if (g.dirty) g.train(); } return g; }
    on(type, fn) { const s = this.fns.get(type) || new Set(); this.fns.set(type, s.add(fn)); return () => s.delete(fn); }
    emit(e) { for (const k of [e.type, '*']) for (const f of this.fns.get(k) || []) f(e); }
    watch() {
      this.hid.getDevices().then((l) => l.forEach((d) => this.add(d))).catch(() => {});
      this.hid.addEventListener('connect', (e) => this.add(e.device)); this.hid.addEventListener('disconnect', (e) => this.drop(e.device));
      this.timer = setInterval(() => { const t = performance.now(); for (const p of this.pads.values()) if (p.ready && t - (p.lastReport || p.readyAt || t) > 3000) p.wake().catch(() => {}); }, 3000);
    }
    // 跳出瀏覽器的選擇視窗；一定要在使用者按按鈕時呼叫。回傳這次連上的手把
    async connect() {
      if (!this.hid) throw new Error(this.t('err.browser'));
      const l = await this.hid.requestDevice({ filters: Object.keys(KINDS).map((p) => ({ vendorId: VENDOR, productId: +p })) }), out = []; for (const d of l) { const p = await this.add(d); if (p) out.push(p); } return out;
    }
    async add(device) {
      if (this.pads.has(device) || !KINDS[device.productId] || this.pads.size >= this.max) return null;
      const pad = new JoyCon(device, (e) => this.input(e), this.t); this.attach(pad); this.pads.set(device, pad); this.emit({ type: 'opening', pad });
      try { await pad.open(); pad.ready = true; this.emit({ type: 'connect', pad }); return pad; } catch (error) { this.pads.delete(device); pad.close(); this.emit({ type: 'error', pad, error }); return null; }
    }
    // 沒有真手把也能接：pad 只要有 motion、leg、strap()、setCal()、recenter()（測試、重播用）
    attach(pad) {
      pad.n = this.serial++; pad.player = 1; pad.pose = null; pad.poseT = 0; pad.lastAct = {}; pad.track = new Track(); pad.set = this.settings.all(pad); const w = [0, 0, 0], side = [0, 0, 0];
      pad.cutter = new G.Cutter((s) => { this.emit({ type: 'segment', pad, segment: s }); if (pad.recorder) return pad.recorder.segment(s); const g = pad.set['on.gesture'] && this.gesturesOf(pad).classify(s, this.part(pad), undefined, pad.set.gesture); if (g) this.input({ type: 'gesture', name: bare(g.name), label: g.label, score: g.score, power: this.power(pad, s), speed: s.speed, acc: s.acc, duration: s.dur, from: pad }); });
      pad.onSample = (acc, gyro, dt = 0.005) => {
        const m = pad.motion; if (!m.up) return; pad.track.push(m, dt); if (pad.rawTap) pad.rawTap(acc, gyro, dt); const S = pad.leg && pad.leg.T.S, u = m.up; for (let i = 0; i < 3; i++) w[i] = gyro[i] - m.bias[i];
        if (S) { side[0] = u[1] * S[2] - u[2] * S[1]; side[1] = u[2] * S[0] - u[0] * S[2]; side[2] = u[0] * S[1] - u[1] * S[0]; } pad.cutter.sample(acc, w, u, S ? side : m.fwd, dt);
        if (pad.recorder) return pad.recorder.sample(pad.cutter, dt);
        const p = pad.cutter.calm > 0.1 ? this.gesturesOf(pad).pose(u, this.part(pad), pad.set.gesture) : pad.pose, n = p && p.name; if (n !== pad.poseName) { pad.poseName = n; pad.poseT = 0; } else pad.poseT += dt;
        if (n !== (pad.pose && pad.pose.name) && pad.poseT > 0.25) { const old = pad.pose; pad.pose = p || null; if (old) this.input({ type: 'poseend', name: bare(old.name), from: pad }); if (p) this.input({ type: 'pose', name: bare(p.name), label: p.label, angle: p.angle, from: pad }); }
      };
      return pad;
    }
    // 左右手、左右腿的動作分開記，因為方向是鏡像的
    part(pad) { return { L: 'left', R: 'right', H: 'legL', G: 'legR' }[pad.hand] || 'right'; }
    key(pad, name) { return `${this.part(pad)}:${name}`; }
    // 這支手把目前認得哪些自錄動作。range 是這個人錄的時候實際做到的範圍 [最小, 最大]，姿勢沒有
    actions(pad) { const p = this.part(pad); return Object.entries(this.gesturesOf(pad).items).filter(([, g]) => g.part === p).map(([k, g]) => ({ name: bare(k), label: g.label, kind: g.kind, count: g.list.length, range: g.kind === 'move' ? Object.fromEntries([['angle', 'angle'], ['speed', 'speed'], ['acc', 'acc'], ['duration', 'dur']].map(([n, f]) => [n, [Math.min(...g.list.map((s) => s[f] || 0)), Math.max(...g.list.map((s) => s[f] || 0))]])) : null })); }
    forget(pad, name) { const id = this.profileOf(pad); this._set(id).remove(this.key(pad, name)); return this.saveGestures(id); }
    power(pad, s) { return Math.max(powerOut(pad.motion.T, s.speed), Math.max(0, Math.min(1, (s.acc - 1) / 6)) ** pad.motion.T.powerCurve); }
    // 所有手把事件的出口：關掉的動作、間隔太短的重複動作在這裡擋下
    input(e) {
      const p = e.from, k = OFF[e.type]; if (k && !p.set[k]) return;
      if (p.set.gap && e.type === 'force' && p.lastAct.swing !== e.at) return; // 那一下的 swing 已經被擋掉了
      if (p.set.gap && SPACED.has(e.type)) { const t = p.motion.clock; if (t - (p.lastAct[e.type] ?? -9) < p.set.gap) return; p.lastAct[e.type] = t; }
      e.pad = p; e.body = p.body || null; e.player = p.player; this.emit(e);
    }
    drop(device) { const pad = this.pads.get(device); if (!pad) return; pad.close(); this.pads.delete(device); this.emit({ type: 'disconnect', pad }); }

    // 指定這支是誰的、綁在哪。body：leftHand、rightHand、leftThigh、rightThigh；grip：up 直握、side 橫握
    assign(pad, { body = pad.body, player = pad.player || 1, grip = pad.grip || 'up' } = {}) { pad.body = body || null; pad.hand = BODY[body] || null; pad.player = player; pad.grip = grip; this.apply(pad); if (pad.light) pad.light(pad.hand === 'L' ? 1 : pad.hand ? 3 : 0); return pad; }
    apply(pad) { if (pad.hand && !pad.body) pad.body = bodyOf(pad.hand); pad.strap(isLeg(pad.body)); this.tune(pad); if (pad.body) { pad.setCal(this.calOf(pad)); pad.recenter(false); } }
    tune(pad) { const s = pad.set = this.settings.all(pad); if (pad.tune) pad.tune(s); else { pad.motion.tune(s); if (pad.leg) pad.leg.tune(s); } } // 只換門檻，不會重設方向
    find(body, player = 1) { return [...this.pads.values()].find((p) => p.body === body && p.player === player) || null; }
    recenter(player) { for (const p of this.pads.values()) if (p.body && (!player || p.player === player)) p.recenter(false); }

    // ── 校正 ──
    calKey(pad) { return `${pad.kind}.${pad.hand}.${pad.grip || 'up'}`; }
    calOf(pad) { const c = this.profiles.open(this.profileOf(pad)).cals[this.calKey(pad)]; return c && c.v === 1 ? c : null; }
    saveCal(pad, cal) { const id = this.profileOf(pad); this.profiles.open(id).cals[this.calKey(pad)] = cal; pad.setCal(cal); return this.profiles.save(id); }
    // 開始校正，回傳一個流程物件：step（圖示、說明）、resting、confirm()、cancel()；onChange、onDone 由你接
    calibrate(pad) {
      const kit = this, c = pad.leg ? new LegCal(pad.leg, this.t) : new Calibrator(pad.motion, pad.grip, this.t); let last = performance.now(), off = [], over = false;
      const s = { pad, onChange() {}, onDone() {}, get step() { return c.step; }, get index() { return c.i; }, get resting() { return !!c.resting; }, get note() { return c.note; }, get count() { return c.count; },
        confirm() { const r = c.confirm(); if (r) { kit.saveCal(pad, r); end(r); } else s.onChange(s); }, cancel() { c.cancel(); end(null); } };
      const end = (r) => { if (over) return; over = true; clearInterval(timer); off.forEach((f) => f()); pad.recenter(false); s.onDone(r); };
      const timer = setInterval(() => { const t = performance.now(), k = [c.i, c.count, c.resting, c.note].join(); c.update((t - last) / 1000); last = t; if (k !== s.key) { s.key = k; s.onChange(s); } }, 30);
      off.push(this.on('stroke', (e) => { if (e.pad === pad) c.stroke(e); }), this.on('confirm', (e) => { if (e.pad === pad || pad.leg && !isLeg(e.body)) s.confirm(); }), this.on('disconnect', (e) => { if (e.pad === pad) s.cancel(); })); return s;
    }

    // ── 自錄動作 ──
    saveGestures(id = this.profiles.index.current) { const g = this._set(id); g.train(); this.profiles.open(id).gestures = g.toJSON(); return this.profiles.save(id); }
    // 錄一個動作：await kit.record(pad, 'kick', { count: 5 })；onState(state, recorder) 用來更新畫面。save:false 只回傳不存
    record(pad, name, { label, kind = 'move', count = 5, seconds, save = true, onState } = {}) {
      return new Promise((ok, no) => {
        if (pad.recorder) return no(new Error(this.t('err.recording'))); const r = pad.recorder = new G.Recorder({ kind, count, seconds, t: this.t }), off = this.on('disconnect', (e) => { if (e.pad === pad) r.cancel(); }), end = () => { off(); if (pad.recorder === r) pad.recorder = null; pad.cutter.reset(); };
        r.cancel = () => { end(); no(new Error(this.t('err.cancel'))); };
        r.on = (state, rec, v) => { if (state === 'done') { end(); if (save) { const key = this.key(pad, name), id = this.profileOf(pad), g = this._set(id); g.remove(key); for (const s of r.taken) g.add(key, s, { part: this.part(pad), kind, label: label || name }); this.saveGestures(id); } } if (onState) onState(state, r, v); if (state === 'done') ok(r.taken); };
        if (onState) onState('rest', r);
      });
    }
    close() { clearInterval(this.timer); for (const d of [...this.pads.keys()]) this.drop(d); }
  }
  Object.assign(MotionKit, { version: '0.3.0', locales: I18n.locales, addLocale: I18n.add, SETTINGS: SCHEMA, HAPTICS, Track, Stream, BODY, NAME, isLeg, bodyOf, Motion, TUNING, LEG_TUNING: LEG, Leg, Calibrator, LegCal, CAL_REST: REST, Cutter: G.Cutter, GestureSet: G.GestureSet, Recorder: G.Recorder, Profiles, memoryStorage: memory, JoyCon });
  if (typeof module !== 'undefined') module.exports = MotionKit; else root.MotionKit = MotionKit;
})(typeof window !== 'undefined' ? window : globalThis);
