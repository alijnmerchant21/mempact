"""The four memory tools. Each takes the acting user's email so every call is
permission-checked and logged. The MCP server exposes these to the agent."""

from mempact import access_log, checker, config, gates, retrieval, store
from mempact.export_reader import ExportSource

_source: ExportSource | None = None


def source() -> ExportSource:
    global _source
    if _source is None:
        _source = ExportSource()
    return _source


def whoami(email: str):
    try:
        return source().person_by_email(email)
    except KeyError:
        raise PermissionError(f"Unknown user {email!r}") from None


def _card(fact: dict, viewer_id: str) -> dict:
    """What a user may see about a fact. Chat titles are shown only to the chat's owner."""
    own = fact.get("owner_id") == viewer_id
    return {
        "fact_id": fact["id"],
        "statement": fact["statement"],
        "status": fact.get("status"),
        "flags": fact.get("flags", 0),
        "said_by": fact.get("said_by"),
        "from": fact.get("owner_name"),
        "date": fact.get("date"),
        "project": fact.get("project") or None,
        "chat_title": fact.get("chat_title") if own else None,
        "wiki_check": fact.get("check_label"),
        "wiki_quote": fact.get("wiki_quote") or None,
        "similarity": fact.get("similarity"),
    }


def search_memory(query: str, user: str) -> dict:
    me = whoami(user)
    query = query.strip()[: config.MAX_QUESTION_CHARS]
    if not query:
        raise ValueError("Empty query")
    r = retrieval.search(query)
    facts = [_card(f, me.id) for f in r["facts"]]
    excerpts = [
        {
            "chunk_id": c["id"],
            "from": c["owner_name"],
            "date": c["date"],
            "chat_title": c["chat_title"] if c["owner_id"] == me.id else None,
            "turns": f"{c['turn_start']}-{c['turn_end']}",
            "text": c["text"],
        }
        for c in r["chunks"]
    ]
    access_log.log(user, "search_memory", query=query, facts=[f["fact_id"] for f in facts])
    return {
        "searched_for": r["translation"]["queries"],
        "filters": {k: r["translation"][k] for k in ("person", "project", "after") if r["translation"][k]},
        "filters_dropped": r["filters_dropped"],
        "facts": facts,
        "source_excerpts": excerpts,
    }


def _flaggers(fact: dict) -> list[str]:
    return [u for u in (fact.get("flagged_by") or "").split(",") if u]


def flag_memory(fact_id: str, reason: str, user: str) -> dict:
    """Flag a fact as wrong. One flag per person: flagging twice changes nothing."""
    whoami(user)
    fact = store.get_fact(fact_id)
    if fact is None:
        raise ValueError(f"No fact with id {fact_id}")
    flagged_by = _flaggers(fact)
    if user in flagged_by:
        return {"fact_id": fact_id, "flags": len(flagged_by), "flagged_by_me": True,
                "message": "You already flagged this. An admin will review it."}
    flagged_by.append(user)
    updated = store.update_fact(
        fact_id,
        flags=len(flagged_by),
        flagged_by=",".join(flagged_by),
        flag_reason=reason.strip()[:500],
        needs_review=True,
    )
    access_log.log(user, "flag_memory", fact_id=fact_id, reason=reason[:200])
    return {"fact_id": fact_id, "flags": updated["flags"], "flagged_by_me": True,
            "message": "Flagged. An admin will review it."}


def unflag_memory(fact_id: str, user: str) -> dict:
    """Take back your own flag."""
    whoami(user)
    fact = store.get_fact(fact_id)
    if fact is None:
        raise ValueError(f"No fact with id {fact_id}")
    flagged_by = _flaggers(fact)
    if user not in flagged_by:
        return {"fact_id": fact_id, "flags": len(flagged_by), "flagged_by_me": False, "message": "Not flagged by you."}
    flagged_by.remove(user)
    # Facts the wiki couldn't confirm stay in the queue; a verified fact leaves it once nobody flags it.
    still_needs_review = bool(flagged_by) or fact.get("status") in ("unreviewed", "contradicts")
    updated = store.update_fact(
        fact_id,
        flags=len(flagged_by),
        flagged_by=",".join(flagged_by),
        flag_reason=(fact.get("flag_reason") if flagged_by else ""),
        needs_review=still_needs_review,
    )
    access_log.log(user, "unflag_memory", fact_id=fact_id)
    return {"fact_id": fact_id, "flags": updated["flags"], "flagged_by_me": False, "message": "Flag removed."}


