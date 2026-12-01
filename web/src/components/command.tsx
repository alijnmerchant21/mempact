"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CornerDownLeft, Search, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/ui/primitives";

export type Command = { label: string; href: string; icon: typeof Search; group: string };
export const ASK_KEY = "mempact.pending-question";

export function CommandPalette({ commands, open, setOpen, canAsk = true }: { commands: Command[]; open: boolean; setOpen: (v: boolean) => void; canAsk?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(!open); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const items = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const nav = commands.filter((c) => words.every((w) => c.label.toLowerCase().includes(w)));
    const ask = q.trim() && canAsk ? [{ label: `Ask Claude: “${q.trim()}”`, href: "/preview", icon: Sparkles, group: "Ask", ask: q.trim() }] : [];
    return [...ask, ...nav] as (Command & { ask?: string })[];
  }, [q, commands, canAsk]);

  function run(item: (typeof items)[number]) {
    if (item.ask) { try { sessionStorage.setItem(ASK_KEY, item.ask); } catch {} }
    setOpen(false);
    setQ("");
    router.push(item.href);
    if (item.ask) window.dispatchEvent(new Event(ASK_KEY));
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[14vh]">
          <motion.div className="absolute inset-0 bg-ink/15 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.div
            role="dialog"
            aria-label="Command menu"
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 520, damping: 38 }}
            onAnimationComplete={() => input.current?.focus()}
            className="relative w-full max-w-[560px] overflow-hidden rounded-xl border border-line bg-surface shadow-pop"
          >
            <div className="flex items-center gap-2.5 border-b border-line px-4">
              <Search className="size-4 text-faint" />
              <input
                ref={input}
                autoFocus
                value={q}
                onChange={(e) => { setQ(e.target.value); setActive(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                  if (e.key === "Enter" && items[active]) run(items[active]);
                  if (e.key === "Escape") setOpen(false);
                }}
                placeholder={canAsk ? "Jump to a page or ask Claude" : "Jump to a page"}
                aria-label="Search commands"
                className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
              />
              <Kbd>esc</Kbd>
            </div>
            <ul className="max-h-[340px] overflow-y-auto p-1.5">
              {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No matches</li>}
              {items.map((item, i) => (
                <li key={item.label}>
                  <button
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(item)}
                    className={cn("flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm", i === active ? "bg-subtle text-ink" : "text-ink-2")}
                  >
                    <item.icon className={cn("size-4", item.ask ? "text-brand" : "text-muted")} />
                    <span className="flex-1 truncate">{item.label}</span>
                    <span className="text-[12px] text-faint">{item.group}</span>
                    {i === active && (item.ask ? <CornerDownLeft className="size-3.5 text-faint" /> : <ArrowRight className="size-3.5 text-faint" />)}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
