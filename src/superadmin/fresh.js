/* Silent sync. Every panel re-reads its data in the background (every minute, when the tab comes back, or when the
   Refresh button is pressed) and keeps showing the old figures until the new ones arrive — nothing blanks or flashes.
   The top bar shows when data last arrived. */
const subs = new Set()
let last = null
let listeners = new Set()
export const SYNC_EVERY = 60_000

export function markFetched() { last = new Date(); listeners.forEach((f) => f(last)) }
export function lastFetched() { return last }
export function onFetched(f) { listeners.add(f); return () => listeners.delete(f) }
export function onRefresh(f) { subs.add(f); return () => subs.delete(f) }
export function refreshAll() { subs.forEach((f) => f()) }

if (typeof window !== 'undefined') {
  setInterval(() => { if (document.visibilityState === 'visible') refreshAll() }, SYNC_EVERY)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && last && Date.now() - last > SYNC_EVERY / 2) refreshAll()
  })
}
