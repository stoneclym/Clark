import { useState, useEffect, useRef, useContext } from 'react'
import { useEmails } from './hooks/useEmails.js'
import { supabase, invokeErrorMessage } from './lib/supabase.js'
import { openApp } from './lib/quickLinks.js'
import { triggerHaptic } from './lib/haptics.js'
import { Avatar, AccentButton, ChipButton, Icon, Note, PageHeader, AppLinkButton, DesktopContext } from './ui.jsx'

export function stripHtml(html) {
  if (!html) return ''
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<(p|div|br|tr|li)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** "4:17 PM" today, "Yesterday", otherwise "Nov 28". */
export function emailTime(value) {
  if (!value) return ''
  const d = new Date(value)
  const now = new Date()
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((startOf(now) - startOf(d)) / 86400000)
  if (days <= 0) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  if (days === 1) return 'Yesterday'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function initialsFor(m) {
  if (m.initials) return m.initials
  return String(m.from_name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

export function EmailRow({ m, expanded, unread, draft, drafting, copied, onToggleExpand, onDraftReply, onCopyAndOpenOutlook, innerRef, divider }) {
  return (
    <div ref={innerRef} style={{ position: 'relative', scrollMarginTop: 16 }}>
      <div
        role="button"
        tabIndex={0}
        className="press-soft"
        aria-expanded={expanded}
        onClick={() => onToggleExpand(m)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggleExpand(m) } }}
        style={{ display: 'flex', gap: 12, padding: '14px 16px', cursor: 'pointer' }}
      >
        <div style={{ position: 'relative', flex: 'none' }}>
          <Avatar text={initialsFor(m)} />
          {unread && <span aria-label="Unread" style={{ position: 'absolute', top: -1, right: -1, width: 11, height: 11, borderRadius: 6, background: 'var(--accent)', boxShadow: '0 0 0 2px var(--bg)' }} />}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.from_name}</span>
            <span style={{ fontSize: 13, color: 'var(--muted)', flexShrink: 0 }}>{emailTime(m.received_at)}</span>
          </div>
          <span style={{ fontSize: 15, fontWeight: unread ? 600 : 500, color: 'var(--text)', whiteSpace: expanded ? 'normal' : 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.subject || '(no subject)'}</span>
          {!expanded && (
            <span style={{ fontSize: 14, lineHeight: '19px', color: 'var(--muted)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{m.snippet}</span>
          )}
        </div>
      </div>

      {(expanded || draft) && (
        <div style={{ padding: '0 16px 4px 68px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {expanded && (
            <div className="c" style={{ borderRadius: 12, padding: '12px 14px', fontSize: 15, color: 'var(--text)', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {stripHtml(m.full_content) || m.snippet}
            </div>
          )}
          {draft && (
            <div style={{ borderRadius: 12, padding: '12px 14px', fontSize: 15, color: 'var(--text)', lineHeight: 1.5, background: 'var(--accentSoft)', whiteSpace: 'pre-wrap' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accentText)', marginBottom: 4 }}>Draft reply</div>
              {draft}
            </div>
          )}
        </div>
      )}

      {(expanded || draft || drafting) && <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 16px 14px 68px' }}>
        <AccentButton small onClick={(e) => { e.stopPropagation(); onDraftReply(m.id) }} disabled={drafting}>
          <Icon name="pencil" size={14} stroke={2} />
          {drafting ? 'Drafting…' : draft ? 'Hide draft' : 'Draft reply'}
        </AccentButton>
        {draft && (
          <button
            className="c press"
            onClick={(e) => onCopyAndOpenOutlook(e, m)}
            aria-label={copied ? 'Copied' : 'Copy draft and open Outlook'}
            title={copied ? 'Copied!' : 'Copy & open in Outlook'}
            style={{ height: 34, padding: '0 14px', border: 0, borderRadius: 17, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, cursor: 'pointer', color: copied ? 'var(--accentText)' : 'var(--text)' }}
          >
            <Icon name={copied ? 'check' : 'copy'} size={14} stroke={2} />
            {copied ? 'Copied' : 'Copy & open Outlook'}
          </button>
        )}
      </div>}

      {divider && <span style={{ position: 'absolute', left: 16, right: 0, bottom: 0, height: 0.5, background: 'var(--hair)' }} />}
    </div>
  )
}

/** Full inbox — the Inbox tab's page, and desktop column 3. `focusEmail`
    ({ id, token }) scrolls to and expands one email; the token makes a
    repeat tap on the same email still trigger the effect. `embedded`
    drops the large page header (desktop renders its own chrome). */
export default function InboxSheetContent({ focusEmail, embedded = false }) {
  const { emails, loading: emailsLoading, draftReply } = useEmails()
  const desktop = useContext(DesktopContext)
  const [drafts, setDrafts] = useState({})
  const [loading, setLoading] = useState({})
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState(null)
  const [expanded, setExpanded] = useState({})
  const [readOverride, setReadOverride] = useState({})
  const [copied, setCopied] = useState({})
  const focusRef = useRef(null)

  useEffect(() => {
    if (focusEmail?.id) setExpanded(e => ({ ...e, [focusEmail.id]: true }))
  }, [focusEmail])

  useEffect(() => {
    if (focusEmail?.id && focusRef.current) focusRef.current.scrollIntoView({ block: 'start' })
  }, [focusEmail, emails.length])

  // Opening an email from elsewhere also marks it read.
  useEffect(() => {
    if (!focusEmail?.id) return
    const m = emails.find(e => e.id === focusEmail.id)
    if (m && !m.is_read && !readOverride[m.id]) {
      setReadOverride(r => ({ ...r, [m.id]: true }))
      supabase.from('emails').update({ is_read: true }).eq('id', m.id).then(() => {})
    }
  }, [focusEmail, emails])

  const toggleExpand = (m) => {
    triggerHaptic()
    setExpanded(e => ({ ...e, [m.id]: !e[m.id] }))
    if (!m.is_read && !readOverride[m.id]) {
      setReadOverride(r => ({ ...r, [m.id]: true }))
      supabase.from('emails').update({ is_read: true }).eq('id', m.id).then(() => {})
    }
  }

  const handleDraftReply = async (emailId) => {
    triggerHaptic()
    if (drafts[emailId]) { setDrafts(d => ({ ...d, [emailId]: null })); return }
    setLoading(l => ({ ...l, [emailId]: true }))
    try {
      const draft = await draftReply(emailId)
      setDrafts(d => ({ ...d, [emailId]: draft }))
    } catch {
      setDrafts(d => ({ ...d, [emailId]: null }))
    } finally {
      setLoading(l => ({ ...l, [emailId]: false }))
    }
  }

  const copyAndOpenOutlook = (e, m) => {
    e.stopPropagation()
    openApp('ms-outlook://', 'https://outlook.office.com/mail/')
    navigator.clipboard.writeText(drafts[m.id] || '').then(() => {
      setCopied(c => ({ ...c, [m.id]: true }))
      setTimeout(() => setCopied(c => ({ ...c, [m.id]: false })), 2000)
    }).catch(() => {})
  }

  const syncOutlook = async () => {
    triggerHaptic()
    setSyncing(true)
    setSyncError(null)
    try {
      const { data, error } = await supabase.functions.invoke('sync-outlook')
      if (error) setSyncError(await invokeErrorMessage(error))
      else if (data?.error) setSyncError(data.error)
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed')
    } finally {
      setSyncing(false)
      triggerHaptic()
    }
  }

  const syncButton = (
    <ChipButton onClick={syncOutlook} disabled={syncing} aria-label="Sync Outlook">
      <Icon name="sync" size={15} stroke={2.2} style={{ animation: syncing ? 'spin 1s linear infinite' : 'none' }} />
      {syncing ? 'Syncing' : 'Sync'}
    </ChipButton>
  )

  const list = (
    <div className="g" style={{ borderRadius: 28, padding: '4px 0' }}>
      {!emailsLoading && emails.length === 0 && (
        <div style={{ minHeight: 56, padding: '16px 18px', display: 'flex', alignItems: 'center', fontSize: 15, color: 'var(--muted)' }}>
          No emails yet. Tap Sync to check Outlook.
        </div>
      )}
      {emailsLoading && emails.length === 0 && (
        <div style={{ minHeight: 56, padding: '16px 18px', display: 'flex', alignItems: 'center', fontSize: 15, color: 'var(--muted)' }}>Loading…</div>
      )}
      {emails.map((m, i) => (
        <EmailRow
          key={m.id}
          m={m}
          innerRef={m.id === focusEmail?.id ? focusRef : undefined}
          expanded={!!expanded[m.id]}
          unread={!m.is_read && !readOverride[m.id]}
          draft={drafts[m.id]}
          drafting={!!loading[m.id]}
          copied={!!copied[m.id]}
          onToggleExpand={toggleExpand}
          onDraftReply={handleDraftReply}
          onCopyAndOpenOutlook={copyAndOpenOutlook}
          divider={i < emails.length - 1}
        />
      ))}
    </div>
  )

  if (embedded) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-head)', fontSize: 22, fontWeight: 700, letterSpacing: '-0.015em', color: 'var(--text)' }}>Inbox</h2>
          <div style={{ display: 'flex', gap: 8 }}><AppLinkButton id="outlook" />{syncButton}</div>
        </div>
        {syncError && <Note type="error">{syncError}</Note>}
        {list}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <PageHeader title="Inbox" right={<><AppLinkButton id="outlook" compact={!desktop} />{syncButton}</>} />
      <div style={{ padding: '24px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {syncError && <Note type="error">{syncError}</Note>}
        {list}
      </div>
    </div>
  )
}
