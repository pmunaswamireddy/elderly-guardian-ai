"""Centralized environment-driven configuration for Elderly Guardian AI backend."""

from __future__ import annotations

import logging
import os
import secrets
from pathlib import Path

try:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parent / ".env")
except ImportError:
    pass

logger = logging.getLogger("elderly_guardian.config")

BASE_DIR = Path(__file__).resolve().parent


def _parse_csv(raw: str, default: list[str]) -> list[str]:
    if not raw or not raw.strip():
        return default
    return [item.strip() for item in raw.split(",") if item.strip()]


ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development").lower()
HOST: str = os.getenv("HOST", "0.0.0.0")
PORT: int = int(os.getenv("PORT", "8004"))

DATABASE_PATH: str = os.getenv(
    "DATABASE_PATH", str(BASE_DIR / "elderly_guardian.db")
)

# API keys — never hardcode secrets in source
GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "").strip()
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()

# JWT signing secret
_env_jwt_secret = os.getenv("JWT_SECRET", "").strip()
if _env_jwt_secret:
    JWT_SECRET: str = _env_jwt_secret
elif ENVIRONMENT == "production":
    raise RuntimeError(
        "JWT_SECRET environment variable must be set when ENVIRONMENT=production."
    )
else:
    # Ephemeral secret for local dev when JWT_SECRET is omitted (tokens reset on restart)
    JWT_SECRET = secrets.token_urlsafe(48)
    logger.warning(
        "JWT_SECRET is not set; using an ephemeral development secret. "
        "Set JWT_SECRET in backend/.env for persistent sessions."
    )

JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "720"))

# Bootstrap admin account (only created if no admin exists; never resets existing passwords)
ADMIN_EMAIL: str = os.getenv("ADMIN_EMAIL", "admin@elderlyguardian.com").strip()
ADMIN_INITIAL_PASSWORD: str = os.getenv("ADMIN_INITIAL_PASSWORD", "").strip()

# CORS allowlist
DEFAULT_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
    "https://frontend-nine-dusky-21.vercel.app",
]
CORS_ORIGINS: list[str] = _parse_csv(os.getenv("CORS_ORIGINS", ""), DEFAULT_ORIGINS)

# File uploads
UPLOAD_DIR: Path = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads")))
MAX_UPLOAD_BYTES: int = int(os.getenv("MAX_UPLOAD_MB", "10")) * 1024 * 1024
ALLOWED_UPLOAD_EXTENSIONS: frozenset[str] = frozenset(
    {".png", ".jpg", ".jpeg", ".gif", ".webp", ".pdf", ".mp3", ".wav", ".ogg", ".webm"}
)
ALLOWED_IMAGE_EXTENSIONS: frozenset[str] = frozenset(
    {".png", ".jpg", ".jpeg", ".gif", ".webp"}
)
ALLOWED_UPLOAD_MIME_PREFIXES: tuple[str, ...] = (
    "image/",
    "audio/",
    "application/pdf",
)

# Supabase (optional)
SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", "").strip()
