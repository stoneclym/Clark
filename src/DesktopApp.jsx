import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useTasks } from './hooks/useTasks.js'
import { useGrades } from './hooks/useGrades.js'
import { useEmails } from './hooks/useEmails.js'
import { useSchedule } from './hooks/useSchedule.js'
import { useBriefing } from './hooks/useBriefing.js'
import { QUICK_LINKS, openApp } from './lib/quickLinks.js'
import { triggerHaptic } from './lib/haptics.js'
import { Icon, PageHeader, IconButton, AppLinkButton, DesktopContext, todayLong } from './ui.jsx'
import { BrainDumpCard, TasksCard, GradesList, NextUpTile, GradesTile, periodSummary, formatGrades } from './TodayScreen.jsx'
import { emailTime } from './inboxShared.jsx'
import InboxSheetContent from './inboxShared.jsx'
import CalendarScreen from './CalendarScreen.jsx'
import ClubsScreen from './ClubsScreen.jsx'
import SettingsScreen from './SettingsScreen.jsx'
import AskScreen from './AskScreen.jsx'

const NAV = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'tasks', label: 'Tasks', icon: 'check' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  { id: 'grades', label: 'Grades', icon: 'chart' },
  { id: 'inbox', label: 'Inbox', icon: 'mail' },
  { id: 'clubs', label: 'Clubs', icon: 'clubs' },
]
const NAV_ROW = 40
const NAV_GAP = 2
const SIDEBAR_W = 232

