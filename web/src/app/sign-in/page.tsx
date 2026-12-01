"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowRight, BadgeCheck, Check, ShieldCheck } from "lucide-react";
import { api, session } from "@/lib/api";
import type { Person } from "@/lib/types";
import { Logo } from "@/components/logo";
import { homeFor } from "@/components/shell";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export default function SignIn() {
  const router = useRouter();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ people: Person[] }>("/api/people").then((r) => setPeople(r.people)).catch((e) => setError(e.message));
  }, []);

  async function go() {
    if (!picked) return;
    setBusy(true);
    try {
      const r = await api<{ token: string; user: Person }>("/api/session", { method: "POST", body: JSON.stringify({ email: picked }) });
      session.save(r.token, r.user);
      router.replace(homeFor(r.user));
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" aria-label="Mempact home"><Logo /></Link>
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-12">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: "easeOut" }}>
            <span className="inline-flex items-center rounded-full bg-sky px-2.5 py-1 text-[12px] font-medium text-sky-ink">Demo workspace</span>
            <h1 className="mt-4 text-[30px] font-semibold tracking-[-0.03em]">Sign in to Quillon</h1>
            <p className="mt-2 text-[15px] text-muted">Pick a person. Maria is the admin.</p>
          </motion.div>

          <div className="mt-8 flex flex-col gap-1.5" role="radiogroup" aria-label="People">
            {!people && !error && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[62px] rounded-2xl" />)}
            {people?.map((p, i) => (
              <motion.button
                key={p.email}
                role="radio"
                aria-checked={picked === p.email}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 + i * 0.04, duration: 0.3 }}
                onClick={() => setPicked(p.email)}
                onDoubleClick={() => { setPicked(p.email); setTimeout(go, 0); }}
                className={cn(
                  "group flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all duration-150",
                  picked === p.email ? "border-lavender-line bg-lavender ring-1 ring-lavender-ink/30" : "border-line bg-surface shadow-card hover:border-lavender-line hover:bg-lavender/40",
                )}
              >
                <Avatar name={p.name} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-medium text-ink">
                    {p.name}
                    {p.is_admin && <Badge tone="brand">Admin</Badge>}
                  </span>
                  <span className="block truncate text-[13px] text-muted">{p.role}</span>
                </span>
                <span className={cn("flex size-5 items-center justify-center rounded-full border transition-all", picked === p.email ? "border-lavender-ink bg-lavender-ink text-white" : "border-line-strong")}>
                  {picked === p.email && <Check className="size-3" strokeWidth={3} />}
                </span>
              </motion.button>
            ))}
          </div>

          {error && <p className="mt-4 rounded-lg border border-bad-line bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}

          <Button variant="primary" size="lg" className="mt-6 w-full" disabled={!picked || busy} onClick={go}>
            {busy ? "Signing in" : "Continue"} <ArrowRight className="size-4" />
          </Button>
          <p className="mt-4 text-center text-xs text-faint">Real sign-in with your identity provider comes later.</p>
        </div>
      </div>

      <div className="relative hidden overflow-hidden bg-gradient-to-br from-lavender via-sky to-mint lg:block">
        <div className="relative flex h-full flex-col justify-center px-14">
          <p className="max-w-md text-[34px] font-semibold leading-tight tracking-[-0.03em] text-ink" style={{ textWrap: "balance" }}>
            What one person figures out, every Claude knows.
          </p>
          <div className="relative mt-12 h-[260px] max-w-md">
            <FloatCard className="left-0 top-0" delay={0.2}>
              <div className="flex items-center gap-2 text-xs text-muted"><Avatar name="Maria Lopez" size={20} /> Maria shared a decision</div>
              <p className="mt-2 text-sm font-medium">Pro goes to €59 per seat from Feb 1, 2027</p>
              <div className="mt-2.5"><Badge tone="ok"><BadgeCheck className="size-3" />Verified against Notion</Badge></div>
            </FloatCard>
            <FloatCard className="left-16 top-[128px]" delay={0.45}>
              <div className="flex items-center gap-2 text-xs text-muted"><Avatar name="Tom Okafor" size={20} /> Tom asks Claude, two weeks later</div>
              <p className="mt-2 text-sm font-medium">&ldquo;What can I quote a new Pro customer?&rdquo;</p>
              <p className="mt-1.5 text-[13px] text-ink-2">€59 per seat from February 1. Existing customers keep €49 until renewal.</p>
              <div className="mt-2.5"><span className="inline-flex items-center gap-1 rounded-full bg-lavender px-2 py-0.5 text-[11.5px] font-medium text-lavender-ink"><ShieldCheck className="size-3" />Context from Mempact</span></div>
            </FloatCard>
          </div>
        </div>
      </div>
    </div>
  );
}

function FloatCard({ children, className, delay }: { children: React.ReactNode; className?: string; delay: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, type: "spring", stiffness: 200, damping: 24 }}
      className={cn("absolute w-[320px] rounded-2xl border border-white/80 bg-surface/95 p-4 shadow-pop backdrop-blur", className)}
    >
      {children}
    </motion.div>
  );
}
