import { demoStore } from '../../lib/demoStore'

/**
 * Platform data for development.
 *
 * Figures roughly match the brief's examples so the screens can be judged
 * against it. The awkward cases are deliberate: clients that are failing in
 * different ways, and one service degraded rather than down — a health panel
 * where everything is green has never been tested.
 */

const day = (n) => new Date(Date.now() + n * 864e5)
const iso = (n) => day(n).toISOString()
const dateOnly = (n) => iso(n).slice(0, 10)

/* Business types, because a laundry and a restaurant are run differently and
   the platform is asked to report on them separately. */
export const BUSINESS_TYPES = [
  'Laundry', 'Retail Shop', 'Restaurant', 'Barber Shop', 'Grocery',
  'Pharmacy', 'Cafe', 'Car Wash', 'Bakery',
]

export const PAYMENT_METHODS = ['Cash', 'Mada', 'Bank transfer', 'Apple Pay', 'STC Pay', 'Visa', 'Mastercard']

const INDUSTRIES = BUSINESS_TYPES
const REGIONS = ['Riyadh', 'Jeddah', 'Dammam', 'Khobar', 'Tabuk', 'Abha']
const PLANS = ['Basic', 'Pro', 'Enterprise']

/* One row per client, with everything the health rules read. */
const clients = Array.from({ length: 248 }, (_, i) => {
  const plan = PLANS[i % 3]
  const region = REGIONS[i % REGIONS.length]

  /* A spread of states rather than a uniform healthy platform. */
  const status = i < 221 ? 'active' : i < 239 ? 'trial' : 'suspended'
  const devices = plan === 'Enterprise' ? 12 + (i % 36) : plan === 'Pro' ? 4 + (i % 14) : 1 + (i % 3)
  const offline = i % 17 === 0 ? Math.min(devices, 4) : i % 5 === 0 ? 1 : 0
  const daysSinceActivity = i % 29 === 0 ? 9 : i % 13 === 0 ? 3 : 0
  const daysToRenewal = i % 19 === 0 ? 6 : 40 + (i % 300)
  const apiErrorRate = i % 23 === 0 ? 4.8 : 0.2
  const paymentOverdue = i % 31 === 0

  return {
    id: `CL-${String(124 + i).padStart(5, '0')}`,
    name: [`ABC Laundry`, `XYZ Barber`, `Najd Grocery`, `Rawdah Pharmacy`,
           `Qahwa House`, `Sufra Restaurant`][i % 6] + (i > 5 ? ` ${Math.floor(i / 6) + 1}` : ''),
    nameAr: 'عميل',
    plan, region, industry: INDUSTRIES[i % INDUSTRIES.length], status,
    branches: plan === 'Enterprise' ? 4 + (i % 10) : plan === 'Pro' ? 2 + (i % 3) : 1,
    devices, devicesOnline: devices - offline,
    users: plan === 'Enterprise' ? 40 + (i % 60) : plan === 'Pro' ? 10 + (i % 24) : 3 + (i % 6),
    transactions: 400 + ((i * 137) % 24_000),
    salesH: (50_000 + ((i * 9173) % 1_800_000)) * 100,
    mrrH: (plan === 'Enterprise' ? 2400 : plan === 'Pro' ? 900 : 350) * 100,
    createdOn: dateOnly(-(30 + (i * 3) % 900)),
    subscriptionEnds: dateOnly(daysToRenewal),
    daysToRenewal, daysSinceActivity, apiErrorRate, paymentOverdue,
    businessType: BUSINESS_TYPES[i % BUSINESS_TYPES.length],

    /* The person to call, in full — a name with no username or role is not
       enough to act on when something is wrong. */
    poc: {
      name: ['Khalid Al Harbi', 'Sara Al Ghamdi', 'Omar Al Qahtani', 'Faisal Al Otaibi',
             'Noura Al Dosari', 'Majed Al Anazi'][i % 6],
      username: ['khalid', 'sara', 'omar', 'faisal', 'noura', 'majed'][i % 6],
      mobile: `05${String(51110001 + i).padStart(8, '0')}`,
      email: `poc${i}@example.sa`,
      role: i % 7 === 0 ? 'Finance' : i % 3 === 0 ? 'Operations' : 'Owner',
      status: i % 19 === 0 ? 'suspended' : 'active',
      lastLoginAt: iso(-(i % 8) * 0.04),
    },

    /* Money the client owes the platform. Shown before deactivation, because
       cutting off someone who has paid is a different mistake from cutting off
       someone who has not. */
    balanceH: i % 31 === 0 ? (2000 + (i * 97) % 9000) * 100 : 0,

    paymentMethods: ['Cash', 'Mada', ...(i % 3 === 0 ? ['Apple Pay'] : []),
                     ...(i % 4 === 0 ? ['STC Pay'] : []), ...(i % 5 === 0 ? ['Bank transfer'] : [])],
    vatRate: 15,
    crNumber: `10${String(10000000 + i).slice(0, 8)}`,

    /* The journey, as dates. A timeline drawn from these rather than invented
       so it can never disagree with the rest of the record. */
    /* Who did what, because "when was this activated" is always followed by
       "and who did it". */
    registeredBy: ['Platform admin', 'Ops admin', 'Self-service'][i % 3],
    activatedBy: i % 5 === 0 ? null : ['Platform admin', 'Ops admin'][i % 2],
    isTrial: i >= 221 && i < 239,
    trialDays: 15,

    firstLoginOn: dateOnly(-(28 + (i * 3) % 890)),
    lastRenewedOn: i % 3 === 0 ? dateOnly(-(30 + i % 200)) : null,
    renewals: i % 3 === 0 ? 1 + (i % 3) : 0,

    lastLoginAt: daysSinceActivity ? iso(-daysSinceActivity) : iso(-(i % 8) * 0.04),
    lastTransactionAt: daysSinceActivity ? iso(-daysSinceActivity) : iso(-(i % 6) * 0.05),
    storageGb: 2 + (i % 44),
  }
})

