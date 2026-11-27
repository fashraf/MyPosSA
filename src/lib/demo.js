/**
 * Sample data, so the screens can be seen without the API or a database.
 *
 * Deliberately awkward: one client expiring this month, one expired, one
 * blocked, one whose database could not be reached, one never activated. Six
 * healthy clients would let every one of those states render wrongly without
 * anyone noticing, and none can be staged on demand against a real database.
 */
import { USE_MOCKS } from './env'
export const DEMO_ON = USE_MOCKS

const MOBILE = import.meta.env.VITE_DEMO_MOBILE ?? '0500000000'
const PASSWORD = import.meta.env.VITE_DEMO_PASSWORD ?? 'demo'

export const demoSignIn = (m, p) => m.trim() === MOBILE && p === PASSWORD

const days = (n) => new Date(Date.now() + n * 864e5).toISOString()
const date = (n) => days(n).slice(0, 10)

const clients = [
  {
    tenantId: 'ten_001', clientName: 'Al Faisaliah Market', clientNameAr: 'سوق الفيصلية',
    pocName: 'Khalid Al Harbi', pocMobile: '0551110001', pocEmail: 'khalid@faisaliah.sa',
    databaseName: 'NAZAD_FAISALIAH', city: 'Riyadh', vatNumber: '300012345600003',
    registeredAtUtc: days(-400), activatedAtUtc: days(-398), licenseEndsOn: date(180),
    daysRemaining: 181, status: 'active', isBlocked: false, blockedReason: null,
    totalUsers: 14, activeUsers: 12, loginsToday: 9, ordersToday: 148, ordersTotal: 38420,
    salesTodayH: 1284500, totalSalesH: 412900000, lastLoginAtUtc: days(-0.01),
    reachable: true, collectedAtUtc: days(-0.02),
  },
  {
    tenantId: 'ten_002', clientName: 'Jeddah Coffee House', clientNameAr: 'بيت القهوة',
    pocName: 'Sara Al Ghamdi', pocMobile: '0551110002', pocEmail: 'sara@jch.sa',
    databaseName: 'NAZAD_JCH', city: 'Jeddah', vatNumber: '300012345600011',
    registeredAtUtc: days(-345), activatedAtUtc: days(-344), licenseEndsOn: date(14),
    daysRemaining: 15, status: 'expiring', isBlocked: false, blockedReason: null,
    totalUsers: 6, activeUsers: 5, loginsToday: 4, ordersToday: 62, ordersTotal: 11290,
    salesTodayH: 398000, totalSalesH: 88400000, lastLoginAtUtc: days(-0.08),
    reachable: true, collectedAtUtc: days(-0.02),
  },
  {
    tenantId: 'ten_003', clientName: 'Dammam Pharmacy', clientNameAr: 'صيدلية الدمام',
    pocName: 'Omar Al Qahtani', pocMobile: '0551110003', pocEmail: null,
    databaseName: 'NAZAD_DMMPH', city: 'Dammam', vatNumber: null,
    registeredAtUtc: days(-420), activatedAtUtc: days(-419), licenseEndsOn: date(-12),
    daysRemaining: -11, status: 'expired', isBlocked: false, blockedReason: null,
    totalUsers: 4, activeUsers: 0, loginsToday: 0, ordersToday: 0, ordersTotal: 6710,
    salesTodayH: 0, totalSalesH: 51200000, lastLoginAtUtc: days(-13),
    reachable: true, collectedAtUtc: days(-0.02),
  },
  {
    tenantId: 'ten_004', clientName: 'Riyadh Electronics', clientNameAr: 'إلكترونيات الرياض',
    pocName: 'Faisal Al Otaibi', pocMobile: '0551110004', pocEmail: 'faisal@re.sa',
    databaseName: 'NAZAD_RYDEL', city: 'Riyadh', vatNumber: '300012345600029',
    registeredAtUtc: days(-200), activatedAtUtc: days(-199), licenseEndsOn: date(160),
    daysRemaining: 161, status: 'blocked', isBlocked: true,
    blockedReason: 'Payment overdue by 60 days.',
    totalUsers: 9, activeUsers: 0, loginsToday: 0, ordersToday: 0, ordersTotal: 21050,
    salesTodayH: 0, totalSalesH: 127300000, lastLoginAtUtc: days(-6),
    reachable: true, collectedAtUtc: days(-0.02),
  },
  {
    /* Unreachable. Must not look like a quiet day. */
    tenantId: 'ten_005', clientName: 'Khobar Bakery', clientNameAr: 'مخبز الخبر',
    pocName: 'Noura Al Dosari', pocMobile: '0551110005', pocEmail: null,
    databaseName: 'NAZAD_KHBBK', city: 'Khobar', vatNumber: null,
    registeredAtUtc: days(-90), activatedAtUtc: days(-89), licenseEndsOn: date(270),
    daysRemaining: 271, status: 'active', isBlocked: false, blockedReason: null,
    totalUsers: 3, activeUsers: 3, loginsToday: 0, ordersToday: 0, ordersTotal: 1840,
    salesTodayH: 0, totalSalesH: 9400000, lastLoginAtUtc: days(-2),
    reachable: false, collectedAtUtc: days(-0.5),
  },
  {
    tenantId: 'ten_006', clientName: 'Tabuk Grocery', clientNameAr: 'بقالة تبوك',
    pocName: 'Majed Al Anazi', pocMobile: '0551110006', pocEmail: null,
    databaseName: 'NAZAD_TBKGR', city: 'Tabuk', vatNumber: null,
    registeredAtUtc: days(-3), activatedAtUtc: null, licenseEndsOn: null,
    daysRemaining: null, status: 'pending', isBlocked: false, blockedReason: null,
    totalUsers: 1, activeUsers: 1, loginsToday: 0, ordersToday: 0, ordersTotal: 0,
    salesTodayH: 0, totalSalesH: 0, lastLoginAtUtc: null,
    reachable: true, collectedAtUtc: days(-0.02),
  },
]

