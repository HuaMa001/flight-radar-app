"""Clear a Discord channel before publishing a fresh flight update."""
from __future__ import annotations

import time
from datetime import datetime, timezone

import requests

API_BASE = "https://discord.com/api/v10"
BULK_DELETE_MAX_AGE_SECONDS = 14 * 24 * 60 * 60


def _request(method: str, url: str, *, headers: dict, **kwargs):
    """Make a Discord API request and respect Discord rate-limit responses."""
    for attempt in range(6):
        response = requests.request(method, url, headers=headers, timeout=20, **kwargs)
        if response.status_code != 429:
            return response
        try:
            wait_seconds = float(response.json().get("retry_after", 1))
        except (ValueError, TypeError):
            wait_seconds = 1
        time.sleep(min(wait_seconds + 0.25, 30))
    return response


def _message_is_bulk_deletable(message_id: str) -> bool:
    # Discord snowflake timestamp: milliseconds since 2015-01-01.
    created_ms = (int(message_id) >> 22) + 1420070400000
    age_seconds = datetime.now(timezone.utc).timestamp() - created_ms / 1000
    return age_seconds < BULK_DELETE_MAX_AGE_SECONDS


def clear_discord_channel(channel_id: str, bot_token: str) -> bool:
    """Delete every message in a channel. Return False if any API step fails."""
    if not channel_id or not bot_token:
        print("❌ 缺少 Discord Bot Token 或頻道 ID，為避免誤發訊息，本頻道不會推播。")
        return False

    headers = {"Authorization": f"Bot {bot_token}", "Content-Type": "application/json"}
    messages_url = f"{API_BASE}/channels/{channel_id}/messages"
    deleted_count = 0

    before_id = None
    while True:
        params = {"limit": 100}
        if before_id:
            params["before"] = before_id

        response = _request("GET", messages_url, headers=headers, params=params)
        if response.status_code != 200:
            print(f"❌ 無法讀取頻道 {channel_id} 訊息：HTTP {response.status_code} {response.text[:300]}")
            return False

        messages = response.json()
        if not messages:
            break

        before_id = messages[-1]["id"]
        recent_ids = [m["id"] for m in messages if _message_is_bulk_deletable(m["id"])]
        old_ids = [m["id"] for m in messages if not _message_is_bulk_deletable(m["id"])]

        # Discord bulk-delete accepts 2–100 messages and rejects messages >=14 days old.
        for offset in range(0, len(recent_ids), 100):
            batch = recent_ids[offset:offset + 100]
            if len(batch) >= 2:
                delete_response = _request(
                    "POST", f"{API_BASE}/channels/{channel_id}/messages/bulk-delete",
                    headers=headers, json={"messages": batch},
                )
                if delete_response.status_code not in (200, 204):
                    print(f"❌ 批次刪除頻道 {channel_id} 失敗：HTTP {delete_response.status_code} {delete_response.text[:300]}")
                    return False
                deleted_count += len(batch)
            elif len(batch) == 1:
                delete_response = _request("DELETE", f"{messages_url}/{batch[0]}", headers=headers)
                if delete_response.status_code not in (200, 204):
                    print(f"❌ 刪除頻道 {channel_id} 訊息失敗：HTTP {delete_response.status_code}")
                    return False
                deleted_count += 1

        # Messages older than 14 days must be deleted one by one.
        for message_id in old_ids:
            delete_response = _request("DELETE", f"{messages_url}/{message_id}", headers=headers)
            if delete_response.status_code not in (200, 204):
                print(f"❌ 刪除頻道 {channel_id} 舊訊息失敗：HTTP {delete_response.status_code}；已停止推播。")
                return False
            deleted_count += 1

        if len(messages) < 100:
            break

    print(f"🧹 已清空頻道 {channel_id}，刪除 {deleted_count} 則訊息。")
    return True


def clear_channel_for_category(category: str, routes: dict[str, str], bot_token: str, cleared: set[str]) -> bool:
    """Clear a routed channel once per run, only when a flight group is ready."""
    if category in cleared:
        return True
    channel_id = routes.get(category, "")
    if not channel_id:
        print(f"❌ 未設定 [{category}] 的 Discord 頻道 ID，為避免舊訊息殘留，本分類不會推播。")
        return False
    if not clear_discord_channel(channel_id, bot_token):
        return False
    cleared.add(category)
    return True
