# Taiwan Flight Watcher Dashboard 修正版

## 修正內容
- BotLanding.py 將降落資料輸出至 `UI/data/landing.json`，與 `UI/app.js` 的讀取路徑一致。
- BotTakeOff.py 已輸出 `UI/data/takeoff.json`，並已匯入 `json` 模組。
- 前端 `UI/app.js` 同時讀取 `landing.json` 與 `takeoff.json`。
- Landing / TakeOff Discord 推播均已附上儀表板連結：
  https://huama001.github.io/flight-radar-app/

## 部署方式
1. 將本套件內容覆蓋至 GitHub Repository 對應檔案。
2. 確認 GitHub Pages Source 設為 GitHub Actions。
3. 分別手動執行 `FlightRadar24 Landing Monitor` 與 `FlightRadar24 TakeOff Monitor`。
4. 確認兩個 Workflow 均成功，且 Repository 的 `UI/data/landing.json`、`UI/data/takeoff.json` 的 `generated_at` 有更新。
5. 開啟 GitHub Pages 網址並重新整理。

## Cron-job.org
兩個 Workflow 的 repository_dispatch 事件仍為：
- `cron_trigger_landing`
- `cron_trigger_takeOff`

若原本 Cron-job.org 使用這兩個事件，不需修改排程。

## 注意
本修正版只修正已確認的 Landing JSON 檔名不一致；不更動 FR24 掃描、目標篩選、圖片取得及 Discord 分流邏輯。
