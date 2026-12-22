// 執行：npm test
const test = require('node:test');
const assert = require('node:assert');
require('../js/data.js');
const LH = require('../js/engine.js');

const c = (rank, suit, sticker = null, id = Math.random()) => ({ id, rank, suit, sticker });
const hand = (...cs) => LH.evaluateHand(cs).hand;

test('牌型判定', () => {
  assert.equal(hand(c(14, 'S')), 'high');
  assert.equal(hand(c(5, 'S'), c(5, 'H')), 'pair');
  assert.equal(hand(c(5, 'S'), c(5, 'H'), c(9, 'D'), c(9, 'C')), 'twopair');
  assert.equal(hand(c(5, 'S'), c(5, 'H'), c(5, 'D')), 'trips');
  assert.equal(hand(c(2, 'S'), c(3, 'H'), c(4, 'D'), c(5, 'C'), c(6, 'S')), 'straight');
  assert.equal(hand(c(14, 'S'), c(2, 'H'), c(3, 'D'), c(4, 'C'), c(5, 'S')), 'straight');
  assert.equal(hand(c(10, 'S'), c(11, 'H'), c(12, 'D'), c(13, 'C'), c(14, 'S')), 'straight');
  assert.equal(hand(c(11, 'S'), c(12, 'H'), c(13, 'D'), c(14, 'C'), c(2, 'S')), 'high');
  assert.equal(hand(c(2, 'H'), c(7, 'H'), c(9, 'H'), c(11, 'H'), c(4, 'H')), 'flush');
  assert.equal(hand(c(5, 'S'), c(5, 'H'), c(5, 'D'), c(9, 'C'), c(9, 'S')), 'full');
  assert.equal(hand(c(5, 'S'), c(5, 'H'), c(5, 'D'), c(5, 'C'), c(9, 'S')), 'quads');
  assert.equal(hand(c(5, 'H'), c(6, 'H'), c(7, 'H'), c(8, 'H'), c(9, 'H')), 'sflush');
  assert.equal(hand(c(5, 'H'), c(5, 'H'), c(5, 'S'), c(5, 'D'), c(5, 'C')), 'five');
  // 4 張同花不算同花、4 張連號不算順子
  assert.equal(hand(c(2, 'H'), c(7, 'H'), c(9, 'H'), c(11, 'H')), 'high');
});

test('計分牌只取構成牌型的牌，且保留手牌順序', () => {
  const a = c(9, 'S', null, 1), b = c(3, 'H', null, 2), d = c(9, 'D', null, 3);
  const ev = LH.evaluateHand([a, b, d]);
  assert.deepEqual(ev.scoring.map((x) => x.id), [1, 3]);
});

function setupRun(handCards, vendors = []) {
  const run = LH.newRun('TEST');
  run.vendors = vendors.map((id) => ({ id, n: 0 }));
  LH.startStage(run);
  const ids = handCards.map((hc) => {
    const card = { ...hc, id: run.nextId++ };
    run.deck.push(card);
    return card.id;
  });
  run.round.hand = ids;
  return { run, ids };
}

test('基本計分：一對 K = (10 + 10 + 10) × 2', () => {
  const { run, ids } = setupRun([c(13, 'S'), c(13, 'D'), c(2, 'C')]);
  const res = LH.scorePlay(run, ids.slice(0, 2));
  assert.equal(res.hand, 'pair');
  assert.equal(res.total, 60);
});

test('攤販依序觸發：先加後乘 vs 先乘後加', () => {
  const cards = [c(13, 'S'), c(13, 'D')];
  const a = setupRun(cards, ['tofu', 'neon']);
  const b = setupRun(cards, ['neon', 'tofu']);
  // pts 30；heat (2+4)*1.5 = 9 vs 2*1.5+4 = 7
  assert.equal(LH.scorePlay(a.run, a.ids).total, 270);
  assert.equal(LH.scorePlay(b.run, b.ids).total, 210);
});

test('貼紙：響會讓牌再觸發一次，辣加熱度', () => {
  const { run, ids } = setupRun([c(10, 'S', 'loud'), c(10, 'H', 'spicy')]);
  const res = LH.scorePlay(run, ids);
  // pts 10 + 10 + 10 + 10 = 40；heat 2 + 4 = 6
  assert.equal(res.pts, 40);
  assert.equal(res.heat, 6);
});

test('牌型升級', () => {
  const run = LH.newRun('TEST');
  run.items = ['fortune_pair'];
  run.phase = 'shop';
  LH.useItem(run, 0);
  assert.deepEqual(LH.handValue(run, 'pair'), { pts: 25, heat: 3, level: 2 });
});

test('挑嘴客：被禁的花色不計分', () => {
  const { run, ids } = setupRun([c(13, 'S'), c(13, 'H')]);
  run.boss = { id: 'suit', suit: 'H' };
  run.round.boss = true;
  const res = LH.scorePlay(run, ids);
  assert.equal(res.total, (10 + 10) * 2);
});

test('完整流程：同一種子可重現，出牌、過關、商店、下一關', () => {
  const a = LH.newRun('SEED1'), b = LH.newRun('SEED1');
  LH.startStage(a); LH.startStage(b);
  assert.deepEqual(a.round.hand, b.round.hand);
  const run = a;
  run.round.target = 1; // 必過
  const res = LH.play(run, run.round.hand.slice(0, 1));
  assert.equal(res.status, 'won');
  const co = LH.cashOut(run);
  assert.ok(co.total >= 3 + 3);
  assert.equal(run.phase, 'shop');
  assert.equal(run.shop.vendors.length, 2);
  LH.leaveShop(run);
  assert.equal(run.stage, 1);
  assert.equal(run.phase, 'select');
});

test('出牌次數用完沒過關就輸', () => {
  const run = LH.newRun('LOSE');
  LH.startStage(run);
  run.round.target = 1e12;
  let res;
  while (run.phase === 'play') res = LH.play(run, run.round.hand.slice(0, 1));
  assert.equal(res.status, 'lost');
  assert.equal(run.phase, 'over');
});

test('打贏第 8 夜地頭蛇就獲勝', () => {
  const run = LH.newRun('WIN');
  run.night = 8; run.stage = 2;
  LH.startStage(run);
  run.round.target = 1;
  LH.play(run, run.round.hand.slice(0, 1));
  LH.cashOut(run);
  assert.equal(run.phase, 'won');
});

test('商店：買攤販扣錢、欄位上限、賣出拿回一半', () => {
  const run = LH.newRun('SHOP');
  LH.startStage(run); run.round.target = 1;
  LH.play(run, run.round.hand.slice(0, 1)); LH.cashOut(run);
  run.money = 100;
  const id = run.shop.vendors[0];
  const price = LH.VENDOR_BY_ID[id].price;
  assert.ok(!LH.buyVendor(run, 0).error);
  assert.equal(run.money, 100 - price);
  assert.ok(LH.buyVendor(run, 0).error); // 已售出
  LH.sellVendor(run, 0);
  assert.equal(run.money, 100 - price + LH.sellPrice(price));
});

test('隨機模擬 300 局不會丟例外', () => {
  for (let s = 0; s < 300; s++) {
    const run = LH.newRun('SIM' + s);
    let guard = 0;
    while (!['over', 'won'].includes(run.phase) && guard++ < 500) {
      if (run.phase === 'select') {
        if (run.event) LH.resolveEvent(run, Math.floor(LH.rand(run) * LH.EVENT_BY_ID[run.event].choices.length));
        if (run.stage === 2 && LH.rand(run) < 0.2) LH.bribeBoss(run);
        LH.startStage(run);
      } else if (run.phase === 'play') {
        const h = run.round.hand;
        if (run.items[0] && LH.ITEM_BY_ID[run.items[0]].targets) LH.useItem(run, 0, h.slice(0, 2));
        if (run.round.swaps && LH.rand(run) < 0.3) LH.swap(run, h.slice(0, 2));
        else {
          LH.sortHand(run, 'rank');
          if (run.vendors.length && LH.tollDue(run) && LH.rand(run) < 0.5) LH.sellVendor(run, 0);
          const n = LH.bossActive(run, 'strict') ? 5 : Math.min(5, h.length);
          const r = LH.play(run, h.slice(0, n));
          if (r.error) run.phase = 'over';
        }
      } else if (run.phase === 'cashout') LH.cashOut(run);
      else if (run.phase === 'shop') {
        LH.buyVendor(run, 0); LH.buyVendor(run, 1); LH.buyItem(run, 0); LH.buyPack(run); LH.choosePack(run, 0); LH.buyUpgrade(run);
        if (run.items[0] && LH.ITEM_BY_ID[run.items[0]].targets === 0) LH.useItem(run, 0);
        LH.leaveShop(run);
      }
    }
    assert.ok(['over', 'won'].includes(run.phase), 'run ended');
    assert.ok(run.money >= -20); // 賒帳簿可以欠到 -$20
  }
});

