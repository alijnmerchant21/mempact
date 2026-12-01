"""One long-lived event loop in a background thread for all async work.

The OpenRouter clients are cached, and an async HTTP client stays tied to the
loop it was first used on, so every question must run on the same loop.
"""

import asyncio
import threading

_loop: asyncio.AbstractEventLoop | None = None
_lock = threading.Lock()


def loop() -> asyncio.AbstractEventLoop:
    global _loop
    with _lock:
        if _loop is None:
            _loop = asyncio.new_event_loop()
            threading.Thread(target=_loop.run_forever, daemon=True, name="mempact-async").start()
    return _loop


def iterate(agen):
    """Drive an async generator from synchronous code (Streamlit scripts, CLI)."""
    while True:
        try:
            yield asyncio.run_coroutine_threadsafe(agen.__anext__(), loop()).result()
        except StopAsyncIteration:
            break
