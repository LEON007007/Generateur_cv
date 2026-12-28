import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

/**
 * Fenêtre modale accessible : role="dialog", fermeture par Échap ou clic sur le fond,
 * focus placé dans la fenêtre à l'ouverture puis rendu à l'élément d'origine.
 */
export default function AppDialog({ title, description, onClose, children, footer, size = 'sm', busy = false }) {
  const panelRef = useRef(null)
  const titleId = useRef(`dialog-${Math.random().toString(36).slice(2)}`).current

  useEffect(() => {
    const previous = document.activeElement
    const panel = panelRef.current
    const first = panel?.querySelector('[data-autofocus], input, textarea, select, button:not([data-dialog-close])')
    // La fenêtre s'ouvre en haut, même si le bouton choisi est tout en bas (voir un CV).
    ;(first || panel)?.focus({ preventScroll: true })

    const onKey = (event) => {
      if (event.key === 'Escape' && !busy) onClose?.()
      // Garde le focus dans la fenêtre (Tab / Maj+Tab)
      if (event.key === 'Tab' && panel) {
        const items = [...panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])')]
        if (!items.length) return
        const [firstItem, lastItem] = [items[0], items[items.length - 1]]
        if (event.shiftKey && document.activeElement === firstItem) { event.preventDefault(); lastItem.focus() }
        else if (!event.shiftKey && document.activeElement === lastItem) { event.preventDefault(); firstItem.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return createPortal(
    <div className="app-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose?.() }}>
      <div
        ref={panelRef}
        className={`app-dialog app-dialog--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="app-dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="app-dialog-close" data-dialog-close onClick={onClose} disabled={busy} aria-label="Fermer">
            <X size={22} strokeWidth={2.6} aria-hidden="true" />
          </button>
        </header>
        {description && <p className="app-dialog-description">{description}</p>}
        <div className="app-dialog-body">{children}</div>
        {footer && <footer className="app-dialog-footer">{footer}</footer>}
      </div>
    </div>,
    document.body
  )
}
