import React from 'react';
import { ArrowPathIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { Button } from '@/components/ui/button';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message:
        error instanceof Error && error.message
          ? error.message
          : 'An unexpected rendering error occurred.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div
          role="alert"
          className="max-w-md w-full border border-error-border bg-surface overflow-hidden"
        >
          <div className="bg-error-band text-white px-5 py-3 font-mono text-xs font-bold flex items-center gap-2">
            <ExclamationTriangleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>INTERFACE ERROR</span>
          </div>
          <div className="p-6 space-y-4">
            <h1 className="text-xl font-bold text-ink">
              Something went wrong displaying this view
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed break-words">
              {this.state.message}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => window.location.reload()}
              >
                <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
                <span>Reload page</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  window.location.href = '/';
                }}
              >
                <span>Back to overview</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
