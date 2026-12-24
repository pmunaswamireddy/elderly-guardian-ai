"""Community channels, chat messages, DMs, reporting, uploads, and WebSockets."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    Request,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)

from config import UPLOAD_DIR
from database_simple import (
    add_audit_log,
    block_user_dm,
    clear_dm_history,
    db,
    delete_chat_message,
    delete_dm_message,
    get_blocked_users,
    get_channel_roles,
    get_dm_conversations,
    get_dm_history,
    get_user_channel_role,
    is_dm_blocked,
    mark_dms_read,
    remove_channel_role,
    send_dm,
    set_channel_role,
    unblock_user_dm,
    update_dm_message,
)
from deps import (
    ensure_owner_or_admin,
    extract_user_from_token,
    get_current_user,
    require_admin,
    resolve_base_url,
    ws_manager,
)
from schemas import (
    AvatarUpdate,
    ChannelBanPayload,
    ChannelCreate,
    ChannelUpdate,
    ChatMessagePayload,
    ClearDMPayload,
    DMMessagePayload,
    DMReportPayload,
    MessageEdit,
    ReportCreatePayload,
    RoleAssignment,
    RoleUpdate,
    WhitelistRequest,
)
from security import UploadValidationError, validate_upload

logger = logging.getLogger("elderly_guardian.community")

router = APIRouter()


def _is_admin(user: dict) -> bool:
    return (user.get("role") or "").lower() in {"admin", "staff"}


def _within_edit_window(ts: Optional[str], hours: int = 1) -> bool:
    """Strictly verify whether a stored UTC timestamp is within the edit window."""
    if not ts:
        return False
    try:
        ts_clean = ts.replace("Z", "+00:00")
        if " " in ts_clean and "+" not in ts_clean and "-" not in ts_clean[-6:]:
            sent_at = datetime.strptime(ts_clean, "%Y-%m-%d %H:%M:%S").replace(
                tzinfo=timezone.utc
            )
        else:
            sent_at = datetime.fromisoformat(ts_clean)
            if sent_at.tzinfo is None:
                sent_at = sent_at.replace(tzinfo=timezone.utc)
        return datetime.now(timezone.utc) - sent_at <= timedelta(hours=hours)
    except ValueError:
        return False


# --- Channels ---

@router.get("/api/channels")
async def get_channels(_current_user: dict = Depends(get_current_user)):
    with db.connect() as conn:
        raw_channels = conn.execute(
            """
            SELECT
                c.id,
                c.name,
                c.type,
                c.is_protected,
                c.read_only,
                (SELECT timestamp FROM chat_messages WHERE channel = c.id ORDER BY timestamp DESC, id DESC LIMIT 1) as last_message_at,
                (SELECT user_id FROM chat_messages WHERE channel = c.id ORDER BY timestamp DESC, id DESC LIMIT 1) as last_message_by
            FROM channels c
            """
        ).fetchall()

        channels = []
        for r in raw_channels:
            whitelisted = [
                row["user_id"]
                for row in conn.execute(
                    "SELECT user_id FROM channel_whitelist WHERE channel_id = ?",
                    (r["id"],),
                ).fetchall()
            ]
            channels.append(
                {
                    "id": r["id"],
                    "name": r["name"],
                    "type": r["type"],
                    "is_protected": bool(r["is_protected"]),
                    "read_only": bool(r["read_only"]),
                    "last_message_at": r["last_message_at"],
                    "last_message_by": r["last_message_by"],
                    "whitelisted_users": whitelisted,
                }
            )
    return {"channels": channels}


@router.post("/api/channels")
async def create_channel(
    ch: ChannelCreate,
    admin: dict = Depends(require_admin),
):
    try:
        with db.connect() as conn:
            conn.execute(
                "INSERT INTO channels (id, name, type, is_protected, read_only) VALUES (?, ?, 'text', 0, ?)",
                (ch.id, ch.name, int(ch.read_only)),
            )
        add_audit_log(admin["id"], "CHANNEL_CREATE", ch.id, f"Created channel {ch.name}")
        return {"success": True}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Channel could not be created: {exc}")


@router.put("/api/channels/{channel_id}")
async def update_channel(
    channel_id: str,
    ch: ChannelUpdate,
    admin: dict = Depends(require_admin),
):
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE channels SET name = ?, read_only = ? WHERE id = ?",
            (ch.name, int(ch.read_only), channel_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Channel not found.")
    add_audit_log(admin["id"], "CHANNEL_UPDATE", channel_id, f"Updated {ch.name}")
    return {"success": True}


@router.delete("/api/channels/{channel_id}")
async def delete_channel(
    channel_id: str,
    admin: dict = Depends(require_admin),
):
    with db.connect() as conn:
        conn.execute("DELETE FROM channel_whitelist WHERE channel_id = ?", (channel_id,))
        conn.execute("DELETE FROM channel_roles WHERE channel_id = ?", (channel_id,))
        conn.execute("DELETE FROM channels WHERE id = ?", (channel_id,))
    add_audit_log(admin["id"], "CHANNEL_DELETE", channel_id, f"Deleted channel {channel_id}")
    return {"success": True}


@router.delete("/api/channels/{channel_id}/messages")
async def clear_channel_messages(
    channel_id: str,
    current_user: dict = Depends(get_current_user),
):
    role = get_user_channel_role(channel_id, current_user["id"])
    if not _is_admin(current_user) and role not in {"owner", "moderator"}:
        raise HTTPException(status_code=403, detail="Moderator or admin access required.")
    with db.connect() as conn:
        conn.execute("DELETE FROM chat_messages WHERE channel = ?", (channel_id,))
    await ws_manager.broadcast(channel_id, {"type": "channel_cleared", "channel": channel_id})
    add_audit_log(current_user["id"], "CHANNEL_CLEAR", channel_id, "Cleared channel messages")
    return {"success": True}


@router.post("/api/channels/{channel_id}/whitelist")
async def add_whitelist(
    channel_id: str,
    rec: WhitelistRequest,
    current_user: dict = Depends(get_current_user),
):
    role = get_user_channel_role(channel_id, current_user["id"])
    if not _is_admin(current_user) and role != "owner":
        raise HTTPException(status_code=403, detail="Owner or admin access required.")
    with db.connect() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO channel_whitelist (channel_id, user_id) VALUES (?, ?)",
            (channel_id, rec.user_id),
        )
    return {"success": True}


@router.delete("/api/channels/{channel_id}/whitelist/{user_id}")
async def remove_whitelist(
    channel_id: str,
    user_id: int,
    current_user: dict = Depends(get_current_user),
):
    role = get_user_channel_role(channel_id, current_user["id"])
    if not _is_admin(current_user) and role != "owner":
        raise HTTPException(status_code=403, detail="Owner or admin access required.")
    with db.connect() as conn:
        conn.execute(
            "DELETE FROM channel_whitelist WHERE channel_id = ? AND user_id = ?",
            (channel_id, user_id),
        )
    return {"success": True}


# --- Channel Roles ---

@router.get("/api/channels/{channel_id}/roles")
async def get_roles(
    channel_id: str,
    _current_user: dict = Depends(get_current_user),
):
    return {"roles": get_channel_roles(channel_id)}


@router.post("/api/channels/{channel_id}/roles")
async def assign_role(
    channel_id: str,
    assignment: RoleAssignment,
    current_user: dict = Depends(get_current_user),
):
    requester_role = get_user_channel_role(channel_id, current_user["id"])
    if requester_role != "owner" and not _is_admin(current_user):
        raise HTTPException(
            status_code=403, detail="Only channel owners or admins can assign roles."
        )
    if not set_channel_role(channel_id, assignment.user_id, assignment.role):
        raise HTTPException(
            status_code=400, detail="Invalid role. Use 'owner', 'moderator', or 'member'."
        )
    return {"success": True}


@router.delete("/api/channels/{channel_id}/roles/{user_id}")
async def delete_role(
    channel_id: str,
    user_id: int,
    current_user: dict = Depends(get_current_user),
):
    requester_role = get_user_channel_role(channel_id, current_user["id"])
    if requester_role != "owner" and not _is_admin(current_user):
        raise HTTPException(
            status_code=403, detail="Only channel owners or admins can remove roles."
        )
    remove_channel_role(channel_id, user_id)
    return {"success": True}


@router.get("/api/channels/{channel_id}/roles/{user_id}")
async def get_user_role(
    channel_id: str,
    user_id: int,
    _current_user: dict = Depends(get_current_user),
):
    role = get_user_channel_role(channel_id, user_id)
    return {"role": role, "is_moderator": role in {"owner", "moderator"}}


# --- Channel Bans ---

@router.post("/api/channels/{channel_id}/ban")
async def ban_user_from_channel(
    channel_id: str,
    payload: ChannelBanPayload,
    current_user: dict = Depends(get_current_user),
):
    role = get_user_channel_role(channel_id, current_user["id"])
    if not _is_admin(current_user) and role not in {"owner", "moderator"}:
        raise HTTPException(status_code=403, detail="Moderator or admin access required.")

    with db.connect() as conn:
        existing = conn.execute(
            "SELECT id FROM channel_bans WHERE user_id = ? AND channel_id = ?",
            (payload.user_id, channel_id),
        ).fetchone()
        if existing:
            return {"success": True, "message": "User already banned from this channel."}
        conn.execute(
            "INSERT INTO channel_bans (user_id, channel_id, reason, banned_by) VALUES (?, ?, ?, ?)",
            (payload.user_id, channel_id, payload.reason, current_user["id"]),
        )
    add_audit_log(
        current_user["id"],
        "CHANNEL_BAN",
        channel_id,
        f"Banned user {payload.user_id}: {payload.reason}",
    )
    return {"success": True}


@router.delete("/api/channels/{channel_id}/ban/{user_id}")
async def unban_user_from_channel(
    channel_id: str,
    user_id: int,
    current_user: dict = Depends(get_current_user),
):
    role = get_user_channel_role(channel_id, current_user["id"])
    if not _is_admin(current_user) and role not in {"owner", "moderator"}:
        raise HTTPException(status_code=403, detail="Moderator or admin access required.")
    with db.connect() as conn:
        conn.execute(
            "DELETE FROM channel_bans WHERE user_id = ? AND channel_id = ?",
            (user_id, channel_id),
        )
    add_audit_log(
        current_user["id"], "CHANNEL_UNBAN", channel_id, f"Unbanned user {user_id}"
    )
    return {"success": True}


@router.get("/api/channels/{channel_id}/bans")
async def get_channel_bans(
    channel_id: str,
    _current_user: dict = Depends(get_current_user),
):
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT b.user_id, u.name as user_name, b.reason, b.timestamp
            FROM channel_bans b
            LEFT JOIN users u ON b.user_id = u.id
            WHERE b.channel_id = ?
            """,
            (channel_id,),
        ).fetchall()
        return {"bans": [dict(r) for r in rows]}


