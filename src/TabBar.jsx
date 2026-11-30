import { useState, useEffect } from 'react'
import { subscribeSheetOpen } from './lib/sheetStack.js'
import { triggerHaptic } from './lib/haptics.js'
import { Icon } from './ui.jsx'

const TABS = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'clubs', label: 'Clubs', icon: 'clubs' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  { id: 'inbox', label: 'Inbox', icon: 'mail' },
]

/** Floating glass tab bar + the separate Ask Clark button. */
export default function TabBar({ screen, onNavigate }) {
  // Fade out while a sheet is open, rather than stacking two glass layers.
  const [dimmed, setDimmed] = useState(false)
  useEffect(() => subscribeSheetOpen(setDimmed), [])

  return (
    <nav
      aria-label="Main"
      style={{
        position: 'absolute', left: 16, right: 16, bottom: 26, zIndex: 20,
        display: 'flex', gap: 10, alignItems: 'center',
        opacity: dimmed ? 0 : 1,
        pointerEvents: dimmed ? 'none' : 'auto',
        transition: 'opacity var(--spring)',
      }}
    >
      <div className="g" style={{ flex: 1, height: 64, borderRadius: 32, display: 'flex', alignItems: 'center', padding: '0 6px', background: 'var(--barBg)' }}>
        {TABS.map(tab => {
          const on = screen === tab.id
          return (
            <button
              key={tab.id}
              className={on ? 'lens' : undefined}
              aria-current={on ? 'page' : undefined}
              onClick={() => { triggerHaptic(); onNavigate(tab.id) }}
              style={{
                flex: 1, height: 52, borderRadius: 26, border: 0, padding: 0,
                background: on ? undefined : 'transparent',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
                color: on ? 'var(--accentText)' : 'var(--muted)',
                fontSize: 11, fontWeight: on ? 600 : 500, cursor: 'pointer',
                transition: 'color 160ms ease',
              }}
            >
              <Icon name={tab.icon} size={22} />
              {tab.label}
            </button>
          )
        })}
      </div>
      <button
        className="press"
        onClick={() => { triggerHaptic(); onNavigate('ask') }}
        aria-label="Ask Clark"
        style={{
          width: 64, height: 64, borderRadius: 32, border: 0, padding: 0, flex: 'none',
          background: 'var(--accent)', color: '#FFFFFF', cursor: 'pointer',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,.4), inset 0 0 0 1px rgba(255,255,255,.12), 0 12px 26px -12px var(--accentShadow)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <Icon name="chat" size={24} stroke={1.9} />
      </button>
    </nav>
  )
}
