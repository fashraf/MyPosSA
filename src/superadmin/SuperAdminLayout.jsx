import { useEffect, useMemo, useRef, useState } from 'react'
import { FreshBar, FontSize, MadeIn } from './shell'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity, Ban, CalendarDays, Mail, Stethoscope, Blocks, Bug, Database, MonitorSmartphone, Timer, Building2, CalendarClock, ChevronDown, ClipboardList, Cpu, CreditCard, Eye, FileCheck2, FlaskConical, Gauge, Gavel, HeartPulse, History, Layers, LayoutDashboard, LifeBuoy, LogOut, Menu, Moon, Pencil, Plus, Receipt, RefreshCw, RotateCcw, Route, ScrollText, Search, Send, Settings, Settings2, Smartphone, Sun, Terminal, TrendingUp, Users2, Wrench, X, Zap,
  LayoutList,
  QrCode,
  Sparkles,
} from 'lucide-react'
import { useApp } from '../store/app'
import { DEMO_ON } from '../lib/demo'
import { PERSONAS } from '../lib/personas'
import { analyticsService, clientService, observability } from './services'
import { USE_MOCKS } from '../lib/env'
import { TrailContext } from './components'
import NotificationBell from './components/Notifications'
import MissedActivity from './components/MissedActivity'
import { PendingKey, ShortcutHelp, useShortcuts } from './components/Keyboard'
import { AynMark, AynWord, BlockUI, Confirm, TooltipLayer, installErrorReporting, reportView, useBalancedGrids } from './ayn'
import { PulseOrb, SearchWindow, useStaySignedIn } from './quick'

