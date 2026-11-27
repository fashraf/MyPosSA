/**
 * The POSSA API, with demo data behind the same shape.
 *
 * The demo switch lives here and nowhere else, so no screen knows which it is
 * talking to and the two cannot drift apart.
 */
import { demo, DEMO_ON, demoSignIn } from './demo'
import { findPersona, POSSA_PASSWORD } from './personas'

let token = null
export const setToken = (v) => { token = v }

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))

async function request(method, path, body) {
  /* Mock-mode firewall: nothing reaches the network while demo data is on. */
  if (DEMO_ON) throw new ApiError(503, `Offline demo: ${method} ${path} has no mock.`)
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (res.status === 401 && !path.includes('/auth/login')) {
    token = null
    window.dispatchEvent(new Event('possa:signed-out'))
  }

  if (!res.ok) {
    const payload = await res.json().catch(() => ({}))
    throw new ApiError(res.status, payload.message ?? `Request failed (${res.status})`)
  }
  return res.json()
}

export const api = {
  async login(mobile, password) {
    if (DEMO_ON) {
      await wait()
      const persona = findPersona(mobile)
      if (persona && password === POSSA_PASSWORD) return { accessToken: 'demo', name: persona.name }
      /* The original single demo account still works. */
      if (demoSignIn(mobile, password)) return { accessToken: 'demo', name: 'Demo admin' }
      throw new ApiError(401, 'That email or password is not correct.')
    }
    return request('POST', '/api/auth/login', { mobile, password })
  },
  async dashboard() {
    if (DEMO_ON) { await wait(); return demo.dashboard() }
    return request('GET', '/api/dashboard')
  },
  async clients() {
    if (DEMO_ON) { await wait(); return demo.tenants() }
    return request('GET', '/api/tenants')
  },
  async client(id) {
    if (DEMO_ON) { await wait(); return demo.tenant(id) }
    return request('GET', `/api/tenants/${id}`)
  },
  async users(id) {
    if (DEMO_ON) { await wait(); return demo.users(id) }
    return request('GET', `/api/tenants/${id}/users`)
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
    return request('GET', '/api/audit')
  },
  async allUsers() {
    if (DEMO_ON) { await wait(); return demo.allUsers() }
    return request('GET', '/api/users')
  },
  async notifications() {
    if (DEMO_ON) { await wait(); return demo.notifications() }
    return request('GET', '/api/notifications')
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
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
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
