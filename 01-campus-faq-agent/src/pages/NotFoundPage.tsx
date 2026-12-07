import { Link } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
      <div className="max-w-md w-full border border-stone bg-surface overflow-hidden">
        <div className="bg-enamel text-on-enamel px-5 py-3 font-mono text-xs font-bold">
          404 · PAGE NOT FOUND
        </div>
        <div className="p-6 space-y-4">
          <h1 className="text-xl font-bold text-ink">
            That campus route does not exist
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Return to the Campus FAQ Agent overview or jump straight into the
            question workspace.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="default" size="sm">
              <Link to="/ask">Ask a question</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/">
                <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
                <span>Back to overview</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
