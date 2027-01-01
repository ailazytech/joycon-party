// 音效全部即時合成，不需要音檔
(function (root) {
  'use strict';
  let ctx, out, music, duck, muted = false, level = 1;
  // 尖峰柔化：七成以下原音通過，超過才慢慢壓，同時很多聲音也不會爆。不用壓縮器，因為它會讓聲音晚幾毫秒
  const soft = (x) => { const a = Math.abs(x); return a < .7 ? x : Math.sign(x) * (.7 + .28 * Math.tanh((a - .7) / .28)); };
  function wire(c) {
    ctx = c; out = ctx.createGain(); music = ctx.createGain(); duck = ctx.createGain(); const pre = ctx.createGain(), lim = ctx.createWaveShaper(), n = 8193, v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = soft((i / (n - 1) * 2 - 1) * 4); lim.curve = v; pre.gain.value = .25;
    out.gain.value = muted ? 0 : 0.35; music.gain.value = muted ? 0 : MUSIC * level; music.connect(duck); duck.connect(pre); out.connect(pre); pre.connect(lim); lim.connect(ctx.destination);
  }
  const MUSIC = .4;
  let spare; const warm = () => { if (!ctx) spare ||= new AudioContext(); };
  function unlock() {
    if (!ctx) wire(spare || new AudioContext());
    if (ctx.state === 'suspended') ctx.resume();
  }
  function env(node, t, dur, vol) {
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    node.connect(g); g.connect(out); node.start(t); node.stop(t + dur);
  }
  function tone(f, dur = 0.12, { to = f, type = 'square', vol = 0.3, at = 0 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); env(o, t, dur, vol);
  }
  function noise(dur = 0.15, freq = 1500, vol = 0.6) {
    if (!ctx) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = white(); f.type = 'bandpass'; f.frequency.value = freq;
    s.connect(f); const g = ctx.createGain(), t = ctx.currentTime; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    f.connect(g); g.connect(out); s.start(t, Math.random() * .5, dur);
  }
  // 樂器：噪音和撥弦先算好存起來，敲的當下才不會卡
  let hiss; const white = () => { if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate * 1.6, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return hiss; }; const strings = new Map();
  const src = (b, t, dur, vol, type, freq, q = .8) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur); };
  function drum(k, v = .7) {
    if (!ctx) return; white(); const t = ctx.currentTime, body = (a, b, dur, vol) => tone(a, dur, { to: b, type: 'sine', vol: vol * v });
    if (k === 'kick') { body(150, 42, .32, 1.6); src(hiss, t, .02, v * .5, 'lowpass', 2500); } else if (k === 'snare') { body(230, 150, .12, .7); src(hiss, t, .2, v * 1.1, 'highpass', 1700); } else if (k === 'tom') body(210, 110, .35, 1.3); else if (k === 'floor') body(130, 68, .45, 1.5);
    else if (k === 'hat') src(hiss, t, .07, v * .7, 'highpass', 8000); else if (k === 'shaker') src(hiss, t, .09, v * .9, 'bandpass', 6200); else { src(hiss, t, k === 'crash' ? 1.4 : .7, v * (k === 'crash' ? .8 : .4), 'highpass', k === 'crash' ? 4500 : 7500); if (k === 'ride') tone(3100, .4, { type: 'triangle', vol: v * .12 }); }
  }
  function pluck(f, v = .4, at = 0) { // Karplus–Strong 撥弦
    if (!ctx) return; let b = strings.get(f); if (!b) { const R = ctx.sampleRate, n = Math.round(R / f), L = Math.floor(R * 1.6), d = new Float32Array(L); for (let i = 0; i < L; i++) d[i] = i < n ? Math.random() * 2 - 1 : (d[i - n] + d[i - n + (i > n ? -1 : 0)]) * .4985; b = ctx.createBuffer(1, L, R); b.copyToChannel(d, 0); strings.set(f, b); } src(b, ctx.currentTime + at, 1.5, v, 'lowpass', 3200);
  }
  function piano(f, v = .6) { for (const [k, a, d] of [[1, .55, 1.1], [2, .2, .7], [3, .1, .45], [4.02, .05, .3]]) tone(f * k, d, { type: k === 1 ? 'triangle' : 'sine', vol: v * a }); }
  // 有左右位置、會滑音的噪音
  function sweep(from, to, dur, vol, x = 0, q = 1.2, at = 0) { const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = white(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); p.pan.value = Math.max(-1, Math.min(1, x)); s.connect(f).connect(g).connect(p).connect(out); s.start(t, Math.random() * .5, dur); }
  // 砍中：咬住的重音＋劃開的高音＋切口的尾音。k 力道 0～1，x 左右位置
  const clampK = (k) => Math.max(0, Math.min(.8, k));
  function cut(k, x = 0) { if (!ctx) return; S.duck(.1 + .6 * k); tone(190 - 20 * k, .06 + .16 * k, { to: 46, type: 'sine', vol: .2 + 1 * k }); sweep(5200, 1300 - 500 * k, .08 + .09 * k, .7 + .7 * k, x); sweep(2400, 7200, .12 + .12 * k, .18 + .3 * k, x, 3, .018); }
  // 打中東西：低頻的重量＋材質的脆響＋一點餘音，每次音高略有不同。low [起, 迄, 秒]、ring [頻率, 秒, 音量]、air [起, 迄, 秒, 音量, 寬窄]
  const HITS = {
    fist: { low: [150, 44, .15], ring: [], air: [[1700, 420, .055, 1.1, .8], [4200, 2600, .02, .45, 1.4]] }, // 皮手套打在身上
    wood: { low: [128, 52, .12], ring: [[410, .1, .4], [835, .06, .4], [1310, .04, .25]], air: [[2600, 900, .035, .7, 1]] }, // 球瓶、木槌、箭靶
    skin: { low: [112, 50, .4], ring: [[172, .2, .3]], air: [[2100, 800, .03, .6, 1]] }, // 鼓面
    ball: { low: [190, 90, .07], ring: [[540, .07, .5], [1080, .03, .2]], air: [[2400, 1300, .035, .6, 1.2]] }, // 球拍、籃球
    iron: { low: [140, 60, .06], ring: [[438, .34, .3], [1120, .26, .22], [1766, .2, .16], [2790, .12, .1]], air: [[5200, 3600, .03, .5, 1.6]] }, // 籃框、車身
    rock: { low: [92, 34, .32], ring: [], air: [[900, 190, .22, 1.1, .6], [2600, 700, .09, .6, .8]] }, // 磚牆、地面
    water: { low: [110, 46, .16], ring: [], air: [[700, 1900, .16, .9, .7], [2600, 900, .4, .5, .6]] },
    gun: { low: [165, 38, .16], ring: [], air: [[3200, 500, .07, 1.5, .5], [900, 240, .34, .5, .5]] },
    pop: { low: [250, 90, .04], ring: [], air: [[4200, 1100, .035, 1.3, .5]] }, // 氣球
    net: { low: [120, 80, .04], ring: [], air: [[5200, 2400, .2, .6, .9], [2600, 4200, .12, .3, 1.4]] }, // 球刷過籃網
  };
  function hit(k, kind = 'fist', x = 0) {
    if (!ctx) return; const m = HITS[kind], v = .94 + Math.random() * .12, [a, b, d] = m.low; k = Math.max(0, Math.min(1, k)); S.duck(.1 + .45 * k); tone(a * v * (1.12 - .2 * k), d * (.6 + .9 * k), { to: b, type: 'sine', vol: .15 + 1 * k }); if (k > .7) tone(64, .3, { to: 28, type: 'sine', vol: (k - .7) * 3.2 }); // 重擊多一層超低頻
    for (const [f, d, vol] of m.ring) tone(f * v, d * (.8 + .5 * k), { type: 'triangle', vol: vol * (.2 + .85 * k) }); for (const [f, to, d, vol, q] of m.air) sweep(f * v, to * v, d * (.7 + .6 * k), vol * (.18 + .9 * k), x, q);
  }
  function whoosh(k, x = 0) { if (!ctx) return; sweep(420 + 500 * k, 1500 + 1500 * k, .16 + .06 * k, .06 + .5 * k, x, 1.6); if (k > .6) sweep(160, 520, .24, (k - .5) * .9, x, .9); } // 大力揮多一股低沉的風
  // 持續的聲音（光劍、引擎）：每格呼叫，停止呼叫就自己淡掉
  const hums = new Map();
  function hum(id, freq, vol, type = 'sawtooth') { if (!ctx) return; let h = hums.get(id); if (!h) { const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = type; o2.type = 'sine'; o2.detune.value = 9; f.type = 'lowpass'; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(out); o.start(); o2.start(); hums.set(id, h = { o, o2, f, g }); } const t = ctx.currentTime; for (const o of [h.o, h.o2]) o.frequency.setTargetAtTime(freq, t, .025); h.f.frequency.setTargetAtTime(freq * 5, t, .03); h.g.gain.cancelScheduledValues(t); h.g.gain.setTargetAtTime(vol, t, .025); h.g.gain.setTargetAtTime(0, t + .12, .05); }
  // 風聲、路面、水聲：同樣每格呼叫。白噪音過一個帶通，q 越小越寬
  const airs = new Map();
  function air(id, freq, vol, q = .7) { if (!ctx) return; let h = airs.get(id); if (!h) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = white(); s.loop = true; f.type = 'bandpass'; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(0, Math.random()); airs.set(id, h = { f, g }); } const t = ctx.currentTime; h.f.Q.value = q; h.f.frequency.setTargetAtTime(Math.min(freq, 12000), t, .06); h.g.gain.cancelScheduledValues(t); h.g.gain.setTargetAtTime(vol, t, .06); h.g.gain.setTargetAtTime(0, t + .15, .08); }
  const S = {
    unlock, wire, graph: () => ctx && { ctx, music, white },
    // 配樂音量 0～1；duck：重擊的瞬間配樂讓一下，打擊聲才跳得出來
    music(v) { level = v; if (music) music.gain.value = muted ? 0 : MUSIC * level; },
    duck(k = .5) { if (!ctx) return; const t = ctx.currentTime, g = duck.gain; g.cancelScheduledValues(t); g.setValueAtTime(1 - clampK(k), t); g.setTargetAtTime(1, t + .05, .12); }, cut, hit, whoosh, hum, air, tone, noise, drum, pluck, piano,
    toggle() { muted = !muted; if (out) { out.gain.value = muted ? 0 : 0.35; music.gain.value = muted ? 0 : MUSIC * level; } return muted; },
    good: () => { tone(880, .08); tone(1320, .14, { at: .07 }); },
    bad: () => tone(200, .3, { to: 80, type: 'sawtooth' }),
    swish: () => noise(.14, 2600, .5),
    thud: () => { S.duck(.45); tone(160, .18, { to: 50, type: 'sine', vol: .9 }); noise(.05, 900); },
    clang: () => { S.duck(.3); tone(1480, .1, { to: 1290, type: 'square', vol: .22 }); tone(2230, .26, { to: 2140, type: 'triangle', vol: .35 }); noise(.05, 5200, .5); }, // 砍到盾、打空：硬邦邦彈開
    splash: () => noise(.45, 900, .8),
    tick: () => tone(660, .06, { vol: .15 }),
    go: () => tone(990, .3),
    end: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, { at: i * .12, type: 'triangle', vol: .5 })),
  };
  S.warm = warm; root.Sound = S;
})(window);
