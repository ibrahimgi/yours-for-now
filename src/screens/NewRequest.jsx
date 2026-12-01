import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Minus, Plus, Lock } from 'lucide-react'
import { rpc } from '../lib/supabase'
import { capitalize, day, fromLocalInput, isLateNight, money, time, toLocalInput, withArticle } from '../lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { AvatarStack, Banner, ItemArt, Screen } from '@/components/kit'

const BUDGETS = [
  { label: 'Free only', short: 'Free', value: 0 },
  { label: 'Up to $10', short: '$10', value: 1000 },
  { label: 'Up to $20', short: '$20', value: 2000 },
  { label: 'Up to $30', short: '$30', value: 3000 },
  { label: 'Up to $50', short: '$50', value: 5000 },
  { label: 'Any price', short: 'Any', value: 'any' },
]

// Tonight at 7 when there's still time to ask (before 5 pm), otherwise tomorrow at 7. Back by noon the next day.
function defaultTimes() {
  const s = new Date()
  if (s.getHours() >= 17) s.setDate(s.getDate() + 1)
  s.setHours(19, 0, 0, 0)
  const e = new Date(s)
  e.setDate(e.getDate() + 1)
  e.setHours(12, 0, 0, 0)
  return [toLocalInput(s), toLocalInput(e)]
}

