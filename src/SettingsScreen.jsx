import { useState, useEffect, useRef } from 'react'
import { supabase, invokeErrorMessage } from './lib/supabase.js'
import { sentenceCaseTaskTitle } from './lib/taskTitles.js'
import { getTaskDateInfo } from './lib/taskDates.js'
import { redirectToMicrosoftAuthorize } from './lib/microsoftAuth.js'
import { registerBiometric, storeCredentialId, getStoredCredentialId, clearCredentialId } from './lib/webauthn.js'
import { useReducedMotion } from './lib/motionPrefs.js'
import { triggerHaptic } from './lib/haptics.js'
import ConfirmDialog from './ConfirmDialog.jsx'
import { useTheme, THEMES, THEME_NAMES, MODES, accentFor } from './lib/theme.js'
import { Icon, IconButton, Segmented } from './ui.jsx'

const sectionLabel = { fontSize: 13, fontWeight: 600, color: 'var(--muted)', padding: '0 4px', marginBottom: 8 }
const groupStyle = { borderRadius: 28, overflow: 'hidden' }
const pill = (kind) => ({
  height: 36, padding: '0 16px', borderRadius: 18, fontSize: 14, fontWeight: 600, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
  background: kind === 'danger' ? 'var(--dangerSoft)' : 'var(--accentSoft)',
  color: kind === 'danger' ? 'var(--danger)' : 'var(--accentText)',
})
const rowIcon = { width: 36, height: 36, borderRadius: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }

