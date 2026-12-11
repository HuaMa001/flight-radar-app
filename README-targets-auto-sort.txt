targets.txt 自動排序與更新

新增飛機時，直接把註冊編號加在 targets.txt 任意位置並提交到 GitHub。
BotLanding.py 或 BotTakeOff.py 執行時會讀取名單、自動轉成大寫、移除重複項目並依字母/數字順序排序。
若內容需要整理，程式會直接更新 targets.txt。GitHub Actions 的 Landing 與 Takeoff workflow 都會提交更新後的 targets.txt。

注意：若 targets.txt 讀取失敗，程式不會覆寫原始檔；若名單來自 TARGET_PLANES 環境變數，也不會寫回 targets.txt。
