/* Refresh on demand. Every panel registers here; the Refresh button re-reads them all and they keep showing the old
   figures until the new ones arrive. The top bar shows when data last arrived. */
const subs = new Set()
let last = null
let listeners = new Set()
export const SYNC_EVERY = 60_000

export function markFetched() { last = new Date(); listeners.forEach((f) => f(last)) }
export function lastFetched() { return last }
export function onFetched(f) { listeners.add(f); return () => listeners.delete(f) }
export function onRefresh(f) { subs.add(f); return () => subs.delete(f) }
export function refreshAll() { subs.forEach((f) => f()) }

/* No automatic re-reading: pages read once when opened, and again only when Refresh is pressed (the page
   re-reading by itself every minute looked like the app was always refreshing). */
