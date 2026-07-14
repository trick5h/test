import { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { socket } from '../socket.js';
import { apiUrl } from '../api.js';

const TAGS = ['[HEAD]', '[main]', '[feat/tip]', '[hotfix]', '[release]'];
const FALLBACK_EMOJI = { bugfix: '🪲', coffee: '☕', merge: '🔀', deploy: '🚀', hotfix: '🏆', lead: '👑', legendary: '🐉', mythic: '🦄' };

// 每個 tier 的「中文名詞」（顯示用：XXX 給了 $N 的 ○○！）
const TIER_NOUN = {
  bugfix: '小蟲', coffee: '咖啡', merge: '合併', deploy: '火箭',
  hotfix: '獎盃', lead: '皇冠', legendary: '神龍', mythic: '獨角獸',
};

// preHold: 特效開始前，只顯示大字的毫秒
// bursts: confetti 觸發次數（越少越省效能）；burstInterval: 每次間隔
const TIER_FX = {
  bugfix:  { emojis: ['🪲', '🐛', '🔧'],           count: 30,  size: [32, 52], confetti: 60,  colors: ['#238636', '#8b949e'],                                       preHold: 0,    hold: 5500,  bursts: 1,  burstInterval: 0 },
  coffee:  { emojis: ['☕', '🫘', '📖'],           count: 40,  size: [36, 56], confetti: 90,  colors: ['#8b6f47', '#d29922', '#c9d1d9'],                              preHold: 0,    hold: 6000,  bursts: 1,  burstInterval: 0 },
  merge:   { emojis: ['🔀', '✅', '🎉', '🪲'],     count: 55,  size: [40, 68], confetti: 140, colors: ['#238636', '#d29922', '#a371f7'],                              preHold: 400,  hold: 7000,  bursts: 2,  burstInterval: 400 },
  deploy:  { emojis: ['🚀', '🎉', '💥', '⭐', '🔥'], count: 80,  size: [48, 80], confetti: 200, colors: ['#238636', '#d29922', '#f85149', '#a371f7', '#58a6ff'],       preHold: 1000, hold: 8800,  bursts: 4,  burstInterval: 500 },
  hotfix:  { emojis: ['🏆', '⚡', '🔥', '💎', '⭐'], count: 95,  size: [50, 84], confetti: 240, colors: ['#f85149', '#d29922', '#ffd700', '#58a6ff'],                  preHold: 1200, hold: 9500,  bursts: 5,  burstInterval: 480 },
  lead:    { emojis: ['👑', '💎', '⭐', '🎖', '🥂'], count: 110, size: [54, 88], confetti: 280, colors: ['#ffd700', '#d29922', '#a371f7', '#f0a3ff'],                  preHold: 1400, hold: 10200, bursts: 6,  burstInterval: 480, midShot: true },
  legendary:{ emojis: ['🐉', '🔥', '💀', '⚔️', '🌪', '⚡', '💥'],       count: 130, size: [56, 96],  confetti: 340, colors: ['#8b00ff', '#ff00aa', '#ffd700', '#ff6600'],                                     preHold: 1600, hold: 11800, bursts: 8,  burstInterval: 500, midShot: true, screenFx: 'legendary' },
  mythic:  { emojis: ['🦄', '🌈', '✨', '💫', '🎆', '🔮', '⭐', '🌟'],   count: 170, size: [60, 100], confetti: 440, colors: ['#ff0080','#ff8c00','#ffd700','#00ff88','#00d4ff','#a371f7','#f0a3ff'],           preHold: 1800, hold: 13500, bursts: 10, burstInterval: 550, midShot: true, topShot: true, screenFx: 'mythic' },
};

const DEFAULT_HOLD = 7500;
const MAX_PARTICLES = 320;

export default function Screen() {
  const [messages, setMessages] = useState([]);
  const [effect, setEffect] = useState(null);
  const [preHoldActive, setPreHoldActive] = useState(false);
  const [total, setTotal] = useState(0);
  const [goal, setGoal] = useState(0);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [queueSize, setQueueSize] = useState(0);
  const queueRef = useRef([]);
  const playingRef = useRef(false);
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const emojiParticlesRef = useRef([]);
  const perfScaleRef = useRef(1);   // 動態縮放粒子（0.5 ~ 1）

  // 首次進入 / 重整：拉回歷史 state
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(apiUrl('/api/state'));
        if (!r.ok || cancelled) return;
        const data = await r.json();
        const tips = data.tips || [];
        setMessages(tips.map(t => ({ ...t, tag: TAGS[Math.floor(Math.random() * TAGS.length)] })));
        setTotal(tips.reduce((s, t) => s + t.price, 0));
        setGoal(data.goal || 0);
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  // Canvas 尺寸同步（DPR-aware）
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    const onTip = (tip) => {
      const msg = { ...tip, tag: TAGS[Math.floor(Math.random() * TAGS.length)] };
      setMessages(prev => [...prev, msg]);
      setTotal(t => t + tip.price);
      queueRef.current.push(msg);
      setQueueSize(queueRef.current.length);
      drain();
    };
    const onReset = () => {
      setMessages([]);
      setEffect(null);
      setPreHoldActive(false);
      setTotal(0);
      queueRef.current = [];
      emojiParticlesRef.current = [];
      playingRef.current = false;
      setQueueSize(0);
    };
    const onGoal = ({ goal }) => setGoal(goal || 0);
    socket.on('tip:broadcast', onTip);
    socket.on('admin:reset', onReset);
    socket.on('admin:goal', onGoal);
    return () => {
      socket.off('tip:broadcast', onTip);
      socket.off('admin:reset', onReset);
      socket.off('admin:goal', onGoal);
    };
  }, []);

  const drain = () => {
    if (playingRef.current) return;
    const next = queueRef.current.shift();
    setQueueSize(queueRef.current.length);
    if (!next) return;
    const fxKey = next.effectTier || next.tier;
    const cfg = TIER_FX[fxKey] || TIER_FX.bugfix;
    playingRef.current = true;
    setEffect(next);
    setPreHoldActive(cfg.preHold > 0);
    playSfx(fxKey);

    // 先讓文字停留 preHold 毫秒，再放特效
    setTimeout(() => {
      setPreHoldActive(false);
      fireEffect(fxKey);
    }, cfg.preHold || 0);

    setTimeout(() => {
      setEffect(null);
      setPreHoldActive(false);
      playingRef.current = false;
      if (queueRef.current.length) drain();
    }, cfg.hold || DEFAULT_HOLD);
  };

  const playSfx = (tier) => {
    if (!audioUnlocked) return;
    try {
      const a = new Audio(`/sfx/${tier}.mp3`);
      a.volume = 0.7;
      a.play().catch(() => {});
    } catch {}
  };

  // ---- Emoji 粒子（Canvas 渲染） ----
  const spawnEmojis = (fxKey) => {
    const cfg = TIER_FX[fxKey] || TIER_FX.bugfix;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const now = performance.now();
    const [minSize, maxSize] = cfg.size;

    const cannons = [
      { x: w * 0.06, y: h * 0.9, angle: -Math.PI / 3 },
      { x: w * 0.94, y: h * 0.9, angle: -Math.PI * 2 / 3 }
    ];

    // 依 perfScale + MAX_PARTICLES 限制
    const scaled = Math.floor(cfg.count * perfScaleRef.current);
    const budget = Math.max(0, MAX_PARTICLES - emojiParticlesRef.current.length);
    const total = Math.min(scaled, budget);
    const perSide = Math.ceil(total / 2);

    cannons.forEach((c, ci) => {
      for (let i = 0; i < perSide; i++) {
        const delay = i * 12 + Math.random() * 60;
        const angle = c.angle + (Math.random() - 0.5) * 0.7;
        const speed = 900 + Math.random() * 700;
        const size = minSize + Math.random() * (maxSize - minSize);
        emojiParticlesRef.current.push({
          emoji: cfg.emojis[Math.floor(Math.random() * cfg.emojis.length)],
          x: c.x, y: c.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 12,   // rad/s
          bornAt: now + delay,
          alive: true,
          bounced: 0,
        });
      }
    });
    if (!rafRef.current) startLoop();
  };

  const startLoop = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let last = performance.now();
    let laggyFrames = 0;

    const step = (t) => {
      const raw = (t - last) / 1000;
      last = t;
      const dt = Math.min(0.05, raw);
      const g = 1200;
      const w = window.innerWidth;
      const h = window.innerHeight;

      // 效能監測：連續掉幀就降階
      if (raw > 0.033) {
        laggyFrames++;
        if (laggyFrames > 8 && perfScaleRef.current > 0.5) {
          perfScaleRef.current = Math.max(0.5, perfScaleRef.current - 0.1);
          laggyFrames = 0;
        }
      } else {
        laggyFrames = Math.max(0, laggyFrames - 1);
      }

      const list = emojiParticlesRef.current;
      // 物理更新
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (!p.alive || t < p.bornAt) continue;
        p.vy += g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;

        const half = p.size / 2;
        if (p.x < half && p.vx < 0) { p.x = half; p.vx = -p.vx * 0.55; p.bounced++; p.vr *= 0.7; }
        if (p.x > w - half && p.vx > 0) { p.x = w - half; p.vx = -p.vx * 0.55; p.bounced++; p.vr *= 0.7; }
        if (p.y > h - half && p.vy > 0) {
          p.y = h - half;
          p.vy = -p.vy * 0.5;
          p.vx *= 0.7;
          p.vr *= 0.6;
          p.bounced++;
          if (Math.abs(p.vy) < 80 || p.bounced > 4) p.alive = false;
        }
      }
      // 過濾死亡
      if (list.length) {
        let write = 0;
        for (let i = 0; i < list.length; i++) if (list[i].alive) list[write++] = list[i];
        list.length = write;
      }

      // 繪製
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (t < p.bornAt) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.font = `${p.size}px system-ui, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji"`;
        ctx.fillText(p.emoji, 0, 0);
        ctx.restore();
      }

      if (list.length) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, w, h);
        rafRef.current = 0;
      }
    };
    rafRef.current = requestAnimationFrame(step);
  };

  // ---- 主特效觸發 ----
  const fireEffect = (fxKey) => {
    const cfg = TIER_FX[fxKey] || TIER_FX.bugfix;
    // 每次 burst 分配到的 confetti 數量（減少總 call 次數，粒子數不縮水太多）
    const perBurst = Math.max(30, Math.round(cfg.confetti / cfg.bursts));
    const cn = (n) => Math.max(15, Math.round(n * perfScaleRef.current));

    const shootOne = () => {
      // 左右兩側禮炮（合併：一次 call 就給大量粒子，取代原本 4 個小 call）
      confetti({
        particleCount: cn(perBurst / 2),
        angle: 60, spread: 60,
        origin: { x: 0.05, y: 0.9 },
        colors: cfg.colors,
        startVelocity: 68, scalar: 1.1,
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: cn(perBurst / 2),
        angle: 120, spread: 60,
        origin: { x: 0.95, y: 0.9 },
        colors: cfg.colors,
        startVelocity: 68, scalar: 1.1,
        disableForReducedMotion: true,
      });
      if (cfg.midShot) {
        confetti({
          particleCount: cn(perBurst / 3),
          spread: 200, origin: { x: 0.5, y: 0.45 },
          colors: cfg.colors,
          startVelocity: 40, scalar: 1.3,
          shapes: fxKey === 'mythic' || fxKey === 'legendary' ? ['star', 'circle'] : ['circle'],
          disableForReducedMotion: true,
        });
      }
      if (cfg.topShot) {
        confetti({
          particleCount: cn(perBurst / 4),
          angle: 270, spread: 120,
          origin: { x: 0.5, y: 0.1 },
          colors: cfg.colors,
          startVelocity: 50,
          disableForReducedMotion: true,
        });
      }
    };

    // 均勻分佈 bursts 次觸發
    for (let i = 0; i < cfg.bursts; i++) {
      setTimeout(shootOne, i * cfg.burstInterval);
    }

    spawnEmojis(fxKey);
  };

  const unlockAudio = () => {
    const a = new Audio();
    a.play().catch(() => {});
    setAudioUnlocked(true);
  };

  const marqueeText = messages.length
    ? messages.slice(-40).map((m, i) => (
        <span key={m.id + '_' + i}>
          <span className="tag">{m.tag}</span>{' '}
          <span className="who">{m.name}</span>: {m.message || '(no commit message)'} {m.emoji || FALLBACK_EMOJI[m.effectTier || m.tier] || '💾'}
        </span>
      ))
    : <span style={{ color: 'var(--muted)' }}>[ waiting for first commit... ]</span>;

  const goalPct = goal > 0 ? Math.min(100, (total / goal) * 100) : 0;
  const activeFxKey = effect?.effectTier || effect?.tier;
  const screenFx = TIER_FX[activeFxKey]?.screenFx;

  return (
    <div
      className={`screen ${screenFx && !preHoldActive ? 'screen-fx-' + screenFx : ''}`}
      onClick={audioUnlocked ? undefined : unlockAudio}
    >
      {screenFx === 'legendary' && !preHoldActive && <div className="fx-overlay fx-legendary" />}
      {screenFx === 'mythic' && !preHoldActive && <div className="fx-overlay fx-mythic" />}
      {screenFx && !preHoldActive && (
        <div className={`fx-banner fx-banner-${screenFx}`}>
          {screenFx === 'legendary' ? '⚡ LEGENDARY ⚡' : '🌈 SUDO GOD MODE 🌈'}
        </div>
      )}
      <div className="marquee">
        <div className="marquee-track">
          {marqueeText}
          {messages.length > 0 && marqueeText}
        </div>
      </div>

      <div className="stage">
        {!effect && (
          <div className="stage-idle">
            {audioUnlocked ? '$ tail -f tips.log ...' : '👆 點一下畫面以啟用音效'}
          </div>
        )}
        {effect && (
          <div className={`effect-hold ${preHoldActive ? 'pre-hold' : ''}`}>
            <div className="effect-name">
              <div className="headline">
                <span className="n">{effect.name}</span>
                <span className="verb"> 給了 </span>
                <span className="price">${effect.price.toLocaleString()}</span>
                <span className="verb"> 的 </span>
                <span className="noun">{TIER_NOUN[effect.effectTier || effect.tier] || '小蟲'}</span>
                <span className="bang">！</span>
              </div>
              {effect.message && <div className="m">{effect.message}</div>}
            </div>
          </div>
        )}
      </div>

      {/* Canvas 粒子層 */}
      <canvas ref={canvasRef} className="particle-canvas" />

      {goal > 0 && (
        <div className="goal-bar">
          <div className="goal-track">
            <div className="goal-fill" style={{ width: goalPct + '%' }} />
            <div className="goal-label">
              NT$ {total.toLocaleString()} / NT$ {goal.toLocaleString()} ({goalPct.toFixed(1)}%)
            </div>
          </div>
        </div>
      )}

      <div className="statusline">
        <span>Total tips: <span className="total">{messages.length}</span></span>
        <span>Amount raised: <span className="total">NT$ {total.toLocaleString()}</span></span>
        <span>
          {queueSize > 0 && <span style={{ color: 'var(--warn)' }}>queue: {queueSize} </span>}
          {effect ? `▶ ${effect.name}` : 'idle'}
        </span>
      </div>

      <button
        className="history-toggle"
        onClick={(e) => { e.stopPropagation(); setHistoryOpen(v => !v); }}
        title="檢視歷史紀錄"
      >
        {historyOpen ? '✕' : '📜'} <span className="history-count">{messages.length}</span>
      </button>

      {historyOpen && (
        <div className="history-panel" onClick={e => e.stopPropagation()}>
          <div className="history-head">
            <span># git log --oneline ({messages.length})</span>
            <button className="history-close" onClick={() => setHistoryOpen(false)}>✕</button>
          </div>
          <div className="history-list">
            {messages.length === 0 && <div className="history-empty">[ 尚無紀錄 ]</div>}
            {[...messages].reverse().map((m, i) => (
              <div key={m.id + '_h_' + i} className="history-row">
                <span className="history-idx">#{messages.length - i}</span>
                <span className="history-emoji">{m.emoji || FALLBACK_EMOJI[m.effectTier || m.tier] || '💾'}</span>
                <span className="history-name">{m.name}</span>
                <span className="history-msg">{m.message || <em style={{ color: 'var(--muted)' }}>(no message)</em>}</span>
                <span className="history-price">NT$ {m.price}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
