import type { ReactNode } from 'react'
import { Dialog } from 'radix-ui'

/**
 * A sheet over the current screen: Save Home and floor confirmation.
 *
 * Built on Radix Dialog for the behaviour that is easy to get wrong and
 * invisible when it is right: Escape closes it, focus moves into the sheet and
 * returns to the trigger, and the title and description are announced. The
 * look is entirely ours, from the design tokens.
 *
 * modal={false} on purpose. A modal dialog makes everything underneath inert,
 * and STOP must work in 1 tap on every screen, sheet open or not. So the
 * scrim dims the screen to put the sheet first, and the STOP column is lifted
 * above the scrim and stays live. Dimming the map is also honest: while the
 * sheet is open the crew is answering a question, not reading the map.
 */
export function Sheet({
  title,
  description,
  children,
  footer,
  open,
  onClose,
  position = 'centre',
}: {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  open: boolean
  onClose: () => void
  position?: 'bottom' | 'centre'
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? null : onClose())} modal={false}>
      <Dialog.Portal>
        {/* The scrim covers the stage only, never the bars: STOP is a cell of
            the top bar and must stay lit and tappable while a sheet is open. */}
        <div
          className="fixed inset-x-0 z-40 bg-[rgb(17_24_39_/_0.42)]"
          style={{ top: 'var(--layout-top-bar)', bottom: 'var(--layout-bottom-bar)' }}
          onPointerDown={onClose}
        />
        <Dialog.Content
          className={`fixed z-45 flex flex-col gap-[22px] rounded-large-panel bg-surface p-7 shadow-[0_2px_4px_rgb(16_24_40_/_0.1),0_24px_64px_rgb(16_24_40_/_0.28)] ${
            position === 'centre'
              ? 'left-1/2 top-1/2 w-[min(760px,62vw)] -translate-x-1/2 -translate-y-1/2'
              : 'left-1/2 w-[min(900px,72vw)] -translate-x-1/2'
          }`}
          style={
            position === 'bottom'
              ? { bottom: 'calc(var(--layout-bottom-bar) + 20px)' }
              : undefined
          }
          onInteractOutside={(event) => event.preventDefault()}
        >
          <div className="flex flex-col gap-1.5">
            <Dialog.Title className="m-0 text-title font-bold leading-tight">{title}</Dialog.Title>
            {description ? (
              <Dialog.Description className="m-0 text-label font-semibold text-text-secondary">
                {description}
              </Dialog.Description>
            ) : null}
          </div>
          {/* A grid, so a set of choices reads as one set rather than loose boxes. */}
          <div className="grid grid-cols-1 gap-gap min-[900px]:grid-cols-2">{children}</div>
          {footer ? (
            <div className="-mt-1 flex justify-end border-t border-divider pt-[18px]">{footer}</div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
