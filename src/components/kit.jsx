import { useEffect, useRef } from 'react'
import BoringAvatar from 'boring-avatars'
import { Aperture, Armchair, Calculator, Camera, ChevronLeft, CircleCheck, CloudFog, Dices, Gamepad2, HandTruck, Info, Moon, Package, Projector, Sparkles, Speaker, Tablet, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

// The brand palette, used for every Boring Avatar so people feel part of the product.
export const AVATAR_COLORS = ['#2b4bff', '#ffd23f', '#ff6b57', '#fff1b8', '#6f86ff']

export function PersonAvatar({ name, size = 40, className, ring }) {
  return (
    <span
      className={cn('inline-flex shrink-0 rounded-full', ring && 'ring-[3px] ring-card', className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <BoringAvatar name={name || 'neighbor'} variant="beam" colors={AVATAR_COLORS} size={size} />
    </span>
  )
}

export function AvatarStack({ names, size = 28, max = 4, total }) {
  const shown = names.slice(0, max)
  const extra = (total ?? names.length) - shown.length
  return (
    <span className="flex items-center" aria-hidden="true">
      {shown.map((n, i) => (
        <PersonAvatar key={n + i} name={n} size={size} ring className={i ? '-ml-2' : ''} />
      ))}
      {extra > 0 && (
        <span className="-ml-2 inline-flex items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-muted-foreground ring-[3px] ring-card" style={{ width: size, height: size }}>
          +{extra}
        </span>
      )}
    </span>
  )
}

// One screen: header (optional back, eyebrow, title that takes focus so screen
// readers announce it, right slot), then the body.
export function Screen({ title, eyebrow, onBack, backLabel = 'Back', right, children, className, headerClassName, bare }) {
  const h1 = useRef(null)
  useEffect(() => {
    h1.current?.focus({ preventScroll: true })
  }, [title])
  return (
    <section className={cn('flex min-h-full flex-col px-5 pb-8', className)}>
      {(onBack || right) && (
        <div className="flex h-12 items-center justify-between">
          {onBack ? (
            <Button variant="ghost" size="sm" className="-ml-3 gap-1 px-2.5 text-[15px] font-medium text-primary" onClick={onBack}>
              <ChevronLeft className="size-5" strokeWidth={2.4} />
              {backLabel}
            </Button>
          ) : <span />}
          {right}
        </div>
      )}
      <header className={cn('pb-5', !(onBack || right) && 'pt-3', headerClassName, bare && 'sr-only')}>
        {eyebrow && <p className="mb-1.5 text-[13px] font-medium text-muted-foreground">{eyebrow}</p>}
        <h1 ref={h1} tabIndex={-1} className="text-[28px] font-bold leading-[1.1] tracking-[-0.025em] text-balance">{title}</h1>
      </header>
      <div className="flex flex-1 flex-col gap-6">{children}</div>
    </section>
  )
}

export function SectionTitle({ id, children, action, className }) {
  return (
    <div className={cn('mb-3 flex items-end justify-between gap-3', className)}>
      <h2 id={id} className="text-[17px] font-semibold tracking-[-0.01em]">{children}</h2>
      {action}
    </div>
  )
}

const BANNER = {
  error: ['destructive', TriangleAlert],
  info: ['info', Info],
  success: ['success', CircleCheck],
  night: ['warning', Moon],
}
export function Banner({ tone = 'error', title, children, onRetry, retryLabel = 'Try again', className }) {
  const [variant, Icon] = BANNER[tone] || BANNER.error
  return (
    <Alert variant={variant} className={className}>
      <Icon />
      {title && <AlertTitle>{title}</AlertTitle>}
      {children && <AlertDescription>{children}</AlertDescription>}
      {onRetry && (
        <div className="col-start-2 mt-2">
          <Button size="sm" variant="outline" className="h-8 bg-card" onClick={onRetry}>{retryLabel}</Button>
        </div>
      )}
    </Alert>
  )
}

const STATUS = {
  waiting: ['Deciding', 'waiting', true],
  asking: ['Asking', 'waiting', true],
  yes: ['Said yes', 'success'],
  offer: ['Offer ready', 'success'],
  accepted: ['Yours', 'default'],
  no: ['Passed', 'secondary'],
  not_this_week: ['Not this week', 'secondary'],
  closed: ['Closed', 'secondary'],
  expired: ['No answer', 'secondary'],
  cancelled: ['Cancelled', 'secondary'],
  no_match: ['No match', 'secondary'],
}
// Status always says its meaning in words; the colour only backs it up.
export function StatusBadge({ status, className }) {
  const [label, variant] = STATUS[status] || [status, 'secondary']
  return (
    <Badge variant={variant} className={className}>
      {label}
    </Badge>
  )
}

// Item pictures: small 3D product renders (generated in the Figma file), shown on their own, no tile behind them.
const ART = [
  [/ps5|playstation|console|xbox/, 'ps5'], [/switch/, 'switch'], [/game/, 'games'], [/projector/, 'projector'],
  [/speaker/, 'speaker'], [/calculator/, 'calculator'], [/dolly|truck|cart/, 'dolly'], [/camera/, 'camera'],
  [/fog/, 'fog'], [/ring light/, 'ringlight'], [/light/, 'lights'], [/ipad|tablet/, 'tablet'], [/chair/, 'chairs'],
]
export function artFor(kind) {
  const k = String(kind || '').toLowerCase()
  return (ART.find(([re]) => re.test(k)) || [null, 'box'])[1]
}
export function ItemArt({ kind = '', size = 56, className }) {
  return (
    <img src={`/items/${artFor(kind)}.webp`} alt="" aria-hidden="true" draggable={false} width={size} height={size}
      className={cn('shrink-0 select-none object-contain', className)} style={{ width: size, height: size }} />
  )
}

// Connection status only shows up when something is wrong; a working connection needs no badge.
export function LiveStatus({ status }) {
  if (status !== 'offline') return null
  return <span role="status" className="text-xs font-medium text-tangerine-ink">Reconnecting…</span>
}

export function ListSkeleton({ count = 2, label = 'Loading' }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3.5 rounded-2xl border border-border/70 bg-card p-3.5">
          <Skeleton className="size-12 rounded-xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-5/6" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function TextSkeleton({ lines = 3, label = 'Loading' }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-2.5">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className="h-4" style={{ width: `${92 - i * 14}%` }} />
      ))}
    </div>
  )
}

// A row inside a white card: icon/art, title + subtitle, trailing slot.
export function Row({ as: Comp = 'div', leading, title, subtitle, trailing, className, ...props }) {
  return (
    <Comp className={cn('flex w-full items-center gap-3.5 text-left', className)} {...props}>
      {leading}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-semibold tracking-[-0.01em]">{title}</span>
        {subtitle && <span className="text-[13px] leading-snug text-muted-foreground">{subtitle}</span>}
      </span>
      {trailing}
    </Comp>
  )
}
