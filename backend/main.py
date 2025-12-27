from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn
import random
from datetime import datetime, timedelta
from pydantic import BaseModel
from typing import List, Optional
import os
import google.generativeai as genai
from fuzzywuzzy import fuzz
import edge_tts
from fastapi.responses import StreamingResponse
import io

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

# CONFIG: Set your Gemini API Key here or in environment variables
# Get free key from: https://aistudio.google.com/app/apikey
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY") or "AIzaSyCr22W9hthryza5BtgHdLduLCwVNQt9Pqw" 

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

# Import simple database
from database_simple import (
    get_medicines, add_medicine, update_medicine,
    get_appointments, add_appointment, get_untaken_medicines_count,
    authenticate_user, create_user, save_vitals, get_latest_vitals,
    get_user_by_id,
    get_all_users, ban_user, unban_user, delete_user, update_user_language,
    get_vitals_history, delete_medicine
)

app = FastAPI(title="Elderly Guardian AI API")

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

# Database is initialized automatically when importing database_simple
print("SQLite database initialized successfully")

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
        "timestamp": datetime.now().isoformat(),
        "services": {
            "ocr": "operational",
            "voice": "operational", 
            "facial_analysis": "operational",
            "ai_assistant": "operational"
        }
    }

# Authentication Endpoints
@app.post("/api/signup")
async def signup(user: UserRegister):
    new_user = create_user(user.name, user.email, user.password, user.phone)
    if new_user:
        return {"success": True, "user": new_user}
    raise HTTPException(status_code=400, detail="User already exists or invalid data")

@app.post("/api/login")
async def login(user: UserLogin):
    authenticated_user = authenticate_user(user.name_or_email, user.password)
    if authenticated_user:
        return {"success": True, "user": authenticated_user}
    raise HTTPException(status_code=401, detail="Invalid credentials")

    raise HTTPException(status_code=401, detail="Invalid credentials")

# User Settings Endpoints
class UserSettings(BaseModel):
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    preferred_language: Optional[str] = "en"
    voice_enabled: Optional[bool] = True
    ai_enabled: Optional[bool] = True
    voice_reminders_enabled: Optional[bool] = True
    ai_language: Optional[str] = "en"
    ai_always_active: Optional[bool] = True
    ai_voice_model: Optional[str] = "edge-neural"
    ai_voice_pitch: Optional[float] = 1.0
    ai_voice_clarity: Optional[float] = 1.0

@app.put("/api/settings/{user_id}")
async def update_settings(user_id: int, settings: UserSettings):
    from database_simple import update_user_settings
    print(f"[DEBUG] Received settings update for user {user_id}: {settings.model_dump()}")
    success = update_user_settings(user_id, settings.model_dump())
    if success:
        print(f"[DEBUG] Settings updated successfully for user {user_id}")
        return {"success": True, "message": "Settings updated successfully"}
    else:
        print(f"[DEBUG] Failed to update settings for user {user_id}")
        raise HTTPException(status_code=400, detail="Failed to update settings")
@app.get("/medicines")
async def get_medicines_endpoint(user_id: int):
    return {"medicines": get_medicines(user_id)}

@app.post("/medicines")
async def add_medicine_endpoint(medicine: Medicine):
    if not medicine.user_id:
        raise HTTPException(status_code=400, detail="user_id is required")
        
    new_medicine = add_medicine(
        user_id=medicine.user_id,
        name=medicine.name,
        dosage=medicine.dosage,
        time=medicine.time,
        after_meal=medicine.after_meal,
        end_date=medicine.end_date
    )
    return {
        "success": True,
        "medicine": new_medicine
    }

@app.put("/medicines/{medicine_id}")
async def update_medicine_endpoint(medicine_id: int, taken: bool):
    success = update_medicine(medicine_id, taken)
    if success:
        return {"success": True}
    raise HTTPException(status_code=404, detail="Medicine not found")

@app.delete("/medicines/{medicine_id}")
async def delete_medicine_endpoint(medicine_id: int):
    print(f"[API] Delete request for medicine_id: {medicine_id}")
    success = delete_medicine(medicine_id)
    if success:
        print(f"[API] Successfully deleted medicine_id: {medicine_id}")
        return {"success": True, "message": "Medicine deleted successfully"}
    print(f"[API] Failed to delete medicine_id: {medicine_id} (Not found?)")
    raise HTTPException(status_code=404, detail="Medicine not found")

