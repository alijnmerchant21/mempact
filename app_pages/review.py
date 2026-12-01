import streamlit as st

from mempact import tools, ui

user = st.session_state["user"]
st.title("Review")
st.caption("Facts the wiki couldn't confirm, facts that contradict it, and facts colleagues flagged. "
           "Approve to make a fact verified, edit it first if needed, or reject it.")

if not ui.is_admin():
    st.error("Only admins can review facts.", icon=":material/lock:")
    st.stop()

queue = tools.review_queue(user)
st.metric("Waiting for review", len(queue))
if not queue:
    st.success("Nothing to review.", icon=":material/done_all:")

for f in queue[:40]:
    with st.container(border=True):
        ui.status_badge(f.get("status", ""), int(f.get("flags") or 0))
        text = st.text_area("Fact", f["statement"], key=f"txt-{f['id']}", height=68)
        st.caption(f"From {f.get('owner_name')} · {f.get('date')} · {f.get('project') or 'no project'} · "
                   f"chat “{f.get('chat_title')}” · said by {f.get('said_by')} · `{f['id']}`")
        if f.get("check_reason"):
            st.caption(f":material/menu_book: Wiki check: {f['check_reason']}"
                       + (f" Wiki says: “{f['wiki_quote']}”" if f.get("wiki_quote") else ""))
        if f.get("evidence"):
            st.caption(f":material/format_quote: Evidence: “{f['evidence']}”")
        if f.get("flag_reason"):
            st.caption(f":material/flag: Flag: {f['flag_reason']}")
        if f.get("corrected_from"):
            st.caption(f":material/edit: Correction of `{f['corrected_from']}`")
        with st.container(horizontal=True):
            if st.button("Approve", key=f"ok-{f['id']}", type="primary", icon=":material/check:"):
                tools.review(f["id"], "approve", user, edited=text if text != f["statement"] else None)
                st.rerun()
            if st.button("Reject", key=f"no-{f['id']}", icon=":material/close:"):
                tools.review(f["id"], "reject", user)
                st.rerun()
