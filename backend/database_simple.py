"""Lightweight, hardened SQLite data layer for Elderly Guardian AI.

Key improvements over legacy implementation:
- Context-managed connections (no leaks) with WAL mode, busy_timeout, and foreign_keys=ON
- Salted password hashing (scrypt/PBKDF2) with transparent upgrade of legacy plaintext rows
- Partial-update semantics for user settings (omitted fields are never wiped)
- sqlite3.Row mapping (eliminates fragile hardcoded column-index bugs)
- Consistent UTC timestamps across Python and SQLite
- No unconditional admin password reset on import
"""

from __future__ import annotations

import json
import logging
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterator, List, Optional

from config import ADMIN_EMAIL, ADMIN_INITIAL_PASSWORD, DATABASE_PATH
from security import hash_password, is_hashed_password, verify_password

logger = logging.getLogger("elderly_guardian.db")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_now_str() -> str:
    return utc_now().strftime("%Y-%m-%d %H:%M:%S")


def utc_today_str() -> str:
    return utc_now().strftime("%Y-%m-%d")


_ALLOWED_SETTING_COLUMNS = frozenset(
    {
        "emergency_contact_name",
        "emergency_contact_phone",
        "preferred_language",
        "voice_enabled",
        "ai_enabled",
        "voice_reminders_enabled",
        "ai_language",
        "preferred_voice_uri",
        "ai_always_active",
        "ai_voice_model",
        "ai_voice_pitch",
        "ai_voice_clarity",
        "location_sharing_enabled",
        "simple_mode",
    }
)

_BOOL_SETTING_COLUMNS = frozenset(
    {
        "voice_enabled",
        "ai_enabled",
        "voice_reminders_enabled",
        "ai_always_active",
        "location_sharing_enabled",
        "simple_mode",
    }
)

_FLOAT_SETTING_COLUMNS = frozenset({"ai_voice_pitch", "ai_voice_clarity"})

_PUBLIC_USER_COLUMNS = (
    "id",
    "name",
    "email",
    "phone",
    "role",
    "banned_until",
    "ban_reason",
    "preferred_language",
    "emergency_contact_name",
    "emergency_contact_phone",
    "voice_enabled",
    "ai_enabled",
    "voice_reminders_enabled",
    "ai_language",
    "preferred_voice_uri",
    "ai_always_active",
    "ai_voice_model",
    "ai_voice_pitch",
    "ai_voice_clarity",
    "avatar_url",
    "location_sharing_enabled",
    "simple_mode",
    "created_at",
)


def _format_user_row(row: sqlite3.Row) -> Dict[str, Any]:
    keys = set(row.keys())
    data: Dict[str, Any] = {}
    for col in _PUBLIC_USER_COLUMNS:
        if col in keys:
            val = row[col]
            if col in _BOOL_SETTING_COLUMNS:
                data[col] = bool(val) if val is not None else (
                    False if col == "location_sharing_enabled" else True
                )
            elif col in _FLOAT_SETTING_COLUMNS:
                data[col] = float(val) if val is not None else 1.0
            else:
                data[col] = val

    data.setdefault("emergency_contact_name", "")
    data.setdefault("emergency_contact_phone", "")
    data.setdefault("preferred_language", "en")
    data.setdefault("voice_enabled", True)
    data.setdefault("ai_enabled", True)
    data.setdefault("voice_reminders_enabled", True)
    data.setdefault("ai_language", data.get("preferred_language") or "en")
    data.setdefault("preferred_voice_uri", "")
    data.setdefault("ai_always_active", True)
    data.setdefault("ai_voice_model", "edge-neural")
    data.setdefault("ai_voice_pitch", 1.0)
    data.setdefault("ai_voice_clarity", 0.85)
    data.setdefault("location_sharing_enabled", False)
    data.setdefault("simple_mode", True)
    data.setdefault("avatar_url", None)
    return data


