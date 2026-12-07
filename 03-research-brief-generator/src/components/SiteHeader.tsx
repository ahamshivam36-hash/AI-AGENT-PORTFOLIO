import { Link } from "react-router-dom";
import {
  ArchiveBoxIcon,
  ArrowRightIcon,
  DocumentCheckIcon,
  MoonIcon,
  SunIcon,
} from "@heroicons/react/16/solid";
import { useTheme } from "@/components/ThemeProvider";
import { Button } from "@/components/ui/button";

export function SiteHeader({
  mode,
  recentCount = 0,
  onOpenRecent,
}: {
  mode: "landing" | "research";
  recentCount?: number;
  onOpenRecent?: () => void;
}) {
  const { theme, toggleTheme } = useTheme();

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <header className="no-print border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-semibold text-sm sm:text-base text-[var(--ink)] hover:text-[var(--accent)] transition-colors duration-150 shrink-0"
          >
            <DocumentCheckIcon
              className="h-5 w-5 text-[var(--accent)] shrink-0"
              aria-hidden="true"
            />
            <span>Research Brief Agent</span>
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-4">
            {mode === "landing" ? (
              <>
                <a
                  href="#how-it-works"
                  className="hidden sm:inline-block text-sm text-[var(--ink-muted)] hover:text-[var(--ink)] px-1.5 py-1"
                >
                  How it works
                </a>
                <a
                  href="#limitations"
                  className="hidden sm:inline-block text-sm text-[var(--ink-muted)] hover:text-[var(--ink)] px-1.5 py-1"
                >
                  Limitations
                </a>
              </>
            ) : (
              <>
                <Link
                  to="/"
                  className="hidden sm:inline-block text-sm text-[var(--ink-muted)] hover:text-[var(--ink)] px-1.5 py-1"
                >
                  Overview
                </Link>
                {onOpenRecent && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={onOpenRecent}
                    className="tabular-nums"
                  >
                    <ArchiveBoxIcon className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">Recent</span>
                    <span className="font-mono text-xs">({recentCount})</span>
                  </Button>
                )}
              </>
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? (
                <SunIcon className="h-5 w-5" aria-hidden="true" />
              ) : (
                <MoonIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>

            {mode === "landing" && (
              <Button asChild size="sm">
                <Link to="/research">
                  <span>Start research</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </nav>
        </div>
      </header>
    </>
  );
}
