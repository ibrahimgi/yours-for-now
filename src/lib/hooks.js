import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

// Re-renders every `ms` so countdowns stay current.
export function useNow(ms = 15000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

// Listens for inserts and updates on the given tables and calls onChange.
// Returns 'connecting' | 'live' | 'offline'. While not live it also polls every
// 10 seconds, so the screen still updates if the realtime socket is blocked.
export function useLiveTable(key, subscriptions, onChange) {
  const [status, setStatus] = useState('connecting')
  const cb = useRef(onChange)
  useEffect(() => {
    cb.current = onChange
  })

  useEffect(() => {
    if (!key) return
    let channel = supabase.channel(`yfn-${key}-${Math.random().toString(36).slice(2, 8)}`)
    for (const s of subscriptions) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: s.table, filter: s.filter },
        () => cb.current?.(),
      )
    }
    channel.subscribe((state) => {
      if (state === 'SUBSCRIBED') {
        setStatus('live')
        cb.current?.()
      } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') {
        setStatus('offline')
      }
    })
    return () => {
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    if (status === 'live') return
    const t = setInterval(() => cb.current?.(), 10000)
    return () => clearInterval(t)
  }, [status])

  return status
}
