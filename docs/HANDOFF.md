# ray-mirror 接手紀錄

## 目標與使用情境
- 顯示名稱：**極簡光束 / Ray Mirror**（獨立靜態 Web App，分支 `main`，目前版本 `v002 · Beta`）。
- 核心定位：如桌上建築模型般安靜的極簡光學益智。在低彩度格點中單指輕點旋轉 45° 斜鏡（`/` 或 `\`），引導暖光／青光避開石柱、經玻璃菱鏡分束並點亮所有同色接收器。
- 支援模式：**每日 3 關**（I: 5×5 暖光入門、II: 6×6 分束雙目標、III: 7×7 雙色＋分束）、**無盡模式**（漸進難度）、單步提示（Hint）、復原（Undo）、重來（Reset）、種子深連結分享（R053 主頁放置）。
- 適用裝置：全裝置（行動裝置單手直握優先，桌機完整滑鼠／鍵盤與寬視窗支援）。全程靜音、免登入、零外部 CDN、支援離線 PWA 與固定單檔 `offline.html`。

## 施工前查核與適用條件
- 查核日期：2026-12-25。依 `webapp-kit` 共用規範（`AGENTS.md`、`docs/TASTE.md`、`design.md`、`publishing.md`）建立。
- 授權來源：使用者於排程 #8/12 明確授權自主完成實作、自動化驗收、本機 Git 提交、GitHub 建倉推送啟用 Pages（`v001 · Beta`）、投遞公開目錄佇列與收尾歸檔。
- 裝置與硬體：不需麥克風／鏡頭／定位／音效；觸控區 ≥ 44×44px（手機 `390×844` 實測合格）；保留 `--top-gap` 安全區額外留白。
- 分享分類（R053）：屬可分享關卡／成果挑戰型益智遊戲，分享鍵置於主頁底部操作列。
- 歷史版本（R009）：首版 `v001`，`history/index.json` 為 `[]`。

## 檔案分工、資料保存、版本與快取機制
- `engine.js`：純光學矩陣模擬（反射、±90° 分束、迴圈終止保護）、`mulberry32` 種子亂數、建構式有解保證關卡產生器（含 3 組手工保底藍圖）、提示挑選器與 `#` 分享參數編解碼。
- `app.js`：介面狀態管理、SVG 光束與底盤分層繪製、HTML `<button>` 可及性鏡片層（順滑 90° 旋轉）、`localStorage`（`ray-mirror.state`，帶 `schemaVersion: 1` 與損毀 JSON 自癒）、全域錯誤逃生列。
- `locales.js`：完整 18 語系翻譯（繁簡中文與多語齊備）。
- `tools/directory-names.json`：18 語系公開目錄名稱已填妥並通過驗證。
- `version.js`：`const RELEASE = 'v002';`；頁首以純文字顯示 `v002 · Beta by TaiOne`（R042）。
- `sw.js`：雙快取隔離（瀏覽器自動更新／主畫面安裝版手動更新）。
- `site.js`：GoatCounter 僅限正式站 `https://peterkuo.github.io/ray-mirror/`，排除參數與離線。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生 `offline.html`（內嵌 `version.js`、`locales.js`、`engine.js`、`app.js`、`style.css` 與完整 MIT 授權）。
- `tools/icons.mjs` 以純 Node.js PNG 編碼器繪製自訂建築光桌＋45° 斜鏡＋暖光圖示（180／192／512 px）。
- `offline.html` 僅放行 `#feedback` 與 R042 `#moreApps` 兩個原生外部連結。

## 本機預覽、測試、建置及發布指令
```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/smoke.mjs
node tools/preview.mjs
```
（發布於 `webapp-kit` 執行：`node tools/publish-app.mjs ray-mirror --publish --queue`）

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/ray-mirror`（公開，分支 `main` 根目錄部署 Pages，已設英文 About 與 Website）
- 正式網址：`https://peterkuo.github.io/ray-mirror/`
- 發布提交：`5ff68674fc1042e263073052e9e5b046182e260a`（`v001 · Beta`，`LOCAL == REMOTE`）
- GitHub Pages 狀態：`status: built`、`error: null`、`https_enforced: true`（`updated_at: 2026-12-25T09:16:08Z`）
- 公開目錄佇列：已透過 `publish-app.mjs ray-mirror --publish --queue` 入列（`directory_queue` `id: 16`、`status: pending`，待 `webApps` 專屬窗口批次 `flush`）
- Local 測試清單：已登記至 `webapp-kit/webApps.html` 並執行 `--refresh`

