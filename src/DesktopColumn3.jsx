import { QUICK_LINKS, openApp } from './lib/quickLinks.js'
import InboxSheetContent from './inboxShared.jsx'
import { triggerHaptic } from './lib/haptics.js'
import { SPACE } from './lib/spacing.js'
import { Icon } from './ui.jsx'

const APP_ICONS = { outlook: 'mail', canvas: 'canvas', ic: 'campus' }

function AppsRow() {
  return (
    <div style={{ display: 'flex', gap: 12 }}>
      {QUICK_LINKS.map(ql => (
        <button
          key={ql.id}
          className="g press"
          onClick={() => { triggerHaptic(); openApp(ql.deepLink, ql.webUrl) }}
          style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, border: 0, borderRadius: 28, padding: '16px 10px', cursor: 'pointer', color: 'var(--text)' }}
        >
          <span className="c" style={{ width: 40, height: 40, borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accentText)' }}>
            <Icon name={APP_ICONS[ql.id] || 'apps'} size={19} />
          </span>
          <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{ql.label}</span>
        </button>
      ))}
    </div>
  )
}

/** Column 3 — the apps quick-links row and the full Inbox (the same
    component the mobile Inbox tab uses, in its embedded form). The inbox
    fills the remaining column height (columnHeight, measured in
    DesktopColumn2 — see DesktopApp.jsx) and scrolls internally. */
export default function DesktopColumn3({ columnHeight }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: SPACE.card, height: columnHeight, minWidth: 0 }}>
      <AppsRow />
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', borderRadius: 28 }}>
        <InboxSheetContent focusEmail={null} embedded />
      </div>
    </div>
  )
}
