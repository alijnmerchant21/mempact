"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Flag, Trash2, Sparkles, MessagesSquare, ArrowRight } from "lucide-react";
import { api, toggleFlag } from "@/lib/api";
import type { Fact } from "@/lib/types";
import { Page, useUser } from "@/components/shell";
import { Card, EmptyState, PageHeader, Skeleton, StatusBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import { cn, formatDate } from "@/lib/utils";

export default function LearnedFromMe() {
  const user = useUser();
  const toast = useToast();
  const [facts, setFacts] = useState<Fact[] | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => { api<{ facts: Fact[] }>("/api/me/facts").then((r) => setFacts(r.facts)); }, []);

  const groups = useMemo(() => {
    const g = new Map<string, Fact[]>();
    (facts ?? []).forEach((f) => { const k = f.chat_title ?? "Shared chat"; g.set(k, [...(g.get(k) ?? []), f]); });
    return [...g.entries()].sort((a, b) => (b[1][0].date ?? "").localeCompare(a[1][0].date ?? ""));
  }, [facts]);

  const counts = useMemo(() => {
    const c = { verified: 0, unreviewed: 0, contradicts: 0 } as Record<string, number>;
    facts?.forEach((f) => (c[f.status] = (c[f.status] ?? 0) + 1));
    return c;
  }, [facts]);

  async function flag(f: Fact) {
    try {
      const r = await toggleFlag(f.id, !!f.flagged_by_me, "Flagged by the person it came from");
      setFacts((fs) => fs?.map((x) => (x.id === f.id ? { ...x, flags: r.flags, flagged_by_me: r.flagged_by_me } : x)) ?? null);
      toast(r.flagged_by_me ? "Flagged. An admin will take a look." : "Flag removed.");
    } catch (e: any) { toast(e.message, "bad"); }
  }

  async function remove(f: Fact) {
    try {
      await api(`/api/me/facts/${f.id}`, { method: "DELETE" });
      setFacts((fs) => fs?.filter((x) => x.id !== f.id) ?? null);
      setConfirming(null);
      toast("Removed. No one's Claude will see it again.");
    } catch (e: any) { toast(e.message, "bad"); }
  }

  return (
    <Page>
      <PageHeader
        title="Learned from me"
        description={`Everything your colleagues' AI knows because of chats you shared, ${user.name.split(" ")[0]}. Flag anything that's wrong, or remove it and it's gone from every Claude right away.`}
        actions={<Link href="/sharing"><Button><MessagesSquare className="size-4" />Choose what to share</Button></Link>}
      />

      {facts && facts.length > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { n: facts.length, label: "facts from your chats", tone: "bg-lavender-2 border-lavender-line" },
            { n: counts.verified ?? 0, label: "verified against the wiki", tone: "bg-mint-2 border-mint-line" },
            { n: counts.unreviewed ?? 0, label: "waiting for an admin", tone: "bg-butter-2 border-butter-line" },
            { n: counts.contradicts ?? 0, label: "blocked, never used", tone: "bg-rose-2 border-rose-line" },
          ].map((x) => (
<div key={x.label} className={cn("rounded-3xl border px-4 py-4", x.tone)}>
              <div className="text-[26px] font-semibold tracking-[-0.02em] text-ink tabular-nums">{x.n}</div>
              <div className="text-[12.5px] text-ink-2/70">{x.label}</div>
            </div>
          ))}
        </div>
      )}

      {!facts && <div className="flex flex-col gap-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>}
      {facts?.length === 0 && (
        <EmptyState icon={Sparkles} title="Nothing learned from you yet" action={<Link href="/sharing"><Button variant="primary">Share a chat<ArrowRight className="size-4" /></Button></Link>}>
          When you share a work chat, the facts Mempact learns from it show up here.
        </EmptyState>
      )}

      <div className="flex flex-col gap-6">
        {groups.map(([chat, list]) => (
          <section key={chat}>
            <div className="mb-2 flex items-baseline justify-between px-1">
              <h2 className="text-[13px] font-medium text-ink-2">&ldquo;{chat}&rdquo;</h2>
              <span className="text-[12px] text-faint">{formatDate(list[0].date)} · {list.length} {list.length === 1 ? "fact" : "facts"}</span>
            </div>
            <Card className="divide-y divide-line overflow-hidden">
              <AnimatePresence initial={false}>
                {list.map((f) => (
                  <motion.div key={f.id} layout exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }} className="group flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-start sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] leading-snug text-ink">{f.statement}</p>
                      <p className="mt-1 text-[12px] text-muted">{f.said_by === "claude" ? "Stated by Claude in your chat" : "Stated by you"}{f.wiki_quote ? " · matches the wiki" : ""}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <StatusBadge status={f.status} flags={f.flags} />
                      {confirming === f.id ? (
                        <span className="flex items-center gap-1.5">
                          <Button size="sm" variant="danger" onClick={() => remove(f)}>Remove for everyone</Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>Keep</Button>
                        </span>
                      ) : (
                        <span className={cn("flex items-center gap-0.5 transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100", f.flagged_by_me ? "opacity-100" : "opacity-100 sm:opacity-0")}>
                          <button
                            onClick={() => flag(f)}
                            aria-pressed={!!f.flagged_by_me}
                            className={cn("rounded-md p-1.5", f.flagged_by_me ? "bg-bad-soft text-bad hover:bg-bad-soft/70" : "text-muted hover:bg-subtle hover:text-ink")}
                            title={f.flagged_by_me ? "You flagged this. Click to remove your flag" : "Flag as wrong"}
                            aria-label={f.flagged_by_me ? "Remove your flag" : "Flag as wrong"}
                          ><Flag className="size-4" fill={f.flagged_by_me ? "currentColor" : "none"} /></button>
                          <button onClick={() => setConfirming(f.id)} className="rounded-md p-1.5 text-muted hover:bg-bad-soft hover:text-bad" title="Remove" aria-label="Remove"><Trash2 className="size-4" /></button>
                        </span>
                      )}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </Card>
          </section>
        ))}
      </div>
    </Page>
  );
}
