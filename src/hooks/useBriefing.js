import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'
import { getCached, setCached, hasCached } from '../lib/cache.js'

export function useBriefing() {
  const [briefing, setBriefing] = useState(() => getCached('briefing', null))
  useEffect(() => { if (briefing) setCached('briefing', briefing) }, [briefing])
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    // Load the most recent briefing
    supabase
      .from('briefings')
      .select('*')
      .order('generated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setBriefing(data)
      })
  }, [])

  const generate = useCallback(async () => {
    setGenerating(true)
    try {
      const { data, error } = await supabase.functions.invoke('generate-briefing')
      if (error) throw error
      setBriefing(data)
    } finally {
      setGenerating(false)
    }
  }, [])

  return { briefing, generating, generate }
}
