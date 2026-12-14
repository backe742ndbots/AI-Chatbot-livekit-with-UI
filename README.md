# VOX.AI — LiveKit Voice Agent with 3D Web UI

A LiveKit voice AI agent with a dark glassmorphic **VOX.AI** web UI featuring real-time 3D audio-reactive speech animations and live prompt customization.

## Features

- **Voice Interaction Hub**: One-tap LiveKit WebRTC voice session with a 3D audio-reactive particle sphere, undulating energy ribbons, 3D volumetric speech bubbles, and dual-wing FFT equalizer waveforms.
- **Live Prompt Configuration**: Edit the agent's `instructions` (`agent.py`) from the UI (`Add Persona & Prompt Guidelines` or `Full Prompt Studio`), apply tone chips, or switch between saved presets (`Executive Briefing`, `Casual Chat`, `Interview Coach`, `Explainer Mode`)—including mid-session updates over LiveKit text streams (`agent-instructions`).
- **Voice Models, History & API Views**: Inspect the configured STT/LLM/TTS/VAD/BVC pipeline, select microphone devices, view live `lk.transcription` history, and inspect runtime endpoints.

## Setup

1. Install dependencies with [uv](https://docs.astral.sh/uv/):
   ```powershell
   uv sync
   ```
2. Copy `.env.example` to `.env` and fill in your LiveKit Cloud credentials:
   ```powershell
   Copy-Item .env.example .env
   ```

## Running

Open two terminals in the project directory:

1. Start the LiveKit voice agent:
   ```powershell
   uv run agent.py dev
   ```
2. Start the web UI server:
   ```powershell
   uv run ui_server.py
   ```
3. Open `http://localhost:8000` in your browser.