class SimpleDB:
    def __init__(self, db_path: str = DATABASE_PATH):
        self.db_path = db_path
        self.init_database()

    def get_connection(self) -> sqlite3.Connection:
        """Open a configured SQLite connection. Prefer `with db.connect() as conn:`."""
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA busy_timeout=5000")
        conn.execute("PRAGMA foreign_keys=ON")
        return conn

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        """Context-managed SQLite connection with automatic commit/rollback/close."""
        conn = self.get_connection()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _ensure_column(
        self, cursor: sqlite3.Cursor, table: str, column: str, definition: str
    ) -> None:
        cursor.execute(f"PRAGMA table_info({table})")
        existing = {info[1] for info in cursor.fetchall()}
        if column not in existing:
            cursor.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
            logger.info("DB migration: added %s.%s", table, column)

    def init_database(self) -> None:
        """Initialize all tables, defensive migrations, default channels, and indexes."""
        with self.connect() as conn:
            cursor = conn.cursor()

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT UNIQUE,
                    password TEXT NOT NULL,
                    phone TEXT,
                    role TEXT DEFAULT 'user',
                    banned_until TEXT,
                    ban_reason TEXT,
                    preferred_language TEXT DEFAULT 'en',
                    emergency_contact_name TEXT,
                    emergency_contact_phone TEXT,
                    voice_enabled INTEGER DEFAULT 1,
                    ai_enabled INTEGER DEFAULT 1,
                    voice_reminders_enabled INTEGER DEFAULT 1,
                    ai_language TEXT DEFAULT 'en',
                    preferred_voice_uri TEXT,
                    ai_always_active INTEGER DEFAULT 1,
                    ai_voice_model TEXT DEFAULT 'edge-neural',
                    ai_voice_pitch REAL DEFAULT 1.0,
                    ai_voice_clarity REAL DEFAULT 0.85,
                    avatar_url TEXT,
                    location_sharing_enabled INTEGER DEFAULT 0,
                    simple_mode INTEGER DEFAULT 1,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
                """
            )

            # Defensive migrations for older SQLite databases
            for col, col_def in (
                ("role", "TEXT DEFAULT 'user'"),
                ("banned_until", "TEXT"),
                ("ban_reason", "TEXT"),
                ("preferred_language", "TEXT DEFAULT 'en'"),
                ("emergency_contact_name", "TEXT"),
                ("emergency_contact_phone", "TEXT"),
                ("voice_enabled", "INTEGER DEFAULT 1"),
                ("ai_enabled", "INTEGER DEFAULT 1"),
                ("voice_reminders_enabled", "INTEGER DEFAULT 1"),
                ("ai_language", "TEXT DEFAULT 'en'"),
                ("preferred_voice_uri", "TEXT"),
                ("ai_always_active", "INTEGER DEFAULT 1"),
                ("ai_voice_model", "TEXT DEFAULT 'edge-neural'"),
                ("ai_voice_pitch", "REAL DEFAULT 1.0"),
                ("ai_voice_clarity", "REAL DEFAULT 0.85"),
                ("avatar_url", "TEXT"),
                ("location_sharing_enabled", "INTEGER DEFAULT 0"),
                ("simple_mode", "INTEGER DEFAULT 1"),
            ):
                self._ensure_column(cursor, "users", col, col_def)

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS medicines (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    name TEXT NOT NULL,
                    dosage TEXT NOT NULL,
                    time TEXT NOT NULL,
                    after_meal INTEGER DEFAULT 0,
                    taken INTEGER DEFAULT 0,
                    frequency TEXT DEFAULT 'daily',
                    end_date TEXT,
                    last_taken_at TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
                )
                """
            )
            self._ensure_column(cursor, "medicines", "end_date", "TEXT")
            self._ensure_column(
                cursor, "medicines", "frequency", "TEXT DEFAULT 'daily'"
            )
            self._ensure_column(cursor, "medicines", "last_taken_at", "TEXT")

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS medicine_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    medicine_id INTEGER,
                    medicine_name TEXT,
                    status TEXT DEFAULT 'taken',
                    taken_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
                    FOREIGN KEY (medicine_id) REFERENCES medicines (id) ON DELETE SET NULL
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS appointments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    doctor_name TEXT NOT NULL,
                    date TEXT NOT NULL,
                    time TEXT NOT NULL,
                    reason TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS vitals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    bp_systolic INTEGER,
                    bp_diastolic INTEGER,
                    sugar_level INTEGER,
                    heart_rate INTEGER,
                    notes TEXT,
                    recorded_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS content (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    body TEXT NOT NULL,
                    type TEXT DEFAULT 'article',
                    author_id INTEGER,
                    status TEXT DEFAULT 'published',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE SET NULL
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS media (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    filename TEXT NOT NULL,
                    url TEXT NOT NULL,
                    file_type TEXT,
                    size INTEGER,
                    uploader_id INTEGER,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (uploader_id) REFERENCES users (id) ON DELETE SET NULL
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    action TEXT NOT NULL,
                    resource TEXT,
                    details TEXT,
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
                )
                """
            )
            self._ensure_column(cursor, "audit_logs", "resource", "TEXT")

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS site_settings (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    branding_json TEXT DEFAULT '{}',
                    system_config_json TEXT DEFAULT '{}',
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS channels (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    type TEXT DEFAULT 'text',
                    is_protected INTEGER DEFAULT 0,
                    read_only INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            self._ensure_column(cursor, "channels", "read_only", "INTEGER DEFAULT 0")

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS chat_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    message TEXT NOT NULL,
                    channel TEXT DEFAULT 'general',
                    reply_to_id INTEGER,
                    attachment_url TEXT,
                    attachment_type TEXT,
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
                    is_deleted INTEGER DEFAULT 0,
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
                )
                """
            )
            self._ensure_column(cursor, "chat_messages", "is_deleted", "INTEGER DEFAULT 0")
            self._ensure_column(
                cursor, "chat_messages", "channel", "TEXT DEFAULT 'general'"
            )
            self._ensure_column(cursor, "chat_messages", "reply_to_id", "INTEGER")
            self._ensure_column(cursor, "chat_messages", "attachment_url", "TEXT")
            self._ensure_column(cursor, "chat_messages", "attachment_type", "TEXT")

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS channel_whitelist (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    channel_id TEXT NOT NULL,
                    user_id INTEGER NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (channel_id) REFERENCES channels (id) ON DELETE CASCADE,
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
                    UNIQUE(channel_id, user_id)
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS channel_roles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    channel_id TEXT NOT NULL,
                    user_id INTEGER NOT NULL,
                    role TEXT NOT NULL DEFAULT 'member',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (channel_id) REFERENCES channels (id) ON DELETE CASCADE,
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
                    UNIQUE(channel_id, user_id)
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS channel_bans (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    channel_id TEXT NOT NULL,
                    reason TEXT,
                    banned_by INTEGER,
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS reported_users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    reporter_id INTEGER,
                    reported_id INTEGER,
                    channel_id TEXT,
                    reason TEXT,
                    status TEXT DEFAULT 'pending',
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            self._ensure_column(
                cursor, "reported_users", "status", "TEXT DEFAULT 'pending'"
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS dm_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    sender_id INTEGER NOT NULL,
                    receiver_id INTEGER NOT NULL,
                    message TEXT NOT NULL,
                    attachment_url TEXT,
                    attachment_type TEXT,
                    read INTEGER DEFAULT 0,
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
                    is_deleted INTEGER DEFAULT 0,
                    FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE CASCADE,
                    FOREIGN KEY (receiver_id) REFERENCES users (id) ON DELETE CASCADE
                )
                """
            )
            self._ensure_column(cursor, "dm_messages", "is_deleted", "INTEGER DEFAULT 0")

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS dm_blocks (
                    user_id INTEGER NOT NULL,
                    blocked_id INTEGER NOT NULL,
                    PRIMARY KEY (user_id, blocked_id),
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
                    FOREIGN KEY (blocked_id) REFERENCES users (id) ON DELETE CASCADE
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS user_locations (
                    user_id INTEGER PRIMARY KEY,
                    latitude REAL,
                    longitude REAL,
                    updated_at TEXT,
                    status TEXT DEFAULT 'active',
                    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
                )
                """
            )

            # Seed default channels
            for ch_id, ch_name in (
                ("general", "general-chat"),
                ("medicine", "medicine-help"),
                ("doctors", "ask-a-doctor"),
                ("announcements", "announcements"),
            ):
                cursor.execute(
                    "INSERT OR IGNORE INTO channels (id, name, type, is_protected) VALUES (?, ?, 'text', 1)",
                    (ch_id, ch_name),
                )

            cursor.execute(
                "INSERT OR IGNORE INTO site_settings (id, branding_json, system_config_json) VALUES (1, '{}', '{}')"
            )

            # Indexes for common query paths
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_medicines_user ON medicines(user_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_history_user ON medicine_history(user_id, taken_at)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_vitals_user ON vitals(user_id, recorded_at)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments(user_id, date)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_chat_channel ON chat_messages(channel, timestamp)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_dm_pair ON dm_messages(sender_id, receiver_id, timestamp)")

    def add_history(
        self, user_id: int, medicine_id: int, medicine_name: str, status: str
    ) -> None:
        with self.connect() as conn:
            conn.execute(
                "INSERT INTO medicine_history (user_id, medicine_id, medicine_name, status, taken_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (user_id, medicine_id, medicine_name, status, utc_now_str()),
            )

    def get_history(self, user_id: int, days: int = 60) -> List[Dict[str, Any]]:
        cutoff = (utc_now() - timedelta(days=days)).strftime("%Y-%m-%d %H:%M:%S")
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT id, medicine_id, medicine_name, status, taken_at
                FROM medicine_history
                WHERE user_id = ? AND taken_at >= ?
                ORDER BY taken_at DESC
                """,
                (user_id, cutoff),
            ).fetchall()
            return [dict(row) for row in rows]

    def delete_history_item(self, history_id: int, user_id: Optional[int] = None) -> bool:
        with self.connect() as conn:
            if user_id is not None:
                cur = conn.execute(
                    "DELETE FROM medicine_history WHERE id = ? AND user_id = ?",
                    (history_id, user_id),
                )
            else:
                cur = conn.execute(
                    "DELETE FROM medicine_history WHERE id = ?", (history_id,)
                )
            return cur.rowcount > 0

    def mark_medicine_taken(self, medicine_id: int) -> bool:
        with self.connect() as conn:
            cur = conn.execute(
                "UPDATE medicines SET taken = 1, last_taken_at = ? WHERE id = ?",
                (utc_today_str(), medicine_id),
            )
            return cur.rowcount > 0


# Database singleton
db = SimpleDB()


# ---------------------------------------------------------------------------
# User Management
# ---------------------------------------------------------------------------

def authenticate_user(name_or_email: str, password: str) -> Optional[Dict[str, Any]]:
    """Authenticate by email or name using hashed password verification.

    Transparently upgrades legacy plaintext passwords to salted hashes on login.
    """
    with db.connect() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ? OR name = ?",
            (name_or_email, name_or_email),
        ).fetchone()
        if not row:
            return None

        stored_pw = row["password"]
        if not verify_password(password, stored_pw):
            return None

        # Upgrade legacy plaintext password transparently
        if not is_hashed_password(stored_pw):
            conn.execute(
                "UPDATE users SET password = ? WHERE id = ?",
                (hash_password(password), row["id"]),
            )
            logger.info("Upgraded password hash for user id=%s", row["id"])

        return _format_user_row(row)


def update_user_settings(user_id: int, settings: Dict[str, Any]) -> bool:
    """Safely update ONLY the supplied allowlisted setting fields for a user."""
    updates: Dict[str, Any] = {}
    for key, value in settings.items():
        if key not in _ALLOWED_SETTING_COLUMNS:
            continue
        if key in _BOOL_SETTING_COLUMNS:
            updates[key] = int(bool(value))
        elif key in _FLOAT_SETTING_COLUMNS:
            updates[key] = float(value) if value is not None else 1.0
        else:
            updates[key] = value

    if not updates:
        return True

    assignments = ", ".join(f"{col} = ?" for col in updates)
    params = [*updates.values(), user_id]
    with db.connect() as conn:
        cur = conn.execute(f"UPDATE users SET {assignments} WHERE id = ?", params)
        return cur.rowcount > 0


def get_user_by_id(user_id: int) -> Optional[Dict[str, Any]]:
    with db.connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _format_user_row(row) if row else None


def get_all_users() -> List[Dict[str, Any]]:
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT id, name, email, phone, role, banned_until, ban_reason,
                   preferred_language, avatar_url, created_at
            FROM users
            ORDER BY created_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def create_user(
    name: str, email: str, password: str, phone: str = "", role: str = "user"
) -> Optional[Dict[str, Any]]:
    """Create a new user with a salted password hash."""
    hashed = hash_password(password)
    try:
        with db.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO users (name, email, password, phone, role, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (name.strip(), email.strip().lower(), hashed, phone, role, utc_now_str()),
            )
            user_id = cur.lastrowid
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return _format_user_row(row) if row else None
    except sqlite3.IntegrityError:
        return None


def ban_user(user_id: int, days: int, reason: str) -> bool:
    banned_until = (utc_now() + timedelta(days=days)).isoformat()
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE users SET banned_until = ?, ban_reason = ? WHERE id = ?",
            (banned_until, reason, user_id),
        )
        return cur.rowcount > 0


def unban_user(user_id: int) -> bool:
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE users SET banned_until = NULL, ban_reason = NULL WHERE id = ?",
            (user_id,),
        )
        return cur.rowcount > 0


def delete_user(user_id: int) -> bool:
    """Delete a user and cascade clean their related records."""
    with db.connect() as conn:
        conn.execute("DELETE FROM medicines WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM medicine_history WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM appointments WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM vitals WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM user_locations WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM channel_roles WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM channel_whitelist WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM channel_bans WHERE user_id = ?", (user_id,))
        conn.execute(
            "DELETE FROM dm_messages WHERE sender_id = ? OR receiver_id = ?",
            (user_id, user_id),
        )
        conn.execute(
            "DELETE FROM dm_blocks WHERE user_id = ? OR blocked_id = ?",
            (user_id, user_id),
        )
        conn.execute("DELETE FROM chat_messages WHERE user_id = ?", (user_id,))
        cur = conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        return cur.rowcount > 0


def update_user_language(user_id: int, language: str) -> bool:
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE users SET preferred_language = ? WHERE id = ?",
            (language, user_id),
        )
        return cur.rowcount > 0


def update_user_credentials(user_id: int, email: str, password: Optional[str]) -> bool:
    """Update email and optionally password (hashed)."""
    with db.connect() as conn:
        if password:
            cur = conn.execute(
                "UPDATE users SET email = ?, password = ? WHERE id = ?",
                (email.strip().lower(), hash_password(password), user_id),
            )
        else:
            cur = conn.execute(
                "UPDATE users SET email = ? WHERE id = ?",
                (email.strip().lower(), user_id),
            )
        return cur.rowcount > 0


def init_admin_user() -> None:
    """Seed an admin user ONLY if no admin exists. Never resets an existing password."""
    with db.connect() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ? OR role = 'admin' LIMIT 1",
            (ADMIN_EMAIL,),
        ).fetchone()
        if existing:
            return

        initial_password = ADMIN_INITIAL_PASSWORD or secrets.token_urlsafe(12)
        conn.execute(
            """
            INSERT INTO users (name, email, password, role, created_at)
            VALUES (?, ?, ?, 'admin', ?)
            """,
            ("Administrator", ADMIN_EMAIL.lower(), hash_password(initial_password), utc_now_str()),
        )
        if ADMIN_INITIAL_PASSWORD:
            logger.info("Seeded initial admin account for %s.", ADMIN_EMAIL)
        else:
            logger.warning(
                "Seeded initial admin account '%s' with generated password: %s "
                "(change it immediately or set ADMIN_INITIAL_PASSWORD in backend/.env).",
                ADMIN_EMAIL,
                initial_password,
            )


init_admin_user()


# ---------------------------------------------------------------------------
# Medicines
# ---------------------------------------------------------------------------

def get_medicines(user_id: int = 1) -> List[Dict[str, Any]]:
    today = utc_today_str()
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT id, user_id, name, dosage, time, after_meal, taken,
                   frequency, end_date, last_taken_at
            FROM medicines
            WHERE user_id = ?
            ORDER BY time
            """,
            (user_id,),
        ).fetchall()
        return [
            {
                "id": r["id"],
                "user_id": r["user_id"],
                "name": r["name"],
                "dosage": r["dosage"],
                "time": r["time"],
                "after_meal": bool(r["after_meal"]),
                "taken": r["last_taken_at"] == today,
                "frequency": r["frequency"],
                "end_date": r["end_date"],
                "last_taken_at": r["last_taken_at"],
            }
            for r in rows
        ]


def get_medicine_by_id(medicine_id: int) -> Optional[Dict[str, Any]]:
    with db.connect() as conn:
        row = conn.execute(
            "SELECT * FROM medicines WHERE id = ?", (medicine_id,)
        ).fetchone()
        return dict(row) if row else None


def add_medicine(
    user_id: int,
    name: str,
    dosage: str,
    time: str,
    after_meal: bool,
    frequency: str = "daily",
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    with db.connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO medicines (user_id, name, dosage, time, after_meal, frequency, taken, end_date)
            VALUES (?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (user_id, name, dosage, time, int(after_meal), frequency, end_date),
        )
        return {
            "id": cur.lastrowid,
            "user_id": user_id,
            "name": name,
            "dosage": dosage,
            "time": time,
            "after_meal": after_meal,
            "frequency": frequency,
            "end_date": end_date,
            "taken": False,
        }


def delete_medicine(medicine_id: int) -> bool:
    with db.connect() as conn:
        cur = conn.execute("DELETE FROM medicines WHERE id = ?", (medicine_id,))
        return cur.rowcount > 0


def update_medicine_details(
    medicine_id: int,
    name: str,
    dosage: str,
    time: str,
    after_meal: bool,
    end_date: Optional[str] = None,
) -> bool:
    with db.connect() as conn:
        if end_date is not None:
            cur = conn.execute(
                """
                UPDATE medicines
                SET name = ?, dosage = ?, time = ?, after_meal = ?, end_date = ?
                WHERE id = ?
                """,
                (name, dosage, time, int(after_meal), end_date, medicine_id),
            )
        else:
            cur = conn.execute(
                """
                UPDATE medicines
                SET name = ?, dosage = ?, time = ?, after_meal = ?
                WHERE id = ?
                """,
                (name, dosage, time, int(after_meal), medicine_id),
            )
        return cur.rowcount > 0


def update_medicine(medicine_id: int, taken: bool) -> bool:
    today_str = utc_today_str() if taken else None
    with db.connect() as conn:
        row = conn.execute(
            "SELECT user_id, name FROM medicines WHERE id = ?", (medicine_id,)
        ).fetchone()
        if not row:
            return False

        cur = conn.execute(
            "UPDATE medicines SET taken = ?, last_taken_at = ? WHERE id = ?",
            (int(taken), today_str, medicine_id),
        )
        if taken:
            conn.execute(
                """
                INSERT INTO medicine_history (medicine_id, user_id, medicine_name, status, taken_at)
                VALUES (?, ?, ?, 'taken', ?)
                """,
                (medicine_id, row["user_id"], row["name"], utc_now_str()),
            )
        return cur.rowcount > 0


def mark_medicine_missed(medicine_id: int) -> bool:
    with db.connect() as conn:
        row = conn.execute(
            "SELECT user_id, name FROM medicines WHERE id = ?", (medicine_id,)
        ).fetchone()
        if not row:
            return False

        conn.execute(
            """
            INSERT INTO medicine_history (medicine_id, user_id, medicine_name, status, taken_at)
            VALUES (?, ?, ?, 'missed', ?)
            """,
            (medicine_id, row["user_id"], row["name"], utc_now_str()),
        )
        conn.execute(
            "UPDATE medicines SET last_taken_at = ? WHERE id = ?",
            (utc_today_str(), medicine_id),
        )
        return True


def get_missed_medicines(user_id: int) -> List[Dict[str, Any]]:
    """Calculate missed medicines for the last 7 days using medicine_history."""
    missed: List[Dict[str, Any]] = []
    with db.connect() as conn:
        all_meds = conn.execute(
            "SELECT id, name, dosage, time, frequency FROM medicines WHERE user_id = ?",
            (user_id,),
        ).fetchall()

        for day_offset in range(1, 8):
            check_date = (utc_now() - timedelta(days=day_offset)).strftime("%Y-%m-%d")
            for med in all_meds:
                found = conn.execute(
                    """
                    SELECT 1 FROM medicine_history
                    WHERE medicine_id = ? AND date(taken_at) = ? AND status = 'taken'
                    """,
                    (med["id"], check_date),
                ).fetchone()
                if not found:
                    missed.append(
                        {
                            "name": med["name"],
                            "dosage": med["dosage"],
                            "scheduled_time": f"{check_date} {med['time']}",
                            "status": "Missed",
                        }
                    )
    return missed


def get_untaken_medicines_count(user_id: int = 1) -> int:
    today = utc_today_str()
    with db.connect() as conn:
        row = conn.execute(
            "SELECT COUNT(*) FROM medicines WHERE user_id = ? AND (last_taken_at IS NULL OR last_taken_at != ?)",
            (user_id, today),
        ).fetchone()
        return int(row[0]) if row else 0


# ---------------------------------------------------------------------------
# Appointments
# ---------------------------------------------------------------------------

def get_appointments(user_id: int = 1) -> List[Dict[str, Any]]:
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT id, user_id, doctor_name, date, time, reason
            FROM appointments
            WHERE user_id = ?
            ORDER BY date, time
            """,
            (user_id,),
        ).fetchall()
        return [dict(r) for r in rows]


def get_appointment_by_id(appointment_id: int) -> Optional[Dict[str, Any]]:
    with db.connect() as conn:
        row = conn.execute(
            "SELECT * FROM appointments WHERE id = ?", (appointment_id,)
        ).fetchone()
        return dict(row) if row else None


def add_appointment(
    user_id: int, doctor_name: str, date: str, time: str, reason: str
) -> Dict[str, Any]:
    with db.connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO appointments (user_id, doctor_name, date, time, reason)
            VALUES (?, ?, ?, ?, ?)
            """,
            (user_id, doctor_name, date, time, reason),
        )
        return {
            "id": cur.lastrowid,
            "user_id": user_id,
            "doctor_name": doctor_name,
            "date": date,
            "time": time,
            "reason": reason,
        }


def delete_appointment(appointment_id: int) -> bool:
    with db.connect() as conn:
        cur = conn.execute("DELETE FROM appointments WHERE id = ?", (appointment_id,))
        return cur.rowcount > 0


# ---------------------------------------------------------------------------
# Vitals
# ---------------------------------------------------------------------------

def save_vitals(
    user_id: int,
    bp_systolic: int,
    bp_diastolic: int,
    sugar_level: int,
    heart_rate: int,
    notes: str = "",
) -> bool:
    with db.connect() as conn:
        conn.execute(
            """
            INSERT INTO vitals (user_id, bp_systolic, bp_diastolic, sugar_level, heart_rate, notes, recorded_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, bp_systolic, bp_diastolic, sugar_level, heart_rate, notes, utc_now_str()),
        )
        return True


def get_latest_vitals(user_id: int = 1) -> Optional[Dict[str, Any]]:
    with db.connect() as conn:
        row = conn.execute(
            """
            SELECT bp_systolic, bp_diastolic, sugar_level, heart_rate, notes, recorded_at
            FROM vitals
            WHERE user_id = ?
            ORDER BY recorded_at DESC, id DESC
            LIMIT 1
            """,
            (user_id,),
        ).fetchone()
        if not row:
            return None
        return {
            "bp": {
                "systolic": row["bp_systolic"],
                "diastolic": row["bp_diastolic"],
                "last_checked": row["recorded_at"],
            },
            "sugar": {"level": row["sugar_level"], "last_checked": row["recorded_at"]},
            "heart_rate": {
                "bpm": row["heart_rate"],
                "last_checked": row["recorded_at"],
            },
        }


def get_vitals_history(
    user_id: int, days: int = 30, limit: int = 100
) -> List[Dict[str, Any]]:
    threshold = (utc_now() - timedelta(days=days)).strftime("%Y-%m-%d %H:%M:%S")
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT bp_systolic, bp_diastolic, sugar_level, heart_rate, notes, recorded_at
            FROM vitals
            WHERE user_id = ? AND recorded_at >= ?
            ORDER BY recorded_at DESC, id DESC
            LIMIT ?
            """,
            (user_id, threshold, limit),
        ).fetchall()
        return [dict(r) for r in rows]


# ---------------------------------------------------------------------------
# Admin CMS / Media / Audit / Settings / Stats
# ---------------------------------------------------------------------------

def get_content(content_type: Optional[str] = None) -> List[Dict[str, Any]]:
    with db.connect() as conn:
        if content_type:
            rows = conn.execute(
                "SELECT * FROM content WHERE type = ? ORDER BY created_at DESC",
                (content_type,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM content ORDER BY created_at DESC"
            ).fetchall()
        return [dict(r) for r in rows]


def add_content(
    title: str,
    body: str,
    content_type: str = "article",
    author_id: Optional[int] = None,
    status: str = "published",
) -> Dict[str, Any]:
    with db.connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO content (title, body, type, author_id, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (title, body, content_type, author_id, status, utc_now_str(), utc_now_str()),
        )
        row = conn.execute(
            "SELECT * FROM content WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
        return dict(row) if row else {"id": cur.lastrowid, "title": title, "type": content_type}


def update_content(
    content_id: int,
    title: str,
    body: str,
    status: str = "published",
    content_type: Optional[str] = None,
) -> bool:
    with db.connect() as conn:
        if content_type:
            cur = conn.execute(
                """
                UPDATE content
                SET title = ?, body = ?, type = ?, status = ?, updated_at = ?
                WHERE id = ?
                """,
                (title, body, content_type, status, utc_now_str(), content_id),
            )
        else:
            cur = conn.execute(
                """
                UPDATE content
                SET title = ?, body = ?, status = ?, updated_at = ?
                WHERE id = ?
                """,
                (title, body, status, utc_now_str(), content_id),
            )
        return cur.rowcount > 0


def delete_content(content_id: int) -> bool:
    with db.connect() as conn:
        cur = conn.execute("DELETE FROM content WHERE id = ?", (content_id,))
        return cur.rowcount > 0


def get_media() -> List[Dict[str, Any]]:
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM media ORDER BY created_at DESC").fetchall()
        return [dict(r) for r in rows]


def add_media(
    filename: str,
    url: str,
    file_type: str,
    size: int,
    uploader_id: Optional[int],
) -> Dict[str, Any]:
    with db.connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO media (filename, url, file_type, size, uploader_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (filename, url, file_type, size, uploader_id, utc_now_str()),
        )
        row = conn.execute("SELECT * FROM media WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row) if row else {"id": cur.lastrowid, "filename": filename, "url": url}


def get_media_by_id(media_id: int) -> Optional[Dict[str, Any]]:
    with db.connect() as conn:
        row = conn.execute("SELECT * FROM media WHERE id = ?", (media_id,)).fetchone()
        return dict(row) if row else None


def delete_media(media_id: int) -> bool:
    with db.connect() as conn:
        cur = conn.execute("DELETE FROM media WHERE id = ?", (media_id,))
        return cur.rowcount > 0


def add_audit_log(
    user_id: Optional[int],
    action: str,
    resource: Optional[str] = None,
    details: Optional[str] = None,
) -> None:
    try:
        with db.connect() as conn:
            conn.execute(
                """
                INSERT INTO audit_logs (user_id, action, resource, details, timestamp)
                VALUES (?, ?, ?, ?, ?)
                """,
                (user_id, action, resource, details, utc_now_str()),
            )
    except Exception as exc:
        logger.error("Failed to write audit log: %s", exc)


def get_audit_logs(limit: int = 100) -> List[Dict[str, Any]]:
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT a.id, a.user_id, COALESCE(u.name, 'System') as user_name,
                   a.action, a.resource, a.details, a.timestamp
            FROM audit_logs a
            LEFT JOIN users u ON a.user_id = u.id
            ORDER BY a.timestamp DESC, a.id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


def get_site_settings() -> Dict[str, Any]:
    with db.connect() as conn:
        row = conn.execute("SELECT * FROM site_settings WHERE id = 1").fetchone()
        if not row:
            return {"branding": {}, "config": {}}
        return {
            "branding": json.loads(row["branding_json"] or "{}"),
            "config": json.loads(row["system_config_json"] or "{}"),
            "updated_at": row["updated_at"],
        }


def update_site_settings(
    branding: Optional[Dict[str, Any]] = None,
    config: Optional[Dict[str, Any]] = None,
) -> bool:
    updated = False
    with db.connect() as conn:
        if branding is not None:
            cur = conn.execute(
                "UPDATE site_settings SET branding_json = ?, updated_at = ? WHERE id = 1",
                (json.dumps(branding), utc_now_str()),
            )
            updated = updated or cur.rowcount > 0
        if config is not None:
            cur = conn.execute(
                "UPDATE site_settings SET system_config_json = ?, updated_at = ? WHERE id = 1",
                (json.dumps(config), utc_now_str()),
            )
            updated = updated or cur.rowcount > 0
    return updated


def get_admin_stats() -> Dict[str, Any]:
    with db.connect() as conn:
        total_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        total_content = conn.execute("SELECT COUNT(*) FROM content").fetchone()[0]
        total_media = conn.execute("SELECT COUNT(*) FROM media").fetchone()[0]
        total_logs = conn.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0]
        pending_reports = conn.execute(
            "SELECT COUNT(*) FROM reported_users WHERE status = 'pending'"
        ).fetchone()[0]

    db_size_bytes = os.path.getsize(db.db_path) if os.path.exists(db.db_path) else 0
    db_size_mb = round(db_size_bytes / (1024 * 1024), 2)
    return {
        "total_users": total_users,
        "total_content": total_content,
        "total_media": total_media,
        "total_logs": total_logs,
        "pending_reports": pending_reports,
        "storage_used": f"{db_size_mb} MB",
    }


def get_admin_analytics() -> Dict[str, Any]:
    cutoff_7d = (utc_now() - timedelta(days=7)).strftime("%Y-%m-%d %H:%M:%S")
    with db.connect() as conn:
        total_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        new_users_7d = conn.execute(
            "SELECT COUNT(*) FROM users WHERE created_at >= ?", (cutoff_7d,)
        ).fetchone()[0]
        active_chat_7d = conn.execute(
            "SELECT COUNT(DISTINCT user_id) FROM chat_messages WHERE timestamp >= ?",
            (cutoff_7d,),
        ).fetchone()[0]
        total_vitals = conn.execute("SELECT COUNT(*) FROM vitals").fetchone()[0]
        total_meds = conn.execute("SELECT COUNT(*) FROM medicines").fetchone()[0]
        total_appointments = conn.execute("SELECT COUNT(*) FROM appointments").fetchone()[0]
        total_messages = conn.execute("SELECT COUNT(*) FROM chat_messages").fetchone()[0]
        pending_reports = conn.execute(
            "SELECT COUNT(*) FROM reported_users WHERE status = 'pending'"
        ).fetchone()[0]
        banned_users = conn.execute(
            "SELECT COUNT(*) FROM users WHERE banned_until IS NOT NULL"
        ).fetchone()[0]

    db_size_mb = (
        round(os.path.getsize(db.db_path) / (1024 * 1024), 2)
        if os.path.exists(db.db_path)
        else 0.0
    )
    return {
        "stats": {
            "total_users": total_users,
            "new_users_7d": new_users_7d,
            "active_users_7d": active_chat_7d,
            "total_vitals": total_vitals,
            "total_medicines": total_meds,
            "total_appointments": total_appointments,
            "total_messages": total_messages,
            "pending_reports": pending_reports,
            "banned_users": banned_users,
            "storage_used": f"{db_size_mb} MB",
        },
        "total_users": total_users,
        "new_users_7d": new_users_7d,
        "active_users_7d": active_chat_7d,
        "pending_reports": pending_reports,
        "total_messages": total_messages,
    }


def get_admin_tasks() -> List[Dict[str, Any]]:
    tasks: List[Dict[str, Any]] = []
    with db.connect() as conn:
        pending_reports = conn.execute(
            "SELECT COUNT(*) FROM reported_users WHERE status = 'pending'"
        ).fetchone()[0]
        if pending_reports > 0:
            tasks.append(
                {
                    "id": "review-reports",
                    "title": f"Review {pending_reports} pending user report(s)",
                    "priority": "high",
                    "status": "pending",
                }
            )
        draft_content = conn.execute(
            "SELECT COUNT(*) FROM content WHERE status = 'draft'"
        ).fetchone()[0]
        if draft_content > 0:
            tasks.append(
                {
                    "id": "publish-drafts",
                    "title": f"Publish or archive {draft_content} CMS draft(s)",
                    "priority": "medium",
                    "status": "pending",
                }
            )
        banned_count = conn.execute(
            "SELECT COUNT(*) FROM users WHERE banned_until IS NOT NULL"
        ).fetchone()[0]
        if banned_count > 0:
            tasks.append(
                {
                    "id": "audit-bans",
                    "title": f"Audit {banned_count} banned account(s)",
                    "priority": "low",
                    "status": "pending",
                }
            )
    return tasks


# ---------------------------------------------------------------------------
# Location Tracking (opt-in only)
# ---------------------------------------------------------------------------

def update_user_location(user_id: int, lat: float, lng: float) -> bool:
    with db.connect() as conn:
        conn.execute(
            """
            INSERT INTO user_locations (user_id, latitude, longitude, updated_at, status)
            VALUES (?, ?, ?, ?, 'active')
            ON CONFLICT(user_id) DO UPDATE SET
                latitude = excluded.latitude,
                longitude = excluded.longitude,
                updated_at = excluded.updated_at,
                status = 'active'
            """,
            (user_id, lat, lng, utc_now_str()),
        )
        return True


def get_active_user_locations(minutes: int = 30) -> List[Dict[str, Any]]:
    cutoff = (utc_now() - timedelta(minutes=minutes)).strftime("%Y-%m-%d %H:%M:%S")
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT ul.user_id, ul.latitude, ul.longitude, ul.updated_at, u.name, u.email
            FROM user_locations ul
            JOIN users u ON ul.user_id = u.id
            WHERE ul.updated_at > ? AND u.location_sharing_enabled = 1
            """,
            (cutoff,),
        ).fetchall()
        return [
            {
                "user_id": r["user_id"],
                "lat": r["latitude"],
                "lng": r["longitude"],
                "last_seen": r["updated_at"],
                "name": r["name"],
                "email": r["email"],
            }
            for r in rows
        ]


# ---------------------------------------------------------------------------
# Community Chat & Direct Messages
# ---------------------------------------------------------------------------

def add_chat_message(user_id: int, message: str, channel: str = "general") -> Dict[str, Any]:
    ts = utc_now_str()
    with db.connect() as conn:
        cur = conn.execute(
            "INSERT INTO chat_messages (user_id, message, channel, timestamp) VALUES (?, ?, ?, ?)",
            (user_id, message, channel, ts),
        )
        return {
            "id": cur.lastrowid,
            "user_id": user_id,
            "message": message,
            "channel": channel,
            "timestamp": ts,
        }


def get_chat_history(days: int = 30, channel: Optional[str] = None) -> List[Dict[str, Any]]:
    cutoff = (utc_now() - timedelta(days=days)).strftime("%Y-%m-%d %H:%M:%S")
    with db.connect() as conn:
        conn.execute("DELETE FROM chat_messages WHERE timestamp < ?", (cutoff,))
        if channel:
            rows = conn.execute(
                """
                SELECT c.*, u.name as user_name
                FROM chat_messages c
                LEFT JOIN users u ON c.user_id = u.id
                WHERE c.channel = ?
                ORDER BY c.timestamp ASC
                LIMIT 100
                """,
                (channel,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT c.*, u.name as user_name
                FROM chat_messages c
                LEFT JOIN users u ON c.user_id = u.id
                ORDER BY c.timestamp ASC
                LIMIT 100
                """
            ).fetchall()
        return [dict(r) for r in rows]


def delete_chat_message(msg_id: int) -> bool:
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE chat_messages SET is_deleted = 1 WHERE id = ?", (msg_id,)
        )
        return cur.rowcount > 0


def get_dm_conversations(user_id: int) -> List[Dict[str, Any]]:
    conversations: List[Dict[str, Any]] = []
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT CASE WHEN sender_id = ? THEN receiver_id ELSE sender_id END as other_user_id,
                   MAX(timestamp) as last_message_at
            FROM dm_messages
            WHERE sender_id = ? OR receiver_id = ?
            GROUP BY other_user_id
            ORDER BY last_message_at DESC
            """,
            (user_id, user_id, user_id),
        ).fetchall()

        for row in rows:
            other_id = row["other_user_id"]
            user_row = conn.execute(
                "SELECT id, name, role, avatar_url FROM users WHERE id = ?",
                (other_id,),
            ).fetchone()
            if not user_row:
                continue
            unread = conn.execute(
                "SELECT COUNT(*) FROM dm_messages WHERE sender_id = ? AND receiver_id = ? AND read = 0",
                (other_id, user_id),
            ).fetchone()[0]
            last_msg = conn.execute(
                """
                SELECT message FROM dm_messages
                WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
                ORDER BY timestamp DESC, id DESC LIMIT 1
                """,
                (user_id, other_id, other_id, user_id),
            ).fetchone()
            conversations.append(
                {
                    "user_id": user_row["id"],
                    "name": user_row["name"],
                    "role": user_row["role"],
                    "avatar_url": user_row["avatar_url"],
                    "last_message_at": row["last_message_at"],
                    "last_message": (last_msg["message"][:50] if last_msg else None),
                    "unread_count": unread,
                }
            )
    return conversations


def get_dm_history(
    user_id: int, other_user_id: int, limit: int = 100
) -> List[Dict[str, Any]]:
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT dm.*, u.name as sender_name, u.avatar_url as sender_avatar
            FROM dm_messages dm
            LEFT JOIN users u ON dm.sender_id = u.id
            WHERE (dm.sender_id = ? AND dm.receiver_id = ?)
               OR (dm.sender_id = ? AND dm.receiver_id = ?)
            ORDER BY dm.timestamp ASC, dm.id ASC
            LIMIT ?
            """,
            (user_id, other_user_id, other_user_id, user_id, limit),
        ).fetchall()
        return [dict(r) for r in rows]


