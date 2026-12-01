"""Shared Streamlit helpers: the acting user, fact cards, async bridging."""

import re

import streamlit as st

from mempact import config, mcp_server, tools
from mempact.aio import iterate  # noqa: F401  (used by pages)
from mempact.export_reader import ExportSource

# The five personal chats in the sample export. Used only by the demo button
# that approves every work chat in one click.
DEMO_PERSONAL = {
    "Birthday gift ideas for my sister",
    "Marathon training plan",
    "Visa appointment documents",
    "Apartment lease question",
    "Weekend trip to Lisbon",
}

STATUS_BADGE = {
    "verified": ("Verified", "green", ":material/verified:"),
    "unreviewed": ("Unreviewed", "orange", ":material/pending:"),
    "contradicts": ("Contradicts wiki", "red", ":material/block:"),
    "rejected": ("Rejected", "gray", ":material/close:"),
}


@st.cache_resource
def source() -> ExportSource:
    return ExportSource()


@st.cache_resource
def mcp_url() -> str:
    return mcp_server.start_background()


def me():
    return source().person_by_email(st.session_state["user"])


def is_admin() -> bool:
    return st.session_state["user"] in config.ADMINS


def status_badge(status: str, flags: int = 0) -> None:
    label, color, icon = STATUS_BADGE.get(status, (status, "gray", None))
    with st.container(horizontal=True, gap="small"):
        st.badge(label, color=color, icon=icon)
        if flags:
            st.badge(f"Flagged {flags}x", color="red", icon=":material/flag:")


def fact_card(f: dict, key: str, allow_flag: bool = True) -> None:
    """One source card. `f` is a fact as returned by the search_memory tool."""
    with st.container(border=True):
        status_badge(f.get("status", ""), int(f.get("flags") or 0))
        st.markdown(f"**{f['statement']}**")
        bits = [f"From {f.get('from')}", f.get("date") or ""]
        if f.get("project"):
            bits.append(f["project"])
        if f.get("chat_title"):
            bits.append(f"your chat “{f['chat_title']}”")
        bits.append("said by the employee" if f.get("said_by") == "employee" else "said by Claude")
        st.caption(" · ".join(b for b in bits if b) + f" · `{f['fact_id']}`")
        if f.get("wiki_quote"):
            st.caption(f":material/menu_book: Wiki: “{f['wiki_quote']}”")
        if allow_flag:
            with st.popover("Flag as wrong", icon=":material/flag:"):
                reason = st.text_input("What's wrong?", key=f"why-{key}")
                if st.button("Send flag", key=f"flag-{key}", type="primary"):
                    tools.flag_memory(f["fact_id"], reason or "flagged from source card", st.session_state["user"])
                    st.toast("Flagged. An admin will review it.", icon=":material/flag:")


def cited_ids(text: str) -> list[str]:
    return list(dict.fromkeys(re.findall(r"f-[0-9a-f]{10}", text or "")))
