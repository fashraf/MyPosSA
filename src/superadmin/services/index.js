/**
 * The console's data, behind four services.
 *
 * Every screen talks to these and never to fetch, so the ASP.NET endpoints can
 * replace the mock source one service at a time without a component changing.
 * The shape each returns is the contract; where it comes from is not.
 */
import { mock, newClientRow } from './mock'
import { demoStore } from '../../lib/demoStore'
import { currentPersona } from '../../lib/personas'
import { platformData } from './platform'
import { masterData } from './masterdata'
import { FEATURES, PLAN_MATRIX, TYPE_FEATURES, orphansFor } from './features'
import { deviceData } from './devices'

import { USE_MOCKS } from '../../lib/env'
import { request } from '../../lib/api'

/* The console's paths, on the server: /api/superadmin/x -> /api/sa/x. */
const server = (path) => path.replace(/^\/api\/superadmin\//, '/api/sa/')
const wait = (ms = 260) => new Promise((r) => setTimeout(r, ms))

/* Sensitive actions go through here, so every one is recorded the same way. */
/* Identical reads in flight at the same moment share one request (many panels ask for the same list on first load),
   and a result is reused for 5 seconds so opening a page right after another does not ask again. */
const inflight = new Map()
async function write(path, body, mockFn, method = 'POST') {
  inflight.clear()
  if (USE_MOCKS) {
    await wait(320)
    /* Read-only personas (Support) may look but not change, except what their
       role explicitly allows. Enforced here, where every write passes. */
    const persona = currentPersona()
    if (persona?.readOnly && !(persona.canWrite ?? []).some((prefix) => path.includes(prefix))) {
      throw new Error(`Your role (${persona.title}) is read-only for this action.`)
    }
    const result = mockFn()
    if (result?.audit) {
      demoStore.recordAudit({ ...result.audit, admin: persona?.name ?? 'Platform admin' })
    }
    return result
  }

  return request(method, server(path), body ?? {})
}

/**
 * The audit row a sensitive action wrote.
 *
 * Returned to the caller rather than written and forgotten: a screen that can
 * show what was recorded cannot claim an action succeeded without one.
 */
function audited(action, clientId, label, before, after, reason) {
  return {
    ok: true,
    audit: {
      id: `AUD-${Date.now()}`, at: new Date().toISOString(),
      admin: 'Platform admin', action, label, clientId,
      before, after, reason: reason ?? null, result: 'success',
    },
  }
}

async function call(path, mockFn) {
  if (USE_MOCKS) { await wait(); return mockFn() }
  const url = server(path)
  const hit = inflight.get(url)
  if (hit && Date.now() - hit.at < 5000) return hit.p
  const p = request('GET', url)
  inflight.set(url, { p, at: Date.now() })
  p.catch(() => inflight.delete(url))
  return p
}

/** Cities, services, payment methods, reasons and plans. */
export const masterService = {
  cities: () => call('/api/superadmin/master/cities', () => masterData.cities()),
  services: () => call('/api/superadmin/master/services', () => masterData.services()),
  paymentMethods: () => call('/api/superadmin/master/payment-methods', () => masterData.paymentMethods()),
  reasons: () => call('/api/superadmin/master/deactivation-reasons', () => masterData.reasons()),
  plans: () => call('/api/superadmin/master/plans', () => masterData.plans()),
}

/** The feature catalogue, and the two maps over it. */
export const featureService = {
  catalogue: () => call('/api/superadmin/features', () => FEATURES),

  /** What each business type may use. */
  byType: () => call('/api/superadmin/features/by-type', () => TYPE_FEATURES),

  /** What each plan includes, per business type, with its limits. */
  matrix: () => call('/api/superadmin/features/matrix', () => PLAN_MATRIX),

  /** A business type's screens (the same setting as Type menu, which POSMAIN reads). */
  saveType: (type, features) => write(`/api/superadmin/features/types/${encodeURIComponent(type)}`, { features }, () => ({ saved: true, features }), 'PUT'),

  /** A plan's features, limits and whether it is offered. Applies to every business type. */
  savePlan: (code, body) => write(`/api/superadmin/features/plans/${encodeURIComponent(code)}`, body, () => ({ saved: true, audit: [] }), 'PUT'),

  /** Features a plan claims that its business type no longer allows. */
  orphans: (type, plan) => call(`/api/superadmin/features/orphans?type=${type}&plan=${plan}`,
    () => orphansFor(type, plan)),
}

/** The hardware register. */
export const deviceService = {
  list: () => call('/api/superadmin/devices', () => deviceData.all()),
  forClient: (id) => call(`/api/superadmin/clients/${id}/hardware`, () => deviceData.forClient(id)),
  history: (id) => call(`/api/superadmin/devices/${id}/history`, () => deviceData.history(id)),
  warrantyEnding: (days) => call(`/api/superadmin/devices/warranty?days=${days}`,
    () => deviceData.warrantyEnding(days)),

  save: (device) => write('/api/superadmin/devices', device,
    () => audited('device.save', device.id, 'Saved device', null, device.serial)),

  move: (id, to, reason) => write(`/api/superadmin/devices/${id}/status`, { to, reason },
    () => audited('device.status', id, `Device moved to ${to}`, null, to, reason)),
}

export const superAdminService = {
  /** The three KPI rows, each figure with its previous period. */
  overview: (range = '30d') => call(`/api/superadmin/overview?range=${range}`, () => mock.overview(range)),

  /** Everything that happened across the platform, newest first. */
  activity: (take = 12) => call(`/api/superadmin/activity?take=${take}`, () => mock.activity(take)),
}

export const clientService = {
  list: (query = {}) =>
    call(`/api/superadmin/clients?${new URLSearchParams(query)}`, () => mock.clients()),

  /**
   * Clients whose state needs a decision, with the reason.
   *
   * The reason travels with the row. A list of names under "requires
   * attention" tells nobody what to do about any of them.
   */
  needingAttention: () => call('/api/superadmin/clients/attention', () => mock.attention()),

  /** Counts by health band, and what puts a client in each. */
  health: () => call('/api/superadmin/clients/health', () => mock.health()),

  growth: (range = '30d') =>
    call(`/api/superadmin/clients/growth?range=${range}`, () => mock.growth(range)),
}

/**
 * One client, and the things that belong to it.
 *
 * Every read is scoped by client id here rather than in a screen. A filter
 * applied in a component is a filter someone can forget, and forgetting it
 * shows one client another client's devices.
 */
export const tenantService = {
  get: (id) => call(`/api/superadmin/clients/${id}`,
    () => mock.clients().find((c) => c.id === id) ?? null),

  branches: (id) => call(`/api/superadmin/clients/${id}/branches`,
    () => platformData.branches.filter((b) => b.clientId === id)),

  devices: (id) => call(`/api/superadmin/clients/${id}/devices`,
    () => platformData.devices.filter((d) => d.clientId === id)),

  users: (id) => call(`/api/superadmin/clients/${id}/users`,
    () => platformData.users.filter((u) => u.clientId === id)),

  usage: (id) => call(`/api/superadmin/clients/${id}/usage`,
    () => platformData.usageFor(id)),

  subscription: (id) => call(`/api/superadmin/clients/${id}/subscription`,
    () => platformData.subscriptions.find((s) => s.clientId === id) ?? null),

  issues: (id) => call(`/api/superadmin/clients/${id}/issues`,
    () => platformData.issues.filter((i) => i.clientId === id)),

  activity: (id) => call(`/api/superadmin/clients/${id}/activity`,
    () => platformData.audit.filter((a) => a.clientId === id).slice(0, 40)),

  transactions: (id) => call(`/api/superadmin/clients/${id}/transactions`,
    () => platformData.transactionsFor(id)),

  /**
   * Sensitive actions.
   *
   * Each returns the audit row it wrote, so a screen cannot report success
   * without something having been recorded.
   */
  suspend: (id, reason) => write(`/api/superadmin/clients/${id}/suspend`,
    { reason }, () => {
      demoStore.override(id, { status: 'suspended' })
      return audited('client.suspend', id, 'Suspended client', 'active', 'suspended', reason)
    }),

  activate: (id) => write(`/api/superadmin/clients/${id}/activate`, {},
    () => {
      demoStore.override(id, { status: 'active' })
      return audited('client.activate', id, 'Activated client', 'suspended', 'active')
    }),

  startSupportSession: (id, reason) => write(`/api/superadmin/clients/${id}/support-session`,
    { reason }, () => audited('support.session', id, 'Started support session', null, 'active', reason)),

  /**
   * Bring a deactivated client back.
   *
   * Separate from activate() because restoring is undoing a decision someone
   * made, and the audit should say which of the two happened.
   */
  restore: (id, reason) => write(`/api/superadmin/clients/${id}/restore`, { reason },
    () => {
      demoStore.override(id, { status: 'active' })
      return audited('client.restore', id, 'Restored client', 'suspended', 'active', reason)
    }),

  update: (id, payload) => write(`/api/superadmin/clients/${id}`, payload,
    () => {
      demoStore.override(id, { patch: payload })
      return audited('client.update', id, 'Updated client', 'previous values', 'new values')
    }),

  /* Provisioning persists: the new client appears in Clients and survives a reload. */
  create: (payload) => write('/api/superadmin/clients', payload,
    () => {
      const row = newClientRow(payload)
      demoStore.addClient(row)
      return { ...audited('client.create', row.id, 'Created client', null, 'created'), client: row }
    }),
}

export const platformService = {
  /** Each service, its status and the numbers behind that status. */
  health: () => call('/api/superadmin/platform/health', () => mock.platformHealth()),
}

/** Everything across every client. */
export const fleetService = {
  devices: (query = {}) =>
    call(`/api/superadmin/platform/devices?${new URLSearchParams(query)}`,
      () => platformData.devices),

  users: () => call('/api/superadmin/platform/users', () => ({ items: platformData.users, unreachable: [] })).then((d) => (Array.isArray(d) ? d : d.items)),

  usage: () => call('/api/superadmin/platform/usage', () => platformData.usage()),

  issues: () => call('/api/superadmin/support/issues', () => platformData.issues),
}

export const subscriptionService = {
  list: () => call('/api/superadmin/subscriptions', () => platformData.subscriptions),
  plans: () => call('/api/superadmin/subscriptions/plans', () => platformData.plans),
}

export const revenueService = {
  /**
   * SaaS revenue only.
   *
   * Client POS sales live on analyticsService and are never added to these —
   * they are different money, and the larger figure is not ours.
   */
  summary: () => call('/api/superadmin/revenue', () => {
    const subs = platformData.subscriptions.filter((s) => s.status === 'active')
    const mrrH = subs.reduce((n, s) => n + s.mrrH, 0)
    const paid = platformData.payments.filter((p) => p.status === 'paid')
    const pending = platformData.payments.filter((p) => p.status === 'pending')
    const failed = platformData.payments.filter((p) => p.status === 'failed')
    const refunded = platformData.payments.filter((p) => p.status === 'refunded')

    return {
      mrrH, arrH: mrrH * 12,
      collectedH: paid.reduce((n, p) => n + p.amountH, 0),
      outstandingH: pending.reduce((n, p) => n + p.amountH, 0),
      overdueH: failed.reduce((n, p) => n + p.amountH, 0),
      refundedH: refunded.reduce((n, p) => n + p.amountH, 0),
      previousMrrH: Math.round(mrrH * 0.924),
      byPlan: ['Basic', 'Pro', 'Enterprise'].map((plan) => ({
        plan,
        mrrH: subs.filter((s) => s.plan === plan).reduce((n, s) => n + s.mrrH, 0),
        clients: subs.filter((s) => s.plan === plan).length,
      })),
      byClient: subs.slice().sort((a, b) => b.mrrH - a.mrrH).slice(0, 25),
    }
  }),

  payments: () => call('/api/superadmin/revenue/payments', () => platformData.payments),
}

export const auditService = {
  /* Console actions taken in this browser come first, then the seeded history. */
  list: () => call('/api/superadmin/audit', () => [...demoStore.get().audit, ...platformData.audit]),

  /** One client's activity, in full detail. */
  forClient: (id) => call(`/api/superadmin/audit?clientId=${id}`,
    () => platformData.audit.filter((a) => a.clientId === id)),
}

/** Subscriptions that end soon, and what to do about them. */
export const expiryService = {
  list: (withinDays = 60) => call(`/api/superadmin/subscriptions/expiring?days=${withinDays}`,
    () => platformData.subscriptions
      .filter((s) => s.daysToRenewal <= withinDays)
      .sort((a, b) => a.daysToRenewal - b.daysToRenewal)
      .map((s) => {
        const c = mock.clients().find((x) => x.id === s.clientId)
        return {
          ...s, businessType: c?.businessType, poc: c?.poc, balanceH: c?.balanceH ?? 0,
          users: c?.users, devices: c?.devices, renewals: c?.renewals ?? 0,
          lastRenewedOn: c?.lastRenewedOn, clientStatus: c?.status,
        }
      })),

  renew: (id, days = 360) => write(`/api/superadmin/subscriptions/${id}/renew`, { days },
    () => {
      const ends = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)
      demoStore.override(id, { subscriptionEnds: ends, daysToRenewal: days, status: 'active' })
      return audited('subscription.renew', id, 'Renewed subscription', null, `${days} days`)
    }),

  cancel: (id, reason) => write(`/api/superadmin/subscriptions/${id}/cancel`, { reason },
    () => audited('subscription.cancel', id, 'Cancelled subscription', 'active', 'cancelled', reason)),
}

