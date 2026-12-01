"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp, BadgeCheck, BookOpen, MessageCircle } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { Avatar } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const QUESTION = "What can I quote a new customer for Pro?";
const ANSWER = [
  { t: "Quote " }, { t: "€59 per seat per month", b: true }, { t: " for new customers from February 1, 2027" }, { c: 1 },
  { t: ". Existing customers keep €49 until renewal" }, { c: 2 }, { t: "." },
];
const FACTS = [
  { n: 1, t: "Pro is €59 per seat from Feb 1, 2027" },
  { n: 2, t: "Existing customers keep €49 until renewal" },
];
const LEN = ANSWER.reduce((a, p) => a + (p.c ? 1 : p.t!.length), 0);

// Timeline in ms. Three acts: Tom asks, Mempact adds context, Claude answers.
const TYPE_FROM = 400, SENT = 2300, MEMPACT = 2900, FACT_1 = 3600, FACT_2 = 4200, ADDED = 4900;
const ANSWER_FROM = 5700, ANSWER_TO = 9200, LOOP = 15000;
const STEPS = [
  { from: 0, label: "Tom asks his Claude" },
  { from: MEMPACT - 300, label: "Mempact adds checked facts" },
  { from: ANSWER_FROM, label: "Claude answers, with sources" },
];