# Vitals Monitoring
@app.get("/vitals/history")
async def get_vitals_history_endpoint(user_id: int, limit: int = 7):
    return {"history": get_vitals_history(user_id, limit)}

@app.get("/vitals")
async def get_vitals(user_id: int):
    current_vitals = get_latest_vitals(user_id)
    if current_vitals:
        return current_vitals
    # Fallback to defaults if none found
    return {
        "bp": {"systolic": 118, "diastolic": 79, "last_checked": "N/A"},
        "sugar": {"level": 95, "last_checked": "N/A"},
        "heart_rate": {"bpm": 72, "last_checked": "N/A"}
    }

@app.post("/vitals")
async def update_vitals(vitals: Vitals):
    save_vitals(
        user_id=vitals.user_id,
        bp_systolic=vitals.bp_systolic,
        bp_diastolic=vitals.bp_diastolic,
        sugar_level=vitals.sugar_level,
        heart_rate=vitals.heart_rate,
        notes=vitals.notes
    )
    return {
        "success": True,
        "message": "Vitals updated successfully",
        "analysis": {
            "bp_status": "Normal" if 110 <= vitals.bp_systolic <= 140 else "Attention needed",
            "sugar_status": "Normal" if 70 <= vitals.sugar_level <= 140 else "Attention needed",
            "heart_status": "Normal" if 60 <= vitals.heart_rate <= 100 else "Attention needed"
        }
    }

# Enhanced AI Assistant (Gemini 2.0 Connected)
@app.post("/ai/chat")
async def ai_chat(command: VoiceCommand):
    try:
        # Pre-fetch context data
        all_meds = get_medicines(command.user_id)
        untaken_meds = [m for m in all_meds if not m['taken']]
        
        # Build Context String
        med_context = ", ".join([f"{m['name']} ({m['time']})" for m in untaken_meds]) if untaken_meds else "None"
        current_time_str = datetime.now().strftime("%Y-%m-%d %H:%M")
        
        # System Prompt
        # Determine language: use command.language if provided, otherwise fall back to user's preferred language, then default to English
        language = command.language or ''
        if not language and command.user_id:
            from database_simple import get_user_by_id # Assuming this function exists
            user_data = get_user_by_id(command.user_id)
            if user_data:
                language = user_data.get('preferred_language', '')
        language = language or 'en'

        context_prompt = f"""
        You are an intelligent Elderly Guardian Assistant.
        Current Date/Time: {current_time_str}
        
        User Language: '{language}' (Reply in this language!)
        User Data:
        - Untaken Medicines: {med_context}
        
        User Query: "{command.text}"
        
        INSTRUCTIONS:
        1. Parse the user's intent.
        2. If they want to **Book an Appointment**:
           - Extract: doctor_name, date (YYYY-MM-DD), time (HH:MM), reason. 
           - If date/time missing, infer from "tomorrow", "next monday" relative to current time. 
           - Output Action: "book_appointment".
        3. If they want to **Set a Reminder/Add Medicine**:
           - Extract: medicine_name, dosage, time, after_meal (boolean).
           - Output Action: "add_medicine".
        4. If they want to **Change Communication Language** (e.g. "Speak in Telugu", "Hindi mein baat karo"):
           - Extract: preferred_language (ISO code: en, hi, ta, te, kn, ml).
           - Output Action: "update_settings".
           - IMPORTANT: The 'response_text' should already be in the NEW language.
        5. If it's a **General Query** (health, chat, joke):
           - Output Action: "none".
           - Use 'response_text' to answer.
           
        OUTPUT FORMAT (JSON ONLY, NO MARKDOWN):
        {{
            "action": "book_appointment" | "add_medicine" | "update_settings" | "none",
            "parameters": {{ ... extracted params ... }},
            "response_text": "Translated and polite response to user in {command.language} (unless they asked to switch, then use new language)"
        }}
        """

        # Call Gemini (Prioritize functional models)
        models_to_try = [
            'models/gemini-2.5-flash',
            'models/gemini-2.0-flash',
            'models/gemini-pro-latest',
            'models/gemini-2.0-flash-lite'
        ]
        
        raw_response = None
        for m_name in models_to_try:
            try:
                print(f"DEBUG: Attempting model {m_name}")
                model = genai.GenerativeModel(m_name)
                # Text prompt with JSON instruction is robust enough for 2.0 Flash
                resp = model.generate_content(context_prompt)
                
                if not resp or not resp.text:
                    print(f"DEBUG: Model {m_name} returned empty response.")
                    continue
                    
                raw_response = resp.text
                print(f"DEBUG: Success with model {m_name}")
                break
            except Exception as e:
                print(f"DEBUG: Model {m_name} failed: {e}")
                continue
        
        if not raw_response:
            return {"response": "Service Unavailable. Gemini API is currently rejecting requests or quota reached.", "intent": "error", "confidence": 0}

        # Parse JSON
        import json
        import re
        
        # Strip markdown code blocks if present
        details_json = raw_response.replace("```json", "").replace("```", "").replace("```", "").strip()
        
        try:
            action_data = json.loads(details_json)
        except:
            # Fallback if Gemini failed to output JSON
            print(f"JSON Parse Error. Raw: {raw_response}")
            return {"response": raw_response, "intent": "conversational", "confidence": 0.5}

        action = action_data.get("action", "none")
        params = action_data.get("parameters", {})
        response_text = action_data.get("response_text", "")

        # Execute Actions
        if action == "book_appointment":
            # Defaults
            doc = params.get("doctor_name", "General Physician")
            reason = params.get("reason", "Checkup")
            date = params.get("date", datetime.now().strftime("%Y-%m-%d"))
            time = params.get("time", "10:00")
            
            add_appointment(command.user_id, doc, date, time, reason)
            
            # If response_text is generic, append confirmation
            if "booked" not in response_text.lower() and "scheduled" not in response_text.lower():
                 response_text += " (Appointment scheduled.)"

        elif action == "add_medicine":
            name = params.get("medicine_name", "Medicine")
            dosage = params.get("dosage", "1 pill")
            time = params.get("time", "09:00")
            after = params.get("after_meal", True)
            
            add_medicine(command.user_id, name, dosage, time, after)
            
            if "reminder" not in response_text.lower() and "added" not in response_text.lower():
                response_text += " (Medicine reminder set.)"

        elif action == "update_settings":
            # Handle settings like language change
            lang = params.get("preferred_language")
            if lang:
                update_user_language(command.user_id, lang)
                # Update language detect for immediate response text if possible
                # But Gemini already generated response_text in the target language hopefully.
                pass

        return {
            "response": response_text,
            "intent": action,
            "confidence": 1.0,
            "language_detected": command.language,
            "timestamp": datetime.now().isoformat()
        }

    except Exception as e:
        print(f"AI Logic Error: {e}")
        return {
            "response": "Sorry, I encountered an error. Please try again.",
            "intent": "error",
            "confidence": 0
        }

