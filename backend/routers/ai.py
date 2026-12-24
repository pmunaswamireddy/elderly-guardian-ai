"""AI, OCR, Speech, Voice Booking Parse, and Vision Wellness Screening endpoints."""

from __future__ import annotations

import base64
import io
import json
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from config import ALLOWED_IMAGE_EXTENSIONS, GROQ_API_KEY
from database_simple import get_medicines
from deps import get_current_user
from schemas import SpeechRequest, VoiceCommand
from security import UploadValidationError, validate_upload

logger = logging.getLogger("elderly_guardian.ai")

router = APIRouter()

NEURAL_VOICES = {
    "en": "en-US-ChristopherNeural",
    "hi": "hi-IN-SwaraNeural",
    "ta": "ta-IN-PallaviNeural",
    "te": "te-IN-ShrutiNeural",
    "kn": "kn-IN-GaganNeural",
    "ml": "ml-IN-SobhanaNeural",
    "gu": "gu-IN-DhwaniNeural",
    "bn": "bn-IN-TanishaaNeural",
    "mr": "mr-IN-AarohiNeural",
    "pa": "pa-IN-OjasNeural",
    "ur": "ur-IN-GulshanNeural",
    "en-US": "en-US-ChristopherNeural",
    "en-IN": "en-IN-NeerjaNeural",
}


@router.post("/ocr/prescription")
async def ocr_prescription(
    file: UploadFile = File(...),
    _current_user: dict = Depends(get_current_user),
):
    contents = await file.read()
    try:
        validate_upload(
            file.filename,
            file.content_type,
            contents,
            allowed_extensions=ALLOWED_IMAGE_EXTENSIONS,
        )
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if not GROQ_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="OCR service is not configured. Set GROQ_API_KEY in backend/.env.",
        )

    mime = file.content_type or "image/jpeg"
    base64_image = base64.b64encode(contents).decode("utf-8")
    prompt = (
        "Analyze this prescription image. Extract only clearly visible medications.\n"
        "For each, identify: name, dosage, timing (use HH:MM 24h if explicit, plus after_meal/before_meal).\n"
        'Output STRICT JSON: {"medications": [{"name": "...", "dosage": "...", "timing": "..."}]}.\n'
        'If text is illegible or no medications are present, return {"medications": []}.\n'
        "Never guess or hallucinate medications."
    )

    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                json={
                    "model": "meta-llama/llama-4-scout-17b-16e-instruct",
                    "messages": [
                        {
                            "role": "user",
                            "content": [
                                {"type": "text", "text": prompt},
                                {
                                    "type": "image_url",
                                    "image_url": {"url": f"data:{mime};base64,{base64_image}"},
                                },
                            ],
                        }
                    ],
                    "response_format": {"type": "json_object"},
                },
                timeout=60.0,
            )
            response.raise_for_status()
            result = response.json()
            content = result["choices"][0]["message"]["content"]
            data = json.loads(content)
            meds = data.get("medications", [])
            if not isinstance(meds, list):
                meds = []
            # Sanitize each entry so frontend never crashes on null fields
            cleaned = [
                {
                    "name": str(m.get("name", "")).strip(),
                    "dosage": str(m.get("dosage", "")).strip(),
                    "timing": str(m.get("timing", "") or "09:00").strip(),
                }
                for m in meds
                if isinstance(m, dict) and str(m.get("name", "")).strip()
            ]
            return {"success": True, "medications": cleaned}
    except Exception as exc:
        logger.error("OCR extraction failed: %s", exc)
        raise HTTPException(
            status_code=502, detail="Failed to process prescription image."
        )


