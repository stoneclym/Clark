/**
 * Calendar month logic — pure functions, no React, no queries.
 *
 * buildMonthData() makes one pass over the already-fetched tasks, clubs, and
 * settings and returns a per-day map for the visible month, so the grid and
 * the day-detail sheet both do O(1) lookups. Dates come from the deadline
 * engine's stored values (due_date_calc / due_at) — never recomputed here —
 * with the legacy display-string parser as fallback for old rows.
 */

import { todayISO, addDays, weekdayOf } from '../../supabase/functions/_shared/scheduleContext.js'
import { computeDeadline, inferKind } from '../../supabase/functions/_shared/deadlineEngine.js'
import { getTaskDateInfo } from './taskDates.js'

export const DOT_COLORS = {
  due: 'var(--accent)',
  noSchool: '#9A56B3',
  overdue: '#D0453A',
  meeting: '#3E9E5C',
}

const CLARK_ISO = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Deadline-logic date of a task as Clark-local "YYYY-MM-DD", or null. */
export function taskDateISO(task) {
  if (task?.due_date_calc) return String(task.due_date_calc).slice(0, 10)
  if (task?.due_at) return CLARK_ISO.format(new Date(task.due_at))
  const legacy = getTaskDateInfo(task)
  return legacy.hasRealDate && legacy.date ? CLARK_ISO.format(legacy.date) : null
}

export function taskKind(task) {
  if (['assignment', 'test', 'event'].includes(task?.kind)) return task.kind
  return inferKind(task?.title || '', task?.original_due_text || task?.due_date || '')
}

/**
 * Resolve each club's current next_meeting text to a calendar date via the
 * deadline engine (kind 'event' → actual day, explicit time preserved).
 * The club-card model stores no absolute date, so this is relative to now —
 * only the upcoming occurrence of each club's active meeting is placeable.
 */
export function resolveClubMeetings(clubs, settings, now = new Date()) {
  return (clubs || [])
    .filter(c => c.next_meeting)
    .map(club => {
      const deadline = computeDeadline({ kind: 'event', dueText: club.next_meeting }, settings, now)
      return deadline.due_date_calc
        ? { clubId: club.id, clubName: club.name, when: club.next_meeting, date: deadline.due_date_calc, dueAt: deadline.due_at }
        : null
    })
    .filter(Boolean)
}

// Same created_at ordering as the Tasks card applies within a single date.
export function compareByCreatedAt(a, b) {
  return new Date(a.created_at || 0) - new Date(b.created_at || 0)
}

/** Month grid cells: leading nulls to align weekday, then 1..daysInMonth. */
export function monthGrid(year, monthIndex) {
  const firstISO = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  const cells = []
  for (let i = 0; i < weekdayOf(firstISO); i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7) cells.push(null)
  const weeks = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/**
 * One pass over tasks + clubs + no-school dates for a visible month.
 *
 * @returns Map<"YYYY-MM-DD", {
 *   dots: { due, overdue, noSchool, meeting },   // independent booleans
 *   meetings: [...], tests: [...], others: [...] // day-sheet blocks, in order
 * }>
 */
export function buildMonthData({ year, monthIndex, tasks, clubs, settings, now = new Date() }) {
  const today = todayISO(now)
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`
  const days = new Map()

  const dayEntry = (iso) => {
    if (!days.has(iso)) {
      days.set(iso, {
        dots: { due: false, overdue: false, noSchool: false, meeting: false },
        meetings: [],
        tests: [],
        others: [],
      })
    }
    return days.get(iso)
  }

  // No-school days (purple) — settings drive these for any month.
  for (const iso of settings?.no_school_dates || []) {
    if (iso.startsWith(prefix)) dayEntry(iso).dots.noSchool = true
  }

  // Open tasks on their deadline-logic date. Overdue is derived from the
  // stored date being before today, so the red dot is permanent record —
  // nothing ever clears it while the item stays open.
  for (const task of tasks || []) {
    if (task.done) continue
    const iso = taskDateISO(task)
    if (!iso || !iso.startsWith(prefix)) continue

    const entry = dayEntry(iso)
    const overdue = iso < today
    if (overdue) entry.dots.overdue = true
    else entry.dots.due = true

    if (taskKind(task) === 'test') entry.tests.push(task)
    else entry.others.push(task)
  }

  // Club meetings (green) from the club-card data model.
  for (const meeting of resolveClubMeetings(clubs, settings, now)) {
    if (!meeting.date.startsWith(prefix)) continue
    const entry = dayEntry(meeting.date)
    entry.dots.meeting = true
    entry.meetings.push(meeting)
  }

  // Day-sheet ordering: meetings first, then tests, then the rest, each
  // ordered by created_at same as the Tasks card.
  for (const entry of days.values()) {
    entry.tests.sort(compareByCreatedAt)
    entry.others.sort(compareByCreatedAt)
  }

  return days
}

/** Dots for a day in fixed display order — all shown, never merged. */
export function dayDots(entry) {
  if (!entry) return []
  const { dots } = entry
  const list = []
  if (dots.due) list.push(DOT_COLORS.due)
  if (dots.noSchool) list.push(DOT_COLORS.noSchool)
  if (dots.overdue) list.push(DOT_COLORS.overdue)
  if (dots.meeting) list.push(DOT_COLORS.meeting)
  return list
}

/**
 * Flat, date-ordered agenda of open tasks + club meetings from `fromISO`
 * (inclusive) through `days` days later — spans months, unlike
 * buildMonthData. Each item: { key, iso, kind: 'meeting'|'test'|'due',
 * title, task?, meeting? }.
 */
export function agendaItems({ tasks, clubs, settings, fromISO, days = 14, now = new Date() }) {
  const start = fromISO || todayISO(now)
  const end = addDays(start, days)
  const items = []
  for (const task of tasks || []) {
    if (task.done) continue
    const iso = taskDateISO(task)
    if (!iso || iso < start || iso > end) continue
    items.push({ key: `t-${task.id}`, iso, kind: taskKind(task) === 'test' ? 'test' : 'due', title: task.title, task })
  }
  for (const meeting of resolveClubMeetings(clubs, settings, now)) {
    if (meeting.date < start || meeting.date > end) continue
    items.push({ key: `m-${meeting.clubId}`, iso: meeting.date, kind: 'meeting', title: meeting.clubName, meeting })
  }
  const rank = { meeting: 0, test: 1, due: 2 }
  items.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : rank[a.kind] - rank[b.kind]))
  return items
}

/**
 * The next scheduled *event* (club meeting, or a test/event-kind task) that
 * hasn't happened yet — for the Today "Next up" tile.
 */
export function nextUpItem({ tasks, clubs, settings, now = new Date() }) {
  const today = todayISO(now)
  const candidates = []
  for (const m of resolveClubMeetings(clubs, settings, now)) {
    if (m.date < today) continue
    if (m.dueAt && new Date(m.dueAt) < now && m.date === today && /\d/.test(m.when)) continue
    candidates.push({ title: m.clubName, iso: m.date, at: m.dueAt ? new Date(m.dueAt) : null, source: { due_at: m.dueAt, due_date_calc: m.date, original_due_text: m.when }, kind: 'meeting' })
  }
  for (const t of tasks || []) {
    if (t.done) continue
    const kind = taskKind(t)
    if (kind !== 'test' && kind !== 'event') continue
    const iso = taskDateISO(t)
    if (!iso || iso < today) continue
    candidates.push({ title: t.title, iso, at: t.due_at ? new Date(t.due_at) : null, source: t, kind })
  }
  candidates.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0)))
  return candidates[0] || null
}

export { todayISO, addDays }
