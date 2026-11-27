/**
 * The hardware register.
 *
 * Distinct from the POS terminals a client sees: this is the physical stock —
 * what was bought, where it went, what is still under warranty and what is
 * sitting in a cupboard.
 */
import { mock } from './mock'
import { platformData } from './platform'

const day = (n) => new Date(Date.now() + n * 864e5)
const iso = (n) => day(n).toISOString()
const dateOnly = (n) => iso(n).slice(0, 10)

/*
  Available → Assigned → Active → Suspended → Retired
 
  The transitions are declared rather than assumed. Activating a device that
  belongs to nobody, or reassigning a retired one, are the two mistakes this
  prevents.
*/
export const LIFECYCLE = {
  available: { label: 'Available', tone: 'var(--text3)', next: ['assigned', 'retired'] },
  assigned:  { label: 'Assigned', tone: 'var(--cyan)', next: ['active', 'available', 'retired'] },
  active:    { label: 'Active', tone: 'var(--success)', next: ['suspended', 'available', 'retired'] },
  suspended: { label: 'Suspended', tone: 'var(--warning)', next: ['active', 'available', 'retired'] },
  retired:   { label: 'Retired', tone: 'var(--danger)', next: [] },
}

export const canMove = (from, to) => (LIFECYCLE[from]?.next ?? []).includes(to)

/** A device must belong to somebody before it can be switched on. */
export const requiresClient = (status) => status === 'assigned' || status === 'active' || status === 'suspended'

const MAKES = [
  { manufacturer: 'SUNMI', model: 'V2 Pro', type: 'Handheld', os: 'Android 11' },
  { manufacturer: 'SUNMI', model: 'T5930', type: 'Countertop', os: 'Android 11' },
  { manufacturer: 'SUNMI', model: 'D3 Mini', type: 'Countertop', os: 'Android 13' },
  { manufacturer: 'PAX', model: 'A920', type: 'Handheld', os: 'PayDroid 7.1' },
  { manufacturer: 'Ingenico', model: 'Move 5000', type: 'Card terminal', os: 'Telium Tetra' },
  { manufacturer: 'Epson', model: 'TM-T88VII', type: 'Printer', os: '—' },
  { manufacturer: 'Zebra', model: 'ZD421', type: 'Label printer', os: '—' },
]

const hex = (n, seed) => Array.from({ length: n },
  (_, i) => '0123456789ABCDEF'[(seed * (i + 7)) % 16]).join('')

const clients = mock.clients()

const devices = Array.from({ length: 320 }, (_, i) => {
  const make = MAKES[i % MAKES.length]

  /* A realistic spread: most are out with clients, some are spare, a few have
     been taken out of service. */
  const status = i % 17 === 0 ? 'available'
               : i % 23 === 0 ? 'retired'
               : i % 19 === 0 ? 'suspended'
               : i % 11 === 0 ? 'assigned' : 'active'

  const client = status === 'available' || status === 'retired'
    ? null : clients[(i * 13) % clients.length]

  const branch = client
    ? platformData.branches.filter((b) => b.clientId === client.id)[i % 3] ??
      platformData.branches.find((b) => b.clientId === client.id)
    : null

  const terminal = client && (status === 'active' || status === 'suspended')
    ? platformData.devices.find((d) => d.clientId === client.id) : null

  const purchased = -(120 + (i * 7) % 900)
  const warrantyMonths = make.type === 'Printer' || make.type === 'Label printer' ? 12 : 24

  return {
    id: `DEV-${String(10000 + i)}`,
    serial: `${make.manufacturer.slice(0, 2).toUpperCase()}${hex(10, i + 3)}`,
    name: `${make.manufacturer} ${make.model} #${i + 1}`,
    ...make,
    macAddress: [0, 1, 2, 3, 4, 5].map((k) => hex(2, i + k)).join(':'),
    /* Only the cellular ones have an IMEI, so the column is empty for the rest
       rather than filled with something invented. */
    imei: make.type === 'Handheld' ? `35${String(600000000000 + i * 137).slice(0, 13)}` : null,

    purchasedOn: dateOnly(purchased),
    warrantyEndsOn: dateOnly(purchased + warrantyMonths * 30),
    warrantyMonths,

    status,
    clientId: client?.id ?? null,
    clientName: client?.name ?? null,
    branchId: branch?.id ?? null,
    branchName: branch?.name ?? null,
    terminalId: terminal?.id ?? null,

    installedOn: status === 'active' || status === 'suspended' ? dateOnly(purchased + 14) : null,
    lastOnlineAt: status === 'active' ? iso(-(i % 50) * 0.002)
                : status === 'suspended' ? iso(-(3 + i % 30))
                : null,

    notes: i % 13 === 0 ? 'Screen replaced under warranty.'
         : i % 29 === 0 ? 'Returned from a closed branch.' : '',
  }
})

/* Each device's own history, so "where has this been" has an answer. */
const history = {}
for (const d of devices) {
  const rows = [
    { at: `${d.purchasedOn}T09:00:00Z`, event: 'Received into stock', by: 'Ops admin', detail: d.serial },
  ]
  if (d.clientId) {
    rows.push({ at: `${d.installedOn ?? d.purchasedOn}T10:00:00Z`, event: 'Assigned to client',
                by: 'Platform admin', detail: `${d.clientName} · ${d.branchName}` })
  }
  if (d.status === 'active' || d.status === 'suspended') {
    rows.push({ at: `${d.installedOn}T11:30:00Z`, event: 'Activated', by: 'Platform admin',
                detail: d.terminalId ?? 'terminal paired' })
  }
  if (d.status === 'suspended') {
    rows.push({ at: iso(-4), event: 'Suspended', by: 'Ops admin', detail: 'No heartbeat for 3 days' })
  }
  if (d.status === 'retired') {
    rows.push({ at: iso(-20), event: 'Retired', by: 'Ops admin', detail: 'Beyond economical repair' })
  }
  history[d.id] = rows.reverse()
}

export const deviceData = {
  all: () => devices,
  forClient: (clientId) => devices.filter((d) => d.clientId === clientId),
  history: (id) => history[id] ?? [],

  /** Warranty ending within the window, oldest first. */
  warrantyEnding: (days = 90) => devices
    .filter((d) => d.status !== 'retired')
    .map((d) => ({ ...d, daysOfWarranty:
      Math.round((new Date(d.warrantyEndsOn) - Date.now()) / 864e5) }))
    .filter((d) => d.daysOfWarranty <= days)
    .sort((a, b) => a.daysOfWarranty - b.daysOfWarranty),
}
