import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Bell, ChevronRight, Gamepad2, MapPin, Projector, Search } from 'lucide-react'
import { supabase, rpc, friendlyError } from '../lib/supabase'
import { BUILDINGS, PERSONAS } from '../lib/personas'
import { capitalize, range } from '../lib/format'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Banner, ItemArt, ListSkeleton, PersonAvatar, AvatarStack, Row, SectionTitle, StatusBadge } from '@/components/kit'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

// Owners shown on a shortcut card: stable, fictional, from the demo cast.
const LENDERS = PERSONAS.filter((p) => p.role !== 'borrow').map((p) => p.name)
const lendersFor = (kind, n) => {
  const seed = [...kind].reduce((a, c) => a + c.charCodeAt(0), 0)
  return Array.from({ length: Math.min(n, 3) }, (_, i) => LENDERS[(seed + i * 5) % LENDERS.length])
}

// Screen 4: Home. A search for what you need, shortcuts for things at least
// 2 owners nearby have (thin supply was our biggest Checkpoint 3 risk), and your asks.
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

  const nearby = popular.rows.reduce((a, r) => a + (r.owners || 0), 0)
  const ps5 = popular.rows.find((r) => r.kind === 'ps5')

  return (
    <section className="flex flex-col gap-7 px-5 pb-8 pt-2">
      <header className="flex items-center gap-3">
        <PersonAvatar name={me.name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-muted-foreground">{greeting()}</p>
          <h1 tabIndex={-1} className="text-[22px] font-bold leading-tight tracking-[-0.025em]">Hi, {me.name}</h1>
        </div>
        <span className="flex size-10 items-center justify-center rounded-full border border-border bg-card shadow-xs" aria-hidden="true">
          <Bell className="size-[18px]" />
        </span>
      </header>

      <div className="relative overflow-hidden rounded-[28px] bg-primary p-5 pb-4 text-white shadow-float">
        <div className="pointer-events-none absolute -right-10 -top-14 size-48 rounded-full bg-aqua/35 blur-2xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-16 -left-6 size-40 rounded-full bg-sun/25 blur-2xl" aria-hidden="true" />
        <div className="pointer-events-none absolute right-3 top-3 h-[86px] w-[96px]" aria-hidden="true">
          <span className="absolute right-0 top-0 flex size-[56px] rotate-[10deg] items-center justify-center rounded-[18px] bg-white text-[#4338ca] shadow-[0_14px_30px_-12px_rgb(0_0_0/.45)]"><Gamepad2 className="size-7" strokeWidth={1.7} /></span>
          <span className="absolute bottom-0 left-0 flex size-[46px] -rotate-[8deg] items-center justify-center rounded-[15px] bg-cream text-primary shadow-[0_14px_30px_-12px_rgb(0_0_0/.45)]"><Projector className="size-6" strokeWidth={1.7} /></span>
        </div>
        <p className="relative inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">
          <MapPin className="size-3.5" /> {BUILDINGS[me.building]}
        </p>
        <p className="relative mt-3 max-w-[200px] text-[26px] font-bold leading-[1.08] tracking-[-0.03em]">Need it once? Borrow it tonight.</p>
        <form onSubmit={submit} role="search" className="relative mt-5">
          <label htmlFor="need" className="sr-only">What do you need?</label>
          <div className="flex h-[54px] items-center gap-2 rounded-2xl bg-white pl-4 pr-1.5 text-foreground shadow-[0_8px_24px_-10px_rgb(0_0_0/.35)] focus-within:ring-[3px] focus-within:ring-aqua/60">
            <Search className="size-5 shrink-0 text-muted-foreground" />
            <input id="need" value={need} onChange={(e) => setNeed(e.target.value)} placeholder="A PS5, a projector…" autoComplete="off"
              className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground/80" />
            <button type="submit" aria-label="Next" className="flex size-[42px] items-center justify-center rounded-xl bg-tangerine text-[#2b1700] transition-transform active:scale-95">
              <ArrowRight className="size-5" strokeWidth={2.4} />
            </button>
          </div>
        </form>
        <p className="relative mt-3 text-xs font-medium text-white/80">The 3 closest owners who are free get asked. First yes wins.</p>
      </div>

      <button onClick={() => go('new', null, { kind: 'PS5' })}
        className="group relative flex items-center gap-4 overflow-hidden rounded-3xl bg-[#0e1335] p-4 pr-3 text-left text-white shadow-float transition-transform active:scale-[.99]">
        <span className="pointer-events-none absolute -left-8 -top-10 size-36 rounded-full bg-tangerine/30 blur-2xl" aria-hidden="true" />
        <span className="pointer-events-none absolute -bottom-12 right-10 size-32 rounded-full bg-[#7c6cff]/35 blur-2xl" aria-hidden="true" />
        <span className="relative flex size-[60px] shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
          <Gamepad2 className="size-8 text-sun" strokeWidth={1.6} />
        </span>
        <span className="relative min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-tangerine px-2 py-0.5 text-[11px] font-bold text-[#2b1700]">
            <span className="size-1.5 rounded-full bg-[#2b1700]" /> Trending · GTA 6 is out
          </span>
          <span className="mt-1.5 block text-[17px] font-bold leading-tight tracking-[-0.02em]">Borrow a PS5 for the weekend</span>
          <span className="mt-0.5 block text-[13px] text-white/70">{ps5 ? `${ps5.owners} nearby with GTA 6 · ` : 'GTA 6 installed · '}from $20 a night</span>
        </span>
        <ChevronRight className="relative size-5 shrink-0 text-white/60 transition-transform group-hover:translate-x-0.5" />
      </button>

      <section aria-labelledby="pop-h">
        <SectionTitle id="pop-h" action={popular.state === 'ok' && nearby > 0 ? <span className="text-[13px] font-medium text-muted-foreground">{nearby} lenders · 15-min walk</span> : null}>
          Lendable near you
        </SectionTitle>
        {popular.state === 'loading' && (
          <div className="-mx-5 flex gap-3 overflow-hidden px-5" role="status" aria-label="Loading what's nearby">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[196px] w-[152px] shrink-0 rounded-3xl" />)}
          </div>
        )}
        {popular.state === 'error' && <Banner title="Couldn't load what's nearby." onRetry={load}>{popular.error}</Banner>}
        {popular.state === 'ok' && popular.rows.length === 0 && (
          <Card className="flex flex-col items-center gap-2 px-6 py-7 text-center">
            <ItemArt kind="box" size={56} />
            <p className="mt-1 text-[15px] font-semibold">You're early here.</p>
            <p className="text-[13px] text-muted-foreground">Nothing is listed nearby yet. You can still ask for anything above.</p>
          </Card>
        )}
        {popular.state === 'ok' && popular.rows.length > 0 && (
          <ul className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2" role="list">
            {popular.rows.slice(0, 8).map((r) => (
              <li key={r.kind} className="snap-start">
                <button onClick={() => go('new', null, { kind: r.kind })}
                  className="group flex w-[152px] flex-col rounded-3xl border border-border/70 bg-card p-2 text-left shadow-card transition-shadow hover:shadow-float">
                  <ItemArt kind={r.kind} size={136} className="rounded-[20px] transition-transform duration-300 group-hover:scale-[1.02]" />
                  <span className="mt-2.5 px-1.5 text-[15px] font-semibold tracking-[-0.01em]">{capitalize(r.kind)}</span>
                  <span className="flex items-center justify-between px-1.5 pb-1.5 pt-1.5">
                    <AvatarStack names={lendersFor(r.kind, r.owners)} total={r.owners} size={22} max={3} />
                    <span className="text-xs font-medium text-muted-foreground">{r.owners} nearby</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mine-h">
        <SectionTitle id="mine-h">Your asks</SectionTitle>
        {mine.state === 'loading' && <ListSkeleton count={2} label="Loading your asks" />}
        {mine.state === 'error' && <Banner title="Couldn't load your asks." onRetry={load}>{mine.error}</Banner>}
        {mine.state === 'ok' && mine.rows.length === 0 && (
          <Card className="px-4 py-5 text-center text-[13px] text-muted-foreground">When you ask for something, you'll see who said yes here.</Card>
        )}
        {mine.state === 'ok' && mine.rows.length > 0 && (
          <Card className="overflow-hidden p-1.5">
            <ul role="list" className="divide-y divide-border/70">
              {mine.rows.map((r) => (
                <li key={r.id}>
                  <Row as="button" onClick={() => go('waiting', r.id)} className="rounded-xl p-2.5 transition-colors hover:bg-secondary/70"
                    leading={<ItemArt kind={r.kind} size={48} />}
                    title={capitalize(r.kind)}
                    subtitle={range(r.starts_at, r.ends_at)}
                    trailing={<span className="flex items-center gap-1"><StatusBadge status={r.status} /><ChevronRight className="size-4 text-muted-foreground/60" /></span>}
                  />
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </section>
  )
}