# --- Chat Messages & WebSockets ---

@router.get("/api/chat/history")
async def get_chat_history_endpoint(
    channel: str = "general",
    limit: int = Query(default=100, ge=1, le=500),
    _current_user: dict = Depends(get_current_user),
):
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT cm.id, cm.user_id, u.name as user_name, cm.message,
                   cm.timestamp, cm.channel, cm.reply_to_id,
                   cm.attachment_url, cm.attachment_type, cm.is_deleted
            FROM chat_messages cm
            LEFT JOIN users u ON cm.user_id = u.id
            WHERE cm.channel = ?
            ORDER BY cm.timestamp ASC, cm.id ASC
            LIMIT ?
            """,
            (channel, limit),
        ).fetchall()
        return {"history": [dict(r) for r in rows]}


@router.post("/api/chat/send")
async def send_chat_message(
    msg: ChatMessagePayload,
    current_user: dict = Depends(get_current_user),
):
    sender_id = current_user["id"]
    if not msg.message.strip() and not msg.attachment_url:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    with db.connect() as conn:
        ban_row = conn.execute(
            "SELECT 1 FROM channel_bans WHERE user_id = ? AND channel_id = ?",
            (sender_id, msg.channel),
        ).fetchone()
        if ban_row:
            raise HTTPException(
                status_code=403, detail="You are banned from this channel."
            )

        ch_row = conn.execute(
            "SELECT read_only FROM channels WHERE id = ?", (msg.channel,)
        ).fetchone()
        if ch_row and ch_row["read_only"] == 1:
            is_whitelisted = (
                conn.execute(
                    "SELECT 1 FROM channel_whitelist WHERE channel_id = ? AND user_id = ?",
                    (msg.channel, sender_id),
                ).fetchone()
                is not None
            )
            if not _is_admin(current_user) and not is_whitelisted:
                raise HTTPException(
                    status_code=403, detail="This channel is read-only."
                )

        ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        cur = conn.execute(
            """
            INSERT INTO chat_messages (user_id, message, channel, reply_to_id, attachment_url, attachment_type, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                sender_id,
                msg.message,
                msg.channel,
                msg.reply_to_id,
                msg.attachment_url,
                msg.attachment_type,
                ts,
            ),
        )
        msg_id = cur.lastrowid

    event = {
        "type": "new_message",
        "message": {
            "id": msg_id,
            "user_id": sender_id,
            "user_name": current_user["name"],
            "message": msg.message,
            "channel": msg.channel,
            "reply_to_id": msg.reply_to_id,
            "attachment_url": msg.attachment_url,
            "attachment_type": msg.attachment_type,
            "timestamp": ts,
            "is_deleted": 0,
        },
    }
    await ws_manager.broadcast(msg.channel, event)
    return {"success": True, "id": msg_id}


