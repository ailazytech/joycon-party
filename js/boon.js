// 百鬼塔的加持：途中三選一，只在這一趟有效。這裡只有資料和抽牌（純函式），效果在 js/blade.js 的 Tower
(function (root) {
  'use strict';
  // tag 同一種打法的牌；lines 牌面上的說明，一行一句
  const BOONS = {
    riposte: { icon: '🤺', name: '借力', tag: '架刀', lines: ['架開後 3 秒內', '第一刀必暴擊'] },
    crack: { icon: '💢', name: '破綻', tag: '架刀', lines: ['破防多 1 秒', '可以多砍幾刀'] },
    swift: { icon: '🪶', name: '輕身', tag: '閃避', lines: ['閃過之後', '下一刀 2 倍痛'] },
    oil: { icon: '🪔', name: '燈油', tag: '火', lines: ['暴擊會點燃', '3 秒多燒三成'] },
    lion: { icon: '🦁', name: '獅頭', tag: '火', lines: ['燒著的妖怪', '受傷多四成'] },
    chain: { icon: '🔗', name: '連斬', tag: '集氣', lines: ['看穿之後', '集氣快一半'] },
    haste: { icon: '⏩', name: '急氣', tag: '集氣', lines: ['七成氣就能用', '體力上限少兩成'] },
    snack: { icon: '🍜', name: '夜宵', tag: '補給', lines: ['馬上回復', '四成體力'] },
  };
  // 抽三張不同的；不夠就有幾張出幾張。own＝已經有的，hp＝剩幾成體力，first＝出發前那次（滿血，不出夜宵）
  function draw(own, { hp = 1, first = false } = {}, rng = Math.random) {
    const must = []; if (!first && hp < .45) must.push('snack'); if (own.includes('oil') && !own.includes('lion')) must.push('lion'); // 有燈油才出獅頭，而且一定出，組合才湊得起來
    const pool = Object.keys(BOONS).filter((k) => !own.includes(k) && !must.includes(k) && k !== 'lion' && !(first && k === 'snack')), out = [...must];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; // 洗牌：必出的不要老是在左邊
  }
  const api = { BOONS, draw };
  if (typeof module !== 'undefined') module.exports = api; else root.Boon = api;
})(typeof window !== 'undefined' ? window : globalThis);
