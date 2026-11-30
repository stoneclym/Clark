import { useClubs } from './hooks/useClubs.js'
import { useSchedule } from './hooks/useSchedule.js'
import { computeDeadline } from '../supabase/functions/_shared/deadlineEngine.js'
import { compareTaskDates, shortDateLabel } from './lib/taskDates.js'
import { triggerHaptic } from './lib/haptics.js'
import { PageHeader, Avatar, RingCheck, Icon } from './ui.jsx'

export default function ClubsScreen() {
  const { clubs, loading, toggleClubTask, deleteMeeting } = useClubs()
  const { settings } = useSchedule()

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <PageHeader
        title="Clubs"
        right={!loading && <span style={{ fontSize: 15, color: 'var(--muted)', paddingBottom: 6 }}>{clubs.length} {clubs.length === 1 ? 'role' : 'roles'}</span>}
      />
      <div style={{ padding: '24px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {loading
          ? <div className="g" style={{ borderRadius: 28, padding: 18, fontSize: 15, color: 'var(--muted)' }}>Loading clubs…</div>
          : clubs.map(club => (
              <ClubCard key={club.id} club={club} onToggleTask={toggleClubTask} onDeleteMeeting={deleteMeeting} settings={settings} />
            ))}
      </div>
    </div>
  )
}

// Same date/time logic tasks use (computeDeadline) so a meeting entered as
// "Tuesday", "next Wednesday at 4", or "tomorrow at 3:30" always displays
// the same normalized way, regardless of phrasing.
function meetingLabel(whenText, settings) {
  const deadline = computeDeadline({ kind: 'event', dueText: whenText }, settings)
  const info = shortDateLabel(deadline)
  if (!info.hasRealDate) return whenText
  if (!info.date) return info.short
  // Full date for the club card: "Thu, Dec 3 · 8:05 AM"
  const day = info.dayDiff === 0 ? 'Today' : info.dayDiff === 1 ? 'Tomorrow'
    : info.date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' })
  const time = info.short.includes(' · ') ? info.short.split(' · ')[1] : null
  return time ? `${day} · ${time}` : day
}

const INITIAL_OVERRIDES = { 'spanish club': 'ES' }

function clubInitials(name) {
  const key = String(name || '').trim().toLowerCase()
  if (INITIAL_OVERRIDES[key]) return INITIAL_OVERRIDES[key]
  const words = String(name || '').split(/\s+/).filter(w => /^[A-Za-z]/.test(w) && !/^(of|the|and|for)$/i.test(w))
  return words.slice(0, 3).map(w => w[0].toUpperCase()).join('') || '?'
}

export function ClubCard({ club, onToggleTask, onDeleteMeeting, settings }) {
  const openTasks = (club.club_tasks || []).filter(t => !t.done).sort(compareTaskDates)
  const meeting = club.next_meeting ? meetingLabel(club.next_meeting, settings) : null

  return (
    <section aria-label={club.name} className="g" style={{ borderRadius: 28, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Avatar text={clubInitials(club.name)} size={44} fontSize={14} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
          <span style={{ fontFamily: 'var(--font-head)', fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--text)' }}>{club.name}</span>
          {club.role && <span style={{ fontSize: 14, color: 'var(--muted)' }}>{club.role}</span>}
        </div>
      </div>

      {/* Inner block: 28 card radius minus 16 padding = 12 */}
      <div className="c" style={{ borderRadius: 12, padding: '0 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, borderBottom: '.5px solid var(--hair)' }}>
          <span style={{ flex: 1, fontSize: 15, color: 'var(--muted)' }}>Next meeting</span>
          <span style={{ fontSize: 15, fontWeight: meeting ? 600 : 400, color: meeting ? 'var(--accentText)' : 'var(--muted)', textAlign: 'right' }}>
            {meeting || 'Not scheduled'}
          </span>
          {meeting && (
            <button
              onClick={(e) => { e.stopPropagation(); triggerHaptic(); onDeleteMeeting(club.id) }}
              aria-label={`Mark ${club.name} meeting done`}
              title="Mark meeting done"
              style={{ width: 28, height: 28, marginRight: -6, borderRadius: 14, border: 0, padding: 0, background: 'transparent', color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flex: 'none' }}
            >
              <Icon name="close" size={14} stroke={2.2} />
            </button>
          )}
        </div>
        {openTasks.map((task, i) => {
          const date = shortDateLabel(task)
          const toggle = () => { triggerHaptic(); onToggleTask(task.id, task.done) }
          return (
            <div
              key={task.id}
              onClick={toggle}
              style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '8px 0', borderBottom: i < openTasks.length - 1 ? '.5px solid var(--hair)' : 0, cursor: 'pointer' }}
            >
              <RingCheck checked={task.done} onChange={toggle} label={`Complete ${task.task_text}`} size={22} />
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                <span style={{ fontSize: 16, color: 'var(--text)' }}>{task.task_text}</span>
                {date.hasRealDate && (
                  <span style={{ fontSize: 13, color: date.isPast ? 'var(--danger)' : 'var(--muted)' }}>{date.isPast ? `Overdue · ${date.short}` : `Due ${date.short}`}</span>
                )}
              </div>
            </div>
          )
        })}
        {openTasks.length === 0 && (
          <div style={{ minHeight: 52, display: 'flex', alignItems: 'center', fontSize: 15, color: 'var(--muted)' }}>No open tasks</div>
        )}
      </div>
    </section>
  )
}
