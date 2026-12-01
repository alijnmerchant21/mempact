"""Append-only log of who read or changed what in the memory."""

import json
from datetime import datetime, timezone

from mempact import config


def log(user: str, action: str, **detail) -> None:
    config.ACCESS_LOG.parent.mkdir(parents=True, exist_ok=True)
    entry = {
        "ts": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "user": user,
        "action": action,
        **detail,
    }
    with config.ACCESS_LOG.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def read(limit: int = 500) -> list[dict]:
    if not config.ACCESS_LOG.exists():
        return []
    lines = config.ACCESS_LOG.read_text(encoding="utf-8").splitlines()
    return [json.loads(l) for l in lines[-limit:]][::-1]