test('彩貼紙算任何花色，可以湊同花', () => {
  const cs = [c(2, 'H'), c(7, 'H'), c(9, 'S', 'rainbow'), c(11, 'H'), c(4, 'H')];
  assert.equal(LH.evaluateHand(cs).hand, 'flush');
  const { run, ids } = setupRun([c(9, 'S', 'rainbow')], ['tanghulu']);
  // 高牌 5+9 = 14；熱度 1 + 糖葫蘆 3（彩算 ♥）
  assert.equal(LH.scorePlay(run, ids).total, 14 * 4);
});

test('炭貼紙 ×1.5 熱度，燒掉時從牌組移除', () => {
  let burnedOnce = false;
  for (let s = 0; s < 40 && !burnedOnce; s++) {
    const { run, ids } = setupRun([c(10, 'S', 'charcoal'), c(10, 'H', 'charcoal')]);
    run.rng = s * 7919;
    const before = run.deck.length;
    const res = LH.play(run, ids);
    assert.equal(res.heat, 2 * 1.5 * 1.5);
    assert.equal(run.deck.length, before - res.burned.length);
    if (res.burned.length) burnedOnce = true;
  }
  assert.ok(burnedOnce);
});

test('西瓜汁讓第一張計分牌再觸發，卡拉OK讓人頭牌再觸發', () => {
  const a = setupRun([c(13, 'S'), c(13, 'D')], ['watermelon']);
  assert.equal(LH.scorePlay(a.run, a.ids).pts, 10 + 10 + 10 + 10);
  const b = setupRun([c(13, 'S'), c(13, 'D')], ['karaoke']);
  assert.equal(LH.scorePlay(b.run, b.ids).pts, 10 + 40);
});

test('霜淇淋每手少 3，融光就消失', () => {
  const { run, ids } = setupRun([c(13, 'S'), c(13, 'D'), c(2, 'C'), c(3, 'C')], ['icecream']);
  run.vendors[0].n = 6;
  run.round.target = 1e9;
  assert.equal(LH.scorePlay(run, ids.slice(0, 2)).heat, 2 + 6);
  LH.play(run, ids.slice(0, 1));
  assert.equal(run.vendors[0].n, 3);
  const res = LH.play(run, ids.slice(1, 2));
  assert.equal(res.melted, 1);
  assert.equal(run.vendors.length, 0);
});

test('開市煙火只在每關第一手生效', () => {
  const { run, ids } = setupRun([c(13, 'S'), c(13, 'D'), c(4, 'S'), c(4, 'D')], ['opening']);
  run.round.target = 1e9;
  assert.equal(LH.scorePlay(run, ids.slice(0, 2)).heat, 5);
  LH.play(run, ids.slice(0, 2));
  assert.equal(LH.scorePlay(run, ids.slice(2, 4)).heat, 2);
});

test('布袋戲台：計分牌 3 種花色以上 ×3', () => {
  const { run, ids } = setupRun([c(5, 'S'), c(5, 'H'), c(5, 'D'), c(9, 'C'), c(9, 'S')], ['puppet']);
  const res = LH.scorePlay(run, ids);
  assert.equal(res.hand, 'full');
  assert.equal(res.heat, 4 * 3);
});

test('客人點單：完成後過關多拿錢', () => {
  const { run, ids } = setupRun([c(2, 'H'), c(7, 'H'), c(9, 'H'), c(11, 'H'), c(4, 'H')]);
  run.round.order = { id: 'flush', suit: null, prog: 0, done: false };
  run.round.target = 1;
  const res = LH.play(run, ids);
  assert.ok(res.orderDone);
  const co = LH.cashOut(run);
  assert.ok(co.lines.some((l) => l.text.includes('點單') && l.money === 4));
});

test('客人點單：累計型進度', () => {
  const { run, ids } = setupRun([c(13, 'S'), c(13, 'D'), c(12, 'S'), c(12, 'D'), c(11, 'C'), c(11, 'H')]);
  run.round.order = { id: 'faces', suit: null, prog: 0, done: false };
  run.round.target = 1e9;
  LH.play(run, ids.slice(0, 2));
  assert.equal(run.round.order.prog, 2);
  LH.play(run, ids.slice(2, 4));
  LH.play(run, ids.slice(4, 6));
  assert.equal(run.round.order.prog, 5);
  assert.ok(run.round.order.done);
});

test('票券：延長營業券、雙胞胎券、加倍券、刮刮樂', () => {
  const { run, ids } = setupRun([c(4, 'S'), c(12, 'D')]);
  run.items = ['overtime', 'twin', 'double', 'scratch'];
  const plays = run.round.plays;
  LH.useItem(run, 0);
  assert.equal(run.round.plays, plays + 1);
  assert.ok(LH.useItem(run, 0, ids.slice(0, 1)).error); // 雙胞胎券要剛好 2 張
  LH.useItem(run, 0, ids);
  assert.equal(LH.getCard(run, ids[0]).rank, 12);
  run.money = 10;
  LH.useItem(run, 0);
  assert.equal(run.money, 20);
  const lv = Object.values(run.handLevels).reduce((a, b) => a + b, 0);
  const res = LH.useItem(run, 0);
  const lv2 = Object.values(run.handLevels).reduce((a, b) => a + b, 0);
  if (res.prize === 'big') assert.equal(lv2, lv + 2);
  else assert.equal(lv2, lv);
  assert.equal(run.items.length, 0);
});

test('夜市奇遇：選項扣錢、離開不花錢、錢不夠不能選', () => {
  const run = LH.newRun('EVT');
  run.event = 'critic';
  run.money = 2;
  assert.ok(LH.resolveEvent(run, 0).error);
  run.money = 10;
  const lv = run.handLevels.pair + run.handLevels.flush;
  const res = LH.resolveEvent(run, 0);
  assert.ok(!res.error);
  assert.equal(run.money, 6);
  assert.equal(run.event, null);
  run.event = 'dice';
  LH.resolveEvent(run, 1);
  assert.equal(run.money, 6);
  run.event = 'sweep';
  const n = run.deck.length;
  LH.resolveEvent(run, 0);
  assert.equal(run.deck.length, n - 3);
  assert.ok(lv >= 2);
});

test('舊存檔的道具和事件代號會換成新的', () => {
  const run = LH.newRun('OLD');
  run.items = ['amulet', 'fortune_pair'];
  run.event = 'ghost';
  LH.migrateRun(run);
  assert.deepEqual(run.items, ['overtime', 'fortune_pair']);
  assert.equal(run.event, 'busker');
  for (const id of run.items) assert.ok(LH.ITEM_BY_ID[id]);
  assert.ok(LH.EVENT_BY_ID[run.event]);
});

// ---------- 第三批：新攤販、新地頭蛇 ----------
const bossRun = (cards, bossId, vendors = [], extra = {}) => {
  const t = setupRun(cards, vendors);
  t.run.boss = { id: bossId, suit: null, hand: 'pair', ...extra };
  t.run.round.boss = true;
  return t;
};

test('拼圖攤：4 張就能湊同花和順子', () => {
  const four = [c(2, 'H'), c(7, 'H'), c(9, 'H'), c(11, 'H')];
  assert.equal(LH.evaluateHand(four, { four: true }).hand, 'flush');
  assert.equal(LH.evaluateHand([c(3, 'S'), c(4, 'H'), c(5, 'D'), c(6, 'C')], { four: true }).hand, 'straight');
  assert.equal(LH.evaluateHand([c(3, 'S'), c(4, 'H'), c(5, 'D'), c(6, 'C'), c(13, 'S')], { four: true }).hand, 'straight');
  // 沒有拼圖攤時照舊
  assert.equal(LH.evaluateHand(four).hand, 'high');
  const { run, ids } = setupRun(four, ['puzzle']);
  assert.equal(LH.scorePlay(run, ids).hand, 'flush');
});

test('夜市學徒：模仿右邊攤販，最右邊時沒效果', () => {
  const cards = [c(13, 'S'), c(13, 'D')];
  const a = setupRun(cards, ['apprentice', 'tofu']);
  assert.equal(LH.scorePlay(a.run, a.ids).heat, 2 + 4 + 4);
  const b = setupRun(cards, ['tofu', 'apprentice']);
  assert.equal(LH.scorePlay(b.run, b.ids).heat, 2 + 4);
  const d = setupRun(cards, ['apprentice', 'apprentice', 'neon']);
  assert.equal(LH.scorePlay(d.run, d.ids).heat, 2 * 1.5 * 1.5 * 1.5);
});

