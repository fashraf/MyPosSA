/**
 * The rows behind Phase 2 and 3, derived from the client list.
 *
 * Derived rather than written out: a device that belongs to no client, or a
 * user whose client does not exist, would be a tenant-boundary bug invented by
 * the test data itself.
 */
import { mock as base } from './mock'

const day = (n) => new Date(Date.now() + n * 864e5)
const iso = (n) => day(n).toISOString()
const dateOnly = (n) => iso(n).slice(0, 10)

const clients = base.clients()

const BRANCH_NAMES = ['Main Branch', 'Olaya', 'North', 'South', 'Malaz', 'Sulaymaniyah',
                      'Corniche', 'Tahlia', 'King Fahd', 'Al Nakheel', 'Rawdah', 'Hamra']

/* Branches per client, so every device and user below has a real parent. */
const branches = clients.flatMap((c) =>
  Array.from({ length: c.branches }, (_, i) => ({
    id: `${c.id}-BR${i + 1}`,
    clientId: c.id, clientName: c.name,
    name: BRANCH_NAMES[i % BRANCH_NAMES.length],
    city: c.region,
    devices: 0, devicesOnline: 0, users: 0, transactions: 0,
  })))

const FIRMWARE = ['1.4.2', '1.4.1', '1.3.9', '1.5.0']

const devices = clients.flatMap((c) => {
  const mine = branches.filter((b) => b.clientId === c.id)
  let offlineLeft = c.devices - c.devicesOnline

  return Array.from({ length: c.devices }, (_, i) => {
    const branch = mine[i % mine.length]
    const offline = offlineLeft > 0 && i % 3 === 0
    if (offline) offlineLeft -= 1

    /* An offline device's printer and paper are unknown, not "ready". A stale
       reading shown as current is the green light that lies. */
    const secondsSince = offline ? 60 * (8 + (i % 30)) : 5 + (i % 40)

    return {
      id: `${c.id}-POS-${String(i + 1).padStart(3, '0')}`,
      clientId: c.id, clientName: c.name,
      branchId: branch.id, branchName: branch.name,
      type: 'SUNMI V2', model: 'T5930',
      status: offline ? 'offline' : 'online',
      printer: offline ? 'unknown' : i % 11 === 0 ? 'error' : 'ready',
      paper: offline ? 'unknown' : i % 7 === 0 ? 'low' : 'available',
      lastSeenAt: iso(-secondsSince / 86400),
      secondsSince,
      firmware: FIRMWARE[i % FIRMWARE.length],
      ip: `10.${c.id.slice(-2)}.${i % 250}.${20 + (i % 200)}`,
    }
  })
})

const USER_NAMES = ['Ahmed', 'Sara', 'Omar', 'Lina', 'Yousef', 'Hind', 'Faisal', 'Noura',
                    'Majed', 'Reem', 'Turki', 'Dana']
const ROLES = ['Owner', 'Manager', 'Cashier', 'Accountant']

const users = clients.flatMap((c) => {
  const mine = branches.filter((b) => b.clientId === c.id)

  return Array.from({ length: Math.min(c.users, 12) }, (_, i) => ({
    id: `${c.id}-U${i + 1}`,
    clientId: c.id, clientName: c.name,
    /* Every user here is a client user. Super Admins live in the control
       database and never appear in this list. */
    scope: 'client',
    name: `${USER_NAMES[i % USER_NAMES.length]} ${['Ali', 'Noor', 'Said', 'Fahd'][i % 4]}`,
    role: i === 0 ? 'Owner' : ROLES[1 + (i % 3)],
    /* Demo contact details (the real list comes from the client's database). */
    email: `${USER_NAMES[i % USER_NAMES.length].toLowerCase()}.${i + 1}@${c.id.toLowerCase()}.demo`,
    mobile: `05${String(51000000 + i * 7311 + c.id.length * 101).slice(0, 8)}`,
    hasPassword: i % 5 !== 4,
    branchId: mine[i % mine.length].id, branchName: mine[i % mine.length].name,
    lastLoginAt: c.daysSinceActivity ? iso(-c.daysSinceActivity) : iso(-(i % 9) * 0.05),
    status: i % 13 === 0 ? 'suspended' : 'active',
    }))
})

