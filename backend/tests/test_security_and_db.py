"""Pure-Python unit tests for backend security, database_simple, and evolution_engine.

Runs completely offline using Python stdlib unittest and a temporary SQLite database.
Never reads or mutates production database files.
"""

from __future__ import annotations

import importlib
import os
import sqlite3
import sys
import tempfile
import time
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import security  # noqa: E402
import evolution_engine  # noqa: E402


class TestSecurity(unittest.TestCase):
    def test_password_hash_and_verify(self) -> None:
        raw = "S3cure!Elderly#2026"
        hashed = security.hash_password(raw)
        self.assertTrue(security.is_hashed_password(hashed))
        self.assertNotEqual(raw, hashed)
        self.assertTrue(security.verify_password(raw, hashed))
        self.assertFalse(security.verify_password("wrong-password", hashed))

    def test_password_hash_salted_unique(self) -> None:
        h1 = security.hash_password("same-password")
        h2 = security.hash_password("same-password")
        self.assertNotEqual(h1, h2)
        self.assertTrue(security.verify_password("same-password", h1))
        self.assertTrue(security.verify_password("same-password", h2))

    def test_legacy_plaintext_verification_and_detection(self) -> None:
        self.assertFalse(security.is_hashed_password("legacy123"))
        self.assertTrue(security.verify_password("legacy123", "legacy123"))
        self.assertFalse(security.verify_password("other", "legacy123"))
        self.assertFalse(security.verify_password("", ""))

    def test_jwt_create_decode_tamper_and_expiry(self) -> None:
        secret = "unit-test-secret-key-at-least-32-chars"
        token = security.create_access_token(42, role="admin", expires_minutes=5, secret=secret)
        payload = security.decode_access_token(token, secret=secret)
        self.assertIsNotNone(payload)
        assert payload is not None
        self.assertEqual(payload["sub"], "42")
        self.assertEqual(payload["role"], "admin")

        # Wrong secret rejected
        self.assertIsNone(security.decode_access_token(token, secret="wrong-secret"))

        # Tampered payload rejected
        parts = token.split(".")
        self.assertEqual(len(parts), 3)
        tampered = f"{parts[0]}.{parts[1][:-1]}A.{parts[2]}"
        self.assertIsNone(security.decode_access_token(tampered, secret=secret))

        # Expired token rejected
        expired = security.create_access_token(42, role="user", expires_minutes=-1, secret=secret)
        self.assertIsNone(security.decode_access_token(expired, secret=secret))

    def test_validate_upload_accepts_valid_files(self) -> None:
        png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
        name = security.validate_upload("photo.png", "image/png", png_bytes)
        self.assertTrue(name.endswith(".png"))
        self.assertNotIn("photo", name)

        jpg_bytes = b"\xff\xd8\xff\xe0" + b"\x00" * 16
        name_jpg = security.validate_upload("../evil/scan.jpg", "image/jpeg", jpg_bytes)
        self.assertTrue(name_jpg.endswith(".jpg"))
        self.assertNotIn("..", name_jpg)

        pdf_bytes = b"%PDF-1.7\n%test"
        name_pdf = security.validate_upload("report.pdf", "application/pdf", pdf_bytes)
        self.assertTrue(name_pdf.endswith(".pdf"))

    def test_validate_upload_rejects_invalid_files(self) -> None:
        with self.assertRaises(security.UploadValidationError):
            security.validate_upload("script.lua", "text/plain", b"print('hi')")
        with self.assertRaises(security.UploadValidationError):
            security.validate_upload("empty.png", "image/png", b"")
        with self.assertRaises(security.UploadValidationError):
            security.validate_upload(
                "huge.png",
                "image/png",
                b"\x89PNG\r\n\x1a\n" + b"x" * 2048,
                max_bytes=1024,
            )
        with self.assertRaises(security.UploadValidationError):
            security.validate_upload("fake.png", "image/png", b"not-a-real-png")
        with self.assertRaises(security.UploadValidationError):
            security.validate_upload("badmime.png", "text/html", b"\x89PNG\r\n\x1a\n123")

    def test_sanitize_postgrest_value(self) -> None:
        dirty = "a@b.com,role.eq.admin)(drop'\"\\"
        clean = security.sanitize_postgrest_value(dirty)
        for forbidden in (",", "(", ")", '"', "'", "\\"):
            self.assertNotIn(forbidden, clean)


