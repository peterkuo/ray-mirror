# ray-mirror 專案規則

此為獨立的 GitHub Pages 靜態 Web App（極簡光束 / Ray Mirror）。開工前請讀相鄰 `../webapp-kit/AGENTS.md` 及其共用章節（`docs/TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`），無法存取時改讀 [完整規則快照](docs/WEBAPP-RULES.md)。預設使用繁體中文（台灣）。

- 開工順序：`README.md` → `docs/HANDOFF.md` → `docs/KNOWLEDGE.md`（必先讀完第一、二層且絕不擅改真人原話與憲法）→ `docs/RIGHTS.md` → Git 狀態。
- 本產品預設無音效（全程靜音），符合 R020，勿擅自加入背景或無聲音訊。
- **分享鍵依 R053**：本 App 為具分享動機的解謎／挑戰型遊戲（含每日 3 關與可分享種子關卡），分享按鈕置於**主頁**（`#shareBtn`）並採短網址 `#` hash 編碼。
- **版號標記**：`version.js` 維持 `v001` 格式，頁首顯示 `v001 · Beta by TaiOne`（純文字、不可點擊，符合 R042）；轉正式版移除 `Beta` 前須通過 5 角色黑盒假人驗貨（Persona QA）。
- **離線白名單**：`offline.html` 僅放行 `https://peterkuo.github.io/webApps/feedback/?...` 與 R042 公開目錄連結 `https://peterkuo.github.io/webApps/`，禁止其他任何外部 CDN、字體或背景請求。
- **驗證指令**：`node --test tools/verify.mjs`、`node tools/smoke.mjs`，並於 `webapp-kit` 執行 `stability-lint.mjs` 與 `stability-smoke.mjs`（無頭瀏覽器前須先取得 `concurrency-gate.mjs` 槽位）。
- **發布方式**：經授權後於 `webapp-kit` 使用 `node tools/publish-app.mjs ray-mirror --publish --queue` 推送並投遞公開目錄佇列。
