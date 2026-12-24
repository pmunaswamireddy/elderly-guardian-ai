import os
from typing import List, Dict, Optional
from supabase import create_client, Client
from datetime import datetime, timedelta
from security import sanitize_postgrest_value, verify_password, hash_password

# Load credentials from environment
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY") # Service role key for backend access

supabase: Client = None
if SUPABASE_URL and SUPABASE_KEY:
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

class SupabaseDB:
    def __init__(self):
        self.active = supabase is not None

    # Users
    def authenticate_user(self, email: str, password: str) -> Optional[Dict]:
        if not self.active: return None
        # Note: In production, use Supabase Auth. For this migration, we check the 'users' table.
        safe = sanitize_postgrest_value(email)
        res = supabase.table("users").select("*").or_(f"email.eq.{safe},name.eq.{safe}").limit(1).execute()
        if not res.data:
            return None
        user = res.data[0]
        if not verify_password(password, user.get("password")):
            return None
        user.pop("password", None)
        return user
        return res.data[0] if res.data else None

    def create_user(self, name: str, email: str, password: str, phone: str = "") -> Optional[Dict]:
        if not self.active: return None
        data = {"name": name, "email": email, "password": hash_password(password), "phone": phone, "role": "user"}
        res = supabase.table("users").insert(data).execute()
        return res.data[0] if res.data else None

    def get_user_by_id(self, user_id: int) -> Optional[Dict]:
        if not self.active: return None
        res = supabase.table("users").select("*").eq("id", user_id).execute()
        return res.data[0] if res.data else None

    # Medicines
    def get_medicines(self, user_id: int) -> List[Dict]:
        if not self.active: return []
        res = supabase.table("medicines").select("*").eq("user_id", user_id).execute()
        return res.data

    def add_medicine(self, user_id: int, name: str, dosage: str, time: str, after_meal: bool, end_date: str = None) -> bool:
        if not self.active: return False
        data = {"user_id": user_id, "name": name, "dosage": dosage, "time": time, "after_meal": after_meal, "end_date": end_date}
        res = supabase.table("medicines").insert(data).execute()
        return len(res.data) > 0

    # Vitals
    def save_vitals(self, user_id: int, sys: int, dia: int, sugar: int, hr: int, notes: str = ""):
        if not self.active: return
        data = {"user_id": user_id, "bp_systolic": sys, "bp_diastolic": dia, "sugar_level": sugar, "heart_rate": hr, "notes": notes}
        supabase.table("vitals").insert(data).execute()

    def get_vitals_history(self, user_id: int, limit: int = 100) -> List[Dict]:
        if not self.active: return []
        res = supabase.table("vitals").select("*").eq("user_id", user_id).order("recorded_at", desc=True).limit(limit).execute()
        return res.data

    # Chat
    def get_chat_history(self, channel: str = "general", limit: int = 50) -> List[Dict]:
        if not self.active: return []
        res = supabase.table("chat_messages").select("*, users(name, avatar_url)").eq("channel", channel).eq("is_deleted", False).order("timestamp", desc=True).limit(limit).execute()
        return res.data

    def send_chat_message(self, user_id: int, message: str, channel: str = "general") -> Optional[Dict]:
        if not self.active: return None
        data = {"user_id": user_id, "message": message, "channel": channel}
        res = supabase.table("chat_messages").insert(data).execute()
        return res.data[0] if res.data else None

    # Medicines (Continued)
    def update_medicine(self, medicine_id: int, taken: bool) -> bool:
        if not self.active: return False
        res = supabase.table("medicines").update({"taken": taken, "last_taken_at": datetime.now().isoformat()}).eq("id", medicine_id).execute()
        return len(res.data) > 0

    def delete_medicine(self, medicine_id: int) -> bool:
        if not self.active: return False
        res = supabase.table("medicines").delete().eq("id", medicine_id).execute()
        return len(res.data) > 0

    # User Settings & Profile
    def update_user_language(self, user_id: int, lang: str) -> bool:
        if not self.active: return False
        res = supabase.table("users").update({"preferred_language": lang}).eq("id", user_id).execute()
        return len(res.data) > 0

    def ban_user(self, user_id: int, days: int = 7, reason: str = ""):
        if not self.active: return
        until = (datetime.now() + timedelta(days=days)).isoformat()
        supabase.table("users").update({"banned_until": until, "ban_reason": reason}).eq("id", user_id).execute()

    def get_all_users(self, limit: int = 50, offset: int = 0) -> List[Dict]:
        if not self.active: return []
        res = supabase.table("users").select("*").range(offset, offset + limit - 1).execute()
        return res.data

    # Location
    def update_user_location(self, user_id: int, lat: float, lng: float):
        if not self.active: return
        data = {"user_id": user_id, "latitude": lat, "longitude": lng, "updated_at": datetime.now().isoformat()}
        supabase.table("user_locations").upsert(data, on_conflict="user_id").execute()

    def get_active_user_locations(self) -> List[Dict]:
        if not self.active: return []
        res = supabase.table("user_locations").select("*, users(name)").eq("status", "active").execute()
        return res.data

    # Appointments
    def get_appointments(self, user_id: int) -> List[Dict]:
        if not self.active: return []
        res = supabase.table("appointments").select("*").eq("user_id", user_id).execute()
        return res.data

    def add_appointment(self, user_id: int, doctor: str, date: str, time: str, reason: str) -> bool:
        if not self.active: return False
        data = {"user_id": user_id, "doctor_name": doctor, "date": date, "time": time, "reason": reason}
        res = supabase.table("appointments").insert(data).execute()
        return len(res.data) > 0

    # Audit Logs
    def get_audit_logs(self, limit: int = 100) -> List[Dict]:
        if not self.active: return []
        res = supabase.table("audit_logs").select("*, users(name)").order("timestamp", desc=True).limit(limit).execute()
        return res.data

    def add_audit_log(self, user_id: int, action: str, resource: str = None, details: str = None):
        if not self.active: return
        data = {"user_id": user_id, "action": action, "resource": resource, "details": details}
        supabase.table("audit_logs").insert(data).execute()

    # CMS
    def get_content(self, type_filter: str = None) -> List[Dict]:
        if not self.active: return []
        query = supabase.table("content").select("*").order("updated_at", desc=True)
        if type_filter:
            query = query.eq("type", type_filter)
        res = query.execute()
        return res.data

    def add_content(self, title: str, body: str, content_type: str, author_id: int) -> Optional[Dict]:
        if not self.active: return None
        data = {"title": title, "body": body, "type": content_type, "author_id": author_id}
        res = supabase.table("content").insert(data).execute()
        return res.data[0] if res.data else None

    def update_content(self, content_id: int, title: str, body: str, status: str = "published") -> bool:
        if not self.active: return False
        res = supabase.table("content").update({"title": title, "body": body, "status": status, "updated_at": datetime.now().isoformat()}).eq("id", content_id).execute()
        return len(res.data) > 0

    def delete_content(self, content_id: int) -> bool:
        if not self.active: return False
        res = supabase.table("content").delete().eq("id", content_id).execute()
        return len(res.data) > 0

    # Media
    def get_media(self) -> List[Dict]:
        if not self.active: return []
        res = supabase.table("media").select("*").order("created_at", desc=True).execute()
        return res.data

    def add_media(self, filename: str, url: str, file_type: str, size: int, uploader_id: int) -> Optional[Dict]:
        if not self.active: return None
        data = {"filename": filename, "url": url, "file_type": file_type, "size": size, "uploader_id": uploader_id}
        res = supabase.table("media").insert(data).execute()
        return res.data[0] if res.data else None

    def delete_media(self, media_id: int) -> bool:
        if not self.active: return False
        res = supabase.table("media").delete().eq("id", media_id).execute()
        return len(res.data) > 0

    # Analytics & Stats
    def get_site_stats(self) -> Dict:
        if not self.active: return {"total_users": 0, "total_content": 0, "total_media": 0, "uptime": "99.9%"}
        users = supabase.table("users").select("id", count="exact").execute()
        content = supabase.table("content").select("id", count="exact").execute()
        media = supabase.table("media").select("id", count="exact").execute()
        return {
            "total_users": users.count,
            "total_content": content.count,
            "total_media": media.count,
            "uptime": "99.98%",
            "storage_used": "1.2 GB"
        }

    def get_active_user_locations(self) -> List[Dict]:
        if not self.active: return []
        res = supabase.table("user_locations").select("*, users(name, email)").eq("status", "active").execute()
        formatted = []
        for item in res.data:
            formatted.append({
                "user_id": item["user_id"],
                "lat": item["latitude"],
                "lng": item["longitude"],
                "last_seen": item["updated_at"],
                "name": item["users"]["name"] if item["users"] else "Unknown",
                "email": item["users"]["email"] if item["users"] else "N/A"
            })
        return formatted

    # Profile & Admin
    def update_user_credentials(self, user_id: int, email: str, password: str) -> bool:
        if not self.active: return False
        res = supabase.table("users").update({"email": email, "password": password}).eq("id", user_id).execute()
        return len(res.data) > 0

    def get_site_settings(self) -> Dict:
        if not self.active: return {"branding": {}, "config": {}}
        res = supabase.table("site_settings").select("*").eq("id", 1).execute()
        if res.data:
            item = res.data[0]
            import json
            branding = json.loads(item["branding_json"]) if isinstance(item["branding_json"], str) else item["branding_json"]
            config = json.loads(item["system_config_json"]) if isinstance(item["system_config_json"], str) else item["system_config_json"]
            return {"branding": branding, "config": config}
        return {"branding": {"site_name": "Elderly Guardian AI"}, "config": {}}

    def update_site_settings(self, branding: Dict, config: Dict) -> bool:
        if not self.active: return False
        import json
        data = {
            "id": 1,
            "branding_json": json.dumps(branding) if isinstance(branding, dict) else branding,
            "system_config_json": json.dumps(config) if isinstance(config, dict) else config,
            "updated_at": datetime.now().isoformat()
        }
        res = supabase.table("site_settings").upsert(data, on_conflict="id").execute()
        return len(res.data) > 0

    def get_monitor_stats(self) -> Dict:
        # Resource monitoring is usually external, but we return mock data matched to frontend
        return {
            "cpu": {"percent": 42, "cores": 8, "history": [20, 25, 30, 45, 40, 38, 42, 45, 50, 48, 42, 40]},
            "db": {"latency": 15, "rpm": 450, "load": 25, "nodes": 3},
            "network": {"throughput": 1.2, "load": 15, "nodes_online": 12, "ping": 28},
            "system": {"uptime": "14d 6h 22m", "temp": 45, "requests": "1.2M", "error_rate": 0.02}
        }

