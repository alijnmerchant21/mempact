"use client";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Lock, Sparkles, CheckCircle2, ShieldAlert, UserX } from "lucide-react";
import { api, stream } from "@/lib/api";
import type { Chat } from "@/lib/types";
import { Page } from "@/components/shell";
import { Badge, Card, PageHeader, Skeleton, Switch } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import { cn, formatDate } from "@/lib/utils";

type Result = { chats_added: string[]; chats_removed: string[]; facts: Record<string, number>; personal_data_removed: number; injections_removed: string[]; errors: string[] };

export default function Sharing() {
  const toast = useToast();
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [shared, setShared] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<{ message: string; value: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const load = () => api<{ chats: Chat[] }>("/api/chats").then((r) => {
    setChats(r.chats);
    setShared(new Set(r.chats.filter((c) => c.shared).map((c) => c.id)));
  });
  useEffect(() => { load(); }, []);

  const original = useMemo(() => new Set(chats?.filter((c) => c.shared).map((c) => c.id)), [chats]);
  const changes = chats?.filter((c) => shared.has(c.id) !== original.has(c.id)).length ?? 0;
  const groups = useMemo(() => {
    const g = new Map<string, Chat[]>();
    chats?.forEach((c) => { const k = c.project ?? "No project"; g.set(k, [...(g.get(k) ?? []), c]); });
    return [...g.entries()].sort((a, b) => (a[0] === "No project" ? 1 : b[0] === "No project" ? -1 : a[0].localeCompare(b[0])));
  }, [chats]);

  async function save() {
    setResult(null);
    setProgress({ message: "Saving your choices", value: 0.01 });
    try {
      await stream("/api/chats/sharing", { shared: [...shared] }, (e) => {
        if (e.type === "progress") setProgress({ message: e.message, value: e.progress });
        if (e.type === "done") setResult(e);
        if (e.type === "error") toast(e.message, "bad");
      }, "PUT");
      await load();
    } catch (e: any) { toast(e.message, "bad"); }
    setProgress(null);
  }

  return (
    <Page>
      <PageHeader title="My sharing" description="Choose which of your Claude conversations your colleagues' AI may learn from. Mempact only ever sees the titles of the rest. Turning a chat off removes everything learned from it." />

      <AnimatePresence>
        {(progress || result) && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-5 overflow-hidden">
            <Card className="p-5">
              {progress ? (
                <>
                  <div className="flex items-center justify-between text-[13px]"><span className="text-shimmer font-medium">{progress.message}</span><span className="tabular-nums text-muted">{Math.round(progress.value * 100)}%</span></div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-subtle"><motion.div className="h-full rounded-full bg-lavender-ink/70" animate={{ width: `${progress.value * 100}%` }} transition={{ ease: "easeOut" }} /></div>
                </>
              ) : result && (
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-4 text-ok" />Memory updated</div>
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-ink-2">
                    <span><b className="tabular-nums">{result.chats_added.length}</b> {result.chats_added.length === 1 ? "chat" : "chats"} added</span>
                    <span><b className="tabular-nums">{result.chats_removed.length}</b> removed</span>
                    {Object.entries(result.facts).map(([k, v]) => <span key={k}><b className="tabular-nums">{v}</b> {k === "contradicts" ? "blocked by wiki" : k}</span>)}
                    {result.personal_data_removed > 0 && <span className="flex items-center gap-1"><UserX className="size-3.5" /><b>{result.personal_data_removed}</b> personal details removed</span>}
                  </div>
                  {result.injections_removed.map((t, i) => <p key={i} className="mt-2 flex gap-1.5 text-[12.5px] text-bad"><ShieldAlert className="mt-0.5 size-3.5 shrink-0" />Blocked: {t}</p>)}
                  {result.errors.map((t, i) => <p key={i} className="mt-2 text-[12.5px] text-bad">{t}</p>)}
                </div>
              )}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {chats && (
        <div className="mb-5 grid grid-cols-3 gap-3">
          {[
            { n: chats.filter((c) => c.shared).length, label: `of ${chats.length} chats shared`, tone: "bg-lavender-2 border-lavender-line" },
            { n: chats.reduce((a, c) => a + c.facts, 0), label: "facts learned from you", tone: "bg-mint-2 border-mint-line" },
            { n: chats.length - chats.filter((c) => c.shared).length, label: "chats Mempact never reads", tone: "bg-sky-2 border-sky-line" },
          ].map((x) => (
<div key={x.label} className={cn("rounded-3xl border px-4 py-4", x.tone)}>
              <div className="text-[26px] font-semibold tracking-[-0.02em] text-ink tabular-nums">{x.n}</div>
              <div className="text-[12.5px] text-ink-2/70">{x.label}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-5 pb-24">
        {!chats && <Skeleton className="h-80 rounded-2xl" />}
        {groups.map(([project, list]) => (
          <section key={project}>
            <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.06em] text-faint">{project}</h2>
            <Card className="divide-y divide-line">
              {list.map((c) => (
                <div key={c.id} className="flex items-center gap-4 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="truncate text-[14px] text-ink">{c.title}</span>{c.in_memory && <Badge tone="brand"><Sparkles className="size-3" />{c.facts} facts</Badge>}</div>
                    <div className="mt-0.5 text-[12px] text-muted">{formatDate(c.created_at)} · {c.messages} messages</div>
                  </div>
                  <Switch label={`Share ${c.title}`} checked={shared.has(c.id)} disabled={!!progress} onChange={(v) => setShared((s) => { const n = new Set(s); if (v) n.add(c.id); else n.delete(c.id); return n; })} />
                </div>
              ))}
            </Card>
          </section>
        ))}
        {chats && <p className="flex items-center gap-1.5 px-1 text-[12px] text-faint"><Lock className="size-3.5" />Other people never see your chat titles, only the facts learned from chats you share.</p>}
      </div>

      <AnimatePresence>
        {changes > 0 && !progress && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="fixed inset-x-4 bottom-5 z-30 mx-auto flex max-w-md items-center gap-4 rounded-2xl border border-line bg-ink py-2 pl-4 pr-2 text-sm text-white shadow-pop lg:left-[248px]">
            <span className="flex-1 whitespace-nowrap">{changes} {changes === 1 ? "change" : "changes"}</span>
            <button onClick={() => setShared(new Set(original))} className="text-white/60 hover:text-white">Discard</button>
            <Button variant="primary" size="sm" onClick={save}>Save and update memory</Button>
          </motion.div>
        )}
      </AnimatePresence>
    </Page>
  );
}
