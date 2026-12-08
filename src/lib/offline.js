// Offline demo backend. It copies the seed data and the matching rules from
// supabase/*.sql into the browser, and answers the same calls the screens make
// to Supabase (table reads, the database functions, and live updates).
//
// It's used when you open the app with ?offline=1, or automatically if the live
// database can't be reached (for example if the free Supabase project is paused).
// Data stays in this browser only.

const P = (n) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`

const WALK = { 'cl|cl': 1, 'jj|jj': 1, 'sz|sz': 1, 'cl|sz': 6, 'sz|cl': 6, 'cl|jj': 11, 'jj|cl': 11, 'sz|jj': 7, 'jj|sz': 7 }

const PEOPLE = [
  [1, 'Julia', 'cl', 'borrow'], [2, 'Sam', 'cl', 'both'], [3, 'Dana', 'cl', 'lend'], [4, 'Leo', 'sz', 'lend'],
  [5, 'Omar', 'jj', 'both'], [6, 'Priya', 'jj', 'lend'], [7, 'Grace', 'sz', 'lend'], [8, 'Jun', 'cl', 'both'],
  [9, 'Zoe', 'cl', 'lend'], [10, 'Ben', 'jj', 'lend'], [11, 'Theo', 'cl', 'both'], [12, 'Ava', 'jj', 'lend'],
  [13, 'Lila', 'sz', 'lend'], [14, 'Mia', 'jj', 'lend'], [15, 'Noah', 'sz', 'lend'], [16, 'Jordan', 'jj', 'borrow'],
  [17, 'Alex', 'sz', 'borrow'],
].map(([n, first_name, building_id, role]) => ({ id: P(n), first_name, building_id, role, paused: false }))

const ITEMS = [
  [9, 'board games', 'Catan and Codenames', 'free', 0, 0], [11, 'board games', 'Board game bundle', 'free', 0, 0],
  [13, 'calculator', 'Graphing calculator', 'free', 0, 2000], [14, 'calculator', 'Graphing calculator', 'free', 0, 2000],
  [8, 'calculator', 'Scientific calculator', 'flat', 300, 0], [15, 'dolly', 'Folding hand truck', 'free', 0, 2000],
  [5, 'dolly', 'Moving dolly', 'flat', 500, 2000], [10, 'fog machine', 'Fog machine', 'flat', 800, 4000],
  [15, 'fog machine', 'Fog machine with remote', 'flat', 1000, 4000], [10, 'folding chairs', '4 folding chairs', 'free', 0, 0],
  [12, 'instant camera', 'Instant camera', 'per_night', 800, 6000], [14, 'instant camera', 'Instant camera with film', 'per_night', 600, 4000],
  [6, 'ipad', 'iPad with Apple Pencil', 'per_night', 1000, 10000], [11, 'ipad', 'iPad', 'per_night', 1200, 10000],
  [2, 'projector', 'Mini projector with HDMI cable', 'per_night', 1800, 10000], [3, 'projector', 'Portable projector', 'per_night', 1500, 10000],
  [4, 'projector', 'Projector and pull-down screen', 'flat', 2500, 15000], [5, 'projector', 'HD projector', 'per_night', 1400, 8000],
  [7, 'ring light', 'Ring light with tripod', 'flat', 500, 2000], [9, 'ring light', 'Desk ring light', 'flat', 400, 0],
  [8, 'speaker', 'Bluetooth speaker', 'free', 0, 2000], [6, 'speaker', 'Party speaker', 'flat', 500, 2000],
  [7, 'speaker', 'Waterproof speaker', 'per_night', 500, 2000], [9, 'speaker', 'Small speaker', 'pwyw', 0, 2000],
  [10, 'speaker', 'Speaker with mic', 'flat', 600, 4000], [3, 'string lights', 'Warm string lights', 'free', 0, 0],
  [13, 'string lights', 'String lights, 10 m', 'flat', 300, 0], [11, 'switch', 'Nintendo Switch with 2 controllers', 'per_night', 1000, 8000],
  [12, 'switch', 'Nintendo Switch', 'per_night', 1000, 8000],
  [8, 'ps5', 'PS5 with GTA 6 and 2 controllers', 'per_night', 2000, 15000], [11, 'ps5', 'PS5 Slim with GTA 6', 'per_night', 2500, 15000],
  [5, 'ps5', 'PS5 with GTA 6', 'per_night', 2000, 15000], [9, 'ps5', 'PS5 Pro with GTA 6', 'flat', 3000, 20000],
].map(([o, kind, name, price_type, price_cents, deposit_cents], i) => ({
  id: `item-${i + 1}`, owner_id: P(o), kind, name, price_type, price_cents, deposit_cents, paused_until: null,
}))

const KEY = 'yfn-offline-v1'
const HOUR = 36e5
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`)

