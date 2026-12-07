import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-tight whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral:
          "bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)]",
        high:
          "bg-[var(--sev-high-bg)] border-[var(--sev-high-border)] text-[var(--sev-high-text)]",
        medium:
          "bg-[var(--sev-med-bg)] border-[var(--sev-med-border)] text-[var(--sev-med-text)]",
        ok:
          "bg-[var(--sev-ok-bg)] border-[var(--sev-ok-border)] text-[var(--sev-ok-text)]",
        accent:
          "bg-[var(--accent-tint)] border-[var(--border-subtle)] text-[var(--accent-tint-text)]",
        llm:
          "bg-[var(--llm-bg)] border-[var(--llm-border)] text-[var(--llm-text)]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