test('老花眼鏡行讓所有牌算人頭牌；小籠包看手上的人頭牌', () => {
  const a = setupRun([c(3, 'S'), c(3, 'D')], ['glasses', 'sausage']);
  assert.equal(LH.scorePlay(a.run, a.ids).pts, 10 + 3 + 3 + 25 + 25);
  const b = setupRun([c(2, 'S'), c(12, 'D'), c(13, 'C')], ['xiaolongbao']);
  assert.equal(LH.scorePlay(b.run, b.ids.slice(0, 1)).heat, 1 + 10);
});

test('回頭客讓最後一張計分牌多觸發 2 次；幸運七加點數和熱度', () => {
  const a = setupRun([c(9, 'S'), c(9, 'D')], ['regular']);
  assert.equal(LH.scorePlay(a.run, a.ids).pts, 10 + 9 + 9 * 3);
  const b = setupRun([c(7, 'S'), c(7, 'D')], ['lucky7']);
  const res = LH.scorePlay(b.run, b.ids);
  assert.equal(res.pts, 10 + (7 + 7) * 2);
  assert.equal(res.heat, 2 + 7 * 2);
});

test('射飛鏢：連續同牌型累積，換牌型歸零', () => {
  const run = LH.newRun('DARTS');
  run.vendors = [{ id: 'darts', n: 0 }];
  LH.startStage(run);
  run.round.target = 1e9;
  run.round.plays = 9;
  const put = (...cs) => {
    run.round.hand = cs.map((x) => { const card = { ...x, id: run.nextId++ }; run.deck.push(card); return card.id; });
    return run.round.hand.slice();
  };
  LH.play(run, put(c(5, 'S'), c(5, 'H')));
  assert.equal(run.vendors[0].n, 0);
  const r2 = LH.play(run, put(c(8, 'S'), c(8, 'H')));
  assert.equal(run.vendors[0].n, 4);
  assert.equal(r2.heat, 2 + 4);
  LH.play(run, put(c(9, 'S'), c(9, 'H')));
  assert.equal(run.vendors[0].n, 8);
  const r4 = LH.play(run, put(c(13, 'S')));
  assert.equal(run.vendors[0].n, 0);
  assert.ok(r4.dartsReset);
});

test('資源回收：每賣掉一個攤販 +×0.3；名店多賣錢、多 ×1.2', () => {
  const run = LH.newRun('RECYCLE');
  run.vendors = [{ id: 'recycle', n: 0 }, { id: 'tofu', n: 0 }, { id: 'cat', n: 0, star: true }];
  const before = run.money;
  LH.sellVendor(run, 2);
  assert.equal(run.money - before, LH.sellPrice(6 + LH.STAR.price));
  LH.sellVendor(run, 1);
  assert.equal(run.vendors[0].n, 2);
  const { run: r2, ids } = setupRun([c(13, 'S'), c(13, 'D')], ['recycle']);
  r2.vendors[0].n = 2;
  r2.vendors.push({ id: 'tofu', n: 0, star: true });
  assert.equal(LH.scorePlay(r2, ids).heat, +(2 * 1.6 + 4) * 1.2);
});

test('舊存檔裡下架的糖畫師傅會退錢移除', () => {
  const run = LH.newRun('SUGAR');
  run.vendors = [{ id: 'sugarart', n: 0 }, { id: 'tofu', n: 0 }];
  const m = run.money;
  LH.migrateRun(run);
  assert.deepEqual(run.vendors.map((v) => v.id), ['tofu']);
  assert.equal(run.money, m + 3);
});

test('外送員換牌給錢；發票對獎過關時可能中 $10', () => {
  const run = LH.newRun('DELIVERY');
  run.vendors = [{ id: 'delivery', n: 0 }];
  LH.startStage(run);
  const m = run.money;
  const res = LH.swap(run, run.round.hand.slice(0, 2));
  assert.equal(res.money, 1);
  assert.equal(run.money, m + 1);
  let hits = 0;
  for (let i = 0; i < 200; i++) {
    const r = LH.newRun('RC' + i);
    r.vendors = [{ id: 'receipt', n: 0 }];
    LH.startStage(r);
    if (LH.cashOut(r).lines.some((l) => l.money === 10)) hits++;
  }
  assert.ok(hits > 15 && hits < 70, `hits ${hits}`);
});

test('強迫讓攤：沒賣攤販前全部不計分，賣掉一個就恢復', () => {
  const { run, ids } = bossRun([c(13, 'S'), c(13, 'D')], 'toll', ['tofu', 'chicken']);
  assert.ok(LH.tollDue(run));
  assert.equal(LH.scorePlay(run, ids).pts, 10 + 30); // 牌不計分，攤販照樣有效
  const res = LH.sellVendor(run, 1);
  assert.ok(res.toll);
  assert.ok(!LH.tollDue(run));
  assert.equal(LH.scorePlay(run, ids).total, 30 * (2 + 4));
});

test('里長伯讓地頭蛇規則無效；陳情書讓本關規則失效', () => {
  const a = bossRun([c(13, 'S'), c(13, 'D')], 'toll', ['chief']);
  assert.ok(!LH.tollDue(a.run));
  assert.equal(LH.scorePlay(a.run, a.ids).total, 60);
  const b = bossRun([c(13, 'S'), c(13, 'H')], 'suit', [], { suit: 'H' });
  b.run.items = ['petition'];
  assert.equal(LH.scorePlay(b.run, b.ids).total, 40);
  const out = LH.useItem(b.run, 0);
  assert.ok(!out.error, out.error);
  assert.equal(LH.scorePlay(b.run, b.ids).total, 60);
  // 不是地頭蛇關卡不能用
  const d = setupRun([c(2, 'S')]);
  d.run.items = ['petition'];
  assert.ok(LH.useItem(d.run, 0).error);
});

test('奧客、喜新厭舊：整手 0 分', () => {
  const a = bossRun([c(13, 'S'), c(13, 'D')], 'picky', ['tofu'], { hand: 'pair' });
  const res = LH.scorePlay(a.run, a.ids);
  assert.equal(res.total, 0);
  assert.ok(res.rejected);
  const run = LH.newRun('BORED');
  run.boss = { id: 'bored', suit: null, hand: 'pair' };
  run.stage = 2;
  LH.startStage(run);
  run.round.target = 1e9;
  const put = (...cs) => (run.round.hand = cs.map((x) => { const card = { ...x, id: run.nextId++ }; run.deck.push(card); return card.id; })).slice();
  assert.ok(LH.play(run, put(c(5, 'S'), c(5, 'H'))).total > 0);
  assert.equal(LH.play(run, put(c(8, 'S'), c(8, 'H'))).total, 0);
  assert.ok(LH.play(run, put(c(8, 'S'), c(8, 'H'), c(8, 'D'))).total > 0);
});

test('封街、砍價大媽、大風吹、起大霧', () => {
  const a = bossRun([c(13, 'S'), c(13, 'D')], 'roadblock', ['neon', 'tofu']);
  a.run.round.blocked = 0; // 擋住最左邊的霓虹燈
  assert.equal(LH.scorePlay(a.run, a.ids).heat, 2 + 4);
  a.run.round.blocked = 1; // 換成擋住右邊
  assert.notEqual(LH.scorePlay(a.run, a.ids).heat, 2 + 4);

  const run = LH.newRun('HAGGLE');
  run.boss = { id: 'haggle', suit: null, hand: 'pair' };
  run.handLevels.pair = 3;
  run.stage = 2;
  LH.startStage(run);
  run.round.target = 1e9;
  const put = (...cs) => (run.round.hand = cs.map((x) => { const card = { ...x, id: run.nextId++ }; run.deck.push(card); return card.id; })).slice();
  const res = LH.play(run, put(c(5, 'S'), c(5, 'H')));
  assert.equal(run.handLevels.pair, 2);
  assert.equal(res.haggled, 'pair');

  const s = LH.newRun('SHUFFLE');
  s.boss = { id: 'shuffle', suit: null, hand: 'pair' };
  s.vendors = ['tofu', 'chicken', 'neon', 'cat', 'boba'].map((id) => ({ id, n: 0 }));
  s.stage = 2;
  LH.startStage(s);
  s.round.target = 1e9;
  const r = LH.play(s, s.round.hand.slice(0, 1));
  assert.ok(r.shuffled);
  assert.equal(s.vendors.length, 5);

  const f = LH.newRun('FOG');
  f.boss = { id: 'fog', suit: null, hand: 'pair' };
  f.stage = 2;
  LH.startStage(f);
  assert.ok(f.round.hidden.length > 0 && f.round.hidden.length < 8, `hidden ${f.round.hidden.length}`);
  LH.sortHand(f, 'rank');
  const n = f.round.hand.length;
  assert.ok(LH.isHidden(f, f.round.hand[n - 1]));
});

