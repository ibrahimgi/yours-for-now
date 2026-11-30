import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase, rpc, friendlyError } from '../lib/supabase'
import { useLiveTable, useNow } from '../lib/hooks'
import { BUILDINGS, byId } from '../lib/personas'
import { day, kindLabel, fromLocalInput, money, nights, priceLabel, range, time, toLocalInput, totalLabel } from '../lib/format'
import { Screen, Button, Banner, Skeleton, Stamp } from '../components/ui'
import { CheckMark } from './Waiting'

// Screen 10: Owner request. Everything an owner needs to say yes or no in a few
// seconds, and nothing that says who the borrower is until they accept.
export default function OwnerRequest({ me, askId, go, switchTo }) {
  const [data, setData] = useState({ state: 'loading' })
  const [picked, setPicked] = useState([])
  const [extra, setExtra] = useState([])
  const [other, setOther] = useState('')
  const [showOther, setShowOther] = useState(false)
  const [save, setSave] = useState({ state: 'idle' })
  const [tried, setTried] = useState(false)
  const now = useNow(10000)

  const load = useCallback(async () => {
    const { data: ask, error } = await supabase
      .from('asks')
      .select('*, items(*), requests(*, people(first_name, building_id))')
      .eq('id', askId)
      .maybeSingle()
    if (error) setData((d) => (d.state === 'ok' ? { ...d, refreshError: friendlyError(error) } : { state: 'error', error: friendlyError(error) }))
    else if (!ask) setData({ state: 'missing' })
    else setData({ state: 'ok', ask })
  }, [askId])

  useEffect(() => {
    load()
  }, [load])

  const live = useLiveTable(
    `ask-${askId}`,
    [{ table: 'asks', filter: `id=eq.${askId}` }],
    load,
  )
  // Also hear when the borrower accepts or cancels.
  const reqId = data.ask?.request_id
  useLiveTable(reqId ? `ask-req-${reqId}` : null, reqId ? [{ table: 'requests', filter: `id=eq.${reqId}` }] : [], load)

  const ask = data.ask
  const request = ask?.requests

  // Suggested pickup times: an hour before, half an hour before, and at the start.
  const suggestions = useMemo(() => {
    if (!request) return []
    const s = new Date(request.starts_at).getTime()
    return [s - 36e5, s - 18e5, s]
      .filter((t) => t > Date.now())
      .map((t) => new Date(t).toISOString())
  }, [request])
  const options = [...suggestions, ...extra]

  const toggle = (t) => setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]))

  const addOther = () => {
    const d = fromLocalInput(other)
    if (!d || d < new Date()) return
    const iso = d.toISOString()
    if (!options.includes(iso)) setExtra((e) => [...e, iso])
    if (!picked.includes(iso)) setPicked((p) => [...p, iso])
    setOther('')
    setShowOther(false)
  }

  const answer = async (kind) => {
    setTried(true)
    if (kind === 'yes' && picked.length === 0) return
    setSave({ state: 'saving', kind })
    try {
      await rpc('answer_ask', {
        p_ask: ask.id,
        p_owner: me.id,
        p_answer: kind,
        p_times: kind === 'yes' ? [...picked].sort() : null,
      })
      setSave({ state: 'done', kind })
      load()
    } catch (e) {
      setSave({ state: 'error', kind, error: e.message })
      load()
    }
  }

  if (data.state === 'loading')
    return (
      <Screen title="Request" onBack={() => go('inbox')}>
        <Skeleton lines={2} label="Loading request" />
        <Skeleton lines={4} label="Loading details" />
      </Screen>
    )
  if (data.state === 'error')
    return (
      <Screen title="Request" onBack={() => go('inbox')}>
        <Banner title="Couldn't load this request." onRetry={load}>{data.error}</Banner>
      </Screen>
    )
  if (data.state === 'missing')
    return (
      <Screen title="Request not found" onBack={() => go('inbox')}>
        <p className="muted">This request doesn't exist anymore. The demo data may have been reset.</p>
      </Screen>
    )

  if (ask.owner_id !== me.id) {
    const owner = byId(ask.owner_id)
    return (
      <Screen title="Not your request" onBack={() => go('inbox')}>
        <p className="muted">This request was sent to {owner?.name || 'another owner'}, not you.</p>
        {owner && <Button variant="secondary" onClick={() => switchTo(owner.name)}>View as {owner.name}</Button>}
      </Screen>
    )
  }

  const item = ask.items
  const expired = ask.status === 'waiting' && new Date(ask.expires_at) <= now
  const closed = ask.status === 'closed' || expired || (ask.status === 'waiting' && ['cancelled', 'accepted'].includes(request.status))
  const isOpen = ask.status === 'waiting' && !closed
  const acceptedMe = request.status === 'accepted' && request.accepted_ask_id === ask.id
  const acceptedOther = request.status === 'accepted' && request.accepted_ask_id !== ask.id && ask.status === 'yes'
  const minsLeft = Math.max(0, Math.ceil((new Date(ask.expires_at) - now) / 60000))

  const n = nights(request.starts_at, request.ends_at)
  const price = totalLabel(ask).replace(' total', '')
  const answered = ['yes', 'no', 'not_this_week'].includes(ask.status)

  return (
    <Screen
      dark
      title={closed && !answered ? <>This ask <em>has closed.</em></> : <>Lend your {kindLabel(item.kind)} <em>for {n === 1 ? 'one night' : `${n} nights`}?</em></>}
      titleClass="ask-h"
      eyebrow={isOpen ? `New ask · answer by ${time(ask.expires_at)}` : acceptedMe ? 'Accepted' : answered ? 'You answered' : 'Closed'}
      onBack={() => go('inbox')}
      backLabel="Requests"
      right={isOpen ? <Ring mins={minsLeft} /> : live !== 'live' && ask.status === 'yes' ? <span className="muted small">Reconnecting…</span> : null}
    >
      <p className={`ask-price ${isOpen || acceptedMe ? '' : 'dim'}`}>{price}</p>
      <p className="mono muted">Your price · {priceLabel(item)} · {money(item.deposit_cents)} deposit held by us</p>

      <dl className="facts">
        <div><dt>When</dt><dd>{range(request.starts_at, request.ends_at)}</dd></div>
        <div><dt>Who</dt><dd>A neighbor at {BUILDINGS[request.people.building_id]}, {ask.walk_min} min walk</dd></div>
        <div><dt>Item</dt><dd>Your {item.name}</dd></div>
        {request.note && <div><dt>Note</dt><dd className="quote">“{request.note}”</dd></div>}
      </dl>

      {!acceptedMe && (
        <p className="privacy">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 2.5 3.5v4c0 3.2 2.3 5.8 5.5 7 3.2-1.2 5.5-3.8 5.5-7v-4L8 1.5Z" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
          A verified Columbia student. You'll see their first name if they accept your yes.
        </p>
      )}
      {ask.status === 'yes' && !acceptedOther && request.status !== 'cancelled' && <Stamp tone="yes" animate>You said yes</Stamp>}
      {acceptedMe && <Stamp tone="ok" animate>Lent · pickup {time(request.pickup_at)}</Stamp>}
      {closed && !answered && <Stamp tone="no" animate>Closed</Stamp>}

      {data.refreshError && <Banner title="Couldn't refresh." onRetry={load}>{data.refreshError}</Banner>}

      {/* Answered or closed */}
      {acceptedMe && (
        <Banner tone="success" title={`${request.people.first_name} accepted.`}>
          Pickup at {time(request.pickup_at)} on {day(request.pickup_at)}. Meet in a public place: the lobby once the front desk says yes, otherwise outside the main entrance.
        </Banner>
      )}
      {acceptedOther && <Banner tone="info" title="They went with another offer.">Thanks for saying yes. Nothing else to do.</Banner>}
      {ask.status === 'yes' && !acceptedMe && !acceptedOther && request.status !== 'cancelled' && (
        <Banner tone="success" title="You said yes.">
          We sent your times ({ask.pickup_times.map(time).join(', ')}). We'll tell you if they accept.
        </Banner>
      )}
      {ask.status === 'yes' && request.status === 'cancelled' && <Banner tone="info" title="They cancelled the request.">Thanks for saying yes.</Banner>}
      {ask.status === 'no' && <Banner tone="info" title="You said no.">Thanks for answering. We'll ask someone else.</Banner>}
      {ask.status === 'not_this_week' && (
        <Banner tone="info" title={`Your ${kindLabel(item.kind)} is paused for a week.`}>
          We won't ask about it until {item.paused_until ? day(item.paused_until) : 'next week'}.
        </Banner>
      )}
      {closed && ask.status !== 'yes' && ask.status !== 'no' && ask.status !== 'not_this_week' && (
        <Banner tone="info" title="This request has closed.">
          {expired ? 'The hour to answer has passed, so we asked someone else.' : request.status === 'cancelled' ? 'They cancelled it.' : 'They found what they needed.'}
        </Banner>
      )}

      {save.state === 'error' && <Banner title="Your answer wasn't sent.">{save.error}</Banner>}

      {isOpen && (
        <>
          <fieldset className="times">
            <legend>When can they pick up?</legend>
            <p className="muted small">They'll pick one. Choose at least one.</p>
            <div className="chips">
              {options.map((t) => (
                <label key={t} className={`chip chip-radio ${picked.includes(t) ? 'chip-on' : ''}`}>
                  <input type="checkbox" aria-label={`Pickup at ${time(t)}`} checked={picked.includes(t)} onChange={() => toggle(t)} />
                  {picked.includes(t) && <CheckMark />}
                  {time(t)}
                </label>
              ))}
              {!showOther && (
                <button type="button" className="chip chip-add" onClick={() => setShowOther(true)}>+ Other time</button>
              )}
            </div>
            {showOther && (
              <div className="other-row">
                <label htmlFor="other" className="sr-only">Other pickup time</label>
                <input id="other" type="datetime-local" value={other} min={toLocalInput(new Date())} onChange={(e) => setOther(e.target.value)} />
                <button type="button" className="btn btn-secondary btn-sm" onClick={addOther} disabled={!other}>Add</button>
              </div>
            )}
            {tried && picked.length === 0 && save.kind !== 'no' && (
              <p className="field-err" role="alert">Pick at least one pickup time to say yes.</p>
            )}
          </fieldset>

          <div className="answer-zone">
            <p className="deadline">{minsLeft} min to answer, then we ask someone else</p>
            <div className="answer-row">
              <Button variant="secondary" loading={save.state === 'saving' && save.kind === 'no'} loadingText="Sending…"
                disabled={save.state === 'saving'} onClick={() => answer('no')}>
                Not this time
              </Button>
              <Button variant="signal" loading={save.state === 'saving' && save.kind === 'yes'} loadingText="Sending…"
                disabled={save.state === 'saving'} onClick={() => answer('yes')}>
                Yes, lend it
              </Button>
            </div>
            <button className="link-btn center-btn" disabled={save.state === 'saving'} onClick={() => answer('not_this_week')}>
              {save.state === 'saving' && save.kind === 'not_this_week' ? 'Pausing…' : 'Not this week · pause it for 7 days'}
            </button>
          </div>
        </>
      )}
    </Screen>
  )
}

function Ring({ mins }) {
  const r = 38
  const c = 2 * Math.PI * r
  const frac = Math.max(0, Math.min(1, mins / 60))
  const urgent = mins <= 5
  return (
    <span className="ring" role="timer" aria-label={`${mins} minutes left to answer`}>
      <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
        <circle cx="42" cy="42" r={r} fill="none" stroke="#3a332a" strokeWidth="5" />
        <circle cx="42" cy="42" r={r} fill="none" stroke={urgent ? '#FF5B1F' : '#F3EBDD'} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <span className="ring-label">{mins}<small>MIN LEFT</small></span>
    </span>
  )
}
