"""Tick every work chat for all five people (skipping the personal ones) and build the memory.

Usage: python scripts/demo_setup.py [--reset]
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from mempact import config, consent, ingest, notion, store, wiki  # noqa: E402
from mempact.export_reader import ExportSource  # noqa: E402

PERSONAL = {
    "Birthday gift ideas for my sister", "Marathon training plan", "Visa appointment documents",
    "Apartment lease question", "Weekend trip to Lisbon",
}


def main() -> None:
    if "--reset" in sys.argv:
        store.reset()
        config.CONSENT_FILE.unlink(missing_ok=True)
        config.ACCESS_LOG.unlink(missing_ok=True)
        print("memory reset")
    src = ExportSource()
    for p in src.people.values():
        own = src.list_chats(p.id)
        consent.set_ticked(p.id, {c.id for c in own}, {c.id for c in own if c.title not in PERSONAL})
    if notion.configured():
        try:
            m = notion.sync(actor="demo_setup")
            print(f"wiki synced from Notion: {len(m['pages'])} pages")
        except notion.NotionError as e:
            print(f"Notion sync failed, using the last copy: {e}")
        wiki.load()
    else:
        print("Notion not set up, using the local wiki in data/company_wiki/")
    report = ingest.run(src, progress=lambda msg, f: print(f"[{f:4.0%}] {msg}"), actor="demo_setup")
    print(f"\nadded {len(report.chats_added)} chats, {report.chunks} chunks, facts {report.facts}")
    print(f"personal details removed: {report.personal_data_removed}")
    for line in report.injections_removed:
        print(f"injection blocked: {line}")
    for e in report.errors:
        print(f"ERROR {e}")


if __name__ == "__main__":
    main()