/*
  The navigation, and the permission each entry needs.
 
  Declared here rather than checked inside each page, so an entry a person
  cannot use is never shown — a menu that leads to a refusal is worse than a
  shorter menu.
*/
const NAV = [
  { to: '/superadmin', end: true, icon: LayoutDashboard, label: 'Overview', perm: 'overview' },
  { to: '/superadmin/clients', icon: Building2, label: 'Clients', perm: 'clients' },
  { to: '/superadmin/checkup', icon: Stethoscope, label: 'Check-up', perm: 'platform' },
  { to: '/superadmin/calendar', icon: CalendarDays, label: 'Calendar', perm: 'platform' },
  {
    label: 'Operations', perm: 'platform', icon: Activity,
    children: [
      { to: '/superadmin/sessions', icon: CalendarClock, label: 'Sessions (open / close)' },
      { to: '/superadmin/orders/speed', icon: Timer, label: 'Order & print speed' },
      { to: '/superadmin/platform/devices', icon: Smartphone, label: 'POS devices' },
      { to: '/superadmin/platform/users', icon: Users2, label: 'Users' },
    ],
  },
  {
    label: 'Health', perm: 'platform', icon: HeartPulse,
    children: [
      { to: '/superadmin/platform/health', icon: HeartPulse, label: 'System health' },
      { to: '/superadmin/platform/usage', icon: Gauge, label: 'Usage & server load' },
      { to: '/superadmin/errors', icon: Bug, label: 'Errors' },
      { to: '/superadmin/messages', icon: Mail, label: 'Messaging (email / SMS)' },
      { to: '/superadmin/devices/health', icon: Smartphone, label: 'Devices (live health)' },
    ],
  },
  {
    label: 'Subscriptions', perm: 'subscriptions', icon: CreditCard,
    children: [
      { to: '/superadmin/subscriptions', end: true, icon: CreditCard, label: 'Overview' },
      { to: '/superadmin/billing', end: true, icon: CreditCard, label: 'Billing & payments' },
      { to: '/superadmin/billing/plans', icon: Layers, label: 'Plans & prices' },
      { to: '/superadmin/billing/coupons', icon: Layers, label: 'Coupons' },
      { to: '/superadmin/billing/reminders', icon: CalendarClock, label: 'Reminders' },
      { to: '/superadmin/billing/log', icon: CreditCard, label: 'Payment log' },
      { to: '/superadmin/billing/settings', icon: CreditCard, label: 'Moyasar & rules' },
      { to: '/superadmin/subscriptions/expiry', icon: CalendarClock, label: 'Expiry' },
    ],
  },
  { to: '/superadmin/revenue', icon: TrendingUp, label: 'Revenue', perm: 'revenue' },
  { to: '/superadmin/zatca', icon: FileCheck2, label: 'ZATCA phase 2', perm: 'zatca' },
  {
    label: 'Analytics', perm: 'analytics', icon: Activity,
    children: [
      { to: '/superadmin/trends', icon: TrendingUp, label: 'Trends' },
      { to: '/superadmin/analytics/activity', icon: Users2, label: 'Client activity' },
    ],
  },
  {
    /* Watching the clients: their APIs, queries, failures and screens (not Ayn's own). */
    label: 'Client audit', perm: 'audit', icon: ScrollText,
    children: [
      { to: '/superadmin/audit/api', icon: Timer, label: 'API performance' },
      { to: '/superadmin/audit/sql', icon: Database, label: 'SQL performance' },
      { to: '/superadmin/audit/failures', icon: Bug, label: 'Failures by client' },
      { to: '/superadmin/audit/activity', icon: History, label: 'Recent activity' },
      { to: '/superadmin/audit/messages', icon: Send, label: 'Emails & SMS' },
      { to: '/superadmin/audit/frontend', icon: MonitorSmartphone, label: 'Front-end audit' },
    ],
  },
  { to: '/superadmin/maintenance', icon: Wrench, label: 'Master data', perm: 'clients' },
  { to: '/superadmin/type-menu', icon: LayoutList, label: 'Type menu', perm: 'clients' },
  { to: '/superadmin/ai-menu', icon: Sparkles, label: 'AI menu import', perm: 'clients' },
  {
    label: 'Settings', perm: 'settings', icon: Settings2,
    children: [
      { to: '/superadmin/client-settings', icon: Send, label: 'Client notifications', end: true },
      { to: '/superadmin/client-settings/qr', icon: QrCode, label: 'QR code' },
      { to: '/superadmin/client-settings/ai', icon: Sparkles, label: 'AI menu import' },
    ],
  },
  {
    label: 'Administrators', perm: 'settings', icon: Settings,
    children: [
      { to: '/superadmin/settings', end: true, icon: Users2, label: 'Accounts' },
      { to: '/superadmin/audit/admin', icon: ScrollText, label: 'Ayn actions' },
      { to: '/superadmin/settings/reports', icon: Mail, label: 'Email reports' },
    ],
  },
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
  '/superadmin/checkup': ['Check-up'],
  '/superadmin/messages': ['Health', 'Messaging'],
  '/superadmin/calendar': ['Calendar'],
  '/superadmin': ['Overview'],
  '/superadmin/clients': ['Clients'],
  '/superadmin/clients/new': ['Clients', 'New client'],
  '/superadmin/platform/devices': ['Platform', 'POS devices'],
  '/superadmin/platform/users': ['Platform', 'Users'],
  '/superadmin/platform/usage': ['Platform', 'Usage'],
  '/superadmin/platform/health': ['Platform', 'System health'],
  '/superadmin/subscriptions': ['Subscriptions', 'Overview'],
  '/superadmin/subscriptions/plans': ['Subscriptions', 'Plans'],
  '/superadmin/billing': ['Subscriptions', 'Billing'],
  '/superadmin/billing/plans': ['Subscriptions', 'Plans & prices'],
  '/superadmin/billing/coupons': ['Subscriptions', 'Coupons'],
  '/superadmin/billing/reminders': ['Subscriptions', 'Reminders'],
  '/superadmin/billing/invoices': ['Subscriptions', 'Payments'],
  '/superadmin/billing/log': ['Subscriptions', 'Payment log'],
  '/superadmin/billing/settings': ['Subscriptions', 'Moyasar & rules'],
  '/superadmin/subscriptions/expiry': ['Subscriptions', 'Expiry'],
  '/superadmin/audit/clients': ['Audit', 'Client activity'],
  '/superadmin/audit/activity': ['Audit', 'Recent activity'],
  '/superadmin/audit/messages': ['Client audit', 'Emails & SMS'],
  '/superadmin/audit/api': ['Client audit', 'API performance'],
  '/superadmin/audit/failures': ['Client audit', 'Failures by client'],
  '/superadmin/audit/admin': ['Administrators', 'Ayn actions'],
  '/superadmin/audit/sql': ['Audit', 'SQL performance'],
  '/superadmin/audit/frontend': ['Audit', 'Front-end audit'],
  '/superadmin/analytics/activity': ['Analytics', 'Client activity'],
  '/superadmin/errors': ['Health', 'Errors'],
  '/superadmin/sessions': ['Operations', 'Sessions'],
  '/superadmin/orders/speed': ['Operations', 'Order & print speed'],
  '/superadmin/trends': ['Analytics', 'Trends'],
  '/superadmin/zatca': ['ZATCA phase 2'],
  '/superadmin/settings': ['Administrators'],
  '/superadmin/settings/reports': ['Administrators', 'Email reports'],
  '/superadmin/client-settings': ['Settings', 'Client notifications'],
  '/superadmin/client-settings/qr': ['Settings', 'QR code'],
  '/superadmin/client-settings/ai': ['Settings', 'AI menu import'],
  '/superadmin/maintenance': ['Maintenance', 'Master data'],
  '/superadmin/type-menu': ['Maintenance', 'Type menu'],
  '/superadmin/ai-menu': ['Maintenance', 'AI menu import'],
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
  useStaySignedIn()
  const mainRef = useRef(null)
  useBalancedGrids(mainRef)
  /* Ctrl+F (or Ctrl+K) opens the search window instead of the browser's find. */
  const [searching, setSearching] = useState(false)
  useEffect(() => {
    const k = (e) => { if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'k')) { e.preventDefault(); setSearching(true) } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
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
          theme={theme} toggleTheme={toggleTheme} signOut={signOut} admin={admin} onSearch={() => setSearching(true)}
        />

        <main ref={mainRef} className="flex-1 overflow-y-auto">
          {/* Pages carry their own breadcrumbs inside the header, so there is
              no separate band above them taking a line of its own. */}
          <div key={loc.pathname} className="px-3 sm:px-5 py-4 min-h-[calc(100%-2rem)] animate-fade-in">
            {routeAllowed(loc.pathname, allowed) ? <Outlet /> : <Forbidden />}
          </div>
          <MadeIn />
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
      {!DEMO_ON && <PulseOrb />}
      <SearchWindow open={searching} onClose={() => setSearching(false)} />
    </div>
  )
}

