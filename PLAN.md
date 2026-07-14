# 誠實制打賞系統 — 實作規劃書

> 專案代號：**HonorTip** (誠實制 · 0 抽成 · 0 金流手續費)
> 撰寫日期：2026-07-13

---

## 一、需求摘要與技術評估

### 你的原始構想
- **前端**：React + Vite + CSS
- **後端**：Node.js (Express) + Socket.io
- **場景**：現場 ~50 人，手機掃 QR → 選金額 → 自行轉帳 → 按鈕觸發大螢幕特效
- **免費、幾秒鐘部署**

### 技術選型評估與建議

| 需求 | 你的選擇 | 評估 | 建議 |
|---|---|---|---|
| 前端框架 | React + Vite | ✅ 合適。但對此專案體量偏重 | **維持 React + Vite** 即可。單頁 App，複雜度不高。若想更極簡可用 vanilla JS，但 React 生態的動畫元件更多 |
| 後端 | Node.js + Express + Socket.io | ✅ **這是最佳解**。無可替代 | 保留 |
| 部署平台 | 免費、幾秒完成 | — | **前端 → Vercel / Netlify**（Git push 自動部署）；**後端 → Render / Railway / Fly.io**（免費層可跑 Socket.io，WebSocket 支援完整） |
| 特效庫 | 輕量、免費 | — | **canvas-confetti**（碎紙/彩帶，2KB，一行 API）+ **lottie-react**（Lottie JSON 動畫，可放火箭、跑車）|
| 音效 | 現場音控播放 | — | 直接用 HTML5 `<audio>` + 使用者手動點擊解鎖（避免瀏覽器 autoplay 限制）|

### 語言/框架是否需要改？
**不需要**。你的選型已是此需求的最佳解。理由：
- Socket.io 的 Node.js 實作最成熟，其他語言 (Go/Python) 生態較弱
- React 有現成的 Lottie / confetti 元件，快速接上
- Vercel + Render 兩邊都有免費層，Git push 部署 < 60 秒

### ⚠️ 唯一要注意的坑
**Render / Railway 的免費層 Socket.io 會 idle sleep**（15 分鐘沒流量就休眠，第一次連線要等 30 秒喚醒）。
→ 活動前 5 分鐘手動打開大螢幕頁面「熱機」即可。或用 UptimeRobot 免費 ping 保活。

---

## 二、系統架構圖

```
┌─────────────────┐         ┌──────────────────┐         ┌─────────────────┐
│  手機端 (Mobile)│         │  Node.js Server  │         │ 大螢幕 (Screen) │
│  /m             │         │  (Express +      │         │ /screen         │
│                 │──POST──▶│   Socket.io)     │──emit──▶│                 │
│  掃 QR 進入     │         │                  │         │ 接收廣播 → 特效 │
│  填表 → 轉帳    │◀─emit──│  廣播 tip 事件   │         │ + 彈幕 + 音效   │
│  按「我已轉帳」 │         │                  │         │                 │
└─────────────────┘         └──────────────────┘         └─────────────────┘
```

**路由設計**
| 路徑 | 用途 |
|---|---|
| `/m` | 手機端表單（QR Code 指向這裡） |
| `/pay` | 繳費說明頁（TWQR + 帳號） |
| `/screen` | 大螢幕投影頁 |
| `/admin` | 主控台（清除特效、Reset）— 隱藏路徑加簡易密碼 |

---

## 三、專案目錄結構

