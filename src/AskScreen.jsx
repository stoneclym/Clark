import { useState, useRef, useEffect, useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { supabase } from './lib/supabase.js'
import { timeOfDayGreeting } from './lib/greeting.js'
import { triggerHaptic } from './lib/haptics.js'
import { useDictation } from './lib/useDictation.js'
import { Icon, IconButton } from './ui.jsx'

const SUGGESTIONS = ['What’s due this week?', 'Summarize my inbox', 'Plan my free period', 'How are my grades?', 'Next club meeting?']

function makeGreeting() {
  return {
    id: 'g0', role: 'clark', at: Date.now(),
    text: `${timeOfDayGreeting()}, Greyson. Ask me anything.`,
  }
}

function stamp(ms) {
  const d = new Date(ms)
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return sameDay ? `Today ${time}` : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${time}`
}

export default function AskScreen({ onBack }) {
  const [messages, setMessages] = useState(() => [makeGreeting()])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const prevCountRef = useRef(messages.length)
  const dictation = useDictation(setInput)

  useEffect(() => {
    // Only autoscroll once a message is appended — scrolling on mount
    // bubbles up through ancestor scrollers and jumps the page.
    if (messages.length > prevCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
    prevCountRef.current = messages.length
  }, [messages])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 120) + 'px'
  }, [input])

  const send = useCallback(async (text) => {
    const trimmed = text.trim()
    if (!trimmed || loading) return
    dictation.stop()
    triggerHaptic()

    const history = [
      ...messages.filter(m => m.id !== 'g0').map(m => ({
        role: m.role === 'clark' ? 'assistant' : 'user',
        content: m.text,
      })),
      { role: 'user', content: trimmed },
    ]

    setMessages(prev => [...prev, { id: `u${Date.now()}`, role: 'user', text: trimmed, at: Date.now() }])
    setInput('')
    setLoading(true)

    try {
      const { data, error } = await supabase.functions.invoke('ask-clark', { body: { messages: history } })
      if (error) throw error
      setMessages(prev => [...prev, { id: `c${Date.now()}`, role: 'clark', text: data.text, at: Date.now() }])
    } catch {
      setMessages(prev => [...prev, { id: `e${Date.now()}`, role: 'clark', text: 'Sorry, something went wrong. Try again in a moment.', at: Date.now() }])
    } finally {
      setLoading(false)
      triggerHaptic()
    }
  }, [messages, loading, dictation])

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send(input)
    }
  }, [input, send])

  const hasConversation = messages.length > 1
  const canSend = !!input.trim() && !loading

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px 12px 20px', flexShrink: 0 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontFamily: 'var(--font-head)', fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--text)' }}>Ask Clark</span>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>Your schedule, tasks, grades and inbox</span>
        </div>
        {hasConversation && (
          <button
            className="c press"
            onClick={() => { triggerHaptic(); setMessages([makeGreeting()]) }}
            style={{ height: 40, padding: '0 14px', border: 0, borderRadius: 20, fontSize: 14, fontWeight: 600, cursor: 'pointer', color: 'var(--text)' }}
          >
            Clear
          </button>
        )}
        <IconButton icon="close" label="Close" size={40} iconSize={16} onClick={() => { triggerHaptic(); onBack() }} />
      </div>

      {/* Messages — scroll independently */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 16px 12px', overscrollBehavior: 'contain' }}>
        <span style={{ alignSelf: 'center', fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>{stamp(messages[0].at)}</span>
        {messages.map(msg => <ChatBubble key={msg.id} msg={msg} />)}
        {loading && (
          <div className="c" aria-label="Clark is typing" style={{ alignSelf: 'flex-start', borderRadius: '22px 22px 22px 8px', padding: '16px 18px', display: 'flex', gap: 5, alignItems: 'center' }}>
            {[0, 1, 2].map(i => (
              <span key={i} style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--muted)', animation: `clarkPulse 1.2s ease-in-out ${i * 0.2}s infinite` }} />
            ))}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Suggestions */}
      <div className="chip-row" style={{ padding: '0 16px 10px', flexShrink: 0 }}>
        {SUGGESTIONS.map(s => (
          <button
            key={s}
            className="c press"
            onClick={() => send(s)}
            disabled={loading}
            style={{ height: 36, padding: '0 14px', border: 0, borderRadius: 18, fontSize: 14, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none', color: 'var(--text)' }}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Composer: radius 32 inside a 48 sheet with 16 inset */}
      <div style={{ padding: '0 16px 16px', flexShrink: 0 }}>
        {dictation.unsupported && <div style={{ fontSize: 13, color: 'var(--muted)', padding: '0 8px 8px' }}>Use the mic on your keyboard to dictate.</div>}
        <div className="c" style={{ display: 'flex', alignItems: 'flex-end', gap: 8, borderRadius: 32, padding: '6px 6px 6px 20px' }}>
          <label htmlFor="ask-input" className="sr-only">Ask Clark</label>
          <textarea
            id="ask-input"
            ref={inputRef}
            className="ph"
            rows={1}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={dictation.listening ? 'Listening…' : 'Ask anything'}
            style={{ flex: 1, minWidth: 0, border: 0, outline: 'none', resize: 'none', background: 'transparent', font: '17px/22px var(--font)', color: 'var(--text)', padding: '11px 0', maxHeight: 120, overflowY: 'auto' }}
          />
          <button
            onClick={() => { triggerHaptic(); if (!dictation.toggle(input) && !dictation.listening) inputRef.current?.focus() }}
            aria-label={dictation.listening ? 'Stop dictation' : 'Dictate'}
            aria-pressed={dictation.listening}
            style={{ width: 44, height: 44, borderRadius: 22, border: 0, padding: 0, flex: 'none', background: dictation.listening ? 'var(--accentSoft)' : 'transparent', color: dictation.listening ? 'var(--accentText)' : 'var(--text)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
          >
            <Icon name="mic" size={19} />
          </button>
          <button
            className="press"
            onClick={() => send(input)}
            disabled={!canSend}
            aria-label="Send"
            style={{ width: 44, height: 44, borderRadius: 22, border: 0, padding: 0, flex: 'none', background: 'var(--accent)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: canSend ? 'pointer' : 'default', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.35)', opacity: canSend ? 1 : 0.55 }}
          >
            <Icon name="arrowUp" size={19} stroke={2.4} />
          </button>
        </div>
      </div>
    </div>
  )
}

const markdownComponents = {
  p: ({ node, ...props }) => <p style={{ margin: '0 0 8px' }} {...props} />,
  strong: ({ node, ...props }) => <strong style={{ fontWeight: 650 }} {...props} />,
  em: ({ node, ...props }) => <em {...props} />,
  ul: ({ node, ...props }) => <ul style={{ margin: '0 0 8px', paddingLeft: 20 }} {...props} />,
  ol: ({ node, ...props }) => <ol style={{ margin: '0 0 8px', paddingLeft: 20 }} {...props} />,
  li: ({ node, ...props }) => <li style={{ marginBottom: 3 }} {...props} />,
  a: ({ node, ...props }) => <a style={{ color: 'var(--accentText)' }} target="_blank" rel="noopener noreferrer" {...props} />,
  code: ({ node, inline, ...props }) => inline
    ? <code style={{ background: 'var(--cardAlt)', borderRadius: 6, padding: '1px 5px', fontSize: '0.88em', fontFamily: 'ui-monospace, monospace' }} {...props} />
    : <code style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.88em' }} {...props} />,
  pre: ({ node, ...props }) => (
    <pre style={{ background: 'var(--cardAlt)', borderRadius: 12, padding: '10px 12px', overflowX: 'auto', margin: '0 0 8px' }} {...props} />
  ),
  blockquote: ({ node, ...props }) => (
    <blockquote style={{ margin: '0 0 8px', paddingLeft: 12, borderLeft: '3px solid var(--accentSoft)', color: 'var(--muted)' }} {...props} />
  ),
  h1: ({ node, ...props }) => <div style={{ fontSize: 19, fontWeight: 700, margin: '2px 0 8px' }} {...props} />,
  h2: ({ node, ...props }) => <div style={{ fontSize: 18, fontWeight: 700, margin: '2px 0 8px' }} {...props} />,
  h3: ({ node, ...props }) => <div style={{ fontSize: 17, fontWeight: 650, margin: '2px 0 6px', color: 'var(--accentText)' }} {...props} />,
  hr: ({ node, ...props }) => <hr style={{ border: 'none', borderTop: '.5px solid var(--hair)', margin: '10px 0' }} {...props} />,
  table: ({ node, ...props }) => (
    <div style={{ overflowX: 'auto', margin: '0 0 8px' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.9em' }} {...props} />
    </div>
  ),
  thead: ({ node, ...props }) => <thead {...props} />,
  th: ({ node, ...props }) => (
    <th style={{ textAlign: 'left', padding: '5px 10px', borderBottom: '1px solid var(--ring)', fontWeight: 650, whiteSpace: 'nowrap' }} {...props} />
  ),
  td: ({ node, ...props }) => (
    <td style={{ padding: '5px 10px', borderBottom: '.5px solid var(--hair)', verticalAlign: 'top' }} {...props} />
  ),
}

function ChatBubble({ msg }) {
  const isUser = msg.role === 'user'
  if (isUser) {
    return (
      <div style={{ alignSelf: 'flex-end', maxWidth: '78%', padding: '11px 16px', borderRadius: '22px 22px 8px 22px', background: 'var(--accent)', color: '#FFFFFF', fontSize: 17, lineHeight: '22px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {msg.text}
      </div>
    )
  }
  return (
    <div className="c clark-markdown" style={{ alignSelf: 'flex-start', maxWidth: '86%', padding: '14px 16px', borderRadius: '22px 22px 22px 8px', fontSize: 17, lineHeight: '23px', color: 'var(--text)', overflowWrap: 'anywhere' }}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>{msg.text}</ReactMarkdown>
    </div>
  )
}