/* Which navigation permission a path needs. The menu hides what a persona
   cannot use; this stops the typed URL and the old bookmark. */
const PATH_PERMS = [
  ['/superadmin/zatca', 'zatca'], ['/superadmin/clients', 'clients'], ['/superadmin/platform', 'platform'],
  ['/superadmin/sessions', 'platform'], ['/superadmin/orders', 'platform'], ['/superadmin/trends', 'analytics'], ['/superadmin/errors', 'audit'],
  ['/superadmin/subscriptions', 'subscriptions'], ['/superadmin/revenue', 'revenue'],
  ['/superadmin/analytics', 'analytics'], ['/superadmin/support', 'support'],
  ['/superadmin/maintenance', 'clients'], ['/superadmin/audit', 'audit'], ['/superadmin/settings', 'settings'], ['/superadmin/client-settings', 'settings'],
]

function routeAllowed(pathname, allowed) {
  const rule = PATH_PERMS.find(([prefix]) => pathname.startsWith(prefix))
  return !rule || allowed(rule[1])
}

function Forbidden() {
  return (
    <div className="min-h-[60vh] grid place-items-center text-center">
      <div className="max-w-md space-y-2">
        <p className="text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-widest" style={{ color: 'var(--text3)' }}>403</p>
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
    <div className="h-9 shrink-0 flex items-center gap-2 px-3 sm:px-4 text-[length:calc(12px*var(--fz))]"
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
            <p className="text-[length:calc(13px*var(--fz))] font-semibold min-h-[19px]" style={{ color: 'var(--text)' }}>
              <AynWord />
            </p>
            <p className="text-[length:calc(11.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>Control plane</p>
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
        {open && <p className="px-2.5 pb-1.5 text-[length:calc(12px*var(--fz))] font-medium" style={{ color: 'var(--text3)' }}>Main menu</p>}
        {NAV.filter((n) => allowed(n.perm)).map((item) =>
          item.children
            ? <Group key={item.label} item={item} open={open} />
            : <Item key={item.to} {...item} open={open} />)}
      </nav>

      <div className="px-3 pb-3">
        <div className="flex items-center gap-2.5 rounded-xl border p-2"
             style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}>
          <span className="w-8 h-8 rounded-full grid place-items-center text-[length:calc(11px*var(--fz))] font-semibold shrink-0"
                style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{persona?.initials ?? 'DA'}</span>
          {open && (
            <span className="min-w-0">
              <span className="block text-[length:calc(13px*var(--fz))] font-semibold truncate" style={{ color: 'var(--text)' }}>{admin}</span>
              <span className="block text-[length:calc(11.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>{persona?.title ?? 'Platform admin'}</span>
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
      {open && <span className="text-[length:calc(12.5px*var(--fz))] font-medium truncate">{label}</span>}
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
        <span className="text-[length:calc(12.5px*var(--fz))] font-medium flex-1 text-start">{item.label}</span>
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
    [Bug, 'Errors', '/superadmin/errors', 'Everything that failed'],
    [Gauge, 'Server load', '/superadmin/platform/usage', 'CPU, memory, disk'],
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
          <p className="px-4 py-2.5 text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
             style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)',
                      color: 'var(--text)' }}>Quick actions</p>

          {LINKS.map(([Icon, label, to, hint]) => (
            <button key={to} onClick={() => { setOpen(false); navigate(to) }}
                    className="w-full px-4 py-2 text-start flex items-center gap-2.5">
              <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
              <span className="min-w-0">
                <span className="block text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text)' }}>{label}</span>
                {hint && (
                  <span className="block text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>{hint}</span>
                )}
              </span>
            </button>
          ))}

          <p className="px-4 py-2 text-[length:calc(12.5px*var(--fz))]"
             style={{ borderTop: '1px solid var(--border)', color: 'var(--text3)' }}>
            Press <kbd className="font-mono">?</kbd> for keyboard shortcuts
          </p>
        </div>
      )}
    </div>
  )
}

