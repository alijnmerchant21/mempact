"""Load the company wiki into the `wiki` collection, one section per entry.

The wiki comes from Notion when it is set up and synced (see notion.py), otherwise
from the local markdown copy in data/company_wiki/.
"""

import re

from mempact import config, notion, store


def source() -> dict:
    """Where the wiki currently comes from, with a link per page when it's Notion."""
    m = notion.manifest() if notion.configured() else None
    if m:
        return {"kind": "notion", "synced_at": m["synced_at"], "root_url": m["root_url"],
                "links": {p["title"]: p["url"] for p in m["pages"]}}
    return {"kind": "local", "synced_at": None, "root_url": None, "links": {}}


def sections(folder=None) -> list[tuple[str, str, dict]]:
    folder = folder or notion.folder() or config.WIKI_DIR
    links = source()["links"] if folder == notion.CACHE_DIR else {}
    out = []
    for path in sorted(folder.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        title = re.search(r"^# (.+)$", text, re.M)
        page = title.group(1).strip() if title else path.stem
        parts = re.split(r"^## ", text, flags=re.M)
        intro = parts[0]
        for n, part in enumerate(parts):
            if n == 0 and len(parts) > 1 and len(intro.strip().splitlines()) <= 3:
                continue  # page title + owner line only
            heading = page if n == 0 else part.splitlines()[0].strip()
            body = part if n == 0 else "## " + part
            if n > 0:
                body = f"# {page}\n\n{body}"
            meta = {"page": page, "section": heading, "file": path.name}
            if page in links:
                meta["url"] = links[page]
            out.append((f"{path.stem}#{n}", body.strip(), meta))
    return out


def load() -> int:
    """(Re)load the wiki. Returns the number of sections."""
    col = store.wiki()
    existing = col.get(include=[])["ids"]
    if existing:
        col.delete(ids=existing)
    items = sections()
    col.add_texts(texts=[t for _, t, _ in items], metadatas=[m for _, _, m in items], ids=[i for i, _, _ in items])
    return len(items)


def search(query: str, k: int = 3) -> list[dict]:
    hits = store.wiki().similarity_search_with_score(query, k=k)
    return [{"text": d.page_content, **d.metadata, "similarity": round(1 - s, 3)} for d, s in hits]