def block_user_dm(user_id: int, blocked_id: int) -> None:
    with db.connect() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO dm_blocks (user_id, blocked_id) VALUES (?, ?)",
            (user_id, blocked_id),
        )


def unblock_user_dm(user_id: int, blocked_id: int) -> None:
    with db.connect() as conn:
        conn.execute(
            "DELETE FROM dm_blocks WHERE user_id = ? AND blocked_id = ?",
            (user_id, blocked_id),
        )


def is_dm_blocked(user_id: int, other_id: int) -> bool:
    with db.connect() as conn:
        row = conn.execute(
            "SELECT 1 FROM dm_blocks WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)",
            (user_id, other_id, other_id, user_id),
        ).fetchone()
        return row is not None


def get_blocked_users(user_id: int) -> List[int]:
    with db.connect() as conn:
        rows = conn.execute(
            "SELECT blocked_id FROM dm_blocks WHERE user_id = ?", (user_id,)
        ).fetchall()
        return [int(r["blocked_id"]) for r in rows]


def send_dm(
    sender_id: int,
    receiver_id: int,
    message: str,
    attachment_url: Optional[str] = None,
    attachment_type: Optional[str] = None,
) -> Dict[str, Any]:
    if is_dm_blocked(sender_id, receiver_id):
        raise ValueError("Messaging is blocked between these users.")
    ts = utc_now_str()
    with db.connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO dm_messages (sender_id, receiver_id, message, attachment_url, attachment_type, timestamp)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (sender_id, receiver_id, message, attachment_url, attachment_type, ts),
        )
        return {
            "id": cur.lastrowid,
            "sender_id": sender_id,
            "receiver_id": receiver_id,
            "message": message,
            "attachment_url": attachment_url,
            "attachment_type": attachment_type,
            "timestamp": ts,
        }