function fresh() {
  return {
    people: PEOPLE.map((p) => ({ ...p })),
    items: ITEMS.map((i) => ({ ...i })),
    busy: [{ owner_id: P(6), starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 72 * HOUR).toISOString() }],
    requests: [],
    asks: [],
    removed: [], // item ids taken off a shelf
    quiet: {}, // person id -> { on, from, to }
  }
}

let db = load()
function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* storage blocked: keep it in memory */ }
  return fresh()
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* memory only */ }
}

// ---------- live updates ----------
const listeners = new Set()
function emit(table, row) {
  for (const l of listeners) {
    if (l.table !== table) continue
    if (l.filter) {
      const [col, rest] = l.filter.split('=')
      const val = rest.replace(/^eq\./, '')
      if (String(row[col]) !== val) continue
    }
    setTimeout(() => l.cb({ new: row }), 0)
  }
}

// ---------- the rules (same as supabase/02_functions.sql) ----------
const OUT = /(costume|dress|shirt|jacket|shoes|clothes|clothing|makeup|make-up|face paint|lipstick|food|snack|drink|alcohol|toothbrush|razor)/
const outOfScope = (k) => OUT.test(String(k || '').toLowerCase())
const rental = (type, price, s, e) =>
  type === 'per_night' ? price * Math.max(1, Math.ceil((new Date(e) - new Date(s)) / 864e5)) : type === 'flat' ? price : 0
const person = (id) => db.people.find((p) => p.id === id)
const itemVisible = (i) => !(db.removed || []).includes(i.id)
const itemFree = (i) => itemVisible(i) && (!i.paused_until || new Date(i.paused_until) < new Date())
// Same as in_quiet() in supabase/10: inside the person's quiet hours, campus time.
function inQuiet(id) {
  const q = (db.quiet || {})[id]
  if (!q || !q.on || q.from === q.to) return false
  const h = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }).format(new Date()))
  return q.from < q.to ? h >= q.from && h < q.to : h >= q.from || h < q.to
}

function candidates(borrower, kind, s, e, budget) {
  const b = person(borrower)
  if (!b) return []
  const k = String(kind || '').trim().toLowerCase()
  const best = new Map()
  for (const i of db.items) {
    if (i.kind.toLowerCase() !== k || !itemFree(i)) continue
    const o = person(i.owner_id)
    if (!o || o.id === b.id || o.paused || inQuiet(o.id)) continue
    const walk = WALK[`${b.building_id}|${o.building_id}`]
    if (walk == null || walk > 15) continue
    const total = rental(i.price_type, i.price_cents, s, e)
    if (budget != null && total > budget) continue
    if (db.busy.some((x) => x.owner_id === o.id && new Date(x.starts_at) < new Date(e) && new Date(x.ends_at) > new Date(s))) continue
    const c = { owner_id: o.id, item_id: i.id, walk_min: walk, total_cents: total }
    const prev = best.get(o.id)
    if (!prev || walk < prev.walk_min || (walk === prev.walk_min && total < prev.total_cents)) best.set(o.id, c)
  }
  return [...best.values()].sort((a, b2) => a.walk_min - b2.walk_min || a.total_cents - b2.total_cents)
}

