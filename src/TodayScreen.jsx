import { useState, useRef, useEffect, useMemo } from 'react'
import { useTasks } from './hooks/useTasks.js'
import { useGrades } from './hooks/useGrades.js'
import { useEmails } from './hooks/useEmails.js'
import { useSchedule } from './hooks/useSchedule.js'
import { useBriefing } from './hooks/useBriefing.js'
import { useClubs } from './hooks/useClubs.js'
import { supabase } from './lib/supabase.js'
import { sentenceCaseTaskTitle } from './lib/taskTitles.js'
import { shortDateLabel } from './lib/taskDates.js'
import { normalizeClassLabel, CLASS_TAG_ORDER } from './lib/classNames.js'
import { nextUpItem } from './lib/calendar.js'
import { fetchWeather, SCHOOL_LOCATION_LABEL } from './lib/weather.js'
import { openApp, QUICK_LINKS } from './lib/quickLinks.js'
import { triggerHaptic } from './lib/haptics.js'
import { useReducedMotion } from './lib/motionPrefs.js'
import { useDictation } from './lib/useDictation.js'
import { Icon, Segmented, RingCheck, AccentButton, IconButton, weatherIconName, todayLong } from './ui.jsx'
import { emailTime } from './inboxShared.jsx'
import Sheet from './Sheet.jsx'

// ─── Helpers ─────────────────────────────────────────────────────
function displayTaskTag(tag) {
  const value = String(tag || '').trim()
  if (!value || /^(overdue|late|past due|past-due|yesterday|today|tomorrow)$/i.test(value)) return ''
  return normalizeClassLabel(value) || ''
}

function isClubTask(task) {
  const values = [task.category, task.tag, task.source].map(value => String(value || '').toLowerCase())
  return values.some(value =>
    value === 'club' ||
    value === 'clubs' ||
    value.includes('national honor society') ||
    value.includes('nhs') ||
    value.includes('beta club') ||
    value.includes('spanish club') ||
    value.includes('student council')
  )
}

// Drawer geometry. The design's 300/600px include the ~54px iPhone status
// bar; Clark's content starts below the status bar, so the safe-area inset
// (0 in a normal standalone PWA) is added back on top.
const DRAWER_CLOSED = 'calc(env(safe-area-inset-top, 0px) + 246px)'
const DRAWER_OPEN = 'min(calc(env(safe-area-inset-top, 0px) + 546px), calc(100% - 112px))'
const DRAG_RANGE = 300
const DRAG_TRIGGER = 44

// ─── Today drawer ────────────────────────────────────────────────
function periodSummary(dayType, currentPeriod) {
  if (currentPeriod?.status === 'now') {
    return { title: currentPeriod.className || currentPeriod.period, detail: currentPeriod.remaining ? `${currentPeriod.remaining} left` : null }
  }
  if (currentPeriod?.status === 'next') {
    return { title: `Next: ${currentPeriod.className || currentPeriod.period}`, detail: currentPeriod.remaining }
  }
  if (!dayType) return { title: 'No school today', detail: null }
  return { title: 'Free period', detail: null }
}

function useWeather() {
  const [weather, setWeather] = useState(null)
  useEffect(() => {
    let cancelled = false
    fetchWeather().then(w => { if (!cancelled) setWeather(w) })
    return () => { cancelled = true }
  }, [])
  return weather
}