/* Counts rolled back up, so a branch row never disagrees with the devices
   listed under it. */
for (const b of branches) {
  const mine = devices.filter((d) => d.branchId === b.id)
  b.devices = mine.length
  b.devicesOnline = mine.filter((d) => d.status === 'online').length
  b.users = users.filter((u) => u.branchId === b.id).length
  b.transactions = 400 + (b.devices * 620)
}

const PLANS = [
  { key: 'Basic', monthlyH: 29900, annualH: 299000, branches: 1, devices: 3, users: 5,
    transactions: 5000, storageGb: 5,
    features: ['POS', 'Inventory', 'Basic reports'] },
  { key: 'Pro', monthlyH: 79900, annualH: 799000, branches: 5, devices: 20, users: 25,
    transactions: 25000, storageGb: 20,
    features: ['Everything in Basic', 'Multi-branch', 'Payroll', 'API access'] },
  { key: 'Enterprise', monthlyH: null, annualH: null, branches: null, devices: null, users: null,
    transactions: null, storageGb: null,
    features: ['Everything in Pro', 'Unlimited everything', 'Priority support', 'Custom integrations'] },
]

const planOf = (name) => PLANS.find((p) => p.key === name)

const subscriptions = clients.map((c) => {
  const plan = planOf(c.plan)
  const cycle = c.id.endsWith('0') ? 'annual' : 'monthly'

  return {
    id: `SUB-${c.id.slice(3)}`,
    clientId: c.id, clientName: c.name, plan: c.plan, cycle,
    startsOn: c.createdOn, renewsOn: c.subscriptionEnds,
    daysToRenewal: c.daysToRenewal,
    mrrH: c.mrrH,
    arrH: c.mrrH * 12,
    status: c.status === 'suspended' ? 'suspended' : c.status === 'trial' ? 'trial' : 'active',
    limits: plan,
  }
})

const METHODS = ['Card', 'Bank transfer', 'SADAD']

const payments = clients.flatMap((c, ci) =>
  Array.from({ length: 3 }, (_, i) => {
    const failed = (ci + i) % 29 === 0
    const pending = !failed && (ci + i) % 23 === 0
    const refunded = !failed && !pending && (ci + i) % 47 === 0

    return {
      id: `INV-${1000 + ci * 3 + i}`,
      clientId: c.id, clientName: c.name, plan: c.plan,
      amountH: c.mrrH,
      method: METHODS[(ci + i) % METHODS.length],
      status: failed ? 'failed' : pending ? 'pending' : refunded ? 'refunded' : 'paid',
      issuedOn: dateOnly(-(i * 30 + (ci % 20))),
      paidOn: failed || pending ? null : dateOnly(-(i * 30 + (ci % 20)) + 2),
    }
  }))

const ISSUE_KINDS = [
  ['POS offline', 'high'], ['Login issue', 'medium'], ['Invoice issue', 'low'],
  ['Printer not responding', 'high'], ['Sync delay', 'medium'], ['Report mismatch', 'low'],
]

const issues = clients.slice(0, 27).map((c, i) => {
  const [title, priority] = ISSUE_KINDS[i % ISSUE_KINDS.length]
  const status = i % 5 === 0 ? 'waiting' : i % 7 === 0 ? 'resolved' : 'open'

  return {
    id: `ISS-${2000 + i}`,
    clientId: c.id, clientName: c.name,
    title, priority, status,
    openedAt: iso(-(i % 9) * 0.4),
    ageHours: Math.round((i % 9) * 9.6),
    assignee: ['Unassigned', 'Support 1', 'Support 2'][i % 3],
  }
})