test('第 8 夜是大頭目；無盡模式再加一條規則；打點關係每晚一次', () => {
  for (let i = 0; i < 30; i++) {
    const r = LH.newRun('B8-' + i);
    r.night = 7;
    r.stage = 2;
    r.shop = {};
    LH.leaveShop(r); // 進入第 8 夜
    assert.equal(r.night, 8);
    assert.ok(LH.BOSS_BY_ID[r.boss.id].final, r.boss.id);
    assert.ok(!r.boss.id2);
    assert.ok(LH.bossHard(r) && LH.bossFinal(r));
    assert.equal(LH.stageInfo(r, 2).reward, 10);
    LH.leaveShop(Object.assign(r, { stage: 2, shop: {} })); // 第 9 夜（無盡）
    assert.ok(!LH.BOSS_BY_ID[r.boss.id].final);
    assert.ok(r.boss.id2 && r.boss.id2 !== r.boss.id && !LH.BOSS_BY_ID[r.boss.id2].mult);
    assert.ok(LH.bossName(r).includes('＋'));
  }
  // 前 7 夜不會遇到大頭目
  for (let n = 1; n < 8; n++) for (let i = 0; i < 20; i++) {
    const r = LH.newRun(`N${n}-${i}`);
    r.night = n;
    LH.leaveShop(Object.assign(r, { night: n - 1 || 0, stage: 2, shop: {} }));
    if (r.night < 8) assert.ok(!LH.BOSS_BY_ID[r.boss.id].final && (LH.BOSS_BY_ID[r.boss.id].minNight || 1) <= r.night);
  }
  const b = LH.newRun('BRIBE');
  b.money = 50;
  const before = LH.bossIds(b);
  const res = LH.bribeBoss(b);
  assert.ok(!res.error);
  assert.notDeepEqual(LH.bossIds(b), before);
  assert.equal(b.money, 50 - LH.bribeCost(b));
  assert.ok(LH.bribeBoss(b).error);
});

// ---------- 1.5.0：流派攤販、印章、好康、攤車 ----------
test('綜合果汁：♥♦、♠♣ 各算同一種花色；捷運站：順子中間可以缺一格', () => {
  const mixed = [c(2, 'H'), c(7, 'D'), c(9, 'H'), c(11, 'D'), c(4, 'H')];
  assert.equal(LH.evaluateHand(mixed).hand, 'high');
  assert.equal(LH.evaluateHand(mixed, { mix: true }).hand, 'flush');
  const gap = [c(4, 'S'), c(5, 'H'), c(7, 'D'), c(8, 'C'), c(9, 'S')];
  assert.equal(LH.evaluateHand(gap).hand, 'high');
  assert.equal(LH.evaluateHand(gap, { gap: true }).hand, 'straight');
  assert.equal(LH.evaluateHand([c(2, 'S'), c(4, 'H'), c(6, 'D'), c(8, 'C'), c(10, 'S')], { gap: true }).hand, 'high');
  // 綜合果汁也讓糖葫蘆把 ♦ 當成 ♥
  const { run, ids } = setupRun([c(5, 'D'), c(5, 'C')], ['juice', 'tanghulu']);
  const res = LH.scorePlay(run, ids);
  assert.equal(res.pts, 20);
  assert.equal(res.heat, 5);
});

test('「Q」貼紙打出就計分；安可章讓牌再觸發一次', () => {
  const { run, ids } = setupRun([c(9, 'S'), c(9, 'H'), { ...c(3, 'D'), sticker: 'q' }, { ...c(13, 'C'), stamp: 'red' }]);
  const res = LH.scorePlay(run, ids);
  assert.deepEqual(res.scoringIds, [ids[0], ids[1], ids[2]]);
  assert.equal(res.pts, 10 + 9 + 9 + 3);
  const t2 = setupRun([{ ...c(13, 'S'), stamp: 'red' }, c(13, 'H')]);
  assert.equal(LH.scorePlay(t2.run, t2.ids).pts, 10 + 10 * 3);
});

test('集點章：計分時集點，集滿 6 點送一個道具', () => {
  const { run, ids } = setupRun([{ ...c(8, 'S'), stamp: 'green' }, { ...c(8, 'H'), stamp: 'green' }]);
  run.points = 5;
  run.items = [];
  const res = LH.play(run, ids);
  assert.equal(res.stampPts, 2);
  assert.equal(run.points, 1);
  assert.equal(run.items.length, 1);
  assert.deepEqual(res.stampGifts, run.items);
});

test('預約章的牌每關一定在起手牌', () => {
  const run = LH.newRun('BLUE');
  const picks = run.deck.filter((x) => x.rank === 2).map((x) => x.id);
  for (const id of picks) LH.getCard(run, id).stamp = 'blue';
  for (let k = 0; k < 3; k++) {
    LH.startStage(run);
    for (const id of picks) assert.ok(run.round.hand.includes(id));
  }
});

test('跳過開攤、人潮可以拿好康；地頭蛇不能跳；商店好康下一間商店生效', () => {
  const run = LH.newRun('SKIP');
  run.skipPerks = ['cash', 'freevendor'];
  const m = run.money;
  let res = LH.skipStage(run);
  assert.equal(res.perk, 'cash');
  assert.equal(run.money, m + 7);
  assert.equal(run.stage, 1);
  res = LH.skipStage(run);
  assert.equal(run.stage, 2);
  assert.deepEqual(run.perks, ['freevendor']);
  assert.ok(LH.skipStage(run).error);
  assert.equal(run.stats.skips, 2);
  LH.startStage(run);
  run.round.score = run.round.target;
  run.phase = 'cashout';
  LH.cashOut(run);
  assert.equal(run.shop.free[0], true);
  assert.equal(LH.shopVendorPrice(run, 0), 0);
  assert.deepEqual(run.perks, []);
});

test('商店好康：名店週、老字號登門、免費福袋、免費重抽', () => {
  const run = LH.newRun('PERK');
  run.perks = ['star', 'legend', 'pack', 'reroll'];
  LH.openShop(run);
  run.money = 0;
  const s = run.shop;
  assert.equal(s.vendors.length, 3);
  assert.equal(LH.VENDOR_BY_ID[s.vendors[2]].rarity, 4);
  assert.ok(s.stars.every(Boolean));
  assert.equal(s.packs, 2);
  assert.equal(LH.packPrice(run), 0);
  assert.ok(!LH.buyPack(run).error);
  LH.choosePack(run, -1);
  assert.equal(LH.packPrice(run), LH.PACK_PRICE);
  for (let k = 0; k < 3; k++) assert.ok(!LH.reroll(run).error);
  assert.ok(LH.reroll(run).error);
  // 一般商店不會出現老字號
  for (let k = 0; k < 200; k++) {
    LH.openShop(run);
    assert.ok(run.shop.vendors.every((id) => LH.VENDOR_BY_ID[id].rarity < 4));
  }
});

test('起始攤車：精簡、背包客、大亨、快手、彩繪、集章', () => {
  const lean = LH.newRun('CART', 'lean');
  assert.equal(lean.deck.length, 40);
  assert.ok(lean.deck.every((x) => x.rank > 4));
  LH.startStage(lean);
  assert.equal(lean.round.handSize, LH.CONFIG.handSize - 1);
  assert.equal(lean.round.swaps, LH.CONFIG.swaps);
  const bp = LH.newRun('CART', 'backpack');
  assert.equal(LH.itemSlots(bp), LH.CONFIG.itemSlots + 2);
  assert.equal(LH.vendorSlots(bp), LH.CONFIG.vendorSlots - 1);
  assert.equal(bp.items.length, 2);
  const ty = LH.newRun('CART', 'tycoon');
  assert.equal(ty.money, LH.CONFIG.startMoney + 10);
  assert.equal(LH.stageInfo(ty, 0).reward, LH.STAGES[0].reward - 1);
  const sp = LH.newRun('CART', 'speedy');
  LH.startStage(sp);
  assert.equal(sp.round.plays, LH.CONFIG.plays + 1);
  assert.equal(sp.round.swaps, LH.CONFIG.swaps - 2);
  assert.equal(sp.round.handSize, LH.CONFIG.handSize);
  assert.equal(LH.newRun('CART', 'painted').deck.filter((x) => x.sticker).length, 8);
  assert.equal(LH.newRun('CART', 'stamped').deck.filter((x) => x.stamp).length, 6);
  assert.equal(LH.newRun('CART', 'nope').cart, 'classic');
});

