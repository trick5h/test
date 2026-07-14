# Honor-Tip 誠實制打賞系統

0 抽成、0 金流手續費，掃 QR → 手動轉帳 → 現場大螢幕特效噴發。

## 目錄

```
d:/test/
├── server/          Node.js + Express + Socket.io
├── client/          React + Vite + Socket.io-client + canvas-confetti
├── PLAN.md          規劃書（架構、選型評估、文案）
├── PROGRESS.md      進度紀錄（給 Claude 續接用）
└── README.md        本檔
```

## 快速啟動（本機）

開兩個終端機：

```bash
# 終端 A — 後端
cd d:/test/server
npm install
npm run dev          # http://localhost:3001
```

```bash
# 終端 B — 前端
cd d:/test/client
npm install
npm run dev          # http://localhost:5173
```

Vite 已設定 proxy，`/api` 與 `/socket.io` 會自動轉到 :3001。

## 頁面路由

| 路徑 | 用途 |
|---|---|
| `http://localhost:5173/m` | 手機端（QR Code 指向這裡） |
| `http://localhost:5173/pay?tier=deploy` | 繳費說明頁（Mobile 會自動打開；支援 `?tier=custom&price=N`） |
| `http://localhost:5173/screen` | 現場大螢幕投影 |
| `http://localhost:5173/admin` | 主控台（一鍵 Reset） |

## 現場流程

1. 大螢幕開 `/screen`，**先點一下畫面**解鎖音效（瀏覽器 autoplay 限制）
2. 產生 QR Code 指向 `https://<你的網址>/m`
3. 觀眾掃 QR → 填名字/訊息 → 選 tier → 按 `git push --pay` 開繳費分頁
4. 繳費後關閉分頁 → 原頁面出現巨大發射鈕 → 按下 → 大螢幕特效噴發

## 需要替換的資源

放進 `client/public/` 底下：

- `twqr.png` — 你的 TWQR / LINE Pay 收款碼（沒有會顯示 placeholder）
- `sfx/bugfix.mp3` / `coffee.mp3` / `merge.mp3` / `deploy.mp3` / `hotfix.mp3` / `lead.mp3`
- `sfx/legendary.mp3` / `mythic.mp3` — 隱藏等級用（Custom 金額超過門檻觸發）

音效可以到 [freesound.org](https://freesound.org) 免費下載。

還需要編輯 [client/src/pages/Pay.jsx](client/src/pages/Pay.jsx) 內的轉帳帳號資訊。

## 部署

### 前端 → Vercel
```bash
cd client
npm run build
npx vercel --prod
```
在 Vercel 設 env `VITE_SOCKET_URL=https://你的後端.onrender.com`

### 後端 → Render / Railway
- New Web Service → 指向 `server/` 目錄
- Build: `npm install`
- Start: `npm start`
- 免費層 15 分鐘會 sleep，活動前先打開 `/screen` 熱機

## Admin Token

預設是 `admin`（在 [server/index.js](server/index.js) 內），正式部署務必設環境變數 `ADMIN_TOKEN=<自訂>`。