const ENDPOINTS = {
  'client.view': ['GET', '/api/superadmin/clients/{id}', 'dbo.Tenant', 'VIEW'],
  'client.suspend': ['POST', '/api/superadmin/clients/{id}/suspend', 'dbo.Tenant', 'UPDATE'],
  'client.plan_change': ['PUT', '/api/superadmin/subscriptions/{id}', 'dbo.License', 'UPDATE'],
  'client.create': ['POST', '/api/superadmin/clients', 'dbo.Tenant', 'INSERT'],
  'support.session': ['POST', '/api/superadmin/clients/{id}/support-session', 'dbo.AdminAction', 'INSERT'],
  'user.block': ['POST', '/api/superadmin/clients/{id}/users/{uid}/block', 'dbo.UserBlock', 'INSERT'],
  'subscription.renew': ['POST', '/api/superadmin/clients/{id}/renew', 'dbo.License', 'INSERT'],
  'settings.update': ['PUT', '/api/superadmin/settings', 'dbo.Setting', 'UPDATE'],
}

const AUDIT_ACTIONS = [
  ['client.view', 'Viewed client', null, null],
  ['client.suspend', 'Suspended client', 'active', 'suspended'],
  ['client.plan_change', 'Changed plan', 'Pro', 'Enterprise'],
  ['client.create', 'Created client', null, 'created'],
  ['support.session', 'Started support session', null, 'active'],
  ['user.block', 'Blocked client user', 'active', 'blocked'],
  ['subscription.renew', 'Renewed subscription', '2026-10-01', '2027-09-30'],
  ['settings.update', 'Changed platform setting', 'off', 'on'],
]

const audit = Array.from({ length: 180 }, (_, i) => {
  const [action, label, before, after] = AUDIT_ACTIONS[i % AUDIT_ACTIONS.length]
  const c = clients[(i * 11) % clients.length]

  return {
    id: `AUD-${5000 + i}`,
    at: iso(-(i * 0.03)),
    admin: ['Platform admin', 'Ops admin'][i % 2],
    action, label,
    entity: action.split('.')[0],
    clientId: c.id, clientName: c.name,
    before, after,

    /* What the call actually did, so the row answers "what changed and where"
       rather than only "something happened". */
    ...(() => {
      const [method, path, table, operation] = ENDPOINTS[action] ?? ['GET', '/api', 'dbo.Tenant', 'VIEW']
      return {
        method, endpoint: path.replace('{id}', c.id).replace('{uid}', 'usr_1'),
        table, operation,
        /* A slow query is worth seeing beside the action that caused it. */
        durationMs: operation === 'VIEW' ? 4 + (i % 30) : 40 + (i % 260),
        rowsAffected: operation === 'VIEW' ? 0 : 1,
      }
    })(),

    ip: `212.118.${i % 250}.${10 + (i % 200)}`,
    /* Failures are rarer than successes but must exist, or the filter for them
       is never exercised. */
    result: i % 37 === 0 ? 'failed' : 'success',
  }
})

const TX_STATUS = ['completed', 'completed', 'completed', 'completed', 'refunded', 'void']
const TX_METHODS = ['Cash', 'Mada', 'Visa', 'Apple Pay', 'STC Pay']

/**
 * A client's sales, row by row.
 *
 * Derived from their own branches and devices, so every line belongs to a real
 * till in a real branch rather than floating free.
 */