@router.put("/api/chat/message/{msg_id}")
async def edit_chat_message(
    msg_id: int,
    edit: MessageEdit,
    current_user: dict = Depends(get_current_user),
):
    with db.connect() as conn:
        msg = conn.execute(
            "SELECT user_id, timestamp, channel FROM chat_messages WHERE id = ?",
            (msg_id,),
        ).fetchone()
        if not msg:
            raise HTTPException(status_code=404, detail="Message not found.")
        if msg["user_id"] != current_user["id"] and not _is_admin(current_user):
            raise HTTPException(
                status_code=403, detail="Not authorized to edit this message."
            )
        if not _is_admin(current_user) and not _within_edit_window(msg["timestamp"]):
            raise HTTPException(
                status_code=403, detail="Messages can only be edited within 1 hour."
            )
        conn.execute(
            "UPDATE chat_messages SET message = ? WHERE id = ?", (edit.message, msg_id)
        )
        channel = msg["channel"]

    await ws_manager.broadcast(
        channel, {"type": "edit_message", "id": msg_id, "message": edit.message}
    )
    return {"success": True}


@router.delete("/api/chat/message/{msg_id}")
async def delete_chat_message_endpoint(
    msg_id: int,
    current_user: dict = Depends(get_current_user),
):
    with db.connect() as conn:
        msg = conn.execute(
            "SELECT user_id, channel FROM chat_messages WHERE id = ?", (msg_id,)
        ).fetchone()
        if not msg:
            raise HTTPException(status_code=404, detail="Message not found.")
        ch_role = get_user_channel_role(msg["channel"], current_user["id"])
        can_delete = (
            msg["user_id"] == current_user["id"]
            or _is_admin(current_user)
            or ch_role in {"owner", "moderator"}
        )
        if not can_delete:
            raise HTTPException(
                status_code=403, detail="Not authorized to delete this message."
            )
        channel = msg["channel"]

    delete_chat_message(msg_id)
    await ws_manager.broadcast(channel, {"type": "delete_message", "id": msg_id})
    return {"success": True}


