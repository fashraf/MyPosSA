/**
 * The POSSA API, with demo data behind the same shape.
 *
 * The demo switch lives here and nowhere else, so no screen knows which it is
 * talking to and the two cannot drift apart.
 */
import { demo, DEMO_ON, demoSignIn } from './demo'
import { findPersona, POSSA_PASSWORD } from './personas'
import { trackRequest, reportError, reportAction } from '../superadmin/ayn'

/* Kept in this browser (every tab, survives reloads) until sign-out. The server token lasts 12 hours and is renewed
   every 10 minutes while Ayn is open, so a working admin is never signed out. */
let token = (() => { try { return localStorage.getItem('possa.token') ?? sessionStorage.getItem('possa.token') } catch { return null } })()
export const setToken = (v) => {
  token = v
  try {
    if (v) localStorage.setItem('possa.token', v); else { localStorage.removeItem('possa.token'); localStorage.removeItem('possa.admin') }
    sessionStorage.removeItem('possa.token')
  } catch { /* private mode */ }
}

/* One renewal at a time, shared by every request that needs it. */
let renewing = null
async function renewOnce() {
  if (!token || token === 'demo') return false
  renewing ??= fetch('/api/sa/auth/renew', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}' })
    .then(async (r) => { if (!r.ok) return false; const d = await r.json(); if (d?.accessToken) { setToken(d.accessToken); return true } return false })
    .catch(() => false)
    .finally(() => { setTimeout(() => { renewing = null }, 0) })
  return renewing
}
export const hasToken = () => !!token && token !== 'demo'

export class ApiError extends Error {
  constructor(status, message, field, body) { super(message); this.status = status; this.field = field; this.body = body; this.code = body?.code }
}

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))

