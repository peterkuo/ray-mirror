# ray-mirror 接手紀錄

## 目標與使用情境
- 顯示名稱：**極簡光束 / Ray Mirror**（獨立靜態 Web App，分支 `main`，首版 `v001 · Beta`）。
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
- `version.js`：`const RELEASE = 'v001';`；頁首以純文字顯示 `v001 · Beta by TaiOne`（R042）。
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
- 目標儲存庫：`peterkuo/ray-mirror`（公開，分支 `main` 根目錄部署 Pages）
- 正式網址：`https://peterkuo.github.io/ray-mirror/`
- 目前狀態：待本機提交與 `gh-throttle` 冷卻解除後完成建倉、推送與啟用 Pages。

## 已測項目與結果、實機待測項目
- `node --test tools/verify.mjs`：22/22 通過（含 18 語系完整度、`offline.html` 白名單、SW 雙快取隔離、GoatCounter 隱私隔離、光學反射／分束／迴圈保護、每日 15 天×3 關與無盡 Lv 1–30 全有解驗證、分享 hash 往返）。
- `webapp-kit/tools/stability-lint.mjs ray-mirror`：0 error(s), 0 warn(s)。
- `webapp-kit/tools/stability-smoke.mjs ray-mirror`：5/5 gates 通過。
- `node tools/smoke.mjs`（Edge headless CDP）：桌面 `1280×800` 與手機 `390×844` 零溢位、鏡片與按鈕 ≥ 44px、點擊旋轉／Hint／Reset／Undo、重整 `localStorage` 還原、每日 I–III 與無盡切換、分享鍵防呆、`de`/`ar` RTL 正常、Hint 導引過關並顯示 `Next`、`file://` 離線單檔開啟正常、0 `console.error`/`pageerror`。並已人工檢視 `desktop-daily1.png`、`desktop-daily3.png`、`mobile-daily1.png`、`mobile-solved.png` 與 `icons/app-192.png`。
- 實機待測項目：iPhone Safari／主畫面版安全區與單手長時間握持手感、Android Chrome 安裝與橫向切換、轉正前 5 角色黑盒假人驗貨（Persona QA）。

## 已知限制與下一步
- 轉正式版（移除 `Beta`）前須通過 `webapp-kit/docs/PERSONA-QA.md` 5 角色驗貨。
- 若需進一步豐富建築感，未來可評估加入可調弱光模式或更多關卡變化（雙色混色稜鏡）。
