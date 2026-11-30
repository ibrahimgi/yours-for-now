import { useCallback, useEffect, useState } from 'react'
import { supabase, rpc, friendlyError } from '../lib/supabase'
import { BUILDINGS } from '../lib/personas'
import { capitalize, range } from '../lib/format'
import { Screen, Banner, Pill, SkeletonCards, ItemArt } from '../components/ui'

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

  const stamp = new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date())

  return (
    <Screen
      hero
      eyebrow={`${BUILDINGS[me.building]} · ${stamp}`}
      title={<>Need it once?<br /><em>Borrow it tonight.</em></>}
    >
      <form className="askbar" onSubmit={submit} role="search">
        <label htmlFor="need" className="askbar-label">What do you need, {me.name}?</label>
        <div className="askbar-row">
          <input id="need" value={need} onChange={(e) => setNeed(e.target.value)} placeholder="A projector, a dolly…" autoComplete="off" />
          <button className="askbar-go" type="submit" aria-label="Next">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
        <p className="askbar-hint">The 3 closest owners who are free get asked. First yes wins.</p>
      </form>

      <section aria-labelledby="pop-h">
        <div className="section-head">
          <h2 id="pop-h" className="section-h">Lendable near you</h2>
          <span className="mono muted">15-min walk</span>
        </div>
        {popular.state === 'loading' && (
          <ul className="shelf" role="status" aria-label="Loading what's nearby">
            {[0, 1, 2].map((i) => (
              <li key={i}><div className="skeleton tag-skel" /></li>
            ))}
          </ul>
        )}
        {popular.state === 'error' && <Banner title="Couldn't load what's nearby." onRetry={load}>{popular.error}</Banner>}
        {popular.state === 'ok' && popular.rows.length === 0 && (
          <div className="empty">
            <img className="hands" src="/items/hands.svg" alt="" />
            <strong>You're early here.</strong>
            <p className="muted">Nothing is listed nearby yet. You can still ask for anything above.</p>
          </div>
        )}
        {popular.state === 'ok' && popular.rows.length > 0 && (
          <ul className="shelf" role="list">
            {popular.rows.slice(0, 8).map((r) => (
              <li key={r.kind}>
                <button className="tag" onClick={() => go('new', null, { kind: r.kind })}>
                  <ItemArt kind={r.kind} size={100} className="tag-art" />
                  <span className="tag-title">{capitalize(r.kind)}</span>
                  <span className="tag-meta">Within a 15-min walk</span>
                  <span className="tag-perf" aria-hidden="true" />
                  <span className="tag-foot"><span className="tag-num">{r.owners}</span><span className="muted small">owners nearby</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mine-h">
        <h2 id="mine-h" className="section-h">Your asks</h2>
        {mine.state === 'loading' && <SkeletonCards count={2} label="Loading your asks" />}
        {mine.state === 'error' && <Banner title="Couldn't load your asks." onRetry={load}>{mine.error}</Banner>}
        {mine.state === 'ok' && mine.rows.length === 0 && (
          <p className="empty-line">When you ask for something, you'll see who said yes here.</p>
        )}
        {mine.state === 'ok' && mine.rows.length > 0 && (
          <ul role="list">
            {mine.rows.map((r) => (
              <li key={r.id}>
                <button className="card card-btn" onClick={() => go('waiting', r.id)}>
                  <ItemArt kind={r.kind} size={52} />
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
