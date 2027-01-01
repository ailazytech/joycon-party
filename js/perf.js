// 手感儀表：畫面流暢度、手把資料有多新。按 ` 鍵開關；玩的時候每 5 秒寫一筆進操作紀錄，匯出後可以對照
(function (root) {
  'use strict';
  const el = Object.assign(document.createElement('pre'), { id: 'perf', hidden: true }); el.style.cssText = 'position:fixed;left:8px;bottom:8px;margin:0;z-index:99;padding:8px 12px;background:#000b;color:#9f9;font:13px/1.5 Consolas,monospace;pointer-events:none;border-radius:8px'; document.body.append(el);
  let gap = [], cpu = [], age = [], at = 0, drawn = 0; const pick = (a, k) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * k))] : 0), f1 = (v) => +v.toFixed(1), last = {};
  function sum() { return { fps: f1(1000 / (gap.reduce((a, b) => a + b, 0) / (gap.length || 1) || 16.7)), slow: f1(pick(gap, .99)), cpu: f1(pick(cpu, .5)), cpu99: f1(pick(cpu, .99)), gpu: f1(root.Gfx && Gfx.stats.gpu || 0), age: f1(pick(age, .5)), age95: f1(pick(age, .95)), scale: root.Gfx ? f1(Gfx.scale * 100) : 0, rt: !!(root.Gfx && Gfx.rt) }; }
  root.Perf = { last, frame(raw, ms, pads, id) {
    if (!pads) { if (!el.hidden) pads = []; else { gap = []; cpu = []; age = []; at = 0; return; } }
    const now = performance.now(); if (raw < 1000) gap.push(raw); cpu.push(ms); for (const p of pads) if (p.track && p.track.off !== null) age.push(p.track.age); if (gap.length > 600) { gap.splice(0, 300); cpu.splice(0, 300); age.splice(0, Math.max(0, age.length - 600)); }
    if (!at) at = now; if (now - at > 5000 && id && pads.length) { at = now; Object.assign(last, sum(), { id, link: pads.map((p) => p.link) }); Log.add('perf', last); }
    if (!el.hidden && now - drawn > 300) { drawn = now; const s = sum(); el.textContent = `畫面 ${s.fps} fps　最慢 1% ${s.slow} ms\n程式 ${s.cpu} ms（最慢 1% ${s.cpu99}）　顯示卡 ${s.gpu} ms\n解析度 ${s.scale}%　光追 ${s.rt ? '開' : '關'}\n手把資料 ${s.age} ms 前（95% ${s.age95}）` + pads.map((p) => `\n${p.name}　每秒 ${Math.round(p.link.rate)} 份　掉包 ${(p.link.loss * 100).toFixed(1)}%　提前 ${p.set ? p.set.predict : 0} ms`).join(''); }
  } };
  addEventListener('keydown', (e) => { if (e.code === 'Backquote' && !e.repeat && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) el.hidden = !el.hidden; });
})(window);
