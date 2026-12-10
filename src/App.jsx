import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, Database, HandHeart, Info, Link2, RotateCcw, Search, ShieldCheck, User, Users, X, Zap } from 'lucide-react'
import { PERSONAS, BUILDINGS, byName, canBorrow, canLend, startScreen } from './lib/personas'
import { rpc, supabase, SPACE, shareLink, startOver, clearSaved } from './lib/supabase'
import { cn } from './lib/utils'
import { Button } from './components/ui/button'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from './components/ui/select'
import { PersonAvatar } from './components/kit'
import { IPhone } from './components/IPhone'
import Home from './screens/Home'
import NewRequest from './screens/NewRequest'
import Waiting from './screens/Waiting'
import Inbox from './screens/Inbox'
import OwnerRequest from './screens/OwnerRequest'
import Notifications from './screens/Notifications'
import Profile from './screens/Profile'
import AddItem from './screens/AddItem'
import Pickup from './screens/Pickup'

// Tiny hash router: #/julia/home, #/julia/new?kind=projector, #/julia/waiting/<id>,
// #/sam/inbox, #/sam/ask/<id>. Keeping state in the URL means a refresh, or a
// link sent to a teammate, opens the same screen as the same person.
function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '')
  const [path, query = ''] = raw.split('?')
  const [who, screen, param] = path.split('/')
  const persona = byName(who) || PERSONAS[0]
  const params = Object.fromEntries(new URLSearchParams(query))
  const fallback = startScreen(persona)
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
  const [moved, setMoved] = useState({}) // person id -> building, when someone changed it in You
  const loadBuildings = useCallback(() => {
    // Building changes are kept per test space live; the offline backend changes the person directly.
    const q = supabase.offline
      ? supabase.from('people').select('id, building_id')
      : supabase.from('space_buildings').select('person_id, building_id').eq('space', SPACE)
    q.then(({ data }) => {
      if (!data) return
      const m = {}
      for (const r of data) { const id = r.person_id || r.id; const p = PERSONAS.find((x) => x.id === id); if (p && p.building !== r.building_id) m[id] = r.building_id }
      setMoved(m)
    })
  }, [])
  useEffect(() => { if (mode !== 'checking') loadBuildings() }, [mode, loadBuildings])
  // Keep the demo current whatever day it's opened (busy windows, stale asks). Safe to call on every load.
  useEffect(() => { if (mode === 'live') rpc('demo_refresh').catch(() => {}) }, [mode])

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
    go(screen || startScreen(p), null, params || null, p.name)
    setAboutOpen(false)
  }

  const { screen, param, params } = route
  const persona = moved[route.persona.id] ? { ...route.persona, building: moved[route.persona.id] } : route.persona
  const routeKey = `${persona.id}/${screen}/${param || ''}`
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
    if (!framed) window.scrollTo({ top: 0 })
  }, [routeKey, framed])

  const showTabs = true
  const tab = screen === 'you' ? 'you' : ['inbox', 'ask', 'add'].includes(screen) ? 'lend' : 'borrow'

  let body
  if (mode === 'checking') body = <Splash />
  else if (screen === 'new' && canBorrow(persona)) body = <NewRequest key={`${persona.id}-${params.kind || ''}-${params.when || ''}`} me={persona} initialKind={params.kind} initialWhen={params.when} go={go} />
  else if (screen === 'waiting' && param) body = <Waiting key={param} me={persona} requestId={param} go={go} switchTo={switchTo} />
  else if (screen === 'ask' && param) body = <OwnerRequest key={param} me={persona} askId={param} go={go} switchTo={switchTo} />
  else if (screen === 'add') body = <AddItem key={persona.id} me={persona} go={go} />
  else if (screen === 'pickup' && param) body = <Pickup key={param} me={persona} requestId={param} go={go} />
  else if (screen === 'notifications') body = <Notifications key={persona.id} me={persona} go={go} />
  else if (screen === 'you') body = <Profile key={persona.id} me={persona} go={go} onBuildingChange={(id, b) => setMoved((m) => ({ ...m, [id]: b }))} />
  else if (screen === 'inbox' && canLend(persona)) body = <Inbox key={persona.id} me={persona} go={go} />
  else body = <Home key={persona.id} me={persona} go={go} />

  const app = (
    <>
      <main id="main" ref={scroller} className={cn('relative bg-background', framed ? 'no-scrollbar absolute inset-0 overflow-y-auto pt-[54px]' : 'min-h-dvh pt-2')} style={{ paddingBottom: showTabs ? (framed ? 98 : 104) : framed ? 44 : 32, '--tabbar': framed ? '0px' : showTabs ? '68px' : '0px' }}>
        <div key={routeKey} className="animate-rise">{body}</div>
      </main>
      {showTabs && <TabBar tab={tab} go={go} framed={framed} persona={persona} />}
    </>
  )

  if (!framed) {
    return (
      <div className="min-h-dvh bg-background">
        <MobileBar persona={persona} switchTo={switchTo} mode={mode} onAbout={() => setAboutOpen(true)} />
        {app}
        {aboutOpen && (
          <Sheet onClose={() => setAboutOpen(false)}>
            <AboutPanel persona={persona} switchTo={switchTo} mode={mode} compact onReset={() => setMoved({})} />
          </Sheet>
        )}
      </div>
    )
  }

  return (
    <div className="stage min-h-dvh w-full">
      <div className="mx-auto flex min-h-dvh max-w-[1180px] flex-col-reverse items-center justify-center gap-10 px-6 py-10 lg:h-dvh lg:min-h-0 lg:flex-row lg:items-center lg:gap-16 lg:py-6">
        <aside aria-label="About this demo" className="no-scrollbar w-full max-w-[440px] lg:max-h-[calc(100dvh-48px)] lg:overflow-y-auto lg:rounded-[28px]">
          <AboutPanel persona={persona} switchTo={switchTo} mode={mode} onReset={() => setMoved({})} />
        </aside>
        <IPhone>{app}</IPhone>
      </div>
    </div>
  )
}

