from fastapi import FastAPI, UploadFile, File, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn
import random
from datetime import datetime, timedelta, timezone
from pydantic import BaseModel
from typing import List, Optional
import os
import sqlite3
from fuzzywuzzy import fuzz
import edge_tts
from fastapi.responses import StreamingResponse
import io
import httpx
import json
import base64
from groq import Groq

# Neural Voice Mapping (Microsoft Edge Voices)
NEURAL_VOICES = {
    'en': 'en-US-ChristopherNeural', # High quality English
    'hi': 'hi-IN-SwaraNeural',       # High quality Hindi
    'ta': 'ta-IN-PallaviNeural',     # Tamil
    'te': 'te-IN-ShrutiNeural',      # Telugu
    'kn': 'kn-IN-GaganNeural',       # Kannada
    'ml': 'ml-IN-SobhanaNeural',     # Malayalam
    'gu': 'gu-IN-DhwaniNeural',      # Gujarati
    'bn': 'bn-IN-TanishaaNeural',    # Bengali
    'mr': 'mr-IN-AarohiNeural',      # Marathi
    'pa': 'pa-IN-OjasNeural',        # Punjabi
    'ur': 'ur-IN-GulshanNeural',     # Urdu
    # Fallbacks / Extras
    'en-US': 'en-US-ChristopherNeural',
    'en-IN': 'en-IN-NeerjaNeural'
}

# CONFIG: API Keys
GROQ_API_KEY = os.getenv("GROQ_API_KEY") or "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"

# Import simple database
from database_simple import (
    get_medicines, add_medicine, update_medicine, 
    get_appointments, add_appointment, get_untaken_medicines_count,
    authenticate_user, create_user, save_vitals, get_latest_vitals,
    get_all_users, ban_user, unban_user, delete_user, update_user_language,
    get_vitals_history, delete_medicine, mark_medicine_missed, get_missed_medicines,
    update_user_location, get_active_user_locations, update_medicine_details,
    get_dm_conversations, get_dm_history, send_dm, mark_dms_read,
    block_user_dm, unblock_user_dm, is_dm_blocked, get_blocked_users,
    clear_dm_history, update_dm_message, delete_dm_message, delete_chat_message,
    get_channel_roles, set_channel_role, remove_channel_role, get_user_channel_role, is_channel_moderator,
    db # Import direct DB for history access
)

app = FastAPI(title="Elderly Guardian AI API")

# Mount uploads for static access
from fastapi.staticfiles import StaticFiles
os.makedirs("uploads", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# Add CORS middleware for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Data Models
class UserRegister(BaseModel):
    name: str
    email: str
    password: str
    phone: Optional[str] = ""

class UserLogin(BaseModel):
    name_or_email: str
    password: str

class Medicine(BaseModel):
    id: Optional[int] = None
    name: str
    dosage: str
    time: str
    after_meal: bool
    end_date: Optional[str] = None
    taken: bool = False
    user_id: Optional[int] = None

class Vitals(BaseModel):
    user_id: int
    bp_systolic: int
    bp_diastolic: int
    sugar_level: int
    heart_rate: int
    notes: Optional[str] = ""

class Appointment(BaseModel):
    user_id: int
    doctor_name: str
    date: str
    time: str
    reason: str

class VoiceCommand(BaseModel):
    text: str
    user_id: int
    language: str = "en"

@app.get("/")
async def root():
    return {
        "status": "online",
        "service": "Elderly Guardian AI Core",
        "message": "AI Agents stand ready.",
        "version": "2.0.0",
        "features": ["OCR", "Voice Recognition", "Facial Analysis", "Vitals Monitoring", "AI Assistant"]
    }

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat()
    }

# Authentication
@app.post("/api/signup")
async def signup(user: UserRegister):
    new_user = create_user(user.name, user.email, user.password, user.phone)
    if new_user: return {"success": True, "user": new_user}
    raise HTTPException(status_code=400, detail="User already exists")

@app.post("/api/login")
async def login(user: UserLogin):
    auth_user = authenticate_user(user.name_or_email, user.password)
    if auth_user: return {"success": True, "user": auth_user}
    raise HTTPException(status_code=401, detail="Invalid credentials")

# Settings
class UserSettings(BaseModel):
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    preferred_language: Optional[str] = "en"
    voice_enabled: Optional[bool] = True
    ai_enabled: Optional[bool] = True
    voice_reminders_enabled: Optional[bool] = True
    ai_language: Optional[str] = "en"
    ai_always_active: Optional[bool] = False

@app.put("/api/settings/{user_id}")
async def update_settings(user_id: int, settings: UserSettings):
    from database_simple import update_user_settings
    if update_user_settings(user_id, settings.dict()): return {"success": True}
    raise HTTPException(status_code=400, detail="Failed to update settings")

