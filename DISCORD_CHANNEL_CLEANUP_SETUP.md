# Discord 自動清空頻道設定

本專案在「某分類確實有航班要推播」時，先清空該分類指定的 Discord 頻道，再沿用原本 Webhook 發送新航班資訊。起飛與降落各自獨立；同一個 workflow 執行中，同一頻道只清空一次。若清空失敗或未設定頻道 ID，該分類會停止推播，避免新舊訊息混在一起。

## 1. 建立／設定 Discord Bot

1. 到 Discord Developer Portal 建立 Application，進入 **Bot** 頁面並取得 Bot Token。
2. 將 Bot 邀請到伺服器，並授予以下頻道權限：
   - View Channel
   - Read Message History
   - Manage Messages
3. Bot 必須能看見並管理下列 12 個頻道。
4. 不要把 Bot Token 寫進程式碼或提交到 Git；只放在 GitHub Actions Secrets。

## 2. 取得頻道 ID

在 Discord 使用者設定 → Advanced 開啟 Developer Mode，對每個文字頻道按右鍵 → Copy Channel ID。

## 3. 設定 GitHub Repository Secrets

到 GitHub 專案 **Settings → Secrets and variables → Actions → New repository secret**，新增以下 Secrets：

- `DISCORD_BOT_TOKEN`

起飛 6 個頻道：
- `DISCORD_TAKEOFF_CHANNEL_TPE`
- `DISCORD_TAKEOFF_CHANNEL_TPE_FOREIGN`
- `DISCORD_TAKEOFF_CHANNEL_TSA`
- `DISCORD_TAKEOFF_CHANNEL_KHH`
- `DISCORD_TAKEOFF_CHANNEL_ELSE`
- `DISCORD_TAKEOFF_CHANNEL_OP`

降落 6 個頻道：
- `DISCORD_LANDING_CHANNEL_TPE`
- `DISCORD_LANDING_CHANNEL_TPE_FOREIGN`
- `DISCORD_LANDING_CHANNEL_TSA`
- `DISCORD_LANDING_CHANNEL_KHH`
- `DISCORD_LANDING_CHANNEL_ELSE`
- `DISCORD_LANDING_CHANNEL_OP`

每個 Secret 的值填入對應頻道 ID（純數字字串）。原有的 12 個 Webhook Secrets 保留，不需要刪除。

## 4. 刪除規則與 Discord 限制

- 沒有符合推播條件的航班：不會清空頻道。
- 有符合推播條件的航班：只清空該航班分類對應的頻道，然後發送新資訊。
- 起飛 workflow 不會清空降落頻道，反之亦然。
- Discord 的 Bulk Delete API 不允許批次刪除超過 14 天的訊息；程式會改為逐則刪除較舊訊息。
- 若 Bot 權限不足、頻道 ID 錯誤或 API 刪除失敗，程式會停止該分類的推播，不會在清理不完整時照常發送。
- 這是不可逆的清空操作：該頻道內人工訊息、其他 Bot 訊息也會被刪除。請務必確認 12 個頻道 ID 對應正確。
