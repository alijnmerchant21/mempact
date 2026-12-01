"""HTTP API for the Mempact web app. Thin layer over the `mempact` package.

Run:  .venv/bin/uvicorn api.main:app --port 8000 --reload
"""

import asyncio
import base64
import hashlib
import hmac
import json
import secrets
import threading
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from mempact import access_log, agent, config, consent, ingest, mcp_server, notion, store, tools, wiki
from mempact.export_reader import ExportSource

# ------------------------------------------------------------------ setup

source = ExportSource()
_ingest_lock = threading.Lock()


def _secret() -> bytes:
    path = config.STATE_DIR / "session_secret"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(secrets.token_hex(32))
    return path.read_text().strip().encode()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    mcp_server.start_background()
    yield


app = FastAPI(title="Mempact API", version="0.2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ------------------------------------------------------------------ demo session
# Demo sign-in: pick a person, get a signed token. Swappable for real auth later.


def _sign(email: str) -> str:
    mac = _sign_mac(email)
    return base64.urlsafe_b64encode(f"{email}|{mac}".encode()).decode()


def current_user(authorization: str = Header(default="")):
    token = authorization.removeprefix("Bearer ").strip()
    try:
        email, mac = base64.urlsafe_b64decode(token.encode()).decode().split("|")
    except Exception:
        raise HTTPException(401, "Please sign in") from None
    if not hmac.compare_digest(mac, _sign_mac(email)):
        raise HTTPException(401, "Session is not valid")
    try:
        return source.person_by_email(email)
    except KeyError:
        raise HTTPException(401, "Unknown user") from None


def admin_user(user=Depends(current_user)):
    """Company-wide screens and actions are for admins only."""
    if user.email not in config.ADMINS:
        raise HTTPException(403, "Only workspace admins can see this")
    return user


def _sign_mac(email: str) -> str:
    return hmac.new(_secret(), email.encode(), hashlib.sha256).hexdigest()[:32]


def _person_json(p) -> dict:
    return {"id": p.id, "name": p.name, "email": p.email, "is_admin": p.email in config.ADMINS,
            "role": ROLES.get(p.email, "")}


ROLES = {
    "maria.lopez@quillon.example": "Head of Product",
    "jonas.weber@quillon.example": "Senior Backend Engineer",
    "priya.nair@quillon.example": "Customer Success Lead",
    "tom.okafor@quillon.example": "Account Executive",
    "elena.petrova@quillon.example": "Marketing Manager",
}


class SignIn(BaseModel):
    email: str


@app.get("/api/health")
def health():
    return {"ok": True, "key_set": bool(config.OPENROUTER_API_KEY)}


@app.get("/api/people")
def people():
    return {"company": "Quillon", "people": [_person_json(p) for p in sorted(source.people.values(), key=lambda p: p.name)]}


@app.post("/api/session")
def sign_in(body: SignIn):
    try:
        p = source.person_by_email(body.email)
    except KeyError:
        raise HTTPException(404, "No such person") from None
    access_log.log(p.email, "sign_in")
    return {"token": _sign(p.email), "user": _person_json(p)}


@app.get("/api/me")
def me(user=Depends(current_user)):
    return _person_json(user)


# ------------------------------------------------------------------ ask (server-sent events)


class Ask(BaseModel):
    question: str = Field(min_length=1, max_length=config.MAX_QUESTION_CHARS)
    history: list[tuple[str, str]] = Field(default_factory=list, max_length=20)


def _sse(event: dict) -> str:
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


@app.post("/api/ask")
async def ask(body: Ask, user=Depends(admin_user)):
    async def stream():
        try:
            async for step in agent.run(body.question, user.email, user.name, body.history):
                if step.kind == "tool_call":
                    yield _sse({"type": "tool_call", "name": step.name, "args": step.data})
                elif step.kind == "tool_result":
                    yield _sse({"type": "tool_result", "name": step.name, "data": step.data})
                else:
                    yield _sse({"type": "answer", "text": step.text})
        except ValueError as e:
            yield _sse({"type": "error", "message": str(e)})
        except Exception as e:  # never leave the client hanging
            yield _sse({"type": "error", "message": f"Something went wrong ({type(e).__name__})."})
        yield _sse({"type": "done"})

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ------------------------------------------------------------------ share (tick page)


@app.get("/api/chats")
def my_chats(user=Depends(current_user)):
    ticked = consent.ticked(user.id)
    in_memory = store.ingested_chat_ids()
    counts = {}
    for f in store.list_facts({"owner_id": user.id}):
        counts[f["chat_id"]] = counts.get(f["chat_id"], 0) + 1
    return {"chats": [
        {"id": c.id, "title": c.title, "project": c.project, "created_at": c.created_at,
         "messages": c.message_count, "shared": c.id in ticked, "in_memory": c.id in in_memory,
         "facts": counts.get(c.id, 0)}
        for c in source.list_chats(user.id)
    ]}


class Consent(BaseModel):
    shared: list[str]


@app.put("/api/chats/sharing")
async def update_sharing(body: Consent, user=Depends(current_user)):
    """Save the person's ticks, then stream the ingest progress."""
    owned = {c.id for c in source.list_chats(user.id)}
    try:
        consent.set_ticked(user.id, owned, set(body.shared))
    except PermissionError as e:
        raise HTTPException(403, str(e)) from None
    access_log.log(user.email, "update_sharing", shared=len(body.shared))
    return StreamingResponse(_ingest_stream(user.email), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache"})


async def _ingest_stream(actor: str):
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    def progress(msg: str, frac: float):
        loop.call_soon_threadsafe(queue.put_nowait, {"type": "progress", "message": msg, "progress": round(frac, 3)})

    def work():
        with _ingest_lock:
            try:
                r = ingest.run(source, progress=progress, actor=actor)
                event = {"type": "done", "chats_added": r.chats_added, "chats_removed": r.chats_removed,
                         "facts": r.facts, "personal_data_removed": r.personal_data_removed,
                         "injections_removed": r.injections_removed, "errors": r.errors}
            except Exception as e:
                event = {"type": "error", "message": str(e)[:300]}
        loop.call_soon_threadsafe(queue.put_nowait, event)

    threading.Thread(target=work, daemon=True).start()
    while True:
        event = await queue.get()
        yield _sse(event)
        if event["type"] in ("done", "error"):
            break


# ------------------------------------------------------------------ memory


def _fact_json(f: dict, viewer) -> dict:
    own = f.get("owner_id") == viewer.id
    return {
        "id": f["id"], "statement": f["statement"], "status": f.get("status"),
        "topic": f.get("topic"), "said_by": f.get("said_by"), "from": f.get("owner_name"),
        "date": f.get("date"), "project": f.get("project") or None,
        "chat_title": f.get("chat_title") if own else None, "flags": int(f.get("flags") or 0),
        "flagged_by_me": viewer.email in (f.get("flagged_by") or "").split(","),
        "wiki_check": f.get("check_reason"), "wiki_quote": f.get("wiki_quote") or None,
        "wiki_page": f.get("wiki_page") or None,
        "wiki_url": wiki.source()["links"].get(f.get("wiki_page") or "") or None, "evidence": f.get("evidence") if own else None,
        "reviewed_by": f.get("reviewed_by"), "corrected_from": f.get("corrected_from"),
    }


@app.get("/api/stats")
def stats(user=Depends(admin_user)):
    s = store.stats()
    people = {}
    for f in store.list_facts({"status": {"$in": store.USABLE}}):
        people[f.get("owner_name")] = people.get(f.get("owner_name"), 0) + 1
    return {**s, "contributors": people, "review_waiting": len(tools.review_queue(user.email)) if user.email in config.ADMINS else None}


@app.get("/api/facts")
def facts(status: str | None = None, user=Depends(admin_user)):
    where = {"status": status} if status else None
    return {"facts": [_fact_json(f, user) for f in store.list_facts(where)]}


class Flag(BaseModel):
    reason: str = Field(default="", max_length=500)


@app.post("/api/facts/{fact_id}/flag")
def flag(fact_id: str, body: Flag, user=Depends(current_user)):
    try:
        return tools.flag_memory(fact_id, body.reason or "Flagged from the app", user.email)
    except ValueError as e:
        raise HTTPException(404, str(e)) from None


@app.delete("/api/facts/{fact_id}/flag")
def unflag(fact_id: str, user=Depends(current_user)):
    try:
        return tools.unflag_memory(fact_id, user.email)
    except ValueError as e:
        raise HTTPException(404, str(e)) from None


# ------------------------------------------------------------------ review (admin)


@app.get("/api/review")
def review_queue(user=Depends(current_user)):
    try:
        rows = tools.review_queue(user.email)
    except PermissionError as e:
        raise HTTPException(403, str(e)) from None
    out = []
    for f in rows:
        j = _fact_json(f, user)
        j.update(chat_title=f.get("chat_title"), evidence=f.get("evidence"),
                 flag_reason=f.get("flag_reason"))
        out.append(j)
    return {"facts": out}


class Decision(BaseModel):
    decision: str = Field(pattern="^(approve|reject)$")
    statement: str | None = Field(default=None, max_length=400)


@app.post("/api/review/{fact_id}")
def decide(fact_id: str, body: Decision, user=Depends(current_user)):
    try:
        f = tools.review(fact_id, body.decision, user.email, edited=body.statement)
    except PermissionError as e:
        raise HTTPException(403, str(e)) from None
    except KeyError as e:
        raise HTTPException(404, str(e)) from None
    return _fact_json(f, user)


# ------------------------------------------------------------------ activity


@app.get("/api/activity")
def activity(user=Depends(current_user)):
    rows = access_log.read(300)
    if user.email not in config.ADMINS:
        rows = [r for r in rows if r["user"] == user.email]
    names = {p.email: p.name for p in source.people.values()}
    return {"events": [{**r, "user_name": names.get(r["user"], r["user"])} for r in rows]}


# ------------------------------------------------------------------ sources & guardrails


@app.get("/api/sources")
def sources(user=Depends(admin_user)):
    approved = consent.all_ticked()
    src = wiki.source()
    pages = [{"title": t, "url": src["links"].get(t)} for t in sorted({m["page"] for _, _, m in wiki.sections()})]
    if src["kind"] == "notion":
        notion_status, notion_desc = "live", "The company wiki in Notion. Every new fact is checked against it before it can be trusted."
    elif notion.configured():
        notion_status, notion_desc = "setup", "Notion is connected but not synced yet. Sync to read the wiki from Notion. Until then Mempact checks facts against its local copy."
    else:
        notion_status, notion_desc = "setup", "Notion isn't connected, so Mempact checks facts against a local copy of the wiki. Add NOTION_TOKEN and NOTION_WIKI_PAGE_ID to .env to read it from Notion."
    return {"sources": [
        {"key": "claude", "name": "Claude", "status": "live",
         "description": "Chats employees chose to share, read through Claude's export (Compliance API in production).",
         "stats": {"people": len({v["owner_id"] for v in approved.values()}), "shared_chats": len(approved),
                   "in_memory": len(store.ingested_chat_ids())}},
        {"key": "notion", "name": "Notion", "status": notion_status, "role": "source_of_truth",
         "description": notion_desc, "configured": notion.configured(),
         "synced_at": src["synced_at"], "url": src["root_url"],
         "stats": {"pages": len(pages), "sections": store.stats()["wiki_sections"]}, "pages": pages},
        {"key": "slack", "name": "Slack", "status": "soon",
         "description": "Decisions made in channels and threads, from channels the workspace opts in."},
        {"key": "github", "name": "GitHub", "status": "soon",
         "description": "Architecture decisions from pull requests, issues and READMEs."},
    ]}


@app.post("/api/sources/notion/sync")
def notion_sync(user=Depends(admin_user)):
    """Pull the wiki from Notion and reload it. New facts are checked against the new version."""
    try:
        m = notion.sync(actor=user.email)
    except notion.NotionError as e:
        raise HTTPException(400, str(e)) from None
    except Exception as e:  # network trouble
        raise HTTPException(502, f"Couldn't reach Notion: {e}") from None
    sections = wiki.load()
    return {"pages": len(m["pages"]), "sections": sections, "synced_at": m["synced_at"]}


@app.get("/api/guardrails")
def guardrails(user=Depends(admin_user)):
    log = access_log.read(5000)
    facts_all = store.list_facts()
    injections = [r for r in log if r["action"] == "injection_blocked"]
    pii = sum(int(r.get("personal_data_removed", 0)) for r in log if r["action"] == "ingest_chat")
    blocked = [_fact_json(f, user) for f in facts_all if f.get("status") == "contradicts"]
    flagged = [_fact_json(f, user) for f in facts_all if int(f.get("flags") or 0) > 0]
    personal_held = sum(1 for c in source._chats.values()) - len(consent.all_ticked())
    return {
        "checks": [
            {"key": "consent", "name": "Consent", "description": "Only chats their owner chose to share are ever read.",
             "count": personal_held, "unit": "chats never read"},
            {"key": "pii", "name": "Personal data gate", "description": "Emails, phone numbers and bank details of people outside the company are removed before anything is saved.",
             "count": pii, "unit": "details removed"},
            {"key": "injection", "name": "Injection guard", "description": "Text that tries to instruct an AI is removed from chats, questions and corrections.",
             "count": len(injections), "unit": "attempts blocked"},
            {"key": "truth", "name": "Source-of-truth check", "description": "Facts that contradict the company wiki are never used in answers.",
             "count": len(blocked), "unit": "facts blocked"},
            {"key": "flags", "name": "Flags from colleagues", "description": "Anyone can flag a fact. Flagged facts go to admin review.",
             "count": len(flagged), "unit": "facts flagged"},
        ],
        "injections": [{"ts": r["ts"], "where": r.get("where") or r.get("chat"), "text": r.get("text")} for r in injections[:20]],
        "blocked_facts": blocked,
        "flagged_facts": flagged,
    }


# ------------------------------------------------------------------ member space


@app.get("/api/me/facts")
def my_facts(user=Depends(current_user)):
    """Everything Mempact learned from this person's shared chats (their own data, incl. chat titles)."""
    rows = [f for f in store.list_facts({"owner_id": user.id}) if f.get("status") != "rejected"]
    out = []
    for f in rows:
        j = _fact_json(f, user)
        j["flag_reason"] = f.get("flag_reason")
        out.append(j)
    return {"facts": out}


@app.delete("/api/me/facts/{fact_id}")
def remove_my_fact(fact_id: str, user=Depends(current_user)):
    """A person can remove any fact learned from their own chats. It leaves the memory at once."""
    f = store.get_fact(fact_id)
    if f is None:
        raise HTTPException(404, "No such fact")
    if f.get("owner_id") != user.id:
        raise HTTPException(403, "You can only remove facts learned from your own chats")
    store.facts().delete(ids=[fact_id])
    access_log.log(user.email, "remove_fact", fact_id=fact_id, statement=f["statement"][:160])
    return {"removed": fact_id}


# ------------------------------------------------------------------ waitlist (public)

import re as _re
from datetime import datetime, timezone

_EMAIL = _re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,24}$", _re.I)


class Waitlist(BaseModel):
    email: str = Field(max_length=254)
    company: str = Field(default="", max_length=120)


@app.post("/api/waitlist")
def join_waitlist(body: Waitlist):
    email = body.email.strip().lower()
    if not _EMAIL.match(email):
        raise HTTPException(422, "That doesn't look like an email address")
    path = config.STATE_DIR / "waitlist.jsonl"
    path.parent.mkdir(parents=True, exist_ok=True)
    seen = set()
    if path.exists():
        seen = {json.loads(l)["email"] for l in path.read_text(encoding="utf-8").splitlines() if l.strip()}
    if email not in seen:
        with path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps({"email": email, "company": body.company.strip(),
                                 "ts": datetime.now(timezone.utc).isoformat(timespec="seconds")}) + "\n")
    return {"ok": True, "already": email in seen}