export const analyticsService = {
  /**
   * Client POS sales — what the clients sold.
   *
   * Not platform revenue. They are different money and are never summed.
   */
  clientSales: (range = '30d') =>
    call(`/api/superadmin/analytics/client-sales?range=${range}`, () => mock.clientSales(range)),

  /** SaaS revenue — what the platform earned in subscriptions. */
  platformRevenue: (range = '30d') =>
    call(`/api/superadmin/analytics/platform-revenue?range=${range}`, () => mock.platformRevenue(range)),

  /**
   * Global search.
   *
   * One entry point over seven kinds of record. The UI treats results as a flat
   * list carrying a `kind`, so adding branches or invoices later needs no
   * screen change.
   */
  /**
   * Global search across every record type.
   *
   * One flat list carrying a `kind`, capped per kind so one match-heavy type
   * cannot push the others off the end.
   */
  search: (q) => call(`/api/superadmin/search?q=${encodeURIComponent(q)}`, () => {
    const needle = (q ?? '').trim().toLowerCase()
    if (needle.length < 2) return []

    const hit = (s) => String(s ?? '').toLowerCase().includes(needle)
    const take = (arr, n = 4) => arr.slice(0, n)

    return [
      ...take(mock.clients().filter((c) => hit(c.name) || hit(c.id)).map((c) => ({
        kind: 'client', id: c.id, title: c.name,
        subtitle: `${c.plan} · ${c.region} · ${c.branches} branches`,
        to: `/superadmin/clients/${c.id}` }))),

      ...take(platformData.branches.filter((b) => hit(b.name) || hit(b.id)).map((b) => ({
        kind: 'branch', id: b.id, title: b.name,
        subtitle: `${b.clientName} · ${b.devices} devices`,
        to: `/superadmin/clients/${b.clientId}` }))),

      ...take(platformData.devices.filter((d) => hit(d.id) || hit(d.ip)).map((d) => ({
        kind: 'device', id: d.id, title: d.id,
        subtitle: `${d.clientName} · ${d.branchName} · ${d.status}`,
        to: `/superadmin/platform/devices` }))),

      ...take(platformData.users.filter((u) => hit(u.name)).map((u) => ({
        kind: 'user', id: u.id, title: u.name,
        subtitle: `${u.clientName} · ${u.role}`,
        to: `/superadmin/clients/${u.clientId}` }))),

      ...take(platformData.subscriptions.filter((s) => hit(s.id) || hit(s.clientName)).map((s) => ({
        kind: 'subscription', id: s.id, title: s.id,
        subtitle: `${s.clientName} · ${s.plan} · renews ${s.renewsOn}`,
        to: `/superadmin/subscriptions` }))),

      ...take(platformData.payments.filter((p) => hit(p.id) || hit(p.clientName)).map((p) => ({
        kind: 'invoice', id: p.id, title: p.id,
        subtitle: `${p.clientName} · ${p.status}`,
        to: `/superadmin/revenue/payments` }))),

      ...take(platformData.issues.filter((i) => hit(i.title) || hit(i.clientName) || hit(i.id)).map((i) => ({
        kind: 'issue', id: i.id, title: i.title,
        subtitle: `${i.clientName} · ${i.priority}`,
        to: `/superadmin/support` }))),

      ...take(platformData.audit.filter((a) => hit(a.label) || hit(a.clientName)).map((a) => ({
        kind: 'audit', id: a.id, title: a.label,
        subtitle: `${a.clientName} · ${new Date(a.at).toLocaleString()}`,
        to: `/superadmin/audit` }), 3)),
    ]
  }),
}

