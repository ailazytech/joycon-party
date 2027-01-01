// 練功系統：等級、金幣、裝備、造型、獎盃、每日任務。純資料，不碰畫面。
(function (root) {
  'use strict';
  const RARITY = [{ n: '普通', c: '#c9c4da', m: 1 }, { n: '精良', c: '#5cffb0', m: 1.3 }, { n: '稀有', c: '#5cb8ff', m: 1.7 }, { n: '史詩', c: '#c78bff', m: 2.2 }, { n: '傳說', c: '#ffb52e', m: 2.9 }];
  const SLOTS = {
    weapon: { n: '武器', stat: '攻擊', base: 6, items: [['🍢', '烤香腸劍'], ['🍡', '糖葫蘆長槍'], ['🥤', '珍奶重錘'], ['🥢', '竹筷雙刀'], ['🍗', '雞腿狼牙棒']] },
    armor: { n: '防具', stat: '體力', base: 30, items: [['🥋', '鐵板燒圍裙'], ['🧥', '雨衣披風'], ['🪑', '塑膠椅盾'], ['🥘', '火鍋蓋鎧'], ['⛑️', '工地安全帽']] },
    charm: { n: '護符', stat: '暴擊', base: 4, items: [['🧿', '平安符'], ['🔮', '彈珠台寶珠'], ['📜', '上上籤'], ['💰', '招財銅錢'], ['🏮', '廟口燈籠']] },
  };
  const EXTRA = { coin: '金幣 +%', xp: '經驗 +%', luck: '寶運 +%', steal: '吸血 +%' };
  const SKINS = [ // main 衣服／車身、sub 配件、hat 頭飾；trophy：拿到獎盃才能買
    { id: 'basic', n: '外送員', price: 0, main: '#ff4f6d', sub: '#3cc8b4' }, { id: 'boba', n: '珍奶控', price: 150, main: '#b9855a', sub: '#f6e3c8', hat: '🥤' },
    { id: 'cap', n: '街頭少年', price: 300, main: '#3c7bff', sub: '#ffe45c', hat: '🧢' }, { id: 'gent', n: '紳士', price: 600, main: '#2b2b3a', sub: '#e8e4ff', hat: '🎩' },
    { id: 'flower', n: '花襯衫', price: 900, main: '#ff7ab8', sub: '#7dffb0', hat: '🌺' }, { id: 'frog', n: '青蛙雨衣', price: 1400, main: '#4ec04a', sub: '#d8ff7a', hat: '🐸' },
    { id: 'king', n: '夜市之王', price: 3000, main: '#ffb52e', sub: '#a01f3c', hat: '👑' }, { id: 'oni', n: '鬼王', price: 2000, main: '#7a1024', sub: '#1a1020', hat: '👹', trophy: 'floor10' },
  ];
  const TRAILS = [{ id: 'blue', n: '冰藍', price: 0, c: '#7df9ff' }, { id: 'fire', n: '烈焰', price: 250, c: '#ff7a3c' }, { id: 'sakura', n: '櫻花', price: 500, c: '#ff9dd2' }, { id: 'jade', n: '翡翠', price: 800, c: '#5cffa0' }, { id: 'gold', n: '黃金', price: 2500, c: '#ffd23c', trophy: 'star20' }];
  const TROPHIES = [
    { id: 'first', i: '🎫', n: '第一次逛夜市', d: '玩完 1 場', v: (s) => [s.stats.plays, 1], c: 50 }, { id: 'play50', i: '🏅', n: '夜市常客', d: '玩完 50 場', v: (s) => [s.stats.plays, 50], c: 500 },
    { id: 'all', i: '🗺️', n: '逛好逛滿', d: '每個攤位都玩過', v: (s, n) => [Object.keys(s.stats.games).length, n], c: 400 }, { id: 'star3', i: '⭐', n: '三星好手', d: '拿到第 1 次三星', v: (s) => [s.stats.star3, 1], c: 100 },
    { id: 'star20', i: '🌟', n: '滿天星斗', d: '拿到 20 次三星', v: (s) => [s.stats.star3, 20], c: 800 }, { id: 'lv5', i: '🥉', n: '小有名氣', d: '升到 5 級', v: (s) => [level(s.xp).lv, 5], c: 200 },
    { id: 'lv15', i: '🥈', n: '夜市高手', d: '升到 15 級', v: (s) => [level(s.xp).lv, 15], c: 600 }, { id: 'lv30', i: '🥇', n: '夜市傳奇', d: '升到 30 級', v: (s) => [level(s.xp).lv, 30], c: 2000 },
    { id: 'floor5', i: '👺', n: '初登百鬼塔', d: '打過第 5 層', v: (s) => [s.floor, 5], c: 200 }, { id: 'floor10', i: '👹', n: '斬鬼人', d: '打過第 10 層', v: (s) => [s.floor, 10], c: 500 }, { id: 'floor30', i: '🐲', n: '屠龍者', d: '打過第 30 層', v: (s) => [s.floor, 30], c: 2500 },
    { id: 'kill100', i: '⚔️', n: '百鬼斬', d: '打倒 100 隻怪', v: (s) => [s.stats.kills, 100], c: 400 }, { id: 'step1k', i: '👟', n: '熱身完畢', d: '原地跑 1,000 步', v: (s) => [s.stats.steps, 1000], c: 300 }, { id: 'step10k', i: '🏃', n: '萬步夜市', d: '原地跑 10,000 步', v: (s) => [s.stats.steps, 10000], c: 1500 },
    { id: 'epic', i: '💜', n: '史詩入手', d: '拿到史詩以上裝備', v: (s) => [+(s.stats.bestRarity >= 3), 1], c: 300 }, { id: 'legend', i: '💛', n: '傳說入手', d: '拿到傳說裝備', v: (s) => [+(s.stats.bestRarity >= 4), 1], c: 1000 },
    { id: 'skin5', i: '👗', n: '夜市衣櫥', d: '擁有 5 套造型', v: (s) => [s.skins.length, 5], c: 400 }, { id: 'plus10', i: '🔨', n: '鐵匠', d: '把裝備強化到 +10', v: (s) => [Math.max(0, ...s.gear.map((g) => g.plus)), 10], c: 800 },
  ];
  const QUESTS = [
    { id: 'plays', n: '玩完 3 場', k: 'plays', need: 3 }, { id: 'kinds', n: '玩 3 種不同攤位', k: 'kinds', need: 3 }, { id: 'steps', n: '原地跑 200 步', k: 'steps', need: 200 },
    { id: 'kills', n: '打倒 10 隻怪', k: 'kills', need: 10 }, { id: 'stars', n: '累積 5 顆星', k: 'stars', need: 5 }, { id: 'floors', n: '在百鬼塔打過 3 層', k: 'floors', need: 3 }];

  const fresh = () => ({ v: 1, xp: 0, coins: 0, gear: [], equip: {}, nextId: 1, skins: ['basic'], skin: 'basic', trails: ['blue'], trail: 'blue', trophies: {}, floor: 0, dry: 0, quest: null, stats: { plays: 0, star3: 0, kills: 0, steps: 0, bestRarity: -1, games: {} } });
  function load(text) { // 壞掉的存檔回到新檔，缺欄位就補預設
    try { const o = JSON.parse(text); if (!o || o.v !== 1) return fresh(); const f = fresh(); return { ...f, ...o, stats: { ...f.stats, ...o.stats } }; } catch { return fresh(); }
  }
  function level(xp) { let lv = 1, need = 60; while (xp >= need) { xp -= need; lv++; need = Math.round(60 + 28 * (lv - 1) + 2.2 * (lv - 1) ** 2); } return { lv, into: xp, need }; }
  const gearVal = (g) => g.val * (1 + g.plus * 0.08);
  const get = (s, slot) => s.gear.find((g) => g.id === s.equip[slot]);
  function stats(s) {
    const lv = level(s.xp).lv, r = { lv, atk: 10 + 2 * (lv - 1), hp: 100 + 10 * (lv - 1), crit: 5, coin: 0, xp: 0, luck: 0, steal: 0 };
    for (const slot in SLOTS) { const g = get(s, slot); if (!g) continue; r[{ weapon: 'atk', armor: 'hp', charm: 'crit' }[slot]] += gearVal(g); if (g.extra) r[g.extra] += g.ev; }
    r.crit = Math.min(60, r.crit); r.atk = Math.round(r.atk); r.hp = Math.round(r.hp); r.crit = Math.round(r.crit);
    r.power = Math.round(r.atk * 5 * (1 + r.crit / 100) + r.hp * 0.8); return r;
  }
  const PITY = 30; // 保底：最多連續 29 件低於史詩，第 30 件至少史詩。s.dry＝已經連續幾件沒出
  function roll(s, ilvl, min = 0, rng = Math.random) {
    const luck = 1 + stats(s).luck / 100, u = rng() / luck; let r = u < .012 ? 4 : u < .06 ? 3 : u < .2 ? 2 : u < .5 ? 1 : 0; r = Math.max(min, r); if (s.dry >= PITY - 1) r = Math.max(3, r); s.dry = r >= 3 ? 0 : s.dry + 1;
    const slot = Object.keys(SLOTS)[Math.floor(rng() * 3)], S = SLOTS[slot], [icon, name] = S.items[Math.floor(rng() * S.items.length)];
    const grow = slot === 'charm' ? 1 + ilvl * 0.03 : 1 + ilvl * 0.16, g = { id: s.nextId++, slot, icon, name, r, ilvl, plus: 0, val: Math.round(S.base * grow * RARITY[r].m * (0.9 + rng() * 0.2) * 10) / 10 };
    if (r >= 1) { g.extra = Object.keys(EXTRA)[Math.floor(rng() * 4)]; g.ev = Math.round((g.extra === 'steal' ? 1.5 : 5) * r * (0.8 + rng() * 0.4)); }
    s.gear.push(g); s.stats.bestRarity = Math.max(s.stats.bestRarity, r); return g;
  }
  const price = (g) => Math.round((8 + g.ilvl * 2) * RARITY[g.r].m * (1 + g.plus * .5));
  const upCost = (g) => Math.round((20 + g.ilvl * 5) * RARITY[g.r].m * (1 + g.plus * 0.6));
  const better = (s, g) => { const e = get(s, g.slot); return !e || gearVal(g) > gearVal(e); };
  function equipBest(s) { for (const slot in SLOTS) { const b = s.gear.filter((g) => g.slot === slot).sort((a, b) => gearVal(b) - gearVal(a))[0]; if (b) s.equip[slot] = b.id; } }
  function sell(s, ids) { let n = 0; s.gear = s.gear.filter((g) => { if (!ids.includes(g.id) || s.equip[g.slot] === g.id) return true; n += price(g); return false; }); s.coins += n; return n; }
  const weaker = (s) => s.gear.filter((g) => s.equip[g.slot] !== g.id && !better(s, g)).map((g) => g.id);
  function upgrade(s, id) { const g = s.gear.find((x) => x.id === id); if (!g || g.plus >= 10 || s.coins < upCost(g)) return false; s.coins -= upCost(g); g.plus++; return true; }
  function buy(s, kind, id) { // 已擁有就直接換上
    const list = kind === 'skin' ? SKINS : TRAILS, own = kind === 'skin' ? s.skins : s.trails, it = list.find((x) => x.id === id); if (!it) return false;
    if (!own.includes(id)) { if (s.coins < it.price || it.trophy && !s.trophies[it.trophy]) return false; s.coins -= it.price; own.push(id); } s[kind] = id; return true;
  }
  const bagCost = (s) => 150 + 30 * level(s.xp).lv; // 福袋：只能用遊戲裡賺的金幣買
  function buyBag(s, rng = Math.random) { const c = bagCost(s); if (s.coins < c) return null; s.coins -= c; return roll(s, Math.max(level(s.xp).lv, Math.round(s.floor * .8)), 1, rng); }
  const look = (s) => ({ ...(SKINS.find((x) => x.id === s.skin) || SKINS[0]), trail: (TRAILS.find((x) => x.id === s.trail) || TRAILS[0]).c });

  function quests(s, day) {
    if (!s.quest || s.quest.day !== day) { let h = [...day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); const pool = [...QUESTS], list = []; while (list.length < 3) { h = (h * 1103515245 + 12345) >>> 0; list.push(pool.splice((h >>> 8) % pool.length, 1)[0].id); } s.quest = { day, list, done: [], n: { plays: 0, steps: 0, kills: 0, stars: 0, floors: 0 }, kinds: [] }; }
    const q = s.quest; return q.list.map((id) => { const d = QUESTS.find((x) => x.id === id), have = d.k === 'kinds' ? q.kinds.length : q.n[d.k]; return { ...d, have: Math.min(have, d.need), done: q.done.includes(id) }; });
  }
  const STARS = [.45, 1, 1.5]; // 一、二、三顆星各要 par 的幾倍
  const starsOf = (score, par) => STARS.filter((k) => score >= par * k).length;
  const nextStar = (score, par) => { const n = starsOf(score, par); return n < 3 ? { n: n + 1, at: par * STARS[n] } : null; };
  // 結算的「就差一點」：只講真的差距，離目標 15% 以內才提，挑最接近的一個。old＝這場之前的最高分；run.foe＝倒下時那隻妖怪 { f 第幾層, k 剩幾成血 }
  function nearMiss(run, old) {
    if (run.score > old) return ''; // 破紀錄就只慶祝
    if (run.foe && run.foe.k <= .25) return `第 ${run.foe.f} 層的妖怪只剩 ${Math.ceil(run.foe.k * 100)}% 血`;
    const star = run.floors === undefined && nextStar(run.score, run.par), goals = [{ at: old, say: (d) => `離最高紀錄只差 ${d} 分` }]; if (star) goals.push({ at: star.at, say: (d) => `再 ${d} 分就 ${star.n} 顆星` }); // 百鬼塔的星等看層數，不看分數
    const best = goals.map((g) => ({ ...g, d: Math.ceil(g.at - run.score) })).filter((g) => g.d > 0 && g.d <= g.at * .15).sort((a, b) => a.d - b.d)[0]; return best ? best.say(best.d) : '';
  }

  // 下塔獎勵：這一趟打過 n 位頭目，平安下塔（自己選的，或時間到）多拿的。k 金幣經驗多幾成、mins 每個寶箱最低的稀有度
  const BANK = [{ k: 0, mins: [] }, { k: 1, mins: [2] }, { k: 1.25, mins: [2, 2] }, { k: 1.5, mins: [3, 2, 2] }], bank = (n) => BANK[Math.min(n, BANK.length - 1)];

  // 一場結束：run = { id, score, par, steps, kills, floors, top, chests:[{ilvl,min}], bosses, end }；end：bank 自己下塔、time 時間到、dead 倒下、quit 中途離開
  function reward(s, run, day, total, rng = Math.random) {
    const st = stats(s), before = st.lv, tower = run.floors !== undefined, stars = tower ? Math.min(3, run.floors ? 1 + Math.floor(run.floors / 3) : 0) : starsOf(run.score, run.par), rate = Math.min(2.2, run.score / (run.par || 1)), prize = bank(run.bosses || 0), safe = run.end === 'bank' || run.end === 'time', extra = safe ? prize : BANK[0];
    let xp = tower ? 10 + run.floors * (14 + run.top * 1.6) : 6 + 38 * rate, coins = tower ? run.floors * (9 + run.top * 1.2) : 34 * rate;
    xp = Math.round(xp * (1 + st.xp / 100) * (1 + extra.k)); coins = Math.round(coins * (1 + st.coin / 100) * (1 + extra.k)); s.xp += xp; s.coins += coins;
    if (tower) s.floor = Math.max(s.floor, run.top);
    const ilvl = Math.max(st.lv, Math.round(s.floor * .8)), chests = tower ? [...run.chests, ...extra.mins.map((min) => ({ ilvl: run.top, min }))] : stars >= 3 ? [{ ilvl, min: 1 }] : rng() < stars * .3 ? [{ ilvl, min: 0 }] : [];
    const loot = chests.map((c) => roll(s, c.ilvl, c.min, rng));
    s.stats.plays++; s.stats.kills += run.kills || 0; s.stats.steps += run.steps || 0; s.stats.games[run.id] = (s.stats.games[run.id] || 0) + 1; if (stars === 3) s.stats.star3++;
    quests(s, day); const q = s.quest; q.n.plays++; q.n.steps += run.steps || 0; q.n.kills += run.kills || 0; q.n.stars += stars; q.n.floors += run.floors || 0; if (!q.kinds.includes(run.id)) q.kinds.push(run.id);
    const news = [];
    for (const d of quests(s, day)) if (!d.done && d.have >= d.need) { q.done.push(d.id); s.coins += 80; const g = roll(s, ilvl, 1, rng); loot.push(g); news.push(`📋 任務完成：${d.n}　+80 金幣和寶箱`); }
    if (level(s.xp).lv > before) { const c = 30 * level(s.xp).lv; s.coins += c; news.unshift(`🎉 升到 ${level(s.xp).lv} 級！+${c} 金幣`); }
    for (const t of trophies(s, total)) if (t.have >= t.need && !t.got) { s.trophies[t.id] = day; s.coins += t.c; news.push(`🏆 獎盃：${t.n}　+${t.c} 金幣`); }
    if (prize.k) news.unshift(safe ? `🏯 平安下塔：金幣、經驗 +${prize.k * 100}%，多 ${prize.mins.length} 個寶箱` : `🏯 ${run.end === 'dead' ? '倒下了' : '中途離開'}，沒拿到下塔獎勵（金幣、經驗 +${prize.k * 100}%，${prize.mins.length} 個寶箱）`);
    while (s.gear.length > 60) { const w = s.gear.filter((g) => s.equip[g.slot] !== g.id && !loot.includes(g)).sort((a, b) => price(a) - price(b))[0]; if (!w) break; sell(s, [w.id]); }
    return { stars, xp, coins, loot, news };
  }
  const trophies = (s, total) => TROPHIES.map((t) => { const [have, need] = t.v(s, total); return { ...t, have: Math.min(have, need), need, got: !!s.trophies[t.id] }; });
  const enemy = (f) => { const boss = f % 5 === 0; return { boss, hp: Math.round((120 + 45 * (f - 1) + 5 * (f - 1) ** 2) * (boss ? 1.8 : 1)), atk: Math.round((22 + 7 * (f - 1) + .25 * (f - 1) ** 2) * (boss ? 1.3 : 1)) }; };
  const startFloor = (s) => Math.floor(s.floor / 5) * 5 + 1; // 從最近的頭目樓層之後開始

  const api = { RARITY, SLOTS, EXTRA, SKINS, TRAILS, fresh, load, level, stats, roll, gearVal, get, price, upCost, better, equipBest, sell, weaker, upgrade, buy, bagCost, buyBag, look, quests, reward, trophies, enemy, startFloor, starsOf, nextStar, nearMiss, PITY, bank };
  if (typeof module !== 'undefined') module.exports = api; else root.Progress = api;
})(typeof window !== 'undefined' ? window : globalThis);