/*
  Health, from what can be measured.
 
  Every band is the result of a stated rule, and each client carries the rules
  it failed. A score with no explanation cannot be argued with or acted on —
  and "why is this client critical" is the first question anyone asks.
*/
const RULES = [
  { key: 'suspended', label: 'Subscription suspended', weight: 'critical',
    test: (c) => c.status === 'suspended' },
  { key: 'payment', label: 'Payment overdue', weight: 'critical',
    test: (c) => c.paymentOverdue },
  { key: 'no_activity', label: 'No activity for 7 days or more', weight: 'critical',
    test: (c) => c.daysSinceActivity >= 7 },
  { key: 'devices_offline', label: 'Several POS devices offline', weight: 'attention',
    test: (c) => c.devices - c.devicesOnline >= 3 },
  { key: 'expiring', label: 'Subscription expires within 14 days', weight: 'attention',
    test: (c) => c.daysToRenewal <= 14 },
  { key: 'api_errors', label: 'API error rate above 2%', weight: 'attention',
    test: (c) => c.apiErrorRate > 2 },
  { key: 'quiet', label: 'No activity for 2 to 6 days', weight: 'attention',
    test: (c) => c.daysSinceActivity >= 2 && c.daysSinceActivity < 7 },
]

export function evaluate(client) {
  const failed = RULES.filter((r) => r.test(client))
  const band = failed.some((r) => r.weight === 'critical') ? 'critical'
    : failed.length ? 'attention'
    : client.status === 'trial' ? 'healthy' : 'healthy'

  return { band, reasons: failed.map((r) => r.label), rules: failed.map((r) => r.key) }
}

const withHealth = clients.map((c) => ({ ...c, health: evaluate(c) }))

const series = (points, base, spread, step) =>
  Array.from({ length: points }, (_, i) => ({
    label: step === 'month'
      ? day(-(points - 1 - i) * 30).toLocaleString('en', { month: 'short' })
      : dateOnly(-(points - 1 - i)).slice(5),
    date: dateOnly(-(points - 1 - i) * (step === 'month' ? 30 : 1)),
    value: Math.round(base + Math.sin(i / 3) * spread + (i / points) * spread * 2 + Math.random() * spread * 0.4),
  }))

/* Today and yesterday are single points, not windows — a chart of one day is
   the day's hours, and a comparison of one day is the day before. */
const RANGE = { today: 1, yesterday: 1, '7d': 7, '30d': 30, '90d': 90, '12m': 12 }

/* The seeded platform plus whatever the console changed (lib/demoStore.js). */
const live = () => demoStore.applyTo(withHealth).map((c) => (c.__created ? { ...c, health: evaluate(c) } : c))