/* Ayn: health, performance, errors and activity (server only; the offline demo shows empty states). */
const emptyHours = () => Array.from({ length: 24 }, (_, i) => ({ hour: `${String(i).padStart(2, '0')}:00`, value: 0 }))
export const observability = {
  system: () => call('/api/superadmin/system', () => ({
    readAtUtc: new Date().toISOString(),
    app: { status: 'operational', environment: 'Demo', uptimeMinutes: 0, memoryMb: 0, clients: 0, clientsReachable: 0 },
    api: { status: 'operational', requests24h: 0, errors24h: 0, errorRatePct: 0, avgMs: 0, p95Ms: 0, maxMs: 0, slow24h: 0, slowThresholdMs: 1000, requestsByHour: emptyHours(), latencyByHour: emptyHours(), errorsByHour: emptyHours() },
    database: { status: 'operational', controlBytes: 0, totalBytes: 0, clients: [], unreachable: [], queries24h: 0, avgQueryMs: 0, slowQueries24h: 0, slowThresholdMs: 200, queriesByHour: emptyHours() },
    lastRead: null, lastWrite: null, lastLogin: null,
    logins: { succeeded24h: 0, failed24h: 0, byHour: emptyHours(), recent: [] },
  })),
  apiPerf: (hours = 24) => call(`/api/superadmin/perf/api?hours=${hours}`, () => ({ thresholdMs: 1000, routes: [], slow: [], unreachable: [] })),
  sqlPerf: (hours = 24) => call(`/api/superadmin/perf/sql?hours=${hours}`, () => ({ thresholdMs: 200, statements: [], slow: [], unreachable: [] })),
  errors: (params = {}) => call(`/api/superadmin/errors?${new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== ''))}`, () => ({ open: {}, items: [] })),
  resolveError: (id) => write(`/api/superadmin/errors/${id}/resolve`, {}, () => audited('error.resolve', null, 'Marked error as resolved', null, id)),
  uiEvents: (params = {}) => call(`/api/superadmin/ui-events?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`, () => []),
  clientActivity: (clientId) => call(`/api/superadmin/client-activity?take=150${clientId ? `&clientId=${clientId}` : ''}`, () => ({ items: [], unreachable: [] })),
  logins: (days = 7, clientId) => call(`/api/superadmin/logins?days=${days}${clientId ? `&clientId=${clientId}` : ''}`, () => ({ items: [], unreachable: [] })),
  activityAnalytics: (days = 30, clientId) => call(`/api/superadmin/analytics/activity?days=${days}${clientId ? `&clientId=${clientId}` : ''}`, () => ({
    totals: { logins: 0, failedLogins: 0, sales: 0, salesH: 0, activeUsers: 0, activeClients: 0, clients: 0 },
    daily: [], hoursOfDay: [], perClient: [], topUsers: [], modules: [], unreachable: [],
  })),
  createDatabase: (name) => write('/api/superadmin/databases', { name }, () => ({ ok: true, database: name || 'ayn_demo', host: 'localhost', port: 5432, user: 'demo' })),
}

