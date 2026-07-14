import { useSearchParams } from 'react-router-dom';
import { tierByKey, pickEffectTier } from '../tiers.js';

export default function Pay() {
  const [sp] = useSearchParams();
  const rawTier = sp.get('tier');
  const isCustom = rawTier === 'custom';
  const customPrice = parseInt(sp.get('price'), 10) || 0;

  const displayPrice = isCustom ? customPrice : tierByKey(rawTier).price;
  const displayTier = isCustom ? tierByKey(pickEffectTier(customPrice)) : tierByKey(rawTier);

  return (
    <div className="pay-wrap">
      <div className="pay-title">⚠️ dependency not resolved</div>
      <div className="pay-sub">
        本專案架構不支援 Apple / Google Pay。<br />
        請手動 install：複製下方帳號或掃描 TWQR 自行轉帳。
      </div>

      <div className="m-card" style={{ borderColor: 'var(--accent)' }}>
        <div className="m-label">&gt; selected tier</div>
        <div style={{ fontSize: 18, marginTop: 4 }}>
          {isCustom ? `${displayTier.emoji} Custom` : displayTier.label} — <span style={{ color: 'var(--warn)' }}>NT$ {displayPrice.toLocaleString()}</span>
        </div>
      </div>

      <div className="pay-qr">
        {/* 若有 twqr.png 就會顯示，沒有則 fallback 到 placeholder */}
        <img
          src="/twqr.png"
          alt="TWQR"
          onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextSibling.style.display = 'block'; }}
        />
        <div className="placeholder" style={{ display: 'none' }}>
          [ 請將你的 TWQR / LINE Pay 圖檔<br />
          放到 client/public/twqr.png ]
        </div>
      </div>

      <div className="pay-account">
        <div className="m-label"># $ cat account.txt</div>
        <div className="row"><span className="k">bank</span><span className="v">700 中華郵政</span></div>
        <div className="row"><span className="k">account</span><span className="v">0000-0000-0000-0000</span></div>
        <div className="row"><span className="k">name</span><span className="v">王小明</span></div>
        <div className="row"><span className="k">amount</span><span className="v" style={{ color: 'var(--warn)' }}>NT$ {displayPrice.toLocaleString()}</span></div>
      </div>

      <div className="pay-close"># 完成後請關閉此分頁 — 原頁面會出現發射按鈕</div>
    </div>
  );
}
