import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import './index.css'
import App from './App.jsx'
import { liveDatabaseReachable, switchToOffline, wantsOffline } from './lib/supabase'

// The app loaded, so a later stale page may reload again (see index.html).
try { sessionStorage.removeItem('yfn-reloaded') } catch { /* storage blocked */ }

const root = createRoot(document.getElementById('root'))

function render(mode) {
  root.render(
    <StrictMode>
      <App mode={mode} />
    </StrictMode>,
  )
}

// Start in the offline demo if asked to, or if the live database doesn't answer.
async function start() {
  if (wantsOffline()) {
    switchToOffline()
    return render('offline')
  }
  render('checking')
  const ok = await liveDatabaseReachable()
  if (!ok) switchToOffline()
  render(ok ? 'live' : 'fallback')
}
start()