function TopBar({ onBurger, theme, toggleTheme, signOut, admin, searchRef, onSearch }) {
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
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
        at: null,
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
      /* One search across clients, orders (invoice number), users, errors, versions, health and screens. */
      (USE_MOCKS ? analyticsService.search(q).then((rows) => rows.map((r) => ({ ...r, group: KIND_LABEL[r.kind] ?? r.kind })))
        : observability.find(q).then((d) => d.groups.flatMap((g) => g.items.map((r, i) => ({ ...r, id: `${g.group}-${i}`, group: g.group })))))
        .then(setResults).catch(() => setResults([]))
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
    <header className="h-14 shrink-0 flex items-center gap-1.5 sm:gap-3 px-2 sm:px-4"
            style={{ background: 'var(--card)', borderBottom: '1px solid var(--border)' }}>
      <button onClick={onBurger} className="w-9 h-9 rounded-lg grid place-items-center shrink-0"
              style={{ color: 'var(--text2)' }} title="Toggle menu" aria-label="Toggle menu">
        <Menu className="w-4 h-4" />
      </button>

      <div className="relative flex-1 max-w-xl" ref={box}>
        {/* Clicking the box (or Ctrl+F) opens the search window. */}
        <div className="flex items-center gap-2 px-3 rounded-lg border cursor-pointer" onClick={onSearch}
             title="Search (Ctrl+F)" style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} readOnly
                 placeholder="Search clients, invoice no., users, errors, versions, health…  (Ctrl+F)"
                 className="w-full py-2 bg-transparent outline-none text-[length:calc(12.5px*var(--fz))]"
                 style={{ color: 'var(--text)' }} />
          {q ? (
            <button onClick={() => { setQ(''); setResults([]) }} style={{ color: 'var(--text3)' }}
                    title="Clear" aria-label="Clear search">
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            /* Shown rather than documented. A shortcut nobody discovers is a
               shortcut nobody has. */
            <kbd className="px-1.5 py-0.5 rounded-md border font-mono text-[length:calc(12.5px*var(--fz))] shrink-0 hidden sm:block"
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
                <p className="px-4 pt-3 pb-1 text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                   style={{ color: 'var(--text3)' }}>Needs attention</p>
                {recent.map((r) => (
                  <button key={r.id}
                          onClick={() => { setFocused(false); navigate(`/superadmin/clients/${r.id}`) }}
                          className="w-full px-4 py-2 text-start flex items-center gap-2.5">
                    <Building2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--warning)' }} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text)' }}>
                        {r.name}
                      </span>
                      <span className="block text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>
                        {r.issue}
                      </span>
                    </span>
                    <span className="font-mono text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>
                      {r.id}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div style={{ borderTop: recent.length ? '1px solid var(--border)' : undefined }}>
              <p className="px-4 pt-3 pb-1 text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest"
                 style={{ color: 'var(--text3)' }}>Quick links</p>
              {[
                [Users2, 'Clients', '/superadmin/clients'],
                [CreditCard, 'Subscriptions', '/superadmin/subscriptions'],
                [CalendarClock, 'Expiring subscriptions', '/superadmin/subscriptions/expiry'],
                [Smartphone, 'POS devices', '/superadmin/platform/devices'],
                [Bug, 'Errors', '/superadmin/errors'],
                [HeartPulse, 'System health', '/superadmin/platform/health'],
                [TrendingUp, 'Revenue', '/superadmin/revenue'],
                [FileCheck2, 'ZATCA phase 2', '/superadmin/zatca'],
              ].map(([Icon, label, to]) => (
                <button key={to} onClick={() => { setFocused(false); navigate(to) }}
                        className="w-full px-4 py-2 text-start flex items-center gap-2.5 text-[length:calc(12.5px*var(--fz))]"
                        style={{ color: 'var(--text2)' }}>
                  <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} /> {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {q.trim().length >= 2 && (
          <div className="absolute top-11 inset-x-0 rounded-xl border overflow-hidden z-50 max-h-[480px] overflow-y-auto"
               style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-md)' }}>
            {busy && (
              <p className="px-4 py-3 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Searching…</p>
            )}

            {!busy && results.length === 0 && (
              <p className="px-4 py-3 text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                Nothing matches “{q.trim()}”.
              </p>
            )}

            {/* Grouped by kind, so a list of eight is read as four kinds of
                two rather than eight things that happen to match. */}
            {[...new Set(results.map((r) => r.group))].map((group) => (
              <div key={group}>
                <p className="px-4 pt-3 pb-1 text-[length:calc(11px*var(--fz))] font-semibold uppercase tracking-widest"
                   style={{ color: 'var(--text3)' }}>
                  {group}
                </p>
                <div className="border-b border-dotted" style={{ borderColor: 'var(--border2)' }} />

                {results.filter((r) => r.group === group).map((r) => (
                  <button key={`${r.kind}-${r.id}`}
                          onClick={() => { setQ(''); setResults([]); navigate(r.to) }}
                          className="w-full px-4 py-2 text-start block">
                    <span className="block text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text)' }}>
                      {r.title}
                    </span>
                    <span className="block text-[length:calc(12.5px*var(--fz))] truncate" style={{ color: 'var(--text3)' }}>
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
        <QuickLinks />
        <NotificationBell items={alerts} />

        <FreshBar />
        <FontSize />
        <button onClick={toggleTheme} className="w-9 h-9 rounded-lg grid place-items-center"
                style={{ color: 'var(--text2)' }}
                title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}>
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="w-8 h-8 rounded-full grid place-items-center font-bold text-[length:calc(12.5px*var(--fz))]"
             style={{ background: 'var(--primary-light)', color: 'var(--primary)' }}
             title={admin ?? 'Super Admin'}>{initials}</div>

        <Confirm open={leaving} title="Sign out of Ayn?" body="You will need your password and the code to sign in again."
                 confirmLabel="Sign out" onCancel={() => setLeaving(false)} onConfirm={() => { setLeaving(false); signOut() }} />
        <button onClick={() => setLeaving(true)} className="w-9 h-9 rounded-lg grid place-items-center"
                style={{ color: 'var(--text2)' }} title="Sign out" aria-label="Sign out">
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  )
}


