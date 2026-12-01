"use client";
import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check } from "lucide-react";
import { api } from "@/lib/api";
import { STATIC_SITE, WAITLIST_EMAIL } from "@/lib/site";
import { cn } from "@/lib/utils";

export function WaitlistForm({ dark = false, className }: { dark?: boolean; className?: string }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (STATIC_SITE) {
      // No backend on the static site: hand the signup to the visitor's email app.
      const subject = encodeURIComponent("Mempact waitlist");
      const body = encodeURIComponent(`Please add me to the Mempact waitlist.\n\nWork email: ${email}`);
      window.location.href = `mailto:${WAITLIST_EMAIL}?subject=${subject}&body=${body}`;
      setMsg(`Your email app should open. If it doesn't, write to ${WAITLIST_EMAIL}.`);
      setState("done");
      return;
    }
    setState("busy");
    try {
      const r = await api<{ already: boolean }>("/api/waitlist", { method: "POST", body: JSON.stringify({ email }) });
      setMsg(r.already ? "You're already on the list. We'll be in touch." : "You're on the list. We'll email you when your spot opens.");
      setState("done");
    } catch (err: any) {
      setMsg(err.message);
      setState("error");
    }
  }

  return (
    <div className={cn("w-full max-w-[440px]", className)}>
      <AnimatePresence mode="wait" initial={false}>
        {state === "done" ? (
          <motion.p key="done" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn("flex min-h-12 items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm select-text", dark ? "border-white/15 bg-white/5 text-white" : "border-ok-line bg-ok-soft text-ok")}>
            <Check className="size-4 shrink-0" strokeWidth={2.5} />{msg}
          </motion.p>
        ) : (
          <motion.form key="form" exit={{ opacity: 0, y: -4 }} onSubmit={submit} className={cn("flex h-12 items-center gap-1.5 rounded-xl border p-1.5 pl-4 transition-colors", dark ? "border-white/15 bg-white/5 focus-within:border-white/35" : "border-line bg-surface shadow-pop focus-within:border-line-strong")}>
            <label htmlFor={id} className="sr-only">Work email</label>
            <input
              id={id}
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (state === "error") setState("idle"); }}
              placeholder="you@company.com"
              className={cn("min-w-0 flex-1 bg-transparent text-[15px] outline-none", dark ? "text-white placeholder:text-white/40" : "placeholder:text-faint")}
            />
            <button type="submit" disabled={state === "busy"} className="inline-flex h-full shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-medium text-white transition-colors hover:bg-brand-hover disabled:opacity-60">
              {state === "busy" ? "Joining" : "Join the waitlist"}<ArrowRight className="size-4" />
            </button>
          </motion.form>
        )}
      </AnimatePresence>
      {state === "error" && <p className={cn("mt-2 text-[13px]", dark ? "text-red-300" : "text-bad")} role="alert">{msg}</p>}
    </div>
  );
}
