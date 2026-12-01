"""Settings, read once from the environment (.env is loaded if present)."""

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
OPENROUTER_BASE_URL = os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1")

AGENT_MODEL = os.getenv("MEMPACT_AGENT_MODEL", "anthropic/claude-sonnet-5.5")
FAST_MODEL = os.getenv("MEMPACT_FAST_MODEL", "anthropic/claude-haiku-5.5")
EMBEDDING_MODEL = os.getenv("MEMPACT_EMBEDDING_MODEL", "openai/text-embedding-3-small")
# "openrouter" (default) or "local" (sentence-transformers, needs `pip install langchain-huggingface`)
EMBEDDING_BACKEND = os.getenv("MEMPACT_EMBEDDINGS", "openrouter")

EXPORT_DIR = Path(os.getenv("MEMPACT_EXPORT_DIR", ROOT / "data" / "sample_export"))
WIKI_DIR = Path(os.getenv("MEMPACT_WIKI_DIR", ROOT / "data" / "company_wiki"))
# Notion: the wiki root page (id or link) and an internal integration token that can read it.
# Without them Mempact uses the local copy in WIKI_DIR.
NOTION_TOKEN = os.getenv("NOTION_TOKEN", "")
NOTION_WIKI_PAGE_ID = os.getenv("NOTION_WIKI_PAGE_ID", "")
STATE_DIR = Path(os.getenv("MEMPACT_STATE_DIR", ROOT / "data" / "state"))
CHROMA_DIR = STATE_DIR / "chroma"
CONSENT_FILE = STATE_DIR / "consent.json"
ACCESS_LOG = STATE_DIR / "access_log.jsonl"

MCP_HOST = "127.0.0.1"
MCP_PORT = int(os.getenv("MEMPACT_MCP_PORT", "8765"))

# Admins can see the review queue and approve or reject facts.
ADMINS = {"maria.lopez@quillon.example"}

# Chunking: overlapping windows of chat turns (a turn = one human message + one reply).
CHUNK_TURNS = 2
CHUNK_OVERLAP = 1

MAX_QUESTION_CHARS = 1000


def require_key() -> None:
    if not OPENROUTER_API_KEY:
        raise RuntimeError(
            "OPENROUTER_API_KEY is not set. Copy .env.example to .env and add your key."
        )
