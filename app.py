import json
import os
import uuid
from pathlib import Path
from urllib.parse import urlparse

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from livekit.api import AccessToken, VideoGrants


DEFAULT_INSTRUCTIONS = (
    "You are an upbeat, slightly sarcastic voice AI for tech support. "
    "Help the caller fix issues without rambling, and keep replies under 3 sentences."
)
UI_DIR = Path(__file__).with_name("ui")

app = FastAPI()
app.mount("/static", StaticFiles(directory=UI_DIR), name="static")


@app.exception_handler(HTTPException)
async def handle_http_error(_request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.detail},
        headers=exc.headers,
    )


@app.get("/")
async def index():
    return FileResponse(UI_DIR / "index.html", headers={"Cache-Control": "no-store"})


@app.get("/api/status")
async def status():
    livekit_url = os.getenv("LIVEKIT_URL", "").strip()
    parsed = urlparse(livekit_url) if livekit_url else None
    configured = bool(
        livekit_url
        and os.getenv("LIVEKIT_API_KEY", "").strip()
        and os.getenv("LIVEKIT_API_SECRET", "").strip()
    )
    return {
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


@app.get("/api/instructions")
async def get_instructions():
    instructions = (
        os.getenv("DEFAULT_AGENT_INSTRUCTIONS", "").strip()
        or DEFAULT_INSTRUCTIONS
    )
    return {
        "instructions": instructions,
        "defaultInstructions": DEFAULT_INSTRUCTIONS,
    }


async def read_json_body(request: Request) -> dict:
    try:
        payload = json.loads(await request.body())
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise HTTPException(status_code=400, detail="Invalid JSON body")
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Invalid JSON body")
    return payload


@app.post("/api/instructions")
async def save_instructions(request: Request):
    payload = await read_json_body(request)
    instructions = payload.get("instructions")
    if not isinstance(instructions, str) or not instructions.strip():
        raise HTTPException(
            status_code=400,
            detail="instructions must be a non-empty string",
        )
    return {"ok": True, "instructions": instructions.strip()}


@app.post("/api/token")
async def create_token(request: Request):
    livekit_url = os.getenv("LIVEKIT_URL", "").strip()
    api_key = os.getenv("LIVEKIT_API_KEY", "").strip()
    api_secret = os.getenv("LIVEKIT_API_SECRET", "").strip()
    if not livekit_url or not api_key or not api_secret:
        raise HTTPException(
            status_code=500,
            detail="Missing LIVEKIT_URL, LIVEKIT_API_KEY, or LIVEKIT_API_SECRET",
        )

    payload = await read_json_body(request)
    instructions = payload.get("instructions")
    if not isinstance(instructions, str) or not instructions.strip():
        instructions = (
            os.getenv("DEFAULT_AGENT_INSTRUCTIONS", "").strip()
            or DEFAULT_INSTRUCTIONS
        )
    instructions = instructions.strip()

    room_name = str(payload.get("roomName") or "").strip() or (
        f"voice-room-{uuid.uuid4().hex[:8]}"
    )
    participant_name = str(payload.get("participantName") or "").strip() or "Speaker"
    participant_identity = f"user-{uuid.uuid4().hex[:8]}"

    token = (
        AccessToken(api_key, api_secret)
        .with_identity(participant_identity)
        .with_name(participant_name)
        .with_metadata(json.dumps({"instructions": instructions}))
        .with_grants(VideoGrants(room_join=True, room=room_name))
        .to_jwt()
    )

    return {
        "serverUrl": livekit_url,
        "roomName": room_name,
        "participantToken": token,
        "participantName": participant_name,
        "instructions": instructions,
    }
