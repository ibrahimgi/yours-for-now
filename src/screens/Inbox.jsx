import { useCallback, useEffect, useState } from 'react'
import { Bell, ChevronRight, Clock, Footprints, Plus } from 'lucide-react'
import { supabase, rpc, friendlyError, inSpace } from '../lib/supabase'
import { useLiveTable, useNow } from '../lib/hooks'
import { BUILDINGS } from '../lib/personas'
import { capitalize, kindLabel, priceLabel, range, time, totalLabel } from '../lib/format'
import { loadPhotos } from '../lib/photos'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Banner, ItemArt, ListSkeleton, LiveStatus, PersonAvatar, Row, SectionTitle, StatusBadge } from '@/components/kit'
import { useNotifications } from './Notifications'

// The owner's list of requests. Each one opens Screen 10.
export default function Inbox({ me, go }) {
  const [data, setData] = useState({ state: 'loading', rows: [] })
  const now = useNow(15000)
  const notes = useNotifications(me)
  const [shelf, setShelf] = useState(null)
  useEffect(() => {
    rpc('shelf', { p_owner: me.id }).then((rows) => setShelf(rows || [])).catch(() => setShelf([]))
  }, [me.id])

  const load = useCallback(async () => {
    const { data: rows, error } = await inSpace(supabase
      .from('asks')
      .select('id, status, walk_min, expires_at, created_at, answered_at, total_cents, requests(id, kind, starts_at, ends_at, status, accepted_ask_id), items(name, kind)')
      .eq('owner_id', me.id))
      .order('created_at', { ascending: false })
      .limit(30)
    if (error) setData((d) => ({ ...d, state: d.rows.length ? 'ok' : 'error', error: friendlyError(error) }))
    else setData({ state: 'ok', rows })
  }, [me.id])

  useEffect(() => {
    load()
  }, [load])

  const live = useLiveTable(`inbox-${me.id}`, [{ table: 'asks', filter: `owner_id=eq.${me.id}` }], load)

  const open = (a) => a.status === 'waiting' && new Date(a.expires_at) > now && !['cancelled', 'accepted'].includes(a.requests?.status)
  const waiting = data.rows.filter(open)
  const past = data.rows.filter((a) => !open(a)).slice(0, 10)

  const statusFor = (a) => {
    if (a.requests?.status === 'accepted' && a.requests.accepted_ask_id === a.id) return 'accepted'
    if (a.status === 'waiting') return a.requests?.status === 'cancelled' ? 'cancelled' : 'expired'
    return a.status
  }
  const lent = data.rows.filter((a) => statusFor(a) === 'accepted').length
  const yeses = data.rows.filter((a) => a.status === 'yes').length

  return (
    <section className="flex flex-col gap-6 px-5 pb-8 pt-2">
      <header className="flex items-center gap-3">
        <PersonAvatar name={me.name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-muted-foreground">{me.name}'s shelf in {BUILDINGS[me.building]}</p>
          <h1 tabIndex={-1} className="text-[22px] font-bold leading-tight tracking-[-0.025em]">Lend</h1>
        </div>
        <LiveStatus status={live} />
        <button onClick={() => go('notifications')} aria-label={notes.unread ? `Notifications, ${notes.unread} new` : 'Notifications'} className="relative flex size-10 items-center justify-center rounded-full transition-colors hover:bg-secondary">
          <Bell className="size-5" />
          {notes.unread > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-tangerine ring-2 ring-background" />}
        </button>
      </header>

      <dl className="grid grid-cols-3 divide-x divide-border">
        {[
          ['Waiting', waiting.length, waiting.length ? 'text-tangerine-ink' : ''],
          ['Said yes', yeses, ''],
          ['Lent', lent, 'text-primary'],
        ].map(([label, n, cls]) => (
          <div key={label} className="px-4 first:pl-0">
            <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
            <dd className={`num mt-1 text-[26px] font-bold leading-none ${cls}`}>{data.state === 'ok' ? n : '–'}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="shelf-h">
        <SectionTitle id="shelf-h" action={<span className="flex gap-2">{shelf?.length > 0 && <Button size="sm" variant="ghost" className="h-8 px-3 text-xs" onClick={() => go('you')}>Manage</Button>}<Button size="sm" variant="secondary" className="h-8 gap-1 px-3 text-xs" onClick={() => go('add')}><Plus className="size-3.5" /> Add an item</Button></span>}>Your shelf</SectionTitle>
        {shelf === null ? <ListSkeleton count={1} label="Loading your shelf" /> : shelf.length === 0 ? (
          <Card className="flex items-center gap-3.5 p-4">
            <ItemArt kind="box" size={56} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Nothing listed yet</span>
              <span className="block text-[13px] leading-snug text-muted-foreground">Add something you only use now and then. A projector earns about $15 a night.</span>
            </span>
          </Card>
        ) : (
          <ul className="no-scrollbar -mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-2" role="list">
            {shelf.map((i) => {
              const photo = loadPhotos(`item-${i.id}`)[0]
              return (
                <li key={i.id} className="w-[140px] shrink-0 snap-start rounded-3xl bg-card p-2 shadow-card">
                  <span className="flex h-[96px] items-center justify-center overflow-hidden rounded-2xl">{photo ? <img src={photo} alt="" className="size-full object-cover" /> : <ItemArt kind={i.kind} size={92} />}</span>
                  <span className="mt-2 block truncate px-1 text-sm font-semibold">{capitalize(i.name)}</span>
                  <span className="block px-1 pb-1 text-xs text-muted-foreground">{i.paused_until && new Date(i.paused_until) > new Date() ? 'Paused this week' : priceLabel(i)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {data.state === 'loading' && <ListSkeleton count={3} label="Loading requests" />}
      {data.state === 'error' && <Banner title="Couldn't load your requests." onRetry={load}>{data.error}</Banner>}

      {data.state === 'ok' && (
        <>
          <section aria-labelledby="wait-h">
            <SectionTitle id="wait-h">Waiting on you</SectionTitle>
            {waiting.length === 0 ? (
              <Card className="flex flex-col items-center gap-2 px-6 py-7 text-center">
                <ItemArt kind="box" size={72} />
                <p className="mt-1 text-[15px] font-semibold">Nothing waiting right now.</p>
                <p className="text-[13px] leading-relaxed text-muted-foreground">When a neighbor needs something you lend, it shows up here. You can say no to anything, no reason needed.</p>
              </Card>
            ) : (
              <ul className="flex flex-col gap-2.5" role="list">
                {waiting.map((a) => (
                  <li key={a.id}>
                    <button onClick={() => go('ask', a.id)}
                      className="relative flex w-full items-center gap-3.5 overflow-hidden rounded-2xl bg-card p-3.5 text-left shadow-card transition-shadow hover:shadow-float animate-rise">
                      <ItemArt kind={a.items?.kind} size={56} />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="text-xs font-semibold text-tangerine-ink">New ask, reply by {time(a.expires_at)}</span>
                        <span className="text-[15px] font-semibold leading-tight tracking-[-0.01em]">Can you lend your {kindLabel(a.items?.kind)}?</span>
                        <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                          <span className="flex items-center gap-1"><Footprints className="size-3.5" />{a.walk_min} min</span>
                          <span className="num font-semibold text-foreground">{totalLabel(a)}</span>
                        </span>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3" />{range(a.requests.starts_at, a.requests.ends_at)}</span>
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-muted-foreground/60" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {past.length > 0 && (
            <section aria-labelledby="past-h">
              <SectionTitle id="past-h">Earlier</SectionTitle>
              <Card className="p-1.5">
                <ul role="list" className="divide-y divide-border/70">
                  {past.map((a) => (
                    <li key={a.id}>
                      <Row as="button" onClick={() => go('ask', a.id)} className="rounded-xl p-2.5 transition-colors hover:bg-secondary/70"
                        leading={<ItemArt kind={a.items?.kind} size={44} />}
                        title={capitalize(a.items?.kind || '')}
                        subtitle={range(a.requests.starts_at, a.requests.ends_at)}
                        trailing={<StatusBadge status={statusFor(a)} />}
                      />
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}
        </>
      )}
    </section>
  )
}
