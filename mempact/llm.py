"""Chat models and embeddings, all through OpenRouter."""

from functools import lru_cache

from langchain_openai import ChatOpenAI, OpenAIEmbeddings

from mempact import config


def _chat(model: str, temperature: float) -> ChatOpenAI:
    config.require_key()
    return ChatOpenAI(
        model=model,
        temperature=temperature,
        api_key=config.OPENROUTER_API_KEY,
        base_url=config.OPENROUTER_BASE_URL,
        timeout=60,
        max_retries=2,
        default_headers={"X-Title": "Mempact"},
    )


@lru_cache
def agent_model() -> ChatOpenAI:
    """The chat agent: needs good reasoning and reliable tool calls."""
    return _chat(config.AGENT_MODEL, 0.2)


@lru_cache
def fast_model() -> ChatOpenAI:
    """Extraction, fact checking, query translation: called many times, so cheap."""
    return _chat(config.FAST_MODEL, 0.0)


@lru_cache
def embeddings():
    if config.EMBEDDING_BACKEND == "local":
        from langchain_huggingface import HuggingFaceEmbeddings  # optional dependency

        return HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
    config.require_key()
    return OpenAIEmbeddings(
        model=config.EMBEDDING_MODEL,
        api_key=config.OPENROUTER_API_KEY,
        base_url=config.OPENROUTER_BASE_URL,
        check_embedding_ctx_length=False,  # OpenRouter takes plain strings, not token arrays
    )
