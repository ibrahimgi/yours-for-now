import { useCallback, useEffect, useState } from 'react'
import { supabase, friendlyError } from '../lib/supabase'
import { useLiveTable, useNow } from '../lib/hooks'
import { BUILDINGS } from '../lib/personas'
import { capitalize, kindLabel, range, time } from '../lib/format'
import { Screen, Banner, Pill, SkeletonCards, LiveStatus, ItemIcon } from '../components/ui'

// The owner's list of requests. Each one opens Screen 10.
export default function Inbox({ me, go }) {
  const [data, setData] = useState({ state: 'loading', rows: [] })
  const now = useNow(15000)

  const load = useCallback(async () => {
    const { data: rows, error } = await supabase
      .from('asks')
      .select('id, status, walk_min, expires_at, created_at, answered_at, total_cents, requests(id, kind, starts_at, ends_at, status, accepted_ask_id), items(name, kind)')
      .eq('owner_id', me.id)
      .order('created_at', { ascending: false })
      .limit(30)
    if (error) setData((d) => ({ ...d, state: d.rows.length ? 'ok' : 'error', error: friendlyError(error) }))
    else setData({ state: 'ok', rows })
  }, [me.id])

  useEffect(() => {
    load()
  }, [load])

  const live = useLiveTable(`inbox-${me.id}`, [{ table: 'asks', filter: `owner_id=eq.${me.id}` }], load)

  const open = (a) =>
    a.status === 'waiting' && new Date(a.expires_at) > now && !['cancelled', 'accepted'].includes(a.requests?.status)
  const waiting = data.rows.filter(open)
  const past = data.rows.filter((a) => !open(a)).slice(0, 10)

  const statusFor = (a) => {
    if (a.requests?.status === 'accepted' && a.requests.accepted_ask_id === a.id) return 'accepted'
    if (a.status === 'waiting') return a.requests?.status === 'cancelled' ? 'cancelled' : 'expired'
    return a.status
  }

  return (
    <Screen title="Requests for you" eyebrow={`${me.name} · ${BUILDINGS[me.building]}`} right={<LiveStatus status={live} />}>
      {data.state === 'loading' && <SkeletonCards count={3} label="Loading requests" />}
      {data.state === 'error' && <Banner title="Couldn't load your requests." onRetry={load}>{data.error}</Banner>}

      {data.state === 'ok' && (
        <>
          <section aria-labelledby="wait-h">
            <h2 id="wait-h" className="section-h">Waiting for your answer</h2>
            {waiting.length === 0 ? (
              <div className="empty">
                <ItemIcon kind="" size={52} />
                <p><strong>No requests right now.</strong></p>
                <p className="muted small">When a neighbor needs something you lend, it shows up here. You can say no to anything, no reason needed.</p>
              </div>
            ) : (
              <ul className="stack" role="list">
                {waiting.map((a) => (
                  <li key={a.id}>
                    <button className="card card-btn card-hot" onClick={() => go('ask', a.id)}>
                      <ItemIcon kind={a.items?.kind} />
                      <span className="card-main">
                        <span className="card-title">Can you lend your {kindLabel(a.items?.kind)}?</span>
                        <span className="card-sub">{range(a.requests.starts_at, a.requests.ends_at)}</span>
                        <span className="card-sub">{a.walk_min} min walk · Answer by {time(a.expires_at)}</span>
                      </span>
                      <svg className="chev" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {past.length > 0 && (
            <section aria-labelledby="past-h">
              <h2 id="past-h" className="section-h">Earlier</h2>
              <ul className="stack" role="list">
                {past.map((a) => (
                  <li key={a.id}>
                    <button className="card card-btn card-quiet" onClick={() => go('ask', a.id)}>
                      <ItemIcon kind={a.items?.kind} size={36} />
                      <span className="card-main">
                        <span className="card-title">{capitalize(a.items?.kind || '')}</span>
                        <span className="card-sub">{range(a.requests.starts_at, a.requests.ends_at)}</span>
                      </span>
                      <Pill status={statusFor(a)} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Screen>
  )
}
