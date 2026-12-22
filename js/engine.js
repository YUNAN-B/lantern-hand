// 燈籠牌局 Lantern Hand — 規則引擎（不碰 DOM，可在 Node 測試）
(function (root) {
  const LH = (root.LH = root.LH || {});
  const C = () => LH.CONFIG;

  // ---------- 亂數（可重現，狀態存在 run 裡方便存檔） ----------
  function rand(run) {
    let t = (run.rng = (run.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const randInt = (run, lo, hi) => lo + Math.floor(rand(run) * (hi - lo + 1));
  const pick = (run, arr) => arr[Math.floor(rand(run) * arr.length)];
  function shuffle(run, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand(run) * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function seedFrom(str) {
    let h = 2166136261;
    for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h | 0;
  }

  // ---------- 卡牌 ----------
  const cardPoints = (rank) => (rank === 14 ? 11 : rank >= 10 ? 10 : rank);
  const rankLabel = (rank) => LH.RANK_LABEL[rank] || String(rank);
  const isFace = (rank) => rank >= 11 && rank <= 13;
  const getCard = (run, id) => run.deck.find((c) => c.id === id);
  // 「彩」貼紙算任何花色；mix（綜合果汁）時同顏色的花色算同一種
  const redSuit = (s) => s === 'H' || s === 'D';
  const suitIs = (card, s, mix) => card.sticker === 'rainbow' || card.suit === s || (!!mix && redSuit(card.suit) === redSuit(s));
  const isRed = (card) => redSuit(card.suit);

  function makeDeck(run) {
    const deck = [];
    for (const suit of LH.SUITS) for (let r = 2; r <= 14; r++) deck.push({ id: run.nextId++, rank: r, suit, sticker: null, stamp: null });
    return deck;
  }

  // ---------- 牌型判定 ----------
  function evaluateHand(cards, opts = {}) {
    const n = cards.length;
    if (!n) return null;
    const byRank = new Map();
    for (const c of cards) byRank.set(c.rank, [...(byRank.get(c.rank) || []), c]);
    const groups = [...byRank.values()].sort((a, b) => b.length - a.length || b[0].rank - a[0].rank);
    const sizes = groups.map((g) => g.length);
    // 一般要 5 張；有拼圖攤時 4 張就算
    const need = opts.four ? 4 : 5;
    const flush = n >= need && LH.SUITS.some((s) => cards.filter((c) => suitIs(c, s, opts.mix)).length >= need);
    let straight = false;
    if (n >= need) {
      const rs = new Set(cards.map((c) => c.rank));
      if (rs.has(14)) rs.add(1); // A 也可以當 1
      const sorted = [...rs].sort((a, b) => a - b);
      // need 個不同點數，最大減最小不超過 need-1 就是連號；捷運站可以中間缺一個
      const span = need - 1 + (opts.gap ? 1 : 0);
      for (let i = 0; i + need - 1 < sorted.length; i++) if (sorted[i + need - 1] - sorted[i] <= span) straight = true;
    }
    const inOrder = (subset) => cards.filter((c) => subset.includes(c));
    if (sizes[0] === 5 && flush) return { hand: 'flushfive', scoring: cards.slice() };
    if (sizes[0] === 3 && sizes[1] === 2 && flush) return { hand: 'flushfull', scoring: cards.slice() };
    if (sizes[0] === 5) return { hand: 'five', scoring: cards.slice() };
    if (straight && flush) return { hand: 'sflush', scoring: cards.slice() };
    if (sizes[0] === 4) return { hand: 'quads', scoring: inOrder(groups[0]) };
    if (sizes[0] === 3 && sizes[1] === 2) return { hand: 'full', scoring: cards.slice() };
    if (flush) return { hand: 'flush', scoring: cards.slice() };
    if (straight) return { hand: 'straight', scoring: cards.slice() };
    if (sizes[0] === 3) return { hand: 'trips', scoring: inOrder(groups[0]) };
    if (sizes[0] === 2 && sizes[1] === 2) return { hand: 'twopair', scoring: inOrder([...groups[0], ...groups[1]]) };
    if (sizes[0] === 2) return { hand: 'pair', scoring: inOrder(groups[0]) };
    const top = cards.reduce((a, b) => (b.rank > a.rank ? b : a));
    return { hand: 'high', scoring: [top] };
  }
  const CONTAINS_PAIR = new Set(['pair', 'twopair', 'trips', 'full', 'quads', 'five', 'flushfull', 'flushfive']);
  const IS_STRAIGHT = new Set(['straight', 'sflush']);
  const IS_FLUSH = new Set(['flush', 'sflush', 'flushfull', 'flushfive']);
  const HAS_TRIPS = new Set(['trips', 'full', 'quads', 'five', 'flushfull', 'flushfive']);
  const IS_FULL = new Set(['full', 'flushfull']);
  // 隱藏牌型（五條、同花葫蘆、同花五條）本局打出過才會出現
  const handVisible = (run, id) => !LH.HAND_BY_ID[id].hidden || !!((run.stats && run.stats.handCounts) || {})[id];
  const visibleHands = (run) => LH.HANDS.filter((h) => handVisible(run, h.id));

  const hasVendor = (run, id) => run.vendors.some((v) => v.id === id);
  // 依目前的攤販判定牌型（拼圖攤 4 張、綜合果汁紅黑同色、捷運站順子可缺一格）
  const evalFor = (run, cards) => evaluateHand(cards, { four: hasVendor(run, 'puzzle'), mix: hasVendor(run, 'juice'), gap: hasVendor(run, 'mrt') });
  // 老花眼鏡行：所有牌都算人頭牌
  const faceOf = (run, card) => isFace(card.rank) || hasVendor(run, 'glasses');

  function handValue(run, handId) {
    const h = LH.HAND_BY_ID[handId];
    const lv = run.handLevels[handId];
    return { pts: h.pts + h.lvPts * (lv - 1), heat: h.heat + h.lvHeat * (lv - 1), level: lv };
  }

  // 機率：魔術手套讓成功率加倍（可以疊）
  function chance(run, p) {
    const k = run.vendors.filter((v) => v.id === 'gloves').length;
    return rand(run) < Math.min(1, p * Math.pow(2, k));
  }
  // 會累積倍率的攤販目前的倍率
  function vendorX(v) {
    if (v.id === 'hotpot') return +Math.max(1, 2.5 - 0.05 * (v.n || 0)).toFixed(2);
    const def = LH.VENDOR_BY_ID[v.id];
    return +(1 + ((def && def.xPer) || 0) * (v.n || 0)).toFixed(2);
  }
  // 有牌加進牌組（影印店成長）
  function cardsAdded(run, n) {
    for (const v of run.vendors) if (v.id === 'copyshop') v.n = (v.n || 0) + n;
  }

  // ---------- 開局與關卡 ----------
  function newRun(seedText, cartId, level) {
    const seed = seedText || Math.random().toString(36).slice(2, 8).toUpperCase();
    const run = {
      version: 1,
      seed,
      rng: seedFrom(seed),
      nextId: 1,
      money: C().startMoney,
      night: 1,
      stage: 0,
      phase: 'select',
      handLevels: Object.fromEntries(LH.HANDS.map((h) => [h.id, 1])),
      vendors: [],
      items: [],
      upgrades: {},
      deck: [],
      round: null,
      shop: null,
      boss: null,
      nightUpgrade: null,
      stats: { hands: 0, best: 0, bestHand: null, handCounts: {}, skips: 0, rerolls: 0, cards: 0, swapped: 0, bosses: 0, finals: 0, black: 0 },
      event: null,
      lastCashout: null,
      cart: LH.CART_BY_ID && LH.CART_BY_ID[cartId] ? cartId : 'classic',
      perks: [], // 跳關拿到、還沒生效的商店好康
      nextStage: null, // 下一場關卡的加成（大托盤日）
      points: 0, // 集點卡
      handSizeMod: 0, // 團購、違建造成的永久手牌上限變化
      vslotMod: 0, // 違建：永久攤販欄位
      level: Math.max(1, Math.min(LH.LEVELS.length, Number(level) || 1)), // 夜市等級
    };
    run.deck = makeDeck(run);
    applyCart(run);
    startNight(run);
    return run;
  }

  // ---------- 起始攤車 ----------
  function cartMod(run) {
    const m = { plays: 0, swaps: 0, handSize: 0, vslot: 0, islot: 0, reward: 0 };
    switch (run.cart) {
      case 'tycoon': m.reward = -1; break;
      case 'backpack': m.islot = 2; m.vslot = -1; break;
      case 'speedy': m.plays = 1; m.swaps = -2; break;
      case 'lean': m.handSize = -1; break;
    }
    return m;
  }
  // 牌組隨機幾張牌貼上隨機貼紙／蓋上隨機印章
  function decorate(run, kind, n) {
    const key = kind === 'stamp' ? 'stamp' : 'sticker';
    const pool = Object.keys(kind === 'stamp' ? LH.STAMPS : LH.STICKERS);
    const hit = shuffle(run, run.deck.filter((c) => !c[key])).slice(0, n);
    for (const c of hit) c[key] = pick(run, pool);
    return hit.map((c) => c.id);
  }
  function applyCart(run) {
    switch (run.cart) {
      case 'painted': decorate(run, 'sticker', 8); break;
      case 'stamped': decorate(run, 'stamp', 6); break;
      case 'tycoon': run.money += 10; break;
      case 'backpack': run.items.push(randomItem(run), randomItem(run)); break;
      case 'lean': run.deck = run.deck.filter((c) => c.rank > 4); break;
      case 'twotone': for (const c of run.deck) { if (c.suit === 'C') c.suit = 'S'; if (c.suit === 'D') c.suit = 'H'; } break;
      case 'noface': run.deck = run.deck.filter((c) => !isFace(c.rank)); break;
      case 'chaos': for (const c of run.deck) { c.rank = randInt(run, 2, 14); c.suit = pick(run, LH.SUITS); } break;
    }
  }

  function favHand(run) {
    const counts = run.stats.handCounts || {};
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || 'pair';
  }
  // 第 8 夜（無盡模式每 8 夜）是大頭目
  const isFinalNight = (night) => night % LH.FINAL_NIGHT === 0;
  // 抽今晚的地頭蛇；無盡模式（第 9 夜起）再多帶一條一般規則
  function rollBoss(run, exclude = []) {
    const final = isFinalNight(run.night);
    const ok = LH.BOSSES.filter((b) => !!b.final === final && (b.minNight || 1) <= run.night);
    let pool = ok.filter((b) => !exclude.includes(b.id));
    if (!pool.length) pool = ok;
    const b = pick(run, pool);
    run.boss = { id: b.id, suit: null, hand: favHand(run) };
    if (run.night > LH.FINAL_NIGHT) {
      // 第二條規則不挑會改目標的（颱風夜、一翻兩瞪眼、房東收租）
      const all = LH.BOSSES.filter((x) => !x.final && !x.mult && x.id !== b.id);
      const rest = all.filter((x) => !exclude.includes(x.id));
      const from = rest.length ? rest : all;
      if (from.length) run.boss.id2 = pick(run, from).id;
    }
    if (bossIds(run).includes('suit')) run.boss.suit = pick(run, LH.SUITS);
  }
  // 好康：開攤、人潮可以跳過，換一個好康
  function rollPerk(run) {
    const pool = LH.PERKS.filter((p) => (p.minNight || 1) <= run.night);
    let x = rand(run) * pool.reduce((a, p) => a + p.w, 0);
    for (const p of pool) if ((x -= p.w) < 0) return p.id;
    return pool[0].id;
  }
  function startNight(run) {
    run.nightPlayed = []; // 盯場：今晚打出過的牌
    rollBoss(run);
    run.bribed = false;
    run.skipPerks = [rollPerk(run), rollPerk(run)];
    // 第二階升級要先買過前一階
    const avail = LH.UPGRADES.filter((u) => !run.upgrades[u.id] && (!u.req || run.upgrades[u.req]));
    run.nightUpgrade = avail.length ? pick(run, avail).id : null;
  }

  function nightBase(night) {
    if (night <= LH.FINAL_NIGHT) return LH.NIGHT_BASE[night - 1];
    return Math.round(LH.NIGHT_BASE[LH.FINAL_NIGHT - 1] * Math.pow(1.8, night - LH.FINAL_NIGHT) / 100) * 100;
  }

  const bossIds = (run) => [run.boss.id, run.boss.id2].filter(Boolean);
  // 里長伯在場，地頭蛇的規則就無效
  const bossImmune = (run) => hasVendor(run, 'chief');
  // 今晚的地頭蛇有沒有這條規則（不管現在是不是在地頭蛇關卡）
  const bossRule = (run, id) => bossIds(run).includes(id) && !bossImmune(run);
  function ruleText(run, id) {
    const b = LH.BOSS_BY_ID[id];
    return b.desc
      .replace('{suit}', run.boss.suit ? LH.SUIT_SYMBOL[run.boss.suit] + LH.SUIT_NAME[run.boss.suit] : '')
      .replace('{hand}', LH.HAND_BY_ID[run.boss.hand || 'pair'].name);
  }
  function bossText(run) {
    const t = bossIds(run).map((id) => ruleText(run, id)).join('；而且');
    return bossImmune(run) ? `${t}（🧑‍💼 里長伯罩你，規則無效）` : t;
  }
  const bossName = (run) => bossIds(run).map((id) => LH.BOSS_BY_ID[id].name).join(' ＋ ');
  const bossIcon = (run) => LH.BOSS_BY_ID[run.boss.id].icon;
  const bossFinal = (run) => !!LH.BOSS_BY_ID[run.boss.id].final;
  const bossHard = (run) => !!run.boss.id2 || bossIds(run).some((id) => LH.BOSS_BY_ID[id].hard || LH.BOSS_BY_ID[id].final);
  // 打點關係：花錢換掉今晚的地頭蛇（每晚一次）
  const bribeCost = (run) => Math.max(1, 3 + run.night - (run.upgrades.connect ? 3 : 0));
  function bribeBoss(run) {
    if (run.phase !== 'select') return { error: '開始關卡前才能打點' };
    if (run.bribed && !run.upgrades.connect2) return { error: '今晚已經打點過了' };
    const cost = bribeCost(run);
    if (!canAfford(run, cost)) return { error: '錢不夠' };
    run.money -= cost;
    run.bribed = true;
    const before = bossName(run);
    rollBoss(run, bossIds(run));
    return { text: `${before} 走了，換 ${bossName(run)} 來` };
  }

  function stageInfo(run, stage = run.stage) {
    const s = LH.STAGES[stage];
    let mult = s.mult;
    let reward = Math.max(1, (s.boss && bossFinal(run) ? s.finalReward : s.reward) + cartMod(run).reward);
    if (s.boss) {
      // 地頭蛇的目標倍率：取今晚規則裡最高的那個（里長伯在場就照一般算）
      const ms = bossIds(run).filter((id) => bossRule(run, id) && LH.BOSS_BY_ID[id].mult).map((id) => LH.BOSS_BY_ID[id].mult);
      if (ms.length) mult = Math.max(...ms);
      if (bossRule(run, 'typhoon')) reward += 3;
      if (bossRule(run, 'rent')) reward = 0;
    }
    const lv = run.level || 1;
    if (lv >= 2 && stage === 0) reward = 0; // 冷清
    if (run.night >= 2) mult *= lv >= 6 ? 1.6 : lv >= 3 ? 1.25 : 1; // 漲價、通膨
    if (run.cart === 'balance') mult *= 2;
    const target = Math.round((nightBase(run.night) * mult) / 10) * 10;
    return { name: s.name, target, reward, boss: !!s.boss };
  }
  const bossActive = (run, id) => !!(run.round && run.round.boss && !run.round.noBoss && bossRule(run, id));

  // 每關的出牌、換牌、手牌上限（升級、攤車、攤販、地頭蛇都算進去）
  function stageParams(run, boss) {
    const up = run.upgrades;
    const cm = cartMod(run);
    let plays = C().plays + (up.plays ? 1 : 0) + (up.plays2 ? 1 : 0) + cm.plays;
    let swaps = C().swaps + (up.swaps ? 1 : 0) + (up.swaps2 ? 1 : 0) + cm.swaps - ((run.level || 1) >= 5 ? 1 : 0);
    let handSize = C().handSize + (up.handsize ? 1 : 0) + (up.handsize2 ? 1 : 0) + cm.handSize + (run.handSizeMod || 0);
    for (const v of run.vendors) {
      if (v.id === 'juggle') handSize += 1;
      if (v.id === 'violin') { handSize += 2; plays -= 1; }
      if (v.id === 'redbean') handSize += Math.max(0, v.n || 0);
      if (v.id === 'rush') plays += 2;
    }
    if (hasVendor(run, 'rush')) swaps = 0;
    const baseSwaps = Math.max(0, swaps);
    if (boss) {
      if (bossRule(run, 'rain')) plays -= 1;
      if (bossRule(run, 'police')) swaps = 0;
      if (bossRule(run, 'blackout')) handSize -= 2;
      if (bossRule(run, 'needle')) plays = 1;
    }
    if (run.nextStage && run.nextStage.hand) handSize += run.nextStage.hand;
    return { plays: Math.max(1, plays), swaps: Math.max(0, swaps), handSize: Math.max(1, handSize), baseSwaps };
  }

  // 開關前會做事的攤販：大魚吃小魚 → 招商大會 → 便當店、總舖師
  function stageStartVendors(run) {
    const notes = [];
    for (let k = 0; k < run.vendors.length; k++) {
      const v = run.vendors[k];
      if (v.id !== 'bigfish' || k + 1 >= run.vendors.length) continue;
      const prey = run.vendors[k + 1];
      if (prey.nail) continue;
      const gain = 2 * vendorSellPrice(prey);
      v.n = (v.n || 0) + gain;
      run.vendors.splice(k + 1, 1);
      const d = LH.VENDOR_BY_ID[prey.id];
      notes.push(`🐟 大魚吃掉了${d.icon}${d.name}（+${gain} 熱度）`);
    }
    for (const v of run.vendors.slice()) {
      if (v.id !== 'invite' || run.vendors.length >= vendorSlots(run)) continue;
      const owned = run.vendors.map((o) => o.id);
      const pool = LH.VENDORS.filter((d) => d.rarity === 1 && !owned.includes(d.id));
      if (!pool.length) continue;
      const d = pick(run, pool);
      run.vendors.push(newVendor(run, d.id));
      notes.push(`🪧 招商大會招來了${d.icon}${d.name}`);
    }
    for (const v of run.vendors.slice()) {
      if (v.id === 'bento' && run.items.length < itemSlots(run)) {
        const it = LH.ITEM_BY_ID[pick(run, LH.ITEMS.filter((i) => i.type === 'snack')).id];
        run.items.push(it.id);
        notes.push(`🍱 便當店送你${it.icon}${it.name}`);
      }
      if (v.id === 'banquet' && run.items.length && run.items.length < itemSlots(run)) {
        const it = LH.ITEM_BY_ID[pick(run, run.items)];
        run.items.push(it.id);
        notes.push(`🍽️ 總舖師多做了一份${it.icon}${it.name}`);
      }
    }
    return notes;
  }

  function startStage(run) {
    const info = stageInfo(run);
    run.event = null;
    const notes = stageStartVendors(run);
    const p = stageParams(run, info.boss);
    run.nextStage = null;
    // 蓋了預約章的牌放在牌堆最上面，一定會抽到
    const pile = shuffle(run, run.deck.map((c) => c.id));
    const reserved = pile.filter((id) => getCard(run, id).stamp === 'blue');
    run.round = {
      target: info.target,
      reward: info.reward,
      boss: info.boss,
      score: 0,
      plays: p.plays,
      swaps: p.swaps,
      baseSwaps: p.baseSwaps,
      handSize: p.handSize,
      drawPile: [...pile.filter((id) => !reserved.includes(id)), ...reserved],
      hand: [],
      used: [],
      lastPlay: null,
      handsPlayed: 0,
      swapsUsed: 0,
      order: rollOrder(run, info.boss),
      pickled: [],
      seen: [], // 喜新厭舊、加點一份：打過的牌型
      hidden: [], // 起大霧：蓋著的牌
      tolled: false, // 都更拆遷：賣過攤販了沒
      noBoss: false, // 陳情書
      baseTarget: info.target, // 物價飛漲前的目標
      oneType: null, // 只吃一味：第一手的牌型
      blocked: -1, // 封街：這一手被擋住的攤販
      locked: null, // 鐵捲門：被鎖住的牌
      notes, // 開關時攤販做的事（給畫面顯示）
    };
    run.phase = 'play';
    drawToHand(run);
    rollBlocked(run);
    rollLocked(run);
    // 醬菜攤：每關開始時幫一張手牌貼隨機貼紙
    const stickerIds = Object.keys(LH.STICKERS);
    for (const v of run.vendors) {
      if (v.id !== 'pickle') continue;
      const bare = run.round.hand.filter((id) => !getCard(run, id).sticker);
      if (!bare.length) break;
      const id = pick(run, bare);
      getCard(run, id).sticker = pick(run, stickerIds);
      run.round.pickled.push(id);
    }
  }

  // 封街：隨機擋住一個攤販；鐵捲門：鎖住一張看得到的手牌
  function rollBlocked(run) {
    const r = run.round;
    r.blocked = bossActive(run, 'roadblock') && run.vendors.length ? Math.floor(rand(run) * run.vendors.length) : -1;
  }
  function rollLocked(run) {
    const r = run.round;
    if (!bossActive(run, 'lock')) { r.locked = null; return; }
    if (r.locked != null && r.hand.includes(r.locked)) return;
    const open = r.hand.filter((id) => !isHidden(run, id));
    r.locked = open.length ? pick(run, open) : r.hand.length ? pick(run, r.hand) : null;
  }
  const lockedCard = (run) => {
    const r = run.round;
    return r && bossActive(run, 'lock') && r.locked != null && r.hand.includes(r.locked) ? r.locked : null;
  };
  const blockedVendor = (run) => (run.round && bossActive(run, 'roadblock') ? (run.round.blocked ?? 0) : -1);
  // 夜市大停電：攤販蓋著
  const vendorsHidden = (run) => bossActive(run, 'darkness');

  // ---------- 客人點單 ----------
  function rollOrder(run, boss) {
    const rule = (id) => boss && bossRule(run, id);
    const pool = LH.ORDERS.filter((o) => {
      if (o.id === 'noswap' && rule('police')) return false;
      if (o.id === 'faces' && rule('faces')) return false;
      if (o.id === 'twopair' && rule('bored')) return false;
      if (o.id === 'quick' && run.night === 1) return false;
      return true;
    });
    const o = pick(run, pool);
    let suit = null;
    if (o.id === 'suit') suit = pick(run, LH.SUITS.filter((s) => !(rule('suit') && run.boss.suit === s)));
    return { id: o.id, suit, prog: 0, done: false };
  }
  function orderText(order) {
    const o = LH.ORDER_BY_ID[order.id];
    return o.text.replace('{goal}', o.goal || '').replace('{suit}', order.suit ? LH.SUIT_SYMBOL[order.suit] + LH.SUIT_NAME[order.suit] : '');
  }
  // 出牌後更新點單進度；回傳是否在這一手完成
  function updateOrder(run, res) {
    const r = run.round;
    const ord = r.order;
    if (!ord || ord.done) return false;
    const def = LH.ORDER_BY_ID[ord.id];
    const scored = res.rejected ? [] : res.scoringIds.map((id) => res.snap[id]).filter((c) => !isDebuffed(run, c));
    switch (ord.id) {
      case 'flush': ord.done = IS_FLUSH.has(res.hand); break;
      case 'straight': ord.done = IS_STRAIGHT.has(res.hand); break;
      case 'full': ord.done = ['full', 'quads', 'five', 'sflush', 'flushfull', 'flushfive'].includes(res.hand); break;
      case 'big': ord.done = res.total >= r.target / 2; break;
      case 'suit': ord.prog += scored.filter((c) => suitIs(c, ord.suit, hasVendor(run, 'juice'))).length; break;
      case 'faces': ord.prog += scored.filter((c) => faceOf(run, c)).length; break;
      case 'twopair': if (res.hand === 'twopair') ord.prog += 1; break;
      case 'quick': ord.done = r.score >= r.target && r.handsPlayed <= 2; break;
      case 'noswap': ord.done = r.score >= r.target && r.swapsUsed === 0; break;
    }
    if (def.goal) ord.prog = Math.min(def.goal, ord.prog);
    if (def.goal && ord.prog >= def.goal) ord.done = true;
    return ord.done;
  }

  function drawToHand(run) {
    const r = run.round;
    const drawn = [];
    const fog = bossActive(run, 'fog');
    const alley = bossActive(run, 'alley') && r.handsPlayed > 0;
    while (r.hand.length < r.handSize && r.drawPile.length) {
      const id = r.drawPile.pop();
      r.hand.push(id);
      drawn.push(id);
      if (alley || (fog && rand(run) < 1 / 3)) (r.hidden = r.hidden || []).push(id);
    }
    return drawn;
  }

  function sortHand(run, mode) {
    const r = run.round;
    const suitOrder = { S: 0, H: 1, C: 2, D: 3 };
    // 蓋著的牌排最後，不然排序會洩漏它是什麼
    r.hand.sort((a, b) => {
      const ha = isHidden(run, a), hb = isHidden(run, b);
      if (ha !== hb) return ha ? 1 : -1;
      if (ha) return 0;
      const A = getCard(run, a), B = getCard(run, b);
      if (mode === 'suit') return suitOrder[A.suit] - suitOrder[B.suit] || B.rank - A.rank;
      return B.rank - A.rank || suitOrder[A.suit] - suitOrder[B.suit];
    });
  }

  // ---------- 出牌結算 ----------
  const isHidden = (run, id) => (bossActive(run, 'fog') || bossActive(run, 'alley')) && (run.round.hidden || []).includes(id);
  // 都更拆遷：還沒賣攤販就全部不計分
  const tollDue = (run) => bossActive(run, 'toll') && !run.round.tolled && run.vendors.some((v) => !v.nail);
  function isDebuffed(run, card) {
    if (!run.round || !run.round.boss) return false;
    if (tollDue(run)) return true;
    if (bossActive(run, 'suit') && suitIs(card, run.boss.suit, hasVendor(run, 'juice'))) return true;
    if (bossActive(run, 'faces') && faceOf(run, card)) return true;
    if (bossActive(run, 'stare') && (run.nightPlayed || []).includes(card.id)) return true;
    return false;
  }
  // 整手不計分的原因（奧客、喜新厭舊、只吃一味）
  function rejectReason(run, hand) {
    if (bossActive(run, 'onetype') && run.round.oneType && hand !== run.round.oneType) return `只吃一味：這關只收「${LH.HAND_BY_ID[run.round.oneType].name}」`;
    if (bossActive(run, 'picky') && hand === run.boss.hand) return '奧客不吃這套！';
    if (bossActive(run, 'bored') && (run.round.seen || []).includes(hand)) return '客人看膩了！';
    return null;
  }

  function canPlay(run, ids) {
    const r = run.round;
    if (!r || run.phase !== 'play') return '現在不能出牌';
    if (!ids.length) return '先選牌';
    if (ids.length > C().maxSelect) return `最多打出 ${C().maxSelect} 張`;
    if (r.plays <= 0) return '沒有出牌次數了';
    if (bossActive(run, 'strict') && ids.length !== 5) return '龜毛客：必須剛好打出 5 張';
    const lk = lockedCard(run);
    if (lk != null && !ids.includes(lk)) return '鐵捲門：🔒 鎖住的那張一定要打出去';
    return null;
  }

  // 實際生效的攤販：封街讓最左邊失效；夜市學徒模仿右邊、跟班模仿最左邊
  function effectiveVendors(run) {
    const raw = run.vendors.map((v, i) => ({ ...v, i }));
    const blocked = blockedVendor(run);
    const resolve = (k, depth) => {
      const v = raw[k];
      if (!v || depth > 8) return null;
      if (k === blocked) return depth ? null : { ...v, id: '_off' };
      if (v.id === 'apprentice') return resolve(k + 1, depth + 1);
      if (v.id === 'sidekick') return k === 0 ? null : resolve(0, depth + 1);
      return v;
    };
    return raw.map((v, k) => {
      const e = resolve(k, 0);
      if (!e) return { ...v, id: '_none' };
      return e === v ? v : { ...e, i: v.i, star: v.star };
    });
  }

  // 計算一手牌的分數，回傳逐步的結算紀錄供動畫播放
  function scorePlay(run, ids) {
    const r = run.round;
    const ordered = r.hand.filter((id) => ids.includes(id)).map((id) => getCard(run, id));
    const ev = evalFor(run, ordered);
    const base = handValue(run, ev.hand);
    let pts = base.pts, heat = base.heat, money = 0, stampPts = 0;
    // 吃不飽：牌型基本分、熱度減半
    const halved = bossActive(run, 'half');
    if (halved) { pts = Math.ceil(pts / 2); heat = Math.max(1, Math.ceil(heat / 2)); }
    const steps = [];
    const push = (src, ref, kind, val, text) => {
      if (kind === 'pts') pts += val;
      else if (kind === 'heat') heat += val;
      else if (kind === 'xheat') heat *= val;
      else if (kind === 'money') money += val;
      steps.push({ src, ref, kind, val, text, pts, heat: Math.round(heat * 100) / 100 });
    };
    steps.push({ src: 'hand', kind: 'base', text: `${LH.HAND_BY_ID[ev.hand].name} Lv.${base.level}${halved ? '（吃不飽，減半）' : ''}`, pts, heat });
    const playedIds = ordered.map((c) => c.id);
    // 「Q」貼紙的牌打出就一定計分
    const core = new Set(ev.scoring.map((c) => c.id));
    // 吃到飽：打出的牌全部計分
    const scoring = hasVendor(run, 'buffet') ? ordered.slice() : ordered.filter((c) => core.has(c.id) || c.sticker === 'q');
    const scoringIds = scoring.map((c) => c.id);
    const rejected = rejectReason(run, ev.hand);
    if (rejected) {
      steps.push({ src: 'hand', kind: 'note', text: rejected, reject: true, pts: 0, heat: 0 });
      return { hand: ev.hand, scoringIds, playedIds, steps, pts: 0, heat: 0, total: 0, money: 0, burned: [], rejected, stampPts: 0, sucked: [] };
    }

    const vendors = effectiveVendors(run);
    const raw = run.vendors;
    const has = (id) => vendors.filter((v) => v.id === id);
    const mix = hasVendor(run, 'juice');
    const sIs = (card, s) => suitIs(card, s, mix);
    const flushHand = IS_FLUSH.has(ev.hand);
    const burned = [];
    // 蚊子：這手有貼紙的計分牌，計分完會被吸掉
    const sucked = has('mosquito').length ? scoring.filter((c) => c.sticker && !isDebuffed(run, c)).map((c) => c.id) : [];

    // 1. 計分牌由左到右
    scoring.forEach((card, idx) => {
      if (isDebuffed(run, card)) {
        steps.push({ src: 'card', ref: card.id, kind: 'note', text: '不計分', pts, heat });
        return;
      }
      // 再觸發來源：響貼紙、安可章、西瓜汁（第一張）、卡拉OK（人頭牌）、街頭鋼琴（2～5）、彈珠汽水、嘉年華、回頭客（最後一張）
      const retrig = [];
      if (card.sticker === 'loud') retrig.push(['card', card.id]);
      if (card.stamp === 'red') retrig.push(['card', card.id]);
      if (idx === 0) for (const v of has('watermelon')) retrig.push(['vendor', v.i]);
      if (faceOf(run, card)) for (const v of has('karaoke')) retrig.push(['vendor', v.i]);
      if (card.rank >= 2 && card.rank <= 5) for (const v of has('piano')) retrig.push(['vendor', v.i]);
      for (const v of [...has('soda'), ...has('parade')]) retrig.push(['vendor', v.i]);
      if (idx === scoring.length - 1) for (const v of has('regular')) retrig.push(['vendor', v.i], ['vendor', v.i]);
      for (let t = 0; t <= retrig.length; t++) {
        if (t > 0) steps.push({ src: retrig[t - 1][0], ref: retrig[t - 1][1], kind: 'note', text: '再一次！', pts, heat });
        push('card', card.id, 'pts', cardPoints(card.rank), `+${cardPoints(card.rank)}`);
        if (card.sticker === 'spicy') push('card', card.id, 'heat', 4, '+4 熱度');
        if (card.sticker === 'sweet') push('card', card.id, 'pts', 30, '+30');
        if (card.sticker === 'gold') push('card', card.id, 'money', 2, '+$2');
        if (card.sticker === 'charcoal') push('card', card.id, 'xheat', 1.5, '×1.5');
        if (card.sticker === 'prize') {
          if (chance(run, 1 / 4)) push('card', card.id, 'heat', 10, '+10 熱度 中獎！');
          if (chance(run, 1 / 10)) push('card', card.id, 'money', 8, '+$8 中獎！');
        }
        if (card.stamp === 'green') {
          stampPts += 1;
          steps.push({ src: 'card', ref: card.id, kind: 'note', text: '集點 +1', stamp: true, pts, heat });
        }
        for (const v of vendors) {
          if (v.id === 'tanghulu' && sIs(card, 'H')) push('vendor', v.i, 'heat', 3, '+3 熱度');
          if (v.id === 'squid' && sIs(card, 'S')) push('vendor', v.i, 'pts', 20, '+20');
          if (v.id === 'oyster' && sIs(card, 'D')) push('vendor', v.i, 'money', 1, '+$1');
          if (v.id === 'saltfry' && sIs(card, 'C')) {
            push('vendor', v.i, 'pts', 10, '+10');
            push('vendor', v.i, 'heat', 2, '+2 熱度');
          }
          if (v.id === 'sausage' && faceOf(run, card)) push('vendor', v.i, 'pts', 25, '+25');
          if (v.id === 'lucky7' && card.rank === 7) {
            push('vendor', v.i, 'pts', 7, '+7');
            push('vendor', v.i, 'heat', 7, '+7 熱度');
            if (chance(run, 1 / 7)) push('vendor', v.i, 'money', 7, '+$7 幸運！');
          }
          if (v.id === 'madam' && card.rank === 12) push('vendor', v.i, 'xheat', 1.5, '×1.5');
          if (v.id === 'shrimp' && card.rank <= 5) {
            push('vendor', v.i, 'pts', 15, '+15');
            push('vendor', v.i, 'heat', 3, '+3 熱度');
          }
          if (v.id === 'chime' && flushHand) push('vendor', v.i, 'xheat', 1.2, '×1.2');
          if (v.id === 'parking') {
            if (card.rank === 14 || (card.rank <= 9 && card.rank % 2 === 1)) push('vendor', v.i, 'pts', 12, '+12');
            else if (card.rank <= 10) push('vendor', v.i, 'heat', 2, '+2 熱度');
          }
          if (v.id === 'ninegrid' && card.rank === 9) {
            push('vendor', v.i, 'pts', 9, '+9');
            push('vendor', v.i, 'heat', 3, '+3 熱度');
          }
          if (v.id === 'queen' && faceOf(run, card)) push('vendor', v.i, 'xheat', 1.5, '×1.5');
        }
      }
      // 炭：計分完有 1/4 機率燒掉
      if (card.sticker === 'charcoal' && chance(run, 0.25)) {
        burned.push(card.id);
        steps.push({ src: 'card', ref: card.id, kind: 'note', text: '燒掉了！', burn: true, pts, heat });
      }
    });

    // 2. 留在手上的牌（被地頭蛇禁掉的不算）
    const held = r.hand.filter((id) => !ids.includes(id)).map((id) => getCard(run, id));
    const live = held.filter((c) => !isDebuffed(run, c));
    for (const card of live) {
      if (card.sticker === 'ice') push('held', card.id, 'pts', 15, '+15');
      if (card.sticker === 'salty') push('held', card.id, 'xheat', 1.3, '×1.3');
    }
    for (const v of has('xiaolongbao')) {
      const f = live.filter((c) => faceOf(run, c)).length;
      if (f) push('vendor', v.i, 'heat', 5 * f, `+${5 * f} 熱度`);
    }
    for (const v of has('bigboss')) for (const c of live) if (c.rank === 13) push('held', c.id, 'xheat', 1.3, '×1.3 大老闆');
    for (const v of has('moon')) for (const c of live) push('held', c.id, 'xheat', 1.25, '×1.25 月光');

    // 3. 攤販由左到右
    const playsLeftAfter = r.plays - 1;
    const counts = run.stats.handCounts || {};
    for (const v of vendors) {
      switch (v.id) {
        case 'tofu': push('vendor', v.i, 'heat', 4, '+4 熱度'); break;
        case 'chicken': push('vendor', v.i, 'pts', 30, '+30'); break;
        case 'boba': if (CONTAINS_PAIR.has(ev.hand)) push('vendor', v.i, 'heat', 8, '+8 熱度'); break;
        case 'balloon': if (IS_STRAIGHT.has(ev.hand)) push('vendor', v.i, 'xheat', 2.5, '×2.5'); break;
        case 'fortune': if (v.n) push('vendor', v.i, 'heat', v.n, `+${v.n} 熱度`); break;
        case 'claw': if (v.n) push('vendor', v.i, 'pts', v.n, `+${v.n}`); break;
        case 'pachinko': if (chance(run, 1 / 3)) push('vendor', v.i, 'xheat', 3, '×3 中獎！'); break;
        case 'rings': if (ordered.length <= 3) push('vendor', v.i, 'heat', 12, '+12 熱度'); break;
        case 'douhua': if (held.length) push('vendor', v.i, 'pts', 6 * held.length, `+${6 * held.length}`); break;
        case 'neon': push('vendor', v.i, 'xheat', 1.5, '×1.5'); break;
        case 'queue': { const x = 1 + 0.1 * (v.n || 0); if (x > 1) push('vendor', v.i, 'xheat', x, `×${x.toFixed(1)}`); break; }
        case 'lastcall': if (playsLeftAfter === 0) push('vendor', v.i, 'xheat', 3, '×3 收攤！'); break;
        case 'dice': { const d = randInt(run, 0, 12); push('vendor', v.i, 'heat', d, `+${d} 熱度`); break; }
        case 'owl': if (r.swaps > 0) push('vendor', v.i, 'heat', 4 * r.swaps, `+${4 * r.swaps} 熱度`); break;
        case 'teppan':
          if (IS_FLUSH.has(ev.hand)) { push('vendor', v.i, 'pts', 60, '+60'); push('vendor', v.i, 'heat', 6, '+6 熱度'); }
          break;
        case 'lantern': { const x = 1 + 0.4 * (raw.length - 1); if (x > 1) push('vendor', v.i, 'xheat', x, `×${x.toFixed(1)}`); break; }
        case 'icecream': if (v.n > 0) push('vendor', v.i, 'heat', v.n, `+${v.n} 熱度`); break;
        case 'noodle': push('vendor', v.i, 'heat', 3 * base.level, `+${3 * base.level} 熱度`); break;
        case 'opening': if (!r.handsPlayed) push('vendor', v.i, 'xheat', 2.5, '×2.5 開市！'); break;
        case 'dragon': { const x = 1 + 0.25 * (v.n || 0); if (x > 1 && ev.hand !== 'high') push('vendor', v.i, 'xheat', x, `×${x.toFixed(2).replace(/0$/, '')}`); break; }
        case 'eggcake': {
          const colors = new Set(ordered.filter((c) => c.sticker !== 'rainbow').map(isRed));
          if (ordered.length === 5 && colors.size <= 1) push('vendor', v.i, 'money', 3, '+$3');
          break;
        }
        case 'goldfish': if (r.swapsUsed) push('vendor', v.i, 'heat', 6 * r.swapsUsed, `+${6 * r.swapsUsed} 熱度`); break;
        case 'puppet': {
          const live2 = scoring.filter((c) => !isDebuffed(run, c));
          const suits = new Set(live2.filter((c) => c.sticker !== 'rainbow').map((c) => c.suit));
          const wild = live2.length - live2.filter((c) => c.sticker !== 'rainbow').length;
          if (Math.min(4, suits.size + wild) >= 3) push('vendor', v.i, 'xheat', 3, '×3 好戲上場！');
          break;
        }
        case 'cheers': if (ev.hand === 'twopair' || IS_FULL.has(ev.hand)) push('vendor', v.i, 'xheat', 2, '×2 乾杯！'); break;
        case 'darts': if (v.n) push('vendor', v.i, 'heat', v.n, `+${v.n} 熱度`); break;
        case 'recycle': { const x = +(1 + 0.3 * (v.n || 0)).toFixed(2); if (x > 1) push('vendor', v.i, 'xheat', x, `×${x}`); break; }
        // ---- 第四批 ----
        case 'blackwhite': {
          const cols = new Set(held.filter((c) => c.sticker !== 'rainbow').map(isRed));
          if (held.length && cols.size <= 1) push('vendor', v.i, 'xheat', 2, '×2 同色！');
          break;
        }
        case 'sanbei': if (HAS_TRIPS.has(ev.hand)) push('vendor', v.i, 'xheat', 2.5, '×2.5'); break;
        case 'sigua': if (ev.hand === 'quads' || ev.hand === 'five' || ev.hand === 'flushfive') push('vendor', v.i, 'xheat', 3.5, '×3.5'); break;
        case 'socks': if (v.n) push('vendor', v.i, 'pts', v.n, `+${v.n}`); break;
        case 'nightrun': if (v.n) push('vendor', v.i, 'heat', v.n, `+${v.n} 熱度`); break;
        case 'mosquito': {
          const x = +(1 + 0.15 * ((v.n || 0) + sucked.length)).toFixed(2);
          if (x > 1) push('vendor', v.i, 'xheat', x, `×${x}`);
          break;
        }
        case 'photo': if (ordered.filter((c) => faceOf(run, c)).length === 1) push('vendor', v.i, 'xheat', 2.5, '×2.5 拍好了！'); break;
        case 'atm': if (run.money > 0) push('vendor', v.i, 'pts', 3 * run.money, `+${3 * run.money}`); break;
        case 'coinjar': { const h = Math.floor(Math.max(0, run.money) / 3); if (h) push('vendor', v.i, 'heat', h, `+${h} 熱度`); break; }
        case 'secondhand': {
          const sum = raw.reduce((a, o, k) => a + (k === v.i ? 0 : vendorSellPrice(o)), 0);
          if (sum) push('vendor', v.i, 'pts', 5 * sum, `+${5 * sum}`);
          break;
        }
        case 'mc': if (v.n) push('vendor', v.i, 'heat', v.n, `+${v.n} 熱度`); break;
        case 'copyshop': case 'candy': case 'century': case 'hotpot': {
          const x = vendorX(v);
          if (x > 1) push('vendor', v.i, 'xheat', x, `×${x}`);
          break;
        }
        case 'light': { const k = Math.max(0, 52 - run.deck.length); if (k) push('vendor', v.i, 'heat', 2 * k, `+${2 * k} 熱度`); break; }
        case 'pile': if (r.drawPile.length) push('vendor', v.i, 'pts', 2 * r.drawPile.length, `+${2 * r.drawPile.length}`); break;
        case 'bigfish': if (v.n) push('vendor', v.i, 'heat', v.n, `+${v.n} 熱度`); break;
        case 'vacant': {
          const empty = vendorSlots(run) - raw.length + raw.filter((o) => o.id === 'vacant').length;
          const x = +(1 + 0.6 * Math.max(0, empty)).toFixed(2);
          if (x > 1) push('vendor', v.i, 'xheat', x, `×${x}`);
          break;
        }
        case 'fixed': if (r.swaps <= 0) push('vendor', v.i, 'heat', 12, '+12 熱度'); break;
        case 'again': if ((r.seen || []).includes(ev.hand)) push('vendor', v.i, 'xheat', 2.5, '×2.5 再來一份！'); break;
        case 'sparkler': push('vendor', v.i, 'xheat', 2, '×2'); break;
        case 'ranking': { const k = (counts[ev.hand] || 0) + 1; push('vendor', v.i, 'heat', k, `+${k} 熱度`); break; }
        // ---- 1.7.0 ----
        case 'scale': {
          if (!live.length) break;
          const low = Math.min(...live.map((c) => cardPoints(c.rank)));
          push('vendor', v.i, 'heat', 2 * low, `+${2 * low} 熱度`);
          break;
        }
        case 'commute': if (v.n) push('vendor', v.i, 'heat', v.n, `+${v.n} 熱度`); break;
        case 'banana': push('vendor', v.i, 'heat', 15, '+15 熱度'); break;
        case '_off': steps.push({ src: 'vendor', ref: v.i, kind: 'note', text: '封街中', pts, heat }); break;
      }
      if (v.star && v.id !== '_off') push('vendor', v.i, 'xheat', LH.STAR.x, `⭐ ×${LH.STAR.x}`);
    }
    // 家傳食譜：道具欄裡每份這個牌型的祕方 ×1.5
    if (run.upgrades.menu2) {
      const k = run.items.filter((id) => id === 'fortune_' + ev.hand).length;
      for (let j = 0; j < k; j++) push('hand', null, 'xheat', 1.5, '📚 ×1.5');
    }
    let total = Math.floor(pts * heat);
    // 均分攤車：點數和熱度先平均再相乘
    if (run.cart === 'balance') {
      const avg = (pts + heat) / 2;
      total = Math.floor(avg * avg);
      steps.push({ src: 'hand', kind: 'note', text: `⚖️ 均分：${Math.round(avg)} × ${Math.round(avg)}`, pts: avg, heat: avg });
    }
    return { hand: ev.hand, scoringIds, playedIds, steps, pts, heat, total, money, burned, stampPts, sucked };
  }

  function play(run, ids) {
    const err = canPlay(run, ids);
    if (err) return { error: err };
    const r = run.round;
    for (const v of run.vendors) if (v.id === 'queue') v.n = (v.n || 0) + 1;
    const handId = evalFor(run, r.hand.filter((id) => ids.includes(id)).map((id) => getCard(run, id))).hand;
    // 砍價大媽：先降級再計分
    let haggled = null;
    if (bossActive(run, 'haggle') && run.handLevels[handId] > 1) {
      run.handLevels[handId] -= 1;
      haggled = handId;
    }
    // 射飛鏢：連續同牌型累積，換牌型歸零
    let dartsReset = false;
    for (const v of run.vendors) {
      if (v.id !== 'darts') continue;
      if (run.lastHand === handId) v.n = (v.n || 0) + 4;
      else { if (v.n) dartsReset = true; v.n = 0; }
    }
    run.lastHand = handId;
    // 先成長再計分：襪子攤、夜跑團；外星人娃娃可能讓牌型先升級
    let alien = 0;
    if (!rejectReason(run, handId)) {
      for (const v of run.vendors) {
        if (v.id === 'socks' && CONTAINS_PAIR.has(handId)) v.n = (v.n || 0) + 8;
        if (v.id === 'commute') v.n = ids.some((id) => { const c = getCard(run, id); return c && faceOf(run, c); }) ? 0 : (v.n || 0) + 2;
        if (v.id === 'nightrun' && IS_STRAIGHT.has(handId)) v.n = (v.n || 0) + 3;
        if (v.id === 'alien' && chance(run, 0.2)) { run.handLevels[handId] += 1; alien += 1; }
      }
    }
    const res = scorePlay(run, ids);
    if (haggled) res.haggled = haggled;
    if (dartsReset) res.dartsReset = true;
    if (alien) res.alien = { hand: handId, n: alien };
    if (!r.seen) r.seen = [];
    if (!r.seen.includes(res.hand)) r.seen.push(res.hand);
    res.snap = Object.fromEntries(ids.map((id) => [id, { ...getCard(run, id) }]));
    r.plays -= 1;
    r.handsPlayed = (r.handsPlayed || 0) + 1;
    r.score += res.total;
    run.money += res.money;
    if (bossActive(run, 'fee') && run.money > 0) {
      res.fee = Math.min(run.money, ids.length);
      run.money -= res.fee;
    }
    // 只吃一味：記下第一手的牌型
    if (bossActive(run, 'onetype') && !r.oneType && !res.rejected) r.oneType = res.hand;
    run.nightPlayed = run.nightPlayed || [];
    for (const id of ids) if (!run.nightPlayed.includes(id)) run.nightPlayed.push(id);
    run.stats.hands += 1;
    run.stats.cards = (run.stats.cards || 0) + ids.length;
    if (res.hand === 'sflush' && !res.rejected) {
      const rs = new Set(ids.map((id) => res.snap[id].rank));
      if ([10, 11, 12, 13, 14].every((x) => rs.has(x))) run.stats.royal = true;
    }
    const counts = (run.stats.handCounts = run.stats.handCounts || {});
    counts[res.hand] = (counts[res.hand] || 0) + 1;
    if (res.total > run.stats.best) { run.stats.best = res.total; run.stats.bestHand = res.hand; }
    r.hand = r.hand.filter((id) => !ids.includes(id));
    r.used.push(...ids);
    // 炭燒掉的牌離開牌組
    if (res.burned.length) run.deck = run.deck.filter((c) => !res.burned.includes(c.id));
    // 會變化的攤販
    for (const v of run.vendors) {
      if (v.id === 'icecream') v.n -= 3;
      if (v.id === 'soda') v.n -= 1;
      if (v.id === 'dragon' && res.hand === 'high' && v.n) { v.n = 0; res.dragonReset = true; }
    }
    const melted = run.vendors.filter((v) => v.id === 'icecream' && v.n <= 0);
    const fizzled = run.vendors.filter((v) => v.id === 'soda' && v.n <= 0);
    if (melted.length || fizzled.length) {
      run.vendors = run.vendors.filter((v) => !melted.includes(v) && !fizzled.includes(v));
      if (melted.length) res.melted = melted.length;
      if (fizzled.length) res.fizzled = fizzled.length;
    }
    // 蚊子：吸掉這手計分牌的貼紙，永久成長
    if (res.sucked && res.sucked.length) {
      for (const v of run.vendors) if (v.id === 'mosquito') v.n = (v.n || 0) + res.sucked.length;
      for (const id of res.sucked) { const c = getCard(run, id); if (c) c.sticker = null; }
    }
    // 銀樓：打出的人頭牌計分後貼上「金」
    if (hasVendor(run, 'jewelry') && !res.rejected) {
      const gilded = res.scoringIds.filter((id) => { const c = getCard(run, id); return c && faceOf(run, c) && !isDebuffed(run, c); });
      for (const id of gilded) getCard(run, id).sticker = 'gold';
      if (gilded.length) res.gilded = gilded;
    }
    // 集點卡：集滿送道具（道具欄滿就換 $4）
    if (res.stampPts) {
      run.points = (run.points || 0) + res.stampPts;
      res.stampGifts = [];
      while (run.points >= LH.STAMP_GOAL) {
        run.points -= LH.STAMP_GOAL;
        if (run.items.length < itemSlots(run)) {
          const it = randomItem(run);
          run.items.push(it);
          res.stampGifts.push(it);
        } else {
          run.money += 4;
          res.stampCash = (res.stampCash || 0) + 4;
        }
      }
    }
    // 鏡子攤：每關第一手只打 1 張，就複製那張牌（回到手上）
    if (r.handsPlayed === 1 && ids.length === 1 && hasVendor(run, 'mirror')) {
      const src = getCard(run, ids[0]) || res.snap[ids[0]];
      const copy = { ...src, id: run.nextId++ };
      run.deck.push(copy);
      r.hand.push(copy.id);
      cardsAdded(run, 1);
      res.mirrored = copy.id;
    }
    // 黑市掮客：每關第一手只打 1 張 6，收走它換一個黑市貨
    if (r.handsPlayed === 1 && ids.length === 1 && hasVendor(run, 'broker') && run.items.length < itemSlots(run)) {
      const c = getCard(run, ids[0]);
      if (c && c.rank === 6) {
        run.deck = run.deck.filter((x) => x.id !== c.id);
        const it = randomBlack(run);
        run.items.push(it);
        res.brokered = it;
      }
    }
    // 大風吹、夜市大停電：攤販順序打亂
    if ((bossActive(run, 'shuffle') || bossActive(run, 'darkness')) && run.vendors.length > 1) {
      shuffle(run, run.vendors);
      res.shuffled = true;
    }
    if (updateOrder(run, res)) res.orderDone = r.order;
    if (bossActive(run, 'rat') && r.hand.length && r.score < r.target) {
      res.ratLost = [];
      for (let k = 0; k < 2 && r.hand.length; k++) {
        const lost = pick(run, r.hand);
        r.hand = r.hand.filter((id) => id !== lost);
        r.used.push(lost);
        res.ratLost.push(lost);
      }
    }
    r.lastPlay = res;
    if (r.score >= r.target) {
      run.phase = 'cashout';
      res.status = 'won';
    } else {
      // 物價飛漲：沒過關，目標再漲
      if (bossActive(run, 'inflation')) {
        r.target = Math.round((r.target * 1.25) / 10) * 10;
        res.inflated = r.target;
      }
      res.drawn = drawToHand(run);
      rollBlocked(run);
      rollLocked(run);
      if (r.plays <= 0 || r.hand.length === 0) {
        // 救生圈：分數有目標的 1/3 就算過關
        const buoy = run.vendors.findIndex((v) => v.id === 'lifebuoy');
        if (buoy >= 0 && r.score * 3 >= r.target) {
          run.vendors.splice(buoy, 1);
          run.phase = 'cashout';
          res.status = 'won';
          res.saved = true;
        } else {
          run.phase = 'over';
          res.status = 'lost';
        }
      } else res.status = 'continue';
    }
    return res;
  }

  // 調整手牌順序：選的牌移到最左或最右（計分由左到右）
  function moveCards(run, ids, dir) {
    const r = run.round;
    if (!r || run.phase !== 'play') return { error: '現在不能移動' };
    if (!ids.length) return { error: '先選要移動的牌' };
    const sel = r.hand.filter((id) => ids.includes(id));
    const rest = r.hand.filter((id) => !ids.includes(id));
    r.hand = dir < 0 ? [...sel, ...rest] : [...rest, ...sel];
    return {};
  }

  function swap(run, ids) {
    const r = run.round;
    if (!r || run.phase !== 'play') return { error: '現在不能換牌' };
    if (!ids.length) return { error: '先選要換掉的牌' };
    if (ids.length > C().maxSelect) return { error: `最多換 ${C().maxSelect} 張` };
    if (r.swaps <= 0) return { error: '沒有換牌次數了' };
    // 牌堆空了還把整手換掉，會變成沒牌可出
    if (!r.drawPile.length && r.hand.every((id) => ids.includes(id))) return { error: '牌堆沒牌了，手上至少要留一張' };
    const lk = lockedCard(run);
    if (lk != null && ids.includes(lk)) return { error: '鐵捲門：🔒 鎖住的牌不能換掉' };
    const first = !r.swapsUsed;
    const cards = r.hand.filter((id) => ids.includes(id)).map((id) => getCard(run, id));
    r.swaps -= 1;
    r.swapsUsed = (r.swapsUsed || 0) + 1;
    run.stats.swapped = (run.stats.swapped || 0) + ids.length;
    r.hand = r.hand.filter((id) => !ids.includes(id));
    r.used.push(...ids);
    for (const v of run.vendors) {
      if (v.id === 'claw') v.n = (v.n || 0) + 4 * ids.length;
      if (v.id === 'hotpot') v.n = (v.n || 0) + ids.length;
    }
    const money = run.vendors.filter((v) => v.id === 'delivery').length;
    run.money += money;
    // 回鍋肉：每關第一次換牌，換掉的牌組成的牌型升級
    let leveled = null;
    const cooks = run.vendors.filter((v) => v.id === 'twicecooked').length;
    if (first && cooks && cards.length) {
      leveled = evalFor(run, cards).hand;
      run.handLevels[leveled] += cooks;
    }
    return { drawn: drawToHand(run), money, leveled };
  }

  // ---------- 過關結算 ----------
  function cashOut(run) {
    const r = run.round;
    const lines = [];
    // 利息：結算前身上每 $5 給 $1
    const cap = interestCap(run);
    const interest = Math.min(cap, Math.floor(Math.max(0, run.money) / LH.INTEREST.per));
    if (r.reward === 0 && bossActive(run, 'rent')) lines.push({ text: '🏠 房東收租，沒有過關獎金', money: 0 });
    else lines.push({ text: `過關獎金（${stageInfo(run).name}）`, money: r.reward });
    if (r.plays > 0 && !bossActive(run, 'rent')) lines.push({ text: `剩下 ${r.plays} 次出牌`, money: r.plays });
    if (r.score >= r.target * 2) lines.push({ text: '爆攤！分數超過目標兩倍', money: 2 });
    if (r.order && r.order.done) {
      const o = LH.ORDER_BY_ID[r.order.id];
      lines.push({ text: `${o.icon} ${o.who}的點單：${orderText(r.order)}`, money: o.reward });
    }
    for (const v of run.vendors) {
      if (v.id === 'cat') lines.push({ text: '🐱 招財貓', money: 3 });
      if (v.id === 'receipt' && chance(run, 0.2)) lines.push({ text: '🧾 發票中獎！', money: 10 });
      if (v.id === 'piggy') {
        const m = Math.min(5, Math.floor(Math.max(0, run.money) / 5));
        if (m) lines.push({ text: '🐷 存錢筒', money: m });
      }
      if (v.id === 'ninegrid') {
        const k = run.deck.filter((c) => c.rank === 9).length;
        if (k) lines.push({ text: `9️⃣ 九宮格（牌組有 ${k} 張 9）`, money: k });
      }
    }
    if (interest) lines.push({ text: `🏦 利息（每 $${LH.INTEREST.per} 給 $1，上限 $${cap}）`, money: interest });
    const rentals = run.vendors.filter((v) => v.rental).length;
    if (rentals) lines.push({ text: `💸 押租 ${rentals} 攤`, money: -3 * rentals });
    let total = 0;
    for (const l of lines) total += l.money;
    run.money += total;
    if (total < 0) run.money = Math.max(run.money, Math.min(0, -debtLimit(run)));
    const gifts = [];
    for (const v of run.vendors) {
      if (v.id === 'lottery' && chance(run, 1 / 3) && run.items.length < itemSlots(run)) {
        const it = randomItem(run);
        run.items.push(it);
        gifts.push(it);
      }
    }
    // 過關後會成長、消耗的攤販
    const wraps = run.vendors.filter((v) => v.id === 'wrap').length;
    for (const v of run.vendors) {
      if (v.id === 'dragon' || v.id === 'century') v.n = (v.n || 0) + 1;
      if (v.id === 'antique') v.sv = (v.sv || 0) + 2;
      if (v.id === 'redbean') v.n = (v.n || 0) - 1;
      if (v.id === 'popup') v.n = Math.min(2, (v.n || 0) + 1);
      if (v.lease) v.lease -= 1;
      if (wraps) v.sv = (v.sv || 0) + wraps;
    }
    const notes = [];
    run.vendors = run.vendors.filter((v) => {
      if (v.id === 'sparkler' && chance(run, 0.2)) { notes.push('🎇 仙女棒燒完了'); return false; }
      if (v.id === 'redbean' && v.n <= 0) { notes.push('🫘 紅豆餅吃完了'); return false; }
      if (v.id === 'banana' && chance(run, 1 / 6)) { notes.push('🍌 香蕉爛掉了'); return false; }
      if (v.lease !== undefined && v.lease <= 0) { notes.push(`⏳ ${LH.VENDOR_BY_ID[v.id].name}租約到期，搬走了`); return false; }
      return true;
    });
    const wasBoss = r.boss;
    const final = wasBoss && bossFinal(run);
    if (wasBoss) run.stats.bosses = (run.stats.bosses || 0) + 1;
    if (final) run.stats.finals = (run.stats.finals || 0) + 1;
    run.lastCashout = { lines, total, gifts, notes };
    run.round = null;
    if (wasBoss && run.night === LH.FINAL_NIGHT && !run.endless) {
      run.phase = 'won';
    } else {
      openShop(run);
    }
    return run.lastCashout;
  }


  function continueEndless(run) {
    run.endless = true;
    openShop(run);
  }

  // 商店結束 → 下一關
  function leaveShop(run) {
    run.shop = null;
    if (run.stage === 2) {
      run.night += 1;
      run.stage = 0;
      startNight(run);
    } else run.stage += 1;
    run.phase = 'select';
    run.event = null;
    if (rand(run) < LH.EVENT_CHANCE) {
      const pool = LH.EVENTS.filter((e) => !(e.id === 'junk' && !run.vendors.length) && !(e.id === 'retire' && run.night < 3));
      run.event = pick(run, pool).id;
    }
  }

  // ---------- 跳過關卡拿好康 ----------
  function skipStage(run) {
    if (run.phase !== 'select') return { error: '現在不能跳過' };
    if (run.event) return { error: '先處理眼前的事' };
    if (LH.STAGES[run.stage].boss) return { error: '地頭蛇關卡不能跳過' };
    const id = (run.skipPerks || [])[run.stage];
    const perk = LH.PERK_BY_ID[id];
    if (!perk) return { error: '沒有好康可以拿' };
    const out = { perk: id, text: perk.desc };
    switch (id) {
      case 'cash': run.money += 7; out.money = 7; out.text = '+$7'; break;
      case 'interest': {
        const m = Math.min(10, Math.floor(Math.max(0, run.money) / 5));
        run.money += m;
        out.money = m;
        out.text = `利息 +$${m}`;
        break;
      }
      case 'fortune': {
        const fav = favHand(run);
        const other = pick(run, visibleHands(run).filter((h) => h.id !== fav)).id;
        run.handLevels[fav] += 1;
        run.handLevels[other] += 1;
        out.text = `「${LH.HAND_BY_ID[fav].name}」和「${LH.HAND_BY_ID[other].name}」各升 1 級`;
        break;
      }
      case 'sticker': out.cards = decorate(run, 'sticker', 4); out.text = `${out.cards.length} 張牌貼上隨機貼紙`; break;
      case 'stamp': out.cards = decorate(run, 'stamp', 3); out.text = `${out.cards.length} 張牌蓋上隨機印章`; break;
      case 'bighand': run.nextStage = { hand: ((run.nextStage && run.nextStage.hand) || 0) + 2 }; break;
      default: (run.perks = run.perks || []).push(id);
    }
    run.stats.skips = (run.stats.skips || 0) + 1;
    for (const v of run.vendors) if (v.id === 'candy') v.n = (v.n || 0) + 1;
    run.skipPerks[run.stage] = null;
    run.stage += 1;
    return out;
  }

  // ---------- 夜市奇遇 ----------
  function stickRandom(run, sticker, n) {
    const bare = shuffle(run, run.deck.filter((c) => !c.sticker));
    const hit = bare.slice(0, n);
    for (const c of hit) c.sticker = sticker;
    return hit.map((c) => c.id);
  }
  function resolveEvent(run, choice) {
    const ev = LH.EVENT_BY_ID[run.event];
    if (!ev) return { error: '沒有事件' };
    const ch = ev.choices[choice];
    if (!ch) return { error: '沒有這個選項' };
    if (ch.cost && run.money < ch.cost) return { error: '錢不夠' };
    if (ev.id === 'retire' && choice === 0 && run.vendors.length >= vendorSlots(run)) return { error: '攤位滿了，先賣掉一個攤販' };
    run.money -= ch.cost || 0;
    const out = { event: ev.id, choice, good: true };
    const leave = choice === ev.choices.length - 1 && ev.choices.length > 1;
    if (leave) {
      out.text = '你笑笑地離開了。';
      out.good = false;
    } else switch (ev.id) {
      case 'cat':
        if (rand(run) < 0.5) { run.money += 7; out.text = '橘貓叼來一個紅包！+$7'; out.money = 7; }
        else { out.text = '牠吃飽就趴在你腳邊睡著了。'; out.good = false; }
        break;
      case 'critic': {
        const hs = shuffle(run, visibleHands(run).map((h) => h.id)).slice(0, 2);
        for (const h of hs) run.handLevels[h] += 1;
        out.text = `「${hs.map((h) => LH.HAND_BY_ID[h].name).join('」和「')}」各升 1 級`;
        break;
      }
      case 'fire': {
        const sticker = choice === 0 ? 'charcoal' : 'ice';
        out.cards = stickRandom(run, sticker, 3);
        out.text = `${out.cards.length} 張牌貼上「${LH.STICKERS[sticker].name}」`;
        break;
      }
      case 'dice':
        if (rand(run) < 0.5) { run.money += 12; out.text = '十八啦！贏了 $12'; out.money = 12; }
        else { out.text = '扁精……$5 沒了。'; out.good = false; }
        break;
      case 'junk': {
        const v = run.vendors.pop();
        const def = LH.VENDOR_BY_ID[v.id];
        const price = def.price + (v.star ? LH.STAR.price : 0);
        run.money += price;
        out.money = price;
        out.text = `${def.icon} ${def.name}賣了 $${price}`;
        soldVendor(run);
        break;
      }
      case 'raffle':
        if (run.items.length < itemSlots(run)) {
          const it = randomItem(run);
          run.items.push(it);
          out.text = `摸到「${LH.ITEM_BY_ID[it].name}」！`;
        } else { run.money += 3; out.money = 3; out.text = '道具欄滿了，換成 $3 現金'; }
        break;
      case 'busker':
        out.cards = stickRandom(run, 'gold', 2);
        out.text = `他多唱一首送你：${out.cards.length} 張牌貼上「金」`;
        break;
      case 'sweep': {
        if (run.deck.length <= 24) { out.text = '牌太少了，清潔隊員揮揮手走了。'; out.good = false; break; }
        const low = shuffle(run, run.deck.slice()).sort((a, b) => a.rank - b.rank).slice(0, 3);
        run.deck = run.deck.filter((c) => !low.includes(c));
        out.text = `收走了 ${low.map((c) => LH.SUIT_SYMBOL[c.suit] + rankLabel(c.rank)).join('、')}`;
        break;
      }
      case 'retire': {
        const owned = run.vendors.map((v) => v.id);
        const pool = LH.VENDORS.filter((d) => d.rarity === 4 && !owned.includes(d.id));
        const d = pick(run, pool.length ? pool : LH.VENDORS.filter((x) => x.rarity === 4));
        run.vendors.push(newVendor(run, d.id));
        out.text = `${d.icon} ${d.name}的招牌交給你了！`;
        out.vendor = run.vendors.length - 1;
        break;
      }
      case 'stampday':
        out.cards = decorate(run, 'stamp', 3);
        out.text = `${out.cards.length} 張牌蓋上了隨機印章`;
        break;
    }
    run.event = null;
    return out;
  }

  // ---------- 商店 ----------
  const vendorSlots = (run) => C().vendorSlots + (run.upgrades.vslot ? 1 : 0) + (run.upgrades.vslot2 ? 1 : 0) + (run.vslotMod || 0) + cartMod(run).vslot;
  const itemSlots = (run) => C().itemSlots + (run.upgrades.islot ? 1 : 0) + (run.upgrades.islot2 ? 1 : 0) + cartMod(run).islot;
  // 賒帳簿：可以欠到 -$20
  const debtLimit = (run) => (hasVendor(run, 'credit') ? 20 : 0);
  const canAfford = (run, cost) => run.money - cost >= -debtLimit(run);
  const interestCap = (run) => (run.upgrades.savings2 ? 20 : run.upgrades.savings ? 10 : LH.INTEREST.cap);
  const rerollDiscount = (run) => (run.upgrades.discount ? 2 : 0) + (run.upgrades.discount2 ? 2 : 0);
  // 夜市等級 4 起：商店攤販可能是釘子戶、短租、押租
  function rollLease(run, id) {
    const lv = run.level || 1;
    if (!id || lv < 4 || LH.VENDOR_BY_ID[id].rarity === 4) return null;
    const opts = Object.keys(LH.LEASE).filter((k) => lv >= LH.LEASE[k].minLv);
    if (rand(run) >= 0.3) return null;
    return pick(run, opts);
  }
  // 黑市貨：稀有的那兩個機率低
  function randomBlack(run) {
    const pool = LH.ITEMS.filter((i) => i.type === 'black');
    let x = rand(run) * pool.reduce((a, i) => a + (i.rare ? 1 : 4), 0);
    for (const i of pool) if ((x -= i.rare ? 1 : 4) < 0) return i.id;
    return pool[0].id;
  }

  function randomVendor(run, exclude, minRarity = 1) {
    // 老字號（rarity 4）不會在一般商店出現
    const pool = LH.VENDORS.filter((v) => !exclude.includes(v.id) && (minRarity === 4 ? v.rarity === 4 : v.rarity >= minRarity && v.rarity <= 3));
    if (!pool.length) return null;
    const weight = { 1: 70, 2: 25, 3: 8, 4: 1 };
    let sum = pool.reduce((s, v) => s + weight[v.rarity], 0);
    let x = rand(run) * sum;
    for (const v of pool) if ((x -= weight[v.rarity]) < 0) return v.id;
    return pool[pool.length - 1].id;
  }
  function randomItem(run, where = 'shop') {
    const door = !!(run.upgrades && run.upgrades.backdoor);
    const blackP = where === 'pack' ? (door ? 0.15 : 0.06) : door ? 0.06 : 0;
    if (blackP && rand(run) < blackP) return randomBlack(run);
    const x = rand(run);
    const type = x < 0.4 ? 'fortune' : x < 0.78 ? 'snack' : 'ticket';
    return pick(run, LH.ITEMS.filter((i) => i.type === type && (type !== 'fortune' || handVisible(run, i.hand)))).id;
  }
  function rollShop(run) {
    const s = run.shop;
    const exclude = run.vendors.map((v) => v.id);
    const vendors = [];
    for (let i = 0; i < C().shopVendors; i++) vendors.push(randomVendor(run, [...exclude, ...vendors]));
    const items = [];
    for (let i = 0; i < C().shopItems; i++) items.push(randomItem(run));
    s.vendors = vendors;
    s.stars = vendors.map((id) => !!id && rand(run) < LH.STAR.chance);
    s.free = vendors.map(() => false);
    s.flags = vendors.map((id) => rollLease(run, id));
    s.items = items;
  }
  function openShop(run) {
    run.phase = 'shop';
    run.shop = {
      vendors: [],
      items: [],
      stars: [],
      free: [],
      packs: 1,
      packFree: 0,
      packChoices: null,
      rerollCost: Math.max(1, C().rerollBase - rerollDiscount(run)),
      freeRerolls: 0,
      mcUsed: false,
      perks: [],
    };
    rollShop(run);
    // 跳關拿到的商店好康
    const s = run.shop;
    const perks = run.perks || [];
    run.perks = [];
    s.perks = perks.slice();
    const extra = (minRarity) => {
      const id = randomVendor(run, [...run.vendors.map((v) => v.id), ...s.vendors], minRarity);
      if (!id) return;
      s.vendors.push(id);
      s.stars.push(false);
      s.free.push(false);
      s.flags.push(null);
    };
    for (const p of perks) {
      if (p === 'rare') extra(2);
      if (p === 'legend') extra(4);
      if (p === 'pack') { s.packs += 1; s.packFree += 1; }
      if (p === 'reroll') s.freeRerolls += 3;
    }
    for (const p of perks) {
      if (p === 'star') s.stars = s.vendors.map(() => true);
      if (p === 'freevendor' && s.free.length) s.free[0] = true;
    }
  }
  // 重抽價錢：免費重抽（好康、叫賣哥）優先
  function rerollPrice(run) {
    const s = run.shop;
    return s.freeRerolls > 0 || (hasVendor(run, 'mc') && !s.mcUsed) ? 0 : s.rerollCost;
  }
  function reroll(run) {
    const s = run.shop;
    const cost = rerollPrice(run);
    if (!canAfford(run, cost)) return { error: '錢不夠' };
    run.stats.rerolls = (run.stats.rerolls || 0) + 1;
    if (cost === 0) {
      if (s.freeRerolls > 0) s.freeRerolls -= 1;
      else s.mcUsed = true;
    } else {
      run.money -= cost;
      s.rerollCost += 1;
    }
    for (const v of run.vendors) if (v.id === 'mc') v.n = (v.n || 0) + 1;
    rollShop(run);
    return { free: cost === 0 };
  }
  // 新攤販（柑仔店會記得這局已經跳過幾關）
  function newVendor(run, id, star) {
    const d = LH.VENDOR_BY_ID[id];
    const v = { id, n: d.init || 0 };
    if (id === 'candy') v.n = (run.stats && run.stats.skips) || 0;
    if (star) v.star = true;
    return v;
  }
  function buyVendor(run, idx) {
    const s = run.shop;
    const id = s.vendors[idx];
    if (!id) return { error: '已售出' };
    const price = shopVendorPrice(run, idx);
    if (!canAfford(run, price)) return { error: '錢不夠' };
    if (run.vendors.length >= vendorSlots(run)) return { error: '攤位滿了，先賣掉一個' };
    run.money -= price;
    const v = newVendor(run, id, !!(s.stars && s.stars[idx]));
    const flag = s.flags && s.flags[idx];
    if (flag === 'nail') v.nail = true;
    if (flag === 'lease') v.lease = 5;
    if (flag === 'rental') v.rental = true;
    run.vendors.push(v);
    s.vendors[idx] = null;
    return {};
  }
  // 商店道具價錢（舊書攤：祕方免費）
  const itemPrice = (run, id) => {
    const it = LH.ITEM_BY_ID[id];
    return it.type === 'fortune' && hasVendor(run, 'bookstall') ? 0 : it.price;
  };
  function buyItem(run, idx) {
    const id = run.shop.items[idx];
    if (!id) return { error: '已售出' };
    const price = itemPrice(run, id);
    if (!canAfford(run, price)) return { error: '錢不夠' };
    if (run.items.length >= itemSlots(run)) return { error: '道具欄滿了' };
    run.money -= price;
    run.items.push(id);
    run.shop.items[idx] = null;
    return {};
  }
  function buyUpgrade(run) {
    const id = run.nightUpgrade;
    if (!id) return { error: '今晚沒有升級' };
    const u = LH.UPGRADE_BY_ID[id];
    if (!canAfford(run, u.price)) return { error: '錢不夠' };
    run.money -= u.price;
    run.upgrades[id] = true;
    run.nightUpgrade = null;
    if (run.shop) run.shop.rerollCost = Math.max(1, run.shop.rerollCost - (id === 'discount' || id === 'discount2' ? 2 : 0));
    return {};
  }
  const PACK_PRICE = 4;
  const packPrice = (run) => (run.shop && run.shop.packFree > 0 ? 0 : PACK_PRICE);
  function buyPack(run) {
    const s = run.shop;
    if (!(s.packs > 0)) return { error: '福袋賣完了' };
    const cost = packPrice(run);
    if (!canAfford(run, cost)) return { error: '錢不夠' };
    if (run.items.length >= itemSlots(run)) return { error: '道具欄滿了' };
    run.money -= cost;
    s.packs -= 1;
    if (s.packFree > 0) s.packFree -= 1;
    const choices = [];
    // 招牌菜單：一定有一份最常打牌型的祕方
    if (run.upgrades.menu && run.stats.hands) choices.push('fortune_' + favHand(run));
    while (choices.length < 3) {
      const id = randomItem(run, 'pack');
      if (!choices.includes(id)) choices.push(id);
    }
    s.packChoices = choices;
    return { choices };
  }
  function choosePack(run, idx) {
    const s = run.shop;
    if (!s.packChoices) return { error: '沒有福袋' };
    if (idx >= 0) run.items.push(s.packChoices[idx]);
    s.packChoices = null;
    return {};
  }
  const sellPrice = (price) => Math.max(1, Math.floor(price / 2));
  const shopVendorPrice = (run, idx) => {
    const s = run.shop;
    if (s.free && s.free[idx]) return 0;
    if (s.flags && s.flags[idx] === 'rental') return 1;
    return LH.VENDOR_BY_ID[s.vendors[idx]].price + (s.stars && s.stars[idx] ? LH.STAR.price : 0);
  };
  // 賣出價：原價一半，名店多一點；古董攤、包裝攤會讓它變高
  const vendorSellPrice = (v) => (v.rental ? 1 : sellPrice(LH.VENDOR_BY_ID[v.id].price + (v.star ? LH.STAR.price : 0)) + (v.sv || 0));
  // 賣掉攤販之後：資源回收成長、強迫讓攤解除
  function soldVendor(run) {
    for (const o of run.vendors) if (o.id === 'recycle') o.n = (o.n || 0) + 1;
    const wasDue = run.round && bossActive(run, 'toll') && !run.round.tolled;
    if (run.round) run.round.tolled = true;
    return wasDue;
  }
  function sellVendor(run, idx) {
    const v = run.vendors[idx];
    if (!v) return { error: '沒有這個攤販' };
    if (v.nail) return { error: '📌 釘子戶賣不掉' };
    run.money += vendorSellPrice(v);
    run.vendors.splice(idx, 1);
    const out = { toll: soldVendor(run) };
    // 危機處理公關：地頭蛇關卡賣掉，規則失效
    if (v.id === 'pr' && run.phase === 'play' && run.round && run.round.boss && !run.round.noBoss && !bossImmune(run)) {
      out.added = cancelBoss(run);
      out.text = '📢 公關搞定了，地頭蛇的規則失效！';
    }
    // 快閃店：擺滿 2 關，賣掉時複製一個隨機攤販
    if (v.id === 'popup' && (v.n || 0) >= 2 && run.vendors.length) {
      const src = pick(run, run.vendors);
      run.vendors.push(newVendor(run, src.id, !!src.star));
      out.text = `⛺ 快閃店複製了${LH.VENDOR_BY_ID[src.id].icon}${LH.VENDOR_BY_ID[src.id].name}`;
      out.vendor = run.vendors.length - 1;
    }
    return out;
  }
  function moveVendor(run, idx, dir) {
    const j = idx + dir;
    if (j < 0 || j >= run.vendors.length) return {};
    [run.vendors[idx], run.vendors[j]] = [run.vendors[j], run.vendors[idx]];
    return {};
  }
  function sellItem(run, idx) {
    const id = run.items[idx];
    if (!id) return { error: '沒有這個道具' };
    run.money += sellPrice(LH.ITEM_BY_ID[id].price);
    run.items.splice(idx, 1);
    return {};
  }

  // 讓本關地頭蛇的規則失效（陳情書、危機處理公關）；回傳補進手上的牌
  function cancelBoss(run) {
    const r = run.round;
    // 先記下哪些規則開局時有扣，再關掉地頭蛇
    const rain = bossRule(run, 'rain'), police = bossRule(run, 'police'), blackout = bossRule(run, 'blackout');
    const needle = bossRule(run, 'needle'), rent = bossRule(run, 'rent'), inflation = bossRule(run, 'inflation');
    r.noBoss = true;
    if (rain) r.plays += 1;
    // 一翻兩瞪眼：補回原本的出牌次數
    if (needle) r.plays += Math.max(0, stageParams(run, false).plays - 1);
    if (rent) r.reward = Math.max(1, LH.STAGES[2].reward + cartMod(run).reward);
    if (inflation) r.target = r.baseTarget || r.target;
    if (police) r.swaps += r.baseSwaps !== undefined ? r.baseSwaps : C().swaps;
    if (blackout) {
      r.handSize += 2;
      return drawToHand(run);
    }
    return [];
  }

  // 黑市貨會用到：把一張手牌換成幾張新牌（新牌貼隨機貼紙，放進手牌和牌組）
  function swapInCards(run, ranks) {
    const r = run.round;
    const gone = pick(run, r.hand);
    run.deck = run.deck.filter((c) => c.id !== gone);
    r.hand = r.hand.filter((id) => id !== gone);
    const stickers = Object.keys(LH.STICKERS);
    const added = ranks.map((rank) => {
      const c = { id: run.nextId++, rank, suit: pick(run, LH.SUITS), sticker: pick(run, stickers), stamp: null };
      run.deck.push(c);
      r.hand.push(c.id);
      return c.id;
    });
    cardsAdded(run, added.length);
    return { removed: [gone], added };
  }
  // 收掉攤販（釘子戶除外），留下 keep
  const clearVendors = (run, keep) => { run.vendors = run.vendors.filter((v) => v === keep || v.nail); };

  // 使用道具；ids 為選取的手牌
  function useItem(run, idx, ids = []) {
    const it = LH.ITEM_BY_ID[run.items[idx]];
    if (!it) return { error: '沒有這個道具' };
    if (it.targets > 0 || it.when === 'play') {
      if (run.phase !== 'play') return { error: it.targets ? '要在出牌時對手牌使用' : '要在出牌時使用' };
    }
    if (it.targets > 0) {
      const min = it.minTargets || 1;
      if (ids.length < min) return { error: min === it.targets ? `先選 ${min} 張手牌` : `先選 1～${it.targets} 張手牌` };
      if (ids.length > it.targets) return { error: `最多選 ${it.targets} 張` };
    }
    if ((it.id === 'recruit' || it.id === 'mystery') && run.vendors.length >= vendorSlots(run)) return { error: '攤位滿了，先賣掉一個' };
    // 不能把手牌清光（清光就沒牌可出了）
    if (run.round && run.phase === 'play') {
      const rr = run.round;
      if (it.remove && rr.hand.every((id) => ids.includes(id))) return { error: '手上至少要留一張牌' };
      if (it.id === 'bigclean' && rr.hand.length + rr.drawPile.length <= 4) return { error: '牌不夠了，大掃除會把手牌清光' };
    }
    if (it.id !== 'petition' && run.phase === 'play' && bossActive(run, 'inspect')) return { error: '環保稽查：這關不能用道具' };
    if ((it.id === 'allin' || it.id === 'takeover') && !run.vendors.length) return { error: '要先有攤販' };
    if (it.id === 'takeover' && run.vendors.filter((v) => v.nail).length + 2 > vendorSlots(run)) return { error: '釘子戶太多，沒地方放了' };
    if (it.id === 'heritage' && run.vendors.length >= vendorSlots(run)) return { error: '攤位滿了，先賣掉一個' };
    if (it.id === 'furnace' && run.round && run.round.hand.length + run.round.drawPile.length <= 5) return { error: '牌不夠了，熔爐會把手牌清光' };
    if (it.id === 'petition') {
      if (!run.round || !run.round.boss) return { error: '要在地頭蛇關卡使用' };
      if (bossImmune(run) || run.round.noBoss) return { error: '地頭蛇的規則已經沒效了' };
    }
    const r = run.round;
    const out = { item: it.id };
    if (it.type === 'fortune') {
      run.handLevels[it.hand] += 1;
      for (const v of run.vendors) if (v.id === 'fortune') v.n = (v.n || 0) + 2;
      out.text = `${LH.HAND_BY_ID[it.hand].name} 升到 Lv.${run.handLevels[it.hand]}`;
    } else if (it.money) {
      run.money += it.money;
      out.text = `+$${it.money}`;
    } else if (it.sticker) {
      for (const id of ids) getCard(run, id).sticker = it.sticker;
      out.text = `貼上「${LH.STICKERS[it.sticker].name}」`;
    } else if (it.stamp) {
      for (const id of ids) getCard(run, id).stamp = it.stamp;
      out.text = `蓋上「${LH.STAMPS[it.stamp].label}」`;
    } else if (it.suit) {
      for (const id of ids) getCard(run, id).suit = it.suit;
      out.text = `變成 ${LH.SUIT_SYMBOL[it.suit]}`;
    } else if (it.remove) {
      run.deck = run.deck.filter((c) => !ids.includes(c.id));
      r.hand = r.hand.filter((id) => !ids.includes(id));
      out.text = `移除 ${ids.length} 張牌`;
      out.removed = ids.slice();
    } else if (it.copy) {
      const src = getCard(run, ids[0]);
      const copy = { ...src, id: run.nextId++ };
      run.deck.push(copy);
      r.hand.push(copy.id);
      cardsAdded(run, 1);
      out.text = '複製成功';
      out.added = [copy.id];
    } else if (it.type === 'black') {
      run.stats.black = (run.stats.black || 0) + 1;
      switch (it.id) {
        case 'allin': {
          const keep = pick(run, run.vendors);
          keep.star = true;
          clearVendors(run, keep);
          out.text = `${LH.VENDOR_BY_ID[keep.id].icon}${LH.VENDOR_BY_ID[keep.id].name}變成名店⭐，其他攤販收掉了`;
          break;
        }
        case 'takeover': {
          const keep = pick(run, run.vendors);
          clearVendors(run, keep);
          run.vendors.push(newVendor(run, keep.id, !!keep.star));
          out.text = `頂下了第二間${LH.VENDOR_BY_ID[keep.id].icon}${LH.VENDOR_BY_ID[keep.id].name}，其他攤販收掉了`;
          out.vendor = run.vendors.length - 1;
          break;
        }
        case 'dye': {
          const suit = pick(run, LH.SUITS);
          for (const id of r.hand) getCard(run, id).suit = suit;
          out.text = `手牌全部染成 ${LH.SUIT_SYMBOL[suit]}`;
          break;
        }
        case 'furnace': {
          const gone = shuffle(run, r.hand.slice()).slice(0, 5);
          run.deck = run.deck.filter((c) => !gone.includes(c.id));
          r.hand = r.hand.filter((id) => !gone.includes(id));
          run.money += 20;
          out.money = 20;
          out.removed = gone;
          out.added = drawToHand(run);
          out.text = `熔掉 ${gone.length} 張牌，+$20`;
          break;
        }
        case 'brand': case 'aces': case 'bulk': {
          const ranks = it.id === 'brand' ? [11, 12, 13].map(() => randInt(run, 11, 13))
            : it.id === 'aces' ? [14, 14] : [0, 0, 0, 0].map(() => randInt(run, 2, 10));
          const got = swapInCards(run, ranks);
          out.removed = got.removed;
          out.added = got.added;
          out.text = `換進 ${ranks.length} 張貼了貼紙的牌`;
          break;
        }
        case 'bootleg': {
          const src = getCard(run, ids[0]);
          out.added = [0, 1].map(() => {
            const copy = { ...src, id: run.nextId++ };
            run.deck.push(copy);
            r.hand.push(copy.id);
            return copy.id;
          });
          cardsAdded(run, 2);
          out.text = '盜版了 2 張';
          break;
        }
        case 'manual':
          for (const h of LH.HANDS) run.handLevels[h.id] += 1;
          for (const v of run.vendors) if (v.id === 'fortune') v.n = (v.n || 0) + 2;
          out.text = '所有牌型升 1 級！';
          break;
        case 'shack':
          run.vslotMod = (run.vslotMod || 0) + 1;
          run.handSizeMod = (run.handSizeMod || 0) - 1;
          if (r) r.handSize = Math.max(1, r.handSize - 1);
          out.text = '攤販欄位 +1，手牌上限 -1';
          break;
        case 'heritage': {
          const owned = run.vendors.map((v) => v.id);
          const pool = LH.VENDORS.filter((d) => d.rarity === 4 && !owned.includes(d.id));
          const d = pick(run, pool.length ? pool : LH.VENDORS.filter((x) => x.rarity === 4));
          run.vendors.push(newVendor(run, d.id));
          out.text = `${d.icon} ${d.name}的招牌交給你了！`;
          out.vendor = run.vendors.length - 1;
          break;
        }
      }
    } else if (it.type === 'ticket') {
      switch (it.id) {
        case 'scratch': {
          const x = rand(run);
          if (x < 0.5) {
            const counts = run.stats.handCounts || {};
            const fav = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || pick(run, visibleHands(run)).id;
            run.handLevels[fav] += 2;
            for (const v of run.vendors) if (v.id === 'fortune') v.n = (v.n || 0) + 2;
            out.text = `大獎！「${LH.HAND_BY_ID[fav].name}」升 2 級`;
            out.prize = 'big';
          } else if (x < 0.75) {
            run.money += 4;
            out.text = '小獎！+$4';
            out.prize = 'small';
            out.money = 4;
          } else {
            out.text = '銘謝惠顧……下次再來';
            out.prize = 'none';
          }
          break;
        }
        case 'overtime': r.plays += 1; out.text = '出牌次數 +1'; break;
        case 'exchange': r.swaps += 2; out.text = '換牌次數 +2'; break;
        case 'twin': {
          const [a, b] = r.hand.filter((id) => ids.includes(id)).map((id) => getCard(run, id));
          a.rank = b.rank;
          out.text = `變成一對雙胞胎：${rankLabel(b.rank)}`;
          break;
        }
        case 'double': {
          const add = Math.min(15, Math.max(0, run.money));
          run.money += add;
          out.money = add;
          out.text = `加倍！+$${add}`;
          break;
        }
        case 'petition': {
          out.added = cancelBoss(run);
          out.text = '地頭蛇的規則失效了！';
          break;
        }
        case 'recruit': {
          const owned = run.vendors.map((v) => v.id);
          const pool = LH.VENDORS.filter((v) => v.rarity === 1 && !owned.includes(v.id));
          const v = pick(run, pool.length ? pool : LH.VENDORS.filter((x) => x.rarity === 1));
          run.vendors.push(newVendor(run, v.id));
          out.text = `${v.icon} ${v.name}進駐了`;
          out.vendor = run.vendors.length - 1;
          break;
        }
        case 'clearance': {
          const total = run.vendors.reduce((a, v) => a + vendorSellPrice(v), 0);
          const add = Math.min(25, total);
          run.money += add;
          out.money = add;
          out.text = `清倉！+$${add}`;
          break;
        }
        case 'wholesale': {
          const room = itemSlots(run) - (run.items.length - 1);
          const got = [];
          for (let k = 0; k < Math.min(2, room); k++) got.push(pick(run, LH.ITEMS.filter((i) => i.type === 'fortune' && handVisible(run, i.hand))).id);
          run.items.push(...got);
          out.text = `批到了 ${got.map((g) => LH.ITEM_BY_ID[g].name).join('、')}`;
          break;
        }
        case 'mystery': {
          const owned = run.vendors.map((v) => v.id);
          const pool = LH.VENDORS.filter((d) => (d.rarity === 2 || d.rarity === 3) && !owned.includes(d.id));
          const d = pick(run, pool);
          run.vendors.push(newVendor(run, d.id));
          run.money = Math.min(0, run.money);
          out.text = `${d.icon} ${d.name}進駐了！錢歸零`;
          out.vendor = run.vendors.length - 1;
          break;
        }
        case 'bigclean': {
          const gone = shuffle(run, r.hand.slice()).slice(0, 4);
          run.deck = run.deck.filter((c) => !gone.includes(c.id));
          r.hand = r.hand.filter((id) => !gone.includes(id));
          run.money += 10;
          out.money = 10;
          out.removed = gone;
          out.added = drawToHand(run);
          out.text = `清掉 ${gone.length} 張牌，+$10`;
          break;
        }
        case 'groupbuy': {
          const rank = randInt(run, 2, 14);
          for (const id of r.hand) getCard(run, id).rank = rank;
          run.handSizeMod = (run.handSizeMod || 0) - 1;
          r.handSize = Math.max(1, r.handSize - 1);
          out.text = `手牌全部變成 ${rankLabel(rank)}！手牌上限 -1`;
          break;
        }
      }
    }
    run.items.splice(idx, 1);
    return out;
  }

  // 舊存檔的道具和事件代號換成新的
  const RENAMED = { jiaobei: 'scratch', amulet: 'overtime', firecracker: 'exchange', redthread: 'twin', caishen: 'double', tudigong: 'recruit', teller: 'critic', ghost: 'busker' };
  // ---------- 成就 ----------
  // life：跨局累計（UI 存在這台裝置上）；have：已經拿到的成就
  function checkAchievements(run, life = {}, have = {}) {
    const st = run.stats || {};
    const won = run.phase === 'won' || !!run.endless;
    const lv = run.level || 1;
    const test = {
      n4: run.night >= 4, n8: run.night >= 8, win: won, endless: !!run.endless && run.night >= 12,
      lv3: won && lv >= 3, lv5: won && lv >= 5, lv8: won && lv >= 8,
      skipwin: won && (st.skips || 0) >= 6, noreroll: won && !st.rerolls,
      big1: st.best >= 1e4, big2: st.best >= 1e6, big3: st.best >= 1e8,
      royal: !!st.royal, flushfive: !!(st.handCounts || {}).flushfive,
      lv10: Object.values(run.handLevels).some((x) => x >= 10),
      rich: run.money >= 100, debt: run.money <= -10,
      tiny: run.deck.length <= 25, huge: run.deck.length >= 70,
      stars: run.vendors.filter((v) => v.star).length >= 3,
      legend: run.vendors.some((v) => LH.VENDOR_BY_ID[v.id] && LH.VENDOR_BY_ID[v.id].rarity === 4),
      black: (life.black || 0) >= 5, cards: (life.cards || 0) >= 1000, swapper: (life.swaps || 0) >= 1000,
      bosses: (life.bosses || 0) >= 25, final: (life.finals || 0) >= 1, collector: (life.seen || 0) >= 60,
    };
    return LH.ACHIEVEMENTS.filter((a) => !have[a.id] && test[a.id]).map((a) => a.id);
  }
  // 把這局新增的累計數字加進 life（run.stats.counted 記錄已經算過多少，存檔重開不會重算）
  const LIFE_KEYS = { cards: 'cards', swaps: 'swapped', bosses: 'bosses', finals: 'finals', black: 'black' };
  function syncLife(run, life) {
    const st = run.stats;
    const done = (st.counted = st.counted || {});
    let changed = false;
    for (const [k, sk] of Object.entries(LIFE_KEYS)) {
      const d = (st[sk] || 0) - (done[sk] || 0);
      if (d > 0) { life[k] = (life[k] || 0) + d; done[sk] = st[sk]; changed = true; }
    }
    return changed;
  }
  // 攤車有沒有解鎖
  const cartUnlocked = (cart, have = {}) => !cart.unlock || !!have[cart.unlock];

  function migrateRun(run) {
    const fix = (id) => RENAMED[id] || id;
    run.items = run.items.map(fix);
    if (run.event) run.event = fix(run.event);
    // 已經下架的攤販（1.5.1 拿掉糖畫師傅）：照半價退錢，商店裡的換成已售出
    for (const v of run.vendors.filter((x) => !LH.VENDOR_BY_ID[x.id])) run.money += 3;
    run.vendors = run.vendors.filter((x) => LH.VENDOR_BY_ID[x.id]);
    if (run.shop) {
      run.shop.vendors = run.shop.vendors.map((id) => (id && LH.VENDOR_BY_ID[id] ? id : null));
      run.shop.items = run.shop.items.map((id) => id && fix(id));
      if (run.shop.packChoices) run.shop.packChoices = run.shop.packChoices.map(fix);
    }
    // 1.7.0：夜市等級、隱藏牌型、新的統計
    run.level = run.level || 1;
    run.vslotMod = run.vslotMod || 0;
    for (const h of LH.HANDS) if (!run.handLevels[h.id]) run.handLevels[h.id] = 1;
    const st = run.stats;
    if (st.rerolls === undefined) st.rerolls = 1; // 舊存檔不知道有沒有重抽過
    for (const k of ['cards', 'swapped', 'bosses', 'finals', 'black']) st[k] = st[k] || 0;
    if (run.shop && !run.shop.flags) run.shop.flags = run.shop.vendors.map(() => null);
    // 1.6.0 地頭蛇改版：盯場要記今晚打過的牌；舊的封街固定擋最左邊
    run.nightPlayed = run.nightPlayed || [];
    if (run.boss && !LH.BOSS_BY_ID[run.boss.id]) rollBoss(run);
    if (run.boss && run.boss.id2 && !LH.BOSS_BY_ID[run.boss.id2]) delete run.boss.id2;
    if (run.round) {
      const rr = run.round;
      if (rr.baseTarget === undefined) rr.baseTarget = rr.target;
      if (rr.blocked === undefined) rr.blocked = 0;
      if (rr.oneType === undefined) rr.oneType = null;
      if (rr.locked === undefined) rr.locked = null;
    }
    // 1.5.0 新增的欄位
    run.perks = run.perks || [];
    run.points = run.points || 0;
    run.cart = run.cart || 'classic';
    run.handSizeMod = run.handSizeMod || 0;
    run.stats.skips = run.stats.skips || 0;
    if (!run.skipPerks) run.skipPerks = [rollPerk(run), rollPerk(run)];
    const s = run.shop;
    if (s) {
      if (s.packs === undefined) { s.packs = s.pack ? 1 : 0; s.packFree = 0; }
      if (!s.free) s.free = s.vendors.map(() => false);
      if (s.freeRerolls === undefined) s.freeRerolls = 0;
    }
    return run;
  }

  Object.assign(LH, {
    rand, newRun, startStage, stageInfo, bossText, evaluateHand, handValue, scorePlay, play, swap, canPlay,
    cashOut, leaveShop, continueEndless, reroll, buyVendor, buyItem, buyUpgrade, buyPack, choosePack, sellVendor, sellItem,
    moveVendor, useItem, sortHand, getCard, cardPoints, rankLabel, isDebuffed, vendorSlots, itemSlots, sellPrice,
    PACK_PRICE, nightBase, resolveEvent, orderText, suitIs, migrateRun,
    evalFor, faceOf, bossActive, bossRule, bossIds, bossName, bossIcon, bossHard, bossFinal, bribeBoss, bribeCost,
    lockedCard, blockedVendor, vendorsHidden, isFinalNight,
    canAfford, debtLimit, interestCap, handVisible, visibleHands, randomItem, randomBlack, checkAchievements, syncLife, cartUnlocked,
    rejectReason, isHidden, tollDue, shopVendorPrice, vendorSellPrice,
    skipStage, moveCards, chance, vendorX, stageParams, cartMod, itemPrice, packPrice, rerollPrice, effectiveVendors,
    decorate, newVendor, openShop,
  });
  if (typeof module !== 'undefined') module.exports = LH;
})(typeof globalThis !== 'undefined' ? globalThis : window);