test('選的牌可以移到最左或最右', () => {
  const { run, ids } = setupRun([c(2, 'S'), c(3, 'S'), c(4, 'S'), c(5, 'S')]);
  LH.moveCards(run, [ids[2]], -1);
  assert.deepEqual(run.round.hand, [ids[2], ids[0], ids[1], ids[3]]);
  LH.moveCards(run, [ids[0], ids[2]], 1);
  assert.deepEqual(run.round.hand, [ids[1], ids[3], ids[2], ids[0]]);
});

test('銀樓把打出的人頭牌貼金；蚊子吸掉貼紙變強', () => {
  const t = setupRun([c(12, 'S'), c(12, 'H')], ['jewelry']);
  LH.play(t.run, t.ids);
  assert.ok(t.ids.every((id) => LH.getCard(t.run, id).sticker === 'gold'));
  const m = setupRun([{ ...c(10, 'S'), sticker: 'spicy' }, { ...c(10, 'H'), sticker: 'sweet' }], ['mosquito']);
  const res = LH.play(m.run, m.ids);
  assert.equal(res.total, Math.floor(60 * 6 * 1.3));
  assert.equal(m.run.vendors[0].n, 2);
  assert.ok(m.ids.every((id) => !LH.getCard(m.run, id).sticker));
});

test('三杯雞、四果冰、襪子攤', () => {
  const t = setupRun([c(6, 'S'), c(6, 'H'), c(6, 'D')], ['sanbei', 'sigua']);
  assert.equal(LH.scorePlay(t.run, t.ids).total, Math.floor(48 * 7.5));
  const q = setupRun([c(6, 'S'), c(6, 'H'), c(6, 'D'), c(6, 'C')], ['sanbei', 'sigua']);
  assert.equal(LH.scorePlay(q.run, q.ids).heat, 6 * 2.5 * 3.5);
  const s = setupRun([c(3, 'S'), c(3, 'H')], ['socks']);
  const res = LH.play(s.run, s.ids);
  assert.equal(s.run.vendors[0].n, 8);
  assert.equal(res.pts, 10 + 6 + 8);
});

test('單雙號停車、九宮格、街頭鋼琴', () => {
  const t = setupRun([c(9, 'S'), c(9, 'H')], ['parking', 'ninegrid']);
  const res = LH.scorePlay(t.run, t.ids);
  assert.equal(res.pts, 70);
  assert.equal(res.heat, 8);
  const p = setupRun([c(4, 'S'), c(4, 'H')], ['piano', 'parking']);
  const rp = LH.scorePlay(p.run, p.ids);
  assert.equal(rp.pts, 26);
  assert.equal(rp.heat, 10);
});

test('大老闆看手上的 K；拍貼機要剛好 1 張人頭牌', () => {
  const t = setupRun([c(2, 'S'), c(13, 'H'), c(13, 'D')], ['bigboss']);
  assert.equal(LH.scorePlay(t.run, [t.ids[0]]).total, Math.floor(7 * 1.3 * 1.3));
  const ph = setupRun([c(12, 'S'), c(5, 'H'), c(5, 'D')], ['photo']);
  assert.equal(LH.scorePlay(ph.run, ph.ids).heat, 5);
  const ph2 = setupRun([c(12, 'S'), c(12, 'H')], ['photo']);
  assert.equal(LH.scorePlay(ph2.run, ph2.ids).heat, 2);
});

test('提款機、零錢罐看錢；古董攤、包裝攤讓賣出價變高；二手攤看賣出價', () => {
  const t = setupRun([c(2, 'S')], ['atm', 'coinjar']);
  t.run.money = 10;
  const res = LH.scorePlay(t.run, t.ids);
  assert.equal(res.pts, 5 + 2 + 30);
  assert.equal(res.heat, 1 + 3);
  const run = LH.newRun('SELL');
  run.vendors = [{ id: 'antique', n: 0 }, { id: 'wrap', n: 0 }];
  LH.startStage(run);
  run.round.score = run.round.target;
  run.phase = 'cashout';
  LH.cashOut(run);
  assert.equal(LH.vendorSellPrice(run.vendors[0]), 2 + 2 + 1);
  assert.equal(LH.vendorSellPrice(run.vendors[1]), 3 + 1);
  const s = setupRun([c(2, 'S')], ['secondhand', 'antique']);
  s.run.vendors[1].sv = 3;
  assert.equal(LH.scorePlay(s.run, s.ids).pts, 7 + 5 * 5);
});

test('舊書攤讓祕方免費；便當店每關送小吃；叫賣哥第一次重抽免費', () => {
  const run = LH.newRun('BOOK');
  run.vendors = [{ id: 'bookstall', n: 0 }, { id: 'mc', n: 0 }];
  LH.openShop(run);
  run.shop.items = ['fortune_pair', 'chili'];
  run.money = 0;
  assert.ok(!LH.buyItem(run, 0).error);
  assert.ok(LH.buyItem(run, 1).error);
  assert.equal(LH.rerollPrice(run), 0);
  LH.reroll(run);
  assert.equal(run.vendors[1].n, 1);
  assert.ok(LH.rerollPrice(run) > 0);
  const b = LH.newRun('BENTO');
  b.vendors = [{ id: 'bento', n: 0 }];
  LH.startStage(b);
  assert.equal(b.items.length, 1);
  assert.equal(LH.ITEM_BY_ID[b.items[0]].type, 'snack');
});

test('鏡子攤複製第一手的單張牌，影印店跟著成長；輕食攤看牌組張數', () => {
  const { run, ids } = setupRun([c(7, 'S'), c(8, 'H')], ['mirror', 'copyshop']);
  const before = run.deck.length;
  const res = LH.play(run, [ids[0]]);
  assert.ok(res.mirrored);
  assert.equal(run.deck.length, before + 1);
  assert.ok(run.round.hand.includes(res.mirrored));
  assert.equal(LH.getCard(run, res.mirrored).rank, 7);
  assert.equal(LH.vendorX(run.vendors[1]), 1.2);
  const l = setupRun([c(2, 'S')], ['light']);
  l.run.deck = l.run.deck.filter((x) => x.rank > 3 || l.ids.includes(x.id));
  const k = 52 - l.run.deck.length;
  assert.equal(LH.scorePlay(l.run, l.ids).heat, 1 + 2 * k);
});

test('大魚吃小魚、招商大會、跟班、空攤位', () => {
  const run = LH.newRun('FISH');
  run.vendors = [{ id: 'bigfish', n: 0 }, { id: 'neon', n: 0 }, { id: 'invite', n: 0 }];
  LH.startStage(run);
  assert.equal(run.vendors[0].n, 8);
  assert.ok(!run.vendors.some((v) => v.id === 'neon'));
  assert.equal(run.vendors.length, 3);
  assert.equal(LH.VENDOR_BY_ID[run.vendors[2].id].rarity, 1);
  assert.ok(run.round.notes.length >= 2);
  const t = setupRun([c(2, 'S')], ['neon', 'sidekick']);
  assert.equal(LH.scorePlay(t.run, t.ids).heat, 1.5 * 1.5);
  const sk = setupRun([c(2, 'S')], ['sidekick', 'neon']);
  assert.equal(LH.scorePlay(sk.run, sk.ids).heat, 1.5);
  const v = setupRun([c(2, 'S')], ['vacant']);
  assert.equal(LH.scorePlay(v.run, v.ids).heat, 4);
});

test('不二價、衝業績、加點一份、麻辣鍋、回鍋肉', () => {
  const f = setupRun([c(2, 'S')], ['fixed']);
  f.run.round.swaps = 0;
  assert.equal(LH.scorePlay(f.run, f.ids).heat, 13);
  const r = LH.newRun('RUSH');
  r.vendors = [{ id: 'rush', n: 0 }];
  LH.startStage(r);
  assert.equal(r.round.plays, LH.CONFIG.plays + 2);
  assert.equal(r.round.swaps, 0);
  const a = setupRun([c(2, 'S')], ['again']);
  a.run.round.seen = ['high'];
  assert.equal(LH.scorePlay(a.run, a.ids).heat, 2.5);
  const h = setupRun([c(2, 'S'), c(3, 'H'), c(9, 'D'), c(9, 'C')], ['hotpot', 'twicecooked']);
  const lv = h.run.handLevels.pair;
  const sw = LH.swap(h.run, [h.ids[2], h.ids[3]]);
  assert.equal(sw.leveled, 'pair');
  assert.equal(h.run.handLevels.pair, lv + 1);
  assert.equal(LH.vendorX(h.run.vendors[0]), 2.4);
  LH.swap(h.run, [h.run.round.hand[0]]);
  assert.equal(h.run.handLevels.pair, lv + 1);
});

