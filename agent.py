# Import the multilingual turn detection model
from livekit.plugins.turn_detector.multilingual import MultilingualModel
from livekit.agents import llm, stt, tts, inference

import asyncio
import logging

from dotenv import load_dotenv
from livekit import agents, rtc
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, room_io
from livekit.plugins import noise_cancellation, silero

from prompt_store import (
    DEFAULT_INSTRUCTIONS,
    load_instructions,
    parse_instructions_metadata,
)

load_dotenv()

INSTRUCTIONS_TOPIC = "agent-instructions"

logger = logging.getLogger("voice-agent")


# Define your agent's behavior by extending the Agent class
class Assistant(Agent):
    def __init__(self, instructions: str = DEFAULT_INSTRUCTIONS) -> None:
        super().__init__(
            instructions=instructions,  # System prompt for the LLM
        )


server = AgentServer()


# The entrypoint function runs when a participant joins the room
@server.rtc_session()
async def entrypoint(ctx: JobContext):
    initial_instructions = (
        parse_instructions_metadata(ctx.job.metadata)
        or load_instructions()
    )
    assistant = Assistant(instructions=initial_instructions)

    async def apply_instructions(new_instructions: str, source: str) -> None:
        cleaned = new_instructions.strip()
        if not cleaned or cleaned == assistant.instructions:
            return
        logger.info("Updating agent instructions from %s", source)
        await assistant.update_instructions(cleaned)

    def on_instructions_stream(
        reader: rtc.TextStreamReader, participant_identity: str
    ) -> None:
        async def _read_and_apply() -> None:
            try:
                text = await reader.read_all()
                await apply_instructions(text, f"text stream ({participant_identity})")
            except rtc.StreamError as err:
                logger.warning("Failed reading instructions stream: %s", err)
            except Exception:
                logger.exception("Failed updating instructions from stream")

        asyncio.create_task(_read_and_apply())

    def on_participant_connected(participant: rtc.RemoteParticipant) -> None:
        meta_instructions = parse_instructions_metadata(participant.metadata)
        if meta_instructions:
            asyncio.create_task(
                apply_instructions(
                    meta_instructions, f"participant metadata ({participant.identity})"
                )
            )

    ctx.room.register_text_stream_handler(INSTRUCTIONS_TOPIC, on_instructions_stream)
    ctx.room.on("participant_connected", on_participant_connected)

    # Configure the voice pipeline with STT, LLM, TTS, and VAD providers
    session = AgentSession(
        stt="assemblyai/universal-streaming:en",  # Speech-to-text provider
        llm="openai/gpt-4.1-mini",                # Language model for responses
        tts="cartesia/sonic-3:9626c31c-bec5-4cca-baa8-f8ba9e84c8bc",                   # Text-to-speech voice
        vad=silero.VAD.load(),
        turn_detection=MultilingualModel(),              # Voice activity detection
    )

    # Start the session with noise cancellation enabled
    await session.start(
        agent=assistant,
        room=ctx.room,
        room_options=room_io.RoomOptions(
            audio_input=room_io.AudioInputOptions(
                noise_cancellation=noise_cancellation.BVC(),  # Background voice cancellation
            ),
        ),
    )

    for participant in ctx.room.remote_participants.values():
        meta_instructions = parse_instructions_metadata(participant.metadata)
        if meta_instructions:
            await apply_instructions(
                meta_instructions, f"existing participant ({participant.identity})"
            )
            break


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    agents.cli.run_app(server)