function transactionsFor(clientId, take = 240) {
  const c = clients.find((x) => x.id === clientId)
  if (!c) return []

  const mine = branches.filter((b) => b.clientId === clientId)
  const tills = devices.filter((d) => d.clientId === clientId)
  if (!mine.length || !tills.length) return []

  return Array.from({ length: take }, (_, i) => {
    const branch = mine[i % mine.length]
    const till = tills[i % tills.length]
    const status = TX_STATUS[i % TX_STATUS.length]
    const items = 1 + (i % 7)
    const netH = (1200 + ((i * 917) % 48_000))
    const vatH = Math.round(netH * 0.15)

    return {
      id: `${c.id}-TX-${String(100000 + i)}`,
      invoiceNo: `INV-${String(24000 + i)}`,
      at: iso(-(i * 0.021)),
      branchId: branch.id, branchName: branch.name,
      deviceId: till.id,
      cashier: ['Ahmed Ali', 'Sara Noor', 'Omar Said', 'Lina Fahd'][i % 4],
      items,
      method: TX_METHODS[i % TX_METHODS.length],
      /* Net, VAT and total kept apart. A single "amount" column forces
         everyone to guess whether VAT is in it. */
      netH, vatH, totalH: netH + vatH,
      /* A refund is negative, so a column of totals sums to what was actually
         taken rather than to the gross of everything that happened. */
      signedTotalH: status === 'refunded' ? -(netH + vatH) : status === 'void' ? 0 : netH + vatH,
      status,
      customer: i % 5 === 0 ? ['Walk-in', 'Account', 'Corporate'][i % 3] : 'Walk-in',
    }
  })
}

export const platformData = {
  transactionsFor,
  branches, devices, users, plans: PLANS, subscriptions, payments, issues, audit,

  usage: () => {
    const transactions = clients.reduce((n, c) => n + c.transactions, 0)
    const storageGb = clients.reduce((n, c) => n + c.storageGb, 0)

    return {
      api: { today: 2_840_000, month: 68_400_000, perMinute: 1_582, peakPerMinute: 4_820 },
      transactions: { today: 184_620, month: transactions, perMinute: 128 },
      activeUsers: { today: users.filter((u) => u.status === 'active').length, month: users.length },
      heartbeats: { today: devices.length * 8_640, perMinute: devices.length * 6 },
      storage: { usedGb: storageGb, limitGb: 8_000, databaseGb: Math.round(storageGb * 0.62),
                 filesGb: Math.round(storageGb * 0.38) },
      notifications: { today: 4_210, month: 118_400, failed: 37 },
    }
  },

  /**
   * What one client is consuming, against what they bought.
   *
   * Database size and row count sit beside the limits because "we are at 80%"
   * is a different conversation from "we are at 80% and growing 12% a month".
   */
  usageFor: (clientId) => {
    const c = clients.find((x) => x.id === clientId)
    if (!c) return null
    const plan = planOf(c.plan)

    const meter = (used, limit) => ({
      used, limit,
      /* Unlimited is not 100% — a bar that fills for Enterprise would suggest
         a ceiling they have not got. */
      percent: limit == null ? null : Math.round((used / limit) * 100),
      previous: Math.round(used * (0.82 + Math.random() * 0.2)),
    })

    const rows = c.transactions * 42 + c.users * 180 + 12_000
    const dbGb = Math.max(0.2, Math.round((rows / 240_000) * 10) / 10)
    const filesGb = Math.max(0, c.storageGb - dbGb)

    return {
      branches: meter(c.branches, plan.branches),
      devices: meter(c.devices, plan.devices),
      users: meter(c.users, plan.users),
      transactions: meter(c.transactions, plan.transactions),
      storage: meter(c.storageGb, plan.storageGb),

      /* Measured rather than estimated where it can be: rows come from their
         own tables, and the split between data and files matters when someone
         is near a limit. */
      database: { sizeGb: dbGb, rows, tables: 62,
                  largestTable: 'sales.SaleLine', largestTableRows: Math.round(rows * 0.46) },
      files: { sizeGb: Math.round(filesGb * 10) / 10, count: Math.round(c.transactions * 0.3) },
      growth: {
        /* Month on month, so a limit that will be hit in six weeks is visible
           before it is hit. */
        storagePct: 6 + (c.transactions % 11),
        transactionsPct: 3 + (c.users % 9),
        rowsPerDay: Math.round(rows / 220),
      },
    }
  },
}
