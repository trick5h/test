import { useState, useEffect, useRef } from 'react';
import { TIERS, tierByKey, pickEffectTier, HIDDEN_TIERS } from '../tiers.js';
import { apiUrl } from '../api.js';

export default function Mobile() {
  const [name, setName] = useState(() => localStorage.getItem('ht_name') || '');
  const [message, setMessage] = useState('');
  const [tierKey, setTierKey] = useState('bugfix');
  const [customPrice, setCustomPrice] = useState('');
  const [step, setStep] = useState('form');
  const [cooldown, setCooldown] = useState(0);
  const [status, setStatus] = useState(null);
  const [firing, setFiring] = useState(false);
  const payWinRef = useRef(null);

  const isCustom = tierKey === 'custom';
  const customNum = parseInt(customPrice, 10);
  const customValid = Number.isFinite(customNum) && customNum > 0;
  const previewEffect = isCustom && customValid ? pickEffectTier(customNum) : tierKey;
  const previewMeta = tierByKey(previewEffect);

  const displayPrice = isCustom ? (customValid ? customNum : 0) : tierByKey(tierKey).price;
  const displayCta = isCustom
    ? (customValid ? `${previewMeta.emoji} 發射 $${customNum.toLocaleString()}` : '🚀 發射')
    : tierByKey(tierKey).cta;

  const formLocked = step !== 'form';

  useEffect(() => {
    if (name) localStorage.setItem('ht_name', name);
  }, [name]);

  useEffect(() => {
    if (step !== 'paying') return;
    const t = setInterval(() => {
      if (payWinRef.current && payWinRef.current.closed) {
        setStep('ready');
        clearInterval(t);
      }
    }, 500);
    return () => clearInterval(t);
  }, [step]);

  const openPay = () => {
    if (!name.trim()) { setStatus({ type: 'err', text: '✗ 請先輸入名字或暱稱' }); return; }
    if (isCustom && !customValid) { setStatus({ type: 'err', text: '✗ 請輸入有效的金額（>0）' }); return; }
    setStatus(null);
    const qs = isCustom
      ? `tier=custom&price=${customNum}`
      : `tier=${tierKey}`;
    const w = window.open(`/pay?${qs}`, '_blank');
    payWinRef.current = w;
    setStep('paying');
  };

  const fire = async () => {
    if (cooldown > 0 || firing) return;
    setFiring(true);
    setStatus(null);
    try {
      const body = isCustom
        ? { name: name.trim(), message: message.trim(), tier: 'custom', customPrice: customNum }
        : { name: name.trim(), message: message.trim(), tier: tierKey };
      const r = await fetch(apiUrl('/api/tip'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      // 只有明確 2xx 才視為成功
      if (r.status === 429) { setStatus({ type: 'err', text: '✗ 太快了，請等 5 秒再試' }); return; }
      if (!r.ok) { setStatus({ type: 'err', text: `✗ 送出失敗 (${r.status})，請重試` }); return; }
      // 額外解析回傳確認 ok:true
      const data = await r.json().catch(() => null);
      if (!data || data.ok !== true) { setStatus({ type: 'err', text: '✗ 未收到伺服器確認，請重試' }); return; }

      // 只在這裡切回 form 並開 cooldown
      setStatus({ type: 'ok', text: '✔ 已送出！特效已投影到大螢幕' });
      setMessage('');
      setStep('form');
      setCooldown(5);
      const iv = setInterval(() => {
        setCooldown(c => (c <= 1 ? (clearInterval(iv), 0) : c - 1));
      }, 1000);
    } catch (e) {
      setStatus({ type: 'err', text: '✗ 網路錯誤，請重試（本次未扣除，畫面保持不變）' });
    } finally {
      setFiring(false);
    }
  };

  const hiddenHint = isCustom && customValid && (
    customNum > HIDDEN_TIERS.mythic.threshold
      ? { cls: 'hint-mythic',    text: `🦄 觸發隱藏等級：${HIDDEN_TIERS.mythic.label}！` }
    : customNum > HIDDEN_TIERS.legendary.threshold
      ? { cls: 'hint-legendary', text: `🐉 觸發隱藏等級：${HIDDEN_TIERS.legendary.label}！` }
    : null
  );

  return (
    <div className="m-wrap">
      <div className="m-title">$ <b>pip install money</b> --live</div>

      <div className={`form-region ${formLocked ? 'locked' : ''}`}>
        <div className="m-card">
          <div className="m-label">
            &gt; 姓名 <span className="required">(*必填)</span>
          </div>
          <input
            className="m-input"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="輸入名字或暱稱"
            maxLength={20}
            disabled={formLocked}
          />
        </div>

        <div className="m-card">
          <div className="m-label">&gt; 訊息 <span className="optional">(選填)</span></div>
          <input
            className="m-input"
            value={message}
            onChange={e => setMessage(e.target.value)}
            placeholder="例如： 恭喜升職"
            maxLength={100}
            disabled={formLocked}
          />
        </div>

        <div className="m-card">
          <div className="m-label">&gt; 選擇贊助方案 <span className="optional">(可上下滑動)</span></div>
          <div className="tier-scroll">
            {TIERS.map(t => (
              <div
                key={t.key}
                className={`tier ${tierKey === t.key ? 'selected' : ''}`}
                onClick={() => !formLocked && setTierKey(t.key)}
              >
                <span className="tier-label">{t.label}</span>
                <span className="price">${t.price.toLocaleString()}</span>
              </div>
            ))}

            <div
              className={`tier tier-custom ${isCustom ? 'selected' : ''}`}
              onClick={() => !formLocked && setTierKey('custom')}
            >
              <span className="tier-label">✍️ 自訂金額</span>
              <span className="price">自訂</span>
            </div>

            {isCustom && (
              <div className="custom-input-wrap">
                <div className="m-label" style={{ marginTop: 8 }}>
                  &gt; 輸入金額 (無上下限)
                </div>
                <input
                  className="m-input"
                  type="number"
                  min="1"
                  step="1"
                  value={customPrice}
                  onChange={e => setCustomPrice(e.target.value)}
                  placeholder="例如：8888"
                  disabled={formLocked}
                  inputMode="numeric"
                />
                {customValid && !hiddenHint && (
                  <div className="m-hint" style={{ textAlign: 'left', marginTop: 6 }}>
                    # 特效：{previewMeta.label}
                  </div>
                )}
                {hiddenHint && (
                  <div className={`hidden-hint ${hiddenHint.cls}`}>{hiddenHint.text}</div>
                )}
              </div>
            )}
          </div>
        </div>

        {step === 'form' && (
          <>
            <button className="btn btn-primary" onClick={openPay} disabled={isCustom && !customValid}>
              git push --pay {displayPrice > 0 ? displayPrice.toLocaleString() : ''} 👉
            </button>
            <div className="m-hint"># 開啟繳費分頁後，回到此頁繼續</div>
          </>
        )}
      </div>

      {step === 'paying' && (
        <div className="paying-panel">
          <div className="paying-title">⏳ waiting for payment...</div>
          <div className="m-hint" style={{ marginTop: 4 }}>
            # 表單已鎖定，完成轉帳後請關閉繳費分頁
          </div>
          <button
            className="btn"
            style={{ background: 'transparent', color: 'var(--muted)', border: '1px solid var(--border)', marginTop: 14 }}
            onClick={() => { try { payWinRef.current?.close(); } catch {} setStep('ready'); }}
          >
            已完成轉帳（手動繼續）
          </button>
          <a
            className="link-cancel"
            onClick={() => { try { payWinRef.current?.close(); } catch {} setStep('form'); }}
          >
            我付款失敗，回到選擇畫面
          </a>
        </div>
      )}

      {step === 'ready' && (
        <div className="fire-overlay">
          <div className="fire-modal">
            <div className="fire-title">💸 付款完成？按下發射！</div>
            <div className="fire-sub">
              {isCustom ? `${previewMeta.emoji} 自訂金額` : tierByKey(tierKey).label}
              {' — '}${displayPrice.toLocaleString()}
            </div>
            <button className="btn-fire-huge" onClick={fire} disabled={cooldown > 0 || firing}>
              {firing
                ? '⏳ 送出中… 請稍候'
                : cooldown > 0
                  ? `# CI/CD pipeline running... ${cooldown}s`
                  : displayCta}
            </button>
            <div className="m-hint" style={{ marginTop: 14 }}>
              # 按下後大螢幕即時觸發特效
            </div>
            <a
              className="link-cancel"
              onClick={() => setStep('form')}
            >
              我付款失敗，回到選擇畫面
            </a>
          </div>
        </div>
      )}

      {status && (
        <div className={status.type === 'ok' ? 'm-ok' : 'm-err'}>{status.text}</div>
      )}
    </div>
  );
}
