import { useCallback, useEffect, useState } from 'react'
import { BadgeCheck, Check, ChevronDown, MapPin, Moon, Plus } from 'lucide-react'
import { rpc } from '../lib/supabase'
import { readPrefs, writePrefs } from '../lib/prefs'
import { BUILDINGS, canLend } from '../lib/personas'
import { capitalize, priceLabel } from '../lib/format'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Banner, ItemArt, PersonAvatar, SectionTitle } from '@/components/kit'

// Notification choices live in this browser (lib/prefs.js). Quiet hours and the building are saved in the
// database for this test space, because the matching rules use them.
function usePrefs(id) {
  const [prefs, setPrefs] = useState(() => readPrefs(id))
  useEffect(() => setPrefs(readPrefs(id)), [id])
  const set = (patch) => setPrefs((p) => { const next = { ...p, ...patch }; writePrefs(id, next); return next })
  return [prefs, set]
}

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-center gap-4 py-3.5">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{hint}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={cn('relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', checked ? 'bg-primary' : 'bg-input')}>
        <span className={cn('absolute left-0 top-[3px] size-6 rounded-full bg-card shadow-sm transition-transform', checked ? 'translate-x-[23px]' : 'translate-x-[3px]')} />
      </button>
    </label>
  )
}

const FROM_HOURS = [21, 22, 23, 0]
const TO_HOURS = [6, 7, 8, 9]
const hourLabel = (n) => (n === 0 ? '12 am' : n < 12 ? `${n} am` : n === 12 ? '12 pm' : `${n - 12} pm`)

