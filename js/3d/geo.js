// 真實地點：照經緯度抓那裡的高程、水、街道、房子、樹林，轉成 land.js 看得懂的場景。
// 高程和衛星影像：Mapterhorn；街道和房子：OpenStreetMap（OpenFreeMap 的圖磚）；地名：Photon。
// 只送出圖磚編號和你打的地名；抓過的圖磚留在這台電腦（上限 80 MB），同一個地方下次不用再抓。
// 座標：以路線起點為原點，+z 是路線的方向、+x 是右手邊，單位公尺。
(function (root) {
  'use strict';
  const T = root.Terrain, { NX, NZ, NF, sm, clamp, lerp } = T, { PI, sin, cos, abs, min, max, hypot, atan2, floor, ceil, round, exp } = Math, D2R = PI / 180, GIRTH = 40075016.686, TILE = 512, LIMIT = 80e6;
  const CREDIT = '© Mapterhorn　© OpenStreetMap 貢獻者　© OpenMapTiles　OpenFreeMap', HOST = 'https://tiles.mapterhorn.com', STREET = 'https://tiles.openfreemap.org/planet', FIND = 'https://photon.komoot.io/api/', NAMES = 'https://geocoding-api.open-meteo.com/v1/search';
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), rest = () => new Promise((r) => setTimeout(r));

  // ── 下載：先找這台電腦存過的；一次最多四個。內容和大小分兩張表，清理時不用把整包讀進記憶體 ──
  const disk = new Promise((ok) => { const q = indexedDB.open('yeshi.geo', 1); q.onupgradeneeded = () => { q.result.createObjectStore('tiles'); q.result.createObjectStore('size'); }; q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); });
  const ask = async (mode, f) => { const d = await disk; return d && new Promise((ok) => { const t = d.transaction(['tiles', 'size'], mode), q = f(t.objectStore('tiles'), t.objectStore('size')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ok(null); }); };
  let busy = 0, count = [0, 0], tell = () => {}; const line = [];
  // keep：多久以後要重抓；過期又連不上就先用舊的
  async function get(url, { type = 'arrayBuffer', keep = Infinity, key = url.slice(8) } = {}) {
    const old = await ask('readonly', (t) => t.get(key)); if (old && Date.now() - old.at < keep) return old.data; count[1]++; while (busy >= 4) await new Promise((r) => line.push(r)); busy++;
    try {
      const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) }); if (!r.ok && r.status !== 404) throw new Error(`地圖伺服器沒有回應（${r.status}）`); let data = r.status === 200 ? await r[type]() : null; if (type === 'arrayBuffer' && data && data.byteLength < 64) data = null; // 沒有這一片
      ask('readwrite', (t, n) => { t.put({ at: Date.now(), data }, key); n.put([Date.now(), data ? data.byteLength || 4000 : 0], key); }); return data;
    } catch (e) { if (old) return old.data; throw /^地圖/.test(e.message) ? e : new Error('連不上地圖伺服器，請確認網路後再試一次'); } finally { busy--; count[0]++; tell(); line.shift()?.(); }
  }
  // 存太多就從最舊的開始刪
  async function tidy() { const k = await ask('readonly', (t, n) => n.getAllKeys()), v = await ask('readonly', (t, n) => n.getAll()); if (!k || !v) return; let sum = v.reduce((a, b) => a + b[1], 0); if (sum <= LIMIT) return; const l = k.map((q, i) => [q, ...v[i]]).sort((a, b) => a[1] - b[1]), gone = []; for (const [q, , n] of l) { if (sum < LIMIT * .7) break; gone.push(q); sum -= n; } ask('readwrite', (t, n) => { for (const q of gone) { t.delete(q); n.delete(q); } }); }

  // ── 平面座標（公尺）↔ 麥卡托（0～1）。head 是路線朝哪（正北順時針）──
  const frame = (lat, lon, head) => { const c = cos(head), s = sin(head), k = 1 / (GIRTH * cos(lat * D2R)), u0 = (lon + 180) / 360, v0 = (1 - Math.asinh(Math.tan(lat * D2R)) / PI) / 2; return { lat, lon, head, to: (x, z) => [u0 + (x * c + z * s) * k, v0 - (z * c - x * s) * k], from: (u, v) => { const e = (u - u0) / k, n = (v0 - v) / k; return [e * c - n * s, e * s + n * c]; } }; };
  const place = (u, v) => [Math.atan(Math.sinh(PI * (1 - 2 * v))) / D2R, u * 360 - 180];
  const bound = (F, x0, z0, x1, z1) => { const p = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map((q) => F.to(...q)); return [min(...p.map((q) => q[0])), min(...p.map((q) => q[1])), max(...p.map((q) => q[0])), max(...p.map((q) => q[1]))]; };

  // ── 圖磚 → 數字 ──
  const view = new OffscreenCanvas(TILE, TILE).getContext('2d', { willReadFrequently: true });
  async function pixels(buf) { const b = await createImageBitmap(new Blob([buf]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); view.drawImage(b, 0, 0); b.close(); return view.getImageData(0, 0, TILE, TILE).data; }
  // 高程一片：這個倍率沒有，就拿上一級放大
  async function dem(z, x, y) {
    const b = await get(`${HOST}/${z}/${x}/${y}.webp`), o = new Float32Array(TILE * TILE); if (b) { const p = await pixels(b); for (let i = 0; i < o.length; i++) o[i] = p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768; return o; }
    if (z < 9) return null; const up = await dem(z - 1, x >> 1, y >> 1); if (!up) return null; const h = TILE / 2; for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const a = clamp((x & 1) * h + i / 2 - .25, 0, TILE - 1.001), c = clamp((y & 1) * h + j / 2 - .25, 0, TILE - 1.001), m = floor(a), n = floor(c), f = a - m, g = c - n, q = n * TILE + m; o[j * TILE + i] = (up[q] * (1 - f) + up[q + 1] * f) * (1 - g) + (up[q + TILE] * (1 - f) + up[q + TILE + 1] * f) * g; } return o;
  }
  // 一塊範圍的圖磚拼成一大張。at(u, v) 換成這張的格子座標
  async function sheet(kind, z, box) {
    const n = 2 ** z, i0 = floor(box[0] * n), i1 = floor(box[2] * n), j0 = max(0, floor(box[1] * n)), j1 = min(n - 1, floor(box[3] * n)), w = (i1 - i0 + 1) * TILE, h = (j1 - j0 + 1) * TILE, C = kind === 'dem' ? 1 : 4, d = C === 1 ? new Float32Array(w * h) : new Uint8Array(w * h * 4); let hit = 0; const jobs = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) jobs.push((async () => { const X = (i % n + n) % n, b = C === 1 ? await dem(z, X, j) : await get(`${HOST}/imagery/${z}/${X}/${j}.webp`), p = b && (C === 1 ? b : await pixels(b)); if (!p) return; hit++; for (let r = 0; r < TILE; r++) d.set(p.subarray(r * TILE * C, (r + 1) * TILE * C), (((j - j0) * TILE + r) * w + (i - i0) * TILE) * C); })());
    await Promise.all(jobs); return { w, h, d, hit, at: (u, v) => [(u * n - i0) * TILE - .5, (v * n - j0) * TILE - .5] };
  }
  const flat = (m, u, v) => { const [a, b] = m.at(u, v), x = clamp(a, 0, m.w - 1.001), y = clamp(b, 0, m.h - 1.001), i = floor(x), j = floor(y), f = x - i, g = y - j, o = j * m.w + i, d = m.d; return (d[o] * (1 - f) + d[o + 1] * f) * (1 - g) + (d[o + m.w] * (1 - f) + d[o + m.w + 1] * f) * g; };
  // 鋪到我們的格子上（雙三次內插才不會看到一格一格）：(x0, z0) 起、每格 q 公尺、w×h 格
  function lay(m, F, x0, z0, q, w, h) {
    const o = new Float32Array(w * h), p = m.at(...F.to(x0, z0)), a = m.at(...F.to(x0 + q, z0)), b = m.at(...F.to(x0, z0 + q)), W = m.w, d = m.d, ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1]; let k = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = clamp(p[0] + i * ax + j * bx, 1, W - 2.001), v = clamp(p[1] + i * ay + j * by, 1, m.h - 2.001), m0 = floor(u), n0 = floor(v), f = u - m0, g = v - n0, f2 = f * f, f3 = f2 * f, g2 = g * g, g3 = g2 * g, X0 = -.5 * f + f2 - .5 * f3, X1 = 1 - 2.5 * f2 + 1.5 * f3, X2 = .5 * f + 2 * f2 - 1.5 * f3, X3 = .5 * (f3 - f2), r = n0 * W + m0;
      o[k++] = (d[r - W - 1] * X0 + d[r - W] * X1 + d[r - W + 1] * X2 + d[r - W + 2] * X3) * (-.5 * g + g2 - .5 * g3) + (d[r - 1] * X0 + d[r] * X1 + d[r + 1] * X2 + d[r + 2] * X3) * (1 - 2.5 * g2 + 1.5 * g3) + (d[r + W - 1] * X0 + d[r + W] * X1 + d[r + W + 1] * X2 + d[r + W + 2] * X3) * (.5 * g + 2 * g2 - 1.5 * g3) + (d[r + 2 * W - 1] * X0 + d[r + 2 * W] * X1 + d[r + 2 * W + 1] * X2 + d[r + 2 * W + 2] * X3) * (.5 * (g3 - g2));
    } return o;
  }

  // ── 街道圖磚（MVT）：只解需要的圖層 ──
  const WANT = new Set(['water', 'waterway', 'landcover', 'landuse', 'transportation', 'building', 'mountain_peak']);
  function decode(buf) {
    const b = new Uint8Array(buf), dv = new DataView(buf), td = new TextDecoder(), out = {}; let p = 0; const vi = () => { let r = 0, s = 1, c; do { c = b[p++]; r += (c & 127) * s; s *= 128; } while (c & 128); return r; }, zz = (v) => (v % 2 ? -(v + 1) / 2 : v / 2), str = (e) => td.decode(b.subarray(p, e));
    const each = (end, f) => { while (p < end) { const k = vi(), n = floor(k / 8), w = k & 7; if (w === 2) { const e = vi() + p; f(n, e); p = e; } else if (w === 0) f(n, vi()); else { f(n, p); p += w === 5 ? 4 : 8; } } };
    each(b.length, (n, end) => {
      if (n !== 3) return; let name = '', ext = 4096; const keys = [], vals = [], raw = []; each(end, (k, e) => { if (k === 1) name = str(e); else if (k === 3) keys.push(str(e)); else if (k === 5) ext = e; else if (k === 2) raw.push([p, e]); else if (k === 4) { let v; each(e, (t, x) => { v = t === 1 ? str(x) : t === 2 ? dv.getFloat32(x, true) : t === 3 ? dv.getFloat64(x, true) : t === 6 ? zz(x) : t === 7 ? !!x : x; }); vals.push(v); } });
      if (WANT.has(name)) out[name] = raw.map(([a, z]) => { p = a; const F = { type: 0, tags: {}, g: [] }; each(z, (k, e) => { if (k === 3) F.type = e; else if (k === 2) while (p < e) { const i = vi(), v = vi(); F.tags[keys[i]] = vals[v]; } else if (k === 4) { let x = 0, y = 0, cur; while (p < e) { const c = vi(), id = c & 7, m = c >> 3; if (id === 7) continue; for (let i = 0; i < m; i++) { x += zz(vi()); y += zz(vi()); if (id === 1) F.g.push(cur = []); cur.push(x / ext, y / ext); } } } }); return F; });
    }); return out;
  }
  async function streets(box, z = 14) { const url = (await get(STREET, { type: 'json', keep: 6048e5 }))?.tiles?.[0]; if (!url) throw new Error('街道資料暫時拿不到，請稍後再試'); const n = 2 ** z, l = []; for (let j = floor(box[1] * n); j <= floor(box[3] * n); j++) for (let i = floor(box[0] * n); i <= floor(box[2] * n); i++) l.push(get(url.replace('{z}', z).replace('{x}', i).replace('{y}', j), { key: `osm/${z}/${i}/${j}` }).then((b) => b && { i, j, n, l: decode(b) })); return (await Promise.all(l)).filter(Boolean); }

  // 在一張圖上畫街道圖磚：(x0, z0) 起、每格 q 公尺。回傳的三個色版各是一種東西
  function ink(F, x0, z0, q, w, h, tiles, draw) {
    const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'lighten'; c.lineCap = c.lineJoin = 'round';
    for (const t of tiles) { const px = (a, b) => { const [x, z] = F.from((t.i + a) / t.n, (t.j + b) / t.n); return [(x - x0) / q + .5, (z - z0) / q + .5]; }, o = px(0, 0), a = px(1, 0), b = px(0, 1); c.setTransform(a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], o[0], o[1]); const unit = 1 / hypot(a[0] - o[0], a[1] - o[1]) / q; draw(c, t.l, (m) => m * unit); }
    return c.getImageData(0, 0, w, h).data;
  }
  const trace = (c, f) => { c.beginPath(); for (const r of f.g) { c.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) c.lineTo(r[i], r[i + 1]); if (f.type === 3) c.closePath(); } };
  const WIDE = { motorway: 16, trunk: 12, primary: 10, secondary: 8.5, tertiary: 7, minor: 5, service: 3.6, busway: 6, track: 2.6, path: 1.8, raceway: 9 };

  // ── 找路線：在高程上找一條一路往下、坡度剛好的路。24 個方向、每個起點都試，一列一列往前推；最划算的幾十條再逐條檢查挖填太多的不要 ──
  const LO = .03, HI = .56; // 路最平、最陡到哪
  function seek(h, o) { // h(東, 北)；o：g 理想坡度、q 格距、half 左右幾格、len 最長、least 最短、from 起點、road(東, 北) 在不在路上
    const { q, half } = o, M = half * 2 + 1, S = M + 2, N = floor(o.len / q), J = ceil(o.least / q), V = new Float32Array((N + 1) * S), C = new Float32Array((N + 1) * M), K = new Int8Array((N + 1) * M), wide = .07 + o.g * .5;
    const run = ({ e0, n0, A }) => {
      const c = cos(A), s = sin(A); for (let j = 0; j <= N; j++) for (let i = 0; i < S; i++) { const x = (i - 1 - half) * q, z = j * q; V[j * S + i] = h(e0 + x * c + z * s, n0 - x * s + z * c); } C.fill(1e9); C[half] = 0;
      for (let j = 1; j <= N; j++) for (let i = max(0, half - j); i <= min(M - 1, half + j); i++) {
        const y = V[j * S + i + 1], x = (i - half) * q, z = j * q, side = abs(V[j * S + i + 2] - V[j * S + i]) / (2 * q); let v = 1e9, k = 0;
        for (let d = -1; d <= 1; d++) { const p = i - d; if (p < 0 || p >= M || C[(j - 1) * M + p] >= 1e9) continue; const g = (V[(j - 1) * S + p + 1] - y) / (q * (d ? 1.414 : 1)), r = (g - o.g) / wide, w = C[(j - 1) * M + p] + min(r * r, 8) + (g < 0 ? 4 - g * 50 : o.air ? 0 : max(0, g - HI) * 40) + d * d * .25; if (w < v) { v = w; k = d; } }
        if (v >= 1e9) continue; v += (y <= .6 ? 40 : 0) + max(0, side - .45) * 3; if (o.road) v += o.road(e0 + x * c + z * s, n0 - x * s + z * c) ? 0 : 2.2; C[j * M + i] = v; K[j * M + i] = k;
      }
    };
    const all = []; for (const [e0, n0, bias = 0] of o.from) for (let a = 0; a < 24; a++) { const r = { e0, n0, A: a * PI / 12, t: 1e9 }; run(r); for (let j = J; j <= N; j++) for (let i = 0; i < M; i++) { const t = C[j * M + i] / j + 2.6 * (1 - j / N) + bias; if (t < r.t) Object.assign(r, { t, j, i }); } if (r.t < 1e9) all.push(r); }
    let best = null; for (const r of all.sort((a, b) => a.t - b.t).slice(0, o.air ? 200 : 60)) {
      run(r); let { i } = r; const l = [], c = cos(r.A), s = sin(r.A); for (let j = r.j; j >= 0; j--) { const x = (i - half) * q, z = j * q; l.unshift([r.e0 + x * c + z * s, r.n0 - x * s + z * c, V[j * S + i + 1]]); i -= K[j * M + i]; }
      let k = 1, more = 0; if (o.air) { let b = 1e9; for (let e = J; e <= l.length; e += 3) { let y = -1e9, sum = 0; for (let j = e - 1; j >= 0; j--) { y = max(l[j][2] + 20, y + q * .6); sum += y - l[j][2]; } const t = sum / e / 30 + max(0, y - l[0][2] - 90) / 40 + 1.5 * (1 - e / N); if (t < b) { b = t; k = e; } } more = b; } else for (let y = l[0][2]; k < l.length; k++) { const d = hypot(l[k][0] - l[k - 1][0], l[k][1] - l[k - 1][1]), t = l[k][2]; y = clamp(t, y - HI * d, y - LO * d); if (abs(t - y) > 11) break; }
      const v = o.air ? r.t * .25 + more : r.t + 2.6 * (r.j + 1 - k) / N; if (k > J && (!best || v < best.v)) best = { v, l: l.slice(0, k) };
    } return best && best.l;
  }
  // 沿著一串點走，z 一路變大：回傳 z → x
  const along = (l) => { const p = [l[0]]; for (const q of l) if (q[1] > p.at(-1)[1] + .5) p.push(q); return (z) => { let a = 0, b = p.length - 1; if (z <= p[0][1]) return p[0][0]; if (z >= p[b][1]) return p[b][0]; while (b - a > 1) { const m = a + b >> 1; if (p[m][1] <= z) a = m; else b = m; } return lerp(p[a][0], p[b][0], (z - p[a][1]) / (p[b][1] - p[a][1])); }; };
  const blur = (a, r, n = 3) => { const N = a.length, b = new Float32Array(N); r = max(1, round(r)); for (let k = 0; k < n; k++) { let s = 0; for (let i = -r; i <= r; i++) s += a[clamp(i, 0, N - 1)]; for (let i = 0; i < N; i++) { b[i] = s / (2 * r + 1); s += a[min(N - 1, i + r + 1)] - a[max(0, i - r)]; } a.set(b); } return a; };
  // 每格離「不是這種東西」多遠（公尺）
  const reach = (hit, w, h, q) => { const d = new Float32Array(w * h); for (let i = 0; i < d.length; i++) d[i] = hit(i) ? 1e6 : 0; const D = q * 1.4142; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i; if (!d[o]) continue; let v = d[o]; if (i) v = min(v, d[o - 1] + q); if (j) { v = min(v, d[o - w] + q); if (i) v = min(v, d[o - w - 1] + D); if (i < w - 1) v = min(v, d[o - w + 1] + D); } d[o] = v; } for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const o = j * w + i; if (!d[o]) continue; let v = d[o]; if (i < w - 1) v = min(v, d[o + 1] + q); if (j < h - 1) { v = min(v, d[o + w] + q); if (i) v = min(v, d[o + w - 1] + D); if (i < w - 1) v = min(v, d[o + w + 1] + D); } d[o] = v; } return d; };

  // ── 每種運動要什麼樣的路：g 坡度、hw 路半寬、cell 格距 ──
  const SPORT = {
    snow: { g: .34, hw: 9, len: 2700, least: 900 }, skate: { g: .13, hw: 3.4, len: 2500, least: 800, road: true }, mtb: { g: .24, hw: 2, len: 2700, least: 900 }, moto: { g: .21, hw: 2.6, len: 2700, least: 900 }, wing: { g: .7, hw: 16, len: 4300, least: 1600, cell: 2.5, z0: -200, air: true }, dive: { g: 0, hw: 14, cell: 2.5, z0: -2560, air: true }, kayak: { g: .01, hw: 9 }, surf: { g: 0, hw: 60 }, hunt: { g: .07, hw: 3.6, len: 1100, least: 480, road: true },
  };
  const WALLS = {
    tw: { wall: [[.62, .57, .48], [.46, .36, .27], [.7, .68, .62], [.4, .46, .44], [.55, .36, .26], [.42, .34, .27]], tile: [[.1, .1, .11], [.17, .16, .16], [.36, .14, .1], [.12, .14, .15]], gable: .5, shop: true },
    jp: { wall: [[.7, .66, .58], [.5, .42, .34], [.78, .76, .72], [.36, .3, .26]], tile: [[.1, .11, .13], [.16, .17, .2], [.24, .2, .18]], gable: .94 },
    gr: { seed: .77, wall: [[.86, .87, .88], [.84, .85, .86], [.88, .86, .82]], tile: [[.8, .82, .84], [.14, .26, .5]], gable: .06 },
    la: { seed: .82, wall: [[.8, .42, .2], [.2, .48, .6], [.82, .66, .2], [.66, .24, .22], [.3, .56, .4], [.78, .74, .68], [.6, .36, .5]], tile: [[.42, .2, .12], [.35, .32, .3]], gable: .3 },
    eu: { wall: [[.78, .74, .66], [.7, .62, .5], [.5, .32, .2], [.82, .8, .76]], tile: [[.3, .14, .1], [.2, .16, .14], [.22, .22, .24]], gable: .97 },
    all: { wall: [[.7, .66, .58], [.6, .5, .4], [.76, .74, .7], [.5, .46, .42]], tile: [[.3, .2, .16], [.24, .23, .24], [.4, .2, .14]], gable: .6 },
  };
  const region = (a, o) => (a > 21.5 && a < 26.5 && o > 118 && o < 122.5 ? 'tw' : a > 24 && a < 46 && o > 123 && o < 146 ? 'jp' : a > 34.5 && a < 41 && o > 19.5 && o < 29 ? 'gr' : a > 35 && a < 72 && o > -12 && o < 33 ? 'eu' : a > -56 && a < 29 && o > -118 && o < -34 ? 'la' : 'all');
  // 樹長到多高、雪從多高開始（公尺），照緯度
  const treeline = (a) => { a = abs(a); return a < 30 ? 3500 : a < 46 ? lerp(3500, 2150, (a - 30) / 16) : max(100, lerp(2150, 300, (a - 46) / 24)); }, snowline = (a) => max(300, 5300 - 51 * abs(a));

  // ── 主流程：找附近的地勢 → 定路線 → 抓細的 → 蓋 ──
  async function build(id, P, step) {
    const F0 = frame(P.lat, P.lon, 0); count = [0, 0]; tell = () => step(`下載「${P.name}」的地形和街道… ${count[0]}／${count[1]}`); step(`正在找「${P.name}」…`);
    const Z = (m, hi) => min(hi, ceil(Math.log2(GIRTH * cos(P.lat * D2R) / TILE / m) - .05)), wide = id === 'wing' ? 6400 : 3700, near = await sheet('dem', Z(18, 12), bound(F0, -wide, -wide, wide, wide)); if (!near.hit) throw new Error('這裡沒有高程資料，換一個地方試試');
    const look = (e, n) => flat(near, ...F0.to(e, n)), alt = look(0, 0), high = (r) => { let b = [0, 0, -1e9]; for (let n = -r; n <= r; n += 30) for (let e = -r; e <= r; e += 30) if (hypot(e, n) <= r) { const y = look(e, n); if (y > b[2]) b = [e, n, y]; } return b; };
    const kind = id !== 'board' ? id : P.snow || high(400)[2] > min(snowline(P.lat) - 1700, 2400) || abs(P.lat) > 60 ? 'snow' : 'skate', o = { ...SPORT[kind] }, cell = o.cell || 1.5, z0 = o.z0 ?? -120, W0 = -NX / 2 * cell, Z1 = z0 + NZ * cell; let town = P.town || o.road;
    const around = kind === 'kayak' || kind === 'surf' || town ? await streets(bound(F0, -1500, -1500, 1500, 1500)) : null; step(`正在「${P.name}」找一條好路線…`); await rest(); let path, F, goal = Z1 - 170;
    if (kind === 'kayak') { ({ F, path } = river(around, F0, look)); goal = min(goal, path.at(-1)[1] - 90); } else if (kind === 'surf') F = shore(around, F0); else if (kind === 'dive') F = meadow(P, F0, look);
    else {
      const ring = (l) => l.flatMap((r) => [0, 1, 2, 3, 4, 5].map((k) => [sin(k * PI / 3) * r, cos(k * PI / 3) * r, r / 900])), hills = [...[60, 350, 900].map((r, i) => [...high(r).slice(0, 2), i * .25]), [0, 0, .5], ...ring([450, 900, 1400])], from = o.air ? cliffs(look) : P.town ? [[0, 0], ...ring([130, 270])] : hills;
      let road = null; if (town) { const px = ink(F0, -1600, -1600, 6.25, 512, 512, around, (c, l, u) => { c.strokeStyle = '#f00'; for (const f of ways(l)) { c.lineWidth = u(13); trace(c, f); c.stroke(); } }); road = (e, n) => { const i = round((e + 1600) / 6.25), j = round((n + 1600) / 6.25); return i >= 0 && j >= 0 && i < 512 && j < 512 && px[(j * 512 + i) * 4] > 100; }; }
      let l = seek(look, { ...o, len: min(o.len, town ? 1900 : 1e9), least: town ? 550 : o.least, q: town ? 12.5 : o.cell ? 40 : 25, half: town ? 20 : o.cell ? 12 : 11, from, road }); if (!l && !o.air) { P = { ...P, town: false }; town = false; l = seek(look, { ...o, least: 900, q: 25, half: 11, from: [...hills, ...[1900, 2900].map((r) => [...high(r).slice(0, 2), .6]), ...ring([2000, 2700])] }); } if (!l) throw new Error('這附近沒有合適的下坡，找有山的地方試試');
      const [a, b] = [l[0], l.at(-1)], H = atan2(b[0] - a[0], b[1] - a[1]), lead = o.cell ? z0 + 104 : 14; F = frame(...place(...F0.to(a[0] - sin(H) * lead, a[1] - cos(H) * lead)), H); path = l.map((p) => F.from(...F0.to(...p)));
    }
    // 近景用最細的高程（有些國家細到 2 公尺，台灣約 20 公尺），遠景 11 公里外都有
    const box = bound(F, W0 - 40, z0 - 40, 40 - W0, Z1 + 40), fc = 40, fx0 = -NF / 2 * fc, fz0 = (z0 + Z1) / 2 - NF / 2 * fc, far = bound(F, fx0, fz0, -fx0, fz0 + NF * fc); let zoom = Z(o.cell ? 9.6 : 5, 14); { const [u, v] = F.to(0, z0 + NZ * cell * .4); while (zoom > 12 && !await get(`${HOST}/${zoom}/${floor(u * 2 ** zoom)}/${floor(v * 2 ** zoom)}.webp`)) zoom--; }
    const [A, B, pa, pb, tiles, wideT] = await Promise.all([sheet('dem', zoom, box), sheet('dem', Z(36, 11), far), sheet('pic', Z(9, 13), box), sheet('pic', Z(72, 10), far), streets(box), streets(far, Z(36, 11))]); tell = () => {}; if (step(`正在蓋「${P.name}」…`) === false) throw new Error('已經離開'); await rest();
    const fine = GIRTH * cos(P.lat * D2R) / 2 ** zoom / TILE / 17.5, R = { near: lay(A, F, W0, z0, cell, NX, NZ), far: lay(B, F, fx0, fz0, fc, NF, NF), fine: [min(1, fine), max(1, 1 / fine)], carve: o.air || kind === 'surf' ? 0 : 1 }; await rest();
    // 畫成格子：紅＝海、綠＝湖和河、藍＝樹林
    const wet = ink(F, W0, z0, cell, NX, NZ, tiles, (c, l, u) => { for (const f of l.water || []) if (f.type === 3 && f.tags.class !== 'swimming_pool' && f.tags.brunnel !== 'tunnel') { c.fillStyle = f.tags.class === 'ocean' ? '#f00' : '#0f0'; trace(c, f); c.fill(); } c.strokeStyle = '#0f0'; for (const f of l.waterway || []) if (f.type === 2 && !f.tags.intermittent && f.tags.brunnel !== 'tunnel') { c.lineWidth = u({ river: 13, canal: 8 }[f.tags.class] || 2.6); trace(c, f); c.stroke(); } c.fillStyle = '#00f'; for (const f of l.landcover || []) if (f.type === 3 && f.tags.class === 'wood') { trace(c, f); c.fill(); } });
    const wetB = ink(F, fx0, fz0, fc, NF, NF, wideT, (c, l) => { for (const f of l.water || []) if (f.type === 3 && f.tags.brunnel !== 'tunnel') { c.fillStyle = f.tags.class === 'ocean' ? '#f00' : '#0f0'; trace(c, f); c.fill(); } });
    // 街道由寬到窄疊起來，紅色的亮度就是離路邊多遠；綠＝房子、藍＝住宅區
    const way = ink(F, W0, z0, cell, NX, NZ, tiles, (c, l, u) => { const r = ways(l); for (let e = -3; e <= 4; e++) { c.strokeStyle = `rgb(${round((e + 4) / 8 * 255)},0,0)`; for (const f of r) { const w = WIDE[f.tags.class] - e * 2; if (w > 0) { c.lineWidth = u(w); trace(c, f); c.stroke(); } } } c.fillStyle = '#0f0'; for (const f of l.building || []) if (f.type === 3) { trace(c, f); c.fill(); } c.fillStyle = '#00f'; for (const f of l.landuse || []) if (f.type === 3 && ['residential', 'commercial', 'retail', 'industrial', 'suburb', 'quarter', 'neighbourhood'].includes(f.tags.class)) { trace(c, f); c.fill(); } }); await rest();
    const cellAt = (x, z) => { const i = round((x - W0) / cell), j = round((z - z0) / cell); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; }, hN = (x, z) => { const a = clamp((x - W0) / cell, 0, NX - 1.001), b = clamp((z - z0) / cell, 0, NZ - 1.001), i = floor(a), j = floor(b), f = a - i, g = b - j, d = R.near, q = j * NX + i; return (d[q] * (1 - f) + d[q + 1] * f) * (1 - g) + (d[q + NX] * (1 - f) + d[q + NX + 1] * f) * g; };
    const peaks = wideT.flatMap((t) => (t.l.mountain_peak || []).filter((f) => f.type === 1 && f.tags.name && f.tags.ele).map((f) => { const [x, z] = F.from((t.i + f.g[0][0]) / t.n, (t.j + f.g[0][1]) / t.n), i = round((x - fx0) / fc), j = round((z - fz0) / fc); return { x, z, name: f.tags['name:zh-Hant'] || (/[\u4e00-\u9fff]/.test(f.tags.name) ? f.tags.name : f.tags['name:zh'] || f.tags.name), note: `${round(f.tags.ele)} m`, y: i > 0 && j > 0 && i < NF && j < NF ? R.far[j * NF + i] : null, ele: +f.tags.ele }; })).filter((p) => p.y !== null && hypot(p.x, p.z) > 350).sort((a, b) => b.ele - hypot(b.x, b.z) * .06 - a.ele + hypot(a.x, a.z) * .06).filter((p, i, l) => l.findIndex((q) => q.name === p.name) === i).slice(0, 18); for (const p of peaks) p.y = max(p.y, p.ele - 40);
    const g = { P, kind, o, F, cell, z0, W0, wet, wetB, way, tiles, peaks, cellAt, hN, R, fc, fx0, fz0, alt, track: new Float32Array(NZ * 4), marks: [], town: !!P.town, goal, line: null };
    if (kind === 'kayak') bed(g, along(path), path[0][1]); else if (path) route(g, along(path), path.at(-1)[1]); else for (let j = 0; j < NZ; j++) g.track.set([0, kind === 'surf' ? -7 : hN(0, 0), o.hw, 0], j * 4); if (kind === 'wing') glide(g);
    if (kind === 'dive') { const y = hN(0, 0); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = sm(34, 15, hypot(W0 + i * cell, z0 + j * cell)); if (k > 0) R.near[j * NX + i] = lerp(R.near[j * NX + i], y, k); } } // 靶心那一塊整平
    const s = dressing(g, pa, pb); await rest(); const L = await T.build(s); setTimeout(tidy, 9000); L.credit = CREDIT; return L;
  }
  const ways = (l) => (l.transportation || []).filter((f) => f.type === 2 && WIDE[f.tags.class] && f.tags.brunnel !== 'tunnel');
  // 飛鼠裝的起跳點：附近落差最大的崖邊，彼此隔開一點
  function cliffs(look) { const l = [], o = []; for (let n = -2700; n <= 2700; n += 60) for (let e = -2700; e <= 2700; e += 60) { const y = look(e, n); let d = 0; for (let k = 0; k < 12; k++) { const a = k * PI / 6; d = max(d, min(y - look(e + sin(a) * 350, n + cos(a) * 350), (y - look(e + sin(a) * 1000, n + cos(a) * 1000)) * .6)); } l.push([e, n, hypot(e, n) / 3500 - d / 400]); } l.sort((a, b) => a[2] - b[2]); for (const p of l) { if (o.length > 20) break; if (!o.some((q) => hypot(q[0] - p[0], q[1] - p[1]) < 200)) o.push([p[0], p[1], p[2] - l[0][2]]); } return o; }
  // 降落的地方：附近最平、不在水裡的一塊
  function meadow(P, F0, look) { let b = [1e9]; for (let n = -450; n <= 450; n += 30) for (let e = -450; e <= 450; e += 30) { const y = look(e, n), s = hypot(look(e + 25, n) - look(e - 25, n), look(e, n + 25) - look(e, n - 25)) / 50, v = s * 6 + hypot(e, n) / 500 + (y < .6 ? 9 : 0); if (v < b[0]) b = [v, e, n]; } return frame(...place(...F0.to(b[1], b[2])), (P.head ?? 20) * D2R); }

  // 細修：粗路線左右各 60 公尺，六公尺一列，避開房子和水、貼著真的街道走；再把高度磨順、挖填成騎得下去的坡
  function route(g, X0, end) {
    const { o, kind, way, wet, cellAt, hN, track, marks, z0, cell, town } = g, dq = 6, K = 15, M = K * 2 + 1, N = ceil(NZ * cell / dq), C = new Float32Array(N * M), B = new Int8Array(N * M), H = new Float32Array(N * M), pave = town || kind === 'skate', off = pave ? 2.4 : .35;
    for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const z = z0 + j * dq, x = X0(z) + (i - K) * 4; H[j * M + i] = hN(x, z); if (!j) { C[i] = abs(i - K) * .2; continue; } const q = cellAt(x, z); let v = 1e9, k = 0; for (let d = -2; d <= 2; d++) { const p = i - d; if (p < 0 || p >= M) continue; const s = (H[(j - 1) * M + p] - H[j * M + i]) / hypot(dq, d * 4), w = C[(j - 1) * M + p] + min(((s - o.g) / .25) ** 2, 6) * (o.air ? .4 : .5) + (s < 0 ? 1.5 - s * 14 : 0) + d * d * .14; if (w < v) { v = w; k = d; } } if (q >= 0 && !o.air) { const r = way[q * 4]; v += (r > 127 ? 0 : off * (1 - r / 200)) + (way[q * 4 + 1] > 100 ? 7 : 0) + (max(wet[q * 4], wet[q * 4 + 1]) > 100 ? 14 : 0); } C[j * M + i] = v + abs(i - K) * .012; B[j * M + i] = k; }
    let i = 0; for (let k = 0; k < M; k++) if (C[(N - 1) * M + k] < C[(N - 1) * M + i]) i = k; const cx = new Float32Array(N); for (let j = N - 1; j >= 0; j--) { cx[j] = X0(z0 + j * dq) + (i - K) * 4; i -= B[j * M + i]; } blur(cx, o.air ? 9 : pave ? 1 : 2, pave ? 2 : 3);
    const xs = new Float32Array(NZ), raw = new Float32Array(NZ); for (let j = 0; j < NZ; j++) { const q = j * cell / dq, a = min(N - 1, floor(q)), b = min(N - 1, a + 1); xs[j] = lerp(cx[a], cx[b], q - a); } blur(xs, 5 / cell, 2); for (let j = 0; j < NZ; j++) raw[j] = hN(xs[j], z0 + j * cell); const ys = blur(raw.slice(), (pave ? 7 : 11) / cell), j0 = round(-z0 / cell);
    let y = ys[j0], last = NZ - 1; const down = !o.air; if (down) for (let j = j0 + 1; j < NZ; j++) { const z = z0 + j * cell; y = clamp(ys[j], y - HI * cell, y - LO * cell); if (z > end || abs(ys[j] - y) > 16) { last = min(last, j); y = ys[j]; } ys[j] = lerp(y, ys[j], z > end ? 1 : 0); } if (down) blur(ys, 4 / cell, 2); g.goal = min(g.goal, z0 + last * cell - 30); if (kind === 'wing') g.goal = min(z0 + NZ * cell - 460, end - 40);
    if (down && g.goal < 300) throw new Error('這附近沒有合適的下坡，換一個地方試試'); for (let j = 0; j < NZ; j++) track.set([xs[j], ys[j], o.hw * (1 + .18 * sin(j * cell / 61)), 0], j * 4); if (o.air) return;
    // 陡的街道就是石階；山路上每隔一段放一個土跳台
    const R = T.rng(round(abs(g.P.lat) * 1e4)), slope = (j) => (ys[j] - ys[min(NZ - 1, j + 4)]) / (4 * cell); if (pave && kind !== 'skate') for (let j = round((60 - z0) / cell); j < last - 40;) { let e = j; while (e < last && slope(e) > .27 && (e - j) * cell < 42) e++; if ((e - j) * cell > 8) { marks.push({ k: 'steps', z: z0 + j * cell, end: z0 + e * cell, h: 0 }); for (let k = j; k < e; k++) track[k * 4 + 3] = .5; j = e + round((8 + R() * 14) / cell); } else j = e + 1; }
    if (kind !== 'hunt') for (let z = 110; z < g.goal - 120;) { const len = kind === 'snow' ? 10 + R() * 3 : 6 + R() * 3, h = (kind === 'snow' ? 1.9 + R() * 1.3 : kind === 'skate' ? .9 : 1.1 + R() * .9), j = round((z - z0) / cell), e = round((z + len - z0) / cell); if (slope(j) > .1 && !marks.some((m) => z < m.end + 26 && z + len > m.z - 14)) { marks.push({ k: 'kick', z, end: z + len, h }); for (let k = j; k <= e; k++) { const u = clamp((k - j) / (e - j), 0, 1); track[k * 4 + 3] = 1 + h * u * u * (3 - 2 * u) * (.55 + .45 * u); } } z += (pave ? 90 : 70) + R() * 90; } marks.sort((a, b) => a.z - b.z);
  }

  // 飛鼠裝往前 1.85 公尺至少掉 1 公尺：從終點往回推，每個地方最少要多高才不會撞地；真的飛不到就把終點拉近
  function glide(g) {
    const { track, hN, z0, cell, o } = g, top = new Float32Array(NZ), y = g.line = new Float32Array(NZ), a = round(90 / cell); for (let j = 0; j < NZ; j++) { const z = z0 + j * cell, x = track[j * 4], w = track[j * 4 + 2] + 16; top[j] = max(0, hN(x, z), hN(x - w, z), hN(x + w, z), hN(x - w / 2, z), hN(x + w / 2, z)) + 17; }
    for (; ; g.goal -= 160) { let v = -1e9; for (let j = NZ - 1; j >= 0; j--) y[j] = v = z0 + j * cell > g.goal + 60 ? -1e9 : max(top[j], v + .6 * cell); if (y[a] - top[a] < 300) return; if (g.goal < z0 + 1300) throw new Error('這附近不夠陡，飛不起來，換一座更高的山試試'); }
  }

  // ── 河：把同一條河的線段接起來，往下游找最直、最長的一段 ──
  const lines = (tiles, F0, layer, ok) => tiles.flatMap((t) => (t.l[layer] || []).filter((f) => f.type === 2 && ok(f.tags)).flatMap((f) => f.g.map((r) => { const l = []; for (let i = 0; i < r.length; i += 2) if (r[i] >= -.0005 && r[i] <= 1.0005 && r[i + 1] >= -.0005 && r[i + 1] <= 1.0005) l.push(F0.from((t.i + r[i]) / t.n, (t.j + r[i + 1]) / t.n)); return l; }).filter((l) => l.length > 1)));
  function river(tiles, F0, look) {
    let all = lines(tiles, F0, 'waterway', (t) => t.class === 'river'); if (!all.length) all = lines(tiles, F0, 'waterway', (t) => t.class !== 'ditch' && t.class !== 'drain' && !t.intermittent); if (!all.length) throw new Error('這附近找不到河，換一個地方試試');
    const D = (a, b) => hypot(a[0] - b[0], a[1] - b[1]); all.sort((a, b) => min(...a.map((p) => hypot(...p))) - min(...b.map((p) => hypot(...p)))); let l = all.shift(); for (let more = true; more;) { more = false; let q = [60]; all.forEach((r, i) => [[l.at(-1), r[0], 0], [l.at(-1), r.at(-1), 1], [l[0], r.at(-1), 2], [l[0], r[0], 3]].forEach(([a, b, k]) => { const d = D(a, b); if (d < q[0]) q = [d, i, k]; })); if (q.length > 1) { const r = all.splice(q[1], 1)[0]; if (q[2] === 1 || q[2] === 3) r.reverse(); l = q[2] < 2 ? [...l, ...r] : [...r, ...l]; more = true; } }
    const p = [l[0]]; for (const b of l) { let a = p.at(-1), d = D(a, b); while (d > 20) { const k = 20 / d; a = [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; p.push(a); d = D(a, b); } } if (p.length < 25) throw new Error('這段河太短，換一個地方試試'); const y = (i) => { let v = 0; for (let k = -3; k <= 3; k++) v += look(...p[clamp(i + k, 0, p.length - 1)]); return v / 7; }; if (y(3) < y(p.length - 4)) p.reverse();
    let best = [-1]; for (let a = 0; a < p.length - 25; a += 3) for (let n = 25; n < 140 && a + n < p.length; n += 8) { const s = p[a], e = p[a + n], H = atan2(e[0] - s[0], e[1] - s[1]), c = cos(H), q = sin(H); let ok = 0, wide = 0; for (let k = 1; k <= n; k++) { const dx = p[a + k][0] - p[a + k - 1][0], dz = p[a + k][1] - p[a + k - 1][1]; if (dx * q + dz * c > 8) ok++; wide = max(wide, abs((p[a + k][0] - s[0]) * c - (p[a + k][1] - s[1]) * q)); } const v = D(s, e) * (ok / n) ** 3 - max(0, wide - 280) * 9 - min(...[a, a + n >> 0].map((k) => hypot(...p[k]))) * .15; if (v > best[0]) best = [v, a, n, H]; }
    const [, a, n, H] = best, s = p[a], F = frame(...place(...F0.to(s[0] - sin(H) * 40, s[1] - cos(H) * 40)), H); return { F, path: p.slice(max(0, a - 6), a + n + 1).map((q) => F.from(...F0.to(...q))) };
  }
  // 河道：中線修順、量出真的多寬；水面照真實落差往下掉，每 150 公尺一段深潭接一段急流（太平的河多給一點落差，才划得動）
  function bed(g, X0, from) {
    const { P, track, wet, cellAt, hN, z0, cell } = g, xs = new Float32Array(NZ), hw = new Float32Array(NZ), ys = new Float32Array(NZ), wetAt = (x, z) => { const q = cellAt(x, z); return q >= 0 && max(wet[q * 4 + 1], wet[q * 4]) > 110; }, J = (z) => clamp(round((z - z0) / cell), 0, NZ - 1); for (let j = 0; j < NZ; j++) xs[j] = X0(z0 + j * cell); blur(xs, 14 / cell); for (let k = 0; k < 40; k++) for (let j = 1; j < NZ; j++) { const d = xs[j] - xs[j - 1], m = 1.15 * cell; if (abs(d) > m) { const f = (d - Math.sign(d) * m) / 2; xs[j] -= f; xs[j - 1] += f; } } blur(xs, 6 / cell);
    for (let j = 0; j < NZ; j++) { const z = z0 + j * cell; let a = 0, b = 0; while (a < 60 && wetAt(xs[j] - a, z)) a += 1.5; while (b < 60 && wetAt(xs[j] + b, z)) b += 1.5; hw[j] = clamp((a + b) / 2, 5.5, 34); if (a + b > 8) xs[j] += (b - a) / 2; } blur(xs, 9 / cell); blur(hw, 14 / cell);
    // 真實水面：河床那幾點取最低，再修成只會往下（上游看過來的最低和下游看過去的最高取中間）
    const a = J(max(from, 0)), b = J(g.goal), n = b - a, lo = new Float32Array(NZ), hi = new Float32Array(NZ); for (let j = 0; j < NZ; j++) { const z = z0 + clamp(j, a, b) * cell, x = xs[clamp(j, a, b)], w = hw[j] * .7; ys[j] = min(hN(x, z), hN(x - w, z), hN(x + w, z)); } blur(ys, 12 / cell); for (let j = 0, v = 1e9; j < NZ; j++) lo[j] = v = min(v, ys[j]); for (let j = NZ - 1, v = -1e9; j >= 0; j--) hi[j] = v = max(v, ys[j]);
    const real = (j) => (lo[j] + hi[j]) / 2, add = max(0, n * cell * .008 - real(a) + real(b)), at = (j) => real(clamp(j, 0, NZ - 1)) + add * (.25 - (j - a) / n), Q = T.rng(round(abs(P.lat) * 1e4)), step = round(150 / cell), y = new Float32Array(NZ);
    for (let k = 0, top = at(0); k < NZ; k += step) { const end = min(at(k + step), top - .3), len = min(step - 4, round((38 + Q() * 40) / cell)), s = floor(Q() * (step - len)), w = []; let sum = 0; for (let i = 0; i < step; i++) { const u = (i - s) / len; w.push(.1 + (u > 0 && u < 1 ? sin(u * PI) * 2.2 : 0)); sum += w[i]; } let v = top; for (let i = 0; i < step && k + i < NZ; i++) { y[k + i] = v; v -= (top - end) * w[i] / sum; } top = end; } blur(y, 3 / cell, 2);
    for (let j = 0; j < NZ; j++) { const f = (y[max(0, j - 4)] - y[min(NZ - 1, j + 4)]) / (8 * cell); track.set([xs[j], y[j] + .9, hw[j], clamp((f - .007) * 20, 0, .95)], j * 4); }
  }
  // 海岸：離這裡最近的海邊，岸在右手邊，沿著海岸線走
  function shore(tiles, F0) {
    const q = 8, S = 400, px = ink(F0, -S * q / 2, -S * q / 2, q, S, S, tiles, (c, l) => { c.fillStyle = '#f00'; for (const f of l.water || []) if (f.type === 3 && f.tags.class === 'ocean') { trace(c, f); c.fill(); } }), sea = (i, j) => px[(clamp(j, 0, S - 1) * S + clamp(i, 0, S - 1)) * 4] > 127; let b = [1e9]; for (let j = 4; j < S - 4; j++) for (let i = 4; i < S - 4; i++) if (sea(i, j) && (!sea(i + 1, j) || !sea(i, j + 1) || !sea(i - 1, j) || !sea(i, j - 1))) { const d = hypot(i - S / 2, j - S / 2); if (d < b[0]) b = [d, i, j]; } if (b.length < 2) throw new Error('這附近沒有海，換一個地方試試');
    let e = 0, n = 0; for (let j = -45; j <= 45; j++) for (let i = -45; i <= 45; i++) if (hypot(i, j) < 45) { const k = sea(b[1] + i, b[2] + j) ? -1 : 1; e += i * k; n += j * k; } const H = atan2(-n, e), X = (b[1] - S / 2) * q, Y = (b[2] - S / 2) * q; let best = [1e9];
    for (let k = -5; k <= 5; k++) { const a = H + k * .1, c = cos(a), s = sin(a); let lo = 1e9, hi = -1e9; for (let z = -380; z <= 320; z += 20) { let d = -400; while (d < 500 && sea(round((X + c * d + s * z) / q + S / 2), round((Y - s * d + c * z) / q + S / 2))) d += 8; lo = min(lo, d); hi = max(hi, d); } const v = hi - lo * .6 + abs(k) * 6; if (v < best[0]) best = [v, a, lo]; } const [, a, lo] = best, r = lo - 125; return frame(...place(...F0.to(X + cos(a) * r - sin(a) * 400, Y - sin(a) * r - cos(a) * 400)), a); // 沿著海岸線走，離岸最少 125 公尺
  }

  // ── 場景設定：材質、天空、水、樹、房子 ──
  function dressing(g, pa, pb) {
    const { P, kind, o, F, cell, z0, W0, wet, wetB, way, R, track, marks, town, fc } = g, N = NX * NZ, rg = region(P.lat, P.lon), style = WALLS[rg], tl = treeline(P.lat), sl = snowline(P.lat), snow = kind === 'snow', y0 = track[round(-z0 / cell) * 4 + 1]; let low = 1e9; for (let j = 0; j < NZ; j++) low = min(low, track[j * 4 + 1]);
    // 衛星影像：近處 6 公尺一點、遠處 40 公尺一點，只拿顏色。衛星從天上看樹林偏藍偏暗，調回人在地上看的綠；乾燥的地被調得太亮，像積雪，壓下來（真的雪和冰河不壓）
    const pic = (m, a, b, X, Z, q, r, ice) => { const d = new Uint8Array(a * b * 4); for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const [u, v] = m.at(...F.to(X + (i + .5) * q, Z + (j + .5) * r)), x = clamp(round(u), 0, m.w - 1), y = clamp(round(v), 0, m.h - 1), o = (y * m.w + x) * 4, R_ = m.d[o], G_ = m.d[o + 1], B_ = m.d[o + 2], k = clamp((G_ - max(R_, B_)) / 24, 0, 1), e = (j * a + i) * 4, l = (max(R_, G_, B_) / 255) ** 2.2, w = l > .12 && !ice(i, j) ? (1 + 1.7 * (l - .12)) ** -.455 : 1; d[e] = min(255, (R_ + (G_ - R_) * .42 * k) * (1 + .16 * k) * w); d[e + 1] = min(255, G_ * (1 + .16 * k) * w); d[e + 2] = B_ * (1 - .1 * k) * w; d[e + 3] = 255; } return [d, a, b]; }, icy = sl - 500;
    const photo = pa.hit && pb.hit ? { near: pic(pa, 128, 512, W0, z0, NX * cell / 128, NZ * cell / 512, (i, j) => R.near[j * 4 * NX + i * 4] > icy), far: pic(pb, NF, NF, g.fx0, g.fz0, fc, fc, (i, j) => R.far[j * NF + i] > icy), k: .9, gain: 1.15 } : null, soil = [0, 0, 0]; let red = 0, sum = 0; if (photo) { const d = photo.near[0]; for (let i = 0; i < d.length; i += 40) { red += d[i] - d[i + 1]; sum += d[i] + d[i + 1] + d[i + 2]; for (let e = 0; e < 3; e++) soil[e] += (d[i + e] / 255) ** 2.2 * 46 / d.length; } red /= d.length / 40; sum /= d.length / 40 * 3; } const dry = red > 4 && sum > 75; // 乾燥地區：紅土多、樹少
    // 樹林：地圖標的，加上衛星影像裡又暗又綠的地方
    const green = (x, z) => { if (!photo) return .55; const [d, a, b] = photo.near, i = clamp(round((x - W0) / (NX * cell) * a), 0, a - 1), j = clamp(round((z - z0) / (NZ * cell) * b), 0, b - 1), q = (j * a + i) * 4, l = (d[q] + d[q + 1] + d[q + 2]) / 3; return sm(-2, 8, d[q + 1] - d[q]) * sm(105, 62, l); };
    let ocean = 0, lake = 0; for (let i = 0; i < N; i++) { if (wet[i * 4] > 127) ocean++; if (wet[i * 4 + 1] > 127) lake++; } const stream = kind === 'kayak', far = !stream && reach((i) => wetB[i * 4] > 127, NF, NF, fc); let wide = 0; if (far) for (const v of far) if (v) wide++; const sea = !stream && (ocean > 200 || wide > 1500);
    // 海有多深：離岸越遠越深；衛星影像看得到淺淺的潟湖和沙洲，那裡就照影像變淺。陸地低於海平面的地方墊高，免得被淹
    const shoal = (v) => lerp(60, 1.6, sm(45, 165, v) ** .6), px = photo && photo.near[0]; for (let i = 0; i < NF * NF; i++) { if (sea && far[i]) R.far[i] = -min(60, 1 + far[i] * .045, photo ? shoal(photo.far[0][i * 4 + 1]) : 60); else if (sea) R.far[i] = max(R.far[i], .4); if (photo) photo.far[0][i * 4 + 3] = wetB[i * 4 + 1]; if (wetB[i * 4 + 1] > 127) R.far[i] -= 3.4; }
    const reefAt = (i, j) => { if (!px) return 60; const a = clamp(i / 4 - .5, 0, 126.99), b = clamp(j / 4 - .5, 0, 510.99), u = floor(a), v = floor(b), f = a - u, e = b - v, o = (v * 128 + u) * 4 + 1; return max(kind === 'surf' ? 3.4 : 0, shoal((px[o] * (1 - f) + px[o + 4] * f) * (1 - e) + (px[o + 512] * (1 - f) + px[o + 516] * f) * e)); };
    const cool = abs(P.lat) > 23.6, tint = { rock: dry ? [1.05, .82, .66] : [.86, .86, .87], path: town ? (rg === 'gr' ? [2.6, 2.6, 2.6] : [1.7, 1.75, 1.8]) : dry ? (photo ? soil.map((v, e) => clamp(v * .8 / [.153, .108, .061][e], .9, 4)) : [1.2, .95, .75]) : [1, 1, 1], bed: sea && !cool ? [1.7, 1.7, 1.65] : [1, 1, 1], ...(photo ? {} : { a: dry ? [1, .8, .6] : [.62, .8, .5], b: dry ? [1, .82, .64] : [.55, .7, .4] }) };
    const evening = town && rg === 'tw', s = {
      name: P.name, id: 'geo', geo: true, icon: P.icon, sky: P.sky || (evening ? 'eve' : 'day'), light: evening ? { az: -50, el: 19, sun: [6.6, 4.6, 2.7], disc: 0 } : { az: P.az ?? -42, k: snow ? 1.85 : 1.5, lift: 10 }, look: { exp: evening ? 1.45 : snow ? .66 : .95, sat: 1.08, rays: .15 }, dapple: evening ? .2 : .4, canopy: photo ? 1 : 0, glow: evening ? .3 : .8,
      mats: { a: dry ? 'dirt' : 'grass', b: stream ? 'pebble' : sea && (kind === 'surf' || kind === 'dive') ? 'sand' : photo || dry || y0 > tl ? 'trail' : 'moss', path: snow ? 'snow' : stream ? 'pebble' : town || kind === 'skate' ? 'flag' : 'dirt', bed: sea ? 'sand' : 'pebble', town: true }, tint: snow ? { ...tint, path: [2.15, 2.15, 2.15] } : tint, photo, soil: photo && soil, peaks: g.peaks, real: R, track, marks, goal: g.goal, line: g.line, clouds: [y0 + 850, y0 + 1600], face: P.face,
      seed: round(abs(P.lat * 97 + P.lon * 31)) % 997 + 1, cell, z0, hw: o.hw, farCell: fc, c0: o.cell ? 1 : .7, bed: stream ? 3 : 0, road: snow ? 1 : o.air || stream || kind === 'surf' ? 3 : town || kind === 'skate' ? 2 : 0, tar: kind === 'skate' && !town, snow: snow ? low - 260 : sl, trees: tl, grass: dry ? .15 : .4, dry: dry ? .8 : .3, wood: 0, view: o.cell ? 1400 : 900, haze: .00009, wind: 3, blow: 60, rough: town ? .6 : 1, even: town ? .05 : .28, lamps: evening ? .45 : 0, wx: snow ? [1, 240] : kind === 'mtb' || kind === 'moto' && !town || kind === 'wing' ? [4, 120] : undefined,
      ...(P.sea ? { mist: { y: min(P.sea, low - 90), h: 60, d: .02, wind: .5, sheet: true, c: [1, .97, .95] } } : {}),
      ...(sea || lake > 60 || stream ? { water: { kind: stream ? 1 : sea ? (lake > 60 ? 3 : 2) : 1, y: stream ? -.9 : 0, high: kind === 'surf' ? .9 : .6, long: 30, dir: 80, span: 60, ...(sea ? (cool ? { a: [.008, .06, .075], b: [.38, .085, .06], fog: .02 } : { a: [.008, .1, .11], b: [.36, .062, .045], fog: .008 }) : { a: [.03, .12, .11], b: [.42, .11, .09], fog: .1 }) } } : {}),
    };
    // 遮罩：林木、其他道路、水深。湖和河把底挖下去，水面留在原來的高度
    s.paint = (L) => {
      const m = L.mask, h = L.hf, keep = s.water;
      // 河：中線修順過，會和真實的河谷錯開一點，旁邊就多出比水面還低的坑，水掉進去邊緣像一排尖牙。河本來就在谷底，把坑填到河灘的高度
      if (stream) for (let j = 0; j < NZ; j++) for (let i = 0, t = track.subarray(j * 4, j * 4 + 3); i < NX; i++) { const q = j * NX + i, d = abs(W0 + i * cell - t[0]) - t[2], y = t[1] + min(2.4, d * .06) + T.nz(i * .13, j * .13) * min(1.4, d * .1); if (d > 0 && d < 200 && h[q] < y) h[q] = lerp(y, h[q], sm(110, 200, d)); }
      if (!stream) s.water = undefined; T.paint(L, s); s.water = keep; const isSea = (i) => sea && wet[i * 4] > 110, isWet = (i) => wet[i * 4 + 1] > 110 && !isSea(i), inS = sea && reach(isSea, NX, NZ, cell), outS = sea && reach((i) => !isSea(i), NX, NZ, cell), inL = lake > 60 && !stream && reach(isWet, NX, NZ, cell), outL = inL && reach((i) => !isWet(i), NX, NZ, cell), D = R.near;
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const q = j * NX + i, k = q * 4, sd = m[k] / 255 * 16 - 8, clear = sd > -2.2 && !stream && !o.air && kind !== 'surf'; if (inS && inS[q] > 0 && !clear) { h[q] = -min(50, .5 + inS[q] * .045, reefAt(i, j)); m[k + 1] = 0; continue; } if (outS && outS[q] < 40 && !clear) h[q] = max(h[q], outS[q] * .06 + .1); // 沙灘
        // 湖和河：水面就是原來的高程，把底挖下去；河越陡水花越白
        if (inL && !clear) { if (inL[q] > 0) { const d = min(3.4, .3 + inL[q] * .28), a = max(0, q - NX * 3), b = min(N - 1, q + NX * 3); h[q] = D[q] - d; m[k + 2] = (d + 3) / 12.75 * 255; m[k + 1] = clamp((hypot(D[min(N - 1, q + 3)] - D[max(0, q - 3)], D[b] - D[a]) / (6 * cell) - .02) * 9, 0, .9) * 255; continue; } if (outL[q] < 9) { h[q] = lerp(D[q], h[q], outL[q] / 9); m[k + 2] = (3 - outL[q] * .34) / 12.75 * 255; } }
        // 溪水旁邊低窪的地方也會積水，貼著陡壁的不要；乾的地方畫上支線道路和樹林
        if (stream && m[k + 2]) { if (sd > -1.5) continue; let hi = -1e9; for (const o of AROUND) hi = max(hi, h[clamp(q + o, 0, N - 1)]); if (hi - h[q] < .8) continue; m[k + 2] = m[k + 1] = 0; } if (!stream || sd < -9) m[k + 1] = way[k]; const x = W0 + i * cell, z = z0 + j * cell; m[k + 3] = sd > -3 || way[k] > 100 ? 0 : clamp(max(wet[k + 2] / 255 * .85, green(x, z)) * (dry ? .5 : 1), 0, 1) * 255;
      }
    };
    s.dress = (L, r) => dress(L, r, { ...g, s, style, tl, dry, green }); return s;
  }

  const AROUND = [1, -1, NX, -NX, NX + 1, NX - 1, 1 - NX, -1 - NX, 2, -2, 2 * NX, -2 * NX];
  function dress(L, R, g) {
    const { P, kind, o, F, cell, way, cellAt, style, tl, dry, s, town } = g, Q = root.Places, KD = Q.KIND, len = NZ * cell, half = NX / 2 * cell - 10, trk = (z) => L.tk(z), used = (x, z) => { const q = cellAt(x, z); return q < 0 || L.tall[q] > 0; }, roadAt = (x, z) => { const q = cellAt(x, z); return q >= 0 && way[q * 4] > 120; }; L.sides = [[], []];
    // 附近像不像有人住：地圖標的住宅區、房子、別條路，或衛星影像不是綠的
    const lived = (x, z) => { let n = 0; for (let k = 0; k < 8; k++) { const q = cellAt(x + sin(k * PI / 4) * 16, z + cos(k * PI / 4) * 16) * 4; if (q >= 0 && (way[q + 2] > 100 || town && way[q + 1] > 100)) n++; } return dry || !town ? n / 4 : max(n / 8, 1 - g.green(x, z) * 1.4); };
    // 老街：路兩邊的房子補滿，遇到真的岔路就空出來
    if (town) Q.town(L, R, { n: 0, wall: style.wall, tile: style.tile, lamp: KD.RED, gable: style.gable, shop: style.shop ? 1 : .3, seed: style.seed, end: s.goal + 60, skip: (x, z) => roadAt(x, z) || L.deep(x, z) > -.3 || lived(x, z) < .25 && R() < .8 });
    // 地圖上的房子：量出方位和長寬，擋到路線的不蓋
    const list = []; for (const t of g.tiles) for (const f of t.l.building || []) { if (f.type !== 3 || (f.tags.render_min_height || 0) > 2) continue; for (const r of f.g) { let ar = 0, cx = 0, cy = 0; const n = r.length / 2; for (let i = 0; i < n; i++) { const k = (i + 1) % n; ar += r[i * 2] * r[k * 2 + 1] - r[k * 2] * r[i * 2 + 1]; cx += r[i * 2] / n; cy += r[i * 2 + 1] / n; } if (ar <= 0 || cx < 0 || cy < 0 || cx >= 1 || cy >= 1) continue; const p = []; for (let i = 0; i < n; i++) p.push(F.from((t.i + r[i * 2]) / t.n, (t.j + r[i * 2 + 1]) / t.n)); list.push([p, f.tags.render_height || 0]); } }
    const homes = []; for (const [p, h] of list) { const [mx, mz] = p.reduce((v, q) => [v[0] + q[0] / p.length, v[1] + q[1] / p.length], [0, 0]); if (abs(mx) > half || mz < L.z0 + 15 || mz > L.end - 15) continue; let b = [1e9]; for (let i = 0; i < min(p.length, 24); i++) { const q = p[(i + 1) % p.length], dx = q[0] - p[i][0], dz = q[1] - p[i][1], l = hypot(dx, dz); if (l < 1.5) continue; const a = atan2(-dz, dx), c = cos(a), k = sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const e of p) { const u = e[0] * c - e[1] * k, v = e[0] * k + e[1] * c; u0 = min(u0, u); u1 = max(u1, u); v0 = min(v0, v); v1 = max(v1, v); } const A = (u1 - u0) * (v1 - v0); if (A < b[0]) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; b = [A, u * c + v * k, -u * k + v * c, a, u1 - u0, v1 - v0]; } } if (b[0] < 14 || b[0] > 9000) continue; const [, x, z, a, w, d] = b, t = trk(z), rim = (abs(cos(a)) * w + abs(sin(a)) * d) / 2, gap = abs(x - t[0]) - rim - t[2]; if (!o.air && gap < (town ? 9 : 1) || L.deep(x, z) > -.3) continue; homes.push([gap, x, z, a, min(w, 60), min(d, 60), h]); }
    homes.sort((a, b) => a[0] - b[0]); for (const [gap, x, z, a, w, d, h] of homes.slice(0, 3200)) { if (used(x, z)) continue; const tall = h > 6 ? min(h, 60) : (town ? (w * d < 220 ? 1 + floor(R() * 2.4) : 2 + floor(R() * 2)) : w * d < 160 ? 1 : 1 + floor(R() * 1.6)) * 2.8 + .5; house(L, R, style, x, z, a, w, d, tall); if (gap < 1.4 && !o.air) L.sides[x > trk(z)[0] ? 1 : 0].push([z - w / 2, z + w / 2]); } for (const l of L.sides) l.sort((a, b) => a[0] - b[0]);
    // 地圖沒畫房子、看起來卻有人住的地方：沿著每條街兩邊補，靠街一排，後面再疊一兩排。這一帶的房子大多畫好了就不補
    const lots = []; let done = 0; if (kind !== 'surf') for (const t of g.tiles) for (const f of ways(t.l)) { if (f.tags.class === 'motorway' || f.tags.class === 'track' || f.tags.class === 'path' && !town) continue; const wide = WIDE[f.tags.class] / 2 + .8; for (const r of f.g) for (let i = 2, at = R() * 6; i < r.length; i += 2) {
      const [ax, az] = F.from((t.i + r[i - 2]) / t.n, (t.j + r[i - 1]) / t.n), [bx, bz] = F.from((t.i + r[i]) / t.n, (t.j + r[i + 1]) / t.n), l = hypot(bx - ax, bz - az); if (l < .5) continue; const ux = (bx - ax) / l, uz = (bz - az) / l;
      for (; at < l; at += 6 + R() * 5) for (const e of [-1, 1]) { const x = ax + ux * at, z = az + uz * at, X = x - uz * e * (wide + 5), Z = z + ux * e * (wide + 5); if (abs(X) > half || Z < L.z0 + 15 || Z > L.end - 15 || lived(X, Z) < .45) continue; const q = cellAt(X, Z) * 4; if ([0, 5, -5, 5 * NX, -5 * NX].some((o) => way[q + o * 4 + 1] > 100)) done++; else lots.push([x, z, ux, uz, e, wide]); } at -= l;
    } }
    if (done < lots.length * .8) for (const [x0, z0, ux, uz, e, wide] of lots) for (let row = 0, off = wide; row < 3 && R() < .95 - row * .25; row++) { const w = 5.5 + R() * 4, d = 6 + R() * 4, k = off + d / 2, x = x0 - uz * e * k, z = z0 + ux * e * k, q = trk(z); off += d + 1.5 + R() * 3; if (abs(x) > half || abs(x - q[0]) < q[2] + (town ? 12 : 7) || used(x, z) || used(x + ux * w * .4, z + uz * w * .4) || used(x - ux * w * .4, z - uz * w * .4) || roadAt(x, z) || L.deep(x, z) > -.3 || lived(x, z) < .45 || L.n(x, z, 4)[1] < .62) continue; house(L, R, style, x, z, atan2(-uz, ux), w, d, (1 + floor(R() * 2.7)) * 2.8 + .5); }
    if (s.marks.some((m) => m.k === 'steps') && !town) Q.steps(L, R);
    // 樹：高度、緯度決定長什麼；真的有林子的地方才種
    const hot = abs(P.lat) < 25, cold = (y) => y > tl * (hot ? .55 : .42), pick = (y) => (cold(y) ? [KD.PINE, KD.FIR2, KD.PINE2, KD.FIR] : hot && y < 900 ? [KD.OAK, KD.OAK2, KD.PALM, KD.OAK] : y > tl * .28 ? [KD.CEDAR, KD.OAK2, KD.PINE2, KD.OAK] : [KD.OAK, KD.OAK2, KD.OAK, KD.PINE2]);
    const plant = (n, wide, clear, mixOf, big) => { for (let i = 0; i < n; i++) { const z = L.z0 + 12 + R() * (len - 24), t = trk(z), e = R() < .5 ? -1 : 1, x = o.air ? (R() * 2 - 1) * half : t[0] + e * (t[2] + clear + R() ** 1.6 * wide); if (abs(x) > half || kind === 'dive' && hypot(x, z) < 26) continue; const wd = L.mk(x, z, 3); if (R() > wd * 1.25 - .05) continue; const y = L.h(x, z); if (y > (big ? tl - R() * 160 : tl + 100 + R() * 350) || L.n(x, z, 2)[1] < .57 || L.deep(x, z) > -.3 || used(x, z) || big && (used(x - 2.5, z) || used(x + 2.5, z) || used(x, z - 2.5) || used(x, z + 2.5)) && R() < .85 || roadAt(x, z) || s.water?.y === 0 && y < 2) continue; const l = mixOf(y), k = l[floor(R() * l.length)], thin = sm(tl - 260, tl, y) * .45, h = (k.h[0] + R() * R() * (k.h[1] - k.h[0])) * (1 - thin), w = h * (k.w || 1) * (.85 + R() * .4); L.put(k.k, x, y - (big ? .15 : .06), z, R() * 6.28, w, h, w, mix(k.c, k.d, R()), big ? w * .3 : 0, R()); if (big && !o.air && abs(x - t[0]) < t[2] + 16) L.solids.push([x, z, max(.22, h * .02), 0, h]); } };
    plant(o.air ? 26000 : 15000, half * .95, kind === 'snow' ? 3.5 : 2.4, pick, true); if (kind !== 'snow') plant(o.air ? 7000 : 11000, 80, .8, (y) => (cold(y) ? [KD.SHRUB, KD.BUSH, KD.SHRUB] : dry ? [KD.SHRUB] : [KD.FERN, KD.BUSH, KD.SHRUB, KD.LEAF]), false); if (!town && kind !== 'surf') Q.rocks(L, R, { n: kind === 'dive' ? 300 : 900, s: [.4, 4], clear: 1.6, far: 200 });
    if (kind === 'kayak') Q.stones(L, R, { s: [1, 3], gap: [14, 40], c: [.5, .5, .5] });
  }
  function house(L, R, st, x, z, a, w, d, h) { let y = 1e9; for (const u of [-.5, .5]) for (const v of [-.5, .5]) y = min(y, L.h(x + cos(a) * u * w + sin(a) * v * d, z - sin(a) * u * w + cos(a) * v * d)); y -= .5; const H = min(62, L.h(x, z) + h - y), c = mix(st.wall[floor(R() * st.wall.length)], [.5, .48, .45], .08 + R() * .32); L.put('wall', x, y, z, a, w, H, d, c, 0, R() * (st.seed || 1)); L.stamp(x, z, a, w, d, H); if (R() < st.gable) L.put('roof', x, y + H - .02, z, d > w ? a + PI / 2 : a, max(w, d) + .8, 1.1 + min(w, d) * .17, min(w, d) + .8, st.tile[floor(R() * st.tile.length)], 0, R()); else L.put('plain', x, y + H, z, a, w + .15, .45, d + .15, mix(c, [.4, .4, .4], .4), 0, R()); }

  // ── 選地點 ──
  // 名字、圖示、緯度、經度、適合哪些運動（b 板、c 下坡車、m 摩托車、k 划槳、s 衝浪、w 飛鼠裝、d 跳傘）、其他
  const SPOTS = [
    ['玉山', '⛰️', 23.47, 120.9573, 'cmwd'], ['合歡山', '🏔️', 24.1436, 121.2725, 'bcm', { snow: true }], ['太魯閣', '🪨', 24.174, 121.562, 'kwd'], ['九份', '🏮', 25.1089, 121.8443, 'bcm', { town: true }], ['秀姑巒溪', '🛶', 23.4886, 121.456, 'k'], ['墾丁佳樂水', '🏄', 21.9876, 120.8466, 's'], ['宜蘭外澳', '🌊', 24.88, 121.8436, 's'], ['日月潭', '🏞️', 23.858, 120.916, 'd'],
    ['富士山', '🗻', 35.3606, 138.7274, 'bcmwd', { snow: true }], ['馬特洪峰', '🏔️', 45.9763, 7.6586, 'bwd', { snow: true }], ['艾格峰', '🧗', 46.5776, 8.0053, 'bw', { snow: true }], ['優勝美地', '🌲', 37.734, -119.6377, 'cwd'], ['大峽谷', '🏜️', 36.064, -112.0897, 'cmwd'], ['挪威精靈之牆', '🌄', 62.4833, 7.7333, 'wd'], ['里約', '⛱️', -22.9519, -43.2105, 'cmd'],
    ['聖托里尼', '🏛️', 36.4166, 25.4324, 'bcm', { town: true }], ['瓦爾帕萊索', '🎨', -33.0513, -71.6182, 'bcm', { town: true }], ['瓜納華托', '🌈', 21.017, -101.254, 'bcm', { town: true }], ['索查河', '🌿', 46.337, 13.552, 'k'], ['桂林灕江', '🎋', 24.923, 110.52, 'kd'], ['納扎雷', '🌊', 39.605, -9.085, 's', { face: 6 }], ['夏威夷北岸', '🌺', 21.665, -158.053, 's', { face: 4 }], ['波拉波拉', '🏝️', -16.5432, -151.7352, 'd'],
  ].map(([name, icon, lat, lon, fit, o]) => ({ name, icon, lat, lon, fit, ...o })), CODE = { board: 'b', mtb: 'c', moto: 'm', kayak: 'k', surf: 's', wing: 'w', dive: 'd', hunt: 'c' };
  let dlg = null, done = null; const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s) e.textContent = s; return e; };
  function choose(p) { const q = (root.Who?.get('geo', []) || []).filter((o) => o.name !== p.name), v = { name: p.name, icon: p.icon, lat: p.lat, lon: p.lon, town: p.town, snow: p.snow, sea: p.sea, face: p.face }; root.Who?.set('geo', [v, ...q].slice(0, 6)); dlg.close(); done(v); }
  function open(id, cb) {
    done = cb; if (!dlg) {
      dlg = el('dialog'); dlg.id = 'geodlg'; const css = el('style', '', '#geodlg{width:min(92vw,860px);max-width:none;padding:18px 22px}#geodlg h2{font-size:24px}#geodlg .g{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}#geodlg button{font-size:16px;border-radius:10px;border-width:2px;padding:9px 10px}#geodlg .g.two{grid-template-columns:1fr 1fr}#geodlg .g button{text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#geodlg form{display:flex;gap:8px}#geodlg input{flex:1;font-size:16px;padding:8px 12px;border-radius:10px}#geodlg small{display:block;color:#b8a8dc;font-size:13px;line-height:1.6}#geodlg .n{color:#ffb8a0;min-height:1.6em;font-size:15px}'); document.head.append(css);
      dlg.append(el('h2', '', '🌏 選一個真實的地方'), el('div', 'g'), el('form'), el('p', 'n'), el('div', 'row'), el('small', '', '照真實地形、水域、街道和房屋蓋出來，第一次要下載約 2～8 MB，之後存在這台電腦。只會送出地圖編號和你打的地名。'), el('small', '', `${CREDIT}　地名：Photon、Open-Meteo／GeoNames（CC BY 4.0）`)); document.body.append(dlg); dlg.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -wide(), ArrowDown: wide() }[e.code]; if (d && (e.target.tagName !== 'INPUT' || abs(d) > 1)) { e.preventDefault(); root.Hub.move(dlg, d); } };
      const f = dlg.querySelector('form'), q = el('input'), b = el('button', '', '搜尋'); q.placeholder = '打地名（阿里山、Interlaken），或貼座標、Google 地圖網址'; q.setAttribute('aria-label', '地名'); f.append(q, b); f.onsubmit = (e) => { e.preventDefault(); if (q.value.trim()) search(q.value.trim()); };
      const r = dlg.querySelector('.row'), me = el('button', '', '📍 用我的位置'), x = el('button', '', '取消'); me.type = x.type = 'button'; r.append(me, x); x.onclick = () => dlg.close(); me.onclick = () => { note('會問你要不要分享位置。只用來下載那附近的地圖，地圖伺服器看得到大概在哪一帶。'); navigator.geolocation.getCurrentPosition((g) => choose({ name: '我的位置', icon: '📍', lat: +g.coords.latitude.toFixed(3), lon: +g.coords.longitude.toFixed(3) }), () => note('拿不到位置，直接打地名也可以。'), { timeout: 15000 }); };
    }
    note(''); const old = (root.Who?.get('geo', []) || []).filter((p) => !SPOTS.some((s) => s.name === p.name)); list([...SPOTS.filter((p) => p.fit.includes(CODE[id])), ...old].slice(0, 16)); dlg.showModal(); dlg.querySelector('.g button')?.focus();
  }
  const note = (s) => { dlg.querySelector('.n').textContent = s; };
  const wide = () => (dlg.querySelector('.g.two') ? 2 : 4);
  function list(l, two) { dlg.querySelector('.g').classList.toggle('two', !!two); dlg.querySelector('.g').replaceChildren(...l.map((p) => { const b = el('button', '', `${p.icon} ${p.note || p.name}`); b.type = 'button'; b.title = p.note || p.name; b.onclick = () => choose(p); return b; })); }
  // 找地名：先問 Photon，連不上改問 Open-Meteo（GeoNames）；貼座標或 Google 地圖網址就直接去
  const LIVE = ['city', 'town', 'village', 'suburb', 'hamlet', 'neighbourhood', 'quarter'], face = (k) => ({ peak: '⛰️', volcano: '🌋', beach: '🏖️', river: '🏞️', water: '🏞️' }[k] || (LIVE.includes(k) ? '🏘️' : '📍'));
  async function photon(s) { const r = await get(`${FIND}?limit=12&q=${encodeURIComponent(s)}${/[\u3400-\u9fff]/.test(s) ? '&lang=default' : ''}` /* 打中文就用當地寫法，才不會搜「阿里山」卻列出 Alishan */, { type: 'json', keep: 2592e6 }); return (r?.features || []).map((f) => { const p = f.properties, k = p.osm_value, [lon, lat] = f.geometry.coordinates; return { name: p.name || s, note: [p.name, p.city || p.county, p.state, p.country], icon: face(k), lat, lon, town: k !== 'hamlet' && LIVE.includes(k) || p.osm_key === 'highway' }; }); }
  async function names(s) { const r = await get(`${NAMES}?count=12&language=zh&format=json&name=${encodeURIComponent(s)}`, { type: 'json', keep: 2592e6 }); return (r?.results || []).map((p) => { const c = p.feature_code || '', k = /^PPL/.test(c) ? 'town' : /^(MT|PK|HLL)/.test(c) ? 'peak' : /^VLC/.test(c) ? 'volcano' : /^BCH/.test(c) ? 'beach' : /^(STM|LK|FLLS|CNYN)/.test(c) ? 'river' : ''; return { name: p.name, note: [p.name, p.admin1?.split(' or ')[0], p.country], icon: face(k), lat: p.latitude, lon: p.longitude, town: k === 'town' }; }); }
  async function search(s) {
    const m = s.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/) || s.match(/(-?\d{1,2}(?:\.\d+)?)\s*[,，]\s*(-?\d{1,3}(?:\.\d+)?)/); if (m && abs(m[1]) < 80 && abs(m[2]) <= 180) return choose({ name: `${(+m[1]).toFixed(3)}, ${(+m[2]).toFixed(3)}`, icon: '📍', lat: +m[1], lon: +m[2] });
    note('搜尋中…'); try { const l = await photon(s).catch(() => names(s)); if (!l.length) return note('找不到，換個寫法試試'); for (const p of l) p.note = p.note.filter((v, i, a) => v && a.indexOf(v) === i).join('，'); note('選一個：'); list(l.filter((p, i) => l.findIndex((q) => q.note === p.note) === i), true); dlg.querySelector('.g button').focus(); } catch (e) { note(e.message); }
  }
  // 視窗開著的時候，手把的方向和確認都給它
  function event(e) { if (!dlg?.open) return false; if (e.from) { if (e.type === 'nav') root.Hub.move(dlg, e.dir || e.dy * wide()); else if (['confirm', 'trigger'].includes(e.type) && dlg.contains(document.activeElement)) document.activeElement.click(); else if (e.type === 'back') dlg.close(); } return true; }

  root.Geo = { get on() { return !!dlg?.open; }, spots: SPOTS, open, event, build };
})(window);