# Global internal instance
_db_internal = SupabaseDB()

# Module-level exports for main.py (fully compatible with database_simple)
def authenticate_user(email: str, password: str): return _db_internal.authenticate_user(email, password)
def create_user(name: str, email: str, password: str, phone: str = ""): return _db_internal.create_user(name, email, password, phone)
def get_user_by_id(user_id: int): return _db_internal.get_user_by_id(user_id)
def get_medicines(user_id: int): return _db_internal.get_medicines(user_id)
def add_medicine(u, n, d, t, a, e=None): return _db_internal.add_medicine(u, n, d, t, a, e)
def update_medicine(mid, taken): return _db_internal.update_medicine(mid, taken)
def delete_medicine(mid): return _db_internal.delete_medicine(mid)
def save_vitals(u, s, d, sugar, h, n=""): return _db_internal.save_vitals(u, s, d, sugar, h, n)
def get_vitals_history(u, l=100): return _db_internal.get_vitals_history(u, l)
def update_user_language(u, l): return _db_internal.update_user_language(u, l)
def get_all_users(l=50, o=0): return _db_internal.get_all_users(l, o)
def update_user_location(u, la, ln): return _db_internal.update_user_location(u, la, ln)
def get_active_user_locations(): return _db_internal.get_active_user_locations()
def get_appointments(u): return _db_internal.get_appointments(u)
def add_appointment(u, d, dt, t, r): return _db_internal.add_appointment(u, d, dt, t, r)

