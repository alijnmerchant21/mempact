"use client";
import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronRight, Flag, Search, Users, PencilLine, AlertCircle, BookOpen, MessagesSquare } from "lucide-react";
import type { Excerpt, ToolFact, ToolStep } from "@/lib/types";
import { Avatar, StatusBadge, Spinner } from "@/components/ui/primitives";
import { toggleFlag } from "@/lib/api";
import { useToast } from "@/components/toast";
import { cn, formatDate } from "@/lib/utils";

const TOOL = {
  search_memory: { label: "Searched shared memory", running: "Searching shared memory", icon: Search },
  who_knows: { label: "Found who knows", running: "Finding who knows", icon: Users },
  flag_memory: { label: "Flagged a fact", running: "Flagging a fact", icon: Flag },
  correct_memory: { label: "Proposed a correction", running: "Proposing a correction", icon: PencilLine },
} as const;

/** Facts and excerpts collected from every tool result in a turn. */
export function collect(steps: ToolStep[]) {
  const facts = new Map<string, ToolFact>();
  const excerpts = new Map<string, Excerpt>();
  for (const s of steps) {
    for (const f of (s.result?.facts ?? []) as ToolFact[]) facts.set(f.fact_id, f);
    for (const e of (s.result?.source_excerpts ?? []) as Excerpt[]) excerpts.set(e.chunk_id, e);
  }
  return { facts, excerpts };
}

export function ContextPanel({ steps, pending }: { steps: ToolStep[]; pending: boolean }) {
  const [open, setOpen] = useState(false);
  if (!steps.length && !pending) return null;
  const { facts } = collect(steps);
  const running = steps.find((s) => s.status === "running");
  const label = pending && !steps.length
    ? "Checking shared memory"
    : running ? TOOL[running.name as keyof typeof TOOL]?.running ?? running.name
    : `Mempact added ${facts.size} ${facts.size === 1 ? "fact" : "facts"} to Claude's context`;
  return (
    <div className="mb-3">
      <button onClick={() => setOpen(!open)} className="group inline-flex items-center gap-1.5 rounded-full border border-lavender-line bg-lavender py-1 pl-1.5 pr-2.5 text-[12.5px] font-medium text-lavender-ink hover:bg-lavender-2">
        {pending ? <Spinner className="size-3.5 text-brand" /> : <span className="flex size-4 items-center justify-center rounded-full bg-surface"><span className="size-1.5 rounded-full bg-lavender-ink" /></span>}
        <span className={cn(pending && "text-shimmer")}>{label}</span>
        <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
            <ol className="relative mt-3 ml-2 rounded-r-2xl border-l-2 border-lavender-line bg-surface/70 py-3 pr-3 pl-5">
              {steps.map((s, i) => <StepRow key={i} step={s} />)}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StepRow({ step }: { step: ToolStep }) {
  const meta = TOOL[step.name as keyof typeof TOOL] ?? { label: step.name, running: step.name, icon: Search };
  const Icon = meta.icon;
  const r = step.result;
  return (
    <li className="relative pb-4 last:pb-1">
      <span className={cn("absolute -left-[30px] top-0 flex size-5 items-center justify-center rounded-full border bg-surface",
        step.status === "error" ? "border-bad-line text-bad" : step.status === "done" ? "border-ok-line text-ok" : "border-brand-line text-brand")}>
        {step.status === "running" ? <Spinner className="size-3 text-brand" /> : step.status === "error" ? <AlertCircle className="size-3" /> : <Check className="size-3" strokeWidth={3} />}
      </span>
      <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink"><Icon className="size-3.5 text-muted" />{meta.label}</div>
      {"query" in step.args && <div className="mt-1 text-[13px] text-muted">&ldquo;{String(step.args.query)}&rdquo;</div>}
      {"topic" in step.args && <div className="mt-1 text-[13px] text-muted">Topic: {String(step.args.topic)}</div>}
      {r?.error && <div className="mt-1 text-[13px] text-bad">{r.error}</div>}
      {r?.searched_for && (
        <div className="mt-2 flex flex-wrap gap-1">
          {(r.searched_for as string[]).map((q) => <span key={q} className="rounded-md border border-line bg-subtle px-1.5 py-0.5 text-[12px] text-ink-2">{q}</span>)}
        </div>
      )}
      {r?.filters && Object.keys(r.filters).length > 0 && (
        <div className="mt-1.5 text-[12px] text-muted">Filters: {Object.entries(r.filters).map(([k, v]) => `${k} = ${v}`).join(", ")}{r.filters_dropped ? " (widened, too few results)" : ""}</div>
      )}
      {r?.facts && <div className="mt-1.5 text-[12px] text-muted">{r.facts.length} facts, {r.source_excerpts?.length ?? 0} chat excerpts</div>}
      {r?.people && (
        <ul className="mt-2 flex flex-col gap-1.5">
          {(r.people as any[]).map((p) => (
            <li key={p.person} className="flex items-center gap-2 text-[13px]"><Avatar name={p.person} size={20} /><span className="font-medium">{p.person}</span><span className="text-muted">{p.facts} facts · {p.projects.join(", ") || "no project"}</span></li>
          ))}
        </ul>
      )}
      {r?.message && <div className="mt-1 text-[13px] text-ink-2">{r.message}</div>}
    </li>
  );
}

/** Markdown answer with [f-…] citations turned into numbered chips. */
export function AnswerText({ text, order, onHover }: { text: string; order: string[]; onHover?: (id: string | null) => void }) {
  const md = useMemo(
    () => text.replace(/\[?(f-[0-9a-f]{10})\]?/g, (_, id) => `[${order.indexOf(id) + 1 || "•"}](#cite-${id})`).replace(/\]\(#cite-(f-[0-9a-f]{10})\),?\s*\[/g, "](#cite-$1) ["),
    [text, order],
  );
  return (
    <div className="prose-answer text-[15px] leading-[1.7] text-ink-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => {
            const id = href?.startsWith("#cite-") ? href.slice(6) : null;
            if (!id) return <a href={href} className="text-brand underline">{children}</a>;
            return (
              <a
                href={`#src-${id}`}
                onMouseEnter={() => onHover?.(id)}
                onMouseLeave={() => onHover?.(null)}
                className="relative -top-px mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border border-lavender-line bg-lavender px-1 align-middle text-[11px] font-semibold text-lavender-ink no-underline transition-colors hover:bg-lavender-ink hover:text-white"
              >
                {children}
              </a>
            );
          },
        }}
      >
        {md}
      </ReactMarkdown>
    </div>
  );
}

