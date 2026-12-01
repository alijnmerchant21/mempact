"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, X, ListChecks, BookOpen, Quote, Flag, Lock } from "lucide-react";
import { api } from "@/lib/api";
import type { Fact } from "@/lib/types";
import { Page, useUser } from "@/components/shell";
import { Avatar, Badge, Card, EmptyState, PageHeader, Skeleton, StatusBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import { formatDate } from "@/lib/utils";

export default function Review() {
  const user = useUser();
  const toast = useToast();
  const [facts, setFacts] = useState<Fact[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api<{ facts: Fact[] }>("/api/review").then((r) => setFacts(r.facts)).catch((e) => setError(e.message)); }, []);

  async function decide(f: Fact, decision: "approve" | "reject", statement?: string) {
    try {
      await api(`/api/review/${f.id}`, { method: "POST", body: JSON.stringify({ decision, statement: statement !== f.statement ? statement : null }) });
      setFacts((fs) => fs?.filter((x) => x.id !== f.id) ?? null);
      window.dispatchEvent(new Event("mempact:review-changed"));
      toast(decision === "approve" ? "Approved. It's now verified memory." : "Rejected. Claude won't use it.");
    } catch (e: any) { toast(e.message, "bad"); }
  }

  if (!user.is_admin || error) {
    return <Page><EmptyState icon={Lock} title="Admins only">{error ?? "Only workspace admins can review facts."}</EmptyState></Page>;
  }

  return (
    <Page>
      <PageHeader
        title="Review"
        description="Facts the wiki couldn't confirm, facts that conflict with it, and facts colleagues flagged. Approve to make a fact verified, edit it first if needed, or reject it."
        actions={facts && <Badge tone="brand">{facts.length} waiting</Badge>}
      />
      <div className="flex flex-col gap-3">
        {!facts && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
        {facts?.length === 0 && <EmptyState icon={ListChecks} title="All caught up">Nothing is waiting for review.</EmptyState>}
        <AnimatePresence initial={false}>
          {facts?.slice(0, 30).map((f) => <ReviewCard key={f.id} fact={f} onDecide={decide} />)}
        </AnimatePresence>
      </div>
    </Page>
  );
}

function ReviewCard({ fact, onDecide }: { fact: Fact; onDecide: (f: Fact, d: "approve" | "reject", s?: string) => void }) {
  const [text, setText] = useState(fact.statement);
  const [busy, setBusy] = useState(false);
  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}>
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status={fact.status} flags={fact.flags} />
          <span className="flex items-center gap-2 text-[12px] text-muted"><Avatar name={fact.from ?? "?"} size={18} />{fact.from} · {formatDate(fact.date)}{fact.said_by === "claude" ? " · stated by Claude" : ""}</span>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          aria-label="Fact text"
          className="mt-3 w-full resize-none rounded-lg border border-transparent bg-transparent px-2 py-1.5 -mx-2 text-[15px] font-medium leading-snug text-ink outline-none transition-colors hover:border-line focus:border-line-strong focus:bg-surface field-sizing-content"
        />
        <div className="mt-2 flex flex-col gap-2 text-[13px] text-ink-2">
          {fact.wiki_check && <div className="flex gap-2"><BookOpen className="mt-0.5 size-3.5 shrink-0 text-muted" /><span>{fact.wiki_check}{fact.wiki_quote && <span className="text-muted"> Wiki: &ldquo;{fact.wiki_quote}&rdquo;</span>}</span></div>}
          {fact.evidence && <div className="flex gap-2"><Quote className="mt-0.5 size-3.5 shrink-0 text-muted" /><span className="text-muted">&ldquo;{fact.evidence}&rdquo; in {fact.chat_title ? `“${fact.chat_title}”` : "a shared chat"}</span></div>}
          {fact.flag_reason && <div className="flex gap-2 text-bad"><Flag className="mt-0.5 size-3.5 shrink-0" />{fact.flag_reason}</div>}
        </div>
        <div className="mt-4 flex gap-2 border-t border-line pt-4">
          <Button variant="primary" size="sm" disabled={busy} onClick={() => { setBusy(true); onDecide(fact, "approve", text); }}><Check className="size-3.5" />{text !== fact.statement ? "Save and approve" : "Approve"}</Button>
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => { setBusy(true); onDecide(fact, "reject"); }}><X className="size-3.5" />Reject</Button>
        </div>
      </Card>
    </motion.div>
  );
}