test('雜耍團、街頭樂手、紅豆餅改手牌上限；紅豆餅吃完就消失', () => {
  const run = LH.newRun('HAND');
  run.vendors = [{ id: 'juggle', n: 0 }, { id: 'violin', n: 0 }, { id: 'redbean', n: 1 }];
  LH.startStage(run);
  assert.equal(run.round.handSize, LH.CONFIG.handSize + 1 + 2 + 1);
  assert.equal(run.round.hand.length, run.round.handSize);
  assert.equal(run.round.plays, LH.CONFIG.plays - 1);
  run.round.score = run.round.target;
  run.phase = 'cashout';
  const co = LH.cashOut(run);
  assert.ok(!run.vendors.some((v) => v.id === 'redbean'));
  assert.ok(co.notes.some((n) => n.includes('紅豆餅')));
});

test('彈珠汽水讓所有計分牌再觸發，喝完就消失', () => {
  const { run, ids } = setupRun([c(5, 'S'), c(5, 'H')], ['soda']);
  run.vendors[0].n = 1;
  const res = LH.play(run, ids);
  assert.equal(res.pts, 30);
  assert.equal(res.fizzled, 1);
  assert.equal(run.vendors.length, 0);
});

test('魔術手套讓機率加倍；仙女棒 ×2', () => {
  const run = LH.newRun('LUCK');
  run.vendors = [{ id: 'gloves', n: 0 }];
  let hits = 0;
  for (let k = 0; k < 200; k++) if (LH.chance(run, 0.5)) hits++;
  assert.equal(hits, 200);
  run.vendors = [];
  hits = 0;
  for (let k = 0; k < 2000; k++) if (LH.chance(run, 0.25)) hits++;
  assert.ok(hits > 400 && hits < 600);
  const t = setupRun([c(2, 'S')], ['sparkler']);
  assert.equal(LH.scorePlay(t.run, t.ids).heat, 2);
});

test('人氣排行、柑仔店、救生圈', () => {
  const t = setupRun([c(2, 'S')], ['ranking']);
  t.run.stats.handCounts = { high: 4 };
  assert.equal(LH.scorePlay(t.run, t.ids).heat, 1 + 5);
  const run = LH.newRun('CANDY');
  run.skipPerks = ['cash', 'cash'];
  LH.skipStage(run);
  run.vendors.push(LH.newVendor(run, 'candy'));
  assert.equal(run.vendors[0].n, 1);
  LH.skipStage(run);
  assert.equal(LH.vendorX(run.vendors[0]), 1.6);
  const b = setupRun([c(2, 'S')], ['lifebuoy']);
  b.run.round.plays = 1;
  b.run.round.score = Math.ceil(b.run.round.target / 3);
  const res = LH.play(b.run, b.ids);
  assert.equal(res.status, 'won');
  assert.ok(res.saved);
  assert.equal(b.run.vendors.length, 0);
  assert.equal(b.run.phase, 'cashout');
});

test('老字號：嘉年華、月光攤、夜市女王、總舖師、百年老店', () => {
  const t = setupRun([c(12, 'S'), c(12, 'H'), c(3, 'D'), c(4, 'C')], ['parade', 'moon', 'queen']);
  const res = LH.scorePlay(t.run, [t.ids[0], t.ids[1]]);
  assert.equal(res.pts, 50);
  assert.ok(Math.abs(res.heat - 2 * 1.5 ** 4 * 1.25 ** 2) < 0.01);
  const run = LH.newRun('FEAST');
  run.vendors = [{ id: 'banquet', n: 0 }, { id: 'century', n: 0 }];
  run.items = ['chili'];
  LH.startStage(run);
  assert.deepEqual(run.items, ['chili', 'chili']);
  run.round.score = run.round.target;
  run.phase = 'cashout';
  LH.cashOut(run);
  assert.equal(LH.vendorX(run.vendors[1]), 1.4);
});

test('新道具：印台、抹茶粉、清倉拍賣、批貨單、神秘禮盒、大掃除、團購', () => {
  const { run, ids } = setupRun([c(2, 'S'), c(3, 'H'), c(4, 'D'), c(5, 'C'), c(6, 'S')]);
  run.items = ['redpad', 'matcha'];
  LH.useItem(run, 0, [ids[0]]);
  assert.equal(LH.getCard(run, ids[0]).stamp, 'red');
  LH.useItem(run, 0, [ids[1], ids[2]]);
  assert.equal(LH.getCard(run, ids[1]).suit, 'C');
  run.vendors = [{ id: 'neon', n: 0 }, { id: 'tofu', n: 0 }];
  run.items = ['clearance'];
  const m = run.money;
  LH.useItem(run, 0);
  assert.equal(run.money, m + 6);
  run.items = ['wholesale'];
  LH.useItem(run, 0);
  assert.equal(run.items.length, 2);
  assert.ok(run.items.every((id) => LH.ITEM_BY_ID[id].type === 'fortune'));
  run.items = ['mystery'];
  run.money = 9;
  LH.useItem(run, 0);
  assert.equal(run.money, 0);
  assert.equal(run.vendors.length, 3);
  assert.ok([2, 3].includes(LH.VENDOR_BY_ID[run.vendors[2].id].rarity));
  run.items = ['bigclean'];
  const deckBefore = run.deck.length;
  LH.useItem(run, 0);
  assert.equal(run.deck.length, deckBefore - 4);
  assert.equal(run.money, 10);
  run.items = ['groupbuy'];
  const hs = run.round.handSize;
  LH.useItem(run, 0);
  assert.equal(new Set(run.round.hand.map((id) => LH.getCard(run, id).rank)).size, 1);
  assert.equal(run.round.handSize, hs - 1);
  assert.equal(run.handSizeMod, -1);
});

test('奇遇：老攤主退休給老字號、商圈集點日蓋章', () => {
  const run = LH.newRun('RETIRE');
  run.event = 'retire';
  run.money = 20;
  LH.resolveEvent(run, 0);
  assert.equal(run.money, 10);
  assert.equal(LH.VENDOR_BY_ID[run.vendors[0].id].rarity, 4);
  run.event = 'stampday';
  LH.resolveEvent(run, 0);
  assert.equal(run.deck.filter((x) => x.stamp).length, 3);
  run.vendors = Array.from({ length: 5 }, () => ({ id: 'tofu', n: 0 }));
  run.event = 'retire';
  assert.ok(LH.resolveEvent(run, 0).error);
  assert.equal(run.money, 10);
});

test('隨機模擬：7 種攤車、跳關、新攤販與道具都不會丟例外', () => {
  for (let s = 0; s < 210; s++) {
    const run = LH.newRun('NEW' + s, LH.CARTS[s % LH.CARTS.length].id);
    let guard = 0;
    while (!['over', 'won'].includes(run.phase) && guard++ < 800) {
      if (run.phase === 'select') {
        if (run.event) {
          const ev = LH.EVENT_BY_ID[run.event];
          if (LH.resolveEvent(run, Math.floor(LH.rand(run) * ev.choices.length)).error) LH.resolveEvent(run, ev.choices.length - 1);
        }
        if (run.stage < 2 && LH.rand(run) < 0.3) {
          assert.ok(!LH.skipStage(run).error);
          continue;
        }
        LH.startStage(run);
      } else if (run.phase === 'play') {
        const r = run.round;
        assert.equal(new Set(r.hand).size, r.hand.length);
        assert.ok(r.hand.every((id) => LH.getCard(run, id)), 'hand cards are in the deck');
        assert.ok(run.vendors.length <= LH.vendorSlots(run));
        assert.ok(run.items.length <= LH.itemSlots(run) + 1);
        for (let k = 0; k < run.items.length; k++) {
          const it = LH.ITEM_BY_ID[run.items[k]];
          if (LH.rand(run) < 0.5) { LH.useItem(run, k, r.hand.slice(0, it.targets || 0)); break; }
        }
        if (r.hand.length && LH.rand(run) < 0.2) LH.moveCards(run, [r.hand[r.hand.length - 1]], -1);
        if (r.swaps && LH.rand(run) < 0.3) LH.swap(run, r.hand.slice(0, 2));
        else {
          LH.sortHand(run, LH.rand(run) < 0.5 ? 'rank' : 'suit');
          if (run.vendors.length && LH.tollDue(run) && LH.rand(run) < 0.5) LH.sellVendor(run, 0);
          const n = LH.bossActive(run, 'strict') ? 5 : Math.min(5, r.hand.length);
          const res = LH.play(run, r.hand.slice(0, n));
          if (res.error) run.phase = 'over';
          else assert.ok(Number.isFinite(res.total) && res.total >= 0, 'score is a number');
        }
      } else if (run.phase === 'cashout') LH.cashOut(run);
      else if (run.phase === 'shop') {
        for (let k = 0; k < run.shop.vendors.length; k++) if (LH.rand(run) < 0.6) LH.buyVendor(run, k);
        LH.buyItem(run, 0); LH.buyPack(run); LH.choosePack(run, 0); LH.buyUpgrade(run);
        if (LH.rand(run) < 0.3) LH.reroll(run);
        if (run.vendors.length > 3 && LH.rand(run) < 0.2) LH.sellVendor(run, 0);
        LH.leaveShop(run);
      }
    }
    assert.ok(['over', 'won'].includes(run.phase), 'run ended');
  }
});

