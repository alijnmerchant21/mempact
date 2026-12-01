"""Read a Claude organization export.

Mirrors the two calls the real collector will make against the Compliance API:
`list_chats(owner)` returns titles only, and `get_messages(chat_id)` returns
the full chat. Mempact only ever calls `get_messages` for ticked chats.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from mempact import config


class ExportError(ValueError):
    """The export folder is missing files or has the wrong shape."""


@dataclass(frozen=True)
class Person:
    id: str
    name: str
    email: str


@dataclass(frozen=True)
class ChatSummary:
    id: str
    title: str
    owner_id: str
    project: str | None
    created_at: str
    message_count: int


@dataclass(frozen=True)
class Message:
    sender: str  # "human" or "assistant"
    text: str
    created_at: str


def _load(path: Path) -> list[dict]:
    if not path.exists():
        raise ExportError(f"Missing export file: {path.name}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise ExportError(f"{path.name} is not valid JSON: {e}") from e
    if not isinstance(data, list):
        raise ExportError(f"{path.name} should contain a list")
    return data


class ExportSource:
    def __init__(self, folder: Path = config.EXPORT_DIR):
        users = _load(folder / "users.json")
        convs = _load(folder / "conversations.json")
        try:
            self.people = {
                u["uuid"]: Person(u["uuid"], u["full_name"], u["email_address"]) for u in users
            }
            self._chats = {c["uuid"]: c for c in convs}
            for c in convs:
                c["name"], c["account"]["uuid"], c["chat_messages"]  # shape check
        except (KeyError, TypeError) as e:
            raise ExportError(f"Export has an unexpected shape (missing {e})") from e

    def person_by_email(self, email: str) -> Person:
        for p in self.people.values():
            if p.email == email:
                return p
        raise KeyError(email)

    def list_chats(self, owner_id: str) -> list[ChatSummary]:
        """Titles only, never message text."""
        out = []
        for c in self._chats.values():
            if c["account"]["uuid"] != owner_id:
                continue
            out.append(
                ChatSummary(
                    id=c["uuid"],
                    title=c["name"],
                    owner_id=owner_id,
                    project=(c.get("project") or {}).get("name"),
                    created_at=c["created_at"],
                    message_count=len(c["chat_messages"]),
                )
            )
        return sorted(out, key=lambda s: s.created_at, reverse=True)

    def summary(self, chat_id: str) -> ChatSummary:
        c = self._chats[chat_id]
        return next(s for s in self.list_chats(c["account"]["uuid"]) if s.id == chat_id)

    def get_messages(self, chat_id: str) -> list[Message]:
        c = self._chats.get(chat_id)
        if c is None:
            raise KeyError(f"Unknown chat {chat_id}")
        return [Message(m["sender"], m["text"], m["created_at"]) for m in c["chat_messages"]]
