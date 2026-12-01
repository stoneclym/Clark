import { useState, useRef, useEffect, useLayoutEffect, useCallback, createContext, useContext } from 'react'
import { QUICK_LINKS, openApp } from './lib/quickLinks.js'
import { triggerHaptic } from './lib/haptics.js'
/** Shared primitives for the Clark Refresh look. */

const base = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }

const PATHS = {
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="3.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  arrowUpRight: <path d="M7 17L17 7M9 7h8v8" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></>,
  arrowUp: <><path d="M12 19V5" /><path d="M6 11l6-6 6 6" /></>,
  apps: <><rect x="4" y="4" width="6.5" height="6.5" rx="2.2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="2.2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="2.2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2.2" /></>,
  sliders: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>,
  refresh: <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3.5" /><path d="M3.5 7l8.5 6 8.5-6" /></>,
  canvas: <><circle cx="12" cy="5.5" r="2" /><circle cx="5.5" cy="17" r="2" /><circle cx="18.5" cy="17" r="2" /><path d="M11 7.3 6.6 15.2M13 7.3l4.4 7.9M7.5 17h9" /></>,
  gchat: <><path d="M6 4h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-6l-4.5 3.5V17H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" /><path d="M8 9.5h8M8 13h5" /></>,
  campus: <><rect x="5" y="3" width="14" height="18" rx="3" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="3" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>,
  clubs: <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14.3c2.3.1 4 1.7 4.5 4.2" /></>,
  chat: <><path d="M20 11.5c0 4.1-3.6 7.5-8 7.5-1.2 0-2.3-.2-3.3-.6L4 20l1.3-3.6C4.5 15 4 13.3 4 11.5 4 7.4 7.6 4 12 4s8 3.4 8 7.5z" /><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" strokeWidth="2.6" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  chevLeft: <path d="M15 6l-6 6 6 6" />,
  chevRight: <path d="M9 6l6 6-6 6" />,
  chevDown: <path d="M6 9l6 6 6-6" />,
  back: <path d="M19 12H5M12 5l-7 7 7 7" />,
  sync: <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>,
  pencil: <><path d="M4 20h4L19 9l-4-4L4 16v4z" /><path d="M14 6l4 4" /></>,
  copy: <><rect x="9" y="9" width="12" height="12" rx="3" /><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" /></>,
  faceId: <><path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5V8M20 16v1.5a2.5 2.5 0 0 1-2.5 2.5H16M8 20H6.5A2.5 2.5 0 0 1 4 17.5V16" /><path d="M9 10v1.5M15 10v1.5M12 9.5v3.5l-1.2.8" /><path d="M9 15.3c.9.9 2 1.3 3 1.3s2.1-.4 3-1.3" /></>,
  palette: <><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z" /><circle cx="7.5" cy="11.5" r="1.2" /><circle cx="10.5" cy="7.5" r="1.2" /><circle cx="15.5" cy="8" r="1.2" /></>,
  check: <path d="M5 12.5l4.2 4.2L19 7" />,
  compose: <><path d="M12 4.5H7A2.5 2.5 0 0 0 4.5 7v10A2.5 2.5 0 0 0 7 19.5h10a2.5 2.5 0 0 0 2.5-2.5v-5" /><path d="M17.6 3.9a1.9 1.9 0 0 1 2.7 2.7L12.5 14.4 9 15l.6-3.5z" /></>,
  chart: <><path d="M4 20h16" /><rect x="5.5" y="11" width="3.5" height="6" rx="1.2" /><rect x="10.25" y="6" width="3.5" height="11" rx="1.2" /><rect x="15" y="9" width="3.5" height="8" rx="1.2" /></>,
}

export function Icon({ name, size = 18, stroke = 1.8, style, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" strokeWidth={stroke} style={style} {...base} {...rest}>
      {PATHS[name]}
    </svg>
  )
}

export function todayLong() {
  return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}

/** Large-title page header (Clubs, Calendar, Inbox, Settings). */
/** The app icon + name, used on the launch and lock screens. Sits in the
    upper part of the screen so iOS's Face ID / passkey sheet, which rises
    from the bottom, never covers it. */
export function BrandHeader({ subtitle }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, animation: 'clarkPageIn 360ms cubic-bezier(.2,.8,.3,1)' }}>
      <img src="/icon.svg?v=5" alt="" width={76} height={76} style={{ width: 76, height: 76, borderRadius: 18, boxShadow: '0 14px 30px -14px rgba(23,71,166,.7)' }} />
      <div style={{ fontFamily: 'var(--font-head)', fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text)' }}>Clark</div>
      {subtitle && <div style={{ fontSize: 15, color: 'var(--muted)', marginTop: -8, textAlign: 'center' }}>{subtitle}</div>}
    </div>
  )
}