test('換牌、剪刀、大掃除都不會把手牌清光', () => {
  const { run, ids } = setupRun([c(2, 'S'), c(3, 'H')]);
  run.round.drawPile = [];
  assert.ok(LH.swap(run, ids).error);
  assert.ok(!LH.swap(run, [ids[0]]).error);
  assert.equal(run.round.hand.length, 1);
  run.items = ['scissors', 'bigclean'];
  assert.ok(LH.useItem(run, 0, run.round.hand.slice()).error);
  assert.ok(LH.useItem(run, 1).error);
  assert.equal(run.items.length, 2);
  assert.equal(run.round.hand.length, 1);
});

// ---------- 1.6.0：地頭蛇改版 ----------
const bossStage = (seed, id, extra = {}) => {
  const run = LH.newRun(seed);
  run.night = 3;
  run.boss = { id, suit: null, hand: 'pair', ...extra };
  run.stage = 2;
  LH.startStage(run);
  run.round.target = 1e9;
  const put = (...cs) => (run.round.hand = cs.map((x) => { const card = { ...x, id: run.nextId++ }; run.deck.push(card); return card.id; })).slice();
  return { run, put };
};

test('地頭蛇各自的目標倍率：颱風夜高、一翻兩瞪眼低、房東收租沒獎金', () => {
  const run = LH.newRun('MULT');
  run.night = 3;
  const base = LH.nightBase(3);
  const t = (id) => { run.boss = { id, suit: null, hand: 'pair' }; return LH.stageInfo(run, 2); };
  assert.equal(t('police').target, Math.round(base * 2.2 / 10) * 10);
  assert.equal(t('typhoon').target, Math.round(base * 3.6 / 10) * 10);
  assert.equal(t('typhoon').reward, 9);
  assert.equal(t('needle').target, Math.round(base * 0.9 / 10) * 10);
  assert.equal(t('rent').reward, 0);
  // 里長伯在場：倍率照一般算
  run.vendors = [{ id: 'chief', n: 0 }];
  assert.equal(t('typhoon').target, Math.round(base * 2.2 / 10) * 10);
  // 一翻兩瞪眼只能出 1 手
  run.vendors = [];
  run.boss = { id: 'needle', suit: null, hand: 'pair' };
  run.stage = 2;
  LH.startStage(run);
  assert.equal(run.round.plays, 1);
});

test('收保護費每張牌 $1；老鼠一次叼 2 張', () => {
  const { run, put } = bossStage('FEE', 'fee');
  run.money = 10;
  const res = LH.play(run, put(c(5, 'S'), c(5, 'H'), c(9, 'D')));
  assert.equal(res.fee, 3);
  const r2 = bossStage('RAT', 'rat');
  const before = r2.run.round.hand.length;
  const res2 = LH.play(r2.run, r2.run.round.hand.slice(0, 1));
  assert.equal(res2.ratLost.length, 2);
  assert.ok(res2.ratLost.every((id) => !r2.run.round.hand.includes(id)));
  assert.ok(before > 0);
});

test('只吃一味：第一手之後只收同一種牌型', () => {
  const { run, put } = bossStage('ONE', 'onetype');
  assert.ok(LH.play(run, put(c(5, 'S'), c(5, 'H'))).total > 0);
  assert.equal(run.round.oneType, 'pair');
  const r = LH.play(run, put(c(8, 'S'), c(8, 'H'), c(8, 'D')));
  assert.equal(r.total, 0);
  assert.ok(r.rejected.includes(LH.HAND_BY_ID.pair.name));
  assert.ok(LH.play(run, put(c(9, 'S'), c(9, 'H'))).total > 0);
});

test('吃不飽：基本分熱度減半；盯場：今晚打過的牌不計分', () => {
  const plain = bossStage('HALF0', 'police');
  const h = bossStage('HALF', 'half');
  const a = LH.play(plain.run, plain.put(c(5, 'S'), c(5, 'H')));
  const b = LH.play(h.run, h.put(c(5, 'S'), c(5, 'H')));
  assert.ok(b.total < a.total);

  const { run, put } = bossStage('STARE', 'stare');
  const ids = put(c(13, 'S'), c(13, 'D'));
  run.nightPlayed = [ids[0]];
  assert.ok(LH.isDebuffed(run, LH.getCard(run, ids[0])));
  assert.ok(!LH.isDebuffed(run, LH.getCard(run, ids[1])));
  // 開新的一晚會清空
  run.stage = 2; run.shop = {};
  LH.leaveShop(run);
  assert.deepEqual(run.nightPlayed, []);
});

test('暗巷：出過一手後補的牌全部蓋著', () => {
  const { run } = bossStage('ALLEY', 'alley');
  assert.equal((run.round.hidden || []).length, 0);
  const res = LH.play(run, run.round.hand.slice(0, 3));
  assert.ok(res.drawn.length > 0);
  assert.ok(res.drawn.every((id) => LH.isHidden(run, id)));
});

test('環保稽查不能用道具，陳情書可以；陳情書讓一翻兩瞪眼補回出牌', () => {
  const { run } = bossStage('INSP', 'inspect');
  run.items = ['soysauce', 'petition'];
  assert.ok(LH.useItem(run, 0, run.round.hand.slice(0, 1)).error);
  assert.ok(!LH.useItem(run, 1, []).error);
  assert.ok(!LH.useItem(run, 0, run.round.hand.slice(0, 1)).error);

  const n = bossStage('NEEDLE', 'needle');
  n.run.items = ['petition'];
  assert.equal(n.run.round.plays, 1);
  LH.useItem(n.run, 0, []);
  assert.equal(n.run.round.plays, LH.stageParams(n.run, false).plays);
});

test('大頭目：鐵捲門、物價飛漲、夜市大停電、都更拆遷', () => {
  const { run } = bossStage('LOCK', 'lock');
  const lk = LH.lockedCard(run);
  assert.ok(lk != null && run.round.hand.includes(lk));
  const other = run.round.hand.filter((id) => id !== lk).slice(0, 2);
  assert.ok(LH.canPlay(run, other));
  assert.ok(LH.swap(run, [lk]).error);
  assert.ok(!LH.canPlay(run, [lk]));
  LH.play(run, [lk]);
  assert.ok(LH.lockedCard(run) != null && LH.lockedCard(run) !== lk);

  const inf = bossStage('INF', 'inflation');
  inf.run.round.target = 1000;
  inf.run.round.baseTarget = 1000;
  const res = LH.play(inf.run, inf.run.round.hand.slice(0, 1));
  assert.equal(res.inflated, 1250);
  assert.equal(inf.run.round.target, 1250);
  inf.run.items = ['petition'];
  LH.useItem(inf.run, 0, []);
  assert.equal(inf.run.round.target, 1000);

  const d = bossStage('DARK', 'darkness');
  d.run.vendors = ['tofu', 'chicken', 'neon'].map((id) => ({ id, n: 0 }));
  assert.ok(LH.vendorsHidden(d.run));
  assert.ok(LH.play(d.run, d.run.round.hand.slice(0, 1)).shuffled);
});

test('舊存檔：補上地頭蛇改版的欄位', () => {
  const run = LH.newRun('MIG16');
  run.stage = 2;
  run.boss = { id: 'roadblock', suit: null, hand: 'pair' };
  run.vendors = [{ id: 'neon', n: 0 }, { id: 'tofu', n: 0 }];
  LH.startStage(run);
  delete run.nightPlayed;
  delete run.round.blocked;
  delete run.round.baseTarget;
  delete run.round.oneType;
  delete run.round.locked;
  LH.migrateRun(run);
  assert.deepEqual(run.nightPlayed, []);
  assert.equal(LH.blockedVendor(run), 0);
  assert.equal(run.round.baseTarget, run.round.target);
});

