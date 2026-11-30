export default function ConfirmDialog({ open, title, body, confirmLabel = 'Confirm', onConfirm, onCancel }) {
  if (!open) return null

  return (
    <div
      onClick={onCancel}
      style={{
        position: 'fixed', inset: 0, zIndex: 60,
        background: 'var(--scrim)',
        WebkitBackdropFilter: 'blur(6px)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="g"
        style={{ background: 'var(--sheetBg)', borderRadius: 28, padding: 20, maxWidth: 340, width: '100%' }}
      >
        <div style={{ fontFamily: 'var(--font-head)', fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--text)' }}>
          {title}
        </div>
        {body && (
          <div style={{ fontSize: 15, color: 'var(--muted)', lineHeight: 1.45, marginTop: 6 }}>
            {body}
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          <button
            className="c press"
            onClick={onCancel}
            style={{ flex: 1, height: 44, borderRadius: 22, fontSize: 15, fontWeight: 600, color: 'var(--text)', border: 'none', cursor: 'pointer' }}
          >
            Cancel
          </button>
          <button
            className="press"
            onClick={onConfirm}
            style={{ flex: 1, height: 44, borderRadius: 22, fontSize: 15, fontWeight: 600, background: 'var(--danger)', color: '#fff', border: 'none', cursor: 'pointer' }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
