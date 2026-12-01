import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from './lib/supabase.js'
import { getStoredCredentialId, authenticateBiometric } from './lib/webauthn.js'
import { hashPasscode, verifyPasscode } from './lib/passcode.js'
import { BrandHeader, BRAND_TOP, Icon } from './ui.jsx'

const PIN_PATTERN = /^\d{4,6}$/
const REVEAL_MS = 400

/** Numeric passcode field — shows each digit briefly as it's typed, then
    masks it to a dot (matches the standard iOS passcode entry behavior). */
function PasscodeInput({ value, onChange, placeholder, autoFocus }) {
  const [revealedIndex, setRevealedIndex] = useState(null)
  const timerRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const handleChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 6)
    if (digits.length > value.length) {
      setRevealedIndex(digits.length - 1)
      clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => setRevealedIndex(null), REVEAL_MS)
    } else {
      setRevealedIndex(null)
    }
    onChange(digits)
  }

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <input
        ref={inputRef}
        type="tel"
        inputMode="numeric"
        autoFocus={autoFocus}
        value={value}
        onChange={handleChange}
        aria-label={placeholder}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, border: 'none', padding: 0, margin: 0 }}
      />
      <div
        onClick={() => inputRef.current?.focus()}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          minHeight: 26, padding: '12px 10px', borderRadius: 26,
          border: '1px solid var(--borderStrong)', background: 'var(--card)', cursor: 'text',
        }}
      >
        {value.length === 0 && placeholder && (
          <span style={{ fontSize: 14, color: 'var(--faint)' }}>{placeholder}</span>
        )}
        {Array.from(value).map((digit, i) => (
          <span key={i} style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)', width: 14, textAlign: 'center' }}>
            {i === revealedIndex ? digit : '•'}
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * Front-end lock screen — casual access gate only (stop a passerby from
 * seeing the UI), not a security boundary. Handles Face ID/Touch ID via
 * WebAuthn with a passcode fallback, and the "reset Face ID" escape hatch
 * (now gated behind the passcode too, so it isn't a free bypass).
 */
export default function LockScreen({ onUnlock }) {
  // 'checking' | 'biometric' | 'passcode' | 'passcode-setup'
  const [phase, setPhase] = useState('checking')
  const [settingsId, setSettingsId] = useState(null)
  const [passcodeHash, setPasscodeHash] = useState(null)
  const [message, setMessage] = useState(null)
  const [resetMode, setResetMode] = useState(false)
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function init() {
      const { data } = await supabase
        .from('settings')
        .select('id, passcode_hash')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (cancelled) return
      setSettingsId(data?.id ?? null)
      setPasscodeHash(data?.passcode_hash ?? null)

      const canUseBiometric = getStoredCredentialId() && await isPlatformAuthenticatorAvailable()
      if (cancelled) return

      if (canUseBiometric) {
        setPhase('biometric')
        attemptBiometric(data?.passcode_hash ?? null)
      } else {
        setPhase(data?.passcode_hash ? 'passcode' : 'passcode-setup')
      }
    }

    init()
    return () => { cancelled = true }
  }, [])

  const attemptBiometric = useCallback(async (hash) => {
    try {
      await authenticateBiometric()
      onUnlock()
    } catch {
      setMessage('Biometric login unavailable — enter your passcode.')
      setPhase(hash ? 'passcode' : 'passcode-setup')
    }
  }, [onUnlock])

  const retryBiometric = () => {
    setPhase('biometric')
    setMessage(null)
    attemptBiometric(passcodeHash)
  }

  const showPasscode = () => {
    setMessage(null)
    setResetMode(false)
    setPhase(passcodeHash ? 'passcode' : 'passcode-setup')
  }

  const showResetPasscode = () => {
    setMessage(null)
    setResetMode(true)
    setPhase('passcode')
  }

  const submitPasscode = async (e) => {
    e.preventDefault()
    setError(null)
    const ok = await verifyPasscode(pin, passcodeHash)
    if (!ok) {
      setError('Incorrect passcode.')
      setPin('')
      return
    }
    onUnlock({ reset: resetMode })
  }

  const submitPasscodeSetup = async (e) => {
    e.preventDefault()
    setError(null)
    if (!PIN_PATTERN.test(pin)) {
      setError('Passcode must be 4-6 digits.')
      return
    }
    if (pin !== confirmPin) {
      setError('Passcodes don\'t match.')
      setConfirmPin('')
      return
    }
    const hash = await hashPasscode(pin)
    if (settingsId) {
      await supabase.from('settings').update({ passcode_hash: hash }).eq('id', settingsId)
    }
    onUnlock()
  }

  const wrap = (children, subtitle) => (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: 28, padding: `${BRAND_TOP} 32px 32px` }}>
      <BrandHeader subtitle={subtitle} />
      {children}
    </div>
  )

  if (phase === 'checking') {
    return wrap(null)
  }

  if (phase === 'biometric') {
    return wrap(
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, width: '100%', maxWidth: 280 }}>
        <button
          className="press"
          onClick={retryBiometric}
          style={{
            width: '100%', height: 50, borderRadius: 25, border: 'none',
            background: 'var(--accent)', color: '#fff', fontSize: 16, fontWeight: 600,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
            cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.3), 0 10px 22px -12px var(--accentShadow)',
          }}
        >
          <Icon name="faceId" size={22} />
          Unlock with Face ID
        </button>
        <button
          className="c press"
          onClick={showPasscode}
          style={{ width: '100%', height: 46, borderRadius: 23, border: 'none', fontSize: 15, fontWeight: 600, color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit' }}
        >
          Enter passcode instead
        </button>
        <button
          onClick={showResetPasscode}
          style={{ background: 'none', border: 'none', fontSize: 13, color: 'var(--muted)', cursor: 'pointer', fontFamily: 'inherit', padding: '6px 0' }}
        >
          Can't unlock? Reset Face ID
        </button>
      </div>,
      'Locked'
    )
  }

  if (phase === 'passcode') {
    return wrap(
      <form onSubmit={submitPasscode} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: '100%', maxWidth: 260 }}>
        {message && (
          <div style={{ fontSize: 12.5, color: 'var(--muted)', textAlign: 'center' }}>{message}</div>
        )}
        <div style={{ fontSize: 14, color: 'var(--muted)', textAlign: 'center' }}>
          {resetMode ? 'Enter your passcode to reset Face ID' : 'Enter your passcode'}
        </div>
        <PasscodeInput value={pin} onChange={setPin} autoFocus />
        {error && <div style={{ fontSize: 12.5, color: 'var(--danger)' }}>{error}</div>}
        <button
          type="submit"
          disabled={!PIN_PATTERN.test(pin)}
          style={{
            width: '100%', padding: '13px 0', borderRadius: 999,
            background: 'var(--accent)', color: '#fff', border: 'none',
            fontSize: 14, fontWeight: 600, cursor: PIN_PATTERN.test(pin) ? 'pointer' : 'default',
            opacity: PIN_PATTERN.test(pin) ? 1 : 0.5, fontFamily: 'inherit',
          }}
        >
          Unlock
        </button>
        {!resetMode && getStoredCredentialId() && (
          <button
            type="button"
            onClick={retryBiometric}
            style={{ background: 'none', border: 'none', fontSize: 12, color: 'var(--faint)', cursor: 'pointer', fontFamily: 'inherit' }}
          >
            Use Face ID / Touch ID instead
          </button>
        )}
      </form>
    )
  }

  // phase === 'passcode-setup'
  return wrap(
    <form onSubmit={submitPasscodeSetup} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: '100%', maxWidth: 260 }}>
      <div style={{ fontSize: 14, color: 'var(--muted)', textAlign: 'center' }}>
        Set a passcode (4-6 digits)
      </div>
      <PasscodeInput value={pin} onChange={setPin} placeholder="New passcode" autoFocus />
      <PasscodeInput value={confirmPin} onChange={setConfirmPin} placeholder="Confirm passcode" />
      {error && <div style={{ fontSize: 12.5, color: 'var(--danger)' }}>{error}</div>}
      <button
        type="submit"
        style={{
          width: '100%', padding: '13px 0', borderRadius: 999,
          background: 'var(--accent)', color: '#fff', border: 'none',
          fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
        }}
      >
        Set passcode
      </button>
    </form>
  )
}

async function isPlatformAuthenticatorAvailable() {
  if (!window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable) return false
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch {
    return false
  }
}