# Medication endpoints
@app.get("/medicines")
async def get_medicines_endpoint(user_id: int):
    return {"medicines": get_medicines(user_id)}

@app.post("/medicines")
async def add_medicine_endpoint(medicine: Medicine):
    if not medicine.user_id: raise HTTPException(status_code=400, detail="user_id required")
    new_med = add_medicine(medicine.user_id, medicine.name, medicine.dosage, medicine.time, medicine.after_meal, end_date=medicine.end_date)
    return {"success": True, "medicine": new_med}

@app.put("/medicines/{medicine_id}")
async def update_medicine_endpoint(medicine_id: int, medicine: Medicine):
    if update_medicine_details(medicine_id, medicine.name, medicine.dosage, medicine.time, medicine.after_meal):
        return {"success": True}
    raise HTTPException(status_code=404, detail="Not found")

@app.delete("/medicines/{medicine_id}")
async def delete_medicine_endpoint(medicine_id: int):
    if delete_medicine(medicine_id): return {"success": True}
    raise HTTPException(status_code=404, detail="Not found")

@app.post("/medicines/{medicine_id}/taken")
async def mark_taken_endpoint(medicine_id: int):
    # This calls the fixed function in database_simple.py
    if update_medicine(medicine_id, True): return {"success": True}
    raise HTTPException(status_code=404, detail="Not found")

@app.post("/medicines/{medicine_id}/missed")
@app.get("/medicines/{medicine_id}/missed")
async def mark_missed_endpoint(medicine_id: int):
    if mark_medicine_missed(medicine_id): return {"success": True}
    raise HTTPException(status_code=404, detail="Not found")

@app.get("/medicines/history")
async def get_medicine_history(user_id: int, days: int = 60):
    return {"success": True, "history": db.get_history(user_id, days)}

@app.delete("/medicines/history/{history_id}")
async def delete_history_item(history_id: int):
    db.delete_history_item(history_id)
    return {"success": True}

# OCR Prescription
@app.post("/ocr/prescription")
async def ocr_prescription(file: UploadFile = File(...)):
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Invalid file type")
    try:
        contents = await file.read()
        base64_image = base64.b64encode(contents).decode('utf-8')
        prompt = """
        Analyze this prescription image. Extract only clearly visible medications.
        For each, identify: Name, Dosage, Timing.
        
        CRITICAL RULES:
        1. Output as a STRICT JSON object: {"medications": [{"name": "...", "dosage": "...", "timing": "..."}]}
        2. If the text is illegible or no medications are present, return {"medications": []}.
        3. DO NOT GUESS or hallucinate. Do not output 'Amoxicillin' or 'Ibuprofen' unless clearly written in the image.
        4. Do not include Example/Placeholder data.
        """
        async with httpx.AsyncClient() as client:
            print(f"[OCR] Sending to Groq Vision API...")
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                json={
                    "model": "meta-llama/llama-4-scout-17b-16e-instruct",
                    "messages": [{"role": "user", "content": [{"type": "text", "text": prompt}, {"type": "image_url", "image_url": {"url": f"data:{file.content_type};base64,{base64_image}"}}]}],
                    "response_format": {"type": "json_object"}
                },
                timeout=60.0
            )
            result = response.json()
            with open("ocr_debug.json", "w") as f:
                json.dump(result, f, indent=2)
            print(f"[OCR] Groq Response saved to ocr_debug.json")
            
            if 'choices' not in result:
                error_msg = result.get('error', {}).get('message', 'Unknown Groq Error')
                print(f"[OCR ERROR] Groq API returned no choices: {error_msg}")
                raise HTTPException(status_code=500, detail=f"Groq API Error: {error_msg}")
                
            content = result['choices'][0]['message']['content']
            data = json.loads(content)
            data["success"] = True
            print(f"[OCR SUCCESS] Extracted: {len(data.get('medications', []))} medications")
            return data
    except Exception as e:
        print(f"[OCR EXCEPTION] {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# AI Chat
@app.post("/ai/chat")
async def ai_chat(command: VoiceCommand):
    try:
        all_meds = get_medicines(command.user_id)
        med_context = ", ".join([f"{m['name']} ({m['time']})" for m in all_meds if not m['taken']])
        system_prompt = f"You are an Elderly Guardian assistant. Context: {med_context}. Respond in {command.language}."
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                json={
                    "model": "llama-3.3-70b-versatile",
                    "messages": [{"role": "system", "content": system_prompt}, {"role": "user", "content": command.text}],
                    "response_format": {"type": "json_object"}
                }
            )
            data = response.json()
            return {"response": json.loads(data['choices'][0]['message']['content']).get("response_text", data['choices'][0]['message']['content'])}
    except:
        return {"response": "I'm sorry, I'm having trouble right now."}