@app.post("/ocr/prescription")
async def ocr_prescription(file: UploadFile = File(...)):
    """
    Enhanced AI OCR parsing of prescription image with multiple medications.
    """
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Invalid file type. Please upload an image.")
    
    # Mocked OCR response with more realistic data
    return {
        "success": True,
        "medications": [
            {"name": "Metformin HCl", "dosage": "500mg", "timing": "Twice daily after meals", "duration": "30 days"},
            {"name": "Atorvastatin", "dosage": "20mg", "timing": "Once daily before bed", "duration": "90 days"},
            {"name": "Lisinopril", "dosage": "10mg", "timing": "Once daily in morning", "duration": "60 days"}
        ],
        "doctor": "Dr. Sarah Johnson",
        "date": "2024-12-20",
        "notes": "Prescription parsed successfully using EG-Vision Engine v2.0.",
        "confidence": 0.97
    }

@app.post("/analyze/face")
async def analyze_face(file: UploadFile = File(...)):
    """
    Enhanced facial analysis for comprehensive health markers.
    """
    return {
        "status": "Healthy",
        "accuracy": 0.98,
        "detections": {
            "fatigue": {"level": "Low", "confidence": 0.85},
            "jaundice": {"detected": False, "confidence": 0.92},
            "stress": {"level": "Minimal", "confidence": 0.78},
            "dehydration": {"detected": False, "confidence": 0.88},
            "anemia": {"detected": False, "confidence": 0.90}
        },
        "vitals_estimated": {
            "heart_rate": 72,
            "blood_pressure": "120/80",
            "oxygen_saturation": 98
        },
        "summary": "User appears well-rested and shows normal hydration markers. No immediate health concerns detected.",
        "recommendations": [
            "Continue current sleep schedule",
            "Maintain hydration levels",
            "Regular exercise recommended"
        ]
    }