function AppsPopover({ onClose, onLock }) {
  const items = [
    { id: 'outlook', icon: 'mail' },
    { id: 'canvas', icon: 'canvas' },
    { id: 'ic', icon: 'campus' },
  ].map(i => ({ ...i, link: QUICK_LINKS.find(q => q.id === i.id) })).filter(i => i.link)

  const row = { display: 'flex', alignItems: 'center', gap: 12, height: 50, padding: '0 10px', border: 0, borderRadius: 22, background: 'transparent', fontSize: 17, textAlign: 'left', cursor: 'pointer', color: 'var(--text)', width: '100%' }
  return (
    <>
      <button aria-label="Close apps" onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 9, border: 0, padding: 0, background: 'transparent', cursor: 'default' }} />
      <div
        className="g"
        role="menu"
        style={{
          position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 82px)', right: 16, zIndex: 10,
          width: 236, borderRadius: 28, padding: 6, display: 'flex', flexDirection: 'column',
          background: 'var(--popBg)', animation: 'clarkFadeIn 180ms ease-out', transformOrigin: 'top right',
        }}
      >
        {items.map(({ id, icon, link }) => (
          <button key={id} role="menuitem" style={row} onClick={() => { triggerHaptic(); onClose(); openApp(link.deepLink, link.webUrl) }}>
            <span className="c" style={{ width: 34, height: 34, borderRadius: 17, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accentText)', flex: 'none' }}>
              <Icon name={icon} size={17} />
            </span>
            {link.label}
          </button>
        ))}
        <div style={{ height: 0.5, background: 'var(--hair)', margin: '4px 12px' }} />
        <button role="menuitem" style={{ ...row, height: 46 }} onClick={() => { triggerHaptic(); onClose(); onLock() }}>
          <span style={{ width: 34, display: 'flex', justifyContent: 'center', flex: 'none' }}><Icon name="lock" size={17} /></span>
          Lock Clark
        </button>
      </div>
    </>
  )
}