/* Ayn round 3: load, trends, failures, order speed, sessions, user status, ZATCA, revenue, devices, search. */
const noData = (extra = {}) => () => ({ items: [], unreachable: [], ...extra })
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '')).toString()
Object.assign(observability, {
  find: (q) => call(`/api/superadmin/find?q=${encodeURIComponent(q)}`, () => ({ groups: [] })),
  server: () => call('/api/superadmin/server', () => ({ now: {}, hourly: { today: [], yesterday: [], lastWeek: [] }, summary: { today: {}, yesterday: {}, lastWeek: {} } })),
  trends: (clientId, days = 30) => call(`/api/superadmin/trends?${qs({ clientId, days })}`, () => ({ metrics: {}, perClient: [], unreachable: [] })),
  failures: (clientId, days = 7) => call(`/api/superadmin/clients/${clientId}/failures?days=${days}`, () => ({ groups: [], voids: [], voidReasons: [], voidsBy: [], totals: {}, unreachable: [] })),
  orderSpeed: (clientId, days = 1) => call(clientId ? `/api/superadmin/clients/${clientId}/orders/speed?days=${days}` : `/api/superadmin/orders/speed?days=${days}`,
    () => ({ orders: 0, perHour: 0, stages: {}, perHourSeries: [], list: [], unreachable: [] })),
  orderCalls: (clientId, invoiceNo) => call(`/api/superadmin/clients/${clientId}/orders/${invoiceNo}/calls`, () => ({ calls: [], events: [] })),
  sessions: (clientId, days = 14) => call(`/api/superadmin/sessions?${qs({ clientId, days })}`, noData({ openNow: 0, withDiscrepancy: 0, avgMinutesOpen: 0 })),
  userLogins: (clientId, userId, days = 90) => call(`/api/superadmin/clients/${clientId}/users/${userId}/logins?days=${days}`, () => ({ items: [], total: 0, succeeded: 0, failed: 0 })),
  dataCounts: (clientId) => call(`/api/superadmin/clients/${clientId}/data-counts`, () => ({})),
  typeMenus: () => call('/api/superadmin/type-menu', () => []),
  saveTypeMenu: (body) => write('/api/superadmin/type-menu', body, () => ({ ok: true })),
  clearData: (clientId, body) => write(`/api/superadmin/clients/${clientId}/clear-data`, body, () => ({ ok: true, cleared: [] })),
  /** Ayn → Client → Business information: current values (with a version) and saving with the changes audited. */
  business: (clientId) => call(`/api/superadmin/clients/${clientId}/business`, () => ({ values: {}, version: '0', fields: [] })),
  saveBusiness: (clientId, version, values, reason) => write(`/api/superadmin/clients/${clientId}/business`, { version, values, reason }, () => ({ saved: true, changes: [] }), 'PUT'),
  setUserSignIn: (clientId, userId, body) => write(`/api/superadmin/clients/${clientId}/users/${userId}/sign-in`, body, () => ({ ok: true })),
  setUserStatus: (clientId, userId, active, reason) => write(`/api/superadmin/clients/${clientId}/users/${userId}/status`, { active, reason },
    () => audited(active ? 'user.activate' : 'user.deactivate', clientId, active ? 'Activated user' : 'Deactivated user', null, null, reason)),
  zatcaFleet: () => call('/api/superadmin/zatca/clients', noData({ totals: {} })),
  /* ZATCA phase 2 for one client (the same handlers the client uses, run in its database). */
  zatcaOverview: (clientId) => call(`/api/superadmin/clients/${clientId}/zatca`, () => null),
  zatcaSaveProfile: (clientId, profile, optedOut) => write(`/api/superadmin/clients/${clientId}/zatca/profile`, { profile, optedOut }, () => null, 'PUT'),
  zatcaSaveUnit: (clientId, branchId, body) => write(`/api/superadmin/clients/${clientId}/zatca/units/${branchId}`, body, () => null, 'PUT'),
  zatcaConnect: (clientId, branchId, otp) => write(`/api/superadmin/clients/${clientId}/zatca/units/${branchId}/connect`, { otp: otp || null }, () => null),
  zatcaTest: (clientId, branchId) => write(`/api/superadmin/clients/${clientId}/zatca/units/${branchId}/test`, {}, () => null),
  zatcaReset: (clientId, branchId) => write(`/api/superadmin/clients/${clientId}/zatca/units/${branchId}/reset`, {}, () => null),
  zatcaDocuments: (clientId, q = {}) => call(`/api/superadmin/clients/${clientId}/zatca/documents?${qs(q)}`, noData()),
  zatcaDocument: (clientId, docId) => call(`/api/superadmin/clients/${clientId}/zatca/documents/${docId}`, () => null),
  zatcaSend: (clientId, docId) => write(`/api/superadmin/clients/${clientId}/zatca/documents/${docId}/send`, {}, () => null),
  zatcaSendAll: (clientId, branchId) => write(`/api/superadmin/clients/${clientId}/zatca/documents/send-all`, { branchId: branchId || null }, () => null),
  zatcaLogs: (clientId, q = {}) => call(`/api/superadmin/clients/${clientId}/zatca/logs?${qs(q)}`, noData()),
  zatcaLog: (clientId, logId) => call(`/api/superadmin/clients/${clientId}/zatca/logs/${logId}`, () => null),
  zatcaInvoices: (clientId, q) => call(`/api/superadmin/clients/${clientId}/zatca/invoices?${qs({ q, take: 100 })}`, noData()),
  revenue: () => call('/api/superadmin/revenue', () => null),
  payments: (clientId) => call(`/api/superadmin/revenue/payments?${qs({ clientId })}`, () => []),
  recordPayment: (body) => write('/api/superadmin/revenue/payments', body, () => ({ ok: true })),
  devices: () => call('/api/superadmin/platform/devices', noData()),
})
Object.assign(observability, {
  admins: () => call('/api/superadmin/admins', () => []),
  createAdmin: (body) => write('/api/superadmin/admins', body, () => ({ ok: true, temporaryPassword: 'demo' })),
  setAdminStatus: (id, active, reason) => write(`/api/superadmin/admins/${id}/status`, { active, reason }, () => ({ ok: true })),
})

