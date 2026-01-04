import sqlite3
import json
from datetime import datetime, timedelta
from typing import List, Dict, Optional, Any

# Simple SQLite Database - Lightweight Alternative to SQLAlchemy
class SimpleDB:
    def __init__(self, db_path: str = "elderly_guardian.db"):
        self.db_path = db_path
        self.init_database()
    
    def get_connection(self):
        return sqlite3.connect(self.db_path)
    
    def init_database(self):
        """Initialize database tables"""
        conn = self.get_connection()
        cursor = conn.cursor()
        
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE,
                password TEXT DEFAULT 'password',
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
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)
        
        cursor.execute("""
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
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        """)

        # Migration: Add columns if missing
        cursor.execute("PRAGMA table_info(medicines)")
        columns = [info[1] for info in cursor.fetchall()]
        if "end_date" not in columns:
            try: cursor.execute("ALTER TABLE medicines ADD COLUMN end_date TEXT")
            except: pass
        if "frequency" not in columns:
            try: cursor.execute("ALTER TABLE medicines ADD COLUMN frequency TEXT DEFAULT 'daily'")
            except: pass
        
        # Migration for user settings
        cursor.execute("PRAGMA table_info(users)")
        user_columns = [info[1] for info in cursor.fetchall()]
        print(f"[DB DEBUG] Existing user columns: {user_columns}")
        
        if "ai_enabled" not in user_columns:
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN ai_enabled INTEGER DEFAULT 1")
                cursor.execute("ALTER TABLE users ADD COLUMN voice_reminders_enabled INTEGER DEFAULT 1")
                cursor.execute("ALTER TABLE users ADD COLUMN ai_language TEXT DEFAULT 'en'")
                print(f"[DB DEBUG] Added ai_enabled columns")
            except Exception as e:
                print(f"[DB DEBUG] Error adding ai_enabled columns: {e}")

        if "voice_enabled" not in user_columns:
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN voice_enabled INTEGER DEFAULT 1")
                print(f"[DB DEBUG] Added voice_enabled column")
            except Exception as e:
                print(f"[DB DEBUG] Error adding voice_enabled column: {e}")
        
        if "emergency_contact_name" not in user_columns:
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN emergency_contact_name TEXT")
                cursor.execute("ALTER TABLE users ADD COLUMN emergency_contact_phone TEXT")
            except:
                pass
        
        if "preferred_voice_uri" not in user_columns:
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN preferred_voice_uri TEXT")
            except:
                pass
        
        # Add AI voice settings columns
        if "ai_always_active" not in user_columns:
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN ai_always_active INTEGER DEFAULT 1")
                print(f"[DB DEBUG] Added ai_always_active column")
            except Exception as e:
                print(f"[DB DEBUG] Error adding ai_always_active column: {e}")
        
        if "ai_voice_model" not in user_columns:
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN ai_voice_model TEXT DEFAULT 'edge-neural'")
                print(f"[DB DEBUG] Added ai_voice_model column")
            except Exception as e:
                print(f"[DB DEBUG] Error adding ai_voice_model column: {e}")
        
        if "ai_voice_pitch" not in user_columns:
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN ai_voice_pitch REAL DEFAULT 1.0")
                print(f"[DB DEBUG] Added ai_voice_pitch column")
            except Exception as e:
                print(f"[DB DEBUG] Error adding ai_voice_pitch column: {e}")
        
        if "ai_voice_clarity" not in user_columns:
            try: cursor.execute("ALTER TABLE users ADD COLUMN ai_voice_clarity REAL DEFAULT 0.85")
            except: pass

        if "avatar_url" not in user_columns:
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN avatar_url TEXT")
                print(f"[DB DEBUG] Added avatar_url column")
            except Exception as e:
                print(f"[DB DEBUG] Error adding avatar_url column: {e}")

        # Create Medicine History Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS medicine_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                medicine_id INTEGER,
                medicine_name TEXT,
                status TEXT, -- 'taken' or 'missed'
                taken_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id),
                FOREIGN KEY (medicine_id) REFERENCES medicines (id)
            )
        """)
        
        if "last_taken_at" not in columns:
            try:
                cursor.execute("ALTER TABLE medicines ADD COLUMN last_taken_at TEXT")
            except:
                pass

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS appointments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                doctor_name TEXT NOT NULL,
                date TEXT NOT NULL,
                time TEXT NOT NULL,
                reason TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        """)
        
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS vitals (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                bp_systolic INTEGER,
                bp_diastolic INTEGER,
                sugar_level INTEGER,
                heart_rate INTEGER,
                notes TEXT,
                recorded_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        """)

        # NEW: Content Management System (CMS)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS content (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                body TEXT NOT NULL,
                type TEXT DEFAULT 'article',
                author_id INTEGER,
                status TEXT DEFAULT 'published',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (author_id) REFERENCES users (id)
            )
        """)

        # NEW: Media Management
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS media (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                url TEXT NOT NULL,
                file_type TEXT,
                size INTEGER,
                uploader_id INTEGER,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (uploader_id) REFERENCES users (id)
            )
        """)

        # NEW: Audit Logs for Security
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                action TEXT NOT NULL,
                resource TEXT,
                details TEXT,
                timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        """)

        # NEW: Site Config
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS site_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                branding_json TEXT,
                system_config_json TEXT,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Community Chat Table
        cursor.execute("""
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
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        """)

        # Migration: Add is_deleted to chat_messages if missing
        cursor.execute("PRAGMA table_info(chat_messages)")
        chat_cols = [info[1] for info in cursor.fetchall()]
        if "is_deleted" not in chat_cols:
            try: cursor.execute("ALTER TABLE chat_messages ADD COLUMN is_deleted INTEGER DEFAULT 0")
            except: pass

        # Migration: Add channel to chat_messages if missing
        cursor.execute("PRAGMA table_info(chat_messages)")
        chat_cols = [info[1] for info in cursor.fetchall()]
        if "channel" not in chat_cols:
            try: cursor.execute("ALTER TABLE chat_messages ADD COLUMN channel TEXT DEFAULT 'general'")
            except: pass
        
        if "reply_to_id" not in chat_cols:
             try: cursor.execute("ALTER TABLE chat_messages ADD COLUMN reply_to_id INTEGER")
             except: pass

        if "attachment_url" not in chat_cols:
             try: 
                cursor.execute("ALTER TABLE chat_messages ADD COLUMN attachment_url TEXT")
                cursor.execute("ALTER TABLE chat_messages ADD COLUMN attachment_type TEXT")
             except: pass

        # New: Channels Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS channels (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                type TEXT DEFAULT 'text',
                is_protected INTEGER DEFAULT 0,
                read_only INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Migration: Add read_only to channels if missing
        cursor.execute("PRAGMA table_info(channels)")
        channel_cols = [info[1] for info in cursor.fetchall()]
        if "read_only" not in channel_cols:
            try: cursor.execute("ALTER TABLE channels ADD COLUMN read_only INTEGER DEFAULT 0")
            except: pass
        
        # New: Channel Whitelist Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS channel_whitelist (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                channel_id TEXT NOT NULL,
                user_id INTEGER NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (channel_id) REFERENCES channels (id),
                FOREIGN KEY (user_id) REFERENCES users (id),
                UNIQUE(channel_id, user_id)
            )
        """)
        
        # New: Reports Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                reporter_id INTEGER,
                reported_user_id INTEGER,
                content_id INTEGER,
                reason TEXT,
                status TEXT DEFAULT 'pending',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (reporter_id) REFERENCES users (id),
                FOREIGN KEY (reported_user_id) REFERENCES users (id)
            )
        """)

        # NEW: Direct Messages Table
        cursor.execute("""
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
                FOREIGN KEY (sender_id) REFERENCES users (id),
                FOREIGN KEY (receiver_id) REFERENCES users (id)
            )
        """)

        # Migration: Add is_deleted to dm_messages if missing
        cursor.execute("PRAGMA table_info(dm_messages)")
        dm_cols = [info[1] for info in cursor.fetchall()]
        if "is_deleted" not in dm_cols:
            try: cursor.execute("ALTER TABLE dm_messages ADD COLUMN is_deleted INTEGER DEFAULT 0")
            except: pass
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS dm_blocks (
                user_id INTEGER NOT NULL,
                blocked_id INTEGER NOT NULL,
                PRIMARY KEY (user_id, blocked_id),
                FOREIGN KEY (user_id) REFERENCES users (id),
                FOREIGN KEY (blocked_id) REFERENCES users (id)
            )
        ''')

        # NEW: Channel Roles Table (owner, moderator, member)
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS channel_roles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                channel_id TEXT NOT NULL,
                user_id INTEGER NOT NULL,
                role TEXT NOT NULL DEFAULT 'member',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (channel_id) REFERENCES channels (id),
                FOREIGN KEY (user_id) REFERENCES users (id),
                UNIQUE(channel_id, user_id)
            )
        ''')

        # Default Channels
        cursor.execute("INSERT OR IGNORE INTO channels (id, name, type, is_protected) VALUES ('general', 'general-chat', 'text', 1)")
        cursor.execute("INSERT OR IGNORE INTO channels (id, name, type, is_protected) VALUES ('medicine', 'medicine-help', 'text', 1)")
        cursor.execute("INSERT OR IGNORE INTO channels (id, name, type, is_protected) VALUES ('doctors', 'ask-a-doctor', 'text', 1)")
        cursor.execute("INSERT OR IGNORE INTO channels (id, name, type, is_protected) VALUES ('announcements', 'announcements', 'text', 1)")

        # Medicine History for logs
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS medicine_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                medicine_id INTEGER,
                user_id INTEGER,
                medicine_name TEXT,
                status TEXT DEFAULT 'taken',
                taken_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (medicine_id) REFERENCES medicines (id),
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        """)
        
        # Insert default settings if not exists
        cursor.execute("INSERT OR IGNORE INTO site_settings (id, branding_json, system_config_json) VALUES (1, '{}', '{}')")
        
        conn.commit()
        conn.close()

    def add_history(self, user_id: int, medicine_id: int, medicine_name: str, status: str):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO medicine_history (user_id, medicine_id, medicine_name, status) VALUES (?, ?, ?, ?)",
            (user_id, medicine_id, medicine_name, status)
        )
        conn.commit()
        conn.close()

    def get_history(self, user_id: int, days: int = 60):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, medicine_id, medicine_name, status, taken_at 
            FROM medicine_history 
            WHERE user_id = ? AND taken_at >= datetime('now', ?) 
            ORDER BY taken_at DESC
            """,
            (user_id, f'-{days} days')
        )
        rows = cursor.fetchall()
        
        history = []
        for row in rows:
            history.append({
                "id": row[0],
                "medicine_id": row[1],
                "medicine_name": row[2],
                "status": row[3],
                "taken_at": row[4]
            })
        conn.close()
        return history

    def delete_history_item(self, history_id: int):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM medicine_history WHERE id = ?", (history_id,))
        conn.commit()
        conn.close()

    def mark_medicine_taken(self, medicine_id: int) -> bool:
        conn = self.get_connection()
        cursor = conn.cursor()
        now = datetime.now()
        today_str = now.strftime("%Y-%m-%d")
        
        # Update medicine status
        cursor.execute("UPDATE medicines SET taken = 1, last_taken_at = ? WHERE id = ?", (today_str, medicine_id))
        
        success = cursor.rowcount > 0
        conn.commit()
        conn.close()
        return success

