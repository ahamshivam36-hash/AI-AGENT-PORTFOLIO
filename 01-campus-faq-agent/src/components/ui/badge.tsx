import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-xs font-semibold tabular-nums',
  {
    variants: {
      variant: {
        default: 'border-stone bg-rail text-ink',
        verified:
          'border-verified-border bg-verified-bg text-verified',
        refusal:
          'border-refusal-border bg-refusal-bg text-refusal-ink',
        error:
          'border-error-border bg-error-bg text-error-ink',
        enamel:
          'border-white/25 bg-white/10 text-on-enamel',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, className }))} {...props} />;
}
