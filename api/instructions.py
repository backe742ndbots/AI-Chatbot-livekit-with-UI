import json
import os
from http.server import BaseHTTPRequestHandler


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

    def do_GET(self):
        instructions = os.getenv("DEFAULT_AGENT_INSTRUCTIONS", "").strip()
        instructions = instructions or DEFAULT_INSTRUCTIONS
        self._send(200, {
            "instructions": instructions,
            "defaultInstructions": DEFAULT_INSTRUCTIONS,
        })

    def do_POST(self):
        content_length = int(self.headers.get("Content-Length", "0"))
        try:
            payload = json.loads(self.rfile.read(content_length).decode("utf-8") or "{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._send(400, {"error": "Invalid JSON body"})
            return

        instructions = payload.get("instructions")
        if not isinstance(instructions, str) or not instructions.strip():
            self._send(400, {"error": "instructions must be a non-empty string"})
            return
        self._send(200, {"ok": True, "instructions": instructions.strip()})
