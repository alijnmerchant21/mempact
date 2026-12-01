"use client";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-hover shadow-[0_1px_0_rgb(255_255_255/0.15)_inset,0_1px_2px_rgb(28_25_23/0.15)]",
  secondary: "bg-surface text-ink border border-line hover:bg-subtle hover:border-line-strong shadow-card",
  ghost: "text-ink-2 hover:bg-subtle hover:text-ink",
  danger: "bg-surface text-bad border border-line hover:bg-bad-soft hover:border-bad-line shadow-card",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-2.5 text-[13px] gap-1.5 rounded-lg",
  md: "h-9 px-3.5 text-sm gap-2 rounded-xl",
  lg: "h-11 px-5 text-[15px] gap-2 rounded-xl",
};

export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }>(
  function Button({ className, variant = "secondary", size = "md", ...props }, ref) {
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center font-medium whitespace-nowrap transition-[background,border,color,transform] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas cursor-pointer",
          variants[variant], sizes[size], className,
        )}
        {...props}
      />
    );
  },
);
