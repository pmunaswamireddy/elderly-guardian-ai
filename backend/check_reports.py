import sqlite3
import os

DB_PATH = "elderly_guardian.db"

if not os.path.exists(DB_PATH):
    print(f"❌ DB not found at {DB_PATH}")
    # try full path just in case
    DB_PATH = os.path.join(os.getcwd(), "elderly_guardian.db")
    print(f"Trying {DB_PATH}")

try:
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Check if table exists
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='reported_users'")
    table = cursor.fetchone()
    
    if not table:
        print("❌ Table 'reported_users' does NOT exist.")
    else:
        print("✅ Table 'reported_users' exists.")
        
        # Check rows
        cursor.execute("SELECT * FROM reported_users")
        rows = cursor.fetchall()
        print(f"Found {len(rows)} reports:")
        for row in rows:
            print(row)
            
    conn.close()
except Exception as e:
    print(f"Error: {e}")