export async function request(method, path, body, retried = false) {
  /* Mock-mode firewall: nothing reaches the network while demo data is on. */
  if (DEMO_ON) throw new ApiError(503, `Offline demo: ${method} ${path} has no mock.`)
  const done = trackRequest(method, path)
  const started = performance.now()
  let res
  try {
    res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (e) {
    /* The server could not be reached at all: a network error, recorded for the Errors page. */
    reportError(`Network: ${method} ${path} could not reach the server`, { source: 'network', method, detail: e?.message })
    throw new ApiError(0, 'Could not reach the server. Check the connection and try again.')
  } finally { done() }
  if (res.status >= 500 || res.status === 0) reportError(`${method} ${path} failed (${res.status})`, { source: 'network', method, status: res.status })
  const took = performance.now() - started
  if (took > 3000) reportAction(`Slow screen data: ${method} ${path} took ${Math.round(took)} ms`)

  /* Refused: renew the sign-in once and try again before giving up. */
  if (res.status === 401 && !retried && !path.includes('/auth/')) {
    if (await renewOnce()) return request(method, path, body, true)
  }
  if (res.status === 401 && !path.includes('/auth/login')) {
    /* Before signing out, ask the server whether this sign-in is really over: one endpoint refusing is not enough. */
    if (!path.includes('/auth/') && token && token !== 'demo') {
      const still = await fetch('/api/sa/me', { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.ok).catch(() => false)
      if (still) {
        reportError(`Refused (401) but still signed in: ${method} ${path}`, { source: 'network', method, status: 401 })
        throw new ApiError(401, 'This was refused. You are still signed in — try again, or tell support if it repeats.')
      }
    }
    reportError(`Signed out after ${method} ${path} was refused (401)`, { source: 'network', method, status: 401 })
    setToken(null)
    window.dispatchEvent(new Event('possa:signed-out'))
  }

  if (!res.ok) {
    const payload = await res.json().catch(() => ({}))
    throw new ApiError(res.status, payload.message ?? payload.messageEn ?? `Request failed (${res.status})`, payload.field, payload)
  }
  if (res.status === 204) return null
  return res.json()
}

/** A file the server keeps (e.g. an uploaded menu), as a local URL for <img>/<iframe>. Revoke it when done. */
export async function fileUrl(path) {
  if (DEMO_ON) throw new ApiError(503, 'Offline demo: files need the server.')
  const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw new ApiError(res.status, res.status === 404 ? 'The file is no longer stored.' : `Could not open the file (${res.status}).`)
  return URL.createObjectURL(await res.blob())
}

export const api = {
  async login(mobile, password, otp) {
    if (DEMO_ON) {
      await wait()
      const persona = findPersona(mobile)
      if (persona && password === POSSA_PASSWORD) return { accessToken: 'demo', name: persona.name }
      /* The original single demo account still works. */
      if (demoSignIn(mobile, password)) return { accessToken: 'demo', name: 'Demo admin' }
      throw new ApiError(401, 'That email or password is not correct.')
    }
    return request('POST', '/api/sa/auth/login', { identifier: mobile, password, otp: otp || undefined })
  },
  /* Two-step sign-in: step 1 (password or Google) returns { twoFactor: 'verify' | 'enroll', stepToken, enroll? }. */
  authOptions: () => (DEMO_ON ? Promise.resolve({ googleClientId: null }) : request('GET', '/api/sa/auth/options')),
  authGoogle: (credential) => request('POST', '/api/sa/auth/google', { credential }),
  authTotp: (stepToken, code) => request('POST', '/api/sa/auth/totp', { stepToken, code }),
  authEnroll: (stepToken, code) => request('POST', '/api/sa/auth/totp/enroll', { stepToken, code }),
  /* Ayn renews its sign-in every 10 minutes while open (tokens last 30). */
  async renew() {
    if (DEMO_ON) return null
    return request('POST', '/api/sa/auth/renew', {})
  },
  async dashboard() {
    if (DEMO_ON) { await wait(); return demo.dashboard() }
    return request('GET', '/api/sa/overview')
  },
  async clients() {
    if (DEMO_ON) { await wait(); return demo.tenants() }
    return request('GET', '/api/sa/clients')
  },
  async client(id) {
    if (DEMO_ON) { await wait(); return demo.tenant(id) }
    return request('GET', `/api/sa/clients/${id}`)
  },
  async users(id) {
    if (DEMO_ON) { await wait(); return demo.users(id) }
    return request('GET', `/api/sa/clients/${id}/users`)
  },
  async logins() {
    if (DEMO_ON) { await wait(); return demo.logins() }
    return request('GET', '/api/logins/today')
  },
  async allLogins() {
    if (DEMO_ON) { await wait(); return demo.allLogins() }
    return request('GET', '/api/logins')
  },
  async allOrders() {
    if (DEMO_ON) { await wait(); return demo.allOrders() }
    return request('GET', '/api/orders')
  },
  async allAudit() {
    if (DEMO_ON) { await wait(); return demo.allAudit() }
    return request('GET', '/api/sa/audit')
  },
  async allUsers() {
    if (DEMO_ON) { await wait(); return demo.allUsers() }
    return request('GET', '/api/users')
  },
  async notifications() {
    if (DEMO_ON) { await wait(); return demo.notifications() }
    return request('GET', '/api/sa/notifications')
  },
  /* Writes refuse in demo rather than appearing to work — clicking Block and
     seeing it succeed on invented customers is the wrong thing to learn. */
  save: (body) => DEMO_ON
    ? Promise.reject(new ApiError(403, 'Demo mode: nothing can be changed.'))
    : request(body.tenantId ? 'PUT' : 'POST',
              body.tenantId ? `/api/tenants/${body.tenantId}` : '/api/tenants', body),
  /* One person, not the whole business. */
  blockUser: (id, userId, block, reason) => DEMO_ON
    ? Promise.reject(new ApiError(403, 'Demo mode: nothing can be changed.'))
    : request('POST', `/api/tenants/${id}/users/${userId}/block`, { block, reason }),

  block: (id, block, reason) => DEMO_ON
    ? Promise.reject(new ApiError(403, 'Demo mode: nothing can be changed.'))
    : request('POST', `/api/tenants/${id}/block`, { block, reason }),
  renew: (id, days = 360) => DEMO_ON
    ? Promise.reject(new ApiError(403, 'Demo mode: nothing can be changed.'))
    : request('POST', `/api/tenants/${id}/renew`, { days }),
}

/** Money arrives in halalas everywhere in Nazad. */
export const sar = (h) =>
  `SAR ${((h ?? 0) / 100).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const ago = (iso) => {
  if (!iso) return 'never'
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  if (m < 1440) return `${Math.round(m / 60)}h ago`
  return `${Math.round(m / 1440)}d ago`
}

export const when = (iso) =>
  iso ? new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) : '—'

export const dateOnly = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

/** Fetch an image that needs the admin token; returns an object URL or null. Cached per path for the session. */
const imgCache = new Map()
export function authedImage(path) {
  if (DEMO_ON || !token) return Promise.resolve(null)
  if (!imgCache.has(path)) {
    imgCache.set(path, fetch(path, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.status === 200 ? r.blob().then((b) => URL.createObjectURL(b)) : null)).catch(() => null))
  }
  return imgCache.get(path)
}
