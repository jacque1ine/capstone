import { useState, type ReactNode } from 'react'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'
import { NavBar } from './NavBar'
import { store } from '../state/store'

/**
 * The frame every screen is laid out in.
 *
 * One top bar, one docked rail, one bottom bar, and the stage between them.
 * Nothing floats: there are three surfaces, divided by hairlines, and every
 * control belongs to one of them. A screen fills the slots; it cannot place
 * anything of its own at an arbitrary corner, which is what let the old
 * layout drift into a pile of loose panels that landed on each other.
 *
 * STOP is the first cell of the top bar, flush into the corner, drawn here
 * and nowhere else. It is the same 240 x 116 cell on every screen, it is the
 * only thing on screen that is not on a white surface, and no screen can move
 * it, cover it or forget it.
 */
export function AppShell({
  context,
  contextTone = 'surface',
  status,
  rail,
  action,
  control,
  nav = true,
  children,
}: {
  /** Top bar, left of the status: the scan and END SCAN, or the readout. */
  context?: ReactNode
  contextTone?: 'surface' | 'alert'
  /** Top bar, right: the status cluster, in the same place on every screen. */
  status: ReactNode
  /** The docked left rail. Left out, the stage runs to the left edge. */
  rail?: ReactNode
  /** Bottom bar, left: what the robot does next. */
  action?: ReactNode
  /** Bottom bar, right: speed and the joystick, under the right thumb. */
  control?: ReactNode
  nav?: boolean
  /** The stage: the map, or the camera. */
  children: ReactNode
}) {
  return (
    <div className="flex size-full flex-col bg-map-background">
      {/* --- Top bar --------------------------------------------------- */}
      <header className="flex h-top-bar shrink-0 items-stretch border-b border-divider bg-surface">
        <StopCell />
        <div
          className={`flex min-w-0 flex-1 items-center gap-4 border-r border-divider px-7 ${
            contextTone === 'alert' ? 'bg-stop text-on-stop' : ''
          }`}
        >
          {context}
        </div>
        <div className="flex shrink-0 items-stretch">{status}</div>
      </header>

      {/* --- Rail + stage ----------------------------------------------- */}
      <div className="flex min-h-0 flex-1">
        {rail ? (
          <aside className="flex w-rail shrink-0 flex-col items-center gap-gap border-r border-divider bg-surface px-2 py-3">
            {rail}
          </aside>
        ) : null}
        <main className="relative flex min-w-0 flex-1 flex-col bg-map-background">{children}</main>
      </div>

      {/* --- Bottom bar ---------------------------------------------------
          Left out entirely when there is nothing in it, rather than left as an
          empty white strip: before a scan there is nowhere to go and nothing
          to do with the robot. */}
      {nav || action || control ? (
        <footer className="flex h-bottom-bar shrink-0 items-center justify-between gap-4 border-t border-divider bg-surface px-4 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-gap">{action}</div>
          {nav ? <NavBar /> : null}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-gap">{control}</div>
        </footer>
      ) : null}
    </div>
  )
}

/**
 * STOP. A cell of the top bar, in the corner, on every screen.
 *
 * Why the top-left corner: a corner is the fastest thing to hit without
 * looking, because the two screen edges stop the finger for you, and the top
 * band is the one place no hand rests while driving, so it cannot be knocked
 * by accident. See STOP_ZONE's note in src/config/layout.ts.
 */
function StopCell() {
  const [inert, setInert] = useState(false)

  return (
    <div className="relative w-stop-cell shrink-0 [&_button]:size-full [&_button]:rounded-none [&_button]:border-0">
      <Button
        variant="stop"
        size="xl"
        icon="stop"
        label="STOP"
        id="stop"
        onPress={() => {
          store.stopRobot()
          // STOP keeps its place and its colour whatever the source — the
          // hand must find it without thinking. But on a recording there is
          // nothing on the other end, and the press must not look like it
          // stopped something.
          if (!store.capabilities().canDrive) {
            setInert(true)
            window.setTimeout(() => setInert(false), 2600)
          }
        }}
      />
      {inert ? (
        <div className="absolute left-0 top-full z-100 mt-2 w-80 rounded-panel bg-stop px-4 py-3 text-caption font-bold text-on-stop shadow-floating">
          Nothing to stop: {store.capabilities().label} has no robot on the other end.
        </div>
      ) : null}
    </div>
  )
}

/** A title and a line under it, used in the top bar and on the Ready stage. */
export function BarTitle({
  title,
  subtitle,
  tone = 'surface',
}: {
  title: ReactNode
  subtitle?: ReactNode
  tone?: 'surface' | 'alert'
}) {
  // The title keeps its width: a scan's elapsed time cut to "Scan · …" tells
  // the crew nothing, so anything else in the bar shrinks before it does.
  return (
    <div className="shrink-0">
      <div className="whitespace-nowrap text-bar-title font-bold leading-tight">{title}</div>
      {subtitle ? (
        <div
          className={`mt-0.5 whitespace-nowrap text-caption font-semibold ${
            tone === 'alert' ? 'text-on-stop opacity-95' : 'text-text-secondary'
          }`}
        >
          {subtitle}
        </div>
      ) : null}
    </div>
  )
}

/**
 * A bar button: the full height of the bottom bar's content, so the bar reads
 * as one row of controls rather than buttons of assorted sizes sitting in it.
 */
export function BarAction({
  icon,
  label,
  sublabel,
  tone = 'secondary',
  disabled = false,
  onPress,
  id,
}: {
  icon: IconName
  label: string
  sublabel?: string
  tone?: 'secondary' | 'home' | 'primary'
  disabled?: boolean
  onPress?: () => void
  id?: string
}) {
  const look = disabled
    ? 'border-dashed border-disabled-border bg-disabled-bg text-disabled-text'
    : tone === 'home'
      ? 'border-home bg-surface text-home'
      : tone === 'primary'
        ? 'border-robot-outline bg-primary text-on-primary'
        : 'border-divider bg-surface text-text'

  return (
    <button
      type="button"
      className={`flex h-critical min-w-0 items-center gap-3.5 whitespace-nowrap rounded-button border-2 px-4 text-left text-label font-bold ${look}`}
      disabled={disabled}
      aria-disabled={disabled}
      onClick={() => !disabled && onPress?.()}
      data-control={id}
    >
      <Icon name={icon} size={24} />
      <span className="flex min-w-0 flex-col">
        {label}
        {sublabel ? (
          <span className={`text-caption font-semibold ${disabled ? '' : 'opacity-80'}`}>{sublabel}</span>
        ) : null}
      </span>
    </button>
  )
}
