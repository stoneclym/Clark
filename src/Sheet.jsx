import { useState, useEffect, useRef } from 'react'
import { useReducedMotion } from './lib/motionPrefs.js'
import { sheetOpened, sheetClosed } from './lib/sheetStack.js'

const SWIPE_THRESHOLD = 48
const VELOCITY_THRESHOLD = 0.5 // px/ms flick — closes even short of the distance threshold
const RUBBER_BAND = 0.25 // resistance when dragging past the sheet's resting position
const CLOSE_ANIM_MS = 280

/**
 * Shared bottom sheet — scrim + slide-up glass panel with velocity-aware
 * swipe-down and tap-outside dismiss.
 *
 * The panel floats 8px in from the screen edges with 48px corners (the
 * iPhone's 56px screen radius minus the 8px inset).
 *
 * variant="peek": content-height sheet, up to ~75% of the screen.
 * variant="full": fills the screen below the status bar.
 * keepMounted: never unmount children on close (Ask Clark's conversation).
 * flush: child owns its own header/scroll/footer layout.
 * dragHandleOnly: only the grabber row starts a swipe (for sheets whose
 *   content scrolls, so a scroll never turns into a dismiss).
 */
export default function Sheet({ open, onClose, variant = 'peek', children, ariaLabel, keepMounted = false, flush = false, dragHandleOnly = false }) {
  const reducedMotion = useReducedMotion()
  const [rendered, setRendered] = useState(open)
  const [entered, setEntered] = useState(false)
  const drag = useRef(null) // { y, t }
  const [dragY, setDragY] = useState(0)

  useEffect(() => {
    if (open) {
      sheetOpened()
      setRendered(true)
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => setEntered(true))
      })
      return () => { cancelAnimationFrame(raf1); sheetClosed() }
    }
    setEntered(false)
    if (keepMounted) return
    const t = setTimeout(() => setRendered(false), CLOSE_ANIM_MS)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!rendered) return null

  const isFull = variant === 'full'

  const onTouchStart = (e) => {
    if (reducedMotion) return
    drag.current = { y: e.touches[0].clientY, t: Date.now() }
  }
  const onTouchMove = (e) => {
    if (!drag.current) return
    const dy = e.touches[0].clientY - drag.current.y
    setDragY(dy > 0 ? dy : dy * RUBBER_BAND)
  }
  const onTouchEnd = (e) => {
    if (!drag.current) return
    const dy = e.changedTouches[0].clientY - drag.current.y
    const dt = Math.max(1, Date.now() - drag.current.t)
    const velocity = dy / dt
    drag.current = null
    setDragY(0)
    if (dy > SWIPE_THRESHOLD || velocity > VELOCITY_THRESHOLD) onClose()
  }
  const dragging = drag.current != null
  const dragHandlers = { onTouchStart, onTouchMove, onTouchEnd }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 40,
        display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
        padding: isFull ? 'calc(env(safe-area-inset-top, 0px) + 16px) 8px 8px' : '0 8px 8px',
        // The container never intercepts touches itself — only the scrim
        // and panel opt in. Matters for keepMounted sheets (Ask Clark).
        pointerEvents: 'none',
      }}
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        style={{
          position: 'absolute', inset: 0,
          background: entered ? 'var(--scrim)' : 'transparent',
          transition: 'background 0.25s ease',
          pointerEvents: entered ? 'auto' : 'none',
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        {...(dragHandleOnly ? {} : dragHandlers)}
        style={{
          position: 'relative',
          borderRadius: isFull ? 48 : 40,
          width: '100%',
          maxWidth: 560,
          margin: '0 auto',
          height: isFull ? '100%' : undefined,
          maxHeight: isFull ? undefined : '78dvh',
          display: 'flex', flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 60px -20px rgba(0,0,0,.45)',
          opacity: reducedMotion ? (entered ? 1 : 0) : 1,
          pointerEvents: (reducedMotion ? entered : true) && open ? 'auto' : 'none',
          transform: reducedMotion ? 'none' : (entered ? `translateY(${dragY}px)` : 'translateY(calc(100% + 16px))'),
          transition: reducedMotion
            ? 'opacity 120ms linear'
            : (dragging ? 'none' : 'transform var(--spring)'),
        }}
      >
        {/* Glass lives on a plain filler clipped by this wrapper's own
            overflow:hidden — some WebKit builds don't clip a transformed
            element's backdrop-filter to its own border-radius. */}
        <div className="glass" style={{ position: 'absolute', inset: 0 }} />
        <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {/* The grabber also works as a plain tap-to-close button — on the
              web a swipe can get taken by the page instead. */}
          <button
            {...(dragHandleOnly ? dragHandlers : {})}
            className="press"
            onClick={onClose}
            aria-label="Close"
            style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 28, width: '100%', border: 0, padding: 0, background: 'transparent', cursor: 'pointer', flexShrink: 0, touchAction: 'none' }}
          >
            <span style={{ width: 36, height: 5, borderRadius: 3, background: 'var(--ring)' }} />
          </button>
          {flush ? (
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              {children}
            </div>
          ) : (
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 20px 24px' }}>
              {children}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
