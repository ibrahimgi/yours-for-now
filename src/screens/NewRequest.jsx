import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase, rpc } from '../lib/supabase'
import { aMinute, capitalize, day, fromLocalInput, isLateNight, money, time, toLocalInput, withArticle } from '../lib/format'
import { Screen, Button, Banner, ItemArt } from '../components/ui'

const BUDGETS = [
  { label: 'Free only', value: 0 },
  { label: 'Up to $5', value: 500 },
  { label: 'Up to $10', value: 1000 },
  { label: 'Up to $15', value: 1500 },
  { label: 'Up to $25', value: 2500 },
  { label: 'Any price', value: 'any' },
]

function defaultTimes() {
  const s = new Date()
  s.setDate(s.getDate() + 1)
  s.setHours(19, 0, 0, 0)
  const e = new Date(s)
  e.setDate(e.getDate() + 1)
  e.setHours(12, 0, 0, 0)
  return [toLocalInput(s), toLocalInput(e)]
}

// "Projectors" -> "projector" when we know that kind.
function normalize(kind, known) {
  const k = kind.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!k || known.has(k)) return k
  if (k.endsWith('es') && known.has(k.slice(0, -2))) return k.slice(0, -2)
  if (k.endsWith('s') && known.has(k.slice(0, -1))) return k.slice(0, -1)
  if (known.has(`${k}s`)) return `${k}s`
  return k
}

