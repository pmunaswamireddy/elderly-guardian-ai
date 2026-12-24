"""Admin suite endpoints — all protected by require_admin."""

from __future__ import annotations

import logging
import os
import time
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile

from config import UPLOAD_DIR
from database_simple import (
    add_audit_log,
    add_content,
    add_media,
    ban_user,
    db,
    delete_content,
    delete_media,
    delete_user,
    get_active_user_locations,
    get_admin_analytics,
    get_admin_stats,
    get_admin_tasks,
    get_all_users,
    get_audit_logs,
    get_content,
    get_media,
    get_media_by_id,
    get_site_settings,
    unban_user,
    update_content,
    update_site_settings,
    update_user_credentials,
)
from deps import APP_STARTED_AT, METRICS, require_admin, resolve_base_url
from evolution_engine import engine as evolution_engine
from schemas import (
    AdminProfileUpdate,
    BanPayload,
    ContentPayload,
    SiteSettingsPayload,
)
from security import UploadValidationError, validate_upload

logger = logging.getLogger("elderly_guardian.admin")

router = APIRouter()


def _format_uptime(seconds: float) -> str:
    secs = int(seconds)
    days, rem = divmod(secs, 86400)
    hours, rem = divmod(rem, 3600)
    mins, _ = divmod(rem, 60)
    if days:
        return f"{days}d {hours}h {mins}m"
    if hours:
        return f"{hours}h {mins}m"
    return f"{mins}m"


# --- Overview / Analytics / Tasks ---

@router.get("/admin/stats")
async def admin_stats(_admin: dict = Depends(require_admin)):
    stats = get_admin_stats()
    stats["uptime"] = _format_uptime(time.time() - APP_STARTED_AT)
    return stats


@router.get("/admin/analytics")
async def admin_analytics(_admin: dict = Depends(require_admin)):
    analytics = get_admin_analytics()
    stats = analytics["stats"]
    return {
        **analytics,
        "labels": ["Users", "Active 7d", "Vitals", "Meds", "Visits", "Messages"],
        "values": [
            stats["total_users"],
            stats["active_users_7d"],
            stats["total_vitals"],
            stats["total_medicines"],
            stats["total_appointments"],
            stats["total_messages"],
        ],
    }


@router.get("/admin/tasks")
async def admin_tasks(_admin: dict = Depends(require_admin)):
    return {"tasks": get_admin_tasks()}


# --- Users ---

@router.get("/admin/users")
async def admin_list_users(_admin: dict = Depends(require_admin)):
    return {"users": get_all_users()}


@router.post("/admin/users/{user_id}/ban")
async def admin_ban_user(
    user_id: int,
    payload: BanPayload = BanPayload(),
    admin: dict = Depends(require_admin),
):
    if payload.days:
        ok = ban_user(user_id, payload.days, payload.reason)
    else:
        with db.connect() as conn:
            cur = conn.execute(
                "UPDATE users SET banned_until = 'forever', ban_reason = ? WHERE id = ?",
                (payload.reason, user_id),
            )
            ok = cur.rowcount > 0
    if not ok:
        raise HTTPException(status_code=404, detail="User not found.")
    add_audit_log(
        admin["id"], "GLOBAL_BAN", f"user:{user_id}", f"Banned user {user_id}: {payload.reason}"
    )
    return {"success": True}


@router.post("/admin/users/{user_id}/unban")
async def admin_unban_user(
    user_id: int,
    admin: dict = Depends(require_admin),
):
    if not unban_user(user_id):
        raise HTTPException(status_code=404, detail="User not found.")
    add_audit_log(admin["id"], "GLOBAL_UNBAN", f"user:{user_id}", f"Unbanned user {user_id}")
    return {"success": True}


@router.delete("/admin/users/{user_id}")
async def admin_delete_user(
    user_id: int,
    admin: dict = Depends(require_admin),
):
    if int(user_id) == int(admin["id"]):
        raise HTTPException(status_code=400, detail="You cannot delete your own admin account.")
    if not delete_user(user_id):
        raise HTTPException(status_code=404, detail="User not found.")
    add_audit_log(admin["id"], "USER_DELETE", f"user:{user_id}", f"Deleted user {user_id}")
    return {"success": True}


