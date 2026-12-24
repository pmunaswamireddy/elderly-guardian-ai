"""Pydantic request/response schemas for Elderly Guardian AI API."""

from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, Field


# --- Auth & User ---

class UserRegister(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    phone: str = ""


class UserLogin(BaseModel):
    name_or_email: str = Field(..., min_length=1, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class UserSettings(BaseModel):
    """Partial-update settings model; omitted fields are left untouched."""

    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    preferred_language: Optional[str] = None
    voice_enabled: Optional[bool] = None
    ai_enabled: Optional[bool] = None
    voice_reminders_enabled: Optional[bool] = None
    ai_language: Optional[str] = None
    preferred_voice_uri: Optional[str] = None
    ai_always_active: Optional[bool] = None
    ai_voice_model: Optional[str] = None
    ai_voice_pitch: Optional[float] = None
    ai_voice_clarity: Optional[float] = None
    location_sharing_enabled: Optional[bool] = None
    simple_mode: Optional[bool] = None


class LocationUpdate(BaseModel):
    user_id: Optional[int] = None
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class RoleUpdate(BaseModel):
    role: str = Field(..., pattern="^(user|staff|moderator|admin)$")


class AvatarUpdate(BaseModel):
    avatar_url: str = Field(..., max_length=1024)


class AdminProfileUpdate(BaseModel):
    user_id: Optional[int] = None
    email: str = Field(..., min_length=3, max_length=255)
    password: Optional[str] = Field(default=None, min_length=6, max_length=128)


# --- Health ---

class MedicinePayload(BaseModel):
    id: Optional[int] = None
    name: str = Field(..., min_length=1, max_length=200)
    dosage: str = Field(..., min_length=1, max_length=120)
    time: str = Field(..., min_length=1, max_length=20)
    after_meal: bool = False
    end_date: Optional[str] = None
    frequency: str = "daily"
    taken: bool = False
    user_id: Optional[int] = None


class VitalsPayload(BaseModel):
    user_id: Optional[int] = None
    bp_systolic: int = Field(..., ge=0, le=350)
    bp_diastolic: int = Field(..., ge=0, le=250)
    sugar_level: int = Field(..., ge=0, le=1000)
    heart_rate: int = Field(..., ge=0, le=300)
    notes: str = ""


class AppointmentPayload(BaseModel):
    user_id: Optional[int] = None
    doctor_name: str = Field(..., min_length=1, max_length=200)
    date: str = Field(..., min_length=1, max_length=32)
    time: str = Field(..., min_length=1, max_length=32)
    reason: str = ""


# --- AI & Speech ---

class VoiceCommand(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    user_id: Optional[int] = None
    language: str = "en"


class SpeechRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    language: str = "en"
    user_id: Optional[int] = None


# --- Community & DMs ---

class ChannelCreate(BaseModel):
    id: str = Field(..., min_length=1, max_length=64, pattern="^[a-zA-Z0-9_-]+$")
    name: str = Field(..., min_length=1, max_length=120)
    read_only: bool = False


class ChannelUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    read_only: bool = False


class WhitelistRequest(BaseModel):
    user_id: int


class RoleAssignment(BaseModel):
    user_id: int
    role: str = Field(..., pattern="^(owner|moderator|member)$")


class ChatMessagePayload(BaseModel):
    user_id: Optional[int] = None
    message: str = Field(..., max_length=4000)
    channel: str = "general"
    reply_to_id: Optional[int] = None
    attachment_url: Optional[str] = None
    attachment_type: Optional[str] = None


class MessageEdit(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    user_id: Optional[int] = None


class DMMessagePayload(BaseModel):
    message: str = Field(..., max_length=4000)
    attachment_url: Optional[str] = None
    attachment_type: Optional[str] = None


class ClearDMPayload(BaseModel):
    user_id: Optional[int] = None
    other_id: int


class ChannelBanPayload(BaseModel):
    user_id: int
    reason: str = "No reason provided"
    banned_by: Optional[int] = None


class ReportCreatePayload(BaseModel):
    reporter_id: Optional[int] = None
    reported_id: int
    channel_id: Optional[str] = None
    reason: str = Field(..., min_length=1, max_length=1000)


class DMReportPayload(BaseModel):
    reporter_id: Optional[int] = None
    reason: str = "Inappropriate content in DM"


# --- Admin ---

class BanPayload(BaseModel):
    days: Optional[int] = Field(default=None, ge=1, le=3650)
    reason: str = "Violating community guidelines"
    banned_by: Optional[int] = None
    admin_id: Optional[int] = None


class ContentPayload(BaseModel):
    title: str = Field(..., min_length=1, max_length=300)
    body: str = Field(..., min_length=1)
    type: str = "article"
    status: str = "published"
    author_id: Optional[int] = None


class SiteSettingsPayload(BaseModel):
    branding: Optional[dict[str, Any]] = None
    config: Optional[dict[str, Any]] = None
