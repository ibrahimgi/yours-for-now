import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Check, CirclePause, Footprints, MessageSquareQuote, Package, Plus, ShieldCheck } from 'lucide-react'
import { supabase, rpc, friendlyError } from '../lib/supabase'
import { useLiveTable, useNow } from '../lib/hooks'
import { BUILDINGS, byId } from '../lib/personas'
import { day, kindLabel, fromLocalInput, money, nights, priceLabel, range, time, toLocalInput, totalLabel } from '../lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Banner, ItemArt, PersonAvatar, Screen, TextSkeleton } from '@/components/kit'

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

  const live = useLiveTable(`ask-${askId}`, [{ table: 'asks', filter: `id=eq.${askId}` }], load)
  // Also hear when the borrower accepts or cancels.
  const reqId = data.ask?.request_id
  useLiveTable(reqId ? `ask-req-${reqId}` : null, reqId ? [{ table: 'requests', filter: `id=eq.${reqId}` }] : [], load)

  const ask = data.ask
  const request = ask?.requests

  // Suggested pickup times: an hour before, half an hour before, and at the start.
  const suggestions = useMemo(() => {
    if (!request) return []
    const s = new Date(request.starts_at).getTime()
    return [s - 36e5, s - 18e5, s].filter((t) => t > Date.now()).map((t) => new Date(t).toISOString())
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
      await rpc('answer_ask', { p_ask: ask.id, p_owner: me.id, p_answer: kind, p_times: kind === 'yes' ? [...picked].sort() : null })
      setSave({ state: 'done', kind })
      load()
    } catch (e) {
      setSave({ state: 'error', kind, error: e.message })
      load()
    }
  }

  if (data.state === 'loading')
    return (
      <Screen title="Request" onBack={() => go('inbox')} backLabel="Requests">
        <Card className="p-5"><TextSkeleton lines={2} label="Loading request" /></Card>
        <Card className="p-5"><TextSkeleton lines={4} label="Loading details" /></Card>
      </Screen>
    )
  if (data.state === 'error')
    return (
      <Screen title="Request" onBack={() => go('inbox')} backLabel="Requests">
        <Banner title="Couldn't load this request." onRetry={load}>{data.error}</Banner>
      </Screen>
    )
  if (data.state === 'missing')
    return (
      <Screen title="Request not found" onBack={() => go('inbox')} backLabel="Requests">
        <p className="text-sm text-muted-foreground">This request doesn't exist anymore. The demo data may have been reset.</p>
      </Screen>
    )

  if (ask.owner_id !== me.id) {
    const owner = byId(ask.owner_id)
    return (
      <Screen title="Not your request" onBack={() => go('inbox')} backLabel="Requests">
        <p className="text-sm text-muted-foreground">This request was sent to {owner?.name || 'another owner'}, not you.</p>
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
  const k = kindLabel(item.kind)

  return (
    <Screen
      title={closed && !answered ? 'This ask has closed.' : `Lend your ${k} for ${n === 1 ? 'one night' : `${n} nights`}?`}
      eyebrow={isOpen ? `New ask · answer by ${time(ask.expires_at)}` : acceptedMe ? 'Accepted' : answered ? 'You answered' : 'Closed'}
      onBack={() => go('inbox')}
      backLabel="Requests"
      right={!isOpen && live !== 'live' && ask.status === 'yes' ? <Badge variant="urgent">Reconnecting…</Badge> : null}
    >
      <div className={cn('relative overflow-hidden rounded-[28px] p-5 shadow-float', isOpen || acceptedMe ? 'bg-primary text-white' : 'bg-card text-foreground')}>
        {(isOpen || acceptedMe) && <div className="pointer-events-none absolute -left-10 -top-16 size-48 rounded-full bg-aqua/35 blur-2xl" aria-hidden="true" />}
        <div className="relative flex items-start justify-between">
          <div>
            <p className={cn('text-[13px] font-medium', isOpen || acceptedMe ? 'text-white/75' : 'text-muted-foreground')}>You'd earn</p>
            <p className={cn('num mt-1 text-[52px] font-bold leading-none tracking-[-0.045em]', !(isOpen || acceptedMe) && 'text-muted-foreground')}>{price}</p>
          </div>
          {isOpen && <Ring mins={minsLeft} />}
          {acceptedMe && <Badge className="bg-sun text-[#2b2300]"><Check strokeWidth={3} /> Lent</Badge>}
        </div>
        <p className={cn('relative mt-3 text-[13px]', isOpen || acceptedMe ? 'text-white/80' : 'text-muted-foreground')}>
          {priceLabel(item)} · {money(item.deposit_cents)} deposit held by us
        </p>
        <ItemArt kind={item.kind} size={96} tile={false} className="absolute -bottom-4 right-2 opacity-95" />
      </div>

      <Card className="p-1.5">
        <dl className="divide-y divide-border/70">
          <Fact icon={CalendarDays} label="When">{range(request.starts_at, request.ends_at)}</Fact>
          <Fact icon={Footprints} label="Who">A neighbor at {BUILDINGS[request.people.building_id]}, {ask.walk_min} min walk</Fact>
          <Fact icon={Package} label="Item">Your {item.name}</Fact>
          {request.note && <Fact icon={MessageSquareQuote} label="Note"><span className="italic">“{request.note}”</span></Fact>}
        </dl>
      </Card>

      {!acceptedMe && (
        <p className="-mt-2 flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-px size-4 shrink-0 text-primary" />
          A verified Columbia student. You'll see their first name if they accept your yes.
        </p>
      )}

      {data.refreshError && <Banner title="Couldn't refresh." onRetry={load}>{data.refreshError}</Banner>}

      {acceptedMe && (
        <Card className="flex items-start gap-3 p-4">
          <PersonAvatar name={request.people.first_name} size={44} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{request.people.first_name} accepted.</p>
            <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">Pickup at {time(request.pickup_at)} on {day(request.pickup_at)}. Meet in a public place: the lobby once the front desk says yes, otherwise outside the main entrance.</p>
          </div>
        </Card>
      )}
      {acceptedOther && <Banner tone="info" title="They went with another offer.">Thanks for saying yes. Nothing else to do.</Banner>}
      {ask.status === 'yes' && !acceptedMe && !acceptedOther && request.status !== 'cancelled' && (
        <Banner tone="success" title="You said yes.">We sent your times ({ask.pickup_times.map(time).join(', ')}). We'll tell you if they accept.</Banner>
      )}
      {ask.status === 'yes' && request.status === 'cancelled' && <Banner tone="info" title="They cancelled the request.">Thanks for saying yes.</Banner>}
      {ask.status === 'no' && <Banner tone="info" title="You said no.">Thanks for answering. We'll ask someone else.</Banner>}
      {ask.status === 'not_this_week' && (
        <Banner tone="info" title={`Your ${k} is paused for a week.`}>We won't ask about it until {item.paused_until ? day(item.paused_until) : 'next week'}.</Banner>
      )}
      {closed && !answered && ask.status !== 'yes' && (
        <Banner tone="info" title="This request has closed.">
          {expired ? 'The hour to answer has passed, so we asked someone else.' : request.status === 'cancelled' ? 'They cancelled it.' : 'They found what they needed.'}
        </Banner>
      )}

      {save.state === 'error' && <Banner title="Your answer wasn't sent.">{save.error}</Banner>}

      {isOpen && (
        <>
          <fieldset>
            <legend className="text-[17px] font-semibold tracking-[-0.01em]">When can they pick up?</legend>
            <p className="mt-0.5 text-[13px] text-muted-foreground">They'll pick one. Choose at least one.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {options.map((t) => {
                const on = picked.includes(t)
                return (
                  <label key={t} className={cn('relative flex h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors focus-within:ring-[3px] focus-within:ring-aqua/40', on ? 'border-primary bg-primary text-white' : 'border-input bg-card hover:bg-secondary')}>
                    <input type="checkbox" className="sr-only" aria-label={`Pickup at ${time(t)}`} checked={on} onChange={() => toggle(t)} />
                    {on && <Check className="size-4" strokeWidth={3} />}
                    <span className="num">{time(t)}</span>
                  </label>
                )
              })}
              {!showOther && (
                <button type="button" onClick={() => setShowOther(true)} className="flex h-11 items-center gap-1 rounded-full border border-dashed border-input px-4 text-sm font-semibold text-muted-foreground hover:bg-secondary">
                  <Plus className="size-4" /> Other time
                </button>
              )}
            </div>
            {showOther && (
              <div className="mt-3 flex gap-2">
                <label htmlFor="other" className="sr-only">Other pickup time</label>
                <Input id="other" type="datetime-local" className="h-11 flex-1 text-sm" value={other} min={toLocalInput(new Date())} onChange={(e) => setOther(e.target.value)} />
                <Button type="button" variant="secondary" onClick={addOther} disabled={!other}>Add</Button>
              </div>
            )}
            {tried && picked.length === 0 && save.kind !== 'no' && (
              <p className="mt-2 text-[13px] font-medium text-destructive" role="alert">Pick at least one pickup time to say yes.</p>
            )}
          </fieldset>

          <div className="sticky z-10 -mx-5 bg-gradient-to-t from-background from-75% to-background/0 px-5 pb-2 pt-8" style={{ bottom: 'var(--tabbar, 0px)' }}>
            <div className="grid grid-cols-[1fr_1.4fr] gap-2.5">
              <Button variant="secondary" size="lg" loading={save.state === 'saving' && save.kind === 'no'} loadingText="Sending…"
                disabled={save.state === 'saving'} onClick={() => answer('no')}>
                Not this time
              </Button>
              <Button variant="accent" size="lg" loading={save.state === 'saving' && save.kind === 'yes'} loadingText="Sending…"
                disabled={save.state === 'saving'} onClick={() => answer('yes')}>
                <Check className="size-[18px]" strokeWidth={3} /> Yes, lend it
              </Button>
            </div>
            <div className="mt-1.5 flex items-center justify-between">
              <p className={cn('num text-xs font-medium', minsLeft <= 5 ? 'text-tangerine-ink' : 'text-muted-foreground')}>{minsLeft} min left, then we ask someone else</p>
              <Button variant="link" size="sm" className="h-8 gap-1 text-xs text-muted-foreground" disabled={save.state === 'saving'} onClick={() => answer('not_this_week')}>
                <CirclePause className="size-3.5" />
                {save.state === 'saving' && save.kind === 'not_this_week' ? 'Pausing…' : 'Pause 7 days'}
              </Button>
            </div>
          </div>
        </>
      )}
    </Screen>
  )
}

function Fact({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3 p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"><Icon className="size-[18px]" /></span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 text-[14px] font-medium leading-snug">{children}</dd>
      </div>
    </div>
  )
}

function Ring({ mins }) {
  const r = 30
  const c = 2 * Math.PI * r
  const frac = Math.max(0, Math.min(1, mins / 60))
  const urgent = mins <= 5
  return (
    <span className="relative flex size-[72px] items-center justify-center" role="timer" aria-label={`${mins} minutes left to answer`}>
      <svg width="72" height="72" viewBox="0 0 72 72" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="36" cy="36" r={r} fill="none" stroke="rgb(255 255 255 / .18)" strokeWidth="6" />
        <circle cx="36" cy="36" r={r} fill="none" stroke={urgent ? '#ff9915' : '#fad928'} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <span className="num flex flex-col items-center text-[20px] font-bold leading-none">
        {mins}
        <small className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/75">min</small>
      </span>
    </span>
  )
}
