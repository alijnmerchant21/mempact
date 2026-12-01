"""The tick page's state: which chats each person has approved for sharing."""

import json
from datetime import datetime, timezone

from mempact import config


def _read() -> dict:
    if config.CONSENT_FILE.exists():
        return json.loads(config.CONSENT_FILE.read_text(encoding="utf-8"))
    return {}


def _write(data: dict) -> None:
    config.CONSENT_FILE.parent.mkdir(parents=True, exist_ok=True)
    config.CONSENT_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def ticked(owner_id: str) -> set[str]:
    return {cid for cid, v in _read().items() if v["owner_id"] == owner_id}


def all_ticked() -> dict[str, dict]:
    return _read()


def set_ticked(owner_id: str, owned_chat_ids: set[str], chosen: set[str]) -> tuple[set[str], set[str]]:
    """Save one person's choices. Returns (newly ticked, newly unticked).

    Only chats the person owns can be changed, so nobody can approve
    someone else's chat.
    """
    if not chosen <= owned_chat_ids:
        raise PermissionError("You can only approve your own chats")
    data = _read()
    before = {cid for cid, v in data.items() if v["owner_id"] == owner_id}
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for cid in chosen - before:
        data[cid] = {"owner_id": owner_id, "ticked_at": now}
    for cid in before - chosen:
        del data[cid]
    _write(data)
    return chosen - before, before - chosen
