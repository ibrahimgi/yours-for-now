import { useEffect, useRef } from 'react'

export function Button({ variant = 'primary', loading, loadingText, children, className = '', ...props }) {
  return (
    <button
      className={`btn btn-${variant} ${className}`}
      aria-busy={loading || undefined}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? (
        <>
          <span className="dots" aria-hidden="true"><i /><i /><i /></span>
          <span className="sr-only">{loadingText || 'Working…'}</span>
        </>
      ) : (
        <span>{children}</span>
      )}
    </button>
  )
}

// One screen: a top bar with an optional Back, a title that gets focus when the
// screen opens (so screen readers announce it), and the body.
export function Screen({ title, eyebrow, onBack, backLabel = 'Back', right, children, footer, dark, hero, titleClass = '' }) {
  const h1 = useRef(null)
  useEffect(() => {
    h1.current?.focus({ preventScroll: false })
  }, [title])
  return (
    <section className={`screen ${dark ? 'dark' : ''}`}>
      {(onBack || right) && <div className="topbar">
        {onBack ? (
          <button className="link-btn back" onClick={onBack}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="back-label">{backLabel}</span>
          </button>
        ) : (
          <span />
        )}
        {right}
      </div>}
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 ref={h1} tabIndex={-1} className={`${hero ? 'hero-h' : ''} ${titleClass}`}>{title}</h1>
      <div className="screen-body">{children}</div>
      {footer && <div className="screen-footer">{footer}</div>}
    </section>
  )
}

