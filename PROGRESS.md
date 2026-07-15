# PROGRESS — Honor-Tip 開發進度

> 讓使用者回來時知道目前狀態，也讓 Claude 中斷後可以續接。
> 最後更新：2026-07-15 by Claude

---

## 🎨 目前 /screen 主題：Cyberpunk-Live（綠紫霓虹直播間）

**主色**：霓虹綠青 `#00ffb3` + 霓虹紫 `#c862ff` + LIVE 紅 `#ff3860`
**風格**：直播間熱鬧 + 賽博龐克霓虹光暈
**範圍**：僅套用在 `/screen`（透過 `.screen { --accent, --warn ... }` scoped override），Mobile / Admin / Pay 完全不受影響

### 若要 revert 到「GitHub Dark 綠橘終端機」原版

只需兩步：
1. **`client/src/styles.css`** — 刪除檔案尾端整段 `/* CYBERPUNK-LIVE THEME ... */` 到檔案結尾（約 90 行）
2. **`client/src/pages/Screen.jsx`** — 恢復以下四處：
   - `const TAGS` 陣列 → `['[HEAD]', '[main]', '[feat/tip]', '[hotfix]', '[release]']`
   - marquee 空白文字 → `[ waiting for first commit... ]`
   - `.stage-idle` 內文 → `$ tail -f tips.log ...`（純字串，移除 `<span className="live-dot">`）
   - `.statusline` 內 4 個 span → `Total tips` / `Amount raised: NT$ ...` / `▶ / idle`（移除 LIVE dot、`已收/累計/排隊` 中文、`STANDBY`）
   - history head → `# git log --oneline (N)`

改動範圍：**單一 CSS 尾段 + Screen.jsx 4~5 個字串**，其餘所有邏輯（粒子、confetti、佇列、goal、audio、pre-hold）都沒動。

---

## ✅ 已完成

### 檔案清單
```
d:/test/
├── PLAN.md                       # 原始規劃書（保留為歷史紀錄，內容已與實作偏離）
├── PROGRESS.md                   # 本檔
├── README.md                     # 啟動與部署說明
│
├── server/
│   ├── package.json              # express + cors + socket.io
│   └── index.js                  # 完整後端（見下方功能）
│
└── client/
    ├── package.json              # react + vite + socket.io-client + canvas-confetti + react-router
    ├── vite.config.js            # 已設 proxy /api /socket.io → :3001
    ├── vercel.json               # SPA rewrite
    ├── index.html
    └── src/
        ├── main.jsx              # Router 進入點
        ├── styles.css            # GitHub Dark 全域樣式
        ├── socket.js             # Socket.io client 單例
        ├── api.js                # VITE_SOCKET_URL 環境變數包裝
        ├── tiers.js              # 6 個公開 tier + 2 個 hidden tier
        └── pages/
            ├── Mobile.jsx        # 手機端表單（含 localStorage、custom 金額、hidden hint）
            ├── Pay.jsx           # 繳費說明頁（TWQR + 帳號）
            ├── Screen.jsx        # 大螢幕（跑馬燈 + confetti + 音效 + goal bar + 歷史）
            └── Admin.jsx         # 主控台（Reset / 手動注入 tip / 目標金額 / CSV 匯出）
```

### 功能覆蓋（實作已超出原始 PLAN.md 規劃）

**基本流程（PLAN 規劃內）**
- [x] 手機端表單：暱稱、Commit Message、tier 選擇
- [x] 繳費引導：新分頁 → `/pay` 顯示帳號 + TWQR 位置
- [x] 發射按鈕 gate：繳費分頁關閉後才出現（500ms 輪詢 `payWinRef.current.closed`）
       另有「已完成轉帳（手動繼續）」fallback 按鈕
- [x] 大螢幕：頂部跑馬燈、中央特效、底部 statusline
- [x] 特效：canvas-confetti 分等級（bugfix → mythic 強度遞增）
- [x] 音效：`/sfx/{tier}.mp3`（檔案需自備），首次點畫面解鎖 autoplay
- [x] 防刷：前端 5 秒 cooldown + 未開 `/pay` 前不顯示發射鈕 + 後端 IP 5 秒 rate-limit
- [x] 佇列播放：連發事件排隊播，不疊加
- [x] Admin Reset：token 驗證後廣播 `admin:reset`

**已擴充功能（PLAN 未規劃 / 列在「可選加強」）**
- [x] **Tier 系統擴充**：從 3 個變 6 個公開 tier
      `bugfix($200) / coffee($500) / merge($1000) / deploy($2000) / hotfix($3500) / lead($6000)`
