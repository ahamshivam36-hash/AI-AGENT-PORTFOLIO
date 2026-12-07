import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[3px] text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'bg-enamel text-on-enamel border border-enamel hover:opacity-90',
        chalk:
          'bg-on-enamel text-spine border border-on-enamel hover:opacity-90 font-bold',
        outline:
          'border border-stone-strong bg-surface text-ink hover:bg-rail',
        ghost:
          'text-ink hover:bg-rail border border-transparent',
        enamelGhost:
          'text-on-enamel hover:bg-white/10 border border-white/25',
        refusal:
          'border border-refusal-border bg-refusal-bg text-refusal-ink hover:opacity-90',
        error:
          'border border-error-border bg-error-bg text-error-ink hover:opacity-90',
      },
      size: {
        default: 'min-h-[40px] px-4 py-2',
        sm: 'min-h-[34px] px-3 py-1.5 text-xs',
        lg: 'min-h-[44px] px-5 py-2.5 text-sm',
        icon: 'h-10 w-10 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
