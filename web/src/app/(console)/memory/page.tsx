"use client";
import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Search, Database, BookOpen, Quote, Flag } from "lucide-react";
import { api, toggleFlag } from "@/lib/api";
import type { Fact, FactStatus } from "@/lib/types";
import { Page } from "@/components/shell";
import { Avatar, Badge, Card, EmptyState, PageHeader, Skeleton, StatusBadge, STATUS } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/drawer";
import { useToast } from "@/components/toast";
import { cn, formatDate } from "@/lib/utils";

const TABS: { key: "all" | FactStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "verified", label: "Verified" },
  { key: "unreviewed", label: "Unreviewed" },
  { key: "contradicts", label: "Blocked" },
];

export default function Memory() {
  const toast = useToast();
  const [facts, setFacts] = useState<Fact[] | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Fact | null>(null);

  useEffect(() => { api<{ facts: Fact[] }>("/api/facts").then((r) => setFacts(r.facts.filter((f) => f.status !== "rejected"))); }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: facts?.length ?? 0 };
    facts?.forEach((f) => (c[f.status] = (c[f.status] ?? 0) + 1));
    return c;
  }, [facts]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return [...(facts ?? [])].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).filter((f) =>
      (tab === "all" || f.status === tab) &&
      words.every((w) => `${f.statement} ${f.from} ${f.topic} ${f.project}`.toLowerCase().includes(w)));
  }, [facts, tab, q]);

  return (
    <Page wide>
      <PageHeader title="Memory" description="Every fact Mempact has learned, where it came from, and whether the wiki backs it up." />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-card">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={cn("relative rounded-lg px-3 py-1.5 text-[13px] transition-colors", tab === t.key ? "font-medium text-lavender-ink" : "text-muted hover:text-ink")}>
              {tab === t.key && <motion.span layoutId="mem-tab" className="absolute inset-0 rounded-lg bg-lavender" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
              <span className="relative">{t.label} <span className="tabular-nums text-faint">{counts[t.key] ?? 0}</span></span>
            </button>
          ))}
        </div>
        <label className="flex h-9 w-full items-center gap-2 rounded-xl border border-line bg-surface px-3 shadow-card focus-within:border-line-strong sm:w-72">
          <Search className="size-4 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter facts" className="w-full bg-transparent text-sm outline-none placeholder:text-faint" aria-label="Filter facts" />
        </label>
      </div>

      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[1fr_170px_130px_140px] gap-4 border-b border-line bg-subtle/50 px-5 py-2.5 text-[12px] font-medium text-muted md:grid">
          <span>Fact</span><span>From</span><span>Topic</span><span>Status</span>
        </div>
        {!facts && Array.from({ length: 8 }).map((_, i) => <div key={i} className="border-b border-line px-5 py-4 last:border-0"><Skeleton className="h-4 w-3/4" /></div>)}
        {facts && shown.length === 0 && <div className="p-6"><EmptyState icon={Database} title="No facts match">Try another filter or share more chats.</EmptyState></div>}
        <ul>
          {shown.map((f) => (
            <li key={f.id}>
              <button onClick={() => setOpen(f)} className="grid w-full cursor-pointer grid-cols-1 gap-2 border-b border-line px-5 py-3.5 text-left transition-colors last:border-0 hover:bg-subtle/60 md:grid-cols-[1fr_170px_130px_140px] md:items-center md:gap-4">
                <span className="min-w-0"><span className="block text-[13.5px] leading-snug text-ink">{f.statement}</span><span className="mt-0.5 block text-[12px] text-faint">{formatDate(f.date)}{f.project ? ` · ${f.project}` : ""}</span></span>
                <span className="flex items-center gap-2 text-[13px] text-ink-2"><Avatar name={f.from ?? "?"} size={20} /><span className="truncate">{f.from}</span></span>
                <span className="truncate"><span className="rounded-md bg-subtle px-1.5 py-0.5 text-[12px] capitalize text-ink-2">{f.topic}</span></span>
                <span><StatusBadge status={f.status} flags={f.flags} /></span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Drawer open={!!open} onClose={() => setOpen(null)} title="Fact">
        {open && (
          <div className="flex flex-col gap-5">
            <div>
              <StatusBadge status={open.status} flags={open.flags} />
              <p className="mt-3 text-[17px] font-medium leading-snug tracking-[-0.01em]">{open.statement}</p>
              <p className="mt-2 text-[13px] text-muted">{STATUS[open.status]?.hint}</p>
            </div>
            <dl className="grid grid-cols-[110px_1fr] gap-y-2.5 text-[13px]">
              <dt className="text-muted">Shared by</dt><dd className="flex items-center gap-2"><Avatar name={open.from ?? "?"} size={20} />{open.from}</dd>
              <dt className="text-muted">Stated by</dt><dd>{open.said_by === "claude" ? "Claude, in the conversation" : "The employee"}</dd>
              <dt className="text-muted">Date</dt><dd>{formatDate(open.date)}</dd>
              <dt className="text-muted">Project</dt><dd>{open.project ?? "None"}</dd>
              <dt className="text-muted">Conversation</dt><dd>{open.chat_title ? `“${open.chat_title}”` : <span className="text-muted">Only visible to its owner</span>}</dd>
              <dt className="text-muted">Topic</dt><dd className="capitalize">{open.topic}</dd>
            </dl>
            {open.wiki_check && (
              <div className="rounded-lg border border-line bg-subtle/60 p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-ink-2"><BookOpen className="size-3.5" />Wiki check{open.wiki_page && (open.wiki_url
                  ? <a href={open.wiki_url} target="_blank" rel="noreferrer" className="hover:opacity-80"><Badge tone="brand">{open.wiki_page} in Notion ↗</Badge></a>
                  : <Badge>{open.wiki_page}</Badge>)}</div>
                <p className="text-[13px] leading-relaxed text-ink-2">{open.wiki_check}</p>
                {open.wiki_quote && <p className="mt-2 border-l-2 border-line-strong pl-2.5 text-[13px] italic text-muted">{open.wiki_quote}</p>}
              </div>
            )}
            {open.evidence && (
              <div className="flex gap-2 text-[13px] text-ink-2"><Quote className="mt-0.5 size-3.5 shrink-0 text-faint" />{open.evidence}</div>
            )}
            <Button variant="danger" className="self-start" onClick={async () => {
              try {
                const r = await toggleFlag(open.id, !!open.flagged_by_me, "Flagged from Memory");
                toast(r.flagged_by_me ? "Flagged. An admin will review it." : "Flag removed.");
                const next = { flags: r.flags, flagged_by_me: r.flagged_by_me };
                setFacts((fs) => fs?.map((f) => (f.id === open.id ? { ...f, ...next } : f)) ?? null);
                setOpen({ ...open, ...next });
              } catch (e: any) { toast(e.message, "bad"); }
            }}><Flag className="size-4" fill={open.flagged_by_me ? "currentColor" : "none"} />{open.flagged_by_me ? "Remove my flag" : "Flag as wrong"}</Button>
          </div>
        )}
      </Drawer>
    </Page>
  );
}
