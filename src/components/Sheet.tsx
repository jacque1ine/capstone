import type { ReactNode } from 'react'
import { Dialog } from 'radix-ui'
import './Sheet.css'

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
        {/* Our own scrim, not Dialog.Overlay: the overlay would sit over the
            STOP column too, and STOP must stay reachable. */}
        <div className="sheet-scrim" onPointerDown={onClose} />
        <Dialog.Content
          className={`sheet sheet-${position}`}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <div className="sheet-head">
            <Dialog.Title className="sheet-title">{title}</Dialog.Title>
            {description ? (
              <Dialog.Description className="sheet-description">{description}</Dialog.Description>
            ) : null}
          </div>
          <div className="sheet-body">{children}</div>
          {footer ? <div className="sheet-foot">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