- [x] **Custom 自訂金額**：可輸入任意 NT$，超過門檻自動解鎖：
      - `> $6000` → 🐉 Kernel Panic Legendary
      - `> $9999` → 🦄 Root Access Mythic (SUDO GOD MODE)
- [x] **Server 權威 effectTier**：由 server 依實付金額決定特效等級，client 無法偽造 hidden tier
- [x] **Goal Progress Bar**：admin 設定目標金額，大螢幕即時顯示累計 / 目標 %
- [x] **狀態持久化（記憶體）**：server 保留最近 500 筆 tips；Screen 重連 → `GET /api/state` 補歷史
- [x] **Admin 手動注入 tip**：`/api/admin/tip`（無 rate-limit，可代客上）
- [x] **CSV 匯出**：`/api/admin/tips.csv?token=xxx`（含 BOM 支援 Excel 中文）
- [x] **localStorage 記憶**：手機端記暱稱、Admin 頁面記 token
- [x] **Vercel SPA rewrite**：`client/vercel.json` 已設，refresh 深連結不 404
- [x] **API base 環境變數**：`VITE_SOCKET_URL` 支援前後端分開部署

---

## ⏳ 尚未完成 / 需要你處理的事

### 一定要做（否則無法上線）
1. **`npm install`** — 若尚未跑過，兩個目錄都要
   ```bash
   cd d:/test/server && npm install
   cd d:/test/client && npm install
   ```
2. **編輯 [client/src/pages/Pay.jsx](client/src/pages/Pay.jsx)** — 換掉假帳號
   目前寫死：`bank: 700 中華郵政 / account: 0000-0000-0000-0000 / name: 王小明`
3. **放 `client/public/twqr.png`** — TWQR / LINE Pay 收款碼截圖（目前 public 資料夾空的）
4. **放音效**（可選但強烈建議）— `client/public/sfx/` 資料夾也還沒建
   需要六個公開 tier + 兩個 hidden 各一支 mp3：
   `bugfix / coffee / merge / deploy / hotfix / lead / legendary / mythic`

### 建議做但不阻擋
- 部署到 Vercel + Render（README 有步驟）
- 生一張 QR Code 指向 `https://你的網址/m`
- 設定正式的 `ADMIN_TOKEN` 環境變數（預設是 `admin`，不改超危險）
- 活動前壓測：3 台手機同時發、狂點測 cooldown、大螢幕重整測重連
- 到 [lottiefiles.com](https://lottiefiles.com) 抓 Lottie JSON 升級中央特效（目前是 emoji + CSS keyframes）

### 已知限制
- **無資料庫持久化**：server 重啟後 tips 歸零（記憶體 Map，最多留 500 筆）
- Admin token 是明碼比對，現場活動夠用但不算嚴格驗證
- 大螢幕重整會重播歷史事件嗎？→ 不會，`/api/state` 只把 tips 塞回 messages 陣列，不會再觸發特效

---

## 🧪 驗證步驟

1. `cd d:/test/server && npm install && npm run dev`
2. 另開 terminal：`cd d:/test/client && npm install && npm run dev`
3. 瀏覽器打開三個分頁：
   - `http://localhost:5173/screen` — 先點一下畫面解鎖音效
   - `http://localhost:5173/m` — 手機端（可用 DevTools 切手機模式）
   - `http://localhost:5173/admin` — 主控台（預設 token 是 `admin`）
4. 在 `/m` 走完整流程 → 看 `/screen` 有沒有噴特效
5. 連發兩次 → 應該看到「429 Too Many Requests」
6. 試 custom 金額 `10000` → 應該顯示 🦄 mythic hint 並觸發 SUDO GOD MODE
7. 在 `/admin` 設 goal `50000` → `/screen` 顯示 progress bar
8. `/admin` 按 Reset → `/screen` 清空

---

## 🔁 若要繼續加功能

主線 + 大量彩蛋都做完了，可以進部署階段。若還想加：
1. **真 Lottie 動畫**：替換 `Screen.jsx` 中央的 emoji + CSS keyframes
2. **大螢幕右下角常駐 QR Code**（`Screen.jsx`）
3. **音效隨機 pitch**（`playbackRate`）避免膩
4. **手機端震動反饋** `navigator.vibrate(50)`
5. **主題 URL 參數** `?theme=xmas` 換配色
6. **資料庫持久化**（若要跨活動保留紀錄，接個 SQLite / Supabase）