export const BRAND_TOP = 'max(13vh, calc(env(safe-area-inset-top, 0px) + 56px))'

/** True inside the desktop layout, whose sidebar already shows the date. */
export const DesktopContext = createContext(false)

export function PageHeader({ title, eyebrow, right, left }) {
  const desktop = useContext(DesktopContext)
  if (eyebrow === undefined) eyebrow = desktop ? null : todayLong()
  return (
    <header style={{ padding: desktop ? '10px 20px 0' : 'calc(env(safe-area-inset-top, 0px) + 24px) 20px 0', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, minWidth: 0 }}>
        {left}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          {eyebrow && <span style={{ fontSize: 15, color: 'var(--muted)' }}>{eyebrow}</span>}
          <h1 style={{ margin: 0, fontFamily: 'var(--font-head)', fontSize: desktop ? 30 : 34, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.05, color: 'var(--text)' }}>{title}</h1>
        </div>
      </div>
      {right && <div style={{ flexShrink: 0, display: 'flex', gap: 8, alignItems: 'center' }}>{right}</div>}
    </header>
  )
}

/** Section heading inside a page (e.g. "Tasks", "Coming up"). */
export function SectionTitle({ children, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 4px 0', minHeight: 40 }}>
      <h2 style={{ margin: 0, fontFamily: 'var(--font-head)', fontSize: 22, fontWeight: 700, letterSpacing: '-0.015em', color: 'var(--text)' }}>{children}</h2>
      {right}
    </div>
  )
}

/** "Open in <app>" pill for a page header (Grades → Infinite Campus, etc). */
export function AppLinkButton({ id, label, compact = false }) {
  const link = QUICK_LINKS.find(q => q.id === id)
  if (!link) return null
  return (
    <ChipButton onClick={() => { triggerHaptic(); openApp(link.deepLink, link.webUrl) }} aria-label={`Open ${link.label}`} title={`Open ${link.label}`} style={{ padding: compact ? '0 14px' : '0 16px' }}>
      <Icon name={link.icon} size={16} style={{ color: 'var(--accentText)' }} />
      {!compact && (label || link.label)}
      <Icon name="arrowUpRight" size={13} stroke={2.2} style={{ color: 'var(--muted)' }} />
    </ChipButton>
  )
}

/** Glass pill button with text (e.g. "Today", "Sync"). */
export function ChipButton({ children, onClick, disabled, style, ...rest }) {
  return (
    <button
      className="c press"
      onClick={onClick}
      disabled={disabled}
      style={{ height: 44, padding: '0 18px', border: 0, borderRadius: 22, display: 'flex', alignItems: 'center', gap: 7, fontSize: 15, fontWeight: 600, cursor: disabled ? 'default' : 'pointer', color: 'var(--text)', opacity: disabled ? 0.6 : 1, ...style }}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Round glass icon button. */
export function IconButton({ icon, label, onClick, size = 44, iconSize = 18, style, ...rest }) {
  return (
    <button
      className="c press"
      onClick={onClick}
      aria-label={label}
      style={{ width: size, height: size, borderRadius: size / 2, border: 0, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text)', flexShrink: 0, ...style }}
      {...rest}
    >
      <Icon name={icon} size={iconSize} />
    </button>
  )
}

/** Accent pill action (e.g. "Refresh", "Draft reply"). */
export function AccentButton({ children, onClick, disabled, small, style, ...rest }) {
  const h = small ? 34 : 40
  return (
    <button
      className="press"
      onClick={onClick}
      disabled={disabled}
      style={{ height: h, padding: small ? '0 14px' : '0 18px', border: 0, borderRadius: h / 2, background: 'var(--accent)', color: '#FFFFFF', fontSize: small ? 14 : 15, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 7, cursor: disabled ? 'default' : 'pointer', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.3)', opacity: disabled ? 0.6 : 1, flexShrink: 0, ...style }}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Segmented control (All / Class / Club, System / Light / Dark). The
    accent pill slides to the chosen option with the same spring and
    landing squish as the tab bar's lens. Options keep their natural
    widths, so the pill measures the selected button. */
export function Segmented({ options, value, onChange, label }) {
  const btnRefs = useRef({})
  const groupRef = useRef(null)
  const [pill, setPill] = useState(null) // { x, w }
  const [ready, setReady] = useState(false)

  useLayoutEffect(() => {
    const measure = () => {
      const el = btnRefs.current[value]
      if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth })
    }
    measure()
    document.fonts?.ready?.then(measure)
    // Re-measure when the control's size changes — including going from a
    // hidden tab (display:none, zero width) to visible.
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro && groupRef.current) ro.observe(groupRef.current)
    return () => ro?.disconnect()
  }, [value, options.join('|')])

  // Skip the slide on first paint so the pill doesn't fly in from 0.
  useEffect(() => {
    if (!pill || ready) return
    const id = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(id)
  }, [pill, ready])

  return (
    <div ref={groupRef} className="c" role="group" aria-label={label} style={{ position: 'relative', display: 'flex', padding: 3, borderRadius: 18, gap: 2 }}>
      {pill && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute', top: 3, left: 0, height: 28, width: pill.w,
            transform: `translateX(${pill.x}px)`,
            transition: ready ? 'transform 460ms cubic-bezier(.3, 1.35, .5, 1), width 460ms cubic-bezier(.3, 1.35, .5, 1)' : 'none',
            pointerEvents: 'none',
          }}
        >
          <span key={value} style={{ display: 'block', height: '100%', borderRadius: 14, background: 'var(--accent)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.3), 0 4px 10px -4px var(--accentShadow)', animation: ready ? 'clarkLensStretch 460ms ease-out' : 'none' }} />
        </span>
      )}
      {options.map(opt => {
        const on = opt === value
        return (
          <button
            key={opt}
            ref={el => { btnRefs.current[opt] = el }}
            className="press"
            aria-pressed={on}
            onClick={() => onChange(opt)}
            style={{ position: 'relative', height: 28, padding: '0 13px', border: 0, borderRadius: 14, background: !pill && on ? 'var(--accent)' : 'transparent', color: on ? '#FFFFFF' : 'var(--muted)', fontSize: 13, fontWeight: on ? 600 : 500, cursor: 'pointer', transition: 'color 240ms ease' }}
          >
            {opt}
          </button>
        )
      })}
    </div>
  )
}

