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
  const [label, variant, live] = STATUS[status] || [status, 'secondary']
  return (
    <Badge variant={variant} className={className}>
      {live && (
        <span className="relative flex size-1.5" aria-hidden="true">
          <span className="absolute inset-0 animate-pulse-ring rounded-full bg-current" />
          <span className="relative size-1.5 rounded-full bg-current" />
        </span>
      )}
      {label}
    </Badge>
  )
}

// Item icons: Lucide line icons on a tinted tile. One tint per family so a list scans by colour.
const ART = [
  [/ps5|playstation|console|xbox/, Gamepad2, 'bg-[#e9e7ff] text-[#4338ca]'],
  [/switch|game/, Dices, 'bg-[#e8f4ec] text-[#1f7a44]'],
  [/projector/, Projector, 'bg-cream-soft text-primary'],
  [/speaker/, Speaker, 'bg-aqua-soft text-primary'],
  [/calculator/, Calculator, 'bg-[#eef0ff] text-[#3f4bb8]'],
  [/dolly|truck|cart/, HandTruck, 'bg-tangerine-soft text-tangerine-ink'],
  [/camera/, Camera, 'bg-sun-soft text-sun-ink'],
  [/fog/, CloudFog, 'bg-[#eef1f4] text-[#475569]'],
  [/ring light/, Aperture, 'bg-sun-soft text-sun-ink'],
  [/light/, Sparkles, 'bg-sun-soft text-sun-ink'],
  [/ipad|tablet/, Tablet, 'bg-[#eef0ff] text-[#3f4bb8]'],
  [/chair/, Armchair, 'bg-tangerine-soft text-tangerine-ink'],
]
export function iconFor(kind) {
  const k = String(kind || '').toLowerCase()
  return ART.find(([re]) => re.test(k)) || [null, Package, 'bg-secondary text-primary']
}
export function ItemArt({ kind = '', size = 56, className, tile = true }) {
  const [, Icon, tint] = iconFor(kind)
  const radius = Math.round(size * 0.28)
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden', tile ? tint : tint.split(' ').filter((c) => c.startsWith('text-')).join(' '), className)}
      style={{ width: size, height: size, borderRadius: radius }}
      aria-hidden="true"
    >
      {tile && size >= 96 && <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgb(255_255_255/.7),transparent_60%)]" />}
      <Icon className="relative" style={{ width: size * 0.46, height: size * 0.46 }} strokeWidth={size >= 96 ? 1.5 : 1.75} />
    </span>
  )
}

export function LiveStatus({ status }) {
  const map = {
    live: ['Live', 'success'],
    offline: ['Reconnecting…', 'urgent'],
  }
  const [label, variant] = map[status] || ['Connecting…', 'secondary']
  return (
    <Badge variant={variant} role="status">
      <span className="relative flex size-1.5" aria-hidden="true">
        {status === 'live' && <span className="absolute inset-0 animate-pulse-ring rounded-full bg-aqua" />}
        <span className={cn('relative size-1.5 rounded-full', status === 'live' ? 'bg-aqua' : 'bg-current')} />
      </span>
      {label}
    </Badge>
  )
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
