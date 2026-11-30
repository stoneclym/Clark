import { triggerHaptic } from './lib/haptics.js'
import { Icon } from './ui.jsx'

/** Round glass month-navigation button (Calendar tab + desktop calendar). */
export function MonthArrow({ dir, onClick }) {
  return (
    <button
      className="c press"
      onClick={() => { triggerHaptic(); onClick() }}
      aria-label={dir === 'prev' ? 'Previous month' : 'Next month'}
      style={{ width: 36, height: 36, borderRadius: 18, border: 0, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text)', flex: 'none' }}
    >
      <Icon name={dir === 'prev' ? 'chevLeft' : 'chevRight'} size={16} stroke={2.2} />
    </button>
  )
}
