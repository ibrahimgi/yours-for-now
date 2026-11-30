import { createClient } from '@supabase/supabase-js'
import { offlineClient } from './offline'

// These two values are safe to ship in a browser. The publishable key can only
// read the tables and call the checked functions in supabase/*.sql. Every write
// goes through those functions, which validate the input first.
const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://gzitrkgejplpssqojzvh.supabase.co'
const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_FFekEEeWfnaqLdoz0yKDDA_Up0IrZqA'

const live = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
  realtime: { params: { eventsPerSecond: 5 } },
})

// `supabase` is a live binding: if the live database can't be reached we swap in
// the offline demo backend (src/lib/offline.js) and every screen follows.
export let supabase = live

export function switchToOffline() {
  supabase = offlineClient
}

export const wantsOffline = () =>
  new URLSearchParams(window.location.search).has('offline') || import.meta.env.VITE_OFFLINE === '1'

// Checks the live database once at startup (4-second limit).
export async function liveDatabaseReachable() {
  try {
    const res = await Promise.race([
      live.from('buildings').select('id').limit(1),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
    ])
    return !res.error
  } catch {
    return false
  }
}

// Calls a database function and throws a plain-language Error when it fails.
export async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(friendlyError(error))
  return data
}

export function friendlyError(error) {
  const msg = error?.message || String(error || '')
  if (/Failed to fetch|NetworkError|network|fetch failed|Load failed/i.test(msg)) {
    return "Can't reach the server. Check your connection and try again."
  }
  if (/duplicate key/i.test(msg)) return 'That just changed. Refresh and try again.'
  return msg || 'Something went wrong. Try again.'
}
