import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity, Ban, Blocks, Bug, Database, MonitorSmartphone, Timer, Building2, CalendarClock, ChevronDown, ClipboardList, Cpu, CreditCard, Eye, FileCheck2, FlaskConical, Gauge, Gavel, HeartPulse, History, Layers, LayoutDashboard, LifeBuoy, LogOut, Menu, Moon, Pencil, Plus, Receipt, RefreshCw, RotateCcw, Route, ScrollText, Search, Settings, Settings2, Smartphone, Sun, Terminal, TrendingUp, Users2, Wrench, X, Zap,
} from 'lucide-react'
import { useApp } from '../store/app'
import { DEMO_ON } from '../lib/demo'
import { PERSONAS } from '../lib/personas'
import { analyticsService, clientService } from './services'
import { TrailContext } from './components'
import NotificationBell from './components/Notifications'
import MissedActivity from './components/MissedActivity'
import { PendingKey, ShortcutHelp, useShortcuts } from './components/Keyboard'
import { AynMark, BlockUI, TooltipLayer, Typewriter, installErrorReporting, reportView } from './ayn'

/*
  The navigation, and the permission each entry needs.
 
  Declared here rather than checked inside each page, so an entry a person
  cannot use is never shown — a menu that leads to a refusal is worse than a
  shorter menu.
*/
const NAV = [
  { to: '/superadmin', end: true, icon: LayoutDashboard, label: 'Overview', perm: 'overview' },
  { to: '/superadmin/clients', icon: Building2, label: 'Clients', perm: 'clients' },
  {
    label: 'Platform', perm: 'platform',
    children: [
      { to: '/superadmin/platform/devices', icon: Smartphone, label: 'POS devices' },
      { to: '/superadmin/platform/users', icon: Users2, label: 'Users' },
      { to: '/superadmin/platform/usage', icon: Gauge, label: 'Usage' },
      { to: '/superadmin/platform/health', icon: HeartPulse, label: 'System health' },
    ],
  },
  {
    label: 'Subscriptions', perm: 'subscriptions', icon: CreditCard,
    children: [
      { to: '/superadmin/subscriptions', end: true, icon: CreditCard, label: 'Overview' },
      { to: '/superadmin/subscriptions/plans', icon: Layers, label: 'Plans' },
      { to: '/superadmin/subscriptions/expiry', icon: CalendarClock, label: 'Expiry' },
    ],
  },
  {
    label: 'ZATCA', perm: 'zatca', icon: FileCheck2,
    children: [
      { to: '/superadmin/zatca', end: true, icon: FileCheck2, label: 'Overview' },
      { to: '/superadmin/zatca/sync', icon: RefreshCw, label: 'Sync centre' },
      { to: '/superadmin/zatca/attention', icon: Gavel, label: 'Needs a decision' },
      { to: '/superadmin/zatca/registrations', icon: ClipboardList, label: 'Registrations' },
      { to: '/superadmin/zatca/onboarding', icon: Route, label: 'Onboarding' },
      { to: '/superadmin/zatca/merchants', icon: Building2, label: 'Merchants' },
      { to: '/superadmin/zatca/devices', icon: Cpu, label: 'EGS devices' },
      { to: '/superadmin/zatca/documents', icon: Receipt, label: 'Invoice history' },
      { to: '/superadmin/zatca/trial', icon: FlaskConical, label: 'Invoice testing' },
      { to: '/superadmin/zatca/tester', icon: Terminal, label: 'Relay tester' },
      { to: '/superadmin/zatca/qa', icon: FlaskConical, label: 'Test cases & QA' },
      { to: '/superadmin/zatca/config', icon: Settings2, label: 'Configuration' },
      { to: '/superadmin/zatca/audit', icon: History, label: 'Audit trail' },
      { to: '/superadmin/zatca/logs', icon: ScrollText, label: 'API logs' },
    ],
  },
  { to: '/superadmin/revenue', icon: TrendingUp, label: 'Revenue', perm: 'revenue' },
  {
    label: 'Analytics', perm: 'analytics', icon: Activity,
    children: [
      { to: '/superadmin/analytics/activity', icon: Users2, label: 'Client activity' },
      { to: '/superadmin/analytics', end: true, icon: Activity, label: 'Platform' },
    ],
  },
  { to: '/superadmin/errors', icon: Bug, label: 'Errors', perm: 'audit' },
  { to: '/superadmin/support', icon: LifeBuoy, label: 'Support', perm: 'support' },
  {
    label: 'Maintenance', perm: 'clients', icon: Wrench,
    children: [
      { to: '/superadmin/maintenance', end: true, icon: Layers, label: 'Master data' },
      { to: '/superadmin/maintenance/features', icon: Blocks, label: 'Type features' },
      { to: '/superadmin/maintenance/plans', icon: CreditCard, label: 'Plan features' },
      { to: '/superadmin/maintenance/lookup', icon: Search, label: 'Feature lookup' },
      { to: '/superadmin/maintenance/devices', icon: Cpu, label: 'Devices' },
    ],
  },
  {
    label: 'Audit', perm: 'audit', icon: ScrollText,
    children: [
      { to: '/superadmin/audit/activity', icon: History, label: 'Recent activity' },
      { to: '/superadmin/audit', end: true, icon: ScrollText, label: 'Admin actions' },
      { to: '/superadmin/audit/api', icon: Timer, label: 'API performance' },
      { to: '/superadmin/audit/sql', icon: Database, label: 'SQL performance' },
      { to: '/superadmin/audit/frontend', icon: MonitorSmartphone, label: 'Front-end audit' },
    ],
  },
  { to: '/superadmin/settings', icon: Settings, label: 'Settings', perm: 'settings' },
]