export function Banner({ tone = 'error', title, children, onRetry, retryLabel = 'Try again' }) {
  return (
    <div className={`banner banner-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <BannerIcon tone={tone} />
      <div className="banner-text">
        {title && <strong>{title}</strong>}
        {children && <span>{children}</span>}
      </div>
      {onRetry && (
        <button className="link-btn" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  )
}

function BannerIcon({ tone }) {
  if (tone === 'success')
    return (
      <svg className="banner-icon" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="9" fill="currentColor" />
        <path d="m6 10.2 2.6 2.6L14 7.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  if (tone === 'info' || tone === 'night')
    return (
      <svg className="banner-icon" viewBox="0 0 20 20" aria-hidden="true">
        {tone === 'night' ? (
          <path d="M14.5 12.8A6.5 6.5 0 0 1 7.2 5.5a6.5 6.5 0 1 0 7.3 7.3Z" fill="currentColor" />
        ) : (
          <>
            <circle cx="10" cy="10" r="9" fill="currentColor" />
            <path d="M10 9v5M10 6.2v.1" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
      </svg>
    )
  return (
    <svg className="banner-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 1.8 19 17.5H1L10 1.8Z" fill="currentColor" />
      <path d="M10 7.5v4.5M10 14.6v.1" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function Skeleton({ lines = 3, label = 'Loading' }) {
  return (
    <div className="skeleton-group" role="status" aria-label={label}>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton" style={{ width: `${92 - i * 14}%` }} />
      ))}
    </div>
  )
}

export function SkeletonCards({ count = 2, label = 'Loading' }) {
  return (
    <div role="status" aria-label={label} className="stack">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card skeleton-card">
          <div className="skeleton skeleton-icon" />
          <div style={{ flex: 1 }}>
            <div className="skeleton" style={{ width: '60%' }} />
            <div className="skeleton" style={{ width: '85%' }} />
          </div>
        </div>
      ))}
    </div>
  )
}

const PILL = {
  waiting: ['Asking', 'stamp-wait'],
  yes: ['Said yes', 'stamp-yes'],
  no: ['Passed', 'stamp-no'],
  not_this_week: ['Not this week', 'stamp-no'],
  closed: ['Closed', 'stamp-no'],
  expired: ['No answer', 'stamp-no'],
  asking: ['Asking', 'stamp-wait'],
  offer: ['Offer ready', 'stamp-yes'],
  accepted: ['Yours', 'stamp-ok'],
  cancelled: ['Cancelled', 'stamp-no'],
  no_match: ['No match', 'stamp-no'],
}

// Status is a rubber stamp: the word carries the meaning, colour only backs it up.
export function Pill({ status, animate }) {
  const [label, cls] = PILL[status] || [status, 'stamp-no']
  return <span className={`stamp ${cls} ${animate ? 'stamp-in' : ''}`}>{label}</span>
}

export function Stamp({ tone = 'yes', children, animate }) {
  return <span className={`stamp stamp-${tone} ${animate ? 'stamp-in' : ''}`}>{children}</span>
}

const ART = ['projector', 'speaker', 'calculator', 'dolly', 'camera', 'games']
// Hand-drawn ink illustrations for the kinds we have them for; a line icon otherwise.
export function ItemArt({ kind = '', size = 56, className = '' }) {
  const k = String(kind).toLowerCase()
  const hit = ART.find((a) => k.includes(a.replace(/s$/, '')) || (a === 'games' && k.includes('game')))
  if (!hit) return <ItemIcon kind={kind} size={size} />
  return (
    <span className={`item-art ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <img src={`/items/${hit}.svg`} alt="" width={size} height={size} />
    </span>
  )
}

export function LiveStatus({ status }) {
  if (status === 'live')
    return (
      <span className="live live-on" role="status">
        <span className="dot" aria-hidden="true" /> Live
      </span>
    )
  if (status === 'offline')
    return (
      <span className="live live-off" role="status">
        <span className="dot" aria-hidden="true" /> Reconnecting…
      </span>
    )
  return (
    <span className="live live-wait" role="status">
      <span className="dot" aria-hidden="true" /> Connecting…
    </span>
  )
}

// Simple original line drawings, one per kind of item. Decorative: the item's
// name is always written next to it.
export function ItemIcon({ kind = '', size = 44 }) {
  const k = kind.toLowerCase()
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
  let body
  if (k.includes('projector'))
    body = (<><rect x="5" y="13" width="26" height="12" rx="3" {...s} /><circle cx="24" cy="19" r="3.5" {...s} /><path d="M9 25v3M27 25v3M31 17l6-3M31 21l6 3" {...s} /></>)
  else if (k.includes('speaker'))
    body = (<><rect x="11" y="5" width="18" height="30" rx="4" {...s} /><circle cx="20" cy="24" r="5" {...s} /><circle cx="20" cy="12" r="2" {...s} /></>)
  else if (k.includes('calculator'))
    body = (<><rect x="10" y="5" width="20" height="30" rx="3" {...s} /><rect x="14" y="9" width="12" height="6" rx="1" {...s} /><path d="M15 20h.1M20 20h.1M25 20h.1M15 25h.1M20 25h.1M25 25h.1M15 30h.1M20 30h.1M25 30h.1" {...s} strokeWidth="2.6" /></>)
  else if (k.includes('dolly'))
    body = (<><path d="M13 5v24h16M13 29l-3 3" {...s} /><rect x="16" y="13" width="11" height="13" rx="1.5" {...s} /><circle cx="15" cy="33" r="2.5" {...s} /><circle cx="27" cy="33" r="2.5" {...s} /></>)
  else if (k.includes('light') && k.includes('ring'))
    body = (<><circle cx="20" cy="14" r="9" {...s} /><circle cx="20" cy="14" r="5" {...s} /><path d="M20 23v12M14 35h12" {...s} /></>)
  else if (k.includes('string'))
    body = (<><path d="M4 10c6 8 10 8 16 0s10-8 16 0" {...s} /><path d="M9 15v3M20 10v3M31 15v3" {...s} /><circle cx="9" cy="21" r="2.5" {...s} /><circle cx="20" cy="16" r="2.5" {...s} /><circle cx="31" cy="21" r="2.5" {...s} /></>)
  else if (k.includes('switch') || k.includes('console'))
    body = (<><rect x="4" y="12" width="32" height="17" rx="5" {...s} /><rect x="12" y="15" width="16" height="11" rx="1" {...s} /><path d="M8 19v4M6 21h4M32 19h.1M32 23h.1" {...s} /></>)
  else if (k.includes('ipad') || k.includes('tablet'))
    body = (<><rect x="8" y="5" width="24" height="31" rx="3" {...s} /><path d="M18 32h4" {...s} /></>)
  else if (k.includes('camera'))
    body = (<><rect x="5" y="11" width="30" height="21" rx="3" {...s} /><circle cx="20" cy="22" r="6" {...s} /><path d="M10 11V8h6v3M29 16h.1" {...s} /></>)
  else if (k.includes('fog'))
    body = (<><rect x="5" y="20" width="22" height="12" rx="2" {...s} /><path d="M27 24h4M31 20c3 0 3-3 6-3M31 26c3 0 3 3 6 3M31 23h6" {...s} /></>)
  else if (k.includes('chair'))
    body = (<><path d="M12 5h16v14H12zM12 19l-3 16M28 19l3 16M10 27h20" {...s} /></>)
  else if (k.includes('game'))
    body = (<><rect x="6" y="6" width="28" height="28" rx="3" {...s} /><circle cx="14" cy="14" r="1.6" fill="currentColor" /><circle cx="26" cy="26" r="1.6" fill="currentColor" /><circle cx="20" cy="20" r="1.6" fill="currentColor" /></>)
  else body = (<><path d="M6 13 20 6l14 7v15l-14 7-14-7V13Z" {...s} /><path d="M6 13l14 7 14-7M20 20v15" {...s} /></>)
  return (
    <span className="item-art" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 40 40" width={size * 0.78} height={size * 0.78}>{body}</svg>
    </span>
  )
}
