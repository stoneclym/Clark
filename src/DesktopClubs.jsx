import { useClubs } from './hooks/useClubs.js'
import { useSchedule } from './hooks/useSchedule.js'
import { ClubCard } from './ClubsScreen.jsx'
import { SPACE } from './lib/spacing.js'

/** Full-width Clubs band below the 3-column grid — reuses the exact
    same ClubCard component and useClubs() data as the mobile Clubs tab
    (role, next meeting, task list, toggle/delete behavior all included
    unchanged), just laid out as a 2x2 desktop grid instead of mobile's
    single-column stack. */
export default function DesktopClubs() {
  const { clubs, toggleClubTask, deleteMeeting } = useClubs()
  const { settings } = useSchedule()

  return (
    <div style={{ padding: '36px 32px 48px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 18 }}>
        <div style={{ fontFamily: 'var(--font-head)', fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text)' }}>
          Clubs
        </div>
        <div style={{ fontSize: 15, color: 'var(--muted)' }}>{clubs.length} roles</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: SPACE.card }}>
        {clubs.map(club => (
          <ClubCard key={club.id} club={club} onToggleTask={toggleClubTask} onDeleteMeeting={deleteMeeting} settings={settings} />
        ))}
      </div>
    </div>
  )
}