```
honor-tip/
├── client/                       # React + Vite 前端
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Mobile.jsx        # 畫面一：手機端
│   │   │   ├── Pay.jsx           # 繳費說明頁
│   │   │   ├── Screen.jsx        # 畫面二：大螢幕
│   │   │   └── Admin.jsx         # 主控台
│   │   ├── components/
│   │   │   ├── TierButton.jsx
│   │   │   ├── Marquee.jsx       # 跑馬燈/彈幕
│   │   │   └── Effect.jsx        # 火箭/彩帶特效
│   │   ├── assets/
│   │   │   ├── rocket.json       # Lottie 檔
│   │   │   ├── rocket-launch.mp3
│   │   │   └── twqr.png
│   │   ├── socket.js             # Socket.io client 單例
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
├── server/                       # Node.js 後端
│   ├── index.js                  # Express + Socket.io
│   └── package.json
│
├── README.md
└── PLAN.md                       # ← 本檔案
```

---

## 四、資料結構

**Tier 定義**（前後端共用常數）
```js
export const TIERS = {
  bugfix:  { label: '🪲 Bug Fix Pack',          price: 200,  effect: 'confetti' },
  merge:   { label: '🔀 Merge Request Approved', price: 600,  effect: 'lottie-merge' },
  deploy:  { label: '🚀 Production Deployment', price: 1200, effect: 'lottie-rocket' },
};
```

**Socket 事件**
| 事件 | 方向 | Payload |
|---|---|---|
| `tip:fire` | Client → Server | `{ name, message, tier, ts }` |
| `tip:broadcast` | Server → Screen | 同上 + `id` |
| `admin:reset` | Client → Server → Screen | `{}` |

---

## 五、關鍵程式片段

### 5.1 後端 `server/index.js`

```js
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';

const app = express();
app.use(express.json());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const recent = new Map(); // 簡單 rate limit: ip → last ts

app.post('/api/tip', (req, res) => {
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  const now = Date.now();
  if (recent.get(ip) && now - recent.get(ip) < 5000) {
    return res.status(429).json({ error: 'slow down' });
  }
  recent.set(ip, now);

  const { name, message, tier } = req.body;
  // 極簡驗證
  if (!name || !tier) return res.status(400).json({ error: 'bad' });

  const payload = {
    id: now,
    name: String(name).slice(0, 20),
    message: String(message || '').slice(0, 60),
    tier,
    ts: now,
  };
  io.emit('tip:broadcast', payload);
  res.json({ ok: true });
});

app.post('/api/reset', (req, res) => {
  // TODO: 檢查 admin token
  io.emit('admin:reset');
  res.json({ ok: true });
});

server.listen(process.env.PORT || 3001);
```

### 5.2 手機端核心邏輯 `Mobile.jsx`

```jsx
function Mobile() {
  const [step, setStep] = useState('form');   // form → paying → confirm
  const [form, setForm] = useState({ name: '', message: '', tier: 'bugfix' });
  const [cooldown, setCooldown] = useState(0);

  const openPay = () => {
    window.open('/pay', '_blank');
    setStep('paying'); // ← 關鍵：切到 paying 才會顯示發射鈕
  };

  const fire = async () => {
    if (cooldown > 0) return;
    await fetch('/api/tip', { method: 'POST', body: JSON.stringify(form), headers: {'Content-Type': 'application/json'} });
    setCooldown(5);
    const t = setInterval(() => setCooldown(c => c <= 1 ? (clearInterval(t), 0) : c-1), 1000);
  };
  // ...
}
```

### 5.3 大螢幕 `Screen.jsx`

```jsx
import confetti from 'canvas-confetti';
import Lottie from 'lottie-react';
import rocketJson from '../assets/rocket.json';

function Screen() {
  const [messages, setMessages] = useState([]);      // 彈幕
  const [effect, setEffect] = useState(null);

  useEffect(() => {
    socket.on('tip:broadcast', (tip) => {
      setMessages(prev => [...prev.slice(-20), tip]);
      setEffect(tip.tier);
      // 音效
      new Audio(`/sfx/${tip.tier}.mp3`).play().catch(()=>{});
      // 特效
      if (tip.tier === 'bugfix') confetti({ particleCount: 200, spread: 90 });
      // 3 秒後清除
      setTimeout(() => setEffect(null), 3500);
    });
    socket.on('admin:reset', () => { setEffect(null); setMessages([]); });
  }, []);
  // ...
}
```

