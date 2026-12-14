import json
import os
import uuid
from http.server import BaseHTTPRequestHandler

from livekit.api import AccessToken, VideoGrants


DEFAULT_INSTRUCTIONS = (
    "You are an upbeat, slightly sarcastic voice AI for tech support. "
    "Help the caller fix issues without rambling, and keep replies under 3 sentences."
)


class handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        livekit_url = os.getenv("LIVEKIT_URL", "").strip()
        api_key = os.getenv("LIVEKIT_API_KEY", "").strip()
        api_secret = os.getenv("LIVEKIT_API_SECRET", "").strip()

        if not livekit_url or not api_key or not api_secret:
            self._send(500, {
                "error": "Missing LIVEKIT_URL, LIVEKIT_API_KEY, or LIVEKIT_API_SECRET"
            })
            return

        content_length = int(self.headers.get("Content-Length", "0"))
        try:
            payload = json.loads(self.rfile.read(content_length).decode("utf-8") or "{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._send(400, {"error": "Invalid JSON body"})
            return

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

        self._send(200, {
            "serverUrl": livekit_url,
            "roomName": room_name,
            "participantToken": token,
            "participantName": participant_name,
            "instructions": instructions,
        })