# Vitals
@app.get("/api/vitals")
async def get_vitals(user_id: int = 1):
    vitals = get_latest_vitals(user_id)
    if not vitals: return {"bp": {"systolic": 0, "diastolic": 0, "last_checked": "Never"}, "sugar": {"level": 0, "last_checked": "Never"}, "heart_rate": {"bpm": 0, "last_checked": "Never"}}
    return vitals

@app.post("/api/vitals")
async def post_vitals(vitals: Vitals):
    save_vitals(vitals.user_id, vitals.bp_systolic, vitals.bp_diastolic, vitals.sugar_level, vitals.heart_rate, vitals.notes)
    return {"success": True}

@app.get("/api/vitals/history")
async def get_vitals_history_endpoint(user_id: int, limit: int = 100):
    return {"history": get_vitals_history(user_id)[:limit]}

@app.post("/health/analyze")
async def analyze_health(vitals: dict):
    # Expects raw vitals dict or Vitals model format
    # Frontend passes: {bp: {systolic, ...}, sugar: {...}, heart_rate: ...}
    
    try:
        # Extract meaningful values safely
        systolic = vitals.get('bp', {}).get('systolic') or vitals.get('bp_systolic') or 0
        diastolic = vitals.get('bp', {}).get('diastolic') or vitals.get('bp_diastolic') or 0
        sugar = vitals.get('sugar', {}).get('level') or vitals.get('sugar_level') or 0
        hr = vitals.get('heart_rate', {}).get('bpm') or vitals.get('heart_rate') or 0
        
        prompt = f"""
        Analyze these vitals for an elderly patient:
        Blood Pressure: {systolic}/{diastolic} mmHg
        Blood Sugar: {sugar} mg/dL
        Heart Rate: {hr} bpm
        
        Output a JSON object with:
        1. "analysis": A 1-sentence comforting summary of their status.
        2. "recommendations": A list of 3 simple, actionable health tips (e.g. "Drink water", "Take a short walk").
        
        Example: {{"analysis": "Your blood pressure is slightly high but stable.", "recommendations": ["Reduce salt intake", "Rest for 15 minutes", "Stay hydrated"]}}
        """
        
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                json={
                    "model": "llama-3.3-70b-versatile",
                    "messages": [{"role": "system", "content": "You are a compassionate medical AI assistant."}, {"role": "user", "content": prompt}],
                    "response_format": {"type": "json_object"}
                },
                timeout=10.0
            )
            data = response.json()
            content = json.loads(data['choices'][0]['message']['content'])
            return content
    except Exception as e:
        print(f"[HEALTH ANALYZE ERROR] {e}")
        # Fallback response
        return {
            "analysis": "Unable to generate AI analysis at the moment, but your records are saved.",
            "recommendations": ["Monitor your vitals", "Stay hydrated", "Consult doctor if feeling unwell"]
        }

# Speech
class SpeechRequest(BaseModel):
    text: str
    language: str

@app.post("/api/generate-speech")
async def generate_speech(request: SpeechRequest):
    try:
        voice = NEURAL_VOICES.get(request.language.split('-')[0], 'en-US-ChristopherNeural')
        communicate = edge_tts.Communicate(request.text, voice)
        audio_stream = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio": audio_stream.write(chunk["data"])
        audio_stream.seek(0)
        return StreamingResponse(audio_stream, media_type="audio/mpeg")
    except:
        raise HTTPException(status_code=500, detail="Speech failed")

# Appointments
@app.post("/appointments")
async def create_appointment_endpoint(appo: Appointment):
    res = add_appointment(appo.user_id, appo.doctor_name, appo.date, appo.time, appo.reason)
    return {"success": True, "appointment": res}

@app.get("/appointments")
async def get_appointments_endpoint(user_id: int):
    return {"appointments": get_appointments(user_id)}

# Admin Stats
@app.get("/admin/stats")
async def get_admin_stats():
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM users")
    u_count = cursor.fetchone()[0]
    conn.close()
    return {"total_users": u_count, "uptime": "99.9%"}

# Community Chat
# Community Chat & Admin
@app.get("/api/channels")
@app.get("/api/channels")
async def get_channels():
    conn = db.get_connection()
    cursor = conn.cursor()
    # Fetch channels with latest message info using correlated subqueries (more robust for SQLite)
    cursor.execute("""
        SELECT 
            c.id, 
            c.name, 
            c.type, 
            c.is_protected, 
            c.read_only, 
            (SELECT timestamp FROM chat_messages WHERE channel = c.id ORDER BY timestamp DESC LIMIT 1) as last_message_at,
            (SELECT user_id FROM chat_messages WHERE channel = c.id ORDER BY timestamp DESC LIMIT 1) as last_message_by
        FROM channels c
    """)
    raw_channels = cursor.fetchall()
    
    channels = []
    for r in raw_channels:
        ch_id = r[0]
        # Get whitelist for this channel
        cursor.execute("SELECT user_id FROM channel_whitelist WHERE channel_id = ?", (ch_id,))
        whitelisted = [row[0] for row in cursor.fetchall()]
        
        channels.append({
            "id": ch_id, 
            "name": r[1], 
            "type": r[2], 
            "is_protected": bool(r[3]), 
            "read_only": bool(r[4]),
            "last_message_at": r[5], 
            "last_message_by": r[6], # User ID of last sender
            "whitelisted_users": whitelisted
        })
    conn.close()
    return {"channels": channels}

