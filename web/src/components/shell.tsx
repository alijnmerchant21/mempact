"use client";
import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  LayoutDashboard, Sparkles, Database, Plug, ShieldCheck, ListChecks, History, Share2, LogOut, Menu, X, Search, UserRound,
} from "lucide-react";
import { api, ApiError, session } from "@/lib/api";
import type { Person, Stats } from "@/lib/types";
import { Logo } from "@/components/logo";
import { Avatar, Kbd } from "@/components/ui/primitives";
import { CommandPalette } from "@/components/command";
import { cn } from "@/lib/utils";

const UserCtx = createContext<Person | null>(null);
export const useUser = () => useContext(UserCtx)!;

type NavItem = { href: string; label: string; icon: typeof Database; admin?: boolean; count?: "review" };
const NAV: { group: string; items: NavItem[] }[] = [
  { group: "", items: [
    { href: "/overview", label: "Overview", icon: LayoutDashboard, admin: true },
    { href: "/preview", label: "Claude preview", icon: Sparkles, admin: true },
  ] },
  { group: "Memory", items: [
    { href: "/memory", label: "Memory", icon: Database, admin: true },
    { href: "/review", label: "Review", icon: ListChecks, admin: true, count: "review" },
    { href: "/sources", label: "Sources", icon: Plug, admin: true },
    { href: "/guardrails", label: "Guardrails", icon: ShieldCheck, admin: true },
    { href: "/activity", label: "Activity", icon: History, admin: true },
  ] },
  { group: "You", items: [
    { href: "/me", label: "Learned from me", icon: UserRound },
    { href: "/sharing", label: "My sharing", icon: Share2 },
  ] },
];
const MEMBER_PATHS = ["/me", "/sharing"];
export const homeFor = (u: Person) => (u.is_admin ? "/overview" : "/me");

export function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<Person | null>(null);
  const [reviewCount, setReviewCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    if (!session.token) { router.replace("/sign-in"); return; }
    api<Person>("/api/me").then(setUser).catch((e: ApiError) => {
      if (e.status === 401) router.replace("/sign-in");
      else setOffline(e.message);
    });
  }, [router]);

  // Members only have their personal pages
  useEffect(() => {
    if (user && !user.is_admin && !MEMBER_PATHS.some((p) => onPath(pathname, p))) router.replace("/me");
  }, [user, pathname, router]);

  useEffect(() => {
    if (!user?.is_admin) return;
    const refresh = () => api<Stats>("/api/stats").then((s) => setReviewCount(s.review_waiting)).catch(() => {});
    refresh();
    window.addEventListener("mempact:review-changed", refresh);
    return () => window.removeEventListener("mempact:review-changed", refresh);
  }, [user, pathname]);

  if (offline) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-sm text-center">
          <p className="text-sm font-semibold text-ink">Mempact is offline</p>
          <p className="mt-1.5 text-sm text-muted">{offline}</p>
          <button onClick={() => location.reload()} className="mt-4 text-sm font-medium text-brand hover:underline">Try again</button>
        </div>
      </div>
    );
  }
  if (!user || (!user.is_admin && !MEMBER_PATHS.some((p) => onPath(pathname, p)))) return <div className="min-h-screen" />;

  const nav = (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {NAV.map((g) => {
        const items = g.items.filter((i) => !i.admin || user.is_admin);
        if (!items.length) return null;
        return (
          <div key={g.group || "main"}>
            {g.group && <div className="mb-1 px-2 text-[11px] font-medium uppercase tracking-[0.06em] text-faint">{g.group}</div>}
            <ul className="flex flex-col gap-0.5">
              {items.map((item) => {
                const active = onPath(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] transition-colors",
                        active ? "font-medium text-lavender-ink" : "text-ink-2 hover:bg-black/[0.035] hover:text-ink",
                      )}
                    >
                      {active && (
                        <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg border border-lavender-line bg-lavender" transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                      )}
                      <Icon className={cn("relative size-4", active ? "text-lavender-ink" : "text-muted")} strokeWidth={2} />
                      <span className="relative flex-1">{item.label}</span>
                      {item.count === "review" && !!reviewCount && (
                        <span className="relative rounded-full bg-rose px-1.5 py-px text-[11px] font-semibold text-rose-ink tabular-nums">{reviewCount}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="border-t border-line p-3">
      <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5">
        <Avatar name={user.name} size={30} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium text-ink">{user.name}</div>
          <div className="truncate text-xs text-muted">{user.is_admin ? "Admin" : user.role}</div>
        </div>
        <button
          onClick={() => { session.clear(); router.replace("/sign-in"); }}
          className="rounded-md p-1.5 text-muted transition-colors hover:bg-black/5 hover:text-ink"
          aria-label="Sign out" title="Switch person"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </div>
  );

  return (
    <UserCtx.Provider value={user}>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-line bg-canvas lg:flex">
          <div className="flex h-14 items-center justify-between px-5">
            <Logo />
          </div>
          <div className="mx-3 flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-2.5 py-2 shadow-card">
            <span className="flex size-7 items-center justify-center rounded-lg bg-sky text-[12px] font-bold text-sky-ink">Q</span>
            <div className="min-w-0 leading-tight">
              <div className="text-[13px] font-medium">Quillon</div>
              <div className="text-[11px] text-muted">{user.is_admin ? "Admin" : "Member"} · demo workspace</div>
            </div>
          </div>
          <button onClick={() => setPalette(true)} className="mx-3 mt-3 flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface/60 px-2.5 text-[13px] text-muted transition-colors hover:border-line-strong hover:text-ink">
            <Search className="size-3.5" /><span className="flex-1 text-left">{user.is_admin ? "Search or ask" : "Search"}</span><Kbd>⌘K</Kbd>
          </button>
          {nav}
          {footer}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-canvas/85 px-4 backdrop-blur lg:hidden">
            <Logo />
            <button onClick={() => setOpen(true)} className="rounded-md p-2 hover:bg-subtle" aria-label="Open menu"><Menu className="size-5" /></button>
          </header>
          {open && (
            <div className="fixed inset-0 z-50 lg:hidden">
              <div className="absolute inset-0 bg-ink/20" onClick={() => setOpen(false)} />
              <motion.aside initial={{ x: -260 }} animate={{ x: 0 }} className="absolute inset-y-0 left-0 flex w-[260px] flex-col border-r border-line bg-canvas">
                <div className="flex h-14 items-center justify-between px-4"><Logo /><button onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button></div>
                {nav}
                {footer}
              </motion.aside>
            </div>
          )}
          <main className="flex-1">{children}</main>
          <CommandPalette
            open={palette}
            setOpen={setPalette}
            canAsk={user.is_admin}
            commands={NAV.flatMap((g) => g.items.filter((i) => !i.admin || user.is_admin).map((i) => ({ label: i.label, href: i.href, icon: i.icon, group: g.group || "Go to" })))}
          />
        </div>
      </div>
    </UserCtx.Provider>
  );
}

export function Page({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
      className={cn("mx-auto w-full px-5 py-8 sm:px-8 lg:py-10", wide ? "max-w-[1180px]" : "max-w-[960px]")}
    >
      {children}
    </motion.div>
  );
}

/** True when pathname is href or a page under it. "/me" must not match "/memory". */
function onPath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}