# User Management Functions
def authenticate_user(email: str, password: str) -> Optional[Dict]:
    """Authenticate user and return user info"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    try:
        # First check what columns exist
        cursor.execute("PRAGMA table_info(users)")
        existing_columns = [info[1] for info in cursor.fetchall()]
        print(f"[AUTH DEBUG] Available columns: {existing_columns}")
        
        # Build dynamic SQL query based on available columns
        base_columns = ['id', 'name', 'email', 'role', 'banned_until', 'preferred_language']
        optional_columns = ['emergency_contact_name', 'emergency_contact_phone', 'voice_enabled', 'ai_enabled', 'voice_reminders_enabled', 'ai_language', 'preferred_voice_uri', 'ai_always_active', 'ai_voice_model', 'ai_voice_pitch', 'ai_voice_clarity']
        
        # Use only columns that exist
        selected_columns = base_columns.copy()
        for col in optional_columns:
            if col in existing_columns:
                selected_columns.append(col)
        
        query = f"SELECT {', '.join(selected_columns)} FROM users WHERE (email = ? OR name = ?) AND password = ?"
        print(f"[AUTH DEBUG] Query: {query}")
        
        cursor.execute(query, (email, email, password))
        row = cursor.fetchone()
        
        if not row:
            print(f"[AUTH DEBUG] No user found for email: {email}")
            return None
        
        # Build result dynamically
        result = {
            "id": row[0],
            "name": row[1],
            "email": row[2],
            "role": row[3],
            "banned_until": row[4],
            "preferred_language": row[5],
        }
        
        # Add optional fields if they exist
        col_mapping = {
            6: 'emergency_contact_name',
            7: 'emergency_contact_phone', 
            8: 'voice_enabled',
            9: 'ai_enabled',
            10: 'voice_reminders_enabled',
            11: 'ai_language',
            12: 'preferred_voice_uri',
            13: 'ai_always_active',
            14: 'ai_voice_model',
            15: 'ai_voice_pitch',
            16: 'ai_voice_clarity'
        }
        
        for index, field_name in col_mapping.items():
            if field_name in existing_columns and len(row) > index:
                if field_name in ['voice_enabled', 'ai_enabled', 'voice_reminders_enabled', 'ai_always_active']:
                    result[field_name] = bool(row[index])
                elif field_name in ['ai_voice_pitch', 'ai_voice_clarity']:
                    result[field_name] = float(row[index]) if row[index] is not None else 1.0
                else:
                    result[field_name] = row[index]
        
        # Set defaults for missing fields
        result.setdefault('emergency_contact_name', '')
        result.setdefault('emergency_contact_phone', '')
        result.setdefault('voice_enabled', True)
        result.setdefault('ai_enabled', True)
        result.setdefault('voice_reminders_enabled', True)
        result.setdefault('ai_language', result.get('preferred_language', 'en'))
        result.setdefault('preferred_voice_uri', '')
        result.setdefault('ai_always_active', True)
        result.setdefault('ai_voice_model', 'edge-neural')
        result.setdefault('ai_voice_pitch', 1.0)
        result.setdefault('ai_voice_clarity', 1.0)
        
        print(f"[AUTH DEBUG] Auth successful for user: {result['name']}")
        return result
        
    except Exception as e:
        print(f"[AUTH ERROR] Authentication failed: {e}")
        return None
    finally:
        conn.close()

def update_user_settings(user_id: int, settings: Dict) -> bool:
    """Update user settings"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    try:
        print(f"[DB DEBUG] Updating settings for user {user_id}: {settings}")
        
        cursor.execute("""
            UPDATE users 
            SET emergency_contact_name = ?, emergency_contact_phone = ?, preferred_language = ?, 
                voice_enabled = ?, ai_enabled = ?, voice_reminders_enabled = ?, ai_language = ?, preferred_voice_uri = ?,
                ai_always_active = ?, ai_voice_model = ?, ai_voice_pitch = ?, ai_voice_clarity = ?
            WHERE id = ?
        """, (
            settings.get('emergency_contact_name'), 
            settings.get('emergency_contact_phone'),
            settings.get('preferred_language'),
            1 if settings.get('voice_enabled') else 0,
            1 if settings.get('ai_enabled') else 0,
            1 if settings.get('voice_reminders_enabled') else 0,
            settings.get('ai_language'),
            settings.get('preferred_voice_uri'),
            1 if settings.get('ai_always_active') else 0,
            settings.get('ai_voice_model'),
            settings.get('ai_voice_pitch'),
            settings.get('ai_voice_clarity'),
            user_id
        ))
        
        print(f"[DB DEBUG] SQL executed, rows affected: {cursor.rowcount}")
        
        conn.commit()
        success = cursor.rowcount > 0
        print(f"[DB DEBUG] Update successful: {success}")
        return success
    except Exception as e:
        print(f"[DB ERROR] Error updating settings: {e}")
        print(f"[DB ERROR] Settings received: {settings}")
        return False
    finally:
        conn.close()

