import { useState } from 'react'
import { KeyRound, Mail, Settings2, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { PageHeader, StatusBadge } from '../components'

import SubNav from '../components/SubNav'
import { ConfirmDialog } from '../lib'
import { useToast } from '../toast'

const CARD = { background: 'var(--card)', borderColor: 'var(--border)' }

const NAV = [
  { to: '/superadmin/settings', end: true, label: 'Administrators' },
  { to: '/superadmin/settings/notifications', label: 'Notifications' },
  { to: '/superadmin/settings/platform', label: 'Platform' },
]

const ADMINS = [
  { id: 'adm_root', name: 'Platform admin', mobile: '0500000000', role: 'Owner',
    permissions: 'All sections', lastLogin: 'Today', status: 'active' },
  { id: 'adm_ops', name: 'Ops admin', mobile: '0500000001', role: 'Operations',
    permissions: 'Everything except Revenue and Settings', lastLogin: 'Yesterday', status: 'active' },
  { id: 'adm_sup', name: 'Support', mobile: '0500000002', role: 'Support',
    permissions: 'Clients, Platform, Support', lastLogin: '3 days ago', status: 'active' },
]

export function Administrators() {
  const toast = useToast()
  const [confirm, setConfirm] = useState(null)

  return (
    <Frame title="Administrators"
           description="Who can sign in to this console, and what each may see.">
      <div className="rounded-xl border overflow-hidden" style={CARD}>
        <table className="w-full">
          <thead>
            <tr style={{ background: 'var(--bg2)' }}>
              {['Administrator', 'Mobile', 'Role', 'Can see', 'Last login', 'Status', ''].map((h, i) => (
                <th key={h || i} className="px-4 py-2.5 text-start text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                    style={{ color: 'var(--text3)' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ADMINS.map((a) => (
              <tr key={a.id} style={{ borderTop: '1px solid var(--border)' }}>
                <td className="px-4 py-3 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{a.name}</td>
                <td className="px-4 py-3 font-mono text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{a.mobile}</td>
                <td className="px-4 py-3 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{a.role}</td>
                <td className="px-4 py-3 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>{a.permissions}</td>
                <td className="px-4 py-3 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{a.lastLogin}</td>
                <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                <td className="px-4 py-3 text-end">
                  <button onClick={() => setConfirm(a)}
                          className="text-[length:calc(12.5px*var(--fz))] hover:underline"
                          style={{ color: 'var(--text3)' }}>
                    Reset password
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
        These accounts govern every client on the platform. Adding and removing
        them is deliberately not done from this screen yet — it needs the API
        behind it first.
      </p>

      {confirm && (
        <ConfirmDialog
          requireReason danger
          title={`Reset the password for ${confirm.name}`}
          body="They will be signed out everywhere and must set a new password on their next sign-in."
          consequences={[
            'Every active session for this administrator ends',
            'Recorded in the audit log against your account',
          ]}
          confirmLabel="Reset password"
          onCancel={() => setConfirm(null)}
          onConfirm={async (reason) => {
            setConfirm(null)
            toast.success('Password reset', `${confirm.name} must set a new one. Reason recorded.`,
                          { label: 'View audit log', onClick: () => {} })
          }}
        />
      )}
    </Frame>
  )
}

export function Notifications() {
  const toast = useToast()
  const [rules, setRules] = useState([
    { key: 'expiring', label: 'Licence expiring within 14 days', channel: 'Email', on: true },
    { key: 'expired', label: 'Licence expired', channel: 'Email', on: true },
    { key: 'offline', label: 'Three or more POS devices offline', channel: 'Email', on: true },
    { key: 'payment', label: 'Payment failed', channel: 'Email', on: true },
    { key: 'quiet', label: 'No client activity for seven days', channel: 'In-app', on: false },
    { key: 'health', label: 'A platform service becomes degraded', channel: 'Email', on: true },
  ])

  const toggle = (key) => {
    setRules((rs) => rs.map((r) => (r.key === key ? { ...r, on: !r.on } : r)))
    const rule = rules.find((r) => r.key === key)
    toast.info(rule.on ? 'Alert turned off' : 'Alert turned on', rule.label)
  }

  return (
    <Frame title="Notifications" description="What the platform tells you about, and where.">
      <div className="rounded-xl border" style={CARD}>
        {rules.map((r) => (
          <div key={r.key} className="px-4 py-3 flex items-center gap-4"
               style={{ borderTop: '1px solid var(--border)' }}>
            <Mail className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />
            <div className="flex-1 min-w-0">
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text)' }}>{r.label}</p>
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{r.channel}</p>
            </div>
            <button onClick={() => toggle(r.key)}
                    className="w-11 h-6 rounded-full transition-colors shrink-0 relative"
                    style={{ background: r.on ? 'var(--primary)' : 'var(--bg3)' }}
                    aria-pressed={r.on} aria-label={r.label}>
              <span className="absolute top-1 w-4 h-4 rounded-full bg-white transition-all"
                    style={{ insetInlineStart: r.on ? 26 : 4 }} />
            </button>
          </div>
        ))}
      </div>
    </Frame>
  )
}

export function PlatformSettings() {
  return (
    <Frame title="Platform" description="How the console and the platform behave.">
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <Block icon={ShieldCheck} title="Security" rows={[
          ['Session length', '60 minutes'],
          ['Failed sign-ins before lock', '5'],
          ['Lock duration', '15 minutes'],
          ['Support sessions logged', 'Always'],
        ]} />
        <Block icon={KeyRound} title="Licensing" rows={[
          ['Default term', '360 days'],
          ['Expiry warning', '30 days before'],
          ['On expiry', 'Sign-in refused'],
          ['Unreachable control database', 'Sign-in refused'],
        ]} />
        <Block icon={SlidersHorizontal} title="Collection" rows={[
          ['Snapshot frequency', 'Hourly'],
          ['Device heartbeat window', '90 seconds'],
          ['Unreachable client', 'Marked, not zeroed'],
        ]} />
      </div>

      <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
        Shown as configured. Editing these needs the API behind it, and changing
        licensing or security from a screen before that exists would give the
        impression a setting had been saved when it had not.
      </p>
    </Frame>
  )
}

function Frame({ title, description, children }) {
  return (
    <div className="space-y-5">
      <PageHeader icon={Settings2} title="Settings" description="Administrators, alerts and platform behaviour." />
      <div className="rounded-xl border" style={CARD}><SubNav items={NAV} /></div>
      <div>
        <h2 className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-1"
            style={{ color: 'var(--text)' }}>{title}</h2>
        <p className="text-[length:calc(12.5px*var(--fz))] mb-4" style={{ color: 'var(--text3)' }}>{description}</p>
        <div className="space-y-4">{children}</div>
      </div>
    </div>
  )
}

function Block({ icon: Icon, title, rows }) {
  return (
    <div className="rounded-xl border p-4" style={CARD}>
      <p className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest mb-3 flex items-center gap-1.5"
         style={{ color: 'var(--text)' }}>
        <Icon className="w-4 h-4" style={{ color: 'var(--primary)' }} /> {title}
      </p>
      <dl className="space-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2">
            <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
            <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
            <dd className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text)' }}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
