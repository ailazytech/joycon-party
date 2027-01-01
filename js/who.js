// 身分與手把：整個遊戲共用一個 MotionKit。舊版存在 yeshi.* 的進度和校正，第一次會搬進「玩家 1」（舊資料留著不刪）
(function (root) {
  'use strict';
  const kit = new root.MotionKit({ autoReconnect: false, locale: 'zh-TW' }), P = kit.profiles;
  if (P.fresh && P.get('yeshi.moved') == null) try {
    for (const k of Object.keys(localStorage)) { if (!k.startsWith('yeshi.') || k === 'yeshi.gfx') continue; let v; try { v = JSON.parse(localStorage.getItem(k)); } catch { continue; } if (k.startsWith('yeshi.cal2.')) P.data.cals[k.slice(11)] = v; else P.data.data[k] = v; }
    P.set('yeshi.moved', 1);
  } catch { /* 無痕模式 */ }
  root.Who = { kit, get: (k, d) => P.get('yeshi.' + k, d), set: (k, v) => P.set('yeshi.' + k, v) };
})(window);