def get_user_by_id(user_id: int) -> Optional[Dict]:
    """Get user by ID"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    try:
        # First check what columns exist
        cursor.execute("PRAGMA table_info(users)")
        existing_columns = [info[1] for info in cursor.fetchall()]
        
        # Build dynamic SQL query based on available columns
        base_columns = ['id', 'name', 'email', 'role', 'banned_until', 'preferred_language']
        optional_columns = ['emergency_contact_name', 'emergency_contact_phone', 'voice_enabled', 'ai_enabled', 'voice_reminders_enabled', 'ai_language', 'preferred_voice_uri', 'ai_always_active', 'ai_voice_model', 'ai_voice_pitch', 'ai_voice_clarity']
        
        # Use only columns that exist
        selected_columns = base_columns.copy()
        for col in optional_columns:
            if col in existing_columns:
                selected_columns.append(col)
        
        query = f"SELECT {', '.join(selected_columns)} FROM users WHERE id = ?"
        
        cursor.execute(query, (user_id,))
        row = cursor.fetchone()
        
        if not row:
            return None
        
        # Build result dynamically
        result = {
            "id": row[0],
            "name": row[1],
            "email": row[2],
            "role": row[3],
            "banned_until": row[4],
            "preferred_language": row[5],
        }
        
        # Add optional fields if they exist
        col_mapping = {
            6: 'emergency_contact_name',
            7: 'emergency_contact_phone', 
            8: 'voice_enabled',
            9: 'ai_enabled',
            10: 'voice_reminders_enabled',
            11: 'ai_language',
            12: 'preferred_voice_uri',
            13: 'ai_always_active',
            14: 'ai_voice_model',
            15: 'ai_voice_pitch',
            16: 'ai_voice_clarity'
        }
        
        for index, field_name in col_mapping.items():
            if field_name in existing_columns and len(row) > index:
                if field_name in ['voice_enabled', 'ai_enabled', 'voice_reminders_enabled', 'ai_always_active']:
                    result[field_name] = bool(row[index])
                elif field_name in ['ai_voice_pitch', 'ai_voice_clarity']:
                    result[field_name] = float(row[index]) if row[index] is not None else 1.0
                else:
                    result[field_name] = row[index]
        
        # Set defaults for missing fields
        result.setdefault('emergency_contact_name', '')
        result.setdefault('emergency_contact_phone', '')
        result.setdefault('voice_enabled', True)
        result.setdefault('ai_enabled', True)
        result.setdefault('voice_reminders_enabled', True)
        result.setdefault('ai_language', result.get('preferred_language', 'en'))
        result.setdefault('preferred_voice_uri', '')
        result.setdefault('ai_always_active', True)
        result.setdefault('ai_voice_model', 'edge-neural')
        result.setdefault('ai_voice_pitch', 1.0)
        result.setdefault('ai_voice_clarity', 1.0)
        
        return result
    except Exception as e:
        print(f"[DB ERROR] Error getting user by ID: {e}")
        return None
    finally:
        conn.close()

# Database instance
db = SimpleDB()

# Helper functions for FastAPI endpoints
def get_medicines(user_id: int = 1) -> List[Dict]:
    """Get all medicines for a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT id, name, dosage, time, after_meal, taken, frequency, end_date, last_taken_at
        FROM medicines 
        WHERE user_id = ?
        ORDER BY time
    """, (user_id,))
    
    today = datetime.now().strftime("%Y-%m-%d")
    
    medicines = []
    for row in cursor.fetchall():
        # Check if actually taken TODAY
        last_taken = row[8]
        is_taken_today = (last_taken == today)
        
        medicines.append({
            "id": row[0],
            "name": row[1],
            "dosage": row[2],
            "time": row[3],
            "after_meal": bool(row[4]),
            "taken": is_taken_today,
            "frequency": row[6],
            "end_date": row[7],
            "last_taken_at": last_taken
        })
    
    conn.close()
    return medicines

def add_medicine(user_id: int, name: str, dosage: str, time: str, after_meal: bool, frequency: str = 'daily', end_date: str = None) -> Dict:
    """Add a new medicine for a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        INSERT INTO medicines (user_id, name, dosage, time, after_meal, frequency, taken, end_date)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    """, (user_id, name, dosage, time, int(after_meal), frequency, end_date))
    
    medicine_id = cursor.lastrowid
    conn.commit()
    conn.close()
    
    return {
        "id": medicine_id,
        "name": name,
        "dosage": dosage,
        "time": time,
        "after_meal": after_meal,
        "frequency": frequency,
        "end_date": end_date,
        "taken": False
    }

def delete_medicine(medicine_id: int) -> bool:
    """Delete a medicine"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("DELETE FROM medicines WHERE id = ?", (medicine_id,))
    
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    
    return success
    
