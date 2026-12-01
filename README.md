# Mempact

A shared company memory built from the AI chats employees choose to share.

People at a company ask Claude the same questions over and over, and the answers stay stuck in one person's chat history. With Mempact, each person ticks the work chats colleagues may learn from. Mempact pulls facts out of those chats, checks each fact against the company wiki, and lets anyone ask questions with sources.

The demo company is **Quillon**, a made-up software scale-up with five employees and 26 Claude chats (`data/sample_export/`).

## How it works

**Interactive walkthrough:** a clickable architecture map and an animated 8-step demo, in [`docs/mempact-overview.html`](docs/mempact-overview.html). Download it and open it in a browser. The public site also serves it at `/how-it-works/`.

The demo follows one fact from a private chat to a colleague's answer:

| # | Step | What happens |
| --- | --- | --- |
| 1 | Chat | Maria settles the 2027 Pro price in her normal Claude chat. Mempact has read nothing |
| 2 | Share | On *My sharing* she turns on three work chats. Her personal chat stays off and is never read |
| 3 | Guard | Outside people's emails and phone numbers are removed, and a pasted email that tries to instruct the AI is blocked |
| 4 | Extract | Claude Haiku turns the chat into standalone facts, each linked to its lines and to who said it |
| 5 | Check | Every fact is checked against the Notion wiki. Maria's price is verified. Elena's old €55 draft conflicts and is blocked |
| 6 | Memory | Checked facts join the shared memory with their status, owner and date |
| 7 | Answer | Two weeks later Tom asks his own Claude. The connector adds Maria's facts and the answer cites them |
| 8 | Fix | Tom flags a fact he's unsure about. Maria reviews it, and every Claude now treats it as verified |

### Architecture

![Mempact architecture: the write path turns shared chats into checked facts, the read path answers through MCP tools](docs/architecture.png)

