import streamlit as st

from mempact import config, ui

st.set_page_config(page_title="Mempact", page_icon=":material/neurology:", layout="wide")

people = sorted(ui.source().people.values(), key=lambda p: p.name)
emails = [p.email for p in people]
st.session_state.setdefault("user", emails[0])

with st.sidebar:
    st.markdown("### :material/neurology: Mempact")
    st.caption("Quillon's shared memory, built from approved AI chats.")
    st.selectbox(
        "Acting as",
        emails,
        key="user",
        format_func=lambda e: next(p.name for p in people if p.email == e)
        + ("  (admin)" if e in config.ADMINS else ""),
        help="Demo login. Each person sees only their own chat titles, and only admins can review facts.",
    )
    if not config.OPENROUTER_API_KEY:
        st.error("Add OPENROUTER_API_KEY to .env to use Mempact.", icon=":material/key:")

pages = [
    st.Page("app_pages/ask.py", title="Ask", icon=":material/chat:", default=True),
    st.Page("app_pages/share.py", title="Share chats", icon=":material/task_alt:"),
    st.Page("app_pages/memory.py", title="Memory", icon=":material/database:"),
]
if ui.is_admin():
    pages.append(st.Page("app_pages/review.py", title="Review", icon=":material/fact_check:"))
pages.append(st.Page("app_pages/log.py", title="Access log", icon=":material/history:"))

page = st.navigation(pages)
if not config.OPENROUTER_API_KEY:
    st.title("Almost there")
    st.error("Mempact needs an OpenRouter API key for its models and embeddings.",
             title="OPENROUTER_API_KEY is not set", icon=":material/key:")
    st.markdown("Copy `.env.example` to `.env`, put your key after `OPENROUTER_API_KEY=`, then restart the app.")
    st.stop()
page.run()