def update_medicine_details(medicine_id: int, name: str, dosage: str, time: str, after_meal: bool) -> bool:
    """Update medicine details (name, dosage, time, etc.)"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        UPDATE medicines 
        SET name = ?, dosage = ?, time = ?, after_meal = ?
        WHERE id = ?
    """, (name, dosage, time, int(after_meal), medicine_id))
    
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    
    return success

def update_medicine(medicine_id: int, taken: bool) -> bool:
    """Update medicine taken status with daily rescheduling and logs"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    now = datetime.now()
    today_str = now.strftime("%Y-%m-%d") if taken else None
    
    # Get user_id and name first
    cursor.execute("SELECT user_id, name FROM medicines WHERE id = ?", (medicine_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return False
    user_id, med_name = row[0], row[1]

    cursor.execute("""
        UPDATE medicines 
        SET taken = ?, last_taken_at = ? 
        WHERE id = ?
    """, (int(taken), today_str, medicine_id))
    
    if taken:
        cursor.execute("""
            INSERT INTO medicine_history (medicine_id, user_id, medicine_name, status, taken_at)
            VALUES (?, ?, ?, 'taken', datetime('now'))
        """, (medicine_id, user_id, med_name))
    
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    
    return success

def mark_medicine_missed(medicine_id: int) -> bool:
    """Log a medicine as missed with precise timestamp"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    # Get user_id
    cursor.execute("SELECT user_id, name FROM medicines WHERE id = ?", (medicine_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return False
    user_id = row[0]
    med_name = row[1]

    # Log as missed in medicine_history
    cursor.execute("""
        INSERT INTO medicine_history (medicine_id, user_id, medicine_name, status, taken_at)
        VALUES (?, ?, ?, 'missed', datetime('now'))
    """, (medicine_id, user_id, med_name))
    
    # Also update the medicine's last_taken_at so we don't remind them again TODAY
    # even though they missed it, we consider the "slot" handled.
    today_str = datetime.now().strftime("%Y-%m-%d")
    cursor.execute("UPDATE medicines SET last_taken_at = ? WHERE id = ?", (today_str, medicine_id))
    
    conn.commit()
    conn.close()
    return True

def get_missed_medicines(user_id: int) -> List[Dict]:
    """Calculate missed medicines for the last 7 days"""
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT id, name, dosage, time, frequency 
        FROM medicines WHERE user_id = ?
    """, (user_id,))
    
    all_meds = [dict(row) for row in cursor.fetchall()]
    missed = []
    
    # Check last 7 days
    for day_offset in range(1, 8):
        check_date = (datetime.now() - timedelta(days=day_offset)).strftime("%Y-%m-%d")
        
        for med in all_meds:
            # Simplified: checking if it was taken on that specific day
            cursor.execute("""
                SELECT 1 FROM medicine_logs 
                WHERE medicine_id = ? AND date(taken_at) = ?
            """, (med['id'], check_date))
            
            if not cursor.fetchone():
                missed.append({
                    "name": med['name'],
                    "dosage": med['dosage'],
                    "scheduled_time": f"{check_date} {med['time']}",
                    "status": "Missed"
                })
                
    conn.close()
    return missed

def get_appointments(user_id: int = 1) -> List[Dict]:
    """Get all appointments for a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT id, doctor_name, date, time, reason 
        FROM appointments 
        WHERE user_id = ?
        ORDER BY date, time
    """, (user_id,))
    
    appointments = []
    for row in cursor.fetchall():
        appointments.append({
            "id": row[0],
            "doctor_name": row[1],
            "date": row[2],
            "time": row[3],
            "reason": row[4]
        })
    
    conn.close()
    return appointments

def add_appointment(user_id: int, doctor_name: str, date: str, time: str, reason: str) -> Dict:
    """Add a new appointment for a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        INSERT INTO appointments (user_id, doctor_name, date, time, reason)
        VALUES (?, ?, ?, ?, ?)
    """, (user_id, doctor_name, date, time, reason))
    
    appointment_id = cursor.lastrowid
    conn.commit()
    conn.close()
    
    return {
        "id": appointment_id,
        "doctor_name": doctor_name,
        "date": date,
        "time": time,
        "reason": reason
    }

def delete_appointment(appointment_id: int) -> bool:
    """Delete an appointment"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM appointments WHERE id = ?", (appointment_id,))
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return success

def save_vitals(user_id: int, bp_systolic: int, bp_diastolic: int, sugar_level: int, heart_rate: int, notes: str = ""):
    """Save vitals for a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        INSERT INTO vitals (user_id, bp_systolic, bp_diastolic, sugar_level, heart_rate, notes)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (user_id, bp_systolic, bp_diastolic, sugar_level, heart_rate, notes))
    
    conn.commit()
    conn.close()
    return True

def get_latest_vitals(user_id: int = 1) -> Optional[Dict]:
    """Get latest vitals for a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT bp_systolic, bp_diastolic, sugar_level, heart_rate, notes, recorded_at
        FROM vitals
        WHERE user_id = ?
        ORDER BY recorded_at DESC
        LIMIT 1
    """, (user_id,))
    
    row = cursor.fetchone()
    conn.close()
    
    if row:
        return {
            "bp": {"systolic": row[0], "diastolic": row[1], "last_checked": row[5]},
            "sugar": {"level": row[2], "last_checked": row[5]},
            "heart_rate": {"bpm": row[3], "last_checked": row[5]}
        }
    return None

def get_vitals_history(user_id: int, days: int = 30, limit: int = 100) -> List[Dict]:
    """Get vitals history with a day range threshold"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    # Calculate the date threshold (ISO format)
    threshold = (datetime.now() - timedelta(days=days)).strftime("%Y-%m-%d %H:%M:%S")
    
    cursor.execute("""
        SELECT bp_systolic, bp_diastolic, sugar_level, heart_rate, notes, recorded_at
        FROM vitals
        WHERE user_id = ? AND recorded_at >= ?
        ORDER BY recorded_at DESC
        LIMIT ?
    """, (user_id, threshold, limit))
    
    history = []
    for row in cursor.fetchall():
        history.append({
            "bp_systolic": row[0],
            "bp_diastolic": row[1],
            "sugar_level": row[2],
            "heart_rate": row[3],
            "notes": row[4],
            "recorded_at": row[5]
        })
    
    conn.close()
    return history


def get_untaken_medicines_count(user_id: int = 1) -> int:
    """Get count of untaken medicines for a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT COUNT(*) 
        FROM medicines 
        WHERE user_id = ? AND taken = 0
    """, (user_id,))
    
    count = cursor.fetchone()[0]
    conn.close()
    return count


