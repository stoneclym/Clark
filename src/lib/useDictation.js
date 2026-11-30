import { useState, useRef, useEffect, useCallback } from 'react'

function getSpeechRecognition() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

/**
 * Mic button support via the Web Speech API. Where it isn't available
 * (or permission is refused) `unsupported` flips on and the caller should
 * point to the keyboard's own dictation mic instead.
 *
 * toggle(currentText) starts listening, appending to currentText, or stops.
 */
export function useDictation(onText) {
  const recRef = useRef(null)
  const onTextRef = useRef(onText)
  onTextRef.current = onText
  const [listening, setListening] = useState(false)
  const [unsupported, setUnsupported] = useState(false)

  useEffect(() => () => recRef.current?.abort?.(), [])

  const stop = useCallback(() => { recRef.current?.stop?.() }, [])

  const toggle = useCallback((currentText = '') => {
    if (recRef.current) { recRef.current.stop(); return false }
    const SR = getSpeechRecognition()
    if (!SR) { setUnsupported(true); return false }
    const rec = new SR()
    rec.lang = 'en-US'
    rec.interimResults = true
    rec.continuous = false
    const prefix = currentText ? currentText.replace(/\s*$/, ' ') : ''
    rec.onresult = (e) => {
      let transcript = ''
      for (let i = 0; i < e.results.length; i++) transcript += e.results[i][0].transcript
      onTextRef.current(prefix + transcript)
    }
    rec.onerror = (e) => { if (e.error !== 'aborted' && e.error !== 'no-speech') setUnsupported(true) }
    rec.onend = () => { recRef.current = null; setListening(false) }
    recRef.current = rec
    setUnsupported(false)
    try {
      rec.start()
      setListening(true)
      return true
    } catch {
      recRef.current = null
      setUnsupported(true)
      return false
    }
  }, [])

  return { listening, unsupported, toggle, stop, clearUnsupported: () => setUnsupported(false) }
}
