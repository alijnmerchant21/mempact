"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, BookOpen, GitBranch, Hash, MessagesSquare, Plug, RefreshCw, Star } from "lucide-react";
import { api } from "@/lib/api";
import { Page } from "@/components/shell";
import { Badge, Card, PageHeader, Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import { cn, timeAgo } from "@/lib/utils";

type WikiPage = { title: string; url: string | null };
type Source = {
  key: string; name: string; status: "live" | "setup" | "soon"; role?: string; description: string;
  stats?: Record<string, number>; pages?: WikiPage[]; configured?: boolean; synced_at?: string | null; url?: string | null;
};
const ICON: Record<string, typeof Plug> = { claude: MessagesSquare, notion: BookOpen, slack: Hash, github: GitBranch };
const STAT_LABEL: Record<string, string> = { people: "people sharing", shared_chats: "chats shared", in_memory: "chats in memory", pages: "wiki pages", sections: "sections indexed" };

export default function Sources() {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const toast = useToast();
  const load = () => api<{ sources: Source[] }>("/api/sources").then((r) => setSources(r.sources));
  useEffect(() => { load(); }, []);

  async function sync() {
    setSyncing(true);
    setSyncError(null);
    try {
      const r = await api<{ pages: number; sections: number }>("/api/sources/notion/sync", { method: "POST" });
      toast(`Synced ${r.pages} pages from Notion. New facts are checked against them.`);
      await load();
    } catch (e: any) { setSyncError(e.message); }
    finally { setSyncing(false); }
  }
  return (
    <Page>
      <PageHeader title="Sources" description="Where Mempact learns from. Conversations become facts, and the wiki is the source of truth those facts are checked against." />
      <div className="grid gap-3 sm:grid-cols-2">
        {!sources && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-3xl" />)}
        {sources?.map((s, i) => {
          const Icon = ICON[s.key] ?? Plug;
          const live = s.status === "live";
          const active = s.status !== "soon";
          return (
            <motion.div key={s.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card className={cn("flex h-full flex-col rounded-3xl p-5", !active && "border-dashed bg-surface/60", s.key === "claude" && "border-peach-line bg-peach", s.key === "notion" && live && "border-mint-line bg-mint")}>
                <div className="flex items-start justify-between">
                  <span className={`flex size-11 items-center justify-center rounded-2xl ${active ? "bg-surface shadow-card" : "bg-subtle"}`}><Icon className={cn("size-5", !active ? "text-faint" : s.key === "claude" ? "text-peach-ink" : s.key === "notion" ? "text-mint-ink" : "text-ink")} /></span>
                  {live ? <Badge tone="ok"><span className="size-1.5 rounded-full bg-ok" />Connected</Badge>
                    : s.status === "setup" ? <Badge tone="warn"><span className="size-1.5 rounded-full bg-warn" />Using local copy</Badge>
                    : <Badge>Coming soon</Badge>}
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <h3 className={`text-[15px] font-semibold ${active ? "" : "text-ink-2"}`}>{s.name}</h3>
                  {s.role === "source_of_truth" && <Badge tone="brand"><Star className="size-3" />Source of truth</Badge>}
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{s.description}</p>
                {s.stats && (
                  <div className="mt-4 flex gap-6 border-t border-line pt-4">
                    {Object.entries(s.stats).map(([k, v]) => (
                      <div key={k}><div className="text-lg font-semibold tabular-nums">{v}</div><div className="text-[12px] text-muted">{STAT_LABEL[k] ?? k}</div></div>
                    ))}
                  </div>
                )}
                {s.pages && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {s.pages.map((p) => p.url
                      ? <a key={p.title} href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 rounded-md bg-subtle px-1.5 py-0.5 text-[12px] text-ink-2 hover:bg-brand-soft hover:text-brand">{p.title}<ArrowUpRight className="size-3" /></a>
                      : <span key={p.title} className="rounded-md bg-subtle px-1.5 py-0.5 text-[12px] text-ink-2">{p.title}</span>)}
                  </div>
                )}
                {s.key === "notion" && syncError && (
                  <p role="alert" className="mt-4 rounded-md bg-bad-soft px-3 py-2 text-[12.5px] leading-relaxed text-bad">Sync failed. {syncError}</p>
                )}
                {s.key === "notion" && (
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                    {s.configured && <Button size="sm" onClick={sync} disabled={syncing}><RefreshCw className={cn("size-3.5", syncing && "animate-spin")} />{syncing ? "Syncing" : "Sync now"}</Button>}
                    {s.url && <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand hover:underline">Open in Notion<ArrowUpRight className="size-3.5" /></a>}
                    {s.synced_at && <span className="text-[12px] text-faint">Synced {timeAgo(s.synced_at)}</span>}
                  </div>
                )}
              </Card>
            </motion.div>
          );
        })}
      </div>
      <Card className="mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft"><Plug className="size-5 text-brand" /></span>
        <div className="flex-1">
          <h3 className="text-sm font-semibold">How AI reads the memory</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">Claude connects to Mempact through an MCP connector with four tools: search the memory, find who knows, flag a fact, propose a correction. Every call carries the signed-in person, so access is checked and logged.</p>
        </div>
      </Card>
    </Page>
  );
}
