"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, BadgeCheck, CircleDashed, Ban, MessagesSquare, Sparkles, ShieldCheck, Plug } from "lucide-react";
import { api } from "@/lib/api";
import type { Fact, Stats } from "@/lib/types";
import { Page, useUser } from "@/components/shell";
import { Avatar, Card, IconTile, PageHeader, Skeleton, StatusBadge, TONES, type Tone } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn, formatDate } from "@/lib/utils";
import { CountUp } from "@/components/count-up";

export default function Overview() {
  const user = useUser();
  const [stats, setStats] = useState<Stats | null>(null);
  const [facts, setFacts] = useState<Fact[] | null>(null);

  useEffect(() => {
    api<Stats>("/api/stats").then(setStats);
    api<{ facts: Fact[] }>("/api/facts").then((r) => setFacts(r.facts));
  }, []);

  const v = stats?.by_status ?? {};
  const usable = (v.verified ?? 0) + (v.unreviewed ?? 0);
  const verifiedPct = usable ? Math.round(((v.verified ?? 0) / usable) * 100) : 0;
  const contributors = Object.entries(stats?.contributors ?? {}).sort((a, b) => b[1] - a[1]);
  const maxC = contributors[0]?.[1] ?? 1;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <Page wide>
      <PageHeader
        title={`${greeting}, ${user.name.split(" ")[0]}`}
        description="What every Claude at Quillon knows right now."
        actions={<Link href="/preview"><Button variant="primary"><Sparkles className="size-4" />Try Claude with Mempact</Button></Link>}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Facts Claude can use" value={stats ? usable : null} icon={MessagesSquare} tone="lavender" sub={stats ? `from ${stats.chats} shared chats` : ""} />
        <Metric label="Verified" value={stats ? v.verified ?? 0 : null} icon={BadgeCheck} tone="mint" sub={stats ? `${verifiedPct}% of usable facts` : ""} />
        <Metric label="Waiting for review" value={stats ? v.unreviewed ?? 0 : null} icon={CircleDashed} tone="butter" sub="not in the wiki yet" />
        <Metric label="Blocked by the wiki" value={stats ? v.contradicts ?? 0 : null} icon={Ban} tone="rose" sub="never used in answers" />
      </div>

      {stats && <HealthBar verified={v.verified ?? 0} unreviewed={v.unreviewed ?? 0} blocked={v.contradicts ?? 0} />}

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div><h2 className="text-sm font-semibold">Recently learned</h2><p className="text-[12px] text-muted">Newest conversations first</p></div>
            <Link href="/memory" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">All memory <ArrowRight className="size-3.5" /></Link>
          </div>
          <ul className="divide-y divide-line">
            {!facts && Array.from({ length: 6 }).map((_, i) => <li key={i} className="px-5 py-3.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="mt-2 h-3 w-1/3" /></li>)}
            {facts && recent(facts).map((f, i) => (
              <motion.li key={f.id} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="flex items-start gap-3 px-5 py-3.5">
                <Avatar name={f.from ?? "?"} size={26} className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] leading-snug text-ink">{f.statement}</p>
                  <p className="mt-1 text-[12px] text-muted">{f.from} · {formatDate(f.date)}{f.project ? ` · ${f.project}` : ""}</p>
                </div>
                <StatusBadge status={f.status} flags={f.flags} />
              </motion.li>
            ))}
          </ul>
        </Card>

        <div className="flex flex-col gap-4">
          <Card className="p-5">
            <h2 className="text-sm font-semibold">Who&apos;s sharing</h2>
            <p className="mt-1 text-[13px] text-muted">Usable facts by the colleague they came from.</p>
            <ul className="mt-4 flex flex-col gap-3">
              {!stats && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-6" />)}
              {contributors.map(([name, n], i) => (
                <li key={name} className="flex items-center gap-3">
                  <Avatar name={name} size={24} />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between text-[13px]"><span className="text-ink">{name}</span><span className="tabular-nums text-muted">{n}</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-subtle">
                      <motion.div className="h-full rounded-full bg-lavender-ink/60" initial={{ width: 0 }} animate={{ width: `${(n / maxC) * 100}%` }} transition={{ delay: 0.1 + i * 0.05, duration: 0.6, ease: "easeOut" }} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="text-sm font-semibold">How it stays trustworthy</h2>
            <ul className="mt-3 flex flex-col gap-2.5 text-[13px] text-ink-2">
              <li className="flex items-center gap-3"><IconTile icon={ShieldCheck} tone="lavender" size="sm" />Only shared chats are read</li>
              <li className="flex items-center gap-3"><IconTile icon={BadgeCheck} tone="mint" size="sm" />Every fact is checked against Notion</li>
              <li className="flex items-center gap-3"><IconTile icon={Plug} tone="sky" size="sm" />Claude reads it through one connector</li>
            </ul>
            <Link href="/guardrails" className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-brand hover:underline">See guardrails <ArrowRight className="size-3.5" /></Link>
          </Card>
        </div>
      </div>
    </Page>
  );
}

function Metric({ label, value, icon: Icon, sub, tone }: { label: string; value: number | null; icon: typeof BadgeCheck; sub?: string; tone: Tone }) {
  return (
    <div className={cn("rounded-3xl border p-5", TONES[tone].strong)}>
      <div className="flex items-center justify-between">
        <span className={cn("text-[13px] font-medium", TONES[tone].ink)}>{label}</span>
        <span className={cn("flex size-8 items-center justify-center rounded-xl bg-surface/80", TONES[tone].ink)}><Icon className="size-4" /></span>
      </div>
      {value === null ? <Skeleton className="mt-3 h-9 w-16 bg-surface/60" /> : <CountUp value={value} className="mt-3 block text-[34px] font-semibold tracking-[-0.03em] text-ink tabular-nums" />}
      <div className="mt-0.5 text-[12.5px] text-ink-2/70">{sub}</div>
    </div>
  );
}

/** Newest conversations first, one line per distinct statement. */
function recent(facts: Fact[]) {
  const seen = new Set<string>();
  return [...facts]
    .filter((f) => f.status !== "rejected")
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .filter((f) => {
      const key = f.statement.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 7);
}

function HealthBar({ verified, unreviewed, blocked }: { verified: number; unreviewed: number; blocked: number }) {
  const total = verified + unreviewed + blocked || 1;
  const parts = [
    { label: "Verified", hint: "matches the wiki or approved", n: verified, color: "bg-[#8fd3ad]", dot: "bg-[#8fd3ad]" },
    { label: "Unreviewed", hint: "usable, labelled as unreviewed", n: unreviewed, color: "bg-[#f1d27c]", dot: "bg-[#f1d27c]" },
    { label: "Blocked", hint: "conflicts with the wiki", n: blocked, color: "bg-[#f2a7b6]", dot: "bg-[#f2a7b6]" },
  ];
  return (
    <Card className="mt-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Memory health</h2>
        <span className="text-[12px] text-muted">{Math.round((verified / total) * 100)}% verified · approve facts in Review to raise it</span>
      </div>
      <div className="mt-3 flex h-3 gap-1 overflow-hidden rounded-full bg-subtle">
        {parts.map((p, i) => (
          <motion.div
            key={p.label}
            className={`h-full ${p.color} first:rounded-l-full last:rounded-r-full`}
            initial={{ width: 0 }}
            animate={{ width: `${(p.n / total) * 100}%` }}
            transition={{ delay: 0.15 + i * 0.12, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5">
        {parts.map((p) => (
          <span key={p.label} className="flex items-center gap-2 text-[12.5px] text-ink-2">
            <span className={`size-2 rounded-full ${p.dot}`} />
            <span className="font-medium tabular-nums">{p.n}</span> {p.label.toLowerCase()}
            <span className="text-faint">{p.hint}</span>
          </span>
        ))}
      </div>
    </Card>
  );
}