def get_all_users() -> List[Dict]:
    """Get all users for admin dashboard"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT id, name, email, phone, role, banned_until, ban_reason, preferred_language, created_at
        FROM users
        ORDER BY created_at DESC
    """)
    
    users = []
    for row in cursor.fetchall():
        users.append({
            "id": row[0],
            "name": row[1],
            "email": row[2],
            "phone": row[3],
            "role": row[4],
            "banned_until": row[5],
            "ban_reason": row[6],
            "preferred_language": row[7],
            "created_at": row[8]
        })
    
    conn.close()
    return users

def create_user(name: str, email: str, password: str, phone: str = None, role: str = "user") -> Optional[Dict]:
    """Create a new user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    try:
        cursor.execute("""
            INSERT INTO users (name, email, password, phone, role)
            VALUES (?, ?, ?, ?, ?)
        """, (name, email, password, phone, role))
        
        user_id = cursor.lastrowid
        conn.commit()
        
        return {
            "id": user_id,
            "name": name,
            "email": email,
            "phone": phone,
            "role": role
        }
    except sqlite3.IntegrityError:
        conn.close()
        return None  # Email already exists

def ban_user(user_id: int, days: int, reason: str) -> bool:
    """Ban a user for specified days"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    banned_until = (datetime.now() + timedelta(days=days)).isoformat()
    
    cursor.execute("""
        UPDATE users 
        SET banned_until = ?, ban_reason = ?
        WHERE id = ?
    """, (banned_until, reason, user_id))
    
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    
    return success