def mark_dms_read(user_id: int, other_user_id: int) -> int:
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE dm_messages SET read = 1 WHERE sender_id = ? AND receiver_id = ? AND read = 0",
            (other_user_id, user_id),
        )
        return cur.rowcount


def clear_dm_history(user_id: int, other_id: int) -> None:
    with db.connect() as conn:
        conn.execute(
            "DELETE FROM dm_messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)",
            (user_id, other_id, other_id, user_id),
        )


def update_dm_message(msg_id: int, message: str) -> bool:
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE dm_messages SET message = ? WHERE id = ?", (message, msg_id)
        )
        return cur.rowcount > 0


def delete_dm_message(msg_id: int) -> bool:
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE dm_messages SET is_deleted = 1 WHERE id = ?", (msg_id,)
        )
        return cur.rowcount > 0


# ---------------------------------------------------------------------------
# Channel Roles
# ---------------------------------------------------------------------------

def get_channel_roles(channel_id: str) -> List[Dict[str, Any]]:
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT cr.*, u.name as user_name, u.email as user_email
            FROM channel_roles cr
            LEFT JOIN users u ON cr.user_id = u.id
            WHERE cr.channel_id = ?
            ORDER BY CASE cr.role WHEN 'owner' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END
            """,
            (channel_id,),
        ).fetchall()
        return [dict(r) for r in rows]


def set_channel_role(channel_id: str, user_id: int, role: str) -> bool:
    if role not in {"owner", "moderator", "member"}:
        return False
    with db.connect() as conn:
        conn.execute(
            """
            INSERT INTO channel_roles (channel_id, user_id, role)
            VALUES (?, ?, ?)
            ON CONFLICT(channel_id, user_id) DO UPDATE SET role = excluded.role
            """,
            (channel_id, user_id, role),
        )
        return True


def remove_channel_role(channel_id: str, user_id: int) -> bool:
    with db.connect() as conn:
        conn.execute(
            "DELETE FROM channel_roles WHERE channel_id = ? AND user_id = ?",
            (channel_id, user_id),
        )
        return True


def get_user_channel_role(channel_id: str, user_id: int) -> Optional[str]:
    with db.connect() as conn:
        row = conn.execute(
            "SELECT role FROM channel_roles WHERE channel_id = ? AND user_id = ?",
            (channel_id, user_id),
        ).fetchone()
        return row["role"] if row else None


def is_channel_moderator(channel_id: str, user_id: int) -> bool:
    return get_user_channel_role(channel_id, user_id) in {"owner", "moderator"}
