import { createClient } from '@supabase/supabase-js'
import { offlineClient } from './offline'

// These two values are safe to ship in a browser. The publishable key can only
// read the tables and call the checked functions in supabase/*.sql. Every write
// goes through those functions, which validate the input first.
const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://gzitrkgejplpssqojzvh.supabase.co'
const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_FFekEEeWfnaqLdoz0yKDDA_Up0IrZqA'

// Private test spaces (supabase/09_test_spaces.sql): every browser gets its own space id, sent with each
// request, so people testing at the same time never see or change each other's requests. A link with
// ?space=... puts a second phone in the same space.
const SPACE_KEY = 'yfn-space'
const validSpace = (s) => typeof s === 'string' && /^[a-z0-9-]{6,40}$/.test(s)
const newSpace = () => `t-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`
const store = {
  get: () => { try { return localStorage.getItem(SPACE_KEY) } catch { return null } },
  set: (v) => { try { localStorage.setItem(SPACE_KEY, v) } catch { /* private window: this tab only */ } },
}
function pickSpace() {
  if (typeof window === 'undefined') return 'shared'
  const params = new URLSearchParams(window.location.search)
  const fromLink = params.get('space')
  if (validSpace(fromLink)) {
    store.set(fromLink)
    params.delete('space') // keep the address clean so it isn't shared by accident
    const qs = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`)
    return fromLink
  }
  const saved = store.get()
  if (validSpace(saved)) return saved
  const fresh = newSpace()
  store.set(fresh)
  return fresh
}
export const SPACE = pickSpace()

// A link that opens this same test on another phone or browser.
export const shareLink = () => `${window.location.origin}${window.location.pathname}?space=${SPACE}`

// Forget what this browser saved during the demo: each person's settings, pickup photos and which
// notifications were seen. The space id and the offline copy are handled by their own resets.
export function clearSaved() {
  try {
    Object.keys(localStorage)
      .filter((k) => /^yfn-(prefs|photos|seen)-/.test(k))
      .forEach((k) => localStorage.removeItem(k))
  } catch { /* storage blocked */ }
}

// Start over with a clean copy of the demo: a new space id, nothing saved, and back to the first
// screen (Julia's home), so it really feels like a fresh start.
export function startOver() {
  clearSaved()
  store.set(newSpace())
  window.history.replaceState(null, '', window.location.pathname)
  window.location.reload()
}

const live = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
  realtime: { params: { eventsPerSecond: 5 } },
  global: { headers: { 'x-yfn-space': SPACE } },
})

// `supabase` is a live binding: if the live database can't be reached we swap in
// the offline demo backend (src/lib/offline.js) and every screen follows.
export let supabase = live

export function switchToOffline() {
  supabase = offlineClient
}

// Reads of rows that belong to a test space: requests and asks in this space, and seed items plus the
// items this space added. The offline backend lives in one browser already, so it needs no filter.
export const inSpace = (q) => (supabase.offline ? q : q.eq('space', SPACE))
export const visibleItems = (q) => (supabase.offline ? q : q.or(`space.is.null,space.eq.${SPACE}`))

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