export function SourceCard({ fact, n, highlight }: { fact: ToolFact; n: number; highlight?: boolean }) {
  const toast = useToast();
  const [flag, setFlag] = useState<{ flags: number; mine: boolean } | null>(null);
  const flagged = flag?.mine ?? false;
  return (
    <div id={`src-${fact.fact_id}`} className={cn("group relative flex flex-col rounded-2xl border bg-surface p-3.5 transition-all duration-200", highlight ? "border-lavender-ink/50 ring-2 ring-lavender-line" : "border-claude-line hover:border-line-strong")}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex size-5 items-center justify-center rounded-md bg-lavender text-[11px] font-semibold text-lavender-ink">{n}</span>
        <StatusBadge status={fact.status} flags={flag?.flags ?? fact.flags} />
      </div>
      <p className="mt-2.5 text-[13.5px] font-medium leading-snug text-ink">{fact.statement}</p>
      <div className="mt-auto flex items-center gap-2 pt-3 text-[12px] text-muted">
        <Avatar name={fact.from} size={18} />
        <span className="truncate">{fact.from} · {formatDate(fact.date)}{fact.said_by === "claude" ? " · stated by Claude" : ""}</span>
      </div>
      {fact.wiki_quote && (
        <div className="mt-2 flex gap-1.5 rounded-xl bg-mint px-2 py-1.5 text-[12px] text-mint-ink"><BookOpen className="mt-px size-3.5 shrink-0" /><span className="line-clamp-2">{fact.wiki_quote}</span></div>
      )}
      <button
        aria-pressed={flagged}
        onClick={async () => {
          try {
            const r = await toggleFlag(fact.fact_id, flagged, "Flagged from Claude preview");
            setFlag({ flags: r.flags, mine: r.flagged_by_me });
            toast(r.flagged_by_me ? "Flagged. An admin will review it." : "Flag removed.");
          } catch (e: any) { toast(e.message, "bad"); }
        }}
        className={cn("absolute right-2 bottom-2 rounded-md p-1 transition-opacity hover:bg-bad-soft hover:text-bad group-hover:opacity-100", flagged ? "text-bad opacity-100" : "text-faint opacity-0")}
        title={flagged ? "You flagged this. Click to remove your flag" : "Flag as wrong"} aria-label={flagged ? "Remove your flag" : "Flag as wrong"}
      >
        <Flag className="size-3.5" fill={flagged ? "currentColor" : "none"} />
      </button>
    </div>
  );
}

export function Excerpts({ excerpts }: { excerpts: Excerpt[] }) {
  const [open, setOpen] = useState(false);
  if (!excerpts.length) return null;
  return (
    <div className="mt-3">
      <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <MessagesSquare className="size-3.5" /> Original conversations ({excerpts.length})
        <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-2 flex flex-col gap-2">
              {excerpts.map((e) => (
                <div key={e.chunk_id} className="rounded-2xl border border-claude-line bg-surface p-3">
                  <div className="mb-1.5 text-[12px] text-muted">{e.from} · {formatDate(e.date)} · {e.chat_title ? `“${e.chat_title}”` : "a colleague's shared chat"}</div>
                  <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink-2 line-clamp-[10]">{e.text}</p>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
