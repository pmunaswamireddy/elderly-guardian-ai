import os
import sqlite3
from supabase import Client, create_client

from config import DATABASE_PATH

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise SystemExit("ERROR: SUPABASE_URL and SUPABASE_KEY must be set in environment variables.")

ALLOWED_TABLES = frozenset(
    {
        "users",
        "channels",
        "medicines",
        "medicine_history",
        "vitals",
        "appointments",
        "chat_messages",
        "dm_messages",
        "dm_blocks",
        "channel_roles",
        "channel_whitelist",
        "channel_bans",
        "reported_users",
        "user_locations",
        "content",
        "media",
        "site_settings",
        "audit_logs",
    }
)

BOOL_COLUMNS = frozenset(
    {
        "after_meal",
        "taken",
        "is_protected",
        "read_only",
        "voice_enabled",
        "ai_enabled",
        "voice_reminders_enabled",
        "ai_always_active",
        "location_sharing_enabled",
        "simple_mode",
        "read",
        "is_deleted",
    }
)

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
sqlite_conn = sqlite3.connect(DATABASE_PATH)
cursor = sqlite_conn.cursor()


def migrate_table(table_name: str) -> None:
    if table_name not in ALLOWED_TABLES:
        raise ValueError(f"Refusing to migrate unknown table: {table_name}")
    print(f"Migrating {table_name}...")
    cursor.execute(f"SELECT * FROM {table_name}")
    columns = [description[0] for description in cursor.description]
    rows = cursor.fetchall()

    data = []
    for row in rows:
        record = dict(zip(columns, row))
        for key in BOOL_COLUMNS:
            if key in record and record[key] in (0, 1):
                record[key] = bool(record[key])
        data.append(record)

    if data:
        supabase.table(table_name).upsert(data).execute()
        print(f"Migrated {len(data)} rows to {table_name}")
    else:
        print(f"{table_name} is empty, skipping.")


def run_migration() -> None:
    ordered_tables = [
        "users",
        "channels",
        "medicines",
        "medicine_history",
        "vitals",
        "appointments",
        "chat_messages",
        "dm_messages",
        "dm_blocks",
        "channel_roles",
        "channel_whitelist",
        "channel_bans",
        "reported_users",
        "user_locations",
        "content",
        "media",
        "site_settings",
        "audit_logs",
    ]
    for table in ordered_tables:
        try:
            migrate_table(table)
        except Exception as exc:
            print(f"Error migrating {table}: {exc}")


if __name__ == "__main__":
    try:
        run_migration()
    finally:
        sqlite_conn.close()