const series = (n) => Array.from({ length: n }, (_, i) => ({
  date: date(-(n - 1 - i)),
  salesH: Math.round(1_400_000 + Math.sin(i / 3) * 300_000 + Math.random() * 200_000),
  logins: Math.round(9 + Math.sin(i / 2) * 4 + Math.random() * 3),
  orders: Math.round(150 + Math.sin(i / 4) * 40 + Math.random() * 30),
  registrations: i % 5 === 0 ? Math.round(1 + Math.random() * 2) : 0,
}))

/* Who signed in today, and exactly when — the brief asks for the time, not
   "today", because "at 03:14" and "at 09:02" mean different things. */
const logins = [
  { tenantId: 'ten_001', clientName: 'Al Faisaliah Market', userName: 'Ahmed Ali',
    role: 'Owner', at: days(-0.01), orders: 41 },
  { tenantId: 'ten_002', clientName: 'Jeddah Coffee House', userName: 'Sara Noor',
    role: 'Manager', at: days(-0.08), orders: 18 },
  { tenantId: 'ten_001', clientName: 'Al Faisaliah Market', userName: 'Omar Said',
    role: 'Cashier', at: days(-0.14), orders: 63 },
  { tenantId: 'ten_002', clientName: 'Jeddah Coffee House', userName: 'Lina Fahd',
    role: 'Cashier', at: days(-0.22), orders: 44 },
  { tenantId: 'ten_001', clientName: 'Al Faisaliah Market', userName: 'Hind Salem',
    role: 'Cashier', at: days(-0.31), orders: 44 },
]

const NAMES = ['Ahmed Ali', 'Sara Noor', 'Omar Said', 'Lina Fahd', 'Yousef Nasser', 'Hind Salem']

