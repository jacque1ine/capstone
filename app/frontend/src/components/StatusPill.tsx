import { cva } from 'class-variance-authority'
import { Icon, type IconName } from './Icon'
import { cn } from '../lib/cn'

export type StatusTone = 'neutral' | 'ok' | 'warn' | 'bad'

const reading = cva('text-label font-bold leading-tight', {
  variants: {
    tone: {
      neutral: 'text-text',
      ok: 'text-text',
      warn: 'text-warn',
      bad: 'text-stop',
    },
  },
  defaultVariants: { tone: 'neutral' },
})

const glyph = cva('flex shrink-0', {
  variants: {
    tone: {
      neutral: 'text-text-tertiary',
      ok: 'text-ok',
      warn: 'text-warn',
      bad: 'text-stop',
    },
  },
  defaultVariants: { tone: 'neutral' },
})

export function StatusPill({
  icon,
  label,
  value,
  tone = 'neutral',
}: {
  icon: IconName
  /** What the reading is: shown above it, and read by VoiceOver. */
  label: string
  value: string
  tone?: StatusTone
}) {
  return (
    <div
      className="flex min-w-0 items-center gap-2.5 whitespace-nowrap"
      role="status"
      aria-label={`${label}: ${value}`}
    >
      <span className={cn(glyph({ tone }))}>
        <Icon name={icon} size={24} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-caption font-semibold uppercase tracking-wider text-text-secondary">
          {label}
        </span>
        <span className={cn(reading({ tone }))}>{value}</span>
      </span>
    </div>
  )
}

export function StatusCluster({ children }: { children: React.ReactNode }) {
  return <div className="flex shrink-0 items-center gap-7 pl-7 pr-2">{children}</div>
}
