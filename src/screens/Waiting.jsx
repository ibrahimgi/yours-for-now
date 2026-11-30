import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, rpc, friendlyError } from '../lib/supabase'
import { useLiveTable, useNow } from '../lib/hooks'
import { BUILDINGS, byId } from '../lib/personas'
import { capitalize, money, priceLabel, range, time, totalLabel, withArticle, day } from '../lib/format'
import { Screen, Button, Banner, Pill, Skeleton, LiveStatus, ItemArt, Stamp } from '../components/ui'

const HOUR = 36e5

// Screen 6: Waiting for a yes. Shows each owner we asked and their answer, live.
// Asks the next owners on its own when everyone said no or an hour has passed.
export default function Waiting({ me, requestId, go, switchTo }) {
  const [data, setData] = useState({ state: 'loading' })
  const [action, setAction] = useState({ state: 'idle' })
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [notice, setNotice] = useState(null)
  const triedRound = useRef(0)
  const now = useNow(10000)

  const load = useCallback(async () => {
    const [req, asks] = await Promise.all([
      supabase.from('requests').select('*').eq('id', requestId).maybeSingle(),
      supabase
        .from('asks')
        .select('*, items(name, kind, price_type, price_cents, deposit_cents), people(first_name, building_id)')
        .eq('request_id', requestId)
        .order('owner_number'),
    ])
    const err = req.error || asks.error
    if (err) {
      setData((d) => (d.state === 'ok' ? { ...d, refreshError: friendlyError(err) } : { state: 'error', error: friendlyError(err) }))
      return
    }
    if (!req.data) {
      setData({ state: 'missing' })
      return
    }
    setData({ state: 'ok', request: req.data, asks: asks.data })
  }, [requestId])

  useEffect(() => {
    load()
  }, [load])

  const live = useLiveTable(
    requestId,
    [
      { table: 'asks', filter: `request_id=eq.${requestId}` },
      { table: 'requests', filter: `id=eq.${requestId}` },
    ],
    load,
  )

  const request = data.request
  const asks = data.asks || []
  const round = request?.round || 1
  const roundAsks = asks.filter((a) => a.round === round)
  const isWaiting = (a) => a.status === 'waiting' && new Date(a.expires_at) > now
  const roundOpen = roundAsks.some(isWaiting)
  const roundEndsMs = request ? new Date(request.round_started_at).getTime() + HOUR : 0
  const offers = asks.filter((a) => a.status === 'yes')
  const mine = request && request.borrower_id === me.id

  // The Checkpoint 3 rule: ask the next 3 after an hour, or as soon as everyone said no.
  useEffect(() => {
    if (!mine || request.status !== 'asking') return
    const due = !roundOpen || now >= roundEndsMs
    if (!due || triedRound.current >= round) return
    triedRound.current = round
    rpc('ask_more', { p_request: request.id, p_borrower: me.id })
      .then((n) => {
        if (n > 0) setNotice(`No one in the last group could lend it, so we asked ${n} more owner${n === 1 ? '' : 's'}.`)
        load()
      })
      .catch(() => load())
  }, [mine, request, roundOpen, roundEndsMs, now, round, me.id, load])

  const accept = async (ask, pickup) => {
    setAction({ state: 'saving', id: ask.id })
    try {
      await rpc('accept_offer_at', { p_ask: ask.id, p_borrower: me.id, p_pickup: pickup })
      setAction({ state: 'idle' })
      load()
    } catch (e) {
      setAction({ state: 'error', id: ask.id, error: e.message })
      load()
    }
  }

  const cancel = async () => {
    setAction({ state: 'saving', id: 'cancel' })
    try {
      await rpc('cancel_request', { p_request: request.id, p_borrower: me.id })
      setAction({ state: 'idle' })
      setConfirmCancel(false)
      load()
    } catch (e) {
      setAction({ state: 'error', id: 'cancel', error: e.message })
    }
  }

  if (data.state === 'loading')
    return (
      <Screen title="Your request" onBack={() => go('home')}>
        <Skeleton lines={2} label="Loading your request" />
        <Skeleton lines={4} label="Loading owners" />
      </Screen>
    )
  if (data.state === 'error')
    return (
      <Screen title="Your request" onBack={() => go('home')}>
        <Banner title="Couldn't load this request." onRetry={load}>{data.error}</Banner>
      </Screen>
    )
  if (data.state === 'missing')
    return (
      <Screen title="Request not found" onBack={() => go('home')}>
        <p className="muted">This request doesn't exist anymore. The demo data may have been reset.</p>
        <Button variant="secondary" onClick={() => go('home')}>Back to home</Button>
      </Screen>
    )

  const kindLabel = capitalize(request.kind)
  const waitingOwner = roundAsks.find((a) => isWaiting(a) && byId(a.owner_id)?.name === 'Sam') || roundAsks.find(isWaiting)
  const accepted = request.status === 'accepted' && asks.find((a) => a.id === request.accepted_ask_id)

  const live2 = ['asking', 'offer'].includes(request.status)
  const lookingCount = roundAsks.filter(isWaiting).length
  const title =
    request.status === 'accepted' ? <>All set.</>
    : request.status === 'cancelled' ? <>Ask <em>cancelled.</em></>
    : request.status === 'no_match' ? <>No yes <em>this time.</em></>
    : offers.length > 0 ? <>{offers[0].people.first_name} <em>said yes.</em></>
    : lookingCount > 0 ? <>{lookingCount} neighbor{lookingCount === 1 ? '' : 's'} <em>{lookingCount === 1 ? 'is' : 'are'} looking.</em></>
    : <>Asking <em>the next 3.</em></>
  const elapsed = request ? Math.min(1, Math.max(0, (now - new Date(request.round_started_at).getTime()) / HOUR)) : 0
  const minsLeftRound = Math.max(0, Math.ceil((roundEndsMs - now) / 60000))

  return (
    <Screen
      title={title}
      titleClass="wait-h"
      eyebrow={`${request.status === 'accepted' ? 'Yours' : 'Asking'} · ${kindLabel} · ${range(request.starts_at, request.ends_at)}`}
      onBack={() => go('home')}
      right={live2 ? <LiveStatus status={live} /> : null}
    >
      {live2 && (
        <>
          <Radar asks={roundAsks} now={now} quiet={live !== 'live'} />
          <div>
            <div className="timebar" role="progressbar" aria-label="Time left this round" aria-valuemin={0} aria-valuemax={60} aria-valuenow={60 - minsLeftRound}>
              <i style={{ width: `${Math.max(4, elapsed * 100)}%` }} />
            </div>
            <div className="timebar-row">
              <span className="mono muted">First yes wins</span>
              <span className="mono">{minsLeftRound} min left</span>
            </div>
          </div>
        </>
      )}

      {data.refreshError && <Banner title="Couldn't refresh." onRetry={load}>{data.refreshError}</Banner>}
      {notice && request.status === 'asking' && <Banner tone="info">{notice}</Banner>}

      {accepted && (
        <div className="yours" role="status">
          <span className="big-stamp" aria-hidden="true"><span><b>Yours for now</b><small>until {day(request.ends_at)} · {time(request.ends_at)}</small></span></span>
          <p className="yours-h">It's yours.<em>{accepted.people.first_name} is lending you {withArticle(request.kind)}.</em></p>
          <p>Pick up {day(request.pickup_at)} at {time(request.pickup_at)}, outside {BUILDINGS[accepted.people.building_id]} ({accepted.walk_min} min walk).</p>
          <dl className="receipt">
            <div><dt>{accepted.items.name}</dt><dd>{totalLabel(accepted)}</dd></div>
            <div><dt>Deposit, back on return</dt><dd>{money(accepted.items.deposit_cents)}</dd></div>
          </dl>
          <p className="small">Next in the full app: pay, then pickup photos (B5 and B7 in Figma). Payment isn't part of this build.</p>
          <Button variant="secondary" className="btn-block" onClick={() => go('home')}>Back to home</Button>
        </div>
      )}

      {offers.length > 0 && !['accepted', 'cancelled'].includes(request.status) && (
        <section aria-labelledby="offers-h" className="stack">
          <h2 id="offers-h" className="sr-only">Offers</h2>
          {offers.map((a) => (
            <OfferCard key={a.id} ask={a} request={request} onAccept={accept}
              saving={action.state === 'saving' && action.id === a.id}
              error={action.state === 'error' && action.id === a.id ? action.error : null} />
          ))}
        </section>
      )}

      {request.status === 'no_match' && (
        <div className="empty">
          <strong>Everyone we could ask said no or didn't answer.</strong>
          <p className="muted small">Try other dates or a higher budget. Asking 2 days ahead works best.</p>
          <Button className="btn-block" onClick={() => go('new', null, { kind: request.kind })}>Try other dates</Button>
        </div>
      )}

      {request.status === 'cancelled' && (
        <div className="empty">
          <p className="muted">You cancelled this request. Owners who hadn't answered won't be asked.</p>
          <Button variant="secondary" className="btn-block" onClick={() => go('new', null, { kind: request.kind })}>Ask again</Button>
        </div>
      )}

      <section aria-labelledby="asked-h">
        <h2 id="asked-h" className="section-h">
          Who we asked{asks.length ? ` (${asks.length})` : ''}
        </h2>
        <p className="muted small">Owners see how far away you are, never your name, until you accept.</p>
        <ol className="owners" role="list">
          {asks.map((a) => {
            const expired = a.status === 'waiting' && new Date(a.expires_at) <= now
            const status = expired ? 'expired' : a.status
            return (
              <li key={a.id} className="owner-row">
                <span className="owner-num" aria-hidden="true">{a.owner_number}</span>
                <span className="owner-main">
                  <span className="owner-title">{a.status === 'yes' ? a.people.first_name : `Owner ${a.owner_number}`}</span>
                  <span className="owner-sub">{a.walk_min} min walk · {totalLabel(a)}</span>
                  {status === 'waiting' && <span className="owner-sub">Answer by {time(a.expires_at)}</span>}
                </span>
                <Pill status={status} />
              </li>
            )
          })}
        </ol>
        {request.status === 'asking' && roundOpen && (
          <p className="muted small">If no one says yes by {time(roundEndsMs)}, we'll ask the next closest owners.</p>
        )}
      </section>

      {request.status === 'asking' && waitingOwner && (
        <div className="demo-hint">
          <p><strong>Demo:</strong> see this from the owner's side.</p>
          <button className="btn btn-secondary btn-sm" onClick={() => switchTo(byId(waitingOwner.owner_id)?.name || 'Sam', 'inbox')}>
            Answer as {byId(waitingOwner.owner_id)?.name || 'an owner'}
          </button>
        </div>
      )}

      {['asking', 'offer'].includes(request.status) && mine && (
        <div className="cancel-zone">
          {action.state === 'error' && action.id === 'cancel' && <Banner title="Couldn't cancel.">{action.error}</Banner>}
          {!confirmCancel ? (
            <button className="link-btn danger" onClick={() => setConfirmCancel(true)}>Cancel request</button>
          ) : (
            <div className="confirm" role="group" aria-label="Cancel this request?">
              <p><strong>Cancel this request?</strong> Owners who haven't answered won't be asked.</p>
              <div className="row">
                <button className="btn btn-secondary btn-sm" onClick={() => setConfirmCancel(false)}>Keep waiting</button>
                <Button variant="danger" className="btn-sm" loading={action.state === 'saving' && action.id === 'cancel'} loadingText="Cancelling…" onClick={cancel}>
                  Yes, cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Screen>
  )
}

function OfferCard({ ask, request, onAccept, saving, error }) {
  const times = ask.pickup_times || []
  const [pick, setPick] = useState(times.length === 1 ? times[0] : null)
  const [tried, setTried] = useState(false)
  const name = ask.people.first_name
  return (
    <article className="offer" aria-labelledby={`offer-${ask.id}`}>
      <div className="offer-head">
        <div>
          <Stamp tone="yes" animate>{name} said yes</Stamp>
          <h3 id={`offer-${ask.id}`} className="offer-title">{ask.items.name}</h3>
          <p className="offer-sub">{name} · {BUILDINGS[ask.people.building_id]} · {ask.walk_min} min walk</p>
        </div>
        <ItemArt kind={request.kind} size={64} />
      </div>
      <p className="offer-price">{totalLabel(ask).replace(' total', '')}</p>
      <dl className="receipt">
        <div><dt>{priceLabel(ask.items)}</dt><dd>{totalLabel(ask)}</dd></div>
        <div><dt>Deposit, comes back after return</dt><dd>{money(ask.items.deposit_cents)}</dd></div>
      </dl>
      <fieldset className="times">
        <legend>Pick a pickup time</legend>
        <div className="chips">
          {times.map((t) => (
            <label key={t} className={`chip chip-radio ${pick === t ? 'chip-on' : ''}`}>
              <input type="radio" aria-label={`Pickup at ${time(t)}`} name={`pick-${ask.id}`} value={t} checked={pick === t} onChange={() => setPick(t)} />
              {pick === t && <CheckMark />}
              {time(t)}
            </label>
          ))}
        </div>
        {tried && !pick && <p className="field-err" role="alert">Pick one of {name}'s times.</p>}
      </fieldset>
      {error && <Banner title="Couldn't accept.">{error}</Banner>}
      <Button variant="signal" className="btn-block" loading={saving} loadingText="Accepting…"
        onClick={() => { setTried(true); if (pick) onAccept(ask, pick) }}>
        Accept {name}'s offer
      </Button>
    </article>
  )
}

const PIN_POS = [[-150, 0.68], [-28, 0.7], [118, 0.98]]
function Radar({ asks, now, quiet }) {
  return (
    <div className={`radar ${quiet ? 'quiet' : ''}`} role="img" aria-label={`${asks.length} owners asked: ${asks.map((a) => `${a.status === 'yes' ? a.people.first_name : `owner ${a.owner_number}`} ${a.status === 'waiting' && new Date(a.expires_at) > now ? 'deciding' : a.status}`).join(', ')}`}>
      <span className="ring r3" /><span className="ring r2" /><span className="ring r1" />
      <span className="pulse" /><span className="me" />
      {asks.slice(0, 3).map((a, i) => {
        const expired = a.status === 'waiting' && new Date(a.expires_at) <= now
        const st = expired ? 'expired' : a.status === 'yes' ? 'yes' : a.status === 'waiting' ? 'waiting' : 'no'
        const [deg, r] = PIN_POS[i]
        const rad = (deg * Math.PI) / 180
        const x = 150 + Math.cos(rad) * 148 * r
        const y = 150 + Math.sin(rad) * 148 * r
        const label = st === 'yes' ? `${a.people.first_name} · yes` : st === 'waiting' ? `${a.walk_min} min · deciding` : st === 'expired' ? 'no answer' : `${a.walk_min} min · passed`
        return (
          <span key={a.id} className={`pin ${st}`} style={{ left: x, top: y }}>
            <span className="pin-disc"><span>{st === 'yes' ? <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : a.owner_number}</span></span>
            <span className="pin-label">{label}</span>
          </span>
        )
      })}
    </div>
  )
}

function CheckMark() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="m3 7.2 2.6 2.6L11 4.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export { CheckMark }
