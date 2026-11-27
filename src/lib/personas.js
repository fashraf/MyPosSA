/**
 * Predefined control-plane personas (demo mode).
 *
 * Each persona carries the navigation permissions the layout already
 * understands (`perm` on every NAV entry) and, for Support, a read-only flag
 * enforced in the service layer's `write()`.
 *
 * Keep in step with the users matrix in the root README.
 */

export const POSSA_PASSWORD = 'Possa@1234'

/** The verification code every demo account accepts on the second step. */
export const POSSA_OTP = '0000'

export const PERSONAS = [
  {
    id: 'sa_root',
    email: 'superadmin@possa.io',
    name: 'Rakan Al-Saud',
    title: 'Platform Root Architect',
    scope: 'Everything: provisioning, licence overrides, ZATCA production CSIDs, kill-switches.',
    permissions: null, // null = all
    readOnly: false,
    initials: 'RS',
  },
  {
    id: 'sa_zatca',
    email: 'zatca.ops@possa.io',
    name: 'Dana Al-Mutlaq',
    title: 'ZATCA Compliance Engineer',
    scope: 'ZATCA fleet, onboarding, QA, sandbox tester and clearance telemetry.',
    permissions: ['overview', 'zatca'],
    readOnly: false,
    initials: 'DM',
  },
  {
    id: 'sa_support',
    email: 'support@possa.io',
    name: 'Basel Haddad',
    title: 'Tenant Success & Onboarding',
    scope: 'Client directory, expiry extensions, device diagnostics, read-only audit.',
    permissions: ['overview', 'clients', 'subscriptions', 'platform', 'support', 'audit'],
    readOnly: true,
    /* Write paths Support may still use: extending a licence. */
    canWrite: ['/renew'],
    initials: 'BH',
  },
]

const SESSION_KEY = 'possa.session'

export function findPersona(email) {
  const needle = (email ?? '').trim().toLowerCase()
  return PERSONAS.find((persona) => persona.email === needle)
}

/** The signed-in persona, for the service layer (which has no React context). */
export function currentPersona() {
  try {
    const id = sessionStorage.getItem(SESSION_KEY)
    return PERSONAS.find((persona) => persona.id === id) ?? null
  } catch {
    return null
  }
}

export function rememberPersona(persona) {
  try {
    if (persona) sessionStorage.setItem(SESSION_KEY, persona.id)
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    /* Private mode: the session still holds in memory for this tab. */
  }
}
