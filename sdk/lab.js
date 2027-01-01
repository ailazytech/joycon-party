// 動作實驗室：接手把 → 選動作 → 每個動作錄幾次 → 隨機出題驗收 → 報告。new MotionKit.Lab(元素, kit) 就能嵌進任何網頁
(function (root) {
  'use strict';
  const MotionKit = root.MotionKit, BODIES = Object.keys(MotionKit.BODY);
  // 名稱與說明都在 i18n.js：act.<id>、tip.<id>。builtin：內建判定應該出現的事件，用來比較內建和自錄哪個準
  const A = (id, icon, x = {}) => ({ id, icon, part: 'hand', kind: 'move', ...x }), leg = { part: 'leg' };
  const ACTIONS = {
    swing: [A('swingLeft', '⬅️', { builtin: 'swing:left' }), A('swingRight', '➡️', { builtin: 'swing:right' }), A('chop', '⬇️', { builtin: 'swing:down' }), A('rise', '⬆️', { builtin: 'swing:up' })],
    box: [A('jab', '👊', { builtin: 'punch' }), A('hook', '↪️'), A('uppercut', '🥊')],
    pose: [A('flat', '➖', { kind: 'pose' }), A('high', '🙌', { kind: 'pose' }), A('low', '🧍', { kind: 'pose' }), A('lift', '🤲')],
    ball: [A('bowl', '🎳', { builtin: 'throw' }), A('forehand', '🎾'), A('backhand', '🏓'), A('serve', '🏐', { builtin: 'swing:down' }), A('shoot', '🏀'), A('draw', '🏹')],
    leg: [A('frontKick', '🦵', { ...leg, builtin: 'kick:front' }), A('sideKick', '🦿', { ...leg, builtin: 'kick:side' }), A('jump', '⏫', { ...leg, builtin: 'jump' }), A('hopLeft', '↙️', { ...leg, builtin: 'hop:-1' }), A('hopRight', '↘️', { ...leg, builtin: 'hop:1' }), A('squat', '🏋️', { ...leg, builtin: 'squat' })],
    beat: [A('jog', '🏃', { kind: 'rhythm', part: 'any', target: 150 }), A('pedal', '🚴', { ...leg, kind: 'rhythm', target: 60 })],
  };
  const CSS = `.mk{position:absolute;inset:0;overflow:auto;background:#0e0726f2;color:#fff;font:16px/1.6 "Microsoft JhengHei UI","PingFang TC",sans-serif;text-align:left;padding:18px 26px;box-sizing:border-box}.mk *{box-sizing:border-box}.mk h2{margin:0;font-size:26px;color:#ffe45c}.mk h3{margin:14px 0 6px;font-size:18px;color:#7df9ff}.mk p{margin:4px 0}.mk button,.mk select,.mk input{font:inherit;color:#fff;background:#3a2468;border:2px solid #7a5ab8;border-radius:10px;padding:5px 14px}.mk button{font-weight:700;cursor:pointer}.mk button:hover,.mk :focus-visible{border-color:#ffe45c;outline:none}.mk button:disabled{opacity:.4;cursor:default}.mk .go{background:#e8405e;border-color:#ff8a9c}.mk .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.mk .row{justify-content:flex-start}.mk .stage .row{justify-content:center}.mk .foot{position:sticky;bottom:-18px;background:#0e0726;padding:12px 0;margin-top:10px;border-top:1px solid #4a3480}.mk .sp{flex:1}.mk .chip{background:#24154a}.mk .chip.on{background:#2c7a5c;border-color:#5cffb0}.mk .pad{display:grid;grid-template-columns:auto auto auto 1fr;gap:4px 14px;align-items:center;background:#24154a;border-radius:12px;padding:10px 14px;margin:8px 0}.mk .bar{height:10px;border-radius:6px;background:#0b0520;overflow:hidden}.mk .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#7df9ff,#ffe45c)}.mk .live{color:#ffe45c;font-variant-numeric:tabular-nums}.mk .stage{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px}.mk .stage .icon{font-size:110px;line-height:1.1}.mk .stage .t{font-size:44px;font-weight:900;color:#ffe45c}.mk .stage .s{font-size:26px}.mk .stage.now .s{color:#5cffb0;font-weight:900}.mk .dots{font-size:28px;letter-spacing:6px}.mk table{border-collapse:collapse;width:100%}.mk td,.mk th{padding:6px 10px;border-bottom:1px solid #4a3480;text-align:left}.mk .ok{color:#5cffb0}.mk .mid{color:#ffe45c}.mk .bad{color:#ff8a9c}.mk .msg{color:#ffb8a0;min-height:1.6em}`;
  const h = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const k in o) if (k === 'on') Object.assign(e, o[k]); else if (k in e) e[k] = o[k]; else e.setAttribute(k, o[k]); e.append(...kids.filter((x) => x != null && x !== false)); return e; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), mean = (a) => (a.length ? a.reduce((p, q) => p + q) / a.length : 0), all = Object.values(ACTIONS).flat();

  class Lab {
    constructor(el, kit, { onExit } = {}) {
      this.kit = kit; this.onExit = onExit; this.reps = 5; this.tests = 5; this.picked = new Set(['swingLeft', 'swingRight', 'chop', 'jab']); this.custom = []; this.results = {}; this.saw = [];
      if (!document.getElementById('mk-css')) document.head.append(h('style', { id: 'mk-css', textContent: CSS })); this.el = h('div', { className: 'mk' }); el.append(this.el);
      this.t = kit.t; this.view = 'home'; this.off = kit.on('*', (e) => this.event(e)); this.loadCustom(); this.home(); this.timer = setInterval(() => this.live(), 80);
    }
    destroy() { this.stop = true; if (this.now) this.now.cancel(); if (this.tuner) this.tuner.destroy(); clearInterval(this.timer); this.off(); this.el.remove(); }
    nameOf(a) { return a.name || this.t('act.' + a.id); } tipOf(a) { return a.name ? this.t('ui.own') : this.t('tip.' + a.id); }
    draw() { if (this.view !== 'set') this.home(); } // 手感設定自己會更新
    loadCustom() { this.custom = Object.entries(this.kit.gestures.items).map(([k, g]) => [k.slice(k.indexOf(':') + 1), g]).filter(([id]) => !all.some((a) => a.id === id)).map(([id, g]) => A(id, '✨', { name: g.label, kind: g.kind, part: g.part.startsWith('leg') ? 'leg' : 'hand' })); this.custom = this.custom.filter((a, i, l) => l.findIndex((b) => b.id === a.id) === i); }
    beep(f = 880, d = 0.09, v = 0.15) { try { const c = this.ac ||= new AudioContext(), o = c.createOscillator(), g = c.createGain(); c.resume(); o.frequency.value = f; g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + d); } catch { /* 沒有聲音也能用 */ } }
    event(e) {
      if (['connect', 'disconnect', 'profile', 'locale'].includes(e.type)) { if (e.type === 'profile') this.loadCustom(); if (!this.busy) this.draw(); return; }
      if (e.type === 'error') { this.say(this.t('ui.openFail', { pad: e.pad.name, e: e.error.message })); return; }
      if (['segment', 'opening', 'button', 'stroke', 'force', 'nav', 'settings'].includes(e.type)) return; const tag = e.type + (e.dir != null ? ':' + e.dir : ''); if (this.busy) this.saw.push(tag); if (e.pad) e.pad.labLast = e.type === 'gesture' || e.type === 'pose' ? `${this.labelOf(e.name, e.label)}${e.score ? ' ' + Math.round(e.score * 100) + '%' : ''}` : (has(this.t, 'say.' + tag) || has(this.t, 'say.' + e.type) || e.pad.labLast);
    }
    labelOf(id, label) { const a = this.action(id); return a ? this.nameOf(a) : label || id; }
    say(s) { this.note = s; const m = this.el.querySelector('.msg'); if (m) m.textContent = s; }
    get pads() { return [...this.kit.pads.values()].filter((p) => p.ready !== false); }
    padFor(a) { const l = this.pads.filter((p) => p.body), hand = l.filter((p) => !p.leg), legs = l.filter((p) => p.leg), main = hand.find((p) => p.body === this.side) || hand.find((p) => p.body === 'rightHand') || hand[0]; return a.part === 'leg' ? legs[0] : a.part === 'any' ? legs[0] || main : main; }
    action(id) { return [...all, ...this.custom].find((a) => a.id === id); }

    home() {
      if (this.tuner) { this.tuner.destroy(); this.tuner = null; this.el.style.padding = ''; } this.busy = false; this.view = 'home'; const kit = this.kit, P = kit.profiles, t = this.t;
      if (!this.pads.some((p) => p.body)) this.pads.forEach((p, i) => kit.assign(p, { body: ['rightHand', 'leftHand', 'rightThigh', 'leftThigh'][i] || 'rightHand' }));
      const name = h('input', { value: P.current.name, maxLength: 20, 'aria-label': t('ui.name'), size: 10, on: { onchange: (e) => { P.rename(P.current.id, e.target.value); this.home(); } } }), file = h('input', { type: 'file', accept: '.json', hidden: true, on: { onchange: async (e) => { try { P.use(P.import(await e.target.files[0].text())); this.say(t('ui.imported')); } catch (x) { this.say(t('ui.importFail', { e: x.message })); } } } });
      const chip = (a) => { const b = h('button', { className: 'chip' + (this.picked.has(a.id) ? ' on' : ''), title: this.tipOf(a), disabled: !this.padFor(a), on: { onclick: () => { if (!this.picked.delete(a.id)) this.picked.add(a.id); this.home(); } } }, `${a.icon} ${this.nameOf(a)}${this.known(a) ? ' ✔' : ''}`); b.dataset.act = a.id; return b; };
      const mine = h('input', { placeholder: t('ui.customName'), maxLength: 12, 'aria-label': t('ui.customName') }), part = h('select', { 'aria-label': t('ui.part') }, h('option', { value: 'hand' }, t('ui.hand')), h('option', { value: 'leg' }, t('ui.leg')));
      const n = [...this.picked].filter((id) => this.action(id) && this.padFor(this.action(id))).length, sides = this.pads.filter((p) => p.body && !p.leg);
      this.el.replaceChildren(h('div', { className: 'row' }, h('h2', {}, t('ui.title')), h('span', { className: 'sp' }), h('label', {}, '🌐 ', h('select', { id: 'mk-lang', 'aria-label': t('ui.lang'), on: { onchange: (e) => { kit.locale = e.target.value; } } }, ...Object.entries(MotionKit.locales).map(([k, v]) => h('option', { value: k, selected: k === kit.locale }, v)))), h('button', { id: 'mk-set', on: { onclick: () => this.tuning() } }, '🎚️ ' + t('ui.set')), this.onExit && h('button', { id: 'mk-exit', on: { onclick: () => this.onExit() } }, t('ui.exit'))),
        h('p', { className: 'msg', role: 'status' }, this.note || ''),
        h('div', { className: 'row' }, h('b', {}, t('ui.profile')), h('select', { 'aria-label': t('ui.pick'), on: { onchange: (e) => P.use(e.target.value) } }, ...P.list.map((p) => h('option', { value: p.id, selected: p.current }, p.name))), name, h('button', { on: { onclick: () => P.use(P.create()) } }, t('ui.new')), h('button', { on: { onclick: () => download(`motionkit-${P.current.name}.json`, P.export()) } }, t('ui.export')), h('button', { on: { onclick: () => file.click() } }, t('ui.import')), file),
        h('h3', {}, t('ui.s1')), ...this.pads.map((p) => this.padCard(p)), h('div', { className: 'row' }, h('button', { className: this.pads.length ? '' : 'go', on: { onclick: () => kit.connect().catch((e) => this.say(t('ui.connectFail', { e: e.message }))) } }, this.pads.length ? t('ui.more') : t('ui.connect')), sides.length > 1 && h('span', {}, t('ui.side')), sides.length > 1 && h('select', { 'aria-label': t('ui.side'), on: { onchange: (e) => { this.side = e.target.value; this.home(); } } }, ...sides.map((p) => h('option', { value: p.body, selected: p === this.padFor({ part: 'hand' }) }, t('body.' + p.body))))),
        h('h3', {}, t('ui.s2')), ...Object.entries(ACTIONS).map(([g, l]) => h('p', { className: 'row' }, h('span', {}, t('cat.' + g)), ...l.map(chip))), h('p', { className: 'row' }, h('span', {}, t('ui.custom')), ...this.custom.map(chip), mine, part, h('button', { on: { onclick: () => { const v = mine.value.trim().replace(/[:<>]/g, ''); if (!v || this.action(v)) return this.say(v ? t('ui.dup') : t('ui.noname')); this.custom.push(A(v, '✨', { name: v, part: part.value })); this.picked.add(v); this.home(); } } }, t('ui.add'))),
        h('div', { className: 'row foot' }, h('b', {}, t('ui.s3')), h('button', { className: 'go', id: 'mk-start', disabled: !n, on: { onclick: () => this.run(true) } }, t('ui.start', { a: this.reps, b: this.tests, n })), h('button', { id: 'mk-test', disabled: !n, on: { onclick: () => this.run(false) } }, t('ui.testOnly')), Object.keys(this.results).length > 0 && h('button', { on: { onclick: () => this.report() } }, t('ui.last')), h('span', {}, t('ui.safe')))); this.live(); // 馬上填好手把資訊，不然那兩行晚一點才出現，整頁會跳，連點會點歪
    }
    key(a) { const p = this.padFor(a); return p && this.kit.key(p, a.id); }
    known(a) { const k = this.key(a); return !!k && this.kit.gestures.has(k); }
    padCard(p) {
      const kit = this.kit, t = this.t, sel = h('select', { 'aria-label': t('ui.which'), on: { onchange: (e) => { kit.assign(p, { body: e.target.value }); this.home(); } } }, ...BODIES.map((k) => h('option', { value: k, selected: p.body === k }, t('body.' + k))));
      const who = h('select', { 'aria-label': t('ui.whose'), on: { onchange: (e) => kit.assign(p, { player: +e.target.value }) } }, ...[1, 2, 3, 4].map((n) => h('option', { value: n, selected: p.player === n }, t('ui.nth', { n }))));
      p.labBar = h('i'); p.labText = h('span', { className: 'live' }); p.labLink = h('span', { style: 'grid-column:1/-1;opacity:.75;font-size:14px' }); return h('div', { className: 'pad' }, h('b', {}, `${p.leg ? '🦵' : '🎮'} ${t('pad.' + p.kind)}${p.battery == null ? '' : '　' + t('ui.battery', { n: p.battery * 25 })}`), h('span', {}, sel, ' ', who), h('button', { on: { onclick: () => this.calibrate(p) } }, kit.calOf(p) ? t('ui.recal') : t('ui.cal')), p.labText, h('div', { className: 'bar', style: 'grid-column:1/-1' }, p.labBar), p.labLink);
    }
    live() {
      if (this.busy) return; const t = this.t; if (this.view === 'set') return;
      for (const p of this.pads) {
        if (!p.labBar) continue; const m = p.motion, n = Math.round; p.labBar.style.width = Math.min(100, m.speed / 12) + '%';
        p.labText.textContent = `${p.leg ? t('ui.live.leg', { a: n(p.leg.angle), c: n(p.leg.cadence) }) : t('ui.live.hand', { p: n(m.pitchAbs), r: n(m.rollAbs), c: n(m.cadence) })}　${t('ui.dps', { n: n(m.speed) })}　${p.labLast || ''}`;
        const k = p.link; if (k && k.rate) p.labLink.textContent = t('ui.link', { r: n(k.rate), l: (k.loss * 100).toFixed(1), g: n(k.gap) });
      }
    }

    // 手感設定是獨立的元件（tuner.js），這裡只是放進來
    tuning(tab) { this.view = 'set'; this.el.replaceChildren(); this.el.style.padding = 0; this.tuner = new MotionKit.Tuner(this.el, this.kit, { tab, onExit: () => this.home() }); }

    show(a, state, sub, dots = '') { this.el.replaceChildren(h('div', { className: 'stage' + (state === 'go' ? ' now' : '') }, h('div', {}, this.title), h('div', { className: 'icon' }, a.icon), h('div', { className: 't' }, this.nameOf(a)), h('div', { className: 's' }, sub), h('div', { className: 'dots' }, dots), h('p', {}, this.tipOf(a)), h('p', { className: 'msg', role: 'status' }, this.now && this.now.note || ''), h('div', { className: 'row' }, h('button', { on: { onclick: () => { this.skip = true; if (this.now) this.now.cancel(); } } }, this.t('ui.skip')), h('button', { on: { onclick: () => { this.stop = true; if (this.now) this.now.cancel(); } } }, this.t('ui.end'))))); }
    // 錄 count 次；每次回傳感測摘要、內建判定、原始資料（給開發者調整用）
    async take(a, pad, count, save) {
      const out = []; let raw = [], beat; pad.rawTap = (acc, g) => { if (raw.length < 1600) raw.push([...acc, ...g].map((v) => Math.round(v * 1000) / 1000)); };
      const mode = pad.leg && a.id === 'pedal'; if (mode) pad.leg.mode = 'pedal'; const rates = [];
      try {
        await this.kit.record(pad, a.id, { label: this.nameOf(a), kind: a.kind, count, seconds: 8, save, onState: (st, r, v) => {
          this.now = r; const dots = '●'.repeat(r.taken.length) + '○'.repeat(Math.max(0, count - r.taken.length)); clearInterval(beat);
          if (st === 'take') { out.push({ value: v, saw: [...new Set(this.saw)], raw, rate: rates.length ? mean(rates.slice(rates.length >> 1)) : 0 }); if (pad.rumble) pad.rumble(220, 0.5, 70); this.beep(1320); return; }
          if (st === 'go') { raw = []; this.saw = []; if (pad.rumble) pad.rumble(300, 0.6, 90); this.beep(990); if (a.kind === 'rhythm') beat = setInterval(() => { this.beep(660, 0.05); rates.push(pad.leg ? (mode ? pad.leg.rpm : pad.leg.cadence) : pad.motion.cadence); }, 60000 / a.target); }
          this.show(a, st, this.t(st === 'go' ? a.kind === 'pose' ? 'ui.hold' : a.kind === 'rhythm' ? 'ui.beat' : 'ui.do' : st === 'rest' ? 'ui.restNow' : 'ui.ok'), dots);
        } }); return out;
      } finally { clearInterval(beat); pad.rawTap = null; if (mode) pad.leg.mode = 'stand'; this.now = null; }
    }
    async run(record) {
      const list = [...this.picked].map((id) => this.action(id)).filter((a) => a && this.padFor(a)); this.busy = true; this.stop = false; this.note = '';
      const res = {}, one = async (a, n, save) => { this.skip = false; try { return await this.take(a, this.padFor(a), n, save); } catch { return null; } };
      if (record) for (const [i, a] of list.entries()) { if (this.stop) break; this.title = this.t('ui.recN', { i: i + 1, n: list.length }); const r = await one(a, a.kind === 'rhythm' ? 1 : this.reps, a.kind !== 'rhythm'); if (r) (res[a.id] ||= { a, takes: [], tests: [] }).takes = r; }
      const quiz = []; for (const a of list) if (a.kind !== 'rhythm' && this.known(a)) for (let i = 0; i < this.tests; i++) quiz.push(a); else if (a.kind === 'rhythm' && !record) quiz.push(a); for (let i = quiz.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [quiz[i], quiz[k]] = [quiz[k], quiz[i]]; }
      const drop = new Set(); for (const [i, a] of quiz.entries()) {
        if (this.stop) break; if (drop.has(a.id)) continue; this.quiz = true; this.title = this.t('ui.testN', { i: i + 1, n: quiz.length }); const r = await one(a, 1, false); if (!r) { if (this.skip) drop.add(a.id); continue; }
        const s = res[a.id] ||= { a, takes: [], tests: [] }; if (a.kind === 'rhythm') { s.takes = r; continue; } const p = this.padFor(a), part = this.kit.part(p), set = this.kit.gesturesOf(p), loose = this.kit.settings.get('gesture', p), c = a.kind === 'pose' ? set.pose(r[0].value, part, loose) : set.classify(r[0].value, part, undefined, loose), got = c && c.name.slice(c.name.indexOf(':') + 1); s.tests.push({ ...r[0], got }); this.show(a, 'rest', got === a.id ? this.t('ui.right') : got ? this.t('ui.wrong', { x: this.labelOf(got, c.label) }) : this.t('ui.missed')); this.beep(got === a.id ? 1320 : 220, 0.15); await wait(450);
      }
      this.busy = false; if (Object.keys(res).length) { this.results = res; this.report(); } else this.home();
    }
    summary() {
      return Object.values(this.results).map(({ a, takes, tests }) => { const every = [...takes, ...tests], v = every.map((r) => r.value), wrong = {}; for (const t of tests) if (t.got !== a.id) { const k = t.got ? this.labelOf(t.got) : MISS; wrong[k] = (wrong[k] || 0) + 1; }
        const m = a.kind === 'move'; return { id: a.id, name: this.nameOf(a), kind: a.kind, tests: tests.length, hits: tests.filter((t) => t.got === a.id).length, wrong, builtin: a.builtin ? every.filter((r) => r.saw.includes(a.builtin)).length / (every.length || 1) : null, speed: m ? mean(v.map((s) => s.speed)) : null, acc: m ? mean(v.map((s) => s.acc)) : null, angle: m ? mean(v.map((s) => s.angle)) : null, saturated: m ? v.filter((s) => s.sat).length / (v.length || 1) : null, rate: a.kind === 'rhythm' ? every[0] && every[0].rate : null, target: a.target }; });
    }
    report() {
      this.busy = false; this.view = 'report'; const t = this.t, rows = this.summary(), pc = (x) => (x == null ? '—' : Math.round(x * 100) + '%'), num = (x, u) => (x == null ? '—' : `${u === 'g' ? x.toFixed(1) : Math.round(x)}${u}`), cls = (x) => (x >= 0.9 ? 'ok' : x >= 0.7 ? 'mid' : 'bad');
      const advice = (r) => { if (r.kind === 'rhythm') { const e = Math.abs(r.rate - r.target) / r.target; return t(e < 0.08 ? 'adv.beat' : r.rate ? 'adv.off' : 'adv.none'); } if (!r.tests) return t('adv.untested'); const k = r.hits / r.tests; return t(k >= 0.9 ? 'adv.good' : k >= 0.7 ? 'adv.fair' : Object.keys(r.wrong)[0] === MISS ? 'adv.vary' : 'adv.alike'); };
      this.el.replaceChildren(h('div', { className: 'row' }, h('h2', {}, t('ui.report', { n: this.kit.profiles.current.name })), h('span', { className: 'sp' }), h('button', { id: 'mk-export', on: { onclick: () => download(`yeshi-lab-${stamp()}.json`, JSON.stringify(this.data())) } }, t('ui.exportReport')), h('button', { className: 'go', on: { onclick: () => this.home() } }, t('ui.back'))),
        h('p', {}, t('ui.reportInfo')),
        h('table', {}, h('tr', {}, ...['name', 'hit', 'wrong', 'builtin', 'angle', 'speed', 'acc', 'sat', 'advice'].map((k) => h('th', {}, t('col.' + k)))), ...rows.map((r) => { const k = r.tests ? r.hits / r.tests : null; return h('tr', {}, h('td', {}, r.name), h('td', { className: k == null ? '' : cls(k) }, r.kind === 'rhythm' ? `${Math.round(r.rate || 0)}／${r.target}` : r.tests ? `${r.hits}／${r.tests}` : '—'), h('td', {}, Object.entries(r.wrong).map(([n, c]) => `${n === MISS ? t('ui.missed').slice(2) : n}×${c}`).join('、') || '—'), h('td', { className: r.builtin == null ? '' : cls(r.builtin) }, pc(r.builtin)), h('td', {}, num(r.angle, '°')), h('td', {}, r.speed == null ? '—' : t('ui.dps', { n: Math.round(r.speed) })), h('td', {}, num(r.acc, 'g')), h('td', {}, pc(r.saturated)), h('td', {}, advice(r))); })));
    }
    data() { return { type: 'motionkit-lab', v: 1, sdk: MotionKit.version, saved: new Date().toISOString(), ua: navigator.userAgent, pads: this.pads.map((p) => ({ kind: p.kind, body: p.body, grip: p.grip, cal: this.kit.calOf(p), settings: this.kit.settings.all(p), link: p.link, sensor: p.sensor })), summary: this.summary(), actions: Object.values(this.results).map(({ a, takes, tests }) => ({ id: a.id, name: this.nameOf(a), kind: a.kind, part: a.part, takes: takes.map((t) => ({ saw: t.saw, raw: t.raw })), tests: tests.map((t) => ({ got: t.got, saw: t.saw, raw: t.raw })) })) }; }
    calibrate(pad) {
      this.busy = true; const t = this.t, s = this.kit.calibrate(pad), draw = () => { const st = s.step, key = t(pad.leg ? 'key.leg' : pad.kind === 'L' ? 'key.L' : 'key.R'); this.el.replaceChildren(h('div', { className: 'stage' + (s.resting ? '' : ' now') }, h('div', {}, t('ui.calStep', { b: t('body.' + pad.body), n: s.index + 1 })), h('div', { className: 'icon' }, s.resting ? '🔄' : st.icon), h('div', { className: 't' }, s.resting ? st.prep : st.title), h('div', { className: 's' }, s.resting ? t('ui.calRest') : st.pose || st.id === 'try' ? t('ui.calPress', { k: key }) : t(st.swing ? 'ui.calSwing' : 'ui.calAuto')), h('p', { className: 'msg', role: 'status' }, s.note), h('div', { className: 'row' }, h('button', { on: { onclick: () => s.confirm() } }, t('ui.next')), h('button', { on: { onclick: () => s.cancel() } }, t('ui.cancel'))))); };
      s.onChange = draw; s.onDone = (r) => { this.busy = false; this.note = r ? t('ui.calDone') : ''; this.home(); }; draw();
    }
  }
  const MISS = '-', has = (t, k) => { const s = t(k); return s === k ? '' : s; }; // MISS：沒認出來
  const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  function download(name, text) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  Lab.ACTIONS = ACTIONS; MotionKit.Lab = Lab;
})(typeof window !== 'undefined' ? window : globalThis);
