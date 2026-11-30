import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase, rpc } from '../lib/supabase'
import { aMinute, capitalize, fromLocalInput, isLateNight, money, toLocalInput, withArticle } from '../lib/format'
import { Screen, Button, Banner } from '../components/ui'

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

  return (
    <Screen title="New request" onBack={() => go('home')}>
      <form onSubmit={submit} noValidate className="form">
        <div className="field">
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
          <datalist id="kinds">
            {[...known].sort().map((x) => (
              <option key={x} value={capitalize(x)} />
            ))}
          </datalist>
          {touched && !k && <p id="kind-err" className="field-err">Say what you need.</p>}
        </div>

        <div className="field-pair">
          <div className="field">
            <label htmlFor="from">From</label>
            <input id="from" type="datetime-local" value={from} onChange={(e) => setTimes([e.target.value, until])}
              aria-invalid={fieldError('from') ? true : undefined} aria-describedby={fieldError('from') ? 'date-err' : undefined} />
          </div>
          <div className="field">
            <label htmlFor="until">Until</label>
            <input id="until" type="datetime-local" value={until} onChange={(e) => setTimes([from, e.target.value])}
              aria-invalid={fieldError('until') ? true : undefined} aria-describedby={fieldError('until') ? 'date-err' : undefined} />
          </div>
        </div>
        {problem && ['from', 'until', 'dates'].includes(problem.field) && (
          <p id="date-err" className="field-err" role="alert">{problem.text}</p>
        )}

        <div className="field">
          <label htmlFor="budget">Budget for the whole time</label>
          <div className="select-wrap">
            <select id="budget" value={budget} onChange={(e) => setBudget(e.target.value === 'any' ? 'any' : Number(e.target.value))}>
              {BUDGETS.map((b) => (
                <option key={b.label} value={b.value}>{b.label}</option>
              ))}
            </select>
          </div>
        </div>

        <OwnerCount check={check} kind={k} budgetCents={budgetCents} onRetry={() => setRetryTick((t) => t + 1)} />

        {isLateNight() && (
          <Banner tone="night" title="It's late.">Owners usually answer in the morning. Asking 2 days ahead works best.</Banner>
        )}

        <div className="field">
          <label htmlFor="note">Note for owners <span className="optional">(optional)</span></label>
          <textarea id="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="Needs HDMI. For a club movie night."
            aria-describedby="note-count" aria-invalid={note.length > 140 ? true : undefined} />
          <p id="note-count" className={`counter ${note.length > 140 ? 'err' : ''}`}>{note.length} of 140</p>
        </div>

        {send.state === 'error' && <Banner title="Your request wasn't sent.">{send.error}</Banner>}

        <div className="sticky-cta">
          {outOfScope ? (
            <Banner tone="info" title="We don't lend this kind of item.">
              Clothing, makeup, food and anything over $300 stay off Yours for Now, so no owner is asked.
            </Banner>
          ) : (
            <Button type="submit" loading={send.state === 'saving'} loadingText="Sending…" disabled={!canSend} className="btn-block">
              {owners > 0 ? `Send to ${asking} owner${asking === 1 ? '' : 's'}` : 'Send request'}
            </Button>
          )}
          {!outOfScope && owners > 3 && (
            <p className="muted small center">If none of them says yes within an hour, we'll ask the next {Math.min(owners - 3, 3)}.</p>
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
        <span className="spinner spinner-dark" aria-hidden="true" /> Checking who's free…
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
      <strong>
        {check.owners} owner{check.owners === 1 ? '' : 's'} within {aMinute(check.max_walk)} walk {check.owners === 1 ? 'has' : 'have'} {withArticle(kind)} and {check.owners === 1 ? 'is' : 'are'} free then.
      </strong>
      <span>{budgetCents === null ? 'Any price.' : budgetCents === 0 ? 'Free only.' : `All within ${money(budgetCents)} total.`}</span>
    </div>
  )
}
