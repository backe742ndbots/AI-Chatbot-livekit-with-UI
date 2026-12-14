# VOX.AI — LiveKit Voice Agent with 3D Web UI

A LiveKit voice AI agent with a dark glassmorphic **VOX.AI** web UI featuring real-time 3D audio-reactive speech animations and live prompt customization.

## Features

- **Voice Interaction Hub**: One-tap LiveKit WebRTC voice session with a 3D audio-reactive particle sphere, undulating energy ribbons, 3D volumetric speech bubbles, and dual-wing FFT equalizer waveforms.
- **Live Prompt Configuration**: Edit the agent's `instructions` (`agent.py`) from the UI (`Add Persona & Prompt Guidelines` or `Full Prompt Studio`), apply tone chips, or switch between saved presets (`Executive Briefing`, `Casual Chat`, `Interview Coach`, `Explainer Mode`)—including mid-session updates over LiveKit text streams (`agent-instructions`).
- **Voice Models, History & API Views**: Inspect the configured STT/LLM/TTS/VAD/BVC pipeline, select microphone devices, view live `lk.transcription` history, and inspect runtime endpoints.

## Setup

1. Install dependencies with [uv](https://docs.astral.sh/uv/):
   ```powershell
   uv sync --extra agent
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

## Deploying the Web UI to Vercel

The web UI and token-minting API can run on Vercel. The LiveKit voice worker is a long-running
process and should be deployed separately to LiveKit Cloud or another container platform.

1. Push the project to GitHub.
2. Import the repository in Vercel and set the project root to `livekit-voice-agent`.
3. Add these environment variables in Vercel:
   - `LIVEKIT_URL` - your `wss://` LiveKit project URL
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
   - Optional: `DEFAULT_AGENT_INSTRUCTIONS`
4. Deploy. Vercel serves the UI and the `/api/status`, `/api/instructions`, and `/api/token`
   endpoints through the FastAPI application.

Do not deploy `agent.py` as a Vercel function. Deploy it with `lk agent deploy` or as a
container, then use the same LiveKit credentials for both deployments.

Prompt edits are applied in the browser and to the active session; set
`DEFAULT_AGENT_INSTRUCTIONS` in Vercel to configure the server-side default. Vercel functions
do not persist edits to local files between requests.
