// 操作紀錄：動作事件＋感測器原始資料（每支手把留最近約 10 分鐘），按「存紀錄」才寫成檔案，不會上傳
(function (root) {
  'use strict';
  const REC = 60, CAP = 40000, MAX = 30000; // 每筆＝4 位元組時間（0.1 毫秒）＋48 位元組報告＋4 位元組取樣間隔（秒）＋4 位元組掉包數
  const now = () => Math.round(performance.now() * 10) / 10;
  const round = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);
  const events = [], raws = []; // raws[n]：第 n 支手把
  function add(type, data = {}) { events.push([now(), type, round(data)]); if (events.length > MAX) events.splice(0, 5000); }
  function raw(n, view, dt, lost) {
    const r = raws[n] ||= { buf: new Uint8Array(REC * CAP), count: 0, last: 0 }, o = (r.count++ % CAP) * REC, t = now();
    if (r.last && t - r.last > 150) add('gap', { n, ms: t - r.last }); r.last = t;
    const v = r.view ||= new DataView(r.buf.buffer); v.setUint32(o, t * 10, true); v.setFloat32(o + 52, dt, true); v.setUint32(o + 56, lost, true); r.buf.set(new Uint8Array(view.buffer, view.byteOffset, 48), o + 4);
  }
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  function dump(note, extra) {
    return { v: 2, saved: new Date().toString(), at: now(), note, ua: navigator.userAgent, ...extra, events,
      raws: raws.map((r) => { // 依時間順序排好
        const n = Math.min(r.count, CAP), cut = r.count > CAP ? (r.count % CAP) * REC : 0, u = new Uint8Array(n * REC);
        u.set(r.buf.subarray(cut, n * REC)); if (cut) u.set(r.buf.subarray(0, cut), n * REC - cut); return { total: r.count, data: b64(u) };
      }) };
  }
  function save(note, extra) {
    const d = new Date(), p = (n) => String(n).padStart(2, '0'), name = `yeshi-log-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.json`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(dump(note, extra))], { type: 'application/json' })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000); return name;
  }
  addEventListener('error', (e) => add('error', { msg: e.message, at: `${(e.filename || '').split('/').pop()}:${e.lineno}` }));
  addEventListener('unhandledrejection', (e) => add('error', { msg: String(e.reason && e.reason.message || e.reason) }));
  root.Log = { add, raw, save };
})(window);
