"""Check each extracted fact against the company wiki, the source of truth."""

from typing import Literal

from pydantic import BaseModel, Field

from mempact import wiki
from mempact.llm import fast_model

SYSTEM = """You check a claimed company fact against excerpts from the company wiki, which is the source of truth.

Answer with one label:
- verified: the wiki states the same thing (wording may differ; every number and date must match).
- contradicts: the wiki states something incompatible on the same point, such as a different price, date, limit or rule.
- not_in_wiki: the wiki does not cover this point. Related but different topics count as not_in_wiki.

Each fact was said on a given date. If the wiki shows a schedule (for example a price until one date and a new price after), a fact describing the situation on its own date is verified, not a contradiction.
If part of the fact matches the wiki and the rest is not covered, answer not_in_wiki. A narrower case of a wiki rule is verified (the wiki says no exclamation marks, so no exclamation marks in emails is verified). A fact that reports an event (a customer asked for something, someone proposed an option) does not state a rule, so it can't contradict a rule. Missing information is never a contradiction: use contradicts only when the wiki states a different value or rule for the same point and the same time.

Quote the wiki sentence you relied on, word for word. Leave wiki_quote empty for not_in_wiki."""


class Verdict(BaseModel):
    reason: str = Field(description="Think first: compare the fact with the wiki point by point, in one or two sentences")
    wiki_quote: str = Field(default="", description="The wiki sentence relied on")
    label: Literal["verified", "contradicts", "not_in_wiki"]


STATUS = {"verified": "verified", "contradicts": "contradicts", "not_in_wiki": "unreviewed"}


def _prompt(statement: str, passages: list[dict], date: str = "") -> list:
    excerpt = "\n\n---\n\n".join(f"[{p['page']} / {p['section']}]\n{p['text']}" for p in passages)
    return [("system", SYSTEM), ("human", f"Claimed fact (said on {date or 'today'}): {statement}\n\nWiki excerpts:\n\n{excerpt}")]


def check_many(statements: list[str], date: str = "") -> list[tuple[Verdict, dict | None]]:
    """Returns (verdict, best wiki passage) per statement, running the LLM calls in parallel."""
    if not statements:
        return []
    passages = [wiki.search(s, k=3) for s in statements]
    model = fast_model().with_structured_output(Verdict, method="json_schema", strict=True)
    verdicts = model.batch([_prompt(s, p, date) for s, p in zip(statements, passages)], config={"max_concurrency": 8})
    out = []
    for v, p in zip(verdicts, passages):
        best = None
        if v.label != "not_in_wiki" and p:
            best = max(p, key=lambda x: _overlap(v.wiki_quote, x["text"]))
        out.append((v, best))
    return out


def _overlap(quote: str, text: str) -> int:
    words = set(quote.lower().split())
    return sum(1 for w in words if w in text.lower())