export function HeroDemo() {
  const reduce = useReducedMotion();
  const [ms, setMs] = useState(reduce ? LOOP - 1 : 0);
  useEffect(() => {
    if (reduce) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => { setMs((now - start) % LOOP); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  const k = (a: number, b: number) => Math.min(1, Math.max(0, (ms - a) / (b - a)));
  const typed = QUESTION.slice(0, Math.round(QUESTION.length * k(TYPE_FROM, SENT - 300)));
  const sent = ms >= SENT;
  const step = STEPS.reduce((s, st, i) => (ms >= st.from ? i : s), 0);

  let n = Math.round(LEN * k(ANSWER_FROM, ANSWER_TO));
  const answer: React.ReactNode[] = [];
  ANSWER.forEach((p, i) => {
    if (n <= 0) return;
    if (p.c) { answer.push(<Cite key={i} n={p.c} />); n -= 1; return; }
    const s = p.t!.slice(0, n); n -= s.length;
    answer.push(p.b ? <b key={i} className="font-semibold text-ink">{s}</b> : <span key={i}>{s}</span>);
  });

  return (
    <div className="mx-auto w-full max-w-[560px]">
      <div className="mb-3 flex items-center justify-center gap-2 text-[12.5px] text-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-peach-line bg-peach px-2.5 py-1 font-medium text-peach-ink"><MessageCircle className="size-3.5" />Inside Tom&apos;s Claude</span>
        <span>No new app. Just better answers.</span>
      </div>
      <div className="rounded-[28px] bg-gradient-to-br from-peach via-claude-2 to-butter p-3 ring-1 ring-peach-line sm:p-4">
        {/* the Claude chat window: Claude's warm ivory, so it reads as a different app from the site */}
        <div className="overflow-hidden rounded-[20px] border border-claude-line bg-claude shadow-[0_28px_60px_-24px_rgb(162_79_23/0.35),0_2px_6px_rgb(28_25_23/0.06)]">
          <div className="flex h-11 items-center gap-2 border-b border-claude-line bg-claude-2 px-4">
            <span className="flex gap-1.5" aria-hidden><i className="size-2.5 rounded-full bg-[#f2a99a]" /><i className="size-2.5 rounded-full bg-[#f4d58d]" /><i className="size-2.5 rounded-full bg-[#a8dcb5]" /></span>
            <span className="ml-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink"><MessageCircle className="size-3.5 text-peach-ink" />Claude</span>
            <span className="truncate text-[12.5px] text-muted">· Tom&apos;s chat</span>
          </div>

          <div className="flex h-[470px] flex-col gap-3 overflow-hidden px-4 pt-4 sm:h-[380px]">
            {/* Tom's message */}
            <AnimatePresence>
              {sent && (
                <motion.div key="q" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex justify-end gap-2">
                  <div className="max-w-[80%] rounded-2xl rounded-br-md bg-sky px-3.5 py-2 text-[14px] text-sky-ink">{QUESTION}</div>
                  <Avatar name="Tom Okafor" size={26} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Mempact hands Claude the context: its own card, clearly not Claude */}
            <AnimatePresence>
              {ms >= MEMPACT && (
                <motion.div key="m" initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
                  className="rounded-2xl border border-lavender-line bg-lavender p-3 shadow-[0_6px_16px_-8px_rgb(90_70_184/0.35)]">
                  <div className="flex items-center gap-2 text-[12.5px] font-medium text-lavender-ink">
                    <LogoMark className="size-[18px]" />
                    {ms < ADDED ? <span>Mempact is checking your company&apos;s memory…</span> : <span>Mempact gave Claude 2 checked facts</span>}
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {FACTS.map((f, i) => (
                      <motion.div key={f.n} initial={false} animate={{ opacity: ms >= (i ? FACT_2 : FACT_1) ? 1 : 0, y: ms >= (i ? FACT_2 : FACT_1) ? 0 : 4 }}
                        className="flex items-center gap-2 rounded-xl bg-surface/90 px-2.5 py-1.5 text-[12.5px]">
                        <Cite n={f.n} />
                        <span className="min-w-0 flex-1 leading-snug text-ink">{f.t}</span>
                        <span className="hidden items-center gap-1 rounded-full bg-mint px-1.5 py-0.5 text-[10.5px] font-medium text-mint-ink sm:inline-flex"><BadgeCheck className="size-3" />Notion</span>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Claude: typing, then the answer */}
            <AnimatePresence mode="wait">
              {ms >= MEMPACT - 300 && ms < ANSWER_FROM && (
                <motion.div key="typing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2">
                  <ClaudeAvatar />
                  <span className="flex gap-1 rounded-2xl rounded-bl-md border border-claude-line bg-surface px-3 py-2.5" aria-label="Claude is typing">
                    {[0, 1, 2].map((d) => <motion.i key={d} className="size-1.5 rounded-full bg-faint" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: d * 0.15 }} />)}
                  </span>
                </motion.div>
              )}
              {ms >= ANSWER_FROM && (
                <motion.div key="answer" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2">
                  <ClaudeAvatar />
                  <p className="max-w-[85%] rounded-2xl rounded-bl-md border border-claude-line bg-surface px-3.5 py-2.5 text-[14px] leading-relaxed text-ink-2">
                    {answer}{ms < ANSWER_TO && <Caret />}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* input bar, so it reads as a chat */}
          <div className="border-t border-claude-line p-3">
            <div className="flex items-center gap-2 rounded-xl border border-claude-line bg-surface py-1.5 pl-3.5 pr-1.5">
              <span className={cn("min-w-0 flex-1 truncate text-[13.5px]", !sent && typed ? "text-ink" : "text-faint")}>
                {!sent && typed ? <>{typed}<Caret /></> : "Reply to Claude…"}
              </span>
              <span className={cn("flex size-7 items-center justify-center rounded-lg transition-colors", !sent && typed ? "bg-peach-ink text-white" : "bg-subtle text-faint")}><ArrowUp className="size-4" /></span>
            </div>
          </div>
        </div>
      </div>

      {/* the three acts, lit in sync */}
      <ol className="mt-4 grid grid-cols-3 gap-2">
        {STEPS.map((s, i) => (
          <li key={s.label} className={cn("rounded-2xl border px-3 py-2.5 transition-colors duration-500",
            i === step ? "border-lavender-line bg-lavender" : "border-line bg-surface")}>
            <span className={cn("flex size-5 items-center justify-center rounded-full text-[11px] font-semibold", i === step ? "bg-lavender-ink text-white" : "bg-subtle text-muted")}>{i + 1}</span>
            <span className={cn("mt-1.5 block text-[12.5px] leading-snug", i === step ? "font-medium text-lavender-ink" : "text-muted")}>{s.label}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[12px] text-faint"><BookOpen className="size-3.5" />Facts come from colleagues&apos; shared chats and are checked against your Notion wiki</p>
    </div>
  );
}

function ClaudeAvatar() {
  return <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-peach"><MessageCircle className="size-3.5 text-peach-ink" /></span>;
}
function Cite({ n }: { n: number }) {
  return <span className="relative -top-px mx-0.5 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-[5px] border border-lavender-line bg-lavender px-1 align-middle text-[10.5px] font-semibold text-lavender-ink">{n}</span>;
}
function Caret() {
  return <span className="ml-0.5 inline-block h-[14px] w-[1.5px] translate-y-[2px] animate-pulse bg-lavender-ink" />;
}
