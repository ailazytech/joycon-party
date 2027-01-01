// 3D 角色與特效舞台：關節人偶（手肘、膝蓋自動算）、妖怪、刀光、爆炸。各攤位的 3D 版共用
(function (root) {
  'use strict';
  const G = root.Gfx, { basis, mat } = G, { clamp, rand } = root.Kit, PI = Math.PI;
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), lerp = (a, b, k) => a + (b - a) * k;
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map((v) => (v / 255) ** 2.2); };
  // 以 y 軸為長邊的擺放矩陣；ref 是參考的前方
  const along = (p, dir, sx = 1, sy = 1, ref = [0, 0, 1]) => { const y = norm(dir), r = Math.abs(dot(y, ref)) > .97 ? [1, 0, 0] : ref, x = norm(cross(y, r)), z = cross(x, y); return basis(x.map((v) => v * sx), y.map((v) => v * sy), z.map((v) => v * sx), p); };
  const bone = (a, b, r, o) => G.draw('limb', along(a, sub(b, a), r * 2, len(sub(b, a))), o);
  // 兩段骨頭：回傳關節與實際搆得到的末端
  function ik(a, b, l1, l2, hint) { let d = sub(b, a); const L = clamp(len(d), Math.abs(l1 - l2) + .01, l1 + l2 - .002); d = norm(d); const x = (L * L + l1 * l1 - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), q = norm(sub(hint, d.map((v) => v * dot(hint, d)))); return [add(add(a, d, x), q, h), add(a, d, L), q]; }
  // 零件貼到骨頭上：原點 a、y 沿 dir、+Z 朝 back；q=1 是右側零件（左右鏡射）
  const fit = (a, dir, back, k, q = 1) => { const y = norm(dir), b = Math.abs(dot(y, norm(back))) > .985 ? [back[1], back[2], back[0]] : back, z = norm(sub(b, y.map((v) => v * dot(b, y)))), x = cross(y, z); return basis(x.map((v) => v * -q * k), y.map((v) => v * k), z.map((v) => v * k), a); };
  // 兩點拉回固定距離，w 是 a 要分擔多少；fold 只在太近時推開（布不會對折）
  function tie(a, b, L, w, k, fold) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(x, y, z) || 1; if (fold && l > L) return; const e = (l - L) / l * k, u = e * w, v = e - u; a[0] += x * u; a[1] += y * u; a[2] += z * u; b[0] -= x * v; b[1] -= y * v; b[2] -= z * v; }
  // 圍巾尾：一串點跟著脖子甩，重力＋風＋慣性
  const cloths = {};
  function scarf(id, p, s, tint, o, wind, t, lo = .04) { // lo 地面高度
    const N = 7, SEG = .095 * s; let c = cloths[id]; if (!c || Math.hypot(...sub(p, c.p[0])) > 1.2 || t < c.t) c = cloths[id] = { t, p: Array.from({ length: N + 1 }, (_, i) => add(p, [0, -SEG * i, 0])), o: null }; c.o ||= c.p.map((v) => [...v]);
    const n = clamp(Math.round((t - c.t) * 120), 0, 6), P = c.p, h = 1 / 14400; if (n) c.t = t;
    for (let k = 0; k < n; k++) { // 風越大（或跑越快）飄得越厲害
      for (let i = 1; i <= N; i++) { const a = P[i], b = c.o[i], x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], q = Math.hypot(wind[0] - x * 504, wind[2] - z * 504), g = Math.sin(t * 7 + i * .9) * .6 + Math.sin(t * 11.3 + i * 1.7) * .4; c.o[i] = a; P[i] = [a[0] + x * .965 + (wind[0] + g * (.4 + q * .2)) * h, a[1] + y * .965 + (wind[1] - 9 + g * q * .24) * h, a[2] + z * .965 + wind[2] * h]; }
      P[0] = p; for (let r = 0; r < 6; r++) { for (let i = 1; i <= N; i++) tie(P[i - 1], P[i], SEG, i > 1 ? .5 : 0, 1); for (let i = 2; i <= N; i++) tie(P[i - 2], P[i], SEG * 1.8, i > 2 ? .5 : 0, .6, true); } for (let i = 1; i <= N; i++) P[i][1] = Math.max(P[i][1], lo);
    }
    for (let i = 0; i < N; i++) G.draw(i === N - 1 ? 'hFringe' : 'hBand', fit(c.p[i], sub(c.p[i + 1], c.p[i]), o.back, s * (.8 + i * .05)), { ...o.o, tint });
  }
  const RIG = {
    hero: { torso: 'hTorso', arm: 'hSleeve', fore: 'hFore', hand: 'hHand', thigh: 'hThigh', shin: 'hShin', foot: 'hBoot', tail: 'hTail', la: [.28, .27], sx: .19, hx: .085, hd: 1.12, ank: .09 },
    bear: { torso: 'bTorso', arm: 'bArm', fore: 'bFore', hand: 'bHand', thigh: 'bThigh', shin: 'bShin', foot: 'bFoot', la: [.28, .27], sx: .25, hx: .115, hd: 1.1, ank: .09 },
    jiang: { torso: 'jTorso', arm: 'jArm', fore: 'jFore', hand: 'jHand', thigh: 'jThigh', shin: 'jShin', foot: 'jFoot', loin: 'jRobe', la: [.28, .27], sx: .17, hx: .08, hd: 1.1, ank: .09 },
    tengu: { torso: 'tTorso', arm: 'hSleeve', fore: 'hFore', hand: 'hHand', thigh: 'hThigh', shin: 'hShin', foot: 'tFoot', wing: 'tWing', la: [.28, .27], sx: .2, hx: .09, hd: 1.15, ank: .17 },
    oni: { torso: 'oTorso', arm: 'oArm', fore: 'oFore', hand: 'oHand', thigh: 'oThigh', shin: 'oShin', foot: 'oFoot', tail: 'oTail', loin: 'oLoin', mane: 'oMane', la: [.3, .3], sx: .3, hx: .13, hd: 1, ank: .11 },
  };

  // 人偶：面向 -z（yaw 0 就是面向玩家），身高約 1.7 × s。hL、hR、fL、fR 是手腳要到的位置（自己的座標，-z 是前方）
  function actor(p, yaw, s, pose, st) {
    const c = Math.cos(yaw), d = Math.sin(yaw), L = (v) => [p[0] + (c * v[0] + d * v[2]) * s, p[1] + v[1] * s, p[2] + (-d * v[0] + c * v[2]) * s], D = (v) => [c * v[0] + d * v[2], v[1], -d * v[0] + c * v[2]], hip = pose.hip || [0, .84, 0], le = pose.lean || 0, tw = pose.twist || 0, ro = pose.roll || 0, o = { fade: st.fade || 0, hit: st.hit || 0, heat: st.heat || 0, seed: st.seed || 0, ray: st.ray ?? 0, rim: 1 };
    const up = norm([Math.sin(ro), Math.cos(le), -Math.sin(le)]), side0 = [Math.cos(tw), 0, Math.sin(tw)], side = norm(sub(side0, up.map((v) => v * dot(side0, up)))), back = cross(side, up), T = (x, y, z) => add(add(add(hip, side, x), up, y), back, z), M = (q, k, a = side, b = up, e = back) => basis(D(a).map((v) => v * k * s), D(b).map((v) => v * k * s), D(e).map((v) => v * k * s), L(q)), R = st.rig || (st.head === 'headH' ? RIG.hero : st.head === 'bear' ? RIG.bear : null), w = R ? 1 : st.wide || 1;
    G.draw(R ? R.torso : 'torso', basis(D(side).map((v) => v * s * w), D(up).map((v) => v * s), D(back).map((v) => v * s * w), L(hip)), { ...o, tint: R === RIG.oni ? st.skin : R === RIG.bear ? st.pants : st.coat, ray: 2 });
    const hy = pose.look || 0, hp = pose.nod || 0, hs = st.headS || .2, hb = norm(add(back, up, -hp)), hu = cross(hb, side), hx = add(side.map((v) => v * Math.cos(hy)), hb, Math.sin(hy)), hz = add(hb.map((v) => v * Math.cos(hy)), side, -Math.sin(hy)); const hm = M(T(0, .5 + hs * (st.headUp || .72), R === RIG.oni ? -.09 : -.02), hs, hx, hu, hz); if (st.head) G.draw(R === RIG.hero && st.head === 'headH' ? 'hHead' : st.head, hm, { ...o, tint: st.headTint || st.coat, ray: 2, glow: 1 }); if (R && R.mane) G.draw(R.mane, hm, { ...o, tint: [.022, .02, .026] }); if (st.mane) G.draw('oMane', hm, { ...o, tint: st.mane });
    const out = {}; if (R) limbs(R); else for (const [k, q] of [['L', -1], ['R', 1]]) {
      const sh = T(q * .2 * w, .41, 0), hand = pose['h' + k] || [q * .3, .85, -.05], [el, ha] = ik(sh, hand, .28, .27, pose['e' + k] || [q * .7, -.8, .5]); bone(L(sh), L(el), .062 * s * w, { ...o, tint: st.coat }); bone(L(el), L(ha), .046 * s * w, { ...o, tint: st.skin }); G.draw('ball', M(ha, .1 * w), { ...o, tint: st.glove || st.skin }); G.draw('ball', M(sh, .15 * w), { ...o, tint: st.coat }); G.draw('ball', M(el, .096 * w), { ...o, tint: st.coat }); out['h' + k] = L(ha);
      const hj = T(q * .085, -.02, 0), foot = pose['f' + k] || [q * .11, 0, 0], an = [foot[0], foot[1] + .09, foot[2] + .02], [kn, ak] = ik(hj, an, .4, .4, pose['k' + k] || [q * .15, 0, -1]); bone(L(hj), L(kn), .078 * s * w, { ...o, tint: st.pants }); bone(L(kn), L(ak), .056 * s * w, { ...o, tint: st.pants }); G.draw('ball', M(kn, .12 * w), { ...o, tint: st.pants }); const fp = pose['p' + k] || 0; G.draw('foot', M([ak[0], ak[1] - .09, ak[2] - .02], 1, [1, 0, 0], [0, Math.cos(fp), Math.sin(fp)], [0, -Math.sin(fp), Math.cos(fp)]), { ...o, tint: st.shoe || [.04, .03, .05] });
    }
    // 有零件表的角色：每根骨頭掛一個雕好的零件
    function limbs(R) {
      const sk = { ...o, tint: st.skin }, ct = { ...o, tint: st.coat }, pt = { ...o, tint: st.pants.map((v) => v * 1.35 + .008) }, dn = up.map((v) => -v), th = [];
      for (const [k, q] of [['L', -1], ['R', 1]]) {
        const sh = T(q * R.sx, .415, 0), hand = pose['h' + k] || [q * .3, .85, -.05], [el, ha, eb] = ik(sh, hand, R.la[0], R.la[1], pose['e' + k] || [q * .7, -.8, .5]), eB = D(eb), fd = D(sub(ha, el)), oni = R === RIG.oni, out2 = D(norm(add(side.map((v) => v * -q), back, .5)));
        G.draw(R.arm, oni ? fit(L(sh), D(sub(el, sh)), cross(norm(D(sub(el, sh))), out2.map((v) => v * -q)), s, q) : fit(L(sh), D(sub(el, sh)), D(back), s, q), oni ? sk : ct); G.draw(R.fore, fit(L(el), fd, R === RIG.jiang ? D(add(back, side, q * .2)) : eB, s, q), R === RIG.jiang ? ct : sk); G.draw(R.hand, fit(L(ha), fd, D(add(back, side, q * .2)), R.hd * s, q), sk); out['h' + k] = L(ha);
        const hj = T(q * R.hx, -.02, 0), foot = pose['f' + k] || [q * .11, 0, 0], an = [foot[0] + (oni ? q * .05 : 0), foot[1] + R.ank, foot[2] + .02], [kn, ak, kb] = ik(hj, an, .4, .4, pose['k' + k] || [q * .15, 0, -1]), bk = D(kb.map((v) => -v)); th.push(norm(sub(kn, hj)));
        G.draw(R.thigh, fit(L(hj), D(sub(kn, hj)), bk, s, q), pt); G.draw(R.shin, fit(L(kn), D(sub(ak, kn)), bk, s, q), oni ? sk : pt); const fp = pose['p' + k] || 0, kx = q * -.06; G.draw(R.foot, M([ak[0], ak[1] - R.ank, ak[2] - .02], 1, [Math.cos(kx), 0, Math.sin(kx)], [0, Math.cos(fp), Math.sin(fp)], [-Math.sin(kx), -Math.sin(fp), Math.cos(fp)]), oni ? sk : pt);
        const td = norm(add(dn, th[th.length - 1], oni ? .45 : .8)); if (R.tail) G.draw(R.tail, fit(L(T(q * (oni ? .1 : .068), .035, 0)), D(td), D(back), s, q), ct);
      }
      if (R.loin) G.draw(R.loin, fit(L(T(0, .0, 0)), D(norm(add(dn, add(th[0], th[1]), .2))), D(back), s), ct);
      if (R.wing) { const f = Math.sin((G.time || performance.now() / 1000) * 5 + (st.seed || 0) * 9) * .28 + .25; for (const q of [-1, 1]) G.draw(R.wing, M(T(q * .05, .34, .13), .85, norm(add(side.map((v) => v * q * Math.cos(f)), back, Math.sin(f) + .1)), up, back), { ...o, ray: 2 }); }
      if (R === RIG.hero) { G.draw('hPouch', fit(L(T(.15, .02, -.03)), D(norm(add(dn, th[1], .5))), D(back), s), ct); if (st.head === 'headH') { const sc = { ...o, tint: st.headTint || st.coat }; G.draw('hScarf', M(T(0, .485, 0), 1), sc); scarf(st.id || 'me', L(T(-.07, .47, .1)), s, sc.tint, { o, back: D(back) }, (st.wind || [.4, 0, -.6]), G.time || performance.now() / 1000, st.floor); } }
    }
    out.neck = L(T(0, .5, .06)); out.chest = L(T(0, .3, 0)); out.dir = D; out.at = L; return out;
  }
  // 第一人稱的手臂：手、纏帶前臂、袖子。h 手的位置、e 手肘方向上的一點、q 左手 -1 右手 1
  function fpArm(h, e, tint, q = 1, s = 1, o = {}) { const d = norm(sub(h, e)), L = len(sub(h, e)), back = o.back || [q * .55, -.8, -.25], w = add(h, d, -.02 * s), el = add(w, d, -.27 * s), sk = { rim: 1, ...o, tint: [.82, .52, .36], ray: 0 }; G.draw('hHand', fit(w, d, back, 1.1 * s, q), sk); G.draw('hFore', fit(el, d, back, s, q), sk); const sl = add(el, d, -.2 * s); G.draw('hSleeve', fit(sl, d, back, s * 1.05, q), { ...o, tint, ray: 0 }); if (L > .5 * s) bone(e, add(sl, d, .03 * s), .066 * s, { ...o, tint }); }
  // 跑步姿勢：ph 相位、k 用力程度（0～1）
  function runPose(ph, k) { const st = .16 + .26 * k, lift = .1 + .24 * k, foot = (a, q) => [q * .09, Math.max(0, Math.cos(a)) * lift, -Math.sin(a) * st + .06 * k], arm = (a, q) => [q * (.27 - .05 * k), .98 + Math.sin(a) * .16 * k, -.08 - Math.sin(a) * .3 * k]; return { hip: [0, .8 + Math.abs(Math.sin(ph)) * .05 * k, 0], lean: .06 + .2 * k, twist: Math.sin(ph) * .16 * k, fL: foot(ph, -1), fR: foot(ph + PI, 1), pL: -Math.max(0, -Math.cos(ph)) * .5 * k, pR: -Math.max(0, Math.cos(ph)) * .5 * k, hL: arm(ph + PI, -1), hR: arm(ph, 1) }; }

  // 姿勢左右對調。人偶轉過去背對鏡頭時，畫面右邊會變成自己的 -x，所以背影要先對調
  function mirror(P) { const m = (v) => v && [-v[0], v[1], v[2]], q = { ...P, twist: -(P.twist || 0), roll: -(P.roll || 0), look: -(P.look || 0) }; if (P.hip) q.hip = m(P.hip); for (const k of ['h', 'f', 'e', 'k']) { q[k + 'L'] = m(P[k + 'R']); q[k + 'R'] = m(P[k + 'L']); } q.pL = P.pR; q.pR = P.pL; return q; }

  const KIND = { '👹': ['oni', [.75, .05, .03]], '🐲': ['oni', [.04, .16, .8]], '🦖': ['oni', [.05, .5, .1]], '👺': ['tengu', [.75, .05, .04]], '🐍': ['oni', [.1, .5, .12]], '🦂': ['oni', [.5, .1, .6]], '🧟': ['jiang', [.1, .13, .4]], '🧛': ['jiang', [.35, .03, .08]], '🤡': ['jiang', [.5, .2, .02]], '👻': ['ghost', [.35, .6, 1]], '🦇': ['bat', [1, .3, .1]], '🦉': ['bat', [1, .6, .1]], '🦝': ['beast', [.8, .7, .5]], '🕷️': ['bat', [.7, .1, 1]], '🐙': ['ghost', [1, .2, .35]], '💀': ['jiang', [.5, .5, .55]], '🐗': ['beast', [1, .3, .1]], '🐺': ['beast', [.5, .7, 1]], '🐀': ['beast', [.6, .5, .5]], '🧨': ['bomb', [1, .3, .1]], '💣': ['bomb', [1, .3, .1]] };
  // 妖怪：s 表情符號、p 腳底位置、h 身高（公尺）、t 時間。o：yaw、hit、heat、fade、atk（出手 0～1）、run（跑多快 0～1）、seed
  function yokai(s, p, h, t, o = {}) {
    const [kind, tint] = KIND[s] || KIND['👹'], yaw = o.yaw || 0, q = { hit: (o.hit || 0) * .35, fade: o.fade || 0, heat: o.heat || 0, seed: o.seed || 0, rim: 1 }, a = o.atk || 0, T = t + q.seed * 7;
    if (kind === 'ghost') { G.draw('ghost', mat(p[0], p[1] + h * (.12 + Math.sin(T * 2.6) * .05), p[2], -.12 - a * .3, yaw + Math.sin(T * 1.7) * .16, Math.sin(T * 2.1) * .1, h * .95), { ...q, tint, glow: 1 + a }); if (Math.random() < .25) G.emit(1, [p[0], p[1] + h * .2, p[2]], { dir: [0, 1, .4], spread: .4, speed: .7, life: .8, size: .025, color: [.7, 1.4, 3.2], g: -.6, jitter: h * .3 }); return tint; }
    if (kind === 'bomb') { G.draw('bomb', mat(p[0], p[1] + h * .5, p[2], T * 2, T, 0, h * 1.7), { ...q, glow: 1.2 + Math.sin(t * 14) * .8 }); G.emit(Math.random() < .5 ? 1 : 0, [p[0], p[1] + h, p[2]], { dir: [0, 1, 0], spread: .7, speed: 1.6, life: .5, size: .012, color: [8, 4, 1] }); return tint; }
    if (kind === 'bat') { const f = Math.sin(T * 17) * .75, S = h * 1.25, y = p[1] + h * .5; G.draw('batb', mat(p[0], y, p[2], a * .3, yaw, 0, S), q); const cy = Math.cos(yaw), sy = Math.sin(yaw); for (const e of [-1, 1]) { const X = [Math.cos(f) * e, Math.sin(f), 0], Y = [-Math.sin(f) * e, Math.cos(f), 0], W = (v, k) => [(cy * v[0]) * k, v[1] * k, (-sy * v[0]) * k]; G.draw('wing', basis(W(X, S), W(Y, S), [sy * S, 0, cy * S], [p[0] + cy * e * S * .16, y, p[2] - sy * e * S * .16]), { ...q, ray: 0 }); } return tint; }
    if (kind === 'beast') { const S = h, k = o.run ?? 1, ph = T * (8 + 5 * k), hop = Math.abs(Math.sin(ph)) * .1 * k, c = Math.cos(yaw), d = Math.sin(yaw), L = (x, y, z) => [p[0] + (c * x + d * z) * S, p[1] + y * S, p[2] + (-d * x + c * z) * S]; G.draw('beast', mat(p[0], p[1] + hop * S, p[2], Math.cos(ph) * .1 * k - a * .3, yaw, 0, S), q); [[-1, -.32, 0], [1, -.32, .5], [-1, .36, 2.6], [1, .36, 3.1]].forEach(([e, z, w]) => { const u = Math.sin(ph + w) * .24 * k, y = Math.max(0, Math.cos(ph + w)) * .16 * k, kn = L(e * .17, .3 + y, z + u * .3 + (z > 0 ? .07 : -.05)); bone(L(e * .15, .56 + hop, z), kn, .1 * S, { ...q, tint: [.07, .04, .035], ray: 0 }); bone(kn, L(e * .16, y, z + u), .06 * S, { ...q, tint: [.03, .02, .02], ray: 0 }); }); return tint; }
    const st = { ...q, head: kind, headTint: tint, headS: kind === 'jiang' ? .3 : .32, coat: kind === 'jiang' ? tint : tint.map((v) => v * .35 + .02), skin: kind === 'jiang' ? [.12, .22, .16] : tint, pants: kind === 'jiang' ? tint.map((v) => v * .5) : [.35, .2, .04], wide: kind === 'jiang' ? 1 : 1.3, seed: q.seed }, S = h / 1.78;
    let P; if (kind === 'jiang') { const j = Math.abs(Math.sin(T * 4.2)) * (o.run ?? 1); P = { hip: [0, .83 + j * .2, 0], lean: .04 + a * .3, roll: Math.sin(T * 4.2) * .05, fL: [-.09, j * .22, .03], fR: [.09, j * .22, .03], hL: [-.18, 1.2 + j * .2 - a * .1, -.62], hR: [.18, 1.24 + j * .2 - a * .1, -.62], nod: Math.sin(T * 3) * .06 }; st.rig = RIG.jiang; st.headS = .27; } // 雙手平舉、一跳一跳
    else { const k = o.run ?? 1; P = runPose(T * 9, .25 + .6 * k); const up = Math.sin(T * 5) * .08; P.hL = [-.5, 1.35 + up, -.28 - a * .4]; P.hR = [.5, 1.35 - up + a * .5, -.28 - a * .3]; P.eL = [-1, -.6, .3]; P.eR = [1, -.6, .3]; P.look = Math.sin(T * 2) * .15; if (kind === 'oni') { st.rig = RIG.oni; st.headS = .27; st.skin = tint.map((v) => v * .85 + .01); st.pants = [.05, .05, .05]; P.hL = [-.62, 1.02 + up, -.26 - a * .3]; P.hR = [.62, 1.02 - up + a * .75, -.26 - a * .25]; } else { st.rig = RIG.tengu; st.pants = [.3, .27, .22]; st.coat = tint.map((v) => v * .5 + .015); st.headS = .26; st.mane = [.7, .67, .62]; } if (!k) { P.fL = [-.2, 0, .02]; P.fR = [.2, 0, .02]; P.hip = [0, .74 + Math.sin(T * 3) * .02, 0]; } }
    const out = actor(p, yaw, S, o.pose ? o.pose(P, st, kind) || P : P, st); if (o.out) Object.assign(o.out, out); return tint;
  }

  // ── 立體閃電與震爆 ──
  const hsh = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }, eo = (u) => 1 - (1 - clamp(u, 0, 1)) ** 3;
  // 把直線或弧線折成閃電：at(u) 是原本的路徑，amp 折多大；q 換一個數字形狀就跳一次
  function jag(at, n, amp, seed, q) { const o = []; for (let i = 0; i <= n; i++) { const u = i / n, p = at(u), e = Math.min(1, u * 5, (1 - u) * 5) * amp, j = (k) => (hsh(seed + i * 3.1 + k * 17) - .5) * 1.5 + (hsh(seed + i * 5.3 + k * 29 + q * 7.7) - .5) * .7; o.push([p[0] + j(1) * e, p[1] + j(2) * e, p[2] + j(3) * e]); } return o; }
  // 一道會分岔的閃電
  function arc(at, n, amp, w, color, power, seed, q, forks = 2) {
    const P = jag(at, n, amp, seed, q); G.beam(P, w, color, power, .7);
    for (let f = 0; f < forks; f++) { const i = 1 + Math.floor(hsh(seed + f * 9.1 + Math.floor(q / 3)) * (n - 2)), a = P[i], d = sub(P[i + 1], P[i]), l = len(d) * 2.6, v = norm([d[0] / l + (hsh(seed + f * 3 + 1) - .5) * 1.3, d[1] / l + (hsh(seed + f * 3 + 2) - .5) * .9, d[2] / l + (hsh(seed + f * 3 + 3) - .5) * 1.3]); G.beam(jag((u) => add(a, v, u * l), 4, amp * .6, seed + f * 31, q), w * .5, color, power * .6, .2); }
    return P;
  }
  // 震爆的配方：dome 穹頂有幾道閃電、sky 天上劈幾道、tiles 翻起幾塊地、crawl 地上爬幾道、jump 形狀每秒跳幾次、flame 往上竄的火舌
  const NOVA = { bolt: { dome: 11, sky: 3, tiles: 22, crawl: 9, jump: 22 }, fire: { dome: 0, sky: 0, tiles: 18, crawl: 8, jump: 7, flame: 12 }, earth: { dome: 0, sky: 0, tiles: 26, crawl: 6, jump: 3 }, ice: { dome: 9, sky: 0, tiles: 14, crawl: 10, jump: 4 }, wind: { dome: 7, sky: 0, tiles: 10, crawl: 0, jump: 16 }, holy: { dome: 10, sky: 0, tiles: 0, crawl: 0, jump: 9 } };

  // 特效舞台：鏡頭震動、衝擊波、刀光、死亡溶解
  class Stage {
    constructor() { Object.assign(this, { list: [], trails: {}, dead: [], flying: [], bolts: [], novas: [], lamps: [], punch: 0, kick: [0, 0], flash: 0, ca: 0, wave: null, last: 0, orb: null, age: 0, roll: 0, rg: [1, 0, 0] }); } // rg：鏡頭的右方，鏡頭會轉的遊戲每格更新，看板特效才會面向鏡頭
    side(k) { return this.rg.map((v) => v * k); }
    fx(kind, p, x, y, color, life, power = 1) { if (this.list.length < 200) this.list.push({ kind, p, x, y, color, life, power, t: 0, seed: Math.random() }); }
    ring(p, size, color, life = .5, power = 2, flat = false) { this.fx(1, p, flat ? [size, 0, 0] : this.side(size), flat ? [0, 0, size] : [0, size, 0], color, life, power); }
    flare(p, size, color, life = .25, power = 2) { this.fx(2, p, this.side(size), [0, size, 0], color, life, power); }
    slash(p, ang, size, color, power = 3, life = .3) { const c = Math.cos(ang), s = Math.sin(ang); this.fx(0, p, add(this.side(c * size), [0, s * size, 0]), add(this.side(-s * size * .4), [0, c * size * .4, 0]), color, life, power); }
    bolt(a, b, color, life = .35, power = 3) { if (this.bolts.length < 40) this.bolts.push({ a, b, color, life, power, t: 0, seed: Math.random() * 99 }); }
    // 震爆：p 地面中心、R 半徑、kind 見 NOVA。落雷 → 穹頂往外擴 → 地磚翻起、邊緣發亮 → 地上的電弧 → 慢慢熄滅
    nova(p, R, color, kind = 'bolt', o = {}) {
      const N = { ...NOVA[kind], ...o }, lite = G.mode === 'fast' ? .6 : 1, gd = (G.env || {}).ground, hard = gd !== 12 && gd !== 5, seed = Math.random() * 99; if (this.novas.length >= 3) this.novas.shift();
      const n = Math.round(N.tiles * lite * (hard ? 1 : 0)), tiles = Array.from({ length: n }, (_, i) => { const inn = i % 4 === 3, a = i / n * 6.2832 + hsh(seed + i) * .12, r = R * (inn ? .68 : .98) * (.94 + hsh(seed + i * 2.3) * .12); return { a, r, s: R * (inn ? .075 : .115 + hsh(seed + i * 4.1) * .035), h: R * (.03 + hsh(seed + i * 7.7) * .08), tilt: .06 + hsh(seed + i * 5.9) * .24, spin: (hsh(seed + i * 8.3) - .5) * .5, up: false }; });
      this.novas.push({ p: [p[0], p[1], p[2]], R, color, kind, N, seed, tiles, t: 0, life: N.life || 2.3, dome: Math.round(N.dome * lite), crawl: hard ? Math.round(N.crawl * lite) : 0, flame: Math.round((N.flame || 0) * lite) });
      this.ring([p[0], p[1] + .06, p[2]], R * 1.25, color, .5, 2.6, true); this.flare([p[0], p[1] + .5, p[2]], R * .55, color.map((v) => v * .6 + .4), .22, 2.4); this.sparks([p[0], p[1] + .3, p[2]], Math.round(150 * lite), color, { dir: [0, .7, 0], speed: R * 2.4, life: 1.1, size: .018, g: 7, stretch: .035 });
    }
    // 每格畫閃電、震爆、擊中時的燈
    volts(dt, shift = 0) {
      const t = this.last; this.lamps = this.lamps.filter((l) => { l.t += dt / l.life; if (l.t >= 1) return false; l.p[2] -= shift; const k = (1 - l.t) ** 2; G.light(l.p, [l.p[0], l.p[1] + .1, l.p[2]], l.color.map((v) => v * k), l.R, 0, .5, true); return true; });
      this.bolts = this.bolts.filter((b) => { b.t += dt / b.life; if (b.t >= 1) return false; b.a = [b.a[0], b.a[1], b.a[2] - shift]; b.b = [b.b[0], b.b[1], b.b[2] - shift]; const L = len(sub(b.b, b.a)), k = (1 - b.t) ** 1.4 * (.75 + .25 * Math.sin(t * 90 + b.seed)), w = clamp(.035 + L * .012, .04, .22) * (.6 + b.power * .13); arc((u) => mix(b.a, b.b, u), clamp(Math.round(L * 1.6), 5, 16), clamp(L * .07, .05, .75), w, b.color, b.power * 1.5 * k, b.seed, Math.floor(t * 24), L > 2 ? 3 : 1); return true; });
      this.novas = this.novas.filter((v) => {
        v.t += dt; if (v.t >= v.life) return false; v.p[2] -= shift; const { p, R, color: c, seed, N } = v, q = Math.floor(t * N.jump), open = eo(v.t / .32), r = R * open, H = R * .78 * open, fade = clamp(1.25 - v.t / .75, 0, 1), end = clamp((v.life - v.t) / .8, 0, 1), fl = .8 + .2 * Math.sin(t * 77 + seed), W = clamp(R * .03, .05, .16);
        // 天上劈下來
        if (v.t < .34) for (let i = 0; i < N.sky; i++) { const g = hsh(seed + i) * 6.28, d = i ? R * .5 : 0; arc((u) => [p[0] + Math.sin(g) * d * (1 + (1 - u) * 1.5), p[1] + 15 * (1 - u), p[2] + Math.cos(g) * d * (1 + (1 - u) * 1.5)], 14, .55, W * (i ? 1.3 : 3), i ? c : c.map((x) => x * .7 + .3), (i ? 4 : 7) * (1 - v.t / .34) * fl, seed + i * 41, q, 3); }
        // 穹頂：每道從地上拱到頂端附近，熄滅時從頂端先斷
        const cut = fade < 1 ? fade : 1; if (cut > .02) for (let i = 0; i < v.dome; i++) { const a = i / v.dome * 6.2832 + seed + (hsh(seed + i * 3) - .5) * .3, sw = (hsh(seed + i * 7) - .5) * .7; arc((u) => { const e = u * 1.42 * cut, g = a + sw * u; return [p[0] + Math.sin(g) * Math.cos(e) * r, p[1] + Math.sin(e) * H, p[2] + Math.cos(g) * Math.cos(e) * r]; }, 12, R * .062, W * (i % 3 ? .9 : 1.5), c, (i % 3 ? 2.6 : 4.2) * fade * (.7 + .3 * hsh(i + q)), seed + i * 13, q, 2); }
        // 火舌：一圈往上捲
        if (v.flame && v.t < .9) for (let i = 0; i < v.flame; i++) { const a = i / v.flame * 6.2832 + seed, h = R * (.5 + hsh(seed + i) * .6) * Math.sin(clamp(v.t / .9, 0, 1) * PI); G.beam(Array.from({ length: 7 }, (_, j) => { const u = j / 6, g = a + u * 1.1 + Math.sin(t * 9 + i + u * 5) * .12, d = r * (.9 - u * .25); return [p[0] + Math.sin(g) * d, p[1] + u * h, p[2] + Math.cos(g) * d]; }), W * 2.6, c, 2.6 * (1 - v.t / .9), .1); }
        // 地上的電弧／裂縫：先往外竄，之後零星閃
        for (let i = 0; i < v.crawl; i++) { const late = v.t > .8, on = late ? hsh(i * 3.3 + Math.floor(t * 7) + seed) > .62 : 1, hot = N.jump < 10; if (!on && !hot) continue; const a = i / v.crawl * 6.2832 + seed * 2, k = hot ? end * clamp(1.4 - v.t / v.life, .25, 1) : late ? .55 * end : fade * .8 + .2, from = late && !hot ? R * (.2 + hsh(i + Math.floor(t * 7)) * .5) : 0, to = late && !hot ? from + R * .35 : r * .98; arc((u) => { const d = from + (to - from) * u, g = a + Math.sin(u * 4 + i) * .16; return [p[0] + Math.sin(g) * d, p[1] + .07, p[2] + Math.cos(g) * d]; }, 9, R * .05, W * .7, c, 2.2 * k * (hot ? 1 : fl), seed + i * 23, hot ? 0 : q, 2); }
        // 地磚：波前掃到就彈起來、往外翻，邊緣發亮，最後沉回去
        for (const b of v.tiles) {
          const at = .02 + .3 * (1 - Math.cbrt(1 - clamp(b.r / R, 0, 1) * .97)), u = v.t - at; if (u < 0) continue; const x = p[0] + Math.sin(b.a) * b.r, z = p[2] + Math.cos(b.a) * b.r; if (!b.up) { b.up = true; G.emit(7, [x, p[1] + .15, z], { dir: [Math.sin(b.a) * .4, 1.2, Math.cos(b.a) * .4], spread: .5, speed: R * 1.3, life: .9, size: .035, color: [.5, .45, .5], g: 12, stretch: 0 }); G.emit(5, [x, p[1] + .2, z], { dir: [0, 1, 0], spread: .7, speed: R, life: .8, size: .016, color: c.map((v) => v * 8 + .6), g: 5, stretch: .03 }); }
          const pop = u < .16 ? eo(u / .16) * 1.25 : 1 + .25 * Math.exp(-(u - .16) * 9), k = pop * end, y = p[1] + b.h * k - b.s * .3, m = mat(x, y, z, Math.cos(b.a) * b.tilt * k, b.a + b.spin, -Math.sin(b.a) * b.tilt * k, b.s * 2, b.s * .75, b.s * 2); G.draw('slab', m, { tint: [.2, .19, .24], tex: 7, ts: .8, seed: hsh(b.a), ray: 0, rim: 1 });
          const glow = Math.exp(-u * 1.5) * end; if (glow > .04) { const C = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([i, j]) => [0, 1, 2].map((r) => m[r * 4] * i * .5 + m[r * 4 + 1] * .52 + m[r * 4 + 2] * j * .5 + m[r * 4 + 3])); for (let i = 0; i < 4; i++) G.beam([C[i], C[i + 1]], W * .55, c, 2.4 * glow * fl); }
        }
        if (v.t < 1.1) G.light([p[0], p[1] + H * .4, p[2]], [p[0], p[1] + H * .4 + .2, p[2]], c.map((x) => (x * .9 + .1) * R * 3.2 * fade * fl), R * 2.4, 0, .5); if (Math.random() < dt * 40 * fade) G.emit(3, add(p, [rand(-r, r) * .7, rand(.1, H + .1), rand(-r, r) * .7]), { speed: 1.6, life: .7, size: .014, color: c.map((v) => v * 7 + .6), g: .5, stretch: .03 });
        return true;
      });
    }
    sparks(p, n, color, o = {}) { G.emit(n, p, { speed: 6, life: .8, size: .012, stretch: .02, ...o, color: color.map((v) => v * 7 + .8) }); }
    // 火球（燒完變煙）；floor 給了就在地上留焦痕
    fire(p, size, c, life = .8, power = 2.6) { this.fx(6, p, this.side(size), [0, size, 0], c, life, power); }
    scorch(p, size, c = [1, .3, .05], life = 4) { const a = Math.random() * 6.28, x = Math.cos(a) * size, z = Math.sin(a) * size; this.fx(7, [p[0], .035 + Math.random() * .02, p[2]], [x, 0, z], [-z, 0, x], c, life, 2.4); }
    frost(p, size, c = [.35, .75, 1], life = 3) { const a = Math.random() * 6.28, x = Math.cos(a) * size, z = Math.sin(a) * size; this.fx(8, [p[0], .04 + Math.random() * .02, p[2]], [x, 0, z], [-z, 0, x], c, life, 1.1); }
    boom(p, c, s = 1) { this.fire(p, 1.5 * s, c, .75); const gd = (G.env || {}).ground; if (p[1] < 2.2 && gd !== 12 && gd !== 5) this.scorch(p, 1.5 * s, c, 2.4); this.ring(p, 1.7 * s, c, .6, 2.4); this.ring([p[0], .04, p[2]], 3.2 * s, c, .8, 1.6, true); this.fx(5, p, this.side(1.4 * s), [0, 1.4 * s, 0], c, .3, 2.2); this.flare(p, 1.6 * s, c, .35, 2.5); G.emit(500, p, { speed: 9 * s, life: 1.2, size: .016, color: c.map((v) => v * 9 + 1), g: 5, stretch: .022 }); G.emit(50, p, { speed: 3 * s, life: 1.5, size: .4 * s, color: c.map((v) => v * .28 + .05), g: -.5, stretch: 0, kind: 1, jitter: .2 }); this.punch = Math.max(this.punch, .8 * s); this.flash = Math.max(this.flash, .15); this.ca = 1.6; this.roll = rand(-.03, .03) * s; if (s >= 1.1) this.nova([p[0], Math.min(p[1], .02), p[2]], 2.1 * s, c, c[2] > c[0] ? 'bolt' : 'fire'); if (s >= 1.3 && !this.orb) this.orb = { t: 0, q: Math.random() < .5 ? -1 : 1 }; this.lamp(p, c.map((v) => v * 16 + 2), 3.6 * s, .4); this.ripple(p, s); }
    // 擊中的瞬間把四周打亮。最多三盞
    lamp(p, color, R = 3, life = .18) { if (this.lamps.length > 2) this.lamps.shift(); this.lamps.push({ p: [...p], color, R, life, t: 0 }); }
    // 畫面從那個點盪開一圈
    ripple(p, s) { const [x, y] = G.project(p); this.wave = { x: x / 1280, y: y / 720, t: 0, s }; }
    // 畫面沿著刀路錯開，停一下再合上。a 刀路角度、k 錯開多少
    sever(p, a, k = 1) { const [x, y] = G.project(p); this.rift = { x: x / 1280, y: y / 720, a, k, t: 0 }; }
    // 鏡頭順著揮的方向 dir（[右, 上]）被帶過去，力道 k 越大帶越多
    shove(k, dir) { const q = .012 + .075 * k * k; this.kick = [this.kick[0] + dir[0] * q, this.kick[1] + dir[1] * q]; this.roll -= dir[0] * .045 * k * k; this.punch = Math.max(this.punch, .06 + .62 * k * k); this.ca = Math.max(this.ca, 1.5 * k * k); }
    // 重擊：白熱的核心、往外射的尖刺、順著力道噴的火花、震波、打亮四周、鏡頭被帶一下。k 力道 0～1，dir 打過去的方向，feel 鏡頭跟多少
    hit(p, c, k = .5, { dir = [0, .3, .4], size = 1, sparks = 1, feel = 1 } = {}) {
      const hot = c.map((v) => v * .4 + .6), s = size * (.55 + k * .75), q = norm(dir), life = .13 + k * .1; this.fx(9, p, this.side(s * 1.3), [0, s * 1.3, 0], c, life, 1.3 + k * 1.2); this.flare(p, s * .42, hot, .07 + k * .04, 1.2 + k * .7); this.flare(p, s * .95, c, .16 + k * .08, .5 + k * .35); this.ring(p, s * 1.15, c, .28 + k * .14, .9 + k * .8); if (this.list.length) this.list[this.list.length - 1].t = .08;
      this.sparks(p, Math.round((26 + k * 84) * sparks), c, { dir: q.map((v) => v * 1.3), spread: .6, speed: 4.5 + k * 6, life: .5 + k * .35, stretch: .03, jitter: s * .16 }); this.sparks(p, Math.round((6 + k * 18) * sparks), hot, { dir: q.map((v) => v * 2), spread: .35, speed: 8 + k * 7, life: .28, size: .008, stretch: .06, g: 2, jitter: s * .1 }); // 幾道特別快的白光
      this.lamp(p, c.map((v) => v * (3 + k * 6) + .6), (1.8 + k * 2.2) * size, .14 + k * .12); this.punch = Math.max(this.punch, (.1 + k * .5) * feel); this.ca = Math.max(this.ca, (.2 + k * 1.1) * feel); this.kick = [this.kick[0] + q[0] * .03 * k * feel, this.kick[1] + q[1] * .03 * k * feel]; if (k * feel > .75) this.ripple(p, .3 + k * .4);
    }
    // 地面揚起一圈塵土，往外滾
    dust(p, R, c = [.13, .11, .1], n = 14) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + Math.random() * .4, x = Math.sin(a), z = Math.cos(a); G.emit(2, [p[0] + x * R * .3, p[1] + .08, p[2] + z * R * .3], { dir: [x, .16, z], spread: .18, speed: R * 2.6, life: 1.1, size: R * .26, color: c, g: -.1, drag: 3.2, stretch: 0, kind: 1 }); } }
    // 濺在牆上的汁液，慢慢往下流
    splat(p, size, c, life = 3) { this.fx(10, p, this.side(size), [0, size, 0], c, life, 1); }
    kill(s, p, h, o = {}) { const c = (KIND[s] || KIND['👹'])[1], m = [p[0], p[1] + h * .55, p[2]]; this.dead.push({ s, p: [...p], h, o, t: 0, m, last: o.cut === undefined ? .55 : .95 }); this.sparks(m, 160, c, { jitter: h * .3, speed: 5 }); this.ring(m, h * .9, c, .4, 1.6); }
    // 沿刀路切成兩半：上半順著刀的方向滑開、往下掉，下半晚一點才化掉
    halves(d, t) {
      const a = d.o.cut, up = Math.cos(a) >= 0 ? 1 : -1, R = d.rg ||= this.rg, V = (x, y) => [R[0] * x, y, R[2] * x], n = V(-Math.sin(a) * up, Math.cos(a) * up), u = d.t, f = d.o.k ?? .6, s = (1 - Math.exp(-u * 5)) * d.h * (.12 + .55 * f * f + .1 * f), still = d.at ??= t;
      for (const q of [1, -1]) { const o = q > 0 ? add(add(V(Math.cos(a) * s, Math.sin(a) * s - u * u * 1.5), n, .05), [-R[2], 0, R[0]], -.1 * u) : add(V(-Math.cos(a) * s * .16, -1.2 * Math.max(0, u - .3) ** 2), [n[0], 0, n[2]], -.03), k = n.map((v) => v * q); G.knife = [...k, -dot(k, add(d.m, o))]; yokai(d.s, [d.p[0] + o[0], d.p[1] + o[1], d.p[2] + o[2]], d.h, still, { ...d.o, fade: clamp((u - (q > 0 ? .3 : .42)) / .5, 0, 1), heat: .35, hit: Math.max(0, .5 - u * 4) }); } G.knife = null;
    }
    // 揮動的刃留下的光帶
    trail(id, a, b, t, color, power, keep = .17) {
      const T = this.trails[id] ||= []; if (T.length && t - T[T.length - 1].t > .1) T.length = 0; T.push({ a, b, t }); while (T.length > 3 && t - T[0].t > keep) T.shift(); const cr = (q, w, r, s, u) => q.map((A, i) => { const B = w[i], C = r[i], D = s[i]; return B + .5 * u * (C - A + u * (2 * A - 5 * B + 4 * C - D + u * (3 * (B - C) + D - A))); });
      for (let i = 0; i < T.length - 1; i++) { const P0 = T[Math.max(0, i - 1)], P1 = T[i], P2 = T[i + 1], P3 = T[Math.min(T.length - 1, i + 2)]; let la = P1.a, lb = P1.b; for (let s = 1; s <= 5; s++) { const u = s / 5, na = cr(P0.a, P1.a, P2.a, P3.a, u), nb = cr(P0.b, P1.b, P2.b, P3.b, u), ag = (q) => clamp((t - lerp(P1.t, P2.t, q)) / keep, 0, 1); G.quad(la, lb, nb, na, ag((s - 1) / 5), ag(u), color, power); la = na; lb = nb; } }
    }
    // 每格開頭呼叫，回傳這格經過幾秒。vt：特效自己的時間，停格時火花照跑
    step(t, vt = t) { const real = clamp(t - this.last, 0, .05), dt = clamp(vt - (this.lastV ?? vt), 0, .05), k = Math.exp(-dt * 9); this.last = t; this.lastV = vt; this.dt = dt; this.age += dt; this.roll *= Math.exp(-dt * 5); this.punch *= Math.exp(-dt * 4.5); this.kick = this.kick.map((v) => v * k); this.flash *= Math.exp(-dt * 7); this.ca *= Math.exp(-dt * 5); if (this.wave && (this.wave.t += dt * 1.5) > 1) this.wave = null; return real; }
    // 運鏡：開場從遠處推進到定位（env.intro）、大絕收尾繞一小段、平時像手持攝影機微微晃動
    film(cam, dt) {
      const V = G.env || {}, t = this.last, o = { ...cam, eye: [...cam.eye], at: [...cam.at] }, n = (a) => Math.sin(t * a) * .6 + Math.sin(t * a * 2.3 + 1.7) * .4, h = V.hand ?? 1; o.eye[0] += n(.53) * .012 * h; o.eye[1] += n(.71) * .009 * h; o.roll = (cam.roll || 0) + n(.43) * .0025 * h;
      if (V.intro && this.age < 2) { const k = this.age / 2, e = 1 - (1 - k) ** 3, a = V.intro; o.eye = o.eye.map((v, i) => v + a.eye[i] * (1 - e)); o.at = o.at.map((v, i) => v + (a.at || [0, 0, 0])[i] * (1 - e)); o.roll += (a.roll || 0) * (1 - e); o.zoom = (o.zoom || 1) * lerp(a.zoom || 1, 1, e); const c = document.getElementById('cv').getContext('2d'), b = 74 * (1 - clamp((k - .6) / .4, 0, 1)); c.fillStyle = '#000'; c.fillRect(-80, -80, 1440, 80 + b); c.fillRect(-80, 720 - b, 1440, 80 + b); if (V.name) { c.globalAlpha = clamp(k * 5, 0, 1) * clamp((1 - k) * 4, 0, 1); root.Kit.text(c, V.name, 640, 50, 34, '#fff'); c.globalAlpha = 1; } }
      if (this.orb) { const q = this.orb; q.t += dt / 1.1; if (q.t >= 1) this.orb = null; else { const e = Math.sin(q.t * PI) ** 2; o.eye[0] += q.q * e * .55; o.eye[1] += e * .22; o.at[0] -= q.q * e * .3; o.roll -= q.q * e * .04; o.zoom = (o.zoom || 1) * (1 + e * .07); } }
      const bolt = V.storm ? Math.max(0, Math.sin(t * 31)) * (Math.sin(t * .83) * Math.sin(t * 1.37 + 2) > .72 ? 1 : 0) : 0; o.bolt = bolt * (V.storm || 0); return o;
    }
    // 每格結尾：畫特效、溶解中的妖怪，送出畫面
    end(cam, shake = 0, shift = 0) { // shift：場景這格往鏡頭移了多少，特效跟著走
      const dt = this.dt, t = this.last; this.dead = this.dead.filter((d) => { d.t += dt; d.p[2] -= shift; d.m[2] -= shift; if (d.o.cut === undefined) yokai(d.s, d.o.to ? [d.p[0] + d.o.to[0] * d.t, d.p[1] + d.t * (.3 + (d.o.to[1] || 0)), d.p[2] + d.o.to[2] * d.t] : [d.p[0], d.p[1] + d.t * .3, d.p[2] + d.t * (d.o.fly ?? 1.2)], d.h, t, { ...d.o, fade: clamp(d.o.fly ? d.t / .43 - .3 : d.t / .55, 0, 1), heat: 1, hit: 0 }); else this.halves(d, t); return d.t < d.last; });
      this.list = this.list.filter((f) => { f.t += dt / f.life; if (f.t >= 1) return false; f.p = [f.p[0], f.p[1], f.p[2] - shift]; G.fx(f.kind, f.p, f.x, f.y, f.color, f.t, f.power, f.seed); return true; }); this.volts(dt, shift);
      cam = this.film(cam, dt); const w = this.wave, J = root.Kit.jolt(shake), K = this.kick, R = this.rift; let cut; if (R) { R.t += dt; cut = [R.x, R.y, R.a, R.k * (R.t < .04 ? R.t / .04 : 1 - clamp((R.t - .14) / .24, 0, 1) ** 2)]; if (R.t > .38) this.rift = null; } G.end({ ...cam, cut, roll: (cam.roll || 0) + this.roll + J[2] * .012, eye: add([cam.eye[0], cam.eye[1] + K[1] + J[1] * .034, cam.eye[2]], this.rg, K[0] + J[0] * .034), at: add([cam.at[0], cam.at[1] + K[1] * 3, cam.at[2]], this.rg, K[0] * 3), zoom: (cam.zoom || 1) - this.punch * .035, t, dt, blur: (cam.blur || 0) + this.punch * .018, ca: (cam.ca || 0) + this.ca, flash: this.flash * .3, wave: w ? [w.x, w.y, w.t, (1 - w.t) * w.s] : [0, 0, 0, 0] });
    }
  }
  // 規則寫在 js/games*.js（不碰畫面，才能離線測試），這裡把會畫的類別接上去
  const swap = (id, Cls) => { root.Games[id].make = (...a) => new Cls(...a); };
  // 3D 版共同的開頭：特效舞台 sg（百鬼塔的 st 是能力值，不能同名）、清掉上層字幕畫布
  const Mix = (Base) => class extends Base { constructor(...a) { super(...a); this.sg = new Stage(); } begin(c) { c.clearRect(-80, -80, 1440, 880); const dt = this.sg.step(this.t, this.vt), q = this.thrust; if (q) { this.thrust = null; this.sg.shove(q.k, q.dir || [0, 0]); } return dt; } };
  root.Kit3 = { fpArm, fit, RIG, add, sub, dot, len, norm, cross, mix, lerp, rgb, along, bone, ik, actor, runPose, mirror, yokai, KIND, Stage, swap, Mix };
})(window);
