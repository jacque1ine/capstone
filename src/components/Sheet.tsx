import type { ReactNode } from 'react'
import './Sheet.css'

/**
 * A sheet over the current screen: Save Home and floor confirmation.
 * STOP stays visible and live behind it, so a sheet never blocks stopping
 * the robot (hard rule: STOP works in 1 tap on every screen).
 */
export function Sheet({
  title,
  subtitle,
  children,
  footer,
  position = 'bottom',
}: {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
  position?: 'bottom' | 'centre'
}) {
  return (
    <div className={`sheet-layer sheet-${position}`} role="dialog" aria-modal="false" aria-label={title}>
      <div className="sheet">
        <div className="sheet-head">
          <div className="sheet-title">{title}</div>
          {subtitle ? <div className="sheet-subtitle">{subtitle}</div> : null}
        </div>
        <div className="sheet-body">{children}</div>
        {footer ? <div className="sheet-foot">{footer}</div> : null}
      </div>
    </div>
  )
}
