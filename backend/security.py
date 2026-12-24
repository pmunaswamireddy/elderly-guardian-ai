"""Zero-dependency password hashing helpers for Elderly Guardian AI.

Uses Python stdlib scrypt (with PBKDF2-HMAC-SHA256 fallback) and constant-time
comparison. Legacy plaintext rows are supported for seamless migration on login.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets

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
    """Hash a plaintext password using a per-user random salt."""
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
    if not stored:
        return False
    return stored.startswith(("scrypt$", "pbkdf2_sha256$"))


def verify_password(password: str, stored: str | None) -> bool:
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

    return hmac.compare_digest(password.encode("utf-8"), stored.encode("utf-8"))
