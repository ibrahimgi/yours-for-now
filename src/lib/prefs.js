// Notification choices, per person, kept in this browser for the demo. The bell and the
// notification list read them, so turning one off really hides those notifications.
const defaults = { asks: true, offers: true }
export const prefsKey = (id) => `yfn-prefs-${id}`
export function readPrefs(id) {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(prefsKey(id)) || '{}') } } catch { return { ...defaults } }
}
export function writePrefs(id, next) {
  try { localStorage.setItem(prefsKey(id), JSON.stringify(next)) } catch { /* storage blocked */ }
  window.dispatchEvent(new Event('yfn-prefs'))
}
