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
                end_date TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        """)

        # Migration: Add end_date if missing
        cursor.execute("PRAGMA table_info(medicines)")
        columns = [info[1] for info in cursor.fetchall()]
        if "end_date" not in columns:
            try:
                cursor.execute("ALTER TABLE medicines ADD COLUMN end_date TEXT")
            except:
                pass
        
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
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN ai_voice_clarity REAL DEFAULT 1.0")
                print(f"[DB DEBUG] Added ai_voice_clarity column")
            except Exception as e:
                print(f"[DB DEBUG] Error adding ai_voice_clarity column: {e}")
        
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
        
        conn.commit()
        conn.close()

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
        SELECT id, name, dosage, time, after_meal, taken, end_date, last_taken_at
        FROM medicines 
        WHERE user_id = ?
        ORDER BY time
    """, (user_id,))
    
    today = datetime.now().strftime("%Y-%m-%d")
    
    medicines = []
    for row in cursor.fetchall():
        # Check if actually taken TODAY
        last_taken = row[7]
        is_taken_today = (last_taken == today)
        
        medicines.append({
            "id": row[0],
            "name": row[1],
            "dosage": row[2],
            "time": row[3],
            "after_meal": bool(row[4]),
            "taken": is_taken_today,
            "end_date": row[6],
            "last_taken_at": last_taken
        })
    
    conn.close()
    return medicines

def add_medicine(user_id: int, name: str, dosage: str, time: str, after_meal: bool, end_date: str = None) -> Dict:
    """Add a new medicine for a user"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        INSERT INTO medicines (user_id, name, dosage, time, after_meal, taken, end_date)
        VALUES (?, ?, ?, ?, ?, 0, ?)
    """, (user_id, name, dosage, time, int(after_meal), end_date))
    
    medicine_id = cursor.lastrowid
    conn.commit()
    conn.close()
    
    return {
        "id": medicine_id,
        "name": name,
        "dosage": dosage,
        "time": time,
        "after_meal": after_meal,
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

def update_medicine(medicine_id: int, taken: bool) -> bool:
    """Update medicine taken status with daily rescheduling"""
    conn = db.get_connection()
    cursor = conn.cursor()
    
    today = datetime.now().strftime("%Y-%m-%d") if taken else None
    
    cursor.execute("""
        UPDATE medicines 
        SET taken = ?, last_taken_at = ? 
        WHERE id = ?
    """, (int(taken), today, medicine_id))
    
    success = cursor.rowcount > 0
    conn.commit()
    conn.close()
    
    return success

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

def get_vitals_history(user_id: int, limit: int = 50) -> List[Dict]:
    conn = db.get_connection()
    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT bp_systolic, bp_diastolic, sugar_level, heart_rate, notes, recorded_at
        FROM vitals
        WHERE user_id = ?
        ORDER BY recorded_at DESC
        LIMIT ?
        """,
        (user_id, limit)
    )

    rows = cursor.fetchall()
    conn.close()

    history: List[Dict] = []
    for row in rows:
        history.append({
            "bp_systolic": row[0],
            "bp_diastolic": row[1],
            "sugar_level": row[2],
            "heart_rate": row[3],
            "notes": row[4],
            "recorded_at": row[5]
        })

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

# Initialize admin user if not exists
def init_admin_user():
    """Create permanent admin user"""
    admin_email = "admin@elderlyguardian.com"
    admin_password = "admin123"
    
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
        print("Admin user already exists")
    
    conn.commit()
    conn.close()

# Initialize database with admin user
init_admin_user()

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