const allLogins = Array.from({ length: 64 }, (_, i) => {
  const c = clients[i % 4]
  return {
    id: `lg_${i}`, tenantId: c.tenantId, clientName: c.clientName,
    userName: NAMES[i % NAMES.length], role: ['Owner', 'Manager', 'Cashier'][i % 3],
    at: days(-(i * 0.09)), ip: `10.0.${i % 6}.${20 + (i % 40)}`,
    device: i % 3 === 0 ? 'SUNMI V2' : 'Web',
    result: i % 11 === 0 ? 'failed' : 'success',
  }
})

const allOrders = Array.from({ length: 140 }, (_, i) => {
  const c = clients[i % 4]
  return {
    id: `or_${i}`, tenantId: c.tenantId, clientName: c.clientName,
    invoice: `INV-${5200 - i}`, cashier: NAMES[i % NAMES.length],
    branch: i % 3 === 0 ? 'Jeddah' : 'Main',
    totalH: Math.round(4000 + Math.random() * 70000),
    method: ['cash', 'card', 'credit'][i % 3],
    at: days(-(i * 0.04)),
    status: i % 23 === 0 ? 'voided' : 'completed',
  }
})

const allAudit = Array.from({ length: 120 }, (_, i) => {
  const c = clients[i % 4]
  const actions = ['item.update', 'sale.commit', 'stock.receive', 'user.create',
                   'discount.update', 'drawer.close', 'expense.record']
  return {
    id: `au_${i}`, tenantId: c.tenantId, clientName: c.clientName,
    action: actions[i % actions.length], user: NAMES[i % NAMES.length],
    table: ['core.CatalogItem', 'sales.Sale', 'inv.StockLevel', 'core.AppUser'][i % 4],
    result: i % 17 === 0 ? 'failed' : 'ok',
    at: days(-(i * 0.05)),
  }
})