Object.assign(observability, {
  /** Today (Riyadh day): who signed in and a feed of sign-ins, orders, new users, errors and messages. */
  /** Silent device health reports (every till, phone and browser) and asking one for a fresh report. */
  deviceHealth: (q = {}) => call(`/api/superadmin/devices/health?${qs(q)}`, () => []),
  pingDevice: (clientId, deviceId) => write(`/api/superadmin/devices/${clientId}/${encodeURIComponent(deviceId)}/ping`, {}, () => ({ asked: true })),
  today: (clientId) => call(`/api/superadmin/today${clientId ? `?clientId=${clientId}` : ''}`, () => ({ day: new Date().toISOString().slice(0, 10), totals: {}, logins: [], feed: [] })),
  serverDetails: () => call('/api/superadmin/server/details', () => ({ at: new Date().toISOString(), name: 'demo-server', environment: 'demo', provider: { name: 'Demo (no server)', fromMetadata: false }, machine: { cpuCores: 2, memoryTotalBytes: 4e9, diskTotalBytes: 4e10, diskFreeBytes: 3e10, os: 'Ubuntu 22.04 LTS' }, software: { api: 'dev', dotnet: '.NET 8', database: 'PostgreSQL 16' }, addresses: {} })),
  pulse: (clientId) => call(`/api/superadmin/pulse${clientId ? `?clientId=${clientId}` : ''}`, () => ({ at: new Date().toISOString(), load: { cpuPct: 0, memoryPct: 0, diskUsedPct: 0 }, ordersToday: 0, salesTodayH: 0, usersSignedInToday: 0, failedSignInsToday: 0, openSessions: 0, critical: [], clients: [] })),
})

