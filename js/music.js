// 配樂：文字樂譜即時合成，不需要音檔。熱度（連擊、頭目、倒數）越高，樂器越多、鼓越密
// 旋律：音名:長度（十六分音符），每小節合計 16，-:4 是休止。伴奏與鼓：每小節 16 格
//   伴奏 R 根音、T 三音、F 五音、O 高八度根音、C 整個和弦、0～3 琶音、- 延長、. 休息；鼓 X 重、x 中、o 輕
(function (root) {
  'use strict';
  const S = root.Sound, PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pc = (n) => PC[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0), hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function chord(name) { const [, r, q] = /^([A-G][#b]?)(maj7|m7|dim|sus4|m|7)?$/.exec(name), iv = { m: [0, 3, 7], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], 7: [0, 4, 7, 10], dim: [0, 3, 6], sus4: [0, 5, 7] }[q] || [0, 4, 7]; return iv.map((i) => pc(r) + i); }
  function parse(s) {
    const bars = s.mel.map((b) => { const o = []; let at = 0; for (const x of b.split(' ')) { const [n, l] = x.split(':'); if (n !== '-') o[at] = [12 * (+n.at(-1) + 1) + pc(n), +l]; at += +l; } if (at !== 16) throw new Error('小節長度不對：' + b); return o; });
    for (const p of [s.bass, s.arp, s.kick, s.snare, s.hat]) if (p.length !== 16) throw new Error('節奏長度不對：' + p);
    return { ...s, bars, ch: s.chords.map(chord) };
  }
  // 八小節一輪：前四小節陳述、後四小節變化
  const SONGS = {
    // 大廳：夜市散步，五聲音階
    night: { bpm: 96, swing: .16, lead: 'flute', chords: ['F', 'Dm', 'Bb', 'C', 'F', 'Am', 'Bb', 'C'], mel: ['A4:4 C5:2 D5:2 C5:4 A4:4', 'F4:4 A4:2 C5:2 D5:6 -:2', 'D5:4 C5:2 A4:2 G4:4 F4:4', 'G4:6 A4:2 G4:4 -:4', 'A4:4 C5:2 D5:2 F5:4 D5:4', 'C5:4 A4:2 G4:2 A4:6 -:2', 'D5:2 C5:2 A4:4 G4:2 F4:2 G4:4', 'F4:10 -:6'], bass: 'R-----F-R---O-F-', arp: '..1...2...1...3.', kick: 'x.......x..o....', snare: '....o.......o...', hat: 'o.o.o.o.o.o.o.oo' },
    // 祭典：切水果、打地鼠、投籃
    fest: { bpm: 128, swing: .1, lead: 'pluck', chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'Am', 'D'], mel: ['D5:2 E5:2 G5:4 E5:2 D5:2 B4:4', 'E5:2 D5:2 B4:4 A4:2 B4:2 G4:4', 'A4:2 B4:2 D5:4 E5:4 D5:4', 'B4:2 A4:2 G4:4 A4:8', 'D5:2 E5:2 G5:4 A5:2 G5:2 E5:4', 'G5:2 E5:2 D5:4 B4:2 D5:2 E5:4', 'A4:2 B4:2 D5:2 E5:2 D5:2 B4:2 A4:4', 'G4:4 A4:4 B4:2 A4:2 G4:4'], bass: 'R-F-O-F-R-F-O-F-', arp: '0.1.2.1.3.2.1.2.', kick: 'X...x...X...x.x.', snare: '....x.......x..o', hat: 'o.oxo.oxo.oxo.ox' },
    // 夜路：賽車、單車
    road: { bpm: 124, lead: 'saw', chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'Dm', 'E7'], mel: ['E5:6 D5:2 C5:4 A4:4', 'C5:6 D5:2 C5:4 A4:4', 'G4:4 C5:4 E5:6 D5:2', 'D5:8 B4:4 G4:4', 'E5:6 G5:2 E5:4 C5:4', 'A5:6 G5:2 F5:4 C5:4', 'D5:4 F5:4 A5:4 F5:4', 'E5:8 G#4:4 B4:4'], bass: 'R.R.R.O.R.R.R.O.', arp: '0123012301230123', kick: 'X...X...X...X...', snare: '....X.......X...', hat: '..x...x...x...x.' },
    // 靜夜：夜釣、保齡球
    calm: { bpm: 76, lead: 'bell', chords: ['Dm7', 'Bbmaj7', 'Fmaj7', 'C', 'Gm7', 'Dm7', 'Bbmaj7', 'Asus4'], mel: ['A4:8 D5:4 E5:4', 'F5:8 D5:8', 'C5:6 A4:2 G4:8', 'E5:8 D5:4 C5:4', 'D5:8 Bb4:4 G4:4', 'A4:12 -:4', 'D5:4 F5:4 A5:8', 'G5:4 E5:4 D5:8'], bass: 'R-------F-------', arp: '0...2...1...3...', kick: 'o...............', snare: '................', hat: '........o.......' },
    // 戰鬥：跑酷、百鬼塔、驅魔、拳擊
    fight: { bpm: 140, lead: 'saw', chords: ['Dm', 'Bb', 'C', 'Dm', 'Gm', 'Bb', 'C', 'A7'], mel: ['D5:4 F5:2 G5:2 A5:4 G5:2 F5:2', 'D5:4 Bb4:2 D5:2 F5:4 D5:4', 'E5:2 F5:2 G5:4 E5:4 C5:4', 'D5:8 A4:4 -:4', 'G5:4 A5:2 Bb5:2 A5:4 G5:4', 'F5:4 D5:2 F5:2 Bb5:4 A5:4', 'G5:2 A5:2 G5:2 E5:2 C5:4 E5:4', 'C#5:4 E5:4 A5:8'], bass: 'R.RRO.R.R.RRO.F.', arp: '0.1.2.1.3.2.1.2.', kick: 'X..xX...X..xX...', snare: '....X.......X..x', hat: 'x.o.x.o.x.o.x.o.' },
    // 對決：拔刀斬、弓箭（日本都節音階）
    duel: { bpm: 84, lead: 'koto', chords: ['Dm', 'Dm', 'Gm', 'A7', 'Dm', 'Bb', 'Gm', 'Dm'], mel: ['D5:6 Eb5:2 D5:8', 'A4:6 Bb4:2 A4:4 G4:4', 'G4:4 Bb4:4 D5:6 Eb5:2', 'D5:4 C#5:4 A4:8', 'A5:6 G5:2 Eb5:4 D5:4', 'D5:4 Bb4:4 A4:8', 'G4:4 A4:2 Bb4:2 D5:4 Bb4:4', 'A4:4 D5:12'], bass: 'R-------....F---', arp: '....1.......2...', kick: 'X.....x.........', snare: '............o...', hat: '................' },
    // 球場：網球、擺姿勢
    sport: { bpm: 116, swing: .08, lead: 'flute', chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'], mel: ['E5:4 G5:4 C5:2 D5:2 E5:4', 'D5:6 B4:2 G4:8', 'C5:4 E5:4 A4:2 B4:2 C5:4', 'A4:6 C5:2 F5:8', 'G5:4 E5:4 C5:2 D5:2 E5:4', 'D5:4 G5:4 B4:8', 'A4:2 C5:2 F5:4 E5:4 C5:4', 'D5:4 E5:2 D5:2 B4:4 G4:4'], bass: 'R--R..F.R--R..O.', arp: '0.2.1.2.0.2.1.2.', kick: 'X.....x.X.......', snare: '....x.......x...', hat: 'o.x.o.x.o.x.o.x.' },
    // 光劍：跟遊戲自己的鼓點對拍，這裡只出和弦與旋律
    neon: { bpm: 122, lead: 'saw', chords: ['Am', 'Am7', 'Am', 'Am7', 'C', 'C', 'G', 'G'], mel: ['A4:4 C5:4 E5:6 D5:2', 'C5:4 A4:4 G4:8', 'A4:4 C5:4 E5:4 G5:4', 'A5:12 G5:4', 'G5:6 E5:2 C5:4 E5:4', 'G5:4 E5:4 C5:8', 'D5:4 B4:4 G4:4 B4:4', 'D5:8 B4:8'], bass: '................', arp: '0.2.1.2.3.2.1.2.', kick: '................', snare: '................', hat: '................' },
  };
  const OF = { lobby: 'night', slice: 'fest', mole: 'fest', hoops: 'fest', ride: 'road', bike: 'road', fish: 'calm', bowl: 'calm', run: 'fight', tower: 'fight', shoot: 'fight', box: 'fight', samurai: 'duel', bow: 'duel', mage: 'duel', tennis: 'sport', pose: 'sport', saber: 'neon', board: 'road', mtb: 'road', moto: 'road', kayak: 'calm', surf: 'sport', wing: 'duel', dive: 'calm' }; // 太鼓有自己的曲子、樂器房要自己彈，都不配樂
  const KEY = { mole: 3, hoops: -2, bike: 3, bowl: 2, tower: -2, shoot: 1, box: 3, bow: 2, mage: -3, pose: 2, board: 2, mtb: -2, moto: 5, kayak: 4, surf: 3, wing: 5, dive: -3 }; // 同一首換調
  const parsed = {}, song = (n) => parsed[n] ||= parse(SONGS[n]);

  function voice(kind, m, vel, at, dur, to) {
    const { ctx } = S.graph(), f = hz(m), one = (type, fr, v, d, cut, atk = .006, q = .7) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = fr; g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(v, at + atk); g.gain.setTargetAtTime(.0001, at + Math.max(atk, d * .35), d * .28); if (cut) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; l.Q.value = q; o.connect(l); l.connect(g); } else o.connect(g); g.connect(to); o.start(at); o.stop(at + d * 1.5 + .05); };
    if (kind === 'flute') { one('triangle', f, vel * .2, dur, 0, .04); one('sine', f * 2, vel * .04, dur * .8, 0, .05); }
    else if (kind === 'saw') { one('sawtooth', f, vel * .085, dur, 2600, .012); one('sawtooth', f * 1.006, vel * .07, dur, 2200, .012); }
    else if (kind === 'bell') { one('sine', f, vel * .2, dur * 1.6); one('sine', f * 2.76, vel * .045, dur * .5); }
    else if (kind === 'koto') { one('triangle', f, vel * .24, Math.min(dur, .7), 0, .003); one('sawtooth', f, vel * .07, .22, 3400, .003); }
    else if (kind === 'pluck') { one('square', f, vel * .085, Math.min(dur, .24), 2300, .004); one('triangle', f, vel * .1, Math.min(dur, .3), 0, .004); }
    else if (kind === 'bass') { one('triangle', f, vel * .32, dur * .8, 0, .006); one('sawtooth', f, vel * .07, dur * .6, 420, .006, 3); }
    else one('sawtooth', f, vel * .045, dur, 850, .12); // pad
  }
  function drum(k, v, at, to) {
    const { ctx, white } = S.graph(), g = ctx.createGain(); g.connect(to);
    if (k === 'kick') { const o = ctx.createOscillator(); o.frequency.setValueAtTime(145, at); o.frequency.exponentialRampToValueAtTime(44, at + .13); g.gain.setValueAtTime(v * .55, at); g.gain.exponentialRampToValueAtTime(.001, at + .24); o.connect(g); o.start(at); o.stop(at + .26); return; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), d = k === 'snare' ? .15 : .045; s.buffer = white(); f.type = 'highpass'; f.frequency.value = k === 'snare' ? 1600 : 7500; g.gain.setValueAtTime(v * (k === 'snare' ? .26 : .11), at); g.gain.exponentialRampToValueAtTime(.001, at + d); s.connect(f); f.connect(g); s.start(at, Math.random(), d + .02);
  }
  // 排一格十六分音符。heat 0～1：0.25 以上加琶音、0.5 加大鼓反拍與踩鈸、0.75 旋律疊高八度
  function step(s, n, at, heat, to, key = 0) {
    const i = n % 16, bar = (n >> 4) % s.bars.length, q = 60 / s.bpm / 4, c = s.ch[bar], t = at + (i % 2 ? (s.swing || 0) * q : 0), sym = s.bass[i];
    const len = (p) => { let k = 1; while (p[i + k] === '-') k++; return k * q; }, note = (x) => (x === 'T' ? c[1] : x === 'F' ? c[2] : x === 'O' ? c[0] + 12 : c[0]);
    if (i === 0) for (const x of c) voice('pad', 48 + key + x, .8, t, q * 15, to);
    if (sym !== '.' && sym !== '-') voice('bass', 36 + key + note(sym), .8, t, len(s.bass), to); else if (heat > .5 && s.bass !== SILENT && i % 4 === 2) voice('bass', 36 + key + c[0], .45, t, q, to);
    const a = s.arp[i]; if (a !== '.' && a !== '-' && heat > .25) voice('pluck', 60 + key + c[a % c.length] + (a >= c.length ? 12 : 0), .3 + heat * .25, t, q * 1.5, to);
    const m = s.bars[bar][i]; if (m) { voice(s.lead, m[0] + key, .75, t, m[1] * q, to); if (heat > .75) voice('bell', m[0] + 12 + key, .3, t, m[1] * q, to); }
    for (const k of ['kick', 'snare', 'hat']) { const x = s[k][i]; if (x !== '.' && (k !== 'hat' || heat > .12)) drum(k, x === 'X' ? 1 : x === 'x' ? .7 : .4, t, to); } if (heat > .5 && s.hat !== SILENT && i % 2) drum('hat', .35, t, to);
  }
  const SILENT = '................';

  let cur = null, heat = 0;
  const M = {
    SONGS, OF, song, step, get now() { return cur && cur.id; }, get heat() { return heat; },
    // 換到某個場合的曲子；同一首就繼續放
    play(id) {
      if (cur && cur.id === id) return; M.stop(); const name = OF[id], G = S.graph(); if (!name || !G) return; const g = G.ctx.createGain(), t = G.ctx.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .8); g.connect(G.music);
      cur = { id, s: song(name), g, n: 0, next: t + .05, key: KEY[id] || 0, led: name === 'neon' };
    },
    stop(sec = .6) { if (!cur) return; const { g } = cur, { ctx } = S.graph(), t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, sec / 3); setTimeout(() => g.disconnect(), sec * 1000 + 1500); cur = null; },
    // 遊戲自己帶拍子的（光劍）：每個十六分音符呼叫一次
    beat(n) { if (cur && cur.led) step(cur.s, n, S.graph().ctx.currentTime, heat, cur.g, cur.key); },
    // 每格呼叫。to 是現在的熱度，慢慢靠過去，才不會忽大忽小
    tick(dt, to = 0) {
      heat += (clamp(to, 0, 1) - heat) * Math.min(1, dt * (to > heat ? 1.6 : .5)); if (!cur || cur.led) return; const { ctx } = S.graph(), t = ctx.currentTime, q = 60 / cur.s.bpm / 4; if (cur.next < t - .1) cur.next = t + .03; // 分頁切走回來，不補播落後的
      while (cur.next < t + .14) { step(cur.s, cur.n++, cur.next, heat, cur.g, cur.key); cur.next += q; }
    },
  };
  root.Music = M;
})(typeof window !== 'undefined' ? window : globalThis);
