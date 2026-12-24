"""Security utilities: password hashing, HS256 JWT tokens, and upload validation.

Uses only the Python standard library so authentication works cleanly across
environments without requiring compiled native extensions.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
import uuid
from pathlib import Path
from typing import Any

from config import (
    ALLOWED_UPLOAD_EXTENSIONS,
    ALLOWED_UPLOAD_MIME_PREFIXES,
    JWT_EXPIRE_MINUTES,
    JWT_SECRET,
    MAX_UPLOAD_BYTES,
)

# ---------------------------------------------------------------------------
# Password hashing (scrypt with PBKDF2-HMAC-SHA256 fallback)
# ---------------------------------------------------------------------------

_SCRYPT_N = 2**14
_SCRYPT_R = 8
_SCRYPT_P = 1
_PBKDF2_ITERATIONS = 260_000


def _b64encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def hash_password(password: str) -> str:
    """Hash a plaintext password using a salted KDF."""
    salt = secrets.token_bytes(16)
    if hasattr(hashlib, "scrypt"):
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=_SCRYPT_N,
            r=_SCRYPT_R,
            p=_SCRYPT_P,
            dklen=32,
        )
        return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_b64encode(salt)}${_b64encode(derived)}"

    derived = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, _PBKDF2_ITERATIONS, dklen=32
    )
    return f"pbkdf2_sha256${_PBKDF2_ITERATIONS}${_b64encode(salt)}${_b64encode(derived)}"


def is_hashed_password(stored: str | None) -> bool:
    """Return True if the stored value uses one of our KDF formats."""
    if not stored:
        return False
    return stored.startswith(("scrypt$", "pbkdf2_sha256$"))


def verify_password(password: str, stored: str | None) -> bool:
    """Verify a password against a stored hash (or legacy plaintext value)."""
    if not stored or not password:
        return False

    try:
        if stored.startswith("scrypt$"):
            _, n_s, r_s, p_s, salt_s, expected_s = stored.split("$", 5)
            derived = hashlib.scrypt(
                password.encode("utf-8"),
                salt=_b64decode(salt_s),
                n=int(n_s),
                r=int(r_s),
                p=int(p_s),
                dklen=len(_b64decode(expected_s)),
            )
            return hmac.compare_digest(_b64encode(derived), expected_s)

        if stored.startswith("pbkdf2_sha256$"):
            _, iters_s, salt_s, expected_s = stored.split("$", 3)
            derived = hashlib.pbkdf2_hmac(
                "sha256",
                password.encode("utf-8"),
                _b64decode(salt_s),
                int(iters_s),
                dklen=len(_b64decode(expected_s)),
            )
            return hmac.compare_digest(_b64encode(derived), expected_s)
    except (ValueError, TypeError):
        return False

    # Constant-time comparison for legacy plaintext rows (upgraded on successful login)
    return hmac.compare_digest(password.encode("utf-8"), stored.encode("utf-8"))


# ---------------------------------------------------------------------------
# JWT tokens (RFC 7519 HS256)
# ---------------------------------------------------------------------------

def create_access_token(
    user_id: int,
    role: str = "user",
    expires_minutes: int | None = None,
    secret: str | None = None,
) -> str:
    """Create a signed HS256 JWT access token."""
    now = int(time.time())
    ttl = (expires_minutes if expires_minutes is not None else JWT_EXPIRE_MINUTES) * 60
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": now + ttl,
        "jti": secrets.token_hex(8),
    }

    header_b64 = _b64encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(
        (secret or JWT_SECRET).encode("utf-8"), signing_input, hashlib.sha256
    ).digest()
    return f"{header_b64}.{payload_b64}.{_b64encode(sig)}"


def decode_access_token(token: str, secret: str | None = None) -> dict[str, Any] | None:
    """Validate and decode an HS256 JWT. Returns payload dict or None if invalid/expired."""
    if not token or token.count(".") != 2:
        return None
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        header = json.loads(_b64decode(header_b64).decode("utf-8"))
        if header.get("alg") != "HS256":
            return None

        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(
            (secret or JWT_SECRET).encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        if not hmac.compare_digest(_b64encode(expected_sig), sig_b64):
            return None

        payload = json.loads(_b64decode(payload_b64).decode("utf-8"))
        exp = payload.get("exp")
        if not isinstance(exp, (int, float)) or exp < time.time():
            return None
        if "sub" not in payload:
            return None
        return payload
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Upload validation
# ---------------------------------------------------------------------------

class UploadValidationError(ValueError):
    """Raised when an uploaded file fails security validation."""


def validate_upload(
    filename: str | None,
    content_type: str | None,
    content: bytes,
    allowed_extensions: frozenset[str] = ALLOWED_UPLOAD_EXTENSIONS,
    max_bytes: int = MAX_UPLOAD_BYTES,
) -> str:
    """Validate file metadata and contents, returning a safe UUID-based filename."""
    if not content:
        raise UploadValidationError("Uploaded file is empty.")
    if len(content) > max_bytes:
        raise UploadValidationError(
            f"File exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB."
        )

    safe_name = os.path.basename(filename or "upload.bin")
    ext = Path(safe_name).suffix.lower()
    if ext not in allowed_extensions:
        raise UploadValidationError(
            f"Unsupported file type '{ext or 'unknown'}'. "
            f"Allowed: {', '.join(sorted(allowed_extensions))}"
        )

    mime = (content_type or "").lower()
    if mime and not mime.startswith(ALLOWED_UPLOAD_MIME_PREFIXES):
        raise UploadValidationError(f"Unsupported MIME type '{mime}'.")

    # Lightweight magic-byte verification for common image/pdf types
    if ext == ".png" and not content.startswith(b"\x89PNG\r\n\x1a\n"):
        raise UploadValidationError("File content does not match PNG signature.")
    if ext in {".jpg", ".jpeg"} and not content.startswith(b"\xff\xd8\xff"):
        raise UploadValidationError("File content does not match JPEG signature.")
    if ext == ".gif" and not content.startswith((b"GIF87a", b"GIF89a")):
        raise UploadValidationError("File content does not match GIF signature.")
    if ext == ".pdf" and not content.startswith(b"%PDF-"):
        raise UploadValidationError("File content does not match PDF signature.")

    return f"{uuid.uuid4().hex}{ext}"


def sanitize_postgrest_value(value: str) -> str:
    """Strip PostgREST filter delimiters to prevent `.or_()` filter injection."""
    return "".join(ch for ch in value if ch not in ",()\"'\\")
