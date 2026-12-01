"""Mempact's tools as an MCP server.

The chat agent connects over HTTP and says who it is acting for in the
`X-Mempact-User` header, so the model can't pick or fake the user. Any MCP
client (Claude Desktop, Claude Code) can use the same server over stdio:

    MEMPACT_USER=tom.okafor@quillon.example python -m mempact.mcp_server --stdio
"""

import logging
import os
import sys
import threading
import time
import socket

from mcp.server.fastmcp import Context, FastMCP

from mempact import config, tools

mcp = FastMCP(
    "mempact",
    instructions="Quillon's shared company memory, built from approved AI chats. "
    "Search before answering company questions. Flag or correct facts that are wrong.",
    host=config.MCP_HOST,
    port=config.MCP_PORT,
    stateless_http=True,
    json_response=True,
    log_level="WARNING",
)
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("mcp").setLevel(logging.WARNING)


def _user(ctx: Context) -> str:
    try:
        request = ctx.request_context.request
        if request is not None and request.headers.get("x-mempact-user"):
            return request.headers["x-mempact-user"]
    except Exception:
        pass
    user = os.getenv("MEMPACT_USER")
    if not user:
        raise PermissionError("No user. Send the X-Mempact-User header or set MEMPACT_USER.")
    return user


@mcp.tool()
def search_memory(query: str, ctx: Context) -> dict:
    """Search the company memory. Returns matching facts (with status, who said it and the wiki check)
    and excerpts from the original chats. Use it for any question about Quillon."""
    return tools.search_memory(query, _user(ctx))


@mcp.tool()
def flag_memory(fact_id: str, reason: str, ctx: Context) -> dict:
    """Flag a fact as possibly wrong or outdated so an admin reviews it. Use when the user says a fact is wrong
    but doesn't give the right version."""
    return tools.flag_memory(fact_id, reason, _user(ctx))


@mcp.tool()
def correct_memory(fact_id: str, corrected_statement: str, reason: str, ctx: Context) -> dict:
    """Propose a corrected version of a fact, when the user gives the right information.
    The correction is checked against the company wiki before it replaces anything."""
    return tools.correct_memory(fact_id, corrected_statement, reason, _user(ctx))


@mcp.tool()
def who_knows(topic: str, ctx: Context) -> dict:
    """Find the colleagues who know most about a topic, based on what they shared in their approved chats."""
    return tools.who_knows(topic, _user(ctx))


# ------------------------------------------------------------ background HTTP server

_started = threading.Event()


def _port_open() -> bool:
    with socket.socket() as s:
        s.settimeout(0.3)
        return s.connect_ex((config.MCP_HOST, config.MCP_PORT)) == 0


def start_background() -> str:
    """Start the HTTP server in a daemon thread (once per process). Returns its URL."""
    url = f"http://{config.MCP_HOST}:{config.MCP_PORT}/mcp"
    if _started.is_set() or _port_open():
        _started.set()
        return url
    import uvicorn

    server = uvicorn.Server(uvicorn.Config(mcp.streamable_http_app(), host=config.MCP_HOST,
                                           port=config.MCP_PORT, log_level="warning"))
    threading.Thread(target=server.run, daemon=True, name="mempact-mcp").start()
    for _ in range(50):
        if _port_open():
            break
        time.sleep(0.1)
    _started.set()
    return url


if __name__ == "__main__":
    mcp.run("stdio" if "--stdio" in sys.argv else "streamable-http")