// "For the weekend": Friday 7 pm to Sunday 6 pm, two nights (a day is 24 hours, so 8 pm would count three). Starts today if it's Friday or Saturday before 5 pm.
function weekendTimes() {
  const s = new Date()
  const d = s.getDay(), h = s.getHours()
  const startsToday = (d === 5 || d === 6) && h < 17
  if (!startsToday) s.setDate(s.getDate() + ((5 - d + 7) % 7 || 7))
  s.setHours(19, 0, 0, 0)
  const e = new Date(s)
  e.setDate(e.getDate() + (7 - e.getDay()) % 7)
  e.setHours(18, 0, 0, 0)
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
export default function NewRequest({ me, initialKind, initialWhen, go }) {
  const weekend = initialWhen === 'weekend'
  const [kind, setKind] = useState(initialKind ? (initialKind.toLowerCase() === 'ps5' ? 'PS5' : capitalize(initialKind)) : '')
  const [[from, until], setTimes] = useState(weekend ? weekendTimes : defaultTimes)
  const [budget, setBudget] = useState(weekend ? 5000 : 2000) // two nights at $20 fits in $50
  const [note, setNote] = useState('')
  const [known, setKnown] = useState(new Set())
  const [counts, setCounts] = useState({})
  const [check, setCheck] = useState({ state: 'idle' })
  const [send, setSend] = useState({ state: 'idle' })
  const [touched, setTouched] = useState(false)
  const [retryTick, setRetryTick] = useState(0)
  const seq = useRef(0)

  useEffect(() => {
    rpc('item_kinds').then((rows) => {
      if (!rows) return
      setKnown(new Set(rows.map((d) => d.kind)))
      const c = {}
      for (const d of rows) c[d.kind] = d.listings
      setCounts(c)
    }).catch(() => {})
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

  const fieldError = (f) => problem && (problem.field === f || (problem.field === 'dates' && (f === 'from' || f === 'until')))

  const bIndex = BUDGETS.findIndex((b) => b.value === budget)
  const bigBudget = budget === 'any' ? 'Any' : budget === 0 ? 'Free' : money(budget)
  const hours = start && end && end > start ? Math.round((end - start) / 36e5) : null

  return (
    <Screen title="Ask the neighborhood" eyebrow="New request" onBack={() => go('home')} backLabel="Home">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Card className="flex items-center gap-3.5 p-3.5">
          <ItemArt kind={k || 'box'} size={64} />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Label htmlFor="kind" className="text-xs text-muted-foreground">What do you need?</Label>
            <Input
              id="kind"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              placeholder="A PS5, a projector"
              autoComplete="off"
              className="h-10 rounded-lg border-0 bg-secondary px-3 text-[17px] font-semibold shadow-none"
              aria-invalid={touched && !k ? true : undefined}
              aria-describedby={touched && !k ? 'kind-err' : undefined}
            />
          </div>
        </Card>
        <Suggestions typed={kind} current={k} counts={counts} onPick={(x) => { setKind(x === 'ps5' ? 'PS5' : capitalize(x)); setTouched(true) }} />
        {touched && !k && <p id="kind-err" className="-mt-2 px-1 text-[13px] font-medium text-destructive">Say what you need.</p>}

        <Card className="p-4">
          <div className="flex items-center gap-3" aria-hidden="true">
            <div className="flex-1">
              <p className="text-xs font-medium text-muted-foreground">Pick up</p>
              <p className="num mt-0.5 text-[26px] font-bold leading-none">{start ? time(start) : '—'}</p>
              <p className="mt-1 text-[13px] text-muted-foreground">{start ? day(start) : 'Pick a time'}</p>
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="rounded-full bg-aqua-soft px-2.5 py-1 text-xs font-semibold text-primary num">{hours != null ? `${hours} hrs` : '—'}</span>
              <ArrowRight className="size-4 text-muted-foreground/60" />
            </div>
            <div className="flex-1 text-right">
              <p className="text-xs font-medium text-muted-foreground">Return</p>
              <p className="num mt-0.5 text-[26px] font-bold leading-none">{end ? time(end) : '—'}</p>
              <p className="mt-1 text-[13px] text-muted-foreground">{end ? day(end) : 'Pick a time'}</p>
            </div>
          </div>
          <Separator className="my-4" />
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="from" className="text-xs text-muted-foreground">Pick up</Label>
              <Input id="from" type="datetime-local" value={from} onChange={(e) => setTimes([e.target.value, until])}
                className="h-11 rounded-lg px-2 text-xs"
                aria-invalid={fieldError('from') ? true : undefined} aria-describedby={fieldError('from') ? 'date-err' : undefined} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="until" className="text-xs text-muted-foreground">Return</Label>
              <Input id="until" type="datetime-local" value={until} onChange={(e) => setTimes([from, e.target.value])}
                className="h-11 rounded-lg px-2 text-xs"
                aria-invalid={fieldError('until') ? true : undefined} aria-describedby={fieldError('until') ? 'date-err' : undefined} />
            </div>
          </div>
          {problem && ['from', 'until', 'dates'].includes(problem.field) && (
            <p id="date-err" className="mt-2.5 text-[13px] font-medium text-destructive" role="alert">{problem.text}</p>
          )}
        </Card>

        <Card className="p-4" role="group" aria-labelledby="budget-l">
          <p id="budget-l" className="text-xs font-medium text-muted-foreground">Your budget for the whole time</p>
          <div className="mt-2 flex items-center justify-between">
            <Button type="button" variant="secondary" size="icon" aria-label="Lower budget" disabled={bIndex <= 0}
              onClick={() => setBudget(BUDGETS[Math.max(0, bIndex - 1)].value)}>
              <Minus className="size-5" strokeWidth={2.4} />
            </Button>
            <output aria-live="polite" aria-label={`Budget ${BUDGETS[bIndex]?.label}`} className="num text-[40px] font-bold leading-none tracking-[-0.04em]">
              {bigBudget}
            </output>
            <Button type="button" variant="secondary" size="icon" aria-label="Raise budget" disabled={bIndex >= BUDGETS.length - 1}
              onClick={() => setBudget(BUDGETS[Math.min(BUDGETS.length - 1, bIndex + 1)].value)}>
              <Plus className="size-5" strokeWidth={2.4} />
            </Button>
          </div>
          <div className="mt-3 grid grid-cols-6 gap-1 rounded-full bg-secondary p-1" aria-hidden="true">
            {BUDGETS.map((b) => (
              <button key={b.short} type="button" tabIndex={-1} onClick={() => setBudget(b.value)}
                className={cn('h-7 rounded-full text-xs font-semibold transition-colors', b.value === budget ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground')}>
                {b.short}
              </button>
            ))}
          </div>
          <OwnerCount check={check} kind={k} budgetCents={budgetCents} onRetry={() => setRetryTick((t) => t + 1)} />
        </Card>

        {isLateNight() && (
          <Banner tone="night" title="It's late.">Owners in quiet hours answer in the morning. Asking a day ahead works best.</Banner>
        )}

        <Card className="p-4">
          <Label htmlFor="note" className="text-xs text-muted-foreground">Note for owners <span className="font-normal">(optional)</span></Label>
          <Textarea id="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="Needs HDMI. For a club movie night."
            className="mt-1.5 border-0 bg-secondary shadow-none"
            aria-describedby="note-count" aria-invalid={note.length > 140 ? true : undefined} />
          <div id="note-count" className="mt-2.5 flex items-start justify-between gap-4 text-xs leading-relaxed text-muted-foreground">
            <p className="flex items-start gap-1.5"><Lock className="mt-[3px] size-3.5 shrink-0" />Owners see this note and your building. They never see your name.</p>
            <span className={cn('num shrink-0 pt-px', note.length > 140 && 'font-semibold text-destructive')}>{note.length}/140</span>
          </div>
        </Card>

        {send.state === 'error' && <Banner title="Your ask wasn't sent.">{send.error} Nothing was lost.</Banner>}

        <div className="mt-2 pb-2">
          {outOfScope ? (
            <Banner tone="info" title="We don't lend this kind of item.">
              Clothing, makeup, food and anything worth over $600 stay off Yours for Now, so no owner is asked.
            </Banner>
          ) : (
            <>
              <Button type="submit" variant="accent" size="lg" className="w-full" loading={send.state === 'saving'} loadingText="Sending…" disabled={!canSend}>
                {owners > 0 ? `Ask the ${asking === 1 ? 'closest owner' : `${asking} closest`}` : 'No one to ask yet'}
                {owners > 0 && <ArrowRight className="size-[18px]" strokeWidth={2.4} />}
              </Button>
              <p className="mt-2 text-center text-xs text-muted-foreground">First yes wins. Nothing is charged until you accept an offer.</p>
            </>
          )}
        </div>
      </form>
    </Screen>
  )
}

// Type anything, or tap a suggestion. Suggestions are the things neighbors list, most-listed first,
// and narrow as you type. Typing stays the main path, because people ask for things nobody has listed yet.
function Suggestions({ typed, current, counts, onPick }) {
  const q = typed.trim().toLowerCase()
  const all = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const list = (q ? all.filter(([x]) => x.includes(q) || q.includes(x)) : all).slice(0, 8)
  if (!list.length || (list.length === 1 && list[0][0] === current)) return null
  return (
    <div className="-mt-1">
      <p id="sugg-label" className="mb-2 px-1 text-xs font-medium text-muted-foreground">{q ? 'Matching things neighbors lend' : 'Popular with neighbors'}</p>
      <ul aria-labelledby="sugg-label" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto scroll-px-5 px-5 pb-1">
        {list.map(([x]) => {
          const on = x === current
          return (
            <li key={x} className="shrink-0">
              <button type="button" onClick={() => onPick(x)} aria-pressed={on}
                className={cn('flex h-11 items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-sm font-semibold transition-colors', on ? 'border-foreground bg-foreground text-background' : 'border-border bg-card hover:border-foreground/30')}>
                <ItemArt kind={x} size={32} />
                {x === 'ps5' ? 'PS5' : capitalize(x)}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function OwnerCount({ check, kind, budgetCents, onRetry }) {
  const box = 'mt-4 flex min-h-[64px] items-center gap-3 rounded-2xl px-3.5 py-3 text-[13px] leading-snug'
  if (!kind) return <div className={cn(box, 'bg-secondary text-muted-foreground')} aria-live="polite">Type what you need to see who nearby can lend it.</div>
  if (check.state === 'idle') return <div className={cn(box, 'bg-secondary text-muted-foreground')} aria-live="polite">Fix the dates to see who's free.</div>
  if (check.state === 'loading')
    return (
      <div className={cn(box, 'bg-secondary text-muted-foreground')} aria-live="polite" aria-busy="true">
        Checking who's free…
      </div>
    )
  if (check.state === 'error') return <Banner className="mt-4" title="Couldn't check who's free." onRetry={onRetry}>{check.error}</Banner>
  if (check.reason === 'out_of_scope') return null
  if (check.owners === 0)
    return (
      <div className={cn(box, 'bg-sun-soft text-sun-ink')} aria-live="polite">
        <span className="flex flex-col">
          <strong className="font-semibold">No one nearby has {withArticle(kind)} free then.</strong>
          <span>Try other dates{budgetCents !== null ? ' or a higher budget' : ''}.</span>
        </span>
      </div>
    )
  return (
    <div className={cn(box, 'gap-3.5 bg-secondary')} aria-live="polite">
      <AvatarStack names={Array.from({ length: Math.min(check.owners, 3) }, (_, i) => `${kind}-owner-${i}`)} total={check.owners} size={32} max={3} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <strong className="text-base font-semibold leading-tight text-foreground">
          {check.owners} {check.owners === 1 ? 'owner fits' : 'owners fit'}
        </strong>
        <span className="text-[13px] leading-snug text-muted-foreground">
          {budgetCents === null ? `All within ${check.max_walk} min walk` : budgetCents === 0 ? `Free, within ${check.max_walk} min walk` : `Up to ${money(budgetCents)}, within ${check.max_walk} min walk`}
        </span>
      </span>
    </div>
  )
}