function askNext(req, round) {
  const asked = new Set(db.asks.filter((a) => a.request_id === req.id).map((a) => a.owner_id))
  let num = Math.max(0, ...db.asks.filter((a) => a.request_id === req.id).map((a) => a.owner_number))
  const picks = candidates(req.borrower_id, req.kind, req.starts_at, req.ends_at, req.budget_cents).filter((c) => !asked.has(c.owner_id)).slice(0, 3)
  for (const c of picks) {
    const now = new Date()
    const a = {
      id: uuid(), request_id: req.id, ...c, owner_number: ++num, round, status: 'waiting', pickup_times: null,
      created_at: now.toISOString(), expires_at: new Date(now.getTime() + HOUR).toISOString(), answered_at: null,
    }
    db.asks.push(a)
    emit('asks', a)
  }
  return picks.length
}

const fail = (message) => { throw new Error(message) }
const touch = (table, row) => { save(); emit(table, row) }

const RPC = {
  count_matches({ p_borrower, p_kind, p_starts, p_ends, p_budget }) {
    if (new Date(p_ends) <= new Date(p_starts)) return { owners: 0, max_walk: null, reason: 'bad_dates' }
    if (outOfScope(p_kind)) return { owners: 0, max_walk: null, reason: 'out_of_scope' }
    const c = candidates(p_borrower, p_kind, p_starts, p_ends, p_budget)
    return { owners: c.length, max_walk: c.length ? Math.max(...c.map((x) => x.walk_min)) : null, reason: c.length ? null : 'none_free' }
  },
  popular_near({ p_borrower }) {
    const b = person(p_borrower)
    const map = new Map()
    for (const i of db.items) {
      const o = person(i.owner_id)
      if (!o || o.id === b?.id || o.paused || !itemFree(i)) continue
      if ((WALK[`${b.building_id}|${o.building_id}`] ?? 99) > 15) continue
      const k = i.kind.toLowerCase()
      if (!map.has(k)) map.set(k, new Set())
      map.get(k).add(o.id)
    }
    return [...map].map(([kind, s]) => ({ kind, owners: s.size })).filter((r) => r.owners >= 2)
      .sort((a, b2) => b2.owners - a.owners || a.kind.localeCompare(b2.kind))
  },
  send_request({ p_borrower, p_kind, p_starts, p_ends, p_budget, p_note }) {
    if (!person(p_borrower)) fail('Unknown person')
    if (!String(p_kind || '').trim()) fail('Say what you need')
    if (outOfScope(p_kind)) fail("We don't lend this kind of item")
    if (new Date(p_ends) <= new Date(p_starts)) fail('Pick an end time after the start')
    if (new Date(p_ends) - new Date(p_starts) > 7 * 24 * HOUR) fail('Loans can be up to 7 days')
    if ((p_note || '').length > 140) fail('Notes can be up to 140 characters')
    const now = new Date().toISOString()
    const req = {
      id: uuid(), borrower_id: p_borrower, kind: p_kind.trim().toLowerCase(), starts_at: p_starts, ends_at: p_ends,
      budget_cents: p_budget, note: p_note?.trim() || null, status: 'asking', accepted_ask_id: null, pickup_at: null,
      round: 1, round_started_at: now, created_at: now,
    }
    db.requests.push(req)
    if (askNext(req, 1) === 0) {
      db.requests = db.requests.filter((r) => r.id !== req.id)
      fail('No one nearby has this free then')
    }
    touch('requests', req)
    return req.id
  },
  ask_more({ p_request, p_borrower }) {
    const r = db.requests.find((x) => x.id === p_request)
    if (!r || r.borrower_id !== p_borrower) fail('Not your request')
    if (r.status !== 'asking') return 0
    const pending = db.asks.filter((a) => a.request_id === r.id && a.round === r.round && a.status === 'waiting' && new Date(a.expires_at) > new Date()).length
    if (pending > 0 && Date.now() < new Date(r.round_started_at).getTime() + HOUR) return 0
    const n = askNext(r, r.round + 1)
    if (n > 0) { r.round += 1; r.round_started_at = new Date().toISOString() }
    else if (pending === 0 && !db.asks.some((a) => a.request_id === r.id && a.status === 'yes')) r.status = 'no_match'
    touch('requests', r)
    return n
  },
  answer_ask({ p_ask, p_owner, p_answer, p_times }) {
    const a = db.asks.find((x) => x.id === p_ask)
    if (!a || a.owner_id !== p_owner) fail('Not your request to answer')
    const r = db.requests.find((x) => x.id === a.request_id)
    if (a.status !== 'waiting') fail('You already answered this request')
    if (['cancelled', 'accepted'].includes(r.status) || new Date(a.expires_at) <= new Date()) fail('This request has closed')
    a.answered_at = new Date().toISOString()
    if (p_answer === 'yes') {
      if (!p_times?.length) fail('Pick at least one pickup time')
      a.status = 'yes'; a.pickup_times = p_times
      if (r.status === 'asking') { r.status = 'offer'; emit('requests', r) }
    } else if (p_answer === 'no') a.status = 'no'
    else if (p_answer === 'not_this_week') {
      a.status = 'not_this_week'
      const i = db.items.find((x) => x.id === a.item_id)
      i.paused_until = new Date(Date.now() + 7 * 24 * HOUR).toISOString()
    } else fail('Unknown answer')
    touch('asks', a)
    return p_answer
  },
  accept_offer_at({ p_ask, p_borrower, p_pickup }) {
    const a = db.asks.find((x) => x.id === p_ask)
    const r = a && db.requests.find((x) => x.id === a.request_id)
    if (!r || r.borrower_id !== p_borrower) fail('Not your request')
    if (a.status !== 'yes') fail('This offer is no longer open')
    if (r.status === 'accepted') fail('You already accepted an offer')
    if (r.status === 'cancelled') fail('This request was cancelled')
    if (!p_pickup || !a.pickup_times.some((t) => new Date(t).getTime() === new Date(p_pickup).getTime())) fail('Pick one of the pickup times')
    r.status = 'accepted'; r.accepted_ask_id = a.id; r.pickup_at = p_pickup
    for (const x of db.asks) if (x.request_id === r.id && x.status === 'waiting') { x.status = 'closed'; emit('asks', x) }
    touch('requests', r)
    return r.id
  },
  cancel_request({ p_request, p_borrower }) {
    const r = db.requests.find((x) => x.id === p_request)
    if (!r || r.borrower_id !== p_borrower || !['asking', 'offer', 'no_match'].includes(r.status)) fail("This request can't be cancelled")
    r.status = 'cancelled'
    for (const x of db.asks) if (x.request_id === r.id && x.status === 'waiting') { x.status = 'closed'; emit('asks', x) }
    touch('requests', r)
  },
  set_building({ p_person, p_building }) {
    if (!['cl', 'jj', 'sz'].includes(p_building)) fail('Pick one of the listed buildings')
    const p = person(p_person)
    if (!p) fail('Unknown person')
    p.building_id = p_building
    save()
  },
  add_item({ p_owner, p_kind, p_name, p_category, p_price_type, p_price_cents, p_deposit_cents }) {
    const k = String(p_kind || '').trim().toLowerCase()
    if (!k) fail('Say what the item is')
    if (outOfScope(k)) fail("We don't lend this kind of item")
    if (!person(p_owner)) fail('Unknown person')
    const id = uuid()
    db.items.push({ id, owner_id: p_owner, kind: k, name: (p_name || '').trim() || k.charAt(0).toUpperCase() + k.slice(1), category: p_category || 'Other', price_type: p_price_type, price_cents: ['per_night', 'flat'].includes(p_price_type) ? p_price_cents : 0, deposit_cents: p_deposit_cents, paused_until: null })
    save()
    return id
  },
  shelf({ p_owner }) {
    return db.items.filter((i) => i.owner_id === p_owner && itemVisible(i)).map((i) => ({
      id: i.id, kind: i.kind, name: i.name, price_type: i.price_type, price_cents: i.price_cents, deposit_cents: i.deposit_cents,
      paused_until: i.paused_until && new Date(i.paused_until) > new Date() ? i.paused_until : null, added: !String(i.id).startsWith('item-'),
    }))
  },
  item_kinds() {
    const c = {}
    for (const i of db.items) if (itemVisible(i)) { const k = i.kind.toLowerCase(); c[k] = (c[k] || 0) + 1 }
    return Object.entries(c).map(([kind, listings]) => ({ kind, listings }))
  },
  remove_item({ p_owner, p_item }) {
    const i = db.items.find((x) => x.id === p_item)
    if (!i || i.owner_id !== p_owner || !itemVisible(i)) fail("That item isn't on your shelf")
    const out = db.requests.some((r) => r.status === 'accepted' && new Date(r.ends_at) > new Date() && db.asks.find((a) => a.id === r.accepted_ask_id)?.item_id === p_item)
    if (out) fail("It's out on a loan right now. You can remove it once it's back.")
    db.removed = [...(db.removed || []), p_item]
    for (const a of db.asks) if (a.item_id === p_item && a.status === 'waiting') { a.status = 'closed'; emit('asks', a) }
    save()
  },
  restore_item({ p_owner, p_item }) {
    const i = db.items.find((x) => x.id === p_item)
    if (!i || i.owner_id !== p_owner) fail("That item isn't yours")
    db.removed = (db.removed || []).filter((x) => x !== p_item)
    save()
  },
  set_quiet({ p_person, p_on, p_from, p_to }) {
    if (!person(p_person)) fail('Unknown person')
    db.quiet = { ...(db.quiet || {}), [p_person]: { on: !!p_on, from: p_from, to: p_to } }
    save()
  },
  get_quiet({ p_person }) {
    const q = (db.quiet || {})[p_person] || { on: false, from: 23, to: 8 }
    return { ...q, now: inQuiet(p_person) }
  },
  demo_refresh() {
    return { ok: true }
  },
  demo_reset() {
    db = fresh()
    save()
  },
}

