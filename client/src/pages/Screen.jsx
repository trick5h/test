import { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { socket } from '../socket.js';
import { apiUrl } from '../api.js';
import { PUBLIC_TIERS, HIDDEN_TIERS, tierByKey } from '../../../tiers.config.js';

const TAGS = ['[打賞!]', '[抖內!]', '[LIVE]', '[💎VIP]', '[SUPER CHAT]'];

// 從單一 config 派生大螢幕用的三張查表
const ALL_TIERS = [...PUBLIC_TIERS, ...Object.values(HIDDEN_TIERS)];
const FALLBACK_EMOJI = Object.fromEntries(ALL_TIERS.map(t => [t.key, t.emoji]));
const TIER_NOUN      = Object.fromEntries(ALL_TIERS.map(t => [t.key, t.noun]));
const TIER_FX        = Object.fromEntries(ALL_TIERS.map(t => [t.key, t.fx]));

const DEFAULT_HOLD = 7500;
const MAX_PARTICLES = 320;

// 混合模式：中央 Canvas 保留少量「彈跳主角」emoji，其餘丟給 canvas-confetti 當背景（單一 canvas、無彈跳但便宜）
const CANVAS_EMOJI_RATIO = 0.3; // 30% 走自繪彈跳，70% 走 confetti shapes

// shapeFromText 是重操作 — 依 (emoji, scalar) 快取，只做一次
const emojiShapeCache = new Map();
function getEmojiShape(emoji, scalar) {
  const key = emoji + '|' + scalar;
  let s = emojiShapeCache.get(key);
  if (!s) {
    // confetti.shapeFromText 在 v1.6+ 才有；舊版沒有就 fallback 到 undefined（不加 shape）
    if (typeof confetti.shapeFromText === 'function') {
      s = confetti.shapeFromText({ text: emoji, scalar });
      emojiShapeCache.set(key, s);
    } else {
      s = null;
    }
  }
  return s;
}
function getEmojiShapes(emojis, scalar) {
  return emojis.map(e => getEmojiShape(e, scalar)).filter(Boolean);
}

export default function Screen() {
  const [messages, setMessages] = useState([]);
  const [effect, setEffect] = useState(null);
  const [preHoldActive, setPreHoldActive] = useState(false);
  const [total, setTotal] = useState(0);
  const [goal, setGoal] = useState(0);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [queueSize, setQueueSize] = useState(0);
  const [connState, setConnState] = useState(() => socket.connected ? 'up' : 'connecting'); // 'up' | 'connecting' | 'down'
  const queueRef = useRef([]);
  const playingRef = useRef(false);
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const emojiParticlesRef = useRef([]);
  const perfScaleRef = useRef(1);   // 動態縮放粒子（0.5 ~ 1）
  const marqueeTrackRef = useRef(null);
  const marqueeStateRef = useRef({ x: 0, w: 0, last: 0, raf: 0 });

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

  // Marquee 自製 rAF 位移：新內容進來只影響 wrap 長度，動畫不會重置
  useEffect(() => {
    const track = marqueeTrackRef.current;
    if (!track) return;
    const SPEED = 90; // px/s
    let running = true;

    const measure = () => {
      // 半份寬（因為內容複製兩份，wrap 長度 = 半份寬）
      marqueeStateRef.current.w = track.scrollWidth / 2;
    };
    measure();

    const step = (t) => {
      if (!running) return;
      const s = marqueeStateRef.current;
      const dt = s.last ? (t - s.last) / 1000 : 0;
      s.last = t;
      s.x -= SPEED * dt;
      // wrap 到下一份頭部
      if (s.w > 0 && -s.x >= s.w) s.x += s.w;
      track.style.transform = `translate3d(${s.x}px, -50%, 0)`;
      s.raf = requestAnimationFrame(step);
    };
    marqueeStateRef.current.last = 0;
    marqueeStateRef.current.raf = requestAnimationFrame(step);

    // messages 變動 → 重新量寬（wrap 距離改變）
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => {
      running = false;
      cancelAnimationFrame(marqueeStateRef.current.raf);
      ro.disconnect();
    };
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
    const onConnect    = () => setConnState('up');
    const onDisconnect = () => setConnState('down');
    const onReconnect  = () => setConnState('connecting');
    socket.on('tip:broadcast', onTip);
    socket.on('admin:reset', onReset);
    socket.on('admin:goal', onGoal);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.io.on('reconnect_attempt', onReconnect);
    return () => {
      socket.off('tip:broadcast', onTip);
      socket.off('admin:reset', onReset);
      socket.off('admin:goal', onGoal);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.io.off('reconnect_attempt', onReconnect);
    };
  }, []);

  // Keep-alive：喚醒後端 + 每 10 分鐘 ping 一次防止 Render 免費層 sleep
  useEffect(() => {
    let cancelled = false;
    const ping = async () => {
      try {
        const r = await fetch(apiUrl('/api/health'));
        if (cancelled) return;
        setConnState(prev => (r.ok ? (socket.connected ? 'up' : 'connecting') : 'down'));
      } catch {
        if (!cancelled) setConnState('down');
      }
    };
    ping();
    const iv = setInterval(ping, 10 * 60 * 1000); // 10 min
    return () => { cancelled = true; clearInterval(iv); };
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

    // 混合模式：只留 CANVAS_EMOJI_RATIO 比例做彈跳；其餘由 fireEffect 交給 confetti shapes
    const scaled = Math.floor(cfg.count * perfScaleRef.current * CANVAS_EMOJI_RATIO);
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
    const perBurst = Math.max(30, Math.round(cfg.confetti / cfg.bursts));
    const cn = (n) => Math.max(15, Math.round(n * perfScaleRef.current));

    // emoji 走 confetti shapes 的部分（跟自繪彈跳互補比例）
    const emojiScalar = Math.max(1.5, cfg.size[1] / 24);
    const emojiShapes = getEmojiShapes(cfg.emojis, emojiScalar);
    const geomShapes = fxKey === 'mythic' || fxKey === 'legendary' ? ['star', 'circle'] : ['square', 'circle'];
    // 側邊禮炮混合：一半 emoji、一半幾何形狀
    const mixedShapes = emojiShapes.length ? [...emojiShapes, ...geomShapes] : geomShapes;

    // 額外配給的 emoji-shape 粒子（承接舊 spawnEmojis 中被扣掉的 70%）
    const emojiExtraTotal = Math.floor(cfg.count * perfScaleRef.current * (1 - CANVAS_EMOJI_RATIO));
    const emojiExtraPerBurst = Math.max(0, Math.round(emojiExtraTotal / cfg.bursts));

    const shootOne = () => {
      // 左右兩側禮炮（混 emoji shapes 進去）
      confetti({
        particleCount: cn(perBurst / 2) + Math.round(emojiExtraPerBurst / 2),
        angle: 60, spread: 65,
        origin: { x: 0.05, y: 0.9 },
        colors: cfg.colors,
        shapes: mixedShapes,
        startVelocity: 68, scalar: 1.1,
        ticks: 240,
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: cn(perBurst / 2) + Math.round(emojiExtraPerBurst / 2),
        angle: 120, spread: 65,
        origin: { x: 0.95, y: 0.9 },
        colors: cfg.colors,
        shapes: mixedShapes,
        startVelocity: 68, scalar: 1.1,
        ticks: 240,
        disableForReducedMotion: true,
      });
      if (cfg.midShot) {
        confetti({
          particleCount: cn(perBurst / 3),
          spread: 200, origin: { x: 0.5, y: 0.45 },
          colors: cfg.colors,
          startVelocity: 40, scalar: 1.3,
          shapes: geomShapes,
          disableForReducedMotion: true,
        });
      }
      if (cfg.topShot) {
        confetti({
          particleCount: cn(perBurst / 4),
          angle: 270, spread: 120,
          origin: { x: 0.5, y: 0.1 },
          colors: cfg.colors,
          shapes: emojiShapes.length ? emojiShapes : geomShapes,
          scalar: 1.4,
          startVelocity: 50,
          disableForReducedMotion: true,
        });
      }
    };

    for (let i = 0; i < cfg.bursts; i++) {
      setTimeout(shootOne, i * cfg.burstInterval);
    }

    // 仍呼叫 spawnEmojis — 由 CANVAS_EMOJI_RATIO 控制實際只噴 30% 的量做彈跳前景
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
    : <span style={{ color: 'var(--muted)' }}>[ 直播開場中 · 掃描 QR 加入抖內 ]</span>;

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
        <div className="marquee-track" ref={marqueeTrackRef}>
          {marqueeText}
          {messages.length > 0 && marqueeText}
        </div>
      </div>

      <div className="stage">
        {/* 常駐循環影片背景（把 client/public/video.mp4 換成你的檔案） */}
        <video
          className="stage-video"
          src="/video.mp4"
          autoPlay
          loop
          muted
          playsInline
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
        {/* 特效播放時，用黑幕蓋住影片讓文字明顯（跟 effect-hold 同時長淡入淡出） */}
        {effect && (
          <div
            key={'dim_' + effect.id}
            className="stage-dim"
            style={{ '--hold-ms': (TIER_FX[effect.effectTier || effect.tier]?.hold || DEFAULT_HOLD) + 'ms' }}
          />
        )}

        {!effect && (
          <div className="stage-idle-wrap">
            {audioUnlocked
              ? <div className="stage-idle-top"><span className="live-dot">LIVE</span>直播中 · 等待下一位贊助者...</div>
              : <div className="stage-idle">👆 點一下畫面以啟用音效</div>}
          </div>
        )}
        {effect && (() => {
          const nameLen = [...(effect.name || '')].length;
          const msgLen = [...(effect.message || '')].length;
          // 依字數決定 headline / message 級距
          const headSize = nameLen > 14 ? 'xs' : nameLen > 10 ? 'sm' : nameLen > 6 ? 'md' : 'lg';
          const msgSize  = msgLen > 60 ? 'xs' : msgLen > 30 ? 'sm' : msgLen > 14 ? 'md' : 'lg';
          const holdMs = TIER_FX[effect.effectTier || effect.tier]?.hold || DEFAULT_HOLD;
          return (
            <div
              key={effect.id}
              className={`effect-hold ${preHoldActive ? 'pre-hold' : ''}`}
              style={{ '--hold-ms': holdMs + 'ms' }}
            >
              <div className="effect-name">
                <div className={`headline head-${headSize}`}>
                  <span className="n">{effect.name}</span>
                  <span className="verb"> 送出了 </span>
                  <span className="price">${effect.price.toLocaleString()}</span>
                  <span className="verb"> 的 </span>
                  <span className="noun">{TIER_NOUN[effect.effectTier || effect.tier] || '小蟲'}</span>
                  <span className="bang">！</span>
                </div>
                {effect.message && <div className={`m msg-${msgSize}`}>{effect.message}</div>}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Canvas 粒子層 */}
      <canvas ref={canvasRef} className="particle-canvas" />

      <div className="goal-bar">
        <div className="goal-track">
          <div className="goal-fill" style={{ width: (goal > 0 ? goalPct : 0) + '%' }} />
          <div className="goal-label">
            {goal > 0
              ? <>抖內進度 · ${total.toLocaleString()} / ${goal.toLocaleString()} ({goalPct.toFixed(1)}%)</>
              : <>抖內累計 · ${total.toLocaleString()}（尚未設定目標）</>}
          </div>
        </div>
      </div>

      <div className="statusline">
        <span
          className={`conn-pill conn-${connState}`}
          title={connState === 'up' ? '後端連線正常' : connState === 'connecting' ? '重新連線中…' : '⚠️ 後端斷線'}
        >
          <span className="conn-dot" />
          {connState === 'up' ? 'LIVE' : connState === 'connecting' ? 'CONNECTING' : 'OFFLINE'}
        </span>
        <span>已收 <span className="total">{messages.length}</span> 抖內</span>
        <span>累計 <span className="total">${total.toLocaleString()}</span></span>
        <span>
          {queueSize > 0 && <span style={{ color: 'var(--warn)' }}>排隊 {queueSize} · </span>}
          {effect ? `▶ ${effect.name}` : 'STANDBY'}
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
            <span>📜 抖內紀錄 ({messages.length})</span>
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
