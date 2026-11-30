import { useEffect, useRef, useState } from 'react'
import { Camera, Check, RotateCcw } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { loadPhotos, savePhotos, shrink } from '../lib/photos'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Banner, ItemArt, Screen, TextSkeleton } from '@/components/kit'

// Pickup check (Figma B7, after Turo's guided angles): three photos from set angles, taken
// together at the handoff. Both people keep them, so a return can be compared side by side.
const ANGLES = [
  ['Front', 'Show the whole front, lens or screen included.'],
  ['Top', 'From above, with any cables or remote beside it.'],
  ['Ports and labels', 'Close up on the ports, buttons or serial sticker.'],
]

export default function Pickup({ me, requestId, go }) {
  const [req, setReq] = useState(null)
  const [shots, setShots] = useState(() => loadPhotos(`pickup-${requestId}`))
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const input = useRef(null)
  const slot = useRef(0)

  useEffect(() => {
    supabase.from('requests').select('id, kind, status').eq('id', requestId).maybeSingle().then(({ data }) => setReq(data || { kind: 'item' }))
  }, [requestId])

  const take = (i) => { slot.current = i; input.current?.click() }
  const onFile = async (files) => {
    if (!files?.[0]) return
    try {
      const src = await shrink(files[0])
      setShots((s) => { const n = [...s]; n[slot.current] = src; return n })
      setSaved(false)
    } catch (e) { setError(e.message) }
  }
  // On a computer there's no camera to point, so the demo can fill a slot with the item's picture.
  const sample = (i) => setShots((s) => { const n = [...s]; n[i] = `/items/__sample__`; return n })
  const done = ANGLES.every((_, i) => shots[i])

  const save = () => {
    if (!savePhotos(`pickup-${requestId}`, shots)) { setError('Your browser blocked saving the photos. Try again with storage allowed.'); return }
    setSaved(true)
  }

  if (!req) return <Screen title="Pickup photos" onBack={() => go('waiting', requestId)}><TextSkeleton lines={4} label="Loading" /></Screen>

  return (
    <Screen title="Pickup photos" eyebrow="Take three, together" onBack={() => go('waiting', requestId)} backLabel="Back">
      <p className="-mt-3 text-[15px] leading-relaxed text-muted-foreground">Take these with the owner, before you leave. You both keep them, and they're compared when it comes back.</p>
      <ol className="flex flex-col gap-3">
        {ANGLES.map(([t, hint], i) => {
          const src = shots[i]
          return (
            <li key={t}>
              <Card className="flex items-center gap-3.5 p-3">
                <div className={cn('flex size-[84px] shrink-0 items-center justify-center overflow-hidden rounded-xl', src ? '' : 'border border-dashed border-input')}>
                  {src === '/items/__sample__' ? <ItemArt kind={req.kind} size={76} /> : src ? <img src={src} alt={`${t} photo`} className="size-full object-cover" /> : <Camera className="size-6 text-muted-foreground" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[15px] font-semibold"><span className="num text-tangerine-ink">{i + 1}</span> {t} {src && <Check className="size-4 text-foreground" strokeWidth={3} aria-label="taken" />}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{hint}</p>
                  <div className="mt-2 flex gap-3">
                    <button type="button" onClick={() => take(i)} className="inline-flex items-center gap-1 text-[13px] font-semibold underline-offset-4 hover:underline">
                      {src ? <><RotateCcw className="size-3.5" /> Retake</> : <><Camera className="size-3.5" /> Take photo</>}
                    </button>
                    {!src && <button type="button" onClick={() => sample(i)} className="text-[13px] font-medium text-muted-foreground underline-offset-4 hover:underline">Use a sample</button>}
                  </div>
                </div>
              </Card>
            </li>
          )
        })}
      </ol>
      <input ref={input} type="file" aria-label="Take a pickup photo" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={(e) => { onFile(e.target.files); e.target.value = '' }} />
      {error && <Banner title="That photo didn't work.">{error}</Banner>}
      {saved ? (
        <Card className="p-4 text-center" role="status">
          <p className="text-[15px] font-semibold">3 photos saved</p>
          <p className="mt-1 text-[13px] text-muted-foreground">They're attached to this loan for both of you.</p>
          <Button className="mt-3 w-full" onClick={() => go('waiting', requestId)}>Back to the loan</Button>
        </Card>
      ) : (
        <Button size="lg" variant="accent" className="w-full" disabled={!done} onClick={save}>{done ? 'Save 3 photos' : `${ANGLES.length - ANGLES.filter((_, i) => shots[i]).length} more to go`}</Button>
      )}
    </Screen>
  )
}
