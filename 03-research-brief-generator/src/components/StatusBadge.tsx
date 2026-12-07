import {
  CheckCircleIcon,
  ClockIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  ScaleIcon,
  XCircleIcon,
} from "@heroicons/react/16/solid";
import { cn } from "@/lib/utils";

export type BadgeStatus =
  | "verified"
  | "conflicting"
  | "rejected"
  | "partial"
  | "insufficient"
  | "rate_limited"
  | "error";

const STATUS_META: Record<
  BadgeStatus,
  {
    label: string;
    classes: string;
    Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  }
> = {
  verified: {
    label: "Verified",
    classes: "border-[var(--border)] bg-[var(--accent-tint)] text-[var(--accent)]",
    Icon: CheckCircleIcon,
  },
  conflicting: {
    label: "Conflict",
    classes: "border-[var(--conflict-border)] bg-[var(--conflict-tint)] text-[var(--conflict)]",
    Icon: ScaleIcon,
  },
  rejected: {
    label: "Rejected",
    classes: "border-[var(--rejected-border)] bg-[var(--rejected-tint)] text-[var(--rejected)]",
    Icon: XCircleIcon,
  },
  partial: {
    label: "Partial brief",
    classes: "border-[var(--conflict-border)] bg-[var(--conflict-tint)] text-[var(--conflict)]",
    Icon: ExclamationTriangleIcon,
  },
  insufficient: {
    label: "Insufficient evidence",
    classes: "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink)]",
    Icon: InformationCircleIcon,
  },
  rate_limited: {
    label: "Rate limited",
    classes: "border-[var(--conflict-border)] bg-[var(--conflict-tint)] text-[var(--conflict)]",
    Icon: ClockIcon,
  },
  error: {
    label: "Error",
    classes: "border-[var(--rejected-border)] bg-[var(--rejected-tint)] text-[var(--rejected)]",
    Icon: ExclamationCircleIcon,
  },
};

export function StatusBadge({
  status,
  labelOverride,
  className,
}: {
  status: BadgeStatus;
  labelOverride?: string;
  className?: string;
}) {
  const meta = STATUS_META[status];
  const Icon = meta.Icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-semibold leading-tight whitespace-nowrap",
        meta.classes,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{labelOverride ?? meta.label}</span>
    </span>
  );
}
