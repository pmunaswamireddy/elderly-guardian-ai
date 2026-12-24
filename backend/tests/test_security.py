"""Unit tests for backend/security.py password hashing helpers."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import security  # noqa: E402


class TestSecurity(unittest.TestCase):
    def test_hash_and_verify_roundtrip(self) -> None:
        hashed = security.hash_password("Strong!Pass#2026")
        self.assertTrue(security.is_hashed_password(hashed))
        self.assertTrue(security.verify_password("Strong!Pass#2026", hashed))
        self.assertFalse(security.verify_password("wrong", hashed))

    def test_unique_salts(self) -> None:
        self.assertNotEqual(security.hash_password("same"), security.hash_password("same"))

    def test_legacy_plaintext_detection(self) -> None:
        self.assertFalse(security.is_hashed_password("legacy123"))
        self.assertTrue(security.verify_password("legacy123", "legacy123"))
        self.assertFalse(security.verify_password("nope", "legacy123"))
        self.assertFalse(security.verify_password("", ""))


if __name__ == "__main__":
    unittest.main()
