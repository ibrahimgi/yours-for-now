import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, Clock, Footprints, Inbox as InboxIcon } from 'lucide-react'
import { supabase, friendlyError } from '../lib/supabase'
import { useLiveTable, useNow } from '../lib/hooks'
import { BUILDINGS } from '../lib/personas'
import { capitalize, kindLabel, range, time, totalLabel } from '../lib/format'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Banner, ItemArt, ListSkeleton, LiveStatus, PersonAvatar, Row, SectionTitle, StatusBadge } from '@/components/kit'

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
          <p className="text-[13px] font-medium text-muted-foreground">{me.name}'s shelf · {BUILDINGS[me.building]}</p>
          <h1 tabIndex={-1} className="text-[22px] font-bold leading-tight tracking-[-0.025em]">Asks for you</h1>
        </div>
        <LiveStatus status={live} />
      </header>

      <div className="grid grid-cols-3 gap-2.5">
        {[
          ['Waiting', waiting.length, waiting.length ? 'text-tangerine-ink' : ''],
          ['Said yes', yeses, ''],
          ['Lent', lent, 'text-primary'],
        ].map(([label, n, cls]) => (
          <Card key={label} className="px-3.5 py-3">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className={`num mt-1 text-[26px] font-bold leading-none ${cls}`}>{data.state === 'ok' ? n : '–'}</p>
          </Card>
        ))}
      </div>

      {data.state === 'loading' && <ListSkeleton count={3} label="Loading requests" />}
      {data.state === 'error' && <Banner title="Couldn't load your requests." onRetry={load}>{data.error}</Banner>}

      {data.state === 'ok' && (
        <>
          <section aria-labelledby="wait-h">
            <SectionTitle id="wait-h">Waiting on you</SectionTitle>
            {waiting.length === 0 ? (
              <Card className="flex flex-col items-center gap-2 px-6 py-7 text-center">
                <span className="flex size-14 items-center justify-center rounded-2xl bg-aqua-soft text-primary"><InboxIcon className="size-7" /></span>
                <p className="mt-1 text-[15px] font-semibold">Nothing waiting right now.</p>
                <p className="text-[13px] leading-relaxed text-muted-foreground">When a neighbor needs something you lend, it shows up here. You can say no to anything, no reason needed.</p>
              </Card>
            ) : (
              <ul className="flex flex-col gap-2.5" role="list">
                {waiting.map((a) => (
                  <li key={a.id}>
                    <button onClick={() => go('ask', a.id)}
                      className="relative flex w-full items-center gap-3.5 overflow-hidden rounded-2xl border border-tangerine/40 bg-card p-3.5 text-left shadow-card transition-shadow hover:shadow-float animate-rise">
                      <span className="absolute inset-y-0 left-0 w-1 bg-tangerine" aria-hidden="true" />
                      <ItemArt kind={a.items?.kind} size={56} />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <Badge variant="urgent" className="py-0.5">
                          <span className="relative flex size-1.5"><span className="absolute inset-0 animate-pulse-ring rounded-full bg-tangerine" /><span className="relative size-1.5 rounded-full bg-tangerine" /></span>
                          New ask · by {time(a.expires_at)}
                        </Badge>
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