/* The order results appear in, coarsest first — a client is a bigger answer
   than one of its devices. */
const GROUP_ORDER = ['client', 'branch', 'device', 'user', 'subscription',
                     'invoice', 'issue', 'audit']

const KIND_LABEL = {
  client: 'Clients', branch: 'Branches', device: 'Devices', user: 'Users',
  subscription: 'Subscriptions', invoice: 'Invoices', issue: 'Issues', audit: 'Audit',
}

const CRUMBS = {
  '/superadmin': ['Overview'],
  '/superadmin/clients': ['Clients'],
  '/superadmin/clients/new': ['Clients', 'New client'],
  '/superadmin/platform/devices': ['Platform', 'POS devices'],
  '/superadmin/platform/users': ['Platform', 'Users'],
  '/superadmin/platform/usage': ['Platform', 'Usage'],
  '/superadmin/platform/health': ['Platform', 'System health'],
  '/superadmin/subscriptions': ['Subscriptions', 'Overview'],
  '/superadmin/subscriptions/plans': ['Subscriptions', 'Plans'],
  '/superadmin/subscriptions/expiry': ['Subscriptions', 'Expiry'],
  '/superadmin/audit/clients': ['Audit', 'Client activity'],
  '/superadmin/audit/activity': ['Audit', 'Recent activity'],
  '/superadmin/audit/api': ['Audit', 'API performance'],
  '/superadmin/audit/sql': ['Audit', 'SQL performance'],
  '/superadmin/audit/frontend': ['Audit', 'Front-end audit'],
  '/superadmin/analytics/activity': ['Analytics', 'Client activity'],
  '/superadmin/errors': ['Errors'],
  '/superadmin/maintenance': ['Maintenance', 'Master data'],
  '/superadmin/maintenance/features': ['Maintenance', 'Type features'],
  '/superadmin/maintenance/plans': ['Maintenance', 'Plan features'],
  '/superadmin/maintenance/lookup': ['Maintenance', 'Feature lookup'],
  '/superadmin/maintenance/devices': ['Maintenance', 'Devices'],
  '/superadmin/revenue': ['Revenue'],
  '/superadmin/analytics': ['Analytics'],
  '/superadmin/support': ['Support'],
  '/superadmin/audit': ['Audit log'],
  '/superadmin/settings': ['Settings'],
}

