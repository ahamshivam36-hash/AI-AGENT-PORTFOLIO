import { KeyIcon } from '@heroicons/react/24/solid'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

interface BrandMarkProps {
  tone?: 'dark' | 'light'
  to?: string
  subtitle?: string
}

export function BrandMark({
  tone = 'light',
  to = '/',
  subtitle,
}: BrandMarkProps) {
  const isLight = tone === 'light'

  return (
    <Link
      to={to}
      className={cn(
        'group inline-flex items-center gap-2.5 rounded-lg py-0.5 pr-1 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2',
        isLight ? 'text-[#F4F7F5] focus-visible:outline-[#F4F7F5]' : 'text-[#10211C]',
      )}
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-lg border',
          isLight
            ? 'border-[#D19B38]/45 bg-[#0D2C25] text-[#E6B85C]'
            : 'border-[#11382F]/20 bg-[#11382F] text-[#E6B85C]',
        )}
      >
        <KeyIcon className="size-4 -rotate-45" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[15px] font-semibold tracking-tight">
          Review Summariser
        </span>
        {subtitle ? (
          <span
            className={cn(
              'mt-0.5 text-[11px] font-medium',
              isLight ? 'text-[#CBE0D6]' : 'text-[#4D625A]',
            )}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </Link>
  )
}