def _fallback_chat_intent(text: str, med_names: list[str]) -> dict[str, Any]:
    lower = text.lower()
    tab_map = {
        "home": ["home", "health", "dashboard", "report"],
        "meds": ["medicine", "medication", "pill", "tablet", "prescription"],
        "docs": ["appointment", "doctor", "visit", "booking"],
        "stats": ["vital", "stats", "chart", "history", "blood pressure", "sugar"],
        "chat": ["community", "chat", "message"],
        "face": ["face", "scan", "camera"],
        "predict": ["predict", "risk", "screening"],
    }
    if any(k in lower for k in ("open ", "go to ", "show ", "navigate ")):
        for tab_id, keywords in tab_map.items():
            if any(k in lower for k in keywords):
                return {
                    "response": f"Opening {tab_id} for you.",
                    "response_text": f"Opening {tab_id} for you.",
                    "intent": "navigate",
                    "parameters": {"target": tab_id},
                }

    if "medicine" in lower or "pill" in lower or "med" in lower:
        if med_names:
            msg = f"You still have these medicines pending today: {', '.join(med_names)}."
        else:
            msg = "All your scheduled medicines are marked taken for today!"
        return {"response": msg, "response_text": msg, "intent": "chat", "parameters": {}}

    msg = "I'm here to help with your medicines, vitals, and appointments. (AI chat key not configured.)"
    return {"response": msg, "response_text": msg, "intent": "chat", "parameters": {}}


@router.post("/ai/chat")
async def ai_chat(
    command: VoiceCommand,
    current_user: dict = Depends(get_current_user),
):
    all_meds = get_medicines(current_user["id"])
    pending = [f"{m['name']} ({m['time']})" for m in all_meds if not m["taken"]]

    if not GROQ_API_KEY:
        return _fallback_chat_intent(command.text, pending)

    med_context = ", ".join(pending) if pending else "none pending today"
    system_prompt = (
        "You are Elderly Guardian AI, a calm, supportive healthcare companion for seniors.\n"
        f"Pending medications today: {med_context}.\n"
        f"Respond warmly and concisely in language code '{command.language}'.\n"
        "Output STRICT JSON with keys:\n"
        '{\n'
        '  "response_text": "Natural spoken reply",\n'
        '  "intent": "chat" | "navigate" | "update_settings",\n'
        '  "parameters": {}\n'
        '}\n'
        'Valid navigate targets: "home", "meds", "docs", "stats", "chat", "face", "predict".\n'
        'For update_settings language changes use {"preferred_language": "hi"|"en"|...}.'
    )

    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                json={
                    "model": "llama-3.3-70b-versatile",
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": command.text},
                    ],
                    "response_format": {"type": "json_object"},
                },
                timeout=20.0,
            )
            response.raise_for_status()
            data = response.json()
            parsed = json.loads(data["choices"][0]["message"]["content"])
            reply_text = str(
                parsed.get("response_text") or parsed.get("response") or "How can I help?"
            )
            return {
                "response": reply_text,
                "response_text": reply_text,
                "intent": parsed.get("intent", "chat"),
                "parameters": parsed.get("parameters") or {},
            }
    except Exception as exc:
        logger.warning("AI chat error: %s", exc)
        return {
            "response": "I'm sorry, I'm having trouble right now. Please try again in a moment.",
            "response_text": "I'm sorry, I'm having trouble right now. Please try again in a moment.",
            "intent": "chat",
            "parameters": {},
        }


