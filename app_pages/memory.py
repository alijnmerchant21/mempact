import pandas as pd
import streamlit as st

from mempact import store, ui

st.title("Memory")
st.caption("Every fact Mempact has learned, with where it came from and what the wiki check said.")

s = store.stats()
by = s["by_status"]
with st.container(horizontal=True):
    st.metric("Approved chats", s["chats"], border=True)
    st.metric("Chunks", s["chunks"], border=True)
    st.metric("Verified facts", by.get("verified", 0), border=True)
    st.metric("Unreviewed facts", by.get("unreviewed", 0), border=True)
    st.metric("Blocked by wiki", by.get("contradicts", 0), border=True)

pick = st.pills("Status", ["verified", "unreviewed", "contradicts", "rejected"],
                selection_mode="multi", default=["verified", "unreviewed", "contradicts"],
                format_func=lambda x: ui.STATUS_BADGE[x][0])
facts = [f for f in store.list_facts() if f.get("status") in (pick or [])]
me = ui.me()
df = pd.DataFrame([{
    "status": ui.STATUS_BADGE.get(f.get("status"), (f.get("status"),))[0],
    "fact": f["statement"],
    "from": f.get("owner_name"),
    "said by": f.get("said_by"),
    "date": f.get("date"),
    "topic": f.get("topic"),
    "flags": int(f.get("flags") or 0),
    "chat": f.get("chat_title") if f.get("owner_id") == me.id else "(not your chat)",
    "wiki check": f.get("check_reason"),
    "id": f["id"],
} for f in facts])
if df.empty:
    st.info("Nothing here yet. Share some chats first.", icon=":material/info:")
else:
    st.dataframe(df, hide_index=True, alt="Facts in the memory",
                 column_config={"fact": st.column_config.TextColumn(width="large"),
                                "wiki check": st.column_config.TextColumn(width="medium")})
