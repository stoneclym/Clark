import { useState, useEffect, useCallback, useRef, Component } from 'react'
import TabBar from './TabBar.jsx'
import TodayScreen from './TodayScreen.jsx'
import ClubsScreen from './ClubsScreen.jsx'
import CalendarScreen from './CalendarScreen.jsx'
import InboxScreen from './InboxScreen.jsx'
import AskScreen from './AskScreen.jsx'
import Sheet from './Sheet.jsx'
import SettingsScreen from './SettingsScreen.jsx'
import SetupScreen from './SetupScreen.jsx'
import { supabase, invokeErrorMessage } from './lib/supabase.js'
import { clearCredentialId } from './lib/webauthn.js'
import { useIsDesktop } from './lib/useBreakpoint.js'
import LockScreen from './LockScreen.jsx'
import DesktopApp from './DesktopApp.jsx'
import { ThemeContext, loadThemePrefs, saveThemePrefs, accentFor, themeVars, themeColorHex } from './lib/theme.js'

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(err) { return { error: err } }
  render() {
    if (this.state.error) {
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
          <div style={{ fontFamily: 'var(--font-head)', fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>Something went wrong</div>
          <div style={{ fontSize: 13, color: 'var(--muted)', textAlign: 'center', lineHeight: 1.5 }}>
            {this.state.error?.message || 'Unknown error'}
          </div>
          <button
            onClick={() => { this.setState({ error: null }); window.location.reload() }}
            style={{ height: 44, padding: '0 20px', borderRadius: 22, background: 'var(--accent)', color: '#fff', border: 'none', fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
          >
            Reload Clark
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

// Reserved space at the bottom of each scrollable tab so its last content
// isn't hidden behind the floating tab bar, which overlays content rather
// than reserving its own row in the layout.
const TAB_BAR_CLEARANCE = 100

function systemPrefersDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

export default function App() {
  const isDesktop = useIsDesktop()
  const [screen, setScreen] = useState('today')
  const [previousScreen, setPreviousScreen] = useState('today')
  const [systemDark, setSystemDark] = useState(systemPrefersDark)
  const [themePrefs, setThemePrefsState] = useState(loadThemePrefs)
  const setThemePrefs = useCallback((next) => {
    setThemePrefsState(prev => {
      const value = typeof next === 'function' ? next(prev) : { ...prev, ...next }
      saveThemePrefs(value)
      return value
    })
  }, [])
  const [filter, setFilter] = useState('All')
  const [focusEmail, setFocusEmail] = useState(null) // { id, token } | null
  const [askOpen, setAskOpen] = useState(false)
  const [desktopSection, setDesktopSection] = useState('today')
  const closeAsk = useCallback(() => setAskOpen(false), [])

  // Auth state: null=checking, false=locked, true=unlocked
  const [authed, setAuthed] = useState(null)
  const [oauthMessage, setOauthMessage] = useState(null)
  const todayScrollRef = useRef(null)
  const clubsScrollRef = useRef(null)
  const calendarScrollRef = useRef(null)
  const inboxScrollRef = useRef(null)

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!media) return

    const syncSystemTheme = () => setSystemDark(media.matches)
    syncSystemTheme()

    media.addEventListener('change', syncSystemTheme)
    return () => media.removeEventListener('change', syncSystemTheme)
  }, [])

  useEffect(() => {
    // Handle Microsoft OAuth callback (?code=...&state=outlook_auth on success,
    // or ?error=...&error_description=...&state=outlook_auth if Microsoft itself
    // rejected the request — e.g. account-type or redirect-URI mismatch — before
    // ever redeeming an authorization code).
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const state = params.get('state')
    const oauthError = params.get('error')

    if (oauthError && state === 'outlook_auth') {
      window.history.replaceState({}, '', window.location.pathname)
      sessionStorage.setItem('clark_unlocked', '1')
      setAuthed(true)
      setScreen('settings')
      setOauthMessage({
        type: 'error',
        text: `Microsoft sign-in failed: ${params.get('error_description') || oauthError}`,
      })
      return
    }

    if (code && state === 'outlook_auth') {
      window.history.replaceState({}, '', window.location.pathname)
      sessionStorage.setItem('clark_unlocked', '1')
      setAuthed(true)
      supabase.functions.invoke('microsoft-callback', {
        body: { code, redirect_uri: window.location.origin },
      }).then(async ({ data, error }) => {
        if (error || data?.error) {
          setOauthMessage({ type: 'error', text: error ? await invokeErrorMessage(error) : data.error })
        } else {
          setOauthMessage({ type: 'success', text: data?.account_email ? `Connected to Microsoft as ${data.account_email}.` : 'Connected to Microsoft.' })
        }
        setScreen('settings')
      })
      return
    }

    // Stay unlocked for the browser session — sessionStorage clears itself
    // when the tab actually closes, so a refresh/navigation doesn't
    // re-prompt Face ID/Touch ID, but reopening the tab does.
    setAuthed(sessionStorage.getItem('clark_unlocked') === '1')
  }, [])

  const handleUnlock = useCallback((opts = {}) => {
    sessionStorage.setItem('clark_unlocked', '1')
    if (opts.reset) {
      clearCredentialId()
      setScreen('setup')
    }
    setAuthed(true)
  }, [])

  const handleLock = useCallback(() => {
    sessionStorage.removeItem('clark_unlocked')
    setAuthed(false)
  }, [])

  // Navigating to the Inbox tab with a specific email in mind — token makes
  // re-tapping the same preview twice still trigger a fresh scroll, since
  // React would otherwise bail out of an effect keyed on an unchanged id.
  const openInbox = useCallback((emailId = null) => {
    setFocusEmail(emailId ? { id: emailId, token: Date.now() } : null)
    setScreen('inbox')
  }, [])

  const openCalendar = useCallback(() => setScreen('calendar'), [])

  const dark = themePrefs.mode === 'System' ? systemDark : themePrefs.mode === 'Dark'
  const accent = accentFor(themePrefs)
  const themeStyle = {
    ...themeVars(accent, dark),
    background: 'var(--bg)',
    color: 'var(--text)',
    colorScheme: dark ? 'dark' : 'light',
  }
  const frameProps = { className: 'app-frame', style: themeStyle, 'data-mode': dark ? 'dark' : 'light' }
  const themeValue = { prefs: themePrefs, setPrefs: setThemePrefs, dark, accent }

  // Status bar / browser chrome and the page around the phone mockup follow the theme.
  useEffect(() => {
    const color = themeColorHex(accent, dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
    document.documentElement.style.setProperty('--page-bg', dark ? '#050507' : '#E9EAEE')
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  }, [accent, dark])

  const showChrome = screen !== 'setup' && screen !== 'settings'

  const shell = (children) => (
    <ThemeContext.Provider value={themeValue}>
      <div className="app-shell">
        <div {...frameProps}>{children}</div>
      </div>
    </ThemeContext.Provider>
  )

  const oauthBanner = oauthMessage && (
    <div
      role="status"
      onClick={() => setOauthMessage(null)}
      style={{
        position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 12px)', left: 12, right: 12, zIndex: 50,
        background: oauthMessage.type === 'error' ? 'var(--danger)' : 'var(--accent)',
        color: '#fff', borderRadius: 22, padding: '14px 18px',
        fontSize: 15, lineHeight: 1.4, cursor: 'pointer',
        boxShadow: '0 12px 30px -12px rgba(0,0,0,0.45)',
      }}
    >
      {oauthMessage.text}
    </div>
  )

  if (authed === null) {
    return shell(
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontFamily: 'var(--font-head)', fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--faint)' }}>
          Clark
        </div>
      </div>
    )
  }

  if (authed === false) {
    return shell(<LockScreen onUnlock={handleUnlock} />)
  }

  const openSettings = () => { setPreviousScreen(screen); setAskOpen(false); setScreen('settings') }

  // Desktop (>=1024px): sidebar + one section at a time (DesktopApp).
  // Settings lives inside it as a section; Setup stays a full page.
  if (isDesktop) {
    const desktopPage = screen === 'settings' ? 'settings' : desktopSection
    return shell(
      <>
        {oauthBanner}
        {screen === 'setup' ? (
          <SetupScreen onComplete={() => { setAuthed(true); setScreen('today') }} />
        ) : (
          <DesktopApp
            page={desktopPage}
            onNavigate={(next) => {
              if (next === 'settings') { setScreen('settings'); return }
              setScreen('today')
              setDesktopSection(next)
            }}
            onLock={handleLock}
          />
        )}
      </>
    )
  }

  const layer = (id) => ({ position: 'absolute', inset: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: TAB_BAR_CLEARANCE, display: screen === id ? 'block' : 'none' })

  return shell(
    <>
      {oauthBanner}
      <ErrorBoundary>
        {/* All four tabs stay mounted in their own scroll layers, so
            switching tabs only toggles visibility: drafts, scroll position
            and expand/collapse state survive navigating away and back. */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          <div className="page-in" style={{ position: 'absolute', inset: 0, display: screen === 'today' ? 'block' : 'none' }}>
            <TodayScreen
              scrollRef={todayScrollRef}
              bottomClearance={TAB_BAR_CLEARANCE}
              filter={filter}
              onFilter={setFilter}
              onOpenCalendar={openCalendar}
              onOpenInbox={openInbox}
              onOpenSettings={openSettings}
              onLock={handleLock}
            />
          </div>
          <div ref={clubsScrollRef} className="page-in" style={layer('clubs')}>
            <ClubsScreen />
          </div>
          <div ref={calendarScrollRef} className="page-in" style={layer('calendar')}>
            <CalendarScreen />
          </div>
          <div ref={inboxScrollRef} className="page-in" style={layer('inbox')}>
            <InboxScreen focusEmail={focusEmail} />
          </div>
          {/* keepMounted so the conversation survives closing the sheet */}
          <Sheet
            open={askOpen && showChrome}
            onClose={closeAsk}
            variant="full"
            flush
            keepMounted
            dragHandleOnly
            ariaLabel="Ask Clark"
          >
            <AskScreen onBack={closeAsk} />
          </Sheet>
          {/* Full-page screens get their own full-height layer so their
              internal scroll has a definite height to scroll within. */}
          {screen === 'settings' && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column' }}>
              <SettingsScreen onBack={() => setScreen(previousScreen)} />
            </div>
          )}
          {screen === 'setup' && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column' }}>
              <SetupScreen onComplete={() => { setAuthed(true); setScreen('today') }} />
            </div>
          )}
        </div>
      </ErrorBoundary>

      {showChrome && (
        <TabBar screen={screen} onNavigate={(next) => {
          if (next === 'ask') { setAskOpen(true); return }
          if (next === screen) {
            const refs = { today: todayScrollRef, clubs: clubsScrollRef, calendar: calendarScrollRef, inbox: inboxScrollRef }
            refs[next]?.current?.scrollTo({ top: 0, behavior: 'smooth' })
          } else {
            setScreen(next)
          }
        }} />
      )}
    </>
  )
}
