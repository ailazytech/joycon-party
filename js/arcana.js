// 法師塔的法術書：體系、法術、遺物、抽牌、每波出什麼怪。只有資料和抽牌規則，施法在 js/mage.js、畫面在 js/3d/mage3d.js
// 一個體系一種動法：火＝舉高再揮出去、冰＝停住、雷＝快甩、風＝畫圈和大橫斬、土＝按著扳機掀或砸、光＝翻手腕、祕法＝刺
(function (root) {
  'use strict';
  const SCHOOLS = {
    arc: { icon: '✨', name: '祕法', move: '刺', color: '#c9b6ff' }, fire: { icon: '🔥', name: '火', move: '舉高再揮出去', color: '#ff8a3c' }, ice: { icon: '❄️', name: '冰', move: '停住不動', color: '#7fd8ff' }, bolt: { icon: '⚡', name: '雷', move: '快甩三下', color: '#a9c8ff' },
    wind: { icon: '🌀', name: '風', move: '畫圈、橫斬', color: '#7dffb8' }, earth: { icon: '🗿', name: '土', move: '按住扳機再動', color: '#e0b070' }, light: { icon: '🌟', name: '光', move: '翻手腕', color: '#ffe88a' },
  };
  // how 完整動作、tag 法術列用的短說法、cd 冷卻秒數、lv 第 1～3 級各有什麼、demo 示範動作
  const SPELLS = {
    bolt: { school: 'arc', icon: '✨', name: '魔彈', how: '指著怪，往前刺', tag: '前刺', cd: 0, demo: 'jab', lv: ['快速補刀', '一次兩發', '一次三發'] },
    meteor: { school: 'fire', icon: '☄️', name: '流星', how: '高舉停住，再往下劈', tag: '舉高→劈', cd: 0, demo: 'chop', lv: ['越用力，丟得越遠', '傷害 +40%，炸得更大', '落地再炸出三顆'] },
    wall: { school: 'fire', icon: '🔥', name: '火牆', how: '高舉停住，再往旁邊橫掃', tag: '舉高→掃', cd: 6, demo: 'sweep', lv: ['擋在路上，一直燒', '燒更久、更寬', '火牆會自己往前推'] },
    ice: { school: 'ice', icon: '❄️', name: '冰封', how: '平舉指著怪，停住別動', tag: '平舉停住', cd: 5.5, demo: 'still', lv: ['冰住一片，再打更痛', '冰更久、更寬', '冰住的怪死掉會炸開'] },
    bliz: { school: 'ice', icon: '🌨️', name: '暴風雪', how: '高舉詠唱到滿，再慢慢放下', tag: '舉滿→慢放', cd: 13, demo: 'lower', lv: ['四周一圈都變慢、受傷', '更大、更久', '待在裡面會被冰住'] },
    zap: { school: 'bolt', icon: '⚡', name: '雷鏈', how: '左右快甩三下', tag: '左右快甩', cd: 6, demo: 'wagx', lv: ['連電 4 隻，幽靈最怕', '多電 2 隻', '再彈回來電一輪'] },
    strike: { school: 'bolt', icon: '🌩️', name: '落雷', how: '上下快甩三下', tag: '上下快甩', cd: 6.5, demo: 'wagy', lv: ['劈前面最壯的那隻，破甲', '傷害 +45%', '連劈三隻'] },
    twister: { school: 'wind', icon: '🌪️', name: '龍捲風', how: '順時針畫一個大圈', tag: '順時針畫圈', cd: 7, demo: 'cw', lv: ['把怪捲在一起、往外推', '更大、更久', '一次兩道'] },
    shock: { school: 'wind', icon: '🌀', name: '震波', how: '逆時針畫一個大圈', tag: '逆時針畫圈', cd: 9, demo: 'ccw', lv: ['推開身邊的怪，震散詛咒', '推更遠、更快好', '被推開的會跌倒、受重傷'] },
    gale: { school: 'wind', icon: '🍃', name: '風刃', how: '用力橫斬一大刀', tag: '大橫斬', cd: 2.6, demo: 'slash', lv: ['切過一整排，越用力越痛', '傷害 +40%', '一次三道'] },
    totem: { school: 'earth', icon: '🗿', name: '圖騰', how: '按住扳機指地面，再放開', tag: '扳機指地', cd: 0, demo: 'plant', lv: ['自動守一條路', '多立一座', '再多一座，打得更快'] },
    spike: { school: 'earth', icon: '⛰️', name: '石刺', how: '按住扳機指地面，再往上掀', tag: '扳機→掀', cd: 4.5, demo: 'heave', lv: ['把怪頂到半空，破甲', '傷害 +40%，更大', '石刺留在路上擋怪'] },
    quake: { school: 'earth', icon: '💥', name: '地裂', how: '按住扳機，往下砸', tag: '扳機→砸', cd: 6.5, demo: 'slam', lv: ['一直線裂過去，破甲', '傷害 +40%，更寬', '裂縫冒岩漿'] },
    ward: { school: 'light', icon: '🛡️', name: '護盾', how: '平舉，手腕往右翻、停一下', tag: '手腕右翻', cd: 14, demo: 'right', lv: ['擋下 2 次傷害', '擋下 3 次', '擋下時把怪震開'] },
    slow: { school: 'light', icon: '⏳', name: '時緩', how: '平舉，手腕往左翻、停一下', tag: '手腕左翻', cd: 16, demo: 'left', lv: ['全場的怪慢下來 4 秒', '多慢 2 秒', '這段時間冷卻快三倍'] },
    mend: { school: 'light', icon: '💚', name: '聖癒', how: '手腕左右來回翻三下', tag: '翻腕三下', cd: 17, demo: 'shake', lv: ['塔回 15 血，解除搗蛋', '塔回 24 血', '再持續回血，也震散詛咒'] },
  };
  const RELICS = {
    quick: { icon: '📜', name: '速詠卷軸', text: '所有詠唱快 22%', max: 2 }, focus: { icon: '🔮', name: '水晶球', text: '所有冷卻短 14%', max: 2 }, well: { icon: '💧', name: '魔力泉', text: '魔力多集 45%', max: 2 }, giant: { icon: '💠', name: '擴大符', text: '法術範圍 +14%', max: 2 },
    swap: { icon: '🎭', name: '變幻面具', text: '跟上一招不同，傷害 +30%', max: 1 }, leech: { icon: '🩸', name: '吸血石', text: '每打倒 8 隻，塔回 4 血', max: 1 }, echo: { icon: '🔔', name: '回音鈴', text: '兩成機會冷卻馬上好', max: 1 }, blast: { icon: '👣', name: '爆步靴', text: '瞬移時，原地炸一圈', max: 1 },
  };
  const SLOTS = 6, WAVES = 8, PICKS = [1, 1, 2, 1, 2, 1, 2, 1]; // 除了魔彈，最多帶幾個法術；第 n 波打完抽幾張（第 0 格是開局選流派）
  const FOCUS = [3, 5]; // 同體系的等級加起來到幾，就共鳴一層、兩層

  // 抽牌。up：目前每個法術和遺物幾級。回傳三張牌的代號：new:法術、up:法術、relic:遺物、heal
  function draw(up, o) {
    const own = Object.keys(SPELLS).filter((k) => up[k]), mine = own.filter((k) => k !== 'bolt'), rnd = Math.random, take = (l) => { let r = rnd() * l.reduce((s, q) => s + q[1], 0); for (const q of l) if ((r -= q[1]) <= 0) return q[0]; return l.length ? l[l.length - 1][0] : null; };
    if (o.start) { const l = []; while (l.length < 3) { const k = take(Object.keys(SPELLS).filter((s) => SPELLS[s].start !== false && s !== 'bolt' && !OPEN.has(s) && !l.some((q) => SPELLS[q].school === SPELLS[s].school)).map((s) => [s, 1])); l.push(k); } return l.map((k) => 'new:' + k); } // 開局：三個不同體系
    const has = (s) => mine.filter((k) => SPELLS[k].school === s).length, fresh = mine.length >= (o.slots || SLOTS) ? [] : Object.keys(SPELLS).filter((k) => !up[k]).map((k) => ['new:' + k, has(SPELLS[k].school) ? 1.7 : 1]); // 同體系比較容易抽到，才湊得出流派
    const better = own.filter((k) => up[k] < 3).map((k) => ['up:' + k, k === 'bolt' ? .7 : 1.5]), relic = Object.keys(RELICS).filter((k) => (up[k] || 0) < RELICS[k].max).map((k) => ['relic:' + k, .45]), sum = (l) => l.reduce((s, q) => s + q[1], 0), l = [];
    const want = [mine.length < 4 ? fresh : [], better, []]; // 法術還少的時候，保證有一張新的；也保證有一張升級
    for (const w of want) { let pool = (w.length ? w : [...fresh.map(([k, v]) => [k, v * .6]), ...better, ...relic, ...(o.hp < 75 ? [['heal', 1.6]] : [])]).filter((q) => !l.includes(q[0])); if (!sum(pool)) pool = [['heal', 1]]; l.push(take(pool)); }
    if (o.hp < 45 && !l.includes('heal')) l[2] = 'heal'; for (let i = 2; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l;
  }
  const OPEN = new Set(['ward', 'slow', 'mend', 'bliz', 'shock']); // 純防守的不當開局，不然第一波打不動
  // 牌面：圖示、名字、說明、怎麼放
  function card(id, up = {}) {
    const [t, k] = id.split(':'); if (t === 'solo') return { t, icon: '🧙', name: '自己玩', text: '法術都是你的，鏡頭跟著手轉', kind: '人數', color: '#c9b6ff' }; if (t === 'duo') return { t, icon: '🧙‍♂️', name: '兩人一起', text: '一人一支，鏡頭用搶的', kind: '人數', color: '#ffb0e0' }; if (t === 'heal') return { t, icon: '🏰', name: '修塔', text: '塔回 35 血', kind: '補給', color: '#9dffb0' }; if (t === 'relic') return { t, k, ...RELICS[k], kind: '遺物', color: '#ffb0e0' };
    const s = SPELLS[k], c = SCHOOLS[s.school], n = t === 'new' ? 1 : (up[k] || 1) + 1; return { t, k, icon: s.icon, name: s.name, text: s.lv[n - 1], how: s.how, demo: t === 'new' ? s.demo : null, kind: t === 'new' ? `${c.name}系・新法術` : `${c.name}系・升到 ${n} 級`, color: c.color, gold: n === 3 };
  }
  // 每波出怪：[第幾秒, 種類, 一群幾隻, 哪條路]。第一波固定（教學），之後每局不同
  const COST = { zombie: 1, wolf: 1.1, ghost: 1.35, caster: 1.9, guard: 2.2 }, BUDGET = [0, 0, 9, 11, 9, 15, 18, 21, 17], FROM = { zombie: 1, wolf: 2, ghost: 3, caster: 3, guard: 4 };
  function plan(w, more = 1) {
    if (w === 1) return [[0, 'zombie', 1, 0], [4, 'zombie', 2, 0], [9, 'zombie', 2, 1], [14, 'zombie', 2, 3]]; const l = [], kinds = Object.keys(COST).filter((k) => FROM[k] <= w); let b = BUDGET[w] * more, t = 0, casters = 0, last = '';
    if (w === 4) { l.push([0, 'ogre', 1, 0]); t = 5; } if (w === WAVES) { l.push([0, 'boss', 1, 0]); t = 6; } const debut = kinds.filter((k) => FROM[k] === w); // 新怪一定會出場
    while (b > .8) { let k = debut.shift() || kinds[Math.floor(Math.random() * kinds.length)]; if (k === last || k === 'caster' && casters > 1) k = 'zombie'; const n = Math.max(1, Math.min(k === 'caster' ? 1 : k === 'guard' ? 2 : 4, Math.round(b / COST[k]), 1 + Math.floor(Math.random() * (1.6 + w * .32)))); if (k === 'caster') casters++; l.push([t, k, n]); b -= n * COST[k]; last = k; t += 3.1 + n * .55; }
    return l;
  }
  // 示範動作：[第幾秒, 左右幾度, 上下幾度, 手腕翻幾度]，最後一格是一輪多長；trig＝按著扳機的時段
  const DEMO = {
    jab: { k: [[0, 0, 4], [1.2, 0, 4]], push: [.35, .6] }, chop: { k: [[0, 0, 5], [.45, 0, 56], [1.15, 0, 56], [1.38, 0, -32], [1.9, 0, 5]] }, sweep: { k: [[0, 0, 5], [.45, -20, 52], [1.15, -20, 52], [1.42, 58, 30], [2, 0, 5]] }, still: { k: [[0, -14, -18], [.4, 0, 2], [1.7, 0, 2]] }, lower: { k: [[0, 0, 5], [.45, 0, 56], [1.6, 0, 56], [2.8, 0, 0], [3.2, 0, 5]] },
    wagx: { k: [[0, 0, 4], [.12, -24, 4], [.3, 24, 4], [.48, -24, 4], [.66, 24, 4], [.8, 0, 4], [1.5, 0, 4]] }, wagy: { k: [[0, 0, 4], [.12, 0, 26], [.3, 0, -20], [.48, 0, 26], [.66, 0, -20], [.8, 0, 4], [1.5, 0, 4]] }, cw: { turn: 1, T: 1.6 }, ccw: { turn: -1, T: 1.6 }, slash: { k: [[0, 0, 4], [.5, -52, 8], [.75, -52, 8], [.98, 54, 2], [1.6, 0, 4]] },
    plant: { k: [[0, 0, 4], [.4, 0, -22], [1.1, 0, -22], [1.7, 0, 4]], trig: [.4, 1.1] }, heave: { k: [[0, 0, 4], [.35, 0, -26], [.85, 0, -26], [1.05, 0, 44], [1.7, 0, 4]], trig: [.35, 1.1] }, slam: { k: [[0, 0, 4], [.4, 0, 40], [.8, 0, 40], [.98, 0, -34], [1.7, 0, 4]], trig: [.35, 1.1] }, right: { k: [[0, 0, 4, 0], [.35, 0, 4, 80], [1.1, 0, 4, 80], [1.6, 0, 4, 0]] }, left: { k: [[0, 0, 4, 0], [.35, 0, 4, -80], [1.1, 0, 4, -80], [1.6, 0, 4, 0]] }, shake: { k: [[0, 0, 4, 0], [.18, 0, 4, 65], [.42, 0, 4, -65], [.66, 0, 4, 65], [.86, 0, 4, 0], [1.6, 0, 4, 0]] },
  };
  function demo(id, t) {
    const D = DEMO[id]; if (D.turn) { const u = (t % D.T) / D.T, a = Math.min(1, u / .72) * 6.283 * D.turn; return { az: Math.sin(a) * 26, el: 2 + Math.cos(a) * 26, roll: 0, push: 0, trig: false }; }
    const k = D.k, T = k[k.length - 1][0], q = t % T, i = Math.max(1, k.findIndex((p) => p[0] >= q)), a = k[i - 1], b = k[i], u = (q - a[0]) / Math.max(.01, b[0] - a[0]), e = u * u * (3 - 2 * u), v = (n) => (a[n] || 0) + ((b[n] || 0) - (a[n] || 0)) * e;
    return { az: v(1), el: v(2), roll: v(3), push: D.push && q > D.push[0] && q < D.push[1] ? Math.sin((q - D.push[0]) / (D.push[1] - D.push[0]) * Math.PI) : 0, trig: !!D.trig && q > D.trig[0] && q < D.trig[1] };
  }
  root.Arcana = { SCHOOLS, SPELLS, RELICS, SLOTS, WAVES, PICKS, FOCUS, OPEN, draw, card, plan, demo };
})(window);
