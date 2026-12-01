import { useState, useMemo, useRef } from 'react'
import { useTasks } from './hooks/useTasks.js'
import { useClubs } from './hooks/useClubs.js'
import { useSchedule } from './hooks/useSchedule.js'
import { buildMonthData, monthGrid, dayDots, todayISO, addDays, agendaItems } from './lib/calendar.js'
import { triggerHaptic } from './lib/haptics.js'
import { PageHeader, SectionTitle, ChipButton } from './ui.jsx'
import { MonthArrow } from './CalendarCard.jsx'
import { AgendaList, AgendaRow, NoSchoolBadge } from './calendarShared.jsx'

const SWIPE_THRESHOLD = 48

function ymOf(iso) {
  const [y, m] = iso.split('-').map(Number)
  return { year: y, monthIndex: m - 1 }
}

function dayHeading(iso, today) {
  const d = new Date(`${iso}T12:00:00Z`)
  const md = d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
  if (iso === today) return `Today, ${md}`
  if (iso === addDays(today, 1)) return `Tomorrow, ${md}`
  return `${d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' })}, ${md}`
}

/** The Calendar tab: month grid, the selected day's agenda, and what's
    coming up over the next two weeks. */
export default function CalendarScreen({ wide = false }) {
  const { tasks } = useTasks()
  const { clubs } = useClubs()
  const { settings } = useSchedule()
  const today = todayISO()
  const [{ year, monthIndex }, setMonth] = useState(() => ymOf(today))
  const [selectedISO, setSelectedISO] = useState(today)
  const touch = useRef(null)

  const monthData = useMemo(
    () => buildMonthData({ year, monthIndex, tasks, clubs, settings }),
    [year, monthIndex, tasks, clubs, settings],
  )
  const weeks = useMemo(() => monthGrid(year, monthIndex), [year, monthIndex])
  const upcoming = useMemo(
    () => agendaItems({ tasks, clubs, settings, fromISO: addDays(today, 1), days: 14 }).slice(0, 6),
    [tasks, clubs, settings, today],
  )

  const pad = (n) => String(n).padStart(2, '0')
  const isoFor = (day) => `${year}-${pad(monthIndex + 1)}-${pad(day)}`

  const shiftMonth = (delta) => {
    const next = new Date(Date.UTC(year, monthIndex + delta, 1))
    const ny = next.getUTCFullYear(), nm = next.getUTCMonth()
    setMonth({ year: ny, monthIndex: nm })
    // Keep the agenda populated: today if it's in that month, else the 1st.
    setSelectedISO(today.startsWith(`${ny}-${pad(nm + 1)}`) ? today : `${ny}-${pad(nm + 1)}-01`)
  }

  const goTo = (iso) => {
    triggerHaptic()
    setMonth(ymOf(iso))
    setSelectedISO(iso)
  }

  const onTouchStart = (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const onTouchEnd = (e) => {
    if (!touch.current) return
    const dx = e.changedTouches[0].clientX - touch.current.x
    const dy = e.changedTouches[0].clientY - touch.current.y
    touch.current = null
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy) * 1.5) {
      triggerHaptic()
      shiftMonth(dx < 0 ? 1 : -1)
    }
  }

  const monthLabel = new Date(Date.UTC(year, monthIndex, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })
  const selectedEntry = selectedISO.startsWith(`${year}-${pad(monthIndex + 1)}`) ? monthData.get(selectedISO) : null

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <PageHeader title="Calendar" right={<ChipButton onClick={() => goTo(today)}>Today</ChipButton>} />

      <div style={wide
        ? { padding: '24px 16px 0', display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: 24, alignItems: 'start' }
        : { padding: '24px 16px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="g" style={{ borderRadius: 28, padding: '16px 12px 10px' }} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px 10px' }}>
            <span aria-live="polite" style={{ fontFamily: 'var(--font-head)', fontSize: 20, fontWeight: 600, color: 'var(--text)' }}>{monthLabel}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <MonthArrow dir="prev" onClick={() => shiftMonth(-1)} />
              <MonthArrow dir="next" onClick={() => shiftMonth(1)} />
            </div>
          </div>
          <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--muted)', paddingBottom: 4 }}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}
          </div>
          <div role="grid" aria-label={monthLabel} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {weeks.flat().map((day, i) => {
              if (day == null) return <span key={i} style={{ height: 46 }} />
              const iso = isoFor(day)
              const isSel = iso === selectedISO
              const isToday = iso === today
              const dots = dayDots(monthData.get(iso))
              return (
                <button
                  key={i}
                  onClick={() => { triggerHaptic(); setSelectedISO(iso) }}
                  aria-label={new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }) + (dots.length ? ', has items' : '')}
                  aria-pressed={isSel}
                  style={{ height: 46, border: 0, padding: 0, background: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, cursor: 'pointer' }}
                >
                  <span style={{ width: 34, height: 34, borderRadius: 17, background: isSel ? 'var(--accent)' : 'transparent', color: isSel ? '#FFFFFF' : isToday ? 'var(--accentText)' : 'var(--text)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: isSel || isToday ? 700 : 400, transition: 'background 160ms ease' }}>
                    {day}
                  </span>
                  <span style={{ display: 'flex', gap: 2, height: 5 }}>
                    {dots.map((color, di) => <span key={di} style={{ width: 5, height: 5, borderRadius: 3, background: color }} />)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, ...(wide ? null : { display: 'contents' }) }}>
        <SectionTitle right={selectedEntry?.dots?.noSchool ? <NoSchoolBadge /> : null}>{dayHeading(selectedISO, today)}</SectionTitle>
        <AgendaList entry={selectedEntry} today={today} iso={selectedISO} />

        <SectionTitle>Coming up</SectionTitle>
        <div className="g" style={{ borderRadius: 28, padding: '6px 0' }}>
          {upcoming.length === 0
            ? <div style={{ minHeight: 56, padding: '0 18px', display: 'flex', alignItems: 'center', fontSize: 15, color: 'var(--muted)' }}>Nothing in the next two weeks</div>
            : upcoming.map(item => <AgendaRow key={item.key} item={item} today={today} badge onClick={() => goTo(item.iso)} />)}
        </div>
        </div>
      </div>
    </div>
  )
}
