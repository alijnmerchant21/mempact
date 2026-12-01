"""The memory: three Chroma collections.

- chunks: overlapping windows of approved chats (the parent documents)
- facts:  short statements extracted from those chunks, each linked back to
          its chunks, with a review status
- wiki:   sections of the company wiki, the source of truth facts are checked against

Fact statuses:
  verified     the wiki says the same, or an admin approved it
  unreviewed   the wiki doesn't cover it; usable, shown with a badge, waits for an admin
  contradicts  the wiki says something different; never used in answers
  rejected     an admin rejected it, or it was replaced by a correction
"""

import threading
import uuid
from datetime import datetime, timezone
from functools import lru_cache

import chromadb
from langchain_chroma import Chroma
from langchain_core.documents import Document

from mempact import config
from mempact.llm import embeddings

USABLE = ["verified", "unreviewed"]


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


_lock = threading.Lock()  # the API serves requests on several threads


@lru_cache
def _client() -> chromadb.ClientAPI:
    config.CHROMA_DIR.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=str(config.CHROMA_DIR))


@lru_cache
def _collection(name: str) -> Chroma:
    return Chroma(
        client=_client(),
        collection_name=name,
        embedding_function=embeddings(),
        collection_metadata={"hnsw:space": "cosine"},
    )


def collection(name: str) -> Chroma:
    with _lock:
        return _collection(name)


def chunks() -> Chroma:
    return collection("chunks")


def facts() -> Chroma:
    return collection("facts")


def wiki() -> Chroma:
    return collection("wiki")


def reset() -> None:
    for name in ("chunks", "facts", "wiki"):
        try:
            _client().delete_collection(name)
        except Exception:
            pass
    _collection.cache_clear()


# ---------------------------------------------------------------- chunks


def add_chunks(items) -> None:
    if items:
        chunks().add_texts(
            texts=[c.text for c in items],
            metadatas=[c.metadata for c in items],
            ids=[c.id for c in items],
        )


def get_chunks(ids: list[str]) -> list[dict]:
    if not ids:
        return []
    r = chunks().get(ids=ids)
    order = {i: n for n, i in enumerate(ids)}
    rows = [{"id": i, "text": t, **m} for i, t, m in zip(r["ids"], r["documents"], r["metadatas"])]
    return sorted(rows, key=lambda x: order.get(x["id"], 0))


def ingested_chat_ids() -> set[str]:
    r = chunks().get(include=["metadatas"])
    return {m["chat_id"] for m in r["metadatas"]}


def forget_chat(chat_id: str) -> int:
    """Remove every chunk and fact from a chat (used when someone unticks it)."""
    n = len(facts().get(where={"chat_id": chat_id})["ids"])
    chunks().delete(where={"chat_id": chat_id})
    if n:
        facts().delete(where={"chat_id": chat_id})
    return n


# ---------------------------------------------------------------- facts


def add_facts(rows: list[dict]) -> list[str]:
    """rows: dicts with 'statement' plus metadata. Returns the new ids."""
    if not rows:
        return []
    ids = [r.get("id") or "f-" + uuid.uuid4().hex[:10] for r in rows]
    metas = []
    for r, i in zip(rows, ids):
        m = {k: v for k, v in r.items() if k not in ("statement", "id") and v is not None}
        m.setdefault("flags", 0)
        m.setdefault("created_at", now())
        m["fact_id"] = i
        metas.append(m)
    facts().add_texts(texts=[r["statement"] for r in rows], metadatas=metas, ids=ids)
    return ids


def _row(i: str, text: str, meta: dict) -> dict:
    return {"id": i, "statement": text, **meta}


def get_fact(fact_id: str) -> dict | None:
    r = facts().get(ids=[fact_id])
    if not r["ids"]:
        return None
    return _row(r["ids"][0], r["documents"][0], r["metadatas"][0])


def list_facts(where: dict | None = None) -> list[dict]:
    r = facts().get(where=where) if where else facts().get()
    rows = [_row(i, t, m) for i, t, m in zip(r["ids"], r["documents"], r["metadatas"])]
    return sorted(rows, key=lambda x: x.get("created_at", ""), reverse=True)


def update_fact(fact_id: str, statement: str | None = None, **changes) -> dict:
    current = get_fact(fact_id)
    if current is None:
        raise KeyError(f"No fact with id {fact_id}")
    meta = {k: v for k, v in current.items() if k not in ("id", "statement")}
    meta.update({k: v for k, v in changes.items() if v is not None})
    text = statement or current["statement"]
    facts().update_document(fact_id, Document(page_content=text, metadata=meta))
    return _row(fact_id, text, meta)


def search_facts(query: str, k: int = 6, where: dict | None = None) -> list[tuple[dict, float]]:
    """Similarity search over usable facts. Returns (fact, similarity 0..1)."""
    status_filter = {"status": {"$in": USABLE}}
    flt = {"$and": [status_filter, where]} if where else status_filter
    hits = facts().similarity_search_with_score(query, k=k, filter=flt)
    return [(_row(d.id, d.page_content, d.metadata), 1 - score) for d, score in hits]


def search_chunks(query: str, k: int = 4, where: dict | None = None) -> list[tuple[dict, float]]:
    hits = chunks().similarity_search_with_score(query, k=k, filter=where)
    return [({"id": d.id, "text": d.page_content, **d.metadata}, 1 - s) for d, s in hits]


def stats() -> dict:
    rows = list_facts()
    by = {}
    for r in rows:
        by[r.get("status", "?")] = by.get(r.get("status", "?"), 0) + 1
    return {
        "chats": len(ingested_chat_ids()),
        "chunks": len(chunks().get(include=[])["ids"]),
        "facts": len(rows),
        "by_status": by,
        "wiki_sections": len(wiki().get(include=[])["ids"]),
    }
