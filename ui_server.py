import json
import os
import uuid
from pathlib import Path
from urllib.parse import urlparse

from aiohttp import web
from dotenv import load_dotenv
from livekit.api import AccessToken, VideoGrants

from prompt_store import (
    DEFAULT_INSTRUCTIONS,
    load_instructions,
    save_instructions,
)

load_dotenv()

UI_DIR = Path(__file__).with_name("ui")


async def handle_index(_request: web.Request) -> web.FileResponse:
    return web.FileResponse(
        UI_DIR / "index.html",
        headers={"Cache-Control": "no-store"},
    )


async def handle_get_instructions(_request: web.Request) -> web.Response:
    return web.json_response(
        {
            "instructions": load_instructions(),
            "defaultInstructions": DEFAULT_INSTRUCTIONS,
        }
    )


async def handle_status(_request: web.Request) -> web.Response:
    livekit_url = os.getenv("LIVEKIT_URL", "").strip()
    parsed = urlparse(livekit_url) if livekit_url else None
    configured = bool(
        livekit_url
        and os.getenv("LIVEKIT_API_KEY", "").strip()
        and os.getenv("LIVEKIT_API_SECRET", "").strip()
    )
    return web.json_response(
        {
            "configured": configured,
            "livekitHost": parsed.hostname if parsed else None,
            "instructionsTopic": "agent-instructions",
            "pipeline": {
                "stt": "assemblyai/universal-streaming:en",
                "llm": "openai/gpt-4.1-mini",
                "tts": "cartesia/sonic-3",
                "vad": "silero.VAD + MultilingualModel",
                "noiseCancellation": "LiveKit BVC",
            },
        }
    )


async def handle_save_instructions(request: web.Request) -> web.Response:
    try:
        payload = await request.json()
    except Exception:
        return web.json_response({"error": "Invalid JSON body"}, status=400)

    instructions = payload.get("instructions")
    if not isinstance(instructions, str) or not instructions.strip():
        return web.json_response(
            {"error": "instructions must be a non-empty string"}, status=400
        )

    saved = save_instructions(instructions)
    return web.json_response({"ok": True, "instructions": saved})


async def handle_create_token(request: web.Request) -> web.Response:
    livekit_url = os.getenv("LIVEKIT_URL", "").strip()
    api_key = os.getenv("LIVEKIT_API_KEY", "").strip()
    api_secret = os.getenv("LIVEKIT_API_SECRET", "").strip()

    if not livekit_url or not api_key or not api_secret:
        return web.json_response(
            {
                "error": "Missing LIVEKIT_URL, LIVEKIT_API_KEY, or LIVEKIT_API_SECRET in .env"
            },
            status=500,
        )

    payload: dict = {}
    if request.can_read_body:
        try:
            body = await request.text()
            if body.strip():
                payload = json.loads(body)
        except Exception:
            return web.json_response({"error": "Invalid JSON body"}, status=400)

    raw_instructions = payload.get("instructions")
    if isinstance(raw_instructions, str) and raw_instructions.strip():
        active_instructions = save_instructions(raw_instructions)
    else:
        active_instructions = load_instructions()

    room_name = (
        str(payload.get("roomName") or "").strip()
        or f"voice-room-{uuid.uuid4().hex[:8]}"
    )
    participant_name = str(payload.get("participantName") or "").strip() or "Speaker"
    participant_identity = f"user-{uuid.uuid4().hex[:8]}"

    token = (
        AccessToken(api_key, api_secret)
        .with_identity(participant_identity)
        .with_name(participant_name)
        .with_metadata(json.dumps({"instructions": active_instructions}))
        .with_grants(VideoGrants(room_join=True, room=room_name))
        .to_jwt()
    )

    return web.json_response(
        {
            "serverUrl": livekit_url,
            "roomName": room_name,
            "participantToken": token,
            "participantName": participant_name,
            "instructions": active_instructions,
        }
    )


def create_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/", handle_index)
    app.router.add_get("/api/status", handle_status)
    app.router.add_get("/api/instructions", handle_get_instructions)
    app.router.add_post("/api/instructions", handle_save_instructions)
    app.router.add_post("/api/token", handle_create_token)
    app.router.add_static("/static/", UI_DIR, show_index=False)
    return app


if __name__ == "__main__":
    port = int(os.getenv("UI_PORT", os.getenv("PORT", "8000")))
    print(f"Voice Agent UI running at http://localhost:{port}")
    web.run_app(create_app(), host="127.0.0.1", port=port)
