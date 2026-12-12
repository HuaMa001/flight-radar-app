"""Clear a Discord channel before publishing a fresh flight update.

Logs include the routing category, operation, Discord API error code/message,
and affected message IDs. Any deletion failure returns False so callers must
not publish to a channel that was not fully cleared.
"""
from __future__ import annotations

import time
from datetime import datetime, timezone

import requests

API_BASE = "https://discord.com/api/v10"
BULK_DELETE_MAX_AGE_SECONDS = 14 * 24 * 60 * 60


def _discord_error(response):
    """Return Discord's structured error code/message when available."""
    try:
        payload = response.json()
    except (ValueError, requests.exceptions.JSONDecodeError):
        payload = {}
    if isinstance(payload, dict):
        return payload.get("code", "unknown"), payload.get("message", response.text[:500])
    return "unknown", response.text[:500]


def _log_failure(category, operation, response, channel_id, message_ids=None):
    code, message = _discord_error(response)
    ids = ", ".join(str(x) for x in (message_ids or [])) or "(none)"
    print(
        f"❌ [{category}] Discord API 操作失敗：{operation}\n"
        f"   HTTP Status: {response.status_code}\n"
        f"   Discord Error Code: {code}\n"
        f"   Discord Message: {message}\n"
        f"   Channel ID: {channel_id}\n"
        f"   Failed Message ID(s): {ids}"
    )


def _request(method: str, url: str, *, headers: dict, **kwargs):
    """Make a Discord API request and respect Discord rate-limit responses."""
    response = None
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


def clear_discord_channel(channel_id: str, bot_token: str, category: str = "UNKNOWN") -> bool:
    """Delete every message in a channel. False on any API failure."""
    if not channel_id or not bot_token:
        print(
            f"❌ [{category}] 缺少 Discord Bot Token 或頻道 ID，"
            "為避免誤發訊息，本分類不會推播。"
        )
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
            _log_failure(category, "讀取訊息清單 (GET messages)", response, channel_id)
            return False

        messages = response.json()
        if not messages:
            break

        before_id = messages[-1]["id"]
        recent_ids = [m["id"] for m in messages if _message_is_bulk_deletable(m["id"])]
        old_ids = [m["id"] for m in messages if not _message_is_bulk_deletable(m["id"])]

        # Recent messages: bulk delete (2–100); one remaining message: single delete.
        for offset in range(0, len(recent_ids), 100):
            batch = recent_ids[offset:offset + 100]
            if len(batch) >= 2:
                delete_response = _request(
                    "POST", f"{API_BASE}/channels/{channel_id}/messages/bulk-delete",
                    headers=headers, json={"messages": batch},
                )
                if delete_response.status_code not in (200, 204):
                    _log_failure(category, "批次刪除近期訊息 (POST bulk-delete)",
                                 delete_response, channel_id, batch)
                    return False
                deleted_count += len(batch)
                print(f"   🗑️ [{category}] 批次刪除成功：{len(batch)} 則")
            elif len(batch) == 1:
                message_id = batch[0]
                delete_response = _request(
                    "DELETE", f"{messages_url}/{message_id}", headers=headers
                )
                if delete_response.status_code not in (200, 204):
                    _log_failure(category, "單筆刪除近期訊息 (DELETE message)",
                                 delete_response, channel_id, [message_id])
                    return False
                deleted_count += 1
                print(f"   🗑️ [{category}] 單筆刪除近期訊息成功：Message ID {message_id}")

        # Messages >=14 days old must be deleted one by one.
        for message_id in old_ids:
            delete_response = _request(
                "DELETE", f"{messages_url}/{message_id}", headers=headers
            )
            if delete_response.status_code not in (200, 204):
                _log_failure(category, "單筆刪除超過 14 天的舊訊息 (DELETE old message)",
                             delete_response, channel_id, [message_id])
                return False
            deleted_count += 1
            print(f"   🗑️ [{category}] 舊訊息刪除成功：Message ID {message_id}")

        if len(messages) < 100:
            break

    print(f"🧹 [{category}] 已清空頻道 {channel_id}，刪除 {deleted_count} 則訊息。")
    return True


def clear_channel_for_category(
    category: str,
    routes: dict[str, str],
    bot_token: str,
    cleared: set[str],
) -> bool:
    """Clear a routed channel once per run, only when a flight group is ready."""
    if category in cleared:
        return True
    channel_id = routes.get(category, "")
    if not channel_id:
        print(
            f"❌ [{category}] 未設定 Discord 頻道 ID，"
            "為避免舊訊息殘留，本分類不會推播。"
        )
        return False
    if not clear_discord_channel(channel_id, bot_token, category=category):
        print(f"⛔ [{category}] 頻道清空失敗，安全機制已阻止本分類推播。")
        return False
    cleared.add(category)
    return True
