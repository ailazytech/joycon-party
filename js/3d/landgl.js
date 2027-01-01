// 自然地形的著色器。land.js 會用到：CALC（生成高度、預算日照）、VIEW（地面、水、植物、雲、天候）、BAKE（預拍遠景的樹）
(function (root) {
  'use strict';
  const NX = 512, NZ = 2048, NF = 512, M = 96, NW = 16;
  // T 的每一格放什麼：
  // 0 近圖原點、格距、最細的格子；1 遠圖原點、格距、河床深；2 左右坡度、變化、飽和；3 起伏大小、頻率、山高、頻率（2、3 生成完就改放別的：2 是雲影多深、山壁多綠）；4 種子、海面、水的種類（1 河湖、2 海、3 都有）、路的種類（0 土、1 雪道、2 石板、3 沒有路）
  // 5 雪線、雪量、樹線、草高；6 岩、林木濃度；7 土甲、有沒有衛星照片；8 土乙、路半寬；9 路、濕；10 雲高、厚、濃、風；11 雲霧色、下不下雨；12 空氣濃度、終點後沉多深、林木多遠才用塗的、夜燈；13 風、（生成：高山從多遠開始）、（生成：遠處留幾成坡）白茫茫、天候
  // 14 鏡頭速度、海浪大小；15 太陽、天空轉幾度；16 水的散射色、混濁；17 水每公尺吸收多少、天空亮度；18～26 天空的環境光（球諧函數）；27 材質：大岩、細岩、土甲、土乙；28 路、雪、水底、水紋；29 牆、磚、瓦、樹皮一；30 樹皮二、細岩平均色的倒數；31～34 對應的頻率（34 還有樹皮二）
  // 34 後三格：大岩平均色的倒數；35 地面反光、天空從多低開始取（高山看不到地平線的霧帶）；36 痕跡圖原點、1/大小、深淺；37 近樹到多遠、風向、陣風；38 雪、路的粗糙；39 地面細微起伏（路外、路上）；40～55 海浪（kx、kz、高、角速度）；56～59 相位；60 水底；61 牆；62 磚；63 瓦（各材質的顏色倍率）；64 遠景樹片各涵蓋多寬；65 草的顏色、乾草多少；66～67 其餘樹片的寬度、土甲亮度的倒數
  const HEAD = /* wgsl */`
@group(0) @binding(1) var<uniform> T: array<vec4f, 70>;
`, CALC = /* wgsl */`
${HEAD}
@group(0) @binding(0) var<storage, read> trk: array<vec4f>;
@group(0) @binding(2) var hOut: texture_storage_2d<r32float, write>;
@group(0) @binding(3) var hIn: texture_2d<f32>;
@group(0) @binding(5) var hFar: texture_2d<f32>;
@group(0) @binding(6) var<uniform> W: vec4f; // 這張的原點、格距
@group(0) @binding(7) var tall: texture_2d<f32>; // 樹冠、房子有多高
@group(0) @binding(8) var pkT: texture_2d<f32>; // 真實山脈的高程（0～1），鋪滿整張遠圖
fn cr(t: f32) -> vec4f { let a = t * t; let b = a * t; return vec4f(-.5 * t + a - .5 * b, 1. - 2.5 * a + 1.5 * b, .5 * t + 2. * a - 1.5 * b, -.5 * a + .5 * b); }
// 遠山：真的山脈。o 的三個位元是左右翻、前後翻、轉九十度，同一組資料可以給好幾個場景用
fn dem(p: vec2f, o: u32) -> f32 {
  var q = (p - T[1].xy) / T[1].z; if ((o & 1u) > 0u) { q.x = 511. - q.x; } if ((o & 2u) > 0u) { q.y = 511. - q.y; } if ((o & 4u) > 0u) { q = q.yx; } let i = vec2i(floor(q)); let f = q - floor(q); let u = cr(f.x); let v = cr(f.y); var h = 0.;
  for (var y = 0; y < 4; y++) { for (var x = 0; x < 4; x++) { h += textureLoad(pkT, clamp(i + vec2i(x, y) - 1, vec2i(0), vec2i(511)), 0).r * u[x] * v[y]; } } return h;
}
fn hh(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn nn(p: vec2f) -> f32 { let i = floor(p); let f = p - i; let u = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hh(i), hh(i + vec2f(1, 0)), u.x), mix(hh(i + vec2f(0, 1)), hh(i + vec2f(1, 1)), u.x), u.y); }
fn nd(p: vec2f) -> vec3f { let i = floor(p); let f = p - i; let u = f * f * f * (f * (f * 6. - 15.) + 10.); let du = 30. * f * f * (f * (f - 2.) + 1.); let a = hh(i); let b = hh(i + vec2f(1, 0)); let c = hh(i + vec2f(0, 1)); let d = hh(i + vec2f(1, 1)); let k = a - b - c + d; return vec3f(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2f(b - a, c - a) + k * u.yx)); }
const R = mat2x2f(.8, .6, -.6, .8);
fn fb(p0: vec2f, n: i32) -> f32 { var p = p0; var a = .5; var s = 0.; for (var i = 0; i < n; i++) { s += a * nn(p); p = R * p * 2.03 + 17.; a *= .5; } return s; }
// 山：坡越陡，細節越少（像被水沖過），稜線自然變尖、谷地平滑
fn er(p0: vec2f, n: i32) -> f32 { var p = p0 + (vec2f(fb(p0 * .7 + 3., 3), fb(p0 * .7 + 11., 3)) - .45) * .9; var a = 0.; var b = 1.; var d = vec2f(0.); for (var i = 0; i < n; i++) { let q = nd(p); let v = q.x * 2. - 1.; let r = 1. - abs(v); let k = select(.2, .62, i < 4); d += mix(q.yz, -4. * r * sign(v) * q.yz, k) * .62; a += b * mix(q.x, r * sqrt(r), k) / (1. + dot(d, d)); b *= .5; p = R * p * 2.; } return a; }
fn tk(z: f32) -> vec4f { let n = f32(arrayLength(&trk)); let q = clamp((z - T[0].y) / T[0].z, 0., n - 1.001); let i = u32(q); return mix(trk[i], trk[i + 1u], q - f32(i)); }
// 環礁：中間一座島、淺淺的潟湖、外圍一圈礁石和小沙洲，再出去就是深海
fn atoll(p: vec2f, R0: f32) -> f32 {
  let q0 = vec2f(p.x - tk(0.).x, p.y); let q = q0 + (vec2f(fb(q0 * .0031 + 3., 4), fb(q0 * .0031 + 19., 4)) - .47) * 230.; let r = length(q * vec2f(1., .74)); let an = atan2(q.y, q.x);
  var y = mix(-6.5 - 5. * nn(q0 * .009 + 2.), -58., smoothstep(R0 + 40., R0 + 300., r)) + 15.5 * (1. - smoothstep(70., 235., r)); y += exp(-pow((r - R0) / 44., 2.)) * smoothstep(.3, .52, nn(vec2f(an * 2.3 + 9., 1.7))) * (7. + 5.5 * smoothstep(.52, .7, nn(q0 * .0075 + 11.)));
  // 旁邊的島鏈：有的是只剩一圈的環礁，有的是長滿林子的火山島
  const IS = array<vec4f, 9>(vec4f(-1500., 1750., 620., 1.), vec4f(1250., 2500., 430., 0.), vec4f(-420., 3650., 760., 1.), vec4f(2700., 4300., 980., 1.), vec4f(-3300., 3500., 520., 0.), vec4f(-2300., 5600., 1150., 1.), vec4f(1900., -300., 360., 0.), vec4f(-2050., -650., 560., 1.), vec4f(900., 6100., 640., 0.));
  for (var i = 0; i < 9; i++) { let s = IS[i]; let a = p - s.xy; let l0 = length(a); if (l0 > s.z * 1.9) { continue; } let f = f32(i) * 7.3; let b = a + (vec2f(fb(a * 1.7 / s.z + f, 4), fb(a * 1.7 / s.z + f + 19., 4)) - .47) * s.z * .95; let l = length(b * vec2f(1., .8)) / s.z; var h = mix(-4.5 - 6. * nn(a * .006 + f), -58., smoothstep(.72, 1.15, l)); h += exp(-pow((l - .74) / .07, 2.)) * smoothstep(.36, .56, nn(vec2f(atan2(b.y, b.x) * 2.1 + 9., f))) * 9.; let c = smoothstep(.46, .1, l); h += s.w * (smoothstep(.5, .34, l) * 11. + c * (.35 + .9 * er(a * 1.5 / s.z + f, 8)) * s.z * .42) + (1. - s.w) * exp(-pow((l - .3) / .16, 2.)) * smoothstep(.45, .62, nn(a * 3.4 / s.z + f)) * 10.; y = max(y, h); }
  let land = smoothstep(-9., -1., y); return y + (fb(q0 * .021 + 7., 5) - .48) * (3. + 5. * land) + smoothstep(.62, .8, nn(q0 * .034 + 5.)) * 3.2 * smoothstep(-3., -6., y) * step(y, -3.);
}
// 真實地點：高程資料幾公尺到十幾公尺一格（T[3] 記細到哪），更細的起伏照坡度補上去；路的兩邊挖填成平台
fn ras(q0: vec2f) -> f32 { let m = vec2f(textureDimensions(pkT)) - 1.; let q = clamp(q0, vec2f(0.), m); let i = vec2i(floor(q)); let f = q - floor(q); let u = cr(f.x); let v = cr(f.y); var h = 0.; for (var y = 0; y < 4; y++) { for (var x = 0; x < 4; x++) { h += textureLoad(pkT, clamp(i + vec2i(x, y) - 1, vec2i(0), vec2i(m)), 0).r * u[x] * v[y]; } } return h; }
fn real(p: vec2f) -> f32 {
  let near = W.z < T[1].z * .5; let on = f32(near); let o = select(T[1].xyz, vec3f(T[0].xy, T[0].z), near); let q = (p - o.xy) / o.z; let e = max(6. / o.z, 1.); let h0 = ras(q); let g = vec2f(ras(q + vec2f(e, 0.)) - ras(q - vec2f(e, 0.)), ras(q + vec2f(0., e)) - ras(q - vec2f(0., e))) / (2. * e * o.z); let sl = length(g); let sd = T[4].x * 13.7; let am = mix(1., T[3].x, on); let fr = mix(1., T[3].y, on);
  let t = tk(p.y); let s = abs(p.x - t.x); let d = max(s - t.z, 0.); let zz = p.y - T[0].y; let cut = T[2].w * on * step(0., zz) * smoothstep(0., 40., f32(arrayLength(&trk)) * T[0].z - zz); let dry = smoothstep(.2, 4., h0 - T[4].y) * mix(1., smoothstep(0., 24., d), cut); let steep = smoothstep(.7, 1.15, sl) * on * am;
  let ly = h0 / 23. + (fb(p * .004 + 5., 4) - .5) * 11. + nn(p * .05 + 3.) * .7; let ledge = (floor(ly) + smoothstep(.45, 1., fract(ly)) - ly + .5) * 23. * smoothstep(.42, .85, nn(p * .0065 + 21.) * .7 + nn(vec2f(ly * .37, 3.)) * .45); let gul = (.5 - abs(nn(p * .037 * fr + sd) * 2. - 1.)) * 9. + (.5 - abs(nn(p * .11 * fr + sd) * 2. - 1.)) * 3.5;
  let bump = (fb(p * .021 * fr + sd * 3., 6) - .49) * (1.2 + 11. * min(sl, 1.1)) * am + (fb(p * .13 + 9., 4) - .47) * mix(.5, 1.1, am);
  return mix(h0 + (bump + (ledge * .55 + gul) * steep) * dry, t.y, cut * smoothstep(select(9., 16., T[1].w > 0.), .3, d)) + on * (max(t.w - 1., 0.) * smoothstep(t.z + .7, t.z - .5, s) - T[1].w * (1. - pow(min(s / max(t.z, .1), 1.), 2.)));
}
fn H(p: vec2f) -> f32 {
  if (W.w > 0.) { return atoll(p, W.w); } if (W.w < -99.) { return real(p); }
  let t = tk(p.y); let d = p.x - t.x; let s = abs(d); let o = max(s - t.z, 0.); let sd = T[4].x * 13.7; let lo = fb(p * .0035 + sd, 3) - .45; let k = select(T[2].x, T[2].y, d > 0.) + lo * T[2].z;
  let wall = k * T[2].w * (1. - exp(-o / T[2].w)); let far = smoothstep(T[13].y * .12, T[13].y, o); let gone = p.y - T[0].y - f32(arrayLength(&trk)) * T[0].z; let past = smoothstep(0., 900., max(T[0].y - p.y, gone)); let bed = T[1].w * (1. - pow(min(s / t.z, 1.), 2.));
  // 岩壁：一階一階的岩層和直的溝槽，只長在陡的地方
  let steep = smoothstep(.62, 1.1, abs(k)) * smoothstep(2., 14., o) * smoothstep(14., 5., W.z); let y0 = t.y + wall; let ly = y0 / 23. + (fb(p * .004 + 5., 4) - .5) * 15. + nn(p * .05 + 3.) * .7; let ledge = (floor(ly) + smoothstep(.45, 1., fract(ly)) - ly + .5) * 23. * smoothstep(.42, .85, nn(p * .0065 + 21.) * .7 + nn(vec2f(ly * .37, 3.)) * .45); let gul = (abs(nn(vec2f(p.y * .045, p.x * .012) + sd) * 2. - 1.) - .5) * 16. + (abs(nn(vec2f(p.y * .13, p.x * .03) + sd) * 2. - 1.) - .5) * 5.;
  let bump = (fb(p * T[3].y + sd * 3., 6) - .49) * 2. * T[3].x * smoothstep(0., 26., o) + (fb(p * .13 + 9., 4) - .47) * 1.1 * smoothstep(0., 4., o) + (ledge * .62 + gul) * steep;
  var pk = 0.; if (W.w < 0.) { let v = dem(p, u32(-W.w) - 1u); pk = v - T[3].w + (fb(p * .0075 + sd, 5) - .48) * .055 * (.35 + v) * smoothstep(20., 8., W.z); } else { pk = er(p * T[3].w + sd * 7., 10) - .25; } pk *= T[3].z * max(far, past); let lip = exp(-pow((s - t.z - .8) / 1., 2.)) * .22 * step(T[1].w, 0.);
  let ramp = max(t.w - 1., 0.) * smoothstep(t.z + .7, t.z - .5, s); var out = T[12].y * smoothstep(-260., 420., gone); if (T[14].x > 0.) { let q = smoothstep(150., -260., d); pk *= 1. - q; out += 30. * q; } // 只有右邊是陸地，左邊是外海
 
  return t.y + wall * mix(1., T[13].z, far) + bump + pk * (1. - smoothstep(-1500., 200., gone) * step(.5, T[12].y)) + lip - bed + ramp - out;
}
@compute @workgroup_size(8, 8) fn heights(@builtin(global_invocation_id) g: vec3u) { let p = W.xy + vec2f(g.xy) * W.z; textureStore(hOut, g.xy, vec4f(H(p), 0., 0., 0.)); }
fn at(i: vec2i) -> f32 { let m = vec2i(textureDimensions(hIn)) - 1; return textureLoad(hIn, clamp(i, vec2i(0), m), 0).r; }
fn bil(t: texture_2d<f32>, q: vec2f) -> f32 { let m = vec2f(textureDimensions(t)) - 2.; let c = clamp(q, vec2f(0.), m); let i = vec2i(c); let f = c - floor(c); return mix(mix(textureLoad(t, i, 0).r, textureLoad(t, i + vec2i(1, 0), 0).r, f.x), mix(textureLoad(t, i + vec2i(0, 1), 0).r, textureLoad(t, i + vec2i(1, 1), 0).r, f.x), f.y); }
@vertex fn full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4. - 1., f32(i >> 1u) * 4. - 1., 0., 1.); }
struct LO { @location(0) n: vec4f, @location(1) c: vec4f } // 法線 xz、山影、凹處明暗；另一張：樹和房子的影子
@fragment fn light(@builtin(position) q0: vec4f) -> LO {
  let g = vec2u(q0.xy); let dm = vec2f(textureDimensions(hIn)); let i = vec2i(g); let h = at(i); let n = normalize(vec3f(at(i - vec2i(1, 0)) - at(i + vec2i(1, 0)), 2. * W.z, at(i - vec2i(0, 1)) - at(i + vec2i(0, 1))));
  // 往太陽方向走，看有沒有山、樹、房子擋住；差一點點擋到的地方是半影
  let sun = T[15].xyz; let p = vec3f(W.x + f32(g.x) * W.z, h + W.z * .35, W.y + f32(g.y) * W.z); var l = 1.; var c = 1.; var s = W.z * 1.3; for (var k = 0; k < 56; k++) { let q = p + sun * s; let u = (q.xz - W.xy) / W.z; var y = 0.; if (all(u > vec2f(0.)) && all(u < dm - 1.)) { y = bil(hIn, u); if (k < 32 && W.z < 5.) { let t = textureLoad(tall, vec2i(u + .5), 0).r * 51.; if (t > .4) { c = min(c, max(clamp((q.y - y - t) * .8 + .5, 0., 1.), .1)); } } } else { y = bil(hFar, (q.xz - T[1].xy) / T[1].z); } l = min(l, clamp((q.y - y) / (s * .05) + .5, 0., 1.)); if (l <= 0.) { break; } s *= 1.12; }
  var ao = 0.; for (var k = 0; k < 14; k++) { let a = f32(k) * 2.4; let r = 1.5 + f32(k) * 1.4; let o = vec2i(vec2f(cos(a), sin(a)) * r); ao += clamp((at(i + o) - h) / (length(vec2f(o)) * W.z + .01) - (-n.x * f32(o.x) - n.z * f32(o.y)) / max(n.y * length(vec2f(o)), .01) * .5, 0., 1.); }
  var shut = 0.; if (W.z < 5.) { for (var a = -2; a <= 2; a++) { for (var b = -2; b <= 2; b++) { shut += min(textureLoad(tall, clamp(i + vec2i(a, b), vec2i(0), vec2i(dm) - 1), 0).r * 8., 1.); } } }
  return LO(vec4f(n.x * .5 + .5, n.z * .5 + .5, l * l * (3. - 2. * l), clamp(1. - ao / 14. * 1.5, .25, 1.) * (1. - shut / 25. * .45)), vec4f(c));
}`;
  // 天空、環境光、反射：都查同一張實拍天空
  const LIT = /* wgsl */`
const PI = 3.14159265;
fn rs(d: vec3f) -> vec3f { let c = cos(T[15].w); let s = sin(T[15].w); return vec3f(c * d.x - s * d.z, d.y, s * d.x + c * d.z); }
fn skuv(d: vec3f) -> vec2f { let q = rs(d); return vec2f(atan2(q.x, q.z) / 6.2831853 + .5, acos(clamp(q.y, 0., 1.)) / 1.5707963 * T[35].w); }
fn undo(c: vec3f) -> vec3f { let e = pow(max(c, vec3f(0.)), vec3f(2.2)); return e / max(vec3f(1.) - e, vec3f(.012)) / 3. * T[17].w; }
fn pano(d: vec3f, lod: f32) -> vec3f { return undo(textureSampleLevel(skT, pan, skuv(d), max(lod - 1., 0.)).rgb); }
fn skyLow(d: vec3f, rough: f32) -> vec3f { return pano(vec3f(d.x, max(d.y, .02), d.z), 1. + rough * 6.); }
fn amb(n0: vec3f) -> vec3f { let n = rs(n0); return max(T[18].rgb + T[19].rgb * n.y + T[20].rgb * n.z + T[21].rgb * n.x + T[22].rgb * n.x * n.y + T[23].rgb * n.y * n.z + T[24].rgb * (3. * n.z * n.z - 1.) + T[25].rgb * n.x * n.z + T[26].rgb * (n.x * n.x - n.y * n.y), vec3f(0.)) * T[17].w + T[35].rgb * (.62 - .38 * n0.y); }
// 遠處的海：浪已經小到看不見，變成一片會散射的鏡子
fn farsea(r: vec3f) -> vec3f { let nv = max(-r.y, 0.); let F = .02 + .98 * p5(sqrt(nv * nv + .045)); let R = normalize(vec3f(r.x, nv + .17, r.z)); let up = amb(vec3f(0., 1., 0.)); let h = normalize(U.sun.xyz - r); return mix(T[16].rgb * (up + U.sunCol.rgb * .22), pano(R, 4.), F) + U.sunCol.rgb * min(exp((h.y * h.y - 1.) / (h.y * h.y * .055)) * .5, 3.) * F; }
// 微表面反光：太陽一份、天空一份
fn gloss(n: vec3f, v: vec3f, rough: f32, f0: f32, sh: f32, ao: f32) -> vec3f {
  let r = reflect(-v, n); let a = rough * rough; let nv = max(dot(n, v), .02); let q = rough * vec4f(-1., -.0275, -.572, .022) + vec4f(1., .0425, 1.04, -.04); let k = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; let F = f0 * (-1.04 * k + q.z) + 1.04 * k + q.w; var o = pano(normalize(vec3f(r.x, abs(r.y) + .01, r.z)), rough * 7.) * max(F, 0.) * ao;
  let L = U.sun.xyz; let nl = dot(n, L); if (nl > 0. && sh > .001) { let h = normalize(v + L); let nh = max(dot(n, h), 0.); let t = nh * nh * (a * a - 1.) + 1.; let D = a * a / (PI * t * t + 1e-6); let V = .5 / (nl * (nv * (1. - a) + a) + nv * (nl * (1. - a) + a) + 1e-4); o += U.sunCol.rgb * nl * min(D * V, 60.) * (f0 + (1. - f0) * p5(max(dot(v, h), 0.))) * sh; } return o;
}
`;
  const BASE = () => root.Shaders.COMMON.replace('fn skyLow(', 'fn sky0_(').replace(/fn sky\([\s\S]*$/, '') + HEAD + /* wgsl */`
@group(0) @binding(2) var hA: texture_2d<f32>; @group(0) @binding(3) var hB: texture_2d<f32>; @group(0) @binding(4) var nA: texture_2d<f32>; @group(0) @binding(5) var nB: texture_2d<f32>; @group(0) @binding(6) var nT: texture_2d<f32>; @group(0) @binding(7) var rep: sampler; @group(0) @binding(8) var shT: texture_depth_2d; @group(0) @binding(9) var shS: sampler_comparison; @group(0) @binding(10) var mT: texture_2d<f32>; @group(0) @binding(11) var lin: sampler;
@group(0) @binding(12) var skT: texture_2d<f32>; @group(0) @binding(13) var pan: sampler; @group(0) @binding(14) var cT: texture_2d_array<f32>; @group(0) @binding(15) var oT: texture_2d_array<f32>; @group(0) @binding(16) var ani: sampler;
fn nz(p: vec2f) -> f32 { let i = floor(p); let f = p - i; return textureSampleLevel(nT, rep, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }
${LIT}
fn bil(t: texture_2d<f32>, q: vec2f) -> f32 { let m = vec2f(textureDimensions(t)) - 2.; let c = clamp(q, vec2f(0.), m); let i = vec2i(c); let f = c - floor(c); return mix(mix(textureLoad(t, i, 0).r, textureLoad(t, i + vec2i(1, 0), 0).r, f.x), mix(textureLoad(t, i + vec2i(0, 1), 0).r, textureLoad(t, i + vec2i(1, 1), 0).r, f.x), f.y); }
fn inA(p: vec2f) -> f32 { let q = (p - T[0].xy) / T[0].z; let e = min(q, vec2f(${NX}., ${NZ}.) - 1. - q); return smoothstep(3., 40., min(e.x, e.y)); }
fn uvA(p: vec2f) -> vec2f { return ((p - T[0].xy) / T[0].z + .5) / vec2f(${NX}., ${NZ}.); }
fn hgt(p: vec2f) -> f32 { let k = inA(p); if (k >= 1.) { return bil(hA, (p - T[0].xy) / T[0].z); } let f = bil(hB, (p - T[1].xy) / T[1].z); if (k <= 0.) { return f; } return mix(f, bil(hA, (p - T[0].xy) / T[0].z), k); }
fn nrm(p: vec2f) -> vec4f { let k = inA(p); var r = vec4f(0.); if (k < 1.) { r = textureSampleLevel(nB, lin, ((p - T[1].xy) / T[1].z + .5) / ${NF}., 0.); } if (k > 0.) { r = mix(r, textureSampleLevel(nA, lin, uvA(p), 0.), k); } return vec4f(r.xy * 2. - 1., r.zw); }
// 遮罩：r 主路邊緣距離（±8 公尺）、g 有水＝急流強度，沒水＝其他道路邊緣距離（±4 公尺）、b 水面比地面高多少（-3～9.75 公尺，負的是岸上）、a 林木濃度
struct Mk { sd: f32, g: f32, dep: f32, wood: f32 }
fn msk(p: vec2f) -> Mk { let k = inA(p); if (k <= 0.) { return Mk(-9., 0., -3., T[6].w); } let v = textureSampleLevel(mT, lin, uvA(p), 0.); return Mk(v.r * 16. - 8. - (1. - k) * 20., v.g * k, select((v.b * 12.75 - 3.) * k - (1. - k) * 3., v.b * 12.75 - 3., T[2].z > 0. && k > .02), mix(T[6].w, v.a, k)); } // 真實地點的湖會跨出近景，水一路鋪到邊界
// 比格子更細的起伏（窟窿、土包）。JS 有同一份，車輪真的會壓到
fn fine3(p: vec2f) -> f32 { return (nz(p * .31) - .5) * .6 + (nz(p * .83 + 7.) - .5) * .22 + (nz(p * 2.1 + 3.) - .5) * .07; }
fn fineA(sd: f32) -> f32 { return mix(T[39].x, T[39].y, smoothstep(-2.2, .4, sd)); }
fn hgf(p: vec2f) -> f32 { let h = hgt(p); let k = smoothstep(130., 50., distance(p, U.eye.xz)); if (k <= 0.) { return h; } return h + fine3(p) * fineA(msk(p).sd) * k; }
// 影子圖（鏡頭附近）：x 有沒有被擋、y 這裡算不算在範圍內
fn shade(w: vec3f, n: vec3f) -> vec2f { let q = U.sunVP * vec4f(w + n * .05, 1.); let u = q.xy * vec2f(.5, -.5) + .5; let e = min(min(u.x, u.y), min(1. - u.x, 1. - u.y)); if (e <= 0. || q.z > 1. || q.z < 0.) { return vec2f(1., 0.); } var s = 0.; for (var i = 0; i < 9; i++) { s += textureSampleCompareLevel(shT, shS, u + (vec2f(f32(i % 3), f32(i / 3)) - 1.) * .00092, q.z - .0011); } return vec2f(s / 9., smoothstep(0., .07, e)); }
// 空氣：遠山泛藍、朝太陽的方向帶暖色；雲海是一層厚度，在裡面就是白茫茫
fn mistC(r: vec3f) -> vec3f { let m = max(dot(r, U.sun.xyz), 0.); return T[11].rgb * (amb(vec3f(0., .8, 0.)) * .95 + U.sunCol.rgb * (.075 + .1 * pow(m, 5.))); }
fn rho(y: f32) -> f32 { let e = y - T[10].x; let q = select(max(e, 0.) / T[10].y, -e / max(T[39].z, 1.), e < 0. && T[39].z > 0.); return exp(-q * q * 2.); }
fn thick(y: f32) -> f32 { let e = y - T[10].x; let lo = T[39].z; if (e < 0. && lo <= 0.) { return e; } let h = select(T[10].y, lo, e < 0.); return h * .6267 * tanh(1.7 * e / h); }
// 有下緣的雲層會散成一塊一塊：谷地上空常常是開的，貼著山腰的地方最厚
fn deck(p: vec2f, gap: f32) -> f32 { let t = U.eye.w * T[10].w * .3; return nz(p * .0016 + vec2f(t * .01, 0.)) * .62 + nz(p * .0047 - vec2f(t * .02, 7.)) * .38 - .2 * smoothstep(260., 760., gap); }
// 雲影：雲飄過去，底下的山坡一塊一塊跟著變暗
fn cs(w: vec3f) -> f32 {
  if (T[2].x <= 0.) { return 1.; } let s = U.sun.xz / max(U.sun.y, .15); if (T[39].z > 0.) { if (w.y > T[10].x) { return 1.; } return 1. - T[2].x * smoothstep(.3, .52, deck(w.xz + s * (T[10].x - w.y), T[10].x - w.y)); }
  let p = w.xz + s * 1500. + T[37].yz * (T[13].x + 3.) * U.eye.w; return 1. - T[2].x * smoothstep(.47, .66, nz(p * .0013) * .66 + nz(p * .0041 + 9.) * .34);
}
fn air(c0: vec3f, w: vec3f) -> vec3f {
  let v = w - U.eye.xyz; let d = length(v); let r = v / max(d, .001); var c = c0; let e = U.eye.y;
  if (T[10].z > 0.) { let dy = w.y - e; var q = rho(e) * d; if (abs(dy) > 1.) { q = (thick(w.y) - thick(e)) / dy * d; } q *= T[10].z; if (q > .004) { var k = .5 + nz(w.xz * .03 + vec2f(U.eye.w * T[10].w, 0.)); var lit = 1.; if (T[39].z > 0.) { let s = clamp((T[10].x - e) / (dy + select(-.01, .01, dy > 0.)), 0., 1.); let u = mix(U.eye.xz, w.xz, s); let b = nz(u * .013 + 3.); k *= smoothstep(.3, .5, deck(u, T[10].x - w.y) + (b - .5) * .3); lit = .72 + .5 * b; } c = mix(c, mistC(r) * lit, 1. - exp(-q * k)); } }
  return haze(c, r, d);
}
fn hz(r: vec3f) -> vec3f { var h = pano(normalize(vec3f(r.x, max(r.y, .035), r.z)), 5.); if (T[2].w > 0.) { h = mix(h, amb(vec3f(0., 1., 0.)) * vec3f(.62, .8, 1.) + U.sunCol.rgb * .1 * p5(max(dot(r, U.sun.xyz), 0.)), T[2].w); } return h; } // 高處往下看，遠方是曬得發亮的空氣，不是照片裡的地平線
fn haze(c: vec3f, r: vec3f, d: f32) -> vec3f { // 藍光散得快、紅光走得遠：遠景自然偏藍，但亮的東西不會整片發灰
  let f = exp(-d * T[12].x * vec3f(.72, 1., 1.42)); let h = hz(r); return c * f + h / (1. + max(max(h.r, h.g) - .55, 0.) * .9) * (1. - f);
}
fn lamps(base: vec3f, w: vec3f, n: vec3f, v: vec3f, wet: f32) -> vec3f { var c = vec3f(0.); let r = reflect(-v, n); for (var k = 0u; k < min(u32(U.misc.y), 6u); k++) { let L = U.lights[k]; let ab = L.b.xyz - L.a.xyz; let t = clamp(dot(w - L.a.xyz, ab) / max(dot(ab, ab), 1e-4), 0., 1.); let q = L.a.xyz + ab * t - w; let d2 = dot(q, q); let R2 = L.a.w * L.a.w; if (d2 > R2) { continue; } let f = 1. - d2 / R2; let l = q / sqrt(d2 + .01); c += L.c.rgb * f * f / (d2 + .4) * (base * max(dot(n, l), 0.) * .5 + wet * pow(max(dot(r, l), 0.), 60.) * 2.2); } return c; }
fn out_(c: vec3f, w: vec3f) -> vec4f { return vec4f(min(air(c, w), vec3f(60.)), dot(w - U.eye.xyz, U.fwd.xyz)); }

// ── 掃描材質 ──
struct Sf { c: vec3f, h: f32, n: vec2f } // 顏色、高低、往貼圖右方和下方傾斜多少
fn tx(l: f32, uv: vec2f, dx: vec2f, dy: vec2f) -> Sf { let i = i32(l + .5); let a = textureSampleGrad(cT, ani, uv, i, dx, dy); let b = textureSampleGrad(oT, ani, uv, i, dx, dy).xy * 2. - 1.; return Sf(a.rgb, a.a, vec2f(b.x, -b.y)); }
fn mx(a: Sf, b: Sf, t: f32) -> Sf { return Sf(mix(a.c, b.c, t), mix(a.h, b.h, t), mix(a.n, b.n, t)); }
// 高的蓋過低的：石頭會從土裡露出來，不是半透明疊在一起
fn over(a: Sf, b: Sf, t: f32) -> f32 { return smoothstep(.38, .62, t + (b.h - a.h) * .55 * (1. - abs(t * 2. - 1.))); }
const TW = mat2x2f(.8192, .5736, -.5736, .8192);
// 平鋪在地上：同一張用兩種角度和大小，照雜訊交替，看不出重複
fn gnd(l: f32, f: f32, p: vec2f, px: vec2f, py: vec2f, k: f32) -> Sf { let t = smoothstep(.36, .64, k); var a: Sf; if (t < .99) { a = tx(l, p * f, px * f, py * f); if (t < .01) { return a; } } let g = f * .57; var b = tx(l, TW * p * g + 3.7, TW * px * g, TW * py * g); b.n = b.n * TW; if (t > .99) { return b; } return mx(a, b, over(a, b, t)); }
// 岩壁：從側面貼，陡的地方不會拉長。一張管 20 公尺的大裂隙，一張管近看的細節
struct Rk { c: vec3f, h: f32, n: vec3f }
fn side(l: f32, f: f32, w: vec3f, dx: vec3f, dy: vec3f, k: f32) -> Rk { var r = Rk(vec3f(0.), 0., vec3f(0.)); if (k > .03) { let s = tx(l, vec2f(w.z, -w.y) * f, vec2f(dx.z, -dx.y) * f, vec2f(dy.z, -dy.y) * f); r.c += s.c * k; r.h += s.h * k; r.n += vec3f(0., -s.n.y, s.n.x) * k; } if (k < .97) { let s = tx(l, vec2f(w.x, -w.y) * f, vec2f(dx.x, -dx.y) * f, vec2f(dy.x, -dy.y) * f); let q = 1. - k; r.c += s.c * q; r.h += s.h * q; r.n += vec3f(s.n.x, -s.n.y, 0.) * q; } return r; }
fn rock(w: vec3f, n: vec3f, dx: vec3f, dy: vec3f, d: f32) -> Rk { let k = smoothstep(.3, .7, abs(n.x) / (abs(n.x) + abs(n.z) + 1e-4)); var r = side(T[27].x, T[31].x, w, dx, dy, k); r.c *= T[6].rgb * (.55 + .7 * r.h); let z = smoothstep(110., 30., d); if (z > 0.) { let s = side(T[27].y, T[31].y, w, dx, dy, k); r.c *= mix(vec3f(1.), s.c * T[30].yzw * (.6 + .7 * s.h), z); r.n = r.n + s.n * .9 * z; r.h = mix(r.h, r.h * .6 + s.h * .4, z); } let q = smoothstep(40., 240., d); if (q > 0.) { let s = side(T[27].x, T[31].x * .083, w + vec3f(37., 11., 5.), dx, dy, k); r.c *= mix(vec3f(1.), s.c * T[34].yzw * (.45 + .95 * s.h), q); r.n = r.n + s.n * 1.5 * q; r.h = mix(r.h, r.h * .3 + s.h * .7, q); } return r; }
// 雨滴打在水面上的圈
fn drops(p: vec2f) -> vec2f { var n = vec2f(0.); for (var i = 0; i < 3; i++) { let s = p * (2.6 + f32(i) * 1.3) + f32(i) * 7.3; let c = floor(s); let k = fract(U.eye.w * 1.3 + h2(c + f32(i) * 13.) * 7.); let o = vec2f(h2(c + 3.1), h2(c + 9.7)) * .5 + .25; let q = s - c - o; let l = length(q); n += q / max(l, .01) * sin((l - k * .42) * 70.) * smoothstep(.07, 0., abs(l - k * .42)) * (1. - k); } return n; }
`, GRID = /* wgsl */`
struct G_ { @builtin(position) pos: vec4f, @location(0) w: vec3f, @location(1) q: vec2f }
struct Cl { p: vec2f, o: vec2f, a: f32 }
fn clip_(vi: u32, L: u32) -> Cl { let g = vec2f(f32(vi % ${M + 1}u), f32(vi / ${M + 1}u)); let s = T[0].w * f32(1u << L); var r: Cl; r.p = floor(U.eye.xz / (2. * s)) * 2. * s + (g - ${M / 2}.) * s; let m = max(abs(g.x - ${M / 2}.), abs(g.y - ${M / 2}.)) / ${M / 2}.; r.a = smoothstep(.7, .95, m); r.o = (g - 2. * floor(g * .5)) * s; return r; }
`, LAND = /* wgsl */`
// ── 地面：一圈一圈放大的格子跟著鏡頭走，邊緣漸漸變成下一圈的形狀，接縫看不出來 ──
@vertex fn vland(@builtin(vertex_index) vi: u32, @builtin(instance_index) L: u32) -> G_ { var o: G_; let c = clip_(vi, L); var h = hgf(c.p); if (c.a > 0. && any(c.o > vec2f(0.))) { h = mix(h, (hgf(c.p - c.o) + hgf(c.p + c.o)) * .5, c.a); } o.w = vec3f(c.p.x, h, c.p.y); o.q = c.p; o.pos = U.vp * vec4f(o.w, 1.); return o; }
@group(1) @binding(0) var cA: texture_2d<f32>; @group(1) @binding(1) var cB: texture_2d<f32>; @group(1) @binding(2) var trT: texture_2d<f32>; @group(1) @binding(3) var vA: texture_2d<f32>;
fn photo(p0: vec2f) -> vec4f { let p = p0 + (vec2f(nz(p0 * .19), nz(p0.yx * .19 + 9.)) - .5) * 13. + (vec2f(nz(p0 * .83 + 3.), nz(p0.yx * .83 + 5.)) - .5) * 4.; let k = inA(p); var c = textureSampleLevel(cB, lin, ((p - T[1].xy) / T[1].z + .5) / 512., 0.); if (k > 0.) { c = mix(c, vec4f(textureSampleLevel(cA, lin, uvA(p), 0.).rgb, 0.), k); } return c; } // a：遠處的湖和河
fn sunAt(w: vec3f, n: vec3f, g: vec4f) -> f32 { if (g.z < .004) { return 0.; } let s = shade(w, n); var c = 1.; if (s.y < 1. && inA(w.xz) > 0.) { c = textureSampleLevel(vA, lin, uvA(w.xz), 0.).r; } return g.z * mix(c, s.x, s.y) * cs(w); }
@fragment fn fland(i: G_) -> @location(0) vec4f {
  let w = i.w; let p = w.xz; let dx = dpdx(w); let dy = dpdy(w); let px = dx.xz; let py = dy.xz; let d = distance(w, U.eye.xyz); let v = (U.eye.xyz - w) / d; let g = nrm(p); let m = msk(p); var n0 = normalize(vec3f(g.x, sqrt(max(1. - g.x * g.x - g.y * g.y, .02)), g.y)); var slope = 1. - n0.y; var dep = m.dep;
  // 遠處的格子粗，一個三角形會從河床直接連到峭壁頂：墊高的那段要照實際的高度和坡度上色，不然整面牆被當成河，變成一根根反射天空的白刺
  if (dep > -1.9 && T[4].z > 0. && d > 60.) { let up = w.y - hgt(p); if (up > .6) { let f = normalize(cross(dy, dx)); dep -= up; n0 = normalize(mix(n0, f * sign(f.y), min(up * .5, 1.))); slope = 1. - n0.y; } }
  dep -= 8. * smoothstep(.3, .6, slope); // 水深也是一格一格內插的：緊貼水邊的峭壁只有腳碰得到水
  let near = smoothstep(60., 25., d); if (near > 0.) { let e = .2; let A = fineA(m.sd) * near / e; let f0 = fine3(p); n0 = normalize(n0 / n0.y + vec3f(f0 - fine3(p + vec2f(e, 0.)), 0., f0 - fine3(p + vec2f(0., e))) * A); }
  let a = nz(p * .017); let b = nz(p.yx * .13 + 31.); let c1 = nz(p * .61 + 5.); var ao = g.w;
  // 土：兩種地表照高低咬合
  var pic = vec3f(1.); var lu = T[2].y; var mw = m.wood; let far_ = smoothstep(150., 1600., d) * .5; var kb = clamp(a * .75 + b * .6 - .18 + (m.wood - .5) * .16 - smoothstep(-2.4, -.2, m.sd) * .3, 0., 1.); var lk = 0.; if (T[7].w > 0.) { let q = photo(p); pic = q.rgb; lk = smoothstep(.35, .65, q.a); let gr = pic.g / max(max(pic.r, pic.b), .001); kb = clamp(smoothstep(1.35, 1.04, gr) + (b - .5) * .4, 0., 1.); let gk = smoothstep(1.12, 1.5, gr); lu += gk * .2; mw = mix(gk * smoothstep(.2, .08, pic.g), mw, inA(p)); } var s: Sf; let t0 = smoothstep(.36 - far_, .64 + far_, kb);
  if (t0 < .03) { s = gnd(T[27].z, T[31].z, p, px, py, c1); s.c *= T[7].rgb; } else if (t0 > .97) { s = gnd(T[27].w, T[31].w, p, px, py, c1); s.c *= T[8].rgb; } else { var s1 = gnd(T[27].z, T[31].z, p, px, py, c1); s1.c *= T[7].rgb; s = gnd(T[27].w, T[31].w, p, px, py, 1. - c1); s.c *= T[8].rgb; s = mx(s1, s, over(s1, s, t0)); }
  s.c *= .72 + .34 * a + .26 * b; { let q = smoothstep(14., 110., d); if (q > 0.) { let e = mix(textureSampleGrad(cT, ani, p * .019 + .3, i32(T[27].z + .5), px * .019, py * .019), textureSampleGrad(cT, ani, TW * p * .0113 + .7, i32(T[27].z + .5), TW * px * .0113, TW * py * .0113), smoothstep(.38, .62, nz(p * .0127 + 5.))); s.c *= mix(1., clamp(dot(e.rgb, vec3f(.3, .5, .2)) * T[67].w * (.5 + e.a), .4, 1.9), q * mix(.75, .3, smoothstep(250., 1200., d))); } } if (T[31].z < .06 && d < 30.) { let q = smoothstep(30., 8., d); let e = tx(T[27].z, TW * p * .47, TW * px * .47, TW * py * .47); s.c *= mix(1., dot(e.c, vec3f(.3, .5, .2)) * T[67].w, q * .55); s.n += (e.n * TW) * q * .7; } var rough = .93; s.c *= pic;
  if (dep > -1.9 && T[4].z > 0.) { var k = smoothstep(-1.8, -.7, dep + (b - .5) * 1.3); if (T[4].z > 1.5) { k = max(k, smoothstep(4., 1.2, w.y - T[4].y + (b - .5) * 2.)); } if (k > .01) { var q = gnd(T[28].z, T[32].z, p, px, py, c1); q.c *= T[60].rgb; s = mx(s, q, over(s, q, k)); } }
  var n = normalize(n0 + vec3f(s.n.x, 0., s.n.y) * .95); var c = s.c * (.62 + .5 * s.h);
  // 太遠畫不到樹的地方，直接塗成樹林的顏色和起伏
  let wood = mw * smoothstep(T[12].z * mix(.8, .1, T[2].z), T[12].z * mix(1., .35, T[2].z), d) * smoothstep(T[5].z + 40., T[5].z - 60., w.y + (a - .5) * 90.) * smoothstep(.42, .3, slope - lu) * smoothstep(.22, .42, b * .5 + a * .5 + T[2].z * .25); if (wood > 0.) { let q = nz(p * .16 + vec2f(w.y * .05)); c = mix(c, mix(vec3f(.024, .042, .02), c * .6, step(.01, T[7].w)) * (.35 + 1.3 * q), wood); n = normalize(n + vec3f(q - .5, 0., b - .5) * .8 * wood); ao *= 1. - .3 * wood; }
  // 岩：陡的地方露出來
  let kr = smoothstep(.17 + lu, .33 + lu * 1.4, slope + (b - .5) * .13 + (c1 - .5) * .05) * (1. - wood * .75); var rh = s.h; if (kr > .01) { let r = rock(w, n0, dx, dy, d); var rc = r.c; if (T[7].w > 0.) { let pr = max(pic, vec3f(.13)); rc *= mix(vec3f(1.), pr * T[30].yzw * .3 + .7 * dot(pr, vec3f(.3, .5, .2)) * 4., .6); } let t = smoothstep(.35, .65, kr + (r.h - s.h) * .5 * (1. - abs(kr * 2. - 1.))); c = mix(c, rc, t); n = normalize(mix(n, normalize(n0 + r.n * 1.15), t)); rough = mix(rough, .82, t); rh = mix(rh, r.h, t); }
  // 雪：從低處和平的地方開始積，岩縫裡有、尖角上沒有
  let sn0 = smoothstep(T[5].x - 60., T[5].x + 60., w.y + (a - .5) * 160.) * T[5].y * smoothstep(.62, .27, slope * .62 + (1. - n.y) * .38 + (c1 - .5) * .06) * (1. - wood * .55); let sn = smoothstep(.36, .56, sn0 + ((.5 - rh) * smoothstep(140., 20., d) * .75 + (b - .5) * smoothstep(20., 140., d) * .7) * (1. - abs(sn0 * 2. - 1.)));
  let kind = u32(T[4].w); let piste = kind == 1u; var white = sn;
  if (sn > .005) { var q = gnd(T[28].y, T[32].y, p, px, py, c1); if (d > 25.) { q.n += (vec2f(nz(p * .19 + 3.), nz(p.yx * .19 + 8.)) - .5) * .25; } c = mix(c, mix(q.c, vec3f(.387, .386, .396), .6) * T[38].rgb * (.9 + .12 * a), sn); n = normalize(mix(n, normalize(n0 + vec3f(q.n.x, 0., q.n.y) * .8), sn)); rough = mix(rough, .62, sn); }
  // 路
  let paved = kind == 2u; var on = 0.; if (kind != 3u) { on = smoothstep(select(-.7, -1.5, paved), select(.35, -1.15, paved), m.sd - (b - .5) * select(1.5, .05, paved) - (c1 - .5) * select(.6, 0., paved)); }
  if (on > .003) { let u = T[8].w - m.sd; var q = gnd(T[28].x, T[32].x, p, px, py, select(c1, 0., paved)); var rc = select(q.c, mix(q.c, vec3f(.387, .386, .396), .6), piste) * T[9].rgb; var pr = T[38].w;
    if (kind == 0u) { let rut = exp(-pow((abs(u) - .55) * 2.4, 2.)); rc *= (.8 + .3 * b) * (1. - rut * .28) * (.55 + .6 * q.h); q.n *= 1. - rut * .4; pr -= .08 * rut; }
    else if (piste) { rc *= .97 + .06 * c1; let cd = sin(u * 25.); let k = smoothstep(55., 12., d); q.n = q.n * .6; q.n.x += cos(u * 25.) * .16 * k; white = max(white, on); pr = .55; }
    else { rc *= .5 + .7 * q.h; rc *= 1. - .3 * smoothstep(.4, -1.2, m.sd); }
    let k = smoothstep(.3, .7, on + (q.h - rh) * .4 * (1. - abs(on * 2. - 1.))); c = mix(c, rc, k); n = normalize(mix(n, normalize(n0 + vec3f(q.n.x, 0., q.n.y)), k)); rough = mix(rough, pr, k); rh = mix(rh, q.h, k); on = k; }
  if (dep < -.2 && m.g > .4) { let r2 = smoothstep(-.35, .25, (m.g - .5) * 8. - (b - .5) * .4) * (1. - on); let q = nz(p * 23.); c = mix(c, vec3f(.075, .076, .08) * (.75 + .3 * c1 + .3 * q), r2); n = normalize(mix(n, n0, r2 * .8)); rough = mix(rough, .85, r2); rh = mix(rh, .4, r2); }
  // 輪胎、板子壓過的痕跡
  if (T[36].w > 0. && d < 34.) { let u = (p - T[36].xy) * T[36].z; if (all(u > vec2f(.01)) && all(u < vec2f(.99))) { let e = 1. / 1024.; let q = textureSampleLevel(trT, rep, p * T[36].z, 0.).r * 2. - 1.; let gx = textureSampleLevel(trT, rep, p * T[36].z + vec2f(e, 0.), 0.).r - textureSampleLevel(trT, rep, p * T[36].z - vec2f(e, 0.), 0.).r; let gz = textureSampleLevel(trT, rep, p * T[36].z + vec2f(0., e), 0.).r - textureSampleLevel(trT, rep, p * T[36].z - vec2f(0., e), 0.).r; if (abs(q) + abs(gx) + abs(gz) > .02) { n = normalize(n - vec3f(gx, 0., gz) * T[36].w * 15.); c *= 1. + clamp(q, -1., .4) * mix(.42, .2, white); ao *= 1. + min(q, 0.) * mix(.35, .5, white); } } }
  // 濕：變深、變亮；低窪處積水，雨滴打出圈
  var wet = T[9].w * smoothstep(-6., -1., m.sd); if (T[4].z > 0.) { wet = max(wet, smoothstep(-.32, .02, dep)); if (T[4].z > 1.5) { wet = max(wet, smoothstep(1.7, .15, w.y - T[4].y)); } } var pool = 0.;
  if (wet > .01) { c *= 1. - .42 * wet * (1. - white); rough = mix(rough, max(rough * .42, .22), wet); if (T[9].w > .2 && n0.y > .9) { pool = smoothstep(.46, .6, nz(p * .37 + 11.) * .75 + (1. - rh) * .42 - .1) * T[9].w * smoothstep(.93, .985, n0.y) * (.4 + .6 * on); n = normalize(mix(n, vec3f(0., 1., 0.), pool * .94)); if (T[11].w > 0. && d < 22.) { let q = drops(p) * smoothstep(22., 6., d) * (.05 + .13 * pool); n = normalize(n + vec3f(q.x, 0., q.y)); } rough = mix(rough, .06, pool); c *= 1. - .35 * pool; } }
  let sh = sunAt(w, n0, g); let nl = max(dot(n, U.sun.xyz), 0.); ao *= .55 + .45 * smoothstep(0., .5, rh); var o = c * (U.sunCol.rgb * nl * sh / PI + amb(n) * ao) + lamps(c, w, n, v, max(wet, pool) * (1. - rough));
  if (white > .01) { // 雪：光會鑽進去再散出來，背光面帶藍；近看有一點一點的閃光
    o += white * c * (U.sunCol.rgb * sh * .05 * vec3f(.7, .95, 1.25)); if (d < 16.) { let g = p * 75.; let q = floor(g); let r = h2(q); let f = normalize(vec3f(h2(q + 5.) - .5, .6, h2(q + 9.) - .5)); o += U.sunCol.rgb * step(.965, r) * pow(max(dot(reflect(-v, f), U.sun.xyz), 0.), 90.) * smoothstep(.5, .1, length(fract(g) - .5)) * sh * smoothstep(16., 3., d) * 5. * white; } }
  if (rough < .8) { o += gloss(n, v, rough, mix(.03, .02, pool), sh, ao * mix(.6, 1., wet)); }
  if (dep > 0. && d > 150.) { o = mix(o, water(w, p, vec3f(0., 1., 0.), dep, m.g * .55, vec2f(0., 1.6 + m.g * 2.), g, d), smoothstep(150., 210., d) * smoothstep(0., .4, dep)); } // 遠處的河面直接塗在地上
  if (lk > 0.) { o = mix(o, farsea(vec3f(-v.x, min(-v.y, -.02), -v.z)), lk); } return out_(o, w);
}

// ── 水 ──
// 海：十六道浪照真實海浪的頻譜和速度疊起來。浪尖會往前擠，所以尖的尖、平的平
struct Sw { h: f32, d: vec2f, g: vec2f, j: f32 }
fn swell(p: vec2f, far: f32) -> Sw { var o = Sw(0., vec2f(0.), vec2f(0.), 0.); let t = U.eye.w; for (var i = 0u; i < ${NW}u; i++) { let q = T[40u + i]; let kk = length(q.xy); let a = q.z * T[14].w * smoothstep(1.6, .5, far * kk); if (a < .0005) { continue; } let f = dot(q.xy, p) - q.w * t + T[56u + (i >> 2u)][i & 3u]; let s = sin(f); let c = cos(f); o.h += a * s; o.d += q.xy / kk * a * c; o.g += q.xy * a * c; o.j += kk * a * s; } return o; }
fn rap(p: vec2f) -> f32 { return (nz(p * .42 + vec2f(0., -U.eye.w * .5)) - .5) * .95 + (nz(p * 1.15 + vec2f(5., -U.eye.w * 2.4)) - .5) * .42; }
fn wtr(p: vec2f) -> f32 { let m = msk(p); if (m.dep > -2.9) { return hgt(p) + m.dep + rap(p) * m.g * .85; } return -9999.; }
// 河面：這一點在岸上時，借旁邊有水那幾格的水位（取最低的），水就平平接到岸邊。遠處一格十幾公尺寬，若照岸上的地面高度放，峭壁旁的水會被拉成尖刺
fn lvl(p: vec2f, s: f32) -> f32 { let a = wtr(p); if (a > -9000.) { return a; } var y = 9999.; for (var i = 0; i < 9; i++) { let q = wtr(p + s * vec2f(f32(i % 3 - 1), f32(i / 3 - 1))); if (q > -9000.) { y = min(y, q); } } return select(y, -9999., y > 9000.); }
@vertex fn vwater(@builtin(vertex_index) vi: u32, @builtin(instance_index) L: u32) -> G_ {
  var o: G_; let c = clip_(vi, L); o.q = c.p; var w = vec3f(c.p.x, wtr(c.p), c.p.y); if (T[4].z > 1.5) { let s = swell(c.p, T[0].w * f32(1u << L)); let y = T[4].y + s.h; if (y > w.y) { w = vec3f(c.p.x + s.d.x, y, c.p.y + s.d.y); if (c.a > 0. && any(c.o > vec2f(0.))) { let s1 = swell(c.p - c.o, T[0].w * f32(2u << L)); let s2 = swell(c.p + c.o, T[0].w * f32(2u << L)); w = mix(w, vec3f(c.p.x, T[4].y, c.p.y) + vec3f((s1.d.x + s2.d.x) * .5, (s1.h + s2.h) * .5, (s1.d.y + s2.d.y) * .5), c.a); } } }
  else { let s = T[0].w * f32(1u << L); w.y = lvl(c.p, s); if (w.y < -9000.) { w.y = hgt(c.p) - 1.5; } else if (c.a > 0. && any(c.o > vec2f(0.))) { let q = (lvl(c.p - c.o, s) + lvl(c.p + c.o, s)) * .5; if (q > -4000.) { w.y = mix(w.y, q, c.a); } } } o.w = w; o.pos = U.vp * vec4f(w, 1.); return o;
}
fn ripple(uv: vec2f, lod: f32) -> vec2f { let b = textureSampleLevel(oT, rep, uv, i32(T[28].w + .5), lod).xy * 2. - 1.; return b; }
// 水面往下看：折射後看到的河床，越深越被水吃掉紅光；往前看：天空和兩岸的倒影
fn water(w: vec3f, q: vec2f, n0: vec3f, dep: f32, foam0: f32, flow: vec2f, g: vec4f, d: f32) -> vec3f {
  let v = (U.eye.xyz - w) / d; let t = U.eye.w; let f = T[32].w; let k1 = fract(t * .4); let k2 = fract(t * .4 + .5); let kw = abs(k1 - .5) * 2.; let o1 = flow * (k1 - .5) * 2.5; let o2 = flow * (k2 - .5) * 2.5; let lod = clamp(log2(d * .22), 0., 7.);
  let r = mix(ripple((q - o1) * f, lod) + ripple((q - o1).yx * f * 3.1 + .3, lod + 1.6) * .7, ripple((q - o2) * f + .41, lod) + ripple((q - o2).yx * f * 3.1 + .7, lod + 1.6) * .7, kw) + ripple(q * f * .31 + t * .012, max(lod - 1.6, 0.)) * .5; var n = normalize(n0 + vec3f(r.x, 0., r.y) * (.17 + .1 * min(length(flow), 3.) * .5)); if (T[11].w > 0. && d < 26.) { let e = drops(w.xz * .8) * smoothstep(26., 8., d) * .11; n = normalize(n + vec3f(e.x, 0., e.y)); }
  let sh = sunAt(w, vec3f(0., 1., 0.), g); let nv = max(dot(n, v), .02); let F = .02 + .98 * p5(nv); var R = reflect(-v, n); R.y = abs(R.y) + .015; R = normalize(R); var refl = pano(R, clamp(lod * .55, .5, 4.));
  if (w.y - hgt(w.xz) < select(9., 2.5, T[4].z > 1.5)) { var s = 2.5; for (var i = 0; i < 9; i++) { let e = w + R * s; let y = hgt(e.xz) + 3. * m_(e.xz); if (e.y < y) { let gg = nrm(e.xz); refl = mix(refl, (T[6].rgb * .16 + T[8].rgb * .09) * (amb(vec3f(gg.x, .3, gg.y)) + U.sunCol.rgb * gg.z * .2), smoothstep(0., 2.5, y - e.y)); break; } s *= 1.75; } }
  let L = refract(-v, n, .752); let path = dep / max(-L.y, .3); let ext = T[17].rgb * (1. + T[16].w * 6.) + T[16].w; let tr = exp(-ext * path); let up = amb(vec3f(0., 1., 0.)); let lum = U.sunCol.rgb * sh * .26 + up; var under = T[16].rgb * lum * (1. - tr);
  let cp = w.xz + L.xz / max(-L.y, .3) * dep; let coral = select(1., 1. - .8 * smoothstep(.5, .6, nz(cp * .035) * .6 + nz(cp * .12 + 7.) * .3 + nz(cp * .5) * .1) * smoothstep(1.2, 2.6, dep), T[4].z > 1.5); let nb = smoothstep(170., 90., d) * smoothstep(12., 8., dep); if (nb < 1. && dep < 40.) { under += (1. - nb) * coral * T[67].rgb * exp(-ext * dep * 2.) * (U.sunCol.rgb * sh * .3 + up); } if (nb > 0.) { let bp = cp; let e = d * .0016; let b = tx(T[28].z, bp * T[32].z, vec2f(e, 0.) * T[32].z, vec2f(0., e / max(v.y, .15)) * T[32].z); let ca = pow(1. - abs(ripple(bp * f * .8 + t * .05, 1.).x + ripple(bp * f * .8 - t * .04 + .5, 1.).x), 5.); under += nb * coral * b.c * T[60].rgb * (.55 + .55 * b.h) * tr * exp(-ext * dep) * (U.sunCol.rgb * sh * .3 * (.7 + ca * 1.4 * smoothstep(3., .3, dep)) + up); }
  under += T[16].rgb * U.sunCol.rgb * pow(max(dot(-v, normalize(U.sun.xyz - n0 * .5)), 0.), 3.) * sh * max(1. - n0.y, .02) * 2.2; // 浪薄的地方透光
  var c = mix(under, refl, F); let h = normalize(v + U.sun.xyz); let ro = .055 + min(d * .00022, .1); let a = ro * ro; let nh = max(dot(n, h), 0.); let q2 = nh * nh * (a * a - 1.) + 1.; c += U.sunCol.rgb * min(a * a / (PI * q2 * q2) * .25, 90.) * (.02 + .98 * p5(max(dot(v, h), 0.))) * sh / max(nv, .15);
  if (foam0 > .02) { let l = i32(T[28].w + .5); let lf = clamp(lod - .5, 0., 6.); let ls = select(vec2f(1.), vec2f(1., .42), T[4].z < 1.5); let z1 = mix(textureSampleLevel(cT, rep, (q - o1) * ls * f * 1.3, l, lf).a, textureSampleLevel(cT, rep, (q - o2) * ls * f * 1.3 + .41, l, lf).a, kw); let z2 = mix(textureSampleLevel(cT, rep, (q - o1 * 1.4) * ls * f * 4.1, l, lf + 1.).a, textureSampleLevel(cT, rep, (q - o2 * 1.4) * ls * f * 4.1 + .2, l, lf + 1.).a, kw); let z3 = nz(q * vec2f(.9, .3) - flow * t * .3); let e = smoothstep(1. - foam0, 1.5 - foam0, z1 * .45 + z2 * .42 + z3 * .5); c = mix(c, vec3f(.86, .9, .92) * (U.sunCol.rgb * sh * (.12 + .2 * max(dot(n, U.sun.xyz), 0.)) + up), clamp(e, 0., .96)); }
  return c;
}
fn m_(p: vec2f) -> f32 { return msk(p).wood * 3.; } // 岸上的林子大概多高（倒影用）
fn wake(p: vec2f, d: f32) -> f32 { let u = (p - T[36].xy) * T[36].z; if (T[36].w <= 0. || d > 40. || any(u < vec2f(.01)) || any(u > vec2f(.99))) { return 0.; } return max(1. - textureSampleLevel(trT, rep, p * T[36].z, 0.).r * 2., 0.) * (.45 + .9 * nz(p * 5.)); } // 船尾、板子劃過留下的白沫
@fragment fn fwater(i: G_) -> @location(0) vec4f {
  let w = i.w; let d = distance(w, U.eye.xyz); let bed = hgt(w.xz); let dep = w.y - bed; if (dep < -.06) { discard; } let m = msk(w.xz); let g = nrm(w.xz); let edge = smoothstep(.42, .0, dep) * (.42 + .2 * sin(U.eye.w * 1.1 + nz(w.xz * .2) * 9.));
  if (T[4].z > 1.5 && m.dep < .05) { let s = swell(i.q, d * .006); let fr = smoothstep(500., 2400., d); var c = vec3f(0.); if (fr < 1.) { c = water(w, i.q, normalize(vec3f(-s.g.x, 1. - min(s.j, .7), -s.g.y)), dep, edge + wake(w.xz, d) + smoothstep(.34, .8, s.j) * .6, vec2f(.25, .3), g, d); } if (fr > 0.) { c = mix(c, (farsea((w - U.eye.xyz) / d) + T[67].rgb * exp(-T[17].rgb * (1. + T[16].w * 6.) * max(dep, 0.) * 2.) * (U.sunCol.rgb * .3 + amb(vec3f(0., 1., 0.))) * .8) * (.35 + .65 * g.z), fr); } return out_(c, w); }
  let e = .4; let h0 = rap(w.xz); let k = m.g * .85; return out_(water(w, w.xz, normalize(vec3f((h0 - rap(w.xz + vec2f(e, 0.))) * k / e, 1., (h0 - rap(w.xz + vec2f(0., e))) * k / e + .03)), dep, edge + wake(w.xz, d) + smoothstep(.05, .75, m.g) * (.32 + smoothstep(.0, .4, h0) * .5), vec2f(0., 1.5 + m.g * 2.6), g, d), w);
}
// 大浪：整道浪用一張可以捲起來的曲面，頂點由 JS 每格算好。f：白沫、剖面上第幾格（0 浪前、7 浪唇、12 浪背）；q：這滴水原本在海面的哪裡（沿著浪、往前），所以花紋會被浪往上帶，也和旁邊的海面接得起來；k：被浪唇蓋住多少
struct WV { @location(0) p: vec3f, @location(1) n: vec3f, @location(2) f: vec2f, @location(3) q: vec2f, @location(4) k: f32 }
struct WO { @builtin(position) pos: vec4f, @location(0) w: vec3f, @location(1) n: vec3f, @location(2) f: vec2f, @location(3) q: vec2f, @location(4) k: f32 }
@vertex fn vwave(v: WV) -> WO { var o: WO; o.w = v.p; o.n = v.n; o.f = v.f; o.q = v.q; o.k = v.k; o.pos = U.vp * vec4f(v.p, 1.); return o; }
fn boil(p: vec2f) -> f32 { let t = U.eye.w; return nz(p * .8 + vec2f(0., t * 1.2)) * .42 + nz(p * 2.1 + vec2f(3., t * 2.3)) * .29 + nz(p * 5.3 + vec2f(7., t * 3.4)) * .18 + nz(p * 13. + vec2f(1., t * 4.6)) * .11; }
@fragment fn fwave(i: WO) -> @location(0) vec4f {
  let t = U.eye.w; let nw = vec2f(cos(T[39].w), sin(T[39].w)); let tw = vec2f(-nw.y, nw.x); let u = i.f.y; let L = U.sun.xyz;
  // 浪唇的邊緣是破碎的
  if (abs(u - 7.) < (nz(vec2f(i.q.x * 1.9, t * .9)) * .6 + nz(vec2f(i.q.x * 6.3, t * 1.7)) * .4 - .3) * 1.1 * i.k) { discard; }
  var n = normalize(i.n); let d = distance(i.w, U.eye.xyz); let v = (U.eye.xyz - i.w) / d; if (dot(n, v) < 0.) { n = -n; } let q = tw * i.q.x + nw * i.q.y; let flat_ = smoothstep(1.6, .1, u); let s = swell(q, d * .006); n = normalize(mix(n, normalize(vec3f(-s.g.x, 1., -s.g.y)), flat_));
  let top = smoothstep(3., 6.6, u) * smoothstep(11.6, 8.8, u); let dep = mix(mix(max(i.w.y - hgt(i.w.xz), .3), 1.1, top), 14., smoothstep(.05, -.15, n.y)); // 頭頂那片水後面是天空，不是海底
 
  // 浪面把海上的泡沫拉成一條一條往上帶
  let a = nz(vec2f(i.q.x * .75 + nz(i.q * .6) * 1.6, i.q.y * .15)); let b = nz(vec2f(i.q.x * 2.7 + a * 2., i.q.y * .42 + 5.)); let lace = smoothstep(.5, .86, a * .62 + b * .38) * smoothstep(.6, 2.6, u) * .55;
  let fo = i.f.x; let lt = nrm(i.w.xz).z; let sunc = U.sunCol.rgb * lt; var c = water(i.w, q, n, dep, clamp(fo * .9 + lace, 0., .98), vec2f(.25, .3), vec4f(0., 0., lt, 1.), d);
  // 越往浪頂水越薄，光穿得過來
  let bk = pow(max(dot(-v, L), 0.), 2.); c += T[16].rgb * (sunc * (.1 + .95 * bk) + amb(vec3f(0., 1., 0.)) * .35) * (top + i.k * .6) * (1. - fo); c *= 1. - .5 * i.k * smoothstep(7.2, 5.5, u);
  // 白水：一團一團翻滾
  if (fo > .12) { let p = vec2f(i.q.x, i.q.y * .8); let e = .07; let h0 = boil(p); let th = smoothstep(.34, .72, fo + (h0 - .5) * 1.15); if (th > .01) { let T1 = vec3f(tw.x, 0., tw.y); let T2 = normalize(cross(n, T1)); let m = normalize(n + (T1 * (h0 - boil(p + vec2f(e, 0.))) + T2 * (h0 - boil(p + vec2f(0., e)))) / e * .42 + vec3f(0., .25, 0.)); let ao = smoothstep(.18, .78, h0); let wh = vec3f(.88, .93, .95) * (sunc * (max(dot(m, L), 0.) * .3 * (.55 + .45 * ao) + .035 * bk) + amb(m) * (.38 + .62 * ao)) + T[16].rgb * sunc * .22 * (1. - ao); c = mix(c, wh, th); } }
  return out_(c, i.w);
}
`;
  const PLANT = /* wgsl */`
@group(1) @binding(0) var lfT: texture_2d<f32>; @group(1) @binding(1) var imC: texture_2d<f32>; @group(1) @binding(2) var imN: texture_2d<f32>; @group(1) @binding(4) var sgT: texture_2d<f32>; @group(1) @binding(5) var syT: texture_2d<f32>; @group(1) @binding(6) var picT: texture_2d<f32>;
const TAU = 6.2831853;
// ── 立著的東西 ──
struct FI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) u: vec3f, @location(3) a: vec3f, @location(4) r: vec4f, @location(5) s: vec4f, @location(6) c: vec4f } // n.w 隨風擺多少；u.z 種類＋凹處明暗；r：轉向、亂數、照不照得到太陽、遠景樹片第幾列（0＝沒有）；s.w 樹皮用哪張；c 開根號存的顏色
struct FO { @builtin(position) pos: vec4f, @location(0) w: vec3f, @location(1) n: vec3f, @location(2) o: vec3f, @location(3) uv: vec2f, @location(4) l: vec3f, @location(5) @interpolate(flat) m: vec4f, @location(6) @interpolate(flat) h: vec3f, @location(7) @interpolate(flat) c: vec3f, @location(8) ao: f32 }
// 陣風像波浪一樣掃過整片山坡，樹幹慢慢彎、枝葉抖
fn gust(p: vec2f) -> f32 { let q = p - T[37].yz * U.eye.w * (1.5 + T[13].x * 1.1); return nz(q * .035) * .7 + nz(q * .13 + 4.) * .3; }
fn stand(p: vec3f, sway: f32, a: vec3f, rot: f32, s: vec3f) -> vec3f { let q = p * s; let c = cos(rot); let e = sin(rot); var w = vec3f(c * q.x + e * q.z, q.y, -e * q.x + c * q.z) + a; let W = T[13].x; if (sway > 0. && W > 0.) { let g = gust(a.xz + (w.xz - a.xz) * .4); let b = s.y * p.y * p.y * .0013 * W * (.25 + g * 1.5); w += vec3f(T[37].y * b, -b * .1, T[37].z * b); let f = dot(a.xz, vec2f(.7, 1.3)) + p.x * 9. + p.z * 7. + p.y * 4.; let t = U.eye.w; w += vec3f(sin(t * 2.3 + f), sin(t * 3.1 + f * 1.3) * .6, cos(t * 2.7 + f * .7)) * sway * s.y * .0016 * (.5 + W * .28) * (.3 + g * 1.4); } return w; }
@vertex fn vflora(i: FI) -> FO { var o: FO; let s = i.s.xyz * 64.; let a = i.r.x * TAU; o.w = stand(i.p, i.n.w, i.a, a, s); let c = cos(a); let e = sin(a); let n = i.n.xyz / max(s, vec3f(.01)); o.l = normalize(n); let q = select(n, i.n.xyz, i.u.z < 1.); o.n = vec3f(c * q.x + e * q.z, q.y, -e * q.x + c * q.z); o.o = i.p * s; o.uv = i.u.xy; o.m = vec4f(floor(i.u.z + .001), i.r.y, i.r.z, i.s.w); o.h = s; o.c = i.c.rgb * i.c.rgb; o.ao = fract(i.u.z); o.pos = U.vp * vec4f(o.w, 1.); if (i.r.w > .001) { let d = distance(i.a.xz, U.eye.xz); if (d > T[37].x) { o.pos = vec4f(2., 2., 2., 1.); } o.ao += floor(smoothstep(T[37].x, T[37].x - 6., d) * 15.) * 2.; } else { o.ao += 30.; } return o; }
fn snowy(y: f32) -> f32 { return T[5].y * smoothstep(T[5].x - 90., T[5].x + 30., y); }
struct SM { @location(0) c: vec4f, @builtin(sample_mask) m: u32 }
// 透明度 → 四個取樣點開幾個。每個像素偏一點點，葉緣就不會有鋸齒
fn cover(a: f32, p: vec2f) -> u32 { let j = fract(52.9829189 * fract(dot(floor(p), vec2f(.06711056, .00583715)))); let n = u32(clamp(floor(a * 4. + j * .9 + .05), 0., 4.)); return select(select(select(select(15u, 13u, n == 3u), 9u, n == 2u), 8u, n == 1u), 0u, n == 0u); }
fn leafy(b: vec3f, n: vec3f, v: vec3f, sh: f32, ao: f32) -> vec3f { let L = U.sun.xyz; let nl = dot(n, L); let front = clamp((nl + .3) / 1.3, 0., 1.); let thru = clamp(.25 - nl * .55, 0., 1.) * .5 + pow(max(dot(-v, L), 0.), 3.) * .9; let h = normalize(v + L); return b * (U.sunCol.rgb * sh / PI * (front * (.4 + .6 * ao) + thru * vec3f(1.15, 1.2, .45) * ao) + amb(n) * ao) + U.sunCol.rgb * sh * pow(max(dot(n, h), 0.), 18.) * .018 * front * ao; }
@fragment fn fleaf(i: FO) -> SM {
  let t = textureSample(lfT, ani, i.uv); let fd = floor(i.ao * .5) / 15.; let ao0 = i.ao - floor(i.ao * .5) * 2.; let q = i.uv * 1024.; let lod = max(log2(max(length(dpdx(q)), length(dpdy(q)))), 0.); let a0 = t.a * (1. + lod * .22); let a = clamp((a0 - .5) / max(fwidth(a0), .06) + .5, 0., 1.); let k = cover(a, i.pos.xy) & select(cover(fd, i.pos.xy), 15u, fd >= 1.); if (k == 0u) { discard; }
  let v = normalize(U.eye.xyz - i.w); let hs = i.m.y; let nn = nz(i.w.xz * .9 + i.w.y * .7 + hs * 40.); var b = t.rgb * i.c * 2. * (.72 + .56 * nn); var n = normalize(i.n); let s = shade(i.w, n * 1.5); b = mix(b, vec3f(.8, .84, .9), smoothstep(.3, .62, n.y * .55 + (nz(i.w.xz * 3.1 + i.w.y * 2.3) - .5) * 1.2) * snowy(i.w.y));
  return SM(out_(leafy(b, n, v, i.m.z * s.x * cs(i.w), ao0), i.w), k);
}
// 房間：窗戶裡面真的有深度，走過去會看到裡面的牆和天花板移動
fn room(p0: vec2f, v: vec3f, W: f32, H: f32, D: f32, r: f32) -> vec3f { let d = -v; let tx_ = (select(-W, W, d.x > 0.) - p0.x) / (d.x + 1e-5); let ty = (select(0., H, d.y > 0.) - p0.y) / (d.y + 1e-5); let tz = D / max(v.z, .05); let t = min(min(tx_, ty), tz); let h = vec3f(p0 + d.xy * t, v.z * t); let warm = mix(vec3f(1., .62, .28), vec3f(1., .8, .52), fract(r * 17.)); var c = mix(vec3f(.42, .33, .24), vec3f(.5, .5, .46), fract(r * 7.)); if (t == ty) { c = select(vec3f(.26, .15, .08), vec3f(.6, .57, .5), d.y > 0.); } else if (t == tz) { let s = floor(vec2f(h.x * 2.6 + r * 9., h.y * 3.1)); c *= .55 + .7 * h2(s) * step(h.y, H * .72); } let l = distance(h, vec3f(0., H - .35, D * .5)); return c * warm * (.9 / (l * l * .5 + .35) + .12); }
@fragment fn fsolid(i: FO) -> @location(0) vec4f {
  let wx = dpdx(i.w); let wy = dpdy(i.w); let ux = dpdx(i.uv); let uy = dpdy(i.uv); let ox = dpdx(i.o); let oy = dpdy(i.o); let k = u32(i.m.x + .5); let hs = i.m.y; let d = distance(i.w, U.eye.xyz); let v = (U.eye.xyz - i.w) / d; let ng = normalize(i.n); var n = ng; var b = i.c; var em = vec3f(0.); var ao = 1.; var rough = .85; let s0 = shade(i.w, n); let sun = i.m.z * s0.x * cs(i.w);
  if (k == 5u) { let rib = .8 + .2 * cos(i.o.y * 95.); let core = pow(max(dot(n, v), 0.), 1.4); return out_((i.c * (.6 + .8 * core) + vec3f(1., .5, .16) * core * core * .55) * rib * (.5 + T[12].w * 2.4), i.w); }
  if (k == 1u) { let e = i.m.w > .5; let f = select(T[33].w, T[34].x, e); let s = tx(select(T[29].w, T[30].x, e), i.uv * f, ux * f, uy * f); b = s.c * (.5 + .7 * s.h) * 1.35; let q = normalize(cross(vec3f(0., 1., 0.), n) + vec3f(1e-4, 0., 0.)); n = normalize(n + q * s.n.x - vec3f(0., s.n.y, 0.)); b = mix(b, vec3f(.05, .075, .02), smoothstep(.5, .8, nz(i.w.xz * 2. + i.w.y * .8)) * .4 * T[6].w); ao = .45 + .55 * smoothstep(0., 1.5, i.o.y); }
  else if (k == 4u) { let r = rock(i.w, ng, wx, wy, d); b = r.c; n = normalize(ng + r.n); let top = smoothstep(.55, .85, ng.y + (r.h - .5) * .3); if (top > .01) { let p = i.w.xz; var s = tx(T[27].y, p * T[31].y, wx.xz * T[31].y, wy.xz * T[31].y); s.c *= T[6].rgb * T[30].yzw * .3 * (.6 + .7 * s.h); let g = smoothstep(.45, .62, nz(p * 1.7 + hs * 30.) * .7 + (1. - s.h) * .3) * T[6].w * step(T[5].y * 1e-3 + i.w.y, T[5].z); if (g > .01) { let e = gnd(T[27].w, T[31].w, p, wx.xz, wy.xz, 0.); s = mx(s, Sf(e.c * T[8].rgb * .75, e.h, e.n), g); } b = mix(b, s.c, top); n = normalize(mix(n, normalize(ng + vec3f(s.n.x, 0., s.n.y)), top)); } ao = .5 + .5 * smoothstep(-.1, .55, i.o.y / max(i.h.y, .1)); if (T[4].z > 0.) { let wt = smoothstep(.35, .02, i.w.y - hgt(i.w.xz) - msk(i.w.xz).dep) * step(-2.9, msk(i.w.xz).dep); b *= 1. - .5 * wt; rough = mix(rough, .25, wt); } }
  else if (k == 6u) { let up = ng.y > .6; let f = T[32].x; if (up) { let s = tx(T[28].x, i.w.xz * f, wx.xz * f, wy.xz * f); b = s.c * T[9].rgb * (.5 + .7 * s.h); n = normalize(ng + vec3f(s.n.x, 0., s.n.y)); } else { let r = side(T[28].x, f, i.w, wx, wy, smoothstep(.3, .7, abs(ng.x))); b = r.c * T[9].rgb * (.35 + .5 * r.h); n = normalize(ng + r.n); } rough = .8; let edge = smoothstep(.06, 0., i.h.y - i.o.y); b *= 1. + .35 * edge * f32(!up); }
  else if (k == 2u || k == 9u) { // 牆和店面
    let T0 = vec3f(i.l.z, 0., -i.l.x); let u = dot(i.o, T0); let c = i.n; let Tw = normalize(cross(vec3f(0., 1., 0.), ng) + vec3f(1e-4, 0., 0.)); let half_ = select(i.h.z, i.h.x, abs(i.l.z) > .5) * .5; let yt = i.h.y - i.o.y; let vt = vec3f(dot(v, Tw), v.y, max(dot(v, ng), .06));
    if (k == 2u && ng.y > .5) { b = vec3f(.3, .29, .27) * (.6 + .6 * nz(i.w.xz * 1.3)); } else if (k == 2u) {
      let bk = hs > .78; let f = select(T[33].x, T[33].y, bk); let uv = vec2f(u + hs * 9., yt); let gx = vec2f(dot(ox, T0), -ox.y); let gy = vec2f(dot(oy, T0), -oy.y); let s = tx(select(T[29].x, T[29].y, bk), uv * f, gx * f, gy * f); b = select(mix(vec3f(1.), s.c * T[61].rgb, .5) * i.c * (.75 + .35 * s.h), s.c * T[62].rgb * .3 * (.6 + .6 * s.h), bk); n = normalize(ng + Tw * s.n.x - vec3f(0., s.n.y, 0.)); b *= .62 + .38 * smoothstep(0., 2.2, i.o.y); b *= .82 + .3 * nz(vec2f(u * 2.3 + hs * 50., yt * .22));
      let fl = 2.75; let row = floor(yt / fl); let fy = yt - row * fl; let bw = 2. + fract(hs * 7.) * .8; let col = floor(u / bw + .5); let fx = u - col * bw; let r = h2(vec2f(col + hs * 91., row + hs * 37.)); let ww = .4 + .16 * fract(r * 9.); let sd = max(abs(fx) - ww, abs(fy - 1.22) - .66);
      if (abs(col * bw) + ww + .3 < half_ && i.o.y > 1.2 && r > .12 && ng.y < .3) {
        if (sd < .07 && sd > 0.) { b = mix(i.c * .5, vec3f(.3, .24, .18), .5); ao = .9; } // 窗框
        else if (sd <= 0.) { let q = vec2f(fx, fy) + vec2f(-vt.x, vt.y) / vt.z * .15; let e = max(abs(q.x) - ww, abs(q.y - 1.22) - .66); if (e > 0.) { b *= .45; ao = .6; } else { let bar = max(step(abs(q.x), .022), step(abs(q.y - 1.05), .018)); let rr = reflect(-v, ng); let F = .04 + .96 * p5(max(vt.z, 0.)); let on = step(.52, r) * T[12].w; b = vec3f(.02) * (1. - bar) + vec3f(.2, .16, .12) * bar; em = (pano(normalize(vec3f(rr.x, abs(rr.y) + .02, rr.z)), 1.) * (F + .05) + room(vec2f(q.x, fl - q.y), normalize(vt), bw * .5, fl, 3., r) * on * (.45 + .8 * r)) * (1. - bar); rough = 1.; ao = .8; } }
        else if (sd < .2 && fy > 1.9) { b *= .72; } } } // 窗台下的水痕
    else { let ph = i.h.y; let q = vec2f(u, i.o.y); let wood = vec3f(.17, .09, .042) * (.55 + .8 * nz(vec2f(q.x * 43., q.y * 2.6) + hs * 60.)) * (.75 + .5 * nz(q * 3. + hs * 9.)); let on = T[12].w * .9; let sky_ = amb(vec3f(0., 1., 0.)); let P = q - vt.xy / vt.z * .42;
      if (ng.y > .4 || abs(i.l.z) < .5 || max(abs(u) - half_ + .1, q.y - ph + .13) > 0.) { b = wood; rough = .6; }
      else if (hs < .28) { let rb = q.y * 13.; b = i.c * (.6 + .5 * abs(sin(rb))) * (.75 + .5 * nz(q * 2.3 + hs * 40.)); n = normalize(ng + vec3f(0., cos(rb) * .5, 0.)); rough = .45; } // 鐵捲門
      else if (hs < .62) { let pw = half_ / max(round(half_ / .45), 1.); let f = (fract(u / pw) - .5) * pw; let e = pw * .5 - abs(f); let up = q.y > 1.; let gl = up && e > .055 && q.y < ph - .3; if (gl) { let g = min(abs(fract(f / .13 + .5) - .5) * .13, abs(fract(q.y / .19) - .5) * .19); let fw = d * .0008 / max(vt.z, .2); let cv = mix(smoothstep(.011 + fw, .011 - fw, g), .28, smoothstep(.012, .04, fw)); let rr = reflect(-v, ng); b = mix(vec3f(.02), wood * .8, cv); em = (room(P, normalize(vt), half_ + .4, ph + .2, 3., hs) * on * .8 + vec3f(.5, .36, .2) * (on * .35 + .02) + pano(normalize(vec3f(rr.x, abs(rr.y) + .02, rr.z)), 4.) * (.03 + .4 * p5(max(vt.z, 0.)))) * (1. - cv); rough = 1.; } else { b = wood * (1. - .55 * smoothstep(.02, 0., min(e, min(abs(q.y - 1.), abs(q.y - .12))) - .004)); rough = .55; } } // 木格門
      else { let nr = floor(u / .52); let nx = fract(u / .52); let hang = ph - .62 - .05 * sin(U.eye.w * 1.7 + nr * 1.9); if (q.y < .85) { b = wood * 1.3 * (1. - .6 * step(fract(q.x * 3.1), .035)) * (1. - .5 * step(.8, q.y)); rough = .6; ao = .5 + .5 * q.y; } else if (q.y > hang && hs > .8 && abs(nx - .5) < .485) { let fo = sin(nx * 14. + U.eye.w * 1.3 + nr); b = i.c * 1.3 * (.8 + .2 * fo); n = normalize(ng + Tw * fo * .25); rough = .95; } else { let row = floor(P.y / .4); let kind = h2(vec2f(row, floor(hs * 97.))); let wd = .1 + .16 * fract(kind * 7.); let id = vec2f(floor(P.x / wd) + hs * 71., row); let r = h2(id); let it = vec2f(abs(fract(P.x / wd) - .5) * wd, fract(P.y / .4) * .4); let nk = kind < .4; let hh_ = select(.1 + .2 * mix(kind, r, .35), .2 + .1 * r, nk); let hw_ = wd * select(select(.44, .5 * sqrt(max(1. - pow(it.y / hh_ * 2. - 1., 2.), 0.)), kind > .75), mix(.4, .14, smoothstep(.55, .75, it.y / hh_)), nk); b = vec3f(.02); let li = (on * 1.3 + .05) * vec3f(1., .72, .42) + sky_ * .22; if (it.y < .025) { em = wood * li; } else if (it.x < hw_ && it.y < hh_ && r > .08 && P.y < ph - .5) { let hue = fract(kind * 13. + floor(r * 2.) * .37); let c0 = mix(vec3f(.55, .1, .05), mix(vec3f(.6, .42, .16), mix(vec3f(.1, .22, .11), mix(vec3f(.5, .46, .38), vec3f(.13, .16, .24), step(.82, hue)), step(.62, hue)), step(.42, hue)), step(.2, hue)) * (.6 + .5 * r); em = c0 * li * (.35 + .75 * smoothstep(hw_, 0., it.x)) * (.6 + .5 * step(.35, abs(it.y / hh_ - .5) * 2.)); } else { em = room(P, normalize(vt), half_ + .4, ph + .2, 3.6, hs) * (on * .8 + .03) + vec3f(.05, .035, .02) * sky_; } rough = 1.; } } } } // 開著的店：檯子、布簾、架上的貨
  else if (k == 10u || k == 11u) { let T0 = vec3f(i.l.z, 0., -i.l.x); let id = floor(hs * select(8., 16., k == 10u)); if (abs(i.l.z) > .5) { let q = vec2f(.5 - dot(i.o, T0) / i.h.x, 1. - i.o.y / i.h.y); let c0 = select(vec4f((id % 2.) * .5, .5625 + floor(id / 2.) * .109375, .5, .109375), vec4f((id % 8.) * .125, floor(id / 8.) * .28125, .125, .28125), k == 10u); let g = vec2f(dot(ox, T0) / i.h.x, -ox.y / i.h.y); let g2 = vec2f(dot(oy, T0) / i.h.x, -oy.y / i.h.y); let t = textureSampleGrad(sgT, ani, c0.xy + clamp(q, vec2f(.01), vec2f(.99)) * c0.zw, g * c0.zw, g2 * c0.zw).rgb; b = t * (.72 + .4 * nz(i.o.xy * 5. + hs * 30.)); em = t * T[12].w * step(.42, fract(hs * 37.)) * 1.5; rough = .5; } else { b = vec3f(.1, .06, .035); rough = .6; } } // 招牌
  else if (k == 12u) { let st = step(.5, fract(i.o.x * 1.55)) * step(.45, fract(hs * 7.)); b = mix(i.c, vec3f(.62, .6, .55), st) * (.75 + .4 * nz(i.w.xz * 2.7 + hs * 20.)); n = normalize(ng + vec3f(cos(i.o.x * 6.) * .09, 0., 0.)); rough = .92; let th = pow(max(dot(-v, U.sun.xyz), 0.), 2.); em = b * U.sunCol.rgb * sun * .06 * (1. + th); if (ng.y < -.5) { em += b * U.sunCol.rgb * sun * .12; } } // 遮雨布，底下透光
  else if (k == 3u) { let sg = sign(i.l.z + 1e-4); let f = T[33].z; let uv = vec2f(i.o.x * sg, abs(i.o.z) / max(i.l.y, .3)); let gx = vec2f(ox.x * sg, sign(i.o.z) * ox.z / max(i.l.y, .3)); let gy = vec2f(oy.x * sg, sign(i.o.z) * oy.z / max(i.l.y, .3)); let s = tx(T[29].z, uv * f, gx * f, gy * f); b = mix(vec3f(dot(s.c * T[63].rgb, vec3f(.333))), s.c * T[63].rgb, .35) * i.c * (.45 + .75 * s.h); let Tw = normalize(cross(vec3f(0., 1., 0.), ng) + vec3f(1e-4, 0., 0.)); n = normalize(ng + Tw * s.n.x + normalize(cross(Tw, ng)) * -s.n.y); rough = .75; b = mix(b, vec3f(.05, .07, .025), smoothstep(.55, .8, nz(i.w.xz * .9)) * .35 * T[6].w); b = mix(b, vec3f(.8, .84, .9), smoothstep(.35, .6, ng.y) * snowy(i.w.y)); }
  else if (k == 8u) { b = vec3f(.5, .33, .08); rough = .35; }
  else { b *= .8 + .35 * nz(i.w.xz * 9. + i.w.y * 7.); rough = .7; }
  if (k == 4u || k == 6u) { let q = snowy(i.w.y) * smoothstep(.5, .75, n.y + (nz(i.w.xz * 3.) - .5) * .4); b = mix(b, vec3f(.8, .84, .9), q); }
  let wet = T[9].w * smoothstep(-.2, .6, ng.y + .35); if (wet > .01) { b *= 1. - .4 * wet; rough = mix(rough, .2, wet * .85); }
  let nl = max(dot(n, U.sun.xyz), 0.); var c = b * (U.sunCol.rgb * nl * sun / PI + amb(n) * ao) + lamps(b, i.w, n, v, wet * .8) + em; if (rough < .78) { c += gloss(n, v, rough, .035, sun, ao * .8); } return out_(c, i.w);
}
// ── 遠景的樹：八個方向、平視和俯視預先拍好，配上法線照樣吃光 ──
struct IM { @builtin(position) pos: vec4f, @location(0) w: vec3f, @location(1) a: vec2f, @location(2) b: vec2f, @location(3) @interpolate(flat) k: vec4f, @location(4) @interpolate(flat) c: vec3f }
@vertex fn vimp(@builtin(vertex_index) vi: u32, @location(3) a: vec3f, @location(4) r: vec4f, @location(5) s0: vec4f, @location(6) c: vec4f) -> IM {
  var o: IM; o.pos = vec4f(2., 2., 2., 1.); let d = distance(a.xz, U.eye.xz); if (d < T[37].x - 6.) { return o; } let s = s0.xyz * 64.; let row = u32(r.w * 255. + .5) - 1u; let bw = T[64u + (row >> 2u) * 2u][row & 3u] * s.x; let e = U.eye.xyz - a - vec3f(0., s.y * .5, 0.); let az = atan2(e.x, e.z); let top = e.y > length(e.xz) * .55; let ph = select(0., .8727, top); let g = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.;
  let R = vec3f(cos(az), 0., -sin(az)); let up = vec3f(-sin(az) * sin(ph), cos(ph), -cos(az) * sin(ph)); let Y = .5 * cos(ph) * s.y + .5 * bw * sin(ph) + .02 * s.y; o.w = a + vec3f(0., s.y * .5, 0.) + R * g.x * bw * .5 + up * g.y * Y; let W = T[13].x; let gs = gust(a.xz); o.w += vec3f(T[37].y, 0., T[37].z) * (g.y * .5 + .5) * s.y * .0013 * W * (.25 + gs * 1.5);
  let q = fract((az - r.x * TAU) / TAU + 2.) * 8.; let i0 = floor(q); let cell = select(0., 8., top); let u = (g.x * .5 * .985 + .5); let y = (f32(row) + .5 - g.y * .5 * .985) / 6.; o.a = vec2f((cell + i0 % 8. + u) / 16., y); o.b = vec2f((cell + (i0 + 1.) % 8. + u) / 16., y); o.k = vec4f(q - i0, r.x * TAU, r.z * cs(o.w), smoothstep(T[37].x - 6., T[37].x, d) * smoothstep(T[12].z * 1.02, T[12].z * .9, d)); o.c = c.rgb * c.rgb * 2. * (.85 + .3 * r.y); o.pos = U.vp * vec4f(o.w, 1.); return o;
}
@fragment fn fimp(i: IM) -> SM { let q = mix(textureSample(imC, lin, i.a), textureSample(imC, lin, i.b), smoothstep(.2, .8, i.k.x)); let e = mix(textureSample(imN, lin, i.a), textureSample(imN, lin, i.b), smoothstep(.2, .8, i.k.x)); let a = clamp((q.a - .36) / max(fwidth(q.a), .12) + .5, 0., 1.); let m = cover(a, i.pos.xy) & select(15u & ~cover(1. - i.k.w, i.pos.xy), 15u, i.k.w >= 1.); if (m == 0u) { discard; } let l = normalize(e.rgb / max(e.a, .02) * 2. - 1.); let c = cos(i.k.y); let s = sin(i.k.y); let n = vec3f(c * l.x + s * l.z, l.y, -s * l.x + c * l.z); let v = normalize(U.eye.xyz - i.w); let g0 = q.rgb / max(q.a, .02); var b = g0 * g0 * i.c; b = mix(b, vec3f(.78, .82, .88), smoothstep(.3, .75, n.y * .6 + (nz(i.w.xz * 2.3 + i.w.y * 1.7) - .5) * 1.1) * .8 * snowy(i.w.y)); return SM(out_(leafy(b, n, v, i.k.z, .8), i.w), m); }
// ── 草：實拍的草叢，近的小而密、遠的大而疏；顏色取自腳下的地面 ──
fn turf(p: vec2f, d: f32, far: f32) -> vec4f { let m = msk(p); let g = nrm(p); let ny = sqrt(max(1. - g.x * g.x - g.y * g.y, 0.)); let off = -m.sd; if (off < select(-.4, 1.3, T[4].w == 2.) || m.dep > -.25 || (m.g > .45 && m.dep < 0.)) { return vec4f(0.); } let h = hgf(p); let pt = nz(p * .23 + 3.) * .65 + nz(p * .9) * .35; return vec4f(g.x, g.y, h, T[5].w * smoothstep(far, far * .7, d) * smoothstep(.66, .82, ny) * smoothstep(-.4, 1.8, off + (pt - .5) * 2.) * smoothstep(T[5].x + 40., T[5].x - 60., h) * smoothstep(.2, .5, pt)); }
fn turfC(p: vec2f) -> vec3f { let k = smoothstep(.36, .64, nz(p * .017) * .75 + nz(p.yx * .13 + 31.) * .6 - .1); return mix(textureSampleLevel(cT, rep, p * T[31].z, i32(T[27].z + .5), 5.).rgb * T[7].rgb, textureSampleLevel(cT, rep, p * T[31].w, i32(T[27].w + .5), 5.).rgb * T[8].rgb, k); }
@vertex fn vtuft(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> FO {
  var o: FO; o.pos = vec4f(2., 2., 2., 1.); let far = ii >= 11664u; let N = select(108u, 80u, far); let k = select(ii, ii - 11664u, far); let sp = select(.25, .95, far); let fw = normalize(U.fwd.xz + 1e-4); let id = floor((U.eye.xz + fw * select(8., 27., far)) / sp) + vec2f(f32(k % N), f32(k / N)) - f32(N / 2u); let r = vec2f(h2(id + 9.), h2(id + 37.)); let p = (id + r) * sp; let d = distance(p, U.eye.xz); if (d > select(20., 58., far) || (far && d < 11.)) { return o; }
  let t = turf(p, d, select(20., 58., far)); var H = t.w * (.5 + .65 * r.y) * (.45 + 1.1 * nz(p * .47 + 9.)) * select(1., smoothstep(11., 18., d) * 1.25, far); var pic = vec3f(1.); if (T[7].w > 0.) { pic = textureSampleLevel(picT, lin, uvA(p), 0.).rgb; H *= smoothstep(1.03, 1.3, pic.g / max(max(pic.r, pic.b), .001)); } if (H < .05) { return o; }
  let q = vi % 6u; let c = vec2f(f32(q == 1u || q == 2u || q == 4u), f32(q == 2u || q == 4u || q == 5u)); let a = r.x * 6.28 + f32(vi / 6u) * 1.05; let ax = vec2f(cos(a), sin(a)); let sd = vec2f(-ax.y, ax.x); let W = H * (1.7 + .7 * fract(r.y * 13.)); let gs = gust(p);
  let B = p + ax * (c.x - .5) * W + sd * (c.y * .32 - .06) * H + T[37].yz * (.1 + T[13].x * .05) * gs * c.y * H + sin(U.eye.w * 3.3 + r.x * 40. + gs * 6.) * .03 * c.y * H; o.w = vec3f(B.x, mix(t.z, hgf(p + ax * (c.x - .5) * W), .85) + (c.y - .08) * H, B.y);
  let dry = fract(r.x * 7.) < T[65].w; let cell = select(vec4f(712., 640., 1002., 766.), vec4f(722., 910., 1010., 1022.), dry) / 1024.; o.uv = vec2f(mix(cell.x, cell.z, c.x), mix(cell.w, cell.y, c.y)); o.n = normalize(vec3f(t.x, 1.1, t.y) + vec3f(sd.x, 0., sd.y) * .3); let av = select(vec3f(.195, .228, .079), vec3f(.434, .328, .159), dry); o.c = mix(turfC(p) * pic / av, T[65].rgb / vec3f(.195, .228, .079), select(.4, 0., dry)) * .5 * (.8 + .45 * r.y); o.ao = min(.45 + .55 * c.y, .99) + 30.; o.m = vec4f(0., r.x, nrm(p).z, 0.); o.pos = U.vp * vec4f(o.w, 1.); return o;
}

// ── 天空 ──
struct S_ { @builtin(position) pos: vec4f, @location(0) w: vec3f, @location(1) uv: vec2f, @location(2) @interpolate(flat) k: vec4f }
fn rayD(uv: vec2f) -> vec3f { return normalize(U.fwd.xyz + U.right.xyz * uv.x / U.proj.x + U.up.xyz * (uv.y - U.proj.z) / U.proj.y); }
@vertex fn vfog(@builtin(vertex_index) i: u32) -> S_ { var o: S_; let p = vec2f(f32(i & 1u) * 4. - 1., f32(i >> 1u) * 4. - 1.); o.pos = vec4f(p, 1., 1.); o.uv = p; return o; }
@fragment fn fback(i: S_) -> @location(0) vec4f { let r = rayD(i.uv); let m = dot(r, U.sun.xyz); if (T[4].z > 1.5 && r.y < -.0004 && U.eye.y > T[4].y) { var c = farsea(r); if (T[2].z > 0.) { let hf = 256. * T[1].z; let q0 = normalize(r.xz + 1e-5); var ld = 0.; for (var k = -4; k <= 4; k++) { let a = f32(k) * .022; let q = vec2f(q0.x * cos(a) - q0.y * sin(a), q0.x * sin(a) + q0.y * cos(a)); let e = (hf - sign(q) * (U.eye.xz - T[1].xy - hf)) / max(abs(q), vec2f(1e-4)); ld += smoothstep(0., 60., hgt(U.eye.xz + q * (min(e.x, e.y) - T[1].z * 2.))) * (5. - abs(f32(k))) * .04; } c = mix(c, vec3f(.03, .045, .03) * (amb(vec3f(0., 1., 0.)) + U.sunCol.rgb * .3), ld * .8); } return vec4f(air(c, U.eye.xyz + r * (U.eye.y - T[4].y) / -r.y), 9999.); }
  let sq = skuv(vec3f(r.x, max(r.y, .002), r.z)); let sz = vec2f(textureDimensions(syT)); let se = textureSampleLevel(skT, pan, sq, 0.).rgb; let sf = sq * sz - .5; let sg = fract(sf); let sb = floor(sf) + .5; let w1 = sg * sg * (3. - 2. * sg) * .6 + sg * .4; let sy = textureSampleLevel(syT, pan, (sb + w1) / sz, 0.).r; let sl = dot(se, vec3f(.25, .5, .25)); var c = mix(undo(se + (sy - sl) * smoothstep(-.02, .03, r.y)), pano(vec3f(r.x, .002, r.z), 6.), smoothstep(.035, -.03, r.y)); { let l = max(max(c.r, c.g), c.b); let e = max(l - .42, 0.); c *= (min(l, .42) + e / (1. + e * 1.05)) / max(l, .001); } if (T[2].w > 0.) { c = mix(c, hz(r), T[2].w * smoothstep(.17, -.01, r.y)); } c += U.sunCol.rgb * U.e[11].y * (smoothstep(.99996, .99999, m) * 26. + pow(max(m, 0.), 3000.) * .5); return vec4f(min(c, vec3f(60.)), 9999.); }
// ── 半透明：雲海、雲朵、風雪雨葉 ──
fn bl(p: vec2f) -> f32 { return abs(nz(p) * 2. - 1.); }
fn cl(p: vec2f, d: f32) -> f32 { let t = U.eye.w * T[10].w; let q = p + (vec2f(nz(p * .004), nz(p.yx * .004 + 7.)) - .5) * 160.; return nz(q * .0028 + vec2f(t * .02, 0.)) * .42 + bl(q * .0085 + vec2f(t * .06, 0.)) * .3 + bl(q * .021 - vec2f(t * .1, 9.)) * .17 + mix(.5, bl(q * .052 + vec2f(t * .2, 4.)), smoothstep(2200., 500., d)) * .08 + mix(.5, nz(q * .12), smoothstep(900., 200., d)) * .03; } // 遠了就收掉小顆粒，免得閃
fn under() -> f32 { return smoothstep(T[10].y * .1, -T[10].y * .5, U.eye.y - T[10].x); }
@vertex fn vsheet(@builtin(vertex_index) vi: u32, @builtin(instance_index) L: u32) -> G_ { var o: G_; let c = clip_(vi, L); o.w = vec3f(c.p.x, T[10].x + (cl(c.p, distance(c.p, U.eye.xz)) - .5) * T[10].y * 1.7 * (1. - .75 * under()), c.p.y); o.q = c.p; o.pos = U.vp * vec4f(o.w, 1.); return o; }
@fragment fn fsheet(i: G_) -> @location(0) vec4f {
  let w = i.w; let d = distance(w, U.eye.xyz); let v = (U.eye.xyz - w) / d; let e = 6. + d * .012; let h = cl(w.xz, d); let H = T[10].y * 1.7 * (.45 + 2.3 * smoothstep(3200., 250., d)); let n = normalize(vec3f((h - cl(w.xz + vec2f(e, 0.), d)) * H / e, 1., (h - cl(w.xz + vec2f(0., e), d)) * H / e)); // 遠的雲海看起來平滑
  let gap = w.y - hgt(w.xz); let wisp = nz(w.xz * .06 + U.eye.w * T[10].w * .1) * .6 + nz(w.xz * .17) * .4; var a = smoothstep(0., T[10].y * .75, gap + (wisp - .5) * T[10].y * .6) * smoothstep(14., 110., d) * smoothstep(0., .07, abs(v.y) + .02) * .98; let un = under(); var hole = 1.; if (T[39].z > 0.) { hole = smoothstep(0., .16, h * .75 + (wisp - .5) * .12 - mix(.62, .1, smoothstep(.26, .56, deck(w.xz, gap)))); } a *= hole; // 有下緣的雲層會有破洞，看得到底下的山谷
  if (a < .01 && un < .01) { discard; }
  let L = U.sun.xyz; let l = clamp(dot(n, L) * .55 + .45, 0., 1.); let m = max(dot(-v, L), 0.); let thin = smoothstep(.62, .25, h); let hh_ = smoothstep(.22, .72, h); let li = smoothstep(.12, .95, l); let c = T[11].rgb * (amb(n) * (.42 + .75 * hh_) + U.sunCol.rgb * (.004 + select(.062, .16, T[39].z > 0.) * li * li * (.25 + .9 * hh_) + .03 * pow(m, 6.) * (.3 + thin))); let q = haze(c, -v, d); let a2 = mix(a, .97 * clamp(gap / 30., 0., 1.) * hole, un); return vec4f(mix(q, T[11].rgb * amb(vec3f(0., 1., 0.)) * (.5 + .5 * h), un) * a2, a2);
}
@fragment fn ffog(i: S_) -> @location(0) vec4f { let r = rayD(i.uv); let e = U.eye.y - T[10].x; let h = T[10].y; var L = 0.; if (r.y > 0.) { L = (h - max(e, select(-1e9, -T[39].z, T[39].z > 0.))) / max(r.y, .02); } else { L = select(3000., 0., e > h); } if (T[39].z > 0.) { L = 260. * rho(U.eye.y) * smoothstep(.3, .5, deck(U.eye.xz, 0.)); } let a = 1. - exp(-T[10].z * L * .8 * select(smoothstep(1.3, .6, e / h), 1., T[39].z > 0.)); return vec4f(mistC(r) * a, a); }
@group(1) @binding(3) var<storage, read> pf: array<vec4f>;
@vertex fn vpuff(@builtin(vertex_index) vi: u32, @builtin(instance_index) n: u32) -> S_ { var o: S_; let q = pf[n * 2u]; let k = pf[n * 2u + 1u]; let c = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let z = normalize(U.eye.xyz - q.xyz); let r = normalize(cross(vec3f(0., 1., 0.), z) + vec3f(1e-4, 0., 0.)); let u = cross(z, r); o.w = q.xyz + (r * c.x * k.x + u * c.y * k.y) * q.w; o.uv = c; o.k = k; o.pos = U.vp * vec4f(o.w, 1.); return o; }
// 雲朵：沿著視線往雲裡走幾步，累積厚度；朝太陽那面亮、底下暗、邊緣透光
@fragment fn fpuff(i: S_) -> @location(0) vec4f { let r2 = dot(i.uv, i.uv); if (r2 > 1.) { discard; } let d = distance(i.w, U.eye.xyz); let v = (U.eye.xyz - i.w) / d; let sd = i.k.z * 91.; let zz = sqrt(1. - r2); var T_ = 1.; var L = 0.; let sun = vec3f(dot(U.sun.xyz, U.right.xyz), dot(U.sun.xyz, U.up.xyz), dot(U.sun.xyz, v)); for (var k = 0; k < 6; k++) { let z = zz * (1. - f32(k) * .36); let p = vec3f(i.uv, z); let q = p.xy * 2.1 + vec2f(z * 1.3, -z * .9) + sd; let n1 = nz(q * 1.4 + U.eye.w * .03) * .55 + nz(q * 3.3 - U.eye.w * .05) * .28 + nz(q * 7.7) * .17; let den = clamp((1. - length(p) * .92) * 1.35 - (1. - n1) * .95, 0., 1.); if (den > .01) { let q2 = q + sun.xy * .5; let n2 = nz(q2 * 1.4 + U.eye.w * .03) * .55 + nz(q2 * 3.3 - U.eye.w * .05) * .28; let l = exp(-max((1. - length(p + sun * .35) * .92) * 1.35 - (.83 - n2) * .95, 0.) * 3.4); let a = 1. - exp(-den * 3.2); L += T_ * a * l; T_ *= 1. - a; if (T_ < .03) { break; } } } let al = (1. - T_) * i.k.w * smoothstep(1.5, 30., d); if (al < .006) { discard; } let m = max(dot(-v, U.sun.xyz), 0.); let lit = L / max(1. - T_, .01); let c = T[11].rgb * (amb(vec3f(0., i.uv.y * .8 + .1, 0.)) * 1.05 + U.sunCol.rgb * lit * (.2 + .5 * pow(m, 8.))); return vec4f(air(c, i.w) * al, al); }
// 天候跟著鏡頭無限循環；速度越快拉得越長，下坡時就是迎面而來的雪和雨。種類 1 雪、2 雨、3 葉、4 塵光
@vertex fn vwx(@builtin(vertex_index) vi: u32, @builtin(instance_index) n: u32) -> S_ {
  var o: S_; let k = u32(T[13].w); let f = f32(n); let B = vec3f(34., 22., 34.); let r = vec3f(h1(f + .13), h1(f + 7.7), h1(f + 19.1)); let t = U.eye.w; let wd = vec3f(T[37].y, 0., T[37].z) * T[13].x; var vel = wd + vec3f(0., -1.3, 0.); if (k == 2u) { vel = wd * .6 + vec3f(0., -9., 0.); } if (k == 3u) { vel = wd * .7 + vec3f(0., -.9, 0.); } if (k == 4u) { vel = vec3f(.2, .06, .1); }
  let wob = vec3f(sin(t * .9 + f), sin(t * .7 + f * 1.3) * .3, cos(t * .8 + f * 2.1)) * select(.7, 0., k == 2u); let w0 = r * B + vel * t + wob; let ctr = U.eye.xyz + U.fwd.xyz * 13.; let w = ctr + (fract((w0 - ctr) / B) - .5) * B; let rel = vel - T[14].xyz; let sp = length(rel); let to = normalize(U.eye.xyz - w); let c = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; var ax = rel / max(sp, .01); var sd = normalize(cross(ax, to) + 1e-5); if (k == 3u) { let q = t * (1.5 + r.x * 2.) + f; ax = normalize(vec3f(sin(q), cos(q * .7 + r.y * 6.), sin(q * .8 + r.z * 6.))); sd = normalize(cross(ax, vec3f(cos(q * .6), .4, sin(q * .9))) + 1e-5); } let d = distance(w, U.eye.xyz);
  var size = select(.011, .0026, k == 2u) * (.6 + r.x); if (k == 3u) { size = .016 * (.6 + r.x); } if (k == 4u) { size = .008; } size *= clamp(d * .35, .6, 2.4); let len_ = select(size + min(sp * select(.007, .016, k == 2u), .9), size * 2.1, k == 3u); var a = smoothstep(.8, 2.6, d) * smoothstep(17., 11., d); if (hgt(w.xz) > w.y) { a = 0.; }
  o.w = w + ax * c.x * len_ + sd * c.y * size; o.uv = c; o.k = vec4f(f32(k), a, r.y, clamp(len_ / size, 1., 30.)); o.pos = U.vp * vec4f(o.w, 1.); return o;
}
@fragment fn fwx(i: S_) -> @location(0) vec4f { let k = u32(i.k.x); let r = select(dot(i.uv, i.uv), abs(i.uv.y) / max((1. - i.uv.x * i.uv.x) * .95, .01), k == 3u); if (r > 1. || i.k.y < .01) { discard; } let l = amb(vec3f(0., 1., 0.)) * 1.1 + U.sunCol.rgb * .2; let thin = i.k.y * (1. - r) / sqrt(i.k.w) * 1.9; if (k == 3u) { let c = mix(vec3f(.34, .15, .035), vec3f(.36, .3, .06), i.k.z) * (.75 + .5 * smoothstep(.0, .12, abs(i.uv.y))) * (l + U.sunCol.rgb * .06); return vec4f(c * i.k.y, i.k.y); } if (k == 4u) { return vec4f(U.sunCol.rgb * .22 * thin, 0.); } let a = min(thin * select(1.1, .42, k == 2u), 1.); return vec4f(l * a * select(1., .75, k == 2u), a); }
@vertex fn vveil(@builtin(vertex_index) i: u32) -> S_ { var o: S_; o.pos = vec4f(f32(i & 1u) * 4. - 1., f32(i >> 1u) * 4. - 1., 0., 1.); return o; }
@fragment fn fveil(i: S_) -> @location(0) vec4f { return vec4f(mistC(vec3f(0., 1., 0.)) * T[13].z, T[13].z); }
`;
  // 影子圖：只要位置；枝葉照透明度鏤空，地上才有光斑
  const CAST = () => root.Shaders.COMMON.replace(/fn sky\([\s\S]*$/, '').replace(/fn skyLow\([\s\S]*?\n}\n/, '') + HEAD + /* wgsl */`
@group(0) @binding(2) var nT: texture_2d<f32>; @group(0) @binding(3) var rep: sampler; @group(0) @binding(4) var lfT: texture_2d<f32>;
fn nz(p: vec2f) -> f32 { let i = floor(p); let f = p - i; return textureSampleLevel(nT, rep, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }
` + PLANT.match(/fn gust[^\n]*\nfn stand[^\n]*\n/)[0] + /* wgsl */`
struct CO { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vcast(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) u: vec3f, @location(3) a: vec3f, @location(4) r: vec4f, @location(5) s: vec4f, @location(6) c: vec4f) -> CO { var o: CO; o.pos = U.sunVP * vec4f(stand(p, n.w, a, r.x * 6.2831853, s.xyz * 64.), 1.); o.uv = u.xy; return o; }
@fragment fn fcast(i: CO) { if (textureSampleLevel(lfT, rep, i.uv, 1.5).a < .42) { discard; } }
`;
  // 預拍：一次畫 16 個方向（前 8 平視、後 8 俯視）
  const BAKE = /* wgsl */`
@group(0) @binding(0) var<uniform> W: vec4f; @group(0) @binding(1) var lfT: texture_2d<f32>; @group(0) @binding(2) var cT: texture_2d_array<f32>; @group(0) @binding(3) var ani: sampler;
struct BO { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) n: vec3f, @location(2) ao: f32, @location(3) @interpolate(flat) k: f32 }
@vertex fn vbake(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) u: vec3f, @builtin(instance_index) i: u32) -> BO { var o: BO; let a = f32(i & 7u) * .78539816; let ph = select(0., .8727, i > 7u); let q = p - vec3f(0., .5, 0.); let r = vec3f(cos(a), 0., -sin(a)); let up = vec3f(-sin(a) * sin(ph), cos(ph), -cos(a) * sin(ph)); let d = vec3f(sin(a) * cos(ph), sin(ph), cos(a) * cos(ph)); o.pos = vec4f((f32(i) + .5 + dot(q, r) / W.x * .985) / 8. - 1., dot(q, up) / (.5 * cos(ph) + .5 * W.x * sin(ph) + .02) * .985, .5 - dot(q, d) * .4, 1.); o.uv = u.xy; o.n = n.xyz; o.ao = fract(u.z); o.k = floor(u.z + .001); return o; }
struct BF { @location(0) c: vec4f, @location(1) n: vec4f, @builtin(sample_mask) m: u32 }
@fragment fn fbake(i: BO) -> BF { let t = textureSample(lfT, ani, i.uv); let b = textureSample(cT, ani, i.uv * W.z, i32(W.y)); let n = vec4f(normalize(i.n) * .5 + .5, 1.); let wd = fwidth(t.a); if (i.k > .5) { return BF(vec4f(sqrt(b.rgb * .75), 1.), n, 15u); } let a = clamp((t.a - .45) / max(wd, .1) + .5, 0., 1.); let c = u32(floor(a * 4. + .5)); if (c == 0u) { discard; } return BF(vec4f(sqrt(t.rgb * (.3 + .7 * i.ao)), 1.), n, select(select(select(15u, 13u, c == 3u), 9u, c == 2u), 8u, c == 1u)); }
`;
  // 飛沫：雪粉、雪塊、塵土、石礫、水花、水霧。位置用公式直接算（重力＋空氣阻力＋風），不用每格模擬；會受光、有影子、逆光會透亮
  // 每顆五格：起點與出生時間、初速與壽命、大小（起始、每秒變大、重力、阻力）、種類（0 雪粉、1 雪塊、2 塵、3 石礫、4 水珠、5 水霧）與亂數與濃度、顏色
  const SPRAY = /* wgsl */`
@group(1) @binding(0) var<storage, read> sy: array<vec4f>;
struct Y_ { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) w: vec3f, @location(2) @interpolate(flat) k: vec4f, @location(3) @interpolate(flat) c: vec4f }
@vertex fn vspray(@builtin(vertex_index) vi: u32, @builtin(instance_index) n: u32) -> Y_ {
  var o: Y_; o.pos = vec4f(2., 2., 2., 1.); let a = sy[n * 5u]; let b = sy[n * 5u + 1u]; let s = sy[n * 5u + 2u]; let k = sy[n * 5u + 3u]; let t = U.eye.w - a.w; if (t < 0. || t >= b.w) { return o; }
  let e = (1. - exp(-s.w * t)) / s.w; let slow = t - e; let wind = vec3f(T[37].y, .04, T[37].z) * T[13].x; let p = a.xyz + b.xyz * e + (wind * min(s.w * .5, 1.) - vec3f(0., s.z / s.w, 0.)) * slow; let v = b.xyz * exp(-s.w * t) - vec3f(0., s.z / s.w, 0.) * (1. - exp(-s.w * t)); let to = U.eye.xyz - p; let d = length(to); if (d < .5) { return o; }
  let u = t / b.w; let kind = u32(k.x); let soft = kind == 0u || kind == 2u || kind == 5u; let c = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let z = to / d; var r = normalize(cross(vec3f(0., 1., 0.), z) + vec3f(1e-4, 0., 0.)); var q = cross(z, r); var len = 1.; let sz = max(s.x + s.y * select(t, sqrt(t), soft), d * .0011);
  if (kind == 4u) { let sp = length(v); let ax = v / max(sp, .01); r = normalize(ax - z * dot(ax, z) + r * .02); q = cross(z, r); len = 1. + min(sp * .011 / sz, 7.); } else { let g = k.y * 6.28 + select(t * (k.y - .5) * 9., t * (k.y - .5) * .7, soft); let r0 = r; r = r0 * cos(g) + q * sin(g); q = q * cos(g) - r0 * sin(g); }
  o.w = p + (r * c.x * len + q * c.y) * sz; o.uv = c; o.pos = U.vp * vec4f(o.w + select(0., .9 * min(sz, d * .5), soft) * z, 1.); // 霧往鏡頭挪一點，才不會被地面或浪面切出一條直線
  o.k = vec4f(k.x, k.y, u, k.z * select(smoothstep(.5, 1.4, d), smoothstep(.8, 3.4, d), soft)); o.c = sy[n * 5u + 4u]; return o;
}
// 霧靠近地面就淡掉；水霧是靠近水面（海面取平均高度），不然下緣會被水切成一直線
fn rest(p: vec2f, wet: bool) -> f32 { let g = hgt(p); if (!wet) { return g; } let d = select(msk(p).dep, T[4].y - g, T[4].z > 1.5); return g + select(-.3, d + .06, d > .05); }
fn lit1(w: vec3f) -> f32 { let q = U.sunVP * vec4f(w, 1.); let u = q.xy * vec2f(.5, -.5) + .5; if (any(u < vec2f(0.)) || any(u > vec2f(1.)) || q.z > 1.) { return 1.; } return textureSampleCompareLevel(shT, shS, u, q.z - .002); }
@fragment fn fspray(i: Y_) -> @location(0) vec4f {
  let r2 = dot(i.uv, i.uv); if (r2 > 1.) { discard; } let kind = u32(i.k.x); let u = i.k.z; let v = normalize(U.eye.xyz - i.w); let sun = U.sunCol.rgb * nrm(i.w.xz).z * lit1(i.w); let back = pow(max(dot(-v, U.sun.xyz), 0.), 5.); var a = i.k.w; var c = vec3f(0.);
  let N = normalize(U.right.xyz * i.uv.x + U.up.xyz * i.uv.y + v * sqrt(max(1. - r2, 0.)) + vec3f(0., .25, 0.)); let nl = dot(N, U.sun.xyz);
  if (kind == 0u || kind == 2u || kind == 5u) { // 霧狀：用亂數咬出一團一團的邊
    let sd = i.k.y * 57.; let n = nz(i.uv * 1.7 + sd) * .5 + nz(i.uv * 3.9 - sd + u * .8) * .32 + nz(i.uv * 9.1 + sd * 2.) * .18; let e = 1. - r2; a *= smoothstep(.12 + u * .38, .75 + u * .3, e * .72 + n * .62) * e * (1. - u) * smoothstep(0., .05, u + .02) * smoothstep(-.05, .28, i.w.y - rest(i.w.xz, kind == 5u)); if (a < .004) { discard; }
    let lit = smoothstep(-.7, .9, nl + (n - .5) * 1.1); c = i.c.rgb * (sun * (.03 + .25 * lit) + amb(N) * (.5 + .35 * lit)) + sun * back * mix(vec3f(1.), i.c.rgb, .5) * select(.32, .1, kind == 2u) * (1. - a * .5);
  } else if (kind == 4u) { let h = max(dot(normalize(v + U.sun.xyz), N), 0.); a *= smoothstep(1., .5, r2) * (1. - u * u); c = i.c.rgb * (amb(N) * .7 + sun * .16) + sun * (pow(h, 60.) * 5. + back * .8); }
  else { a *= step(r2, .5 + .5 * nz(i.uv * 1.6 + i.k.y * 31.)) * (1. - smoothstep(.8, 1., u)); if (a < .02) { discard; } c = i.c.rgb * (sun * (max(nl, 0.) * .31 + .05) + amb(N)); }
  return vec4f(c * a, a);
}`;
  root.LandGL = { NX, NZ, NF, M, NW, CALC, spray: () => BASE() + SPRAY, land: () => BASE() + GRID + LAND, plant: () => BASE() + GRID + PLANT, CAST, BAKE };
})(window);
