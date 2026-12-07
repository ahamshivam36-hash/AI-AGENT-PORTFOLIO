import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/16/solid";
import type { VerifiedClaim } from "@shared/types";
import { ExhibitInspectorContent } from "@/components/ExhibitInspectorContent";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function ExhibitSheet({
  open,
  onOpenChange,
  claim,
  allClaims,
  onSelectClaim,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  claim: VerifiedClaim | null;
  allClaims: VerifiedClaim[];
  onSelectClaim: (claimId: string) => void;
}) {
  const currentIdx = claim ? allClaims.findIndex((c) => c.id === claim.id) : -1;
  const prevClaim = currentIdx > 0 ? allClaims[currentIdx - 1] : null;
  const nextClaim =
    currentIdx >= 0 && currentIdx < allClaims.length - 1 ? allClaims[currentIdx + 1] : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>
            {claim ? `Source Verification — Exhibit ${claim.exhibitCode}` : "Source Verification"}
          </SheetTitle>
          <SheetDescription>
            Inspect the verbatim quote, verification checks, and original link backing this figure.
          </SheetDescription>
        </SheetHeader>

        {allClaims.length > 1 && claim && (
          <div className="mt-4 flex items-center justify-between gap-2 border-y border-[var(--border)] py-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!prevClaim}
              onClick={() => prevClaim && onSelectClaim(prevClaim.id)}
            >
              <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
              <span>Previous</span>
            </Button>
            <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
              {currentIdx + 1} / {allClaims.length}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!nextClaim}
              onClick={() => nextClaim && onSelectClaim(nextClaim.id)}
            >
              <span>Next</span>
              <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )}

        <div className="mt-5">
          {claim && (
            <ExhibitInspectorContent
              claim={claim}
              allClaims={allClaims}
              onSelectClaim={onSelectClaim}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