## 如何查核線上版本與本機待發布內容
- `git rev-parse HEAD` 與 `git ls-remote origin refs/heads/main` 比對一致；本輪僅補記交接文件，未更動交付程式，維持 `v001 · Beta`。
- 注意：本次執行環境透過 Node `fetch` 與 `curl -4` 連線 `peterkuo.github.io:443` 逾時（`api.github.com` 正常），故「Pages API 已 `built`」與「正式站 HTTP 實際開啟」分開記錄，待手機或外網環境點開核對。

## 已測項目與結果、實機待測項目
- **v002 修繕摘要（2026-12-26，依 `docs/REVIEW.md` 批次校準）**：
  - 修復分享 `#hash` 生命週期與隔離預覽：解析 `#m=...`（含 `hashchange`）後進入獨立 `sharedSession` 預覽態，立即以 `history.replaceState` 清除網址 `#hash` 防重整回溯，遊玩不覆寫本機 `localStorage` 存檔，並提供頂部來源橫條與「返回進度」按鈕。
  - 桌機剪貼簿分享補齊戰績文案（`${summary}\n${url}`，達 Par 顯示 `★`），與手機 `navigator.share` 齊平。
  - 解除 `Moves 00/03` 步數上限錯覺：拆分為獨立 `Par / 目標` 指標並補入說明；過關後鎖定鏡片防誤觸破功；`.status-strip` 補 `flex-wrap: wrap` 防手機窄屏擠壓；Daily `Next` 優先跳往未解關卡；補齊方向鍵移動焦點。
  - 色覺友善與 Header 輕量化（R100）：青光（teal）發射器／接收器改為圓角方形幾何（暖光維持圓形）；`#language` 收納至「？」對話框頂端。
  - R098 / R099：`#toast` 升級為 Top Layer `popover="manual"`，重設盤面時顯示 4.2 秒可點擊「復原」Undo Toast。
  - 18 語系補齊 5 個新鍵值，重建 `offline.html`。
- `node --test tools/verify.mjs`：22/22 通過（含 18 語系完整度、`offline.html` 白名單、SW 雙快取隔離、GoatCounter 隱私隔離、光學反射／分束／迴圈保護、每日 15 天×3 關與無盡 Lv 1–30 全有解驗證、分享 hash 往返）。
- `webapp-kit/tools/stability-lint.mjs ray-mirror`：0 error(s), 0 warn(s)。
- `webapp-kit/tools/stability-smoke.mjs ray-mirror`：5/5 gates 通過。
- `node tools/smoke.mjs`（Edge headless CDP）：桌面 `1280×800` 與手機 `390×844` 零溢位、鏡片與按鈕 ≥ 44px、點擊旋轉／Hint／Reset／Undo、重整 `localStorage` 還原、每日 I–III 與無盡切換、分享 `#hash` 清除與存檔隔離驗證、過關防誤觸鎖定驗證、`de`/`ar` RTL 正常、`file://` 離線單檔開啟正常、0 `console.error`/`pageerror`。
- 實機與外網待測項目：正式網址 `https://peterkuo.github.io/ray-mirror/` 外網 HTTP 開啟確認、iPhone Safari／主畫面版安全區與單手長時間握持手感、Android Chrome 安裝與橫向切換、轉正前 5 角色黑盒假人驗貨（Persona QA）。

## 已知限制與下一步
- 轉正式版（移除 `Beta`）前須通過 `webapp-kit/docs/PERSONA-QA.md` 5 角色驗貨。
- 若需進一步豐富建築感，未來可評估加入可調弱光模式或更多關卡變化（雙色混色稜鏡）。

## Wave 3 回補（v003）
- 2026-12-27：補齊全域 `[hidden] { display: none !important; }`（R105/R143）；將 `tools/verify.mjs` 舊有寫死 `['index.json']` 簡化檢查升級為完整標準 R009 封存驗證（逐列檢查版本、日期、SHA、CSP、MIT、網路/儲存隔離與 `archive:ray-mirror:<ver>:` 前綴）；同步 `index.html` 至 `v003 · Beta`、重建 `offline.html` 並封存 `history/v002.html`。
- 驗收：`tools/verify.mjs` 22/22 PASS、`stability-lint` 0 error、`stability-smoke` 8/8 PASS。