/** Initials avatar on the soft accent tint. */
export function Avatar({ text, size = 40, fontSize = 13 }) {
  return (
    <span style={{ width: size, height: size, borderRadius: size / 2, background: 'var(--accentSoft)', color: 'var(--accentText)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize, fontWeight: 700, flex: 'none' }}>
      {text}
    </span>
  )
}

/** Round checkbox. */
export function RingCheck({ checked, onChange, label, size = 24, danger = false }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={!!checked}
      aria-label={label}
      onClick={e => { e.stopPropagation(); onChange?.() }}
      className={'ring-check' + (checked ? ' is-checked' : '')}
      style={{ width: size, height: size, ...(danger && !checked ? { borderColor: 'var(--danger)' } : null) }}
    >
      <svg viewBox="0 0 24 24" width={size - 4} height={size - 4} aria-hidden="true">
        <path d="M6.8 12.6l3.4 3.4L17.2 9" />
      </svg>
    </button>
  )
}

/** Satisfying check-off: the check draws in and pops, the row fades and
    collapses so the list slides up, and only then is the change saved.
    Returns [phase, start] with phase 'idle' | 'checked' | 'leaving'. */
export function useCheckOff(onCommit) {
  const [phase, setPhase] = useState('idle')
  const timers = useRef([])
  const commitRef = useRef(onCommit)
  commitRef.current = onCommit
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const start = useCallback(() => {
    setPhase(p => {
      if (p !== 'idle') return p
      triggerHaptic()
      timers.current.push(setTimeout(() => setPhase('leaving'), 600))
      timers.current.push(setTimeout(() => commitRef.current(), 960))
      return 'checked'
    })
  }, [])
  return [phase, start]
}

/** Collapses its content to zero height (fade + slide) when `leaving`. */
export function Collapse({ leaving, children }) {
  const ref = useRef(null)
  const [h, setH] = useState(null)
  useLayoutEffect(() => {
    if (!leaving || !ref.current) return
    setH(ref.current.scrollHeight)
    let id2
    const id1 = requestAnimationFrame(() => { id2 = requestAnimationFrame(() => setH(0)) })
    return () => { cancelAnimationFrame(id1); cancelAnimationFrame(id2) }
  }, [leaving])
  const gone = leaving && h === 0
  return (
    <div
      ref={ref}
      aria-hidden={gone || undefined}
      style={{
        overflow: leaving ? 'hidden' : undefined,
        maxHeight: h == null ? undefined : h,
        opacity: gone ? 0 : 1,
        transform: gone ? 'translateX(14px)' : 'none',
        transition: 'max-height 360ms cubic-bezier(.3, .8, .3, 1), opacity 240ms ease, transform 300ms ease',
      }}
    >
      {children}
    </div>
  )
}


/** Inline status/error note. */
export function Note({ type = 'info', children, style }) {
  const err = type === 'error'
  return (
    <div style={{ fontSize: 13, lineHeight: 1.4, padding: '8px 12px', borderRadius: 12, background: err ? 'var(--dangerSoft)' : 'var(--accentSoft)', color: err ? 'var(--danger)' : 'var(--accentText)', ...style }}>
      {children}
    </div>
  )
}
