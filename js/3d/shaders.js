// WebGPU 著色器（WGSL）
(function (root) {
  'use strict';
  const COMMON = /* wgsl */`
struct Light { a: vec4f, b: vec4f, c: vec4f } // 線段兩端（a.w 半徑、b.w 要不要投影）、顏色
struct Cam { vp: mat4x4f, sunVP: mat4x4f, eye: vec4f, right: vec4f, up: vec4f, fwd: vec4f, sun: vec4f, sunCol: vec4f, fog: vec4f, misc: vec4f, res: vec4f, proj: vec4f, fx: vec4f, glow: vec4f, lights: array<Light, 16>, e: array<vec4f, 20> }
// e（各攤位的環境，engine.js 的 envPack 填）：0 天頂、天空種類；1 地平線、雲量；2 地平線光、星星；3 上方環境光、地面種類；4 下方環境光、霧高度；5 側面環境光、閃電；6 調色、飽和；7 暗部色、對比；8 地面甲、濕；9 地面乙、曝光；10 對焦距離、景深、光束、泛光；11 日月大小、亮度、山高、環境遮蔽；12 山色、隕石坑；13 雲色、雲底亮度；14～15 天氣甲；16～17 天氣乙；18 行星方向、大小；19 畫面被劃開的線（位置、角度、錯開多少）
// eye.w 時間；sun.w 光追；misc：捲動、燈數、光追物件數、能量；res：寬、高、1/寬、1/高；fx：徑向模糊、色差、閃白、暗角
struct Inst { r0: vec4f, r1: vec4f, r2: vec4f, tint: vec4f, clip: vec4f, misc: vec4f, ext: vec4f } // misc：溶解、亂數、受擊、熱度；ext：紋理、紋理大小、粗糙（負＝不改）、紋理發光
@group(0) @binding(0) var<uniform> U: Cam;
fn h1(p: f32) -> f32 { return fract(sin(p * 127.1) * 43758.5453); }
fn h2(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h3(p: vec3f) -> f32 { var q = fract(p * .1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
fn vn(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2f(1, 0)), u.x), mix(h2(i + vec2f(0, 1)), h2(i + vec2f(1, 1)), u.x), u.y); }
fn vn3(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3f(1, 0, 0)), u.x), mix(h3(i + vec3f(0, 1, 0)), h3(i + vec3f(1, 1, 0)), u.x), u.y), mix(mix(h3(i + vec3f(0, 0, 1)), h3(i + vec3f(1, 0, 1)), u.x), mix(h3(i + vec3f(0, 1, 1)), h3(i + vec3f(1, 1, 1)), u.x), u.y), u.z); }
fn p5(x: f32) -> f32 { let k = clamp(1. - x, 0., 1.); let q = k * k; return q * q * k; }
// U.right.w＝疊幾層雜訊（引擎填 5）。用變數而不寫死，編譯器才不會把迴圈展開，管線建立快十倍
fn fbm(p0: vec2f) -> f32 { var p = p0; var a = .5; var s = 0.; let n = i32(U.right.w); for (var i = 0; i < n; i++) { s += a * vn(p); p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
// 天空：顏色、日月、星、雲、山都由環境參數決定；種類 1 極光、2 都市天際線、3 太空、4 室內、5 熔岩雲。rough 越大越糊（給反射用）
fn skyLow(d: vec3f, rough: f32) -> vec3f {
  let kind = u32(U.e[0].w); let y = max(d.y, -.05); var c = mix(U.e[1].rgb, U.e[0].rgb, smoothstep(-.02, .5, y)); let m = max(dot(d, U.sun.xyz), 0.);
  c += U.e[2].rgb * exp(-max(y, 0.) * 13.) * (.55 + .45 * smoothstep(0., .9, dot(d.xz, normalize(U.sun.xz + vec2f(0., .001))))); if (kind == 4u) { return c; } c += U.sunCol.rgb * (pow(m, 24. / (1. + rough * 4.)) * .035 + pow(m, 260.) * .1); c += vec3f(.5, .6, 1.) * U.e[5].w * (.25 + vn(d.xz * 3. + U.eye.w) * .6);
  return c;
}
fn sky(d: vec3f, rough: f32) -> vec3f {
  var c = skyLow(d, rough); let kind = u32(U.e[0].w); if (rough >= .3 || kind == 4u) { return c; } let T = U.eye.w; let y = max(d.y, -.05); let m = max(dot(d, U.sun.xyz), 0.);
  if (kind == 3u) { // 太空：星雲、帶環的行星
    let q = d * 2.2; let n1 = fbm(q.xy * 1.3 + q.z * .8); let n2 = fbm(q.yz * 1.7 + n1 * 1.6 + 4.); c += vec3f(.55, .1, .42) * pow(n1, 3.) * 1.5 + vec3f(.05, .28, .55) * pow(n2, 3.) * 1.6 + vec3f(1., .55, .3) * pow(n1 * n2 * 1.9, 5.);
  }
  var cov = 0.; var ccol = vec3f(0.);
  if (U.e[1].w > 0. && y > .0) { let uv = d.xz / (y + .22); let cq = uv * 1.5 + vec2f(T * .012, 3.); let cl = fbm(cq); let away = fbm(cq - U.sun.xz * .22); let k = U.e[1].w; cov = smoothstep(.62 - k * .2, .9 - k * .12, cl + .06) * smoothstep(.0, .22, y) * min(k * 1.4, 1.); let sh = clamp(.55 + (away - cl) * -2.4, .12, 1.25); ccol = U.e[13].rgb * (pow(m, 6.) * .5 + .05 + U.e[13].w * sh); 
    if (kind == 5u) { let sw = fbm(cq * 1.4 + cl * 2.2 - T * .05); ccol = mix(vec3f(.05, .008, .006), vec3f(2.2, .5, .06), pow(sw, 3.) * 3.) ; cov = smoothstep(.2, .6, cl); } }
  if (U.e[2].w > 0.) { let g = floor(d * 190.); let st = h3(g); c += vec3f(.8, .9, 1.) * step(1. - .0015 * U.e[2].w, st) * smoothstep(-.02, .3, y + select(0., 1., kind == 3u)) * (.5 + .5 * sin(T * 3. + st * 9e3)) * (1. - cov) * 1.4; }
  if (kind == 1u) { // 極光：一層層往上疊的光簾
    var a = vec3f(0.); for (var i = 0; i < 16; i++) { let h = .7 + f32(i) * .055; let p = d.xz / (y + .3) * h * 1.3; let w = vn(p * .7 + vec2f(T * .05, 0.)) * 2.4; let r = 1. - abs(vn(vec2f(p.x * .55 + w, p.y * .32 - T * .03)) * 2. - 1.); let f = f32(i) / 15.; a += mix(vec3f(.08, 1., .42), vec3f(.55, .16, 1.), f) * pow(r, 11.) * (1. - f) * (.6 + .6 * vn(vec2f(p.x * 9., T * .7))); } c += a * .62 * smoothstep(.0, .14, y); }
  let sz = U.e[11].x; if (sz > 0.) { let th = 1. - sz; let disc = smoothstep(th, th + sz * .1 + .00006, m); let rx = normalize(cross(vec3f(0., 1., 0.), U.sun.xyz)); let ry = cross(U.sun.xyz, rx); let dq = vec2f(dot(d, rx), dot(d, ry)) / sqrt(2. * sz); let cr = fbm(dq * 3.4 + 7.); let dc = normalize(U.sunCol.rgb + .001) * U.e[11].y; c = mix(c, dc * mix(1., (.35 + .95 * cr) * (1. - .28 * dot(dq, dq)), U.e[12].w), disc); }
  if (kind == 3u) { let C = U.e[18].xyz; let R = U.e[18].w; let L = normalize(vec3f(-.7, .45, -.55)); let b = dot(d, C); let q = b * b - dot(C, C) + R * R; var tp = 1e9;
    if (q > 0. && b > 0.) { tp = b - sqrt(q); let n = normalize(d * tp - C); let tilt = n.y * .93 + n.x * .36; let band = fbm(vec2f(tilt * 7. + fbm(n.xz * 3.) * .8, tilt * 2.)); let lam = max(dot(n, L), 0.); c = mix(vec3f(.78, .33, .16), vec3f(1., .78, .52), band * 1.3) * (lam * 1.7 + .012) + vec3f(.25, .5, 1.) * pow(1. - max(dot(n, -d), 0.), 3.) * (.15 + lam) * 1.5; }
    let N = normalize(vec3f(.36, .9, .24)); let tr = dot(C, N) / dot(d, N); if (tr > 0. && tr < tp) { let p = d * tr - C; let r = length(p) / R; let a = smoothstep(1.35, 1.42, r) * smoothstep(2.3, 2.2, r) * (.35 + .65 * vn(vec2f(r * 26., 1.))) * (1. - .8 * smoothstep(.03, .0, abs(r - 1.86) - .02)); let bp = dot(p, L); let shd = select(1., .12, bp < 0. && length(p - L * bp) < R); c = mix(c, vec3f(1., .82, .6) * 1.1 * shd, a * .85); } }
  c = mix(c, ccol + c * .25, cov * .9);
  let az = atan2(d.x, d.z);
  if (U.e[11].z > 0.) { for (var i = 0; i < 2; i++) { let s = f32(i); let mh = U.e[11].z * (1. - s * .45); let q = az * (3.5 + s * 2.) + s * 9.; let r = mh * (.35 + .65 * vn(vec2f(q, 1. + s)) + .22 * vn(vec2f(q * 4., 5.)) + .07 * vn(vec2f(q * 15., 9.))); let g = fbm(vec2f(q * 5. + d.y * 14., d.y * 22.)); let sno = smoothstep(.45, .8, d.y / r + (g - .5) * .5) * U.e[9].w * 0.; let base = U.e[12].rgb * (.7 + .6 * g); c = mix(c, mix(base, U.e[1].rgb + U.e[2].rgb * .4, .55 - s * .45) + sno, smoothstep(r + .003, r - .003, d.y)); } }
  if (kind == 2u) { for (var i = 0; i < 3; i++) { let s = f32(i); let q = az * (20. - s * 5.) + s * 5.3; let id = floor(q); let hh = h1(id + s * 31.); let top = (.34 - s * .085) * (.25 + .75 * hh * hh) + step(.8, hh) * .02 * step(abs(fract(q) - .5), .05); if (d.y < top && fract(q) > .06) { let wq = vec2f(fract(q) * 7., d.y * (150. - s * 30.)); let on = step(.62, h2(floor(wq) + id * 7.)) * step(.25, fract(wq.x)) * step(.35, fract(wq.y)); let hue = h1(id * 3.7 + s); let wc = mix(vec3f(1., .55, .22), mix(vec3f(.2, .75, 1.), vec3f(1., .15, .6), step(.75, hue)), step(.6, hue)); c = mix(U.e[12].rgb, U.e[1].rgb + U.e[2].rgb * .5, .62 - s * .24) + wc * on * (.18 + s * .2) * U.e[13].w; } } }
  return c;
}
`;
  // 幾何、材質、光照、光追
  const MAIN = COMMON + /* wgsl */`
@group(0) @binding(1) var<storage, read> inst: array<Inst>;
@group(0) @binding(2) var shadowT: texture_depth_2d;
@group(0) @binding(3) var shadowS: sampler_comparison;
struct RI { i0: vec4f, i1: vec4f, i2: vec4f, info: vec4u } // 反矩陣；info：BVH 根、物件編號、類型
@group(0) @binding(4) var<storage, read> rti: array<RI>;
@group(0) @binding(5) var<storage, read> nodes: array<vec4u>;
@group(0) @binding(6) var<storage, read> tris: array<vec4u>;
// 程式紋理：回傳高度、明暗、粗糙、發光遮罩。uv 單位是公尺
fn tx(k: u32, u: vec2f) -> vec4f {
  switch k {
    case 1u: { let r = floor(u.y / .09); let c = vec2f(u.x / .24 + .5 * (r - 2. * floor(r * .5)), u.y / .09); let f = fract(c); let e = min(min(f.x, 1. - f.x) * .24, min(f.y, 1. - f.y) * .09); let b = smoothstep(.003, .011, e); let g = fbm(u * 30.); return vec4f(b * .012 + g * .006 * b, mix(.42, .7 + .55 * h2(floor(c) + 3.) + (g - .5) * .5, b), .75 + .2 * g, 0.); } // 磚
    case 2u: { let c = u.x / .16; let id = floor(c); let f = fract(c); let e = min(f, 1. - f) * .16; let y = u.y + h1(id) * 3.; let jn = abs(fract(y / 1.8) - .5) * 1.8; let g = fbm(vec2f(u.x * 34. + id * 7., y * 2.2)); let kn = fbm(vec2f(u.x * 9. + id * 3., y * .9)); let b = smoothstep(.0, .006, min(e, .9 - jn)); return vec4f(b * .006 + g * .0022, (.55 + .5 * h1(id + floor(y / 1.8 + .5) * 5.)) * (.62 + .55 * g + .3 * kn) * mix(.3, 1., b), .16 + g * .22 + (1. - b) * .5, 0.); } // 木板
    case 3u: { let c = vec2f(u.x / .92, u.y / 1.84); let f = abs(fract(c) - .5); let hem = max(step(.455, f.x), 0.); let w = sin(u.y * 700.) * .5 + .5; let g = vn(vec2f(u.x * 8., u.y * 340.)); return vec4f(mix((w * .5 + g) * .0012, .004, hem), mix(.78 + .28 * g + .1 * vn(u * 3.), .13, hem), .62, 0.); } // 榻榻米
    case 4u: { let g = fbm(u * 2.2); let p = vn(u * 70.); let f = abs(fract(u / 1.6) - .5) * 1.6; let s = smoothstep(.0, .01, .8 - max(f.x, f.y)); return vec4f(s * .012 + g * .012 - smoothstep(.86, .95, p) * .006, (.55 + .7 * g) * mix(.4, 1., s) * (1. - .35 * smoothstep(.45, .75, fbm(vec2f(u.x * 5., u.y * .5) + 9.))), .7 + .2 * p, 0.); } // 混凝土
    case 5u: { let c = u / vec2f(.9, .6); let f = (.5 - abs(fract(c) - .5)) * vec2f(.9, .6); let s = smoothstep(.0, .008, min(f.x, f.y)); let rv = smoothstep(.012, .008, length(f - .05)); let br = vn(vec2f(u.x * 3., u.y * 260.)); return vec4f(s * .01 + rv * .006, (.75 + .25 * h2(floor(c)) + br * .2) * mix(.3, 1., s), .26 + br * .16 + .3 * fbm(u * 3.), 0.); } // 金屬板
    case 6u: { let w = fbm(u * 1.6); let v = pow(1. - abs(vn(u * 1.3 + w * 3.4) * 2. - 1.), 14.) + .5 * pow(1. - abs(vn(u * 3.1 + w * 5.) * 2. - 1.), 18.); let f = abs(fract(u / 1.2) - .5) * 1.2; let s = smoothstep(.0, .004, .6 - max(f.x, f.y)); return vec4f(s * .004, (1. - .55 * v) * (.86 + .25 * w) * mix(.35, 1., s), .1 + .12 * v + .4 * (1. - s), 0.); } // 大理石
    case 7u: { let g = fbm(u * 1.4); let r = 1. - abs(vn(u * 2.3 + g * 2.) * 2. - 1.); let d = fbm(u * 9.); return vec4f(g * .12 + r * .05 + d * .025, .45 + .6 * g + .35 * d - r * .15, .85, 0.); } // 岩石
    case 8u: { let y = u.y / .42; let f = abs(fract(y) - .5) * .84; let nd = smoothstep(.40, .42, f); let g = vn(vec2f(u.x * 90., u.y * 2.)); return vec4f(nd * .008 + g * .0008, (.8 + .3 * g) * mix(1., .55, nd) + .15 * smoothstep(.36, .4, f), .32 + g * .1, 0.); } // 竹節
    case 9u: { let c = u / vec2f(1.1, 1.5); let f = fract(c); let id = floor(c); let w = step(.14, f.x) * step(f.x, .86) * step(.2, f.y) * step(f.y, .82) * step(.018, abs(f.x - .5)) * step(.014, abs(f.y - .64)); let sill = step(abs(f.y - .17), .022) * step(abs(f.x - .5), .41); let jn = step(.012, f.y) * step(.012, f.x); let ac = step(abs(f.x - .5), .2) * step(abs(f.y - .07), .055) * step(.82, h2(id + 21.)); let on = step(.5, h2(id + 5.)) * step(.2, h1(id.y * 1.7)); return vec4f((1. - w) * .05 + sill * .05 + ac * .1 - (1. - jn) * .02, mix((.62 + .55 * fbm(u * vec2f(2., .7)) + sill * .5 + ac * (.4 - .5 * step(.5, fract(u.y * 34.)))) * (.55 + .45 * jn), .12, w), mix(.6, .07, w), w * on * (.35 + .65 * h2(id * 1.7)) * (.65 + .35 * f.y)); } // 大樓窗戶
    case 10u: { let a = vn(u * 9.); let b = vn(u * 23. + 4.); let c = vn(u * 60.); return vec4f(a * .05 + b * .03 + c * .008, .35 + .5 * a + .45 * b + .2 * c, .8, 0.); } // 樹葉、草叢
    case 11u: { let w = sin(u.x * 1500.) * sin(u.y * 1500.); let f = fbm(u * vec2f(2.6, .7)); return vec4f(w * .0004 + f * .05, .75 + .4 * f + .08 * vn(u * 200.), .9, 0.); } // 布
    case 12u: { let g = fbm(u * 1.1); let r = 1. - abs(vn(u * 1.15 + g * 1.7) * 2. - 1.); let q = 1. - abs(vn(u * 3.1 + g * 2.6) * 2. - 1.); let c = pow(r, 16.) + .55 * pow(q, 22.); let d = fbm(u * 8.); return vec4f((1. - c) * .06 + d * .05, .4 + .7 * d, .8, clamp(c * (.6 + .4 * sin(U.eye.w * 1.3 + g * 20.)), 0., 1.)); } // 熔岩裂縫
    case 13u: { let g = fbm(u * 1.8); let r = pow(1. - abs(vn(u * 2.2 + g * 3.) * 2. - 1.), 20.); return vec4f(g * .03 + r * .01, .75 + .35 * g + r * .6, .06 + .12 * g, r * .25 + .04); } // 冰
    case 14u: { let c = u / .07; let f = length(fract(c) - .5); let id = floor(c); let T = U.eye.w; let sp = vn(vec2f(floor(id.x / 3.) * .37, T * 2.4)); let bar = step(fract(id.y / 44.), sp * .85); let wv = .5 + .5 * sin(id.x * .13 + sin(id.y * .09 + T * 1.3) * 3. - T * 3.); return vec4f(0., .06, .3, smoothstep(.45, .25, f) * (bar * .8 + wv * wv * .5)); } // LED 牆
    case 15u: { let c = u / vec2f(.24, .3); let f = min(fract(c), 1. - fract(c)) * vec2f(.24, .3); let p = abs(fract(u.x / 1.2) - .5) * 1.2; let w = max(smoothstep(.013, .009, min(f.x, f.y)), smoothstep(.555, .56, p)); let g = vn(u * vec2f(60., 9.)); return vec4f(w * .014, mix(1.1 + g * .1, .2, w), mix(.8, .4, w), (1. - w) * (.75 + .25 * g)); } // 紙門
    case 16u: { let r = floor(u.y / .16); let c = vec2f(u.x / .22 + .5 * (r - 2. * floor(r * .5)), u.y / .16); let f = fract(c) - vec2f(.5, 0.); let d = length(f * vec2f(1., .8)); return vec4f((1. - f.y) * .02 * smoothstep(.52, .45, abs(f.x)), .6 + .5 * h2(floor(c)) - .4 * f.y, .35, 0.) + vec4f(0., 0., d * .1, 0.); } // 魚鱗瓦
    case 17u: { let g = fbm(u * 3.); let r = smoothstep(.42, .62, fbm(u * 1.7 + 6.)); return vec4f(g * .012 * r + r * .006, mix(1., .35 + g * .5, r), mix(.35, .95, r), r); } // 鏽
    case 18u: { let a = step(.5, fract((u.x + u.y) / .6)); let g = fbm(u * 8.); return vec4f(g * .004, mix(.05, 1., a) * (.7 + .5 * g), .5, 0.); } // 斜紋
    case 19u: { let c = abs(fract(u / .5) - .5) * .5; let m = max(c.x, c.y); let k = step(.2, m) * step(m, .225) + step(.12, m) * step(m, .14) + step(m, .06) * step(.035, m); let gl = vn(floor(u * 1100.)); let e = fbm(u * 4.); return vec4f(k * .012 + e * .006, .55 + .4 * k + .45 * e, .55 - .3 * k, gl * 0.); } // 石刻回紋
    case 20u: { let c = (u + vec2f(u.y * .0, 0.)) * mat2x2f(.7071, .7071, -.7071, .7071) / .055; let f = min(fract(c), 1. - fract(c)); let w = smoothstep(.1, .05, min(f.x, f.y)); return vec4f(w * .004, w, .35, w); } // 鐵絲網（遮罩小的地方會鏤空）
    case 31u: { let g = fbm(u * 7.); let f = abs(fract(u / 3.) - .5) * 3.; let e = 1.5 - max(f.x, f.y); return vec4f(g * .014 + smoothstep(0., .02, e) * .01, .6 + .6 * g, .3 + .3 * g, 0.); } // 都市柏油
    case 33u: { let g = fbm(u * .7); let r = sin(u.y * 11. + g * 14.) * .5 + .5; return vec4f(r * .022 + g * .1 + vn(u * 60.) * .003, .75 + .3 * g + r * .12, .85, 0.); } // 沙
    case 34u: { let a = vn(u * vec2f(26., 11.)); let b = fbm(u * 1.2); return vec4f(a * .035 + b * .08, .5 + .55 * a, .8, b); } // 草地
    case 35u: { let g = fbm(u * .8); return vec4f(g * .16 + vn(u * 5.) * .02, .9 + .14 * g, .6, vn(u * 90.)); } // 雪
    case 38u: { let g = fbm(u * 5.); let p = vn(u * 80.); return vec4f(g * .006 + p * .004, .7 + .4 * g + p * .25, .55 + .25 * p, 0.); } // 公路
    case 39u: { let r = floor(u.y / .8); let c = vec2f(u.x / 1.15 + h1(r) * .9, u.y / .8); let f = fract(c); let e = min(min(f.x, 1. - f.x) * 1.15, min(f.y, 1. - f.y) * .8); let g = fbm(u * 4.); let b = smoothstep(.01, .06, e + (g - .5) * .05); return vec4f(b * .03 + g * .03, mix(.35, .75 + .4 * h2(floor(c)), b) * (.6 + .8 * g), .6 + .3 * g, 1. - b); } // 落葉石板
    default: { return vec4f(0., 1., .5, 0.); }
  }
}
struct Tx { v: vec4f, g: vec2f } // 紋理與高度的斜率
fn txn(k: u32, u: vec2f, e: f32, m: i32) -> Tx { var r: Tx; let n = min(m, i32(U.right.w)); for (var i = 0; i < n; i++) { let t = tx(k, u + vec2f(f32(i == 1), f32(i == 2)) * e); if (i == 0) { r.v = t; } else if (i == 1) { r.g.x = (t.x - r.v.x) / e; } else { r.g.y = (t.x - r.v.x) / e; } } return r; }
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) c: vec4f, @location(3) m: vec4f }
struct VO { @builtin(position) @invariant pos: vec4f, @location(0) w: vec3f, @location(1) n: vec3f, @location(2) o: vec3f, @location(3) c: vec3f, @location(4) m: vec4f, @location(5) @interpolate(flat) id: vec2u }
@fragment fn fnone() {}
@vertex fn vs(v: VI, @builtin(instance_index) ii: u32) -> VO {
  let I = inst[ii]; let p = vec4f(v.p, 1.); var w = vec3f(dot(I.r0, p), dot(I.r1, p), dot(I.r2, p)); var o: VO; if (abs(v.n.w * 127. - 16.) < .5) { let q = min(v.p.y, 2.2); w.x += (sin(U.eye.w * 1.7 + w.x * .6 + w.z * .45) + .4 * sin(U.eye.w * 4.3 + w.z * 1.7)) * .045 * q * q; } o.pos = U.vp * vec4f(w.x + U.sunCol.w * max(w.z, 0.) * max(w.z, 0.), w.y, w.z, 1.); o.w = w; o.o = v.p; // sunCol.w＝道路彎度
  o.n = vec3f(dot(I.r0.xyz, v.n.xyz), dot(I.r1.xyz, v.n.xyz), dot(I.r2.xyz, v.n.xyz)); o.c = pow(v.c.rgb, vec3f(2.2)); o.m = v.m; o.id = vec2u(u32(round(v.n.w * 127.)), ii); return o;
}
struct Hit { t: f32, n: vec3f, c: vec3f, m: vec4f, id: u32, ii: u32, o: vec3f }
fn slab(o: vec3f, inv: vec3f, lo: vec3f, hi: vec3f, tm: f32) -> f32 { let a = (lo - o) * inv; let b = (hi - o) * inv; let n = min(a, b); let f = max(a, b); let t0 = max(max(n.x, n.y), max(n.z, 0.)); let t1 = min(min(f.x, f.y), min(f.z, tm)); return select(1e9, t0, t0 <= t1); }
fn n8(u: u32) -> vec3f { return unpack4x8snorm(u).xyz; }
// 走訪兩層結構：上層是每格重排的物件外框樹（接在 rti 第 160 筆之後，i0＝下緣＋跳到哪、i1＝上緣＋第幾個物件），再進各模型的 BVH
fn trace(o: vec3f, d: vec3f, tmax: f32, any: bool, near: f32) -> Hit {
  var h: Hit; h.t = tmax; let cnt = u32(U.misc.z); var bi = 0u; var bt = 0u; var bu = vec2f(0.); var stack: array<u32, 24>;
  let iw = 1. / select(d, vec3f(1e-7), abs(d) < vec3f(1e-7)); var tn = 160u; let te = 160u + cnt; var left = 512; // 最多走幾步，保險用（實測都在 128 步內）
  while (tn < te && left > 0) {
    let ta = rti[tn].i0; let tb = rti[tn].i1; if (slab(o, iw, ta.xyz, tb.xyz, h.t) > 1e8) { tn = u32(ta.w); continue; } tn++; if (tb.w < 0.) { continue; } let i = u32(tb.w);
    let R = rti[i]; if (any && R.info.z == 1u) { continue; } let oo = vec3f(dot(R.i0, vec4f(o, 1.)), dot(R.i1, vec4f(o, 1.)), dot(R.i2, vec4f(o, 1.))); let od = vec3f(dot(R.i0.xyz, d), dot(R.i1.xyz, d), dot(R.i2.xyz, d)); let inv = 1. / select(od, vec3f(1e-7), abs(od) < vec3f(1e-7));
    let root = R.info.x; let A = nodes[root * 2u]; let B = nodes[root * 2u + 1u]; if (slab(oo, inv, bitcast<vec3f>(A.xyz), bitcast<vec3f>(B.xyz), h.t) > 1e8) { continue; }
    var sp = 0; var cur = root;
    loop {
      left--; if (left < 0) { break; } let nb = nodes[cur * 2u + 1u];
      if (nb.w > 0u) {
        let first = nodes[cur * 2u].w; for (var k = 0u; k < nb.w; k++) {
          let q = (first + k) * 4u; let v0 = bitcast<vec3f>(tris[q].xyz); let e1 = bitcast<vec3f>(tris[q + 1u].xyz); let e2 = bitcast<vec3f>(tris[q + 2u].xyz); let pv = cross(od, e2); let det = dot(e1, pv); if (abs(det) < 1e-12) { continue; }
          let f = 1. / det; let s = oo - v0; let u = dot(s, pv) * f; if (u < 0. || u > 1.) { continue; } let qv = cross(s, e1); let v = dot(od, qv) * f; if (v < 0. || u + v > 1.) { continue; } let t = dot(e2, qv) * f;
          if (t > near && t < h.t) { let cp = inst[R.info.y].clip; if (any_(cp) && dot(oo + od * t, cp.xyz) + cp.w < 0.) { continue; } h.t = t; bi = i + 1u; bt = q; bu = vec2f(u, v); if (any) { return h; } }
        }
        if (sp == 0) { break; } sp--; cur = stack[sp];
      } else {
        let l = cur + 1u; let r = nodes[cur * 2u].w + root; let dl = slab(oo, inv, bitcast<vec3f>(nodes[l * 2u].xyz), bitcast<vec3f>(nodes[l * 2u + 1u].xyz), h.t); let dr = slab(oo, inv, bitcast<vec3f>(nodes[r * 2u].xyz), bitcast<vec3f>(nodes[r * 2u + 1u].xyz), h.t);
        if (dl > 1e8 && dr > 1e8) { if (sp == 0) { break; } sp--; cur = stack[sp]; } else if (dr > 1e8) { cur = l; } else if (dl > 1e8) { cur = r; } else { let nl = dl <= dr; stack[sp] = select(l, r, nl); if (sp < 23) { sp++; } cur = select(r, l, nl); }
      }
    }
  }
  if (bi > 0u) { let R = rti[bi - 1u]; let nn = tris[bt + 3u]; let on = n8(nn.x) * (1. - bu.x - bu.y) + n8(nn.y) * bu.x + n8(nn.z) * bu.y; h.n = normalize(R.i0.xyz * on.x + R.i1.xyz * on.y + R.i2.xyz * on.z); h.c = pow(unpack4x8unorm(tris[bt].w).rgb, vec3f(2.2)); h.m = unpack4x8unorm(tris[bt + 1u].w); h.id = tris[bt + 2u].w; h.ii = R.info.y; let hp = vec4f(o + d * h.t, 1.); h.o = vec3f(dot(R.i0, hp), dot(R.i1, hp), dot(R.i2, hp)); }
  return h;
}
fn any_(v: vec4f) -> bool { return any(v != vec4f(0.)); }
fn shadow(w: vec3f, n: vec3f) -> f32 {
  let q = U.sunVP * vec4f(w + n * .05, 1.); let uv = q.xy * vec2f(.5, -.5) + .5; if (any(uv < vec2f(0.)) || any(uv > vec2f(1.)) || q.z > 1.) { return 1.; } var s = 0.; let px = 1.2 / 2048.;
  for (var i = -1; i <= 1; i++) { for (var j = -1; j <= 1; j++) { s += textureSampleCompareLevel(shadowT, shadowS, uv + vec2f(f32(i), f32(j)) * px, q.z - .0012); } } return s / 9.;
}
fn brdf(n: vec3f, v: vec3f, l: vec3f, base: vec3f, rough: f32, metal: f32, boost: f32) -> vec3f {
  let nl = max(dot(n, l), 0.); if (nl <= 0.) { return vec3f(0.); } let h = normalize(v + l); let nh = max(dot(n, h), 0.); let nv = max(dot(n, v), .02); let a = max(rough * rough, .003); let aa = a * a; let dd = nh * nh * (aa - 1.) + 1.; let D = aa / (3.1416 * dd * dd) * boost; let k = (rough + 1.) * (rough + 1.) / 8.;
  let G = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.); let f0 = mix(vec3f(.04), base, metal); let F = f0 + (1. - f0) * p5(dot(h, v)); return (base * (1. - metal) * (1. - F) / 3.1416 + min(D * G, 60.) * F) * nl;
}
// 光劍、燈籠都是「線段光」：漫射取最近點，高光取離反射線最近的點
fn lamps(w: vec3f, n: vec3f, v: vec3f, base: vec3f, rough: f32, metal: f32, rt: bool) -> vec3f {
  var c = vec3f(0.); let r = reflect(-v, n);
  for (var i = 0u; i < u32(U.misc.y); i++) {
    let L = U.lights[i]; let ab = L.b.xyz - L.a.xyz; let t = clamp(dot(w - L.a.xyz, ab) / max(dot(ab, ab), 1e-5), 0., 1.); let p = L.a.xyz + ab * t; let to = p - w; let d2 = dot(to, to); let R = L.a.w; if (d2 > R * R) { continue; }
    let win = pow(1. - d2 / (R * R), 2.); let l = to / sqrt(d2); let at = win / (d2 + .06); var s = 1.; if (rt && L.b.w > 0. && dot(n, l) > 0. && at * max(max(L.c.x, L.c.y), L.c.z) > .07) { let dist = sqrt(d2); if (trace(w + n * .012, l, dist - .06, true, .004).t < dist - .061) { s = 0.; } }
    let a0 = L.a.xyz - w; let rd = dot(r, ab); let ts = clamp((dot(r, a0) * rd - dot(a0, ab)) / max(dot(ab, ab) - rd * rd, 1e-4), 0., 1.); let ps = normalize(a0 + ab * ts); let df = base * (1. - metal) / 3.1416 * max(dot(n, l), 0.); c += L.c.rgb * at * s * (df + (brdf(n, v, ps, base, max(rough, .12), metal, .5) - base * (1. - metal) / 3.1416 * max(dot(n, ps), 0.) * .9) );
  } return max(c, vec3f(0.));
}
fn ambient(w: vec3f, n: vec3f, v: vec3f, base: vec3f, rough: f32, metal: f32, ao: f32) -> vec3f {
  let up = n.y * .5 + .5; let a = mix(U.e[4].rgb, U.e[3].rgb, up) + U.e[5].rgb * (1. - abs(n.y)) + vec3f(.5, .6, 1.) * U.e[5].w * .5; let f0 = mix(vec3f(.04), base, metal); let f = f0 + (max(vec3f(1. - rough), f0) - f0) * p5(dot(n, v)); return (base * (1. - metal) * a * 1.4 + skyLow(reflect(-v, n), max(rough, .3)) * f * (1. - rough * .55)) * ao;
}
fn ridge(p: vec3f) -> f32 { return clamp(1. - abs(vn3(p) * 2. - 1.), 0., 1.); }
struct Mat { base: vec3f, n: vec3f, rough: f32, metal: f32, em: vec3f }
fn bd(x: f32, a: f32, b: f32, e: f32) -> f32 { return smoothstep(a - e, a + e, x) * (1. - smoothstep(b - e, b + e, x)); }
fn surface(id: u32, o: vec3f, w: vec3f, n0: vec3f, c: vec3f, m: vec4f, I: Inst, bump: i32) -> Mat {
  var M: Mat; M.base = c; M.n = n0; M.rough = m.x; M.metal = m.y; M.em = vec3f(0.); let T = U.eye.w;
  switch id {
    case 2u: { let g = vn3(o * 60.); M.base = I.tint.rgb * (.42 + .16 * g); M.rough = .14 + g * .1; }
    case 3u: {}
    case 10u: { M.em = (I.tint.rgb * .9 + .1) * 5. * I.tint.w; M.base = vec3f(.5); }
    case 4u: { let k = smoothstep(-.36, .1, o.y) * smoothstep(.42, .0, o.y); let fl = .88 + .12 * sin(T * 9. + I.misc.y * 40.) * sin(T * 5.3 + I.misc.y * 17.); M.em = mix(vec3f(1., .06, .015), vec3f(1., .34, .08), k) * (.5 + 1.9 * k) * fl * I.tint.w; }
    case 5u: { let g = vn3(o * vec3f(26., 3., 26.) + I.misc.y * 9.); M.base = c * (.62 + .6 * g); M.rough = clamp(M.rough + (g - .5) * .25, .1, 1.); }
    case 6u: { let on = step(.22, h1(floor(I.misc.y * 91.) + floor(o.z * .52 + 9.) * 3.1 + floor(o.y * .5) * 7.3)); let fl = .92 + .08 * sin(T * 2. + I.misc.y * 60.); M.em = vec3f(1., .42, .12) * (.1 + .62 * on) * fl * (.75 + .25 * vn(o.zy * 9.)); }
    case 7u: { let g = vn3(o * 34.); M.base = mix(c, I.tint.rgb * .55, .75) * (.7 + .5 * g); M.rough = .3 + .25 * g; M.n = normalize(n0 + (vec3f(vn3(o * 52.), vn3(o * 52. + 7.), vn3(o * 52. + 13.)) - .5) * .28); let cr = pow(ridge(o * 5.5), 14.) + pow(ridge(o * 11.), 18.) * .6; M.em += vec3f(1., .28, .05) * cr * I.misc.w * 9. * (.7 + .3 * sin(T * 11.));
      let e = vec3f(abs(o.x), o.y, -o.z) - vec3f(.28, .11, .59); if (length(e) < .17) { // SKIN_EYE：眼球
        let q = vec2f(e.x + .012, e.y); let r = length(q); let an = atan2(q.y, q.x); let iris = smoothstep(.098, .088, r); let slit = smoothstep(-.007, .007, length(vec2f(q.x * 2.6, q.y)) - .066); let fib = .6 + .4 * vn(vec2f(an * 9., r * 40.));
        M.base = vec3f(.05, .01, .005); M.rough = .12; M.n = n0; M.em = mix(vec3f(1., .16, .03) * 1.1, mix(vec3f(1., .74, .16) * 6., vec3f(1., .3, .03) * 3., smoothstep(.03, .09, r)) * fib, iris) * mix(.02, 1., slit) * (.9 + .1 * sin(T * 7.)); } }
    case 8u: { M.base = c * (.7 + .6 * vn3(w * 5.)); M.rough = .24 + .25 * vn3(w * 9.); }
    case 9u: { M.base = c * (.75 + .3 * vn3(o * 40.)); }
    case 11u: { M.base = c * I.tint.rgb * (.55 + .8 * vn3(o * 9.)); M.em = M.base * .045; }
    case 16u: { let g = vn3(w * 1.3 + 5.); M.base = c * I.tint.rgb * (.35 + .5 * smoothstep(0., .8, o.y) + .4 * g); M.rough = .55; }
    case 17u: { // 錦鯉：背上有顏色的大花斑、少量墨斑、細鱗；肚子留白
      let up = smoothstep(-.09, .05, o.y); let q = o * vec3f(6., 3., 4.6) + I.misc.y * 7.; let e = vn3(q * 5.) * .1; let k = smoothstep(.4, .46, vn3(q + 3.) + e) * up; let ink = smoothstep(.74, .78, vn3(q * 1.5 + 21.) + e) * up * smoothstep(-.38, -.28, o.z);
      let sc = fract(vec2f(o.z * 26., atan2(o.x, o.y + .02) * 7. + floor(o.z * 26.) * .5)) - vec2f(0., .5); let scale = smoothstep(.62, .5, length(sc)) * smoothstep(-.46, -.38, o.z); M.base = mix(mix(c, I.tint.rgb * I.tint.rgb * .95, k), vec3f(.02, .02, .03), ink) * (.8 + .2 * scale); M.em = M.base * .16 * I.tint.w; }
    case 19u, 21u: { let fc = select(c, c * I.tint.rgb, id == 21u); // 毛皮（21 會跟著 tint 換色）：順著毛流的細條紋，邊緣一圈絨毛光
      let q = vec3f(o.x * 90., o.y * 26. + sin(o.x * 21.) * 1.4, o.z * 90.); let g = vn3(q) * .6 + vn3(q * 2.3 + 7.) * .4; let v = normalize(U.eye.xyz - w); let f = pow(clamp(1. - abs(dot(n0, v)), 0., 1.), 2.2); M.base = fc * (.45 + .95 * g); M.rough = .55 + .3 * g; M.n = normalize(n0 + (vec3f(vn3(q + 31.), vn3(q + 57.), vn3(q + 83.)) - .5) * .55); M.em = (fc * .5 + .02) * f * (.35 + .65 * g) * .55; }
    case 20u: { let g = vn3(o * vec3f(14., 5., 14.)); M.base = I.tint.rgb * (.75 + .5 * g); M.rough = .24 + .18 * g; M.n = normalize(n0 + (vec3f(g, vn3(o * 11. + 5.), vn3(o * 11. + 9.)) - .5) * .22); } // 緞面
    case 18u: { let ray = .5 + .5 * sin(atan2(o.y + .02, o.z + .8) * 90.); M.base = mix(c, I.tint.rgb * I.tint.rgb, .62) * (.8 + .2 * ray); M.em = M.base * .2 * I.tint.w; } // 魚鰭
    case 13u: { let v = normalize(U.eye.xyz - w); let f = pow(clamp(1. - abs(dot(n0, v)), 0., 1.), 2.); M.base = c; M.em = I.tint.rgb * (.16 + 1.7 * f) * I.tint.w * (.85 + .15 * sin(T * 6. + o.y * 9. + I.misc.y * 30.)) * smoothstep(.12, .5, c.b); } // 鬼火
    case 22u, 23u: { // 機能布（22 會跟著 tint 換色）：細斜紋、磨舊、皺褶上的絨光
      let fc = select(c, c * I.tint.rgb, id == 22u); let g = vn3(o * 13. + 5.); let h = vn3(o * 61.); let v = normalize(U.eye.xyz - w); let nr = smoothstep(5., 1.6, distance(U.eye.xyz, w)); let we = sin((o.x + o.y) * 2600.) * sin((o.z - o.y) * 2600.) * nr; M.base = fc * (.8 + .26 * g + .14 * h + .1 * we); M.rough = clamp(m.x + (h - .5) * .24, .3, 1.); M.n = normalize(n0 + (vec3f(h, vn3(o * 61. + 17.), vn3(o * 61. + 43.)) - .5) * .3); M.em = (fc * .6 + .012) * U.e[3].rgb * pow(clamp(1. - abs(dot(n0, v)), 0., 1.), 3.) * .8; }
    case 24u, 25u: { let fc = select(c, c * I.tint.rgb, id == 24u); let rip = max(step(.93, fract(o.x * 9.)), step(.93, fract(o.z * 9.))); M.base = fc * (.86 + .2 * vn3(o * 6.) - .1 * rip); M.rough = m.x; M.n = normalize(n0 + (vec3f(vn3(o * 9.), vn3(o * 9. + 17.), vn3(o * 9. + 43.)) - .5) * .22); } // 傘布：防撕格紋
    case 26u: { // 板面、船身的圖案：在這裡算，放多大邊緣都是銳利的
      let e = max(distance(U.eye.xyz, w) * .0011, .0006); let t = I.tint.rgb; let dk = vec3f(.016, .018, .024); let wh = vec3f(.8, .82, .84); var q = t; let k = u32(pow(c.r, .4545) * 10. + .5); M.rough = m.x;
      if (k == 1u) { let d = o.z + o.x * .7; let g = fract(vec2f(o.x + o.z, o.x - o.z) * 34.) - .5; let r = .66 * smoothstep(.46, .14, d); q = t * (.7 + .4 * smoothstep(.1, .7, o.z)); q = mix(q, dk, max(bd(d, -.31, .15, e), smoothstep(r + e * 34., r - e * 34., length(g)) * step(.15, d))); q = mix(q, wh, bd(d, -.345, -.325, e) + bd(d, -.385, -.378, e) + bd(abs(o.x) * .9 + abs(d + .08), .046, .058, e) + bd(abs(o.x), .034, .038, e) * smoothstep(.6, .59, d) * step(.47, d)); }
      if (k == 3u) { let s = abs(o.z); let ch = .165 + .085 * s * s; let x0 = .212 * (1. - smoothstep(.3, 1.3, s)) + .014; let up = smoothstep(ch + .03 - e, ch + .03 + e, o.y); q = mix(q, q * .34, up * smoothstep(x0 + e, x0 - e, abs(o.x)) * smoothstep(.5, .56, s)); q = mix(q, wh, up * bd(abs(o.x), x0 - .009, x0 + .009, e) * smoothstep(.44, .52, s)); q = mix(q, wh, bd(o.y, ch, ch + .013, e)); q = mix(q, vec3f(.028, .03, .034), 1. - smoothstep(ch - e, ch + e, o.y)); M.rough = m.x + .2 * vn3(o * 40.) * (1. - up); }
      if (k > 3u) { let a = abs(o.x) - (.19 - (o.z - .3) * .32); q = mix(wh, t, smoothstep(-e, e, a) * step(.05, o.z)); q = mix(q, t, bd(a, -.022, -.014, e) * step(.05, o.z)); q = mix(q, vec3f(.3, .19, .1), 1. - smoothstep(.0016 - e, .0016 + e, abs(o.x))); if (k == 4u && o.z < -.5) { let z = o.z + .5; let p = max(abs(o.x) - .135 - z * .12, max(z + .02 - abs(o.x) * .3, -.32 - z)); let g = smoothstep(e, -e, p); q = mix(q, vec3f(.022, .024, .028) * (1. + .8 * sin(o.x * 520.) * smoothstep(.004, .0012, e)), g); M.rough = mix(m.x, .85, g); } }
      M.base = q * (.93 + .1 * vn3(o * 21.)); }
    case 14u: { let g = vn3(o * 34.); M.base = I.tint.rgb * (.72 + .4 * g); M.rough = .62 + .25 * g; }
    case 12u: { // 方塊的面：正面箭頭、側面圓環
      let a = abs(o); let aa = max(length(w - U.eye.xyz) * .0011, .0012); var k = 0.; if (a.z > max(a.x, a.y)) { let hd = max((a.x + o.y - .078) * .7071, -o.y - .004); let st = max(a.x - .029, abs(o.y + .04) - .044); let q = min(hd, st); k = smoothstep(aa, -aa, q) + exp(-max(q, 0.) * 90.) * .1; } else if (a.x > a.y) { let r = length(o.yz); k = smoothstep(aa, -aa, abs(r - .06) - .008) + exp(-abs(r - .06) * 90.) * .08; }
      M.em = (I.tint.rgb * .9 + .1) * 5. * I.tint.w * k; }
    default: {}
  }
  if (id == 0u || id == 3u || id == 7u || id == 13u) { M.em += c * 7. * smoothstep(.4, .62, m.z); } // 發光零件用內插值判斷，邊緣才平滑
  if (I.ext.x > .5) { // 程式紋理：挑法線最大的那一軸投影，用高度差算出凹凸
    let c0 = vec3f(I.r0.x, I.r1.x, I.r2.x); let c1 = vec3f(I.r0.y, I.r1.y, I.r2.y); let c2 = vec3f(I.r0.z, I.r1.z, I.r2.z); let s = vec3f(length(c0), length(c1), length(c2)); let a = abs(vec3f(dot(n0, c0), dot(n0, c1), dot(n0, c2)) / s); let q = o * s / I.ext.y + I.misc.y * 7.3; var uv: vec2f; var t: vec3f; var b: vec3f;
    if (a.y > a.x && a.y > a.z) { uv = q.xz; t = c0 / s.x; b = c2 / s.z; } else if (a.x > a.z) { uv = q.zy; t = c2 / s.z; b = c1 / s.y; } else { uv = q.xy; t = c0 / s.x; b = c1 / s.y; }
    let k = u32(I.ext.x); let far = length(w - U.eye.xyz); let X = txn(k, uv, .002 + far * .0009, select(1, bump, far < 26.)); let v = X.v; let base0 = select(c * I.tint.rgb, I.tint.rgb, id == 14u || id == 2u); M.base = base0 * v.y; M.rough = clamp(v.z, .04, 1.); if (k == 5u || k == 17u) { M.metal = select(.85, .85 * (1. - v.w), k == 17u); M.base = mix(M.base, vec3f(.3, .11, .04) * v.y, select(0., v.w, k == 17u)); }
    M.n = normalize(n0 - (t * X.g.x + b * X.g.y) * .8 * smoothstep(26., 12., far));
    if (k == 9u) { let hu = h1(floor(I.misc.y * 57.)); var room = vec3f(1.); let cs = vec2f(1.1, 1.5); let rc0 = floor(uv / cs);
      if (bump > 1 && v.w > 0. && far < 70.) { // 窗戶後面真的有房間：視線打進一個盒子，算出看到牆、天花板還是地板
        let rd = normalize(w - U.eye.xyz); let r = vec3f(dot(rd, t), dot(rd, b), max(-dot(rd, n0), .04)); let p = fract(uv / cs) * cs; let ex = select(p.x, cs.x - p.x, r.x > 0.) / max(abs(r.x), 1e-4); let ey = select(p.y, cs.y - p.y, r.y > 0.) / max(abs(r.y), 1e-4); let ez = 1.5 / r.z; let tt = min(min(ex, ey), ez); let h = vec3f(p, 0.) + r * tt; let r1 = h2(rc0 + 31.); let r2 = h2(rc0 + 47.);
        let wall = mix(vec3f(1., .82, .6), mix(vec3f(.7, .95, 1.), vec3f(1., .7, .75), r2), step(.6, r1)); if (tt == ez) { room = wall * (.7 + .5 * h.y / cs.y); let pic = abs(h.xy - vec2f(.3 + .5 * r1, .95)) - vec2f(.13, .17); if (max(pic.x, pic.y) < 0.) { room *= vec3f(.25, .35, .5) + .5 * r2; } if (h.y < .52 && fract(h.x * 1.3 + r2) > .35) { room = vec3f(.16, .09, .05); } } else if (tt == ey) { room = select(vec3f(.3, .2, .13), wall * .9 + 2.6 * smoothstep(.2, .12, length(h.xz - vec2f(.55, .7))), r.y > 0.); } else { room = wall * (.8 - .28 * h.z); }
        let pp = p + r.xy / r.z * .45; let px = .3 + .5 * r2; if (r1 > .78 && min(length(pp - vec2f(px, .98)) - .09, max(abs(pp.x - px) - .17 + max(pp.y - .7, 0.) * .5, pp.y - .86)) < 0.) { room = vec3f(.05, .04, .05); }
        let cw = .2 + .5 * h2(rc0 + 63.); if (r2 > .45 && abs(p.x / cs.x - .5) > .37 - cw * .32) { room = wall * (.42 + .16 * sin(p.x * 95.)); } if (r2 < .12) { room = wall * (.3 + .5 * step(.35, fract(p.y * 17.))); } room *= 1.15; }
      M.em += mix(vec3f(1., .55, .22), I.tint.rgb * 2. + .15, step(.55, hu)) * room * v.w * I.ext.w; } else { M.em += I.tint.rgb * v.w * I.ext.w * select(1., 0., k == 17u || k == 20u); } if (k == 12u) { M.em += vec3f(1., .2, .03) * v.w * 1.9; }
  }
  if (I.ext.z >= 0.) { M.rough = I.ext.z; } if (U.e[14].x == 2. && U.e[3].w == 5. && n0.y > .35 && distance(w, U.eye.xyz) > 3.2) { let k = smoothstep(.35, .7, n0.y + (vn(w.xz * 7.) - .5) * .4); M.base = mix(M.base, vec3f(.78, .84, .95), k); M.rough = mix(M.rough, .75, k); M.metal *= 1. - k; } // 雪景：朝上的面積雪
  M.em += vec3f(1., .75, .5) * I.misc.z * 2.5; return M;
}
// 濕石板路：石塊接縫、水窪、雨滴漣漪
fn road(w: vec3f) -> Mat {
  var M: Mat; let q = vec2f(w.x, w.z + U.misc.x); let d = length(w - U.eye.xyz); let row = floor(q.y / .62); let cell = vec2f(q.x / .95 + fract(row * .5) + h1(row) * .3, q.y / .62); let f = fract(cell); let idc = floor(cell); let e = min(min(f.x, 1. - f.x) * .95, min(f.y, 1. - f.y) * .62); let px = max(d * .0022, .002); let edge = smoothstep(.004, .03 + px, e); let rnd = h2(idc + 7.);
  let side = smoothstep(2.75, 2.85, abs(w.x)); let gr = fbm(q * 5.); let tone = mix(vec3f(.075, .078, .09), vec3f(.13, .125, .135), rnd) * (.6 + .75 * gr); M.base = mix(vec3f(.016), tone, edge); M.base = mix(M.base, vec3f(.05, .042, .04) * (.6 + gr), side);
  let pud = smoothstep(.47, .6, fbm(q * .42 + 11.) + (1. - edge) * .1) * (1. - side * .5); let flat_ = clamp(1. - d * .02, 0., 1.);
  let g = vec2f(vn(q * 13. + .1) - vn(q * 13. - .1), vn(q.yx * 13. + 5.1) - vn(q.yx * 13. + 4.9)) * .42 + (vec2f(rnd, h2(idc)) - .5) * .045; var n = vec3f(g.x, 1., g.y) * vec3f(flat_, 1., flat_);
  let bev = (1. - edge) * flat_ * .5; n.x += select(-bev, bev, f.x < .5) * step(min(f.x, 1. - f.x) * .95, e + .001); n.z += select(-bev, bev, f.y < .5) * step(min(f.y, 1. - f.y) * .62, e + .001);
  var rip = vec2f(0.); if (d < 16.) { for (var i = 0; i < 2; i++) { let s = q * (1.9 + f32(i) * .8) + f32(i) * 5.; let k = floor(s); let ph = h2(k + 3.); let tt = fract(U.eye.w * .9 + ph); let c = fract(s) - .3 - .4 * vec2f(ph, h2(k + 9.)); let r = length(c); let a = sin((r - tt * .5) * 60.) * smoothstep(.08, .0, abs(r - tt * .5)) * (1. - tt); rip += c / max(r, .01) * a; } }
  M.n = normalize(mix(n, vec3f(rip.x * .16, 1., rip.y * .16), pud)); M.rough = mix(.36 + gr * .22, .02, pud); M.rough = mix(M.rough, .16, (1. - pud) * smoothstep(.35, .7, gr) * .7); M.base *= mix(1., .45, pud); M.metal = 0.; M.em = vec3f(0.); return M;
}
// 其他地面：高度、明暗、粗糙、遮罩
fn gnd(w: vec3f) -> Mat {
  let k = u32(U.e[3].w); if (k == 0u) { return road(w); } if (k == 12u || (k == 8u && w.x < -6.4)) { return lake(w); }
  var M: Mat; let q = vec2f(w.x, w.z + U.misc.x); let far = length(w - U.eye.xyz); var id = k + 30u; var sc = 1.; if (k == 2u) { id = 12u; sc = .8; } if (k == 6u) { id = 2u; } if (k == 7u) { id = 3u; } if (k == 10u) { id = 6u; } if (k == 11u) { id = 4u; } let X = txn(id, q * sc, .003 + far * .0014, 3); let v = X.v; let A = U.e[8].rgb; let B = U.e[9].rgb; let wet = U.e[8].w; let T = U.eye.w;
  M.n = normalize(vec3f(-X.g.x, 1. / max(1. - far * .02, .05), -X.g.y)); M.base = A * v.y; M.rough = v.z; M.metal = 0.; M.em = vec3f(0.);
  if (k == 1u) { let g = abs(fract(q / 3.) - .5) * 3.; let l = smoothstep(.02 + far * .001, .008, 1.5 - max(g.x, g.y)); let run = pow(fract(q.y * .06 - T * .55 + h1(floor(q.x / 3. + .5)) * 3.), 14.) + .12; M.em = B * l * run * 2.6 * step(abs(w.x), 5.2); }
  if (k == 2u) { M.em = vec3f(1.5, .3, .035) * v.w * 2.4 + vec3f(2.4, .62, .07) * smoothstep(3.6, 5.2, abs(w.x) + fbm(q * .7) * 1.6) * (.35 + pow(fbm(q * .9 + vec2f(0., T * .25)), 2.) * 2.6); }
  if (k == 4u) { M.base = mix(A, B, smoothstep(.35, .7, v.w)) * v.y; }
  if (k == 5u) { M.em = vec3f(.8, .9, 1.) * step(.985, v.w) * .5 * smoothstep(14., 3., far); }
  if (k == 8u) { let ax = abs(w.x); let ln = step(ax, 3.62) * step(3.5, ax) + step(abs(ax - 1.15), .055) * step(.55, fract(q.y / 6.)); let cl = abs(w.x) < .0; M.base = mix(M.base, vec3f(.85, .8, .66) * (.7 + .3 * v.y), ln * .9); let cp = vec2f(q.x * .9, q.y * .35) + (vec2f(fbm(q * 2.3), fbm(q * 2.3 + 9.)) - .5) * .5; let ck = smoothstep(.014, .004, abs(fract(cp.x) - .5)) * step(.72, h1(floor(cp.x) + 3.) * .4 + vn(vec2f(cp.y * .9, floor(cp.x) * 7.)) * .75) + smoothstep(.006, .002, abs(fract(cp.y) - .5)) * step(.8, h1(floor(cp.y) + 8.)); M.base *= 1. - .4 * min(ck, 1.);
    let sk = B.g > B.r * 1.3; /* 只有草地場景才長草、落花 */ if (ax > 4.6 && !sk) { M.base = B * (.6 + .6 * v.y); M.rough = .9; } else if (ax > 4.6) { // 草地：深淺斑塊、草葉紋、小花
      let pa = fbm(q * .45); let bl = vn(q * vec2f(46., 17.) + vn(q * 5.) * 6.); let near = smoothstep(24., 6., far); M.base = B * mix(vec3f(.62, .74, .55), vec3f(1.3, 1.16, .8), smoothstep(.3, .7, pa)) * (.55 + .3 * v.y + .55 * mix(.5, bl, near)); M.rough = .92; M.n = normalize(M.n + vec3f(bl - .5, 0., vn(q.yx * 33.) - .5) * .8 * near); let fc = q * 3.1; let fi = floor(fc); let fd = length(fract(fc) - .25 - .5 * vec2f(h2(fi), h2(fi + 5.))); let on = step(.8, h2(fi + 11.)) * step(.5, vn(q * .6 + 9.)); M.base = mix(M.base, mix(vec3f(.95, .93, .86), vec3f(1., .72, .1), step(.6, h2(fi + 3.))), on * smoothstep(.1, .07, fd)); }
    else if (ax > 4.36) { M.base = vec3f(.36, .35, .34) * (.6 + .55 * v.y) * (.5 + .5 * step(.02, fract(q.y / 1.2))) * (.55 + .45 * smoothstep(4.36, 4.4, ax)); }
    if (sk) { let pc = q * 7.; let pi_ = floor(pc); let an = h2(pi_ + 2.) * 6.28; let pd = fract(pc) - .5 - (vec2f(h2(pi_), h2(pi_ + 7.)) - .5) * .5; let pr = vec2f(pd.x * cos(an) + pd.y * sin(an), pd.y * cos(an) - pd.x * sin(an)); let den = smoothstep(2., 5.4, ax) * .34 * smoothstep(.25, .75, vn(q * .8 + 2.)) + .012; M.base = mix(M.base, vec3f(.95, .55, .66) * (.75 + .4 * h2(pi_ + 4.)), step(h2(pi_ + 13.), den) * smoothstep(.2, .15, length(pr * vec2f(1., 1.7))) * smoothstep(34., 14., far)); } }
  if (k == 9u) { let c = q * 5.2 + vec2f(vn(q * 3.), vn(q * 3. + 7.)) * 1.6; let id = floor(c); let f = fract(c) - .5; let an = h2(id) * 6.28; let l = vec2f(f.x * cos(an) + f.y * sin(an), f.y * cos(an) - f.x * sin(an)); let side = smoothstep(1.6, 4.6, abs(w.x)); let lf = step(length(l * vec2f(1.6, 2.7)) + abs(l.x) * .3, .5) * step(1. - (.16 + .84 * side) * wet, h2(id + 9.)); M.base = mix(mix(M.base, vec3f(.05, .035, .02) * (.6 + v.y), side), B * (.5 + .9 * h2(id + 2.)), lf); M.rough = mix(M.rough, .5, lf); }
  if (k == 1u || k == 11u || k == 8u || (k == 9u && wet < .3)) { let p = smoothstep(.62 - wet * .3, .7 - wet * .2, fbm(q * .38 + 3.)) * step(.01, wet); M.rough = mix(M.rough, .025, p); M.base *= 1. - p * .55; let r = vec2f(vn(q * 7. + T) - .5, vn(q.yx * 7. - T) - .5) * .02; M.n = normalize(mix(M.n, vec3f(r.x, 1., r.y), p)); }
  return M;
}
// 湖面：起伏的法線，深色水，反射交給光追
fn lake(w: vec3f) -> Mat {
  var M: Mat; let T = U.eye.w; let d = length(w - U.eye.xyz); let k = clamp(1.25 - d * .022, .12, 1.); let q = w.xz; let a = q * .9 + vec2f(T * .22, T * .13); let b = q * 2.7 - vec2f(T * .3, -T * .24); let e = .08;
  let gx = (vn(a + vec2f(e, 0.)) - vn(a - vec2f(e, 0.))) * .34 + (vn(b + vec2f(e, 0.)) - vn(b - vec2f(e, 0.))) * .16; let gz = (vn(a + vec2f(0., e)) - vn(a - vec2f(0., e))) * .34 + (vn(b + vec2f(0., e)) - vn(b - vec2f(0., e))) * .16;
  var rip = vec2f(0.); if (d < 14.) { let s = q * 1.7; let c0 = floor(s); let ph = h2(c0 + 3.); let tt = fract(T * .8 + ph); let c = fract(s) - .3 - .4 * vec2f(ph, h2(c0 + 9.)); let r = length(c); rip = c / max(r, .01) * sin((r - tt * .5) * 50.) * smoothstep(.09, .0, abs(r - tt * .5)) * (1. - tt) * .1; }
  M.n = normalize(vec3f((gx + rip.x) * k, 1., (gz + rip.y) * k)); let day = U.e[8].rgb; M.base = day; M.rough = .03; M.metal = 0.; M.em = day * .3 + vec3f(.8, .9, 1.) * smoothstep(.78, .95, vn(q * vec2f(.9, 2.2) + vec2f(T * .4, 0.)) * vn(q * 5. + T)) * U.e[8].w; if (u32(U.e[3].w) == 12u) { M.n = normalize(vec3f(M.n.x * .22, 1., M.n.z * .22)); } return M;
}
fn fogged(c: vec3f, w: vec3f) -> vec3f { let v = w - U.eye.xyz; let d = length(v); let r = v / d; let hh = exp(-max(w.y, 0.) * U.e[4].w); let f = 1. - exp(-d * U.fog.w * (.35 + hh)); let m = max(dot(r, U.sun.xyz), 0.); return mix(c, U.fog.rgb + U.sunCol.rgb * pow(m, 8.) * .03, f); }
fn shadeHit(h: Hit, o: vec3f, d: vec3f) -> vec3f {
  let w = o + d * h.t; let I = inst[h.ii]; var n = h.n; if (dot(n, d) > 0.) { n = -n; } let M = surface(h.id, h.o, w, n, h.c, h.m, I, 1); let v = -d; return fogged(M.em + lamps(w, M.n, v, M.base, max(M.rough, .3), M.metal, false) + brdf(M.n, v, U.sun.xyz, M.base, max(M.rough, .3), M.metal, 1.) * U.sunCol.rgb * shadow(w, n) + ambient(w, M.n, v, M.base, max(M.rough, .35), M.metal, 1.), w);
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let I = inst[i.id.y]; let cp = I.clip; let cd = dot(i.o, cp.xyz) + cp.w; if (any_(cp) && cd < 0.) { discard; } let ds = I.misc.x; if (ds > 0.) { if (ds > 2.) { if (fract(52.9829 * fract(dot(i.pos.xy, vec2f(.0671106, .0058372)))) > ds - 2.) { discard; } let e = normalize(U.eye.xyz - i.w); let f = pow(1. - abs(dot(normalize(i.n), e)), 2.); return vec4f(fogged((I.tint.rgb * .2 + vec3f(.01, .42, .8) * (.5 + 1.8 * f)) * max(.3, dot(U.e[3].rgb, vec3f(.33)) * 1.6), i.w), dot(i.w - U.eye.xyz, U.fwd.xyz)); } let q = vn3(i.o * 26.) * .7 + vn3(i.o * 60.) * .3; if (q < ds) { discard; } if (q < ds + .07) { return vec4f(I.tint.rgb * 9. + 1.5, 1.); } }
  let v = normalize(U.eye.xyz - i.w); var n = normalize(i.n); let rt = U.sun.w > .5; let back = dot(n, v) < 0.;
  if (any_(cp)) { if (back && i.id.x != 10u) { let g = vn3(i.o * 40. + U.eye.w * 2.); return vec4f((I.tint.rgb * 2. + vec3f(.5, .28, .14)) * (.2 + 1.3 * g * g) * (1. - ds), 1.); } }
  if (back) { n = -n; } if (u32(I.ext.x) == 20u) { let q = abs(i.o) * 0. + i.o; let s = vec3f(length(vec3f(I.r0.x, I.r1.x, I.r2.x)), length(vec3f(I.r0.y, I.r1.y, I.r2.y)), length(vec3f(I.r0.z, I.r1.z, I.r2.z))); let e = q * s; let uv = select(e.xy, e.zy, s.x < s.z); if (tx(20u, uv / I.ext.y).w < .5) { discard; } } var M: Mat; if (i.id.x == 1u) { M = gnd(i.w); } else if (i.id.x == 15u) { M = lake(i.w); } else { M = surface(i.id.x, i.o, i.w, n, i.c, i.m, I, 3); }
  if (any_(cp)) { M.em += (I.tint.rgb * 5. + 2.) * smoothstep(.012, .0, cd); }
  let ao = i.m.w; let sh = shadow(i.w, n); var c = M.em + lamps(i.w, M.n, v, M.base, M.rough, M.metal, rt) * mix(ao, 1., .35) + brdf(M.n, v, U.sun.xyz, M.base, M.rough, M.metal, 1.) * U.sunCol.rgb * sh + ambient(i.w, M.n, v, M.base, M.rough, M.metal, ao);
  if (M.rough < .3) { // 反射：光追直接打進場景；沒開光追就用天空近似
    let r = reflect(-v, M.n); let f0 = mix(vec3f(.04), M.base, M.metal); let F = f0 + (1. - f0) * p5(dot(M.n, v)); let k = smoothstep(.3, .1, M.rough); var rc = vec3f(0.); var miss = true; // 打中東西就不用算天空
    if (rt && max(max(F.x, F.y), F.z) * k > .025) { let o = i.w + n * .01; let h = trace(o, r, 40., false, .004); if (h.t < 39.9) { rc = shadeHit(h, o, r); miss = false; } } if (miss) { rc = sky(r, M.rough); } c += min(rc, vec3f(9.)) * F * k * mix(ao, 1., .5);
  }
  if (i.id.x == 11u || i.id.x == 16u || i.id.x >= 24u) { c += M.base * U.sunCol.rgb * select(sh, .8, i.id.x >= 24u) * (pow(max(dot(-v, U.sun.xyz), 0.), 3.) * .9 + max(dot(-n, U.sun.xyz), 0.) * .35); } // 葉子透光
  if (i.id.x == 7u) { c += I.tint.rgb * pow(clamp(1. - dot(n, v), 0., 1.), 3.) * .5 * ao; }
  if (fract(I.ext.x) > .01) { let f = pow(clamp(1. - abs(dot(M.n, v)), 0., 1.), 2.6) * fract(I.ext.x) * 4.; c += (U.sunCol.rgb * .22 + U.e[2].rgb * .5 + U.e[5].rgb + .05) * f * (.35 + .65 * clamp(M.n.y * .6 + .5, 0., 1.)) * mix(ao, 1., .3); } // 角色的輪廓光：從背景裡跳出來
  return vec4f(fogged(min(c, vec3f(40.)), i.w), dot(i.w - U.eye.xyz, U.fwd.xyz)); // alpha 存離鏡頭多深，給下一格的螢幕反射用
}
@vertex fn vshadow(v: VI, @builtin(instance_index) ii: u32) -> @builtin(position) vec4f { let I = inst[ii]; let p = vec4f(v.p, 1.); return U.sunVP * vec4f(dot(I.r0, p), dot(I.r1, p), dot(I.r2, p), 1.); }
struct SO { @builtin(position) pos: vec4f, @location(0) ndc: vec2f }
@vertex fn vsky(@builtin(vertex_index) i: u32) -> SO { var o: SO; let p = vec2f(f32(i & 1u) * 4. - 1., f32(i >> 1u) * 4. - 1.); o.pos = vec4f(p, 1., 1.); o.ndc = p; return o; }
@fragment fn fsky(i: SO) -> @location(0) vec4f { let d = normalize(U.fwd.xyz + U.right.xyz * i.ndc.x / U.proj.x + U.up.xyz * (i.ndc.y - U.proj.z) / U.proj.y); return vec4f(sky(d, 0.), 200.); }
`;
  // 半透明特效：粒子、刀光、衝擊波、雨、花瓣
  const FX = COMMON + /* wgsl */`
struct P { p: vec4f, v: vec4f, c: vec4f, k: vec4f } // p.w 剩餘壽命、v.w 總壽命、c.w 大小、k：重力、阻力、拉長、種類
@group(0) @binding(1) var<storage, read> ps: array<P>;
struct F { p: vec4f, x: vec4f, y: vec4f, c: vec4f } // p.w 種類、x.w 進度、y.w 亂數、c.w 強度
@group(0) @binding(2) var<storage, read> fs_: array<F>;
struct O { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) c: vec4f, @location(2) @interpolate(flat) k: vec4f }
fn corner(i: u32) -> vec2f { return vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; }
// 符文的一筆：離線段多遠
fn ink(p: vec2f, a: vec2f, b: vec2f) -> f32 { let q = b - a; return smoothstep(.12, .05, length(p - a - q * clamp(dot(p - a, q) / dot(q, q), 0., 1.))); }
@vertex fn vpart(@builtin(vertex_index) i: u32, @builtin(instance_index) n: u32) -> O {
  let q = ps[n]; var o: O; if (q.p.w <= 0.) { o.pos = vec4f(2., 2., 2., 1.); return o; } let life = q.p.w / q.v.w; let c = corner(i); let to = normalize(U.eye.xyz - q.p.xyz); let sp = length(q.v.xyz); let ax = select(U.right.xyz, q.v.xyz / max(sp, .001), sp > .05 && q.k.z > 0.); let sd = normalize(cross(ax, to)); let far = distance(U.eye.xyz, q.p.xyz); let s = q.c.w * mix(.25, 1., life) * clamp(far * .9, .12, 1.); if (far < .35) { o.pos = vec4f(2., 2., 2., 1.); return o; } let w = q.p.xyz + ax * c.x * (s + min(sp * q.k.z, .16) * clamp(far * .6, .1, 1.)) + sd * c.y * s; o.pos = U.vp * vec4f(w, 1.); o.uv = c; o.c = vec4f(q.c.rgb, min(life * 3., 1.) * min((1. - life) * 14. + .06, 1.)); o.k = vec4f(q.k.w, life, 0., 0.); return o;
}
@fragment fn fpart(i: O) -> @location(0) vec4f { let r = dot(i.uv, i.uv); if (r > 1.) { discard; } if (i.k.x > .5) { let a = pow(1. - r, 2.) * i.c.a * .22; return vec4f(i.c.rgb * a, a * .6); } let g = pow(1. - r, 2.); return vec4f((i.c.rgb * g + vec3f(g * g * g) * .6 * max(max(i.c.r, i.c.g), i.c.b)) * i.c.a, 0.); }
@vertex fn vfx(@builtin(vertex_index) i: u32, @builtin(instance_index) n: u32) -> O { let f = fs_[n]; let c = corner(i); var o: O; o.pos = U.vp * vec4f(f.p.xyz + f.x.xyz * c.x + f.y.xyz * c.y, 1.); o.uv = c; o.c = f.c; o.k = vec4f(f.p.w, f.x.w, f.y.w, 0.); return o; }
@fragment fn ffx(i: O) -> @location(0) vec4f {
  let t = i.k.y; let r = length(i.uv); var a = 0.; var hot = 0.; var dark = 0.; let s = i.k.z * 50.; // dark：遮住後面多少（煙、焦痕）
  if (i.k.x < .5) { // 刀光月牙
    let h = 1. - i.uv.x * i.uv.x; let w = h * h * .55 * (1. - t * .6); let y = i.uv.y - h * .35 + .1; let n = fbm(vec2f(i.uv.x * 5. - t * 9. + s, i.uv.y * 9.)); a = smoothstep(w, 0., abs(y)) * smoothstep(-1.1, -.2, i.uv.x + (1. - t) * 2.2 - .9) * (1. - t) * (.45 + n); hot = pow(max(a, 0.), 3.) * 2.;
  } else if (i.k.x < 1.5) { let R = pow(t, .45) * .92; let ang = atan2(i.uv.y, i.uv.x); let br = .55 + .9 * vn(vec2f(ang * 5. + s, t * 6. + r * 9.)); a = smoothstep(.1 * (1.3 - t), 0., abs(r - R)) * (1. - t) * br + smoothstep(.025, 0., abs(r - R * .8)) * (1. - t) * .4 + smoothstep(R, 0., R - r) * step(r, R) * (1. - t) * .22; hot = pow(a, 4.);
  } else if (i.k.x < 2.5) { let k = 1. - t; a = (exp(-r * r * 14.) + exp(-abs(i.uv.y) * 46.) * exp(-abs(i.uv.x) * 3.) * .9 + exp(-abs(i.uv.x) * 60.) * exp(-abs(i.uv.y) * 5.) * .5) * k * k * smoothstep(1., .6, r); hot = exp(-r * r * 60.) * k * 3.;
  } else if (i.k.x < 3.5) { // 閃電
    let q = floor(t * 14.) + s; let e = 1. - i.uv.x * i.uv.x; let y = ((vn(vec2f(i.uv.x * 4. + q * 9., q)) - .5) * 1.1 + (vn(vec2f(i.uv.x * 16. + q * 5., q + 3.)) - .5) * .4) * e; let d = abs(i.uv.y - y); a = (.018 / (d + .012) - .02) * (1. - t) * smoothstep(1., .85, abs(i.uv.x)) * smoothstep(1., .7, abs(i.uv.y)); hot = smoothstep(.03, 0., d) * 2. * (1. - t);
    for (var k = 0; k < 2; k++) { let b = h1(q + f32(k) * 3.7) * 1.4 - .8; let u = i.uv.x - b; if (u > 0. && u < .6) { let up = select(-1., 1., h1(q + f32(k) * 9.1) > .5); let yy = y + up * u * .75 + (vn(vec2f(i.uv.x * 14. + q * 3., q + f32(k))) - .5) * .25 * min(u * 6., 1.); let g = smoothstep(.6, 0., u) * (1. - t); a += (.008 / (abs(i.uv.y - yy) + .01) - .012) * g * smoothstep(1., .7, abs(i.uv.y)); } } a = max(a, 0.); // 分岔
  } else if (i.k.x < 4.5) { // 魔法陣
    let an = atan2(i.uv.y, i.uv.x) + t * 3.; let cw = (atan2(i.uv.y, i.uv.x) - t * 1.5) * 56. / 6.2832; var rune = 0.; if (abs(r - .865) < .05) { let e = vec2f(fract(cw) - .5, (r - .865) / .1) * 1.25; let id = floor(cw); let h = (vec4f(h1(id * 1.7 + 3.), h1(id * 2.9 + 7.), h1(id * 4.3 + 1.), h1(id * 6.1 + 5.)) - .5) * .6; rune = max(ink(e, vec2f(h.x, -.42), vec2f(h.y, .42)), ink(e, vec2f(-.32, h.z), vec2f(.32, h.w))); if (h.x > .06) { rune = max(rune, ink(e, vec2f(-.3, .36), vec2f(.3, .36))); } if (h.w > 0.) { rune = max(rune, smoothstep(.12, .05, abs(length(e - h.yz * .5) - .2))); } } a = smoothstep(.02, 0., abs(r - .93)) + smoothstep(.012, 0., abs(r - .8)) + smoothstep(.012, 0., abs(r - .5)) + rune * .75 + exp(-pow((r - .86) * 9., 2.)) * .12; for (var k = 0; k < 6; k++) { let b = f32(k) * 1.0472 - t * 2.; let nn = vec2f(cos(b), sin(b)); a += smoothstep(.012, 0., abs(dot(i.uv, nn) - .4)) * step(r, .8) * .7; } a *= sin(min(t * 1.1, 1.) * 3.1416) * smoothstep(1., .97, r); hot = a * .25;
  } else if (i.k.x < 5.5) { a = exp(-r * r * 5.) * smoothstep(1., .7, r) * (1. - t);
  } else if (i.k.x < 6.5) { // 火球：翻滾的火，燒完變成煙
    let q = i.uv * (1.9 - t * .5); let w = fbm(q * 1.6 + vec2f(s, s * .7 - t * 1.8)); let n = fbm(q * 2.6 + vec2f(w * 2.2 - s, w * 1.7 - t * 2.6)); let R = .35 + .5 * pow(t, .4); let body = smoothstep(R + .16, R - .3, r + (n - .5) * .75); if (body < .004) { discard; }
    let heat = clamp(body * 1.5 - t * 1.9 + (n - .5) * 1.5, 0., 1.6); let e = i.c.rgb * pow(heat, 1.6) * 1.5 + vec3f(1., .85, .6) * pow(max(heat - .75, 0.), 2.) * 3.; let sm = body * smoothstep(1., .45, t) * .85; return vec4f(e * i.c.a + (vec3f(.018) + i.c.rgb * .02) * sm, sm * smoothstep(.0, .3, t));
  } else if (i.k.x < 7.5) { // 地上的焦痕：黑一圈，裂縫裡還紅著
    let ang = atan2(i.uv.y, i.uv.x); let n = fbm(i.uv * 5. + s); let edge = .62 + .3 * vn(vec2f(ang * 2.5 + s, 3.)) ; dark = smoothstep(edge, edge * .35, r + (n - .5) * .3) * (1. - t * t * t) * .82; let ck = pow(clamp(1. - abs(vn(i.uv * 6. + s + n) * 2. - 1.), 0., 1.), 9.); a = ck * smoothstep(edge, 0., r) * pow(1. - t, 2.) * 1.6; hot = a * a * .3; if (dark < .004) { discard; }
  } else if (i.k.x < 8.5) { // 冰裂：往外長的冰晶紋
    let ang = atan2(i.uv.y, i.uv.x); let grow = min(t * 5., 1.); let sp = abs(fract(ang * 9. / 6.2832 + vn(vec2f(r * 5., s)) * .5) - .5) * 2.; let ray = smoothstep(.22, 0., 1. - sp) * step(r, grow * (.55 + .4 * h1(floor(ang * 9. / 6.2832) + s))); let pl = pow(clamp(1. - abs(vn(i.uv * 7. + s) * 2. - 1.), 0., 1.), 7.); let m = smoothstep(grow, grow * .3, r); let f = smoothstep(1., .6, t); a = (ray * .8 + pl * .9 + .1) * m * f; hot = pow(a, 3.) * .6; dark = m * f * .22;
  } else if (i.k.x < 9.5) { // 衝擊星芒：長短不一的尖刺往外射，根部白熱
    let an = atan2(i.uv.y, i.uv.x) / 6.28319 * 23. + 23.; let id = floor(an) + floor(s) * 31.; let h = h1(id); let e = 1. - abs(fract(an) * 2. - 1.); let L = (.3 + .68 * h * h) * (.4 + .6 * sqrt(t)); let I = t * t * L; let u = clamp((r - I) / max(L - I, .001), 0., 1.); let w = (1. - u) * (.35 + .65 * h1(id + 7.)); a = smoothstep(1. - w, 1., e) * step(r, L) * smoothstep(0., .12, u + .05) * smoothstep(.03, .26, r) * (1. - t) * 1.5; hot = a * a * (1. - u) * (1. - t) * 1.2;
  } else { // 汁液濺在牆上：不規則的一灘、旁邊幾滴，慢慢往下流
    let ang = atan2(i.uv.y, i.uv.x); let n = fbm(i.uv * 3. + s); let arm = vn(vec2f(ang * 3.5 + s, 1.7)); let grow = min(t * 24., 1.); let R = (.26 + .4 * arm * arm + .16 * (n - .5)) * (.55 + .45 * grow); var m = smoothstep(R, R - .05, r);
    for (var k = 0; k < 6; k++) { let f = f32(k) * 3.1 + s; let b = h1(f) * 6.28; let q = i.uv - vec2f(cos(b), sin(b)) * (.5 + .4 * h1(f + 3.)) * grow; let z = .03 + .06 * h1(f + 5.); m = max(m, smoothstep(z, z * .6, length(q))); let x = (h1(f + 9.) - .5) * .5; let len = (.25 + .5 * h1(f + 11.)) * min(t * 2.2, 1.); m = max(m, smoothstep(.022, .012, abs(i.uv.x - x)) * step(-len, i.uv.y) * step(i.uv.y, 0.)); }
    let f = smoothstep(1., .7, t); dark = m * f * .8; a = m * f * (.32 + .4 * n); }
  if (a + dark < .002) { discard; } return vec4f((i.c.rgb * a + vec3f(hot) * .8) * i.c.a, dark);
}
struct TV { @location(0) p: vec3f, @location(1) uv: vec2f, @location(2) c: vec4f }
@vertex fn vtrail(v: TV) -> O { var o: O; o.pos = U.vp * vec4f(v.p, 1.); o.uv = v.uv; o.c = v.c; return o; }
@fragment fn ftrail(i: O) -> @location(0) vec4f {
  if (i.uv.x > 1.5) { let d = abs(i.uv.y * 2. - 1.); let q = 1. - d; let halo = q * q * q; let core = smoothstep(.17, .03, d); return vec4f((i.c.rgb * (halo * .62 + core * 1.1) + vec3f(core * core * .3)) * i.c.a, 0.); } // 光束：中間白熱的芯，外面一圈顏色
  let age = clamp(i.uv.x, 0., 1.); let n = fbm(vec2f(age * 7. - U.eye.w * 5., i.uv.y * 11.)); let k = pow(1. - age, 1.6) * smoothstep(0., .25, i.uv.y); let edge = smoothstep(.72, 1., i.uv.y); let a = k * (.22 + n * .75 + edge * 1.4); return vec4f(i.c.rgb * a * i.c.a + vec3f(1.) * edge * k * k * i.c.a * .55, 0.); }
// 天氣：兩組，各自有樣式（1 雨絲、2 光點、3 葉片）、落下速度（負的往上飄）、大小、顏色、飄動。位置由編號和時間算出來，不佔記憶體
@vertex fn vrain(@builtin(vertex_index) i: u32, @builtin(instance_index) n: u32) -> O {
  let first = u32(U.e[14].y); let two = n >= first; let A = U.e[select(14u, 16u, two)]; let C = U.e[select(15u, 17u, two)]; let f = f32(n) + 1.; let c = corner(i); var o: O; let r = vec3f(h1(f + .1), h1(f + 7.3), h1(f + 13.7)); let T = U.eye.w; let mode = u32(A.x);
  if (mode == 1u) { var w = vec3f((r.x - .5) * 15., fract(r.y - T * A.z * (.75 + r.z * .25)) * 7., .8 + fract(r.z - U.misc.x * .055) * 17.); w += vec3f(.05 * C.w, 1., 0.) * c.y * .17 + U.right.xyz * c.x * A.w; o.pos = U.vp * vec4f(w, 1.); o.uv = c; o.c = vec4f(C.rgb, .32); o.k = vec4f(0.); return o; }
  let t = T * A.z * (.6 + r.z * .4); var w = vec3f((r.x - .5) * 13. + sin(T * .9 + f) * .5 * C.w, fract(r.y - t) * 5.5, .7 + fract(r.z * 7. - U.misc.x * .06) * 16.); w.x += sin(T * .4 + w.y) * C.w * .6; if (fract(A.x) > .2) { w.x *= 2.; w.z = (w.z - 8.7) * 1.7; } // 種類加 .25＝四面八方都有，給鏡頭會轉的遊戲
  if (mode == 2u) { let d = distance(w, U.eye.xyz); let s = A.w * (.4 + r.x) * clamp(d * .5, .2, 1.); w += (U.right.xyz * c.x + U.up.xyz * c.y) * s; o.pos = U.vp * vec4f(w, 1.); o.uv = c; o.c = vec4f(C.rgb, (.45 + .55 * sin(T * (1. + r.x * 3.) + f)) * smoothstep(.4, 1.2, d)); o.k = vec4f(2., 0., 0., 0.); return o; }
  let a = T * (1. + r.x * 2.5) + f; let X = vec3f(cos(a), sin(a * .7) * .5, sin(a)); let Y = vec3f(-sin(a) * .4, .8, cos(a) * .6); w += (X * c.x * 1.4 + Y * c.y) * A.w * (.6 + r.y * .7); o.pos = U.vp * vec4f(w, 1.); o.uv = c; o.c = vec4f(C.rgb * (.6 + .7 * r.z), .85); o.k = vec4f(1., 0., 0., 0.); return o;
}
@fragment fn frain(i: O) -> @location(0) vec4f { if (i.k.x < .5) { let a = (1. - i.uv.y * i.uv.y) * i.c.a; return vec4f(i.c.rgb * a, 0.); } let q = dot(i.uv, i.uv); if (i.k.x > 1.5) { if (q > 1.) { discard; } let g = pow(1. - q, 2.); return vec4f(i.c.rgb * g * i.c.a, 0.); } let r = q + max(i.uv.x, 0.) * abs(i.uv.y) * .8; if (r > 1.) { discard; } return vec4f(i.c.rgb * (.4 + .3 * i.uv.y) * i.c.a, i.c.a); }
`;
  const SIM = /* wgsl */`
struct P { p: vec4f, v: vec4f, c: vec4f, k: vec4f }
struct S { dt: f32, t: f32, scroll: f32, n: f32 }
@group(0) @binding(0) var<uniform> s: S; @group(0) @binding(1) var<storage, read_write> ps: array<P>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= arrayLength(&ps)) { return; } var q = ps[i]; if (q.p.w <= 0.) { return; } q.p.w -= s.dt; let a = q.p.xyz * 1.7 + s.t; let curl = vec3f(sin(a.y) + cos(a.z * 1.3), sin(a.z) + cos(a.x * 1.1), sin(a.x) + cos(a.y * 1.2)); var v = q.v.xyz * exp(-q.k.y * s.dt) + vec3f(0., -q.k.x, 0.) * s.dt + curl * s.dt * .9; var p = q.p.xyz + v * s.dt; p.z -= s.scroll * .35; if (p.y < s.n && q.k.x > 0.) { p.y = s.n; v = vec3f(v.x * .6, abs(v.y) * .45, v.z * .6); } q.p = vec4f(p, q.p.w); q.v = vec4f(v, q.v.w); ps[i] = q;
}`;
  const POST = COMMON + /* wgsl */`
@group(0) @binding(1) var src: texture_2d<f32>; @group(0) @binding(2) var bl: texture_2d<f32>; @group(0) @binding(3) var smp: sampler; @group(0) @binding(4) var dep: texture_depth_multisampled_2d; @group(0) @binding(5) var shT: texture_depth_2d; @group(0) @binding(6) var shS: sampler_comparison; @group(0) @binding(7) var volT: texture_2d<f32>;
struct O { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> O { var o: O; let p = vec2f(f32(i & 1u) * 2., f32(i >> 1u) * 2.); o.pos = vec4f(p.x * 2. - 1., 1. - p.y * 2., 0., 1.); o.uv = p; return o; }
@fragment fn down(i: O) -> @location(0) vec4f { let px = 1. / vec2f(textureDimensions(src)); var c = textureSampleLevel(src, smp, i.uv, 0.).rgb * .25; for (var k = 0; k < 4; k++) { let s = vec2f(f32(k & 1) * 2. - 1., f32(k >> 1) * 2. - 1.); c += textureSampleLevel(src, smp, i.uv + s * px, 0.).rgb * .125; c += textureSampleLevel(src, smp, i.uv + s * px * 2., 0.).rgb * .0625; } return vec4f(c, 1.); }
@fragment fn first(i: O) -> @location(0) vec4f { let px = 1. / vec2f(textureDimensions(src)); var c = vec3f(0.); var ws = 0.; for (var k = 0; k < 4; k++) { let s = vec2f(f32(k & 1) * 2. - 1., f32(k >> 1) * 2. - 1.); let q = textureSampleLevel(src, smp, i.uv + s * px, 0.).rgb; let l = max(max(q.r, q.g), q.b); let w = 1. / (1. + l); c += max(q - .75, vec3f(0.)) * w; ws += w; } return vec4f(min(c / ws, vec3f(30.)), 1.); }
@fragment fn up(i: O) -> @location(0) vec4f { let px = 1. / vec2f(textureDimensions(src)); var c = textureSampleLevel(src, smp, i.uv, 0.).rgb * 4.; for (var k = 0; k < 4; k++) { let s = vec2f(f32(k & 1) * 2. - 1., f32(k >> 1) * 2. - 1.); c += textureSampleLevel(src, smp, i.uv + s * px, 0.).rgb; c += textureSampleLevel(src, smp, i.uv + vec2f(s.x * f32(k & 1), s.y * f32(1 - (k & 1))) * px, 0.).rgb * 2.; } return vec4f(c / 16., 1.); }
fn rayOf(uv: vec2f) -> vec3f { let ndc = vec2f(uv.x * 2. - 1., 1. - uv.y * 2.); return U.fwd.xyz + U.right.xyz * ndc.x / U.proj.x + U.up.xyz * (ndc.y - U.proj.z) / U.proj.y; }
// 半解析度的取樣點剛好落在像素交界，往同一邊靠再取像素中心，不然每列隨機差一格，地面會出現橫紋
fn mid(uv: vec2f) -> vec2f { return (floor(clamp(uv, vec2f(0.), vec2f(.999)) * U.res.xy + .02) + .5) * U.res.zw; }
fn zAt(uv: vec2f) -> f32 { let zz = textureLoad(dep, vec2i(clamp(uv, vec2f(0.), vec2f(.999)) * U.res.xy + .02), 0); return U.proj.w * U.fwd.w / max(U.fwd.w - zz * (U.fwd.w - U.proj.w), .001); }
// 半解析度：rgb 是穿過陰影圖的體積光束和燈的光暈，a 是環境遮蔽
@fragment fn vol(i: O) -> @location(0) vec4f {
  let rv = rayOf(i.uv); let z = zAt(i.uv); let p = U.eye.xyz + rv * z; let px = vec2i(i.pos.xy); let j = (f32((px.x & 1) * 2 + (px.y & 1) * 3 - (px.x & 1) * (px.y & 1) * 4) + .5) * .25; var g = vec3f(0.); let gr = U.e[10].z;
  if (gr > 0.) { let L = length(rv); let far = min(z, 26.); var s = 0.; let N = select(20, 10, U.right.w < 4.); for (var k = 0; k < N; k++) { let q = U.eye.xyz + rv * far * (f32(k) + j) / f32(N); let h = U.sunVP * vec4f(q, 1.); let u = h.xy * vec2f(.5, -.5) + .5; var v = 1.; if (all(u > vec2f(0.)) && all(u < vec2f(1.)) && h.z < 1.) { v = textureSampleCompareLevel(shT, shS, u, h.z - .002); } s += v * exp(-max(q.y - U.up.w, 0.) * .12) * (.65 + .7 * vn(q.xz * .8 + q.y * .6 + U.eye.w * .15)); } let m = max(dot(rv / L, U.sun.xyz), 0.); g = U.sunCol.rgb * s / f32(N) * far * gr * (.0025 + .011 * pow(m, 3.) + .04 * pow(m, 14.)); }
  var ao = 1.; let ak = U.e[11].w; if (ak > 0. && z < 60.) { let e = U.res.zw * 2.; let zx = zAt(i.uv + vec2f(e.x, 0.)); let zy = zAt(i.uv + vec2f(0., e.y)); let zx2 = zAt(i.uv - vec2f(e.x, 0.)); let zy2 = zAt(i.uv - vec2f(0., e.y)); let P = rayOf(mid(i.uv)) * z; let dx = select(P - rayOf(mid(i.uv - vec2f(e.x, 0.))) * zx2, rayOf(mid(i.uv + vec2f(e.x, 0.))) * zx - P, abs(zx - z) < abs(zx2 - z)); let dy = select(P - rayOf(mid(i.uv - vec2f(0., e.y))) * zy2, rayOf(mid(i.uv + vec2f(0., e.y))) * zy - P, abs(zy - z) < abs(zy2 - z)); var n = normalize(cross(dx, dy)); if (dot(n, rv) > 0.) { n = -n; }
    var o = 0.; let R = .55; let N = select(10, 6, U.right.w < 4.); for (var k = 0; k < N; k++) { let a = (f32(k) + j) * 2.4; let r = R * sqrt((f32(k) + .5) / f32(N)); let uv = i.uv + vec2f(cos(a) * U.proj.x, sin(a) * U.proj.y) * r / z * .5; let D = rayOf(mid(uv)) * zAt(uv) - P; let l = length(D); o += max(dot(D / max(l, .001), n) - .12, 0.) * smoothstep(R * 2., R * .4, l); } ao = clamp(1. - o / f32(N) * 2.6 * ak, 0., 1.); }
  g = min(g, vec3f(6.)); let ray = normalize(rv); let dist = z * length(rv); // 燈光在潮濕空氣中的光暈：算視線到每段光的最近距離，被物體擋住就變弱
  for (var k = 0u; k < u32(U.misc.y); k++) { let L = U.lights[k]; if (L.c.w < .001) { continue; } let ab = L.b.xyz - L.a.xyz; let ao = U.eye.xyz - L.a.xyz; let b = dot(ray, ab); let d = dot(ray, ao); let e = dot(ab, ao); let aa = max(dot(ab, ab), 1e-5); let s = clamp((e - b * d) / max(aa - b * b, 1e-4), 0., 1.); let t = max(b * s - d, 0.); let pp = U.eye.xyz + ray * t - (L.a.xyz + ab * s); let m = dot(pp, pp); g += L.c.rgb * L.c.w * .0016 / (m + .012 + t * .004) * smoothstep(-.5, .25, dist - t); }
  return vec4f(g, ao);
}
fn aces(x: vec3f) -> vec3f { let a = mat3x3f(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * x; let b = a * (a + .0245786) - .000090537; let c = a * (.983729 * a + .432951) + .238081; return clamp(mat3x3f(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * (b / c), vec3f(0.), vec3f(1.)); }
@fragment fn final_(i: O) -> @location(0) vec4f {
  var uv = i.uv; let cut = U.e[19]; var slit = 0.; if (cut.w > 0.) { let q = (uv - cut.xy) * vec2f(1.7778, 1.); let d = vec2f(cos(cut.z), -sin(cut.z)); let s = q.x * d.y - q.y * d.x; uv += d * vec2f(.5625, 1.) * sign(s) * cut.w * .026; slit = (exp(-abs(s) * 420.) + exp(-abs(s) * 60.) * .22) * min(cut.w * 1.3, 1.); } let cen = vec2f(.5, .46); let to = uv - cen; let wave = U.glow; if (wave.z > 0.) { let q = (uv - wave.xy) * vec2f(1.7778, 1.); let r = length(q); let w = exp(-pow((r - wave.z * 1.3) * 9., 2.)) * wave.w; uv -= q / max(r, .001) * w * .022; }
  let ca = (U.fx.y * .0032 + .0009) * dot(to, to) * 4.; var c = vec3f(0.);
  let rb = U.fx.x; let n = select(1, 9, rb > .004); let j = h2(i.pos.xy + U.eye.w * 60.); for (var k = 0; k < n; k++) { let s = 1. - rb * (f32(k) + j) / 9. * f32(n > 1); let q = cen + (uv - cen) * s; c += vec3f(textureSampleLevel(src, smp, q + to * ca, 0.).r, textureSampleLevel(src, smp, q, 0.).g, textureSampleLevel(src, smp, q - to * ca, 0.).b); } c /= f32(n);
  if (n == 1) { let px = U.res.zw; let b = (textureSampleLevel(src, smp, uv + vec2f(px.x, 0.), 0.).rgb + textureSampleLevel(src, smp, uv - vec2f(px.x, 0.), 0.).rgb + textureSampleLevel(src, smp, uv + vec2f(0., px.y), 0.).rgb + textureSampleLevel(src, smp, uv - vec2f(0., px.y), 0.).rgb) * .25; c = max(c + clamp(c - b, vec3f(-.12), vec3f(.12)) * .45, vec3f(0.)); }
  let dz0 = zAt(uv); let dof = U.e[10].y; if (dof > 0.) { let coc = clamp((abs(dz0 - U.e[10].x) - U.e[10].x * .35) / dz0 * dof, 0., 1.) * U.res.y * .009; if (coc > .7) { var s = c; var ws = 1.; for (var k = 0; k < 18; k++) { let a = (f32(k) + j) * 2.39996; let q = uv + vec2f(cos(a), sin(a)) * sqrt((f32(k) + .5) / 18.) * coc * U.res.zw; let w = select(.06, 1., zAt(q) > dz0 * .85); s += min(textureSampleLevel(src, smp, q, 0.).rgb, vec3f(12.)) * w; ws += w; } c = s / ws; } } // 景深
  { let e = vec2f(textureDimensions(volT)); let q = uv * e; let b = floor(q); let f = q - b; let v = mix(mix(textureSampleLevel(volT, smp, b / e, 0.), textureSampleLevel(volT, smp, (b + vec2f(1., 0.)) / e, 0.), f.x), mix(textureSampleLevel(volT, smp, (b + vec2f(0., 1.)) / e, 0.), textureSampleLevel(volT, smp, (b + 1.) / e, 0.), f.x), f.y); /* 每次都取在四格交界，剛好平均掉 2×2 的錯位取樣，不會留下網紋 */ let lum = max(max(c.r, c.g), c.b); c = c * mix(v.a, 1., smoothstep(.7, 2.2, lum)) + v.rgb; }
  c += textureSampleLevel(bl, smp, uv, 0.).rgb * .13 * U.e[10].w; c += U.fx.z * vec3f(1., .93, .85) + slit * vec3f(1.5, 1.7, 2.2); let vg = 1. - dot(to, to) * U.fx.w; c *= vg; c = aces(c * U.e[9].w * U.e[6].rgb); c = pow(c, vec3f(1. / 2.2)); let lm = dot(c, vec3f(.3, .59, .11)); c += U.e[7].rgb * (1. - lm) * (1. - lm); c = mix(vec3f(.42), c, U.e[7].w); c = max(mix(vec3f(lm), c, U.e[6].w), vec3f(0.)); c += (j - .5) * .014; return vec4f(c, 1.);
}`;
  // 主著色器的雜訊改查一張 256×256 的亂數圖（engine.js 建立），指令少很多，編譯和執行都快
  const swapFn = (src, name, body) => { const i = src.indexOf('fn ' + name + '('), j = src.indexOf('{', i); let d = 0, k = j; for (; k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && !--d) break; } return src.slice(0, j) + body + src.slice(k + 1); };
  let FAST = MAIN.replace('fn h1(', '@group(0) @binding(7) var nT: texture_2d<f32>; @group(0) @binding(8) var nS: sampler;\nfn h1(');
  FAST = swapFn(FAST, 'vn', '{ let i = floor(p); let f = p - i; let u = f * f * (3. - 2. * f); let g = textureGather(0, nT, nS, (i + 1.) / 256.); return mix(mix(g.w, g.z, u.x), mix(g.x, g.y, u.x), u.y); }');
  FAST = swapFn(FAST, 'vn3', '{ let i = floor(p); let f = p - i; let u = f * f * (3. - 2. * f); let o = i.xy + 1. + i.z * vec2f(37., 17.); let g = textureGather(0, nT, nS, o / 256.); let h = textureGather(0, nT, nS, (o + vec2f(37., 17.)) / 256.); let q = mix(g, h, u.z); return mix(mix(q.w, q.z, u.x), mix(q.x, q.y, u.x), u.y); }');
  // 開場先用的精簡版：沒有程式紋理和反射命中著色，編譯很快；完整版編好就換上
  // 不含光追的版本：光追的走訪、堆疊、命中著色整段拿掉。只用開關跳過的話，顯示卡仍要替它保留暫存器和堆疊，每個像素都變慢好幾倍
  const noRay = (src) => { const s = swapFn(swapFn(src, 'trace', '{ var h: Hit; h.t = tmax; return h; }'), 'shadeHit', '{ return vec3f(0.); }').replace('let rt = U.sun.w > .5;', 'let rt = false;'); if (!s.includes('let rt = false;')) throw new Error('光追沒拿掉'); return s; };
  // 每種紋理、每種地面各一份：tx 那個大 switch 只留用得到的一段。整包留著的話，就算一段都沒執行，每個像素也慢好幾倍（M1 實測）
  const must = (src, a, b) => { if (!src.includes(a)) throw new Error('著色器沒換到：' + a); return src.replace(a, () => b); };
  const txOnly = (src, k) => { const i = src.indexOf(`case ${k}u: {`, src.indexOf('fn tx(')), end = src.indexOf('fn txn('); if (i < 0 || i > end) return swapFn(src, 'tx', '{ return vec4f(0., 1., .5, 0.); }'); const j = src.indexOf('{', i); let d = 0, q = j; for (; q < src.length; q++) { if (src[q] === '{') d++; if (src[q] === '}' && !--d) break; } return swapFn(src, 'tx', `{ ${src.slice(j, q + 1)} }`); /* 多包一層：有的段落自己也有變數叫 k */ };
  // 沒有被切開也沒在溶解的物件：把 discard 整段拿掉，顯示卡自己就能剔除被擋住的像素，不必先畫一遍深度
  const drop = (src, head) => { const i = src.indexOf(head), j = src.indexOf('{', i); if (i < 0) throw new Error('著色器沒換到：' + head); let d = 0, k = j; for (; k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && !--d) break; } return src.slice(0, i) + src.slice(k + 1); }, solid = (s) => drop(drop(must(s, 'let cp = I.clip;', 'let cp = vec4f(0.);'), 'if (any_(cp) && cd < 0.)'), 'if (ds > 0.)');
  const obj = (t, cut) => { let s = txOnly(noRay(OBJ), t); if (!cut) s = solid(s); if (t !== 20) s = drop(s, 'if (u32(I.ext.x) == 20u)'); return t ? must(s, 'let k = u32(I.ext.x);', `let k = ${t}u;`) : must(s, 'if (I.ext.x > .5) {', 'if (false) {'); };
  const GTX = { 2: 12, 6: 2, 7: 3, 10: 6, 11: 4 }, ground = (k) => must(wet(solid(txOnly(noRay(GROUND), GTX[k] || k + 30))), 'let k = u32(U.e[3].w); if (k == 0u)', `let k = ${k}u; if (k == 0u)`); // GTX 要和 gnd 裡的對照一致
  // 螢幕空間反射：沿反射方向在上一格畫面裡找碰到的東西，招牌、燈籠、角色都會倒映在濕地上。比光追便宜很多；畫面外的照舊用天空
  const SSR = /* wgsl */`
@group(0) @binding(9) var prevT: texture_2d<f32>;
fn scr(p: vec3f) -> vec3f { let z = max(p.z, 0.); let c = U.vp * vec4f(p.x + U.sunCol.w * z * z, p.y, p.z, 1.); return vec3f(c.xy / max(c.w, .01) * vec2f(.5, -.5) + .5, c.w); }
fn ssr(o: vec3f, r: vec3f) -> vec4f {
  let size = vec2f(textureDimensions(prevT)); var a = 0.; var b = .12; var hit = false;
  for (var i = 0; i < 18; i++) { let q = scr(o + r * b); if (q.z < .1 || any(q.xy < vec2f(0.)) || any(q.xy > vec2f(1.))) { break; } let z = textureLoad(prevT, vec2i(q.xy * size), 0).a; if (q.z > z + .02 && q.z < z + .35 + (b - a) * 1.6) { hit = true; break; } a = b; b = b * 1.32 + .05; }
  if (!hit) { return vec4f(0.); }
  for (var i = 0; i < 5; i++) { let m = (a + b) * .5; let q = scr(o + r * m); if (q.z > textureLoad(prevT, vec2i(q.xy * size), 0).a + .02) { b = m; } else { a = m; } }
  let u = scr(o + r * b).xy; let e = smoothstep(vec2f(0.), vec2f(.1, .06), u) * smoothstep(vec2f(0.), vec2f(.1, .06), 1. - u); let px = 1.2 / size; // 四點平均，倒影柔一點也比較不閃
  let c = textureSampleLevel(prevT, nS, u + px * vec2f(.5, 1.5), 0.).rgb + textureSampleLevel(prevT, nS, u + px * vec2f(-1.5, .5), 0.).rgb + textureSampleLevel(prevT, nS, u + px * vec2f(1.5, -.5), 0.).rgb + textureSampleLevel(prevT, nS, u + px * vec2f(-.5, -1.5), 0.).rgb; return vec4f(c * .25, e.x * e.y);
}
`;
  const wet = (src) => must(src, 'if (miss) { rc = sky(r, M.rough); }', 'if (miss) { var sr = vec4f(0.); if (U.sun.w > .1 && max(max(F.x, F.y), F.z) * k > .02) { sr = ssr(i.w + n * .02, r); } rc = sr.rgb; if (sr.a < .99) { rc = mix(sky(r, M.rough), sr.rgb, sr.a); } }').replace('@fragment fn fs(', () => SSR + '@fragment fn fs(');
  const QUICK = swapFn(swapFn(swapFn(FAST, 'sky', '{ return skyLow(d, rough); }'), 'tx', '{ return vec4f(0., 1., .5, 0.); }'), 'shadeHit', '{ return skyLow(d, .5) + h.c * .3; }');
  // 完整版拆成物件和地面兩份，同時編譯
  const GROUND = FAST.replace('else { M = surface(i.id.x, i.o, i.w, n, i.c, i.m, I, 3); }', ''), OBJ = swapFn(FAST, 'gnd', '{ var M: Mat; return M; }').replace('{ M = lake(i.w); }', '{}'); if (GROUND === FAST) throw new Error('地面著色器沒拆成功');
  root.Shaders = { COMMON, MAIN: FAST, OBJ, GROUND, obj, ground, QUICK: noRay(QUICK), FX, SIM, POST };
})(window);
