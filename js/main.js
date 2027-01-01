(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), S = Sound, kit = Who.kit, isLeg = (h) => h === 'G' || h === 'H', { HAPTICS } = HapticsLib;
  const HUD = 1.5; $('cv').width = 1280 * HUD; $('cv').height = 720 * HUD; $('cv').getContext('2d').scale(HUD, HUD); // 字幕畫布用 1.5 倍解析度，字才銳利；座標照舊 1280×720
  const still = matchMedia('(prefers-reduced-motion: reduce)'), c = $('cv').getContext('2d'), ids = Object.keys(Games), pads = kit.pads, keys = new Set();
  let screen = 'lobby', sel = 0, id = ids[0], game = null, count = 0, active = null, over = 0, keyCrank = 0, spaceAt = 0;

  const store = { get: (k) => +Who.get(k, 0) || 0, set: (k, v) => Who.set(k, v) };
  function show(s) { screen = s; Log.add('screen', { s }); for (const n of ['lobby', 'setup', 'panel', 'cal', 'ready', 'pause', 'result', 'lab']) $(n).classList.toggle('on', n === s); $('quit').hidden = s !== 'play' && s !== 'ready'; }
  const msg = (s) => { $('msg').textContent = $('smsg').textContent = s; };

  // ── 手把設定：幾支、哪隻手、怎麼握 ──
  const HAND = { L: '左手', R: '右手', G: '右腿', H: '左腿' }; // 模式 RG：一支手拿（用 R 那格）、一支綁腿
  const nameOf = (h) => (cfg.mode === 'RG' ? { R: '手上', G: '腿上' }[h] : HAND[h]);
  const cfg = { mode: 'LR', grip: 'up', hands: {} }; let fresh = true;
  function loadCfg() { const o = Who.get('setup', null); Object.assign(cfg, { mode: 'LR', grip: 'up', hands: {} }, o && o.hands ? structuredClone(o) : {}); fresh = !(o && o.hands); }
  loadCfg();
  const saveCfg = () => Who.set('setup', structuredClone(cfg));
  const list = () => [...pads.values()].filter((p) => p.hand && !isLeg(p.hand)).sort((a, b) => (a.hand < b.hand ? -1 : 1)); // 手上的手把，左手排前面
  const legs = () => [...pads.values()].filter((p) => isLeg(p.hand)), legPad = () => legs()[0], used = () => [...list(), ...legs()];
  const grip = () => (cfg.mode.length > 1 ? 'up' : cfg.grip); // 一手一支時只能直握
  const wish = (p) => (p.mac && cfg.hands[cfg.mode + p.mac]) || (cfg.mode === 'RG' ? cfg.hands['leg' + p.kind] || (p.kind === 'L' ? 'G' : 'R') : cfg.hands[p.kind] || (p.kind === 'L' ? 'L' : 'R'));
  function assign(first) { // 分配左右手；first：優先使用這一支
    const all = [...pads.values()]; if (first) all.sort((a, b) => (b === first) - (a === first));
    if (cfg.mode.length > 1) {
      const free = new Set(cfg.mode); if (first && !first.hand) first.hand = wish(first);
      for (const p of all) if (p.hand && !free.delete(p.hand)) p.hand = null;
      for (const p of all) if (!p.hand && free.delete(wish(p))) p.hand = wish(p);
      for (const p of all) if (!p.hand && free.size) { p.hand = [...free][0]; free.delete(p.hand); }
    } else {
      const use = first || all.find((p) => p.hand) || all.find((p) => p.kind === cfg.mode) || all[0];
      for (const p of all) p.hand = p === use ? cfg.mode : null;
    }
    applyPads();
  }
  function applyPads() {
    const g = grip();
    for (const p of pads.values()) { p.body = MotionKit.bodyOf(p.hand); if (p !== calPad) { p.grip = g; kit.apply(p); } if (p.ready) p.light(p.hand === 'L' ? 1 : p.hand ? 3 : 0); }
    if (!active || !active.hand || isLeg(active.hand) || !pads.has(active.device)) active = list()[0] || null;
    Log.add('setup', { mode: cfg.mode, grip: g, pads: [...pads.values()].map((p) => ({ n: p.n, kind: p.kind, hand: p.hand, cal: !!p.motion.cal })) }); drawSetup(); drawPads(); buildStalls();
  }
  function remember() { for (const p of used()) if (p.mac) cfg.hands[cfg.mode + p.mac] = p.hand; }
  let lift = null; // 三支以上：點一格再點另一格，兩支對調
  function pickCard(h) { if (cfg.mode.length < 3) return; if (!lift) { lift = h; return drawSetup(); } const a = used().find((p) => p.hand === lift), b = used().find((p) => p.hand === h); if (a) a.hand = h; if (b && b !== a) b.hand = lift; lift = null; remember(); saveCfg(); applyPads(); }
  function swapHands() {
    const l = used(), leg = cfg.mode === 'RG'; if (!l.length) return;
    const turn = leg ? { R: 'G', G: 'R' } : { R: 'L', L: 'R', G: 'H', H: 'G' }; for (const p of l) if (turn[p.hand] && (cfg.mode.length < 2 || cfg.mode.includes(turn[p.hand]))) p.hand = turn[p.hand];
    if (l.length < 2 || l[0].kind !== l[1].kind) for (const p of l) cfg.hands[(leg ? 'leg' : '') + p.kind] = p.hand; // 同款兩支分不出來，不記
    remember(); saveCfg(); applyPads();
  }
  function openSetup() { S.unlock(); show('setup'); drawSetup(); }
  function drawSetup() {
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('sel', b.dataset.mode === cfg.mode)); document.querySelectorAll('[data-grip]').forEach((b) => { b.classList.toggle('sel', b.dataset.grip === grip()); }); $('griprow').hidden = cfg.mode.length > 1; // 一手一支只能直握
    const l = used(), need = cfg.mode.length;
    $('hands').replaceChildren(...[...cfg.mode].map((h) => {
      const p = l.find((q) => q.hand === h), el = document.createElement('div'); el.className = 'hand' + (p ? ' ok' : '') + (lift === h ? ' hit' : ''); el.onclick = () => pickCard(h); el.innerHTML = `<b>${nameOf(h)}</b><i>${p ? isLeg(h) ? '🦵' : '🎮' : '➕'}</i><span>${p ? p.name : '還沒連接'}</span><em>${p ? (p.motion.cal ? '已校正' : '還沒校正') + (p.battery == null ? '' : `　電量 ${p.battery * 25}%`) : ''}</em>`;
      if (p) p.card = el; return el;
    }));
    $('swap').hidden = need < 2 || !l.length; $('scal').disabled = !l.length; $('sconn').textContent = l.length < need ? `連接${need > 1 ? `第 ${l.length + 1} 支` : ''}手把` : '改連別支'; $('sconn').classList.toggle('primary', l.length < need); $('scal').classList.toggle('primary', l.length >= need); $('sskip').textContent = l.length ? '不校正，直接玩' : '先用鍵盤玩';
    $('swap').textContent = cfg.mode === 'RG' ? '手腳對調' : '左右對調'; $('shint').textContent = need > 2 && l.length ? '按一下手把的鍵，對應的那格會亮。位置不對的話，點一格、再點另一格就會對調。綁腿的要綁緊在大腿前面或外側。' : cfg.mode === 'RG' && l.length ? '一支綁緊在大腿前面或外側（朝哪面都行），另一支拿著。按一下手把的鍵，對應的那格會亮；反了就按「手腳對調」。' : l.length ? (need > 1 ? '按一下手把上的鍵，對應的那格會亮。拿反了就按「左右對調」。左手亮 1 顆燈，右手亮 2 顆燈。' : '有連兩支的話，在想用的那支按一下鍵就會換成它。') : '先在' + (/Mac/.test(navigator.platform) ? '「系統設定 → 藍牙」' : ' Windows 藍牙') + '配對好，再按「連接手把」，一次選一支。';
  }
  function setupEvent(e) {
    if (!e.from) { if (e.type === 'back') leaveSetup(); return; }
    if (!['confirm', 'back', 'trigger', 'menu', 'recenter', 'nav'].includes(e.type)) return;
    if (!e.from.hand) assign(e.from);
    const el = e.from.card; if (el) { el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 350); }
  }
  function leaveSetup() { saveCfg(); home(); const miss = used().filter((p) => !p.motion.cal); msg(miss.length ? `${miss.map((p) => nameOf(p.hand)).join('、')}還沒校正，先用預設手感。隨時可以按「校正手把」。` : ''); }

  // ── 校正 ──
  let cal = null, calPad = null, calQueue = [];
  function calAll() { saveCfg(); document.activeElement.blur(); calQueue = used(); if (!calNext()) openSetup(); }
  function calStart(pad) { calPad = pad; pad.last = ''; cal = pad.leg ? new LegLib.LegCal(pad.leg) : new CalLib.Calibrator(pad.motion, pad.grip); Log.add('cal', { n: pad.n, step: 'start', hand: pad.hand, grip: pad.grip }); show('cal'); drawCal(); }
  function calNext() { let p; while ((p = calQueue.shift())) if (pads.has(p.device) && p.hand) { calStart(p); return true; } return false; } // 左手先、右手後
  function calEnd(result) {
    const pad = calPad; if (!result) { cal.cancel(); }
    else { kit.saveCal(pad, result); S.end(); pad.rumble(200, .6, 200); }
    Log.add('cal', { n: pad.n, step: result ? 'done' : 'skip' });
    cal = calPad = null; pad.recenter(false); pad.last = ''; if (calNext()) return; home(); msg(result ? '校正完成，已經記住了' : '');
  }
  function calEvent(e) {
    if (e.type === 'back' && !e.from) return calEnd(null);
    if (e.from !== calPad && !(calPad.leg && e.type === 'confirm')) return; // 校正腿的時候，用手上那支確認
    if (e.type === 'stroke') return cal.stroke(e); // 揮動本身已經記在紀錄裡
    if (e.type !== 'confirm') return;
    const i = cal.i, was = cal.step.id, m = calPad.motion, r = cal.confirm(); Log.add('cal', { n: calPad.n, step: was, up: m.up, yaw: m.yawRaw, note: cal.note, next: cal.step.id }); if (r) return calEnd(r);
    if (cal.i !== i) { S.good(); calPad.rumble(220, .5, 70); }
  }
  let calSeen = '';
  function drawCal() {
    const s = cal.step, btn = calPad.leg ? '手上那支的 ZL／ZR' : { L: '→ 或 ZL', R: 'A 或 ZR', Pro: 'A 或 ZR' }[calPad.kind], trying = s.id === 'try';
    const rest = cal.resting, hint = rest ? (cal.restT < (cal.rest || CalLib.REST) ? `不急，慢慢移過去，這段時間怎麼動都不算（${Math.ceil((cal.rest || CalLib.REST) - cal.restT)}）` : '停穩，震一下就可以開始') : cal.need ? `${s.id === 'run' ? '一直跑，數到就好' : '做完站回中間'}（${cal.count}／${cal.need}）` : s.swing ? `大力揮，揮完停住（${cal.count}／${CalLib.NEED}）` : trying ? `${calPad.last || '揮揮看'}　·　按 ${btn} 完成` : s.pose ? `擺好後按 ${btn}` : '約 1 秒，會自動繼續';
    $('cbar').style.visibility = trying && !calPad.leg ? 'visible' : 'hidden'; if (trying) $('cbar').firstChild.style.left = 50 + calPad.motion.steer * 48 + '%';
    const key = s.id + hint + cal.note; if (key === calSeen) return; calSeen = key;
    $('cstep').textContent = `校正${nameOf(calPad.hand)}的 ${calPad.name}${calQueue.length ? '（等一下換' + nameOf(calQueue[0].hand) + '）' : ''}　${cal.i + 1}／${cal.total || CalLib.STEPS.length}`; $('cicon').textContent = rest ? '🔄' : s.icon; $('ctitle').textContent = rest ? s.prep : s.title; $('chint').textContent = hint; $('cnote').textContent = cal.note;
  }
  let calKeyWas = '', calRest = false;
  function calTick(dt) { const k = cal.leg ? calKeyWas : cal.i + '/' + cal.count, was = cal.leg ? calRest : cal.resting; cal.update(dt); calKeyWas = cal.i + '/' + cal.count; calRest = cal.resting; if (was && !cal.resting) { S.go(); calPad.rumble(260, .7, 120); Log.add('cal', { n: calPad.n, step: 'ready', dir: cal.step.id }); } if (k !== cal.i + '/' + cal.count) { Log.add('cal', { n: calPad.n, step: 'auto', next: cal.step.id, count: cal.count, note: cal.note }); S.good(); calPad.rumble(220, .5, 70); } drawCal(); }

  // ── 手把 ──
  kit.on('opening', ({ pad }) => { pad.onRaw = (d, dt, lost) => Log.raw(pad.n, d, dt, lost); pad.motion.onOp = (op, d) => Log.add(op, { n: pad.n, ...d }); Log.add('pad', { n: pad.n, kind: pad.kind }); });
  kit.on('connect', ({ pad }) => { pad.rumble(200, .5, 120); if (screen === 'lab') return; assign(cfg.mode.length > 1 || screen !== 'setup' ? null : pad); msg(''); drawPads(); });
  kit.on('error', ({ pad, error }) => { Log.add('error', { msg: 'open: ' + error.message }); msg(`${pad.name} 連不上：${error.message}。請關掉 Steam 或其他手把軟體，或重新配對。`); drawPads(); });
  kit.on('disconnect', ({ pad: p }) => { Log.add('lost', { n: p.n }); if (calPad === p) { cal = calPad = null; calQueue = []; openSetup(); msg('手把斷線了，重新連上後再校正'); }
    if (active === p) active = null; if (screen === 'lab') return; if (p.hand && game) pause('手把斷線了'); assign(); });
  kit.on('*', (e) => { if (e.from && !['segment', 'poseend'].includes(e.type)) onEvent(e); });
  async function connect() {
    S.unlock(); if (!kit.supported) return msg('這個瀏覽器不能讀手把，請改用 Chrome 或 Edge 開啟。');
    try { if (!(await kit.connect()).length) msg('沒有選到新的手把。清單是空的話，請先在電腦的藍牙設定配對。'); } catch (e) { msg('連接失敗：' + e.message); }
  }
  function drawPads() {
    $('pads').replaceChildren(...used().map((p) => {
      const el = document.createElement('span'); el.className = 'pad'; el.append(`${p.leg ? '🦵' : '🎮'} ${nameOf(p.hand)}：${p.name}　電量 ${p.battery == null ? '…' : p.battery * 25 + '%'}　`);
      p.label = document.createElement('span'); p.label.id = 'last'; p.label.textContent = p.last || (p.leg ? '跑跑看、跳跳看！' : '揮揮看！'); el.append(p.label); return el;
    }));
    if (!list().length) { const el = document.createElement('span'); el.className = 'pad'; el.textContent = '還沒連手把，也可以先用鍵盤玩'; $('pads').replaceChildren(el); }
  }
  if (kit.supported) kit.watch(); else msg('這個瀏覽器不能讀手把，請改用 Chrome 或 Edge 開啟（Mac：在檔案上按右鍵 → 打開檔案的應用程式 → Google Chrome）。');
  setInterval(() => { // 電量更新
    if (screen === 'lobby') drawPads(); if (screen === 'setup') drawSetup();
  }, 3000);

  // ── 輸入 ──
  const legHop = { dir: 0, at: -1e9 }, mouse = { x: 0, y: 0 }; let stringPad = null; // stringPad：最後按扳機的那支
  const other = (p) => list().find((q) => q !== p) || p;
  const armKeys = { L: -1, R: -1 }, level = (p) => (p > 32 ? 1 : p < -32 ? -1 : 0), armOf = (p) => ({ p: p.motion.pitchAbs, lv: level(p.motion.pitchAbs) });
  // 畫面時間點的手勢：每格先算好一次。path 是上一格之後的每一筆取樣，給判定用
  function sense() { const now = performance.now(); for (const p of pads.values()) { if (!p.track) continue; p.path = p.track.take(); for (const q of p.path) q.ago = Math.max(0, now - q.t) / 1000; p.view = p.track.at(now, p.set ? p.set.predict : 12); } }
  const steerOf = (p) => (p.view ? p.view.steer : p.motion.steer);
  const input = {
    // 兩手的仰角（靠重力，不會飄）；只有一支手把時，另一手不算
    get arms() { const l = list(); if (!l.length) return { L: { p: armKeys.L * 62, lv: armKeys.L }, R: { p: armKeys.R * 62, lv: armKeys.R } }; return Object.fromEntries(l.map((p) => [p.hand, armOf(p)])); },
    // 每隻手實際指的方向；沒接手把時用滑鼠代替右手
    get hands() { const l = list(); if (l.length) return l.map((p) => ({ hand: p.hand, pad: p, d: p.view ? p.view.d : p.motion.dir, path: p.path, trigger: !!p.trigger })); const a = mouse.x * .9, b = mouse.y * .8; return [{ hand: 'R', pad: null, d: { x: Math.sin(a) * Math.cos(b), y: Math.sin(b), z: Math.cos(a) * Math.cos(b) }, trigger: keys.has('ShiftLeft') || keys.has('ShiftRight') || mouse.down }]; },
    get stickX() { return list().reduce((v, p) => v || p.stick[0], 0) || keys.has('KeyD') - keys.has('KeyA'); },
    // 走路：[右, 前]。兩支時看左手那支的搖桿；只有一支就用它，揮的時候大拇指會跟著晃，先沿用揮之前的方向
    get walk() { const l = list(), p = l.find((q) => q.hand === 'L') || l[0], k = [keys.has('KeyD') - keys.has('KeyA'), keys.has('KeyW') - keys.has('KeyS')], n = Math.hypot(...k); if (n || !p) return [k[0] / (n || 1), k[1] / (n || 1)]; if (l.length < 2 && p.motion.speed > 420) return p.walk || [0, 0]; return p.walk = [p.stick[0], p.stick[1]]; },
    get turn() { const l = list(), p = l.length > 1 && (l.find((q) => q.hand === 'R') || l[1]); return keys.has('KeyE') - keys.has('KeyQ') || (p ? p.stick[0] : 0); },
    get steady() { return list().every((p) => p.motion.speed < 70); },
    get guns() { return list().length ? list().map((p) => ({ id: p, aim: p.motion.aim, down: p.motion.pitchAbs - p.motion.pitch0 < -36 })) : [{ id: null, aim: { x: mouse.x * 560 / 600, y: mouse.y * .9 } }]; },
    get pads() { return list().length; }, get dual() { return list().length > 1; },
    get keyX() { return keys.has('ArrowRight') - keys.has('ArrowLeft'); },
    get dodge() { if (performance.now() - legHop.at < 900) return legHop.dir; const p = list().find((q) => q.motion.dodge); return this.keyX || (p ? p.motion.dodge : 0); },
    get leg() { return !!legPad(); }, get squat() { return keys.has('KeyS') || legs().some((p) => p.leg.squat); }, get rpm() { const g = legs(); return keys.has('ArrowUp') ? 85 : g.length ? Math.max(...g.map((p) => p.leg.rpm)) : this.cadence / 2; },
    get cadence() { const g = legs(); return keys.has('ArrowUp') ? 160 : g.length ? Math.max(...g.map((p) => p.leg.cadence)) : Math.max(0, ...list().map((p) => p.motion.cadence)); },
    get guardPad() { return list().find((p) => p.trigger); },
    get guard() { return keys.has('ShiftLeft') || keys.has('ShiftRight') || !!this.guardPad; },
    get boost() { return this.guard || list().some((p) => (p.held || []).some((k) => k === 'SL' || k === 'SR')); }, // 按住衝刺：橫握時扳機在側邊，SL／SR 比較好按
    get calm() { const g = this.guardPad, p = g ? other(g) : active; return !p || p.motion.speed < 100; }, // 揮刀（丟球）的那支夠穩
    get aim() { if (!list().length) return mouse; const p = stringPad && pads.has(stringPad.device) ? other(stringPad) : list().find((q) => q.hand === 'L') || active; return p.motion.aim; },
    get pulled() { return !stringPad || list().length < 2 || stringPad.motion.moved > 40; }, // 兩手玩時，拉弦手要真的有動
    get steer() { const k = keys.has('ArrowRight') - keys.has('ArrowLeft'); return k || list().reduce((v, p) => { const s = steerOf(p); return Math.abs(s) > Math.abs(v) ? s : v; }, 0); }, // 兩支時看轉得多的那支
    // 前後傾：前端抬高（往後拉）為正，-1～1。跟開始時握的角度比，看重力所以不會飄
    get tilt() { const k = keys.has('ArrowUp') - keys.has('ArrowDown'); return k || list().reduce((v, p) => { const n = p.motion.neutral, u = p.motion.up; if (!n || !u) return v; const { L, U } = n, dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], F = [L[1] * U[2] - L[2] * U[1], L[2] * U[0] - L[0] * U[2], L[0] * U[1] - L[1] * U[0]], d = Math.atan2(dt(u, F), dt(u, U)) * 180 / Math.PI, s = Math.sign(d) * Math.min(1, Math.max(0, Math.abs(d) - 5) / 27); return Math.abs(s) > Math.abs(v) ? s : v; }, 0); },
    get lane() { return active ? active.motion.lane : 0; },
    takeCrank() { let v = keyCrank; keyCrank = 0; for (const p of list()) { v += p.motion.crank; p.motion.crank = 0; } return v; },
  };
  const recenter = () => used().forEach((p) => { p.recenter(!!Games[id].sideways); p.motion.leak = Games[id].leak || 0; });
  const LABEL = { jump: () => '跳！', kick: (e) => (e.dir === 'side' ? '側踢' : '前踢'), pedal: (e) => `踩 ${Math.round(e.rpm)}`, hop: (e) => (e.dir > 0 ? '右跳' : '左跳'), squat: () => '蹲', swing: (e) => `往${{ left: '左', right: '右', up: '上', down: '下' }[e.dir]}揮：力道 ${Math.round(e.power * 100)}`, force: (e) => LABEL.swing(e), throw: (e) => `拋：力道 ${Math.round(e.power * 100)}`, hit: (e) => `打：力道 ${Math.round(e.power * 100)}` };
  const how = (g) => (g.howLeg && legPad() ? g.howLeg : g.howUp && grip() === 'up' ? g.howUp : g.how), using = () => list().length > 0;
  // 揮、打、拋、出拳 → 力道表。沒接手把時方向看按的鍵
  const TO = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };
  function dial(e) { if (!Games[id].swing || e.back || e.power == null) return; const way = { swing: 1, force: 1, hit: [0, -1], throw: [0, 1], punch: 2 }[e.type]; if (way) game.swung(e.from ? e.from.hand : 'R', way === 1 ? (e.x != null ? [e.x, e.y] : TO[e.dir]) : way === 2 ? null : way, e.power, e.type !== 'swing' || !e.from); }
  // 揮的時候手上有風阻：揮越快抖得越明顯，還沒打到東西就感覺得到用了多少力
  function drag() { if (Games[id].swing !== true) return; for (const p of list()) { const v = Math.min(1, (p.motion.speed - 300) / 1300); if (v > 0 && p.hum) p.hum(...HAPTICS.drag(v)); } }
  function mark(from) { Log.add('mark', { n: from ? from.n : -1, screen, game: game ? id : null }); if (screen === 'play') game.pop('📌 已標記', 640, 160, '#7df9ff', 30); else msg('📌 已在紀錄裡標記'); }
  let stir = 0; for (const k of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(k, () => { stir = performance.now(); }, { passive: true }); // 最後一次有人操作
  function onEvent(e) { stir = performance.now();
    if (screen === 'lab') return; if (e.type === 'button' && e.down && (e.name === 'A' || e.name === 'right') && screen === 'play' && Games[id].tower) e = { type: 'heal', from: e.from }; // confirm 事件連扳機也算，所以要看是哪一顆
    if (e.type === 'button' && !(screen === 'play' && game.buttons)) return;
    { const { from, pad, type, ...d } = e; Log.add('e', { n: from ? from.n : -1, type, ...d }); }
    if (e.type === 'mark') return mark(e.from);
    if (screen === 'setup') return setupEvent(e);
    if (e.from && !e.from.hand) return; // 沒被選用的手把
    if (window.Geo?.event(e)) return; // 正在選真實地點
    if (e.from && e.from.leg) { // 綁腿的那支：只收腿的動作，綁帶壓到按鍵不算
      if (!['step', 'jump', 'hop', 'squat', 'stand', 'kick', 'pedal'].includes(e.type)) return; if (LABEL[e.type]) { e.from.last = LABEL[e.type](e); if (e.from.label) e.from.label.textContent = e.from.last; } if (e.type === 'hop') { legHop.dir = e.dir; legHop.at = performance.now(); }
      if (screen === 'play') { if (e.type === 'step') { e.from.steps = (e.from.steps || 0) + e.n; e.n = 2 / legs().length; } game.event(e); } return;
    }
    if (e.from) { if (screen !== 'play' || e.type in LABEL) active = e.from; if (LABEL[e.type]) { e.from.last = LABEL[e.type](e); if (e.from.label) e.from.label.textContent = e.from.last; } }
    if (screen === 'cal') return calEvent(e);
    if (e.type === 'trigger' && e.from) { stringPad = e.from; e.from.motion.moved = 0; }
    if (screen === 'play' && e.type === 'step' && e.from) e.from.steps = (e.from.steps || 0) + 1;
    if (screen === 'play') {
      if (e.type === 'menu') pause('暫停'); else if (e.type === 'recenter') { recenter(); game.pop('已置中', 640, 220, '#7df9ff', 34); } else { dial(e); game.event(e); }
    } else if (screen === 'lobby') {
      if (e.type === 'nav') choose(e.dir ? sel + e.dir : nextRow(e.dy)); else if (e.type === 'confirm') start(ids[sel]); else if (e.type === 'back' && e.from) openPanel('gear');
    } else if (screen === 'panel') {
      if (e.type === 'nav') Hub.move($('panel'), e.dir || e.dy); else if (e.type === 'back') home(); else if (e.type === 'confirm' && $('panel').contains(document.activeElement)) document.activeElement.click();
    } else if (screen === 'pause') {
      if (e.type === 'nav') Hub.move($('pause'), e.dir || e.dy); else if (e.type === 'confirm' && $('pause').contains(document.activeElement)) document.activeElement.click(); else if (e.type === 'confirm' || e.type === 'menu') resume(); else if (e.type === 'back') home();
    } else if (screen === 'ready') { if (e.type === 'back' || e.type === 'menu') home();
    } else if (screen === 'result' && performance.now() - over > 1000) { // 避免遊戲剛結束時誤按
      if (e.type === 'nav') Hub.move($('result'), e.dir || e.dy); else if (e.type === 'confirm') { if ($('result').contains(document.activeElement)) document.activeElement.click(); else start(id, true); } else if (e.type === 'back') home();
    }
  }
  const ARROW = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  addEventListener('keydown', (e) => {
    if ($('how').open || $('logdlg').open || window.Geo?.on || e.ctrlKey || e.altKey || e.metaKey) return;
    S.unlock();
    if (e.code in ARROW || e.code === 'Space') e.preventDefault();
    if (e.repeat) return; keys.add(e.code); if (e.code === 'KeyL') return onEvent({ type: 'mark' });
    if (e.code === 'Escape') return onEvent({ type: screen === 'play' ? 'menu' : 'back' });
    if (screen === 'play') {
      if (game.buttons) return onEvent({ type: 'key', code: e.code, down: true });
      const arm = { KeyQ: ['L', 1], KeyA: ['L', 0], KeyZ: ['L', -1], KeyE: ['R', 1], KeyD: ['R', 0], KeyC: ['R', -1] }[e.code]; if (arm && id === 'pose') { armKeys[arm[0]] = arm[1]; return; }
      if (e.code === 'KeyH' && Games[id].tower) onEvent({ type: 'heal' });
      if (e.code === 'KeyR') onEvent({ type: 'reload' }); if (e.code === 'KeyW' && !Games[id].walk) onEvent({ type: 'jump' });
      if (e.code === 'KeyC') onEvent({ type: 'recenter' });
      if (ARROW[e.code]) onEvent({ type: 'swing', dir: ARROW[e.code], power: (id === 'tennis' || Games[id].walk) && input.guard ? .9 : .5 }); // 網球、獵妖行按住 Shift＝大力
      const dg = /^(?:Digit|Numpad)([1-6])$/.exec(e.code); if (dg && id === 'mage') return onEvent({ type: 'digit', n: +dg[1] }); const n = { Digit1: -1, Digit2: 0, Digit3: 1, Numpad1: -1, Numpad2: 0, Numpad3: 1 }[e.code];
      if (n !== undefined) onEvent({ type: 'hit', lane: n, power: .5 });
      if (e.code === 'Space') { spaceAt = performance.now(); keyCrank += .12; onEvent({ type: 'attack' }); }
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') onEvent({ type: 'nav', dir: e.code === 'ArrowLeft' ? -1 : 1 });
    else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') onEvent({ type: 'nav', dy: e.code === 'ArrowUp' ? -1 : 1 });
    else if (e.code === 'Enter' && document.activeElement.tagName !== 'BUTTON') onEvent({ type: 'confirm' });
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space' && screen === 'play' && spaceAt) { onEvent({ type: 'throw', power: Math.min(1, (performance.now() - spaceAt) / 900) }); spaceAt = 0; } });
  addEventListener('mousemove', (e) => { const r = $('cv').getBoundingClientRect(); mouse.x = ((e.clientX - r.left) / r.width * 1280 - 640) / 560; mouse.y = (330 - (e.clientY - r.top) / r.height * 720) / 270; });
  addEventListener('mousedown', (e) => { if (screen === 'play' && e.button === 0) { mouse.down = true; stringPad = null; onEvent({ type: 'trigger' }); } });
  addEventListener('contextmenu', (e) => { if (screen === 'play') { e.preventDefault(); onEvent({ type: 'reload' }); } });
  addEventListener('mouseup', () => { mouse.down = false; if (screen === 'play') onEvent({ type: 'release' }); });
  addEventListener('blur', () => { keys.clear(); spaceAt = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && game) pause('暫停'); });

  // ── 流程 ──
  function nextRow(d) { // 上下移動：找隔壁列最近的攤位
    const r = [...$('stalls').children].map((b) => b.getBoundingClientRect()), a = r[sel], mid = (q) => q.left + q.width / 2; let best = sel;
    r.forEach((q, i) => { if ((q.top - a.top) * d > 4 && (best === sel || Math.abs(mid(q) - mid(a)) < Math.abs(mid(r[best]) - mid(a)))) best = i; }); return best;
  }
  function openPanel(t) { S.unlock(); show('panel'); Hub.open(t); }
  function choose(i) { sel = (i + ids.length) % ids.length; [...$('stalls').children].forEach((el, n) => el.classList.toggle('sel', n === sel)); drawSpot(); S.tick(); }
  // 選到的攤位：大字說明
  function drawSpot() { const g = Games[ids[sel]], hi = store.get(ids[sel]); $('sicon').textContent = g.icon; $('sname').textContent = g.name; $('stag').textContent = `${g.move}　${hi ? `最高 ${hi} 分` : '還沒玩過'}`; $('show').textContent = using() ? how(g) : '鍵盤：' + g.keys; if (!still.matches) $('spot').animate([{ opacity: .3, transform: 'translateY(.5cqw)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' }); }
  function begin(sec = 3) { count = sec; $('rname').textContent = `${Games[id].icon} ${Games[id].name}`; $('rhow').textContent = using() ? how(Games[id]) : '鍵盤：' + Games[id].keys; $('count').textContent = Math.ceil(sec); beat(); S.tick(); document.activeElement.blur(); show('ready'); }
  // 離開一款遊戲：地形、材質這些大塊的顯存還給系統；馬上要再玩同一種就留著
  function leave(next) { if (game && game.free) game.free(); if (!next && window.Wild3) Wild3.Keep.clear(); }
  // quick：同一攤再玩一次，倒數縮短；綁腿和踩踏的要先站穩坐好，照樣數 3 拍
  function start(k, quick) { if (!Gfx.ready) { if (Gfx.failed) noGfx(); else { msg('3D 場景載入中，好了就開始…'); Gfx.next = k; } return; } leave(Games[k].land); id = k; sel = ids.indexOf(k); game = Games[id].make(Hub.context()); game.buttons = !!Games[id].buttons; pads.forEach((p) => { p.steps = 0; if (p.leg) p.leg.mode = Games[id].pedal ? 'pedal' : 'stand'; }); game.rumble = (f, a, ms) => active && active.rumble(f, a, ms); game.haptic = (s, k) => active && active.haptic(s, k); game.hapticAll = (s, k) => list().forEach((p) => p.haptic(s, k)); game.hum = (...a) => active && active.hum(...a); game.rumbleAll = (f, a, ms) => list().forEach((p) => p.rumble(f, a, ms)); game.rumbleString = (f, a, ms) => stringPad && stringPad.rumble(f, a, ms); game.dual = list().length > 1; game.recenter = recenter; Log.add('game', { id, dual: game.dual }); game.advice = using() ? how(Games[id]) : '鍵盤：' + Games[id].keys; if (game.picks) play(); else begin(quick && !legPad() && !Games[id].pedal ? 1.5 : 3); }
  function play() { recenter(); input.takeCrank(); keys.clear(); spaceAt = 0; document.activeElement.blur(); show('play'); } // 自己有選場景畫面的（picks）不用先倒數
  const beat = () => { if (!still.matches) $('count').animate([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: .6 }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' }); };
  function resume() { if (game) begin(); }
  function pause(why) { if (screen !== 'play' && screen !== 'ready') return; $('pwhy').textContent = why; show('pause'); }
  function home() { if (game && game.floors) return finish(true); // 中途離開百鬼塔，已經拿到的照給
    leave(); game = null; Hub.bar(); show('lobby'); choose(sel); drawPads(); }
  // 分數從 0 跳上去
  function tally(s) { const t0 = performance.now(), step = () => { const k = still.matches ? 1 : Math.min(1, (performance.now() - t0) / 700); $('score').textContent = `${Math.round(s * (1 - (1 - k) ** 3))} 分`; if (k < 1 && over === at) requestAnimationFrame(step); }, at = over; step(); }
  function finish(quit) { // quit：從選單或按鈕中途離開百鬼塔
    const old = store.get(id), s = game.score; over = performance.now(); Log.add('end', { id, score: s, ...game.used }); if (s > old) store.set(id, s);
    $('oname').textContent = `${Games[id].icon} ${Games[id].name}`; tally(s); $('best').textContent = s > old ? '🎉 新紀錄！' : `最高紀錄 ${old} 分`; if (game.note) $('best').textContent += '　' + game.note;
    S.end(); if (active) active.rumble(200, .7, 300);
    const run = { id, score: s, par: Games[id].par, kills: game.kills || 0, steps: Math.max(0, ...used().map((p) => p.steps || 0)) }; if (Games[id].tower) Object.assign(run, { floors: game.floors, top: game.top, chests: game.chests, bosses: game.bosses, end: game.hp <= 0 ? 'dead' : quit ? 'quit' : game.banked ? 'bank' : 'time', foe: game.hp <= 0 ? { f: game.f, k: game.e.hp / game.e.max } : null });
    $('near').textContent = Progress.nearMiss(run, old);
    leave(true); game = null; document.activeElement.blur(); Hub.result(run); show('result'); buildStalls();
  }
  function buildStalls() {
    $('stalls').replaceChildren(...ids.map((k, n) => {
      const g = Games[k], b = document.createElement('button'); b.className = 'stall' + (n === sel ? ' sel' : '');
      b.innerHTML = `<i>${g.icon}</i><b>${g.name}</b><em>${store.get(k) ? store.get(k) + ' 分' : '　'}</em>`;
      b.onclick = () => { S.unlock(); start(k); }; b.onmouseenter = () => { if (sel !== n) choose(n); }; return b;
    })); drawSpot();
  }
  document.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => openPanel(b.dataset.open); }); document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { S.tick(); Hub.open(b.dataset.tab); }; });
  $('recal').onclick = $('scal').onclick = () => { S.unlock(); calAll(); };
  document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { S.tick(); cfg.mode = b.dataset.mode; for (const p of pads.values()) p.hand = null; saveCfg(); assign(); }; });
  document.querySelectorAll('[data-grip]').forEach((b) => { b.onclick = () => { S.tick(); cfg.grip = b.dataset.grip; saveCfg(); applyPads(); }; });
  $('swap').onclick = () => { S.tick(); swapHands(); }; $('sconn').onclick = connect; $('sskip').onclick = leaveSetup;
  document.querySelectorAll('[data-log]').forEach((b) => { b.onclick = () => { if (screen === 'play') pause('暫停'); $('lognote').value = ''; $('logdone').textContent = ''; $('logdlg').showModal(); }; });
  $('logsave').onclick = () => { const cals = kit.profiles.data.cals; $('logdone').textContent = '已存到「下載」資料夾：' + Log.save($('lognote').value, { cfg, cals }); };
  $('cskip').onclick = () => calEnd(null); $('credo').onclick = () => { document.activeElement.blur(); const p = calPad; cal.cancel(); calStart(p); };
  $('connect').onclick = openSetup; $('help').onclick = () => $('how').showModal(); $('mute').onclick = () => { $('mute').textContent = '聲音：' + (S.toggle() ? '關' : '開'); };
  // ── 配樂 ──
  const TUNES = { on: ['開', 1], low: ['小聲', .45], off: ['關', 0] }; let tune = 'on'; try { tune = localStorage.getItem('yeshi.music') || 'on'; } catch { /* 無痕模式 */ } if (!TUNES[tune]) tune = 'on'; const drawTune = () => { $('music').textContent = '配樂：' + TUNES[tune][0]; S.music(TUNES[tune][1]); };
  $('music').onclick = () => { const k = Object.keys(TUNES); tune = k[(k.indexOf(tune) + 1) % k.length]; try { localStorage.setItem('yeshi.music', tune); } catch { /* 無痕模式 */ } S.unlock(); drawTune(); }; drawTune();
  try { Ghost.on = localStorage.getItem('yeshi.ghost') !== 'off'; } catch { /* 無痕模式 */ } const drawGhost = () => { $('ghost').textContent = '幽靈：' + (Ghost.on ? '開' : '關'); };
  $('ghost').onclick = () => { Ghost.on = !Ghost.on; try { localStorage.setItem('yeshi.ghost', Ghost.on ? 'on' : 'off'); } catch { /* 無痕模式 */ } drawGhost(); S.tick(); }; drawGhost();
  // 熱度：連擊、最後十秒、頭目、大絕；遊戲可以用 heat 自己加
  const heatOf = (g) => Math.min(.6, (g.combo || 0) * .05) + (g.time < 10 ? .35 : 0) + (g.boss ? .4 : 0) + (g.ult > 0 ? .4 : 0) + (g.heat || 0) + .15;
  function tuneTick(dt) { if (tune === 'off' || screen === 'cal' || screen === 'lab') return Music.stop(); const inGame = game && (screen === 'play' || screen === 'ready' || screen === 'pause'); Music.play(inGame ? id : 'lobby'); Music.tick(dt, screen === 'play' ? heatOf(game) : inGame ? 0 : .3); }
  $('go').onclick = () => { S.unlock(); start(ids[sel]); }; $('more').onclick = () => { S.tick(); const open = $('lset').hidden; $('lset').hidden = !open; $('more').setAttribute('aria-expanded', open); };
  $('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  $('resume').onclick = resume; $('again').onclick = () => start(id, true); $('quit').onmousedown = (e) => e.stopPropagation(); document.querySelectorAll('.home').forEach((b) => { b.onclick = home; });

  // ── 動作實驗室、身分 ──
  let lab = null;
  function openLab() { S.unlock(); show('lab'); lab = new MotionKit.Lab($('lab'), kit, { onExit: closeLab }); }
  // 手感設定：大廳和暫停時都能開，調完回到原本的畫面
  function openFeel(back) { S.unlock(); show('lab'); lab = new MotionKit.Tuner($('lab'), kit, { onExit: () => { lab.destroy(); lab = null; if (back === 'pause' && game) show('pause'); else { assign(); home(); } } }); }
  $('feel').onclick = () => openFeel('lobby'); $('pfeel').onclick = () => openFeel('pause');
  function closeLab() { // 在實驗室改過部位的話，遊戲跟著用
    lab.destroy(); lab = null; const own = [...pads.values()].filter((p) => p.player === 1 && p.hand), m = ['L', 'R', 'G', 'H'].filter((h) => own.some((p) => p.hand === h)).join(''); for (const p of pads.values()) if (!own.includes(p)) p.hand = null;
    if (document.querySelector(`[data-mode="${m}"]`)) cfg.mode = m; remember(); saveCfg(); assign(); home(); }
  function drawWho() {
    const P = kit.profiles, el = (t, o, ...k) => { const e = Object.assign(document.createElement(t), o); e.append(...k); return e; }, b = (label, onclick, disabled) => el('button', { type: 'button', textContent: label, onclick, disabled: !!disabled }); $('who').textContent = '👤 ' + P.current.name;
    $('wholist').replaceChildren(...P.list.map((p) => el('div', { className: 'row', style: 'justify-content:flex-start;gap:10px;margin:8px 0' }, el('input', { value: p.name, maxLength: 20, ariaLabel: '名字', onchange: (e) => { P.rename(p.id, e.target.value); drawWho(); } }), b(p.current ? '使用中' : '換成這個', () => P.use(p.id), p.current), b('匯出', () => { const a = el('a', { href: URL.createObjectURL(new Blob([P.export(p.id)], { type: 'application/json' })), download: `yeshi-${p.name}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }), b(delAsk === p.id ? '確定刪除？' : '刪除', () => { if (delAsk !== p.id) delAsk = p.id; else { P.remove(p.id); Ghost.drop(p.id); delAsk = null; } drawWho(); }, P.list.length < 2))));
  }
  let delAsk = null; $('who').onclick = () => { delAsk = null; drawWho(); $('whonote').textContent = ''; $('whodlg').showModal(); }; $('whonew').onclick = () => { const P = kit.profiles; P.use(P.create('玩家 ' + (P.list.length + 1))); };
  $('whofile').onchange = async (e) => { try { kit.profiles.use(kit.profiles.import(await e.target.files[0].text())); $('whonote').textContent = '已匯入'; } catch (x) { $('whonote').textContent = '匯入失敗：' + x.message; } e.target.value = ''; }; $('whoimport').onclick = () => $('whofile').click();
  kit.on('profile', () => { drawWho(); loadCfg(); Hub.reload(); if (screen === 'lab') return; for (const p of pads.values()) p.hand = null; assign(); }); $('openlab').onclick = openLab; drawWho();

  let last = performance.now(), nextBackdrop = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000), raw = now - last, t0 = performance.now(); last = now; sense();
    if (screen === 'play' || screen === 'ready' || screen === 'pause') for (const p of list()) if (p.menuAt && performance.now() - p.menuAt > 900) { p.menuAt = 0; home(); break; }
    if (screen === 'cal') calTick(dt);
    if (screen === 'ready') { const n = Math.ceil(count); count -= dt; if (count <= 0) { S.go(); play(); } else if (Math.ceil(count) !== n) { $('count').textContent = Math.ceil(count); beat(); S.tick(); } }
    if (screen === 'play') { for (let left = dt; left > 1e-5 && game.time > 0;) { const s = Math.min(left, 1 / 40); game.tick(s, input); left -= s; } if (game.time <= 0) finish(); else drag(); } // 掉格時拆成小步算，東西才不會穿過去
    tuneTick(raw / 1000); Gfx.used = false; Gfx.at = now; if (Gfx.ready) { if (Gfx.next) { const k = Gfx.next; Gfx.next = null; msg(''); start(k); }
      // 只降低背景重繪頻率，手把與介面仍逐幀更新。
      if (game) { nextBackdrop = 0; game.render(c); }
      else if (now >= nextBackdrop || quality === 'rich' && now - stir < 6000) { // 華麗：有人在操作時背景也逐幀重畫；放著沒人碰就降到每秒 30 張，省電也不燙
        nextBackdrop = now - stir < 6000 && quality === 'rich' ? now : Math.max(now, nextBackdrop + 1000 / 30);
        if (nextBackdrop === now) nextBackdrop += 1000 / 30;
        drawBackdrop(c, now / 1000);
      } else { Gfx.used = true; Gfx.tune(true); } // 沒重畫的那格也要記時間，自動調整才看得出螢幕更新率
     } else { c.fillStyle = '#0d0820'; c.fillRect(0, 0, 1280, 720); if (game && Gfx.failed && screen === 'play') { pause('3D 畫面中斷'); noGfx(); } }
    if ($('gl').hidden === Gfx.used) $('gl').hidden = !Gfx.used;
    Perf.frame(raw, performance.now() - t0, screen === 'play' ? used() : null, id); requestAnimationFrame(frame);
  }
  // ── 3D 畫質 ──
  const QUALITY = { rich: '華麗', fast: '流暢', auto: '自動', rt: '最高（光追）' };
  let quality = 'rich'; try { quality = localStorage.getItem('yeshi.gfx') || 'rich'; } catch { /* 無痕模式 */ } if (!QUALITY[quality]) quality = 'auto';
  const drawQ = () => { $('gfx').textContent = '畫質：' + (Gfx.failed ? '無法使用' : QUALITY[quality]); $('gfx').title = Gfx.failed || `${Gfx.gpuName || ''}　光追 ${Gfx.rt ? '開' : '關'}`; };
  function startGfx() { if (Gfx.ready || Gfx.starting) return; Gfx.starting = true; Gfx.init($('gl')).then((ok) => Log.add('gfx', ok ? { gpu: Gfx.gpuName, init: Gfx.initMs, load: Gfx.loadMs } : { failed: Gfx.failed })).catch((e) => { Gfx.failed = e.message; Log.add('gfx', { failed: e.message }); }).finally(() => { Gfx.starting = false; drawQ(); if (Gfx.failed) noGfx(); setTimeout(S.warm, 400); }); }
  function noGfx() { msg(`3D 畫面開不起來：${Gfx.failed}。請用新版 Chrome 或 Edge，並開啟「使用圖形加速」，再重新整理。`); }
  $('gfx').onclick = () => { const k = Object.keys(QUALITY); quality = k[(k.indexOf(quality) + 1) % k.length]; try { localStorage.setItem('yeshi.gfx', quality); } catch { /* 無痕模式 */ } Gfx.setMode(quality); startGfx(); drawQ(); S.tick(); };
  // 畫面被瀏覽器或螢幕鎖在每秒 30 張時說一聲，免得以為是遊戲慢
  let power = null, told = ''; navigator.getBattery?.().then((b) => { power = b; });
  function tellCap() { const now = $('msg').textContent; if (Gfx.held && !now) msg(told = power && !power.charging && power.level <= .2 ? '電量剩不到兩成，Chrome 會自動省電，把畫面鎖在每秒 30 張。接上電源就恢復。' : '瀏覽器或螢幕把畫面鎖在每秒 30 張，動作會比較不順。'); else if (!Gfx.held && told && now === told) msg(told = ''); }
  Gfx.setMode(quality); startGfx(); drawQ(); setInterval(() => { tellCap(); if (Gfx.used) Log.add('perf', { gpu: Gfx.stats.gpu, fps: Gfx.stats.fps, scale: Gfx.scale, rt: Gfx.rt, h: Gfx.h }); }, 5000);
  Hub.store(); buildStalls(); drawPads(); if (fresh) { show('setup'); drawSetup(); } else show('lobby'); requestAnimationFrame(frame);
  window.__party = { get cal() { return cal; }, get game() { return game; }, get screen() { return screen; }, get used() { return used(); }, cfg, input, pads, start };
})();
