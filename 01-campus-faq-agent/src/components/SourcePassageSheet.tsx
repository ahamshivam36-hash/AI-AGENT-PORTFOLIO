import { useEffect, useState } from 'react';
import {
  CheckIcon,
  ClipboardDocumentIcon,
  DocumentTextIcon,
} from '@heroicons/react/24/outline';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

export interface PassageInspectionTarget {
  chunkId: string;
  docCode: string;
  fileName: string;
  docTitle: string;
  fileType: 'md' | 'txt' | 'pdf';
  sectionTitle: string;
  pageNumber: number;
  score: number;
  text: string;
  cited: boolean;
}

interface SourcePassageSheetProps {
  target: PassageInspectionTarget | null;
  onOpenChange: (open: boolean) => void;
}

export function SourcePassageSheet({
  target,
  onOpenChange,
}: SourcePassageSheetProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [target?.chunkId]);

  const handleCopy = async () => {
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  return (
    <Sheet open={Boolean(target)} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="p-0 flex flex-col">
        {target ? (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <Badge variant="enamel" className="font-mono">
                  {target.chunkId}
                </Badge>
                <Badge variant="enamel" className="font-mono">
                  Score {target.score.toFixed(2)}
                </Badge>
                <Badge variant="enamel">
                  {target.cited ? 'Cited in answer' : 'Retrieved chunk'}
                </Badge>
              </div>
              <SheetTitle>{target.docTitle}</SheetTitle>
              <SheetDescription className="font-mono">
                {target.fileName} · Page {target.pageNumber}
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <dl className="grid grid-cols-2 gap-3 border border-stone bg-rail p-3.5 text-xs">
                <div>
                  <dt className="text-ink-muted font-medium">Document code</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-ink">
                    {target.docCode} ({target.fileType.toUpperCase()})
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted font-medium">Page number</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-ink">
                    Page {target.pageNumber}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-ink-muted font-medium">Section heading</dt>
                  <dd className="mt-0.5 font-semibold text-ink break-words [overflow-wrap:anywhere]">
                    {target.sectionTitle}
                  </dd>
                </div>
              </dl>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
                    <DocumentTextIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Exact indexed passage</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopy}
                  >
                    {copied ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <ClipboardDocumentIcon
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>Copy excerpt</span>
                      </>
                    )}
                  </Button>
                </div>

                <div className="border border-stone bg-canvas p-4 text-[15px] leading-relaxed text-ink whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-w-[66ch]">
                  {target.text}
                </div>
              </div>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
