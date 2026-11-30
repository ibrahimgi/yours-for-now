import { useEffect, useRef } from 'react'
import BoringAvatar from 'boring-avatars'
import { ChevronLeft, CircleCheck, Info, Moon, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

// The brand palette, used for every Boring Avatar so people feel part of the product.
export const AVATAR_COLORS = ['#00686c', '#32c2b9', '#edecb3', '#fad928', '#ff9915']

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

const ART = {
  projector: 'bg-cream-soft',
  speaker: 'bg-aqua-soft',
  calculator: 'bg-[#eef0ff]',
  dolly: 'bg-tangerine-soft',
  camera: 'bg-sun-soft',
  games: 'bg-[#e8f4ec]',
}
function artFor(kind) {
  const k = String(kind || '').toLowerCase()
  if (k.includes('game')) return 'games'
  return Object.keys(ART).find((a) => k.includes(a))
}
// Flat illustration on a tinted tile for the kinds we have art for; a soft icon tile otherwise.
export function ItemArt({ kind = '', size = 56, className, tile = true }) {
  const hit = artFor(kind)
  const radius = Math.round(size * 0.28)
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden', tile && (hit ? ART[hit] : 'bg-secondary'), className)}
      style={{ width: size, height: size, borderRadius: radius }}
      aria-hidden="true"
    >
      {hit ? (
        <img src={`/items/${hit}.svg`} alt="" className="size-[118%] max-w-none object-contain" draggable={false} />
      ) : (
        <GenericIcon kind={kind} size={size * 0.5} />
      )}
    </span>
  )
}

function GenericIcon({ kind, size }) {
  const k = String(kind).toLowerCase()
  const s = { fill: 'none', stroke: '#00686c', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
  let body
  if (k.includes('light') && k.includes('ring')) body = (<><circle cx="20" cy="14" r="9" {...s} /><circle cx="20" cy="14" r="5" {...s} /><path d="M20 23v12M14 35h12" {...s} /></>)
  else if (k.includes('string')) body = (<><path d="M4 10c6 8 10 8 16 0s10-8 16 0" {...s} /><circle cx="9" cy="21" r="2.5" {...s} /><circle cx="20" cy="16" r="2.5" {...s} /><circle cx="31" cy="21" r="2.5" {...s} /></>)
  else if (k.includes('switch') || k.includes('console')) body = (<><rect x="4" y="12" width="32" height="17" rx="5" {...s} /><rect x="12" y="15" width="16" height="11" rx="1" {...s} /></>)
  else if (k.includes('ipad') || k.includes('tablet')) body = (<><rect x="8" y="5" width="24" height="31" rx="3" {...s} /><path d="M18 32h4" {...s} /></>)
  else if (k.includes('fog')) body = (<><rect x="5" y="20" width="22" height="12" rx="2" {...s} /><path d="M27 24h4M31 20c3 0 3-3 6-3M31 26c3 0 3 3 6 3" {...s} /></>)
  else if (k.includes('chair')) body = (<path d="M12 5h16v14H12zM12 19l-3 16M28 19l3 16M10 27h20" {...s} />)
  else body = (<><path d="M6 13 20 6l14 7v15l-14 7-14-7V13Z" {...s} /><path d="M6 13l14 7 14-7M20 20v15" {...s} /></>)
  return <svg viewBox="0 0 40 40" width={size} height={size}>{body}</svg>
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