# --- Moderation Reports ---

@router.get("/admin/reports")
async def admin_get_reports(_admin: dict = Depends(require_admin)):
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT r.id, r.reporter_id, u1.name as reporter_name,
                   r.reported_id, u2.name as reported_name,
                   r.channel_id, COALESCE(c.name, r.channel_id) as channel_name,
                   r.reason, r.status, r.timestamp
            FROM reported_users r
            LEFT JOIN users u1 ON r.reporter_id = u1.id
            LEFT JOIN users u2 ON r.reported_id = u2.id
            LEFT JOIN channels c ON r.channel_id = c.id
            WHERE r.status = 'pending' OR r.status IS NULL
            ORDER BY r.timestamp DESC
            """
        ).fetchall()
    return {"reports": [dict(r) for r in rows]}


@router.post("/admin/reports/{report_id}/dismiss")
async def admin_dismiss_report(
    report_id: int,
    admin: dict = Depends(require_admin),
):
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE reported_users SET status = 'dismissed' WHERE id = ?", (report_id,)
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Report not found.")
    add_audit_log(admin["id"], "REPORT_DISMISS", f"report:{report_id}", "Dismissed report")
    return {"success": True}


@router.post("/admin/reports/{report_id}/resolve")
async def admin_resolve_report(
    report_id: int,
    admin: dict = Depends(require_admin),
):
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE reported_users SET status = 'resolved' WHERE id = ?", (report_id,)
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Report not found.")
    add_audit_log(admin["id"], "REPORT_RESOLVE", f"report:{report_id}", "Resolved report")
    return {"success": True}


# --- Audit Logs ---

@router.get("/admin/logs")
@router.get("/api/audit-logs")
async def admin_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    _admin: dict = Depends(require_admin),
):
    return {"logs": get_audit_logs(limit=limit)}


# --- CMS Content ---

@router.get("/admin/cms")
async def admin_list_cms(
    type: Optional[str] = None,
    _admin: dict = Depends(require_admin),
):
    return {"content": get_content(content_type=type)}


@router.post("/admin/cms")
async def admin_create_cms(
    payload: ContentPayload,
    admin: dict = Depends(require_admin),
):
    created = add_content(
        title=payload.title,
        body=payload.body,
        content_type=payload.type,
        author_id=admin["id"],
        status=payload.status,
    )
    add_audit_log(admin["id"], "CMS_CREATE", f"content:{created['id']}", payload.title)
    return {"success": True, "item": created}


@router.put("/admin/cms/{content_id}")
async def admin_update_cms(
    content_id: int,
    payload: ContentPayload,
    admin: dict = Depends(require_admin),
):
    if not update_content(
        content_id, payload.title, payload.body, payload.status, payload.type
    ):
        raise HTTPException(status_code=404, detail="Content not found.")
    add_audit_log(admin["id"], "CMS_UPDATE", f"content:{content_id}", payload.title)
    return {"success": True}


@router.delete("/admin/cms/{content_id}")
async def admin_delete_cms(
    content_id: int,
    admin: dict = Depends(require_admin),
):
    if not delete_content(content_id):
        raise HTTPException(status_code=404, detail="Content not found.")
    add_audit_log(admin["id"], "CMS_DELETE", f"content:{content_id}", "Deleted content")
    return {"success": True}


# --- Media Library ---

@router.get("/admin/media")
async def admin_list_media(_admin: dict = Depends(require_admin)):
    return {"media": get_media()}


@router.post("/admin/media")
async def admin_upload_media(
    request: Request,
    file: UploadFile = File(...),
    admin: dict = Depends(require_admin),
):
    content = await file.read()
    try:
        safe_filename = validate_upload(file.filename, file.content_type, content)
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    (UPLOAD_DIR / safe_filename).write_bytes(content)

    url = f"{resolve_base_url(request)}/uploads/{safe_filename}"
    item = add_media(
        filename=os.path.basename(file.filename or safe_filename),
        url=url,
        file_type=file.content_type or "application/octet-stream",
        size=len(content),
        uploader_id=admin["id"],
    )
    add_audit_log(admin["id"], "MEDIA_UPLOAD", f"media:{item['id']}", safe_filename)
    return {"success": True, "media": item}


@router.delete("/admin/media/{media_id}")
async def admin_delete_media(
    media_id: int,
    admin: dict = Depends(require_admin),
):
    item = get_media_by_id(media_id)
    if not item:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    delete_media(media_id)
    # Remove file from disk safely if it lives in UPLOAD_DIR
    url_tail = os.path.basename(item.get("url") or "")
    candidate = (UPLOAD_DIR / url_tail).resolve()
    try:
        if candidate.is_file() and UPLOAD_DIR.resolve() in candidate.parents:
            candidate.unlink()
    except OSError:
        pass
    add_audit_log(admin["id"], "MEDIA_DELETE", f"media:{media_id}", item["filename"])
    return {"success": True}


# --- Site Settings ---

@router.get("/admin/settings")
async def admin_get_settings(_admin: dict = Depends(require_admin)):
    return get_site_settings()


@router.put("/admin/settings")
async def admin_update_settings(
    payload: SiteSettingsPayload,
    admin: dict = Depends(require_admin),
):
    update_site_settings(branding=payload.branding, config=payload.config)
    add_audit_log(admin["id"], "SETTINGS_UPDATE", "site_settings", "Updated site settings")
    return {"success": True}


# --- System Monitor ---

@router.get("/admin/monitor")
async def admin_monitor(_admin: dict = Depends(require_admin)):
    t0 = time.perf_counter()
    with db.connect() as conn:
        conn.execute("SELECT 1").fetchone()
    db_latency_ms = round((time.perf_counter() - t0) * 1000, 2)

    cpu_percent = 0.0
    cpu_cores = os.cpu_count() or 1
    try:
        import psutil  # type: ignore

        cpu_percent = round(psutil.cpu_percent(interval=None), 1)
    except ImportError:
        cpu_percent = 0.0

    total_reqs = METRICS["requests"]
    err_rate = round((METRICS["errors"] / total_reqs) * 100, 2) if total_reqs else 0.0
    return {
        "cpu": {
            "percent": cpu_percent,
            "cores": cpu_cores,
            "history": [cpu_percent] * 12,
        },
        "db": {
            "latency": db_latency_ms,
            "rpm": total_reqs,
            "load": min(100, int(db_latency_ms * 5)),
            "nodes": 1,
        },
        "network": {
            "throughput": 0,
            "nodes_online": 1,
            "load": min(100, total_reqs % 100),
            "ping": db_latency_ms,
        },
        "system": {
            "uptime": _format_uptime(time.time() - APP_STARTED_AT),
            "temp": 0,
            "requests": total_reqs,
            "error_rate": err_rate,
        },
    }


# --- Locations (only opted-in users) ---

@router.get("/admin/locations")
async def admin_locations(
    minutes: int = Query(default=60, ge=1, le=1440),
    _admin: dict = Depends(require_admin),
):
    return {"locations": get_active_user_locations(minutes=minutes)}


# --- Admin Profile ---

@router.post("/api/admin/profile")
async def admin_update_profile(
    payload: AdminProfileUpdate,
    admin: dict = Depends(require_admin),
):
    # Always update the authenticated admin's own account, ignoring spoofed user_id
    ok = update_user_credentials(admin["id"], payload.email, payload.password)
    if not ok:
        raise HTTPException(status_code=400, detail="Failed to update admin profile.")
    add_audit_log(admin["id"], "ADMIN_PROFILE_UPDATE", f"user:{admin['id']}", payload.email)
    return {"success": True}


# --- AI Evolution Center ---

@router.get("/api/evolution/proposals")
async def evolution_proposals(_admin: dict = Depends(require_admin)):
    return await evolution_engine.get_evolution_proposals()


@router.post("/api/evolution/apply/{proposal_id}")
async def evolution_apply(
    proposal_id: str,
    admin: dict = Depends(require_admin),
):
    add_audit_log(admin["id"], "EVOLUTION_QUEUE", proposal_id, "Queued modernization proposal")
    return evolution_engine.mark_applied(proposal_id)
