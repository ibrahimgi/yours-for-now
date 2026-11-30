import { useRef, useState } from 'react'
import { Camera, Check, ImagePlus, Minus, Plus, X } from 'lucide-react'
import { rpc } from '../lib/supabase'
import { capitalize, money } from '../lib/format'
import { savePhotos, shrink } from '../lib/photos'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Banner, ItemArt, Screen } from '@/components/kit'

const CATEGORIES = ['Electronics', 'Games', 'Party and hosting', 'Moving', 'Study', 'Other']
const PRICE_TYPES = [['per_night', 'Per night'], ['flat', 'Flat'], ['pwyw', 'Pay what you want'], ['free', 'Free']]
const DEPOSITS = [0, 2000, 4000, 6000, 8000, 10000, 15000, 20000]
const OUT = /(costume|dress|shirt|jacket|shoes|clothes|clothing|makeup|make-up|face paint|lipstick|food|snack|drink|alcohol|toothbrush|razor)/

// Add an item: a photo, what it is, how you charge, and a deposit. The card on top is what
// borrowers will see, and it updates as you type (Figma O4, after Airbnb's listing preview).
export default function AddItem({ me, go }) {
  const [photos, setPhotos] = useState([])
  const [kind, setKind] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState('Electronics')
  const [priceType, setPriceType] = useState('per_night')
  const [price, setPrice] = useState(1500)
  const [deposit, setDeposit] = useState(10000)
  const [state, setState] = useState({ s: 'idle' })
  const [touched, setTouched] = useState(false)
  const fileRef = useRef(null)

  const k = kind.trim().toLowerCase()
  const blocked = k && OUT.test(k)
  const label = name.trim() || (k === 'ps5' ? 'PS5' : capitalize(k)) || 'Your item'
  const priceText = priceType === 'per_night' ? `${money(price)} a night` : priceType === 'flat' ? `${money(price)} flat` : priceType === 'pwyw' ? 'Pay what you want' : 'Free'

  const addPhotos = async (files) => {
    const next = [...photos]
    for (const f of [...files].slice(0, 3 - photos.length)) {
      try { next.push(await shrink(f)) } catch (e) { setState({ s: 'error', error: e.message }) }
    }
    setPhotos(next)
  }

  const save = async (e) => {
    e.preventDefault()
    setTouched(true)
    if (!k || blocked || name.length > 40) return
    setState({ s: 'saving' })
    try {
      const id = await rpc('add_item', { p_owner: me.id, p_kind: k, p_name: name.trim(), p_category: category, p_price_type: priceType, p_price_cents: ['per_night', 'flat'].includes(priceType) ? price : 0, p_deposit_cents: deposit })
      if (photos.length) savePhotos(`item-${id}`, photos)
      setState({ s: 'done', id })
    } catch (err) {
      setState({ s: 'error', error: err.message })
    }
  }

  if (state.s === 'done')
    return (
      <Screen title="It's on your shelf" onBack={() => go('inbox')} backLabel="Lend">
        <Card className="flex flex-col items-center gap-3 px-6 py-8 text-center">
          {photos[0] ? <img src={photos[0]} alt="" className="size-28 rounded-2xl object-cover" /> : <ItemArt kind={k} size={112} />}
          <p className="text-[17px] font-semibold">{label}, {priceText.toLowerCase()}</p>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Neighbors within a 15-minute walk can ask for it now. You'll get each ask in Lend, and you can say no to anything.</p>
        </Card>
        <div className="flex flex-col gap-2">
          <Button size="lg" onClick={() => go('inbox')}>Back to Lend</Button>
          <Button size="lg" variant="secondary" onClick={() => { setState({ s: 'idle' }); setKind(''); setName(''); setPhotos([]); setTouched(false) }}>Add another</Button>
        </div>
      </Screen>
    )

  return (
    <Screen title="Add an item" eyebrow="Lend" onBack={() => go('inbox')} backLabel="Lend">
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        <Card className="overflow-hidden p-0" aria-label="Preview of your listing">
          <div className="flex h-44 items-center justify-center bg-secondary/60">
            {photos[0] ? <img src={photos[0]} alt="Your first photo" className="h-full w-full object-cover" /> : <ItemArt kind={k || 'box'} size={150} />}
          </div>
          <div className="flex items-baseline justify-between gap-3 p-4">
            <span className="min-w-0 truncate text-[17px] font-semibold">{label}</span>
            <span className="shrink-0 text-[15px] font-semibold">{priceText}</span>
          </div>
          <p className="-mt-2 px-4 pb-4 text-[13px] text-muted-foreground">{deposit ? `${money(deposit)} deposit, back after return` : 'No deposit'}</p>
        </Card>

        <Card className="p-4">
          <p className="text-sm font-semibold">Photos</p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">Up to 3. Borrowers see them, and they help at pickup.</p>
          <div className="mt-3 flex gap-2.5">
            {photos.map((src, i) => (
              <div key={i} className="relative size-[76px]">
                <img src={src} alt={`Photo ${i + 1}`} className="size-full rounded-xl object-cover" />
                <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                  className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full bg-foreground text-background"><X className="size-3.5" /></button>
              </div>
            ))}
            {photos.length < 3 && (
              <button type="button" onClick={() => fileRef.current?.click()} className="flex size-[76px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-input text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground">
                {photos.length ? <ImagePlus className="size-5" /> : <Camera className="size-5" />}
                {photos.length ? 'Add' : 'Take photo'}
              </button>
            )}
            <input ref={fileRef} type="file" aria-label="Add photos of your item" accept="image/*" capture="environment" multiple className="sr-only" tabIndex={-1} onChange={(e) => { addPhotos(e.target.files); e.target.value = '' }} />
          </div>
        </Card>

        <Card className="flex flex-col gap-4 p-4">
          <div>
            <Label htmlFor="item-kind" className="text-xs text-muted-foreground">What is it?</Label>
            <Input id="item-kind" value={kind} onChange={(e) => setKind(e.target.value)} placeholder="Projector, PS5, dolly…" autoComplete="off"
              className="mt-1.5 h-11 border-0 bg-secondary text-[16px] font-semibold shadow-none" aria-invalid={touched && (!k || blocked) ? true : undefined} aria-describedby="kind-help" />
            <p id="kind-help" className={cn('mt-1.5 text-xs', touched && (!k || blocked) ? 'font-medium text-destructive' : 'text-muted-foreground')}>
              {blocked ? "We don't lend clothing, makeup or food." : touched && !k ? 'Say what it is, so the right asks reach you.' : 'This is what borrowers search for.'}
            </p>
          </div>
          <div>
            <Label htmlFor="item-name" className="text-xs text-muted-foreground">Name on your listing <span className="font-normal">(optional)</span></Label>
            <Input id="item-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mini projector with HDMI cable" maxLength={40}
              className="mt-1.5 h-11 border-0 bg-secondary text-[15px] shadow-none" />
          </div>
          <fieldset>
            <legend className="text-xs font-medium text-muted-foreground">Category</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}
                  className={cn('h-9 rounded-full border px-3.5 text-[13px] font-semibold transition-colors', category === c ? 'border-foreground bg-foreground text-background' : 'border-border bg-card hover:border-foreground/30')}>{c}</button>
              ))}
            </div>
          </fieldset>
        </Card>

        <Card className="flex flex-col gap-4 p-4">
          <fieldset>
            <legend className="text-xs font-medium text-muted-foreground">How you charge</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {PRICE_TYPES.map(([v, l]) => (
                <button key={v} type="button" aria-pressed={priceType === v} onClick={() => setPriceType(v)}
                  className={cn('flex h-11 items-center justify-center gap-1.5 rounded-xl border text-[13px] font-semibold transition-colors', priceType === v ? 'border-foreground bg-foreground text-background' : 'border-border bg-card hover:border-foreground/30')}>
                  {priceType === v && <Check className="size-3.5" strokeWidth={3} />}{l}
                </button>
              ))}
            </div>
          </fieldset>
          {['per_night', 'flat'].includes(priceType) && (
            <div className="flex items-center justify-between" role="group" aria-label="Price">
              <Button type="button" variant="secondary" size="icon" aria-label="Lower price" disabled={price <= 100} onClick={() => setPrice((p) => Math.max(100, p - 100))}><Minus className="size-5" /></Button>
              <p className="num text-[34px] font-bold tracking-[-0.03em]" aria-live="polite">{money(price)}<span className="ml-1 text-sm font-medium text-muted-foreground">{priceType === 'per_night' ? 'a night' : 'flat'}</span></p>
              <Button type="button" variant="secondary" size="icon" aria-label="Raise price" disabled={price >= 30000} onClick={() => setPrice((p) => Math.min(30000, p + 100))}><Plus className="size-5" /></Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">Most projectors go for $14 to $25 a night.</p>
          <fieldset>
            <legend className="text-xs font-medium text-muted-foreground">Deposit, held by us and returned after the loan</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {DEPOSITS.map((d) => (
                <button key={d} type="button" aria-pressed={deposit === d} onClick={() => setDeposit(d)}
                  className={cn('h-9 min-w-[58px] rounded-full border px-3 text-[13px] font-semibold transition-colors', deposit === d ? 'border-foreground bg-foreground text-background' : 'border-border bg-card hover:border-foreground/30')}>{d ? money(d) : 'None'}</button>
              ))}
            </div>
          </fieldset>
        </Card>

        {state.s === 'error' && <Banner title="Your item wasn't saved.">{state.error}</Banner>}
        <Button type="submit" variant="accent" size="lg" className="w-full" loading={state.s === 'saving'} loadingText="Saving…">Put it on my shelf</Button>
        <p className="-mt-1 text-center text-xs text-muted-foreground">You can pause it any time. Nothing goes out without your yes.</p>
      </form>
    </Screen>
  )
}
