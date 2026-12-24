import os
from database_simple import SimpleDB
from security import hash_password

admin_email = os.getenv("ADMIN_EMAIL", "admin@elderlyguardian.com").strip()
admin_password = os.getenv("ADMIN_INITIAL_PASSWORD", "").strip()
if not admin_password:
    raise SystemExit(
        "ADMIN_INITIAL_PASSWORD environment variable must be set before running create_admin.py."
    )

db = SimpleDB()
conn = db.get_connection()
try:
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO users (name, email, password, role)
        VALUES ('Admin', ?, ?, 'super_admin')
        ON CONFLICT(email) DO UPDATE SET role='super_admin', password=excluded.password
        """,
        (admin_email, hash_password(admin_password)),
    )
    conn.commit()
    print(f"ADMIN CREATED/UPDATED FOR {admin_email}")
finally:
    conn.close()
