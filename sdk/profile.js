// 身分：每個人一份校正值、細部設定、語言、動作範本和各遊戲自己的資料。存在瀏覽器裡，可以匯出成檔案帶走
(function (root) {
  'use strict';
  const { cleanStore } = typeof require !== 'undefined' ? require('./settings.js') : root.SettingsLib;
  const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  class Profiles {
    constructor(storage, prefix = 'motionkit', t = (k, v) => `Player ${v ? v.n : ''}`.trim()) {
      this.t = t; this.cache = new Map();
      try { this.s = storage || root.localStorage || memory(); this.s.getItem('x'); } catch { this.s = memory(); }
      this.prefix = prefix; this.failed = false; const i = this._read('profiles'); this.index = i && Array.isArray(i.list) ? i : { current: null, list: [] }; this.fresh = !this.index.list.length;
      if (this.fresh) this.create(); if (!this.current) this.index.current = this.index.list[0].id;
      this.onChange = () => {};
    }
    // 目前身分的資料；open 拿指定身分的（兩個人同時玩、各用各的）
    get data() { return this.open(); }
    open(id = this.index.current) { let d = this.cache.get(id); if (!d) this.cache.set(id, d = this._load(id)); return d; }
    has(id) { return this.index.list.some((p) => p.id === id); }
    _read(k) { try { return JSON.parse(this.s.getItem(`${this.prefix}.${k}`)); } catch { return null; } }
    _write(k, v) { try { this.s.setItem(`${this.prefix}.${k}`, JSON.stringify(v)); } catch { this.failed = true; } }
    _load(id) { const d = this._read('p.' + id); return { v: 1, cals: {}, gestures: {}, data: {}, settings: {}, ...(d || {}) }; }
    get list() { return this.index.list.map((p) => ({ ...p, current: p.id === this.index.current })); }
    get current() { return this.index.list.find((p) => p.id === this.index.current); }
    save(id = this.index.current) { this._write('p.' + id, this.open(id)); this._write('profiles', this.index); return !this.failed; }
    create(name, data) { const id = uid(); this.index.list.push({ id, name: this._name(name) }); this._write('p.' + id, { v: 1, cals: {}, gestures: {}, data: {}, settings: {}, ...data }); if (!this.index.current) this.index.current = id; this._write('profiles', this.index); return id; }
    _name(name) { return String(name || '').trim().slice(0, 20) || this.t('player', { n: Math.max(1, this.index.list.length + 1) }); }
    use(id) { if (!this.index.list.some((p) => p.id === id)) return false; this.index.current = id; this.cache.delete(id); this._write('profiles', this.index); this.onChange(this.current); return true; }
    rename(id, name) { const p = this.index.list.find((q) => q.id === id); if (p) { p.name = this._name(name); this._write('profiles', this.index); } }
    remove(id) { // 至少留一個
      if (this.index.list.length < 2) return false; this.index.list = this.index.list.filter((p) => p.id !== id); this.cache.delete(id); try { this.s.removeItem(`${this.prefix}.p.${id}`); } catch { /* 刪不掉就算了，清單已經沒有它 */ }
      if (this.index.current === id) this.use(this.index.list[0].id); else this._write('profiles', this.index); return true;
    }
    get(key, fallback = null) { return key in this.data.data ? this.data.data[key] : fallback; }
    set(key, value) { this.data.data[key] = value; return this.save(); }
    export(id = this.index.current) { const p = this.index.list.find((q) => q.id === id); return JSON.stringify({ type: 'motionkit-profile', v: 1, name: p.name, ...this.open(id) }); }
    import(text) { const o = JSON.parse(text); if (!o || o.type !== 'motionkit-profile' || o.v !== 1) throw new Error(this.t('err.profile')); const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}); return this.create(o.name, { cals: obj(o.cals), gestures: obj(o.gestures), data: obj(o.data), settings: cleanStore(o.settings), ...(typeof o.locale === 'string' ? { locale: o.locale } : {}) }); }
  }
  const api = { Profiles, memory };
  if (typeof module !== 'undefined') module.exports = api; else root.ProfileLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
