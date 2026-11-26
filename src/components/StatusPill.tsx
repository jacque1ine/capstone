import { cva } from 'class-variance-authority'
import { cn } from '../lib/cn'
import { Icon, type IconName } from './Icon'

export type StatusTone = 'neutral' | 'ok' | 'warn' | 'bad'

const pill = cva(
  'flex h-full min-h-target items-center gap-[9px] whitespace-nowrap px-[18px] text-label font-bold not-first:border-l not-first:border-divider',
  {
    variants: {
      tone: {
        neutral: 'text-text [&_svg]:text-text-tertiary',
        ok: 'text-text [&_svg]:text-ok',
        warn: 'text-warn [&_svg]:text-warn',
        bad: 'bg-stop text-on-stop [&_svg]:text-on-stop',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)

/**
 * One item in the status cluster. Colour is never the only signal: every tone
 * also carries a word ("Strong", "78%", "No signal").
 */
export function StatusPill({
  icon,
  label,
  value,
  tone = 'neutral',
}: {
  icon: IconName
  /** Spoken name, read by VoiceOver, not shown. */
  label: string
  value: string
  tone?: StatusTone
}) {
  return (
    <div className={cn(pill({ tone }))} role="status" aria-label={`${label}: ${value}`}>
      <span className="flex">
        <Icon name={icon} size={24} />
      </span>
      <span>{value}</span>
    </div>
  )
}

/**
 * The cluster: cells of the top bar, divided by hairlines. It is part of the
 * bar, not a card sitting on it, so it has no radius and no shadow.
 */
export function StatusCluster({ children }: { children: React.ReactNode }) {
  return <div className="flex shrink-0 items-stretch">{children}</div>
}
