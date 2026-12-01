"""Advanced retrieval: query translation, metadata filters, fusion, parent chunks.

1. Query translation (one cheap LLM call): rewrite the question into a few
   search queries using company vocabulary ("maintenance" -> "Postgres
   migration", "429 errors" -> "API rate limit"), and pull out structured
   filters (topic, person, project, date).
2. Search facts for every query, with the filters, and merge the lists with
   reciprocal rank fusion. If the filters leave too little, search again
   without them.
3. Attach the chat chunks each fact came from (parent-document retrieval),
   so the answer can quote the original conversation.
"""

from pydantic import BaseModel, Field

from mempact import store
from mempact.llm import fast_model

TRANSLATE = """You turn a colleague's question into searches over Quillon's shared company memory.

Quillon makes Quillon Flow, a workflow tool. Memory topics include pricing, discounts, API limits, webhooks, database maintenance, incidents, SSO, SCIM, security, churn, onboarding, brand voice, launches, customers.

Write 3 short search queries: the question itself, plus rewrites that use the words a colleague would have used when the fact was recorded (for example "downtime" -> "Postgres migration cutover", "429 errors" -> "API rate limit").

Only set a filter when the question clearly asks for it:
- person: a full name from Maria Lopez, Jonas Weber, Priya Nair, Tom Okafor, Elena Petrova, only if the question asks what that person said
- project: one of Pricing 2027, Platform reliability, Enterprise readiness, Q1 launch, only if named
- after: YYYY-MM-DD, only if the question limits the time ("since November")"""

PEOPLE = {"Maria Lopez", "Jonas Weber", "Priya Nair", "Tom Okafor", "Elena Petrova"}
PROJECTS = {"Pricing 2027", "Platform reliability", "Enterprise readiness", "Q1 launch"}


class Translation(BaseModel):
    queries: list[str] = Field(description="2 to 4 search queries")
    person: str | None = None
    project: str | None = None
    after: str | None = None


def translate(question: str) -> Translation:
    try:
        model = fast_model().with_structured_output(Translation, method="function_calling")
        t = model.invoke([("system", TRANSLATE), ("human", question)])
    except Exception:
        t = None  # retrieval still works with the raw question
    if t is None:
        t = Translation(queries=[question])
    if question not in t.queries:
        t.queries.insert(0, question)
    t.queries = t.queries[:4]
    t.person = t.person if t.person in PEOPLE else None
    t.project = t.project if t.project in PROJECTS else None
    return t


def _where(t: Translation) -> dict | None:
    parts = []
    if t.person:
        parts.append({"owner_name": t.person})
    if t.project:
        parts.append({"project": t.project})
    if not parts:
        return None
    return parts[0] if len(parts) == 1 else {"$and": parts}


def _fuse(result_lists: list[list[tuple[dict, float]]], k: int = 60) -> list[tuple[dict, float, float]]:
    """Reciprocal rank fusion. Returns (fact, fused score, best similarity)."""
    scores, best, facts = {}, {}, {}
    for results in result_lists:
        for rank, (fact, sim) in enumerate(results):
            fid = fact["id"]
            scores[fid] = scores.get(fid, 0) + 1 / (k + rank + 1)
            best[fid] = max(best.get(fid, 0), sim)
            facts[fid] = fact
    order = sorted(scores, key=scores.get, reverse=True)
    return [(facts[f], scores[f], best[f]) for f in order]


def search(question: str, k: int = 6, min_similarity: float = 0.3) -> dict:
    t = translate(question)
    where = _where(t)
    lists = [store.search_facts(q, k=k, where=where) for q in t.queries]
    fused = _fuse(lists)
    filters_dropped = False
    if where and len(fused) < 2:
        fused = _fuse([store.search_facts(q, k=k) for q in t.queries])
        filters_dropped = True
    if t.after:
        fused = [f for f in fused if f[0].get("date", "") >= t.after] or fused
    fused = [f for f in fused if f[2] >= min_similarity][:k]

    chunk_ids = []
    for fact, _, _ in fused:
        for cid in (fact.get("chunk_ids") or "").split(","):
            if cid and cid not in chunk_ids:
                chunk_ids.append(cid)
    return {
        "translation": t.model_dump(),
        "filters_dropped": filters_dropped,
        "facts": [{**f, "similarity": round(sim, 3), "score": round(s, 4)} for f, s, sim in fused],
        "chunks": store.get_chunks(chunk_ids[:6]),
    }
