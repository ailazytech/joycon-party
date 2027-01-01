// 手感設定：左邊即時試、右邊調。轉向、準心、力道都有圖和小測驗，調完馬上知道有沒有變好
// new MotionKit.Tuner(元素, kit, { tab, onExit })
(function (root) {
  'use strict';
  const MotionKit = root.MotionKit, { build, steerOut, powerOut } = root.MotionLib;
  const TABS = ['steer', 'aim', 'power', 'sense', 'pad', 'enable'], W = 640, H = 300;
  const PRESET = {
    steer: { fine: { steer: 0.8, steerCurve: 1.6, steerDead: 1.5, steerSmooth: 0.03 }, quick: { steer: 1.5, steerCurve: 0.9, steerDead: 1.5, steerSmooth: 0 } },
    aim: { fine: { aim: 0.7, smooth: 0.04 }, quick: { aim: 1.5, smooth: 0 } },
    power: { fine: { power: 0.85, powerCurve: 1.3 }, quick: { power: 1.5, powerCurve: 0.8 } },
  };
  const MOVE = { up: [-1, 0], X: [-1, 0], down: [1, 0], B: [1, 0], left: [0, -1], Y: [0, -1], right: [0, 1], A: [0, 1] };
  const CSS = `.mkt{position:absolute;inset:0;overflow:auto;background:#0e0726;color:#fff;font:16px/1.5 "Microsoft JhengHei UI","PingFang TC",sans-serif;text-align:left;padding:14px 22px;box-sizing:border-box}.mkt *{box-sizing:border-box}.mkt h2{margin:0;font-size:24px;color:#ffe45c}.mkt p{margin:6px 0}.mkt button,.mkt select,.mkt input{font:inherit;color:#fff;background:#3a2468;border:2px solid #7a5ab8;border-radius:10px;padding:4px 12px}.mkt button{font-weight:700;cursor:pointer}.mkt button:hover,.mkt :focus-visible{border-color:#ffe45c;outline:none}.mkt button:disabled{opacity:.4;cursor:default}.mkt .go{background:#e8405e;border-color:#ff8a9c}.mkt .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:flex-start;margin-bottom:10px}.mkt .sp{flex:1}.mkt .on{background:#2c7a5c;border-color:#5cffb0}.mkt .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:18px;align-items:start}.mkt .try{position:sticky;top:0}.mkt canvas{width:100%;display:block;background:#0b0520;border:2px solid #7a5ab8;border-radius:12px}.mkt .live{color:#ffe45c;font-size:20px;font-weight:700;font-variant-numeric:tabular-nums;min-height:1.5em}.mkt .score{color:#5cffb0;min-height:1.5em}.mkt .dim{opacity:.8;font-size:14px}.mkt .set{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:center;padding:6px 10px;border-radius:10px;border:2px solid transparent}.mkt .set.sel{border-color:#ffe45c;background:#24154a}.mkt .set.mine>span{color:#ffe45c}.mkt .ctl{display:flex;gap:6px;align-items:center;grid-column:1/-1}.mkt .ctl input[type=range]{flex:1;min-width:0;padding:0;accent-color:#ffe45c}.mkt .ctl input[type=number]{width:92px;text-align:right;padding:3px 6px}.mkt .ctl i{width:34px;font-style:normal;opacity:.8}.mkt .set input[type=checkbox]{width:24px;height:24px;accent-color:#5cffb0}.mkt .set .back{padding:0 8px;font-size:13px}@media(max-width:820px){.mkt .two{grid-template-columns:1fr}}`;
  const h = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const k in o) if (k === 'on') Object.assign(e, o[k]); else if (k in e) e[k] = o[k]; else e.setAttribute(k, o[k]); e.append(...kids.filter((x) => x != null && x !== false)); return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mean = (a) => a.reduce((p, q) => p + q, 0) / (a.length || 1);

  class Tuner {
    constructor(el, kit, { tab = 'steer', onExit } = {}) {
      this.kit = kit; this.t = kit.t; this.onExit = onExit; this.tab = tab; this.scope = 'all'; this.sel = 0; this.undo = []; this.swings = []; this.logs = []; this.best = {}; this.mouse = 0; this.held = null; this.trail = [];
      if (!document.getElementById('mkt-css')) document.head.append(h('style', { id: 'mkt-css', textContent: CSS })); this.el = h('div', { className: 'mkt' }); el.append(this.el);
      this.off = kit.on('*', (e) => this.event(e)); this.center(); this.draw(); let last = performance.now(); const loop = (now) => { if (this.dead) return; this.frame(Math.min(0.1, (now - last) / 1000)); last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    }
    destroy() { this.dead = true; this.off(); this.el.remove(); }
    get pads() { return [...this.kit.pads.values()].filter((p) => p.ready !== false && p.body); }
    get pad() { const l = this.pads; if (this.scope !== 'all') return l.find((p) => this.kit.part(p) === this.scope) || null; return this.pick && l.includes(this.pick) ? this.pick : l.find((p) => !p.leg) || l[0] || null; }
    get T() { const p = this.pad; return p ? p.motion.T : build(null, this.kit.settings.all(this.scope)); }
    center() { for (const p of this.pads) p.recenter(true); } // true：照校正時學到的握法當方向盤
    get list() { return this.kit.settings.schema(this.scope).filter((s) => s.group === this.tab); }

    // ── 改設定 ──
    keep() { const now = JSON.stringify(this.kit.settings.snapshot(this.scope)), top = this.undo[this.undo.length - 1]; if (!top || top.s !== now || top.scope !== this.scope) this.undo.push({ scope: this.scope, s: now }); if (this.undo.length > 50) this.undo.shift(); }
    // 連續拖拉算同一步，復原才會一次回到拖之前
    put(key, v) { const t = performance.now(); if (this.lastKey !== key || t - this.lastAt > 800) this.keep(); this.lastKey = key; this.lastAt = t; this.kit.settings.set(key, v, this.scope); if (key === 'rumble' && this.pad && this.pad.rumble) { clearTimeout(this.buzz); this.buzz = setTimeout(() => this.pad && this.pad.rumble(200, 0.7, 120), 120); } this.fill(); }
    many(o) { this.keep(); this.lastKey = null; for (const k in o) if (o[k] === null) this.kit.settings.reset(k, this.scope); else this.kit.settings.set(k, o[k], this.scope); this.fill(); }
    back() { const u = this.undo.pop(); if (!u) return; this.lastKey = null; this.kit.settings.restore(JSON.parse(u.s), u.all ? '*' : u.scope); if (this.scope !== u.scope) { this.scope = u.scope; this.draw(); } else this.fill(); }
    // 沒設定過的打滿角度、力道範圍，顯示目前實際在用的值（來自校正）
    value(s) { const v = this.kit.settings.get(s.key, this.scope); return v == null ? this.T[s.key] * this.kit.settings.get(s.group, this.scope) : v; }
    step(s, n) { if (!s) return; if (s.type === 'boolean') return this.put(s.key, n > 0); this.put(s.key, clamp(Math.round(this.value(s) / s.step + n) * s.step, s.min, s.max)); }
    // 把現在的角度當成打滿。總倍率歸 1，另一邊維持原本的實際角度
    lock(side) {
      const a = this.angle, d = side || Math.sign(a), T = this.T; if (Math.abs(a) < 5 || Math.sign(a) !== d) return; const v = Math.round(clamp(Math.abs(a), 5, 120) * 2) / 2;
      this.many({ steer: 1, steerL: d < 0 ? v : clamp(T.steerL, 5, 120), steerR: d > 0 ? v : clamp(T.steerR, 5, 120) }); this.ping();
    }
    full(top) { const s = this.swings[this.swings.length - 1], T = this.T; if (!s) return; const lo = top ? Math.min(T.powerMin, s.peak * 0.6) : s.peak, hi = top ? s.peak : Math.max(T.powerMax, s.peak + 100); this.many({ power: 1, powerMin: clamp(Math.round(lo), 50, 1500), powerMax: clamp(Math.round(hi), 200, 3000) }); this.ping(); }
    ping() { const p = this.pad; if (p && p.rumble) p.rumble(260, 0.6, 80); }

    // ── 手把 ──
    event(e) {
      if (['connect', 'disconnect', 'profile', 'locale'].includes(e.type)) { this.undo = []; this.draw(); return; }
      const p = e.pad; if (!p || !p.body) return; if (this.scope === 'all' && !p.leg && e.type !== 'button') this.pick = this.pick && this.pick !== p && this.pick.motion.speed > p.motion.speed ? this.pick : p;
      if (e.type === 'button') {
        const m = MOVE[e.name]; if (!e.down) { if (this.held && this.held.name === e.name) this.held = null; return; } if (!p.leg) this.pick = p;
        if (m) { if (m[0]) { const n = this.list.length; this.sel = n ? (this.sel + m[0] + n) % n : 0; this.fill(true); } else { this.held = { name: e.name, n: m[1], t: 0, at: 0.4 }; this.step(this.list[this.sel], m[1]); } }
        else if (e.name === 'ZL' || e.name === 'ZR') { if (this.tab === 'steer') this.lock(); else if (this.tab === 'power') this.full(true); }
        else if (e.name === 'lstick' || e.name === 'rstick') { this.center(); this.trail = []; } return;
      }
      if (e.type === 'stroke') { if (this.pad === p && e.peak > 200) this.swing(e); return; }
      const tag = e.type + (e.dir != null ? ':' + e.dir : ''), name = [tag, e.type].map((k) => this.t('say.' + k)).find((s, i) => s !== 'say.' + [tag, e.type][i]) || (e.type === 'gesture' || e.type === 'pose' ? e.label : ''); if (name && (this.scope === 'all' || p === this.pad)) { this.logs.unshift({ name: `${this.t('body.' + p.body)}　${name}`, power: e.power, at: performance.now() }); this.logs.length = Math.min(7, this.logs.length); }
    }
    // 往回拉和收手也會有動作，半秒內只留最快的那一下
    swing(e) { const t = performance.now(), l = this.swings, last = l[l.length - 1]; if (last && t - last.at < 500) { if (e.peak > last.peak) last.peak = e.peak; } else l.push({ peak: e.peak, at: t }); if (l.length > 8) l.shift(); }

    // ── 畫面 ──
    draw() {
      const kit = this.kit, t = this.t, parts = { all: t('ui.scope.all'), left: t('body.leftHand'), right: t('body.rightHand'), legL: t('body.leftThigh'), legR: t('body.rightThigh') }, groups = [...new Set(kit.settings.schema(this.scope).map((s) => s.group))].sort((a, b) => TABS.indexOf(a) - TABS.indexOf(b)); if (!groups.includes(this.tab)) this.tab = groups[0];
      this.test = null; this.rows = new Map(); this.sel = Math.min(this.sel, this.list.length - 1); const P = PRESET[this.tab], normal = P && Object.fromEntries([...Object.keys(P.fine), ...(this.tab === 'steer' ? ['steerMax'] : [])].map((k) => [k, null])), // 換預設時，學到的打滿角度與力道範圍留著
         b = (label, onclick, o = {}) => h('button', { on: { onclick }, ...o }, label);
      this.cv = h('canvas', { width: W * 2, height: H * 2 }); this.cv.onmousemove = (e) => { const r = this.cv.getBoundingClientRect(); this.mouse = ((e.clientX - r.left) / r.width * 2 - 1) * 60; }; this.liveText = h('div', { className: 'live' }); this.score = h('div', { className: 'score', role: 'status' }); this.testBtn = ['steer', 'aim', 'power'].includes(this.tab) && b(t('tune.test.' + this.tab), () => (this.test ? this.stop() : this.begin()), { id: 'mkt-test' }); this.undoBtn = b(t('tune.undo'), () => this.back(), { id: 'mkt-undo' });
      this.el.replaceChildren(
        h('div', { className: 'bar' }, h('h2', {}, t('ui.set')), h('span', {}, kit.profiles.current.name), h('label', {}, t('ui.scope') + ' ', h('select', { id: 'mkt-scope', on: { onchange: (e) => { this.scope = e.target.value; this.draw(); } } }, ...Object.entries(parts).map(([k, v]) => h('option', { value: k, selected: k === this.scope }, v)))), h('span', { className: 'sp' }), this.undoBtn, b(t('ui.resetAll'), () => { this.undo.push({ scope: this.scope, all: 1, s: JSON.stringify(kit.settings.snapshot('*')) }); this.lastKey = null; kit.settings.reset(null, '*'); this.fill(); }, { id: 'mkt-reset' }), this.onExit && b(t('tune.done'), () => this.onExit(), { id: 'mkt-done', className: 'go' })),
        h('div', { className: 'bar' }, ...groups.map((g) => { const e = b(t('group.' + g), () => { this.tab = g; this.sel = 0; this.trail = []; this.draw(); }, { className: g === this.tab ? 'on' : '' }); e.dataset.tab = g; return e; })),
        h('div', { className: 'two' },
          h('div', { className: 'try' }, this.cv, this.liveText, this.score, h('div', { className: 'bar' }, this.testBtn, b(t('ui.recenter'), () => { this.center(); this.trail = []; }), this.tab === 'steer' && b(t('tune.nowL'), () => this.lock(-1), { id: 'mkt-lockl' }), this.tab === 'steer' && b(t('tune.nowR'), () => this.lock(1), { id: 'mkt-lockr' }), this.tab === 'power' && b(t('tune.now0'), () => this.full(false)), this.tab === 'power' && b(t('tune.now100'), () => this.full(true), { id: 'mkt-full' })), h('p', { className: 'dim' }, this.pad ? t('tune.hint') : t('tune.nopad')), this.pad && ['steer', 'power'].includes(this.tab) && h('p', { className: 'dim' }, t('tune.hint.' + this.tab))),
          h('div', {}, P && h('div', { className: 'bar' }, ...['fine', 'normal', 'quick'].map((k) => { const e = b(t('tune.' + k), () => this.many({ ...normal, ...P[k] })); e.dataset.preset = k; return e; })), ...this.list.map((s, i) => this.row(s, i))))); this.fill();
    }
    row(s, i) {
      const t = this.t, num = s.type === 'number', o = {}, act = (f) => () => { this.sel = i; f(); }; o.back = h('button', { className: 'back', on: { onclick: act(() => { this.many({ [s.key]: null }); }) } }, t('ui.reset'));
      if (num) { const a = { min: s.min, max: s.max, step: s.step, 'aria-label': s.label }; o.range = h('input', { type: 'range', ...a, on: { oninput: (e) => { this.sel = i; this.put(s.key, +e.target.value); } } }); o.num = h('input', { type: 'number', ...a, on: { onchange: (e) => { this.sel = i; if (e.target.value !== '' && Number.isFinite(+e.target.value)) this.put(s.key, +e.target.value); else this.fill(); } } }); }
      else o.box = h('input', { type: 'checkbox', 'aria-label': s.label, on: { onchange: (e) => { this.sel = i; this.put(s.key, e.target.checked); } } });
      o.el = h('div', { className: 'set' }, h('span', {}, s.label), num ? o.back : h('span', { className: 'bar', style: 'margin:0' }, o.back, o.box), num && h('div', { className: 'ctl' }, h('button', { 'aria-label': s.label + ' −', on: { onclick: act(() => this.step(s, -1)) } }, '−'), o.range, h('button', { 'aria-label': s.label + ' +', on: { onclick: act(() => this.step(s, 1)) } }, '+'), o.num, h('i', {}, s.unit))); o.el.dataset.set = s.key; o.s = s; this.rows.set(s.key, o); return o.el;
    }
    fill(scroll) {
      let i = 0; for (const o of this.rows.values()) { const v = this.value(o.s), mine = this.kit.settings.has(o.s.key, this.scope); if (o.box) o.box.checked = v; else { o.range.value = v; if (document.activeElement !== o.num || !scroll) o.num.value = +(+v).toFixed(3); } o.el.classList.toggle('mine', mine); o.back.style.visibility = mine ? 'visible' : 'hidden'; o.el.classList.toggle('sel', i === this.sel); if (scroll && i === this.sel) o.el.scrollIntoView({ block: 'nearest' }); i++; }
      this.undoBtn.disabled = !this.undo.length;
    }

    // ── 即時試 ──
    get angle() { const p = this.pad; return p ? p.motion.steerAngle : this.mouse; }
    get steer() { const p = this.pad; return p ? p.motion.steer : steerOut(this.T, this.mouse); }
    begin() { this.test = { k: this.tab, t: -3, e: [], n: 0, at: { x: 0, y: 0 }, hold: 0, want: 0.6, from: performance.now() }; this.trail = []; this.score.textContent = ''; this.testBtn.textContent = this.t('tune.stop'); this.next(); }
    stop(done) {
      const q = this.test; this.test = null; this.testBtn.textContent = this.t('tune.test.' + this.tab); if (!done || !q) return; const n = q.k === 'aim' ? mean(q.e) : mean(q.e) * 100, txt = this.t('tune.score.' + q.k, { n: n.toFixed(q.k === 'aim' ? 2 : 1) }), old = this.best[q.k];
      this.score.textContent = `${txt}${old == null ? this.t('tune.low') : this.t('tune.last', { n: old.toFixed(q.k === 'aim' ? 2 : 1) })}`; this.best[q.k] = n;
    }
    next() { const q = this.test; if (q.k === 'aim') { const o = q.at; do q.at = { x: Math.random() * 1.6 - 0.8, y: Math.random() * 1.4 - 0.7 }; while (Math.hypot(q.at.x - o.x, q.at.y - o.y) < 0.5); } if (q.k === 'power') { let w; do w = [0.2, 0.35, 0.5, 0.65, 0.8, 1][Math.floor(Math.random() * 6)]; while (w === q.want); q.want = w; q.from = performance.now(); } }
    line(t) { return 0.5 * Math.sin(t * 0.9) + 0.3 * Math.sin(t * 2.1 + 1) + 0.15 * Math.sin(t * 3.7 + 2); } // 有大彎也有小修正
    frame(dt) {
      const k = this.held; if (k) { k.t += dt; if (k.t > k.at) { k.at += 0.05; this.step(this.list[this.sel], k.n * (k.t > 1.6 ? 5 : 1)); } } // 按住：先等一下，再連續加減，越久越快
      const c = this.cv.getContext('2d'); c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, W, H); c.lineWidth = 2; c.font = '15px sans-serif'; this.clock = (this.clock || 0) + dt; const q = this.test; if (q) q.t += dt;
      if (this.tab === 'steer') this.drawSteer(c, q, dt); else if (this.tab === 'aim') this.drawAim(c, q, dt); else if (this.tab === 'power') this.drawPower(c, q); else this.drawLog(c);
      if (q && q.t < 0) { c.fillStyle = '#ffe45c'; c.font = '900 70px sans-serif'; c.textAlign = 'center'; c.fillText(Math.ceil(-q.t), W / 2, H / 2 + 24); c.textAlign = 'left'; }
    }
    drawSteer(c, q, dt) { // 左：追線；右：角度→輸出的曲線
      const T = this.T, a = this.angle, v = this.steer, w = 340, x = (s) => 20 + (s + 1) / 2 * (w - 40), y0 = 230, time = q ? Math.max(0, q.t) : this.clock; c.strokeStyle = '#4a3480'; c.strokeRect(20, 10, w - 40, H - 20);
      c.strokeStyle = '#7df9ff'; c.lineWidth = 5; c.beginPath(); for (let y = 10; y < H - 10; y += 6) c.lineTo(x(this.line(time + (y0 - y) / 110)), y); c.stroke();
      this.trail.push({ x: v, t: time }); while (this.trail.length > 60 || this.trail[0] && this.trail[0].t > time) this.trail.shift(); c.strokeStyle = '#ffe45c88'; c.lineWidth = 3; c.beginPath(); for (const p of this.trail) { const y = y0 + (time - p.t) * 110; if (y < H - 10) c.lineTo(x(p.x), y); } c.stroke(); c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(x(v), y0, 9, 0, 7); c.fill();
      if (q && q.t > 0) { q.e.push(Math.abs(v - this.line(q.t))); if (q.t > 15) this.stop(true); }
      const gx = 370, gw = 250, gy = 25, gh = 250, R = Math.max(T.steerL, T.steerR, Math.abs(a)) * 1.15, px = (d) => gx + (d / R + 1) / 2 * gw, py = (o) => gy + (1 - o) / 2 * gh; c.lineWidth = 1; c.strokeStyle = '#4a3480'; c.strokeRect(gx, gy, gw, gh); c.beginPath(); c.moveTo(px(0), gy); c.lineTo(px(0), gy + gh); c.moveTo(gx, py(0)); c.lineTo(gx + gw, py(0)); c.stroke();
      c.strokeStyle = '#5cffb0'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 120; i++) { const d = (i / 60 - 1) * R; c.lineTo(px(d), py(steerOut(T, d))); } c.stroke(); c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(px(a), py(v), 7, 0, 7); c.fill(); c.fillStyle = '#cbb8ff'; c.fillText(`${T.steerL.toFixed(1)}°`, gx, H - 6); c.textAlign = 'right'; c.fillText(`${T.steerR.toFixed(1)}°`, gx + gw, H - 6); c.textAlign = 'left';
      this.liveText.textContent = this.t('tune.angle', { a: a.toFixed(1), o: (v * 100).toFixed(1) });
    }
    drawAim(c, q, dt) {
      const p = this.pad, m = p ? p.motion.aim : { x: clamp(this.mouse / 60, -1, 1), y: 0 }, x = (v) => W / 2 + v * (W / 2 - 24), y = (v) => H / 2 - v * (H / 2 - 24); c.strokeStyle = '#4a3480'; c.lineWidth = 1; c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
      if (q) { const on = Math.hypot(x(m.x) - x(q.at.x), y(m.y) - y(q.at.y)) < 22; c.fillStyle = on ? '#5cffb0' : '#e8405e'; c.beginPath(); c.arc(x(q.at.x), y(q.at.y), 20, 0, 7); c.fill(); if (q.t > 0) { q.hold = on ? q.hold + dt : 0; if (q.hold > 0.25) { q.hold = 0; const now = q.t; q.e.push(now - (q.was || 0)); q.was = now; if (q.e.length >= 10) this.stop(true); else this.next(); } } }
      this.trail.push(m); if (this.trail.length > 40) this.trail.shift(); c.strokeStyle = '#ffe45c66'; c.lineWidth = 3; c.beginPath(); for (const s of this.trail) if ('y' in s) c.lineTo(x(s.x), y(s.y)); c.stroke(); c.strokeStyle = '#ffe45c'; c.beginPath(); c.arc(x(m.x), y(m.y), 11, 0, 7); c.stroke(); c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(x(m.x), y(m.y), 3, 0, 7); c.fill();
      this.liveText.textContent = `X ${(m.x * 100).toFixed(1)}%　Y ${(m.y * 100).toFixed(1)}%`;
    }
    drawPower(c, q) { // 橫軸是多快，綠線是換算成的力道，黃點是最近幾下
      const T = this.T, l = this.swings, last = l[l.length - 1], R = Math.max(T.powerMax * 1.2, ...l.map((s) => s.peak * 1.05)), x = (s) => 30 + s / R * (W - 60), y = (p) => 255 - p * 215; c.strokeStyle = '#4a3480'; c.lineWidth = 1; for (const p of [0, 0.25, 0.5, 0.75, 1]) { c.beginPath(); c.moveTo(30, y(p)); c.lineTo(W - 30, y(p)); c.stroke(); }
      c.strokeStyle = '#5cffb0'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 150; i++) c.lineTo(x(R * i / 150), y(powerOut(T, R * i / 150))); c.stroke(); l.forEach((s, i) => { c.globalAlpha = 0.25 + 0.75 * (i + 1) / l.length; c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(x(s.peak), y(powerOut(T, s.peak)), i === l.length - 1 ? 10 : 6, 0, 7); c.fill(); }); c.globalAlpha = 1;
      c.fillStyle = '#cbb8ff'; c.textAlign = 'center'; for (const v of [T.powerMin, T.powerMax]) c.fillText(`${Math.round(v)}°/s`, x(v), 285); c.textAlign = 'left';
      if (q && q.t > 0) { c.strokeStyle = '#ff8a9c'; c.setLineDash([10, 6]); c.beginPath(); c.moveTo(30, y(q.want)); c.lineTo(W - 30, y(q.want)); c.stroke(); c.setLineDash([]); if (last && last.at > q.from && performance.now() - last.at > 550) { q.e.push(Math.abs(powerOut(T, last.peak) - q.want)); if (q.e.length >= 6) this.stop(true); else this.next(); } }
      const s = last ? this.t('tune.swing', { s: Math.round(last.peak), p: Math.round(powerOut(T, last.peak) * 100) }) : this.t('tune.swingme'); this.liveText.textContent = this.test ? `${this.t('tune.want', { n: Math.round(this.test.want * 100) })}　${s}` : s;
    }
    drawLog(c) { this.logs.forEach((l, i) => { c.globalAlpha = 1 - i * 0.12; c.fillStyle = i ? '#cbb8ff' : '#ffe45c'; c.font = `${i ? 20 : 28}px sans-serif`; c.fillText(l.name, 30, 50 + i * 36); if (l.power != null) { c.fillStyle = '#5cffb0'; c.fillRect(330, 34 + i * 36, l.power * 260, 18); } }); c.globalAlpha = 1; const p = this.pad; this.liveText.textContent = p ? this.t('ui.dps', { n: Math.round(p.motion.speed) }) : ''; if (!this.logs.length && p) { c.fillStyle = '#cbb8ff'; c.font = '22px sans-serif'; c.fillText(this.t('tune.swingme'), 30, 60); } }
  }
  Tuner.TABS = TABS; MotionKit.Tuner = Tuner;
})(typeof window !== 'undefined' ? window : globalThis);
