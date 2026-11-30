// Daily Vercel cron (see vercel.json). It calls demo_refresh in Supabase, which keeps the demo data
// current whatever day the app is tested, and the visit itself stops the free project from pausing.
// Uses the public (publishable) key only: demo_refresh is a safe, public database function.
const URL = 'https://gzitrkgejplpssqojzvh.supabase.co'
const KEY = 'sb_publishable_FFekEEeWfnaqLdoz0yKDDA_Up0IrZqA'

export default async function handler(req, res) {
  try {
    const r = await fetch(`${URL}/rest/v1/rpc/demo_refresh`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    const body = await r.json().catch(() => null)
    res.status(r.ok ? 200 : 502).json({ ok: r.ok, result: body })
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e) })
  }
}