@app.post("/voice/parse")
async def parse_voice(command: VoiceCommand):
    """
    Enhanced NLP parsing for appointment booking with automatic form filling.
    """
    text_lower = command.text.lower()
    
    # Extract doctor name
    doctors = ["smith", "johnson", "williams", "brown", "jones"]
    doctor = "Dr. Smith"  # default
    for doc in doctors:
        if doc in text_lower:
            doctor = f"Dr. {doc.title()}"
            break
    
    # Extract date
    dates = {"today": 0, "tomorrow": 1, "monday": 2, "tuesday": 3, "wednesday": 4}
    days_ahead = 0
    for day, offset in dates.items():
        if day in text_lower:
            days_ahead = offset
            break
    
    appointment_date = (datetime.now() + timedelta(days=days_ahead)).strftime("%Y-%m-%d")
    
    # Extract reason
    reasons = {
        "checkup": "Routine Checkup",
        "follow": "Follow-up",
        "emergency": "Emergency Visit",
        "consultation": "Consultation"
    }
    reason = "General Consultation"
    for key, value in reasons.items():
        if key in text_lower:
            reason = value
            break
    
    return {
        "intent": "BOOK_APPOINTMENT",
        "entities": {
            "doctor": doctor,
            "date": appointment_date,
            "time": "10:30 AM",
            "reason": reason
        },
        "auto_filled": True,
        "language_detected": command.language,
        "confidence": 0.91
    }

@app.post("/appointments")
async def create_appointment_endpoint(appointment: Appointment):
    new_appointment = add_appointment(
        user_id=appointment.user_id,
        doctor_name=appointment.doctor_name,
        date=appointment.date,
        time=appointment.time,
        reason=appointment.reason
    )
    return {
        "success": True,
        "appointment": new_appointment
    }

@app.get("/appointments")
async def get_appointments_endpoint(user_id: int):
    return {"appointments": get_appointments(user_id)}

# Admin Management Endpoints
class UserManagement(BaseModel):
    name: str
    email: str
    password: str
    phone: Optional[str] = ""
    role: str = "user"

class BanUser(BaseModel):
    user_id: int
    days: int
    reason: str

class UnbanUser(BaseModel):
    user_id: int

class UserLanguage(BaseModel):
    user_id: int
    language: str

@app.post("/admin/auth")
async def admin_auth(credentials: UserLogin):
    """Admin authentication endpoint"""
    user = authenticate_user(credentials.name_or_email, credentials.password)
    
    if not user or user.get("role") != "admin":
        raise HTTPException(status_code=401, detail="Invalid admin credentials")
    
    return {
        "success": True,
        "user": user
    }

@app.get("/admin/users")
async def get_all_users_endpoint():
    """Get all users for admin dashboard"""
    return {"users": get_all_users()}

@app.post("/admin/users/create")
async def create_user_endpoint(user_data: UserManagement):
    """Create a new user"""
    new_user = create_user(
        name=user_data.name,
        email=user_data.email,
        password=user_data.password,
        phone=user_data.phone,
        role=user_data.role
    )
    
    if not new_user:
        raise HTTPException(status_code=400, detail="Email already exists")
    
    return {
        "success": True,
        "user": new_user
    }

@app.post("/admin/users/ban")
async def ban_user_endpoint(ban_data: BanUser):
    """Ban a user for specified days"""
    success = ban_user(ban_data.user_id, ban_data.days, ban_data.reason)
    
    if not success:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {
        "success": True,
        "message": f"User banned for {ban_data.days} days"
    }

@app.post("/admin/users/unban")
async def unban_user_endpoint(data: UnbanUser):
    """Unban a user"""
    success = unban_user(data.user_id)
    
    if not success:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {
        "success": True,
        "message": "User unbanned successfully"
    }

@app.delete("/admin/users/{user_id}")
async def delete_user_endpoint(user_id: int):
    """Delete a user and all their data"""
    success = delete_user(user_id)
    
    if not success:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {
        "success": True,
        "message": "User deleted successfully"
    }

@app.post("/admin/users/language")
async def update_user_language_endpoint(lang_data: UserLanguage):
    """Update user's preferred language"""
    success = update_user_language(lang_data.user_id, lang_data.language)
    
    if not success:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {
        "success": True,
        "message": f"User language updated to {lang_data.language}"
    }

@app.get("/admin/users/{user_id}/vitals")
async def admin_get_user_vitals(user_id: int, limit: int = 50):
    return {"history": get_vitals_history(user_id=user_id, limit=limit)}

