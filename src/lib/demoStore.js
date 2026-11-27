/**
 * The control plane's demo state: what testers changed, persisted in this browser.
 *
 * The seeded platform (248 clients, devices, ZATCA fleet) is generated in
 * services/*.js and never mutated. Writes made in the console — a provisioned
 * client, a suspension, a renewal — are recorded here as an overlay and applied
 * on read, so they survive a reload and "Reset demo data" removes exactly them.
 *
 * Versioned and defensive: unreadable or old-format state is discarded rather
 * than allowed to break the console.
 */

const KEY = 'possa.demo.v2'

const EMPTY = () => ({
  createdClients: [],
  /** clientId → { status?, subscriptionEnds?, daysToRenewal?, patch? } */
  overrides: {},
  /** Audit rows written by console actions, newest first. */
  audit: [],
})

let state = load()

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY()
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.createdClients) || typeof parsed.overrides !== 'object') return EMPTY()
    return { ...EMPTY(), ...parsed }
  } catch {
    return EMPTY()
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* Storage full or blocked: the change still holds for this tab. */
  }
}

export const demoStore = {
  get: () => state,

  addClient(row) {
    state = { ...state, createdClients: [row, ...state.createdClients] }
    save()
  },

  override(clientId, patch) {
    state = {
      ...state,
      overrides: { ...state.overrides, [clientId]: { ...(state.overrides[clientId] ?? {}), ...patch } },
    }
    save()
  },

  recordAudit(row) {
    state = { ...state, audit: [row, ...state.audit].slice(0, 200) }
    save()
  },

  /** Seeded rows with the overlay applied, created clients first. */
  applyTo(clients) {
    const merged = [...state.createdClients, ...clients]
    return merged.map((client) => {
      const o = state.overrides[client.id]
      return o ? { ...client, ...(o.patch ?? {}), ...o, patch: undefined } : client
    })
  },

  reset() {
    state = EMPTY()
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* ignore */
    }
  },
}
