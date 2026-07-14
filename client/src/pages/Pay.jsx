import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { tierByKey, pickEffectTier } from '../tiers.js';

// ============================================================
// ⚙️ 修改這裡：把下面兩個常數換成你自己的收款資訊
// ============================================================

// 街口收款資訊（沒有街口就把 id 設為空字串 ''，整個區塊會自動隱藏）
const JKO = {
  id:   '904775577',
  name: 'Hank',
};

// 銀行轉帳資訊
const BANK = {
  bank:    '國泰世華 013',
  account: '024506155297',
  name:    '林',
};

// ============================================================

export default function Pay() {
  const [sp] = useSearchParams();
  const rawTier = sp.get('tier');
  const isCustom = rawTier === 'custom';
  const customPrice = parseInt(sp.get('price'), 10) || 0;

  const displayPrice = isCustom ? customPrice : tierByKey(rawTier).price;
  const displayTier = isCustom ? tierByKey(pickEffectTier(customPrice)) : tierByKey(rawTier);

  const [copiedKey, setCopiedKey] = useState(null);

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta);
      ta.select(); document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(k => (k === key ? null : k)), 1400);
  };

  const CopyBtn = ({ text, k }) => (
    <button
      className={`copy-icon ${copiedKey === k ? 'copied' : ''}`}
      onClick={() => copy(text, k)}
      title="複製"
      aria-label="複製"
    >
      {copiedKey === k ? '✔' : '⧉'}
    </button>
  );

  const accountDigits = BANK.account.replace(/[^0-9]/g, '');
  const bankDigits = BANK.bank.replace(/[^0-9]/g, '');
  const jkoAppLink = JKO.id ? `jkos://transfer?id=${JKO.id}` : '';

  return (
    <div className="pay-wrap">
      <div className="pay-title">⚠️ dependency not resolved</div>
      <div className="pay-sub">
        本專案架構不支援 Apple / Google Pay。<br />
        請手動 install：從下方任一方式完成轉帳。
      </div>

      <div className="m-card" style={{ borderColor: 'var(--accent)' }}>
        <div className="m-label">&gt; 目前選擇</div>
        <div style={{ fontSize: 18, marginTop: 4 }}>
          {isCustom ? `${displayTier.emoji} 自訂金額` : displayTier.label} — <span style={{ color: 'var(--warn)' }}>${displayPrice.toLocaleString()}</span>
        </div>
      </div>

      {/* ---------- 街口 ---------- */}
      {JKO.id && (
        <div className="pay-account">
          <div className="pay-section-head">
            <div className="pay-section-title">街口支付</div>
            <a className="pay-jump-square" href={jkoAppLink}>打開 App</a>
          </div>
          <div className="row"><span className="k">account</span><span className="v">{JKO.id}</span><CopyBtn text={JKO.id} k="jko-id" /></div>
          <div className="row"><span className="k">name</span><span className="v">{JKO.name}</span><CopyBtn text={JKO.name} k="jko-name" /></div>
          <div className="row"><span className="k">amount</span><span className="v" style={{ color: 'var(--warn)' }}>${displayPrice.toLocaleString()}</span><CopyBtn text={String(displayPrice)} k="jko-amount" /></div>
        </div>
      )}

      {/* ---------- 銀行 ---------- */}
      <div className="pay-account">
        <div className="pay-section-head">
          <div className="pay-section-title">銀行轉帳</div>
        </div>
        <div className="row"><span className="k">bank</span><span className="v">{BANK.bank}</span><CopyBtn text={bankDigits} k="bank" /></div>
        <div className="row"><span className="k">account</span><span className="v">{BANK.account}</span><CopyBtn text={accountDigits} k="account" /></div>
        <div className="row"><span className="k">name</span><span className="v">{BANK.name}</span><CopyBtn text={BANK.name} k="name" /></div>
        <div className="row"><span className="k">amount</span><span className="v" style={{ color: 'var(--warn)' }}>${displayPrice.toLocaleString()}</span><CopyBtn text={String(displayPrice)} k="bank-amount" /></div>
      </div>

      {/* ---------- TWQR（給第二台手機或桌機掃） ---------- */}
      <details className="pay-qr-toggle">
        <summary># 用另一台裝置掃 TWQR</summary>
        <div className="pay-qr">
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
      </details>

      <div className="pay-close-cta" onClick={() => window.close()}>
        <div className="pay-close-title">⚠️ 完成轉帳後</div>
        <div className="pay-close-body">請點這裡關閉本頁 → 回到剛才的頁面按下發射</div>
      </div>
    </div>
  );
}
