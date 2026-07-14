# PROGRESS — Honor-Tip 開發進度

> 讓使用者回來時知道目前狀態，也讓 Claude 中斷後可以續接。
> 最後更新：2026-07-13 by Claude

---

## ✅ 已完成（第一版最小可運作）

### 檔案清單
```
d:/test/
├── PLAN.md                       # 規劃書
├── PROGRESS.md                   # 本檔
├── README.md                     # 啟動與部署說明
│
├── server/
│   ├── package.json              # express + socket.io + cors
│   └── index.js                  # 完整後端：/api/tip, /api/reset, IP rate-limit
│
└── client/
    ├── package.json              # react + vite + socket.io-client + canvas-confetti + react-router
    ├── vite.config.js            # 已設 proxy /api /socket.io → :3001
    ├── index.html
    ├── .gitignore
    ├── public/.gitkeep           # 之後放 twqr.png 與 sfx/*.mp3
    └── src/
        ├── main.jsx              # React 進入點 + Router
        ├── styles.css            # GitHub Dark 全域樣式
        ├── socket.js             # Socket.io client 單例
        ├── tiers.js              # 3 個 tier 定義（共用常數）
        └── pages/
            ├── Mobile.jsx        # 手機端表單（含 localStorage 記憶 name）
            ├── Pay.jsx           # 繳費說明頁（TWQR + 帳號）
            ├── Screen.jsx        # 大螢幕（跑馬燈 + confetti + 音效佇列）
            └── Admin.jsx         # /admin Reset 廣播
```

### 功能覆蓋（對照原始需求）
- [x] 手機端表單：暱稱、Commit Message、3 個 tier（Bug Fix / Merge / Deploy）
- [x] 繳費引導：按下後開新分頁到 `/pay`，顯示帳號 + TWQR 圖片位置（圖片還沒放）
- [x] 發射按鈕 gate：**繳費分頁關閉後**才會出現（用 `payWinRef.current.closed` 輪詢）
       另外也有「已完成轉帳（手動繼續）」按鈕作 fallback，避免使用者不關分頁
- [x] 大螢幕：頂部彈幕跑馬燈、中央大特效（emoji + Lottie 用簡化版純 emoji 動畫代替）、底部 statusline
- [x] 特效：canvas-confetti 三種強度（Bug Fix 小碎紙、Merge 兩側彩帶、Deploy 連射 2.5 秒）
- [x] 音效：`/sfx/{tier}.mp3`（檔案需自備），首次進入需點畫面解鎖 autoplay
- [x] 防刷：
  - 前端 fire 按鈕按下後 disable 5 秒 + 倒數顯示
  - 前端 gate：未開過 `/pay` 分頁前，發射鈕不存在
  - 後端 IP rate-limit：5 秒內同 IP 只受理 1 次（429）
- [x] 佇列播放：後端如果連發多個事件，大螢幕會排隊播放（3.5 秒/個），不會疊加卡頓
- [x] 一鍵清除：`/admin` 頁 → token 驗證 → 廣播 `admin:reset` → 大螢幕清空
- [x] 幽默文案：全部按 PLAN.md 的 Tech Gags 表寫入

### 技術決策差異（與 PLAN.md 不同的地方）
- **沒用 Lottie**：為了讓「零依賴、零素材就能跑起來」，中央特效改用大 emoji + CSS keyframes 動畫（`.effect-big`）。你之後想要 Lottie 只要 `npm i lottie-react` 再改 `Screen.jsx` 兩行就好。
- **繳費分頁偵測用輪詢**：`window.opener` cross-tab 通訊在某些手機瀏覽器行為不一致，改用 500ms 輪詢 `payWinRef.current.closed`。這是最穩的做法。

---

## ⏳ 尚未完成 / 需要你決定的事

### 一定要做（否則無法上線）
1. **`npm install`** — 兩個目錄都要跑，我沒替你跑。
   ```bash
   cd d:/test/server && npm install
   cd d:/test/client && npm install
   ```
2. **編輯 [client/src/pages/Pay.jsx](client/src/pages/Pay.jsx)** — 把假的帳號 `0000-0000-0000-0000` 換成你真實的收款帳號。
3. **放 `client/public/twqr.png`** — 你的 TWQR / LINE Pay 收款碼截圖。
4. **放音效**（可選但強烈建議）：
   - `client/public/sfx/bugfix.mp3`
   - `client/public/sfx/merge.mp3`
   - `client/public/sfx/deploy.mp3`

### 建議做但不阻擋
- 部署到 Vercel + Render（README 有步驟）
- 生一張 QR Code 指向 `https://你的網址/m`
- 活動前壓測：3 台手機同時發、狂點測 cooldown、大螢幕重整測重連
- 到 [lottiefiles.com](https://lottiefiles.com) 抓火箭 / 彩帶 JSON 提升質感（可選）

### 已知限制
- 沒有持久化：伺服器重啟後所有累計金額歸零（原需求就是現場活動，不需要）
- Admin token 目前寫死在 server env 或預設值，不是超嚴謹的驗證（現場活動夠用）
- 大螢幕頁若在活動中意外重整，會失去先前累計金額（後端沒存），但新 tip 仍會正常顯示

---

## 🧪 我建議你回來後的驗證步驟

1. `cd d:/test/server && npm install && npm run dev`
2. 另開 terminal：`cd d:/test/client && npm install && npm run dev`
3. 瀏覽器打開三個分頁：
   - `http://localhost:5173/screen` — 先點一下畫面解鎖音效
   - `http://localhost:5173/m` — 手機端（可用 DevTools 切手機模式）
   - `http://localhost:5173/admin` — 主控台
4. 在 `/m` 走一次完整流程 → 看 `/screen` 有沒有噴特效
5. 連發兩次 → 應該看到「429 Too Many Requests」
6. 在 `/admin` 輸入預設 token `reset-me-please` → 按 Reset → `/screen` 清空

---

## 🔁 若 Claude 中斷後要續接

**主線流程都寫完了，可以直接進入「調校 / 部署 / 加彩蛋」階段。**

若想繼續加功能，優先順序建議：
1. 換上真實 Lottie 動畫（`Screen.jsx` 的 `.effect-big` 區塊）
2. 累計金額 Progress Bar 到目標值（`Screen.jsx` statusline）
3. 大螢幕右下角常駐 QR Code（`Screen.jsx`）
4. Dockerfile + docker-compose（若需 self-host）

檔案結構已在上方列出，續接前先 `ls d:/test` 對照即可。