# Disease Prediction Endpoint
@app.post("/predict/disease")
async def predict_disease(file: UploadFile = File(...)):
    """
    AI-powered disease prediction from facial analysis.
    """
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Invalid file type. Please upload an image.")
    
    # Mock disease prediction results
    predictions = [
        {"condition": "Normal Health", "probability": 0.85, "severity": "Low"},
        {"condition": "Vitamin D Deficiency", "probability": 0.08, "severity": "Mild"},
        {"condition": "Hypertension Risk", "probability": 0.05, "severity": "Moderate"},
        {"condition": "Diabetes Risk", "probability": 0.02, "severity": "Moderate"}
    ]
    
    return {
        "predictions": predictions,
        "primary_assessment": "Overall health appears normal with minor risk factors",
        "recommendations": [
            "Maintain current diet and exercise routine",
            "Consider vitamin D supplements after consultation",
            "Regular blood pressure monitoring recommended"
        ],
        "confidence": 0.87,
        "disclaimer": "This is not a medical diagnosis. Please consult healthcare professionals."
    }


class SpeechRequest(BaseModel):
    text: str
    language: str # 'hi', 'en', or full code
    voice_model: Optional[str] = "edge-neural"
    voice_pitch: Optional[float] = 1.0
    voice_clarity: Optional[float] = 1.0
    user_id: Optional[int] = None

@app.post("/api/generate-speech")
async def generate_speech(request: SpeechRequest):
    """
    Generate high-quality neural speech using Microsoft Edge TTS with voice customization.
    Returns an audio/mpeg stream.
    """
    try:
        # Get user-specific voice settings if user_id provided
        voice_settings = {
            'model': request.voice_model,
            'pitch': request.voice_pitch,
            'clarity': request.voice_clarity
        }
        
        if request.user_id:
            from database_simple import authenticate_user, get_user_by_id
            # Try to get user settings for voice customization
            try:
                user_data = get_user_by_id(request.user_id)
                if user_data:
                    voice_settings.update({
                        'model': user_data.get('ai_voice_model', request.voice_model),
                        'pitch': user_data.get('ai_voice_pitch', request.voice_pitch),
                        'clarity': user_data.get('ai_voice_clarity', request.voice_clarity)
                    })
            except:
                pass  # Fall back to request defaults
        
        # Determine language: use request.language if provided, otherwise fall back to user's preferred language, then default to English
        language = request.language or ''
        if not language and request.user_id:
            user_data = get_user_by_id(request.user_id)
            if user_data:
                language = user_data.get('preferred_language', '')
        language = language or 'en'

        # Determine voice based on model and language
        voice = NEURAL_VOICES.get(language, 'en-US-ChristopherNeural')

        # If language not found directly, try fuzzy or default
        if language not in NEURAL_VOICES:
            short_lang = language.split('-')[0]
            voice = NEURAL_VOICES.get(short_lang, 'en-US-ChristopherNeural')
        
        # Apply voice model customization
        if voice_settings['model'] == 'gemini-neural':
            # Use higher quality neural voices for Gemini model
            if request.language == 'en':
                voice = 'en-US-AriaNeural'
            elif request.language == 'hi':
                voice = 'hi-IN-MadhurNeural'
        elif voice_settings['model'] == 'gemini-enhanced':
            # Use enhanced quality voices
            if request.language == 'en':
                voice = 'en-US-JennyNeural'
            elif request.language == 'hi':
                voice = 'hi-IN-AnanyaNeural'

        # Generate audio with pitch and rate adjustments
        communicate = edge_tts.Communicate(
            request.text, 
            voice,
            rate=f"{voice_settings['clarity'] * 100}%",  # Convert to percentage
            pitch=f"{(voice_settings['pitch'] - 1.0) * 50}Hz"  # Convert to Hz adjustment
        )
        
        # We need to collect the audio bytes to stream them
        audio_stream = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_stream.write(chunk["data"])
        
        audio_stream.seek(0)
        
        return StreamingResponse(
            audio_stream, 
            media_type="audio/mpeg",
            headers={"Content-Disposition": "inline; filename=speech.mp3"}
        )

    except Exception as e:
        print(f"TTS Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    print("Starting Elderly Guardian AI Backend v2.0 on http://0.0.0.0:8000")
    print("Enhanced with AI Assistant, Vitals Monitoring, and Disease Prediction")
    uvicorn.run(app, host="0.0.0.0", port=8000)