def unban_user(user_id: int) -> bool:
    """Unban a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        UPDATE users 
        SET banned_until = NULL, ban_reason = NULL
        WHERE id = ?
    """, (user_id,))
    
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    
    return success

def delete_user(user_id: int) -> bool:
    """Delete a user and all their data"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    # Delete user's medicines and appointments first
    cursor.execute("DELETE FROM medicines WHERE user_id = ?", (user_id,))
    cursor.execute("DELETE FROM appointments WHERE user_id = ?", (user_id,))
    cursor.execute("DELETE FROM vitals WHERE user_id = ?", (user_id,))
    
    # Delete the user
    cursor.execute("DELETE FROM users WHERE id = ?", (user_id,))
    
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    
    return success

    return success

def update_user_language(user_id: int, language: str) -> bool:
    """Update user's preferred language"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        UPDATE users 
        SET preferred_language = ?
        WHERE id = ?
    """, (language, user_id))
    
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    
    return success

# --- ADVANCED ADMIN SUITE HELPERS ---

def get_content(content_type: str = None) -> List[Dict]:
    """Get all content, optionally filtered by type"""
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    if content_type:
        cursor.execute("SELECT * FROM content WHERE type = ? ORDER BY created_at DESC", (content_type,))
    else:
        cursor.execute("SELECT * FROM content ORDER BY created_at DESC")
    
    results = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return results

def add_content(title: str, body: str, content_type: str, author_id: int) -> Dict:
    """Add new CMS content"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO content (title, body, type, author_id)
        VALUES (?, ?, ?, ?)
    """, (title, body, content_type, author_id))
    content_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return {"id": content_id, "title": title, "type": content_type}

def update_content(content_id: int, title: str, body: str, status: str = 'published') -> bool:
    """Update existing content"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE content 
        SET title = ?, body = ?, status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    """, (title, body, status, content_id))
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return success

def delete_content(content_id: int) -> bool:
    """Delete content"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM content WHERE id = ?", (content_id,))
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return success

def get_media() -> List[Dict]:
    """Get all media assets"""
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM media ORDER BY created_at DESC")
    results = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return results

def add_media(filename: str, url: str, file_type: str, size: int, uploader_id: int) -> Dict:
    """Add media record"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO media (filename, url, file_type, size, uploader_id)
        VALUES (?, ?, ?, ?, ?)
    """, (filename, url, file_type, size, uploader_id))
    media_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return {"id": media_id, "filename": filename, "url": url}

def delete_media(media_id: int) -> bool:
    """Delete media record"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM media WHERE id = ?", (media_id,))
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return success

def add_audit_log(user_id: int, action: str, resource: str = None, details: str = None) -> None:
    """Record administrative action"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO audit_logs (user_id, action, resource, details)
        VALUES (?, ?, ?, ?)
    """, (user_id, action, resource, details))
    conn.commit()
    conn.close()

def get_audit_logs(limit: int = 100) -> List[Dict]:
    """Get chronological audit trail"""
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("""
        SELECT a.*, u.name as user_name 
        FROM audit_logs a 
        LEFT JOIN users u ON a.user_id = u.id 
        ORDER BY a.timestamp DESC LIMIT ?
    """, (limit,))
    results = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return results

def get_site_settings() -> Dict:
    """Get site-wide configuration"""
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM site_settings WHERE id = 1")
    row = cursor.fetchone()
    conn.close()
    if row:
        data = dict(row)
        data['branding'] = json.loads(data['branding_json'] or '{}')
        data['config'] = json.loads(data['system_config_json'] or '{}')
        return data
    return {}

def update_site_settings(branding: Dict = None, config: Dict = None) -> bool:
    """Update site-wide configuration"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    if branding is not None:
        cursor.execute("UPDATE site_settings SET branding_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1", (json.dumps(branding),))
    if config is not None:
        cursor.execute("UPDATE site_settings SET system_config_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1", (json.dumps(config),))
    
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return success