Object.assign(observability, {
  editAdmin: (id, body) => write(`/api/superadmin/admins/${id}`, body, () => ({ ok: true, changed: Object.keys(body) }), 'PUT'),
  makeAdminOwner: (id) => write(`/api/superadmin/admins/${id}/make-owner`, {}, () => ({ ok: true })),
  resetAdminTwoFactor: (id) => write(`/api/superadmin/admins/${id}/reset-2fa`, {}, () => ({ ok: true })),
  setAdminExpiry: (id, expiresOn) => write(`/api/superadmin/admins/${id}/expiry`, { expiresOn }, () => ({ ok: true })),
  emailInUse: (email) => call(`/api/superadmin/emails/check?email=${encodeURIComponent(email)}`, () => ({ inUse: false })),
  checkup: () => call('/api/superadmin/checkup', () => ({ at: new Date().toISOString(), totals: { pass: 0, warn: 0, fail: 0 }, checks: [] })),
  calendar: (month, clientId) => call(`/api/superadmin/calendar?${qs({ month, clientId })}`, () => ({ month, days: [] })),
})
/** The client's logo as an image address (served with the admin token by the API). */
export const clientLogoUrl = (id) => `/api/sa/clients/${id}/logo`

Object.assign(observability, {
  messages: (q = {}) => call(`/api/superadmin/messages?${qs(q)}`, () => ({ totals: { email: {}, sms: {}, all: {} }, perClient: [], byEvent: [], items: [] })),
  messagingDefault: () => call('/api/superadmin/messaging/default', () => ({})),
  saveMessagingDefault: (body) => write('/api/superadmin/messaging/default', body, () => ({ ok: true }), 'PUT'),
  testMessagingDefault: (body) => write('/api/superadmin/messaging/default/test', body, () => []),
  clientMessaging: (id) => call(`/api/superadmin/clients/${id}/messaging`, () => ({ profile: {}, hasDefault: false })),
  saveClientMessaging: (id, body) => write(`/api/superadmin/clients/${id}/messaging`, body, () => ({ ok: true }), 'PUT'),
  testClientMessaging: (id, body) => write(`/api/superadmin/clients/${id}/messaging/test`, body, () => []),
})

/* Ayn → Administrators → Email reports: the platform summary emailed on a schedule. */
Object.assign(observability, {
  reportSchedules: () => call('/api/superadmin/reports', () => []),
  saveReportSchedule: (id, body) => write(id ? `/api/superadmin/reports/${id}` : '/api/superadmin/reports', body, () => ({ id: Date.now(), ...body }), id ? 'PUT' : 'POST'),
  deleteReportSchedule: (id) => write(`/api/superadmin/reports/${id}`, null, () => null, 'DELETE'),
  sendReportNow: (id) => write(`/api/superadmin/reports/${id}/send`, {}, () => ({ sent: 1, failed: [] })),
  reportPreview: (hours, sections) => call(`/api/superadmin/reports/preview?hours=${hours}${sections ? `&sections=${sections.join(',')}` : ''}`, () => ({ subject: 'Preview', html: '<p>Preview needs the server.</p>' })),
})

