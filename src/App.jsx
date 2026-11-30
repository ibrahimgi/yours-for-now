import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Database, HandHeart, Info, RotateCcw, Search, ShieldCheck, Users, X, Zap } from 'lucide-react'
import { PERSONAS, BUILDINGS, byName, canBorrow, canLend } from './lib/personas'
import { rpc } from './lib/supabase'
import { cn } from './lib/utils'
import { Button } from './components/ui/button'
import { Badge } from './components/ui/badge'
import { Separator } from './components/ui/separator'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from './components/ui/select'
import { PersonAvatar } from './components/kit'
import { IPhone } from './components/IPhone'
import Home from './screens/Home'
import NewRequest from './screens/NewRequest'
import Waiting from './screens/Waiting'
import Inbox from './screens/Inbox'
import OwnerRequest from './screens/OwnerRequest'

// Tiny hash router: #/maya/home, #/maya/new?kind=projector, #/maya/waiting/<id>,
// #/sam/inbox, #/sam/ask/<id>. Keeping state in the URL means a refresh, or a
// link sent to a teammate, opens the same screen as the same person.
function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '')
  const [path, query = ''] = raw.split('?')
  const [who, screen, param] = path.split('/')
  const persona = byName(who) || PERSONAS[0]
  const params = Object.fromEntries(new URLSearchParams(query))
  const fallback = canBorrow(persona) ? 'home' : 'inbox'
  return { persona, screen: screen || fallback, param, params }
}

function useMedia(q) {
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [q])
  return m
}

