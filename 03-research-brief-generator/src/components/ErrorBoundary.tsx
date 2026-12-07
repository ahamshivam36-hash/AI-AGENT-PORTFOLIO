import * as React from "react";
import { ExclamationCircleIcon } from "@heroicons/react/16/solid";
import { Button } from "@/components/ui/button";

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "Unexpected application error.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="mx-auto max-w-lg px-4 py-16">
          <div className="rounded-md border border-[var(--rejected-border)] bg-[var(--surface)] p-6">
            <div className="flex items-center gap-2 text-[var(--rejected)] font-semibold">
              <ExclamationCircleIcon className="h-5 w-5" aria-hidden="true" />
              <span>Something went wrong</span>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-muted)]">{this.state.message}</p>
            <div className="mt-4">
              <Button type="button" onClick={() => window.location.reload()}>
                Reload page
              </Button>
            </div>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