/* Ayn → Administrators → Backups: every database copied off the server on a schedule, plus the daily summary. */
Object.assign(observability, {
  backups: () => call('/api/superadmin/backups', () => ({ supported: false, message: 'Backups need the server.' })),
  saveBackupPlan: (body) => write('/api/superadmin/backups/plan', body, () => null, 'PUT'),
  saveBackupTarget: (id, body) => write(id ? `/api/superadmin/backups/targets/${id}` : '/api/superadmin/backups/targets', body, () => ({ id: Date.now() }), id ? 'PUT' : 'POST'),
  deleteBackupTarget: (id) => write(`/api/superadmin/backups/targets/${id}`, null, () => null, 'DELETE'),
  testBackupTarget: (id) => write(`/api/superadmin/backups/targets/${id}/test`, {}, () => ({ ok: false, steps: ['Needs the server.'] })),
  runBackup: () => write('/api/superadmin/backups/run', {}, () => ({ runId: 0 })),
  backupRun: (id) => call(`/api/superadmin/backups/runs/${id}`, () => ({ run: {}, files: [] })),
  backupSummary: () => call('/api/superadmin/backups/summary', () => ({ subject: 'Preview', html: '<p>Preview needs the server.</p>' })),
  sendBackupSummary: () => write('/api/superadmin/backups/summary/send', {}, () => ({ sent: 0, failed: ['Needs the server.'] })),
  restoreCheck: (targetId, database) => write('/api/superadmin/backups/restore-check', { targetId, database }, () => ({ ok: false, steps: ['Needs the server.'] })),
})

/* Ayn → Settings → Client notifications: platform-wide choices that apply to every client. */
Object.assign(observability, {
  platformNotifications: () => call('/api/superadmin/settings/notifications', () => ({ smsEvents: ['signup_code', 'login_otp', 'forgot_password'] })),
  savePlatformNotifications: (body) => write('/api/superadmin/settings/notifications', body, () => body, 'PUT'),
  reportSections: () => call('/api/superadmin/reports/sections', () => []),
})

/* Ayn → Settings → QR code, and the server's outbound IP for SMS gateways with an IP whitelist. */
Object.assign(observability, {
  qrSetting: () => call('/api/superadmin/settings/qr', () => ({ widthPx: null, heightPx: null, min: 120, max: 560, defaults: { paper58: 256, paper80: 304 } })),
  saveQrSetting: (body) => write('/api/superadmin/settings/qr', body, () => body, 'PUT'),
  outboundIp: () => call('/api/superadmin/settings/outbound-ip', () => ({ ip: null })),
})

/* Ayn → Settings → AI: the Anthropic key used to read menu photos (kept encrypted on the server; only its last 4 shown). */
Object.assign(observability, {
  aiSetting: () => call('/api/superadmin/settings/ai', () => ({ keySet: false, model: 'claude-sonnet-5-5', defaultModel: 'claude-sonnet-5-5' })),
  saveAiSetting: (body) => write('/api/superadmin/settings/ai', body, () => ({ keySet: !!body.apiKey, model: body.model }), 'PUT'),
})

/* AI menu import: platform settings and pricing, dashboard, upload table and detail, each client's settings and imports,
   menu deletion with an emailed code. Every limit is enforced on the server; these only send and fetch. */
const q = (o) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o ?? {})) if (v !== undefined && v !== null && v !== '') p.set(k, v); const t = p.toString(); return t ? `?${t}` : '' }
const noAi = () => { throw new Error('AI menu import needs the server (offline demo).') }
export const aiMenu = {
  config: () => call('/api/superadmin/ai-menu/config', noAi),
  saveConfig: (body) => write('/api/superadmin/ai-menu/config', body, noAi, 'PUT'),
  savePricing: (body) => write('/api/superadmin/ai-menu/pricing', body, noAi, 'PUT'),
  stats: (f) => call(`/api/superadmin/ai-menu/stats${q(f)}`, noAi),
  uploads: (f) => call(`/api/superadmin/ai-menu/uploads${q(f)}`, noAi),
  detail: (clientId, uploadId) => call(`/api/superadmin/ai-menu/clients/${clientId}/uploads/${uploadId}`, noAi),
  filePath: (clientId, uploadId) => `/api/sa/ai-menu/clients/${clientId}/uploads/${uploadId}/file`,
  rerun: (clientId, uploadId) => write(`/api/superadmin/ai-menu/clients/${clientId}/uploads/${uploadId}/rerun`, {}, noAi),
  actualCost: (clientId, uploadId, actualCostUsd) => write(`/api/superadmin/ai-menu/clients/${clientId}/uploads/${uploadId}/actual-cost`, { actualCostUsd }, noAi, 'PUT'),
  client: (clientId) => call(`/api/superadmin/ai-menu/clients/${clientId}`, noAi),
  saveClient: (clientId, body) => write(`/api/superadmin/ai-menu/clients/${clientId}`, body, noAi, 'PUT'),
  upload: (clientId, body) => write(`/api/superadmin/ai-menu/clients/${clientId}/uploads`, body, noAi),
  rows: (clientId, body) => write(`/api/superadmin/ai-menu/clients/${clientId}/batches`, body, noAi),
  batch: (clientId, batchId) => request('GET', `/api/sa/ai-menu/clients/${clientId}/batches/${batchId}`),
  confirm: (clientId, batchId, body) => write(`/api/superadmin/ai-menu/clients/${clientId}/batches/${batchId}/confirm`, body, noAi),
  retry: (clientId, batchId) => write(`/api/superadmin/ai-menu/clients/${clientId}/batches/${batchId}/retry`, {}, noAi),
  menuSummary: (clientId, branchId) => request('GET', `/api/sa/ai-menu/clients/${clientId}/menu/summary${q({ branchId })}`),
  deleteCode: (clientId, branchId) => write(`/api/superadmin/ai-menu/clients/${clientId}/menu/delete/otp`, { branchId }, noAi),
  deleteMenu: (clientId, body) => write(`/api/superadmin/ai-menu/clients/${clientId}/menu/delete`, body, noAi),
}