class ChannelCreate(BaseModel):
    id: str
    name: str
    read_only: bool = False

@app.post("/api/channels")
async def create_channel(ch: ChannelCreate):
    conn = db.get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("INSERT INTO channels (id, name, type, is_protected, read_only) VALUES (?, ?, 'text', 0, ?)", (ch.id, ch.name, int(ch.read_only)))
        conn.commit()
        return {"success": True}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        conn.close()

class ChannelUpdate(BaseModel):
    name: str
    read_only: bool

@app.put("/api/channels/{channel_id}")
async def update_channel(channel_id: str, ch: ChannelUpdate):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE channels SET name = ?, read_only = ? WHERE id = ?", (ch.name, int(ch.read_only), channel_id))
    conn.commit()
    conn.close()
    return {"success": True}

@app.delete("/api/channels/{channel_id}")
async def delete_channel(channel_id: str):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM channels WHERE id = ?", (channel_id,))
    cursor.execute("DELETE FROM channel_whitelist WHERE channel_id = ?", (channel_id,))
    conn.commit()
    conn.close()
    return {"success": True}

@app.delete("/api/channels/{channel_id}/messages")
async def clear_channel_messages(channel_id: str):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM chat_messages WHERE channel = ?", (channel_id,))
    conn.commit()
    conn.close()
    return {"success": True}

class WhitelistRequest(BaseModel):
    user_id: int

@app.post("/api/channels/{channel_id}/whitelist")
async def add_whitelist(channel_id: str, rec: WhitelistRequest):
    conn = db.get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("INSERT INTO channel_whitelist (channel_id, user_id) VALUES (?, ?)", (channel_id, rec.user_id))
        conn.commit()
        return {"success": True}
    except:
        return {"success": False, "detail": "Already whitelisted or error"}
    finally:
        conn.close()

@app.delete("/api/channels/{channel_id}/whitelist/{user_id}")
async def remove_whitelist(channel_id: str, user_id: int):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM channel_whitelist WHERE channel_id = ? AND user_id = ?", (channel_id, user_id))
    conn.commit()
    conn.close()
    return {"success": True}

# =====================
# CHANNEL ROLES ENDPOINTS
# =====================

class RoleAssignment(BaseModel):
    user_id: int
    role: str  # 'owner', 'moderator', 'member'

@app.get("/api/channels/{channel_id}/roles")
async def get_roles(channel_id: str):
    """Get all users with roles in a channel"""
    roles = get_channel_roles(channel_id)
    return {"roles": roles}

@app.post("/api/channels/{channel_id}/roles")
async def assign_role(channel_id: str, assignment: RoleAssignment, requester_id: int = None):
    """Assign a role to a user (owners or admins can do this)"""
    if requester_id:
        # Check if requester is owner OR admin
        requester_role = get_user_channel_role(channel_id, requester_id)
        
        # Check if user is admin
        conn = db.get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT role FROM users WHERE id = ?", (requester_id,))
        user = cursor.fetchone()
        conn.close()
        is_admin = user and user[0].lower() in ['admin', 'staff']
        
        if requester_role != 'owner' and not is_admin:
            raise HTTPException(status_code=403, detail="Only channel owners or admins can assign roles")
    
    success = set_channel_role(channel_id, assignment.user_id, assignment.role)
    if not success:
        raise HTTPException(status_code=400, detail="Invalid role. Use 'owner', 'moderator', or 'member'")
    return {"success": True}

@app.delete("/api/channels/{channel_id}/roles/{user_id}")
async def delete_role(channel_id: str, user_id: int, requester_id: int = None):
    """Remove a user's role from a channel (owners or admins can do this)"""
    if requester_id:
        requester_role = get_user_channel_role(channel_id, requester_id)
        
        # Check if user is admin
        conn = db.get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT role FROM users WHERE id = ?", (requester_id,))
        user = cursor.fetchone()
        conn.close()
        is_admin = user and user[0].lower() in ['admin', 'staff']
        
        if requester_role != 'owner' and not is_admin:
            raise HTTPException(status_code=403, detail="Only channel owners or admins can remove roles")
    
    remove_channel_role(channel_id, user_id)
    return {"success": True}

@app.get("/api/channels/{channel_id}/roles/{user_id}")
async def get_user_role(channel_id: str, user_id: int):
    """Get a specific user's role in a channel"""
    role = get_user_channel_role(channel_id, user_id)
    return {"role": role, "is_moderator": role in ['owner', 'moderator']}

