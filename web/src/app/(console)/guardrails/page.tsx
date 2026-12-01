"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Ban, EyeOff, Flag, ShieldAlert, UserX, BookOpen } from "lucide-react";
import { api } from "@/lib/api";
import type { Fact } from "@/lib/types";
import { Page } from "@/components/shell";
import { Avatar, Card, PageHeader, Skeleton, StatusBadge, TONES, type Tone } from "@/components/ui/primitives";
import { cn, formatDate, timeAgo } from "@/lib/utils";

type Check = { key: string; name: string; description: string; count: number; unit: string };
type Data = { checks: Check[]; injections: { ts: string; where: string; text: string }[]; blocked_facts: Fact[]; flagged_facts: Fact[] };
const ICON: Record<string, typeof Ban> = { consent: EyeOff, pii: UserX, injection: ShieldAlert, truth: BookOpen, flags: Flag };
const TONE: Record<string, Tone> = { consent: "lavender", pii: "rose", injection: "peach", truth: "mint", flags: "butter" };

export default function Guardrails() {
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => { api<Data>("/api/guardrails").then(setD); }, []);
  return (
    <Page wide>
      <PageHeader title="Guardrails" description="Every check a fact passes before any AI sees it, and what each one caught." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {!d && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-3xl" />)}
        {d?.checks.map((c, i) => {
          const Icon = ICON[c.key] ?? ShieldAlert;
          return (
            <motion.div key={c.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <div className={cn("h-full rounded-3xl border p-4", TONES[TONE[c.key] ?? "lavender"].strong)}>
                <span className={cn("flex size-9 items-center justify-center rounded-xl bg-surface/80", TONES[TONE[c.key] ?? "lavender"].ink)}><Icon className="size-[18px]" /></span>
                <div className="mt-3 text-[14px] font-semibold text-ink">{c.name}</div>
                <div className="mt-2 text-[30px] font-semibold tabular-nums tracking-[-0.03em] text-ink">{c.count}</div>
                <div className={cn("text-[12px] font-medium", TONES[TONE[c.key] ?? "lavender"].ink)}>{c.unit}</div>
                <p className="mt-3 text-[12px] leading-relaxed text-ink-2/70">{c.description}</p>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-3.5"><h2 className="text-sm font-semibold">Blocked instructions</h2><p className="mt-0.5 text-[12px] text-muted">Text that tried to steer an AI, removed before anything was saved.</p></div>
          <ul className="divide-y divide-line">
            {d?.injections.length === 0 && <li className="px-5 py-6 text-[13px] text-muted">Nothing blocked yet.</li>}
            {d?.injections.map((x, i) => (
              <li key={i} className="px-5 py-3.5">
                <p className="font-mono text-[12.5px] leading-relaxed text-bad line-through decoration-bad/40">{x.text}</p>
                <p className="mt-1.5 text-[12px] text-muted">In {x.where} · {timeAgo(x.ts)}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-3.5"><h2 className="text-sm font-semibold">Blocked by the source of truth</h2><p className="mt-0.5 text-[12px] text-muted">Facts that conflict with the wiki. Claude never sees them.</p></div>
          <ul className="divide-y divide-line">
            {d?.blocked_facts.length === 0 && <li className="px-5 py-6 text-[13px] text-muted">No conflicts.</li>}
            {d?.blocked_facts.map((f) => (
              <li key={f.id} className="px-5 py-3.5">
                <div className="flex items-start justify-between gap-3"><p className="text-[13.5px] text-ink">{f.statement}</p><StatusBadge status={f.status} /></div>
                {f.wiki_quote && <p className="mt-2 border-l-2 border-ok-line pl-2.5 text-[12.5px] text-ink-2">Wiki: {f.wiki_quote}</p>}
                <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted"><Avatar name={f.from ?? "?"} size={16} />{f.from} · {formatDate(f.date)}{f.said_by === "claude" ? " · stated by Claude" : ""}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </Page>
  );
}
