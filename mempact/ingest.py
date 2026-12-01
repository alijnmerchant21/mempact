"""The ingest pipeline: approved chats in, checked facts out.

For each ticked chat that isn't in the memory yet:
  fetch messages -> injection guard -> personal-data gate -> chunk
  -> extract facts (both sides) -> check each fact against the wiki -> store
Chats that were unticked are removed from the memory.
"""

from dataclasses import dataclass, field
from typing import Callable

from mempact import access_log, checker, chunker, consent, extractor, gates, store, wiki
from mempact.export_reader import ExportSource

Progress = Callable[[str, float], None]


@dataclass
class IngestReport:
    chats_added: list[str] = field(default_factory=list)
    chats_removed: list[str] = field(default_factory=list)
    chunks: int = 0
    facts: dict = field(default_factory=dict)  # status -> count
    personal_data_removed: int = 0
    injections_removed: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


def _best_chunks(evidence: str, chunk_list) -> list[str]:
    words = {w.strip(".,:;!?\"'()").lower() for w in evidence.split() if len(w) > 2}
    scored = []
    for c in chunk_list:
        text = c.text.lower()
        scored.append((sum(1 for w in words if w in text), c.id))
    if not scored:
        return []
    top = max(s for s, _ in scored)
    return [cid for s, cid in scored if s == top and s > 0] or [chunk_list[0].id]


def ensure_wiki() -> None:
    if not store.wiki().get(include=[], limit=1)["ids"]:
        wiki.load()


def run(source: ExportSource | None = None, progress: Progress | None = None, actor: str = "system") -> IngestReport:
    source = source or ExportSource()
    progress = progress or (lambda msg, frac: None)
    report = IngestReport()

    progress("Loading the company wiki", 0.02)
    ensure_wiki()

    approved = consent.all_ticked()
    in_memory = store.ingested_chat_ids()

    for chat_id in in_memory - set(approved):
        title = source.summary(chat_id).title if chat_id in source._chats else chat_id
        store.forget_chat(chat_id)
        report.chats_removed.append(title)
        access_log.log(actor, "forget_chat", chat=title, reason="unticked by owner")

    todo = [cid for cid in approved if cid not in in_memory and cid in source._chats]
    for n, chat_id in enumerate(todo):
        summary = source.summary(chat_id)
        owner = source.people[summary.owner_id]
        base = 0.05 + 0.9 * n / max(1, len(todo))
        step = 0.9 / max(1, len(todo))
        try:
            progress(f"Reading “{summary.title}”", base)
            messages = source.get_messages(chat_id)
            gate = gates.GateReport()
            turns = [
                (gates.clean(h, gate), gates.clean(a, gate)) for h, a in chunker.to_turns(messages)
            ]
            report.personal_data_removed += len(gate.personal_data_removed)
            report.injections_removed += gate.injections_removed
            for line in gate.injections_removed:
                access_log.log(actor, "injection_blocked", chat=summary.title, text=line)

            chunk_list = chunker.chunk_chat(summary, owner, turns)
            store.add_chunks(chunk_list)
            report.chunks += len(chunk_list)

            progress(f"Extracting facts from “{summary.title}”", base + step * 0.35)
            transcript = "\n\n".join(
                f"{owner.name.split()[0]}: {h}\n\nClaude: {a}" for h, a in turns
            )
            found = extractor.extract(summary.title, owner.name, summary.created_at[:10], transcript)
            found = [f for f in found if not gates.has_injection(f.statement)]

            progress(f"Checking {len(found)} facts against the wiki", base + step * 0.7)
            verdicts = checker.check_many([f.statement for f in found], summary.created_at[:10])
            rows = []
            for f, (v, passage) in zip(found, verdicts):
                status = checker.STATUS[v.label]
                rows.append(
                    {
                        "statement": gates.strip_personal_data(f.statement, gate),
                        "topic": f.topic.lower(),
                        "said_by": f.said_by,
                        "evidence": f.evidence,
                        "status": status,
                        "check_label": v.label,
                        "check_reason": v.reason,
                        "wiki_quote": v.wiki_quote,
                        "wiki_page": passage["page"] if passage else "",
                        "chat_id": summary.id,
                        "chat_title": summary.title,
                        "owner_id": owner.id,
                        "owner_name": owner.name,
                        "project": summary.project or "",
                        "date": summary.created_at[:10],
                        "chunk_ids": ",".join(_best_chunks(f.evidence, chunk_list)),
                    }
                )
                report.facts[status] = report.facts.get(status, 0) + 1
            store.add_facts(rows)
            report.chats_added.append(summary.title)
            access_log.log(actor, "ingest_chat", chat=summary.title, owner=owner.name, facts=len(rows),
                           personal_data_removed=len(gate.personal_data_removed),
                           statuses={s: sum(1 for r in rows if r["status"] == s) for s in {r["status"] for r in rows}})
        except Exception as e:  # one bad chat must not stop the rest
            store.forget_chat(chat_id)
            report.errors.append(f"{summary.title}: {e}")
            access_log.log(actor, "ingest_error", chat=summary.title, error=str(e)[:300])

    progress("Done", 1.0)
    return report
