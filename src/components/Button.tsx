import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { log } from '../lib/log'
import './Button.css'

export type ButtonVariant = 'primary' | 'home' | 'stop' | 'secondary'
/** sm is the 64 pt floor for anything tappable; xl is the 116 pt critical size. */
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl'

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
  const classes = [
    'btn',
    `btn-${variant}`,
    `btn-${size}`,
    disabled ? 'btn-disabled' : '',
    fullWidth ? 'btn-full' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type="button"
      className={classes}
      disabled={disabled}
      aria-disabled={disabled}
      onClick={() => {
        if (disabled) return
        log('tap', { control: id ?? String(label) })
        onPress?.()
      }}
    >
      {icon ? (
        <span className="btn-icon">
          <Icon name={icon} size={size === 'xl' ? 40 : size === 'lg' ? 32 : 28} />
        </span>
      ) : null}
      <span className="btn-text">
        <span className="btn-label">{label}</span>
        {disabled && disabledReason ? (
          <span className="btn-sublabel">{disabledReason}</span>
        ) : sublabel ? (
          <span className="btn-sublabel">{sublabel}</span>
        ) : null}
      </span>
    </button>
  )
}