def get_admin_stats() -> Dict:
    """Get summarized statistics for admin overview"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT COUNT(*) FROM users")
    total_users = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM content")
    total_content = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM media")
    total_media = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM audit_logs")
    total_logs = cursor.fetchone()[0]
    
    conn.close()
    
    return {
        "total_users": total_users,
        "total_content": total_content,
        "total_media": total_media,
        "total_logs": total_logs,
        "uptime": "99.98%", # Simulated for now
        "storage_used": "1.2 GB" # Simulated for now
    }

# --- END ADMIN SUITE HELPERS ---

# Initialize admin user if not exists
def init_admin_user():
    """Create permanent admin user"""
    admin_email = "admin@elderlyguardian.com"
    admin_password = "password"
    
    conn = db.get_connection()
    cursor = conn.cursor()
    
    # Check if admin user exists
    cursor.execute("SELECT id FROM users WHERE email = ?", (admin_email,))
    if not cursor.fetchone():
        # Create admin user
        cursor.execute("""
            INSERT INTO users (name, email, password, role)
            VALUES (?, ?, ?, ?)
        """, ("Administrator", admin_email, admin_password, "admin"))
        print("Admin user created successfully")
    else:
        # Force update password for existing admin to ensure access
        cursor.execute("UPDATE users SET password = ? WHERE email = ?", (admin_password, admin_email))
        conn.commit()
        print("Admin user already exists - Password updated")
    
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_locations (
            user_id INTEGER PRIMARY KEY,
            latitude REAL,
            longitude REAL,
            updated_at TEXT,
            status TEXT DEFAULT 'active'
        )
    """)
    
    conn.commit()
    conn.close()

# Initialize database with admin user
init_admin_user()

# --- ADMIN PROFILE HELPERS ---

def update_user_credentials(user_id: int, email: str, password: str) -> bool:
    """Update user email and password"""
    conn = db.get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("UPDATE users SET email = ?, password = ? WHERE id = ?", (email, password, user_id))
        conn.commit()
        return cursor.rowcount > 0
    except Exception as e:
        print(f"Error updating credentials: {e}")
        return False
    finally:
        conn.close()

# --- LOCATION TRACKING HELPERS ---

def update_user_location(user_id: int, lat: float, lng: float):
    """Update or insert user location"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    try:
        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        cursor.execute("""
            INSERT INTO user_locations (user_id, latitude, longitude, updated_at, status)
            VALUES (?, ?, ?, ?, 'active')
            ON CONFLICT(user_id) DO UPDATE SET
            latitude = excluded.latitude,
            longitude = excluded.longitude,
            updated_at = excluded.updated_at,
            status = 'active'
        """, (user_id, lat, lng, now))
        conn.commit()
        return True
    except Exception as e:
        print(f"Location Update Error: {e}")
        return False
    finally:
        conn.close()

def get_active_user_locations(minutes: int = 30):
    """Get locations of users active in the last N minutes"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    # Calculate cutoff time
    cutoff = (datetime.now() - timedelta(minutes=minutes)).strftime("%Y-%m-%d %H:%M:%S")
    
    cursor.execute("""
        SELECT ul.user_id, ul.latitude, ul.longitude, ul.updated_at, u.name, u.email
        FROM user_locations ul
        JOIN users u ON ul.user_id = u.id
        WHERE ul.updated_at > ?
    """, (cutoff,))
    
    rows = cursor.fetchall()
    conn.close()
    
    return [
        {
            "user_id": r[0],
            "lat": r[1],
            "lng": r[2],
            "last_seen": r[3],
            "name": r[4],
            "email": r[5]
        }
        for r in rows
    ]

# --- COMMUNITY CHAT HELPERS ---

def add_chat_message(user_id: int, message: str) -> Dict:
    """Add a new message to the global chat"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO chat_messages (user_id, message)
        VALUES (?, ?)
    """, (user_id, message))
    msg_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return {"id": msg_id, "user_id": user_id, "message": message, "timestamp": datetime.now().isoformat()}

def get_chat_history(days: int = 30) -> List[Dict]:
    """Fetch chat history for the last N days"""
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    # Prune old messages before fetching as requested "history is for 30 days"
    cursor.execute("DELETE FROM chat_messages WHERE timestamp < datetime('now', ?)", (f'-{days} days',))
    conn.commit()

    cursor.execute("""
        SELECT c.*, u.name as user_name 
        FROM chat_messages c
        LEFT JOIN users u ON c.user_id = u.id
        ORDER BY c.timestamp ASC
    """)
    results = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return results

# =====================
# DIRECT MESSAGE (DM) FUNCTIONS
# =====================

def get_dm_conversations(user_id: int) -> List[Dict]:
    """Get all users the current user has DM conversations with"""
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT DISTINCT 
            CASE WHEN sender_id = ? THEN receiver_id ELSE sender_id END as other_user_id,
            MAX(timestamp) as last_message_at
        FROM dm_messages
        WHERE sender_id = ? OR receiver_id = ?
        GROUP BY other_user_id
        ORDER BY last_message_at DESC
    """, (user_id, user_id, user_id))
    
    conversations = []
    for row in cursor.fetchall():
        other_id = row['other_user_id']
        cursor.execute("SELECT id, name, role, avatar_url FROM users WHERE id = ?", (other_id,))
        user_row = cursor.fetchone()
        if user_row:
            cursor.execute("SELECT COUNT(*) FROM dm_messages WHERE sender_id = ? AND receiver_id = ? AND read = 0", (other_id, user_id))
            unread = cursor.fetchone()[0]
            cursor.execute("SELECT message FROM dm_messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?) ORDER BY timestamp DESC LIMIT 1", (user_id, other_id, other_id, user_id))
            last_msg = cursor.fetchone()
            conversations.append({
                "user_id": user_row['id'], "name": user_row['name'], "role": user_row['role'],
                "avatar_url": user_row['avatar_url'], "last_message_at": row['last_message_at'],
                "last_message": last_msg['message'][:50] if last_msg else None, "unread_count": unread
            })
    conn.close()
    return conversations

def get_dm_history(user_id: int, other_user_id: int, limit: int = 100) -> List[Dict]:
    """Get DM history between two users"""
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("""
        SELECT dm.*, u.name as sender_name, u.avatar_url as sender_avatar
        FROM dm_messages dm LEFT JOIN users u ON dm.sender_id = u.id
        WHERE (dm.sender_id = ? AND dm.receiver_id = ?) OR (dm.sender_id = ? AND dm.receiver_id = ?)
        ORDER BY dm.timestamp ASC LIMIT ?
    """, (user_id, other_user_id, other_user_id, user_id, limit))
    messages = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return messages

def block_user_dm(user_id: int, blocked_id: int):
    """Block a user from sending DMs"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("INSERT OR IGNORE INTO dm_blocks (user_id, blocked_id) VALUES (?, ?)", (user_id, blocked_id))
    conn.commit()
    conn.close()

