import { Link } from "react-router-dom";
import { ArrowLeftIcon } from "@heroicons/react/16/solid";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)]">
      <SiteHeader mode="landing" />
      <main id="main-content" className="flex-1 mx-auto max-w-lg px-4 py-20 text-center">
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-8 space-y-4">
          <h1 className="text-2xl font-semibold">Page not found</h1>
          <p className="text-sm text-[var(--ink-muted)]">
            The requested route does not exist in Research Brief Agent.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Button asChild variant="secondary">
              <Link to="/">
                <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
                <span>Back to overview</span>
              </Link>
            </Button>
            <Button asChild>
              <Link to="/research">Open research workspace</Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
