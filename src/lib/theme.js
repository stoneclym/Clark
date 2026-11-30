import { createContext, useContext } from 'react'

/**
 * Clark's color system — every color derives from ONE theme (accent) color
 * plus a Light/Dark switch. Ported 1:1 from the Clark Refresh design's
 * token function so the app and the prototype produce identical values.
 */

export const THEMES = {
  Ocean: '#2563C9',
  Sage: '#3F7A55',
  Teal: '#137A84',
  Iris: '#5B5BD6',
  Plum: '#8B4AA8',
  Rose: '#B9476A',
  Graphite: '#4A4A50',
}
export const THEME_NAMES = [...Object.keys(THEMES), 'Custom']
export const DEFAULT_THEME = { theme: 'Ocean', custom: '#2563C9', mode: 'System' }
export const MODES = ['System', 'Light', 'Dark']

export const FONT_SANS = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
export const FONT_HEAD = "-apple-system, 'SF Pro Display', system-ui, sans-serif"
export const FONT_ROUND = "ui-rounded, 'SF Pro Rounded', -apple-system, system-ui, sans-serif"

const STORAGE_KEY = 'clark_theme'

export function loadThemePrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_THEME
    const parsed = JSON.parse(raw)
    return {
      theme: THEME_NAMES.includes(parsed.theme) ? parsed.theme : DEFAULT_THEME.theme,
      custom: /^#[0-9a-f]{6}$/i.test(parsed.custom || '') ? parsed.custom : DEFAULT_THEME.custom,
      mode: MODES.includes(parsed.mode) ? parsed.mode : DEFAULT_THEME.mode,
    }
  } catch {
    return DEFAULT_THEME
  }
}

export function saveThemePrefs(prefs) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)) } catch { /* private mode */ }
}

export function accentFor(prefs) {
  return prefs.theme === 'Custom' ? (prefs.custom || THEMES.Ocean) : (THEMES[prefs.theme] || THEMES.Ocean)
}

function rgb(hex) {
  let h = String(hex || THEMES.Ocean).replace('#', '')
  if (h.length === 3) h = h.split('').map(c => c + c).join('')
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export function rgba(hex, a) {
  const c = rgb(hex)
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`
}
export function mix(hexA, hexB, t, a = 1) {
  const x = rgb(hexA), y = rgb(hexB)
  const c = [0, 1, 2].map(i => Math.round(x[i] * t + y[i] * (1 - t)))
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`
}

/** All theme tokens for an accent + mode, as CSS custom properties. */
export function themeVars(accent, dark) {
  const ink = dark ? '#F5F5F7' : '#16161A'
  const ink2 = dark ? 'rgba(235,235,245,.64)' : '#5E5E68'
  const bg = dark ? mix(accent, '#0B0B10', 0.16) : mix(accent, '#F8F7F4', 0.07)
  return {
    '--accent': accent,
    '--accentText': dark ? mix(accent, '#FFFFFF', 0.55) : mix(accent, '#000000', 0.88),
    '--accentShadow': rgba(accent, dark ? 0.7 : 0.45),
    '--accentSoft': rgba(accent, dark ? 0.24 : 0.12),
    '--accentFill': rgba(accent, dark ? 0.45 : 0.3),
    '--bg': bg,
    '--text': ink,
    '--muted': ink2,
    '--faint': dark ? 'rgba(235,235,245,.42)' : '#8C8C96',
    '--hair': dark ? 'rgba(255,255,255,.12)' : 'rgba(20,20,40,.1)',
    '--ring': dark ? 'rgba(255,255,255,.34)' : 'rgba(20,20,40,.26)',
    '--track': dark ? 'rgba(255,255,255,.1)' : 'rgba(20,20,40,.07)',
    '--tick': dark ? 'rgba(255,255,255,.26)' : 'rgba(20,20,40,.22)',
    '--grab': dark ? 'rgba(255,255,255,.35)' : 'rgba(20,20,40,.2)',
    '--scrim': dark ? 'rgba(0,0,0,.45)' : 'rgba(20,20,40,.18)',
    '--popBg': dark ? 'rgba(40,40,48,.86)' : 'rgba(255,255,255,.86)',
    '--barBg': dark ? 'rgba(40,40,48,.6)' : 'rgba(255,255,255,.66)',
    '--sheetBg': dark ? 'rgba(30,30,38,.9)' : 'rgba(255,255,255,.86)',
    '--drawerBg': dark ? mix(accent, '#14141A', 0.36, 0.94) : mix(accent, '#FFFFFF', 0.2, 0.94),
    '--drawerShadow': dark
      ? 'inset 0 -1px 0 rgba(255,255,255,.18), inset 0 0 0 1px rgba(255,255,255,.05), 0 20px 40px -20px rgba(0,0,0,.8)'
      : `inset 0 -1px 0 #FFFFFF, inset 0 0 0 1px rgba(255,255,255,.6), 0 18px 36px -20px ${rgba(accent, 0.35)}`,
    '--danger': dark ? '#FF6B5E' : '#C0392B',
    '--dangerSoft': dark ? 'rgba(255,107,94,.16)' : 'rgba(192,57,43,.09)',
    // Solid surfaces for the few places that can't be translucent
    // (dialogs, desktop cards) and legacy aliases older components use.
    '--card': dark ? mix(accent, '#1C1C22', 0.08) : '#FFFFFF',
    '--cardAlt': dark ? 'rgba(255,255,255,.06)' : 'rgba(20,20,40,.035)',
    '--surface-2': dark ? 'rgba(30,30,38,.96)' : 'rgba(255,255,255,.96)',
    '--border': dark ? 'rgba(255,255,255,.12)' : 'rgba(20,20,40,.1)',
    '--borderStrong': dark ? 'rgba(255,255,255,.34)' : 'rgba(20,20,40,.26)',
    '--glassSurface': dark ? 'rgba(30,30,38,.9)' : 'rgba(255,255,255,.86)',
    '--glassBorder': 'rgba(255,255,255,.35)',
    '--font': FONT_SANS,
    '--font-head': FONT_HEAD,
    '--font-round': FONT_ROUND,
  }
}

/** Opaque version of the page background, for <meta name="theme-color">. */
export function themeColorHex(accent, dark) {
  const m = (dark ? mix(accent, '#0B0B10', 0.16) : mix(accent, '#F8F7F4', 0.07)).match(/\d+/g).slice(0, 3).map(Number)
  return '#' + m.map(v => v.toString(16).padStart(2, '0')).join('')
}

export const ThemeContext = createContext({
  prefs: DEFAULT_THEME,
  dark: false,
  setPrefs: () => {},
})

export function useTheme() {
  return useContext(ThemeContext)
}
