import { useEffect, useEffectEvent, useId, useRef, type ReactNode } from 'react'

interface DialogProps {
  open: boolean
  title: string
  /** Called on Escape too; set `open` to false here. */
  onClose: () => void
  /** Where focus goes on close when the element that opened the dialog is gone (it was deleted). */
  fallbackFocus?: () => HTMLElement | null
  /** Body and buttons. The first button gets focus, so put the safe choice first. */
  children: ReactNode
}

/**
 * Modal dialog on the native `<dialog>`: the rest of the page is inert while it is open, Escape
 * closes it, it is labelled by its title, and focus returns to what opened it.
 */
export function Dialog({ open, title, onClose, fallbackFocus, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const fallback = useEffectEvent(() => fallbackFocus?.() ?? null)

  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (!dialog.open) dialog.showModal()
    return () => {
      const active = document.activeElement
      const lost = !active || active === document.body || dialog.contains(active)
      if (dialog.open) dialog.close()
      if (lost) (opener?.isConnected ? opener : fallback())?.focus()
    }
  }, [open])

  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId}>{title}</h2>
      {open && children}
    </dialog>
  )
}
