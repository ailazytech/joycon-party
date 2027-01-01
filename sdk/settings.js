// 細部設定：靈敏度、開關、方向、平滑、震動……疊在校正值上面。
// 層級由低到高：SDK 預設 → 遊戲預設（kit.settings.defaults）→ 這個身分全身共用 → 這個身分的某個部位
(function (root) {
  'use strict';
  const HAND = ['left', 'right'], LEG = ['legL', 'legR'], PARTS = [...HAND, ...LEG];
  const x = (key, group, on = 'hand', o = {}) => ({ key, group, on, type: 'number', min: 0.3, max: 3, step: 0.01, def: 1, unit: '×', ...o }), flag = (key, group, on, def) => ({ key, group, on, type: 'boolean', def });
  // on：這項用在 hand、leg 還是 any。單位 × 是倍率，越大越靈敏。def 是 null 的，沒設定時用校正值
  const SCHEMA = [
    x('swing', 'sense'), x('throw', 'sense'), x('hit', 'sense'), x('punch', 'sense'), x('step', 'sense'), x('lean', 'sense'),
    x('run', 'sense', 'leg'), x('jump', 'sense', 'leg'), x('hop', 'sense', 'leg'), x('squat', 'sense', 'leg'), x('kick', 'sense', 'leg'), x('pedal', 'sense', 'leg'),
    x('gesture', 'sense', 'any', { min: 0.5, max: 1.6 }), x('gap', 'sense', 'any', { min: 0, max: 1, def: 0, unit: 's' }),
    x('power', 'power'), x('powerMin', 'power', 'hand', { min: 50, max: 1500, step: 10, def: null, unit: '°/s' }), x('powerMax', 'power', 'hand', { min: 200, max: 3000, step: 10, def: null, unit: '°/s' }), x('powerCurve', 'power'),
    x('aim', 'aim'), x('smooth', 'aim', 'hand', { min: 0, max: 0.3, step: 0.005, def: 0, unit: 's' }), flag('invertX', 'aim', 'hand', false), flag('invertY', 'aim', 'hand', false),
    x('steer', 'steer'), x('steerL', 'steer', 'hand', { min: 5, max: 120, step: 0.5, def: null, unit: '°' }), x('steerR', 'steer', 'hand', { min: 5, max: 120, step: 0.5, def: null, unit: '°' }), x('steerDead', 'steer', 'hand', { min: 0, max: 15, step: 0.1, def: 2.5, unit: '°' }), x('steerCurve', 'steer'), x('steerSmooth', 'steer', 'hand', { min: 0, max: 0.3, step: 0.005, def: 0, unit: 's' }), x('steerMax', 'steer', 'hand', { min: 0.2, max: 1 }), flag('invertSteer', 'steer', 'hand', false),
    x('rumble', 'pad', 'any', { min: 0 }), x('predict', 'pad', 'hand', { min: 0, max: 40, step: 1, def: 12, unit: 'ms' }), x('stickDead', 'pad', 'hand', { min: 0.05, max: 0.5, step: 0.01, def: 0.2, unit: '' }),
    ...['swing', 'throw', 'hit', 'punch'].map((k) => flag('on.' + k, 'enable', 'hand', true)), flag('on.step', 'enable', 'any', true), ...['jump', 'hop', 'squat', 'kick', 'pedal'].map((k) => flag('on.' + k, 'enable', 'leg', true)), flag('on.gesture', 'enable', 'any', true), flag('on.pose', 'enable', 'any', true),
  ];
  const BY = Object.fromEntries(SCHEMA.map((s) => [s.key, s])), fits = (s, part) => s.on === 'any' || (LEG.includes(part) ? 'leg' : 'hand') === s.on;
  // 不認得的鍵或型別不對回傳 undefined；數字夾在範圍內
  function clean(key, v) { const s = BY[key]; if (!s) return undefined; if (s.type === 'boolean') return typeof v === 'boolean' ? v : undefined; return typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(s.min, Math.min(s.max, v)) * 1000) / 1000 : undefined; }
  const cleanAll = (o) => { const out = {}; for (const [k, v] of Object.entries(o && typeof o === 'object' ? o : {})) { const c = clean(k, v); if (c !== undefined) out[k] = c; } return out; };
  const cleanStore = (o) => { const out = {}; for (const p of ['all', ...PARTS]) { const c = cleanAll(o && o[p]); if (Object.keys(c).length) out[p] = c; } return out; }; // 匯入的檔案不一定可信

  class Settings {
    // host.data(profileId)：這個身分的資料；host.save(profileId)：存檔並套用；host.where(pad)：{ part, profile }；host.t：翻譯
    constructor(host, defaults) { this.host = host; this.base = cleanAll(defaults); }
    // 每一項的名稱、範圍、單位、預設值，可以直接拿來畫設定畫面。part 給了就只列用得到的
    schema(part) { return SCHEMA.filter((s) => !part || part === 'all' || fits(s, part)).map((s) => ({ ...s, def: s.key in this.base ? this.base[s.key] : s.def, label: this.host.t('set.' + s.key), groupLabel: this.host.t('group.' + s.group) })); }
    // where：手把、部位（left、right、legL、legR）或不給（全身共用）
    _at(where) { if (!where || where === 'all') return { part: 'all' }; if (typeof where === 'string') { if (!PARTS.includes(where)) throw new Error('part: ' + where); return { part: where }; } return this.host.where(where); }
    _need(key) { if (!BY[key]) throw new Error('setting: ' + key); }
    get(key, where) { this._need(key); return this.all(where)[key]; }
    all(where) { const { part, profile } = this._at(where), s = this.host.data(profile).settings || {}, o = {}; for (const d of SCHEMA) o[d.key] = d.def; return Object.assign(o, this.base, s.all, part === 'all' ? null : s[part]); }
    // 這一項有沒有在這一層改過
    has(key, where) { const { part, profile } = this._at(where), s = this.host.data(profile).settings; return !!(s && s[part] && key in s[part]); }
    set(key, value, where) { this._need(key); const v = clean(key, value); if (v === undefined) throw new Error(`setting: ${key} = ${value}`); const { part, profile } = this._at(where), d = this.host.data(profile); ((d.settings ||= {})[part] ||= {})[key] = v; return this.host.save(profile); }
    // 不給 key 就整層清掉；where 是 '*' 連各部位一起清
    reset(key, where) {
      if (where === '*') { const s = this.host.data().settings || {}; if (key) for (const p in s) delete s[p][key]; else this.host.data().settings = {}; return this.host.save(); }
      const { part, profile } = this._at(where), s = this.host.data(profile).settings; if (s && s[part]) { if (key) delete s[part][key]; else delete s[part]; } return this.host.save(profile);
    }
    // 整層存起來、放回去：復原用
    snapshot(where) { if (where === '*') return JSON.parse(JSON.stringify(this.host.data().settings || {})); const { part, profile } = this._at(where), s = this.host.data(profile).settings; return { ...(s && s[part]) }; }
    restore(snap, where) { if (where === '*') { this.host.data().settings = cleanStore(snap); return this.host.save(); } const { part, profile } = this._at(where), d = this.host.data(profile); (d.settings ||= {})[part] = cleanAll(snap); return this.host.save(profile); }
    // 遊戲自己的預設手感，玩家改過的優先
    defaults(o) { for (const k in o) if (clean(k, o[k]) === undefined) throw new Error(`setting: ${k} = ${o[k]}`); this.base = cleanAll(o); return this.host.save(null); }
  }
  const api = { Settings, SCHEMA, cleanStore };
  if (typeof module !== 'undefined') module.exports = api; else root.SettingsLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
