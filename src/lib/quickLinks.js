export const QUICK_LINKS = [
  {
    id: 'outlook',
    label: 'Outlook',
    icon: 'mail',
    deepLink: 'ms-outlook://',
    webUrl: 'https://outlook.office.com/mail/',
  },
  {
    id: 'canvas',
    label: 'Canvas',
    icon: 'canvas',
    deepLink: 'canvas-courses://',
    webUrl: 'https://nhcs.instructure.com',
  },
  {
    id: 'ic',
    label: 'Infinite Campus',
    icon: 'campus',
    deepLink: 'shortcuts://run-shortcut?name=Open%20Campus%20Student',
    webUrl: 'https://650.ncsis.gov/campus/portal/students/psu650nhcs.jsp',
  },
  {
    id: 'gchat',
    label: 'Google Chat',
    icon: 'gchat',
    // Google Chat has no public URL scheme (googlechat:// is rejected), and
    // opening chat.google.com leaves a blank in-app browser behind. Like
    // Infinite Campus, it goes through an iPhone Shortcut named
    // "Open Google Chat" whose one action is Open App → Google Chat.
    deepLink: 'shortcuts://run-shortcut?name=Open%20Google%20Chat',
    webUrl: 'https://chat.google.com/',
  },
]

function openExternal(url) {
  // In the iPhone home-screen app, some sites (Google Chat) open in Clark's
  // in-app browser, hand off to their native app, and leave that browser
  // sitting on a blank page. Keep a handle (no 'noopener') and close it
  // once you come back to Clark, so you land on Clark, not a white page.
  // Everywhere else this is a normal new tab, left alone.
  const iosHomeScreenApp = window.navigator.standalone === true
  if (!iosHomeScreenApp) {
    const w = window.open(url, '_blank', 'noopener,noreferrer')
    if (w) w.opener = null
    return
  }
  const externalWindow = window.open(url, '_blank')
  if (!externalWindow) return
  try { externalWindow.opener = null } catch { /* cross-origin */ }

  let wasHidden = false
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') { wasHidden = true; return }
    if (!wasHidden) return
    document.removeEventListener('visibilitychange', onVisibility)
    try { externalWindow.close() } catch { /* already gone */ }
  }
  document.addEventListener('visibilitychange', onVisibility)
}

const IS_IOS = typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

export function openApp(deepLink, webUrl) {
  // iPhone Shortcuts links only make sense on the phone; elsewhere go
  // straight to the website instead of a "can't open" prompt.
  if (deepLink?.startsWith('shortcuts://') && !IS_IOS) deepLink = null
  if (!deepLink) {
    openExternal(webUrl)
    return
  }

  // Try the native-app scheme from the current PWA window so iOS treats it
  // like a user-initiated app handoff, not a blocked popup or hidden frame.
  // If the app opens, Clark becomes hidden and we skip the web fallback.
  let openedNative = false
  const markOpenedNative = () => {
    if (document.visibilityState === 'hidden') openedNative = true
  }
  document.addEventListener('visibilitychange', markOpenedNative, { once: true })

  window.location.href = deepLink

  setTimeout(() => {
    document.removeEventListener('visibilitychange', markOpenedNative)

    if (!openedNative && document.visibilityState === 'visible') {
      openExternal(webUrl)
    }
  }, 1600)
}
