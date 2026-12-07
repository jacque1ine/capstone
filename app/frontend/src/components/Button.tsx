import type { ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../lib/cn'
import { Icon, type IconName } from './Icon'
import { log } from '../lib/log'

const button = cva(
  'inline-flex items-center gap-3.5 rounded-button border-2 border-transparent px-6 text-left font-bold transition-transform duration-75 active:scale-[0.985]',
  {
    variants: {
      variant: {
        // One job per colour (design brief).
        primary: 'bg-primary text-on-primary border-robot-outline',
        stop: 'bg-stop text-on-stop justify-center font-stop tracking-wide',
        home: 'bg-surface text-home border-home',
        secondary: 'bg-surface text-text border-divider',
      },
      size: {
        // sm is the floor for anything tappable; xl is the critical size.
        sm: 'min-h-target min-w-target text-label',
        md: 'min-h-20 min-w-target text-button',
        lg: 'min-h-24 text-button',
        xl: 'min-h-critical gap-4 px-8 text-button-large',
        // The bottom bar's actions: one height across the bar, narrow enough
        // that a long reason wraps under the label instead of spilling out.
        bar: 'h-critical px-4 text-label',
      },
      pressed: {
        // A toggle that is on: the same tint as the Following chip it replaced.
        true: 'border-warn bg-follow-bg text-follow-text',
        false: '',
      },
      disabled: {
        // Dashed and greyed, never colour alone: the reason is shown too.
        true: 'border-dashed border-disabled-border bg-disabled-bg text-disabled-text cursor-default active:scale-100 [&_svg]:text-disabled-text',
        false: '',
      },
      fullWidth: { true: 'w-full', false: '' },
    },
    defaultVariants: { variant: 'secondary', size: 'md', pressed: false, disabled: false, fullWidth: false },
  },
)

type ButtonStyles = VariantProps<typeof button>
export type ButtonVariant = NonNullable<ButtonStyles['variant']>
export type ButtonSize = NonNullable<ButtonStyles['size']>

const ICON_SIZE: Record<ButtonSize, number> = { sm: 28, md: 28, lg: 32, xl: 40, bar: 24 }

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  label,
  sublabel,
  disabled = false,
  disabledReason,
  pressed,
  fullWidth = false,
  onPress,
  id,
}: {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  label: ReactNode
  sublabel?: ReactNode
  disabled?: boolean
  /** Shown instead of the sublabel when disabled, so colour is never the only signal. */
  disabledReason?: string
  /** Set for a toggle: on or off. Left out, the button is not a toggle. */
  pressed?: boolean
  fullWidth?: boolean
  onPress?: () => void
  id?: string
}) {
  const secondaryText = disabled
    ? 'text-disabled-text'
    : pressed
      ? 'text-follow-text'
      : variant === 'primary'
        ? 'text-on-primary-secondary'
        : variant === 'home'
          ? 'text-home'
          : 'text-text-secondary'

  return (
    <button
      type="button"
      className={cn(button({ variant, size, pressed: pressed ?? false, disabled, fullWidth }))}
      disabled={disabled}
      aria-disabled={disabled}
      aria-pressed={pressed}
      data-control={id}
      onClick={() => {
        if (disabled) return
        log('tap', { control: id ?? String(label) })
        onPress?.()
      }}
    >
      {icon ? (
        <span className="flex shrink-0">
          <Icon name={icon} size={ICON_SIZE[size]} />
        </span>
      ) : null}
      <span className={`flex min-w-0 flex-col gap-0.5 ${variant === 'stop' ? 'shrink-0' : ''}`}>
        {/* The label never wraps, so the button is never narrower than it. */}
        <span className="whitespace-nowrap leading-tight">{label}</span>
        {disabled && disabledReason ? (
          <span className={`text-caption font-semibold leading-snug ${secondaryText}`}>{disabledReason}</span>
        ) : sublabel ? (
          <span className={`text-caption font-semibold leading-snug ${secondaryText}`}>{sublabel}</span>
        ) : null}
      </span>
    </button>
  )
}
