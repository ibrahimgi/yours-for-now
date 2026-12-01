import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { supabase, friendlyError, inSpace } from '../lib/supabase'
import { canBorrow, canLend } from '../lib/personas'
import { readPrefs } from '../lib/prefs'
import { Button } from '@/components/ui/button'
import { capitalize, day, kindLabel, time, withArticle } from '../lib/format'
import { Card } from '@/components/ui/card'
import { Banner, ItemArt, ListSkeleton, Screen } from '@/components/kit'

// What changed for this person, newest first. Built from the same tables the other screens read,
// so it never disagrees with them. The real app would also push these to the phone.
function ago(d) {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000))
  if (m < 1) return 'Just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  return h < 24 ? `${h} h ago` : day(d)
}

// When this person last opened the list. Items newer than that get the dot, and so does the bell.
const seenKey = (id) => `yfn-seen-${id}`
const lastSeen = (id) => { try { return Number(localStorage.getItem(seenKey(id)) || 0) } catch { return 0 } }
const markSeen = (id) => { try { localStorage.setItem(seenKey(id), String(Date.now())) } catch { /* storage blocked */ } }

export function useNotifications(me, seenAt) {
  const [state, setState] = useState({ state: 'loading', items: [], off: false })
  const load = useCallback(async () => {
    const items = []
    try {
      const prefs = readPrefs(me.id)
      const since = seenAt ?? lastSeen(me.id)
      if (canBorrow(me) && prefs.offers) {
        const { data, error } = await inSpace(supabase.from('requests').select('id, kind, status, ends_at, created_at').eq('borrower_id', me.id)).order('created_at', { ascending: false }).limit(15)
        if (error) throw error
        for (const r of data) {
          const k = kindLabel(r.kind)
          const map = {
            offer: [`Someone said yes to your ${k} ask`, 'Pick a pickup time to make it yours.', true],
            accepted: [`The ${k} is yours`, `Hand it back by ${day(r.ends_at)}, ${time(r.ends_at)}.`, false],
            no_match: [`No one was free for your ${k} ask`, 'Try other dates or a higher budget.', true],
            asking: [`Asking neighbors for ${withArticle(k)}`, 'The first yes shows up here.', false],
          }
          const m = map[r.status]
          if (m) items.push({ id: `r-${r.id}`, kind: r.kind, title: m[0], body: m[1], at: r.created_at, unread: m[2], to: ['waiting', r.id] })
        }
      }
      if (canLend(me) && prefs.asks) {
        const { data, error } = await inSpace(supabase.from('asks').select('id, status, expires_at, created_at, requests(kind, status, accepted_ask_id, starts_at), items(kind)').eq('owner_id', me.id)).order('created_at', { ascending: false }).limit(15)
        if (error) throw error
        for (const a of data) {
          const k = kindLabel(a.items?.kind || a.requests?.kind)
          const open = a.status === 'waiting' && new Date(a.expires_at) > new Date() && !['cancelled', 'accepted'].includes(a.requests?.status)
          if (open) items.push({ id: `a-${a.id}`, kind: a.items?.kind, title: `Can you lend your ${k}?`, body: `Reply by ${time(a.expires_at)}. A neighbor nearby is asking.`, at: a.created_at, unread: true, to: ['ask', a.id] })
          else if (a.requests?.status === 'accepted' && a.requests.accepted_ask_id === a.id) items.push({ id: `a-${a.id}`, kind: a.items?.kind, title: `Your ${k} is lent`, body: `Pickup on ${day(a.requests.starts_at)}. Photos happen at the handoff.`, at: a.created_at, unread: false, to: ['ask', a.id] })
        }
      }
      items.sort((x, y) => new Date(y.at) - new Date(x.at))
      for (const i of items) i.unread = i.unread && new Date(i.at).getTime() > since
      setState({ state: 'ok', items, off: !prefs.offers && !(canLend(me) && prefs.asks) })
    } catch (e) {
      setState({ state: 'error', items: [], error: friendlyError(e) })
    }
  }, [me, seenAt])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    window.addEventListener('yfn-prefs', load)
    return () => window.removeEventListener('yfn-prefs', load)
  }, [load])
  return { ...state, reload: load, unread: state.items.filter((i) => i.unread).length }
}

export default function Notifications({ me, go }) {
  const seenAt = useRef(lastSeen(me.id)).current // dots show what was new when you opened this
  const n = useNotifications(me, seenAt)
  useEffect(() => { markSeen(me.id) }, [me.id])
  return (
    <Screen title="Notifications" onBack={() => go(canBorrow(me) ? 'home' : 'inbox')} backLabel={canBorrow(me) ? 'Home' : 'Requests'}>
      {n.state === 'loading' && <ListSkeleton count={3} label="Loading notifications" />}
      {n.state === 'error' && <Banner title="Couldn't load notifications." onRetry={n.reload}>{n.error}</Banner>}
      {n.state === 'ok' && n.items.length === 0 && n.off && (
        <Card className="flex flex-col items-center gap-2 px-6 py-8 text-center">
          <ItemArt kind="box" size={72} />
          <p className="mt-1 text-[15px] font-semibold">Notifications are off.</p>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Turn them back on in You whenever you like.</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => go('you')}>Open You</Button>
        </Card>
      )}
      {n.state === 'ok' && n.items.length === 0 && !n.off && (
        <Card className="flex flex-col items-center gap-2 px-6 py-8 text-center">
          <ItemArt kind="box" size={72} />
          <p className="mt-1 text-[15px] font-semibold">You're all caught up.</p>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Answers to your asks, and asks for things you lend, show up here.</p>
        </Card>
      )}
      {n.state === 'ok' && n.items.length > 0 && (
        <Card className="overflow-hidden p-1.5">
          <ul role="list" className="divide-y divide-border/70">
            {n.items.map((i) => (
              <li key={i.id}>
                <button onClick={() => go(i.to[0], i.to[1])} className="flex w-full items-start gap-3 rounded-xl p-3 text-left transition-colors hover:bg-secondary/70">
                  <ItemArt kind={i.kind} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-semibold leading-snug">{capitalize(i.title)}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{ago(i.at)}</span>
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{i.body}</span>
                  </span>
                  {i.unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-tangerine" aria-label="New" />}
                  <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground/60" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Screen>
  )
}
