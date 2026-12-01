import pandas as pd
import streamlit as st

from mempact import consent, ingest, store, ui

person = ui.me()
st.title("Share chats")
st.caption(
    "Tick the chats your colleagues may learn from. Mempact sees only these titles until you tick a chat. "
    "Unticking a chat removes everything learned from it."
)

chats = ui.source().list_chats(person.id)
ticked = consent.ticked(person.id)
table = pd.DataFrame(
    [{"share": c.id in ticked, "title": c.title, "project": c.project or "", "date": c.created_at[:10],
      "messages": c.message_count, "id": c.id} for c in chats]
)
edited = st.data_editor(
    table,
    hide_index=True,
    disabled=["title", "project", "date", "messages"],
    column_order=["share", "title", "project", "date", "messages"],
    column_config={
        "share": st.column_config.CheckboxColumn("Share", width="small"),
        "title": st.column_config.TextColumn("Chat", width="large"),
        "project": "Claude project",
        "date": "Started",
        "messages": st.column_config.NumberColumn("Messages", width="small"),
    },
    key=f"ticks-{person.id}",
)
chosen = set(edited.loc[edited["share"], "id"])

with st.container(horizontal=True):
    save = st.button("Save and update memory", type="primary", icon=":material/sync:")
    demo = st.button("Demo: share every work chat for all five people", icon=":material/bolt:",
                     help="Ticks every chat except the five personal ones, for everyone.")


def run_ingest():
    with st.status("Updating the memory", expanded=True) as status:
        bar = st.progress(0.0)
        line = st.empty()

        def progress(msg, frac):
            bar.progress(min(1.0, frac))
            line.caption(msg)

        report = ingest.run(ui.source(), progress=progress, actor=st.session_state["user"])
        status.update(label="Memory updated", state="error" if report.errors else "complete", expanded=False)
    cols = st.columns(4)
    cols[0].metric("Chats added", len(report.chats_added))
    cols[1].metric("Chats removed", len(report.chats_removed))
    cols[2].metric("Facts saved", sum(report.facts.values()))
    cols[3].metric("Personal details removed", report.personal_data_removed)
    if report.facts:
        st.caption("Wiki check: " + ", ".join(f"{n} {s}" for s, n in sorted(report.facts.items())))
    for line_ in report.injections_removed:
        st.warning(f"“{line_}”", title="Blocked text that tried to instruct an AI", icon=":material/shield:")
    for err in report.errors:
        st.error(err, icon=":material/error:")


if save:
    added, removed = consent.set_ticked(person.id, {c.id for c in chats}, chosen)
    run_ingest()
elif demo:
    for p in ui.source().people.values():
        own = ui.source().list_chats(p.id)
        consent.set_ticked(p.id, {c.id for c in own}, {c.id for c in own if c.title not in ui.DEMO_PERSONAL})
    run_ingest()

st.divider()
s = store.stats()
st.caption(f"Whole memory: {s['chats']} chats, {s['chunks']} chunks, {s['facts']} facts.")
