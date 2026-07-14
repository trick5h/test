export const TIERS = [
  { key: 'bugfix', label: '🪲 Bug Fix Pack',           emoji: '🪲', price: 200,  cta: '🪲 SQUASH THE BUG' },
  { key: 'coffee', label: '☕ Coffee Refill',           emoji: '☕', price: 500,  cta: '☕ REFILL THE MUG' },
  { key: 'merge',  label: '🔀 Merge Request Approved', emoji: '🔀', price: 1000, cta: '🔀 MERGE TO MAIN' },
  { key: 'deploy', label: '🚀 Production Deployment',  emoji: '🚀', price: 2000, cta: '🚀 DEPLOY TO PROD' },
  { key: 'hotfix', label: '🏆 Hotfix Hero',            emoji: '🏆', price: 3500, cta: '🏆 SHIP THE HOTFIX' },
  { key: 'lead',   label: '👑 Tech Lead Sponsor',      emoji: '👑', price: 6000, cta: '👑 LEAD THE STACK' },
];

// 隱藏等級：只能透過 custom 金額觸發
export const HIDDEN_TIERS = {
  legendary: { key: 'legendary', label: '🐉 Kernel Panic Legendary', emoji: '🐉', threshold: 6000,  cta: '🐉 UNLEASH THE DRAGON' },
  mythic:    { key: 'mythic',    label: '🦄 Root Access Mythic',     emoji: '🦄', threshold: 9999, cta: '🦄 SUDO GOD MODE' },
};

export const tierByKey = (k) =>
  TIERS.find(t => t.key === k) ||
  HIDDEN_TIERS[k] ||
  TIERS[0];

// 前端預覽用；server 端最終權威由 server 決定
export function pickEffectTier(price) {
  if (price > HIDDEN_TIERS.mythic.threshold)    return 'mythic';
  if (price > HIDDEN_TIERS.legendary.threshold) return 'legendary';
  for (const t of TIERS) if (price <= t.price) return t.key;
  return TIERS[TIERS.length - 1].key;
}
