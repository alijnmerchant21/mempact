"""Split a chat into overlapping windows of turns.

A turn is one employee message plus Claude's reply. Windows of
CHUNK_TURNS turns that overlap by CHUNK_OVERLAP keep a decision together with
the question that led to it, even when they sit in different turns.
"""

from dataclasses import dataclass

from mempact import config
from mempact.export_reader import ChatSummary, Message, Person


@dataclass
class Chunk:
    id: str
    text: str
    metadata: dict


def to_turns(messages: list[Message]) -> list[tuple[str, str]]:
    turns, human = [], None
    for m in messages:
        if m.sender == "human":
            if human is not None:
                turns.append((human, ""))
            human = m.text
        else:
            turns.append((human or "", m.text))
            human = None
    if human is not None:
        turns.append((human, ""))
    return turns


def chunk_chat(
    chat: ChatSummary,
    owner: Person,
    turns: list[tuple[str, str]],
    size: int = config.CHUNK_TURNS,
    overlap: int = config.CHUNK_OVERLAP,
) -> list[Chunk]:
    step = max(1, size - overlap)
    first = owner.name.split()[0]
    chunks = []
    starts = range(0, max(1, len(turns) - overlap), step) if len(turns) > size else [0]
    for start in starts:
        window = turns[start : start + size]
        lines = []
        for human, assistant in window:
            lines.append(f"{first} ({owner.name}): {human}")
            if assistant:
                lines.append(f"Claude: {assistant}")
        chunks.append(
            Chunk(
                id=f"{chat.id}:{start}",
                text="\n\n".join(lines),
                metadata={
                    "chat_id": chat.id,
                    "chat_title": chat.title,
                    "owner_id": owner.id,
                    "owner_name": owner.name,
                    "project": chat.project or "",
                    "date": chat.created_at[:10],
                    "turn_start": start + 1,
                    "turn_end": start + len(window),
                },
            )
        )
    return chunks
