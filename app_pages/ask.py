import time

import streamlit as st

from mempact import agent, ui

person = ui.me()
history_key = f"chat-{person.email}"
st.session_state.setdefault(history_key, [])
messages = st.session_state[history_key]

SUGGESTIONS = {
    ":material/sell: New Pro price": "What is the new price of the Pro plan and when does it start?",
    ":material/speed: API limits": "A customer is getting 429 errors. What are our API limits?",
    ":material/person_search: Who knows security": "Who knows the most about enterprise security questions?",
    ":material/percent: Media discount": "Do media companies get a special discount?",
}

TOOL_LABEL = {
    "search_memory": ("Searching the memory", ":material/search:"),
    "who_knows": ("Finding who knows", ":material/person_search:"),
    "flag_memory": ("Flagging a fact", ":material/flag:"),
    "correct_memory": ("Proposing a correction", ":material/edit:"),
}

st.title("Ask")
st.caption(f"Answers come only from chats colleagues approved. You are asking as {person.name}.")


def render_tool(name: str, args: dict, result: dict | None, idx: str) -> None:
    """Body of one step in the tool timeline."""
    if name == "search_memory":
        st.caption("Query: “" + str(args.get("query", "")) + "”")
    elif args:
        st.caption(", ".join(f"{k}: {v}" for k, v in args.items()))
    if result is None:
        return
    if "error" in result:
        st.error(result["error"], icon=":material/error:")
        return
    if name == "search_memory":
        st.caption("Searched for: " + " · ".join(f"“{q}”" for q in result.get("searched_for", [])))
        if result.get("filters"):
            st.caption("Filters: " + ", ".join(f"{k} = {v}" for k, v in result["filters"].items())
                       + (" (dropped, too few results)" if result.get("filters_dropped") else ""))
        st.caption(f"{len(result.get('facts', []))} facts, {len(result.get('source_excerpts', []))} chat excerpts")
    elif name == "who_knows":
        for p in result.get("people", []):
            st.markdown(f"**{p['person']}** · {', '.join(p['projects']) or 'no project'} · latest {p['latest']}")
            for ex in p.get("examples", []):
                st.caption(f"• {ex}")
    else:
        st.caption(result.get("message", str(result)))


def render_sources(steps: list[dict], answer: str, idx: str) -> None:
    facts, excerpts = {}, {}
    for s in steps:
        r = s.get("result") or {}
        for f in r.get("facts", []):
            facts[f["fact_id"]] = f
        for e in r.get("source_excerpts", []):
            excerpts[e["chunk_id"]] = e
    cited = [fid for fid in ui.cited_ids(answer) if fid in facts]
    if not cited:
        return
    st.markdown("**Sources**")
    cols = st.columns(min(3, len(cited)))
    for n, fid in enumerate(cited):
        with cols[n % len(cols)]:
            ui.fact_card(facts[fid], key=f"{idx}-{fid}")
    if excerpts:
        with st.expander(f"Original chat excerpts ({len(excerpts)})", icon=":material/forum:"):
            for e in excerpts.values():
                title = f"“{e['chat_title']}”" if e.get("chat_title") else "a colleague's approved chat"
                st.caption(f"{e['from']} · {e['date']} · {title} · turns {e['turns']}")
                st.text(e["text"])


def render_steps(steps: list[dict], seconds: float, idx: str) -> None:
    if not steps:
        return
    with st.status(f"Used {len(steps)} tool{'s' if len(steps) != 1 else ''} in {seconds:.0f}s",
                   type="compact", state="complete"):
        for n, s in enumerate(steps):
            label, icon = TOOL_LABEL.get(s["name"], (s["name"], None))
            state = "error" if "error" in (s.get("result") or {}) else "complete"
            with st.status(label, type="step", state=state):
                render_tool(s["name"], s["args"], s.get("result"), f"{idx}-{n}")


# ------------------------------------------------------------------ history
for i, m in enumerate(messages):
    with st.chat_message(m["role"]):
        if m["role"] == "assistant":
            render_steps(m.get("steps", []), m.get("seconds", 0), f"h{i}")
        st.markdown(m["content"])
        if m["role"] == "assistant":
            render_sources(m.get("steps", []), m["content"], f"h{i}")

# ------------------------------------------------------------------ input
prompt = st.chat_input("Ask about Quillon, or tell me a fact is wrong", submit_mode="disable",
                       max_chars=1000)
if not messages:
    slot = st.empty()
    picked = slot.pills("Try asking", list(SUGGESTIONS), label_visibility="collapsed")
    if picked:
        prompt = SUGGESTIONS[picked]
    if prompt:
        slot.empty()

if prompt:
    ui.mcp_url()
    with st.chat_message("user"):
        st.markdown(prompt)
    history = [(m["role"], m["content"]) for m in messages]
    messages.append({"role": "user", "content": prompt})

    with st.chat_message("assistant"):
        steps, answer, started = [], "", time.time()
        outer = st.status(":shimmer[Thinking]", type="compact", expanded=True)
        try:
            with outer:
                current = None
                for step in ui.iterate(agent.run(prompt, person.email, person.name, history)):
                    if step.kind == "tool_call":
                        label, _ = TOOL_LABEL.get(step.name, (step.name, None))
                        current = {"name": step.name, "args": step.data, "result": None}
                        steps.append(current)
                        current["box"] = st.status(label, type="step")
                        with current["box"]:
                            render_tool(step.name, step.data, None, "live")
                    elif step.kind == "tool_result":
                        target = next((s for s in reversed(steps) if s["name"] == step.name and s["result"] is None), None)
                        if target:
                            target["result"] = step.data
                            with target["box"]:
                                render_tool(step.name, {}, step.data, "live")
                            target["box"].update(state="error" if "error" in step.data else "complete")
                    else:
                        answer = step.text
            seconds = time.time() - started
            outer.update(label=f"Used {len(steps)} tool{'s' if len(steps) != 1 else ''} in {seconds:.0f}s"
                         if steps else f"Answered in {seconds:.0f}s", state="complete", expanded=False)
        except Exception as e:
            seconds = time.time() - started
            outer.update(label="Something went wrong", state="error")
            answer = f"Sorry, I couldn't answer that. ({type(e).__name__}: {str(e)[:200]})"
        st.markdown(answer)
        clean_steps = [{k: v for k, v in s.items() if k != "box"} for s in steps]
        render_sources(clean_steps, answer, f"h{len(messages)}")
    messages.append({"role": "assistant", "content": answer, "steps": clean_steps, "seconds": seconds})

if messages:
    if st.button("Clear chat", icon=":material/delete_sweep:", type="tertiary"):
        st.session_state[history_key] = []
        st.rerun()