export default function SuperAdminLayout() {
  const loc = useLocation()
  const { theme, toggleTheme, signOut, admin, permissions, persona } = useApp()

  const [open, setOpen] = useState(true)
  const [drawer, setDrawer] = useState(false)
  const searchBox = useRef(null)

  /* "/" focuses the search, "g" then a letter jumps, "?" lists them all. */
  const { help, setHelp, pending } = useShortcuts({
    onSearch: () => searchBox.current?.focus(),
  })

  /* The drawer is for narrow screens; the collapse is for wide ones. Closing
     the drawer on every navigation keeps it from covering what was just
     opened. */
  useEffect(() => { setDrawer(false) }, [loc.pathname])

  const allowed = (perm) => !perm || !permissions || permissions.includes(perm)

  /* Front-end audit: which screens were opened; and every script error goes to the Errors page. */
  useEffect(() => { installErrorReporting() }, [])
  useEffect(() => { reportView(`#${loc.pathname}`, (CRUMBS[loc.pathname] ?? ['Client']).join(' › ')) }, [loc.pathname])

  const trail = useMemo(() => {
    const parts = CRUMBS[loc.pathname]
      ?? (loc.pathname.startsWith('/superadmin/clients/') ? ['Clients', 'Client'] : ['Overview'])

    return [{ label: 'Super Admin', to: '/superadmin' },
            ...parts.map((p, i) => ({ label: p, to: i === 0 ? undefined : undefined }))]
  }, [loc.pathname])

  return (
    <div className="flex h-screen flex-col overflow-hidden" style={{ background: 'var(--bg)' }}>
      {DEMO_ON && <DemoBar />}
      <div className="flex min-h-0 flex-1">
      {/* Wide screens: a column that collapses to icons. */}
      <SidebarColumn open={open} allowed={allowed} persona={persona} admin={admin} className="hidden lg:flex" />

      {/* Narrow screens: the same navigation over the page. */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setDrawer(false)}
             style={{ background: 'rgba(4,9,18,.6)' }}>
          <div onClick={(e) => e.stopPropagation()} className="h-full w-[260px]">
            <SidebarColumn open allowed={allowed} persona={persona} admin={admin} onClose={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <TrailContext.Provider value={trail}>
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden lg:my-2 lg:me-2 lg:rounded-2xl lg:border"
           style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
        <TopBar
          searchRef={searchBox}
          onBurger={() => { setOpen((o) => !o); setDrawer((d) => !d) }}
          theme={theme} toggleTheme={toggleTheme} signOut={signOut} admin={admin}
        />

        <main className="flex-1 overflow-y-auto">
          {/* Pages carry their own breadcrumbs inside the header, so there is
              no separate band above them taking a line of its own. */}
          <div className="px-5 py-4 min-h-full animate-fade-in">
            {routeAllowed(loc.pathname, allowed) ? <Outlet /> : <Forbidden />}
          </div>
        </main>
      </div>

      </TrailContext.Provider>
      </div>

      {help && <ShortcutHelp onClose={() => setHelp(false)} />}
      <PendingKey pending={pending} />

      {/* Shown once after sign-in, gone in fifteen seconds. */}
      <MissedActivity />
      <BlockUI />
      <TooltipLayer />
    </div>
  )
}

/* Which navigation permission a path needs. The menu hides what a persona
   cannot use; this stops the typed URL and the old bookmark. */
const PATH_PERMS = [
  ['/superadmin/zatca', 'zatca'], ['/superadmin/clients', 'clients'], ['/superadmin/platform', 'platform'],
  ['/superadmin/subscriptions', 'subscriptions'], ['/superadmin/revenue', 'revenue'],
  ['/superadmin/analytics', 'analytics'], ['/superadmin/support', 'support'],
  ['/superadmin/maintenance', 'clients'], ['/superadmin/audit', 'audit'], ['/superadmin/settings', 'settings'],
]

function routeAllowed(pathname, allowed) {
  const rule = PATH_PERMS.find(([prefix]) => pathname.startsWith(prefix))
  return !rule || allowed(rule[1])
}

function Forbidden() {
  return (
    <div className="min-h-[60vh] grid place-items-center text-center">
      <div className="max-w-md space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: 'var(--text3)' }}>403</p>
        <h1 className="text-2xl font-semibold" style={{ color: 'var(--text)' }}>Not part of your role</h1>
        <p style={{ color: 'var(--text2)' }}>This area is outside your persona's scope. Switch persona from the demo bar to see it.</p>
        <Link to="/superadmin" className="inline-block mt-2 rounded-lg border px-3 py-2 font-medium"
              style={{ borderColor: 'var(--border)', color: 'var(--text)', background: 'var(--card)' }}>Back to overview</Link>
      </div>
    </div>
  )
}

/** Mock mode only: who you are, swap persona, reset console changes. */
function DemoBar() {
  const { persona, signInAs, resetDemo } = useApp()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="h-9 shrink-0 flex items-center gap-2 px-3 sm:px-4 text-[12px]"
         style={{ background: 'var(--demo-bar)', color: '#d4d4d8' }}>
      <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium text-white" style={{ background: 'rgba(255,255,255,.1)' }}>
        <FlaskConical className="w-3 h-3" /> <span className="hidden sm:inline">Offline demo</span>
      </span>
      <span className="hidden md:inline text-white font-medium">Control plane</span>
      <span className="hidden md:inline opacity-50">/</span>
      <select
        aria-label="Switch persona"
        value={persona?.id ?? ''}
        onChange={(e) => {
          const next = PERSONAS.find((p) => p.id === e.target.value)
          if (next) { signInAs(next); navigate('/superadmin') }
        }}
        className="bg-transparent text-white font-medium outline-none cursor-pointer max-w-[60vw] truncate"
      >
        {!persona && <option value="">Demo admin</option>}
        {PERSONAS.map((p) => <option key={p.id} value={p.id} style={{ color: '#111' }}>{p.name} · {p.title}</option>)}
      </select>
      <span className="ms-auto hidden lg:inline opacity-60">Changes are stored in this browser only</span>
      {confirm ? (
        <span className="inline-flex items-center gap-1.5 lg:ms-2">
          <span className="hidden sm:inline">Discard all console changes?</span>
          <button onClick={resetDemo} className="rounded px-2 py-1 font-semibold text-white" style={{ background: 'var(--danger)' }}>Reset</button>
          <button onClick={() => setConfirm(false)} className="rounded px-2 py-1 text-white">Cancel</button>
        </span>
      ) : (
        <button onClick={() => setConfirm(true)} className="inline-flex items-center gap-1.5 rounded px-2 py-1 font-medium text-white lg:ms-2 hover:bg-white/10">
          <RotateCcw className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Reset demo data</span>
        </button>
      )}
    </div>
  )
}

