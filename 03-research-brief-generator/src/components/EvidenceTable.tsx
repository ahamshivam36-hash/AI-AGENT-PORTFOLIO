import * as React from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/16/solid";
import type { ClaimStatus, VerifiedClaim } from "@shared/types";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, sourceTierLabel } from "@/lib/utils";

export function EvidenceTable({
  claims,
  onSelectClaim,
}: {
  claims: VerifiedClaim[];
  onSelectClaim: (claimId: string) => void;
}) {
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"all" | ClaimStatus>("all");

  const verifiedCount = claims.filter((c) => c.status === "verified").length;
  const conflictCount = claims.filter((c) => c.status === "conflicting").length;

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return claims.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.claim.toLowerCase().includes(q) ||
        item.value.toLowerCase().includes(q) ||
        item.publisher.toLowerCase().includes(q) ||
        item.geography.toLowerCase().includes(q) ||
        item.exhibitCode.toLowerCase().includes(q)
      );
    });
  }, [claims, search, statusFilter]);

  if (claims.length === 0) {
    return (
      <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--ink-muted)]">
        No verified claims passed code and semantic verification in this run. Check the Rejected claims tab to review dropped candidates.
      </div>
    );
  }

  return (
    <div className="rounded-md border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] p-4">
        <div className="relative flex-1 max-w-sm">
          <MagnifyingGlassIcon
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter claims, publishers, or exhibits..."
            aria-label="Filter verified evidence table"
            className="pl-9 h-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by verification status">
          {(
            [
              { key: "all", label: "All", count: claims.length },
              { key: "verified", label: "Verified", count: verifiedCount },
              { key: "conflicting", label: "Conflict", count: conflictCount },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatusFilter(item.key)}
              aria-pressed={statusFilter === item.key}
              className={cn(
                "min-h-8 rounded border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer",
                statusFilter === item.key
                  ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]"
                  : "border-[var(--border-control)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              )}
            >
              {item.label} ({item.count})
            </button>
          ))}
        </div>
      </div>

      {/* Desktop tabular view */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-muted)]">
              <th className="px-4 py-2.5">Exhibit</th>
              <th className="px-4 py-2.5">Claim</th>
              <th className="px-4 py-2.5">Value &amp; unit</th>
              <th className="px-4 py-2.5">Period</th>
              <th className="px-4 py-2.5">Geography</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Publisher</th>
              <th className="px-4 py-2.5 text-right">Proof</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {filtered.map((item) => (
              <tr
                key={item.id}
                className="hover:bg-[var(--surface-subtle)]/60 transition-colors"
              >
                <td className="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap">
                  Exhibit {item.exhibitCode}
                </td>
                <td className="px-4 py-3 max-w-xs text-[var(--ink)]">{item.claim}</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="font-semibold tabular-nums">{item.value}</div>
                  <div className="text-xs text-[var(--ink-muted)]">{item.unit}</div>
                </td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap">
                  {item.period || "—"}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--ink)]">{item.geography || "—"}</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <StatusBadge status={item.status} />
                </td>
                <td className="px-4 py-3 text-xs">
                  <div className="font-medium text-[var(--ink)]">{item.publisher}</div>
                  <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                    {sourceTierLabel(item.tier)}
                  </div>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onSelectClaim(item.id)}
                  >
                    Inspect
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked view (no overflow from 360px) */}
      <ul className="md:hidden divide-y divide-[var(--border)]">
        {filtered.map((item) => (
          <li key={item.id} className="p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold">Exhibit {item.exhibitCode}</span>
              <StatusBadge status={item.status} />
            </div>
            <p className="text-sm text-[var(--ink)]">{item.claim}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)] tabular-nums">
              <span>
                Value: <strong className="text-[var(--ink)]">{item.value}</strong> ({item.unit})
              </span>
              <span>Period: {item.period || "—"}</span>
              <span>Scope: {item.geography || "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-[var(--ink-muted)] truncate">{item.publisher}</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onSelectClaim(item.id)}
              >
                Inspect quote
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {filtered.length === 0 && (
        <div className="p-6 text-center text-sm text-[var(--ink-muted)]">
          No verified evidence rows match your current filter.
        </div>
      )}
    </div>
  );
}
