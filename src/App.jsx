import { useCallback, useEffect, useState } from 'react'
import { PERSONAS, BUILDINGS, byName, canBorrow, canLend } from './lib/personas'
import { rpc } from './lib/supabase'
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

export default function App({ mode = 'live' }) {
  const [route, setRoute] = useState(parseHash)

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

  const switchTo = (name, screen) => {
    const p = byName(name)
    go(screen || (canBorrow(p) ? 'home' : 'inbox'), null, null, p.name)
  }

  const { persona, screen, param, params } = route
  const showTabs = canBorrow(persona) && canLend(persona)
  const tab = screen === 'inbox' || screen === 'ask' ? 'lend' : 'borrow'

  let body
  if (screen === 'new' && canBorrow(persona)) body = <NewRequest key={`${persona.id}-${params.kind || ''}`} me={persona} initialKind={params.kind} go={go} />
  else if (screen === 'waiting' && param) body = <Waiting key={param} me={persona} requestId={param} go={go} switchTo={switchTo} />
  else if (screen === 'ask' && param) body = <OwnerRequest key={param} me={persona} askId={param} go={go} switchTo={switchTo} />
  else if (screen === 'inbox' && canLend(persona)) body = <Inbox key={persona.id} me={persona} go={go} />
  else if (canBorrow(persona)) body = <Home key={persona.id} me={persona} go={go} />
  else body = <Inbox key={persona.id} me={persona} go={go} />

  return (
    <div className="layout">
      <aside className="about" aria-label="About this demo">
        <AboutPanel persona={persona} switchTo={switchTo} mode={mode} />
      </aside>

      <div className="device">
        <DemoBar persona={persona} switchTo={switchTo} />
        {(mode === 'fallback' || mode === 'offline') && (
          <p className="modebar" role="status">
            {mode === 'fallback'
              ? "Can't reach the live database, so this is the offline demo. Changes stay in this browser."
              : 'Offline demo: same rules, data stays in this browser.'}
          </p>
        )}
        <main className="app" id="main">
          {mode === 'checking' ? (
            <div className="splash" role="status">
              <span className="spinner spinner-dark" aria-hidden="true" /> Connecting to the database…
            </div>
          ) : (
            body
          )}
        </main>
        {showTabs && (
          <nav className="tabs" aria-label="Sections">
            <button className={`tab ${tab === 'borrow' ? 'tab-on' : ''}`} aria-current={tab === 'borrow' ? 'page' : undefined} onClick={() => go('home')}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 11 12 4l8 7v9h-5v-6H9v6H4v-9Z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>
              Borrow
            </button>
            <button className={`tab ${tab === 'lend' ? 'tab-on' : ''}`} aria-current={tab === 'lend' ? 'page' : undefined} onClick={() => go('inbox')}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3.5 12.5V4h8.5l8.5 8.5-8.5 8.5z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /><circle cx="8" cy="8.2" r="1.4" fill="none" stroke="currentColor" strokeWidth="1.9" /></svg>
              Lend
            </button>
          </nav>
        )}
      </div>
    </div>
  )
}

function DemoBar({ persona, switchTo }) {
  return (
    <div className="demobar">
      <label htmlFor="persona" className="demobar-label">Viewing as</label>
      <div className="select-wrap">
        <select id="persona" value={persona.name} onChange={(e) => switchTo(e.target.value)}>
          <optgroup label="Borrowers">
            {PERSONAS.filter((p) => p.role === 'borrow').map((p) => (
              <option key={p.id} value={p.name}>{p.name}, {BUILDINGS[p.building]}</option>
            ))}
          </optgroup>
          <optgroup label="Owners">
            {PERSONAS.filter((p) => p.role !== 'borrow').map((p) => (
              <option key={p.id} value={p.name}>{p.name}, {BUILDINGS[p.building]} · {p.blurb}</option>
            ))}
          </optgroup>
        </select>
      </div>
    </div>
  )
}

function AboutPanel({ persona, switchTo, mode }) {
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

  return (
    <div className="about-inner">
      <p className="about-kicker">COMS W4170 · Team 15 · Checkpoint 5</p>
      <h2 className="about-title">Yours <em>for Now</em></h2>
      <p className="about-lede">Need it once? Don't buy it. Ask once: the 3 closest neighbors who have it and are free get asked, and the first yes is yours.</p>

      <h3>Try the main path</h3>
      <ol className="about-steps">
        <li><strong>As Maya</strong>, ask for a projector for tomorrow night. Watch the owner count change as you edit the dates and budget.</li>
        <li>Send it. The 3 closest owners are asked.</li>
        <li><strong>Switch to Sam</strong> (the bar above the phone) and say yes with a few pickup times.</li>
        <li><strong>Back as Maya</strong>, the offer appears without a refresh. Accept it.</li>
      </ol>
      <p className="about-note">If all 3 owners say no, the app asks the next closest owner on its own. Asks expire after 1 hour.</p>

      <h3>What's real here</h3>
      <ul className="about-list">
        <li>A Supabase (Postgres) database with the matching rules from our Checkpoint 3 test, run as database functions.{mode === 'live' ? ' Connected now.' : ' Not connected right now, so an offline copy of the same rules is running in your browser.'}</li>
        <li>Live updates between borrower and owner.</li>
        <li>No sign-in: you pick who you are. The real app uses Google sign-in for @columbia.edu and @barnard.edu.</li>
      </ul>

      <div className="about-reset">
        {!confirming ? (
          <button className="link-btn" onClick={() => setConfirming(true)}>Reset the demo data</button>
        ) : (
          <div className="confirm">
            <p>Close every open request and un-pause all items?</p>
            <div className="row">
              <button className="btn btn-secondary btn-sm" onClick={() => setConfirming(false)}>Keep it</button>
              <button className="btn btn-primary btn-sm" onClick={reset} disabled={resetState === 'saving'}>
                {resetState === 'saving' ? 'Resetting…' : 'Reset'}
              </button>
            </div>
          </div>
        )}
        {resetState === 'done' && <p className="small ok" role="status">Demo data reset.</p>}
        {resetState === 'error' && <p className="small err" role="alert">Couldn't reset. Try again.</p>}
      </div>
      <p className="about-foot">You're viewing as <strong>{persona.name}</strong>, {BUILDINGS[persona.building]}.</p>
    </div>
  )
}