function HourSelect({ label, value, options, onChange, disabled }) {
  return (
    <span className="relative inline-flex">
      <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 appearance-none rounded-full border border-input bg-card pl-4 pr-10 text-[15px] font-medium focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60">
        {options.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </span>
  )
}

export default function Profile({ me, onBuildingChange, go }) {
  const [prefs, set] = usePrefs(me.id)
  const [picking, setPicking] = useState(false)
  const [save, setSave] = useState({ state: 'idle' })
  const [items, setItems] = useState(null)
  const [itemsError, setItemsError] = useState(null)
  const [quiet, setQuiet] = useState(null)
  const [quietSave, setQuietSave] = useState({ state: 'idle' })

  const loadItems = useCallback(() => {
    setItemsError(null)
    rpc('shelf', { p_owner: me.id }).then((rows) => setItems(rows || [])).catch((e) => { setItems([]); setItemsError(e.message) })
  }, [me.id])
  useEffect(() => { if (canLend(me)) loadItems() }, [me, loadItems])
  useEffect(() => {
    setQuiet(null)
    rpc('get_quiet', { p_person: me.id }).then(setQuiet).catch(() => setQuiet({ on: false, from: 23, to: 8, now: false }))
  }, [me.id])

  const changeQuiet = async (patch) => {
    const next = { ...quiet, ...patch }
    setQuiet(next)
    setQuietSave({ state: 'saving' })
    try {
      await rpc('set_quiet', { p_person: me.id, p_on: next.on, p_from: next.from, p_to: next.to })
      const fresh = await rpc('get_quiet', { p_person: me.id })
      setQuiet(fresh)
      setQuietSave({ state: 'done' })
    } catch (e) {
      setQuietSave({ state: 'error', error: e.message })
    }
  }

  const move = async (b) => {
    if (b === me.building) { setPicking(false); return }
    setSave({ state: 'saving', b })
    try {
      await rpc('set_building', { p_person: me.id, p_building: b })
      onBuildingChange?.(me.id, b)
      setSave({ state: 'done' })
      setPicking(false)
    } catch (e) {
      setSave({ state: 'error', error: e.message })
    }
  }

  return (
    <section className="flex flex-col gap-7 px-5 pb-8 pt-3">
      <header className="flex flex-col items-center pt-2 text-center">
        <PersonAvatar name={me.name} size={84} />
        <h1 tabIndex={-1} className="mt-3 text-[26px] font-bold tracking-[-0.025em]">{me.name}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground"><BadgeCheck className="size-4 text-primary" /> Verified Columbia student</p>
      </header>

      <section aria-labelledby="where-h">
        <SectionTitle id="where-h">Where you live</SectionTitle>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <MapPin className="size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold">{BUILDINGS[me.building]}</p>
              <p className="text-[13px] text-muted-foreground">Walking times are measured from here.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setPicking((v) => !v)} aria-expanded={picking}>{picking ? 'Done' : 'Change'}</Button>
          </div>
          {picking && (
            <ul role="radiogroup" aria-label="Your building" className="mt-3 flex flex-col gap-1.5 border-t border-border/70 pt-3">
              {Object.entries(BUILDINGS).map(([id, name]) => {
                const on = id === me.building
                return (
                  <li key={id}>
                    <button role="radio" aria-checked={on} onClick={() => move(id)} disabled={save.state === 'saving'}
                      className={cn('flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[15px] transition-colors', on ? 'bg-secondary font-semibold' : 'hover:bg-secondary/60')}>
                      {name}
                      {on ? <Check className="size-4 text-primary" strokeWidth={2.6} /> : save.state === 'saving' && save.b === id ? <span className="text-xs text-muted-foreground">Saving…</span> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {save.state === 'done' && !picking && <p className="mt-2 text-[13px] text-muted-foreground" role="status">Saved. New asks use your new building.</p>}
        </Card>
        {save.state === 'error' && <Banner className="mt-3" title="Couldn't change your building.">{save.error}</Banner>}
      </section>

      <section aria-labelledby="notif-h">
        <SectionTitle id="notif-h">Notifications</SectionTitle>
        <Card className="divide-y divide-border/70 px-4 py-0.5">
          {canLend(me) && <Toggle label="New asks for my things" hint="A neighbor wants something you lend." checked={prefs.asks} onChange={(v) => set({ asks: v })} />}
          <Toggle label="Answers to my asks" hint="Someone said yes, or no one was free." checked={prefs.offers} onChange={(v) => set({ offers: v })} />
        </Card>
        <p className="mt-2 px-1 text-xs leading-relaxed text-muted-foreground">These show on the bell and in your notifications. Phone alerts and texts come with the real launch.</p>
      </section>

      {canLend(me) && (
        <section aria-labelledby="quiet-h">
          <SectionTitle id="quiet-h">Quiet hours</SectionTitle>
          <Card className="px-4 py-0.5">
            {quiet === null ? <p className="py-4 text-[13px] text-muted-foreground">Loading…</p> : (
              <>
                <Toggle label="No asks overnight" hint="Neighbors' asks skip you during these hours and go to the next closest owner." checked={quiet.on} onChange={(v) => changeQuiet({ on: v })} />
                {quiet.on && (
                  <div className="flex flex-wrap items-center gap-3 border-t border-border/70 py-3.5 text-[15px]">
                    <span className="text-muted-foreground">From</span>
                    <HourSelect label="Quiet hours start" value={quiet.from} options={FROM_HOURS} onChange={(v) => changeQuiet({ from: v })} />
                    <span className="text-muted-foreground">to</span>
                    <HourSelect label="Quiet hours end" value={quiet.to} options={TO_HOURS} onChange={(v) => changeQuiet({ to: v })} />
                  </div>
                )}
              </>
            )}
          </Card>
          <div aria-live="polite">
            {quietSave.state === 'error' ? <Banner className="mt-3" title="Couldn't save quiet hours.">{quietSave.error}</Banner>
              : quiet?.on && quiet.now ? <p className="mt-2 flex items-center gap-1.5 px-1 text-[13px] text-foreground"><Moon className="size-3.5" /> Quiet now. New asks skip you until {hourLabel(quiet.to)}.</p>
              : quietSave.state === 'done' ? <p className="mt-2 px-1 text-[13px] text-muted-foreground">Saved.</p> : null}
          </div>
        </section>
      )}

      {canLend(me) && (
        <section aria-labelledby="items-h">
          <SectionTitle id="items-h" action={go && <Button size="sm" variant="secondary" className="h-8 gap-1 px-3 text-xs" onClick={() => go('add')}><Plus className="size-3.5" /> Add</Button>}>Things you lend</SectionTitle>
          <ShelfList me={me} items={items} onChange={loadItems} />
          {itemsError && <Banner className="mt-3" title="Couldn't load your shelf." onRetry={loadItems}>{itemsError}</Banner>}
        </section>
      )}

      <p className="px-1 text-center text-xs leading-relaxed text-muted-foreground">Sign-in is Google, for @columbia.edu and @barnard.edu. In this demo you switch people from the panel instead.</p>
    </section>
  )
}

// Your shelf, with Remove (confirm first) and Undo right after.
function ShelfList({ me, items, onChange }) {
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(null)
  const [gone, setGone] = useState(null) // the item just removed, for Undo
  const [error, setError] = useState(null)

  const remove = async (i) => {
    setBusy(i.id); setError(null)
    try {
      await rpc('remove_item', { p_owner: me.id, p_item: i.id })
      setGone(i); setConfirm(null)
      onChange()
    } catch (e) { setError({ id: i.id, message: e.message }) }
    setBusy(null)
  }
  const undo = async () => {
    const i = gone
    setBusy(i.id)
    try { await rpc('restore_item', { p_owner: me.id, p_item: i.id }); setGone(null); onChange() } catch (e) { setError({ id: i.id, message: e.message }) }
    setBusy(null)
  }

  if (items === null) return <Card className="p-4"><p className="text-[13px] text-muted-foreground">Loading…</p></Card>
  return (
    <Card className="overflow-hidden p-1.5">
      {items.length === 0 && !gone && <p className="p-3 text-[13px] text-muted-foreground">Nothing listed yet. Add something you only use now and then.</p>}
      <ul role="list" className="divide-y divide-border/70">
        {items.map((i) => {
          const asking = confirm === i.id
          const paused = i.paused_until && new Date(i.paused_until) > new Date()
          return (
            <li key={i.id} className="p-2.5">
              <div className="flex items-center gap-3">
                <ItemArt kind={i.kind} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{capitalize(i.name)}</span>
                  <span className="block text-[13px] text-muted-foreground">
                    {paused ? `Paused until ${new Date(i.paused_until).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}` : `${priceLabel(i)}${i.deposit_cents ? `, $${i.deposit_cents / 100} deposit` : ''}`}
                  </span>
                </span>
                {!asking && (
                  <Button variant="ghost" size="sm" className="h-9 shrink-0 px-3 text-[13px] text-muted-foreground hover:text-foreground" onClick={() => { setConfirm(i.id); setError(null) }} aria-label={`Remove ${capitalize(i.name)}`}>Remove</Button>
                )}
              </div>
              {asking && (
                <div className="mt-2.5 rounded-2xl bg-secondary p-3" role="group" aria-label={`Remove ${capitalize(i.name)}?`}>
                  <p className="text-[13px] leading-snug text-foreground">Take it off your shelf? Neighbors won't be asked for it, and any waiting asks for it close.</p>
                  <div className="mt-2.5 flex gap-2">
                    <Button size="sm" variant="outline" className="h-9 text-[13px]" onClick={() => setConfirm(null)}>Keep it</Button>
                    <Button size="sm" className="h-9 text-[13px]" onClick={() => remove(i)} loading={busy === i.id} loadingText="Removing…">Remove</Button>
                  </div>
                </div>
              )}
              {error?.id === i.id && <p className="mt-2 text-[13px] text-destructive" role="alert">{error.message}</p>}
            </li>
          )
        })}
      </ul>
      {gone && (
        <div className="flex items-center gap-3 border-t border-border/70 p-2.5" role="status">
          <span className="min-w-0 flex-1 text-[13px] text-muted-foreground">{capitalize(gone.name)} removed.</span>
          <Button size="sm" variant="secondary" className="h-9 text-[13px]" onClick={undo} loading={busy === gone.id} loadingText="Undoing…">Undo</Button>
        </div>
      )}
    </Card>
  )
}
