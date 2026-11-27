/**
 * Features, what each business type may have, and what each plan includes.
 *
 * Two different questions, kept apart on purpose:
 *   applicable — could a business of this kind ever use it? (a laundry has no kitchen)
 *   included   — does this plan pay for it? (Basic has no kitchen either, but might)
 *
 * Included is always a subset of applicable. Anything outside that is an
 * orphan, and the screens say so rather than quietly dropping it.
 */

export const FEATURES = [
  { key: 'pos', label: 'POS', icon: 'ShoppingCart', core: true,
    blurb: 'Core point of sale — ring up a sale, take payment, print a receipt.' },
  { key: 'inventory', label: 'Inventory', icon: 'Package',
    blurb: 'Stock levels, purchases, transfers between branches.' },
  { key: 'kitchen', label: 'Kitchen', icon: 'ChefHat',
    blurb: 'Kitchen display, order routing, preparation times.' },
  { key: 'tables', label: 'Tables', icon: 'Armchair',
    blurb: 'Floor plan, table status, split and merge bills.' },
  { key: 'delivery', label: 'Delivery', icon: 'Bike',
    blurb: 'Delivery orders, drivers, addresses and zones.' },
  { key: 'appointments', label: 'Appointments', icon: 'CalendarClock',
    blurb: 'Bookings by staff member and time slot.' },
  { key: 'laundry', label: 'Laundry', icon: 'Shirt',
    blurb: 'Garment tags, ready-by dates, collection tickets.' },
  { key: 'customers', label: 'Customers', icon: 'Users',
    blurb: 'Customer accounts, history and store credit.' },
  { key: 'loyalty', label: 'Loyalty', icon: 'Gift',
    blurb: 'Points, tiers and rewards.' },
  { key: 'reports', label: 'Reports', icon: 'BarChart3',
    blurb: 'Daily sales, product mix, cashier performance.' },
  { key: 'advanced_reports', label: 'Advanced reports', icon: 'LineChart',
    blurb: 'Cohorts, margins, forecasting and exports.' },
  { key: 'payroll', label: 'Payroll', icon: 'Wallet',
    blurb: 'Salaries, commission and end-of-service.' },
  { key: 'accounting', label: 'Accounting', icon: 'Calculator',
    blurb: 'Ledger, trial balance and VAT returns.' },
  { key: 'api', label: 'API access', icon: 'Plug',
    blurb: 'Read and write their data from another system.' },
  { key: 'multi_branch', label: 'Multi-branch', icon: 'Store',
    blurb: 'More than one branch, with consolidated reporting.' },
  { key: 'ecommerce', label: 'Online orders', icon: 'Globe',
    blurb: 'Orders from a web storefront into the same till.' },
]

export const featureOf = (key) => FEATURES.find((f) => f.key === key)

/* What each kind of business could use. A laundry has no kitchen, and offering
   one on the client form is how a client ends up with a screen they cannot
   explain. */
export const TYPE_FEATURES = {
  Laundry: ['pos', 'inventory', 'laundry', 'customers', 'loyalty', 'reports',
            'advanced_reports', 'payroll', 'accounting', 'api', 'multi_branch', 'delivery'],
  Retail: ['pos', 'inventory', 'customers', 'loyalty', 'reports', 'advanced_reports',
           'payroll', 'accounting', 'api', 'multi_branch', 'ecommerce'],
  Restaurant: ['pos', 'inventory', 'kitchen', 'tables', 'delivery', 'customers', 'loyalty',
               'reports', 'advanced_reports', 'payroll', 'accounting', 'api', 'multi_branch',
               'ecommerce'],
  Barber: ['pos', 'appointments', 'customers', 'loyalty', 'reports', 'payroll',
           'accounting', 'multi_branch'],
  Grocery: ['pos', 'inventory', 'customers', 'loyalty', 'reports', 'advanced_reports',
            'payroll', 'accounting', 'api', 'multi_branch', 'ecommerce'],
  Pharmacy: ['pos', 'inventory', 'customers', 'reports', 'advanced_reports', 'payroll',
             'accounting', 'api', 'multi_branch'],
  Cafe: ['pos', 'inventory', 'kitchen', 'tables', 'customers', 'loyalty', 'reports',
         'payroll', 'accounting', 'multi_branch'],
  CarWash: ['pos', 'appointments', 'customers', 'loyalty', 'reports', 'payroll', 'multi_branch'],
  Bakery: ['pos', 'inventory', 'kitchen', 'customers', 'loyalty', 'reports', 'payroll',
           'accounting', 'multi_branch'],
}

const PLAN_KEYS = ['Trial', 'Basic', 'Pro', 'Enterprise']

/* What each plan includes, per business type. Built from the applicable list so
   an entry can never include something the type cannot use. */
function buildMatrix() {
  const tiers = {
    Trial: (all) => all,                                   // everything, for 15 days
    Basic: (all) => all.filter((f) => ['pos', 'reports', 'customers'].includes(f)),
    Pro: (all) => all.filter((f) => !['advanced_reports', 'api', 'ecommerce'].includes(f)),
    Enterprise: (all) => all,
  }

  const out = {}
  for (const [type, all] of Object.entries(TYPE_FEATURES)) {
    out[type] = {}
    for (const plan of PLAN_KEYS) {
      out[type][plan] = {
        features: tiers[plan](all),
        users: plan === 'Trial' ? 3 : plan === 'Basic' ? 5 : plan === 'Pro' ? 25 : null,
        devices: plan === 'Trial' ? 2 : plan === 'Basic' ? 3 : plan === 'Pro' ? 20 : null,
        branches: plan === 'Trial' ? 1 : plan === 'Basic' ? 1 : plan === 'Pro' ? 5 : null,
        duration: plan === 'Trial' ? 15 : 12,
        durationUnit: plan === 'Trial' ? 'days' : 'months',
        amountH: plan === 'Trial' ? 0 : plan === 'Basic' ? 29900 : plan === 'Pro' ? 79900 : null,
        currency: 'SAR',
        status: 'active',
        customBilling: plan === 'Enterprise',
        autoRenew: plan !== 'Trial',
        renewalNoticeDays: 30,
      }
    }
  }
  return out
}

export const PLAN_MATRIX = buildMatrix()

/**
 * Features a plan claims but the business type does not allow.
 *
 * This happens when someone narrows a business type after the plans were set
 * up. Left alone it is a client paying for a screen they will never see, so
 * the screens surface it rather than filtering it away.
 */
export const orphansFor = (type, plan, matrix = PLAN_MATRIX) => {
  const allowed = new Set(TYPE_FEATURES[type] ?? [])
  return (matrix[type]?.[plan]?.features ?? []).filter((f) => !allowed.has(f))
}