@app.get("/api/chat/history")
async def get_chat_history(channel: str = "general"):
    conn = db.get_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("""
        SELECT cm.id, cm.user_id, u.name as user_name, cm.message, cm.timestamp, cm.channel, cm.reply_to_id, cm.attachment_url, cm.attachment_type, cm.is_deleted
        FROM chat_messages cm
        JOIN users u ON cm.user_id = u.id
        WHERE cm.channel = ?
        ORDER BY cm.timestamp ASC
        LIMIT 50
    """, (channel,))
    results = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return {"history": results}

class ChatMessage(BaseModel):
    user_id: int
    message: str
    channel: str = "general"
    reply_to_id: int = None
    attachment_url: str = None
    attachment_type: str = None

@app.post("/api/chat/send")
async def send_chat_message(msg: ChatMessage):
    conn = db.get_connection()
    cursor = conn.cursor()
    
    # 0. Check Global Ban
    cursor.execute("SELECT banned_until FROM users WHERE id = ?", (msg.user_id,))
    user_ban_row = cursor.fetchone()
    if user_ban_row and user_ban_row[0] is not None:
        conn.close()
        raise HTTPException(status_code=403, detail="You are globally banned.")

    # 1. Check Channel Ban
    cursor.execute("SELECT 1 FROM channel_bans WHERE user_id = ? AND channel_id = ?", (msg.user_id, msg.channel))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=403, detail="You are banned from this channel.")

    # 1. Check Channel Read-Only Status
    cursor.execute("SELECT read_only FROM channels WHERE id = ?", (msg.channel,))
    row = cursor.fetchone()
    if row and row[0] == 1:
        # 2. Check User Role
        cursor.execute("SELECT role FROM users WHERE id = ?", (msg.user_id,))
        user_row = cursor.fetchone()
        
        is_admin = user_row and user_row[0].lower() == 'admin'
        
        # 3. Check Whitelist
        cursor.execute("SELECT 1 FROM channel_whitelist WHERE channel_id = ? AND user_id = ?", (msg.channel, msg.user_id))
        is_whitelisted = cursor.fetchone() is not None

        if not is_admin and not is_whitelisted:
            conn.close()
            raise HTTPException(status_code=403, detail="This channel is read-only.")

    cursor.execute("INSERT INTO chat_messages (user_id, message, channel, reply_to_id, attachment_url, attachment_type) VALUES (?, ?, ?, ?, ?, ?)", 
                   (msg.user_id, msg.message, msg.channel, msg.reply_to_id, msg.attachment_url, msg.attachment_type))
    conn.commit()
    conn.close()
    return {"success": True}

@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...)):
    try:
        file_ext = os.path.splitext(file.filename)[1]
        filename = f"{datetime.now().timestamp()}{file_ext}"
        path = os.path.join("uploads", filename)
        
        with open(path, "wb") as f:
            content = await file.read()
            f.write(content)
            
        return {"url": f"http://localhost:8004/uploads/{filename}", "type": file.content_type}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/users")
async def get_all_community_users(channel_id: str = None):
    conn = db.get_connection()
    cursor = conn.cursor()
    
    if channel_id:
        cursor.execute("""
            SELECT u.id, u.name, u.role, u.banned_until, u.ban_reason, u.avatar_url, b.reason as channel_ban_reason
            FROM users u
            LEFT JOIN channel_bans b ON u.id = b.user_id AND b.channel_id = ?
        """, (channel_id,))
        users = [{"id": r[0], "name": r[1], "role": r[2], "banned_until": r[3], "ban_reason": r[4], "avatar_url": r[5], "is_banned_in_channel": r[6] is not None, "channel_ban_reason": r[6]} for r in cursor.fetchall()]
    else:
        cursor.execute("SELECT id, name, role, banned_until, ban_reason, avatar_url FROM users")
        users = [{"id": r[0], "name": r[1], "role": r[2], "banned_until": r[3], "ban_reason": r[4], "avatar_url": r[5]} for r in cursor.fetchall()]
    
    conn.close()
    return {"users": users}

@app.delete("/api/chat/message/{msg_id}")
async def delete_chat_message_endpoint(msg_id: int):
    delete_chat_message(msg_id)
    return {"success": True}

class MessageEdit(BaseModel):
    message: str
    user_id: int # Requirement for verification

