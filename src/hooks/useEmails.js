import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase.js'
import { getCached, setCached, hasCached } from '../lib/cache.js'

export function useEmails() {
  const [emails, setEmails] = useState(() => getCached('emails', []))
  const [loading, setLoading] = useState(() => !hasCached('emails'))
  useEffect(() => { if (!loading) setCached('emails', emails) }, [emails, loading])

  useEffect(() => {
    supabase
      .from('emails')
      .select('*')
      .order('received_at', { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (data) setEmails(data)
        setLoading(false)
      })

    // Unique topic per hook instance — this hook mounts in both InboxCard
    // and the Inbox full sheet at the same time, and supabase-js returns the
    // same channel object for a duplicate topic, which throws when the
    // second mount adds callbacks to an already-subscribed channel.
    const channel = supabase
      .channel(`emails-realtime-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'emails' }, (payload) => {
        setEmails(prev => [payload.new, ...prev])
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [])

  const draftReply = async (emailId) => {
    const { data, error } = await supabase.functions.invoke('draft-reply', {
      body: { emailId },
    })
    if (error) throw error
    return data.draft
  }

  return { emails, loading, draftReply }
}
