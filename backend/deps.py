"""Shared FastAPI dependencies: authentication, RBAC, metrics, and WebSockets."""

from __future__ import annotations

import logging
import time
from collections import defaultdict
from typing import Any, Optional

from fastapi import Depends, HTTPException, Request, WebSocket, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from database_simple import get_user_by_id
from security import decode_access_token

logger = logging.getLogger("elderly_guardian.deps")

_bearer = HTTPBearer(auto_error=False)

# Lightweight in-memory process metrics for /admin/monitor
APP_STARTED_AT = time.time()
METRICS: dict[str, int] = {"requests": 0, "errors": 0}


def extract_user_from_token(token: Optional[str]) -> Optional[dict[str, Any]]:
    if not token:
        return None
    payload = decode_access_token(token)
    if not payload:
        return None
    try:
        user_id = int(payload["sub"])
    except (TypeError, ValueError):
        return None
    user = get_user_by_id(user_id)
    if not user:
        return None
    if user.get("banned_until"):
        return None
    return user


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> dict[str, Any]:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    user = extract_user_from_token(credentials.credentials)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
        )
    return user


async def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> Optional[dict[str, Any]]:
    if not credentials or credentials.scheme.lower() != "bearer":
        return None
    return extract_user_from_token(credentials.credentials)


async def require_admin(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    if (current_user.get("role") or "").lower() not in {"admin", "staff"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required.",
        )
    return current_user


def ensure_owner_or_admin(current_user: dict[str, Any], target_user_id: int) -> None:
    is_admin = (current_user.get("role") or "").lower() in {"admin", "staff"}
    if not is_admin and int(current_user["id"]) != int(target_user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this resource.",
        )


def resolve_base_url(request: Request) -> str:
    return str(request.base_url).rstrip("/")


class ChatConnectionManager:
    """In-memory WebSocket connection hub for real-time community chat updates."""

    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, channel_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self._rooms[channel_id].add(ws)

    def disconnect(self, channel_id: str, ws: WebSocket) -> None:
        self._rooms[channel_id].discard(ws)
        if not self._rooms[channel_id]:
            self._rooms.pop(channel_id, None)

    async def broadcast(self, channel_id: str, event: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in list(self._rooms.get(channel_id, ())):
            try:
                await ws.send_json(event)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(channel_id, ws)


ws_manager = ChatConnectionManager()
