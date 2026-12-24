"""Medicines, vitals, health analysis, and appointments endpoints."""

from __future__ import annotations

import json
import logging
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException

from config import GROQ_API_KEY
from database_simple import (
    add_appointment,
    add_medicine,
    db,
    delete_appointment,
    delete_medicine,
    get_appointment_by_id,
    get_appointments,
    get_latest_vitals,
    get_medicine_by_id,
    get_medicines,
    get_missed_medicines,
    get_vitals_history,
    mark_medicine_missed,
    save_vitals,
    update_medicine,
    update_medicine_details,
)
from deps import ensure_owner_or_admin, get_current_user
from schemas import AppointmentPayload, MedicinePayload, VitalsPayload

logger = logging.getLogger("elderly_guardian.health")

router = APIRouter()


# --- Medicines ---

@router.get("/medicines")
async def get_medicines_endpoint(
    user_id: int | None = None,
    current_user: dict = Depends(get_current_user),
):
    target_id = user_id if user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, target_id)
    return {"medicines": get_medicines(target_id)}


@router.post("/medicines")
async def add_medicine_endpoint(
    medicine: MedicinePayload,
    current_user: dict = Depends(get_current_user),
):
    target_id = medicine.user_id if medicine.user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, target_id)
    new_med = add_medicine(
        user_id=target_id,
        name=medicine.name,
        dosage=medicine.dosage,
        time=medicine.time,
        after_meal=medicine.after_meal,
        frequency=medicine.frequency,
        end_date=medicine.end_date,
    )
    return {"success": True, "medicine": new_med}


@router.put("/medicines/{medicine_id}")
async def update_medicine_endpoint(
    medicine_id: int,
    medicine: MedicinePayload,
    current_user: dict = Depends(get_current_user),
):
    existing = get_medicine_by_id(medicine_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    ensure_owner_or_admin(current_user, existing["user_id"])
    if update_medicine_details(
        medicine_id,
        medicine.name,
        medicine.dosage,
        medicine.time,
        medicine.after_meal,
        end_date=medicine.end_date,
    ):
        return {"success": True}
    raise HTTPException(status_code=404, detail="Medicine not found.")


@router.delete("/medicines/{medicine_id}")
async def delete_medicine_endpoint(
    medicine_id: int,
    current_user: dict = Depends(get_current_user),
):
    existing = get_medicine_by_id(medicine_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    ensure_owner_or_admin(current_user, existing["user_id"])
    delete_medicine(medicine_id)
    return {"success": True}


@router.post("/medicines/{medicine_id}/taken")
async def mark_taken_endpoint(
    medicine_id: int,
    current_user: dict = Depends(get_current_user),
):
    existing = get_medicine_by_id(medicine_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    ensure_owner_or_admin(current_user, existing["user_id"])
    update_medicine(medicine_id, True)
    return {"success": True}


@router.post("/medicines/{medicine_id}/missed")
async def mark_missed_endpoint(
    medicine_id: int,
    current_user: dict = Depends(get_current_user),
):
    existing = get_medicine_by_id(medicine_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    ensure_owner_or_admin(current_user, existing["user_id"])
    mark_medicine_missed(medicine_id)
    return {"success": True}


@router.get("/medicines/missed")
async def list_missed_medicines(
    user_id: int | None = None,
    current_user: dict = Depends(get_current_user),
):
    target_id = user_id if user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, target_id)
    return {"missed": get_missed_medicines(target_id)}


@router.get("/medicines/history")
async def get_medicine_history(
    user_id: int | None = None,
    days: int = 60,
    current_user: dict = Depends(get_current_user),
):
    target_id = user_id if user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, target_id)
    return {"success": True, "history": db.get_history(target_id, max(1, min(days, 365)))}


@router.delete("/medicines/history/{history_id}")
async def delete_history_item(
    history_id: int,
    current_user: dict = Depends(get_current_user),
):
    is_admin = (current_user.get("role") or "").lower() in {"admin", "staff"}
    deleted = db.delete_history_item(
        history_id, user_id=None if is_admin else current_user["id"]
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="History record not found.")
    return {"success": True}


# --- Vitals ---

def _rule_based_vitals_summary(systolic: int, diastolic: int, sugar: int, hr: int) -> dict[str, Any]:
    if systolic == 0 and diastolic == 0 and sugar == 0 and hr == 0:
        return {
            "analysis": "No vitals recorded yet. Log your first reading to receive personalized wellness insights.",
            "recommendations": [
                "Measure blood pressure while seated and relaxed.",
                "Log blood sugar before or 2 hours after a meal.",
                "Check resting heart rate regularly.",
            ],
        }

    notes = []
    tips = []
    if systolic >= 140 or diastolic >= 90:
        notes.append("your blood pressure is elevated")
        tips.append("Rest calmly for 10–15 minutes and re-measure; consult your doctor if it stays high.")
    elif systolic and (systolic < 90 or diastolic < 60):
        notes.append("your blood pressure is on the low side")
        tips.append("Stay hydrated and stand up slowly to avoid dizziness.")

    if sugar >= 180:
        notes.append("your blood sugar is higher than typical targets")
        tips.append("Drink water, avoid sugary snacks, and follow your doctor's glucose plan.")
    elif sugar and sugar < 70:
        notes.append("your blood sugar is low")
        tips.append("Have a fast-acting carbohydrate if feeling shaky and re-check soon.")

    if hr >= 100:
        notes.append("your resting heart rate is elevated")
        tips.append("Take slow deep breaths, rest, and contact a clinician if you feel unwell.")
    elif hr and hr < 50:
        notes.append("your heart rate is lower than usual")
        tips.append("Monitor for dizziness or fatigue and discuss with your doctor.")

    if not notes:
        return {
            "analysis": "Your recorded vitals appear within typical resting ranges. Keep up your routine!",
            "recommendations": [
                "Stay well hydrated throughout the day.",
                "Take a gentle walk as advised by your doctor.",
                "Continue logging readings consistently.",
            ],
        }

    while len(tips) < 3:
        tips.append("Share recent readings with your healthcare provider during your next visit.")
    return {
        "analysis": "Notice: " + "; ".join(notes).capitalize() + ".",
        "recommendations": tips[:3],
    }


@router.get("/api/vitals")
async def get_vitals(
    user_id: int | None = None,
    current_user: dict = Depends(get_current_user),
):
    target_id = user_id if user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, target_id)
    vitals = get_latest_vitals(target_id)
    if not vitals:
        return {
            "bp": {"systolic": 0, "diastolic": 0, "last_checked": "Never"},
            "sugar": {"level": 0, "last_checked": "Never"},
            "heart_rate": {"bpm": 0, "last_checked": "Never"},
        }
    return vitals


@router.post("/api/vitals")
async def post_vitals(
    vitals: VitalsPayload,
    current_user: dict = Depends(get_current_user),
):
    target_id = vitals.user_id if vitals.user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, target_id)
    save_vitals(
        target_id,
        vitals.bp_systolic,
        vitals.bp_diastolic,
        vitals.sugar_level,
        vitals.heart_rate,
        vitals.notes,
    )
    return {"success": True}


