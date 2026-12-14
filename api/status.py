import os
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse
import json


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        livekit_url = os.getenv("LIVEKIT_URL", "").strip()
        parsed = urlparse(livekit_url) if livekit_url else None
        configured = bool(
            livekit_url
            and os.getenv("LIVEKIT_API_KEY", "").strip()
            and os.getenv("LIVEKIT_API_SECRET", "").strip()
        )
        body = json.dumps({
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
        }).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
