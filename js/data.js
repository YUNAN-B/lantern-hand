// 燈籠牌局 Lantern Hand — 遊戲內容資料（原創設定）
(function (root) {
  const LH = (root.LH = root.LH || {});

  // 版本號：每次更新遊戲都要改，開始畫面會顯示（也用來確認手機有沒有拿到新版）
  LH.VERSION = '1.7.2';
  LH.VERSION_DATE = '2026-12-23';

  LH.SUITS = ['S', 'H', 'D', 'C'];
  LH.SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
  LH.SUIT_NAME = { S: '黑桃', H: '紅心', D: '方塊', C: '梅花' };
  LH.RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

  // 牌型：基礎點數 × 熱度，以及每升一級增加的量
  // hidden：一般 52 張牌湊不出來，本局打出過一次才會出現在牌型表和祕方裡
  LH.HANDS = [
    { id: 'flushfive', name: '同花五條', pts: 180, heat: 16, lvPts: 50, lvHeat: 3, hidden: true },
    { id: 'flushfull', name: '同花葫蘆', pts: 150, heat: 13, lvPts: 40, lvHeat: 4, hidden: true },
    { id: 'five', name: '五條', pts: 130, heat: 10, lvPts: 40, lvHeat: 4, hidden: true },
    { id: 'sflush', name: '同花順', pts: 110, heat: 8, lvPts: 40, lvHeat: 4 },
    { id: 'quads', name: '鐵支', pts: 70, heat: 6, lvPts: 30, lvHeat: 3 },
    { id: 'full', name: '葫蘆', pts: 45, heat: 4, lvPts: 25, lvHeat: 2 },
    { id: 'flush', name: '同花', pts: 35, heat: 4, lvPts: 15, lvHeat: 2 },
    { id: 'straight', name: '順子', pts: 35, heat: 3, lvPts: 30, lvHeat: 3 },
    { id: 'trips', name: '三條', pts: 30, heat: 3, lvPts: 20, lvHeat: 2 },
    { id: 'twopair', name: '兩對', pts: 20, heat: 2, lvPts: 20, lvHeat: 1 },
    { id: 'pair', name: '一對', pts: 10, heat: 2, lvPts: 15, lvHeat: 1 },
    { id: 'high', name: '高牌', pts: 5, heat: 1, lvPts: 10, lvHeat: 1 },
  ];
  LH.HAND_BY_ID = Object.fromEntries(LH.HANDS.map((h) => [h.id, h]));

  // 貼紙（卡牌強化）
  LH.STICKERS = {
    spicy: { name: '辣', color: '#e2463a', desc: '計分時 +4 熱度' },
    sweet: { name: '甜', color: '#f39ac2', desc: '計分時 +30 點數' },
    gold: { name: '金', color: '#f2c14e', desc: '計分時 +$2' },
    loud: { name: '響', color: '#7ad3f0', desc: '計分時再觸發一次' },
    ice: { name: '冰', color: '#bfe8ff', desc: '留在手上時 +15 點數' },
    rainbow: { name: '彩', color: 'linear-gradient(135deg,#ff6b6b,#ffd93d,#6bcB77,#4d96ff,#c77dff)', desc: '算任何花色（湊同花、觸發花色效果）' },
    charcoal: { name: '炭', color: '#5a4636', desc: '計分時 ×1.5 熱度，但有 1/4 機率燒掉（從牌組移除）' },
    salty: { name: '鹹', color: '#d9c27a', desc: '留在手上時 ×1.3 熱度' },
    q: { name: 'Q', color: '#ffd6a5', desc: '打出時一定計分（就算不在牌型裡）' },
    prize: { name: '獎', color: '#8fe388', desc: '計分時 1/4 機率 +10 熱度、1/10 機率 +$8' },
  };

  // 印章：和貼紙分開，一張牌可以同時有貼紙和印章
  LH.STAMPS = {
    red: { name: '安', label: '安可章', color: '#e2463a', desc: '這張牌計分時再觸發一次' },
    green: { name: '集', label: '集點章', color: '#2fa865', desc: '計分時在集點卡蓋 1 點，集滿 6 點送一個隨機道具' },
    blue: { name: '約', label: '預約章', color: '#3f7fe8', desc: '每關開始時一定在起手牌裡' },
  };
  LH.STAMP_GOAL = 6;

  // 攤販（常駐夥伴，最多 5 個，由左到右觸發）
  // kind: card = 每張計分牌觸發；held = 手上每張牌觸發；main = 主結算；hook = 特殊時機
  LH.VENDORS = [
    { id: 'tofu', icon: '🍢', name: '臭豆腐阿伯', price: 4, rarity: 1, desc: '+4 熱度' },
    { id: 'chicken', icon: '🍗', name: '雞排哥', price: 4, rarity: 1, desc: '+30 點數' },
    { id: 'boba', icon: '🧋', name: '珍奶妹', price: 5, rarity: 1, desc: '打出的牌含「一對」時 +8 熱度' },
    { id: 'balloon', icon: '🎈', name: '射氣球老闆', price: 6, rarity: 2, desc: '打出順子時 ×2.5 熱度' },
    { id: 'tanghulu', icon: '🍡', name: '糖葫蘆攤', price: 5, rarity: 1, desc: '每張計分的 ♥ +3 熱度' },
    { id: 'squid', icon: '🦑', name: '烤魷魚攤', price: 5, rarity: 1, desc: '每張計分的 ♠ +20 點數' },
    { id: 'oyster', icon: '🍳', name: '蚵仔煎攤', price: 5, rarity: 1, desc: '每張計分的 ♦ +$1' },
    { id: 'saltfry', icon: '🍤', name: '鹽酥雞攤', price: 5, rarity: 1, desc: '每張計分的 ♣ +10 點數、+2 熱度' },
    { id: 'sausage', icon: '🌭', name: '大腸包小腸', price: 5, rarity: 1, desc: '每張計分的 J、Q、K +25 點數' },
    { id: 'fortune', icon: '🧑‍🍳', name: '老師傅', price: 7, rarity: 2, desc: '每用一張祕方，永久 +2 熱度（目前 +{n}）' },
    { id: 'claw', icon: '🧸', name: '夾娃娃機', price: 6, rarity: 2, desc: '每換掉 1 張牌，永久 +4 點數（目前 +{n}）' },
    { id: 'pachinko', icon: '🎰', name: '彈珠台', price: 6, rarity: 2, desc: '每手有 1/3 機率 ×3 熱度' },
    { id: 'rings', icon: '⭕', name: '套圈圈', price: 5, rarity: 1, desc: '打出 3 張以下時 +12 熱度' },
    { id: 'douhua', icon: '🍮', name: '豆花伯', price: 5, rarity: 1, desc: '手上每留 1 張牌 +6 點數' },
    { id: 'piggy', icon: '🐷', name: '存錢筒', price: 5, rarity: 1, desc: '過關時每有 $5 多給 $1（最多 $5）' },
    { id: 'cat', icon: '🐱', name: '招財貓', price: 6, rarity: 1, desc: '過關時 +$3' },
    { id: 'neon', icon: '💡', name: '霓虹招牌', price: 8, rarity: 2, desc: '×1.5 熱度' },
    { id: 'queue', icon: '👥', name: '排隊人潮', price: 8, rarity: 3, xPer: 0.1, desc: '每打出一手，永久 ×0.1 熱度（目前 ×{x}）' },
    { id: 'madam', icon: '👑', name: '老闆娘', price: 9, rarity: 3, desc: '每張計分的 Q ×1.5 熱度' },
    { id: 'lastcall', icon: '🔔', name: '收攤鈴', price: 7, rarity: 2, desc: '本關最後一次出牌時 ×3 熱度' },
    { id: 'dice', icon: '🎲', name: '骰子攤', price: 4, rarity: 1, desc: '+0～12 隨機熱度' },
    { id: 'owl', icon: '🦉', name: '夜貓子', price: 5, rarity: 1, desc: '每剩 1 次換牌 +4 熱度' },
    { id: 'lottery', icon: '🎟️', name: '抽抽樂', price: 5, rarity: 1, desc: '過關時 1/3 機率得到一份隨機道具' },
    { id: 'teppan', icon: '🔥', name: '鐵板燒', price: 6, rarity: 2, desc: '打出同花時 +60 點數、+6 熱度' },
    { id: 'lantern', icon: '🏮', name: '大紅燈籠', price: 10, rarity: 3, desc: '每有 1 個其他攤販，×0.4 熱度（基礎 ×1）' },
    // ---- 第二批攤販 ----
    { id: 'watermelon', icon: '🍉', name: '西瓜汁攤', price: 5, rarity: 1, desc: '每手第一張計分牌再觸發一次' },
    { id: 'karaoke', icon: '🎤', name: '卡拉OK', price: 7, rarity: 2, desc: '計分的 J、Q、K 都再觸發一次' },
    { id: 'icecream', icon: '🍦', name: '霜淇淋', price: 5, rarity: 1, init: 24, desc: '+{n} 熱度。每打一手少 3，融光就消失' },
    { id: 'shrimp', icon: '🦐', name: '釣蝦場', price: 5, rarity: 1, desc: '每張計分的 2～5 +15 點數、+3 熱度' },
    { id: 'noodle', icon: '🍜', name: '牛肉麵', price: 6, rarity: 2, desc: '打出的牌型每 1 級 +3 熱度' },
    { id: 'opening', icon: '🎆', name: '開市煙火', price: 6, rarity: 2, desc: '每關第一手 ×2.5 熱度' },
    { id: 'dragon', icon: '🐉', name: '舞龍舞獅', price: 9, rarity: 3, xPer: 0.25, desc: '每過一關永久 +×0.25 熱度；打出高牌就歸零（目前 ×{x}）' },
    { id: 'eggcake', icon: '🥚', name: '雞蛋糕', price: 4, rarity: 1, desc: '打出 5 張且全部同色（紅或黑）時 +$3' },
    { id: 'pickle', icon: '🥒', name: '醬菜攤', price: 7, rarity: 2, desc: '每關開始時，手上隨機 1 張沒貼紙的牌貼上隨機貼紙' },
    { id: 'goldfish', icon: '🐠', name: '撈金魚', price: 5, rarity: 1, desc: '本關每換過 1 次牌，出牌時 +6 熱度' },
    { id: 'puppet', icon: '🎎', name: '布袋戲台', price: 10, rarity: 3, desc: '計分牌有 3 種以上花色時 ×3 熱度' },
    { id: 'cheers', icon: '🍻', name: '熱炒乾杯', price: 6, rarity: 2, desc: '打出兩對或葫蘆時 ×2 熱度' },
    // ---- 第三批攤販 ----
    { id: 'apprentice', icon: '🧑‍🎓', name: '夜市學徒', price: 8, rarity: 2, desc: '計分時模仿右邊那個攤販的效果' },
    { id: 'xiaolongbao', icon: '🥟', name: '小籠包', price: 5, rarity: 1, desc: '手上每留 1 張 J、Q、K，+5 熱度' },
    { id: 'delivery', icon: '🛵', name: '外送員', price: 5, rarity: 1, desc: '每次換牌 +$1' },
    { id: 'receipt', icon: '🧾', name: '發票對獎', price: 4, rarity: 1, desc: '過關時 1/5 機率中 $10' },
    { id: 'darts', icon: '🎯', name: '射飛鏢', price: 6, rarity: 2, desc: '連續打出同一種牌型，每次多 +4 熱度；換牌型就歸零（目前 +{n}）' },
    { id: 'recycle', icon: '♻️', name: '資源回收', price: 7, rarity: 2, xPer: 0.3, desc: '每賣掉一個攤販，永久 +×0.3 熱度（目前 ×{x}）' },
    { id: 'puzzle', icon: '🧩', name: '拼圖攤', price: 7, rarity: 2, desc: '4 張就能湊成同花或順子' },
    { id: 'glasses', icon: '👓', name: '老花眼鏡行', price: 6, rarity: 2, desc: '所有牌都算 J、Q、K（人頭牌）' },
    { id: 'lucky7', icon: '🍀', name: '幸運七', price: 5, rarity: 1, desc: '每張計分的 7：+7 點數、+7 熱度，1/7 機率 +$7' },
    { id: 'regular', icon: '🧓', name: '回頭客', price: 6, rarity: 2, desc: '每手最後一張計分牌再觸發 2 次' },
    { id: 'chief', icon: '🧑‍💼', name: '里長伯', price: 10, rarity: 3, desc: '地頭蛇的規則對你無效' },
    // ---- 第四批攤販：照流派補齊 ----
    { id: 'juice', icon: '🧃', name: '綜合果汁', price: 6, rarity: 2, desc: '♥ 和 ♦ 算同一種花色，♠ 和 ♣ 也是（湊同花、花色效果都算）' },
    { id: 'chime', icon: '🎐', name: '風鈴攤', price: 9, rarity: 3, desc: '打出同花時，每張計分牌 ×1.2 熱度' },
    { id: 'blackwhite', icon: '🥢', name: '黑白切', price: 7, rarity: 2, desc: '手上留的牌全部同色（都是紅或都是黑）時 ×2 熱度' },
    { id: 'sanbei', icon: '🥘', name: '三杯雞', price: 8, rarity: 3, desc: '打出的牌含三條時 ×2.5 熱度（葫蘆、鐵支、五條也算）' },
    { id: 'sigua', icon: '🍨', name: '四果冰', price: 8, rarity: 3, desc: '打出的牌含鐵支時 ×3.5 熱度（五條也算）' },
    { id: 'socks', icon: '🧦', name: '襪子攤', price: 6, rarity: 2, desc: '每次打出的牌含一對，永久 +8 點數（目前 +{n}）' },
    { id: 'mrt', icon: '🚇', name: '捷運站', price: 6, rarity: 2, desc: '順子中間可以缺一個點數（例：4 5 7 8 9）' },
    { id: 'nightrun', icon: '🏃', name: '夜跑團', price: 6, rarity: 2, desc: '每次打出順子，永久 +3 熱度（目前 +{n}）' },
    { id: 'parking', icon: '🅿️', name: '單雙號停車', price: 5, rarity: 1, desc: '每張計分的單數牌（A、3、5、7、9）+12 點數；雙數牌（2、4、6、8、10）+2 熱度' },
    { id: 'ninegrid', icon: '9️⃣', name: '九宮格', price: 5, rarity: 1, desc: '每張計分的 9 +9 點數、+3 熱度；過關時牌組裡每有一張 9 再 +$1' },
    { id: 'piano', icon: '🎹', name: '街頭鋼琴', price: 6, rarity: 2, desc: '計分的 2～5 都再觸發一次' },
    { id: 'jewelry', icon: '💍', name: '銀樓', price: 7, rarity: 2, desc: '打出的 J、Q、K 計分後都貼上「金」' },
    { id: 'mosquito', icon: '🦟', name: '蚊子', price: 8, rarity: 3, xPer: 0.15, desc: '每計分一張有貼紙的牌，就把貼紙吸掉，永久 +×0.15 熱度（目前 ×{x}）' },
    { id: 'bigboss', icon: '🤵', name: '大老闆', price: 8, rarity: 3, desc: '手上每留 1 張 K，×1.3 熱度' },
    { id: 'photo', icon: '📸', name: '拍貼機', price: 6, rarity: 2, desc: '打出的牌裡剛好只有 1 張 J、Q、K 時 ×2.5 熱度' },
    { id: 'atm', icon: '🏧', name: '提款機', price: 6, rarity: 2, desc: '每有 $1，+3 點數' },
    { id: 'coinjar', icon: '🪙', name: '零錢罐', price: 6, rarity: 2, desc: '每有 $3，+1 熱度' },
    { id: 'antique', icon: '🏺', name: '古董攤', price: 5, rarity: 1, desc: '每過一關，自己的賣出價 +$2' },
    { id: 'wrap', icon: '🎀', name: '包裝攤', price: 6, rarity: 2, desc: '過關時，所有攤販的賣出價 +$1' },
    { id: 'secondhand', icon: '🧳', name: '二手攤', price: 6, rarity: 2, desc: '其他攤販的賣出價總和，每 $1 +5 點數' },
    { id: 'bookstall', icon: '📚', name: '舊書攤', price: 6, rarity: 2, desc: '商店裡的祕方都免費' },
    { id: 'bento', icon: '🍱', name: '便當店', price: 7, rarity: 2, desc: '每關開始時，送一個隨機小吃（道具欄要有空位）' },
    { id: 'mc', icon: '🎙️', name: '叫賣哥', price: 5, rarity: 1, desc: '每間商店第一次重抽免費；每重抽一次永久 +1 熱度（目前 +{n}）' },
    { id: 'copyshop', icon: '📠', name: '影印店', price: 8, rarity: 3, xPer: 0.2, desc: '每有一張牌加進牌組，永久 +×0.2 熱度（目前 ×{x}）' },
    { id: 'light', icon: '🥗', name: '輕食攤', price: 6, rarity: 2, desc: '牌組每比 52 張少 1 張，+2 熱度' },
    { id: 'pile', icon: '🗃️', name: '批發倉庫', price: 5, rarity: 1, desc: '牌堆每剩 1 張牌，+2 點數' },
    { id: 'mirror', icon: '🪞', name: '鏡子攤', price: 7, rarity: 2, desc: '每關第一手如果只打出 1 張牌，複製那張牌放進牌組，並回到手上' },
    { id: 'bigfish', icon: '🐟', name: '大魚吃小魚', price: 7, rarity: 2, desc: '每關開始時，吃掉右邊的攤販，永久獲得它賣出價 ×2 的熱度（目前 +{n}）' },
    { id: 'invite', icon: '🪧', name: '招商大會', price: 6, rarity: 2, desc: '每關開始時，招來一個隨機普通攤販（要有空位）' },
    { id: 'sidekick', icon: '🧑‍🤝‍🧑', name: '跟班', price: 9, rarity: 3, desc: '計分時模仿最左邊那個攤販的效果' },
    { id: 'vacant', icon: '🪑', name: '空攤位', price: 7, rarity: 2, desc: '每個空的攤販欄位 +×0.6 熱度（空攤位自己也算一格）' },
    { id: 'fixed', icon: '🛑', name: '不二價', price: 5, rarity: 1, desc: '換牌次數用完時 +12 熱度' },
    { id: 'rush', icon: '📈', name: '衝業績', price: 6, rarity: 2, desc: '每關出牌 +2，但不能換牌' },
    { id: 'again', icon: '🍛', name: '加點一份', price: 8, rarity: 3, desc: '這關已經打過一樣的牌型時 ×2.5 熱度' },
    { id: 'hotpot', icon: '🍲', name: '麻辣鍋', price: 7, rarity: 2, desc: '×2.5 熱度；每換掉 1 張牌永久少 ×0.05（最低 ×1，目前 ×{x}）' },
    { id: 'twicecooked', icon: '🍖', name: '回鍋肉', price: 8, rarity: 3, desc: '每關第一次換牌時，換掉的那幾張組成的牌型升 1 級' },
    { id: 'juggle', icon: '🤹', name: '雜耍團', price: 5, rarity: 1, desc: '手牌上限 +1' },
    { id: 'violin', icon: '🎻', name: '街頭樂手', price: 6, rarity: 2, desc: '手牌上限 +2，但每關出牌 -1' },
    { id: 'redbean', icon: '🫘', name: '紅豆餅', price: 5, rarity: 1, init: 3, desc: '手牌上限 +{n}；每過一關少 1，吃完就消失' },
    { id: 'soda', icon: '🥤', name: '彈珠汽水', price: 6, rarity: 2, init: 8, desc: '接下來 {n} 手，所有計分牌都再觸發一次（喝完就消失）' },
    { id: 'gloves', icon: '🧤', name: '魔術手套', price: 6, rarity: 2, desc: '所有「機率」的成功率加倍（炭燒掉、仙女棒燒完的機率也會加倍）' },
    { id: 'sparkler', icon: '🎇', name: '仙女棒', price: 5, rarity: 1, desc: '×2 熱度；每過一關有 1/5 機率燒完消失' },
    { id: 'alien', icon: '👽', name: '外星人娃娃', price: 6, rarity: 2, desc: '每次出牌有 1/5 機率讓那個牌型先升 1 級' },
    { id: 'ranking', icon: '🏅', name: '人氣排行', price: 6, rarity: 2, desc: '打出的牌型本局每打過 1 次，+1 熱度' },
    { id: 'candy', icon: '🪀', name: '柑仔店', price: 6, rarity: 2, xPer: 0.3, desc: '本局每跳過 1 關，+×0.3 熱度（目前 ×{x}）' },
    { id: 'lifebuoy', icon: '🛟', name: '救生圈', price: 6, rarity: 2, desc: '出牌次數用完時，分數有目標的 1/3 就算過關；救了你之後就消失' },
    // ---- 1.7.0 ----
    { id: 'credit', icon: '📒', name: '賒帳簿', price: 1, rarity: 1, desc: '可以先欠錢買東西，最多欠到 -$20' },
    { id: 'pr', icon: '📢', name: '危機處理公關', price: 6, rarity: 2, desc: '在地頭蛇關卡賣掉它，本關地頭蛇的規則全部失效' },
    { id: 'popup', icon: '⛺', name: '快閃店', price: 7, rarity: 2, desc: '擺滿 2 關後賣掉它，會複製一個你其他的隨機攤販（目前 {n} / 2 關）' },
    { id: 'scale', icon: '⚖️', name: '菜市場秤', price: 5, rarity: 1, desc: '手上留的牌裡點數最小的那張，點數 ×2 加到熱度' },
    { id: 'commute', icon: '🚌', name: '通勤族', price: 5, rarity: 1, desc: '連續出牌都沒打出 J、Q、K，每手多累積 +2 熱度；打出人頭牌就歸零（目前 +{n}）' },
    { id: 'banana', icon: '🍌', name: '香蕉攤', price: 5, rarity: 1, desc: '+15 熱度；每過一關有 1/6 機率爛掉消失' },
    { id: 'buffet', icon: '🥘', name: '吃到飽', price: 6, rarity: 2, desc: '打出的牌全部都算計分牌' },
    { id: 'broker', icon: '🕶️', name: '黑市掮客', price: 6, rarity: 2, desc: '每關第一手如果只打出 1 張 6，就收走那張牌，換一個黑市貨（道具欄要有空位）' },
    // ---- 老字號：商店不會賣，只會從好康或奇遇出現 ----
    { id: 'century', icon: '⏳', name: '百年老店', price: 12, rarity: 4, xPer: 0.4, desc: '每過一關，永久 +×0.4 熱度（目前 ×{x}）' },
    { id: 'parade', icon: '🎉', name: '嘉年華', price: 12, rarity: 4, desc: '所有計分牌都再觸發一次' },
    { id: 'banquet', icon: '🍽️', name: '總舖師', price: 12, rarity: 4, desc: '每關開始時，複製一個你擁有的道具（道具欄要有空位）' },
    { id: 'moon', icon: '🌕', name: '月光攤', price: 12, rarity: 4, desc: '手上每留 1 張牌，×1.25 熱度' },
    { id: 'queen', icon: '👸', name: '夜市女王', price: 12, rarity: 4, desc: '每張計分的 J、Q、K ×1.5 熱度' },
  ];
  LH.RARITY_NAME = ['', '普通', '稀有', '傳說', '老字號'];

  // 流派：參考攻略把攤販分組，方便找搭配（第一個是主要流派）
  LH.TAGS = {
    flush: '同花', pair: '對子', straight: '順子', number: '數字牌', face: '人頭牌', money: '賺錢', item: '道具', deck: '牌組',
    vendor: '攤販組合', swap: '出牌換牌', held: '留手牌', again: '再觸發', luck: '機率', sticker: '貼紙印章', grow: '越養越強', any: '通用',
  };
  LH.TAG_TIPS = {
    flush: '用醬油膏、番茄醬、奶油、抹茶粉把花色統一；綜合果汁讓紅黑各算一種，更好湊。',
    pair: '一開始最好湊。三杯雞、四果冰、熱炒乾杯是主力，雙胞胎券和團購能把點數集中。',
    straight: '拼圖攤、捷運站讓順子好湊很多，拿到其中一個再走順子會順很多。',
    number: '挑一兩個點數集中培養，用影印機、鏡子攤增加張數；不要的點數就剪掉。',
    face: '老花眼鏡行讓每張牌都算人頭牌，卡拉OK、銀樓、夜市女王一起用會非常強。',
    money: '錢越多越強的攤販要搭配會賺錢的攤販，記得留錢不要花光。',
    item: '道具用得越多越強，舊書攤、便當店幫你拿更多道具。',
    deck: '影印店喜歡大牌組、輕食攤喜歡小牌組，兩條路選一條走。',
    vendor: '位置很重要：+熱度放左邊、×熱度放右邊；模仿類攤販要看旁邊是誰。',
    swap: '有的攤販喜歡不換牌、有的喜歡多換牌，看你的節奏挑。',
    held: '留在手上的牌也會觸發效果，手牌上限越大越好用。',
    again: '一張牌觸發越多次，貼紙、印章和花色攤販的效果就跟著多幾次。',
    luck: '魔術手套讓所有機率加倍——連壞事的機率也會加倍。',
    sticker: '貼紙和印章可以疊在同一張牌上，安可章配辣貼紙就是兩次 +熱度。',
    grow: '越早買越好，養到後期會非常強。',
    any: '什麼牌組都能用，前期過渡很好用。',
  };
  LH.VENDOR_TAGS = {
    tofu: 'any', chicken: 'any', boba: 'pair', balloon: 'straight', tanghulu: 'flush', squid: 'flush', oyster: 'flush money',
    saltfry: 'flush', sausage: 'face', fortune: 'item grow', claw: 'swap grow', pachinko: 'luck', rings: 'pair', douhua: 'held',
    piggy: 'money', cat: 'money', neon: 'any', queue: 'grow', madam: 'face', lastcall: 'swap', dice: 'luck', owl: 'swap',
    lottery: 'item luck', teppan: 'flush', lantern: 'vendor', watermelon: 'again', karaoke: 'face again', icecream: 'any',
    shrimp: 'number', noodle: 'item', opening: 'swap', dragon: 'grow', eggcake: 'money flush', pickle: 'sticker', goldfish: 'swap',
    puppet: 'straight', cheers: 'pair', apprentice: 'vendor', xiaolongbao: 'face held', delivery: 'swap money', receipt: 'money luck',
    darts: 'grow', recycle: 'vendor grow', puzzle: 'flush straight', glasses: 'face', lucky7: 'number luck',
    regular: 'again', chief: 'any',
    juice: 'flush', chime: 'flush', blackwhite: 'flush held', sanbei: 'pair', sigua: 'pair', socks: 'pair grow', mrt: 'straight',
    nightrun: 'straight grow', parking: 'number', ninegrid: 'number money', piano: 'number again', jewelry: 'face money sticker',
    mosquito: 'sticker grow', bigboss: 'face held', photo: 'face', atm: 'money', coinjar: 'money', antique: 'money vendor',
    wrap: 'money vendor', secondhand: 'vendor money', bookstall: 'item', bento: 'item', mc: 'item grow', copyshop: 'deck grow',
    light: 'deck', pile: 'deck', mirror: 'deck', bigfish: 'vendor grow', invite: 'vendor', sidekick: 'vendor', vacant: 'vendor',
    fixed: 'swap', rush: 'swap', again: 'swap', hotpot: 'swap', twicecooked: 'swap item', juggle: 'held', violin: 'held',
    redbean: 'held', soda: 'again', gloves: 'luck', sparkler: 'luck', alien: 'luck item', ranking: 'grow', candy: 'grow',
    lifebuoy: 'any', credit: 'money', pr: 'any', popup: 'vendor', scale: 'held', commute: 'number grow', banana: 'luck',
    buffet: 'any', broker: 'item deck', century: 'grow', parade: 'again', banquet: 'item', moon: 'held', queen: 'face',
  };
  for (const v of LH.VENDORS) v.tags = (LH.VENDOR_TAGS[v.id] || 'any').split(' ');
  // 名店：商店偶爾出現，多賣一點錢，計分時額外 ×熱度
  LH.STAR = { chance: 0.12, price: 3, x: 1.2 };
  LH.VENDOR_BY_ID = Object.fromEntries(LH.VENDORS.map((v) => [v.id, v]));

  // 道具：祕方（升級牌型）、小吃（改造卡牌）、票券（一次性效果）
  LH.ITEMS = [
    ...LH.HANDS.map((h) => ({
      id: 'fortune_' + h.id,
      type: 'fortune',
      hand: h.id,
      icon: '📖',
      name: '祕方・' + h.name,
      price: 3,
      targets: 0,
      desc: `「${h.name}」升 1 級（+${h.lvPts} 點數、+${h.lvHeat} 熱度）`,
    })),
    { id: 'chili', type: 'snack', icon: '🌶️', name: '辣椒粉', price: 3, targets: 2, sticker: 'spicy', desc: '選最多 2 張牌，貼上「辣」（計分 +4 熱度）' },
    { id: 'sugar', type: 'snack', icon: '🍬', name: '糖粉', price: 3, targets: 2, sticker: 'sweet', desc: '選最多 2 張牌，貼上「甜」（計分 +30 點數）' },
    { id: 'goldleaf', type: 'snack', icon: '✨', name: '金箔', price: 4, targets: 1, sticker: 'gold', desc: '選 1 張牌，貼上「金」（計分 +$2）' },
    { id: 'megaphone', type: 'snack', icon: '📣', name: '大聲公', price: 5, targets: 1, sticker: 'loud', desc: '選 1 張牌，貼上「響」（計分再觸發一次）' },
    { id: 'shavedice', type: 'snack', icon: '🍧', name: '剉冰', price: 3, targets: 2, sticker: 'ice', desc: '選最多 2 張牌，貼上「冰」（留手上 +15 點數）' },
    { id: 'soysauce', type: 'snack', icon: '🫙', name: '醬油膏', price: 3, targets: 3, suit: 'S', desc: '選最多 3 張牌，變成 ♠' },
    { id: 'ketchup', type: 'snack', icon: '🍅', name: '番茄醬', price: 3, targets: 3, suit: 'H', desc: '選最多 3 張牌，變成 ♥' },
    { id: 'scissors', type: 'snack', icon: '✂️', name: '剪刀', price: 3, targets: 2, remove: true, desc: '選最多 2 張牌，從牌組中移除' },
    { id: 'copier', type: 'snack', icon: '🖨️', name: '影印機', price: 4, targets: 1, copy: true, desc: '選 1 張牌，複製一張放進牌組' },
    { id: 'redpacket', type: 'snack', icon: '🧧', name: '紅包', price: 2, targets: 0, money: 6, desc: '立刻得到 $6' },
    { id: 'lollipop', type: 'snack', icon: '🍭', name: '彩虹棒棒糖', price: 4, targets: 1, sticker: 'rainbow', desc: '選 1 張牌，貼上「彩」（算任何花色）' },
    { id: 'sweetpotato', type: 'snack', icon: '🍠', name: '烤地瓜', price: 4, targets: 2, sticker: 'charcoal', desc: '選最多 2 張牌，貼上「炭」（×1.5 熱度，可能燒掉）' },
    { id: 'butter', type: 'snack', icon: '🧈', name: '奶油', price: 3, targets: 3, suit: 'D', desc: '選最多 3 張牌，變成 ♦' },
    { id: 'matcha', type: 'snack', icon: '🍵', name: '抹茶粉', price: 3, targets: 3, suit: 'C', desc: '選最多 3 張牌，變成 ♣' },
    { id: 'salt', type: 'snack', icon: '🧂', name: '胡椒鹽', price: 4, targets: 1, sticker: 'salty', desc: '選 1 張牌，貼上「鹹」（留在手上 ×1.3 熱度）' },
    { id: 'fishcake', type: 'snack', icon: '🍥', name: '魚板', price: 3, targets: 2, sticker: 'q', desc: '選最多 2 張牌，貼上「Q」（打出時一定計分）' },
    { id: 'ribbon', type: 'snack', icon: '🎊', name: '彩帶', price: 3, targets: 2, sticker: 'prize', desc: '選最多 2 張牌，貼上「獎」（計分時有機會 +熱度、+錢）' },
    { id: 'redpad', type: 'snack', icon: '🔴', name: '安可印台', price: 5, targets: 1, stamp: 'red', desc: '選 1 張牌，蓋上「安可章」（計分時再觸發一次）' },
    { id: 'greenpad', type: 'snack', icon: '🟢', name: '集點印台', price: 4, targets: 2, stamp: 'green', desc: '選最多 2 張牌，蓋上「集點章」（計分集點，集滿送道具）' },
    { id: 'bluepad', type: 'snack', icon: '🔵', name: '預約印台', price: 4, targets: 1, stamp: 'blue', desc: '選 1 張牌，蓋上「預約章」（每關一定在起手牌）' },
    // 票券：夜市商圈發的各種券，一次性效果
    { id: 'scratch', type: 'ticket', icon: '🎫', name: '刮刮樂', price: 3, targets: 0, desc: '大獎（1/2）：最常打的牌型升 2 級；小獎（1/4）：+$4；銘謝惠顧（1/4）：沒事' },
    { id: 'overtime', type: 'ticket', icon: '⏰', name: '延長營業券', price: 4, targets: 0, when: 'play', desc: '本關出牌次數 +1（出牌時使用）' },
    { id: 'exchange', type: 'ticket', icon: '🔄', name: '換貨券', price: 3, targets: 0, when: 'play', desc: '本關換牌次數 +2（出牌時使用）' },
    { id: 'twin', type: 'ticket', icon: '👯', name: '雙胞胎券', price: 4, targets: 2, minTargets: 2, desc: '選 2 張牌：左邊那張變成右邊那張的點數' },
    { id: 'double', type: 'ticket', icon: '💵', name: '加倍券', price: 5, targets: 0, desc: '錢翻倍（最多 +$15）' },
    { id: 'recruit', type: 'ticket', icon: '🏪', name: '招商券', price: 5, targets: 0, desc: '招來一個隨機的普通攤販（要有空位）' },
    { id: 'petition', type: 'ticket', icon: '📝', name: '陳情書', price: 5, targets: 0, when: 'play', desc: '地頭蛇關卡使用：本關的地頭蛇規則全部失效' },
    { id: 'clearance', type: 'ticket', icon: '🔖', name: '清倉拍賣', price: 5, targets: 0, desc: '得到所有攤販賣出價總和的錢（最多 $25）' },
    { id: 'wholesale', type: 'ticket', icon: '📦', name: '批貨單', price: 4, targets: 0, desc: '得到 2 份隨機祕方（看道具欄空位）' },
    { id: 'mystery', type: 'ticket', icon: '🎁', name: '神秘禮盒', price: 5, targets: 0, desc: '得到一個隨機稀有或傳說攤販（要有空位），但錢歸零' },
    { id: 'bigclean', type: 'ticket', icon: '🗑️', name: '大掃除', price: 4, targets: 0, when: 'play', desc: '手上隨機 4 張牌從牌組移除，得到 $10，再補牌（出牌時使用）' },
    // 黑市貨：很強但有代價，福袋裡偶爾才有（買了「黑市門路」商店也會賣）
    { id: 'allin', type: 'black', icon: '🎲', name: '孤注一擲', price: 6, targets: 0, desc: '隨機一個攤販變成名店⭐，其他攤販全部收掉（釘子戶除外）' },
    { id: 'takeover', type: 'black', icon: '🔑', name: '頂讓', price: 6, targets: 0, desc: '複製一個隨機攤販，其他攤販全部收掉（釘子戶除外，要有空位）' },
    { id: 'dye', type: 'black', icon: '🪣', name: '整桶染料', price: 6, targets: 0, when: 'play', desc: '手上所有牌變成同一個隨機花色（出牌時使用）' },
    { id: 'furnace', type: 'black', icon: '🔥', name: '回收熔爐', price: 6, targets: 0, when: 'play', desc: '手上隨機 5 張牌從牌組移除，得到 $20（出牌時使用）' },
    { id: 'brand', type: 'black', icon: '👜', name: '名牌貨', price: 6, targets: 0, when: 'play', desc: '手上隨機 1 張牌移除，加 3 張貼了隨機貼紙的 J、Q、K 到手上和牌組（出牌時使用）' },
    { id: 'aces', type: 'black', icon: '🂡', name: '王牌貨', price: 6, targets: 0, when: 'play', desc: '手上隨機 1 張牌移除，加 2 張貼了隨機貼紙的 A 到手上和牌組（出牌時使用）' },
    { id: 'bulk', type: 'black', icon: '📦', name: '散裝貨', price: 6, targets: 0, when: 'play', desc: '手上隨機 1 張牌移除，加 4 張貼了隨機貼紙的數字牌到手上和牌組（出牌時使用）' },
    { id: 'bootleg', type: 'black', icon: '💿', name: '盜版光碟', price: 6, targets: 1, desc: '選 1 張牌，複製 2 張放進牌組' },
    { id: 'manual', type: 'black', icon: '📕', name: '總舖祕笈', price: 6, targets: 0, rare: true, desc: '所有牌型都升 1 級' },
    { id: 'shack', type: 'black', icon: '🏚️', name: '違建', price: 6, targets: 0, desc: '攤販欄位永久 +1，但手牌上限永久 -1' },
    { id: 'heritage', type: 'black', icon: '🏆', name: '老字號頂讓書', price: 6, targets: 0, rare: true, desc: '得到一個老字號攤販（要有空位）' },
    { id: 'groupbuy', type: 'ticket', icon: '🧺', name: '團購', price: 6, targets: 0, when: 'play', desc: '手上所有牌變成同一個隨機點數，但手牌上限永久 -1（出牌時使用）' },
  ];
  LH.ITEM_BY_ID = Object.fromEntries(LH.ITEMS.map((i) => [i.id, i]));

  // 攤位升級（每夜商店最多買一個）
  LH.UPGRADES = [
    { id: 'plays', icon: '✋', name: '加開一攤', price: 10, desc: '每關出牌次數 +1' },
    { id: 'swaps', icon: '🔄', name: '大垃圾桶', price: 10, desc: '每關換牌次數 +1' },
    { id: 'handsize', icon: '🃏', name: '大托盤', price: 10, desc: '手牌上限 +1' },
    { id: 'vslot', icon: '🏪', name: '擴建攤位', price: 12, desc: '攤販欄位 +1' },
    { id: 'islot', icon: '🎒', name: '大背包', price: 8, desc: '道具欄位 +1' },
    { id: 'discount', icon: '🏷️', name: '熟客折扣', price: 8, desc: '商店重抽便宜 $2' },
    { id: 'savings', icon: '🏦', name: '定存帳戶', price: 10, desc: '利息上限從 $5 提高到 $10' },
    { id: 'connect', icon: '🤝', name: '人脈', price: 8, desc: '打點關係便宜 $3' },
    { id: 'menu', icon: '📜', name: '招牌菜單', price: 10, desc: '福袋一定有一份你最常打的牌型的祕方' },
    { id: 'backdoor', icon: '🕶️', name: '黑市門路', price: 10, desc: '黑市貨更常出現，商店也會賣黑市貨' },
    // ---- 第二階：買過前一階才會出現 ----
    { id: 'plays2', req: 'plays', icon: '✌️', name: '二號攤位', price: 12, desc: '每關出牌次數再 +1' },
    { id: 'swaps2', req: 'swaps', icon: '♻️', name: '資源回收站', price: 12, desc: '每關換牌次數再 +1' },
    { id: 'handsize2', req: 'handsize', icon: '🗃️', name: '超大托盤', price: 12, desc: '手牌上限再 +1' },
    { id: 'vslot2', req: 'vslot', icon: '🏬', name: '頂下隔壁', price: 15, desc: '攤販欄位再 +1' },
    { id: 'islot2', req: 'islot', icon: '🧳', name: '露營推車', price: 10, desc: '道具欄位再 +1' },
    { id: 'discount2', req: 'discount', icon: '🎟️', name: '老主顧', price: 8, desc: '商店重抽再便宜 $2' },
    { id: 'savings2', req: 'savings', icon: '💹', name: '理財專員', price: 12, desc: '利息上限再提高到 $20' },
    { id: 'connect2', req: 'connect', icon: '🎩', name: '地方仕紳', price: 10, desc: '打點關係每晚不限次數' },
    { id: 'menu2', req: 'menu', icon: '📚', name: '家傳食譜', price: 12, desc: '道具欄裡每有一份祕方，打出那個牌型時 ×1.5 熱度' },
  ];
  LH.INTEREST = { per: 5, cap: 5 };
  LH.UPGRADE_BY_ID = Object.fromEntries(LH.UPGRADES.map((u) => [u.id, u]));

  // 地頭蛇（每夜第三關的特殊規則）
  // minNight：第幾夜起才會出現；hard：高難度。第 8 夜起地頭蛇會同時帶兩條規則
  // 地頭蛇：mult 是目標分數倍率（沒寫就是 2.2，跟一般關卡比）；final 是第 8 夜的大頭目
  // 規則越狠、目標越低；沒什麼規則的，目標就特別高
  LH.BOSS_MULT = 2.2;
  LH.BOSSES = [
    // ---- 一般地頭蛇 ----
    { id: 'fee', icon: '💸', name: '收保護費', desc: '每打出一張牌扣 $1' },
    { id: 'police', icon: '🚓', name: '警察臨檢', desc: '本關不能換牌' },
    { id: 'suit', icon: '🚫', name: '挑嘴客', desc: '本關 {suit} 不計分' },
    { id: 'faces', icon: '🎭', name: '變臉', desc: '本關 J、Q、K 不計分' },
    { id: 'inspect', icon: '🧹', name: '環保稽查', desc: '本關不能用道具（陳情書除外）' },
    { id: 'rent', icon: '🏠', name: '房東收租', mult: 1.8, desc: '目標比較低，但過關沒有獎金，剩下的出牌也不換錢' },
    { id: 'rain', icon: '🌧️', name: '午後雷陣雨', minNight: 2, desc: '本關出牌次數 -1' },
    { id: 'blackout', icon: '🔌', name: '跳電', minNight: 2, desc: '本關手牌上限 -2' },
    { id: 'strict', icon: '📏', name: '龜毛客', minNight: 2, desc: '每手必須剛好打出 5 張' },
    { id: 'rat', icon: '🐀', name: '老鼠出沒', minNight: 2, desc: '每次出牌後，手上隨機被叼走 2 張牌' },
    { id: 'typhoon', icon: '🌀', name: '颱風夜', minNight: 2, mult: 3.6, desc: '沒有怪規則，但目標分數多 60%；過關多給 $3' },
    { id: 'roadblock', icon: '🚧', name: '封街', minNight: 2, desc: '每一手都有一個攤販被擋住沒效果（出牌後換一個）' },
    { id: 'shuffle', icon: '🌪️', name: '大風吹', minNight: 2, desc: '每出一手，攤販的順序就被打亂' },
    { id: 'haggle', icon: '📉', name: '砍價大媽', minNight: 2, desc: '每出一手，那個牌型先永久降 1 級再計分' },
    { id: 'fog', icon: '🌫️', name: '起大霧', minNight: 2, desc: '抽到的牌有 1/3 會蓋著，看不到點數和花色' },
    { id: 'onetype', icon: '🍜', name: '只吃一味', minNight: 2, mult: 2, desc: '第一手打什麼牌型，之後就只能打那種，其他牌型 0 分' },
    { id: 'half', icon: '🥢', name: '吃不飽', minNight: 2, desc: '所有牌型的基本分和熱度都只剩一半' },
    { id: 'stare', icon: '👀', name: '盯場', minNight: 2, mult: 1.9, desc: '今晚前兩關打出過的牌，這關都不計分' },
    { id: 'alley', icon: '🌑', name: '暗巷', minNight: 3, desc: '出過一手之後，補進來的牌全部蓋著' },
    { id: 'needle', icon: '🎯', name: '一翻兩瞪眼', minNight: 3, mult: 0.9, desc: '只能出 1 手，但目標不到平常的一半' },
    { id: 'bored', icon: '🥱', name: '喜新厭舊', minNight: 3, hard: true, desc: '同一種牌型只算第一次，再打一樣的就 0 分' },
    { id: 'picky', icon: '🙅', name: '奧客', minNight: 3, hard: true, desc: '你最常打的「{hand}」不計分' },
    // ---- 第 8 夜（無盡模式每 8 夜）的大頭目 ----
    { id: 'kingpin', icon: '🐲', name: '角頭老大', final: true, mult: 5, desc: '沒有怪規則，目標分數是平常地頭蛇的兩倍多' },
    { id: 'darkness', icon: '🌚', name: '夜市大停電', final: true, desc: '攤販全部蓋著看不到，而且每出一手就重新洗位置' },
    { id: 'toll', icon: '🏚️', name: '都更拆遷', final: true, desc: '先賣掉一個攤販，否則所有牌都不計分' },
    { id: 'lock', icon: '🔒', name: '鐵捲門', final: true, desc: '手上總有一張牌被鎖住：每一手都一定要打出它，也不能換掉' },
    { id: 'inflation', icon: '📈', name: '物價飛漲', final: true, desc: '每出一手沒過關，目標分數就再漲 25%' },
  ];
  LH.BOSS_BY_ID = Object.fromEntries(LH.BOSSES.map((b) => [b.id, b]));

  // 客人點單：每關一張，達成後過關時多拿錢
  LH.ORDERS = [
    { id: 'flush', icon: '👩‍💼', who: '上班族', text: '想看一手同花', reward: 4 },
    { id: 'straight', icon: '🧒', who: '小學生', text: '想看一手順子', reward: 4 },
    { id: 'full', icon: '🧔', who: '卡車司機', text: '要葫蘆或更大的牌型', reward: 5 },
    { id: 'suit', icon: '👵', who: '阿嬤', text: '累計計分 {goal} 張 {suit}', reward: 3, goal: 6 },
    { id: 'faces', icon: '💃', who: '網美', text: '累計計分 {goal} 張 J、Q、K', reward: 3, goal: 5 },
    { id: 'big', icon: '🧑‍🎤', who: '直播主', text: '一手打出目標一半以上的分數', reward: 5 },
    { id: 'quick', icon: '🏃', who: '趕末班車的人', text: '2 手以內過關', reward: 5 },
    { id: 'noswap', icon: '🧘', who: '師父', text: '不換牌就過關', reward: 3 },
    { id: 'twopair', icon: '👫', who: '情侶', text: '打出 {goal} 次兩對', reward: 4, goal: 2 },
  ];
  LH.ORDER_BY_ID = Object.fromEntries(LH.ORDERS.map((o) => [o.id, o]));

  // 夜市奇遇：關卡之間隨機遇到的小事件
  LH.EVENTS = [
    { id: 'cat', icon: '🐈', name: '流浪貓', text: '一隻橘貓蹭著你的腳，肚子咕嚕咕嚕叫。', choices: [{ label: '分牠一塊雞排', cost: 2 }, { label: '摸摸頭就走' }] },
    { id: 'critic', icon: '🧐', name: '美食部落客', text: '「你這攤還有進步空間……要不要聽聽我的建議？」', choices: [{ label: '付顧問費（2 個隨機牌型升級）', cost: 4 }, { label: '不用了' }] },
    { id: 'fire', icon: '🔥', name: '隔壁攤起火', text: '隔壁烤肉攤的炭火噴到你的牌上了！', choices: [{ label: '就這樣烤吧（3 張牌貼「炭」）' }, { label: '泡冷水（3 張牌貼「冰」）' }] },
    { id: 'dice', icon: '🎲', name: '十八啦', text: '隔壁攤的大叔在擲骰子，吆喝你下來玩一把。', choices: [{ label: '下注（1/2 拿回 $12）', cost: 5 }, { label: '看看就好' }] },
    { id: 'junk', icon: '🛺', name: '收舊貨的阿伯', text: '「你最右邊那攤，我用原價跟你收啦！」', choices: [{ label: '賣給他（全額）' }, { label: '不賣' }] },
    { id: 'raffle', icon: '🎁', name: '摸彩箱', text: '商圈辦活動，每個攤主免費摸一次！', choices: [{ label: '摸一次' }] },
    { id: 'busker', icon: '🎸', name: '街頭藝人', text: '有人在你攤位前彈吉他，唱得還真不錯。', choices: [{ label: '打賞（2 張牌貼「金」）', cost: 3 }, { label: '繼續忙' }] },
    { id: 'sweep', icon: '🧹', name: '清潔隊', text: '清潔隊員說可以順便把你的爛牌收走。', choices: [{ label: '收走 3 張最小的牌' }, { label: '不用了' }] },
    { id: 'retire', icon: '👴', name: '老攤主退休', text: '隔壁擺了四十年的老攤主要退休了，想把招牌頂讓給你。', choices: [{ label: '頂下來（得到一個老字號攤販）', cost: 10 }, { label: '祝他退休快樂' }] },
    { id: 'stampday', icon: '📮', name: '商圈集點日', text: '商圈在辦集點活動，工作人員拿著印章到處幫攤主蓋章。', choices: [{ label: '請他蓋（3 張牌蓋上隨機印章）' }, { label: '不用了' }] },
  ];
  LH.EVENT_BY_ID = Object.fromEntries(LH.EVENTS.map((e) => [e.id, e]));
  LH.EVENT_CHANCE = 0.4;

  // 好康：開攤、人潮兩關可以跳過不打，換一個好康（不拿過關獎金、也不逛商店）
  // when：now = 立刻生效；shop = 下一間商店生效；stage = 下一場關卡生效
  LH.PERKS = [
    { id: 'cash', icon: '💴', name: '現金回饋', when: 'now', w: 3, desc: '立刻得到 $7' },
    { id: 'interest', icon: '🏦', name: '定存利息', when: 'now', w: 3, desc: '每有 $5 給 $1（最多 $10）' },
    { id: 'fortune', icon: '📖', name: '祕方大放送', when: 'now', w: 3, desc: '最常打的牌型升 1 級，再隨機一個牌型升 1 級' },
    { id: 'sticker', icon: '🌈', name: '貼紙日', when: 'now', w: 2, desc: '牌組裡隨機 4 張沒貼紙的牌貼上隨機貼紙' },
    { id: 'stamp', icon: '📮', name: '蓋章日', when: 'now', w: 2, desc: '牌組裡隨機 3 張沒印章的牌蓋上隨機印章' },
    { id: 'bighand', icon: '🃏', name: '大托盤日', when: 'stage', w: 2, desc: '下一場關卡手牌上限 +2' },
    { id: 'freevendor', icon: '🆓', name: '開幕優惠', when: 'shop', w: 3, desc: '下一間商店的第一個攤販免費' },
    { id: 'star', icon: '⭐', name: '名店週', when: 'shop', w: 2, desc: '下一間商店的攤販都是名店' },
    { id: 'rare', icon: '💎', name: '稀有貨', when: 'shop', w: 3, desc: '下一間商店多一個稀有以上的攤販' },
    { id: 'legend', icon: '🏆', name: '老字號登門', when: 'shop', w: 1, minNight: 2, desc: '下一間商店會出現一個老字號攤販' },
    { id: 'pack', icon: '🧧', name: '免費福袋', when: 'shop', w: 3, desc: '下一間商店多送一個免費福袋' },
    { id: 'reroll', icon: '🔁', name: '免費重抽', when: 'shop', w: 2, desc: '下一間商店前 3 次重抽免費' },
  ];
  LH.PERK_BY_ID = Object.fromEntries(LH.PERKS.map((p) => [p.id, p]));

  // 起始攤車：開新局時選一台，每台規則不同
  LH.CARTS = [
    { id: 'classic', icon: '🛒', name: '傳統攤車', desc: '標準 52 張牌，沒有特別規則。' },
    { id: 'painted', icon: '🖌️', name: '彩繪攤車', desc: '開局有 8 張牌已經貼好隨機貼紙。' },
    { id: 'stamped', icon: '✉️', name: '集章攤車', desc: '開局有 6 張牌已經蓋好隨機印章。' },
    { id: 'tycoon', icon: '💰', name: '大亨攤車', desc: '開局多 $10，但每關過關獎金少 $1。' },
    { id: 'backpack', icon: '🏕️', name: '背包客攤車', desc: '道具欄 +2，開局帶 2 個隨機道具；但攤販欄 -1。' },
    { id: 'speedy', icon: '⏱️', name: '快手攤車', desc: '每關出牌 +1，但換牌 -2。' },
    { id: 'lean', icon: '🪶', name: '精簡攤車', desc: '牌組沒有 2、3、4（只有 40 張），但手牌上限 -1。' },
    // ---- 1.7.0：達成成就才解鎖 ----
    { id: 'twotone', icon: '🎨', name: '雙色攤車', unlock: 'n4', desc: '牌組只有 ♠ 和 ♥（各 26 張），同花很好湊。' },
    { id: 'noface', icon: '🙈', name: '素人攤車', unlock: 'big1', desc: '牌組沒有 J、Q、K（只有 40 張）。' },
    { id: 'chaos', icon: '🎲', name: '亂數攤車', unlock: 'n8', desc: '開局每張牌的點數和花色都是隨機的。' },
    { id: 'balance', icon: '⚖️', name: '均分攤車', unlock: 'win', desc: '計分時點數和熱度先平均再相乘，但目標分數 ×2。' },
  ];
  LH.CART_BY_ID = Object.fromEntries(LH.CARTS.map((c) => [c.id, c]));

  // 夜市等級：每台攤車分開算，用這台攤車贏一局就解鎖下一級；高等級包含所有低等級的規則
  LH.LEVELS = [
    { lv: 1, name: '新手夜市', desc: '一般規則' },
    { lv: 2, name: '冷清', desc: '開攤關過關沒有獎金' },
    { lv: 3, name: '漲價', desc: '第 2 夜起，目標分數 ×1.25' },
    { lv: 4, name: '釘子戶', desc: '商店的攤販可能是「釘子戶」：買了就賣不掉' },
    { lv: 5, name: '縮編', desc: '每關換牌 -1' },
    { lv: 6, name: '通膨', desc: '第 2 夜起，目標分數 ×1.6（取代漲價）' },
    { lv: 7, name: '短租', desc: '商店的攤販可能是「短租」：擺 5 關就到期離開' },
    { lv: 8, name: '押租', desc: '商店的攤販可能是「押租」：$1 就能買，但每過一關付 $3' },
  ];
  LH.LEASE = { nail: { icon: '📌', name: '釘子戶', desc: '賣不掉，也不會被收掉', minLv: 4 }, lease: { icon: '⏳', name: '短租', desc: '擺 5 關就到期離開', minLv: 7 }, rental: { icon: '💸', name: '押租', desc: '$1 買下，每過一關付 $3，賣出只值 $1', minLv: 8 } };

  // 成就：記在這台裝置上；有些會解鎖新的攤車
  LH.ACHIEVEMENTS = [
    { id: 'n4', icon: '🌙', name: '站穩腳步', desc: '撐到第 4 夜' },
    { id: 'n8', icon: '🌕', name: '走到最後', desc: '撐到第 8 夜' },
    { id: 'win', icon: '👑', name: '夜市之王', desc: '贏一局' },
    { id: 'endless', icon: '♾️', name: '欲罷不能', desc: '在無盡模式撐到第 12 夜' },
    { id: 'lv3', icon: '🥉', name: '老手', desc: '在夜市等級 3 以上贏一局' },
    { id: 'lv5', icon: '🥈', name: '高手', desc: '在夜市等級 5 以上贏一局' },
    { id: 'lv8', icon: '🥇', name: '夜市傳說', desc: '在夜市等級 8 贏一局' },
    { id: 'skipwin', icon: '⏭️', name: '速戰速決', desc: '跳過至少 6 關，還是贏了' },
    { id: 'noreroll', icon: '🧘', name: '隨遇而安', desc: '一次都沒重抽商店，還是贏了' },
    { id: 'big1', icon: '🔥', name: '一萬人氣', desc: '單手拿到 10,000 分' },
    { id: 'big2', icon: '💥', name: '百萬人氣', desc: '單手拿到 1,000,000 分' },
    { id: 'big3', icon: '🌋', name: '億萬人氣', desc: '單手拿到 100,000,000 分' },
    { id: 'royal', icon: '🃏', name: '皇家同花順', desc: '打出 10、J、Q、K、A 的同花順' },
    { id: 'flushfive', icon: '🖐️', name: '一模一樣', desc: '打出同花五條' },
    { id: 'lv10', icon: '📖', name: '招牌菜', desc: '把任一牌型升到 Lv.10' },
    { id: 'rich', icon: '💰', name: '小富翁', desc: '身上同時有 $100' },
    { id: 'debt', icon: '📒', name: '負債經營', desc: '欠錢欠到 -$10' },
    { id: 'tiny', icon: '✂️', name: '精挑細選', desc: '牌組剩 25 張以下' },
    { id: 'huge', icon: '📚', name: '貨源充足', desc: '牌組有 70 張以上' },
    { id: 'stars', icon: '⭐', name: '名店街', desc: '同時擁有 3 個名店攤販' },
    { id: 'legend', icon: '🏆', name: '老店傳人', desc: '擁有一個老字號攤販' },
    { id: 'black', icon: '🕶️', name: '黑市常客', desc: '累計用掉 5 個黑市貨' },
    { id: 'cards', icon: '🂠', name: '出牌老手', desc: '累計打出 1,000 張牌' },
    { id: 'swapper', icon: '🔄', name: '換牌達人', desc: '累計換掉 1,000 張牌' },
    { id: 'bosses', icon: '😈', name: '擺平地頭蛇', desc: '累計打倒 25 個地頭蛇' },
    { id: 'final', icon: '🐲', name: '大頭目剋星', desc: '打倒一個大頭目' },
    { id: 'collector', icon: '📚', name: '逛遍夜市', desc: '圖鑑發現 60 個攤販' },
  ];
  LH.ACH_BY_ID = Object.fromEntries(LH.ACHIEVEMENTS.map((a) => [a.id, a]));

  LH.STAGES = [
    { name: '開攤', mult: 1, reward: 3 },
    { name: '人潮', mult: 1.5, reward: 4 },
    { name: '地頭蛇', mult: 2.2, reward: 6, boss: true, finalReward: 10 },
  ];
  LH.NIGHT_BASE = [220, 650, 1800, 4500, 10000, 19000, 33000, 55000];
  LH.FINAL_NIGHT = 8;

  LH.CONFIG = {
    startMoney: 4,
    plays: 4,
    swaps: 3,
    handSize: 8,
    vendorSlots: 5,
    itemSlots: 2,
    maxSelect: 5,
    rerollBase: 4,
    shopVendors: 2,
    shopItems: 2,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