@app.put("/api/chat/message/{msg_id}")
async def edit_chat_message(msg_id: int, edit: MessageEdit):
    conn = db.get_connection()
    cursor = conn.cursor()
    
    # 1-Hour Security Check
    cursor.execute("SELECT user_id, timestamp, channel FROM chat_messages WHERE id = ?", (msg_id,))
    msg = cursor.fetchone()
    if not msg:
        conn.close()
        raise HTTPException(status_code=404, detail="Message not found")
        
    owner_id, ts, channel = msg
    if owner_id != edit.user_id:
        conn.close()
        raise HTTPException(status_code=403, detail="Not authorized to edit this message")
        
    # Check limit (Allow STAFF/ADMIN to bypass if needed, but per request "within 1 hour" implies strict for everyone or at least users)
    # Let's check user role
    cursor.execute("SELECT role FROM users WHERE id = ?", (edit.user_id,))
    user_role = cursor.fetchone()
    is_admin = user_role and user_role[0].lower() in ['admin', 'staff']
    
    if not is_admin:
        try:
            # Handle various timestamp formats
            ts_clean = ts.replace("Z", "+00:00") if ts else ""
            if " " in ts_clean and "+" not in ts_clean and "-" not in ts_clean[-6:]:
                # SQLite default format: "YYYY-MM-DD HH:MM:SS" (no timezone)
                sent_at = datetime.strptime(ts_clean, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
            else:
                sent_at = datetime.fromisoformat(ts_clean)
            
            if datetime.now(timezone.utc) - sent_at > timedelta(hours=1):
                conn.close()
                raise HTTPException(status_code=403, detail="Messages can only be edited within 1 hour")
        except ValueError:
            # If timestamp parsing fails, allow edit (graceful fallback)
            pass

    cursor.execute("UPDATE chat_messages SET message = ? WHERE id = ?", (edit.message, msg_id))
    conn.commit()
    conn.close()
    return {"success": True}

# Admin / Moderation
@app.get("/admin/users")
async def get_admin_users():
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, name, email, phone, role, banned_until, created_at FROM users")
    users = []
    for r in cursor.fetchall():
        users.append({
            "id": r[0],
            "name": r[1],
            "email": r[2],
            "phone": r[3],
            "role": r[4],
            "banned_until": r[5],
            "created_at": r[6]
        })
    conn.close()
    return {"users": users}

@app.post("/admin/users/{user_id}/ban")
async def admin_ban_user(user_id: int, request: Request):
    data = await request.json() if request.headers.get('content-type') == 'application/json' else {}
    reason = data.get('reason', 'Violating community guidelines')
    
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE users SET banned_until = 'forever', ban_reason = ? WHERE id = ?", (reason, user_id))
    conn.commit()
    conn.close()
    log_audit(data.get('banned_by', 1), "GLOBAL_BAN", f"Banned user {user_id}: {reason}")
    return {"success": True}

@app.post("/admin/users/{user_id}/unban")
async def admin_unban_user(user_id: int):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE users SET banned_until = NULL WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()
    return {"success": True}

@app.get("/api/users/{user_id}/status")
async def get_user_status(user_id: int):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT role, banned_until, name, ban_reason, avatar_url FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    conn.close()
    if row:
        return {"role": row[0], "banned_until": row[1], "name": row[2], "ban_reason": row[3], "avatar_url": row[4]}
    raise HTTPException(status_code=404, detail="User not found")

# Deprecated but kept for compatibility with chat context menu
@app.post("/api/users/{user_id}/ban")
async def ban_user(user_id: int):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE users SET banned_until = 'forever' WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()
    return {"success": True}

# Reporting System
def init_reports_table():
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS reported_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reporter_id INTEGER,
            reported_id INTEGER,
            channel_id INTEGER,
            reason TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    conn.close()

init_reports_table()

@app.post("/api/reports")
async def create_report(request: Request):
    data = await request.json()
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO reported_users (reporter_id, reported_id, channel_id, reason) VALUES (?, ?, ?, ?)",
                   (data.get('reporter_id'), data.get('reported_id'), data.get('channel_id'), data.get('reason')))
    conn.commit()
    conn.close()
    return {"success": True}

@app.get("/admin/reports")
async def get_reports():
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT r.id, r.reporter_id, u1.name as reporter_name, 
               r.reported_id, u2.name as reported_name, 
               r.channel_id, c.name as channel_name, 
               r.reason, r.timestamp
        FROM reported_users r
        LEFT JOIN users u1 ON r.reporter_id = u1.id
        LEFT JOIN users u2 ON r.reported_id = u2.id
        LEFT JOIN channels c ON r.channel_id = c.id
        ORDER BY r.timestamp DESC
    """)
    reports = []
    for row in cursor.fetchall():
        reports.append({
            "id": row[0],
            "reporter_id": row[1],
            "reporter_name": row[2],
            "reported_id": row[3],
            "reported_name": row[4],
            "channel_id": row[5],
            "channel_name": row[6],
            "reason": row[7],
            "timestamp": row[8]
        })
    conn.close()
    conn.close()
    return {"reports": reports}

@app.delete("/api/reports/{report_id}")
async def delete_report(report_id: int):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM reported_users WHERE id = ?", (report_id,))
    conn.commit()
    conn.close()
    return {"success": True}

# --- Audit Logs & Role Management ---

def init_audit_table():
    conn = db.get_connection()
    c = conn.cursor()
    c.execute("""
        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            action TEXT,
            details TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    conn.close()

