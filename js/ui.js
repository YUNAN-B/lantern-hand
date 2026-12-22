// 燈籠牌局 Lantern Hand — 介面與動畫
(function () {
  const LH = window.LH;
  const SAVE_KEY = 'lanternhand.save.v1';
  const $app = document.getElementById('app');
  const $modal = document.getElementById('modal');
  const $toast = document.getElementById('toast');

  const ui = {
    run: null,
    selected: [],
    busy: false,
    menu: null, // { type: 'vendor' | 'item', idx }
    anim: null, // 出牌動畫期間的暫時畫面
    cashout: null, // 過關結算畫面
    speed: Number(localStorage.getItem('lanternhand.speed') || 1),
  };

  // ---------- 小工具 ----------
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const fmt = (n) => (Number.isInteger(n) ? n.toLocaleString() : (Math.round(n * 100) / 100).toLocaleString());
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms / ui.speed));
  let toastTimer;
  function toast(text) {
    $toast.textContent = text;
    $toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.remove('show'), 1800);
  }
  function save() {
    if (ui.run) trackMeta(ui.run);
    if (!ui.run || ['over', 'won'].includes(ui.run.phase)) localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, JSON.stringify(ui.run));
  }
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? LH.migrateRun(JSON.parse(raw)) : null;
    } catch (e) {
      return null;
    }
  }

  // 攤販圖鑑：在商店看過或擁有過的攤販
  const SEEN_KEY = 'lanternhand.seen';
  const seen = new Set((() => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch (e) { return []; } })());
  function markSeen(ids) {
    let changed = false;
    for (const id of ids) if (id && LH.VENDOR_BY_ID[id] && !seen.has(id)) { seen.add(id); changed = true; }
    if (changed) localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
  }
  // 成就與跨局累計（記在這台裝置上）
  const ACH_KEY = 'lanternhand.achievements';
  const LIFE_KEY = 'lanternhand.life';
  const loadJSON = (key) => { try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { return {}; } };
  const loadAch = () => loadJSON(ACH_KEY);
  function trackMeta(run) {
    const life = loadJSON(LIFE_KEY);
    if (LH.syncLife(run, life)) localStorage.setItem(LIFE_KEY, JSON.stringify(life));
    life.seen = seen.size;
    const have = loadAch();
    const got = LH.checkAchievements(run, life, have);
    if (!got.length) return;
    for (const id of got) have[id] = Date.now();
    localStorage.setItem(ACH_KEY, JSON.stringify(have));
    announceAch(got);
  }
  function announceAch(ids) {
    setTimeout(() => {
      Sound.play('magic');
      for (const id of ids) {
        const a = LH.ACH_BY_ID[id];
        const cart = LH.CARTS.find((c) => c.unlock === id);
        if (cart) FX.banner(`🏅 ${a.icon} ${a.name}`, `解鎖新攤車：${cart.icon} ${cart.name}`);
        else toast(`🏅 達成成就：${a.icon} ${a.name}`);
      }
    }, 600);
  }
  // 1.7.0 以前的紀錄：用攤車紀錄補發「站穩腳步」「走到最後」「夜市之王」
  (function backfillAch() {
    const rec = loadJSON('lanternhand.records');
    const have = loadAch();
    let changed = false;
    for (const r of Object.values(rec)) {
      const add = (id) => { if (!have[id]) { have[id] = Date.now(); changed = true; } };
      if (r.best >= 4) add('n4');
      if (r.best >= 8) add('n8');
      if (r.wins) add('win');
    }
    if (changed) localStorage.setItem(ACH_KEY, JSON.stringify(have));
  })();

  // 每台攤車的紀錄：最遠第幾夜、通關幾次、解鎖到夜市等級幾
  const REC_KEY = 'lanternhand.records';
  function loadRecords() {
    try { return JSON.parse(localStorage.getItem(REC_KEY) || '{}'); } catch (e) { return {}; }
  }
  function recordRun(run) {
    const key = `${run.seed}|${run.phase}|${run.night}`;
    if (ui.recordedKey === key) return;
    ui.recordedKey = key;
    const rec = loadRecords();
    const r = (rec[run.cart || 'classic'] = rec[run.cart || 'classic'] || { best: 0, wins: 0 });
    r.best = Math.max(r.best || 0, run.night);
    if (run.phase === 'won') {
      r.wins = (r.wins || 0) + 1;
      // 贏了就解鎖下一個夜市等級
      r.lv = Math.min(LH.LEVELS.length, Math.max(r.lv || 1, (run.level || 1) + 1));
      r.wonLv = Math.max(r.wonLv || 0, run.level || 1);
    }
    localStorage.setItem(REC_KEY, JSON.stringify(rec));
  }

  // 手機或觸控螢幕：攤販、道具的說明與操作改成底部面板（沒有滑鼠移過去的提示）
  const sheetQuery = window.matchMedia('(max-width: 640px), (hover: none) and (pointer: coarse)');
  const useSheet = () => sheetQuery.matches;

  // ---------- 元件 ----------
  function cardHTML(card, opts = {}) {
    if (opts.hidden) {
      const act = opts.act ? `data-act="${opts.act}"` : '';
      const cls = ['card', 'facedown', opts.selected ? 'selected' : '', opts.cls || ''];
      return `<div class="${cls.join(' ')}" ${act} data-id="${card.id}" style="${opts.bob !== undefined ? `animation-delay:${opts.delay || 0}ms, -${opts.bob}s` : ''}"><div class="pip">?</div></div>`;
    }
    const red = card.suit === 'H' || card.suit === 'D';
    const label = LH.rankLabel(card.rank);
    const sym = LH.SUIT_SYMBOL[card.suit];
    const cls = ['card', red ? 'red' : '', opts.selected ? 'selected' : '', opts.debuff ? 'debuff' : '', opts.mini ? 'mini' : '', opts.gone ? 'gone' : '', opts.cls || '', card.sticker ? 'st-' + card.sticker : ''];
    const center = card.rank >= 11 && card.rank <= 13 ? `<div class="face">${label}</div>` : sym;
    const st = card.sticker ? LH.STICKERS[card.sticker] : null;
    const sticker = st ? `<div class="sticker" style="background:${st.color}" title="${esc(st.desc)}">${st.name}</div>` : '';
    const sp = card.stamp ? LH.STAMPS[card.stamp] : null;
    const stamp = sp ? `<div class="stamp" style="--c:${sp.color}" title="${esc(sp.label + '：' + sp.desc)}">${sp.name}</div>` : '';
    const act = opts.act ? `data-act="${opts.act}"` : '';
    return `<div class="${cls.join(' ')}" ${act} data-id="${card.id}" style="${opts.bob !== undefined ? `animation-delay:${opts.delay || 0}ms, -${opts.bob}s` : opts.delay ? `animation-delay:${opts.delay}ms` : ''}">
      <div class="corner">${label}<small>${sym}</small></div>
      <div class="pip">${center}</div>
      <div class="corner br">${label}<small>${sym}</small></div>${sticker}${stamp}</div>`;
  }

  const vendorX = (v) => LH.vendorX(v);
  const tagsHTML = (def) => `<div class="tags">${def.tags.map((t) => `<span>${LH.TAGS[t]}</span>`).join('')}</div>`;
  // 角落的數字：累積的 +點數／熱度、剩幾手、目前倍率
  const PLUS_BADGE = ['fortune', 'claw', 'icecream', 'darts', 'socks', 'nightrun', 'mc', 'bigfish', 'redbean'];
  const X_BADGE = ['queue', 'dragon', 'recycle', 'mosquito', 'copyshop', 'candy', 'century', 'hotpot'];
  function badgeHTML(v, owned) {
    if (v.id === 'soda' && owned) return `<div class="counter-badge">${v.n}手</div>`;
    if (PLUS_BADGE.includes(v.id) && v.n && owned) return `<div class="counter-badge">+${v.n}</div>`;
    if (X_BADGE.includes(v.id) && (v.n || v.id === 'hotpot')) return `<div class="counter-badge">×${vendorX(v)}</div>`;
    return '';
  }
  function vendorDesc(v) {
    const def = LH.VENDOR_BY_ID[v.id];
    const d = def.desc.replace('{n}', v.n || 0).replace('{x}', vendorX(v));
    return v.star ? `${d}。⭐ 名店：再 ×${LH.STAR.x} 熱度` : d;
  }
  // 夜市等級的攤販狀態：釘子戶、短租、押租
  function leaseOf(v) {
    if (v.nail) return { ...LH.LEASE.nail, badge: '📌' };
    if (v.lease !== undefined) return { ...LH.LEASE.lease, badge: `⏳${v.lease}`, desc: `還剩 ${v.lease} 關就到期離開` };
    if (v.rental) return { ...LH.LEASE.rental, badge: '💸' };
    return null;
  }
  function vendorHTML(v, i, opts = {}) {
    // 夜市大停電：攤販蓋著，看不到是誰（還是能點來賣掉）
    if (opts.dark) {
      const attrs = opts.owned ? `data-act="vendor" data-idx="${i}" data-vi="${i}"` : '';
      const menu = opts.menu && !useSheet()
        ? `<div class="menu"><button class="btn small primary" data-act="sell-vendor" data-idx="${i}">賣 $${LH.vendorSellPrice(v)}</button></div>`
        : '';
      return `<div class="vendor dark ${opts.menu ? 'has-menu' : ''}" ${attrs}><div class="icon">❔</div><div class="name">停電中</div>${menu}</div>`;
    }
    const def = LH.VENDOR_BY_ID[v.id];
    const rar = LH.RARITY_NAME[def.rarity];
    const badge = badgeHTML(v, opts.owned);
    const ls = leaseOf(v);
    const star = (v.star ? '<div class="star-badge">⭐</div>' : '') + (ls ? `<div class="lease-badge" title="${esc(ls.name + '：' + ls.desc)}">${ls.badge}</div>` : '');
    const sell = LH.vendorSellPrice(v);
    const melting = v.id === 'icecream' && opts.owned && v.n <= 9 ? 'melting' : '';
    const menu = opts.menu && !useSheet()
      ? `<div class="menu">
          <button class="btn small ghost" data-act="move-vendor" data-idx="${i}" data-dir="-1">◀</button>
          <button class="btn small primary" data-act="sell-vendor" data-idx="${i}">賣 $${sell}</button>
          <button class="btn small ghost" data-act="move-vendor" data-idx="${i}" data-dir="1">▶</button></div>`
      : '';
    const attrs = opts.owned ? `data-act="vendor" data-idx="${i}" data-vi="${i}"` : '';
    const tip = opts.noTip ? '' : `<div class="tip"><b>${def.icon} ${def.name}${v.star ? ' ⭐' : ''}</b>${esc(vendorDesc(v))}${opts.blocked ? '<div class="price" style="color:#ff8a6a">🚧 封街中，沒有效果</div>' : ''}${ls ? `<div class="price" style="color:#ffcf7a">${ls.icon} ${ls.name}：${esc(ls.desc)}</div>` : ''}${tagsHTML(def)}<div class="price">${rar}・${opts.owned ? `賣出 $${sell}` : `$${def.price}`}</div></div>`;
    return `<div class="vendor r${def.rarity} ${melting} ${v.star ? 'star' : ''} ${opts.blocked ? 'blocked' : ''} ${opts.menu ? 'has-menu' : ''}" ${attrs}>${badge}${star}
      <div class="icon">${def.icon}</div><div class="name">${def.name}</div>${tip}${menu}</div>`;
  }

  function itemHTML(id, i, opts = {}) {
    const it = LH.ITEM_BY_ID[id];
    const menu = opts.menu && !useSheet()
      ? `<div class="menu">
          <button class="btn small green" data-act="use-item" data-idx="${i}">使用</button>
          <button class="btn small primary" data-act="sell-item" data-idx="${i}">賣 $${LH.sellPrice(it.price)}</button></div>`
      : '';
    const attrs = opts.owned ? `data-act="item" data-idx="${i}" data-ii="${i}"` : '';
    const tip = opts.noTip ? '' : `<div class="tip"><b>${it.icon} ${it.name}</b>${esc(it.desc)}<div class="price">${opts.owned ? `賣出 $${LH.sellPrice(it.price)}` : `$${it.price}`}</div></div>`;
    return `<div class="item ${it.type} ${opts.menu ? 'has-menu' : ''}" ${attrs}>
      <div class="icon">${it.icon}</div><div class="name">${it.name}</div>${tip}${menu}</div>`;
  }

  // ---------- 側欄 ----------
  function sideHTML() {
    const run = ui.run;
    const r = run.round;
    // 在商店時顯示「下一關」的資訊
    let night = run.night, stageIdx = run.stage;
    if (run.phase === 'shop' && !ui.cashout) {
      if (stageIdx === 2) { night += 1; stageIdx = 0; } else stageIdx += 1;
    }
    const info = night === run.night ? LH.stageInfo(run, stageIdx)
      : { name: LH.STAGES[0].name, target: Math.round(LH.nightBase(night) / 10) * 10, reward: LH.STAGES[0].reward, boss: false };
    const stageName = `第 ${night} 夜・${info.name}`;
    const showBoss = info.boss;
    const score = ui.anim ? ui.anim.scoreBefore : r ? r.score : 0;
    const target = r ? r.target : info.target;
    const pct = Math.min(100, (score / target) * 100);
    const plays = r ? r.plays : '–';
    const swaps = r ? r.swaps : '–';
    return `<aside class="panel side">
      <div class="logo">燈籠牌局<small>LANTERN HAND</small></div>
      <button class="btn ghost menu-toggle ${ui.sideMenu ? 'on' : ''}" data-act="side-menu" aria-label="選單">☰</button>
      <div class="box stage-box">
        <h3>${run.phase === 'play' || ui.anim ? '目前關卡' : ui.cashout ? '剛通過' : '下一關'}</h3>
        <div class="stage-title">${showBoss ? `<span class="boss">${LH.bossIcon(run)} ${stageName}</span>` : stageName}</div>
        <div class="target">🎯 ${fmt(target)}</div>
        <div class="reward-line" style="font-size:13px;color:var(--muted)">過關獎金 $${info.reward}</div>
        ${showBoss ? `<div class="boss-rule">${LH.bossFinal(run) ? '<span class="tag-hard final">大頭目</span>' : LH.bossHard(run) ? '<span class="tag-hard">高難度</span>' : ''}${esc(LH.bossName(run))}：${esc(LH.bossText(run))}</div>` : ''}
      </div>
      ${orderHTML()}
      <div class="box score-box">
        <h3>本關分數</h3>
        <div class="score-big" id="round-score">${fmt(score)}</div>
        <div class="progress"><i id="score-bar" style="width:${pct}%"></i></div>
      </div>
      <div class="box calc-box">
        <div class="hand-name" id="hand-name">—</div>
        <div class="calc"><div class="pill pts" id="calc-pts">0</div><div class="x">×</div><div class="pill heat" id="calc-heat">0</div></div>
        <div class="calc-label"><span>點數</span><span></span><span>熱度</span></div>
      </div>
      <div class="box counters">
        <div class="counter plays"><b>${plays}</b><span>出牌</span></div>
        <div class="counter swaps"><b>${swaps}</b><span>換牌</span></div>
        <div class="counter money"><b>${run.money < 0 ? `-$${-run.money}` : `$${run.money}`}</b><span>錢</span></div>
      </div>
      <div class="box info-box" style="font-size:13px;color:var(--muted)">
        第 <b style="color:var(--ink)">${run.night}</b> / ${LH.FINAL_NIGHT} 夜${run.endless ? '（無盡）' : ''}・種子 <b style="color:var(--ink)">${esc(run.seed)}</b>
        <div class="cart-line">${cartLine(run)}</div>
      </div>
      <div class="side-buttons ${ui.sideMenu ? 'open' : ''}">
        <div class="menu-info">第 <b>${run.night}</b> / ${LH.FINAL_NIGHT} 夜・種子 <b>${esc(run.seed)}</b><br>${cartLine(run)}</div>
        <button class="btn ghost" data-act="hands">牌型表</button>
        <button class="btn ghost" data-act="deck">牌組</button>
        <button class="btn ghost" data-act="rules">玩法</button>
        <button class="btn ghost" data-act="collection">圖鑑</button>
        <button class="btn ghost" data-act="speed">速度 ×${ui.speed}</button>
        <button class="btn ghost" data-act="toggle-sfx">${Sound.sfxOn ? '🔊' : '🔇'} 音效</button>
        <button class="btn ghost" data-act="toggle-music">${Sound.musicOn ? '🎵' : '🚫'} 音樂</button>
        ${fsButtonHTML()}
        <button class="btn ghost" data-act="settings">⚙️ 設定</button>
        <button class="btn ghost" data-act="title" ${standalone() ? 'style="grid-column:span 2"' : ''}>回主畫面</button>
      </div>
    </aside>`;
  }

  // 攤車＋集點卡進度
  function cartLine(run) {
    const cart = LH.CART_BY_ID[run.cart || 'classic'];
    const greens = run.deck.some((c) => c.stamp === 'green');
    const pts = run.points || greens ? `・<span class="points">🟢 集點 ${run.points || 0}/${LH.STAMP_GOAL}</span>` : '';
    const lv = (run.level || 1) > 1 ? `・<span class="lv-chip" title="${esc(LH.LEVELS[run.level - 1].desc)}">等級 ${run.level}</span>` : '';
    return `${cart.icon} ${cart.name}${lv}${pts}`;
  }

  function orderHTML() {
    const r = ui.run.round;
    if (!r || !r.order || ui.run.phase !== 'play' && !ui.anim) return '';
    const o = LH.ORDER_BY_ID[r.order.id];
    const prog = o.goal ? ` <b>${r.order.prog}/${o.goal}</b>` : '';
    return `<div class="box order ${r.order.done ? 'done' : ''}" id="order-box">
      <h3>🧾 客人點單 <span class="reward">+$${o.reward}</span></h3>
      <div class="order-line"><span class="who">${o.icon}</span><span>${o.who}：${esc(LH.orderText(r.order))}${prog}</span>${r.order.done ? '<span class="check">✔</span>' : ''}</div>
    </div>`;
  }

  function shelvesHTML() {
    const run = ui.run;
    const vendors = ui.anim ? ui.anim.vendors : run.vendors;
    const blocked = run.phase === 'play' ? LH.blockedVendor(run) : -1;
    const dark = run.phase === 'play' && LH.vendorsHidden(run);
    const vs = vendors.map((v, i) => vendorHTML(v, i, { owned: true, dark, blocked: i === blocked, menu: ui.menu && ui.menu.type === 'vendor' && ui.menu.idx === i }));
    const vMax = LH.vendorSlots(run);
    for (let i = vendors.length; i < vMax; i++) vs.push('<div class="slot-empty"></div>');
    const is = run.items.map((id, i) => itemHTML(id, i, { owned: true, menu: ui.menu && ui.menu.type === 'item' && ui.menu.idx === i }));
    const iMax = LH.itemSlots(run);
    for (let i = run.items.length; i < iMax; i++) is.push('<div class="slot-empty" style="width:86px;height:118px"></div>');
    return `<div class="top-row">
      <div class="panel shelf"><div class="shelf-head"><span>攤販（由左到右觸發，點一下可賣出或調整順序）</span><span>${vendors.length} / ${vMax}</span></div><div class="slots">${vs.join('')}</div></div>
      <div class="panel shelf"><div class="shelf-head"><span>道具</span><span>${run.items.length} / ${iMax}</span></div><div class="slots">${is.join('')}</div></div>
    </div>`;
  }

  // ---------- 各畫面 ----------
  function playHTML() {
    const run = ui.run;
    const r = run.round;
    const handIds = ui.anim ? ui.anim.hand : r.hand;
    // 鐵捲門：鎖住的牌一直是選取狀態
    const lk = ui.anim ? null : LH.lockedCard(run);
    if (lk != null && !ui.selected.includes(lk)) {
      ui.selected.unshift(lk);
      if (ui.selected.length > LH.CONFIG.maxSelect) ui.selected.pop();
    }
    const hand = handIds.map((id, k) => {
      const c = LH.getCard(run, id);
      const hidden = !ui.anim && LH.isHidden(run, id);
      return cardHTML(c, { act: 'card', hidden, selected: ui.selected.includes(id), debuff: !hidden && LH.isDebuffed(run, c), delay: ui.anim ? 0 : k * 30, bob: (k * 0.37) % 3, cls: 'in-hand' + (id === lk ? ' locked' : '') });
    });
    let table = '';
    if (ui.anim) {
      table = ui.anim.played.map((id, k) => cardHTML(ui.anim.snap[id], { debuff: LH.isDebuffed(run, ui.anim.snap[id]), delay: k * 60, cls: 'on-table' })).join('');
    }
    const last = r.lastPlay;
    let msg = ui.anim ? '' : last ? `上一手：${LH.HAND_BY_ID[last.hand].name} → ${fmt(last.total)} 分` : '選 1～5 張牌打出，或換掉不要的牌（按住滑過去可以一次選好幾張；⇤ ⇥ 把選的牌移到最左／最右）';
    if (!ui.anim && LH.tollDue(run)) msg = '<b class="warn">🏚️ 都更拆遷：先點一個攤販賣掉，不然所有牌都不計分！</b>';
    else if (!ui.anim && lk != null && !last) msg = '<b class="warn">🔒 鐵捲門：鎖住的那張牌每一手都要打出去，也不能換掉</b>';
    else if (!ui.anim && LH.bossActive(run, 'onetype') && r.oneType) msg = `${msg}<br><small>🍜 這關只收「${LH.HAND_BY_ID[r.oneType].name}」</small>`;
    else if (!ui.anim && LH.bossActive(run, 'inflation') && r.target > r.baseTarget) msg = `${msg}<br><small class="warn">📈 物價飛漲：目標漲到 ${fmt(r.target)}</small>`;
    return `${shelvesHTML()}
      <div class="table panel"><div class="played" id="played">${table}</div><div id="total-slot"></div><div class="message">${msg}</div></div>
      <div class="panel hand-area">
        <div class="hand" id="hand" style="--n:${handIds.length}">${hand.join('')}</div>
        <div class="actions">
          <button class="btn ghost shift" data-act="shift" data-dir="-1" title="選的牌移到最左邊（最先計分）" aria-label="選的牌移到最左邊">⇤</button>
          <button class="btn blue" data-act="sort" data-mode="rank">依點數</button>
          <button class="btn primary" data-act="play" ${ui.busy ? 'disabled' : ''}>出牌 <small>(Enter)</small></button>
          <button class="btn gold" data-act="swap" ${ui.busy || !r.swaps ? 'disabled' : ''}>換牌 <small>(X)</small></button>
          <button class="btn blue" data-act="sort" data-mode="suit">依花色</button>
          <button class="btn ghost shift" data-act="shift" data-dir="1" title="選的牌移到最右邊（最後計分）" aria-label="選的牌移到最右邊">⇥</button>
          <span class="deck-count" data-act="deck">🂠 牌堆 ${r.drawPile.length} / ${run.deck.length}</span>
        </div>
      </div>`;
  }

  function selectHTML() {
    const run = ui.run;
    const icons = ['🏮', '🎪', LH.bossIcon(run)];
    const bribe = run.bribed && !run.upgrades.connect2
      ? '<div class="r">🤝 今晚已經打點過了</div>'
      : `<button class="btn small ghost bribe" data-act="bribe" ${!LH.canAfford(run, LH.bribeCost(run)) ? 'disabled' : ''}>🤝 打點關係 $${LH.bribeCost(run)}<small>換一個地頭蛇</small></button>`;
    const cards = LH.STAGES.map((s, i) => {
      const info = LH.stageInfo(run, i);
      const state = i < run.stage ? 'done' : i === run.stage ? 'current' : '';
      const skipped = state === 'done' && run.skipPerks && run.skipPerks[i] === null;
      const perk = !s.boss && run.skipPerks && run.skipPerks[i] ? LH.PERK_BY_ID[run.skipPerks[i]] : null;
      const perkLine = perk && state !== 'done'
        ? `<div class="perk-line">跳過可拿 ${perk.icon} <b>${perk.name}</b><small>${esc(perk.desc)}</small></div>`
        : '';
      const skipBtn = perk && state === 'current' ? '<button class="btn small ghost skip" data-act="skip">⏭ 跳過，拿好康</button>' : '';
      return `<div class="stage-card ${state}">
        <div class="big-icon">${icons[i]}</div>
        <h4>${s.boss ? esc(LH.bossName(run)) : s.name}</h4>
        ${s.boss && LH.bossFinal(run) ? '<span class="tag-hard final">大頭目</span>' : s.boss && LH.bossHard(run) ? '<span class="tag-hard">高難度</span>' : ''}
        <div class="r">目標分數</div><div class="t">${fmt(info.target)}</div>
        <div class="r">獎金 $${info.reward}</div>
        ${s.boss ? `<div class="boss-rule">${esc(LH.bossText(run))}</div>${bribe}` : ''}
        ${perkLine}
        ${state === 'current' ? `<button class="btn primary" data-act="start-stage">開始</button>${skipBtn}` : state === 'done' ? `<div class="r">${skipped ? '⏭ 已跳過' : '✔ 已過關'}</div>` : '<div class="r">尚未開始</div>'}
      </div>`;
    });
    if (run.event) {
      const ev = LH.EVENT_BY_ID[run.event];
      const choices = ev.choices.map((c, i) => `<button class="btn ${i === ev.choices.length - 1 && ev.choices.length > 1 ? 'ghost' : 'gold'}" data-act="event" data-idx="${i}" ${c.cost && run.money < c.cost ? 'disabled' : ''}>${esc(c.label)}${c.cost ? ` <small>$${c.cost}</small>` : ''}</button>`);
      return `${shelvesHTML()}<div class="panel screen"><h2>夜市奇遇</h2>
        <div class="event-card"><div class="big-icon">${ev.icon}</div><h4>${ev.name}</h4><p>${esc(ev.text)}</p>
        <div class="event-choices">${choices.join('')}</div></div></div>`;
    }
    return `${shelvesHTML()}<div class="panel screen"><h2>第 ${run.night} 夜</h2>${pendingPerksHTML(run.perks, run.nextStage)}<div class="stage-cards">${cards.join('')}</div></div>`;
  }

  // 拿到、還沒用掉的好康
  function pendingPerksHTML(perks, nextStage, label = '🎁 待生效的好康') {
    const list = (perks || []).map((id) => LH.PERK_BY_ID[id]).filter(Boolean);
    if (nextStage && nextStage.hand) list.push(LH.PERK_BY_ID.bighand);
    if (!list.length) return '';
    return `<div class="perk-pending">${label}：${list.map((p) => `<span title="${esc(p.desc)}">${p.icon} ${p.name}</span>`).join('')}</div>`;
  }

  function cashoutHTML() {
    const co = ui.cashout;
    const lines = co.lines.map((l, i) => `<div class="cash-line" style="animation-delay:${i * 120}ms"><span>${esc(l.text)}</span><b class="${l.money < 0 ? 'neg' : ''}">${l.money < 0 ? `-$${-l.money}` : `+$${l.money}`}</b></div>`);
    const gifts = co.gifts.map((g) => `<div class="cash-line"><span>🎟️ 抽抽樂送你</span><b>${LH.ITEM_BY_ID[g].name}</b></div>`);
    for (const t of co.notes || []) gifts.push(`<div class="cash-line note"><span>${esc(t)}</span><b></b></div>`);
    const next = ui.run.phase === 'won' ? '看結果 🎉' : '前往夜市商店 →';
    return `${shelvesHTML()}<div class="panel screen"><h2>過關！</h2>
      <div class="cash-lines">${lines.join('')}${gifts.join('')}
      <div class="cash-line cash-total"><span>合計</span><b>${co.total < 0 ? `-$${-co.total}` : `+$${co.total}`}</b></div></div>
      <button class="btn primary" data-act="cashout-next">${next}</button></div>`;
  }

  function shopHTML() {
    const run = ui.run;
    const s = run.shop;
    let body;
    if (s.packChoices) {
      const choices = s.packChoices.map((id, i) => `<div class="offer" data-act="pack-choose" data-idx="${i}">${itemHTML(id, i, { noTip: true })}<div class="desc">${esc(LH.ITEM_BY_ID[id].desc)}</div></div>`);
      body = `<h2>🧧 打開福袋：選一個</h2><div class="pack-choices">${choices.join('')}</div>
        <div class="shop-actions"><button class="btn ghost" data-act="pack-choose" data-idx="-1">都不要</button></div>`;
    } else {
      const vOffers = s.vendors.map((id, i) => {
        if (!id) return `<div class="offer sold"><div class="slot-empty"></div><div class="desc">已售出</div></div>`;
        const def = LH.VENDOR_BY_ID[id];
        const fresh = { id, n: def.init || 0 };
        if (s.stars && s.stars[i]) fresh.star = true;
        const flag = s.flags && s.flags[i];
        if (flag === 'nail') fresh.nail = true;
        if (flag === 'lease') fresh.lease = 5;
        if (flag === 'rental') fresh.rental = true;
        const ls = leaseOf(fresh);
        const price = LH.shopVendorPrice(run, i);
        return `<div class="offer ${fresh.star ? 'star-offer' : ''} ${def.rarity === 4 ? 'legend-offer' : ''}">${vendorHTML(fresh, i, { noTip: true })}<div class="desc">${esc(vendorDesc(fresh))}</div>${ls ? `<div class="lease-tag">${ls.icon} ${ls.name}：${esc(ls.desc)}</div>` : ''}${tagsHTML(def)}
          <button class="btn small gold" data-act="buy-vendor" data-idx="${i}" ${!LH.canAfford(run, price) ? 'disabled' : ''}>${price ? `買 $${price}` : '免費拿'}</button></div>`;
      });
      const iOffers = s.items.map((id, i) => {
        if (!id) return `<div class="offer sold"><div class="slot-empty" style="width:86px;height:118px"></div><div class="desc">已售出</div></div>`;
        const it = LH.ITEM_BY_ID[id];
        const price = LH.itemPrice(run, id);
        return `<div class="offer">${itemHTML(id, i, { noTip: true })}<div class="desc">${esc(it.desc)}</div>
          <button class="btn small gold" data-act="buy-item" data-idx="${i}" ${!LH.canAfford(run, price) ? 'disabled' : ''}>${price ? `買 $${price}` : '免費拿'}</button></div>`;
      });
      const packPrice = LH.packPrice(run);
      const pack = s.packs > 0
        ? `<div class="offer"><div class="pack">🧧<span>福袋${s.packs > 1 ? ` ×${s.packs}` : ''}</span></div><div class="desc">三選一：祕方、小吃或票券（偶爾會有黑市貨）</div>
            <button class="btn small gold" data-act="buy-pack" ${!LH.canAfford(run, packPrice) ? 'disabled' : ''}>${packPrice ? `買 $${packPrice}` : '免費開'}</button></div>`
        : `<div class="offer sold"><div class="pack">🧧<span>福袋</span></div><div class="desc">已售出</div></div>`;
      const up = run.nightUpgrade ? LH.UPGRADE_BY_ID[run.nightUpgrade] : null;
      const upgrade = up
        ? `<div class="offer"><div class="upgrade">${up.icon}<span>${up.name}</span></div><div class="desc">今晚限定升級${up.req ? '（第二階）' : ''}：${esc(up.desc)}</div>
            <button class="btn small gold" data-act="buy-upgrade" ${!LH.canAfford(run, up.price) ? 'disabled' : ''}>買 $${up.price}</button></div>`
        : `<div class="offer sold"><div class="upgrade">✔<span>已升級</span></div><div class="desc">明晚再來</div></div>`;
      const rr = LH.rerollPrice(run);
      body = `<h2>🏮 夜市商店</h2>${pendingPerksHTML(s.perks, null, '🎁 好康生效中')}
        <div class="shop-row">${vOffers.join('')}${iOffers.join('')}${pack}${upgrade}</div>
        <div class="shop-actions">
          <button class="btn blue" data-act="reroll" ${!LH.canAfford(run, rr) ? 'disabled' : ''}>重抽 ${rr ? `$${rr}` : `免費${s.freeRerolls > 1 ? `（還有 ${s.freeRerolls} 次）` : ''}`}</button>
          <button class="btn primary" data-act="leave-shop">下一關 →</button>
        </div>`;
    }
    return `${shelvesHTML()}<div class="panel screen"><div class="shop">${body}</div></div>`;
  }

  function endHTML(won) {
    const run = ui.run;
    const stage = LH.STAGES[run.stage].name;
    const best = run.stats.bestHand ? `${fmt(run.stats.best)}（${LH.HAND_BY_ID[run.stats.bestHand].name}）` : '—';
    const buttons = won
      ? `<button class="btn gold" data-act="endless">繼續無盡模式</button><button class="btn primary" data-act="pick-cart">再來一局</button>`
      : `<button class="btn primary" data-act="pick-cart">再來一局</button>`;
    const cart = LH.CART_BY_ID[run.cart || 'classic'];
    return `<div class="panel screen" style="grid-row:span 3">
      <h2>${won ? '🎉 你是夜市之王！' : '🌙 收攤了……'}</h2>
      <div class="stats">
        <span>撐到</span><span>第 ${run.night} 夜・${stage}</span>
        <span>最佳一手</span><span>${best}</span>
        <span>總出牌數</span><span>${run.stats.hands}</span>
        <span>攤車</span><span>${cart.icon} ${cart.name}</span>
        <span>跳過關卡</span><span>${run.stats.skips || 0}</span>
        <span>攤販</span><span>${run.vendors.map((v) => LH.VENDOR_BY_ID[v.id].icon).join(' ') || '—'}</span>
        <span>種子</span><span>${esc(run.seed)}</span>
      </div>
      <div class="title-buttons">${buttons}<button class="btn ghost" data-act="title">回主畫面</button></div>
    </div>`;
  }

  function titleHTML() {
    const hasSave = !!loadSave();
    return `<div class="screen title-screen">
      <div class="title-big">燈籠牌局</div>
      <div class="title-sub">LANTERN HAND ・ 夜市撲克牌局</div>
      <div class="title-buttons">
        ${hasSave ? '<button class="btn gold" data-act="continue">繼續遊戲</button>' : ''}
        <button class="btn primary" data-act="pick-cart">開新的一局</button>
        <div class="seed-row"><input id="seed-input" placeholder="種子（可留空）" maxlength="12" value="${esc(ui.pendingSeed || '')}" /></div>
        <div class="seed-row">
          <button class="btn ghost" style="flex:1" data-act="rules">玩法說明</button>
          <button class="btn ghost" style="flex:1" data-act="collection">📚 圖鑑</button>
          <button class="btn ghost" style="flex:1" data-act="achievements">🏅 成就</button>
        </div>
        ${fsButtonHTML()}
        <div class="seed-row">
          <button class="btn ghost" style="flex:1" data-act="toggle-sfx">${Sound.sfxOn ? '🔊' : '🔇'} 音效</button>
          <button class="btn ghost" style="flex:1" data-act="toggle-music">${Sound.musicOn ? '🎵' : '🚫'} 音樂</button>
          <button class="btn ghost" style="flex:1" data-act="settings">⚙️ 設定</button>
        </div>
      </div>
      <div class="how">用撲克牌型在夜市擺攤賺人氣。每手分數 = <b style="color:var(--pts)">點數</b> × <b style="color:var(--heat)">熱度</b>。
        每晚三關，第三關會遇到帶著怪規矩的地頭蛇。撐過第 ${LH.FINAL_NIGHT} 夜就是夜市之王。</div>
      <div class="version">v${LH.VERSION}・${LH.VERSION_DATE}</div>
    </div>`;
  }

  function cartPickerHTML() {
    const rec = loadRecords();
    const have = loadAch();
    ui.cartLv = ui.cartLv || {};
    const cards = LH.CARTS.map((c) => {
      if (!LH.cartUnlocked(c, have)) {
        const a = LH.ACH_BY_ID[c.unlock];
        return `<div class="cart-card locked"><div class="big-icon">🔒</div><h4>${c.name}</h4><p>${esc(c.desc)}</p><div class="cart-rec">達成「${a.icon} ${a.name}」解鎖：${esc(a.desc)}</div></div>`;
      }
      const r = rec[c.id] || {};
      const badge = r.wins ? `<div class="cart-rec win">🏆 通關 ${r.wins} 次・最遠第 ${r.best} 夜</div>` : r.best ? `<div class="cart-rec">最遠第 ${r.best} 夜</div>` : '<div class="cart-rec">還沒玩過</div>';
      const maxLv = r.lv || 1;
      const lv = Math.max(1, Math.min(maxLv, ui.cartLv[c.id] || maxLv));
      const L = LH.LEVELS[lv - 1];
      const lvRow = maxLv > 1
        ? `<div class="lv-row"><button class="btn small ghost" data-act="cart-lv" data-cart="${c.id}" data-d="-1" ${lv <= 1 ? 'disabled' : ''} aria-label="降低等級">◀</button><span>等級 ${lv}・${L.name}</span><button class="btn small ghost" data-act="cart-lv" data-cart="${c.id}" data-d="1" ${lv >= maxLv ? 'disabled' : ''} aria-label="提高等級">▶</button></div><div class="lv-desc">${lv > 1 ? esc(L.desc) + (lv > 2 ? '（也包含前面等級的規則）' : '') : '一般規則'}</div>`
        : '<div class="lv-desc">用這台攤車贏一局，解鎖夜市等級 2</div>';
      return `<div class="cart-card" role="button" tabindex="0" data-act="new" data-cart="${c.id}" data-lv="${lv}"><div class="big-icon">${c.icon}</div><h4>${c.name}</h4><p>${esc(c.desc)}</p>${badge}${lvRow}</div>`;
    });
    const got = Object.keys(have).filter((id) => LH.ACH_BY_ID[id]).length;
    return `<div class="screen title-screen picker">
      <h2>選一台攤車</h2>
      <p class="picker-hint">🏅 成就 ${got} / ${LH.ACHIEVEMENTS.length}・達成特定成就會解鎖新攤車；用一台攤車贏一局，就解鎖它的下一個夜市等級</p>
      <div class="cart-grid">${cards.join('')}</div>
      <button class="btn ghost" data-act="picker-back">← 返回</button>
    </div>`;
  }

  function sheetHTML() {
    const run = ui.run;
    const m = ui.menu;
    if (!m || !useSheet()) return '';
    if (m.type === 'vendor') {
      const v = run.vendors[m.idx];
      if (!v) return '';
      // 夜市大停電：看不到是哪個攤販，只能摸黑賣掉
      if (run.phase === 'play' && LH.vendorsHidden(run)) {
        return `<div class="sheet panel" data-act="noop">
        <div class="sheet-head"><span class="sheet-icon">❔</span><div><b>停電中</b><small>第 ${m.idx + 1} 個觸發</small></div></div>
        <p>🌚 夜市大停電，看不到這是哪個攤販。</p>
        <div class="sheet-buttons"><button class="btn primary" data-act="sell-vendor" data-idx="${m.idx}">賣 $${LH.vendorSellPrice(v)}</button></div></div>`;
      }
      const def = LH.VENDOR_BY_ID[v.id];
      const rar = LH.RARITY_NAME[def.rarity];
      return `<div class="sheet panel" data-act="noop">
        <div class="sheet-head"><span class="sheet-icon">${def.icon}</span><div><b>${def.name}${v.star ? ' ⭐' : ''}</b><small>${rar}・第 ${m.idx + 1} 個觸發${run.phase === 'play' && m.idx === LH.blockedVendor(run) ? '・🚧 封街中' : ''}</small></div></div>
        <p>${esc(vendorDesc(v))}</p>${tagsHTML(def)}
        <div class="sheet-buttons">
          <button class="btn ghost" data-act="move-vendor" data-idx="${m.idx}" data-dir="-1" ${m.idx === 0 ? 'disabled' : ''}>◀ 左移</button>
          <button class="btn primary" data-act="sell-vendor" data-idx="${m.idx}">賣 $${LH.vendorSellPrice(v)}</button>
          <button class="btn ghost" data-act="move-vendor" data-idx="${m.idx}" data-dir="1" ${m.idx === run.vendors.length - 1 ? 'disabled' : ''}>右移 ▶</button>
        </div></div>`;
    }
    const id = run.items[m.idx];
    if (!id) return '';
    const it = LH.ITEM_BY_ID[id];
    const hint = it.targets ? `<small class="sheet-hint">先在手牌選好 ${it.minTargets === it.targets ? it.targets : `1～${it.targets}`} 張，再按使用</small>`
      : it.when === 'play' && run.phase !== 'play' ? '<small class="sheet-hint">出牌時才能使用</small>' : '';
    return `<div class="sheet panel" data-act="noop">
      <div class="sheet-head"><span class="sheet-icon">${it.icon}</span><div><b>${it.name}</b></div></div>
      <p>${esc(it.desc)}</p>${hint}
      <div class="sheet-buttons">
        <button class="btn green" data-act="use-item" data-idx="${m.idx}">使用</button>
        <button class="btn primary" data-act="sell-item" data-idx="${m.idx}">賣 $${LH.sellPrice(it.price)}</button>
        <button class="btn ghost" data-act="close-sheet">關閉</button>
      </div></div>`;
  }

  // ---------- 主繪製 ----------
  function render() {
    const run = ui.run;
    if (!run) {
      $app.style.gridTemplateColumns = '1fr';
      $app.innerHTML = ui.picker ? cartPickerHTML() : titleHTML();
      document.body.classList.remove('boss-mode');
      return;
    }
    $app.style.gridTemplateColumns = '';
    markSeen(run.vendors.map((v) => v.id));
    if (run.shop) markSeen(run.shop.vendors);
    if (run.phase === 'over' || run.phase === 'won') recordRun(run);
    let main;
    if (ui.cashout) main = cashoutHTML();
    else if (run.phase === 'play' || (ui.anim && run.round)) main = playHTML();
    else if (run.phase === 'select') main = selectHTML();
    else if (run.phase === 'shop') main = shopHTML();
    else if (run.phase === 'over') main = endHTML(false);
    else if (run.phase === 'won') main = endHTML(true);
    const rows = run.phase === 'play' || ui.anim ? 'auto 1fr auto' : 'auto 1fr';
    $app.innerHTML = `${sideHTML()}<main class="main" style="grid-template-rows:${rows}">${main}</main>${sheetHTML()}`;
    document.body.classList.toggle('boss-mode', !!(run.round && run.round.boss));
    if (run.phase === 'won' && !ui.cashout && !ui.celebrated) {
      ui.celebrated = true;
      Sound.play('stageWin');
      FX.fireworks(12, 5000);
      FX.confetti(160);
    }
    updatePreview();
  }

  function setCalc(pts, heat, name) {
    const p = document.getElementById('calc-pts'), h = document.getElementById('calc-heat');
    if (!p) return;
    if (p.textContent !== fmt(pts)) { p.textContent = fmt(pts); bump(p); }
    if (h.textContent !== fmt(heat)) { h.textContent = fmt(heat); bump(h); }
    if (name !== undefined) document.getElementById('hand-name').innerHTML = name;
    h.classList.toggle('hot', heat >= 12);
    h.classList.toggle('blaze', heat >= 50);
    p.classList.toggle('cool', pts >= 150);
  }
  function bump(el) {
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
    setTimeout(() => el.classList.remove('bump'), 120);
  }
  function updatePreview() {
    const run = ui.run;
    if (!run || ui.anim) return;
    document.querySelectorAll('#hand .card.kicker').forEach((c) => c.classList.remove('kicker'));
    if (run.phase !== 'play' || !ui.selected.length) return setCalc(0, 0, '—');
    const sel = run.round.hand.filter((id) => ui.selected.includes(id));
    if (sel.some((id) => LH.isHidden(run, id))) return setCalc(0, 0, '？？？ <small>有蓋著的牌</small>');
    const cards = sel.map((id) => LH.getCard(run, id));
    const ev = LH.evalFor(run, cards);
    // 選了但不會計分的牌稍微變暗，讓玩家知道哪幾張有算到
    const scoring = new Set(ev.scoring.map((c) => c.id));
    for (const c of cards) if (!scoring.has(c.id)) document.querySelector(`#hand [data-id="${c.id}"]`)?.classList.add('kicker');
    const reject = LH.rejectReason(run, ev.hand);
    if (reject) return setCalc(0, 0, `${LH.HAND_BY_ID[ev.hand].name} <small class="warn">✖ ${reject}</small>`);
    let v = LH.handValue(run, ev.hand);
    let note = '';
    // 砍價大媽：出牌時會先降一級
    if (LH.bossActive(run, 'haggle') && v.level > 1) {
      run.handLevels[ev.hand] -= 1;
      v = LH.handValue(run, ev.hand);
      run.handLevels[ev.hand] += 1;
      note = ' <small class="warn">📉 被砍價</small>';
    }
    if (LH.bossActive(run, 'half')) {
      v = { ...v, pts: Math.ceil(v.pts / 2), heat: Math.max(1, Math.ceil(v.heat / 2)) };
      note += ' <small class="warn">🥢 減半</small>';
    }
    setCalc(v.pts, v.heat, `${LH.HAND_BY_ID[ev.hand].name} <small>Lv.${v.level}</small>${note}`);
  }

  // ---------- 出牌動畫 ----------
  function floatText(el, text, kind) {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const f = document.createElement('div');
    f.className = `float ${kind}`;
    f.textContent = text;
    f.style.left = rect.left + rect.width / 2 + 'px';
    f.style.top = rect.top - 10 + 'px';
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 950 / ui.speed);
  }
  function pop(el, cls = 'pop') {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  const moneyEl = () => document.querySelector('.counter.money b');
  function dealSound(n) {
    for (let i = 0; i < Math.min(n, 10); i++) Sound.play('deal', i);
  }

  async function doPlay() {
    const run = ui.run;
    if (ui.busy) return;
    const ids = run.round.hand.filter((id) => ui.selected.includes(id));
    const err = LH.canPlay(run, ids);
    if (err) {
      Sound.play('error');
      return toast(err);
    }
    ui.busy = true;
    ui.menu = null;
    const snap = Object.fromEntries(ids.map((id) => [id, { ...LH.getCard(run, id) }]));
    const handBefore = run.round.hand.filter((id) => !ids.includes(id));
    const scoreBefore = run.round.score;
    const target = run.round.target;
    const vendorsBefore = run.vendors.map((v) => ({ ...v }));
    const res = LH.play(run, ids);
    ui.selected = [];
    ui.anim = { played: ids, hand: handBefore, snap, scoreBefore, vendors: vendorsBefore };
    Sound.play('play');
    render();
    for (const id of res.scoringIds) document.querySelector(`#played [data-id="${id}"]`)?.classList.add('scoring');
    await sleep(420);
    const n = res.steps.length;
    const delay = Math.max(120, 340 - n * 8);
    let step = 0;
    for (const st of res.steps) {
      if (st.kind === 'base') {
        setCalc(st.pts, st.heat, st.text);
        Sound.play('pts', 0);
        FX.burst(document.getElementById('hand-name'), 'gold', 12, 3);
        await sleep(delay);
        continue;
      }
      let el = null;
      if (st.src === 'card') el = document.querySelector(`#played [data-id="${st.ref}"]`);
      else if (st.src === 'held') el = document.querySelector(`#hand [data-id="${st.ref}"]`);
      else if (st.src === 'vendor') el = document.querySelector(`[data-vi="${st.ref}"]`);
      else if (st.src === 'hand') el = document.getElementById('hand-name');
      pop(el);
      floatText(el, st.text, st.kind);
      setCalc(st.pts, st.heat);
      step += 1;
      if (st.kind === 'pts') {
        Sound.play('pts', step);
        FX.burst(el, 'pts', 10, 3.5);
      } else if (st.kind === 'heat') {
        Sound.play('heat', step);
        FX.burst(el, 'heat', 14, 4);
      } else if (st.kind === 'xheat') {
        Sound.play('xheat', step);
        FX.burst(el, 'xheat', 34, 7);
        FX.burst(document.getElementById('calc-heat'), 'xheat', 20, 5);
        FX.shake(6);
        FX.flash('rgba(255,90,50,0.16)');
      } else if (st.kind === 'money') {
        Sound.play('money');
        FX.coins(el, moneyEl(), st.val, () => pop(moneyEl()));
      } else if (st.kind === 'note' && st.reject) {
        Sound.play('dud');
        FX.shake(8);
        FX.banner(`${LH.bossIcon(run)} ${st.text}`, '這一手 0 分', 'boss');
        await sleep(700);
      } else if (st.kind === 'note' && st.burn) {
        Sound.play('xheat', 0);
        FX.burst(el, 'heat', 40, 6);
        el && el.classList.add('burnt');
      } else if (st.kind === 'note' && st.stamp) {
        Sound.play('select');
        FX.burst(el, 'gold', 10, 3);
      } else if (st.kind === 'note') {
        Sound.play(st.text === '再一次！' ? 'select' : 'dud');
      }
      await sleep(delay);
    }
    // 總分爆開
    const mag = Math.min(1, res.total / target);
    const slot = document.getElementById('total-slot');
    if (slot) {
      const cls = res.total >= target ? 'huge' : mag >= 0.4 ? 'big' : '';
      slot.innerHTML = `<div class="total-flash ${cls}">${fmt(res.total)}</div>`;
      FX.burst(slot, mag >= 0.4 ? 'party' : 'gold', 30 + mag * 60, 6 + mag * 5);
    }
    Sound.play('total', mag);
    FX.shake(2 + mag * 9);
    // 分數往上跳
    const scoreEl = document.getElementById('round-score');
    const bar = document.getElementById('score-bar');
    const end = scoreBefore + res.total;
    const t0 = performance.now();
    const dur = FX.power === 'max' ? 1 : 600 / ui.speed;
    await new Promise((resolve) => {
      const tick = (t) => {
        const k = Math.max(0, Math.min(1, (t - t0) / dur));
        const v = Math.round(scoreBefore + (end - scoreBefore) * k);
        if (scoreEl) scoreEl.textContent = fmt(v);
        if (bar) bar.style.width = Math.min(100, (v / target) * 100) + '%';
        k < 1 ? requestAnimationFrame(tick) : resolve();
      };
      requestAnimationFrame(tick);
    });
    if (res.status === 'won') {
      bar && bar.classList.add('full');
      FX.burst(bar, 'party', 40, 6);
      Sound.play('stageWin');
      FX.fireworks(4, 1200);
    }
    await sleep(600);
    // 打出的牌飛走
    document.querySelectorAll('#played .card').forEach((c, i) => {
      c.style.animationDelay = i * 50 + 'ms';
      c.classList.add('leave');
    });
    Sound.play('leave');
    await sleep(380);
    const notes = [];
    if (res.fee) notes.push(`💸 收保護費：-$${res.fee}`);
    if (res.inflated) notes.push(`📈 物價飛漲：目標漲到 ${fmt(res.inflated)}`);
    if (res.burned && res.burned.length) notes.push(`🔥 燒掉了 ${res.burned.length} 張牌`);
    if (res.melted) notes.push('🍦 霜淇淋融光了');
    if (res.dragonReset) notes.push('🐉 打出高牌，舞龍舞獅歸零');
    if (res.dartsReset) notes.push('🎯 換牌型了，射飛鏢歸零');
    if (res.haggled) notes.push(`📉 被砍價：${LH.HAND_BY_ID[res.haggled].name}降到 Lv.${run.handLevels[res.haggled]}`);
    if (res.shuffled) notes.push('🌪️ 大風吹！攤販換位置了');
    if (res.alien) notes.push(`👽 外星人娃娃：${LH.HAND_BY_ID[res.alien.hand].name}先升了 ${res.alien.n} 級`);
    if (res.sucked && res.sucked.length) notes.push(`🦟 蚊子吸掉了 ${res.sucked.length} 張貼紙`);
    if (res.gilded) notes.push(`💍 ${res.gilded.length} 張人頭牌貼上「金」`);
    if (res.fizzled) notes.push('🥤 彈珠汽水喝完了');
    if (res.mirrored) notes.push('🪞 鏡子攤複製了一張牌');
    if (res.brokered) notes.push(`🕶️ 黑市掮客收走了 6，換到「${LH.ITEM_BY_ID[res.brokered].name}」`);
    if (res.stampGifts && res.stampGifts.length) notes.push(`🟢 集點卡集滿！送你 ${res.stampGifts.map((g) => LH.ITEM_BY_ID[g].name).join('、')}`);
    if (res.stampCash) notes.push(`🟢 集點卡集滿！道具欄滿了，換成 $${res.stampCash}`);
    if (notes.length) toast(notes.join('　'));
    if (res.ratLost && res.ratLost.length) {
      const names = res.ratLost.map((id) => { const c = snapOrCard(id); return `${LH.SUIT_SYMBOL[c.suit]}${LH.rankLabel(c.rank)}`; });
      toast(`🐀 老鼠叼走了 ${names.join('、')}`);
    }
    ui.anim = null;
    if (res.status === 'won') ui.cashout = LH.cashOut(run);
    ui.busy = false;
    render();
    save();
    if (res.orderDone) {
      const o = LH.ORDER_BY_ID[res.orderDone.id];
      const box = document.getElementById('order-box');
      Sound.play('magic');
      FX.burst(box || document.querySelector('.logo'), 'gold', 36, 6);
      if (res.status !== 'won') FX.banner(`${o.icon} 點單完成！`, `${o.who}很滿意，過關時 +$${o.reward}`);
    }
    if (res.saved) FX.banner('🛟 救生圈救了你！', '分數有目標的 1/3，這關算過', '');
    if (res.status === 'won') celebrateCashout();
    else if (res.status === 'lost') {
      Sound.play('lose');
      FX.flash('rgba(10,0,30,0.6)', 900);
    } else dealSound((res.drawn || []).length);
  }

  function celebrateCashout() {
    FX.rain(50);
    document.querySelectorAll('.cash-line').forEach((line, i) => {
      setTimeout(() => {
        Sound.play('money');
        FX.coins(line, moneyEl(), 2, () => pop(moneyEl()));
      }, 200 + i * 160);
    });
  }
  const snapOrCard = (id) => LH.getCard(ui.run, id);

  // ---------- 對話框 ----------
  function showModal(html) {
    $modal.innerHTML = `<div class="panel modal-body">${html}<div style="text-align:right;margin-top:14px"><button class="btn primary" data-act="close-modal">關閉</button></div></div>`;
    $modal.classList.remove('hidden');
  }
  function closeModal() {
    $modal.classList.add('hidden');
    $modal.innerHTML = '';
  }
  // ---------- 設定 ----------
  const POWER_MODES = [
    { id: 'normal', icon: '🏮', name: '正常', desc: '特效全開：火星、燈籠搖晃、手牌浮動都有。最耗電。' },
    { id: 'half', icon: '🔋', name: '半省電', desc: '平常畫面靜止，火星減量，停手幾秒後就不再重畫。出牌、計分、過關的特效照舊。' },
    { id: 'max', icon: '🌙', name: '最省電', desc: '特效全關：沒有火星、動畫、震動和閃光，只留分數和文字提示。' },
  ];
  function settingsModal() {
    const rows = POWER_MODES.map((m) => {
      const on = FX.power === m.id;
      return `<button class="power-opt ${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="set-power" data-mode="${m.id}"><span class="power-icon">${m.icon}</span><span><b>${m.name}</b><small>${m.desc}</small></span><span class="power-check">${on ? '✔' : ''}</span></button>`;
    });
    showModal(`<h2>⚙️ 設定</h2>
      <h3 class="set-head">省電模式</h3>
      <div class="power-list" role="radiogroup" aria-label="省電模式">${rows.join('')}</div>
      <p class="set-note">半省電和最省電在切到別的 App 時，也會停掉遊戲音樂。設定只記在這台裝置上。</p>`);
  }

  function handsModal() {
    const run = ui.run;
    const counts = run.stats.handCounts || {};
    const rows = LH.HANDS.map((h) => {
      if (!LH.handVisible(run, h.id)) return `<tr class="hidden-hand"><td>？？？</td><td class="lv">—</td><td colspan="3" style="color:var(--muted);font-size:13px">隱藏牌型：一般的牌湊不出來，打出一次才會出現</td></tr>`;
      const v = LH.handValue(run, h.id);
      return `<tr><td>${h.name}</td><td class="lv">Lv.${v.level}</td><td><b style="color:var(--pts)">${v.pts}</b> × <b style="color:var(--heat)">${v.heat}</b></td><td class="played-count">${counts[h.id] || 0} 次</td><td style="color:var(--muted);font-size:13px">升級 +${h.lvPts} / +${h.lvHeat}</td></tr>`;
    });
    showModal(`<h2>牌型表</h2><table class="hand-table"><tr><th>牌型</th><th>等級</th><th>點數 × 熱度</th><th>本局打過</th><th></th></tr>${rows.join('')}</table>
      <p style="color:var(--muted);font-size:13px">每張計分的牌另外加上自己的點數：2～10 照牌面，J/Q/K 是 10，A 是 11。</p>`);
  }
  function deckModal() {
    const run = ui.run;
    const r = run.round;
    const inPile = r ? new Set(r.drawPile) : null;
    const rows = LH.SUITS.map((s) => {
      const cards = run.deck.filter((c) => c.suit === s).sort((a, b) => b.rank - a.rank);
      return `<div class="deck-row">${cards.map((c) => cardHTML(c, { mini: true, gone: inPile && !inPile.has(c.id) })).join('')}</div>`;
    });
    const note = r ? `牌堆還有 ${r.drawPile.length} 張（變暗的是本關已經抽出的牌）` : `牌組共 ${run.deck.length} 張`;
    showModal(`<h2>牌組</h2><p style="color:var(--muted)">${note}</p><div class="deck-grid">${rows.join('')}</div>`);
  }
  function rulesModal() {
    const stickers = Object.values(LH.STICKERS).map((s) => `<span class="sticker" style="position:static;display:inline-flex;background:${s.color}">${s.name}</span> ${s.desc}`).join('<br>');
    const stamps = Object.values(LH.STAMPS).map((s) => `<span class="stamp" style="position:static;display:inline-flex;--c:${s.color}">${s.name}</span> ${s.label}：${s.desc}`).join('<br>');
    showModal(`<h2>玩法說明</h2>
      <div class="how" style="max-width:none;color:var(--ink)">
      <p>🎯 <b>目標</b>：每一關要在出牌次數用完前，讓累積分數達到目標。每晚有三關：開攤、人潮、地頭蛇。地頭蛇會帶來特殊規則。撐過第 ${LH.FINAL_NIGHT} 夜就贏了。</p>
      <p>🃏 <b>出牌</b>：從手上選 1～5 張打出，系統會判定牌型。每關預設 ${LH.CONFIG.plays} 次出牌、${LH.CONFIG.swaps} 次換牌，手牌 ${LH.CONFIG.handSize} 張。</p>
      <p>🔥 <b>分數</b> = 點數 × 熱度。順序是：牌型基礎值 → 計分牌由左到右（牌面點數、貼紙、相關攤販）→ 留在手上的牌 → 攤販由左到右。所以「+熱度」的攤販放在「×熱度」的左邊會更划算。</p>
      <p>🏪 <b>攤販</b>：常駐夥伴，最多 ${LH.CONFIG.vendorSlots} 個。點一下可以賣掉或左右移動。</p>
      <p>📖 <b>祕方</b>：讓某個牌型升級。🍡 <b>小吃</b>：出牌時先選好手牌再使用，可以貼貼紙、換花色、刪牌或複製牌。🎫 <b>票券</b>：商圈發的各種券，一次性效果，像刮刮樂、延長營業券、雙胞胎券。</p>
      <p>🧾 <b>客人點單</b>：每關有一位客人點單（例如「打出一手同花」），達成後過關時多拿錢。</p>
      <p>🎲 <b>夜市奇遇</b>：離開商店後有機會遇到小事件，自己決定要不要冒險。</p>
      <p>😈 <b>地頭蛇</b>：每晚第三關，共 ${LH.BOSSES.filter((b) => !b.final).length} 種，各有各的狠法。規則越狠的目標越低（🎯 一翻兩瞪眼只能出 1 手，但目標只有一半）；沒什麼規則的目標就特別高（🌀 颱風夜）。開始前就看得到今晚是誰，先買對的攤販、留對的道具。</p>
      <p>🐲 <b>大頭目</b>：第 ${LH.FINAL_NIGHT} 夜的地頭蛇換成 ${LH.BOSSES.filter((b) => b.final).length} 個大頭目之一（角頭老大、夜市大停電、都更拆遷、鐵捲門、物價飛漲），過關獎金 $${LH.STAGES[2].finalReward}。無盡模式每 ${LH.FINAL_NIGHT} 夜再來一次，其他夜晚的地頭蛇一次帶兩條規則。</p>
      <p>🤝 <b>對付地頭蛇</b>：開始前可以花錢「打點關係」換一個（每晚一次），或用 🧑‍💼 里長伯、📝 陳情書讓規則失效。</p>
      <p>⭐ <b>名店</b>：商店偶爾會出現名店攤販，貴 $${LH.STAR.price}，但計分時再 ×${LH.STAR.x} 熱度。</p>
      <p>⏭ <b>跳過關卡</b>：開攤、人潮兩關可以不打，直接拿一個「好康」（現金、免費攤販、名店週、老字號登門……）。跳過就沒有過關獎金，也不會逛商店。</p>
      <p>🛒 <b>攤車</b>：開新局時選一台攤車，每台的起始牌組或規則都不一樣，紀錄分開算。</p>
      <p>🏆 <b>老字號</b>：最稀有的攤販，商店不會賣，只會從好康「老字號登門」或奇遇「老攤主退休」拿到。</p>
      <p>⇤ ⇥ <b>計分順序</b>：打出的牌由左到右計分。選一張（或幾張）牌按 ⇤ 移到手牌最左、⇥ 移到最右，就能決定誰先算。像 🍉 西瓜汁攤再觸發第一張、🧓 回頭客再觸發最後一張；×熱度的貼紙牌放越右邊越划算。</p>
      <p>📚 <b>圖鑑</b>：攤販依流派（同花、對子、順子、人頭牌、賺錢……）分組，附上組牌建議；在商店看過的攤販才會解鎖。</p>
      <p>💰 <b>經濟</b>：過關拿獎金，每剩一次出牌多 $1；分數超過目標兩倍再多 $2。過關時身上每有 $${LH.INTEREST.per} 再給 $1 <b>利息</b>（最多 $${LH.INTEREST.cap}，買「定存帳戶」可以提高），所以存錢也是一種策略。</p>
      <p>🔧 <b>升級</b>：商店每晚有一個限定升級。有些升級有第二階（例如加開一攤 → 二號攤位），買過第一階才會出現。</p>
      <p>🕶️ <b>黑市貨</b>：福袋裡偶爾會有，效果很強但有代價，像「孤注一擲」（一個攤販變名店，其他全部收掉）、「違建」（攤販欄 +1、手牌 -1）。買「黑市門路」升級後更常出現。</p>
      <p>🖐️ <b>隱藏牌型</b>：五條、同花葫蘆、同花五條用一般的牌湊不出來，要靠影印機、雙胞胎券、換花色的小吃改造牌組。打出一次之後才會出現在牌型表，商店也才會賣它的祕方。</p>
      <p>📈 <b>夜市等級</b>：每台攤車分開算。用一台攤車贏一局，就解鎖它的下一級（最高 ${LH.LEVELS.length} 級），越高越難：${LH.LEVELS.slice(1).map((l) => `${l.lv}. ${l.name}`).join('、')}。</p>
      <p>🏅 <b>成就</b>：共 ${LH.ACHIEVEMENTS.length} 個，記在這台裝置上。有些成就會解鎖新攤車（雙色、素人、亂數、均分）。</p>
      <p><b>貼紙</b>（一張牌一個）<br>${stickers}</p>
      <p><b>印章</b>（和貼紙分開，可以同時有）<br>${stamps}</p>
      <p>👆 <b>選牌</b>：點一下選一張；按住後滑過其他牌，可以一次選好幾張。從已選的牌開始滑，就是一次取消。</p>
      <p>⌨️ 快捷鍵：Enter 出牌、X 換牌、1～9 選牌、Esc 取消選取、F 全螢幕</p>
      <p class="version" style="text-align:right">燈籠牌局 v${LH.VERSION}・${LH.VERSION_DATE}</p></div>`);
  }

  function achievementsModal() {
    const have = loadAch();
    const life = loadJSON(LIFE_KEY);
    const rows = LH.ACHIEVEMENTS.map((a) => {
      const done = !!have[a.id];
      const cart = LH.CARTS.find((c) => c.unlock === a.id);
      const unlock = cart ? `<small class="ach-unlock">解鎖 ${cart.icon} ${cart.name}</small>` : '';
      return `<div class="ach ${done ? 'done' : ''}"><span class="ach-icon">${done ? a.icon : '🔒'}</span><div><b>${a.name}</b><p>${esc(a.desc)}</p>${unlock}</div></div>`;
    });
    const got = LH.ACHIEVEMENTS.filter((a) => have[a.id]).length;
    showModal(`<h2>🏅 成就 <small style="color:var(--muted);font-size:15px">${got} / ${LH.ACHIEVEMENTS.length}</small></h2>
      <p style="color:var(--muted);font-size:13px">累計：打出 ${fmt(life.cards || 0)} 張牌、換掉 ${fmt(life.swaps || 0)} 張、擺平 ${life.bosses || 0} 個地頭蛇、用掉 ${life.black || 0} 個黑市貨</p>
      <div class="ach-grid">${rows.join('')}</div>`);
  }

  function collectionModal() {
    const groups = Object.keys(LH.TAGS).map((t) => {
      const list = LH.VENDORS.filter((d) => d.tags[0] === t);
      if (!list.length) return '';
      const rows = list.map((d) => {
        if (!seen.has(d.id)) return `<div class="col-item unknown"><span class="ci-icon">❔</span><div><b>？？？</b><small>${LH.RARITY_NAME[d.rarity]}</small><p>${d.rarity === 4 ? '老字號：要從好康或奇遇才拿得到' : '還沒在商店遇過'}</p></div></div>`;
        const v = { id: d.id, n: d.init || 0 };
        const also = d.tags.slice(1).map((x) => LH.TAGS[x]).join('、');
        return `<div class="col-item r${d.rarity}"><span class="ci-icon">${d.icon}</span><div><b>${d.name}</b><small>${LH.RARITY_NAME[d.rarity]}・$${d.price}${also ? `・也適合${also}` : ''}</small><p>${esc(vendorDesc(v))}</p></div></div>`;
      });
      const found = list.filter((d) => seen.has(d.id)).length;
      return `<h3 class="col-head">${LH.TAGS[t]} <small>${found} / ${list.length}</small></h3><p class="col-tip">💡 ${esc(LH.TAG_TIPS[t])}</p><div class="col-grid">${rows.join('')}</div>`;
    });
    const total = LH.VENDORS.filter((d) => seen.has(d.id)).length;
    const achGot = LH.ACHIEVEMENTS.filter((a) => loadAch()[a.id]).length;
    showModal(`<h2>📚 攤販圖鑑 <small style="color:var(--muted);font-size:15px">已發現 ${total} / ${LH.VENDORS.length}</small></h2>
      <button class="btn small gold" data-act="achievements">🏅 成就 ${achGot} / ${LH.ACHIEVEMENTS.length}</button>
      <p style="color:var(--muted);font-size:13px">依主要流派分組，附上組牌建議。在商店看過或擁有過的攤販才會顯示。</p>${groups.join('')}`);
  }

  // ---------- 操作 ----------
  function startNew(cart, level) {
    const seed = ui.pendingSeed && ui.pendingSeed.trim() ? ui.pendingSeed.trim().toUpperCase() : undefined;
    ui.pendingSeed = '';
    ui.picker = false;
    ui.recordedKey = null;
    ui.run = LH.newRun(seed, cart, level);
    ui.selected = [];
    ui.menu = null;
    ui.cashout = null;
    save();
    render();
  }
  function result(res, okText, sound, el) {
    if (res && res.error) {
      Sound.play('error');
      toast(res.error);
    } else {
      if (okText) toast(okText);
      if (sound) Sound.play(sound);
      if (el) FX.burst(el, 'gold', 22, 5);
    }
    save();
    render();
  }

  // on = true 選取、false 取消；回傳是否真的有改變
  function setCard(id, on, quietLimit) {
    const i = ui.selected.indexOf(id);
    if (!on) {
      if (i < 0) return false;
      if (ui.run && ui.run.round && id === LH.lockedCard(ui.run)) {
        if (!quietLimit) toast('🔒 鐵捲門鎖住的牌不能取消');
        return false;
      }
      ui.selected.splice(i, 1);
      Sound.play('deselect');
    } else {
      if (i >= 0) return false;
      if (ui.selected.length >= LH.CONFIG.maxSelect) {
        if (!quietLimit) {
          Sound.play('error');
          toast(`最多選 ${LH.CONFIG.maxSelect} 張`);
        }
        return false;
      }
      ui.selected.push(id);
      Sound.play('select');
    }
    const el = document.querySelector(`#hand [data-id="${id}"]`);
    if (el) {
      el.classList.toggle('selected', on);
      if (on && el.animate && !FX.reduce) el.animate([{ scale: 1 }, { scale: 1.08 }, { scale: 1 }], { duration: 180, easing: 'ease-out' });
    }
    // Android 手機輕震一下（iPhone 不支援，會自動略過）
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(on ? 8 : 4);
    updatePreview();
    return true;
  }
  function toggleCard(id) {
    setCard(id, !ui.selected.includes(id));
  }

  // ---------- 按住滑過去連續選牌（滑鼠、觸控都可以） ----------
  // 第一張決定模式：它原本沒選就一路「選取」，原本有選就一路「取消」
  let drag = null;
  const canPick = () => ui.run && ui.run.phase === 'play' && !ui.busy && !ui.cashout;
  const handCardAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return el && el.closest && el.closest('#hand .card');
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const card = e.target.closest && e.target.closest('#hand .card');
    if (!card || !canPick()) return;
    e.preventDefault();
    if (card.hasPointerCapture && card.hasPointerCapture(e.pointerId)) card.releasePointerCapture(e.pointerId);
    const id = Number(card.dataset.id);
    drag = { pointerId: e.pointerId, on: !ui.selected.includes(id), seen: new Set([id]), warned: false, x: e.clientX, y: e.clientY };
    if (!setCard(id, drag.on, false) && drag.on) drag.warned = true;
    document.body.classList.add('dragging');
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId || !canPick()) return;
    // 滑很快時兩次事件之間可能跳過一整張牌，所以沿路每 8px 補檢查一次
    const x0 = drag.x, y0 = drag.y, x1 = e.clientX, y1 = e.clientY;
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8));
    for (let k = 1; k <= steps; k++) {
      const card = handCardAt(x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps);
      if (!card) continue;
      const id = Number(card.dataset.id);
      if (drag.seen.has(id)) continue;
      drag.seen.add(id);
      // 滿 5 張時只提醒一次，不要一路叫
      const changed = setCard(id, drag.on, drag.warned);
      if (!changed && drag.on && !ui.selected.includes(id)) drag.warned = true;
    }
    drag.x = x1;
    drag.y = y1;
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag = null;
    document.body.classList.remove('dragging');
  };
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);

  // ---------- 全螢幕 ----------
  const rootEl = document.documentElement;
  const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  const fsApi = () => !!(rootEl.requestFullscreen || rootEl.webkitRequestFullscreen);
  const standalone = () => window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
  const fsLabel = () => (fsElement() ? '🗗 退出全螢幕' : '⛶ 全螢幕');
  // 已經是從主畫面打開（本來就全螢幕）就不用顯示按鈕
  function fsButtonHTML(cls = 'btn ghost', style = '') {
    if (standalone()) return '';
    return `<button class="${cls}" data-act="fullscreen" ${style ? `style="${style}"` : ''}>${fsLabel()}</button>`;
  }
  function toggleFullscreen() {
    if (fsElement()) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else if (fsApi()) {
      const req = rootEl.requestFullscreen || rootEl.webkitRequestFullscreen;
      const p = req.call(rootEl, { navigationUI: 'hide' });
      if (p && p.catch) p.catch(() => toast('瀏覽器不允許全螢幕'));
    } else {
      // iPhone 的 Safari 不支援網頁全螢幕，改用「加入主畫面」
      showModal(`<h2>⛶ 全螢幕</h2>
        <div class="how" style="max-width:none;color:var(--ink)">
        <p>iPhone 的瀏覽器不讓網頁直接全螢幕，可以把遊戲加到主畫面：</p>
        <p>1. 點 Safari 下方（或上方）的 <b>分享</b> 按鈕<br>2. 選 <b>加入主畫面</b><br>3. 之後從主畫面的 🏮 燈籠牌局 打開，就是全螢幕</p>
        <p style="color:var(--muted)">從主畫面打開的版本和瀏覽器裡的存檔是分開的。</p></div>`);
    }
  }
  const onFsChange = () => document.querySelectorAll('[data-act="fullscreen"]').forEach((b) => (b.textContent = fsLabel()));
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  const actions = {
    new(el) {
      ui.celebrated = false;
      startNew(el && el.dataset.cart, el && Number(el.dataset.lv));
      Sound.play('start');
    },
    'pick-cart'() {
      const input = document.getElementById('seed-input');
      if (input) ui.pendingSeed = input.value;
      if (ui.run && ['over', 'won'].includes(ui.run.phase)) { save(); ui.run = null; }
      ui.picker = true;
      ui.cashout = null;
      render();
    },
    'cart-lv'(el) {
      const id = el.dataset.cart;
      const maxLv = (loadRecords()[id] || {}).lv || 1;
      ui.cartLv[id] = Math.max(1, Math.min(maxLv, (ui.cartLv[id] || maxLv) + Number(el.dataset.d)));
      render();
    },
    achievements: achievementsModal,
    'picker-back'() {
      ui.picker = false;
      render();
    },
    skip() {
      const run = ui.run;
      const res = LH.skipStage(run);
      if (res.error) return result(res);
      save();
      render();
      const p = LH.PERK_BY_ID[res.perk];
      Sound.play(res.money ? 'money' : 'magic');
      FX.banner(`⏭ 跳過！${p.icon} ${p.name}`, res.text);
      FX.confetti(30);
      if (res.money) FX.coins(document.querySelector('.stage-card.current') || document.querySelector('.logo'), moneyEl(), Math.min(10, res.money), () => pop(moneyEl()));
    },
    shift(el) {
      if (ui.busy) return;
      const run = ui.run;
      const ids = run.round.hand.filter((id) => ui.selected.includes(id));
      const res = LH.moveCards(run, ids, Number(el.dataset.dir));
      if (res.error) return result(res);
      Sound.play('deal', 0);
      save();
      render();
      for (const id of ids) pop(document.querySelector(`#hand [data-id="${id}"]`));
    },
    collection: collectionModal,
    continue() {
      ui.run = loadSave();
      ui.selected = [];
      ui.cashout = null;
      render();
    },
    title() {
      if (ui.busy) return;
      save();
      ui.run = null;
      ui.cashout = null;
      ui.picker = false;
      render();
    },
    'start-stage'() {
      const run = ui.run;
      LH.startStage(run);
      ui.selected = [];
      save();
      render();
      const info = LH.stageInfo(run);
      if (info.boss) {
        Sound.play('boss');
        FX.shake(8);
        FX.banner(`${LH.bossIcon(run)} ${LH.bossFinal(run) ? '大頭目・' : ''}${LH.bossName(run)}`, LH.bossText(run), 'boss');
      } else {
        Sound.play('start');
        FX.banner(`第 ${run.night} 夜・${info.name}`, `目標 ${fmt(info.target)} 分`);
      }
      setTimeout(() => dealSound(run.round ? run.round.hand.length : 0), 150);
      if (run.round && run.round.notes && run.round.notes.length) {
        setTimeout(() => {
          toast(run.round.notes.join('　'));
          Sound.play('magic');
          document.querySelectorAll('.slots .vendor').forEach((v) => FX.burst(v, 'gold', 8, 3));
        }, 1100);
      }
      if (run.round && run.round.pickled.length) {
        setTimeout(() => {
          for (const id of run.round.pickled) {
            const c = document.querySelector(`#hand [data-id="${id}"]`);
            if (c) { FX.burst(c, 'party', 18, 4); pop(c); }
          }
          Sound.play('magic');
          toast('🥒 醬菜攤幫你醃了一張牌');
        }, 700);
      }
    },
    event(el) {
      const run = ui.run;
      const ev = LH.EVENT_BY_ID[run.event];
      const res = LH.resolveEvent(run, Number(el.dataset.idx));
      if (res.error) return result(res);
      save();
      render();
      FX.banner(`${ev.icon} ${ev.name}`, res.text, res.good ? '' : 'boss');
      if (res.good) {
        Sound.play(res.money ? 'money' : 'magic');
        FX.confetti(40);
        if (res.money) FX.coins(document.querySelector('.stage-card.current') || document.querySelector('.logo'), moneyEl(), Math.min(10, res.money), () => pop(moneyEl()));
      } else Sound.play(res.choice === 0 ? 'dud' : 'click');
    },
    card(el) {
      if (ui.busy) return;
      toggleCard(Number(el.dataset.id));
    },
    play: doPlay,
    swap() {
      if (ui.busy) return;
      const lk = LH.lockedCard(ui.run);
      const res = LH.swap(ui.run, ui.selected.filter((id) => id !== lk));
      if (!res.error) {
        ui.selected = [];
        Sound.play('leave');
        setTimeout(() => dealSound(res.drawn.length), 120);
      }
      result(res, res.leveled ? `🍖 回鍋肉：${LH.HAND_BY_ID[res.leveled].name}升級了` : null);
      if (res.money) {
        Sound.play('money');
        const d = [...document.querySelectorAll('.slots .vendor')].find((el) => el.querySelector('.icon')?.textContent === '🛵');
        FX.coins(d || document.querySelector('.logo'), moneyEl(), res.money, () => pop(moneyEl()));
      }
    },
    sort(el) {
      if (ui.busy) return;
      LH.sortHand(ui.run, el.dataset.mode);
      render();
    },
    vendor(el) {
      if (ui.busy) return;
      const idx = Number(el.dataset.idx);
      ui.menu = ui.menu && ui.menu.type === 'vendor' && ui.menu.idx === idx ? null : { type: 'vendor', idx };
      render();
    },
    item(el) {
      if (ui.busy) return;
      const idx = Number(el.dataset.idx);
      ui.menu = ui.menu && ui.menu.type === 'item' && ui.menu.idx === idx ? null : { type: 'item', idx };
      render();
    },
    'sell-vendor'(el) {
      ui.menu = null;
      const v = document.querySelector(`[data-vi="${el.dataset.idx}"]`);
      const res = LH.sellVendor(ui.run, Number(el.dataset.idx));
      result(res, res.toll ? null : res.text || '賣掉了', 'sell', v);
      if (res.toll) {
        Sound.play('magic');
        FX.banner('🏚️ 地頭蛇收下攤位了', '你的牌恢復計分');
      }
    },
    'move-vendor'(el) {
      const idx = Number(el.dataset.idx), dir = Number(el.dataset.dir);
      LH.moveVendor(ui.run, idx, dir);
      const j = Math.max(0, Math.min(ui.run.vendors.length - 1, idx + dir));
      ui.menu = { type: 'vendor', idx: j };
      save();
      render();
    },
    'use-item'(el) {
      const run = ui.run;
      const res = LH.useItem(run, Number(el.dataset.idx), run.round ? run.round.hand.filter((id) => ui.selected.includes(id)) : []);
      const target = document.querySelector(`[data-ii="${el.dataset.idx}"]`);
      const touched = res.error ? [] : res.item === 'groupbuy' ? run.round.hand.slice()
        : [...(res.added || []), ...(run.round ? run.round.hand.filter((id) => ui.selected.includes(id)) : [])];
      if (!res.error) {
        ui.menu = null;
        ui.selected = [];
      }
      result(res, res.text, 'magic', target);
      if (!res.error) {
        FX.flash('rgba(180,140,255,0.18)');
        for (const id of touched) {
          const c = document.querySelector(`#hand [data-id="${id}"]`);
          if (c) { FX.burst(c, 'party', 20, 4); pop(c); }
        }
        if (LH.ITEM_BY_ID[res.item].type === 'fortune') FX.burst(document.getElementById('hand-name') || document.querySelector('.logo'), 'gold', 30, 5);
        if (res.money || res.item === 'redpacket') FX.coins(target || document.querySelector('.logo'), moneyEl(), Math.min(12, res.money || 6), () => pop(moneyEl()));
        if (res.prize) {
          const title = { big: '🎫 大獎！', small: '🎫 小獎', none: '🎫 銘謝惠顧' }[res.prize];
          FX.banner(title, res.text, res.prize === 'none' ? 'boss' : '');
          if (res.prize === 'big') FX.fireworks(3, 900);
          if (res.prize === 'none') Sound.play('dud');
        }
        if (res.vendor !== undefined) {
          const v = document.querySelector(`[data-vi="${res.vendor}"]`);
          if (v) { FX.burst(v, 'gold', 30, 5); pop(v); }
        }
      }
    },
    'sell-item'(el) {
      ui.menu = null;
      const it = document.querySelector(`[data-ii="${el.dataset.idx}"]`);
      result(LH.sellItem(ui.run, Number(el.dataset.idx)), '賣掉了', 'sell', it);
    },
    bribe(el) {
      const res = LH.bribeBoss(ui.run);
      result(res, null, res.error ? null : 'money');
      if (!res.error) {
        FX.banner(`🤝 ${LH.bossIcon(ui.run)} ${LH.bossName(ui.run)}`, res.text, LH.bossHard(ui.run) ? 'boss' : '');
        FX.burst(document.querySelector('.stage-card:last-child') || document.querySelector('.logo'), 'gold', 30, 5);
      }
    },
    'cashout-next'() {
      ui.cashout = null;
      render();
    },
    'buy-vendor'(el) { result(LH.buyVendor(ui.run, Number(el.dataset.idx)), null, 'buy', el.closest('.offer')); },
    'buy-item'(el) { result(LH.buyItem(ui.run, Number(el.dataset.idx)), null, 'buy', el.closest('.offer')); },
    'buy-pack'(el) {
      const off = el.closest('.offer');
      const res = LH.buyPack(ui.run);
      result(res, null, 'magic', off);
      if (!res.error) {
        FX.flash('rgba(255,90,60,0.2)');
        document.querySelectorAll('.pack-choices .offer').forEach((o) => FX.burst(o, 'party', 16, 4));
      }
    },
    'pack-choose'(el) { result(LH.choosePack(ui.run, Number(el.dataset.idx)), null, Number(el.dataset.idx) >= 0 ? 'buy' : 'click', el); },
    'buy-upgrade'(el) {
      const off = el.closest('.offer');
      result(LH.buyUpgrade(ui.run), '升級完成！', 'magic', off);
    },
    reroll() {
      const res = LH.reroll(ui.run);
      result(res, null, 'reroll');
      if (!res.error) document.querySelectorAll('.shop-row .offer').forEach((o, i) => { o.style.animationDelay = i * 50 + 'ms'; o.classList.add('reroll-in'); });
    },
    'toggle-sfx'() {
      Sound.setSfx(!Sound.sfxOn);
      Sound.play('click');
      render();
    },
    'toggle-music'() {
      Sound.setMusic(!Sound.musicOn);
      render();
    },
    'leave-shop'() {
      ui.menu = null;
      LH.leaveShop(ui.run);
      save();
      render();
    },
    endless() {
      ui.celebrated = false;
      LH.continueEndless(ui.run);
      save();
      render();
    },
    settings: settingsModal,
    'set-power'(el) {
      FX.setPower(el.dataset.mode);
      settingsModal();
    },
    hands: handsModal,
    deck: deckModal,
    rules: rulesModal,
    speed() {
      ui.speed = ui.speed === 1 ? 2 : ui.speed === 2 ? 4 : 1;
      localStorage.setItem('lanternhand.speed', ui.speed);
      render();
    },
    'close-modal': closeModal,
    fullscreen: toggleFullscreen,
    'side-menu'() {
      ui.sideMenu = !ui.sideMenu;
      document.querySelector('.side-buttons')?.classList.toggle('open', ui.sideMenu);
      document.querySelector('.menu-toggle')?.classList.toggle('on', ui.sideMenu);
    },
    'close-sheet'() {
      ui.menu = null;
      render();
    },
    noop() {},
  };

  const SELF_SOUND = new Set(['card', 'play', 'swap', 'new', 'start-stage', 'event', 'buy-vendor', 'buy-item', 'buy-pack', 'buy-upgrade', 'pack-choose', 'reroll', 'bribe', 'sell-vendor', 'sell-item', 'use-item', 'toggle-sfx', 'noop', 'skip', 'shift']);

  // 手牌 3D 傾斜與反光
  let tilted = null;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const card = e.target.closest && e.target.closest('#hand .card, .offer .vendor, .offer .item, .slots .vendor');
    if (tilted && tilted !== card) {
      tilted.style.removeProperty('--rx');
      tilted.style.removeProperty('--ry');
      tilted = null;
    }
    if (!card || FX.reduce) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--rx', `${(0.5 - y) * 18}deg`);
    card.style.setProperty('--ry', `${(x - 0.5) * 22}deg`);
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
    tilted = card;
  });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (e.target === $modal) return closeModal();
    if (ui.sideMenu && (!el || el.dataset.act !== 'side-menu')) actions['side-menu']();
    if (!el) {
      if (ui.menu) {
        ui.menu = null;
        render();
      }
      return;
    }
    e.stopPropagation();
    if (el.dataset.act === 'card') return; // 手牌由按住／滑動處理
    if (!SELF_SOUND.has(el.dataset.act)) Sound.play('click');
    const fn = actions[el.dataset.act];
    if (fn) fn(el);
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    const run = ui.run;
    if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) return toggleFullscreen();
    if (e.key === 'Escape') {
      if (!$modal.classList.contains('hidden')) return closeModal();
      ui.selected = [];
      ui.menu = null;
      if (run) render();
      return;
    }
    if (!run || run.phase !== 'play' || ui.busy || ui.cashout) return;
    if (e.key === 'Enter') doPlay();
    else if (e.key.toLowerCase() === 'x') actions.swap();
    else if (/^[1-9]$/.test(e.key)) {
      const id = run.round.hand[Number(e.key) - 1];
      if (id !== undefined) toggleCard(id);
    }
  });

  sheetQuery.addEventListener('change', () => {
    if (!ui.busy) render();
  });

  render();
  window.__lanternUI = ui; // 方便除錯
})();
