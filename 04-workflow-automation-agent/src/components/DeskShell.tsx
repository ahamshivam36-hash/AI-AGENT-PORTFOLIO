import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  MoonIcon,
  SunIcon,
  TableCellsIcon,
} from "@heroicons/react/24/outline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { HealthResponse } from "@shared/schema";

export function DeskShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { theme, toggleTheme } = useTheme();
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: HealthResponse | null) => {
        if (active && data?.ok) {
          setHealth(data);
        }
      })
      .catch(() => {
        // Offline or standalone render fallback
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[var(--accent-primary)] focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--accent-fg)]"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link
              to="/"
              className="flex items-center gap-2.5 text-sm font-semibold tracking-[-0.01em] text-[var(--text-primary)] no-underline"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--accent-fg)]">
                <TableCellsIcon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span>Exception Desk</span>
            </Link>

            <nav aria-label="Primary navigation" className="flex items-center gap-1">
              <Link
                to="/"
                aria-current={pathname === "/" ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium no-underline transition-colors duration-150",
                  pathname === "/"
                    ? "bg-[var(--accent-tint)] text-[var(--accent-tint-text)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                )}
              >
                Overview
              </Link>
              <Link
                to="/run"
                aria-current={pathname === "/run" ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium no-underline transition-colors duration-150",
                  pathname === "/run"
                    ? "bg-[var(--accent-tint)] text-[var(--accent-tint-text)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                )}
              >
                Run
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {health && (
              <Badge
                variant={health.groqConfigured ? "ok" : "neutral"}
                className="hidden sm:inline-flex"
                title={
                  health.groqConfigured
                    ? `Groq ${health.model} ready`
                    : "No GROQ_API_KEY configured; deterministic template fallback active"
                }
              >
                {health.groqConfigured
                  ? "Groq tool-calling active"
                  : "Template fallback mode"}
              </Badge>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
              }
              title={
                theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
              }
            >
              {theme === "dark" ? (
                <SunIcon className="h-5 w-5" aria-hidden="true" />
              ) : (
                <MoonIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">{children}</main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            Exception Desk · Rules evaluated in TypeScript · Budgets denominated in INR (₹)
          </p>
          <p className="font-mono-data">
            Groq openai/gpt-oss-120b · temp 0 · &lt;6,000 token budget
          </p>
        </div>
      </footer>
    </div>
  );
}
