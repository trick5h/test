// 這個檔案是向後相容的 shim — 真正的定義在 repo 根的 tiers.config.js
// 保留原本的匯出名稱，讓 Mobile/Admin/Pay 等現有 import 完全不用改
export {
  PUBLIC_TIERS as TIERS,
  HIDDEN_TIERS,
  tierByKey,
  resolveEffectTier as pickEffectTier,
} from '../../tiers.config.js';