function AppearanceSection() {
  const { prefs, setPrefs } = useTheme()
  const accent = accentFor(prefs)
  return (
    <div>
      <div style={sectionLabel}>Appearance</div>
      <div className="g" style={{ ...groupStyle, padding: '4px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 56, borderBottom: '.5px solid var(--hair)' }}>
          <span style={{ fontSize: 17, color: 'var(--text)' }}>Mode</span>
          <Segmented label="Appearance mode" options={MODES} value={prefs.mode} onChange={(mode) => { triggerHaptic(); setPrefs({ mode }) }} />
        </div>
        <div style={{ padding: '14px 0 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
            <span style={{ fontSize: 17, color: 'var(--text)' }}>Theme</span>
            <span style={{ fontSize: 15, color: 'var(--muted)' }}>{prefs.theme}</span>
          </div>
          <div role="radiogroup" aria-label="Theme color" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 12 }}>
            {THEME_NAMES.map(name => {
              const on = prefs.theme === name
              const color = name === 'Custom' ? prefs.custom : THEMES[name]
              const swatch = (
                <span style={{
                  width: 44, height: 44, borderRadius: 22, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: name === 'Custom' ? `conic-gradient(from 0deg, #E5484D, #F5A524, #46A758, #12A594, #3E63DD, #8E4EC6, #E5484D)` : color,
                  boxShadow: on ? `0 0 0 3px var(--bg), 0 0 0 5px ${color}` : 'inset 0 0 0 1px rgba(0,0,0,.08)',
                  color: '#fff', transition: 'box-shadow 160ms ease',
                }}>
                  {name === 'Custom'
                    ? <span style={{ width: 20, height: 20, borderRadius: 10, background: color, boxShadow: '0 0 0 2px #fff' }} />
                    : on && <Icon name="check" size={18} stroke={2.6} />}
                </span>
              )
              const labelEl = <span style={{ fontSize: 12, fontWeight: on ? 600 : 500, color: on ? 'var(--text)' : 'var(--muted)' }}>{name}</span>
              const cellStyle = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, cursor: 'pointer', background: 'none', border: 0, padding: 0, position: 'relative' }
              if (name === 'Custom') {
                return (
                  <label key={name} style={cellStyle} aria-label="Custom color">
                    {swatch}{labelEl}
                    <input
                      type="color"
                      value={prefs.custom}
                      onClick={() => setPrefs({ theme: 'Custom' })}
                      onChange={(e) => setPrefs({ theme: 'Custom', custom: e.target.value })}
                      style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', cursor: 'pointer', border: 0, padding: 0 }}
                    />
                  </label>
                )
              }
              return (
                <button key={name} role="radio" aria-checked={on} aria-label={name} className="press" style={cellStyle} onClick={() => { triggerHaptic(); setPrefs({ theme: name }) }}>
                  {swatch}{labelEl}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div style={{ fontSize: 13, color: 'var(--muted)', padding: '8px 4px 0' }}>
        Every color in Clark comes from your theme. Current accent <span style={{ fontFamily: 'ui-monospace, monospace' }}>{accent.toUpperCase()}</span>.
      </div>
    </div>
  )
}

const EDGE_ZONE = 28 // px from the left screen edge the gesture must start within
const SWIPE_BACK_THRESHOLD = 80
const SWIPE_BACK_VELOCITY = 0.5 // px/ms flick

function relativeTimestamp(value) {
  if (!value) return ''
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const ARCHIVE_PAGE = 50

function archiveQuery(kind, from) {
  const to = from + ARCHIVE_PAGE - 1
  if (kind === 'tasks') return supabase.from('tasks').select('*', { count: 'exact' }).eq('done', true).order('created_at', { ascending: false }).range(from, to)
  if (kind === 'meetings') return supabase.from('completed_meetings').select('*', { count: 'exact' }).order('completed_at', { ascending: false }).range(from, to)
  return supabase.from('club_tasks').select('*, clubs(name)', { count: 'exact' }).eq('done', true).order('created_at', { ascending: false }).range(from, to)
}

function ArchiveSection({ title, items, total, loading, expanded, onToggle, renderItem, emptyText, onLoadMore, loadingMore }) {
  const contentRef = useRef(null)
  const [maxHeight, setMaxHeight] = useState(0)

  useEffect(() => {
    if (expanded && contentRef.current) setMaxHeight(contentRef.current.scrollHeight)
    else setMaxHeight(0)
  }, [expanded, items, loading])

  return (
    <div className="g" style={groupStyle}>
      <button
        className="press-soft"
        onClick={() => { triggerHaptic(); onToggle() }}
        aria-expanded={expanded}
        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 56, padding: '0 18px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--text)' }}
      >
        <span style={{ flex: 1, textAlign: 'left', fontSize: 17 }}>{title}</span>
        {(total || items.length) > 0 && <span style={{ fontSize: 15, color: 'var(--muted)' }}>{total || items.length}</span>}
        <Icon name="chevDown" size={16} stroke={2} style={{ color: 'var(--muted)', transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>
      <div style={{ overflow: 'hidden', maxHeight, opacity: expanded ? 1 : 0, transition: 'max-height 0.28s ease, opacity 0.22s ease' }}>
        <div ref={contentRef} style={{ borderTop: '.5px solid var(--hair)' }}>
          {loading ? (
            <div style={{ fontSize: 15, color: 'var(--muted)', padding: '16px 18px' }}>Loading…</div>
          ) : items.length === 0 ? (
            <div style={{ fontSize: 15, color: 'var(--muted)', padding: '16px 18px' }}>{emptyText}</div>
          ) : (
            <>
              {items.map((item, i) => renderItem(item, i))}
              {total > items.length && (
                <button
                  onClick={() => { triggerHaptic(); onLoadMore() }}
                  disabled={loadingMore}
                  style={{ display: 'block', width: '100%', minHeight: 52, border: 0, borderTop: '.5px solid var(--hair)', background: 'transparent', color: 'var(--accentText)', fontSize: 15, fontWeight: 600, cursor: loadingMore ? 'default' : 'pointer', fontFamily: 'inherit' }}
                >
                  {loadingMore ? 'Loading…' : `Show ${Math.min(ARCHIVE_PAGE, total - items.length)} more · ${total - items.length} older`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function ArchiveRow({ isFirst, label, sublabel, onRestore, onDelete }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 18px', borderTop: isFirst ? 'none' : '.5px solid var(--hair)' }}>
      <span style={{ flexShrink: 0, width: 22, height: 22, borderRadius: 11, background: 'var(--accent)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={12} stroke={3} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, color: 'var(--muted)', textDecoration: 'line-through', lineHeight: 1.3 }}>{label}</div>
        {sublabel && <div style={{ fontSize: 13, color: 'var(--faint)', marginTop: 2 }}>{sublabel}</div>}
      </div>
      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
        <button onClick={onRestore} style={{ ...pill(), height: 32, padding: '0 12px', fontSize: 13 }}>Restore</button>
        <button onClick={onDelete} style={{ ...pill('danger'), height: 32, padding: '0 12px', fontSize: 13 }}>Delete</button>
      </div>
    </div>
  )
}

export default function SettingsScreen({ onBack, embedded = false }) {
  const [completedTasks, setCompletedTasks] = useState([])
  const [completedMeetings, setCompletedMeetings] = useState([])
  const [completedClubTasks, setCompletedClubTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [outlookConnecting, setOutlookConnecting] = useState(false)
  const [expanded, setExpanded] = useState({ tasks: true, meetings: false, clubTasks: false })
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false)

  const [biometricEnabled, setBiometricEnabled] = useState(() => !!getStoredCredentialId())
  const [biometricBusy, setBiometricBusy] = useState(false)
  const [biometricError, setBiometricError] = useState(null)

  // Left-edge swipe-right-to-go-back — distinct from sheets' vertical
  // drag-to-dismiss. The back chevron button below does the same thing;
  // both need to work, this doesn't replace it.
  const reducedMotion = useReducedMotion()
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const swipe = useRef(null) // { x, y, t, active }
  const scrollRef = useRef(null)

  const onSwipeTouchStart = (e) => {
    const x = e.touches[0].clientX
    if (x > EDGE_ZONE) return
    swipe.current = { x, y: e.touches[0].clientY, t: Date.now(), active: true }
    setDragging(true)
  }
  const onSwipeTouchEnd = (e) => {
    setDragging(false)
    if (!swipe.current?.active) { swipe.current = null; setDragX(0); return }
    const dx = e.changedTouches[0].clientX - swipe.current.x
    const dt = Math.max(1, Date.now() - swipe.current.t)
    const velocity = dx / dt
    swipe.current = null
    if (dx > SWIPE_BACK_THRESHOLD || velocity > SWIPE_BACK_VELOCITY) {
      onBack()
    } else {
      setDragX(0)
    }
  }

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    // Native (non-passive) listener so preventDefault can actually stop
    // the page from also scrolling vertically once this is confirmed to
    // be a horizontal back-swipe — React's onTouchMove is passive and
    // can't do that.
    const onMove = (e) => {
      if (!swipe.current?.active || reducedMotion) return
      const dx = e.touches[0].clientX - swipe.current.x
      const dy = e.touches[0].clientY - swipe.current.y
      if (Math.abs(dy) > Math.abs(dx) * 1.5) {
        swipe.current.active = false
        setDragging(false)
        setDragX(0)
        return
      }
      if (dx > 0) {
        e.preventDefault()
        setDragX(dx)
      }
    }
    el.addEventListener('touchmove', onMove, { passive: false })
    return () => el.removeEventListener('touchmove', onMove)
  }, [reducedMotion])

  const registerFaceId = async () => {
    setBiometricBusy(true)
    setBiometricError(null)
    try {
      const { credential_id, public_key } = await registerBiometric()
      storeCredentialId(credential_id)
      await supabase.from('webauthn_credentials').upsert({ credential_id, public_key })
      setBiometricEnabled(true)
    } catch (err) {
      setBiometricError(err.message || 'Registration failed. Try again.')
    } finally {
      setBiometricBusy(false)
    }
  }

  const turnOffBiometric = async () => {
    const credId = getStoredCredentialId()
    clearCredentialId()
    setBiometricEnabled(false)
    if (credId) await supabase.from('webauthn_credentials').delete().eq('credential_id', credId)
  }

  const [msSettingsId, setMsSettingsId] = useState(null)
  const [msAccountEmail, setMsAccountEmail] = useState(null)
  const [msSyncing, setMsSyncing] = useState(false)
  const [msStatus, setMsStatus] = useState(null) // { type: 'error'|'success', text }

  const toggleSection = (key) => setExpanded(prev => ({ ...prev, [key]: !prev[key] }))

  const loadMsAccount = () => {
    supabase.from('settings').select('id, microsoft_account_email, microsoft_refresh_token')
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => {
        setMsSettingsId(data?.id ?? null)
        setMsAccountEmail(data?.microsoft_refresh_token ? data.microsoft_account_email : null)
      })
  }

  useEffect(() => {
    loadMsAccount()
    Promise.all([
      archiveQuery('tasks', 0),
      archiveQuery('meetings', 0),
      archiveQuery('clubTasks', 0),
    ]).then(([tasksRes, meetingsRes, clubTasksRes]) => {
      if (tasksRes.data) setCompletedTasks(tasksRes.data)
      if (meetingsRes.data) setCompletedMeetings(meetingsRes.data)
      if (clubTasksRes.data) setCompletedClubTasks(clubTasksRes.data)
      setTotals({ tasks: tasksRes.count ?? 0, meetings: meetingsRes.count ?? 0, clubTasks: clubTasksRes.count ?? 0 })
      setLoading(false)
    })
  }, [])

  // Everything completed stays in Supabase; the archive pages through it
  // ARCHIVE_PAGE rows at a time.
  const [totals, setTotals] = useState({ tasks: 0, meetings: 0, clubTasks: 0 })
  const [loadingMore, setLoadingMore] = useState(null)
  const archiveLists = {
    tasks: [completedTasks, setCompletedTasks],
    meetings: [completedMeetings, setCompletedMeetings],
    clubTasks: [completedClubTasks, setCompletedClubTasks],
  }
  const loadMore = async (kind) => {
    const [list, setList] = archiveLists[kind]
    setLoadingMore(kind)
    const { data, count } = await archiveQuery(kind, list.length)
    if (data) setList(prev => [...prev, ...data.filter(r => !prev.some(p => p.id === r.id))])
    if (count != null) setTotals(t => ({ ...t, [kind]: count }))
    setLoadingMore(null)
  }
  const dropFromTotal = (kind) => setTotals(t => ({ ...t, [kind]: Math.max(0, t[kind] - 1) }))

  const connectOutlook = () => {
    setOutlookConnecting(true)
    redirectToMicrosoftAuthorize()
  }

  const disconnectMicrosoft = async () => {
    if (!msSettingsId) return
    setConfirmingDisconnect(false)
    setMsStatus(null)
    await supabase.from('settings').update({
      microsoft_access_token: null,
      microsoft_refresh_token: null,
      microsoft_token_expiry: null,
      microsoft_account_email: null,
    }).eq('id', msSettingsId)
    setMsAccountEmail(null)
  }

  const syncMicrosoft = async () => {
    setMsSyncing(true)
    setMsStatus(null)
    try {
      const [mailRes, todoRes] = await Promise.all([
        supabase.functions.invoke('sync-outlook'),
        supabase.functions.invoke('sync-todo'),
      ])
      const errors = []
      if (mailRes.error) errors.push(`Mail: ${await invokeErrorMessage(mailRes.error)}`)
      else if (mailRes.data?.error) errors.push(`Mail: ${mailRes.data.error}`)
      if (todoRes.error) errors.push(`To Do: ${await invokeErrorMessage(todoRes.error)}`)
      else if (todoRes.data?.error) errors.push(`To Do: ${todoRes.data.error}`)

      setMsStatus(errors.length
        ? { type: 'error', text: errors.join(' · ') }
        : { type: 'success', text: `Synced ${mailRes.data?.synced ?? 0} email(s), ${todoRes.data?.pushed ?? 0} reminder(s).` })
    } catch (err) {
      setMsStatus({ type: 'error', text: err instanceof Error ? err.message : 'Sync failed' })
    } finally {
      setMsSyncing(false)
    }
  }

  const restoreTask = async (id) => {
    dropFromTotal('tasks')
    setCompletedTasks(prev => prev.filter(t => t.id !== id))
    await supabase.from('tasks').update({ done: false }).eq('id', id)
  }

  const deleteTask = async (id) => {
    dropFromTotal('tasks')
    setCompletedTasks(prev => prev.filter(t => t.id !== id))
    await supabase.from('tasks').delete().eq('id', id)
  }

  const restoreMeeting = async (meeting) => {
    dropFromTotal('meetings')
    setCompletedMeetings(prev => prev.filter(m => m.id !== meeting.id))
    if (meeting.club_id) {
      await supabase.from('clubs').update({ next_meeting: meeting.when_text }).eq('id', meeting.club_id)
    }
    await supabase.from('completed_meetings').delete().eq('id', meeting.id)
  }

  const deleteMeetingArchiveRow = async (id) => {
    dropFromTotal('meetings')
    setCompletedMeetings(prev => prev.filter(m => m.id !== id))
    await supabase.from('completed_meetings').delete().eq('id', id)
  }

  const restoreClubTask = async (id) => {
    dropFromTotal('clubTasks')
    setCompletedClubTasks(prev => prev.filter(t => t.id !== id))
    await supabase.from('club_tasks').update({ done: false }).eq('id', id)
  }

  const deleteClubTask = async (id) => {
    dropFromTotal('clubTasks')
    setCompletedClubTasks(prev => prev.filter(t => t.id !== id))
    await supabase.from('club_tasks').delete().eq('id', id)
  }

  return (
    <div
      ref={scrollRef}
      onTouchStart={embedded ? undefined : onSwipeTouchStart}
      onTouchEnd={onSwipeTouchEnd}
      style={{
        flex: 1, overflowY: 'auto', background: 'var(--bg)',
        transform: reducedMotion ? 'none' : `translateX(${dragX}px)`,
        transition: dragging ? 'none' : 'transform var(--spring)',
      }}
    >
      <header style={{ padding: 'calc(env(safe-area-inset-top, 0px) + 16px) 20px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {!embedded && <IconButton icon="back" label="Back" onClick={() => { triggerHaptic(); onBack() }} />}
        <h1 style={{ margin: 0, fontFamily: 'var(--font-head)', fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.05, color: 'var(--text)' }}>Settings</h1>
      </header>

      <div style={{ padding: '24px 16px 48px', display: 'flex', flexDirection: 'column', gap: 24, maxWidth: embedded ? 'none' : 640 }}>

        <AppearanceSection />

        {/* Microsoft (Outlook + To Do) */}
        <div>
          <div style={sectionLabel}>Outlook &amp; Microsoft To Do</div>
          <div className="g" style={groupStyle}>
            <div
              role={!msAccountEmail && !outlookConnecting ? 'button' : undefined}
              onClick={!msAccountEmail && !outlookConnecting ? connectOutlook : undefined}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', cursor: !msAccountEmail && !outlookConnecting ? 'pointer' : 'default', opacity: outlookConnecting ? 0.6 : 1 }}
            >
              <span style={{ ...rowIcon, background: '#0078D4', color: '#fff' }}><Icon name="mail" size={18} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 17, color: 'var(--text)', overflowWrap: 'anywhere' }}>
                  {outlookConnecting ? 'Redirecting…' : msAccountEmail ? `Connected as ${msAccountEmail}` : 'Connect Microsoft account'}
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 1 }}>
                  {msAccountEmail ? 'Mail sync and Microsoft To Do reminders' : 'Sign in to sync mail and push reminders to To Do'}
                </div>
              </div>
              {!msAccountEmail && !outlookConnecting && <Icon name="chevRight" size={16} stroke={2} style={{ color: 'var(--muted)' }} />}
            </div>

            {msAccountEmail && (
              <div style={{ display: 'flex', gap: 8, padding: '0 18px 16px 66px' }}>
                <button onClick={syncMicrosoft} disabled={msSyncing} style={{ ...pill(), opacity: msSyncing ? 0.6 : 1, cursor: msSyncing ? 'default' : 'pointer' }}>
                  {msSyncing ? 'Syncing…' : 'Sync now'}
                </button>
                <button onClick={() => setConfirmingDisconnect(true)} style={pill('danger')}>Disconnect</button>
              </div>
            )}

            {msStatus && (
              <div style={{ margin: '0 18px 16px', padding: '10px 14px', borderRadius: 12, fontSize: 14, lineHeight: 1.4, background: msStatus.type === 'error' ? 'var(--dangerSoft)' : 'var(--accentSoft)', color: msStatus.type === 'error' ? 'var(--danger)' : 'var(--accentText)' }}>
                {msStatus.text}
              </div>
            )}
          </div>
        </div>

        {/* Face ID / Touch ID */}
        <div>
          <div style={sectionLabel}>Face ID &amp; Touch ID</div>
          <div className="g" style={groupStyle}>
            <div
              role={!biometricEnabled && !biometricBusy ? 'button' : undefined}
              onClick={!biometricEnabled && !biometricBusy ? registerFaceId : undefined}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', cursor: !biometricEnabled && !biometricBusy ? 'pointer' : 'default', opacity: biometricBusy ? 0.6 : 1 }}
            >
              <span style={{ ...rowIcon, background: 'var(--accentSoft)', color: 'var(--accentText)' }}><Icon name="faceId" size={20} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 17, color: 'var(--text)' }}>
                  {biometricBusy ? 'Setting up…' : biometricEnabled ? 'Enabled on this device' : 'Set up Face ID / Touch ID'}
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 1 }}>
                  {biometricEnabled ? 'Unlocks Clark instead of your passcode' : 'Tap to register this device’s biometric unlock'}
                </div>
              </div>
              {!biometricEnabled && !biometricBusy && <Icon name="chevRight" size={16} stroke={2} style={{ color: 'var(--muted)' }} />}
            </div>

            {biometricEnabled && (
              <div style={{ display: 'flex', gap: 8, padding: '0 18px 16px 66px' }}>
                <button onClick={turnOffBiometric} style={pill('danger')}>Turn off</button>
              </div>
            )}

            {biometricError && (
              <div style={{ margin: '0 18px 16px', padding: '10px 14px', borderRadius: 12, fontSize: 14, lineHeight: 1.4, background: 'var(--dangerSoft)', color: 'var(--danger)' }}>
                {biometricError}
              </div>
            )}
          </div>
        </div>

        <div>
        <div style={sectionLabel}>Archive</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Completed Tasks */}
        <ArchiveSection
          title="Completed tasks"
          items={completedTasks}
          total={totals.tasks}
          onLoadMore={() => loadMore('tasks')}
          loadingMore={loadingMore === 'tasks'}
          loading={loading}
          expanded={expanded.tasks}
          onToggle={() => toggleSection('tasks')}
          emptyText="No completed tasks yet"
          renderItem={(task, i) => {
            const dateInfo = getTaskDateInfo(task)
            return (
              <ArchiveRow
                key={task.id}
                isFirst={i === 0}
                label={sentenceCaseTaskTitle(task.title)}
                sublabel={dateInfo.label && (
                  <span style={{ color: dateInfo.isPast ? 'var(--danger)' : 'var(--faint)' }}>{dateInfo.label}</span>
                )}
                onRestore={() => restoreTask(task.id)}
                onDelete={() => deleteTask(task.id)}
              />
            )
          }}
        />

        {/* Completed Meetings */}
        <ArchiveSection
          title="Completed meetings"
          items={completedMeetings}
          total={totals.meetings}
          onLoadMore={() => loadMore('meetings')}
          loadingMore={loadingMore === 'meetings'}
          loading={loading}
          expanded={expanded.meetings}
          onToggle={() => toggleSection('meetings')}
          emptyText="No completed meetings yet"
          renderItem={(meeting, i) => (
            <ArchiveRow
              key={meeting.id}
              isFirst={i === 0}
              label={`${meeting.club_name} — ${meeting.when_text}`}
              sublabel={relativeTimestamp(meeting.completed_at)}
              onRestore={() => restoreMeeting(meeting)}
              onDelete={() => deleteMeetingArchiveRow(meeting.id)}
            />
          )}
        />

        {/* Completed Club Tasks */}
        <ArchiveSection
          title="Completed club tasks"
          items={completedClubTasks}
          total={totals.clubTasks}
          onLoadMore={() => loadMore('clubTasks')}
          loadingMore={loadingMore === 'clubTasks'}
          loading={loading}
          expanded={expanded.clubTasks}
          onToggle={() => toggleSection('clubTasks')}
          emptyText="No completed club tasks yet"
          renderItem={(task, i) => (
            <ArchiveRow
              key={task.id}
              isFirst={i === 0}
              label={task.task_text}
              sublabel={task.clubs?.name}
              onRestore={() => restoreClubTask(task.id)}
              onDelete={() => deleteClubTask(task.id)}
            />
          )}
        />

        </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmingDisconnect}
        title="Disconnect Outlook?"
        body="Clark will stop syncing your inbox and reminders until you reconnect."
        confirmLabel="Disconnect"
        onCancel={() => setConfirmingDisconnect(false)}
        onConfirm={disconnectMicrosoft}
      />
    </div>
  )
}