// ---------- 1.7.0：利息、隱藏牌型、夜市等級、黑市貨、升級第二階、新攤販、成就 ----------
test('隱藏牌型：同花五條、同花葫蘆，打過才看得到', () => {
  assert.equal(hand(c(5, 'H'), c(5, 'H'), c(5, 'H'), c(5, 'H'), c(5, 'H')), 'flushfive');
  assert.equal(hand(c(5, 'H'), c(5, 'H'), c(5, 'H'), c(9, 'H'), c(9, 'H')), 'flushfull');
  assert.equal(hand(c(5, 'H'), c(5, 'S'), c(5, 'H'), c(9, 'H'), c(9, 'H')), 'full');
  const run = LH.newRun('HID');
  assert.ok(!LH.handVisible(run, 'flushfull'));
  assert.ok(LH.handVisible(run, 'pair'));
  for (let i = 0; i < 200; i++) {
    const id = LH.randomItem(run);
    assert.ok(!['fortune_five', 'fortune_flushfull', 'fortune_flushfive'].includes(id), id);
  }
  run.stats.handCounts.flushfull = 1;
  assert.ok(LH.handVisible(run, 'flushfull'));
});

test('利息：每 $5 給 $1，上限 $5；定存帳戶提高上限', () => {
  const run = LH.newRun('INT');
  LH.startStage(run);
  run.money = 40;
  run.round.score = run.round.target;
  run.phase = 'cashout';
  const co = LH.cashOut(run);
  assert.ok(co.lines.some((l) => l.text.includes('利息') && l.money === 5));
  run.upgrades.savings = true;
  assert.equal(LH.interestCap(run), 10);
  run.upgrades.savings2 = true;
  assert.equal(LH.interestCap(run), 20);
});

test('夜市等級：冷清沒獎金、漲價、縮編', () => {
  const a = LH.newRun('LV1', 'classic', 1);
  const b = LH.newRun('LV1', 'classic', 6);
  assert.equal(b.level, 6);
  assert.equal(LH.stageInfo(b, 0).reward, 0);
  assert.ok(LH.stageInfo(a, 0).reward > 0);
  a.night = b.night = 3;
  assert.ok(LH.stageInfo(b, 1).target > LH.stageInfo(a, 1).target * 1.5);
  assert.equal(LH.stageParams(b, false).swaps, LH.stageParams(a, false).swaps - 1);
});

test('等級 8：釘子戶賣不掉、押租 $1 買而且每關付 $3', () => {
  const run = LH.newRun('LEASE', 'classic', 8);
  run.money = 50;
  LH.openShop(run);
  run.shop.vendors = ['tofu', 'chicken'];
  run.shop.flags = ['nail', 'rental'];
  assert.equal(LH.shopVendorPrice(run, 1), 1);
  LH.buyVendor(run, 0);
  LH.buyVendor(run, 1);
  assert.ok(LH.sellVendor(run, 0).error);
  assert.equal(LH.vendorSellPrice(run.vendors[1]), 1);
  LH.leaveShop(run);
  LH.startStage(run);
  run.round.score = run.round.target;
  run.phase = 'cashout';
  const co = LH.cashOut(run);
  assert.ok(co.lines.some((l) => l.text.includes('押租') && l.money === -3));
  // 短租 5 關後到期
  const v = { id: 'neon', n: 0, lease: 1 };
  run.vendors.push(v);
  LH.leaveShop(run);
  LH.startStage(run);
  run.round.score = run.round.target;
  run.phase = 'cashout';
  LH.cashOut(run);
  assert.ok(!run.vendors.includes(v));
});

test('賒帳簿：可以欠到 -$20', () => {
  const run = LH.newRun('DEBT');
  run.money = 2;
  run.vendors = [{ id: 'credit', n: 0 }];
  LH.openShop(run);
  run.shop.vendors = ['neon', null];
  assert.ok(!LH.buyVendor(run, 0).error);
  assert.equal(run.money, 2 - LH.VENDOR_BY_ID.neon.price);
  assert.ok(!LH.canAfford(run, 20));
});

test('黑市貨：孤注一擲、違建、總舖祕笈、名牌貨', () => {
  const run = LH.newRun('BLK');
  run.vendors = ['tofu', 'chicken', 'neon'].map((id) => ({ id, n: 0 }));
  run.vendors[2].nail = true;
  run.items = ['allin', 'shack', 'manual'];
  LH.useItem(run, 0);
  assert.equal(run.vendors.length, run.vendors.some((v) => v.nail && v.star) ? 1 : 2);
  assert.ok(run.vendors.some((v) => v.star));
  const slots = LH.vendorSlots(run);
  LH.useItem(run, 0);
  assert.equal(LH.vendorSlots(run), slots + 1);
  assert.equal(run.handSizeMod, -1);
  const lv = run.handLevels.pair;
  LH.useItem(run, 0);
  assert.equal(run.handLevels.pair, lv + 1);
  assert.equal(run.stats.black, 3);

  const p = LH.newRun('BRAND');
  LH.startStage(p);
  p.items = ['brand'];
  const n = p.deck.length;
  const res = LH.useItem(p, 0);
  assert.equal(res.added.length, 3);
  assert.equal(p.deck.length, n + 2);
  assert.ok(res.added.every((id) => { const c = LH.getCard(p, id); return c.rank >= 11 && c.rank <= 13 && c.sticker; }));
});

test('升級第二階要先買第一階', () => {
  for (let i = 0; i < 40; i++) {
    const run = LH.newRun('UP' + i);
    assert.ok(!LH.UPGRADE_BY_ID[run.nightUpgrade].req);
  }
  const run = LH.newRun('UP2');
  run.upgrades = { plays: true, plays2: true };
  assert.equal(LH.stageParams(run, false).plays, LH.CONFIG.plays + 2);
});

test('新攤販：吃到飽、菜市場秤、通勤族、公關、快閃店', () => {
  const a = setupRun([c(5, 'S'), c(5, 'H'), c(9, 'D')], ['buffet']);
  assert.equal(LH.scorePlay(a.run, a.ids).scoringIds.length, 3);

  const { run, put } = bossStage('COMMUTE', 'police');
  run.vendors = [{ id: 'commute', n: 0 }];
  LH.play(run, put(c(5, 'S'), c(5, 'H')));
  LH.play(run, put(c(6, 'S'), c(6, 'H')));
  assert.equal(run.vendors[0].n, 4);
  LH.play(run, put(c(12, 'S'), c(12, 'H')));
  assert.equal(run.vendors[0].n, 0);

  const pr = bossStage('PR', 'rain');
  pr.run.vendors = [{ id: 'pr', n: 0 }];
  const plays = pr.run.round.plays;
  const out = LH.sellVendor(pr.run, 0);
  assert.ok(out.text.includes('公關'));
  assert.equal(pr.run.round.plays, plays + 1);

  const pop = LH.newRun('POP');
  pop.vendors = [{ id: 'popup', n: 2 }, { id: 'neon', n: 0 }];
  LH.sellVendor(pop, 0);
  assert.deepEqual(pop.vendors.map((v) => v.id), ['neon', 'neon']);
});

test('成就：條件判定與跨局累計不重算', () => {
  const run = LH.newRun('ACH');
  run.night = 4;
  run.stats.best = 20000;
  let got = LH.checkAchievements(run, {}, {});
  assert.ok(got.includes('n4') && got.includes('big1') && !got.includes('win'));
  assert.ok(!LH.checkAchievements(run, {}, { n4: 1 }).includes('n4'));
  const life = {};
  run.stats.cards = 30;
  LH.syncLife(run, life);
  LH.syncLife(run, life);
  assert.equal(life.cards, 30);
  run.stats.cards = 45;
  LH.syncLife(run, life);
  assert.equal(life.cards, 45);
  // 新攤車要成就解鎖
  assert.ok(!LH.cartUnlocked(LH.CART_BY_ID.twotone, {}));
  assert.ok(LH.cartUnlocked(LH.CART_BY_ID.twotone, { n4: 1 }));
  const t = LH.newRun('TT', 'twotone');
  assert.ok(t.deck.every((x) => x.suit === 'S' || x.suit === 'H'));
  const nf = LH.newRun('NF', 'noface');
  assert.equal(nf.deck.length, 40);
});