export const demo = {
  allLogins: () => allLogins,
  allOrders: () => allOrders,
  allAudit: () => allAudit,

  allUsers: () => clients.flatMap((c) =>
    Array.from({ length: Math.min(c.totalUsers, 6) }, (_, i) => ({
      id: `${c.tenantId}_u${i}`, tenantId: c.tenantId, clientName: c.clientName,
      name: NAMES[i], phone: `05512200${i + 1}`,
      role: ['Owner', 'Manager', 'Cashier'][Math.min(i, 2)],
      status: i === 4 ? 'suspended' : 'active',
      lastLoginAtUtc: i === 4 ? days(-30) : days(-(i * 0.3)),
      ordersToday: i === 4 ? 0 : Math.round(10 + Math.random() * 50),
      isBlocked: false,
    }))),

  tenants: () => clients,

  dashboard: () => {
    const active = clients.filter((c) => c.status === 'active' || c.status === 'expiring')
    const week = Date.now() - 7 * 864e5

    return {
      summary: {
        totalClients: clients.length,
        newThisWeek: clients.filter((c) => new Date(c.registeredAtUtc).getTime() >= week).length,
        activeClients: active.length,
        inactiveClients: clients.length - active.length,
        expiring: clients.filter((c) => c.status === 'expiring').length,
        blocked: clients.filter((c) => c.isBlocked).length,
        loginsToday: clients.reduce((n, c) => n + c.loginsToday, 0),
        ordersToday: clients.reduce((n, c) => n + c.ordersToday, 0),
        ordersTotal: clients.reduce((n, c) => n + c.ordersTotal, 0),
        salesTodayH: clients.reduce((n, c) => n + c.salesTodayH, 0),
        totalSalesH: clients.reduce((n, c) => n + c.totalSalesH, 0),
        unreachable: clients.filter((c) => !c.reachable).length,
      },
      yesterday: {
        loginsYesterday: 11, ordersYesterday: 196, salesYesterdayH: 1_610_000,
      },
      months: { thisMonth: 2, lastMonth: 3 },
      expiry: {
        expiredToday: clients.filter((c) => c.daysRemaining === 0).length,
        expiringToday: clients.filter((c) => c.daysRemaining === 1).length,
        expiringTomorrow: clients.filter((c) => c.daysRemaining === 2).length,
        expiringThisMonth: clients.filter((c) => c.daysRemaining > 0 && c.daysRemaining <= 30).length,
      },
      lastLogin: logins[0],
      logins,
      activity: series(30),
    }
  },

  logins: () => logins,

  tenant: (id) => {
    const c = clients.find((x) => x.tenantId === id) ?? clients[0]
    return {
      tenant: c,
      history: series(14).reverse().map((h) => ({
        snapshotDate: h.date, totalUsers: c.totalUsers, activeUsers: c.activeUsers,
        loginsToday: h.logins, ordersToday: h.orders, salesTodayH: h.salesH,
        reachable: c.reachable, errorMessage: c.reachable ? null : 'Login timeout expired.',
      })),
      licenses: c.licenseEndsOn
        ? [{ licenseId: 1, startsOn: date(-359), endsOn: c.licenseEndsOn, durationDays: 360 }]
        : [],
      health: {
        ledgerOutOfBalance: c.tenantId === 'ten_003' ? 2 : 0,
        activeItems: 214, activeBranches: 2, customers: 96,
        receivablesH: 2_655_000,
        negativeStockRows: c.tenantId === 'ten_002' ? 3 : 0,
      },
      branches: [
        { branchId: 'brn_001', code: 'RYD', nameEn: 'Main', isActive: true, sales: 8420 },
        { branchId: 'brn_002', code: 'JED', nameEn: 'Second', isActive: true, sales: 3110 },
      ],
      orders: allOrders.filter((o) => o.tenantId === c.tenantId),
      audit: allAudit.filter((a) => a.tenantId === c.tenantId),
      actions: c.isBlocked
        ? [{ action: 'block_tenant', detail: c.blockedReason, occurredAtUtc: days(-6) }]
        : [],
    }
  },

  users: (id) => {
    const c = clients.find((x) => x.tenantId === id) ?? clients[0]
    const names = ['Ahmed Ali', 'Sara Noor', 'Omar Said', 'Lina Fahd', 'Yousef Nasser', 'Hind Salem']
    const roles = ['Owner', 'Manager', 'Cashier']

    return Array.from({ length: Math.min(c.totalUsers, 6) }, (_, i) => ({
      userId: `usr_${i + 1}`, name: names[i], phone: `05512200${i + 1}`,
      role: roles[Math.min(i, 2)], status: i === 4 ? 'suspended' : 'active',
      lastLoginAtUtc: i === 4 ? days(-30) : days(-(i * 0.3)),
      ordersToday: i === 4 ? 0 : Math.round(10 + Math.random() * 50),
      isBlocked: false,
    }))
  },

  notifications: () => [
    { id: 1, kind: 'warning', title: 'Licence expiring',
      body: 'Jeddah Coffee House has 15 days remaining.', tenantId: 'ten_002', at: days(-0.2), read: false },
    { id: 2, kind: 'error', title: 'Database unreachable',
      body: 'Khobar Bakery could not be reached on the last collection.', tenantId: 'ten_005', at: days(-0.5), read: false },
    { id: 3, kind: 'error', title: 'Licence expired',
      body: 'Dammam Pharmacy lapsed 12 days ago and can no longer sign in.', tenantId: 'ten_003', at: days(-12), read: false },
    { id: 4, kind: 'warning', title: 'Ledger out of balance',
      body: 'Dammam Pharmacy has 2 unbalanced journal entries.', tenantId: 'ten_003', at: days(-1.2), read: true },
    { id: 5, kind: 'info', title: 'New client registered',
      body: 'Tabuk Grocery registered and is awaiting activation.', tenantId: 'ten_006', at: days(-3), read: true },
  ],
}