function SidebarColumn({ open, allowed, className = '', onClose, persona, admin }) {
  return (
    <aside className={`flex flex-col shrink-0 transition-all duration-200 ${className}`}
           style={{ width: open ? 248 : 72, background: 'var(--sidebar-bg)' }}>
      <div className="px-3 pt-3 shrink-0">
      <div className="flex items-center gap-2.5 rounded-xl border p-2"
           style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}>
        <AynMark size={32} rounded="rounded-lg" />
        {open && (
          <div className="min-w-0">
            <p className="text-[13px] font-semibold truncate" style={{ color: 'var(--text)' }}>
              Ayn
            </p>
            <p className="text-[11.5px] truncate" style={{ color: 'var(--text3)' }}>Control plane · عين</p>
          </div>
        )}
        {onClose && (
          <button onClick={onClose} className="ms-auto w-8 h-8 grid place-items-center"
                  style={{ color: 'var(--text3)' }} aria-label="Close menu">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
        {open && <p className="px-2.5 pb-1.5 text-[12px] font-medium" style={{ color: 'var(--text3)' }}>Main menu</p>}
        {NAV.filter((n) => allowed(n.perm)).map((item) =>
          item.children
            ? <Group key={item.label} item={item} open={open} />
            : <Item key={item.to} {...item} open={open} />)}
      </nav>

      <div className="px-3 pb-3">
        <div className="flex items-center gap-2.5 rounded-xl border p-2"
             style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}>
          <span className="w-8 h-8 rounded-full grid place-items-center text-[11px] font-semibold shrink-0"
                style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{persona?.initials ?? 'DA'}</span>
          {open && (
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold truncate" style={{ color: 'var(--text)' }}>{admin}</span>
              <span className="block text-[11.5px] truncate" style={{ color: 'var(--text3)' }}>{persona?.title ?? 'Platform admin'}</span>
            </span>
          )}
        </div>
      </div>
    </aside>
  )
}