---

## 六、畫面設計（GitHub Dark 風）

### 手機端配色
```
背景          #0d1117
卡片          #161b22
邊框          #30363d
主色 (綠)     #238636   ← 主 CTA
警示 (橘)     #d29922
文字          #c9d1d9
弱化文字      #8b949e
Mono 字型     "JetBrains Mono", "Fira Code", monospace
```

### 手機端排版（ASCII 示意）
```
╔══════════════════════════════╗
║  $ ./honor-tip.sh --live     ║   ← 終端機標題
╠══════════════════════════════╣
║  > developer.name            ║
║  [ Tech_Lead_Allen        ]  ║
║                              ║
║  > commit -m                 ║
║  [ 恭喜主管升職            ]  ║
║                              ║
║  > select tier:              ║
║  ┌────────────────────────┐  ║
║  │ 🪲 Bug Fix Pack   $200 │  ║
║  ├────────────────────────┤  ║
║  │ 🔀 Merge Approved $600 │  ║
║  ├────────────────────────┤  ║
║  │ 🚀 Prod Deploy   $1200 │  ║  ← 選中的 tier 綠框發光
║  └────────────────────────┘  ║
║                              ║
║  [   git push --pay 👉   ]   ║  ← 開啟 /pay 分頁
╚══════════════════════════════╝
```

轉帳後回來，才會出現：
```
╔══════════════════════════════╗
║   ✔ payment confirmed?       ║
║                              ║
║  ╔════════════════════════╗  ║
║  ║  🚀  DEPLOY TO PROD    ║  ║  ← 巨大綠色發射鈕
║  ║      (我已轉帳)         ║  ║
║  ╚════════════════════════╝  ║
║                              ║
║  cooldown: 5s...             ║  ← 按下後 disable
╚══════════════════════════════╝
```

### 幽默扣題文字 (Tech Gags) 彙整
| 場景 | 文案 |
|---|---|
| 頁面標題 | `$ ./honor-tip.sh --live` |
| 名稱欄 label | `> developer.name` |
| 訊息欄 label | `> commit -m` |
| Tier 選項標題 | `> select tier:` |
| 開啟繳費頁 | `git push --pay 👉` |
| 繳費說明頁標題 | `⚠️ dependency not resolved` |
| 繳費說明頁副標 | `本專案架構不支援 Apple / Google Pay。請手動 install：` |
| 帳號區塊 | `$ cat account.txt` |
| 關閉繳費頁提示 | `# 完成後請 Ctrl+W 關閉此分頁` |
| 發射按鈕 (bugfix) | `🪲 SQUASH THE BUG` |
| 發射按鈕 (merge) | `🔀 MERGE TO MAIN` |
| 發射按鈕 (deploy) | `🚀 DEPLOY TO PROD` |
| Cooldown 提示 | `# CI/CD pipeline running... {n}s` |
| 送出成功 | `✔ build succeeded` |
| 送出失敗/太快 | `✗ 429 Too Many Requests — 慢點抖` |
| 大螢幕彈幕前綴 | `[HEAD]` `[main]` `[feat/tip]` 隨機 |
| Admin Reset 按鈕 | `git reset --hard HEAD` |

### 大螢幕排版
```
┌───────────────────────────────────────────────────────────────┐
│ ▶ Allen: 恭喜主管升職  |  ▶ Mia: LGTM  |  ▶ Tom: ship it! ... │ ← 頂部跑馬燈
├───────────────────────────────────────────────────────────────┤
│                                                                │
│                                                                │
│                       🚀                                       │
│                      /|\                                       │
│                       |    (Lottie 火箭)                       │
│                      /_\                                       │
│                       ▼                                        │
│                     [彩帶 confetti]                            │
│                                                                │
│                                                                │
├───────────────────────────────────────────────────────────────┤
│  Total: 12 tips  |  Latest: Allen — 🚀 Production Deployment  │ ← 底部 statusline
└───────────────────────────────────────────────────────────────┘
```