def unblock_user_dm(user_id: int, blocked_id: int):
    """Unblock a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM dm_blocks WHERE user_id = ? AND blocked_id = ?", (user_id, blocked_id))
    conn.commit()
    conn.close()

def is_dm_blocked(user_id: int, other_id: int) -> bool:
    """Check if either user has blocked the other"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT 1 FROM dm_blocks WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)", 
                   (user_id, other_id, other_id, user_id))
    blocked = cursor.fetchone() is not None
    conn.close()
    return blocked

def get_blocked_users(user_id: int) -> List[int]:
    """Get list of users blocked by this user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT blocked_id FROM dm_blocks WHERE user_id = ?", (user_id,))
    blocked_ids = [row[0] for row in cursor.fetchall()]
    conn.close()
    return blocked_ids

def send_dm(sender_id: int, receiver_id: int, message: str, attachment_url: str = None, attachment_type: str = None) -> Dict:
    """Send a direct message"""
    if is_dm_blocked(sender_id, receiver_id):
        raise Exception("Messaging is blocked between these users.")
        
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO dm_messages (sender_id, receiver_id, message, attachment_url, attachment_type) VALUES (?, ?, ?, ?, ?)", 
                   (sender_id, receiver_id, message, attachment_url, attachment_type))
    msg_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return {"id": msg_id, "sender_id": sender_id, "receiver_id": receiver_id, "message": message, "attachment_url": attachment_url, "attachment_type": attachment_type}

def mark_dms_read(user_id: int, other_user_id: int) -> int:
    """Mark all DMs from other_user as read"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE dm_messages SET read = 1 WHERE sender_id = ? AND receiver_id = ? AND read = 0", (other_user_id, user_id))
    updated = cursor.rowcount
    conn.commit()
    conn.close()
    return updated

def clear_dm_history(user_id: int, other_id: int):
    """Delete all messages between two users"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM dm_messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)", 
                   (user_id, other_id, other_id, user_id))
    conn.commit()
    conn.close()

def update_dm_message(msg_id: int, message: str):
    """Update a DM message"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE dm_messages SET message = ? WHERE id = ?", (message, msg_id))
    conn.commit()
    conn.close()

def delete_dm_message(msg_id: int):
    """Delete a DM message"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE dm_messages SET is_deleted = 1 WHERE id = ?", (msg_id,))
    conn.commit()
    conn.close()

def delete_chat_message(msg_id: int):
    """Soft delete a chat message"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE chat_messages SET is_deleted = 1 WHERE id = ?", (msg_id,))
    conn.commit()
    conn.close()

# =====================
# CHANNEL ROLES FUNCTIONS
# =====================

def get_channel_roles(channel_id: str) -> List[Dict]:
    """Get all users with roles in a channel"""
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("""
        SELECT cr.*, u.name as user_name, u.email as user_email
        FROM channel_roles cr
        LEFT JOIN users u ON cr.user_id = u.id
        WHERE cr.channel_id = ?
        ORDER BY CASE cr.role WHEN 'owner' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END
    """, (channel_id,))
    results = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return results

def set_channel_role(channel_id: str, user_id: int, role: str) -> bool:
    """Assign a role to a user in a channel (owner, moderator, member)"""
    if role not in ['owner', 'moderator', 'member']:
        return False
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO channel_roles (channel_id, user_id, role) VALUES (?, ?, ?)
        ON CONFLICT(channel_id, user_id) DO UPDATE SET role = excluded.role
    """, (channel_id, user_id, role))
    conn.commit()
    conn.close()
    return True

def remove_channel_role(channel_id: str, user_id: int) -> bool:
    """Remove a user's role from a channel"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM channel_roles WHERE channel_id = ? AND user_id = ?", (channel_id, user_id))
    conn.commit()
    conn.close()
    return True

def get_user_channel_role(channel_id: str, user_id: int) -> Optional[str]:
    """Get a user's role in a specific channel"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT role FROM channel_roles WHERE channel_id = ? AND user_id = ?", (channel_id, user_id))
    row = cursor.fetchone()
    conn.close()
    return row[0] if row else None

def is_channel_moderator(channel_id: str, user_id: int) -> bool:
    """Check if user is owner or moderator of a channel"""
    role = get_user_channel_role(channel_id, user_id)
    return role in ['owner', 'moderator']

if __name__ == "__main__":
    # Test database functions
    print("Testing SQLite Database...")
    
    medicines = get_medicines()
    print(f"Found {len(medicines)} medicines")
    
    appointments = get_appointments()
    print(f"Found {len(appointments)} appointments")
    
    untaken = get_untaken_medicines_count()
    print(f"{untaken} medicines remaining today")
    
    print("Database test completed successfully!")