export const mock = {
  clients: () => live(),

  overview: () => {
    const active = withHealth.filter((c) => c.status === 'active')
    const online = withHealth.reduce((n, c) => n + c.devicesOnline, 0)
    const devices = withHealth.reduce((n, c) => n + c.devices, 0)

    return {
      /* Each figure carries its own previous period, so a card never has to
         compute a comparison from two unrelated calls. */
      clients: { total: withHealth.length, previous: 232 },
      active: { total: active.length, previous: 208 },
      trial: { total: withHealth.filter((c) => c.status === 'trial').length, previous: 21 },
      suspended: { total: withHealth.filter((c) => c.status === 'suspended').length, previous: 7 },

      devices: { total: devices, previous: Math.round(devices * 0.94) },
      devicesOnline: { total: online, previous: Math.round(online * 0.96) },
      transactions: { total: 184_620, previous: 171_400 },
      clientSalesH: { total: 842_000_000, previous: 774_000_000 },

      mrrH: { total: 18_500_000, previous: 17_200_000 },
      expiring: { total: withHealth.filter((c) => c.daysToRenewal <= 14).length, previous: 11 },
      uptime: { total: 99.97, previous: 99.92 },
      openIssues: { total: 7, previous: 12 },
    }
  },

  clientSales: (range = '30d') => {
    const n = RANGE[range] ?? 30
    const step = range === '12m' ? 'month' : 'day'
    const volume = series(n, 4_200, 900, step)

    return {
      /* Three measures over one axis, because average ticket is only
         meaningful beside the two figures it comes from. */
      volume,
      value: volume.map((p) => ({ ...p, value: p.value * (180 + Math.round(Math.random() * 60)) })),
      averageTicketH: volume.map((p) => ({ ...p, value: 18_000 + Math.round(Math.random() * 6_000) })),
    }
  },

  platformRevenue: (range = '30d') => {
    const n = range === '12m' ? 12 : RANGE[range] ?? 30
    const step = range === '12m' ? 'month' : 'day'

    return {
      mrr: series(n, 165_000_00, 8_000_00, step),
      newMrrH: 1_240_000,
      churnedMrrH: 310_000,
      /* Net is what actually moved, and it is the number people quote. */
      netMrrH: 930_000,
    }
  },

  growth: (range = '30d') => {
    const n = RANGE[range] ?? 30
    const step = range === '12m' ? 'month' : 'day'
    const created = series(n, 3, 2, step)

    return {
      series: created.map((p, i) => ({
        ...p,
        created: Math.max(0, p.value),
        activated: Math.max(0, p.value - (i % 3 === 0 ? 1 : 0)),
        churned: i % 4 === 0 ? 1 : 0,
        suspended: i % 7 === 0 ? 1 : 0,
      })),
      totals: { created: 34, activated: 29, churned: 6, suspended: 4, net: 28 },
    }
  },

  health: () => {
    const counts = { healthy: 0, attention: 0, critical: 0, inactive: 0 }

    for (const c of withHealth) {
      if (c.status === 'suspended') counts.inactive += 1
      else counts[c.health.band] += 1
    }

    /* The rules are returned with the counts, so the screen can explain each
       band rather than asserting it. */
    return { counts, rules: RULES.map(({ key, label, weight }) => ({ key, label, weight })) }
  },

  attention: () =>
    withHealth
      .filter((c) => c.health.reasons.length > 0)
      .sort((a, b) => (a.health.band === 'critical' ? -1 : 1) - (b.health.band === 'critical' ? -1 : 1))
      .slice(0, 8)
      .map((c) => ({
        id: c.id, name: c.name, plan: c.plan,
        issue: c.health.reasons[0],
        otherIssues: c.health.reasons.slice(1),
        priority: c.health.band === 'critical' ? 'high' : 'medium',
      })),

  platformHealth: () => ({
    services: [
      { key: 'api', label: 'API', status: 'operational', uptime: 99.98, latencyMs: 84, errorRate: 0.12 },
      { key: 'database', label: 'Database', status: 'operational', uptime: 99.99, latencyMs: 11, errorRate: 0.01 },
      { key: 'auth', label: 'Authentication', status: 'operational', uptime: 100, latencyMs: 62, errorRate: 0.04 },
      /* Degraded, not down — the state a panel of green lights never shows. */
      { key: 'pos', label: 'POS connectivity', status: 'degraded', uptime: 99.4, latencyMs: 210, errorRate: 1.9 },
      { key: 'jobs', label: 'Background jobs', status: 'operational', uptime: 99.9, latencyMs: null, errorRate: 0.3 },
      { key: 'notifications', label: 'Notifications', status: 'operational', uptime: 99.95, latencyMs: 130, errorRate: 0.2 },
    ],
    metrics: {
      apiResponseMs: 84, apiResponsePreviousMs: 96,
      errorRatePct: 0.12, errorRatePreviousPct: 0.21,
      failedJobs: 3, failedJobsPrevious: 11,
      lastBackupAt: iso(-0.25),
    },
  }),

  activity: (take = 12) => {
    const events = [
      ['pos_registered', 'POS registered'],
      ['subscription_renewed', 'Subscription renewed'],
      ['branch_created', 'Branch created'],
      ['device_offline', 'Device offline'],
      ['user_created', 'User created'],
      ['plan_upgraded', 'Plan upgraded'],
      ['payment_failed', 'Payment failed'],
      ['client_created', 'Client created'],
    ]

    return Array.from({ length: take }, (_, i) => {
      const [kind, label] = events[i % events.length]
      const c = withHealth[(i * 7) % withHealth.length]

      return {
        id: `ev_${i}`, at: iso(-(i * 0.006)), kind, label,
        clientId: c.id, clientName: c.name,
        detail: kind === 'device_offline' ? 'POS-003 at Olaya'
              : kind === 'pos_registered' ? 'SUNMI V2'
              : kind === 'payment_failed' ? 'Card declined' : null,
        severity: kind === 'payment_failed' || kind === 'device_offline' ? 'warning' : 'info',
      }
    })
  },

  search: (q) => {
    const needle = (q ?? '').trim().toLowerCase()
    if (needle.length < 2) return []

    const hits = []

    for (const c of withHealth) {
      if (c.name.toLowerCase().includes(needle) || c.id.toLowerCase().includes(needle)) {
        hits.push({ kind: 'client', id: c.id, title: c.name,
                    subtitle: `${c.plan} · ${c.region} · ${c.branches} branches`, to: `/superadmin/clients/${c.id}` })
      }
      if (hits.length >= 12) break
    }

    /* The other six kinds have no data source yet. Returning nothing for them
       is honest; inventing rows would make the search look finished. */
    return hits
  },
}