// Screen 5: New request. What, when, how much, and before you send, how many
// owners nearby can actually help.
export default function NewRequest({ me, initialKind, go }) {
  const [kind, setKind] = useState(initialKind || '')
  const [[from, until], setTimes] = useState(defaultTimes)
  const [budget, setBudget] = useState(1500)
  const [note, setNote] = useState('')
  const [known, setKnown] = useState(new Set())
  const [check, setCheck] = useState({ state: 'idle' })
  const [send, setSend] = useState({ state: 'idle' })
  const [touched, setTouched] = useState(false)
  const [retryTick, setRetryTick] = useState(0)
  const seq = useRef(0)

  useEffect(() => {
    supabase.from('items').select('kind').then(({ data }) => {
      if (data) setKnown(new Set(data.map((d) => d.kind.toLowerCase())))
    })
  }, [])

  const k = normalize(kind, known)
  const start = fromLocalInput(from)
  const end = fromLocalInput(until)
  const budgetCents = budget === 'any' ? null : budget

  // Problems we can spot without asking the server.
  const problem = useMemo(() => {
    if (!start || !end) return { field: 'dates', text: 'Pick a start and an end time.' }
    if (start < new Date(Date.now() - 5 * 60000)) return { field: 'from', text: 'Pick a start time that hasn’t passed.' }
    if (end <= start) return { field: 'until', text: 'Pick an end time after the start.' }
    if (end - start > 7 * 24 * 36e5) return { field: 'until', text: 'Loans can be up to 7 days.' }
    if (note.length > 140) return { field: 'note', text: 'Notes can be up to 140 characters.' }
    return null
  }, [start, end, note])

  // Live owner count, 350 ms after the last change.
  useEffect(() => {
    if (!k || (problem && problem.field !== 'note')) {
      setCheck({ state: 'idle' })
      return
    }
    const mine = ++seq.current
    setCheck((c) => ({ ...c, state: 'loading' }))
    const t = setTimeout(async () => {
      try {
        const res = await rpc('count_matches', {
          p_borrower: me.id,
          p_kind: k,
          p_starts: start.toISOString(),
          p_ends: end.toISOString(),
          p_budget: budgetCents,
        })
        if (mine === seq.current) setCheck({ state: 'ok', ...res })
      } catch (e) {
        if (mine === seq.current) setCheck({ state: 'error', error: e.message })
      }
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, from, until, budgetCents, me.id, problem?.field, retryTick])

  const outOfScope = check.state === 'ok' && check.reason === 'out_of_scope'
  const owners = check.state === 'ok' ? check.owners : 0
  const asking = Math.min(owners, 3)
  const canSend = k && !problem && check.state === 'ok' && owners > 0 && send.state !== 'saving'

  const submit = async (e) => {
    e.preventDefault()
    setTouched(true)
    if (!canSend) return
    setSend({ state: 'saving' })
    try {
      const id = await rpc('send_request', {
        p_borrower: me.id,
        p_kind: k,
        p_starts: start.toISOString(),
        p_ends: end.toISOString(),
        p_budget: budgetCents,
        p_note: note.trim() || null,
      })
      go('waiting', id)
    } catch (err) {
      setSend({ state: 'error', error: err.message })
    }
  }

  const fieldError = (f) => (touched || f !== 'kind') && problem && (problem.field === f || (problem.field === 'dates' && (f === 'from' || f === 'until')))

  const bIndex = BUDGETS.findIndex((b) => b.value === budget)
  const bigBudget = budget === 'any' ? 'Any' : budget === 0 ? 'Free' : money(budget)
  const hours = start && end && end > start ? Math.round((end - start) / 36e5) : null

  return (
    <Screen title={<>Ask the <em>neighborhood.</em></>} onBack={() => go('home')}>
      <form onSubmit={submit} noValidate className="form">
        <div className="composer-head">
          <ItemArt kind={k || 'box'} size={64} />
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="kind">What do you need?</label>
            <input
              id="kind"
              list="kinds"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              placeholder="A projector"
              autoComplete="off"
              aria-invalid={touched && !k ? true : undefined}
              aria-describedby={touched && !k ? 'kind-err' : undefined}
            />
          </div>
        </div>
        <datalist id="kinds">
          {[...known].sort().map((x) => (
            <option key={x} value={capitalize(x)} />
          ))}
        </datalist>
        {touched && !k && <p id="kind-err" className="field-err">Say what you need.</p>}

        <div className="timeblock" aria-hidden="true">
          <div className="end">
            <span className="mono muted">Pick up</span>
            <span className="big">{start ? time(start).replace(' ', '\u00a0').toUpperCase() : '—'}</span>
            <span className="sub">{start ? day(start) : 'Pick a time'}</span>
          </div>
          {hours != null && <span className="dur">{hours} HRS</span>}
          <div className="end">
            <span className="mono muted">Return</span>
            <span className="big">{end ? time(end).replace(' ', '\u00a0').toUpperCase() : '—'}</span>
            <span className="sub">{end ? day(end) : 'Pick a time'}</span>
          </div>
        </div>

        <div className="field-pair">
          <div className="field">
            <label htmlFor="from">Pick up</label>
            <input id="from" type="datetime-local" value={from} onChange={(e) => setTimes([e.target.value, until])}
              aria-invalid={fieldError('from') ? true : undefined} aria-describedby={fieldError('from') ? 'date-err' : undefined} />
          </div>
          <div className="field">
            <label htmlFor="until">Return</label>
            <input id="until" type="datetime-local" value={until} onChange={(e) => setTimes([from, e.target.value])}
              aria-invalid={fieldError('until') ? true : undefined} aria-describedby={fieldError('until') ? 'date-err' : undefined} />
          </div>
        </div>
        {problem && ['from', 'until', 'dates'].includes(problem.field) && (
          <p id="date-err" className="field-err" role="alert">{problem.text}</p>
        )}

        <hr className="perf" />

        <div className="budget" role="group" aria-labelledby="budget-l">
          <span id="budget-l" className="label">Your budget for the whole time</span>
          <div className="stepper">
            <button type="button" aria-label="Lower budget" disabled={bIndex <= 0} onClick={() => setBudget(BUDGETS[Math.max(0, bIndex - 1)].value)}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
            </button>
            <output aria-live="polite" aria-label={`Budget ${BUDGETS[bIndex]?.label}`}>{bigBudget}</output>
            <button type="button" aria-label="Raise budget" disabled={bIndex >= BUDGETS.length - 1} onClick={() => setBudget(BUDGETS[Math.min(BUDGETS.length - 1, bIndex + 1)].value)}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
            </button>
          </div>
          <OwnerCount check={check} kind={k} budgetCents={budgetCents} onRetry={() => setRetryTick((t) => t + 1)} />
        </div>

        {isLateNight() && (
          <Banner tone="night" title="It's late.">Owners in quiet hours answer in the morning. Asking a day ahead works best.</Banner>
        )}

        <div className="field">
          <label htmlFor="note">Note for owners <span className="optional">(optional)</span></label>
          <textarea id="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="Needs HDMI. For a club movie night."
            aria-describedby="note-count" aria-invalid={note.length > 140 ? true : undefined} />
          <p id="note-count" className={`counter ${note.length > 140 ? 'err' : ''}`}>{note.length} / 140 · owners see this and your building, never your name</p>
        </div>

        {send.state === 'error' && <Banner title="Your ask wasn't sent.">{send.error} Nothing was lost.</Banner>}

        <div className="sticky-cta">
          {outOfScope ? (
            <Banner tone="info" title="We don't lend this kind of item.">
              Clothing, makeup, food and anything over $300 stay off Yours for Now, so no owner is asked.
            </Banner>
          ) : (
            <Button type="submit" variant="signal" loading={send.state === 'saving'} loadingText="Sending…" disabled={!canSend} className="btn-block">
              {owners > 0 ? `Ask the ${asking === 1 ? 'closest owner' : `${asking} closest`}` : 'No one to ask yet'}
            </Button>
          )}
          {!outOfScope && (
            <p className="muted small center">First yes wins. Nothing is charged until you accept an offer.</p>
          )}
        </div>
      </form>
    </Screen>
  )
}

function OwnerCount({ check, kind, budgetCents, onRetry }) {
  if (!kind) return <div className="count count-idle" aria-live="polite">Type what you need to see who nearby can lend it.</div>
  if (check.state === 'idle') return <div className="count count-idle" aria-live="polite">Fix the dates to see who's free.</div>
  if (check.state === 'loading')
    return (
      <div className="count" aria-live="polite" aria-busy="true">
        <span className="dots" aria-hidden="true"><i /><i /><i /></span> Checking who's free…
      </div>
    )
  if (check.state === 'error')
    return <Banner title="Couldn't check who's free." onRetry={onRetry}>{check.error}</Banner>
  if (check.reason === 'out_of_scope') return null
  if (check.owners === 0)
    return (
      <div className="count count-none" aria-live="polite">
        <strong>No one nearby has {withArticle(kind)} free then.</strong>
        <span>Try other dates{budgetCents !== null ? ' or a higher budget' : ''}.</span>
      </div>
    )
  return (
    <div className="count count-ok" aria-live="polite">
      <span className="faces" aria-hidden="true">
        {Array.from({ length: Math.min(check.owners, 4) }).map((_, i) => <i key={i}>{i === 3 && check.owners > 4 ? `+${check.owners - 3}` : ''}</i>)}
      </span>
      <strong>
        {check.owners} owner{check.owners === 1 ? '' : 's'} fit{check.owners === 1 ? 's' : ''} this
      </strong>
      <span>Within {aMinute(check.max_walk)} walk, free then{budgetCents === null ? '' : budgetCents === 0 ? ', free only' : `, all within ${money(budgetCents)}`}.</span>
    </div>
  )
}