// ─── Sidebar ─────────────────────────────────────────────────────
function NavItem({ item, on, onClick, badge }) {
  return (
    <button
      className="press-soft"
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      style={{
        position: 'relative', display: 'flex', alignItems: 'center', gap: 12, width: '100%', height: NAV_ROW, flexShrink: 0,
        padding: '0 14px', border: 0, borderRadius: NAV_ROW / 2, background: 'transparent', cursor: 'pointer',
        color: on ? 'var(--accentText)' : 'var(--text)', fontSize: 15, fontWeight: on ? 600 : 500, textAlign: 'left',
        transition: 'color 240ms ease',
      }}
    >
      <span key={on ? 'on' : 'off'} style={{ display: 'flex', color: on ? 'var(--accentText)' : 'var(--muted)', animation: on ? 'clarkTabPop 420ms cubic-bezier(.3, 1.5, .5, 1)' : 'none' }}>
        <Icon name={item.icon} size={20} />
      </span>
      <span style={{ flex: 1 }}>{item.label}</span>
      {badge > 0 && (
        <span style={{ minWidth: 22, height: 22, padding: '0 7px', borderRadius: 11, background: 'var(--accent)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{badge}</span>
      )}
    </button>
  )
}

function Sidebar({ page, onNavigate, onAsk, onLock, unread }) {
  const index = NAV.findIndex(n => n.id === page)
  return (
    <aside
      className="g"
      style={{
        position: 'sticky', top: 16, alignSelf: 'flex-start', width: SIDEBAR_W, flexShrink: 0,
        height: 'calc(100vh - 32px)', borderRadius: 28, padding: '18px 10px 12px',
        display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto',
      }}
    >
      <button
        onClick={() => { triggerHaptic(); window.location.reload() }}
        aria-label="Refresh Clark"
        style={{ border: 0, background: 'transparent', textAlign: 'left', padding: '0 14px', cursor: 'pointer', color: 'var(--text)', flexShrink: 0 }}
      >
        <div style={{ fontFamily: 'var(--font-head)', fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1 }}>Clark</div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>{todayLong()}</div>
      </button>

      <button
        className="press"
        onClick={() => { triggerHaptic(); onAsk() }}
        style={{ display: 'flex', alignItems: 'center', gap: 10, height: 42, minHeight: 42, flexShrink: 0, margin: '0 2px', padding: '0 16px', border: 0, borderRadius: 21, background: 'var(--accent)', color: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.35), 0 8px 18px -10px var(--accentShadow)' }}
      >
        <Icon name="chat" size={19} stroke={1.9} />
        Ask Clark
      </button>

      <nav aria-label="Sections" style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: NAV_GAP, flexShrink: 0 }}>
        {index >= 0 && (
          <span
            aria-hidden="true"
            style={{ position: 'absolute', left: 0, right: 0, top: 0, height: NAV_ROW, transform: `translateY(${index * (NAV_ROW + NAV_GAP)}px)`, transition: 'transform 460ms cubic-bezier(.3, 1.35, .5, 1)', pointerEvents: 'none' }}
          >
            <span key={index} className="lens" style={{ display: 'block', height: '100%', borderRadius: NAV_ROW / 2, animation: 'clarkLensStretchY 460ms ease-out' }} />
          </span>
        )}
        {NAV.map(item => (
          <NavItem
            key={item.id}
            item={item}
            on={page === item.id}
            badge={item.id === 'inbox' ? unread : 0}
            onClick={() => { triggerHaptic(); onNavigate(item.id) }}
          />
        ))}
      </nav>

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 2, flexShrink: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', padding: '0 14px 4px' }}>Apps</div>
        {QUICK_LINKS.map(ql => (
          <button
            key={ql.id}
            className="press-soft"
            onClick={() => { triggerHaptic(); openApp(ql.deepLink, ql.webUrl) }}
            style={{ display: 'flex', alignItems: 'center', gap: 12, height: 36, flexShrink: 0, padding: '0 10px', border: 0, borderRadius: 18, background: 'transparent', cursor: 'pointer', color: 'var(--text)', fontSize: 14, textAlign: 'left' }}
          >
            <span className="c" style={{ width: 28, height: 28, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accentText)', flex: 'none' }}>
              <Icon name={ql.icon || 'apps'} size={15} />
            </span>
            {ql.label}
          </button>
        ))}
        <div style={{ height: 0.5, background: 'var(--hair)', margin: '6px 12px', flexShrink: 0 }} />
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          <button
            onClick={() => { triggerHaptic(); onNavigate('settings') }}
            aria-current={page === 'settings' ? 'page' : undefined}
            className={page === 'settings' ? 'lens press-soft' : 'press-soft'}
            style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, height: 40, padding: '0 12px', border: 0, borderRadius: 20, background: page === 'settings' ? undefined : 'transparent', cursor: 'pointer', color: page === 'settings' ? 'var(--accentText)' : 'var(--text)', fontSize: 14, fontWeight: page === 'settings' ? 600 : 500 }}
          >
            <Icon name="sliders" size={17} />
            Settings
          </button>
          <IconButton icon="lock" label="Lock Clark" size={40} iconSize={16} onClick={() => { triggerHaptic(); onLock() }} />
        </div>
      </div>
    </aside>
  )
}

