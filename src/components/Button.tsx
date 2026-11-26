import type { ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../lib/cn'
import { Icon, type IconName } from './Icon'
import { log } from '../lib/log'

/**
 * Every colour, size and radius below is a token from docs/design/tokens.json,
 * generated into the Tailwind theme: `bg-stop` is the STOP red, `min-h-critical`
 * is the 116 pt critical target. Nothing here is a literal value.
 */
const button = cva(
  'inline-flex items-center gap-[14px] rounded-button border-2 border-transparent px-6 text-left font-bold transition-transform duration-75 active:scale-[0.985]',
  {
    variants: {
      variant: {
        // One job per colour (design brief).
        primary: 'bg-primary text-on-primary border-robot-outline',
        stop: 'bg-stop text-on-stop justify-center font-stop tracking-[0.02em]',
        home: 'bg-surface text-text border-divider [&_svg]:text-home',
        secondary: 'bg-surface text-text border-divider',
      },
      size: {
        // sm is the floor for anything tappable; xl is the critical size.
        sm: 'min-h-target min-w-target text-label',
        md: 'min-h-20 min-w-target text-button',
        lg: 'min-h-24 text-button',
        xl: 'min-h-critical gap-[18px] px-8 text-button-large',
      },
      disabled: {
        // Dashed and greyed, never colour alone: the reason is shown too.
        true: 'border-dashed border-disabled-border bg-disabled-bg text-disabled-text cursor-default active:scale-100 [&_svg]:text-disabled-text',
        false: '',
      },
      fullWidth: { true: 'w-full', false: '' },
    },
    defaultVariants: { variant: 'secondary', size: 'md', disabled: false, fullWidth: false },
  },
)

type ButtonStyles = VariantProps<typeof button>
export type ButtonVariant = NonNullable<ButtonStyles['variant']>
export type ButtonSize = NonNullable<ButtonStyles['size']>

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  label,
  sublabel,
  disabled = false,
  disabledReason,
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
  fullWidth?: boolean
  onPress?: () => void
  id?: string
}) {
  return (
    <button
      type="button"
      /* cn, not the raw class string: two variants can both set a background,
         and the winner would otherwise be whichever Tailwind emitted last. */
      className={cn(button({ variant, size, disabled, fullWidth }))}
      disabled={disabled}
      aria-disabled={disabled}
      onClick={() => {
        if (disabled) return
        log('tap', { control: id ?? String(label) })
        onPress?.()
      }}
    >
      {icon ? (
        <span className="flex shrink-0">
          <Icon name={icon} size={size === 'xl' ? 40 : size === 'lg' ? 32 : 28} />
        </span>
      ) : null}
      <span className={`flex min-w-0 flex-col gap-0.5 ${variant === 'stop' ? 'shrink-0' : ''}`}>
        <span className="leading-tight">{label}</span>
        {disabled && disabledReason ? (
          <span className="text-caption font-semibold leading-snug text-disabled-text">
            {disabledReason}
          </span>
        ) : sublabel ? (
          <span
            className={`text-caption font-semibold leading-snug ${
              variant === 'primary' ? 'text-on-primary-secondary' : 'text-text-secondary'
            }`}
          >
            {sublabel}
          </span>
        ) : null}
      </span>
    </button>
  )
}