def correct_memory(fact_id: str, corrected_statement: str, reason: str, user: str) -> dict:
    """Propose a corrected version. The correction is checked against the wiki
    like any new fact, so a 'correction' can't sneak a wrong fact in."""
    me = whoami(user)
    old = store.get_fact(fact_id)
    if old is None:
        raise ValueError(f"No fact with id {fact_id}")
    text = corrected_statement.strip()
    if not text or len(text) > 400:
        raise ValueError("The corrected statement must be 1 to 400 characters")
    if gates.has_injection(text):
        access_log.log(user, "injection_blocked", where="correct_memory", text=text[:200])
        raise ValueError("The correction looks like an instruction to an AI and was rejected")
    (verdict, passage), = checker.check_many([text])
    status = checker.STATUS[verdict.label]
    new_id, = store.add_facts([{
        "statement": gates.strip_personal_data(text, gates.GateReport()),
        "topic": old.get("topic", ""),
        "said_by": "employee",
        "evidence": reason[:300],
        "status": status,
        "check_label": verdict.label,
        "check_reason": verdict.reason,
        "wiki_quote": verdict.wiki_quote,
        "wiki_page": passage["page"] if passage else "",
        "chat_id": old.get("chat_id", ""),
        "chat_title": old.get("chat_title", ""),
        "owner_id": me.id,
        "owner_name": me.name,
        "project": old.get("project", ""),
        "date": store.now()[:10],
        "chunk_ids": old.get("chunk_ids", ""),
        "corrected_from": fact_id,
        "needs_review": status != "verified",
    }])
    if status == "verified":
        store.update_fact(fact_id, status="rejected", replaced_by=new_id, reviewed_by="wiki check")
        outcome = "The correction matches the wiki and replaced the old fact."
    elif status == "contradicts":
        outcome = "The correction contradicts the wiki, so it is held for an admin. The old fact stays as is."
    else:
        store.update_fact(fact_id, needs_review=True, flags=old.get("flags", 0) + 1)
        outcome = "The wiki doesn't cover this. The correction is saved as unreviewed and sent to an admin."
    access_log.log(user, "correct_memory", fact_id=fact_id, new_fact_id=new_id, status=status)
    return {"old_fact_id": fact_id, "new_fact_id": new_id, "status": status,
            "wiki_check": verdict.reason, "message": outcome}


def who_knows(topic: str, user: str) -> dict:
    """Rank colleagues by how many closely matching facts they shared about the topic."""
    whoami(user)
    queries = retrieval.translate(topic).queries
    best_hits = {}
    for q in queries:
        for fact, sim in store.search_facts(q, k=12):
            if sim > best_hits.get(fact["id"], (None, 0))[1]:
                best_hits[fact["id"]] = (fact, sim)
    if not best_hits:
        return {"topic": topic, "people": []}
    top = max(sim for _, sim in best_hits.values())
    cutoff = max(0.35, top - 0.12)
    # Facts whose extracted topic label names the topic count too, even when the wording differs
    words = {w.strip("?,.").lower() for w in topic.split() if len(w) > 3} - {"questions", "about", "knows", "most"}
    for fact in store.list_facts({"status": {"$in": store.USABLE}}):
        if words & set(fact.get("topic", "").lower().split()) and best_hits.get(fact["id"], (None, 0))[1] < cutoff:
            best_hits[fact["id"]] = (fact, cutoff)
    people = {}
    for fact, sim in sorted(best_hits.values(), key=lambda x: -x[1]):
        if sim < cutoff:
            continue
        name = fact.get("owner_name")
        p = people.setdefault(name, {"person": name, "score": 0.0, "facts": 0, "examples": [],
                                     "projects": set(), "latest": ""})
        p["score"] += sim
        p["facts"] += 1
        p["latest"] = max(p["latest"], fact.get("date", ""))
        if fact.get("project"):
            p["projects"].add(fact["project"])
        if len(p["examples"]) < 3:
            p["examples"].append(fact["statement"])
    ranked = sorted(people.values(), key=lambda p: p["score"], reverse=True)[:4]
    for p in ranked:
        p["score"] = round(p["score"], 2)
        p["projects"] = sorted(p["projects"])
    access_log.log(user, "who_knows", topic=topic, people=[p["person"] for p in ranked])
    return {"topic": topic, "searched_for": queries, "people": ranked}


# ---------------------------------------------------------------- admin only


def require_admin(user: str) -> None:
    if user not in config.ADMINS:
        raise PermissionError("Only admins can review facts")


def review_queue(user: str) -> list[dict]:
    require_admin(user)
    rows = [f for f in store.list_facts()
            if f.get("status") in ("unreviewed", "contradicts") or (f.get("needs_review") and f.get("status") != "rejected")]
    order = {"contradicts": 0, "unreviewed": 1, "verified": 2}
    return sorted(rows, key=lambda f: (-int(f.get("flags", 0)), order.get(f.get("status"), 3)))


def review(fact_id: str, decision: str, user: str, edited: str | None = None) -> dict:
    require_admin(user)
    if decision not in ("approve", "reject"):
        raise ValueError("decision must be approve or reject")
    status = "verified" if decision == "approve" else "rejected"
    f = store.update_fact(fact_id, statement=(edited or None), status=status, needs_review=False,
                          flags=0, reviewed_by=user, reviewed_at=store.now())
    if decision == "approve" and f.get("corrected_from"):
        store.update_fact(f["corrected_from"], status="rejected", replaced_by=fact_id, needs_review=False)
    access_log.log(user, f"review_{decision}", fact_id=fact_id, edited=bool(edited))
    return f
