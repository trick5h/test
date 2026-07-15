import { useState, useEffect, useCallback } from 'react';
import { TIERS } from '../tiers.js';
import { socket } from '../socket.js';
import { apiUrl } from '../api.js';

export default function Admin() {
  const [token, setToken] = useState(() => localStorage.getItem('ht_admin') || '');
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [authErr, setAuthErr] = useState('');

  const [tips, setTips] = useState([]);
  const [goal, setGoal] = useState(0);
  const [goalInput, setGoalInput] = useState('');
  const [status, setStatus] = useState(null);

  const [manualName, setManualName] = useState('');
  const [manualMsg, setManualMsg] = useState('');
  const [manualTier, setManualTier] = useState('bugfix');
  const [manualCustom, setManualCustom] = useState('');

  const authedHeader = { 'Content-Type': 'application/json', 'x-admin-token': token };

  const login = async () => {
    setChecking(true); setAuthErr('');
    try {
      const r = await fetch(apiUrl('/api/admin/state'), { headers: { 'x-admin-token': token } });
      if (r.ok) {
        const data = await r.json();
        localStorage.setItem('ht_admin', token);
        setTips(data.tips || []);
        setGoal(data.goal || 0);
        setGoalInput(String(data.goal || ''));
        setAuthed(true);
      } else if (r.status === 403) {
        setAuthErr('✗ 403 — token 錯誤');
      } else {
        setAuthErr('✗ 錯誤 ' + r.status);
      }
    } catch (e) {
      setAuthErr('✗ 網路錯誤');
    } finally {
      setChecking(false);
    }
  };

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(apiUrl('/api/admin/state'), { headers: { 'x-admin-token': token } });
      if (r.ok) {
        const data = await r.json();
        setTips(data.tips || []);
        setGoal(data.goal || 0);
      }
    } catch {}
  }, [token]);

  // 訂閱即時事件
  useEffect(() => {
    if (!authed) return;
    const onTip = (tip) => setTips(prev => [...prev, tip]);
    const onReset = () => setTips([]);
    const onGoal = ({ goal }) => setGoal(goal);
    socket.on('tip:broadcast', onTip);
    socket.on('admin:reset', onReset);
    socket.on('admin:goal', onGoal);
    return () => {
      socket.off('tip:broadcast', onTip);
      socket.off('admin:reset', onReset);
      socket.off('admin:goal', onGoal);
    };
  }, [authed]);

  const total = tips.reduce((s, t) => s + t.price, 0);
  const pct = goal > 0 ? Math.min(100, (total / goal) * 100) : 0;

  const flash = (type, text) => {
    setStatus({ type, text });
    setTimeout(() => setStatus(null), 3000);
  };

  const reset = async () => {
    if (!confirm('確定要清除大螢幕與所有紀錄？')) return;
    const r = await fetch(apiUrl('/api/reset'), { method: 'POST', headers: authedHeader });
    flash(r.ok ? 'ok' : 'err', r.ok ? '✔ 已清除' : '✗ 失敗');
  };

  const addManual = async () => {
    if (!manualName.trim()) { flash('err', '✗ 請輸入名字'); return; }
    const body = manualTier === 'custom'
      ? { name: manualName.trim(), message: manualMsg.trim(), tier: 'custom', customPrice: parseInt(manualCustom, 10) || 0 }
      : { name: manualName.trim(), message: manualMsg.trim(), tier: manualTier };
    if (manualTier === 'custom' && (!body.customPrice || body.customPrice <= 0)) {
      flash('err', '✗ 自訂金額需 > 0'); return;
    }
    const r = await fetch(apiUrl('/api/admin/tip'), {
      method: 'POST',
      headers: authedHeader,
      body: JSON.stringify(body),
    });
    if (r.ok) {
      flash('ok', '✔ 已手動觸發');
      setManualName(''); setManualMsg(''); setManualCustom('');
    } else {
      flash('err', '✗ 失敗');
    }
  };

  const saveGoal = async () => {
    const n = parseInt(goalInput, 10) || 0;
    const r = await fetch(apiUrl('/api/admin/goal'), {
      method: 'POST',
      headers: authedHeader,
      body: JSON.stringify({ goal: n }),
    });
    flash(r.ok ? 'ok' : 'err', r.ok ? `✔ 目標設為 NT$ ${n}` : '✗ 失敗');
  };

  const downloadCsv = () => {
    const url = apiUrl(`/api/admin/tips.csv?token=${encodeURIComponent(token)}`);
    window.open(url, '_blank');
  };

  // ---------- 未登入 ----------
  if (!authed) {
    return (
      <div className="admin">
        <h2>控制台</h2>
        <p style={{ color: 'var(--muted)' }}>輸入 token 以解鎖控制面板。</p>

        <div className="m-card">
          <div className="m-label">&gt; token</div>
          <input
            className="m-input"
            type="text"
            value={token}
            onChange={e => setToken(e.target.value)}
            placeholder="輸入密碼"
            onKeyDown={e => e.key === 'Enter' && login()}
            autoFocus
          />
        </div>
        <button className="btn btn-primary" onClick={login} disabled={checking}>
          {checking ? '# authenticating...' : 'login'}
        </button>
        {authErr && <div className="m-err" style={{ marginTop: 12 }}>{authErr}</div>}
      </div>
    );
  }

  // ---------- 已登入 ----------
  return (
    <div className="admin admin-wide">
      <div className="admin-head">
        <h2>控制台</h2>
        <button
          className="btn"
          style={{ width: 'auto', background: 'transparent', color: 'var(--muted)', border: '1px solid var(--border)', padding: '6px 12px' }}
          onClick={() => { localStorage.removeItem('ht_admin'); setAuthed(false); setToken(''); }}
        >
          logout
        </button>
      </div>

      {/* A: 儀表板 */}
      <div className="dash-grid">
        <div className="dash-card">
          <div className="dash-label">Total tips</div>
          <div className="dash-value">{tips.length}</div>
        </div>
        <div className="dash-card">
          <div className="dash-label">Amount raised</div>
          <div className="dash-value" style={{ color: 'var(--accent)' }}>NT$ {total.toLocaleString()}</div>
        </div>
        <div className="dash-card">
          <div className="dash-label">Goal</div>
          <div className="dash-value" style={{ color: 'var(--warn)' }}>
            {goal > 0 ? `NT$ ${goal.toLocaleString()}` : '—'}
          </div>
        </div>
      </div>

      {goal > 0 && (
        <div className="dash-progress">
          <div className="dash-progress-bar" style={{ width: pct + '%' }} />
          <div className="dash-progress-label">{pct.toFixed(1)}%</div>
        </div>
      )}

      {/* F: 目標金額設定 */}
      <div className="m-card">
        <div className="m-label">&gt; goal.set (F) — 大螢幕會顯示進度條</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="m-input"
            type="number"
            value={goalInput}
            onChange={e => setGoalInput(e.target.value)}
            placeholder="10000"
            style={{ flex: 1 }}
          />
          <button className="btn btn-primary" style={{ width: 'auto', padding: '10px 18px' }} onClick={saveGoal}>
            set
          </button>
        </div>
        {goal > 0 && (
          <button
            className="btn"
            style={{ marginTop: 8, background: 'transparent', color: 'var(--muted)', border: '1px solid var(--border)' }}
            onClick={() => { setGoalInput('0'); }}
          >
            清除目標（設為 0 後按 set）
          </button>
        )}
      </div>

      {/* B: 手動加 tip */}
      <div className="m-card">
        <div className="m-label">&gt; manual.push (B) — 現金收款 / 主持人代打</div>
        <input
          className="m-input"
          placeholder="名字（例：王小明）"
          value={manualName}
          onChange={e => setManualName(e.target.value)}
          maxLength={20}
          style={{ marginBottom: 8 }}
        />
        <input
          className="m-input"
          placeholder="訊息（選填）"
          value={manualMsg}
          onChange={e => setManualMsg(e.target.value)}
          maxLength={100}
          style={{ marginBottom: 8 }}
        />
        <div className="tier-row tier-row-wrap">
          {TIERS.map(t => (
            <button
              key={t.key}
              className={`tier-pill ${manualTier === t.key ? 'selected' : ''}`}
              onClick={() => setManualTier(t.key)}
              title={t.label}
            >
              {t.emoji} <span className="price">${t.price}</span>
            </button>
          ))}
          <button
            className={`tier-pill ${manualTier === 'custom' ? 'selected' : ''}`}
            onClick={() => setManualTier('custom')}
            title="自訂金額"
          >
            ✍️ <span className="price">Custom</span>
          </button>
        </div>
        {manualTier === 'custom' && (
          <input
            className="m-input"
            type="number"
            min="1"
            step="1"
            placeholder="自訂金額（>6000=🐉，>10000=🦄）"
            value={manualCustom}
            onChange={e => setManualCustom(e.target.value)}
            style={{ marginTop: 8 }}
          />
        )}
        <button className="btn btn-primary" onClick={addManual} style={{ marginTop: 10 }}>
          🎯 觸發特效
        </button>
      </div>

      {/* G: CSV 匯出 + 危險區 */}
      <div className="m-card">
        <div className="m-label">&gt; export & danger zone</div>
        <button
          className="btn btn-primary"
          onClick={downloadCsv}
          style={{ marginBottom: 10 }}
        >
          📥 匯出 CSV (G)
        </button>
        <button className="btn btn-danger" onClick={reset}>
          git reset --hard HEAD （清除全部）
        </button>
      </div>

      {/* A: 即時 tip 列表 */}
      <div className="m-card">
        <div className="m-label">&gt; git log --oneline (A) — 即時同步</div>
        <div className="admin-tips">
          {tips.length === 0 && <div style={{ color: 'var(--muted)', padding: 12 }}>[ 尚無紀錄 ]</div>}
          {[...tips].reverse().map((t, i) => (
            <div key={t.id} className="admin-tip-row">
              <span className="admin-tip-idx">#{tips.length - i}</span>
              <span className="admin-tip-name">{t.name}</span>
              <span className="admin-tip-msg">{t.message || <em style={{ color: 'var(--muted)' }}>(no msg)</em>}</span>
              <span className="admin-tip-tier">{t.emoji || t.tierLabel?.split(' ')[0]}</span>
              <span className="admin-tip-price">NT$ {t.price}</span>
              {t.source === 'admin' && <span className="admin-tip-badge">manual</span>}
            </div>
          ))}
        </div>
      </div>

      {status && (
        <div className={status.type === 'ok' ? 'm-ok' : 'm-err'} style={{ position: 'fixed', bottom: 24, right: 24, background: 'var(--card)', padding: '10px 16px', borderRadius: 6, border: '1px solid var(--border)' }}>
          {status.text}
        </div>
      )}
    </div>
  );
}
