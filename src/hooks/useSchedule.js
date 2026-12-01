import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase.js'
import { buildScheduleContext, formatDate } from '../lib/schedule.js'
import { getCached, setCached, hasCached } from '../lib/cache.js'

export function useSchedule() {
  const [settings, setSettings] = useState(() => getCached('settings', null))
  const [context, setContext] = useState(() => { const s = getCached('settings', null); return s ? buildScheduleContext(s) : null })
  const [dateLabel, setDateLabel] = useState(formatDate())

  useEffect(() => {
    supabase
      .from('settings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data: rows }) => {
        if (!rows || rows.length === 0) return
        setSettings(rows[0])
        setCached('settings', rows[0])
        setContext(buildScheduleContext(rows[0]))
      })

    setDateLabel(formatDate())
  }, [])

  // Refresh the schedule context every minute
  useEffect(() => {
    if (!settings) return
    const interval = setInterval(() => {
      setContext(buildScheduleContext(settings))
    }, 60_000)
    return () => clearInterval(interval)
  }, [settings])

  return {
    dayType: context?.dayType ?? null,
    currentPeriod: context?.currentPeriod ?? null,
    scheduleContext: context,
    dateLabel,
    settings,
  }
}