// ─── Pages ───────────────────────────────────────────────────────
function TodayPage({ tasks, refetch, onNavigate, onOpenEmail }) {
  const { dayType, currentPeriod } = useSchedule()
  const { briefing, generating, generate } = useBriefing()
  const { emails } = useEmails()
  const period = periodSummary(dayType, currentPeriod)
  const summaryTime = briefing?.generated_at
    ? new Date(briefing.generated_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : null
  const highlight = useMemo(() => {
    const unread = emails.filter(e => !e.is_read)
    return (unread.length ? unread : emails).slice(0, 3)
  }, [emails])

  return (
    <>
      <PageHeader
        title="Hello, Greyson"
        eyebrow={dayType ? <span style={{ fontWeight: 600, color: 'var(--accentText)' }}>{dayType} Day</span> : null}
      />
      <div style={{ padding: '20px 16px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <BrainDumpCard onParsed={refetch} />
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.7fr) minmax(240px, 1fr)', gap: 16, alignItems: 'start' }}>
          <section aria-label="Summary" className="g" style={{ borderRadius: 28, padding: 18, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, background: 'var(--drawerBg)', boxShadow: 'var(--drawerShadow)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--accent)', boxShadow: '0 0 0 3px var(--accentSoft)', flex: 'none' }} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>
                {period.title}{period.detail && <span style={{ fontWeight: 400, color: 'var(--muted)' }}> · {period.detail}</span>}
              </span>
              {summaryTime && <span style={{ fontSize: 13, color: 'var(--muted)' }}>Summary · {summaryTime}</span>}
              <IconButton
                icon="refresh" label={generating ? 'Refreshing summary' : 'Refresh summary'} size={36} iconSize={15}
                onClick={() => { triggerHaptic(); generate() }}
                disabled={generating}
                style={{ marginLeft: 4, opacity: generating ? 0.6 : 1 }}
              />
            </div>
            <p style={{ margin: 0, fontSize: 16, lineHeight: '24px', color: 'var(--text)', whiteSpace: 'pre-line' }}>
              {briefing?.content || 'Refresh and Clark will write you a summary of your day.'}
            </p>
            {highlight.length > 0 && (
              <div className="c" style={{ borderRadius: 16, padding: '2px 16px' }}>
                {highlight.map((m, i) => (
                  <button
                    key={m.id}
                    onClick={() => { triggerHaptic(); onOpenEmail(m.id) }}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 56, padding: '8px 0', border: 0, borderBottom: i < highlight.length - 1 ? '.5px solid var(--hair)' : 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', color: 'var(--text)' }}
                  >
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.subject || '(no subject)'}</span>
                      <span style={{ fontSize: 13, color: 'var(--muted)' }}>{m.from_name} · {emailTime(m.received_at)}</span>
                    </span>
                    <Icon name="chevRight" size={16} stroke={2} style={{ color: 'var(--muted)', flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            )}
          </section>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <NextUpTile tasks={tasks} onOpen={() => onNavigate('calendar')} />
            <GradesTile onOpen={() => onNavigate('grades')} />
          </div>
        </div>
      </div>
    </>
  )
}

function TasksPage({ tasks, toggleTask, refetch }) {
  const [filter, setFilter] = useState('All')
  return (
    <>
      <PageHeader title="Tasks" right={<AppLinkButton id="canvas" />} />
      <div style={{ padding: '24px 16px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <BrainDumpCard onParsed={refetch} />
        <TasksCard tasks={tasks} toggleTask={toggleTask} filter={filter} onFilter={setFilter} heading="Open tasks" />
      </div>
    </>
  )
}

function GradesPage() {
  const { grades } = useGrades()
  const scored = formatGrades(grades).filter(g => g.value != null)
  const avg = scored.length ? Math.round(scored.reduce((s, g) => s + g.value, 0) / scored.length) : null
  return (
    <>
      <PageHeader
        title="Grades"
        right={<>
          {avg != null && (
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginRight: 8 }}>
              <span style={{ fontFamily: 'var(--font-round)', fontSize: 28, fontWeight: 700, color: 'var(--text)' }}>{avg}</span>
              <span style={{ fontSize: 15, color: 'var(--muted)' }}>avg</span>
            </span>
          )}
          <AppLinkButton id="ic" />
        </>}
      />
      <div style={{ padding: '24px 16px 0' }}>
        <div className="g" style={{ borderRadius: 28, padding: '6px 20px' }}>
          <GradesList />
        </div>
      </div>
    </>
  )
}

// ─── Ask Clark dialog ────────────────────────────────────────────
// Its own floating panel over the page (not a takeover of any section).
// Stays mounted so the conversation survives closing and reopening.
function AskDialog({ open, onClose }) {
  const [entered, setEntered] = useState(open)
  useEffect(() => {
    if (!open) { setEntered(false); return }
    const id = requestAnimationFrame(() => setEntered(true))
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { cancelAnimationFrame(id); window.removeEventListener('keydown', onKey) }
  }, [open, onClose])

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, pointerEvents: open ? 'auto' : 'none' }}>
      <div
        onClick={onClose}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, background: 'var(--scrim)', opacity: entered ? 1 : 0, transition: 'opacity 240ms ease' }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ask Clark"
        aria-hidden={!open}
        style={{
          position: 'absolute', top: 16, right: 16, bottom: 16, width: 'min(460px, calc(100vw - 32px))',
          borderRadius: 32, overflow: 'hidden', display: 'flex', flexDirection: 'column',
          boxShadow: '0 30px 70px -24px rgba(0,0,0,.45)',
          transform: entered ? 'none' : 'translateX(calc(100% + 24px))',
          transition: entered ? 'transform var(--spring)' : 'transform var(--spring), visibility 0s linear 320ms',
          visibility: entered ? 'visible' : 'hidden',
        }}
      >
        <div className="glass" style={{ position: 'absolute', inset: 0 }} />
        <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', paddingTop: 10 }}>
          <AskScreen onBack={onClose} />
        </div>
      </div>
    </div>
  )
}

// ─── Shell ───────────────────────────────────────────────────────
/** Desktop (>=1024px): a sidebar of sections on the left and one section
    at a time on the right. Ask Clark opens as its own side dialog. */
export default function DesktopApp({ page, onNavigate, onLock }) {
  const { tasks, toggleTask, refetch } = useTasks()
  const { emails } = useEmails()
  const [askOpen, setAskOpen] = useState(false)
  const closeAsk = useCallback(() => setAskOpen(false), [])
  const [focusEmail, setFocusEmail] = useState(null)
  const unread = emails.filter(e => !e.is_read).length

  const go = (next) => {
    if (next === page) { window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    scrollPos.current[page] = window.scrollY
    onNavigate(next)
    requestAnimationFrame(() => window.scrollTo({ top: scrollPos.current[next] || 0 }))
  }
  const openEmail = (id) => {
    setFocusEmail({ id, token: Date.now() })
    go('inbox')
  }

  // Sections stay mounted once visited (hidden when not active), so going
  // back to one is instant and keeps its scroll, filters and open items.
  const [visited, setVisited] = useState(() => new Set([page]))
  useEffect(() => {
    setVisited(v => (v.has(page) ? v : new Set(v).add(page)))
  }, [page])
  const scrollPos = useRef({})

  const render = (id) => {
    if (id === 'tasks') return <TasksPage tasks={tasks} toggleTask={toggleTask} refetch={refetch} />
    if (id === 'calendar') return <CalendarScreen wide />
    if (id === 'grades') return <GradesPage />
    if (id === 'inbox') return <InboxSheetContent focusEmail={focusEmail} />
    if (id === 'clubs') return <ClubsScreen columns />
    if (id === 'settings') return <SettingsScreen embedded onBack={() => go('today')} />
    return <TodayPage tasks={tasks} refetch={refetch} onNavigate={go} onOpenEmail={openEmail} />
  }
  const sections = [...new Set([...visited, page])]

  return (
    <DesktopContext.Provider value>
    <div style={{ display: 'flex', gap: 24, padding: 16, minHeight: '100vh', alignItems: 'flex-start' }}>
      <Sidebar page={page} onNavigate={go} onAsk={() => setAskOpen(true)} onLock={onLock} unread={unread} />
      <main style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'center' }}>
        {sections.map(id => (
          <div
            key={id}
            className="page-in"
            aria-hidden={id !== page}
            style={{ width: '100%', maxWidth: id === 'calendar' || id === 'clubs' ? 1080 : 820, paddingBottom: 64, display: id === page ? 'block' : 'none' }}
          >
            {render(id)}
          </div>
        ))}
      </main>
      <AskDialog open={askOpen} onClose={closeAsk} />
    </div>
    </DesktopContext.Provider>
  )
}
