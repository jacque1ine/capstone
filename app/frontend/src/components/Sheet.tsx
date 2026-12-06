import type { ReactNode } from 'react'
import { Dialog } from 'radix-ui'

/** Keep the dialog non-modal so STOP remains available while the sheet is open. */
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
        <div className="fixed inset-x-0 top-top-bar bottom-bottom-bar z-40 bg-scrim" onPointerDown={onClose} />
        <Dialog.Content
          className={`fixed z-45 flex flex-col gap-5 rounded-large-panel bg-surface p-7 shadow-sheet ${
            position === 'centre'
              ? 'left-1/2 top-1/2 w-[min(760px,62vw)] -translate-x-1/2 -translate-y-1/2'
              : 'bottom-[calc(var(--spacing-bottom-bar)+1.25rem)] left-1/2 w-[min(900px,72vw)] -translate-x-1/2'
          }`}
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
          <div className="grid grid-cols-1 gap-gap min-[900px]:grid-cols-2">{children}</div>
          {footer ? (
            <div className="-mt-1 flex justify-end border-t border-divider pt-4">{footer}</div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