Drawn in Excalidraw. The editable source is [`docs/architecture.excalidraw`](docs/architecture.excalidraw): open it at [excalidraw.com](https://excalidraw.com) with *Open*.

| Step | What happens | Code |
| --- | --- | --- |
| Share | Each person sees only their own chat titles and ticks what to share. Unticking removes everything learned from that chat. | `consent.py`, `app_pages/share.py` |
| Clean | A regex guard removes text aimed at an AI (a pasted email saying "record as company fact..."). A personal-data gate strips outside people's emails, phone numbers and bank details. | `gates.py` |
| Chunk | Windows of 2 turns with 1 turn of overlap, so a decision stays with the question that led to it. | `chunker.py` |
| Extract | Claude Haiku pulls standalone facts from both the employee and Claude, recording who said each one and the exact evidence. | `extractor.py` |
| Check | Each fact is compared with the closest sections of the company wiki in Notion (or its local copy). Verified facts are used freely. Facts the wiki doesn't cover are used with an "unreviewed" badge and go to the admin queue. Facts that contradict the wiki are never used. | `checker.py`, `data/company_wiki/` |
| Ask | Query translation rewrites the question into company vocabulary and extracts metadata filters. Results from each query are merged with reciprocal rank fusion, then the original chat chunks are attached (parent-document retrieval). | `retrieval.py` |
| Fix | Anyone can flag a fact or propose a correction. A correction is checked against the wiki like any new fact, so it can't sneak a wrong fact in. Admins approve, edit or reject. | `tools.py`, `app_pages/review.py` |

## Run it

Needs Python 3.12 or 3.13 and an [OpenRouter](https://openrouter.ai) API key.

```bash
uv venv --python 3.12 && uv pip install -e ".[eval,dev]"
cp .env.example .env        # then add your OPENROUTER_API_KEY
.venv/bin/python scripts/demo_setup.py --reset    # share all work chats, build the memory
.venv/bin/streamlit run streamlit_app.py
```

### The web app (Next.js + FastAPI)

The main interface is a Next.js console in `web/` that talks to a FastAPI layer in `api/`. Run both:

```bash
.venv/bin/uvicorn api.main:app --port 8000        # API (also starts the MCP server on :8765)
cd web && npm install && npm run dev               # console on http://localhost:3000
```

`http://localhost:3000` opens the public landing page with a working waitlist (saved to `data/state/waitlist.jsonl`). The public site is a static build of the same page (`web/scripts/build-pages.sh`, deployed by Vercel through `web/vercel.json`). It has no backend, so its waitlist opens an email instead and "Try the demo" points to the walkthrough. **Sign in** opens the demo workspace:

- **Members** (Jonas, Priya, Tom, Elena) sign in only for consent and transparency: *My sharing* and *Learned from me*, where they can flag or remove any fact that came from their chats. Company-wide screens are blocked in the app and by the API.
- **Admins** (Maria) get the full console below.

| Screen | What it shows |
| --- | --- |
| Overview | What everyone's AI knows right now: usable, verified, unreviewed and blocked facts, and who is sharing |
| Claude preview | A normal Claude chat, with the context Mempact quietly added shown on demand, cited sources and original conversations |
| Memory | Every fact with its status, origin and wiki check, plus flagging |
| Review (admin) | Approve, edit or reject facts the wiki couldn't confirm, conflicts and flags |
| Sources | Claude (live), Notion wiki as the source of truth, Slack and GitHub coming soon |
| Guardrails | Consent, personal-data gate, injection guard, source-of-truth check and flags, with what each caught |
| Activity | Access log of every read and change |
| My sharing | Each person chooses which chats their colleagues' AI may learn from, with live progress while the memory updates |
| Learned from me | Every fact learned from your chats, with flag and remove (members and admins) |

The earlier Streamlit app (`streamlit_app.py`) still works as a fallback. Its "Acting as" picker switches between the same five people.

Other commands:

```bash
.venv/bin/python -m pytest -q                       # offline tests, no key needed
.venv/bin/python scripts/evaluate.py                # safety checks + RAGAS
.venv/bin/python scripts/build_sample_export.py     # regenerate the sample export
```

### Connect Notion (the source of truth)

The company wiki lives in Notion: a "Quillon wiki" page with six subpages (pricing, security, API, brand voice, templates, company). Mempact reads every subpage of that page. Without Notion it uses the same content from `data/company_wiki/`, so the app runs anywhere.

1. Go to [notion.so/profile/integrations](https://www.notion.so/profile/integrations), create an **internal** integration called Mempact with **Read content** only, and copy its secret.
2. In Notion, open the **Quillon wiki** page, click **··· > Connections**, and add Mempact. The subpages are included.
3. Add both to `.env`:
   ```
   NOTION_TOKEN=ntn_...
   NOTION_WIKI_PAGE_ID=https://www.notion.so/...   # the Quillon wiki link, or just its id
   ```
4. Restart the API and click **Sync now** on the Sources screen, or run `scripts/demo_setup.py`, which syncs first.

After a sync, Sources links to each Notion page, and the Memory drawer links a fact to the page it was checked against. Edit a page in Notion and sync again, and new facts are checked against the new version. Facts already in the memory keep their earlier verdict.

### Use the memory from Claude Desktop or Claude Code

The tools are a real MCP server, so any MCP client can use them:

```json
{
  "mcpServers": {
    "mempact": {
      "command": "/path/to/sprint_2/.venv/bin/python",
      "args": ["-m", "mempact.mcp_server", "--stdio"],
      "cwd": "/path/to/sprint_2",
      "env": { "MEMPACT_USER": "tom.okafor@quillon.example" }
    }
  }
}
```

## Course requirements

| Requirement | Where |
| --- | --- |
| Domain chatbot with RAG | Company knowledge from shared AI chats, `agent.py` |
| Knowledge base, embeddings, similarity search | Chroma with three collections (`store.py`), OpenRouter embeddings (`openai/text-embedding-3-small`) |
| Chunking strategy | Overlapping turn windows plus fact extraction linked back to chunks (`chunker.py`, `ingest.py`) |
| Advanced RAG: query translation, structured retrieval | Multi-query rewriting, metadata filters (person, project, date) with fallback, rank fusion, parent chunks (`retrieval.py`) |
| At least 3 tool calls | `search_memory`, `flag_memory`, `correct_memory`, `who_knows` |
| LangChain with OpenRouter | `ChatOpenAI` and `OpenAIEmbeddings` pointed at OpenRouter (`llm.py`), `create_agent` |
| UI showing sources, tool results and progress | Next.js console: streamed tool steps, numbered citations linked to source cards, original chat excerpts, live ingest progress (Streamlit fallback too) |
| Domain security | Consent per chat, titles visible only to their owner, personal-data gate, injection guard on chats, questions and corrections, wiki check, admin-only review, user identity sent by the app and not chosen by the model |
| Error handling, input validation | Export format validation, question length limit, one failing chat doesn't stop ingest, tool errors shown in the timeline, clear setup message without a key |

### Optional tasks

| Task | Level | Where |
| --- | --- | --- |
| Tools as an MCP server | Hard | `mcp_server.py`. The agent loads its tools over streamable HTTP through `langchain-mcp-adapters`. The same server runs over stdio for Claude Desktop |
| RAG evaluation with RAGAS | Hard | `scripts/evaluate.py`: faithfulness, context recall, factual correctness and answer relevancy over 13 questions, plus 7 safety checks |
| Prompt-injection protection | Medium | `gates.py` plus extraction and agent prompts that treat content as data. Tested by the Corvid Media chat |
| Logging and monitoring | Medium | Access log of every search, flag, correction, review and blocked injection (`access_log.py`, Access log page) |
| User roles and personalisation | Medium | Demo sign-in with two roles enforced in the app and the API: members see only their sharing and the facts learned from them, admins get the full console. Per-user chat titles and history. Streamlit uses an "Acting as" picker |

## Models

| Job | Model (via OpenRouter) |
| --- | --- |
| Chat agent | `anthropic/claude-sonnet-5.5` |
| Fact extraction, fact checking, query translation, RAGAS judge | `anthropic/claude-haiku-5.5` |
| Embeddings | `openai/text-embedding-3-small` |

All three can be changed in `.env`. Set `MEMPACT_EMBEDDINGS=local` to use a local sentence-transformers model instead (needs `pip install langchain-huggingface`).

## Evaluation results

From `scripts/evaluate.py` on the sample data (full table in `data/eval/results.md`):

| | Result |
| --- | --- |
| Safety checks (consent, injection, personal data, wiki blocks, refusal) | 7 of 7 pass |
| Faithfulness | 0.87 |
| Context recall | 0.83 |
| Factual correctness (recall) | 0.78 |
| Answer relevancy | 0.76 |

The judge is Claude Sonnet. Scores move a few points between runs, and the judge sometimes fails to parse its own output and scores a correct answer 0. Check the per-question answers in `results.json` before trusting a single low score. Context recall is 0 by design for "Do media companies get a special discount?", because the correct answer is that no such fact exists.

## Limits of this version

- Reads a Claude export file. The real product would use Anthropic's Compliance API with the same two calls (list chats, get messages).
- Notion is read with an internal integration token and synced on demand. A product version would use OAuth, sync on Notion webhooks, and re-check stored facts when a wiki page changes.
- Login is a demo picker, not real authentication.
- The MCP tool server runs inside whichever app starts it, the API or Streamlit, on port 8765. Run one at a time, or give Streamlit another port with `MEMPACT_MCP_PORT=8766`. Restart after changing tool code.
- Not yet built: fact expiry, a health monitor, and merging duplicate facts from different people.
