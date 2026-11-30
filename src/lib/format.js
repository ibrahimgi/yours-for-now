// Small helpers for money, dates and times. Everything shows in the viewer's local time.

export function money(cents) {
  if (cents == null) return 'Any price'
  if (cents === 0) return 'Free'
  const d = cents / 100
  return Number.isInteger(d) ? `$${d}` : `$${d.toFixed(2)}`
}

export function priceLabel(item) {
  if (!item) return ''
  switch (item.price_type) {
    case 'per_night': return `${money(item.price_cents)} a night`
    case 'flat': return `${money(item.price_cents)} flat`
    case 'pwyw': return 'Pay what you want'
    default: return 'Free'
  }
}

export function totalLabel(ask) {
  if (!ask) return ''
  if (ask.items?.price_type === 'pwyw') return 'Pay what you want'
  return ask.total_cents === 0 ? 'Free' : `${money(ask.total_cents)} total`
}

const dayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

export function time(d) {
  const date = new Date(d)
  let h = date.getHours()
  const m = date.getMinutes()
  const ampm = h >= 12 ? 'pm' : 'am'
  h = h % 12 || 12
  return m === 0 ? `${h} ${ampm}` : `${h}:${String(m).padStart(2, '0')} ${ampm}`
}

export function day(d) {
  return dayFmt.format(new Date(d))
}

export function dayTime(d) {
  return `${day(d)}, ${time(d)}`
}

export function range(start, end) {
  const s = new Date(start)
  const e = new Date(end)
  const sameDay = s.toDateString() === e.toDateString()
  return sameDay ? `${day(s)}, ${time(s)} to ${time(e)}` : `${dayTime(s)} to ${dayTime(e)}`
}

export function nights(start, end) {
  const hours = (new Date(end) - new Date(start)) / 36e5
  return Math.max(1, Math.ceil(hours / 24))
}

// Value for <input type="datetime-local"> in local time.
export function toLocalInput(d) {
  const date = new Date(d)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromLocalInput(v) {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

export function minutesLeft(until, now = Date.now()) {
  return Math.ceil((new Date(until) - now) / 60000)
}

export function isLateNight(now = new Date()) {
  const h = now.getHours()
  return h >= 22 || h < 7
}

export function capitalize(s) {
  if (!s) return s
  const special = { ipad: 'iPad', switch: 'Switch', ps5: 'PS5' }
  if (special[s.toLowerCase()]) return special[s.toLowerCase()]
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// Kind as it reads mid-sentence: "projector", "iPad".
export function kindLabel(kind) {
  const k = String(kind || '').toLowerCase()
  return k === 'ipad' ? 'iPad' : k === 'ps5' ? 'PS5' : kind
}

// "a 6-minute walk", "an 11-minute walk", "an 8-minute walk"
export function aMinute(n) {
  return `${/^(8|11|18)$/.test(String(n)) || /^8\d$/.test(String(n)) ? 'an' : 'a'} ${n}-minute`
}

// "a projector", "an iPad", "board games"
export function withArticle(kind) {
  if (!kind) return ''
  const k = kindLabel(kind)
  if (/s$/.test(k) && !/ss$/.test(k)) return k
  return /^[aeiou]/i.test(k) ? `an ${k}` : `a ${k}`
}