export default function App({ mode = 'live' }) {
  const [route, setRoute] = useState(parseHash)
  const [aboutOpen, setAboutOpen] = useState(false)
  const framed = useMedia('(min-width: 640px)')
  const scroller = useRef(null)

  useEffect(() => {
    const onHash = () => setRoute(parseHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = useCallback(
    (screen, param, params, personaName) => {
      const who = (personaName || route.persona.name).toLowerCase()
      const q = params ? `?${new URLSearchParams(params)}` : ''
      window.location.hash = `/${who}/${screen}${param ? `/${param}` : ''}${q}`
    },
    [route.persona.name],
  )

  const switchTo = (name, screen, params) => {
    const p = byName(name)
    go(screen || (canBorrow(p) ? 'home' : 'inbox'), null, params || null, p.name)
    setAboutOpen(false)
  }

  const { persona, screen, param, params } = route
  const routeKey = `${persona.id}/${screen}/${param || ''}`
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
    if (!framed) window.scrollTo({ top: 0 })
  }, [routeKey, framed])

  const showTabs = canBorrow(persona) && canLend(persona)
  const tab = screen === 'inbox' || screen === 'ask' ? 'lend' : 'borrow'

  let body
  if (mode === 'checking') body = <Splash />
  else if (screen === 'new' && canBorrow(persona)) body = <NewRequest key={`${persona.id}-${params.kind || ''}`} me={persona} initialKind={params.kind} go={go} />
  else if (screen === 'waiting' && param) body = <Waiting key={param} me={persona} requestId={param} go={go} switchTo={switchTo} />
  else if (screen === 'ask' && param) body = <OwnerRequest key={param} me={persona} askId={param} go={go} switchTo={switchTo} />
  else if (screen === 'inbox' && canLend(persona)) body = <Inbox key={persona.id} me={persona} go={go} />
  else if (canBorrow(persona)) body = <Home key={persona.id} me={persona} go={go} />
  else body = <Inbox key={persona.id} me={persona} go={go} />

  const app = (
    <>
      <main id="main" ref={scroller} className={cn('relative bg-background', framed ? 'no-scrollbar absolute inset-0 overflow-y-auto pt-[54px]' : 'min-h-dvh pt-2')} style={{ paddingBottom: showTabs ? (framed ? 98 : 104) : framed ? 44 : 32, '--tabbar': framed ? '0px' : showTabs ? '68px' : '0px' }}>
        <div key={routeKey} className="animate-rise">{body}</div>
      </main>
      {showTabs && <TabBar tab={tab} go={go} framed={framed} />}
    </>
  )

  if (!framed) {
    return (
      <div className="min-h-dvh bg-background">
        <MobileBar persona={persona} switchTo={switchTo} mode={mode} onAbout={() => setAboutOpen(true)} />
        {app}
        {aboutOpen && (
          <Sheet onClose={() => setAboutOpen(false)}>
            <AboutPanel persona={persona} switchTo={switchTo} mode={mode} compact />
          </Sheet>
        )}
      </div>
    )
  }

  return (
    <div className="stage min-h-dvh w-full">
      <div className="mx-auto flex min-h-dvh max-w-[1180px] flex-col-reverse items-center justify-center gap-10 px-6 py-10 lg:h-dvh lg:min-h-0 lg:flex-row lg:items-center lg:gap-16 lg:py-6">
        <aside aria-label="About this demo" className="no-scrollbar w-full max-w-[440px] lg:max-h-[calc(100dvh-48px)] lg:overflow-y-auto lg:rounded-[28px]">
          <AboutPanel persona={persona} switchTo={switchTo} mode={mode} />
        </aside>
        <IPhone>{app}</IPhone>
      </div>
    </div>
  )
}

function Splash() {
  return (
    <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-sm text-muted-foreground" role="status">
      <span className="relative flex size-3"><span className="absolute inset-0 animate-pulse-ring rounded-full bg-aqua" /><span className="relative size-3 rounded-full bg-aqua" /></span>
      Connecting to the database…
    </div>
  )
}

function TabBar({ tab, go, framed }) {
  const items = [
    { id: 'borrow', label: 'Borrow', Icon: Search, to: 'home' },
    { id: 'lend', label: 'Lend', Icon: HandHeart, to: 'inbox' },
  ]
  return (
    <nav aria-label="Sections" className={cn('z-40 border-t border-border/80', framed ? 'bg-card/95' : 'bg-card/90 backdrop-blur-xl', framed ? 'absolute inset-x-0 bottom-0 pb-[26px]' : 'fixed inset-x-0 bottom-0 pb-[max(10px,env(safe-area-inset-bottom))]')}>
      <div className="mx-auto grid max-w-md grid-cols-2">
        {items.map(({ id, label, Icon, to }) => {
          const on = tab === id
          return (
            <button key={id} onClick={() => go(to)} aria-current={on ? 'page' : undefined}
              className={cn('flex flex-col items-center gap-1 pb-1 pt-2.5 text-[11px] font-semibold transition-colors', on ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}>
              <span className={cn('flex h-8 w-14 items-center justify-center rounded-full transition-colors', on && 'bg-aqua-soft')}>
                <Icon className="size-[22px]" strokeWidth={on ? 2.4 : 2} />
              </span>
              {label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

function PersonaSelect({ persona, switchTo, className, triggerClassName }) {
  const groups = [
    ['Borrowers', PERSONAS.filter((p) => p.role === 'borrow')],
    ['Owners', PERSONAS.filter((p) => p.role !== 'borrow')],
  ]
  return (
    <Select value={persona.name} onValueChange={(v) => switchTo(v)}>
      <SelectTrigger aria-label="Viewing as" className={triggerClassName}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className={className}>
        {groups.map(([label, list]) => (
          <SelectGroup key={label}>
            <SelectLabel>{label}</SelectLabel>
            {list.map((p) => (
              <SelectItem key={p.id} value={p.name}>
                <PersonAvatar name={p.name} size={32} />
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="font-semibold">{p.name}</span>
                  <span className="truncate text-xs text-muted-foreground">{BUILDINGS[p.building]} · {p.blurb}</span>
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}

function MobileBar({ persona, switchTo, mode, onAbout }) {
  return (
    <div className="sticky top-0 z-40 border-b border-border/80 bg-card/90 px-4 pb-2.5 pt-[max(10px,env(safe-area-inset-top))] backdrop-blur-xl">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <PersonaSelect persona={persona} switchTo={switchTo} triggerClassName="h-12 rounded-xl" />
        </div>
        <Button variant="secondary" size="icon" aria-label="About this demo" onClick={onAbout}><Info className="size-5" /></Button>
      </div>
      {(mode === 'fallback' || mode === 'offline') && (
        <p className="mt-2 text-xs text-muted-foreground" role="status">Offline demo: same rules, data stays in this browser.</p>
      )}
    </div>
  )
}

function Sheet({ children, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.querySelector('button')?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="About this demo">
      <div className="absolute inset-0 bg-[#0d1f20]/40 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={ref} className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[28px] bg-card px-5 pb-8 pt-3 shadow-float animate-rise">
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-border" />
        <div className="flex justify-end">
          <Button variant="secondary" size="icon-sm" aria-label="Close" onClick={onClose}><X className="size-4" /></Button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Logo() {
  return (
    <span className="relative flex size-11 items-center justify-center rounded-[14px] bg-primary shadow-[inset_0_1px_0_rgb(255_255_255/.2)]" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 24 24"><path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.1 7.1a1 1 0 0 1-1.4 0L3.5 12.2Z" fill="#32c2b9" /><circle cx="8.3" cy="8.3" r="1.8" fill="#00686c" /></svg>
      <span className="absolute -right-1 -top-1 size-3.5 rounded-full bg-sun ring-[3px] ring-card" />
    </span>
  )
}

function AboutPanel({ persona, switchTo, mode, compact }) {
  const [resetState, setResetState] = useState('idle')
  const [confirming, setConfirming] = useState(false)

  const reset = async () => {
    setResetState('saving')
    try {
      await rpc('demo_reset')
      setResetState('done')
      setConfirming(false)
      switchTo('Maya')
    } catch {
      setResetState('error')
    }
  }

  const steps = [
    { text: <><b className="font-semibold text-foreground">As Maya,</b> ask for a projector for tomorrow night. The owner count updates as you change the dates and budget.</>, action: ['Start as Maya', () => switchTo('Maya', 'new', { kind: 'projector' })] },
    { text: <>Send it. The 3 closest owners who are free get asked at once.</> },
    { text: <><b className="font-semibold text-foreground">Switch to Sam</b> and say yes with a few pickup times.</>, action: ['Switch to Sam', () => switchTo('Sam', 'inbox')] },
    { text: <><b className="font-semibold text-foreground">Back as Maya,</b> the offer shows up without a refresh. Accept it.</>, action: ['Back to Maya', () => switchTo('Maya', 'home')] },
  ]
  const offline = mode === 'fallback' || mode === 'offline'

  return (
    <div className={cn(!compact && 'rounded-[28px] border border-white/70 bg-card/85 p-7 shadow-float backdrop-blur-xl')}>
      <div className="flex items-center gap-3">
        <Logo />
        <div className="min-w-0">
          <p className="text-lg font-bold tracking-[-0.02em]">Yours for Now</p>
          <p className="text-xs font-medium text-muted-foreground">COMS W4170 · Team 15 · Checkpoint 5</p>
        </div>
      </div>

      <p className="mt-5 text-[22px] font-bold leading-[1.2] tracking-[-0.025em] text-balance">
        Need it once? <span className="text-primary">Borrow it from a neighbor tonight.</span>
      </p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Ask once. The 3 closest neighbors who have it and are free get asked, and the first yes is yours.</p>

      {!compact && (
        <div className="mt-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Viewing as</p>
          <PersonaSelect persona={persona} switchTo={switchTo} />
        </div>
      )}

      <Separator className="my-6" />

      <h2 className="text-sm font-semibold">Try the main path</h2>
      <ol className="mt-3 flex flex-col gap-3.5">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-aqua-soft text-xs font-bold text-primary">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-relaxed text-muted-foreground">{s.text}</p>
              {s.action && (
                <Button variant="secondary" size="sm" className="mt-2 h-8 gap-1.5 px-3 text-xs" onClick={s.action[1]}>
                  {s.action[0]} <ArrowRight className="size-3.5" />
                </Button>
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 rounded-xl bg-secondary px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">If all 3 owners say no, the app asks the next closest owner on its own. Asks expire after 1 hour.</p>

      <Separator className="my-6" />

      <h2 className="text-sm font-semibold">What's real here</h2>
      <ul className="mt-3 flex flex-col gap-3 text-[13px] leading-relaxed text-muted-foreground">
        <li className="flex gap-3"><Database className="mt-0.5 size-4 shrink-0 text-primary" /><span>A Supabase (Postgres) database runs the matching rules from our Checkpoint 3 test.{offline ? ' It isn’t reachable right now, so an offline copy of the same rules runs in your browser.' : ' Connected now.'}</span></li>
        <li className="flex gap-3"><Zap className="mt-0.5 size-4 shrink-0 text-primary" /><span>Live updates between borrower and owner.</span></li>
        <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" /><span>No sign-in here: you pick who you are. The real app uses Google sign-in for @columbia.edu and @barnard.edu.</span></li>
      </ul>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary/70 p-3">
        <Badge variant={offline ? 'urgent' : 'success'}>
          <span className={cn('size-1.5 rounded-full', offline ? 'bg-tangerine' : 'bg-aqua')} />
          {offline ? 'Offline demo' : mode === 'checking' ? 'Connecting…' : 'Live database'}
        </Badge>
        {!confirming ? (
          <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-3 text-xs text-muted-foreground" onClick={() => setConfirming(true)}>
            <RotateCcw className="size-3.5" /> Reset demo data
          </Button>
        ) : (
          <div className="flex w-full flex-col gap-2">
            <p className="text-xs text-foreground">Close every open request and un-pause all items?</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setConfirming(false)}>Keep it</Button>
              <Button size="sm" className="h-8 text-xs" onClick={reset} loading={resetState === 'saving'} loadingText="Resetting…">Reset</Button>
            </div>
          </div>
        )}
        {resetState === 'done' && <p className="w-full text-xs text-primary" role="status">Demo data reset.</p>}
        {resetState === 'error' && <p className="w-full text-xs text-destructive" role="alert">Couldn't reset. Try again.</p>}
      </div>

      <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <Users className="size-3.5" /> Viewing as <b className="font-semibold text-foreground">{persona.name}</b>, {BUILDINGS[persona.building]}
      </p>
    </div>
  )
}