# Initialize on module load
init_audit_table()

def log_audit(user_id: int, action: str, details: str):
    try:
        conn = db.get_connection()
        c = conn.cursor()
        c.execute("INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)", (user_id, action, details))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Audit Log Error: {e}")

@app.get("/api/audit-logs")
async def get_audit_logs():
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT a.id, a.user_id, u.name, a.action, a.details, a.timestamp 
        FROM audit_logs a
        LEFT JOIN users u ON a.user_id = u.id
        ORDER BY a.timestamp DESC LIMIT 100
    """)
    logs = []
    for r in cursor.fetchall():
        logs.append({
            "id": r[0],
            "user_id": r[1],
            "user_name": r[2] or "Unknown",
            "action": r[3],
            "details": r[4],
            "timestamp": r[5]
        })
    conn.close()
    return {"logs": logs}

class RoleUpdate(BaseModel):
    role: str

@app.put("/api/users/{user_id}/role")
async def update_user_role(user_id: int, update: RoleUpdate):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE users SET role = ? WHERE id = ?", (update.role, user_id))
    conn.commit()
    conn.close()
    log_audit(1, "ROLE_CHANGE", f"Changed user {user_id} role to {update.role}")
    return {"success": True}

class AvatarUpdate(BaseModel):
    avatar_url: str

@app.put("/api/users/{user_id}/avatar")
async def update_user_avatar(user_id: int, update: AvatarUpdate):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE users SET avatar_url = ? WHERE id = ?", (update.avatar_url, user_id))
    conn.commit()
    conn.close()
    return {"success": True, "avatar_url": update.avatar_url}

# --- Channel Bans System ---
def init_channel_bans_table():
    conn = db.get_connection()
    c = conn.cursor()
    c.execute("""
        CREATE TABLE IF NOT EXISTS channel_bans (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            channel_id TEXT,
            reason TEXT,
            banned_by INTEGER,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    conn.close()

init_channel_bans_table()

@app.post("/api/channels/{channel_id}/ban")
async def ban_user_from_channel(channel_id: str, request: Request):
    data = await request.json()
    user_id = data.get('user_id')
    reason = data.get('reason', 'No reason provided')
    banned_by = data.get('banned_by')

    conn = db.get_connection()
    cursor = conn.cursor()
    
    # Check if already banned
    cursor.execute("SELECT id FROM channel_bans WHERE user_id = ? AND channel_id = ?", (user_id, channel_id))
    if cursor.fetchone():
        conn.close()
        return {"success": True, "message": "User already banned from this channel"}

    cursor.execute("INSERT INTO channel_bans (user_id, channel_id, reason, banned_by) VALUES (?, ?, ?, ?)",
                   (user_id, channel_id, reason, banned_by))
    conn.commit()
    conn.close()
    log_audit(banned_by, "CHANNEL_BAN", f"Banned user {user_id} from channel {channel_id}: {reason}")
    return {"success": True}

@app.delete("/api/channels/{channel_id}/ban/{user_id}")
async def unban_user_from_channel(channel_id: str, user_id: int):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM channel_bans WHERE user_id = ? AND channel_id = ?", (user_id, channel_id))
    conn.commit()
    conn.close()
    log_audit(1, "CHANNEL_UNBAN", f"Unbanned user {user_id} from channel {channel_id}") # Assuming Admin ID 1 for now if not passed
    return {"success": True}

@app.get("/api/channels/{channel_id}/bans")
async def get_channel_bans(channel_id: str):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT b.user_id, u.name, b.reason, b.timestamp 
        FROM channel_bans b
        LEFT JOIN users u ON b.user_id = u.id
        WHERE b.channel_id = ?
    """, (channel_id,))
    bans = []
    for r in cursor.fetchall():
        bans.append({
            "user_id": r[0],
            "user_name": r[1],
            "reason": r[2],
            "timestamp": r[3]
        })
    conn.close()
    return {"bans": bans}

@app.get("/api/users/{user_id}/channel-bans")
async def get_user_channel_bans(user_id: int):
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT channel_id, reason FROM channel_bans WHERE user_id = ?", (user_id,))
    rows = cursor.fetchall()
    banned_channels = {r[0]: r[1] for r in rows}
    conn.close()
    return {"banned_channels": banned_channels}

# =====================
# DIRECT MESSAGES API
# =====================

class DMMessage(BaseModel):
    message: str
    attachment_url: Optional[str] = None
    attachment_type: Optional[str] = None

@app.get("/api/dm/conversations/{user_id}")
async def get_user_dm_conversations(user_id: int):
    """Get all DM conversations for a user"""
    conversations = get_dm_conversations(user_id)
    return {"conversations": conversations}

@app.get("/api/dm/{user_id}/messages/{other_user_id}")
async def get_dm_messages(user_id: int, other_user_id: int):
    """Get DM history between two users"""
    messages = get_dm_history(user_id, other_user_id)
    # Mark as read when fetching
    mark_dms_read(user_id, other_user_id)
    return {"messages": messages}

@app.post("/api/dm/{sender_id}/send/{receiver_id}")
async def send_dm_message(sender_id: int, receiver_id: int, dm: DMMessage):
    """Send a direct message"""
    try:
        result = send_dm(sender_id, receiver_id, dm.message, dm.attachment_url, dm.attachment_type)
        return {"success": True, "message": result}
    except Exception as e:
        return {"success": False, "error": str(e)}

@app.post("/api/dm/{user_id}/block/{target_id}")
async def block_user(user_id: int, target_id: int):
    """Block a user from DMs"""
    block_user_dm(user_id, target_id)
    return {"success": True}

@app.delete("/api/dm/{user_id}/block/{target_id}")
async def unblock_user(user_id: int, target_id: int):
    """Unblock a user"""
    unblock_user_dm(user_id, target_id)
    return {"success": True}

@app.get("/api/dm/{user_id}/blocks")
async def list_blocked_users(user_id: int):
    """Get list of blocked users"""
    blocked = get_blocked_users(user_id)
    return {"blocked_ids": blocked}

@app.get("/api/dm/{user_id}/is-blocked/{other_id}")
async def check_dm_block(user_id: int, other_id: int):
    """Check if DM is blocked between users"""
    blocked = is_dm_blocked(user_id, other_id)
    return {"blocked": blocked}

@app.post("/api/dm/{user_id}/read/{other_user_id}")
async def mark_dm_as_read(user_id: int, other_user_id: int):
    """Mark all DMs from other user as read"""
    count = mark_dms_read(user_id, other_user_id)
    return {"success": True, "marked_read": count}

@app.post("/api/dm/clear")
async def clear_dm_chat(request: Request):
    """Clear whole DM conversation history"""
    try:
        data = await request.json()
        user_id = data.get('user_id')
        other_id = data.get('other_id')
        if not user_id or not other_id:
            return {"success": False, "error": "Missing user_id or other_id"}
            
        clear_dm_history(int(user_id), int(other_id))
        return {"success": True}
    except Exception as e:
        print(f"Clear DM Error: {e}")
        return {"success": False, "error": str(e)}

@app.put("/api/dm/message/{msg_id}")
async def edit_dm_msg(msg_id: int, edit: MessageEdit):
    """Edit a DM message with 1 hour limit"""
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT sender_id, timestamp FROM dm_messages WHERE id = ?", (msg_id,))
    msg = cursor.fetchone()
    if not msg:
        conn.close()
        raise HTTPException(status_code=404, detail="DM not found")
        
    sender_id, ts = msg
    if sender_id != edit.user_id:
        conn.close()
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Robust timestamp parsing
    try:
        ts_clean = ts.replace("Z", "+00:00") if ts else ""
        if " " in ts_clean and "+" not in ts_clean and "-" not in ts_clean[-6:]:
            # SQLite default format: "YYYY-MM-DD HH:MM:SS" (no timezone)
            sent_at = datetime.strptime(ts_clean, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
        else:
            sent_at = datetime.fromisoformat(ts_clean)
        
        if datetime.now(timezone.utc) - sent_at > timedelta(hours=1):
            conn.close()
            raise HTTPException(status_code=403, detail="Can only edit within 1 hour")
    except ValueError:
        # If timestamp parsing fails, allow edit (graceful fallback)
        pass
        
    update_dm_message(msg_id, edit.message)
    conn.close()
    return {"success": True}

@app.delete("/api/dm/message/{msg_id}")
async def delete_dm_message_endpoint(msg_id: int):
    """Delete a DM message"""
    delete_dm_message(msg_id)
    return {"success": True}

@app.post("/api/dm/message/{msg_id}/report")
async def report_dm_message_endpoint(msg_id: int, request: Request):
    """Report a DM message"""
    data = await request.json()
    reporter_id = data.get("reporter_id")
    reason = data.get("reason", "Inappropriate content in DM")
    
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT sender_id FROM dm_messages WHERE id = ?", (msg_id,))
    msg = cursor.fetchone()
    if not msg:
        conn.close()
        raise HTTPException(status_code=404, detail="Message not found")
        
    sender_id = msg[0]
    cursor.execute("""
        INSERT INTO reported_users (reporter_id, reported_id, channel_id, reason)
        VALUES (?, ?, ?, ?)
    """, (reporter_id, sender_id, -1, f"[DM Message] {reason}")) # -1 indicates DM
    conn.commit()
    conn.close()
    return {"success": True}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8004)