class TestDatabaseSimple(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self._tmpdir.name, "test_elderly.db")
        self._orig_env = {
            "DATABASE_PATH": os.environ.get("DATABASE_PATH"),
            "ADMIN_EMAIL": os.environ.get("ADMIN_EMAIL"),
            "ADMIN_INITIAL_PASSWORD": os.environ.get("ADMIN_INITIAL_PASSWORD"),
            "ENVIRONMENT": os.environ.get("ENVIRONMENT"),
        }
        os.environ["DATABASE_PATH"] = self.db_path
        os.environ["ADMIN_EMAIL"] = "admin@test.local"
        os.environ["ADMIN_INITIAL_PASSWORD"] = "InitialAdmin!99"
        os.environ["ENVIRONMENT"] = "development"

        if "config" in sys.modules:
            importlib.reload(sys.modules["config"])
        else:
            importlib.import_module("config")
        if "database_simple" in sys.modules:
            self.db_mod = importlib.reload(sys.modules["database_simple"])
        else:
            self.db_mod = importlib.import_module("database_simple")

    def tearDown(self) -> None:
        for key, value in self._orig_env.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        self._tmpdir.cleanup()

    def test_admin_seeded_once_and_never_reset(self) -> None:
        admin = self.db_mod.authenticate_user("admin@test.local", "InitialAdmin!99")
        self.assertIsNotNone(admin)
        assert admin is not None
        self.assertEqual(admin["role"], "admin")

        self.assertTrue(
            self.db_mod.update_user_credentials(admin["id"], "admin@test.local", "RotatedPass!42")
        )
        # Re-running init_admin_user must NOT reset the password
        self.db_mod.init_admin_user()
        self.assertIsNone(self.db_mod.authenticate_user("admin@test.local", "InitialAdmin!99"))
        self.assertIsNotNone(self.db_mod.authenticate_user("admin@test.local", "RotatedPass!42"))

    def test_create_user_hashes_password_and_defaults(self) -> None:
        user = self.db_mod.create_user("Alice Senior", "alice@test.local", "AlicePass!1", "555-0100")
        self.assertIsNotNone(user)
        assert user is not None
        self.assertFalse(user["location_sharing_enabled"])
        self.assertTrue(user["simple_mode"])
        self.assertNotIn("password", user)

        # Duplicate email rejected cleanly
        dup = self.db_mod.create_user("Alice 2", "alice@test.local", "AlicePass!1")
        self.assertIsNone(dup)

        # Stored password must be hashed, not plaintext
        conn = sqlite3.connect(self.db_path)
        try:
            row = conn.execute("SELECT password FROM users WHERE id = ?", (user["id"],)).fetchone()
            self.assertIsNotNone(row)
            self.assertTrue(security.is_hashed_password(row[0]))
        finally:
            conn.close()

    def test_legacy_plaintext_login_upgrades_hash(self) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'user')",
                ("Legacy Bob", "bob@test.local", "plainpass123"),
            )
            conn.commit()
        finally:
            conn.close()

        auth = self.db_mod.authenticate_user("bob@test.local", "plainpass123")
        self.assertIsNotNone(auth)
        assert auth is not None

        conn = sqlite3.connect(self.db_path)
        try:
            row = conn.execute("SELECT password FROM users WHERE id = ?", (auth["id"],)).fetchone()
            self.assertTrue(security.is_hashed_password(row[0]))
            self.assertTrue(security.verify_password("plainpass123", row[0]))
        finally:
            conn.close()

    def test_partial_update_user_settings_preserves_other_fields(self) -> None:
        user = self.db_mod.create_user("Carol", "carol@test.local", "CarolPass!1")
        assert user is not None
        uid = user["id"]

        self.assertTrue(
            self.db_mod.update_user_settings(
                uid,
                {
                    "emergency_contact_name": "Son Dave",
                    "emergency_contact_phone": "+15550199",
                    "ai_voice_pitch": 1.25,
                    "location_sharing_enabled": True,
                },
            )
        )
        # Updating only preferred_language must NOT wipe emergency contact / pitch / location
        self.assertTrue(self.db_mod.update_user_settings(uid, {"preferred_language": "hi"}))

        fetched = self.db_mod.get_user_by_id(uid)
        assert fetched is not None
        self.assertEqual(fetched["preferred_language"], "hi")
        self.assertEqual(fetched["emergency_contact_name"], "Son Dave")
        self.assertEqual(fetched["emergency_contact_phone"], "+15550199")
        self.assertAlmostEqual(fetched["ai_voice_pitch"], 1.25, places=2)
        self.assertTrue(fetched["location_sharing_enabled"])

    def test_medicines_missed_vitals_appointments_and_cascade_delete(self) -> None:
        user = self.db_mod.create_user("Dan", "dan@test.local", "DanPass!1")
        assert user is not None
        uid = user["id"]

        med = self.db_mod.add_medicine(uid, "Metformin", "500mg", "08:00", True)
        self.assertEqual(len(self.db_mod.get_medicines(uid)), 1)
        self.assertTrue(self.db_mod.update_medicine(med["id"], True))
        self.assertEqual(self.db_mod.get_untaken_medicines_count(uid), 0)

        # Must query medicine_history (not nonexistent medicine_logs)
        missed = self.db_mod.get_missed_medicines(uid)
        self.assertIsInstance(missed, list)
        self.assertGreater(len(missed), 0)

        self.assertTrue(self.db_mod.save_vitals(uid, 122, 78, 98, 72, "morning"))
        latest = self.db_mod.get_latest_vitals(uid)
        assert latest is not None
        self.assertEqual(latest["bp"]["systolic"], 122)
        self.assertEqual(len(self.db_mod.get_vitals_history(uid, days=30, limit=10)), 1)

        appt = self.db_mod.add_appointment(uid, "Dr. Patel", "2027-01-15", "10:30", "Checkup")
        self.assertEqual(len(self.db_mod.get_appointments(uid)), 1)
        self.assertTrue(self.db_mod.delete_appointment(appt["id"]))
        self.assertEqual(len(self.db_mod.get_appointments(uid)), 0)

        # Chat, DM, blocks, roles, location
        self.db_mod.add_chat_message(uid, "Hello community", "general")
        self.db_mod.set_channel_role("general", uid, "moderator")
        self.assertTrue(self.db_mod.is_channel_moderator("general", uid))
        self.db_mod.update_user_location(uid, 12.9716, 77.5946)
        # Opt-in is False by default, so user must NOT appear in active locations
        self.assertEqual(self.db_mod.get_active_user_locations(minutes=30), [])
        self.db_mod.update_user_settings(uid, {"location_sharing_enabled": True})
        self.assertEqual(len(self.db_mod.get_active_user_locations(minutes=30)), 1)

        other = self.db_mod.create_user("Eve", "eve@test.local", "EvePass!1")
        assert other is not None
        self.db_mod.send_dm(uid, other["id"], "Hi Eve")
        self.assertEqual(len(self.db_mod.get_dm_history(uid, other["id"])), 1)
        self.db_mod.block_user_dm(other["id"], uid)
        with self.assertRaises(ValueError):
            self.db_mod.send_dm(uid, other["id"], "Blocked msg")
        self.db_mod.unblock_user_dm(other["id"], uid)

        # Cascade delete removes all user data cleanly
        self.assertTrue(self.db_mod.delete_user(uid))
        self.assertIsNone(self.db_mod.get_user_by_id(uid))
        self.assertEqual(self.db_mod.get_medicines(uid), [])
        self.assertEqual(self.db_mod.get_vitals_history(uid), [])

    def test_admin_cms_media_settings_analytics_tasks_logs(self) -> None:
        item = self.db_mod.add_content("Wellness Tip", "Drink water", "article", None, "draft")
        self.assertTrue(self.db_mod.update_content(item["id"], "Wellness Tip 2", "Updated", "draft"))
        self.assertEqual(len(self.db_mod.get_content()), 1)
        self.assertTrue(self.db_mod.delete_content(item["id"]))

        media = self.db_mod.add_media("test.png", "/uploads/test.png", "image/png", 123, None)
        self.assertEqual(len(self.db_mod.get_media()), 1)
        self.assertTrue(self.db_mod.delete_media(media["id"]))

        self.assertTrue(
            self.db_mod.update_site_settings(branding={"site_name": "EG AI"}, config={"audit": True})
        )
        settings = self.db_mod.get_site_settings()
        self.assertEqual(settings["branding"]["site_name"], "EG AI")
        self.assertTrue(settings["config"]["audit"])

        self.db_mod.add_audit_log(None, "TEST_ACTION", "unit_test", "details")
        self.assertGreaterEqual(len(self.db_mod.get_audit_logs()), 1)

        stats = self.db_mod.get_admin_stats()
        self.assertIn("storage_used", stats)
        analytics = self.db_mod.get_admin_analytics()
        self.assertIn("stats", analytics)
        self.assertIsInstance(self.db_mod.get_admin_tasks(), list)


class TestEvolutionEngine(unittest.TestCase):
    def test_default_proposals_and_mark_applied(self) -> None:
        self.assertGreaterEqual(len(evolution_engine.DEFAULT_PROPOSALS), 1)
        prop_id = f"test-prop-{int(time.time())}"
        res = evolution_engine.engine.mark_applied(prop_id)
        self.assertTrue(res["success"])
        self.assertEqual(res["id"], prop_id)


if __name__ == "__main__":
    unittest.main()