def _heuristic_parse_appointment(text: str) -> dict[str, str]:
    now = datetime.now(timezone.utc)
    lower = text.lower()

    # Date
    date_match = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", text)
    if date_match:
        date_str = date_match.group(1)
    elif "day after tomorrow" in lower:
        date_str = (now + timedelta(days=2)).strftime("%Y-%m-%d")
    elif "tomorrow" in lower:
        date_str = (now + timedelta(days=1)).strftime("%Y-%m-%d")
    else:
        date_str = now.strftime("%Y-%m-%d")

    # Time
    time_str = "10:00"
    time_match = re.search(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b", lower)
    if time_match:
        hour = int(time_match.group(1))
        minute = int(time_match.group(2) or 0)
        ampm = time_match.group(3)
        if ampm == "pm" and hour < 12:
            hour += 12
        elif ampm == "am" and hour == 12:
            hour = 0
        if 0 <= hour <= 23 and 0 <= minute <= 59:
            time_str = f"{hour:02d}:{minute:02d}"

    # Doctor
    doc_match = re.search(r"\bdr\.?\s+[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?", text)
    doctor = doc_match.group(0).strip() if doc_match else "General Physician"

    # Reason
    reason_match = re.search(r"\b(?:for|about|regarding)\s+(.+)$", text, re.IGNORECASE)
    reason = reason_match.group(1).strip().rstrip(".") if reason_match else "Medical Checkup"

    return {"doctor": doctor, "date": date_str, "time": time_str, "reason": reason}


@router.post("/voice/parse")
async def parse_voice_appointment(
    command: VoiceCommand,
    _current_user: dict = Depends(get_current_user),
):
    fallback_entities = _heuristic_parse_appointment(command.text)
    if not GROQ_API_KEY:
        return {"success": True, "entities": fallback_entities}

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    prompt = (
        f"Today is {today}. Extract appointment booking fields from this sentence:\n"
        f'"{command.text}"\n'
        'Return STRICT JSON: {"doctor": "...", "date": "YYYY-MM-DD", "time": "HH:MM", "reason": "..."}'
    )
    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                json={
                    "model": "llama-3.3-70b-versatile",
                    "messages": [
                        {
                            "role": "system",
                            "content": "You extract structured appointment JSON. Always reply with valid JSON.",
                        },
                        {"role": "user", "content": prompt},
                    ],
                    "response_format": {"type": "json_object"},
                },
                timeout=15.0,
            )
            response.raise_for_status()
            parsed = json.loads(response.json()["choices"][0]["message"]["content"])
            return {
                "success": True,
                "entities": {
                    "doctor": parsed.get("doctor") or fallback_entities["doctor"],
                    "date": parsed.get("date") or fallback_entities["date"],
                    "time": parsed.get("time") or fallback_entities["time"],
                    "reason": parsed.get("reason") or fallback_entities["reason"],
                },
            }
    except Exception as exc:
        logger.warning("Voice parse fallback triggered: %s", exc)
        return {"success": True, "entities": fallback_entities}


@router.post("/api/generate-speech")
async def generate_speech(request: SpeechRequest):
    try:
        import edge_tts

        lang_key = request.language.split("-")[0]
        voice = NEURAL_VOICES.get(request.language) or NEURAL_VOICES.get(
            lang_key, "en-US-ChristopherNeural"
        )
        communicate = edge_tts.Communicate(request.text, voice)
        audio_stream = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_stream.write(chunk["data"])
        audio_stream.seek(0)
        return StreamingResponse(audio_stream, media_type="audio/mpeg")
    except Exception as exc:
        logger.warning("Speech generation failed: %s", exc)
        raise HTTPException(status_code=503, detail="Speech synthesis unavailable.")


