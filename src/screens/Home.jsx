import { useCallback, useEffect, useState } from 'react'
import { supabase, rpc, friendlyError } from '../lib/supabase'
import { BUILDINGS } from '../lib/personas'
import { capitalize, range } from '../lib/format'
import { Screen, Banner, Pill, SkeletonCards, ItemIcon } from '../components/ui'

// Screen 4: Home. A big "What do you need?" box, shortcuts for things at least
// 2 owners nearby have (thin supply was our biggest Checkpoint 3 risk), and your
// recent requests.
export default function Home({ me, go }) {
  const [need, setNeed] = useState('')
  const [popular, setPopular] = useState({ state: 'loading', rows: [] })
  const [mine, setMine] = useState({ state: 'loading', rows: [] })

  const load = useCallback(async () => {
    setPopular((p) => ({ ...p, state: 'loading' }))
    setMine((m) => ({ ...m, state: 'loading' }))
    rpc('popular_near', { p_borrower: me.id })
      .then((rows) => setPopular({ state: 'ok', rows: rows || [] }))
      .catch((e) => setPopular({ state: 'error', rows: [], error: e.message }))
    const { data, error } = await supabase
      .from('requests')
      .select('id, kind, starts_at, ends_at, status, created_at')
      .eq('borrower_id', me.id)
      .order('created_at', { ascending: false })
      .limit(5)
    if (error) setMine({ state: 'error', rows: [], error: friendlyError(error) })
    else setMine({ state: 'ok', rows: data })
  }, [me.id])

  useEffect(() => {
    load()
  }, [load])

  const submit = (e) => {
    e.preventDefault()
    go('new', null, need.trim() ? { kind: need.trim() } : null)
  }

  return (
    <Screen title={`Hi ${me.name}`} eyebrow={BUILDINGS[me.building]}>
      <form className="need" onSubmit={submit} role="search">
        <label htmlFor="need" className="need-label">What do you need?</label>
        <div className="need-row">
          <input id="need" value={need} onChange={(e) => setNeed(e.target.value)} placeholder="A projector, a dolly, a calculator…" autoComplete="off" />
          <button className="btn btn-primary need-go" type="submit">Next</button>
        </div>
      </form>

      <section aria-labelledby="pop-h">
        <h2 id="pop-h" className="section-h">Popular near you</h2>
        <p className="muted small">At least 2 neighbors within a 15-minute walk have these.</p>
        {popular.state === 'loading' && (
          <div className="chips" role="status" aria-label="Loading popular items">
            {[70, 90, 80, 100, 64].map((w, i) => (
              <span key={i} className="skeleton chip-skel" style={{ width: w }} />
            ))}
          </div>
        )}
        {popular.state === 'error' && <Banner title="Couldn't load what's popular." onRetry={load}>{popular.error}</Banner>}
        {popular.state === 'ok' && popular.rows.length === 0 && (
          <p className="empty-line">Nothing is popular near you yet. You can still ask for anything above.</p>
        )}
        {popular.state === 'ok' && popular.rows.length > 0 && (
          <ul className="chips" role="list">
            {popular.rows.slice(0, 8).map((r) => (
              <li key={r.kind}>
                <button className="chip chip-pick" onClick={() => go('new', null, { kind: r.kind })}>
                  {capitalize(r.kind)} <span className="chip-count">{r.owners}</span>
                  <span className="sr-only"> owners nearby</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mine-h">
        <h2 id="mine-h" className="section-h">Your requests</h2>
        {mine.state === 'loading' && <SkeletonCards count={2} label="Loading your requests" />}
        {mine.state === 'error' && <Banner title="Couldn't load your requests." onRetry={load}>{mine.error}</Banner>}
        {mine.state === 'ok' && mine.rows.length === 0 && (
          <div className="empty">
            <ItemIcon kind="" size={52} />
            <p><strong>No requests yet.</strong></p>
            <p className="muted small">When you ask for something, you'll see who said yes here.</p>
          </div>
        )}
        {mine.state === 'ok' && mine.rows.length > 0 && (
          <ul className="stack" role="list">
            {mine.rows.map((r) => (
              <li key={r.id}>
                <button className="card card-btn" onClick={() => go('waiting', r.id)}>
                  <ItemIcon kind={r.kind} />
                  <span className="card-main">
                    <span className="card-title">{capitalize(r.kind)}</span>
                    <span className="card-sub">{range(r.starts_at, r.ends_at)}</span>
                  </span>
                  <Pill status={r.status} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Screen>
  )
}