/** Shape a provisioned client like a seeded one, so every screen renders it. */
export function newClientRow(payload) {
  const template = clients[0]
  const today = new Date().toISOString().slice(0, 10)
  const ends = new Date(Date.now() + (payload.trial ? 15 : 360) * 864e5).toISOString().slice(0, 10)
  const next = 124 + clients.length + demoStore.get().createdClients.length
  return {
    ...template,
    __created: true,
    id: `CL-${String(next).padStart(5, '0')}`,
    name: payload.companyName,
    nameAr: payload.companyName,
    plan: payload.plan ?? 'Pro',
    region: payload.city || 'Riyadh',
    industry: payload.industry ?? payload.businessType ?? 'Retail Shop',
    businessType: payload.businessType ?? 'Retail Shop',
    status: payload.trial ? 'trial' : 'active',
    isTrial: Boolean(payload.trial),
    branches: 1, devices: 0, devicesOnline: 0, users: 1, transactions: 0, salesH: 0,
    mrrH: ({ Enterprise: 2400, Pro: 900, Basic: 350 }[payload.plan] ?? 900) * 100,
    createdOn: today, subscriptionEnds: ends, daysToRenewal: payload.trial ? 15 : 360,
    daysSinceActivity: 0, apiErrorRate: 0, paymentOverdue: false, balanceH: 0,
    paymentMethods: payload.paymentMethods ?? ['Cash', 'Mada'],
    vatRate: payload.defaultVat ?? 15, crNumber: payload.cr ?? '',
    registeredBy: 'Platform admin', activatedBy: 'Platform admin', renewals: 0, lastRenewedOn: null,
    firstLoginOn: null, lastLoginAt: null, lastTransactionAt: null, storageGb: 0,
    poc: {
      name: payload.adminName, username: payload.adminUsername, mobile: payload.adminPhone || '',
      email: payload.adminEmail, role: 'Owner', status: 'active', lastLoginAt: null,
    },
  }
}
