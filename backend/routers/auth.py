"""Authentication, profile settings, and opt-in location endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from database_simple import (
    add_audit_log,
    authenticate_user,
    create_user,
    get_user_by_id,
    update_user_location,
    update_user_settings,
)
from deps import ensure_owner_or_admin, get_current_user
from schemas import LocationUpdate, UserLogin, UserRegister, UserSettings
from security import create_access_token

router = APIRouter()


@router.post("/api/signup")
async def signup(payload: UserRegister):
    new_user = create_user(
        name=payload.name,
        email=payload.email,
        password=payload.password,
        phone=payload.phone,
        role="user",
    )
    if not new_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists.",
        )
    token = create_access_token(new_user["id"], new_user.get("role", "user"))
    add_audit_log(new_user["id"], "SIGNUP", "users", f"Registered {new_user['email']}")
    return {"success": True, "user": new_user, "access_token": token, "token_type": "bearer"}


@router.post("/api/login")
async def login(payload: UserLogin):
    user = authenticate_user(payload.name_or_email, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials.",
        )
    if user.get("banned_until"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is suspended: {user.get('ban_reason') or 'Contact support.'}",
        )
    token = create_access_token(user["id"], user.get("role", "user"))
    add_audit_log(user["id"], "LOGIN", "auth", f"Signed in as {user['email']}")
    return {"success": True, "user": user, "access_token": token, "token_type": "bearer"}


@router.get("/api/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return {"success": True, "user": current_user}


@router.put("/api/settings/{user_id}")
async def update_settings(
    user_id: int,
    settings: UserSettings,
    current_user: dict = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, user_id)
    partial_data = settings.model_dump(exclude_unset=True)
    if not update_user_settings(user_id, partial_data):
        raise HTTPException(status_code=404, detail="User not found.")
    updated_user = get_user_by_id(user_id)
    return {"success": True, "user": updated_user}


@router.post("/api/location")
async def post_location(
    payload: LocationUpdate,
    current_user: dict = Depends(get_current_user),
):
    target_user_id = current_user["id"]
    if not current_user.get("location_sharing_enabled"):
        return {
            "success": False,
            "detail": "Location sharing is disabled in user settings.",
        }
    update_user_location(target_user_id, payload.latitude, payload.longitude)
    return {"success": True}
