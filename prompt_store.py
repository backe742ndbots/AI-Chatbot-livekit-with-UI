import json
import logging
from pathlib import Path

DEFAULT_INSTRUCTIONS = (
    "You are an upbeat, slightly sarcastic voice AI for tech support. "
    "Help the caller fix issues without rambling, and keep replies under 3 sentences."
)
PROMPT_CONFIG_PATH = Path(__file__).with_name("prompt_config.json")

logger = logging.getLogger("voice-agent")


def load_instructions() -> str:
    """Return saved instructions from prompt_config.json, or DEFAULT_INSTRUCTIONS."""
    try:
        if PROMPT_CONFIG_PATH.exists():
            data = json.loads(PROMPT_CONFIG_PATH.read_text(encoding="utf-8"))
            instructions = data.get("instructions")
            if isinstance(instructions, str) and instructions.strip():
                return instructions.strip()
    except Exception:
        logger.warning(
            "Failed to read %s; falling back to default instructions", PROMPT_CONFIG_PATH
        )
    return DEFAULT_INSTRUCTIONS


def save_instructions(instructions: str) -> str:
    """Persist instructions to prompt_config.json and return the normalized text."""
    cleaned = instructions.strip() or DEFAULT_INSTRUCTIONS
    PROMPT_CONFIG_PATH.write_text(
        json.dumps({"instructions": cleaned}, indent=2) + "\n",
        encoding="utf-8",
    )
    return cleaned


def parse_instructions_metadata(raw_metadata: str | None) -> str | None:
    """Extract non-empty instructions string from JSON metadata if present."""
    if not raw_metadata:
        return None
    try:
        data = json.loads(raw_metadata)
    except json.JSONDecodeError:
        return None
    if isinstance(data, dict):
        instructions = data.get("instructions")
        if isinstance(instructions, str) and instructions.strip():
            return instructions.strip()
    return None
