"use client";
import { BadgeCheck, CircleDashed, Ban, XCircle, Flag, Loader2 } from "lucide-react";
import { cn, initials, avatarTone } from "@/lib/utils";
import type { FactStatus } from "@/lib/types";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-line bg-surface shadow-card", className)} {...props} />;
}

export type Tone = "lavender" | "peach" | "mint" | "sky" | "rose" | "butter";
/* Pastel fill, soft line and readable ink for each tone. Use one tone per idea. */
export const TONES: Record<Tone, { soft: string; strong: string; ink: string; tile: string }> = {
  lavender: { soft: "bg-lavender border-lavender-line", strong: "bg-lavender-2 border-lavender-line", ink: "text-lavender-ink", tile: "bg-lavender text-lavender-ink" },
  peach: { soft: "bg-peach border-peach-line", strong: "bg-peach-2 border-peach-line", ink: "text-peach-ink", tile: "bg-peach text-peach-ink" },
  mint: { soft: "bg-mint border-mint-line", strong: "bg-mint-2 border-mint-line", ink: "text-mint-ink", tile: "bg-mint text-mint-ink" },
  sky: { soft: "bg-sky border-sky-line", strong: "bg-sky-2 border-sky-line", ink: "text-sky-ink", tile: "bg-sky text-sky-ink" },
  rose: { soft: "bg-rose border-rose-line", strong: "bg-rose-2 border-rose-line", ink: "text-rose-ink", tile: "bg-rose text-rose-ink" },
  butter: { soft: "bg-butter border-butter-line", strong: "bg-butter-2 border-butter-line", ink: "text-butter-ink", tile: "bg-butter text-butter-ink" },
};

export function IconTile({ icon: Icon, tone, size = "md", className }: { icon: typeof BadgeCheck; tone: Tone; size?: "sm" | "md"; className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center", size === "sm" ? "size-8 rounded-xl" : "size-10 rounded-2xl", TONES[tone].tile, className)}>
      <Icon className={size === "sm" ? "size-4" : "size-[18px]"} />
    </span>
  );
}

export function Badge({ tone = "neutral", className, children }: { tone?: "neutral" | "ok" | "warn" | "bad" | "brand"; className?: string; children: React.ReactNode }) {
  const tones = {
    neutral: "bg-subtle text-ink-2 border-line",
    ok: "bg-ok-soft text-ok border-ok-line",
    warn: "bg-warn-soft text-warn border-warn-line",
    bad: "bg-bad-soft text-bad border-bad-line",
    brand: "bg-brand-soft text-brand border-brand-line",
  };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-medium leading-none whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

export const STATUS: Record<FactStatus, { label: string; tone: "ok" | "warn" | "bad" | "neutral"; icon: typeof BadgeCheck; hint: string }> = {
  verified: { label: "Verified", tone: "ok", icon: BadgeCheck, hint: "Matches the company wiki or was approved by an admin" },
  unreviewed: { label: "Unreviewed", tone: "warn", icon: CircleDashed, hint: "Not in the wiki yet. Waiting for an admin" },
  contradicts: { label: "Conflicts with wiki", tone: "bad", icon: Ban, hint: "The wiki says something different. Never used in answers" },
  rejected: { label: "Rejected", tone: "neutral", icon: XCircle, hint: "Rejected by an admin or replaced by a correction" },
};

export function StatusBadge({ status, flags = 0 }: { status: FactStatus; flags?: number }) {
  const s = STATUS[status] ?? STATUS.unreviewed;
  const Icon = s.icon;
  return (
    <span className="inline-flex items-center gap-1.5" title={s.hint}>
      <Badge tone={s.tone}><Icon className="size-3" strokeWidth={2.25} />{s.label}</Badge>
      {flags > 0 && <Badge tone="bad"><Flag className="size-3" strokeWidth={2.25} />{flags}</Badge>}
    </span>
  );
}

export function Avatar({ name, size = 28, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ring-black/5", avatarTone(name), className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 animate-spin text-muted", className)} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-subtle", className)} />;
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-surface px-1 font-mono text-[11px] text-muted shadow-card">{children}</kbd>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-ink">{title}</h1>
        {description && <p className="mt-1.5 max-w-xl text-[14.5px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }: { icon: typeof BadgeCheck; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-lavender-line bg-surface/60 px-6 py-16 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-lavender text-lavender-ink">
        <Icon className="size-5" />
      </div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {children && <p className="mt-1.5 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 disabled:opacity-50",
        checked ? "bg-brand" : "bg-line-strong",
      )}
    >
      <span className={cn("inline-block size-4 rounded-full bg-white shadow-sm transition-transform duration-200", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
    </button>
  );
}
