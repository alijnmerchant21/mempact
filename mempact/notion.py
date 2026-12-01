"""Read the company wiki from Notion, the source of truth.

Every child page under one Notion page (NOTION_WIKI_PAGE_ID) is one wiki page.
A sync turns each page into markdown in data/state/notion_wiki/, with a manifest of
titles, links and edit times. `wiki.py` reads that folder when it exists and falls
back to the local copy in data/company_wiki/ otherwise, so the app runs without Notion.
"""

import json
import re
from datetime import datetime, timezone
from pathlib import Path

import httpx

from mempact import access_log, config

API = "https://api.notion.com/v1"
VERSION = "2022-06-28"
CACHE_DIR = config.STATE_DIR / "notion_wiki"
MANIFEST = CACHE_DIR / "manifest.json"


class NotionError(RuntimeError):
    pass


def configured() -> bool:
    return bool(config.NOTION_TOKEN and config.NOTION_WIKI_PAGE_ID)


def manifest() -> dict | None:
    try:
        return json.loads(MANIFEST.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return None


def page_url(page_id: str) -> str:
    return f"https://www.notion.so/{page_id.replace('-', '')}"


def _page_id(value: str) -> str:
    """Accept a bare id or a full Notion URL."""
    m = re.findall(r"[0-9a-f]{32}|[0-9a-f-]{36}", value.lower())
    if not m:
        raise NotionError("NOTION_WIKI_PAGE_ID doesn't look like a Notion page id or link.")
    return m[-1].replace("-", "")


# ---------------------------------------------------------------- blocks -> markdown


def _text(rich: list[dict]) -> str:
    return "".join(r.get("plain_text", "") for r in rich or [])


def blocks_to_markdown(blocks: list[dict]) -> str:
    """Convert Notion blocks (with `children` already attached) to the markdown wiki.py expects."""
    lines: list[str] = []
    number = 0
    for b in blocks:
        t = b.get("type")
        body = b.get(t, {}) or {}
        number = number + 1 if t == "numbered_list_item" else 0
        if t in ("heading_1", "heading_2"):
            lines += ["", f"## {_text(body.get('rich_text'))}", ""]
        elif t == "heading_3":
            lines += ["", f"### {_text(body.get('rich_text'))}", ""]
        elif t == "bulleted_list_item":
            lines.append(f"- {_text(body.get('rich_text'))}")
        elif t == "numbered_list_item":
            lines.append(f"{number}. {_text(body.get('rich_text'))}")
        elif t == "to_do":
            lines.append(f"- [{'x' if body.get('checked') else ' '}] {_text(body.get('rich_text'))}")
        elif t in ("paragraph", "quote", "callout", "toggle"):
            text = _text(body.get("rich_text"))
            if text:
                lines += ["", text, ""]
        elif t == "code":
            lines += ["", "```", _text(body.get("rich_text")), "```", ""]
        elif t == "table":
            rows = [[_text(cell) for cell in r.get("table_row", {}).get("cells", [])]
                    for r in b.get("children", []) if r.get("type") == "table_row"]
            if rows:
                lines.append("")
                lines.append("| " + " | ".join(rows[0]) + " |")
                lines.append("| " + " | ".join("---" for _ in rows[0]) + " |")
                lines += ["| " + " | ".join(r) + " |" for r in rows[1:]]
                lines.append("")
        if t != "table" and b.get("children"):
            nested = blocks_to_markdown(b["children"])
            lines += ["  " + ln if ln else ln for ln in nested.splitlines()]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip() + "\n"


# ---------------------------------------------------------------- API


def _client() -> httpx.Client:
    return httpx.Client(
        base_url=API, timeout=20,
        headers={"Authorization": f"Bearer {config.NOTION_TOKEN}", "Notion-Version": VERSION},
    )


def _children(client: httpx.Client, block_id: str, depth: int = 0) -> list[dict]:
    out, cursor = [], None
    while True:
        params = {"page_size": 100, **({"start_cursor": cursor} if cursor else {})}
        r = client.get(f"/blocks/{block_id}/children", params=params)
        if r.status_code == 401:
            raise NotionError("Notion rejected the token. Check NOTION_TOKEN in .env.")
        if r.status_code == 404:
            raise NotionError("Notion can't see the wiki page. In Notion, open the page, click ··· > Connections, and add your Mempact integration.")
        if r.status_code >= 400:
            raise NotionError(f"Notion returned {r.status_code}: {r.text[:200]}")
        data = r.json()
        out += data.get("results", [])
        if not data.get("has_more"):
            break
        cursor = data.get("next_cursor")
    if depth < 3:
        for b in out:
            if b.get("has_children") and b.get("type") != "child_page":
                b["children"] = _children(client, b["id"], depth + 1)
    return out


def _slug(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-") or "page"


def sync(actor: str = "system") -> dict:
    """Pull every page under the wiki root into the local cache. Returns the new manifest."""
    if not configured():
        raise NotionError("Notion isn't set up. Add NOTION_TOKEN and NOTION_WIKI_PAGE_ID to .env.")
    root = _page_id(config.NOTION_WIKI_PAGE_ID)
    pages = []
    with _client() as client:
        for b in _children(client, root):
            if b.get("type") != "child_page" or b.get("archived") or b.get("in_trash"):
                continue
            title = b["child_page"]["title"].strip() or "Untitled"
            md = blocks_to_markdown(_children(client, b["id"]))
            pages.append({"title": title, "id": b["id"], "url": page_url(b["id"]),
                          "last_edited": b.get("last_edited_time"), "file": f"{_slug(title)}.md",
                          "markdown": f"# {title}\n\n{md}"})
    if not pages:
        raise NotionError("The wiki page has no subpages. Each wiki page should be a subpage of it.")

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    for old in CACHE_DIR.glob("*.md"):
        old.unlink()
    result = {"synced_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "root_url": page_url(root), "pages": []}
    for p in pages:
        md = p.pop("markdown")
        (CACHE_DIR / p["file"]).write_text(md, encoding="utf-8")
        result["pages"].append(p)
    MANIFEST.write_text(json.dumps(result, indent=2), encoding="utf-8")
    access_log.log(actor, "notion_sync", pages=len(pages))
    return result


def folder() -> Path | None:
    """The synced Notion folder, if Notion is set up and has been synced."""
    return CACHE_DIR if configured() and manifest() else None
