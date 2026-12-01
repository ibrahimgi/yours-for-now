import { useEffect, useState } from 'react'
import { BadgeCheck, Check, MapPin } from 'lucide-react'
import { supabase, rpc, visibleItems } from '../lib/supabase'
import { BUILDINGS, canLend } from '../lib/personas'
import { capitalize, priceLabel } from '../lib/format'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Banner, ItemArt, PersonAvatar, SectionTitle } from '@/components/kit'

// Settings live in this browser for the demo (one set per person); the building is saved in the database,
// because the matching rules use it to work out walking times.
function usePrefs(id) {
  const key = `yfn-prefs-${id}`
  const defaults = { asks: true, offers: true, texts: false, quiet: true, quietFrom: '23:00', quietTo: '08:00' }
  const [prefs, setPrefs] = useState(() => {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') } } catch { return defaults }
  })
  const set = (patch) => setPrefs((p) => {
    const next = { ...p, ...patch }
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* storage blocked */ }
    return next
  })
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

const HOURS = ['21:00', '22:00', '23:00', '00:00', '07:00', '08:00', '09:00']
const hourLabel = (h) => { const n = Number(h.slice(0, 2)); return n === 0 ? '12 am' : n < 12 ? `${n} am` : n === 12 ? '12 pm' : `${n - 12} pm` }

export default function Profile({ me, onBuildingChange }) {
  const [prefs, set] = usePrefs(me.id)
  const [picking, setPicking] = useState(false)
  const [save, setSave] = useState({ state: 'idle' })
  const [items, setItems] = useState(null)

  useEffect(() => {
    if (!canLend(me)) return
    visibleItems(supabase.from('items').select('id, kind, name, price_type, price_cents, deposit_cents').eq('owner_id', me.id)).then(({ data }) => setItems(data || []))
  }, [me])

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
          <Toggle label="Text me too" hint="A text if I haven't opened the app in 10 minutes." checked={prefs.texts} onChange={(v) => set({ texts: v })} />
        </Card>
      </section>

      <section aria-labelledby="quiet-h">
        <SectionTitle id="quiet-h">Quiet hours</SectionTitle>
        <Card className="px-4 py-0.5">
          <Toggle label="Pause asks overnight" hint="No asks reach you, and your own asks wait until morning." checked={prefs.quiet} onChange={(v) => set({ quiet: v })} />
          {prefs.quiet && (
            <div className="flex items-center gap-3 border-t border-border/70 py-3.5 text-[15px]">
              <span className="text-muted-foreground">From</span>
              <select aria-label="Quiet hours start" value={prefs.quietFrom} onChange={(e) => set({ quietFrom: e.target.value })} className="h-10 rounded-xl border border-input bg-card px-3 font-medium">
                {HOURS.slice(0, 4).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
              <span className="text-muted-foreground">to</span>
              <select aria-label="Quiet hours end" value={prefs.quietTo} onChange={(e) => set({ quietTo: e.target.value })} className="h-10 rounded-xl border border-input bg-card px-3 font-medium">
                {HOURS.slice(4).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
            </div>
          )}
        </Card>
      </section>

      {canLend(me) && (
        <section aria-labelledby="items-h">
          <SectionTitle id="items-h">Things you lend</SectionTitle>
          <Card className="overflow-hidden p-1.5">
            {items === null ? <p className="p-3 text-[13px] text-muted-foreground">Loading…</p> : items.length === 0 ? <p className="p-3 text-[13px] text-muted-foreground">Nothing listed yet.</p> : (
              <ul role="list" className="divide-y divide-border/70">
                {items.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 p-2.5">
                    <ItemArt kind={i.kind} size={48} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{capitalize(i.name)}</span>
                      <span className="block text-[13px] text-muted-foreground">{priceLabel(i)}{i.deposit_cents ? `, $${i.deposit_cents / 100} deposit` : ''}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      )}

      <p className="px-1 text-center text-xs leading-relaxed text-muted-foreground">Sign-in is Google, for @columbia.edu and @barnard.edu. In this demo you switch people from the panel instead.</p>
    </section>
  )
}