function TodayDrawer({ open, setOpen, onOpenSettings, onToggleApps, appsOpen, onOpenInbox }) {
  const reducedMotion = useReducedMotion()
  const { dayType, currentPeriod } = useSchedule()
  const { briefing, generating, generate } = useBriefing()
  const { emails } = useEmails()
  const weather = useWeather()
  const [dragDy, setDragDy] = useState(0)
  const [dragging, setDragging] = useState(false)
  const drag = useRef(null)
  const scrollRef = useRef(null)

  const period = periodSummary(dayType, currentPeriod)
  const briefingText = briefing?.content || 'Tap Refresh and Clark will write you a summary of your day.'
  const summaryTime = briefing?.generated_at
    ? new Date(briefing.generated_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : null

  // Emails worth a look: unread first, then the most recent.
  const highlight = useMemo(() => {
    const unread = emails.filter(e => !e.is_read)
    return (unread.length ? unread : emails).slice(0, 3)
  }, [emails])

  // Swipe down to open, swipe up to close; the drawer follows the finger.
  const onTouchStart = (e) => {
    if (reducedMotion) return
    const sc = scrollRef.current
    if (open && sc && sc.contains(e.target) && sc.scrollHeight > sc.clientHeight + 1) return
    drag.current = { y: e.touches[0].clientY, x: e.touches[0].clientX }
  }
  const onTouchMove = (e) => {
    if (!drag.current) return
    const dy = e.touches[0].clientY - drag.current.y
    const dx = e.touches[0].clientX - drag.current.x
    if (!dragging && Math.abs(dx) > Math.abs(dy)) { drag.current = null; return }
    if (!dragging && Math.abs(dy) < 6) return
    setDragging(true)
    setDragDy(open ? Math.max(-DRAG_RANGE, Math.min(0, dy)) : Math.max(0, Math.min(DRAG_RANGE, dy)))
  }
  const onTouchEnd = () => {
    if (!drag.current) return
    drag.current = null
    if (dragging) {
      if (!open && dragDy > DRAG_TRIGGER) { triggerHaptic(); setOpen(true) }
      if (open && dragDy < -DRAG_TRIGGER) { triggerHaptic(); setOpen(false) }
    }
    setDragging(false)
    setDragDy(0)
  }

  const baseH = open ? DRAWER_OPEN : DRAWER_CLOSED
  const height = dragDy ? `calc(${baseH} + ${dragDy}px)` : baseH

  return (
    <div
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      style={{
        position: 'absolute', left: 0, right: 0, top: 0, zIndex: 8,
        height,
        borderRadius: '0 0 56px 56px',
        background: 'var(--drawerBg)',
        WebkitBackdropFilter: 'blur(30px) saturate(170%)',
        backdropFilter: 'blur(30px) saturate(170%)',
        boxShadow: 'var(--drawerShadow)',
        transition: dragging ? 'none' : 'height var(--drawer-spring)',
        overflow: 'hidden',
        display: 'flex', flexDirection: 'column',
      }}
    >
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: 'calc(env(safe-area-inset-top, 0px) + 16px) 18px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 60, padding: '0 2px', flexShrink: 0 }}>
          <div
            role="button"
            tabIndex={0}
            aria-label="Refresh Clark"
            onClick={() => { triggerHaptic(); window.location.reload() }}
            style={{ display: 'flex', flexDirection: 'column', gap: 1, cursor: 'pointer', minWidth: 0 }}
          >
            <span style={{ fontFamily: 'var(--font-head)', fontSize: 32, fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.1, color: 'var(--text)' }}>Hello, Greyson</span>
            <span style={{ fontSize: 15, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {todayLong()}
              {dayType && <> · <span style={{ fontWeight: 600, color: 'var(--accentText)' }}>{dayType} Day</span></>}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <IconButton icon="apps" label="Apps" aria-expanded={appsOpen} onClick={() => { triggerHaptic(); onToggleApps() }} />
            <IconButton icon="sliders" label="Settings" onClick={() => { triggerHaptic(); onOpenSettings() }} />
          </div>
        </div>

        {/* What's happening now: an eyebrow for the summary, not a headline */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '22px 2px 6px', flexShrink: 0 }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--accent)', boxShadow: '0 0 0 3px var(--accentSoft)', flex: 'none' }} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {period.title}{period.detail && <span style={{ fontWeight: 400, color: 'var(--muted)' }}> · {period.detail}</span>}
          </span>
          {summaryTime && <span style={{ fontSize: 13, color: 'var(--muted)', flexShrink: 0 }}>Summary · {summaryTime}</span>}
        </div>

        {!open ? (
          <p
            onClick={() => { triggerHaptic(); setOpen(true) }}
            style={{ margin: 0, padding: '0 2px', fontSize: 15, lineHeight: '21px', color: 'var(--muted)', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', cursor: 'pointer' }}
          >
            {briefingText}
          </p>
        ) : (
          <>
            <div ref={scrollRef} style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 12, overscrollBehavior: 'contain' }}>
              <p style={{ margin: 0, padding: '0 2px', fontSize: 17, lineHeight: '24px', color: 'var(--text)', whiteSpace: 'pre-line' }}>{briefingText}</p>
              {highlight.length > 0 && (
                <div className="c" style={{ borderRadius: 22, padding: '2px 16px', flexShrink: 0 }}>
                  {highlight.map((m, i) => (
                    <button
                      key={m.id}
                      onClick={() => { triggerHaptic(); setOpen(false); onOpenInbox(m.id) }}
                      style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'stretch', width: '100%', minHeight: 60, padding: '8px 0', border: 0, borderBottom: i < highlight.length - 1 ? '.5px solid var(--hair)' : 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', color: 'var(--text)' }}
                    >
                      <span style={{ fontSize: 16, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.subject || '(no subject)'}</span>
                      <span style={{ fontSize: 14, color: 'var(--muted)' }}>{m.from_name} · {emailTime(m.received_at)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '4px 2px 8px', flexShrink: 0 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, color: 'var(--muted)', minWidth: 0 }}>
                {weather && (
                  <>
                    <Icon name={weatherIconName(weather.icon)} size={20} style={{ color: 'var(--accentText)', flexShrink: 0 }} />
                    <span style={{ fontWeight: 600, color: 'var(--text)' }}>{weather.tempF}°</span>
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{SCHOOL_LOCATION_LABEL}</span>
                  </>
                )}
              </span>
              <AccentButton onClick={() => { triggerHaptic(); generate() }} disabled={generating}>
                <Icon name="refresh" size={15} stroke={2.2} style={{ animation: generating ? 'spin 1s linear infinite' : 'none' }} />
                {generating ? 'Refreshing…' : 'Refresh'}
              </AccentButton>
            </div>
          </>
        )}
      </div>

      <button
        onClick={() => { triggerHaptic(); setOpen(!open) }}
        aria-label={open ? 'Collapse summary' : 'Expand summary'}
        aria-expanded={open}
        style={{ height: 26, flexShrink: 0, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
      >
        <span style={{ width: 36, height: 5, borderRadius: 3, background: 'var(--grab)' }} />
      </button>
    </div>
  )
}

// ─── Widgets ─────────────────────────────────────────────────────
const tileStyle = { height: 168, boxSizing: 'border-box', borderRadius: 28, padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: 0, textAlign: 'left', cursor: 'pointer', color: 'var(--text)', minWidth: 0 }

function NextUpTile({ tasks, onOpen }) {
  const { clubs } = useClubs()
  const { settings } = useSchedule()
  const next = useMemo(() => nextUpItem({ tasks, clubs, settings }), [tasks, clubs, settings])
  const when = next ? shortDateLabel(next.source).short : null

  return (
    <button className="g press" onClick={() => { triggerHaptic(); onOpen() }} style={tileStyle} aria-label={next ? `Next up: ${next.title}, ${when}` : 'Open calendar'}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', width: '100%' }}>
        <span className="c" style={{ width: 40, height: 40, borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accentText)' }}>
          <Icon name="calendar" size={19} />
        </span>
        <Icon name="arrowUpRight" size={16} stroke={2} style={{ color: 'var(--muted)', marginTop: 4 }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, width: '100%' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Next up</span>
        <span style={{ fontFamily: 'var(--font-head)', fontSize: 19, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.15, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {next ? sentenceCaseTaskTitle(next.title) : 'Nothing scheduled'}
        </span>
        <span style={{ fontSize: 15, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{next ? when : 'Open calendar'}</span>
      </div>
    </button>
  )
}

function GradesTile({ onOpen }) {
  const { grades } = useGrades()
  const formatted = formatGrades(grades)
  const scored = formatted.filter(g => g.value != null)
  const avg = scored.length ? Math.round(scored.reduce((s, g) => s + g.value, 0) / scored.length) : null
  const lowest = scored.length ? scored.reduce((lo, g) => (g.value < lo.value ? g : lo)) : null
  const pct = avg == null ? 0 : Math.max(0, Math.min(100, avg))

  return (
    <button className="g press" onClick={() => { triggerHaptic(); onOpen() }} style={tileStyle} aria-label={avg != null ? `Grades: ${avg} average` : 'Grades'}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', width: '100%' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Grades</span>
          <span style={{ fontFamily: 'var(--font-round)', fontSize: 30, fontWeight: 700, lineHeight: 1.05 }}>
            {avg ?? '—'}<span style={{ fontSize: 15, fontWeight: 600, color: 'var(--muted)' }}> avg</span>
          </span>
        </div>
        <Icon name="arrowUpRight" size={16} stroke={2} style={{ color: 'var(--muted)', marginTop: 4 }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
        <div style={{ position: 'relative', height: 20 }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 5, height: 10, borderRadius: 5, background: 'var(--track)' }} />
          <div style={{ position: 'absolute', left: 0, width: `${pct}%`, top: 5, height: 10, borderRadius: 5, background: 'var(--accentFill)', transition: 'width 400ms ease' }} />
          {avg != null && <div style={{ position: 'absolute', left: `calc(${pct}% - 2px)`, top: 0, width: 4, height: 20, borderRadius: 2, background: 'var(--accent)' }} />}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {Array.from({ length: 21 }, (_, i) => <span key={i} style={{ width: 1, height: 5, background: 'var(--tick)' }} />)}
        </div>
        <span style={{ fontSize: 13, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {lowest ? `Lowest: ${lowest.shortName} ${lowest.number}` : 'No grades yet'}
        </span>
      </div>
    </button>
  )
}

// ─── Brain Dump ──────────────────────────────────────────────────
export function BrainDumpCard({ onParsed }) {
  const [text, setText] = useState('')
  const [status, setStatus] = useState(null) // null | 'parsing' | 'done' | 'error'
  const [lastResult, setLastResult] = useState(null)
  const inputRef = useRef(null)
  const dictation = useDictation(setText)

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 132) + 'px'
  }, [text])

  const parse = async () => {
    if (!text.trim() || status === 'parsing') return
    dictation.stop()
    setStatus('parsing')
    try {
      const { data, error } = await supabase.functions.invoke('parse-brain-dump', { body: { text } })
      if (error) throw error
      setLastResult(data?.parsed)
      setStatus('done')
      setText('')
      triggerHaptic()
      onParsed?.()
    } catch {
      setStatus('error')
    }
  }

  const dictate = () => {
    triggerHaptic()
    setStatus(null)
    if (!dictation.toggle(text) && !dictation.listening) inputRef.current?.focus()
  }

  const taskCount = lastResult?.tasks?.length || 0
  const gradeCount = lastResult?.grades?.length || 0
  const meetingCount = lastResult?.club_meetings?.length || 0
  const clubTaskCount = lastResult?.club_tasks?.length || 0
  const parsedSummary = `Added ${[
    taskCount && `${taskCount} task${taskCount > 1 ? 's' : ''}`,
    gradeCount && `${gradeCount} grade${gradeCount > 1 ? 's' : ''}`,
    meetingCount && `${meetingCount} meeting${meetingCount > 1 ? 's' : ''}`,
    clubTaskCount && `${clubTaskCount} club task${clubTaskCount > 1 ? 's' : ''}`,
  ].filter(Boolean).join(', ') || 'nothing new'}`

  const statusLine = dictation.listening ? 'Listening…'
    : dictation.unsupported ? 'Use the mic on your keyboard to dictate.'
    : {
        parsing: 'Sending to Clark…',
        done: lastResult ? parsedSummary : 'Sent',
        error: 'Something went wrong. Try again.',
      }[status]

  const canSend = !!text.trim() && status !== 'parsing'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div className="g" style={{ display: 'flex', alignItems: 'flex-end', gap: 8, borderRadius: 28, padding: '7px 7px 7px 20px' }}>
        <label htmlFor="brain-dump" className="sr-only">Brain dump</label>
        <textarea
          id="brain-dump"
          ref={inputRef}
          className="ph"
          rows={1}
          value={text}
          placeholder="Brain dump"
          onChange={e => { setText(e.target.value); setStatus(null) }}
          onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') parse() }}
          style={{ flex: 1, minWidth: 0, border: 0, outline: 'none', resize: 'none', background: 'transparent', font: '17px/22px var(--font)', color: 'var(--text)', padding: '11px 0', maxHeight: 132, overflowY: 'auto' }}
        />
        <button
          className="c press"
          onClick={dictate}
          aria-label={dictation.listening ? 'Stop dictation' : 'Dictate'}
          aria-pressed={dictation.listening}
          style={{ width: 44, height: 44, borderRadius: 22, border: 0, padding: 0, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: dictation.listening ? 'var(--accentText)' : 'var(--text)', background: dictation.listening ? 'var(--accentSoft)' : undefined }}
        >
          <Icon name="mic" size={19} />
        </button>
        <button
          className="press"
          onClick={parse}
          disabled={!canSend}
          aria-label="Send to Clark"
          style={{ width: 44, height: 44, borderRadius: 22, border: 0, padding: 0, flex: 'none', background: 'var(--accent)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.35), 0 6px 14px -6px var(--accentShadow)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', cursor: canSend ? 'pointer' : 'default', opacity: canSend || status === 'parsing' ? 1 : 0.55 }}
        >
          {status === 'parsing'
            ? <Icon name="refresh" size={18} stroke={2.4} style={{ animation: 'spin 1s linear infinite' }} />
            : <Icon name="arrowUp" size={19} stroke={2.4} />}
        </button>
      </div>
      {statusLine && (
        <div role="status" style={{ fontSize: 13, padding: '0 20px', color: status === 'error' ? 'var(--danger)' : 'var(--muted)' }}>{statusLine}</div>
      )}
    </div>
  )
}

// ─── Tasks ───────────────────────────────────────────────────────
function TaskRow({ item, toggleTask, divider }) {
  const date = shortDateLabel(item)
  const tagLabel = displayTaskTag(item.tag)
  const title = sentenceCaseTaskTitle(item.title)
  const dueColor = date.isPast ? 'var(--danger)' : date.dayDiff === 0 ? 'var(--accentText)' : 'var(--muted)'
  const toggle = () => { triggerHaptic(); toggleTask(item.id) }
  return (
    <div
      onClick={toggle}
      style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 56, padding: '8px 18px', cursor: 'pointer', position: 'relative' }}
    >
      <RingCheck checked={item.done} onChange={toggle} label={`Complete ${title}`} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
        <span style={{ fontSize: 17, color: item.done ? 'var(--faint)' : 'var(--text)', textDecoration: item.done ? 'line-through' : 'none' }}>{title}</span>
        {tagLabel && <span style={{ fontSize: 13, color: 'var(--muted)' }}>{tagLabel}</span>}
      </div>
      {date.short && (
        <span style={{ fontSize: 15, fontWeight: date.isPast || date.dayDiff === 0 ? 600 : 400, color: dueColor, whiteSpace: 'nowrap', flexShrink: 0 }}>{date.short}</span>
      )}
      {divider && <span style={{ position: 'absolute', left: 56, right: 0, bottom: 0, height: 0.5, background: 'var(--hair)' }} />}
    </div>
  )
}

function ClassSection({ label, tasks, toggleTask, expanded, onToggle, divider }) {
  const contentRef = useRef(null)
  const [maxHeight, setMaxHeight] = useState(0)

  useEffect(() => {
    if (expanded && contentRef.current) setMaxHeight(contentRef.current.scrollHeight)
    else setMaxHeight(0)
  }, [expanded, tasks])

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => { triggerHaptic(); onToggle() }}
        aria-expanded={expanded}
        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 52, padding: '0 18px', border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--text)' }}
      >
        <span style={{ flex: 1, textAlign: 'left', fontSize: 17, fontWeight: 600 }}>{label}</span>
        <span style={{ minWidth: 24, height: 24, padding: '0 8px', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 600, background: tasks.length ? 'var(--accentSoft)' : 'var(--track)', color: tasks.length ? 'var(--accentText)' : 'var(--muted)' }}>{tasks.length}</span>
        <Icon name="chevDown" size={16} stroke={2} style={{ color: 'var(--muted)', transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>
      <div style={{ overflow: 'hidden', maxHeight, opacity: expanded ? 1 : 0, transition: 'max-height 0.25s ease, opacity 0.2s ease' }}>
        <div ref={contentRef}>
          {tasks.length === 0
            ? <div style={{ padding: '0 18px 14px', fontSize: 15, color: 'var(--muted)' }}>Nothing open</div>
            : tasks.map(item => <TaskRow key={item.id} item={item} toggleTask={toggleTask} />)}
        </div>
      </div>
      {divider && <span style={{ position: 'absolute', left: 18, right: 0, bottom: 0, height: 0.5, background: 'var(--hair)' }} />}
    </div>
  )
}

// `fill` is opt-in (desktop's Tasks column); mobile never passes it.
export function TasksCard({ tasks, toggleTask, filter, onFilter, fill }) {
  const [expandedClasses, setExpandedClasses] = useState({})
  const toggleClass = (label) => setExpandedClasses(prev => ({ ...prev, [label]: !prev[label] }))

  const filtered = tasks.filter(t =>
    filter === 'All' ? true : filter === 'Club' ? isClubTask(t) : t.category === filter
  )

  const classGroups = filter === 'Class'
    ? (() => {
        const byTag = new Map(CLASS_TAG_ORDER.map(tag => [tag, []]))
        const other = []
        for (const t of filtered) {
          const label = displayTaskTag(t.tag)
          if (label && byTag.has(label)) byTag.get(label).push(t)
          else other.push(t)
        }
        return { byTag, other }
      })()
    : null

  const sections = classGroups
    ? [...CLASS_TAG_ORDER.map(tag => ({ label: tag, tasks: classGroups.byTag.get(tag) })), ...(classGroups.other.length ? [{ label: 'Other', tasks: classGroups.other }] : [])]
    : null

  const listStyle = fill ? { flex: '1 1 0%', minHeight: 0, overflowY: 'auto' } : undefined

  return (
    <section aria-label="Tasks" style={{ display: 'flex', flexDirection: 'column', gap: 10, ...(fill ? { flex: '1 1 0%', minHeight: 0 } : null) }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 4px 0', flexShrink: 0 }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-head)', fontSize: 22, fontWeight: 700, letterSpacing: '-0.015em', color: 'var(--text)' }}>Tasks</h2>
        <Segmented label="Filter tasks" options={['All', 'Class', 'Club']} value={filter} onChange={(v) => { triggerHaptic(); onFilter(v) }} />
      </div>
      <div className="g" style={{ borderRadius: 28, padding: '6px 0', ...(fill ? { display: 'flex', flexDirection: 'column', flex: '1 1 0%', minHeight: 0, overflow: 'hidden' } : null) }}>
        <div style={listStyle}>
          {sections
            ? sections.map((s, i) => (
                <ClassSection
                  key={s.label}
                  label={s.label}
                  tasks={s.tasks}
                  toggleTask={toggleTask}
                  expanded={!!expandedClasses[s.label]}
                  onToggle={() => toggleClass(s.label)}
                  divider={i < sections.length - 1}
                />
              ))
            : filtered.length === 0
              ? <div style={{ minHeight: 56, padding: '0 18px', display: 'flex', alignItems: 'center', fontSize: 15, color: 'var(--muted)' }}>Nothing due. Nice work.</div>
              : filtered.map((item, i) => <TaskRow key={item.id} item={item} toggleTask={toggleTask} divider={i < filtered.length - 1} />)}
        </div>
      </div>
    </section>
  )
}

// ─── Grades ──────────────────────────────────────────────────────
const FORMAL_GRADE_NAMES = {
  'ib history of the americas': 'IB History of the Americas',
  'history of the americas': 'IB History of the Americas',
  hota: 'IB History of the Americas',
  'ib biology': 'IB Biology',
  'ib biology hl': 'IB Biology',
  'biology hl': 'IB Biology',
  biology: 'IB Biology',
  bio: 'IB Biology',
  'ib theory of knowledge': 'IB Theory of Knowledge',
  'theory of knowledge': 'IB Theory of Knowledge',
  tok: 'IB Theory of Knowledge',
  'ib english: language and literature': 'IB Language and Literature',
  'ib english: lang and lit': 'IB Language and Literature',
  'ib english language and literature': 'IB Language and Literature',
  'ib english lang lit': 'IB Language and Literature',
  'ib language and lit': 'IB Language and Literature',
  'ib language and literature': 'IB Language and Literature',
  'language and lit': 'IB Language and Literature',
  'language and literature': 'IB Language and Literature',
  'ib math: applications and interpretations': 'IB Applications and Interpretations',
  'ib math applications and interpretations': 'IB Applications and Interpretations',
  'math: analysis and approaches': 'IB Applications and Interpretations',
  'math analysis and approaches': 'IB Applications and Interpretations',
  'ib applications and interpretations': 'IB Applications and Interpretations',
  'applications and interpretations': 'IB Applications and Interpretations',
  micro: 'ECO 251 – Principles of Microeconomics',
  microeconomics: 'ECO 251 – Principles of Microeconomics',
  'principles of microeconomics': 'ECO 251 – Principles of Microeconomics',
  'eco 251': 'ECO 251 – Principles of Microeconomics',
  macro: 'ECO 252 – Principles of Macroeconomics',
  macroeconomics: 'ECO 252 – Principles of Macroeconomics',
  'principles of macroeconomics': 'ECO 252 – Principles of Macroeconomics',
  'eco 252': 'ECO 252 – Principles of Macroeconomics',
}

// The two CFCC dual-enrollment classes (Micro/Macro) are grades-only —
// no block/period, never part of the A/B schedule.
const FORMAL_GRADE_ORDER = [
  'IB History of the Americas',
  'IB Biology',
  'IB Theory of Knowledge',
  'IB Language and Literature',
  'IB Applications and Interpretations',
  'ECO 251 – Principles of Microeconomics',
  'ECO 252 – Principles of Macroeconomics',
]

const SHORT_GRADE_NAMES = {
  'IB History of the Americas': 'History',
  'IB Biology': 'Biology',
  'IB Theory of Knowledge': 'TOK',
  'IB Language and Literature': 'Lang & Lit',
  'IB Applications and Interpretations': 'Math',
  'ECO 251 – Principles of Microeconomics': 'Micro',
  'ECO 252 – Principles of Macroeconomics': 'Macro',
}

function normalizeClassName(name) {
  return String(name || '').trim().toLowerCase().replace(/&/g, 'and').replace(/\s+/g, ' ')
}

function gradeDisplayName(className) {
  const key = normalizeClassName(className)
  if (FORMAL_GRADE_NAMES[key]) return FORMAL_GRADE_NAMES[key]
  // Stored rows sometimes carry the formal name itself verbatim.
  return FORMAL_GRADE_ORDER.find(formal => normalizeClassName(formal) === key) || null
}

function gradeNumber(percentage) {
  const value = String(percentage || '').match(/\d+(?:\.\d+)?/)
  return value ? value[0] : '—'
}

function formatGrades(grades) {
  return FORMAL_GRADE_ORDER.map(displayName => {
    const match = grades.find(g => gradeDisplayName(g.class_name) === displayName)
    const number = match ? gradeNumber(match.percentage) : '—'
    const value = number === '—' ? null : Number(number)
    return match
      ? { ...match, displayName, shortName: SHORT_GRADE_NAMES[displayName], number, value }
      : { id: displayName, displayName, shortName: SHORT_GRADE_NAMES[displayName], number: '—', value: null, last_updated: null, note: null }
  })
}

export function GradesList() {
  const { grades } = useGrades()
  const formatted = formatGrades(grades)
  return (
    <div>
      {formatted.map((g, i) => (
        <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: i ? '.5px solid var(--hair)' : 0 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 500, lineHeight: 1.25, color: 'var(--text)' }}>{g.displayName}</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
              {g.last_updated ? `Updated ${new Date(g.last_updated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : 'No grade yet'}
            </div>
            {g.note && <div style={{ fontSize: 13, color: 'var(--faint)', marginTop: 2, fontStyle: 'italic' }}>“{g.note}”</div>}
          </div>
          <div style={{ fontFamily: 'var(--font-round)', fontSize: 26, fontWeight: 700, color: g.value != null ? 'var(--accentText)' : 'var(--faint)', lineHeight: 1, flexShrink: 0 }}>
            {g.number}
          </div>
        </div>
      ))}
    </div>
  )
}

export function GradesCard() {
  return (
    <div className="g" style={{ borderRadius: 28, padding: '16px 18px 6px' }}>
      <h2 style={{ margin: '0 0 4px', fontFamily: 'var(--font-head)', fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--text)' }}>Grades</h2>
      <GradesList />
    </div>
  )
}

// ─── Screen ──────────────────────────────────────────────────────
export default function TodayScreen({ filter, onFilter, onOpenCalendar, onOpenInbox, onOpenSettings, onLock, scrollRef, bottomClearance = 100 }) {
  const { tasks, toggleTask, refetch } = useTasks()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [appsOpen, setAppsOpen] = useState(false)
  const [gradesOpen, setGradesOpen] = useState(false)

  const closeAll = () => { setDrawerOpen(false); setAppsOpen(false) }

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div
        ref={scrollRef}
        style={{ position: 'absolute', inset: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch', paddingTop: `calc(${DRAWER_CLOSED} + 16px)`, paddingBottom: bottomClearance }}
      >
        <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            <NextUpTile tasks={tasks} onOpen={onOpenCalendar} />
            <GradesTile onOpen={() => setGradesOpen(true)} />
          </div>
          <BrainDumpCard onParsed={refetch} />
          <TasksCard tasks={tasks} toggleTask={toggleTask} filter={filter} onFilter={onFilter} />
        </div>
      </div>

      {drawerOpen && (
        <button
          aria-label="Close summary"
          onClick={closeAll}
          style={{ position: 'absolute', inset: 0, zIndex: 7, border: 0, padding: 0, background: 'var(--scrim)', WebkitBackdropFilter: 'blur(6px)', backdropFilter: 'blur(6px)', cursor: 'pointer', animation: 'clarkFadeIn 200ms ease-out' }}
        />
      )}

      <TodayDrawer
        open={drawerOpen}
        setOpen={(v) => { setDrawerOpen(v); setAppsOpen(false) }}
        appsOpen={appsOpen}
        onToggleApps={() => setAppsOpen(a => !a)}
        onOpenSettings={() => { closeAll(); onOpenSettings() }}
        onOpenInbox={onOpenInbox}
      />

      {appsOpen && <AppsPopover onClose={() => setAppsOpen(false)} onLock={onLock} />}

      <Sheet open={gradesOpen} onClose={() => setGradesOpen(false)} ariaLabel="Grades">
        <h2 style={{ margin: '4px 0 6px', fontFamily: 'var(--font-head)', fontSize: 22, fontWeight: 700, letterSpacing: '-0.015em', color: 'var(--text)' }}>Grades</h2>
        <GradesList />
      </Sheet>
    </div>
  )
}
