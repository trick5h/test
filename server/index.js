import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';
import { PUBLIC_TIERS, HIDDEN_TIERS, resolveEffectTier, tierByKey } from '../tiers.config.js';

const PORT = process.env.PORT || 3001;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'admin';

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// PUBLIC_TIERS 是陣列；轉成 key→tier 的 map 方便查找
const TIERS = Object.fromEntries(PUBLIC_TIERS.map(t => [t.key, t]));

const state = {
  tips: [],       // { id, name, message, tier, tierLabel, price, ts, source }
  goal: 0,        // 目標金額；0 = 未設定
};

const lastHit = new Map();
const RATE_MS = 5000;

const isAdmin = (req) => (req.headers['x-admin-token'] || req.body?.token) === ADMIN_TOKEN;

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// 公開狀態（Screen 重連時拉歷史用；不含敏感資訊）
app.get('/api/state', (_req, res) => {
  res.json({ tips: state.tips, goal: state.goal });
});

// 主 tip endpoint（觀眾用，有 rate limit）
app.post('/api/tip', (req, res) => {
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim()
          || req.socket.remoteAddress
          || 'unknown';
  const now = Date.now();
  const prev = lastHit.get(ip) || 0;
  if (now - prev < RATE_MS) return res.status(429).json({ error: 'slow down' });
  lastHit.set(ip, now);

  const { name, message, tier, customPrice } = req.body || {};
  if (!name) return res.status(400).json({ error: 'bad request' });

  let payload;
  if (tier === 'custom') {
    const p = Math.floor(Number(customPrice));
    if (!Number.isFinite(p) || p <= 0) return res.status(400).json({ error: 'bad price' });
    payload = buildTip({ name, message, price: p, source: 'user' });
  } else {
    if (!TIERS[tier]) return res.status(400).json({ error: 'bad tier' });
    payload = buildTip({ name, message, tier, source: 'user' });
  }
  pushTip(payload);
  res.json({ ok: true });
});

// Admin 手動加 tip（無 rate limit；支援 custom price）
app.post('/api/admin/tip', (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'nope' });
  const { name, message, tier, customPrice } = req.body || {};
  if (!name) return res.status(400).json({ error: 'bad request' });
  let payload;
  if (tier === 'custom') {
    const p = Math.floor(Number(customPrice));
    if (!Number.isFinite(p) || p <= 0) return res.status(400).json({ error: 'bad price' });
    payload = buildTip({ name, message, price: p, source: 'admin' });
  } else {
    if (!TIERS[tier]) return res.status(400).json({ error: 'bad tier' });
    payload = buildTip({ name, message, tier, source: 'admin' });
  }
  pushTip(payload);
  res.json({ ok: true, tip: payload });
});

// Admin: 取得所有 tips + 目標
app.get('/api/admin/state', (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'nope' });
  res.json({ tips: state.tips, goal: state.goal });
});

// Admin: 設定目標金額
app.post('/api/admin/goal', (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'nope' });
  const goal = Math.max(0, parseInt(req.body?.goal, 10) || 0);
  state.goal = goal;
  io.emit('admin:goal', { goal });
  res.json({ ok: true, goal });
});

// Admin: CSV 匯出
app.get('/api/admin/tips.csv', (req, res) => {
  // 允許 querystring 帶 token 方便瀏覽器下載
  const token = req.headers['x-admin-token'] || req.query?.token;
  if (token !== ADMIN_TOKEN) return res.status(403).send('nope');
  const rows = [['id', 'ts', 'iso', 'name', 'message', 'tier', 'price', 'source']];
  for (const t of state.tips) {
    rows.push([
      t.id, t.ts, new Date(t.ts).toISOString(),
      t.name, (t.message || '').replace(/[\r\n]+/g, ' '),
      t.tier, t.price, t.source || 'user',
    ]);
  }
  const csv = rows.map(r => r.map(cell => {
    const s = String(cell);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="honor-tips-${Date.now()}.csv"`);
  res.send('﻿' + csv);
});

// Reset
app.post('/api/reset', (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'nope' });
  state.tips = [];
  io.emit('admin:reset');
  res.json({ ok: true });
});

function buildTip({ name, message, tier, price, source }) {
  const now = Date.now();
  const isCustom = tier === undefined || tier === 'custom';
  const finalPrice = isCustom ? price : TIERS[tier].price;
  const effectTier = resolveEffectTier(finalPrice);
  const meta = tierByKey(effectTier);
  const isHidden = effectTier === 'legendary' || effectTier === 'mythic';
  return {
    id: now + '_' + Math.random().toString(36).slice(2, 6),
    name: String(name).slice(0, 20),
    message: String(message || '').slice(0, 100),
    tier: isCustom ? 'custom' : tier,
    effectTier,
    emoji: meta.emoji,
    tierLabel: isCustom
      ? (isHidden ? meta.label : `${meta.emoji} Custom (${meta.label.split(' ').slice(1).join(' ')})`)
      : TIERS[tier].label,
    price: finalPrice,
    ts: now,
    source: source || 'user',
  };
}

function pushTip(t) {
  state.tips.push(t);
  if (state.tips.length > 500) state.tips.shift();
  io.emit('tip:broadcast', t);
}

io.on('connection', (socket) => {
  // 新連線推送目前 goal（給 Screen 用）
  socket.emit('admin:goal', { goal: state.goal });
});

server.listen(PORT, () => {
  console.log(`Honor-Tip server listening on :${PORT}`);
  console.log(`Admin token: ${ADMIN_TOKEN}`);
});
