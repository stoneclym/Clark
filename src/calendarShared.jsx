import { sentenceCaseTaskTitle } from './lib/taskTitles.js'
import { shortDateLabel } from './lib/taskDates.js'
import { normalizeClassLabel } from './lib/classNames.js'
import { DOT_COLORS } from './lib/calendar.js'

export function Dot({ color }) {
  return <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
}

export function NoSchoolBadge() {
  return (
    <span style={{ fontSize: 13, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: 'rgba(154,86,179,0.14)', color: DOT_COLORS.noSchool }}>
      No school
    </span>
  )
}

/** Day entry from buildMonthData → flat agenda items (meetings, tests, rest). */
export function entryItems(entry, iso) {
  if (!entry) return []
  return [
    ...(entry.meetings || []).map(m => ({ key: `m-${m.clubId}`, iso, kind: 'meeting', title: m.clubName, meeting: m })),
    ...(entry.tests || []).map(t => ({ key: `t-${t.id}`, iso, kind: 'test', title: t.title, task: t })),
    ...(entry.others || []).map(t => ({ key: `t-${t.id}`, iso, kind: 'due', title: t.title, task: t })),
  ]
}

function timeOf(source) {
  const s = shortDateLabel(source).short || ''
  return s.includes(' · ') ? s.split(' · ')[1] : null
}

function describe(item, today) {
  if (item.kind === 'meeting') {
    const m = item.meeting
    const time = timeOf({ due_at: m.dueAt, due_date_calc: m.date, original_due_text: m.when })
    return { title: item.title, sub: 'Club meeting', when: time || '', color: DOT_COLORS.meeting, overdue: false }
  }
  const t = item.task
  const overdue = item.iso < today
  const tag = normalizeClassLabel(String(t.tag || '').trim()) || (t.category === 'Club' ? t.tag : '')
  const time = timeOf(t)
  return {
    title: sentenceCaseTaskTitle(t.title),
    sub: [tag, item.kind === 'test' ? 'Test' : null].filter(Boolean).join(' · '),
    when: overdue ? 'Overdue' : (time || 'Due'),
    color: overdue ? DOT_COLORS.overdue : DOT_COLORS.due,
    overdue,
  }
}

/** One agenda row. `badge` swaps the color bar for a date tile (Coming up). */
export function AgendaRow({ item, today, badge = false, onClick }) {
  const d = describe(item, today)
  const date = new Date(`${item.iso}T12:00:00Z`)
  const Tag = onClick ? 'button' : 'div'
  const sub = badge ? [d.sub, d.when].filter(Boolean).join(' · ') : d.sub
  return (
    <Tag
      className={onClick ? 'press-soft' : undefined}
      onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: badge ? 62 : 56, padding: badge ? '7px 12px 7px 10px' : '8px 18px', width: '100%', border: 0, background: 'transparent', textAlign: 'left', cursor: onClick ? 'pointer' : 'default', color: 'var(--text)' }}
    >
      {badge ? (
        <span className="c" style={{ width: 48, height: 48, borderRadius: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accentText)' }}>{date.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' }).toUpperCase()}</span>
          <span style={{ fontFamily: 'var(--font-round)', fontSize: 19, fontWeight: 700, lineHeight: 1 }}>{date.getUTCDate()}</span>
        </span>
      ) : (
        <span style={{ width: 4, height: 28, borderRadius: 2, background: d.color, flex: 'none' }} />
      )}
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
        <span style={{ fontSize: 17 }}>{d.title}</span>
        {sub && <span style={{ fontSize: 13, color: d.overdue ? 'var(--danger)' : 'var(--muted)' }}>{sub}</span>}
      </span>
      {!badge && d.when && <span style={{ fontSize: 14, fontWeight: d.overdue ? 600 : 400, color: d.overdue ? 'var(--danger)' : 'var(--muted)', flexShrink: 0 }}>{d.when}</span>}
    </Tag>
  )
}

/** Glass list of a day's items (mobile Calendar tab). */
export function AgendaList({ entry, today, iso }) {
  const items = entryItems(entry, iso)
  return (
    <div className="g" style={{ borderRadius: 28, padding: '4px 0' }}>
      {items.length === 0
        ? <div style={{ minHeight: 56, padding: '0 18px', display: 'flex', alignItems: 'center', fontSize: 15, color: 'var(--muted)' }}>Nothing scheduled</div>
        : items.map(item => <AgendaRow key={item.key} item={item} today={today} />)}
    </div>
  )
}

/** Heading + agenda for a date, without its own card (desktop calendar). */
export function DayAgenda({ iso, entry, today }) {
  const items = entryItems(entry, iso)
  const dateLabel = new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric',
  })
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
        <div style={{ fontFamily: 'var(--font-head)', fontSize: 18, fontWeight: 600, color: 'var(--text)' }}>{dateLabel}</div>
        {entry?.dots?.noSchool && <NoSchoolBadge />}
      </div>
      {items.length === 0
        ? <div style={{ fontSize: 15, color: 'var(--muted)', padding: '12px 0 4px' }}>Nothing scheduled</div>
        : <div style={{ margin: '0 -18px' }}>{items.map(item => <AgendaRow key={item.key} item={item} today={today} />)}</div>}
    </div>
  )
}