// ---------- table reads ----------
function joined(table) {
  if (table === 'asks')
    return db.asks.map((a) => {
      const r = db.requests.find((x) => x.id === a.request_id)
      const o = person(a.owner_id)
      return {
        ...a,
        items: db.items.find((i) => i.id === a.item_id),
        people: o && { first_name: o.first_name, building_id: o.building_id },
        requests: r && { ...r, people: { first_name: person(r.borrower_id)?.first_name, building_id: person(r.borrower_id)?.building_id } },
      }
    })
  if (table === 'requests') return db.requests.map((r) => ({ ...r }))
  if (table === 'items') return db.items.map((i) => ({ ...i }))
  if (table === 'people') return db.people.map((p) => ({ ...p }))
  return []
}

const wait = () => new Promise((r) => setTimeout(r, 180 + Math.random() * 220))

class Query {
  constructor(table) { this.table = table; this.filters = []; this.sort = null; this.max = null; this.single = false }
  select() { return this }
  eq(col, val) { this.filters.push([col, val]); return this }
  order(col, opts = {}) { this.sort = [col, opts.ascending !== false]; return this }
  limit(n) { this.max = n; return this }
  maybeSingle() { this.single = true; return this }
  single() { this.single = true; return this }
  async run() {
    await wait()
    let rows = joined(this.table).filter((r) => this.filters.every(([c, v]) => String(r[c]) === String(v)))
    if (this.sort) {
      const [c, asc] = this.sort
      rows.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1))
    }
    if (this.max) rows = rows.slice(0, this.max)
    return { data: this.single ? rows[0] || null : rows, error: null }
  }
  then(res, rej) { return this.run().then(res, rej) }
}

export const offlineClient = {
  offline: true,
  from: (table) => new Query(table),
  async rpc(name, args = {}) {
    await wait()
    try {
      const fn = RPC[name]
      if (!fn) throw new Error(`Unknown function ${name}`)
      return { data: fn(args) ?? null, error: null }
    } catch (e) {
      return { data: null, error: { message: e.message } }
    }
  },
  channel() {
    const subs = []
    const ch = {
      on(_type, opts, cb) { subs.push({ table: opts.table, filter: opts.filter, cb }); return ch },
      subscribe(cb) {
        subs.forEach((s) => listeners.add(s))
        setTimeout(() => cb?.('SUBSCRIBED'), 50)
        return ch
      },
      _subs: subs,
    }
    return ch
  },
  removeChannel(ch) { ch?._subs?.forEach((s) => listeners.delete(s)) },
}

// Another tab changed the offline data: reload it and tell every screen.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    db = load()
    for (const l of listeners) setTimeout(() => l.cb({}), 0)
  })
}
