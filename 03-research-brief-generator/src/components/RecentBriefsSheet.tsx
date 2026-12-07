import * as React from "react";
import { TrashIcon } from "@heroicons/react/16/solid";
import type { ResearchBrief } from "@shared/types";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatShortDate } from "@/lib/utils";

export function RecentBriefsSheet({
  open,
  onOpenChange,
  briefs,
  onSelectBrief,
  onDeleteBrief,
  onClearAll,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  briefs: ResearchBrief[];
  onSelectBrief: (brief: ResearchBrief) => void;
  onDeleteBrief: (id: string) => void;
  onClearAll: () => void;
}) {
  const [confirmClear, setConfirmClear] = React.useState(false);

  React.useEffect(() => {
    if (!open) setConfirmClear(false);
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Recent briefs</SheetTitle>
          <SheetDescription>
            Saved in your browser’s local storage (up to 15 runs; no account required).
          </SheetDescription>
        </SheetHeader>

        {briefs.length === 0 ? (
          <p className="mt-6 text-sm text-[var(--ink-muted)]">
            No saved research briefs yet. Completed, partial, and insufficient-evidence runs save here automatically.
          </p>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-end gap-2">
              {confirmClear ? (
                <>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                  >
                    Confirm clear all
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmClear(false)}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmClear(true)}
                >
                  Clear all
                </Button>
              )}
            </div>

            <ul className="border-y border-[var(--border)] divide-y divide-[var(--border)]">
              {briefs.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 p-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectBrief(item);
                      onOpenChange(false);
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <div className="font-semibold text-sm text-[var(--ink)] group-hover:text-[var(--accent)] truncate">
                      {item.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)] tabular-nums">
                      <StatusBadge
                        status={
                          item.status === "partial"
                            ? "partial"
                            : item.status === "insufficient_evidence"
                              ? "insufficient"
                              : "verified"
                        }
                        labelOverride={
                          item.status === "complete" ? "Complete" : undefined
                        }
                      />
                      <span>{formatShortDate(item.generatedAt)}</span>
                      <span className="font-mono">
                        {item.metrics.verifiedClaimsCount} kept / {item.metrics.rejectedClaimsCount} dropped
                      </span>
                    </div>
                  </button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete brief ${item.title}`}
                    onClick={() => onDeleteBrief(item.id)}
                  >
                    <TrashIcon className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