@router.post("/analyze/face")
async def analyze_face(
    file: UploadFile = File(...),
    _current_user: dict = Depends(get_current_user),
):
    """Non-diagnostic facial wellness observation endpoint.

    Note: Standard webcam photos cannot measure blood pressure, SpO2, or diagnose disease.
    This endpoint validates the image and returns honest wellness cues via vision LLM when configured.
    """
    contents = await file.read()
    try:
        validate_upload(
            file.filename,
            file.content_type,
            contents,
            allowed_extensions=ALLOWED_IMAGE_EXTENSIONS,
        )
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    disclaimer = (
        "Wellness preview only — webcam photos cannot measure clinical vitals or diagnose illness. "
        "Consult a qualified healthcare professional for medical advice."
    )

    if GROQ_API_KEY:
        try:
            mime = file.content_type or "image/jpeg"
            b64 = base64.b64encode(contents).decode("utf-8")
            prompt = (
                "Observe ONLY visible non-medical appearance cues (e.g. lighting, signs of tiredness) in this photo. "
                "Do NOT diagnose diseases or fabricate exact blood pressure/oxygen measurements. "
                "Return STRICT JSON: "
                '{"fatigue_level": "Low"|"Moderate"|"High", "stress_level": "Low"|"Moderate"|"High", '
                '"summary": "1 sentence wellness observation", "recommendations": ["tip1","tip2","tip3"]}'
            )
            async with httpx.AsyncClient() as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                    json={
                        "model": "meta-llama/llama-4-scout-17b-16e-instruct",
                        "messages": [
                            {
                                "role": "user",
                                "content": [
                                    {"type": "text", "text": prompt},
                                    {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
                                ],
                            }
                        ],
                        "response_format": {"type": "json_object"},
                    },
                    timeout=30.0,
                )
                resp.raise_for_status()
                obs = json.loads(resp.json()["choices"][0]["message"]["content"])
                return {
                    "status": "wellness_preview",
                    "accuracy": 0,
                    "detections": {
                        "fatigue": {"level": obs.get("fatigue_level", "Low"), "confidence": 0.5},
                        "jaundice": {"detected": False, "confidence": 0.0},
                        "stress": {"level": obs.get("stress_level", "Low"), "confidence": 0.5},
                        "dehydration": {"detected": False, "confidence": 0.0},
                        "anemia": {"detected": False, "confidence": 0.0},
                    },
                    "vitals_estimated": {
                        "heart_rate": 0,
                        "blood_pressure": "Use cuff",
                        "oxygen_saturation": 0,
                    },
                    "summary": f"{obs.get('summary', 'Appearance check complete.')} {disclaimer}",
                    "recommendations": obs.get("recommendations") or [
                        "Use a certified cuff or oximeter for actual vitals.",
                        "Stay hydrated and well rested.",
                        "Consult your physician with any symptoms.",
                    ],
                }
        except Exception as exc:
            logger.warning("Face wellness LLM failed: %s", exc)

    return {
        "status": "wellness_preview_unavailable",
        "accuracy": 0,
        "detections": {
            "fatigue": {"level": "Low", "confidence": 0.0},
            "jaundice": {"detected": False, "confidence": 0.0},
            "stress": {"level": "Low", "confidence": 0.0},
            "dehydration": {"detected": False, "confidence": 0.0},
            "anemia": {"detected": False, "confidence": 0.0},
        },
        "vitals_estimated": {
            "heart_rate": 0,
            "blood_pressure": "Use cuff",
            "oxygen_saturation": 0,
        },
        "summary": disclaimer,
        "recommendations": [
            "Log blood pressure, glucose, and heart rate using certified medical devices.",
            "Set GROQ_API_KEY in backend/.env to enable general visual wellness observations.",
            "Contact a healthcare professional if you feel unwell.",
        ],
    }


@router.post("/predict/disease")
async def predict_disease(
    file: UploadFile = File(...),
    _current_user: dict = Depends(get_current_user),
):
    """Non-diagnostic image screening notice endpoint (does not fabricate medical diagnoses)."""
    contents = await file.read()
    try:
        validate_upload(
            file.filename,
            file.content_type,
            contents,
            allowed_extensions=ALLOWED_IMAGE_EXTENSIONS,
        )
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "predictions": [],
        "primary_assessment": (
            "No clinically validated diagnostic model is enabled in this build. "
            "Standard photos cannot reliably diagnose diseases."
        ),
        "recommendations": [
            "Book an appointment with a qualified physician for symptoms or skin/eye concerns.",
            "Log your blood pressure, blood sugar, and heart rate in the Vitals tab.",
            "Use the Medication schedule to track prescribed treatments.",
        ],
        "confidence": 0,
        "disclaimer": (
            "For informational wellness tracking only — not a medical device or diagnostic tool."
        ),
    }