@router.websocket("/ws/chat/{channel_id}")
async def chat_websocket(websocket: WebSocket, channel_id: str, token: Optional[str] = None):
    user = extract_user_from_token(token)
    if not user:
        await websocket.close(code=4401)
        return
    await ws_manager.connect(channel_id, websocket)
    try:
        while True:
            # Keep connection alive; clients may send lightweight ping frames
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(channel_id, websocket)
    except Exception:
        ws_manager.disconnect(channel_id, websocket)


# --- Uploads ---

@router.post("/api/upload")
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    _current_user: dict = Depends(get_current_user),
):
    content = await file.read()
    try:
        safe_filename = validate_upload(file.filename, file.content_type, content)
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    target_path = UPLOAD_DIR / safe_filename
    target_path.write_bytes(content)

    base_url = resolve_base_url(request)
    return {
        "url": f"{base_url}/uploads/{safe_filename}",
        "filename": safe_filename,
        "type": file.content_type or "application/octet-stream",
        "size": len(content),
    }


# --- Community Users ---

@router.get("/api/users")
async def get_all_community_users(
    channel_id: Optional[str] = None,
    _current_user: dict = Depends(get_current_user),
):
    with db.connect() as conn:
        if channel_id:
            rows = conn.execute(
                """
                SELECT u.id, u.name, u.role, u.banned_until, u.ban_reason, u.avatar_url,
                       b.reason as channel_ban_reason
                FROM users u
                LEFT JOIN channel_bans b ON u.id = b.user_id AND b.channel_id = ?
                """,
                (channel_id,),
            ).fetchall()
            users = [
                {
                    "id": r["id"],
                    "name": r["name"],
                    "role": r["role"],
                    "banned_until": r["banned_until"],
                    "ban_reason": r["ban_reason"],
                    "avatar_url": r["avatar_url"],
                    "is_banned_in_channel": r["channel_ban_reason"] is not None,
                    "channel_ban_reason": r["channel_ban_reason"],
                }
                for r in rows
            ]
        else:
            rows = conn.execute(
                "SELECT id, name, role, banned_until, ban_reason, avatar_url FROM users"
            ).fetchall()
            users = [dict(r) for r in rows]
    return {"users": users}