function Item({ to, end, icon: Icon, label, open, nested }) {
  return (
    <NavLink
      to={to} end={end}
      /* The label becomes a tooltip when collapsed. Icons alone are a memory
         test, and the one you need is always the one you cannot place. */
      title={open ? undefined : label}
      className={`flex items-center gap-2.5 h-9 px-2.5 rounded-lg border transition-colors ${nested ? 'ps-9' : ''}`}
      style={({ isActive }) => isActive
        ? { background: 'var(--card)', color: 'var(--text)', borderColor: 'var(--border)',
            boxShadow: 'var(--shadow)', fontWeight: 600 }
        : { color: 'var(--text2)', borderColor: 'transparent' }}
    >
      {Icon && <Icon className="w-4 h-4 shrink-0" />}
      {open && <span className="text-[12.5px] font-medium truncate">{label}</span>}
    </NavLink>
  )
}

function Group({ item, open }) {
  const loc = useLocation()
  const inside = item.children.some((c) => loc.pathname.startsWith(c.to))
  const [expanded, setExpanded] = useState(inside)

  useEffect(() => { if (inside) setExpanded(true) }, [inside])

  if (!open) {
    return <>{item.children.map((c) => <Item key={c.to} {...c} open={false} />)}</>
  }

  return (
    <div>
      <button onClick={() => setExpanded(!expanded)}
              className="w-full flex items-center gap-2.5 h-9 px-2.5 rounded-lg"
              style={{ color: inside ? 'var(--text)' : 'var(--text2)', fontWeight: inside ? 600 : 500 }}>
        {item.icon ? <item.icon className="w-4 h-4 shrink-0" /> : <Gauge className="w-4 h-4 shrink-0" />}
        <span className="text-[12.5px] font-medium flex-1 text-start">{item.label}</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? '' : '-rotate-90'}`} />
      </button>
      {expanded && item.children.map((c) => <Item key={c.to} {...c} open nested />)}
    </div>
  )
}

/**
 * The half-dozen places people actually go.
 *
 * Next to the bell rather than buried in the sidebar, because the sidebar is
 * organised by what things are and this is organised by what gets done.
 */
function QuickLinks() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef(null)

  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [])

  const LINKS = [
    [Plus, 'Add a client', '/superadmin/clients/new', 'Seven-step wizard'],
    [CalendarClock, 'Expiring soon', '/superadmin/subscriptions/expiry', 'Renew before they lapse'],
    [Wrench, 'Master data', '/superadmin/maintenance', 'Cities, types, methods, reasons'],
    [ScrollText, 'Audit log', '/superadmin/audit', null],
  ]

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)} title="Quick actions"
              className="w-9 h-9 rounded-lg grid place-items-center"
              style={{ color: open ? 'var(--primary)' : 'var(--text2)' }} aria-label="Quick actions">
        <Zap className="w-4 h-4" />
      </button>

      {open && (
        <div className="absolute end-0 top-11 w-[270px] rounded-xl border overflow-hidden z-50"
             style={{ background: 'var(--card)', borderColor: 'var(--border)',
                      boxShadow: 'var(--shadow-md)' }}>
          <p className="px-4 py-2.5 text-[12.5px] font-bold uppercase tracking-widest"
             style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)',
                      color: 'var(--text)' }}>Quick actions</p>

          {LINKS.map(([Icon, label, to, hint]) => (
            <button key={to} onClick={() => { setOpen(false); navigate(to) }}
                    className="w-full px-4 py-2 text-start flex items-center gap-2.5">
              <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
              <span className="min-w-0">
                <span className="block text-[12.5px] truncate" style={{ color: 'var(--text)' }}>{label}</span>
                {hint && (
                  <span className="block text-[12.5px] truncate" style={{ color: 'var(--text3)' }}>{hint}</span>
                )}
              </span>
            </button>
          ))}

          <p className="px-4 py-2 text-[12.5px]"
             style={{ borderTop: '1px solid var(--border)', color: 'var(--text3)' }}>
            Press <kbd className="font-mono">?</kbd> for keyboard shortcuts
          </p>
        </div>
      )}
    </div>
  )
}

function TopBar({ onBurger, theme, toggleTheme, signOut, admin, searchRef }) {
  const navigate = useNavigate()
  const [alerts, setAlerts] = useState([])

  /* The clients needing attention are the alerts — derived from the same rules
     the dashboard shows, so the bell and the panel can never disagree. */
  useEffect(() => {
    clientService.needingAttention()
      .then((rows) => setAlerts(rows.map((c) => ({
        id: c.id, clientId: c.id, clientName: c.name,
        kind: c.priority === 'high' ? 'error' : 'warning',
        title: c.issue,
        body: c.otherIssues?.length ? `and ${c.otherIssues.length} more signal${c.otherIssues.length === 1 ? '' : 's'}` : c.plan,
        at: new Date(Date.now() - Math.random() * 6 * 3600e3).toISOString(),
      }))))
      .catch(() => setAlerts([]))
  }, [])
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [focused, setFocused] = useState(false)
  const [recent, setRecent] = useState([])
  const box = useRef(null)

  /* Recently opened clients and the ones needing attention, so an empty search
     box still offers somewhere to go. Typing a name you already know is work
     the console can save. */
  useEffect(() => {
    if (!focused || recent.length) return
    clientService.needingAttention()
      .then((rows) => setRecent(rows.slice(0, 4)))
      .catch(() => {})
  }, [focused, recent.length])

  /* Debounced, because a search over seven record types should not run on
     every keystroke. */
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return }
    setBusy(true)
    const t = setTimeout(() => {
      analyticsService.search(q).then(setResults).catch(() => setResults([]))
        .finally(() => setBusy(false))
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    const away = (e) => {
      if (box.current && !box.current.contains(e.target)) { setResults([]); setFocused(false) }
    }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [])

  const initials = (admin ?? 'SA').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()

  return (
    <header className="h-14 shrink-0 flex items-center gap-3 px-4"
            style={{ background: 'var(--card)', borderBottom: '1px solid var(--border)' }}>
      <button onClick={onBurger} className="w-9 h-9 rounded-lg grid place-items-center shrink-0"
              style={{ color: 'var(--text2)' }} title="Toggle menu" aria-label="Toggle menu">
        <Menu className="w-4 h-4" />
      </button>

      <div className="relative flex-1 max-w-xl" ref={box}>
        <div className="flex items-center gap-2 px-3 rounded-lg border"
             style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)}
                 placeholder="Search clients, branches, devices, users, subscriptions"
                 className="w-full py-2 bg-transparent outline-none text-[12.5px]"
                 style={{ color: 'var(--text)' }} />
          {q ? (
            <button onClick={() => { setQ(''); setResults([]) }} style={{ color: 'var(--text3)' }}
                    title="Clear" aria-label="Clear search">
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            /* Shown rather than documented. A shortcut nobody discovers is a
               shortcut nobody has. */
            <kbd className="px-1.5 py-0.5 rounded-md border font-mono text-[12.5px] shrink-0 hidden sm:block"
                 title="Press / to search"
                 style={{ background: 'var(--card)', borderColor: 'var(--border)',
                          color: 'var(--text3)' }}>/</kbd>
          )}
        </div>

        {/* Before anything is typed: where you were, and where people go. */}
        {focused && q.trim().length < 2 && (
          <div className="absolute top-11 inset-x-0 rounded-xl border overflow-hidden z-50 max-h-[420px] overflow-y-auto"
               style={{ background: 'var(--card)', borderColor: 'var(--border)',
                        boxShadow: 'var(--shadow-md)' }}>
            {recent.length > 0 && (
              <div>
                <p className="px-4 pt-3 pb-1 text-[12.5px] font-bold uppercase tracking-widest"
                   style={{ color: 'var(--text3)' }}>Needs attention</p>
                {recent.map((r) => (
                  <button key={r.id}
                          onClick={() => { setFocused(false); navigate(`/superadmin/clients/${r.id}`) }}
                          className="w-full px-4 py-2 text-start flex items-center gap-2.5">
                    <Building2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--warning)' }} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] truncate" style={{ color: 'var(--text)' }}>
                        {r.name}
                      </span>
                      <span className="block text-[12.5px] truncate" style={{ color: 'var(--text3)' }}>
                        {r.issue}
                      </span>
                    </span>
                    <span className="font-mono text-[12.5px] shrink-0" style={{ color: 'var(--text3)' }}>
                      {r.id}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div style={{ borderTop: recent.length ? '1px solid var(--border)' : undefined }}>
              <p className="px-4 pt-3 pb-1 text-[12.5px] font-bold uppercase tracking-widest"
                 style={{ color: 'var(--text3)' }}>Quick links</p>
              {[
                [Users2, 'Clients', '/superadmin/clients'],
                [CreditCard, 'Subscriptions', '/superadmin/subscriptions'],
                [CalendarClock, 'Expiring subscriptions', '/superadmin/subscriptions/expiry'],
                [Smartphone, 'POS devices', '/superadmin/platform/devices'],
                [LifeBuoy, 'Support issues', '/superadmin/support'],
                [ScrollText, 'Audit log', '/superadmin/audit'],
              ].map(([Icon, label, to]) => (
                <button key={to} onClick={() => { setFocused(false); navigate(to) }}
                        className="w-full px-4 py-2 text-start flex items-center gap-2.5 text-[12.5px]"
                        style={{ color: 'var(--text2)' }}>
                  <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} /> {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {q.trim().length >= 2 && (
          <div className="absolute top-11 inset-x-0 rounded-lg border overflow-hidden z-50 max-h-[360px] overflow-y-auto"
               style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-md)' }}>
            {busy && (
              <p className="px-4 py-3 text-[12.5px]" style={{ color: 'var(--text3)' }}>Searching…</p>
            )}

            {!busy && results.length === 0 && (
              <p className="px-4 py-3 text-[12.5px]" style={{ color: 'var(--text3)' }}>
                Nothing matches “{q.trim()}”.
              </p>
            )}

            {/* Grouped by kind, so a list of eight is read as four kinds of
                two rather than eight things that happen to match. */}
            {GROUP_ORDER.filter((kind) => results.some((r) => r.kind === kind)).map((kind) => (
              <div key={kind}>
                <p className="px-4 pt-3 pb-1 text-[12.5px] font-bold uppercase tracking-widest"
                   style={{ color: 'var(--text3)' }}>
                  {KIND_LABEL[kind] ?? kind}
                </p>
                <div className="border-b" style={{ borderColor: 'var(--border)' }} />

                {results.filter((r) => r.kind === kind).map((r) => (
                  <button key={`${r.kind}-${r.id}`}
                          onClick={() => { setQ(''); setResults([]); navigate(r.to) }}
                          className="w-full px-4 py-2 text-start block">
                    <span className="block text-[12.5px] truncate" style={{ color: 'var(--text)' }}>
                      {r.title}
                    </span>
                    <span className="block text-[12.5px] truncate" style={{ color: 'var(--text3)' }}>
                      {r.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 ms-auto shrink-0">
        <Typewriter className="hidden md:inline-flex text-[13px] font-semibold me-2 min-w-[150px] justify-end" style={{ color: 'var(--text2)' }} />
        <QuickLinks />
        <NotificationBell items={alerts} />

        <button onClick={toggleTheme} className="w-9 h-9 rounded-lg grid place-items-center"
                style={{ color: 'var(--text2)' }}
                title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}>
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="w-8 h-8 rounded-full grid place-items-center font-bold text-[12.5px]"
             style={{ background: 'var(--primary-light)', color: 'var(--primary)' }}
             title={admin ?? 'Super Admin'}>{initials}</div>

        <button onClick={signOut} className="w-9 h-9 rounded-lg grid place-items-center"
                style={{ color: 'var(--text2)' }} title="Sign out" aria-label="Sign out">
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  )
}