@router.get("/api/vitals/history")
async def get_vitals_history_endpoint(
    user_id: int | None = None,
    limit: int = 100,
    days: int = 30,
    current_user: dict = Depends(get_current_user),
):
    target_id = user_id if user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, target_id)
    safe_limit = max(1, min(limit, 500))
    return {"history": get_vitals_history(target_id, days=days, limit=safe_limit)}


@router.post("/health/analyze")
async def analyze_health(
    vitals: dict[str, Any],
    _current_user: dict = Depends(get_current_user),
):
    bp_obj = vitals.get("bp") if isinstance(vitals.get("bp"), dict) else {}
    sugar_obj = vitals.get("sugar") if isinstance(vitals.get("sugar"), dict) else {}
    hr_raw = vitals.get("heart_rate")

    systolic = int(bp_obj.get("systolic") or vitals.get("bp_systolic") or 0)
    diastolic = int(bp_obj.get("diastolic") or vitals.get("bp_diastolic") or 0)
    sugar = int(sugar_obj.get("level") or vitals.get("sugar_level") or 0)
    hr = int((hr_raw.get("bpm") if isinstance(hr_raw, dict) else hr_raw) or 0)

    fallback = _rule_based_vitals_summary(systolic, diastolic, sugar, hr)
    if (systolic == 0 and diastolic == 0 and sugar == 0 and hr == 0) or not GROQ_API_KEY:
        return fallback

    prompt = (
        f"Analyze these vitals for an elderly user (non-diagnostic wellness guidance):\n"
        f"Blood Pressure: {systolic}/{diastolic} mmHg\n"
        f"Blood Sugar: {sugar} mg/dL\n"
        f"Heart Rate: {hr} bpm\n"
        'Respond strictly as JSON: {"analysis": "1 comforting sentence", "recommendations": ["tip1", "tip2", "tip3"]}.'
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
                            "content": "You are a compassionate wellness assistant. Always reply in valid JSON. Never claim to diagnose.",
                        },
                        {"role": "user", "content": prompt},
                    ],
                    "response_format": {"type": "json_object"},
                },
                timeout=12.0,
            )
            response.raise_for_status()
            data = response.json()
            return json.loads(data["choices"][0]["message"]["content"])
    except Exception as exc:
        logger.warning("Health analyze LLM error: %s", exc)
        return fallback


# --- Appointments ---

@router.post("/appointments")
async def create_appointment_endpoint(
    appo: AppointmentPayload,
    current_user: dict = Depends(get_current_user),
):
    target_id = appo.user_id if appo.user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, target_id)
    res = add_appointment(target_id, appo.doctor_name, appo.date, appo.time, appo.reason)
    return {"success": True, "appointment": res}


@router.get("/appointments")
async def get_appointments_endpoint(
    user_id: int | None = None,
    current_user: dict = Depends(get_current_user),
):
    target_id = user_id if user_id is not None else current_user["id"]
    ensure_owner_or_admin(current_user, target_id)
    return {"appointments": get_appointments(target_id)}


@router.delete("/appointments/{appointment_id}")
async def delete_appointment_endpoint(
    appointment_id: int,
    current_user: dict = Depends(get_current_user),
):
    existing = get_appointment_by_id(appointment_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    ensure_owner_or_admin(current_user, existing["user_id"])
    delete_appointment(appointment_id)
    return {"success": True}
