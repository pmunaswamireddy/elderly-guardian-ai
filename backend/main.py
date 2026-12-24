"""Elderly Guardian AI — FastAPI entrypoint.

Modular routers live under `backend/routers/`.
Configuration lives in `backend/config.py` (loaded from environment / `backend/.env`).
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import CORS_ORIGINS, HOST, PORT, UPLOAD_DIR
from deps import METRICS
from routers import admin, ai, auth, community, health

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("elderly_guardian")

app = FastAPI(title="Elderly Guardian AI API", version="2.1.0")

# Static uploads directory (only validated files are written here)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

# Explicit CORS allowlist (never combine allow_origins=['*'] with allow_credentials=True)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def track_request_metrics(request: Request, call_next):
    METRICS["requests"] += 1
    try:
        response = await call_next(request)
        if response.status_code >= 500:
            METRICS["errors"] += 1
        return response
    except Exception:
        METRICS["errors"] += 1
        raise


@app.get("/")
async def root():
    return {
        "status": "online",
        "service": "Elderly Guardian AI Core",
        "version": "2.1.0",
        "features": [
            "Auth & RBAC",
            "Medication Management",
            "Prescription OCR",
            "Vitals Monitoring",
            "Voice Assistant",
            "Community Chat (WebSockets)",
            "Admin Console",
        ],
    }


@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


app.include_router(auth.router)
app.include_router(health.router)
app.include_router(ai.router)
app.include_router(community.router)
app.include_router(admin.router)


if __name__ == "__main__":
    uvicorn.run(app, host=HOST, port=PORT)
