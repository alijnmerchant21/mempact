"use client";
import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowUp, MessageCircle, Square, RotateCcw, Tag, Gauge, ShieldCheck, Percent } from "lucide-react";
import { api, stream } from "@/lib/api";
import type { Message, Stats, ToolStep } from "@/lib/types";
import { useUser } from "@/components/shell";
import { ASK_KEY } from "@/components/command";
import { AnswerText, ContextPanel, Excerpts, SourceCard, collect } from "@/components/answer";
import { Avatar, TONES, type Tone } from "@/components/ui/primitives";
import { LogoMark } from "@/components/logo";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  { icon: Tag, tone: "mint" as Tone, label: "Pricing", text: "What can I quote a new customer for Pro?" },
  { icon: Gauge, tone: "sky" as Tone, label: "Support", text: "A customer is hitting 429 errors. What are our API limits?" },
  { icon: ShieldCheck, tone: "lavender" as Tone, label: "People", text: "Who knows the most about enterprise security?" },
  { icon: Percent, tone: "rose" as Tone, label: "Sales", text: "Do media companies get a special discount?" },
];

export default function Preview() {
  const user = useUser();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => { api<Stats>("/api/stats").then(setStats).catch(() => {}); }, []);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages]);

  function patchLast(fn: (m: Extract<Message, { role: "assistant" }>) => Extract<Message, { role: "assistant" }>) {
    setMessages((ms) => {
      const last = ms[ms.length - 1];
      if (last?.role !== "assistant") return ms;
      return [...ms.slice(0, -1), fn(last)];
    });
  }

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const history = messages.filter((m) => !("pending" in m && m.pending)).map((m) => [m.role, m.content] as [string, string]);
    setMessages((ms) => [...ms, { role: "user", content: q }, { role: "assistant", content: "", steps: [], pending: true }]);
    setInput("");
    setBusy(true);
    const started = performance.now();
    abort.current = new AbortController();
    try {
      await stream("/api/ask", { question: q, history: history.slice(-6) }, (e) => {
        if (e.type === "tool_call") patchLast((m) => ({ ...m, steps: [...m.steps, { name: e.name, args: e.args, status: "running" } as ToolStep] }));
        else if (e.type === "tool_result") patchLast((m) => {
          const steps = [...m.steps];
          const i = steps.findIndex((s) => s.name === e.name && s.status === "running");
          if (i >= 0) steps[i] = { ...steps[i], result: e.data, status: e.data?.error ? "error" : "done" };
          return { ...m, steps };
        });
        else if (e.type === "answer") patchLast((m) => ({ ...m, content: e.text }));
        else if (e.type === "error") patchLast((m) => ({ ...m, error: e.message }));
      }, "POST", abort.current.signal);
    } catch (e: any) {
      if (e.name !== "AbortError") patchLast((m) => ({ ...m, error: e.message }));
    } finally {
      patchLast((m) => ({ ...m, pending: false, seconds: (performance.now() - started) / 1000 }));
      setBusy(false);
      box.current?.focus();
    }
  }

  // A question typed into the command palette on another page
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; });
  useEffect(() => {
    const pick = () => {
      let q: string | null = null;
      try { q = sessionStorage.getItem(ASK_KEY); sessionStorage.removeItem(ASK_KEY); } catch {}
      if (q) sendRef.current(q);
    };
    pick();
    window.addEventListener(ASK_KEY, pick);
    return () => window.removeEventListener(ASK_KEY, pick);
  }, []);

  const empty = messages.length === 0;
  const first = user.name.split(" ")[0];

  return (
    <div className="flex h-[calc(100vh-56px)] flex-col bg-claude lg:h-screen">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-claude-line bg-claude-2 px-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold"><MessageCircle className="size-4 text-peach-ink" />Claude</span>
          <span className="hidden text-[13px] text-muted sm:inline">preview</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-lavender-line bg-lavender py-0.5 pl-1 pr-2.5 text-[12px] font-medium text-lavender-ink"><LogoMark className="size-4" />Mempact connected</span>
        </div>
        {!empty && (
          <button onClick={() => { abort.current?.abort(); setMessages([]); }} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] text-muted hover:bg-claude-line/60 hover:text-ink">
            <RotateCcw className="size-3.5" /> New chat
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[760px] px-5 sm:px-8">
          {empty ? (
            <div className="flex min-h-[60vh] flex-col justify-center py-12">
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
                <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-lavender-line bg-lavender py-1 pl-1.5 pr-3 text-[12.5px] text-lavender-ink">
                  <span className="relative flex size-2.5 items-center justify-center"><span className="absolute size-2.5 animate-ping rounded-full bg-lavender-ink/30" /><span className="size-1.5 rounded-full bg-lavender-ink" /></span>
                  Connected to Quillon&apos;s memory{stats ? ` · ${(stats.by_status.verified ?? 0) + (stats.by_status.unreviewed ?? 0)} facts from ${stats.chats} chats` : ""}
                </div>
                <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Hi {first}, ask Claude anything about work.</h1>
                <p className="mt-2 max-w-lg text-[15.5px] leading-relaxed text-muted">
                  You just chat. Mempact quietly adds what colleagues already figured out.
                </p>
              </motion.div>
              <div className="mt-8 grid gap-2.5 sm:grid-cols-2">
                {SUGGESTIONS.map((x, i) => (
                  <motion.button
                    key={x.text}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + i * 0.05 }}
                    onClick={() => send(x.text)}
                    className="group flex cursor-pointer flex-col gap-3 rounded-2xl border border-claude-line bg-surface p-4 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-pop"
                  >
                    <span className={cn("flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium", TONES[x.tone].tile)}><x.icon className="size-3.5" />{x.label}</span>
                    <span className="text-[14px] leading-snug text-ink-2 group-hover:text-ink">{x.text}</span>
                  </motion.button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-8 py-8">
              {messages.map((m, i) => m.role === "user"
                ? <UserBubble key={i} text={m.content} name={user.name} />
                : <AssistantTurn key={i} m={m} />)}
              <div ref={bottom} />
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 bg-gradient-to-t from-claude via-claude to-claude/0 pb-5 pt-2">
        <form
          onSubmit={(e) => { e.preventDefault(); send(input); }}
          className="mx-auto flex w-[calc(100%-40px)] max-w-[720px] items-end gap-2 rounded-2xl border border-claude-line bg-surface p-2 pl-4 shadow-pop transition-colors focus-within:border-peach-line"
        >
          <textarea
            ref={box}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, 1000))}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
            rows={1}
            placeholder="Message Claude"
            aria-label="Message Claude"
            className="max-h-40 min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-faint field-sizing-content"
          />
          {busy ? (
            <button type="button" onClick={() => abort.current?.abort()} className="flex size-9 items-center justify-center rounded-xl bg-ink text-white" aria-label="Stop"><Square className="size-3.5 fill-current" /></button>
          ) : (
            <button type="submit" disabled={!input.trim()} className="flex size-9 cursor-pointer items-center justify-center rounded-xl bg-peach-ink text-white transition-opacity disabled:opacity-30" aria-label="Send"><ArrowUp className="size-4" strokeWidth={2.5} /></button>
          )}
        </form>
        <p className="mt-2 text-center text-[11.5px] text-faint">Answers use only chats colleagues chose to share. Facts marked unreviewed haven&apos;t been checked by an admin yet.</p>
      </div>
    </div>
  );
}

