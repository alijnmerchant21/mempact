"use client";
import { useEffect, useState } from "react";
import { Check, Download, Flag, LogIn, PencilLine, Search, ShieldAlert, Users, X, Share2, Trash2, MessageSquare, History, AlertCircle, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import type { ActivityEvent } from "@/lib/types";
import { Page, useUser } from "@/components/shell";
import { Avatar, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/primitives";


const ACTIONS: Record<string, { icon: typeof Check; text: (e: ActivityEvent) => string; tone?: string }> = {
  sign_in: { icon: LogIn, text: () => "signed in" },
  ask: { icon: MessageSquare, text: (e) => `asked “${e.question}”` },
  search_memory: { icon: Search, text: (e) => `searched the memory for “${e.query}”` },
  who_knows: { icon: Users, text: (e) => `looked up who knows about ${e.topic}` },
  flag_memory: { icon: Flag, text: (e) => `flagged a fact: ${e.reason}`, tone: "text-bad" },
  unflag_memory: { icon: Flag, text: () => "removed their flag from a fact", tone: "text-muted" },
  notion_sync: { icon: RefreshCw, text: (e) => `synced the wiki from Notion (${e.pages} pages)`, tone: "text-lavender-ink" },
  correct_memory: { icon: PencilLine, text: (e) => `proposed a correction (${e.status})` },
  review_approve: { icon: Check, text: () => "approved a fact", tone: "text-ok" },
  review_reject: { icon: X, text: () => "rejected a fact" },
  ingest_chat: { icon: Download, text: (e) => `learned ${e.facts} facts from ${e.owner}'s chat “${e.chat}”` },
  forget_chat: { icon: Trash2, text: (e) => `forgot “${e.chat}” (${e.reason})` },
  update_sharing: { icon: Share2, text: (e) => `updated sharing (${e.shared} chats shared)` },
  injection_blocked: { icon: ShieldAlert, text: (e) => `blocked an instruction aimed at the AI in ${e.chat ?? e.where}`, tone: "text-bad" },
  ingest_error: { icon: AlertCircle, text: (e) => `couldn't read “${e.chat}”`, tone: "text-bad" },
};

export default function Activity() {
  const user = useUser();
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  useEffect(() => { api<{ events: ActivityEvent[] }>("/api/activity").then((r) => setEvents(r.events)); }, []);
  return (
    <Page>
      <PageHeader title="Activity" description={user.is_admin ? "Every read and change in the memory, newest first." : "Your own activity. Admins see everyone's."} />
      {!events && <Skeleton className="h-96 rounded-2xl" />}
      {events?.length === 0 && <EmptyState icon={History} title="No activity yet" />}
      {!!events?.length && (
        <div className="flex flex-col gap-6">
          {byDay(events.slice(0, 200)).map(([day, list]) => (
            <section key={day}>
              <h2 className="sticky top-0 z-10 mb-2 bg-canvas/90 py-1 text-[12px] font-medium uppercase tracking-[0.06em] text-faint backdrop-blur">{day}</h2>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-line">
                  {list.map((e, i) => {
                    const a = ACTIONS[e.action] ?? { icon: History, text: () => e.action.replaceAll("_", " ") };
                    const Icon = a.icon;
                    const system = !e.user.includes("@") || ["ingest_chat", "forget_chat", "ingest_error", "injection_blocked"].includes(e.action);
                    return (
                      <li key={i} className="flex items-center gap-3.5 px-5 py-3 transition-colors hover:bg-subtle/50">
                        <span className="relative shrink-0">
                          {system
                            ? <span className="flex size-8 items-center justify-center rounded-full bg-lavender"><span className="size-3.5 rounded-[4px] bg-lavender-ink" /></span>
                            : <Avatar name={e.user_name} size={32} />}
                          <span className={`absolute -right-1 -bottom-1 flex size-[18px] items-center justify-center rounded-full border-2 border-surface bg-surface shadow-sm ${a.tone ?? "text-muted"}`}>
                            <Icon className="size-3" strokeWidth={2.25} />
                          </span>
                        </span>
                        <p className="min-w-0 flex-1 text-[13.5px] leading-snug text-ink-2">
                          <span className="font-medium text-ink">{system ? "Mempact" : e.user_name}</span> <span className={a.tone}>{a.text(e)}</span>
                        </p>
                        <time className="shrink-0 text-[12px] tabular-nums text-faint" dateTime={e.ts} title={new Date(e.ts).toLocaleString()}>
                          {new Date(e.ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                        </time>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </Page>
  );
}

function byDay(events: ActivityEvent[]): [string, ActivityEvent[]][] {
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 864e5).toDateString();
  const groups = new Map<string, ActivityEvent[]>();
  for (const e of events) {
    const d = new Date(e.ts).toDateString();
    const label = d === today ? "Today" : d === yesterday ? "Yesterday" : new Date(e.ts).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
    groups.set(label, [...(groups.get(label) ?? []), e]);
  }
  return [...groups.entries()];
}
