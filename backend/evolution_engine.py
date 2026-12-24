"""AI Evolution Engine — analyzes repo structure and returns modernization proposals."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

import httpx

from config import GROQ_API_KEY

logger = logging.getLogger("elderly_guardian.evolution")

REPO_ROOT = Path(__file__).resolve().parent.parent

DEFAULT_PROPOSALS: list[dict[str, Any]] = [
    {
        "id": "pwa-offline-reminders",
        "title": "Offline PWA & Web Push Medication Reminders",
        "description": "Deliver reliable medication alerts even when the browser tab is closed or offline.",
        "type": "Feature",
        "difficulty": "Medium",
        "technical_blueprint": (
            "1. Register a Service Worker with Push API subscription storage in SQLite/Postgres.\n"
            "2. Schedule background dose checks via APScheduler on the backend.\n"
            "3. Cache active medication schedule in IndexedDB for offline resilience."
        ),
    },
    {
        "id": "websocket-realtime-chat",
        "title": "WebSocket Real-Time Chat & Status Sync",
        "description": "Replace HTTP polling in CommunityChat and user status with persistent WebSockets.",
        "type": "Performance",
        "difficulty": "Medium",
        "technical_blueprint": (
            "1. Use the FastAPI /ws/chat/{channel_id} endpoint with token authentication.\n"
            "2. Broadcast new/edited/deleted messages instantly to connected clients.\n"
            "3. Fall back to HTTP fetch on reconnect."
        ),
    },
    {
        "id": "typed-ai-tool-calling",
        "title": "Structured AI Tool Calling (Replace DOM Automation)",
        "description": "Replace fragile DOM selector clicks with Zod/Pydantic validated intents.",
        "type": "UI",
        "difficulty": "Low",
        "technical_blueprint": (
            "1. Return strict JSON {response_text, intent, parameters} from /ai/chat.\n"
            "2. Validate payloads on the frontend before triggering React navigation/state setters.\n"
            "3. Require user confirmation for medical record mutations."
        ),
    },
]


class EvolutionEngine:
    def __init__(self) -> None:
        self.codebase_summary = ""
        self._applied_ids: set[str] = set()

    async def audit_codebase(self) -> str:
        """Scan key files to summarize the current project state."""
        files_to_scan = [
            "frontend/package.json",
            "backend/main.py",
            "backend/database_simple.py",
            "frontend/src/components/CommunityChat.tsx",
        ]
        summary = "Current Project State:\n"
        for rel_path in files_to_scan:
            full_path = REPO_ROOT / rel_path
            if full_path.exists():
                content = full_path.read_text(encoding="utf-8", errors="ignore")[:1000]
                summary += f"--- {rel_path} ---\n{content}\n"

        self.codebase_summary = summary
        return summary

    async def get_evolution_proposals(self) -> dict[str, Any]:
        """Generate modernization proposals via Groq LLM with safe static fallback."""
        await self.audit_codebase()
        if not GROQ_API_KEY:
            return {
                "proposals": [
                    p for p in DEFAULT_PROPOSALS if p["id"] not in self._applied_ids
                ]
            }

        prompt = f"""
You are a software architect reviewing this codebase. Return a STRICT JSON object:
{{
  "proposals": [
    {{
      "id": "unique-kebab-id",
      "title": "Proposal Title",
      "description": "Short description of impact.",
      "type": "UI",
      "difficulty": "Low",
      "technical_blueprint": "Concrete step-by-step plan."
    }}
  ]
}}
Allowed type values: "UI", "Feature", "Performance".
Allowed difficulty values: "Low", "Medium", "High".
Focus on AI-Native UX, performance, security, and real-time collaboration.

Project State:
{self.codebase_summary}
"""

        async with httpx.AsyncClient() as client:
            try:
                response = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                    json={
                        "model": "llama-3.3-70b-versatile",
                        "messages": [
                            {
                                "role": "system",
                                "content": "You are a senior software architect. Always respond with valid JSON.",
                            },
                            {"role": "user", "content": prompt},
                        ],
                        "response_format": {"type": "json_object"},
                    },
                    timeout=30.0,
                )
                response.raise_for_status()
                data = response.json()
                content_str = data["choices"][0]["message"]["content"]
                parsed = json.loads(content_str)
                proposals = parsed.get("proposals", [])
                return {
                    "proposals": [
                        p for p in proposals if p.get("id") not in self._applied_ids
                    ]
                }
            except Exception as exc:
                logger.warning("Evolution proposal generation failed: %s", exc)
                return {
                    "proposals": [
                        p for p in DEFAULT_PROPOSALS if p["id"] not in self._applied_ids
                    ]
                }

    def mark_applied(self, proposal_id: str) -> dict[str, Any]:
        """Record a proposal as reviewed/queued for manual implementation."""
        self._applied_ids.add(proposal_id)
        return {
            "success": True,
            "id": proposal_id,
            "message": "Proposal acknowledged and queued for implementation.",
        }


engine = EvolutionEngine()