function Splash() {
  return (
    <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-sm text-muted-foreground" role="status">
            Connecting to the database…
    </div>
  )
}

function TabBar({ tab, go, framed, persona }) {
  const items = [
    canBorrow(persona) && { id: 'borrow', label: 'Borrow', Icon: Search, to: 'home' },
    canLend(persona) && { id: 'lend', label: 'Lend', Icon: HandHeart, to: 'inbox' },
    { id: 'you', label: 'You', Icon: User, to: 'you' },
  ].filter(Boolean)
  return (
    <nav aria-label="Sections" className={cn('z-40 border-t border-border/80 bg-card', framed ? 'absolute inset-x-0 bottom-0 pb-[26px]' : 'fixed inset-x-0 bottom-0 pb-[max(10px,env(safe-area-inset-bottom))]')}>
      <div className="mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(({ id, label, Icon, to }) => {
          const on = tab === id
          return (
            <button key={id} onClick={() => go(to)} aria-current={on ? 'page' : undefined}
              className={cn('flex flex-col items-center gap-1 pb-1 pt-3 text-[11px] font-semibold transition-colors', on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}>
              <Icon className="size-[22px]" strokeWidth={on ? 2.4 : 1.9} />
              {label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

// The main cast for the demo paths. Everyone else in the seed data is an owner the matching can ask.
const CAST = ['Julia', 'Jordan', 'Sam', 'Dana', 'Omar', 'Jun']

function PersonaSelect({ persona, switchTo, className, triggerClassName }) {
  const cast = PERSONAS.filter((p) => CAST.includes(p.name) || p.id === persona.id)
  const groups = [
    ['Borrowers', cast.filter((p) => p.role === 'borrow')],
    ['Owners', cast.filter((p) => p.role !== 'borrow')],
  ]
  return (
    <Select value={persona.name} onValueChange={(v) => switchTo(v)}>
      <SelectTrigger aria-label={`Viewing as ${persona.name}`} className={cn('h-14 rounded-2xl', triggerClassName)}>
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
                  <span className="truncate text-xs text-muted-foreground">{p.id === persona.id ? BUILDINGS[persona.building] : BUILDINGS[p.building]}, {p.blurb.charAt(0).toLowerCase() + p.blurb.slice(1)}</span>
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
    <div className="sticky top-0 z-40 border-b border-border/80 bg-card px-4 pb-2.5 pt-[max(10px,env(safe-area-inset-top))]">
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
      <div className="absolute inset-0 bg-[#1e1d1b]/40" onClick={onClose} />
      <div ref={ref} className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[28px] bg-card px-5 pb-8 pt-3 animate-rise">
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
  return <img src="/brand/app-icon.svg" alt="" aria-hidden="true" className="size-11 rounded-[14px] shadow-[0_6px_16px_-8px_rgb(30_29_27/.6)]" />
}

function AboutPanel({ persona, switchTo, mode, compact, onReset }) {
  const [resetState, setResetState] = useState('idle')
  const [confirming, setConfirming] = useState(false)
  const [more, setMore] = useState(false)
  const offline = mode === 'fallback' || mode === 'offline'

  // Live: start over means a fresh private space. Offline: the browser copy is reset in place.
  const reset = async () => {
    if (!offline) { startOver(); return }
    setResetState('saving')
    try {
      await rpc('demo_reset')
      clearSaved()
      setResetState('done')
      setConfirming(false)
      onReset?.()
      switchTo('Julia', 'home')
    } catch {
      setResetState('error')
    }
  }
  const [copied, setCopied] = useState('idle')
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink())
      setCopied('done')
    } catch {
      setCopied('manual')
    }
  }

  const steps = [
    { text: <><b className="font-semibold text-foreground">As Julia,</b> ask for a projector. Change the time or budget and watch who fits.</>, action: ['Start as Julia', () => switchTo('Julia', 'new', { kind: 'projector' })] },
    { text: <>Send it. The 3 closest owners who are free are asked at once. If they all say no, the next closest are asked.</> },
    { text: <><b className="font-semibold text-foreground">As Sam,</b> say yes and offer a few pickup times.</>, action: ['Switch to Sam', () => switchTo('Sam', 'inbox')] },
    { text: <><b className="font-semibold text-foreground">Back as Julia,</b> the offer is already there. Accept it.</>, action: ['Back to Julia', () => switchTo('Julia', 'home')] },
  ]
  return (
    <div className={cn('flex flex-col', !compact && 'rounded-[28px] bg-card p-7')}>
      <div className="flex items-center gap-3">
        <Logo />
        <div className="min-w-0">
          <p className="text-lg font-bold tracking-[-0.02em]">Yours for Now</p>
          <p className="text-xs font-medium text-muted-foreground">COMS W4170, Team 15, Checkpoint 5</p>
        </div>
      </div>

      <p className="mt-5 text-[22px] font-bold leading-[1.2] tracking-[-0.025em] text-balance">Need it once? Borrow it from a neighbor tonight.</p>

      {!compact && (
        <div className="mt-5">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">Viewing as</p>
          <PersonaSelect persona={persona} switchTo={switchTo} />
        </div>
      )}

      <h2 className="mt-6 text-sm font-semibold">Try the main path</h2>
      <ol className="mt-3 flex flex-col gap-3">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="num w-4 shrink-0 pt-px text-sm font-bold text-tangerine-ink">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-relaxed text-muted-foreground">{s.text}</p>
              {s.action && (
                <button className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-foreground underline-offset-4 hover:underline" onClick={s.action[1]}>
                  {s.action[0]} <ArrowRight className="size-3.5" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
      <button onClick={() => switchTo('Jordan', 'new', { kind: 'PS5', when: 'weekend' })} className="mt-4 flex items-center gap-3 rounded-2xl bg-secondary p-3 text-left transition-colors hover:bg-secondary/70">
        <img src="/items/ps5.webp" alt="" aria-hidden="true" className="size-12 object-contain" />
        <span className="min-w-0 flex-1 text-[13px] leading-snug"><b className="block text-sm font-semibold">Or borrow a PS5 for GTA 6 weekend</b><span className="text-muted-foreground">As Jordan. Four neighbors have one.</span></span>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
      </button>

      <button onClick={() => setMore((v) => !v)} aria-expanded={more} className="mt-5 flex items-center justify-between border-t border-border pt-4 text-left text-sm font-semibold">
        What's real in this demo
        <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', more && 'rotate-180')} />
      </button>
      {more && (
        <div className="mt-3">
          <ul className="flex flex-col gap-3 text-[13px] leading-relaxed text-muted-foreground">
            <li className="flex gap-3"><Database className="mt-0.5 size-4 shrink-0 text-foreground" /><span>A Supabase (Postgres) database runs the matching rules from our Checkpoint 3 test.{offline ? ' It isn’t reachable right now, so an offline copy of the same rules runs in your browser.' : ''}</span></li>
            <li className="flex gap-3"><Zap className="mt-0.5 size-4 shrink-0 text-foreground" /><span>Borrower and owner screens update live, with no refresh.</span></li>
            <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-foreground" /><span>No sign-in here: you pick who you are. The real app uses Google sign-in for @columbia.edu and @barnard.edu.</span></li>
            <li className="flex gap-3"><Users className="mt-0.5 size-4 shrink-0 text-foreground" /><span>{offline ? 'Your test stays in this browser.' : 'Your test is private. Nothing you do here shows up for anyone else testing at the same time, and every new visitor starts with a clean copy.'}</span></li>
          </ul>
          {!offline && (
            <div className="mt-4 rounded-2xl bg-secondary p-3">
              <p className="text-xs font-semibold text-foreground">Test on two phones</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Open this link on the second phone to join the same test, say as Sam while you're Julia here.</p>
              <Button size="sm" variant="outline" className="mt-2 h-8 gap-1.5 px-3 text-xs" onClick={copyLink}>
                <Link2 className="size-3.5" /> {copied === 'done' ? 'Link copied' : 'Copy link'}
              </Button>
              {copied === 'manual' && <p className="mt-2 break-all text-xs text-foreground" role="status">{shareLink()}</p>}
              {copied === 'done' && <span className="sr-only" role="status">Link copied</span>}
            </div>
          )}
          <div className="mt-4">
            {!confirming ? (
              <Button variant="secondary" size="sm" className="h-8 gap-1.5 px-3 text-xs" onClick={() => setConfirming(true)}>
                <RotateCcw className="size-3.5" /> Start over
              </Button>
            ) : (
              <div className="flex flex-col gap-2 rounded-2xl bg-secondary p-3">
                <p className="text-xs text-foreground">{offline ? 'Clear every request in this browser and start again?' : 'Start again with a clean copy of the demo? Your requests here go away. Nobody else is affected.'}</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setConfirming(false)}>Keep it</Button>
                  <Button size="sm" className="h-8 text-xs" onClick={reset} loading={resetState === 'saving'} loadingText="Starting over…">Start over</Button>
                </div>
              </div>
            )}
            {resetState === 'done' && <p className="mt-2 text-xs text-foreground" role="status">Started over.</p>}
            {resetState === 'error' && <p className="mt-2 text-xs text-destructive" role="alert">Couldn't start over. Try again.</p>}
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center gap-2.5 border-t border-border pt-4 text-xs text-muted-foreground">
        <PersonAvatar name={persona.name} size={24} />
        <span className="min-w-0 flex-1">Viewing as <b className="font-semibold text-foreground">{persona.name}</b>, {BUILDINGS[persona.building]}</span>
        <span className={cn('shrink-0 font-medium', offline && 'text-tangerine-ink')}>{offline ? 'Offline demo' : mode === 'checking' ? 'Connecting…' : ''}</span>
      </div>
    </div>
  )
}
