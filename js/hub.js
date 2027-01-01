// 練功系統的畫面：上方狀態列、裝備／商店／獎盃／任務、結算
(function (root) {
  'use strict';
  const P = root.Progress, S = root.Sound, KEY = 'save', $ = (id) => document.getElementById(id);
  const read = () => { const v = root.Who.get(KEY, null); return v && JSON.stringify(v); }, save = P.load(read()); // 換身分時就地換掉內容
  function reload() { const n = P.load(read()); for (const k of Object.keys(save)) delete save[k]; Object.assign(save, n); root.Kit.setLook(P.look(save)); bar(); }
  let tab = 'gear', note = '';
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const total = () => Object.keys(root.Games).length;
  function store() { root.Who.set(KEY, save); root.Kit.setLook(P.look(save)); bar(); }
  const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const btn = (label, fn, off, cls) => { const b = h('button', cls, label); b.disabled = !!off; b.onclick = fn; return b; };
  const act = (fn, id) => () => { S.unlock(); const r = fn(); if (r === false) S.bad(); else S.good(); store(); render(id); };

  function bar() {
    const l = P.level(save.xp), st = P.stats(save), meter = h('span', 'xp', h('i')); meter.firstChild.style.width = 100 * l.into / l.need + '%'; meter.title = `${l.into}／${l.need}`;
    $('hero').replaceChildren(h('b', '', `Lv ${l.lv}`), meter, h('span', '', `💰 ${save.coins}`), h('span', '', `💪 戰力 ${st.power}`), h('span', '', `🏯 第 ${save.floor} 層`));
    const q = P.quests(save, day()); $('bquest').textContent = `任務 ${q.filter((x) => x.done).length}／3`;
  }
  const extra = (g) => g.extra ? P.EXTRA[g.extra].replace('+', '+' + g.ev) : '';
  function card(g, ...buttons) {
    const e = h('div', 'item', h('i', '', g.icon), h('b', '', `${g.name}${g.plus ? ' +' + g.plus : ''}`), h('small', '', `${P.RARITY[g.r].n}　${P.SLOTS[g.slot].stat} +${Math.round(P.gearVal(g))}`), h('small', '', extra(g) || '　'), ...buttons);
    e.style.borderColor = P.RARITY[g.r].c; e.querySelector('b').style.color = P.RARITY[g.r].c; return e;
  }
  const VIEW = {
    gear() {
      const st = P.stats(save), up = (g) => btn(g.plus >= 10 ? '已滿 +10' : `強化 💰${P.upCost(g)}`, act(() => P.upgrade(save, g.id), 'up' + g.id), g.plus >= 10 || save.coins < P.upCost(g));
      const worn = h('div', 'grid three', ...Object.entries(P.SLOTS).map(([k, s]) => { const g = P.get(save, k); if (!g) return h('div', 'item', h('i', '', '❔'), h('b', '', `還沒有${s.n}`), h('small', '', '玩攤位、爬塔會掉')); const b = up(g); b.dataset.k = 'up' + g.id; return card(g, b); }));
      const bag = save.gear.filter((g) => save.equip[g.slot] !== g.id).sort((a, b) => b.r - a.r || P.gearVal(b) - P.gearVal(a)), weak = P.weaker(save), cost = P.bagCost(save);
      return [h('p', '', `⚔️ 攻擊 ${st.atk}　❤ 體力 ${st.hp}　💥 暴擊 ${st.crit}%　金幣 +${st.coin}%　經驗 +${st.xp}%　寶運 +${st.luck}%　吸血 ${st.steal}%`), worn,
        h('div', 'row', btn('全部換上最強', act(() => P.equipBest(save)), !save.gear.length), btn(`賣掉較弱的（${weak.length} 件）`, act(() => { note = `賣了 ${P.sell(save, weak)} 金幣`; }), !weak.length), btn(`買福袋 💰${cost}`, act(() => { const g = P.buyBag(save); if (!g) return false; note = `福袋開出：${P.RARITY[g.r].n}・${g.name}`; }), save.coins < cost), h('small', '', save.dry >= P.PITY - 1 ? '下一件必出史詩以上' : `再 ${P.PITY - save.dry} 件內必出史詩以上（寶箱、任務、福袋都算）`)),
        h('div', 'grid bag', ...bag.map((g) => card(g, btn(P.better(save, g) ? '↑ 換上' : '換上', act(() => { save.equip[g.slot] = g.id; })), btn(`賣 💰${P.price(g)}`, act(() => { P.sell(save, [g.id]); })))))];
    },
    shop() {
      const list = (kind, all, own) => h('div', 'grid shop', ...all.map((x) => {
        const has = own.includes(x.id), on = save[kind] === x.id, lock = x.trophy && !save.trophies[x.trophy], t = lock && P.trophies(save, total()).find((q) => q.id === x.trophy), pic = h('i', kind === 'skin' ? 'doll' : 'trail', x.hat || '');
        if (kind === 'skin') pic.style.background = `linear-gradient(${x.main} 65%, ${x.sub} 65%)`; else { pic.style.background = x.c; pic.style.boxShadow = `0 0 1.4cqw ${x.c}`; }
        return h('div', 'item' + (on ? ' on' : ''), pic, h('b', '', x.n), btn(on ? '使用中' : has ? '換上' : lock ? `🔒 獎盃：${t.n}` : `💰 ${x.price}`, act(() => P.buy(save, kind, x.id)), on || !has && (lock || save.coins < x.price)));
      }));
      return [h('p', '', '造型只改外觀，不影響強弱'), list('skin', P.SKINS, save.skins), h('p', '', '刀光'), list('trail', P.TRAILS, save.trails)];
    },
    cups: () => { const t = P.trophies(save, total()); return [h('p', '', `已拿到 ${t.filter((x) => x.got).length}／${t.length}`), h('div', 'grid cups', ...t.map((x) => h('div', 'item' + (x.got ? ' on' : ' dim'), h('i', '', x.i), h('b', '', x.n), h('small', '', x.d), h('small', '', x.got ? '✔ 已達成' : `${x.have}／${x.need}　獎 💰${x.c}`))))]; },
    quest: () => [h('p', '', '每天換一批，每完成一項拿 80 金幣和一件精良以上的裝備'), h('div', 'grid three', ...P.quests(save, day()).map((q) => h('div', 'item' + (q.done ? ' on' : ''), h('i', '', q.done ? '✅' : '📋'), h('b', '', q.n), h('small', '', q.done ? '完成了' : `${q.have}／${q.need}`))))],
  };
  function render(focus) {
    $('ptabs').querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('primary', b.dataset.tab === tab)); $('pcoins').textContent = `💰 ${save.coins}`;
    const box = $('pbody'), top = box.scrollTop; box.replaceChildren(...VIEW[tab]()); box.scrollTop = top; $('pnote').textContent = note; note = '';
    const f = focus && box.querySelector(`[data-k="${focus}"]`); if (f) f.focus();
  }
  function open(t) { tab = t; $('pbody').scrollTop = 0; render(); }
  // 搖桿移動焦點；找不到焦點就從第一顆開始
  function move(el, d) { const all = [...el.querySelectorAll('button:not(:disabled)')], i = all.indexOf(document.activeElement); const b = all[i < 0 ? 0 : (i + d + all.length) % all.length]; if (b) { b.focus(); b.scrollIntoView({ block: 'nearest' }); } }

  function result(run) {
    const before = P.level(save.xp), r = P.reward(save, run, day(), total()), after = P.level(save.xp); store();
    $('stars').textContent = '⭐'.repeat(r.stars) + '☆'.repeat(3 - r.stars); $('gain').textContent = `經驗 +${r.xp}　💰 +${r.coins}`; $('rlv').textContent = `Lv ${after.lv}`; const fill = $('rxp').firstChild;
    fill.style.transition = 'none'; fill.style.width = (after.lv > before.lv ? 0 : 100 * before.into / before.need) + '%'; fill.offsetWidth; fill.style.transition = 'width 1s'; fill.style.width = 100 * after.into / after.need + '%';
    const stronger = r.loot.some((g) => P.better(save, g)), wrap = $('loot'); wrap.replaceChildren(...r.loot.slice(0, 6).map((g, i) => { const e = card(g, h('small', 'up', P.better(save, g) ? '↑ 比身上的強' : '　')); e.style.animationDelay = .4 + i * .3 + 's'; e.classList.add('drop'); return e; }));
    r.loot.slice(0, 6).forEach((g, i) => S.tone(520 + g.r * 160, .2, { at: .5 + i * .3, type: 'triangle', vol: .5 }));
    const lines = r.news.slice(0, 4); if (r.loot.length > 6) lines.push(`還有 ${r.loot.length - 6} 件放進背包了`); $('news').replaceChildren(...lines.map((n) => h('div', '', n)));
    const eb = $('requip'); eb.hidden = !stronger; eb.onclick = () => { P.equipBest(save); store(); S.good(); eb.hidden = true; $('next').textContent = `換好了！戰力 ${P.stats(save).power}`; wrap.querySelectorAll('.up').forEach((x) => { x.textContent = '　'; }); };
    const w = P.get(save, 'weapon'); $('next').textContent = stronger ? '有更強的裝備，換上再去爬塔' : w && w.plus < 10 && save.coins >= P.upCost(w) ? '金幣夠強化武器了，去「裝備」看看' : run.id === 'tower' ? '打不過就去玩攤位，拿經驗、寶箱和強化用的金幣' : `去百鬼塔試試，從第 ${P.startFloor(save)} 層開始`;
    return r;
  }
  const context = () => ({ stats: P.stats(save), floor: P.startFloor(save) });
  root.Hub = { reload, save, store, open, render, result, move, context, bar, day };
})(window);