---

## 七、防呆與 Checklist

### 7.1 防刷機制（多層）
1. **前端**：按下發射鈕後 `disabled` 5 秒，並顯示倒數
2. **前端 UX**：使用者未開過 `/pay` 分頁前，發射鈕根本不存在
3. **後端**：同 IP 5 秒內只接受 1 次請求（見 `server/index.js`）
4. **大螢幕**：特效播放中 (3.5 秒) 內來的事件排隊播，不同時觸發（防止卡頓）

### 7.2 一鍵清除
- 手機端底部有隱藏連結 → `/admin?token=xxx`
- 主控台一個大紅按鈕 `git reset --hard HEAD` → 呼叫 `/api/reset` → 廣播清空

### 7.3 壓測計畫
- [ ] 3 台手機同時提交 → 大螢幕依序播放，無漏事件
- [ ] 一台手機狂點 10 次 → 只有 1 次成功（cooldown + 後端 rate limit）
- [ ] 大螢幕連續收 20 個事件 → 記憶體無洩漏（跑 5 分鐘看 DevTools）
- [ ] 手機切換 4G / WiFi → Socket.io 自動重連
- [ ] 大螢幕整頁 F5 重整 → 重連後續事件正常播放

### 7.4 現場備援
- [ ] 活動前 10 分鐘打開 `/screen` 熱機（避免 Render 冷啟動）
- [ ] 大螢幕先手動點擊一次頁面 → 解鎖 `<audio>` autoplay
- [ ] 準備一個手機開熱點，作為主 WiFi 故障時的備援
- [ ] TWQR 圖片印成 A4 貼在旁邊當備援
- [ ] 記下 `/admin` 網址與 token

---

## 八、實作步驟（估時）

| 階段 | 工作 | 估時 |
|---|---|---|
| 1 | `npm create vite` + Express 專案初始化 + Socket.io 打通 | 30 分 |
| 2 | 手機端表單 + Tier 選擇 UI | 1 小時 |
| 3 | `/pay` 頁 + 分頁邏輯 + 發射鈕 gate | 30 分 |
| 4 | `/screen` 頁：彈幕 + Lottie + confetti + 音效 | 1.5 小時 |
| 5 | `/admin` 頁 + Reset 廣播 | 20 分 |
| 6 | 部署 Vercel (前端) + Render (後端) + 環境變數 | 30 分 |
| 7 | 找 3 支 Lottie JSON + 3 個音效 (freesound.org) | 30 分 |
| 8 | 壓測 + 微調文案 | 1 小時 |
| **合計** | | **~6 小時** |

---

## 九、部署 One-liner

```bash
# 前端
cd client && npm run build && vercel --prod

# 後端 (Render 走 Git 自動部署，push 即可)
git push origin main
```

環境變數：
- 前端 `VITE_SOCKET_URL=https://<your-render-app>.onrender.com`
- 後端 無需設定 (Render 自動注入 `PORT`)

---

## 十、可選加強（有空再做）

- [ ] `localStorage` 記住暱稱，下次自動填入
- [ ] 大螢幕右下角 QR Code 常駐（新來的人可即時掃）
- [ ] 累計金額 Progress Bar：`$8,400 / $10,000 goal`
- [ ] 音效隨機 pitch (`playbackRate`) 避免膩
- [ ] 手機端震動反饋 `navigator.vibrate(50)`
- [ ] Screen 頁面 URL 參數 `?theme=xmas` 換配色與特效

---

**結論**：你的選型（React + Vite + Node + Socket.io）就是這題最佳解，不用換語言。真正省時間的地方在於**善用免費 SaaS（Vercel + Render）+ 兩個現成套件（confetti + lottie-react）**，其餘都是接線工作。半天可完工。
