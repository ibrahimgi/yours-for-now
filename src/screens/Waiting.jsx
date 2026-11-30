import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Footprints, MapPin, ShieldCheck, Wallet } from 'lucide-react'
import { supabase, rpc, friendlyError } from '../lib/supabase'
import { useLiveTable, useNow } from '../lib/hooks'
import { BUILDINGS, byId } from '../lib/personas'
import { capitalize, money, priceLabel, range, time, totalLabel, withArticle, day } from '../lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Banner, ItemArt, LiveStatus, PersonAvatar, Row, Screen, SectionTitle, StatusBadge, TextSkeleton } from '@/components/kit'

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

  // Bring the confirmation into view once the loan is agreed.
  const status = request?.status
  useEffect(() => {
    if (status !== 'accepted') return
    document.getElementById('main')?.scrollTo({ top: 0, behavior: 'smooth' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [status])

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
      <Screen title="Your request" onBack={() => go('home')} backLabel="Home">
        <Card className="p-5"><TextSkeleton lines={2} label="Loading your request" /></Card>
        <Card className="p-5"><TextSkeleton lines={4} label="Loading owners" /></Card>
      </Screen>
    )
  if (data.state === 'error')
    return (
      <Screen title="Your request" onBack={() => go('home')} backLabel="Home">
        <Banner title="Couldn't load this request." onRetry={load}>{data.error}</Banner>
      </Screen>
    )
  if (data.state === 'missing')
    return (
      <Screen title="Request not found" onBack={() => go('home')} backLabel="Home">
        <p className="text-sm text-muted-foreground">This request doesn't exist anymore. The demo data may have been reset.</p>
        <Button variant="secondary" onClick={() => go('home')}>Back to home</Button>
      </Screen>
    )

  const kindLabel = capitalize(request.kind)
  const waitingOwner = roundAsks.find((a) => isWaiting(a) && byId(a.owner_id)?.name === 'Sam') || roundAsks.find(isWaiting)
  const accepted = request.status === 'accepted' && asks.find((a) => a.id === request.accepted_ask_id)

  const live2 = ['asking', 'offer'].includes(request.status)
  const lookingCount = roundAsks.filter(isWaiting).length
  const title =
    request.status === 'accepted' ? 'All set.'
    : request.status === 'cancelled' ? 'Ask cancelled.'
    : request.status === 'no_match' ? 'No yes this time.'
    : offers.length > 0 ? `${offers[0].people.first_name} said yes.`
    : lookingCount > 0 ? `${lookingCount} neighbor${lookingCount === 1 ? ' is' : 's are'} looking`
    : 'Asking the next 3'
  const elapsed = Math.min(1, Math.max(0, (now - new Date(request.round_started_at).getTime()) / HOUR))
  const minsLeftRound = Math.max(0, Math.ceil((roundEndsMs - now) / 60000))

  return (
    <Screen
      title={title}
      eyebrow={`${kindLabel} · ${range(request.starts_at, request.ends_at)}`}
      onBack={() => go('home')}
      backLabel="Home"
      right={live2 ? <LiveStatus status={live} /> : null}
    >
      {live2 && (
        <Card className="overflow-hidden p-0">
          <Radar asks={roundAsks} now={now} quiet={live !== 'live'} me={me} kind={request.kind} />
          <div className="border-t border-border/70 px-4 pb-4 pt-3.5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">First yes wins</span>
              <span className={cn('num font-semibold', minsLeftRound <= 10 ? 'text-tangerine-ink' : 'text-foreground')}>{minsLeftRound} min left</span>
            </div>
            <Progress value={Math.max(4, elapsed * 100)} aria-label="Time left this round" indicatorClassName={minsLeftRound <= 10 ? 'bg-tangerine' : 'bg-aqua'} />
          </div>
        </Card>
      )}

      {data.refreshError && <Banner title="Couldn't refresh." onRetry={load}>{data.refreshError}</Banner>}
      {notice && request.status === 'asking' && <Banner tone="info">{notice}</Banner>}

      {accepted && <YoursCard request={request} accepted={accepted} go={go} />}

      {offers.length > 0 && !['accepted', 'cancelled'].includes(request.status) && (
        <section aria-labelledby="offers-h" className="flex flex-col gap-3">
          <h2 id="offers-h" className="sr-only">Offers</h2>
          {offers.map((a) => (
            <OfferCard key={a.id} ask={a} request={request} onAccept={accept}
              saving={action.state === 'saving' && action.id === a.id}
              error={action.state === 'error' && action.id === a.id ? action.error : null} />
          ))}
        </section>
      )}

      {request.status === 'no_match' && (
        <Card className="flex flex-col items-center gap-2 px-6 py-7 text-center">
          <ItemArt kind={request.kind} size={64} />
          <p className="mt-1 text-[15px] font-semibold">Everyone we could ask said no or didn't answer.</p>
          <p className="text-[13px] text-muted-foreground">Try other dates or a higher budget. Asking 2 days ahead works best.</p>
          <Button className="mt-3 w-full" onClick={() => go('new', null, { kind: request.kind })}>Try other dates</Button>
        </Card>
      )}

      {request.status === 'cancelled' && (
        <Card className="flex flex-col gap-3 p-5">
          <p className="text-sm text-muted-foreground">You cancelled this request. Owners who hadn't answered won't be asked.</p>
          <Button variant="secondary" className="w-full" onClick={() => go('new', null, { kind: request.kind })}>Ask again</Button>
        </Card>
      )}

      <section aria-labelledby="asked-h">
        <SectionTitle id="asked-h" action={<span className="text-xs font-medium text-muted-foreground">Closest first</span>}>
          Who we asked{asks.length ? ` (${asks.length})` : ''}
        </SectionTitle>
        <Card className="p-1.5">
          <ol className="divide-y divide-border/70" role="list">
            {asks.map((a) => {
              const expired = a.status === 'waiting' && new Date(a.expires_at) <= now
              const status = expired ? 'expired' : a.status
              const named = a.status === 'yes'
              return (
                <li key={a.id}>
                  <Row className="p-2.5"
                    leading={
                      <span className="relative">
                        <PersonAvatar name={named ? a.people.first_name : a.owner_id} size={44} className={cn(['no', 'expired', 'not_this_week', 'closed'].includes(status) && 'opacity-40 grayscale')} />
                        <span className="absolute -bottom-0.5 -right-0.5 flex size-[18px] items-center justify-center rounded-full bg-card text-[10px] font-bold text-muted-foreground ring-2 ring-card">{a.owner_number}</span>
                      </span>
                    }
                    title={named ? a.people.first_name : `Owner ${a.owner_number}`}
                    subtitle={<>{a.walk_min} min walk · {totalLabel(a)}{status === 'waiting' && <> · <span className="whitespace-nowrap">by {time(a.expires_at)}</span></>}</>}
                    trailing={<StatusBadge status={status} />}
                  />
                </li>
              )
            })}
          </ol>
        </Card>
        <p className="mt-2.5 flex items-start gap-1.5 px-1 text-xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-px size-3.5 shrink-0" />
          Owners see how far away you are, never your name, until you accept.
          {request.status === 'asking' && roundOpen && ` If no one says yes by ${time(roundEndsMs)}, we ask the next closest.`}
        </p>
      </section>

      {request.status === 'asking' && waitingOwner && (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-aqua/70 bg-aqua-soft/50 p-3.5">
          <PersonAvatar name={byId(waitingOwner.owner_id)?.name || 'Sam'} size={36} />
          <p className="min-w-0 flex-1 text-[13px] leading-snug text-accent-foreground"><b className="font-semibold">Demo:</b> see this from the owner's side.</p>
          <Button size="sm" onClick={() => switchTo(byId(waitingOwner.owner_id)?.name || 'Sam', 'inbox')}>
            Answer as {byId(waitingOwner.owner_id)?.name || 'owner'}
          </Button>
        </div>
      )}

      {['asking', 'offer'].includes(request.status) && mine && (
        <div className="flex flex-col items-center gap-2">
          {action.state === 'error' && action.id === 'cancel' && <Banner title="Couldn't cancel.">{action.error}</Banner>}
          {!confirmCancel ? (
            <Button variant="ghost" size="sm" className="text-destructive hover:bg-[#fdf0ee] hover:text-destructive" onClick={() => setConfirmCancel(true)}>Cancel request</Button>
          ) : (
            <Card className="w-full p-4" role="group" aria-label="Cancel this request?">
              <p className="text-sm"><b className="font-semibold">Cancel this request?</b> Owners who haven't answered won't be asked.</p>
              <div className="mt-3 flex gap-2">
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => setConfirmCancel(false)}>Keep waiting</Button>
                <Button variant="destructive" size="sm" className="flex-1" loading={action.state === 'saving' && action.id === 'cancel'} loadingText="Cancelling…" onClick={cancel}>
                  Yes, cancel
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}
    </Screen>
  )
}

function YoursCard({ request, accepted, go }) {
  return (
    <div className="flex flex-col gap-3 animate-rise" role="status">
      <div className="relative overflow-hidden rounded-[28px] bg-primary p-5 text-white shadow-float">
        <div className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-aqua/40 blur-2xl" aria-hidden="true" />
        <div className="relative flex items-start justify-between">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-white text-primary animate-pop"><Check className="size-7" strokeWidth={3} /></span>
          <Badge className="bg-sun text-[#2b2300]">Until {day(request.ends_at)}, {time(request.ends_at)}</Badge>
        </div>
        <p className="relative mt-4 text-[30px] font-bold leading-none tracking-[-0.03em]">It's yours.</p>
        <p className="relative mt-2 text-[15px] text-white/85">{accepted.people.first_name} is lending you {withArticle(request.kind)}.</p>
        <ItemArt kind={request.kind} size={104} tile={false} className="absolute -bottom-3 right-1" />
      </div>
      <Card className="p-4">
        <Row
          leading={<span className="flex size-10 items-center justify-center rounded-xl bg-aqua-soft text-primary"><MapPin className="size-5" /></span>}
          title={`${day(request.pickup_at)} · ${time(request.pickup_at)}`}
          subtitle={`Pick up outside ${BUILDINGS[accepted.people.building_id]} · ${accepted.walk_min} min walk`}
        />
        <Separator className="my-3.5" />
        <dl className="flex flex-col gap-2 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">{accepted.items.name}</dt><dd className="num font-semibold">{totalLabel(accepted)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Deposit, back on return</dt><dd className="num font-semibold">{money(accepted.items.deposit_cents)}</dd></div>
        </dl>
      </Card>
      <p className="px-1 text-xs leading-relaxed text-muted-foreground">Next, you pay and both of you take pickup photos. This demo stops here: payment isn’t part of it.</p>
      <Button variant="secondary" className="w-full" onClick={() => go('home')}>Back to home</Button>
    </div>
  )
}

function OfferCard({ ask, request, onAccept, saving, error }) {
  const times = ask.pickup_times || []
  const [pick, setPick] = useState(times.length === 1 ? times[0] : null)
  const [tried, setTried] = useState(false)
  const name = ask.people.first_name
  return (
    <Card className="overflow-hidden p-0 animate-rise" aria-labelledby={`offer-${ask.id}`} role="article">
      <div className="flex items-center gap-3 bg-gradient-to-br from-aqua-soft to-card p-4">
        <PersonAvatar name={name} size={48} />
        <div className="min-w-0 flex-1">
          <Badge variant="success" className="mb-1 animate-pop"><Check strokeWidth={3} /> {name} said yes</Badge>
          <h3 id={`offer-${ask.id}`} className="line-clamp-2 text-[17px] leading-tight font-semibold tracking-[-0.01em]">{ask.items.name}</h3>
          <p className="flex items-center gap-1 text-[13px] text-muted-foreground"><Footprints className="size-3.5" /> {BUILDINGS[ask.people.building_id]} · {ask.walk_min} min walk</p>
        </div>
        <ItemArt kind={request.kind} size={60} />
      </div>
      <div className="p-4">
        <div className="flex items-end justify-between">
          <p className="num text-[34px] font-bold leading-none tracking-[-0.04em]">{totalLabel(ask).replace(' total', '')}</p>
          <p className="pb-1 text-xs font-medium text-muted-foreground">{priceLabel(ask.items)}</p>
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-secondary px-3 py-2.5 text-[13px]">
          <Wallet className="size-4 text-primary" />
          <span className="flex-1 text-muted-foreground">Deposit, comes back after return</span>
          <span className="num font-semibold">{money(ask.items.deposit_cents)}</span>
        </div>
        <fieldset className="mt-4">
          <legend className="text-[13px] font-semibold">Pick a pickup time</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {times.map((t) => {
              const on = pick === t
              return (
                <label key={t} className={cn('relative flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors focus-within:ring-[3px] focus-within:ring-aqua/40', on ? 'border-primary bg-primary text-white' : 'border-input bg-card hover:bg-secondary')}>
                  <input type="radio" className="sr-only" aria-label={`Pickup at ${time(t)}`} name={`pick-${ask.id}`} value={t} checked={on} onChange={() => setPick(t)} />
                  {on && <Check className="size-4" strokeWidth={3} />}
                  <span className="num">{time(t)}</span>
                </label>
              )
            })}
          </div>
          {tried && !pick && <p className="mt-2 text-[13px] font-medium text-destructive" role="alert">Pick one of {name}'s times.</p>}
        </fieldset>
        {error && <Banner className="mt-3" title="Couldn't accept.">{error}</Banner>}
        <Button variant="accent" size="lg" className="mt-4 w-full" loading={saving} loadingText="Accepting…"
          onClick={() => { setTried(true); if (pick) onAccept(ask, pick) }}>
          Accept {name}'s offer <ArrowRight className="size-[18px]" strokeWidth={2.4} />
        </Button>
      </div>
    </Card>
  )
}

// Positions on the radar, as [angle in degrees, distance from centre 0–1].
const PIN_POS = [[-150, 0.66], [-30, 0.72], [100, 0.62]]
function Radar({ asks, now, quiet, me, kind }) {
  const size = 320
  const c = size / 2
  return (
    <div className="relative mx-auto h-[300px] w-full overflow-hidden bg-[radial-gradient(circle_at_50%_50%,#e3e8ff_0%,#f5f7ff_45%,#fff_75%)]"
      role="img"
      aria-label={`${asks.length} owners asked: ${asks.map((a) => `${a.status === 'yes' ? a.people.first_name : `owner ${a.owner_number}`} ${a.status === 'waiting' && new Date(a.expires_at) > now ? 'deciding' : a.status}`).join(', ')}`}>
      <div className="absolute left-1/2 top-1/2" style={{ width: size, height: size, marginLeft: -c, marginTop: -c }}>
        {[1, 0.7, 0.4].map((r) => (
          <span key={r} className="absolute rounded-full border border-aqua/30" style={{ inset: `${(1 - r) * c}px` }} />
        ))}
        {!quiet && (
          <span className="absolute inset-0 animate-sweep rounded-full" style={{ background: 'conic-gradient(from 0deg, rgb(111 134 255 / 0) 0deg, rgb(111 134 255 / 0) 290deg, rgb(111 134 255 / .28) 360deg)' }} aria-hidden="true" />
        )}
        <span className="absolute left-1/2 top-1/2 -ml-[30px] -mt-[30px] size-[60px] rounded-full bg-aqua/25 animate-pulse-ring" aria-hidden="true" />
        <span className="absolute left-1/2 top-1/2 -ml-[26px] -mt-[26px] rounded-full bg-card p-[3px] shadow-float">
          <PersonAvatar name={me.name} size={46} />
        </span>
        {asks.slice(0, 3).map((a, i) => {
          const expired = a.status === 'waiting' && new Date(a.expires_at) <= now
          const st = expired ? 'expired' : a.status === 'yes' ? 'yes' : a.status === 'waiting' ? 'waiting' : 'no'
          const [deg, r] = PIN_POS[i]
          const rad = (deg * Math.PI) / 180
          const x = c + Math.cos(rad) * (c - 6) * r
          const y = c + Math.sin(rad) * (c - 6) * r
          const label = st === 'yes' ? `${a.people.first_name} · yes` : st === 'waiting' ? `${a.walk_min} min · deciding` : st === 'expired' ? 'No answer' : `${a.walk_min} min · passed`
          return (
            <span key={a.id} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 animate-pop" style={{ left: x, top: y, animationDelay: `${i * 120}ms` }}>
              <span className="relative">
                {st === 'waiting' && <span className="absolute -inset-1 animate-pulse-ring rounded-full bg-sun/70" aria-hidden="true" />}
                <span className={cn('relative block rounded-full p-[3px] shadow-card', st === 'yes' ? 'bg-primary' : st === 'waiting' ? 'bg-sun' : 'bg-card')}>
                  <PersonAvatar name={st === 'yes' ? a.people.first_name : a.owner_id} size={40} className={cn((st === 'no' || st === 'expired') && 'opacity-40 grayscale')} />
                </span>
                {st === 'yes' && (
                  <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full bg-primary text-white ring-2 ring-card"><Check className="size-3" strokeWidth={3.5} /></span>
                )}
              </span>
              <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-xs', st === 'yes' ? 'bg-primary text-white' : st === 'waiting' ? 'bg-card text-sun-ink' : 'bg-card/80 text-muted-foreground')}>
                {label}
              </span>
            </span>
          )
        })}
      </div>
      <ItemArt kind={kind} size={58} className="absolute bottom-3 left-3 shadow-card" />
    </div>
  )
}