/* Subscriptions with Moyasar: settings and keys, plans and prices, coupons, every client's subscription, reminders.
   Prices and payments are decided and checked on the server. */
const noBilling = () => { throw new Error('Billing needs the server (offline demo).') }
export const billing = {
  /* Cancelling: the policy (with worked examples), the cancellations and their refunds. */
  cancelPolicy: () => call('/api/superadmin/billing/cancellation-policy', noBilling),
  saveCancelPolicy: (policy) => write('/api/superadmin/billing/cancellation-policy', policy, noBilling, 'PUT'),
  cancellations: () => call('/api/superadmin/billing/cancellations', noBilling),
  sendRefund: (id) => write(`/api/superadmin/billing/refunds/${id}/send`, {}, noBilling),
  rejectRefund: (id, note) => write(`/api/superadmin/billing/refunds/${id}/reject`, { note }, noBilling),
  manualRefund: (id, note) => write(`/api/superadmin/billing/refunds/${id}/manual`, { note }, noBilling),
  settings: () => call('/api/superadmin/billing/settings', noBilling),
  saveSettings: (body) => write('/api/superadmin/billing/settings', body, noBilling, 'PUT'),
  plans: () => call('/api/superadmin/billing/plans', noBilling),
  savePlan: (code, body) => write(`/api/superadmin/billing/plans/${encodeURIComponent(code)}`, body, noBilling, 'PUT'),
  createPlan: (body) => write('/api/superadmin/billing/plans', body, noBilling),
  coupons: () => call('/api/superadmin/billing/coupons', noBilling),
  createCoupon: (body) => write('/api/superadmin/billing/coupons', body, noBilling),
  saveCoupon: (code, body) => write(`/api/superadmin/billing/coupons/${encodeURIComponent(code)}`, body, noBilling, 'PUT'),
  overview: () => call('/api/superadmin/billing/overview', noBilling),
  invoices: (f) => call(`/api/superadmin/billing/invoices${q(f)}`, noBilling),
  client: (id) => call(`/api/superadmin/billing/clients/${id}`, noBilling),
  discount: (id, body) => write(`/api/superadmin/billing/clients/${id}/discount`, body, noBilling, 'PUT'),
  extraDays: (id, body) => write(`/api/superadmin/billing/clients/${id}/extra-days`, body, noBilling),
  setPlan: (id, body) => write(`/api/superadmin/billing/clients/${id}/plan`, body, noBilling),
  verify: (id, invoiceId) => write(`/api/superadmin/billing/clients/${id}/invoices/${invoiceId}/verify`, {}, noBilling),
  reminders: () => call('/api/superadmin/billing/reminders', noBilling),
  createRule: (body) => write('/api/superadmin/billing/reminders', body, noBilling),
  saveRule: (id, body) => write(`/api/superadmin/billing/reminders/${id}`, body, noBilling, 'PUT'),
  reminderLog: (clientId) => call(`/api/superadmin/billing/reminders/log${q({ clientId })}`, noBilling),
  runReminders: () => write('/api/superadmin/billing/reminders/run', {}, noBilling),
  testConnection: () => write('/api/superadmin/billing/test-connection', {}, noBilling),
  timeline: (invoiceId) => call(`/api/superadmin/billing/invoices/${invoiceId}/timeline`, noBilling),
  events: (f) => call(`/api/superadmin/billing/events${q(f)}`, noBilling),
  report: (days) => call(`/api/superadmin/billing/report${q({ days })}`, noBilling),
}

/** The terms of use: versions, a draft to edit, publishing, who accepted. */
const noLegal = () => { throw new Error('The terms of use need the server (offline demo).') }
export const legal = {
  versions: () => call('/api/superadmin/legal', noLegal),
  get: (id) => call(`/api/superadmin/legal/${id}`, noLegal),
  newDraft: () => write('/api/superadmin/legal', {}, noLegal),
  save: (id, body) => write(`/api/superadmin/legal/${id}`, body, noLegal, 'PUT'),
  publish: (id, body) => write(`/api/superadmin/legal/${id}/publish`, body, noLegal),
  remove: (id) => write(`/api/superadmin/legal/${id}`, undefined, noLegal, 'DELETE'),
  acceptances: (id) => call(`/api/superadmin/legal/${id}/acceptances`, noLegal),
}