function UserBubble({ text, name }: { text: string; name: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end gap-3">
      <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-sky px-4 py-2.5 text-[15px] text-sky-ink">{text}</div>
      <Avatar name={name} size={28} className="mt-0.5" />
    </motion.div>
  );
}

function AssistantTurn({ m }: { m: Extract<Message, { role: "assistant" }> }) {
  const [hover, setHover] = useState<string | null>(null);
  const { facts, excerpts } = collect(m.steps);
  const cited = [...(m.content.match(/f-[0-9a-f]{10}/g) ?? [])].filter((id, i, a) => a.indexOf(id) === i && facts.has(id));
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-peach text-peach-ink"><MessageCircle className="size-3.5" /></span>
      <div className="min-w-0 flex-1">
        <ContextPanel steps={m.steps} pending={m.pending} />
        {m.error && <div className="rounded-lg border border-bad-line bg-bad-soft px-3 py-2 text-sm text-bad">{m.error}</div>}
        {m.content ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
            <AnswerText text={m.content} order={cited} onHover={setHover} />
          </motion.div>
        ) : m.pending ? (
          <div className="flex flex-col gap-2 pt-1"><div className="h-3 w-4/5 animate-pulse rounded bg-subtle" /><div className="h-3 w-3/5 animate-pulse rounded bg-subtle" /></div>
        ) : null}
        {cited.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="mt-5">
            <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.06em] text-lavender-ink"><LogoMark className="size-3.5" />From shared memory</div>
            <div className={cn("grid gap-2", cited.length > 1 && "sm:grid-cols-2")}>
              {cited.map((id, i) => <SourceCard key={id} fact={facts.get(id)!} n={i + 1} highlight={hover === id} />)}
            </div>
            <Excerpts excerpts={[...excerpts.values()]} />
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
