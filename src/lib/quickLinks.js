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
    // No custom URL scheme — iOS rejects googlechat:// as an invalid
    // address. The web address opens Chat (in the app where iOS supports it).
    deepLink: null,
    webUrl: 'https://chat.google.com/',
  },
]

function openExternal(url) {
  const externalWindow = window.open(url, '_blank', 'noopener,noreferrer')
  if (externalWindow) externalWindow.opener = null
}

export function openApp(deepLink, webUrl) {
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
