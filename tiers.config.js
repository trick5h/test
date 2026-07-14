// ============================================================
// Honor-Tip Tier 設定 — 單一來源
// ============================================================
// 這個檔案同時被 client 和 server import：
//   - client/src/tiers.js      → 手機端 / Admin / Pay 頁
//   - client/src/pages/Screen.jsx → 大螢幕特效
//   - server/index.js          → 定價權威 + 決定 effectTier
//
// 修改守則：
//   1. 新增 tier → 在 PUBLIC_TIERS 陣列 push 一筆（陣列順序 = 顯示順序 & 價格由低到高）
//   2. 改 label / emoji / 中文名詞 / 特效參數 → 直接改對應欄位
//   3. 改 key → 慎重！key 是身份鍵，只此一處但影響資料庫/CSV/URL 歷史紀錄
//   4. 改動 server 端定價欄位（price / threshold）後，記得 restart server
// ============================================================

// -------- 每個 tier 的完整定義 --------
// key       業務身份鍵，永久不變
// label     顯示名稱（emoji + 英文）
// emoji     單一代表 emoji
// price     售價（server 權威來源；custom 金額除外）
// cta       手機發射鈕文字
// noun      大螢幕中文名詞（"XXX 給了 $N 的 ○○！"）
// fx        大螢幕特效配置
//   emojis         中央散射的 emoji 陣列
//   count          emoji 粒子數
//   size           emoji 大小範圍 [min, max] px
//   confetti       彩帶粒子數
//   colors         彩帶顏色陣列
//   preHold        特效前只顯示大字的毫秒（給大 tier 醞釀感）
//   hold           特效總時長 ms
//   bursts         confetti 爆炸次數（越多越壯觀）
//   burstInterval  每次爆炸間隔 ms
//   midShot        （可選）從中央加一發
//   topShot        （可選）從上方加一發
//   screenFx       （可選）全螢幕 overlay 名稱：'legendary' | 'mythic'

export const PUBLIC_TIERS = [
  {
    key: 'bugfix', label: '🪲 Bug Fix Pack', emoji: '🪲', price: 200,
    cta: '🪲 SQUASH THE BUG', noun: '小蟲',
    fx: { emojis: ['🪲', '🐛', '🔧'], count: 30, size: [32, 52], confetti: 60,
      colors: ['#238636', '#8b949e'],
      preHold: 0, hold: 5500, bursts: 1, burstInterval: 0 },
  },
  {
    key: 'coffee', label: '☕ Coffee Refill', emoji: '☕', price: 500,
    cta: '☕ REFILL THE MUG', noun: '咖啡',
    fx: { emojis: ['☕', '🫘', '📖'], count: 40, size: [36, 56], confetti: 90,
      colors: ['#8b6f47', '#d29922', '#c9d1d9'],
      preHold: 0, hold: 6000, bursts: 1, burstInterval: 0 },
  },
  {
    key: 'merge', label: '🔀 Merge Request Approved', emoji: '🔀', price: 1000,
    cta: '🔀 MERGE TO MAIN', noun: '合併',
    fx: { emojis: ['🔀', '✅', '🎉', '🪲'], count: 55, size: [40, 68], confetti: 140,
      colors: ['#238636', '#d29922', '#a371f7'],
      preHold: 400, hold: 7000, bursts: 2, burstInterval: 400 },
  },
  {
    key: 'deploy', label: '🚀 Production Deployment', emoji: '🚀', price: 2000,
    cta: '🚀 DEPLOY TO PROD', noun: '火箭',
    fx: { emojis: ['🚀', '🎉', '💥', '⭐', '🔥'], count: 80, size: [48, 80], confetti: 200,
      colors: ['#238636', '#d29922', '#f85149', '#a371f7', '#58a6ff'],
      preHold: 1000, hold: 8800, bursts: 4, burstInterval: 500 },
  },
  {
    key: 'hotfix', label: '🏆 Hotfix Hero', emoji: '🏆', price: 3500,
    cta: '🏆 SHIP THE HOTFIX', noun: '獎盃',
    fx: { emojis: ['🏆', '⚡', '🔥', '💎', '⭐'], count: 95, size: [50, 84], confetti: 240,
      colors: ['#f85149', '#d29922', '#ffd700', '#58a6ff'],
      preHold: 1200, hold: 9500, bursts: 5, burstInterval: 480 },
  },
  {
    key: 'lead', label: '👑 Tech Lead Sponsor', emoji: '👑', price: 6000,
    cta: '👑 LEAD THE STACK', noun: '皇冠',
    fx: { emojis: ['👑', '💎', '⭐', '🎖', '🥂'], count: 110, size: [54, 88], confetti: 280,
      colors: ['#ffd700', '#d29922', '#a371f7', '#f0a3ff'],
      preHold: 1400, hold: 10200, bursts: 6, burstInterval: 480, midShot: true },
  },
];

// -------- 隱藏 tier：只能靠 custom 金額超過門檻觸發 --------
export const HIDDEN_TIERS = {
  legendary: {
    key: 'legendary', label: '🐉 Kernel Panic Legendary', emoji: '🐉', threshold: 6000,
    cta: '🐉 UNLEASH THE DRAGON', noun: '神龍',
    fx: { emojis: ['🐉', '🔥', '💀', '⚔️', '🌪', '⚡', '💥'], count: 130, size: [56, 96], confetti: 340,
      colors: ['#8b00ff', '#ff00aa', '#ffd700', '#ff6600'],
      preHold: 1600, hold: 11800, bursts: 8, burstInterval: 500, midShot: true, screenFx: 'legendary' },
  },
  mythic: {
    key: 'mythic', label: '🦄 Root Access Mythic', emoji: '🦄', threshold: 9999,
    cta: '🦄 SUDO GOD MODE', noun: '獨角獸',
    fx: { emojis: ['🦄', '🌈', '✨', '💫', '🎆', '🔮', '⭐', '🌟'], count: 170, size: [60, 100], confetti: 440,
      colors: ['#ff0080', '#ff8c00', '#ffd700', '#00ff88', '#00d4ff', '#a371f7', '#f0a3ff'],
      preHold: 1800, hold: 13500, bursts: 10, burstInterval: 550, midShot: true, topShot: true, screenFx: 'mythic' },
  },
};

// -------- 派生工具 --------
export const ALL_TIERS_MAP = Object.fromEntries(
  [...PUBLIC_TIERS, ...Object.values(HIDDEN_TIERS)].map(t => [t.key, t])
);

export function tierByKey(k) {
  return ALL_TIERS_MAP[k] || PUBLIC_TIERS[0];
}

// 依實付金額決定特效等級（server 權威、client 預覽用）
export function resolveEffectTier(price) {
  if (price > HIDDEN_TIERS.mythic.threshold)    return 'mythic';
  if (price > HIDDEN_TIERS.legendary.threshold) return 'legendary';
  for (const t of PUBLIC_TIERS) if (price <= t.price) return t.key;
  return PUBLIC_TIERS[PUBLIC_TIERS.length - 1].key;
}
