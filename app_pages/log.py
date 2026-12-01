import pandas as pd
import streamlit as st

from mempact import access_log, ui

st.title("Access log")
user = st.session_state["user"]
rows = access_log.read()
if not ui.is_admin():
    rows = [r for r in rows if r["user"] == user]
    st.caption("Your own activity. Admins see everyone's.")
else:
    st.caption("Every read and change in the memory, newest first.")

if not rows:
    st.info("No activity yet.", icon=":material/info:")
else:
    df = pd.DataFrame([{"time": r["ts"], "user": r["user"], "action": r["action"],
                        "detail": {k: v for k, v in r.items() if k not in ("ts", "user", "action")}} for r in rows])
    df["detail"] = df["detail"].astype(str)
    st.dataframe(df, hide_index=True, alt="Access log", column_config={"detail": st.column_config.TextColumn(width="large")})