@router.get("/api/users/{user_id}/status")
async def get_user_status(
    user_id: int,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    with db.connect() as conn:
        row = conn.execute(
            "SELECT role, banned_until, name, ban_reason, avatar_url FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="User not found.")
    return dict(row)


@router.get("/api/users/{user_id}/channel-bans")
async def get_user_channel_bans(
    user_id: int,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    with db.connect() as conn:
        rows = conn.execute(
            "SELECT channel_id, reason FROM channel_bans WHERE user_id = ?", (user_id,)
        ).fetchall()
    return {"banned_channels": {r["channel_id"]: r["reason"] for r in rows}}


@router.put("/api/users/{user_id}/role")
async def update_user_role(
    user_id: int,
    update: RoleUpdate,
    admin: dict = Depends(require_admin),
):
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE users SET role = ? WHERE id = ?", (update.role, user_id)
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="User not found.")
    add_audit_log(
        admin["id"], "ROLE_CHANGE", f"user:{user_id}", f"Changed role to {update.role}"
    )
    return {"success": True}


@router.put("/api/users/{user_id}/avatar")
async def update_user_avatar(
    user_id: int,
    update: AvatarUpdate,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    if not update.avatar_url.startswith(("http://", "https://", "/")):
        raise HTTPException(status_code=400, detail="Invalid avatar URL.")
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE users SET avatar_url = ? WHERE id = ?",
            (update.avatar_url, user_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="User not found.")
    return {"success": True, "avatar_url": update.avatar_url}


@router.post("/api/users/{user_id}/ban")
async def ban_user_legacy(
    user_id: int,
    admin: dict = Depends(require_admin),
):
    with db.connect() as conn:
        conn.execute("UPDATE users SET banned_until = 'forever' WHERE id = ?", (user_id,))
    add_audit_log(admin["id"], "GLOBAL_BAN", f"user:{user_id}", "Global ban issued")
    return {"success": True}


# --- Reporting ---

@router.post("/api/reports")
async def create_report(
    payload: ReportCreatePayload,
    current_user: dict = Depends(get_current_user),
):
    with db.connect() as conn:
        conn.execute(
            """
            INSERT INTO reported_users (reporter_id, reported_id, channel_id, reason, status)
            VALUES (?, ?, ?, ?, 'pending')
            """,
            (current_user["id"], payload.reported_id, payload.channel_id, payload.reason),
        )
    return {"success": True}


@router.delete("/api/reports/{report_id}")
async def delete_report(
    report_id: int,
    admin: dict = Depends(require_admin),
):
    with db.connect() as conn:
        conn.execute("DELETE FROM reported_users WHERE id = ?", (report_id,))
    add_audit_log(admin["id"], "REPORT_DELETE", f"report:{report_id}", "Deleted report")
    return {"success": True}


# --- Direct Messages ---

@router.get("/api/dm/conversations/{user_id}")
async def get_user_dm_conversations(
    user_id: int,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    return {"conversations": get_dm_conversations(user_id)}


@router.get("/api/dm/{user_id}/messages/{other_user_id}")
async def get_dm_messages(
    user_id: int,
    other_user_id: int,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    messages = get_dm_history(user_id, other_user_id)
    mark_dms_read(user_id, other_user_id)
    return {"messages": messages}


@router.post("/api/dm/{sender_id}/send/{receiver_id}")
async def send_dm_message(
    sender_id: int,
    receiver_id: int,
    dm: DMMessagePayload,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, sender_id)
    try:
        result = send_dm(
            current_user["id"],
            receiver_id,
            dm.message,
            dm.attachment_url,
            dm.attachment_type,
        )
        return {"success": True, "message": result}
    except ValueError as exc:
        raise HTTPException(status_code=403, detail=str(exc))


@router.post("/api/dm/{user_id}/block/{target_id}")
async def block_user(
    user_id: int,
    target_id: int,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    block_user_dm(user_id, target_id)
    return {"success": True}


@router.delete("/api/dm/{user_id}/block/{target_id}")
async def unblock_user(
    user_id: int,
    target_id: int,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    unblock_user_dm(user_id, target_id)
    return {"success": True}


@router.get("/api/dm/{user_id}/blocks")
async def list_blocked_users(
    user_id: int,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    return {"blocked_ids": get_blocked_users(user_id)}


@router.get("/api/dm/{user_id}/is-blocked/{other_id}")
async def check_dm_block(
    user_id: int,
    other_id: int,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    return {"blocked": is_dm_blocked(user_id, other_id)}


@router.post("/api/dm/{user_id}/read/{other_user_id}")
async def mark_dm_as_read(
    user_id: int,
    other_user_id: int,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    return {"success": True, "marked_read": mark_dms_read(user_id, other_user_id)}


@router.post("/api/dm/clear")
async def clear_dm_chat(
    payload: ClearDMPayload,
    current_user: dict = Depends(get_current_user),
):
    owner_id = payload.user_id if payload.user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, owner_id)
    clear_dm_history(owner_id, payload.other_id)
    return {"success": True}


@router.put("/api/dm/message/{msg_id}")
async def edit_dm_msg(
    msg_id: int,
    edit: MessageEdit,
    current_user: dict = Depends(get_current_user),
):
    with db.connect() as conn:
        msg = conn.execute(
            "SELECT sender_id, timestamp FROM dm_messages WHERE id = ?", (msg_id,)
        ).fetchone()
    if not msg:
        raise HTTPException(status_code=404, detail="DM not found.")
    if msg["sender_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Not authorized.")
    if not _within_edit_window(msg["timestamp"]):
        raise HTTPException(status_code=403, detail="Can only edit within 1 hour.")
    update_dm_message(msg_id, edit.message)
    return {"success": True}


@router.delete("/api/dm/message/{msg_id}")
async def delete_dm_message_endpoint(
    msg_id: int,
    current_user: dict = Depends(get_current_user),
):
    with db.connect() as conn:
        msg = conn.execute(
            "SELECT sender_id FROM dm_messages WHERE id = ?", (msg_id,)
        ).fetchone()
    if not msg:
        raise HTTPException(status_code=404, detail="DM not found.")
    if msg["sender_id"] != current_user["id"] and not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Not authorized.")
    delete_dm_message(msg_id)
    return {"success": True}


@router.post("/api/dm/message/{msg_id}/report")
async def report_dm_message_endpoint(
    msg_id: int,
    payload: DMReportPayload,
    current_user: dict = Depends(get_current_user),
):
    with db.connect() as conn:
        msg = conn.execute(
            "SELECT sender_id FROM dm_messages WHERE id = ?", (msg_id,)
        ).fetchone()
        if not msg:
            raise HTTPException(status_code=404, detail="Message not found.")
        conn.execute(
            """
            INSERT INTO reported_users (reporter_id, reported_id, channel_id, reason, status)
            VALUES (?, ?, 'dm', ?, 'pending')
            """,
            (current_user["id"], msg["sender_id"], f"[DM] {payload.reason}"),
        )
    return {"success": True}