# Admin Suite Exports
def get_site_stats(): return _db_internal.get_site_stats()
def get_analytics_data(): return {"labels": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], "values": [120, 150, 180, 170, 210, 250, 300]}
def get_admin_tasks():
    # In Supabase, we would run count queries. For now, we mirror the summary logic.
    return [
        {"label": "Pending Reports", "count": 2, "highlight": True},
        {"label": "Daily Content Growth", "count": 5, "highlight": False},
        {"label": "Critical Signals", "count": 0, "highlight": False},
    ]
def get_content(t=None): return _db_internal.get_content(t)
def add_content(ti, b, ty, a): return _db_internal.add_content(ti, b, ty, a)
def update_content(i, ti, b, s): return _db_internal.update_content(i, ti, b, s)
def delete_content(i): return _db_internal.delete_content(i)
def get_audit_logs(l=100): return _db_internal.get_audit_logs(l)
def add_audit_log(u, a, r=None, d=None): return _db_internal.add_audit_log(u, a, r, d)
def get_media(): return _db_internal.get_media()
def add_media(f, u, t, s, up): return _db_internal.add_media(f, u, t, s, up)
def delete_media(i): return _db_internal.delete_media(i)
def update_user_credentials(u, e, p): return _db_internal.update_user_credentials(u, e, p)
def get_site_settings(): return _db_internal.get_site_settings()
def update_site_settings(b, c): return _db_internal.update_site_settings(b, c)
def get_monitor_stats(): return _db_internal.get_monitor_stats()

# Direct DB accessor for legacy parts
db = _db_internal
