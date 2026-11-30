import { useEffect, useState } from 'react'

const W = 432
const H = 904

// Scale the device down so it always fits the window height, keeping its layout box in sync.
function useFit() {
  const [s, setS] = useState(1)
  useEffect(() => {
    const fit = () => {
      const byH = (window.innerHeight - 56) / H
      const byW = (window.innerWidth - 32) / W
      setS(Math.max(0.6, Math.min(1, byH, byW)))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return s
}

function StatusBar() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-50 flex h-[54px] items-center justify-between bg-background/95 after:absolute after:inset-x-0 after:top-full after:h-4 after:bg-gradient-to-b after:from-background/95 after:to-background/0 pl-[52px] pr-[34px] pt-[6px] text-foreground" aria-hidden="true">
      <span className="w-[54px] text-center text-[17px] font-semibold tracking-[-0.02em]">9:41</span>
      <span className="flex items-center gap-[6px]">
        <svg width="19" height="12" viewBox="0 0 19 12"><rect x="0" y="7.5" width="3.2" height="4.5" rx="1" fill="currentColor" /><rect x="5" y="5" width="3.2" height="7" rx="1" fill="currentColor" /><rect x="10" y="2.5" width="3.2" height="9.5" rx="1" fill="currentColor" /><rect x="15" y="0" width="3.2" height="12" rx="1" fill="currentColor" /></svg>
        <svg width="17" height="12" viewBox="0 0 17 12"><path d="M8.5 2.6c2.3 0 4.4.9 6 2.4l1.2-1.2A10.2 10.2 0 0 0 8.5.9C5.7.9 3.1 2 1.3 3.8L2.5 5a8.5 8.5 0 0 1 6-2.4Z" fill="currentColor" /><path d="M8.5 6.1c1.4 0 2.6.5 3.6 1.4l1.2-1.2a6.9 6.9 0 0 0-9.6 0l1.2 1.2c1-.9 2.2-1.4 3.6-1.4Z" fill="currentColor" /><path d="m8.5 11.6 2.3-2.3a3.3 3.3 0 0 0-4.6 0l2.3 2.3Z" fill="currentColor" /></svg>
        <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" strokeOpacity=".4" /><rect x="2" y="2" width="20" height="9" rx="2.5" fill="currentColor" /><path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill="currentColor" fillOpacity=".45" /></svg>
      </span>
    </div>
  )
}

export function IPhone({ children }) {
  const s = useFit()
  return (
    <div className="shrink-0" style={{ width: W * s, height: H * s }}>
      <div className="iphone origin-top-left" style={{ transform: `scale(${s})` }} role="region" aria-label="App preview">
        <span className="iphone-btn l" style={{ top: 182, height: 34 }} aria-hidden="true" />
        <span className="iphone-btn l" style={{ top: 246, height: 64 }} aria-hidden="true" />
        <span className="iphone-btn l" style={{ top: 324, height: 64 }} aria-hidden="true" />
        <span className="iphone-btn r" style={{ top: 280, height: 102 }} aria-hidden="true" />
        <span className="iphone-btn r" style={{ top: 600, height: 58, width: 3, opacity: 0.8 }} aria-hidden="true" />
        <div className="iphone-bezel">
          <div className="iphone-screen">
            <div className="iphone-island" aria-hidden="true" />
            <StatusBar />
            {children}
            <div className="iphone-home" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  )
}
