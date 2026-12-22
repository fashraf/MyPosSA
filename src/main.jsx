import { lazy as reactLazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter, Navigate, RouterProvider, useRouteError } from 'react-router-dom'
import Login from './pages/Login'
import { useApp } from './store/app'
import { ToastProvider } from './superadmin/toast'
import '@fontsource-variable/inter'
import '@fontsource/cairo/400.css'
import '@fontsource/cairo/600.css'
import '@fontsource/cairo/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import './index.css'


/*
 * Root cause of "Failed to fetch dynamically imported module …/Clients-xxxx.js": every deploy puts the build in a
 * new release folder, so a tab opened before the deploy still asks for the old page files, which are gone.
 * A page that fails to load that way reloads the console once (the new index.html names the new files).
 * The flag stops a loop if the server itself is down; then the route error screen offers Retry.
 */
const STALE = /dynamically imported module|Importing a module script failed|error loading dynamically imported|ChunkLoadError|Loading chunk/i
const RELOAD_KEY = 'ayn.chunkReloadAt'
const lazy = (load) => reactLazy(() => load().then(
  (m) => { try { sessionStorage.removeItem(RELOAD_KEY) } catch { /* private mode */ } return m },
  (err) => {
    let last = 0
    try { last = Number(sessionStorage.getItem(RELOAD_KEY) || 0) } catch { /* private mode */ }
    if (STALE.test(String(err?.message ?? err)) && Date.now() - last > 15000) {
      try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())) } catch { /* private mode */ }
      window.location.reload()
      return new Promise(() => {})
    }
    throw err
  },
))

function RouteError() {
  const err = useRouteError()
  const stale = STALE.test(String(err?.message ?? err))
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-base font-semibold text-slate-900">
          {stale ? 'A new version of Ayn is available' : 'This page could not be opened'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {stale ? 'Reload to get the latest version. Nothing you saved is lost.' : String(err?.message ?? 'Unexpected error')}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white" onClick={() => window.location.reload()}>Reload</button>
          <button type="button" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm" onClick={() => { window.location.hash = '#/superadmin'; window.location.reload() }}>Go to overview</button>
        </div>
      </div>
    </div>
  )
}

const SuperAdminLayout = lazy(() => import('./superadmin/SuperAdminLayout'))
const Overview      = lazy(() => import('./superadmin/pages/Overview'))
const SaClients     = lazy(() => import('./superadmin/pages/Clients'))
const SaClientNew   = lazy(() => import('./superadmin/pages/ClientNew'))
const SaClientDetail = lazy(() => import('./superadmin/pages/ClientDetail'))
const SaExpiry      = lazy(() => import('./superadmin/pages/Expiry'))
const SaClientAudit = lazy(() => import('./superadmin/pages/ClientAudit'))
const SaClientMessages = lazy(() => import('./superadmin/pages/ClientMessages'))
const SaMasterData  = lazy(() => import('./superadmin/pages/MasterData'))
const SaTypeMenu    = lazy(() => import('./superadmin/pages/TypeMenu'))
const SaBilling     = lazy(() => import('./superadmin/pages/Billing'))
const SaLegal       = lazy(() => import('./superadmin/pages/Legal'))
const SaAiMenu      = lazy(() => import('./superadmin/pages/AiMenu').then((m) => ({ default: m.AiMenuDashboard })))
const SaDevices     = lazy(() => import('./superadmin/pages/Devices'))

const Feat = (name) => lazy(() => import('./superadmin/pages/Features').then((m) => ({ default: m[name] })))
const Features = {
  Type: Feat('TypeFeatures'), Plan: Feat('PlanFeatures'), Lookup: Feat('FeatureLookup'),
}


/* Grouped modules, so one import covers several routes. */
const Platform = {
  Devices: lazy(() => import('./superadmin/pages/Platform').then((m) => ({ default: m.Devices }))),
  Users:   lazy(() => import('./superadmin/pages/Platform').then((m) => ({ default: m.Users }))),
  Usage:   lazy(() => import('./superadmin/pages/Platform').then((m) => ({ default: m.Usage }))),
  Health:  lazy(() => import('./superadmin/pages/Platform').then((m) => ({ default: m.Health }))),
}

const ClientNotificationsPage = lazy(() => import('./superadmin/pages/PlatformSettings').then((m) => ({ default: m.PlatformSettings })))
const EmailReportsPage = lazy(() => import('./superadmin/pages/EmailReports').then((m) => ({ default: m.EmailReports })))
const BackupsPage = lazy(() => import('./superadmin/pages/Backups').then((m) => ({ default: m.Backups })))
const OP = (name) => lazy(() => import('./superadmin/pages/Ops').then((m) => ({ default: m[name] })))
const SaCheckup = lazy(() => import('./superadmin/pages/Checkup'))
const SaMessages = lazy(() => import('./superadmin/pages/Messages'))
const SaDeviceHealth = lazy(() => import('./superadmin/pages/DeviceHealth'))
const SaCalendar = lazy(() => import('./superadmin/pages/Calendar'))
const O = (name) => lazy(() => import('./superadmin/pages/Observe').then((m) => ({ default: m[name] })))
const B = (name) => lazy(() => import('./superadmin/pages/Business').then((m) => ({ default: m[name] })))
const A = (name) => lazy(() => import('./superadmin/pages/Analytics').then((m) => ({ default: m[name] })))
const S = (name) => lazy(() => import('./superadmin/pages/Settings').then((m) => ({ default: m[name] })))

const Business = {
  Subscriptions: B('Subscriptions'), Plans: B('Plans'),
  Revenue: B('Revenue'), ClientRevenue: B('ClientRevenue'), Payments: B('Payments'),
  Support: B('Support'), Audit: B('Audit'),
}

const Analytics = { Platform: A('PlatformAnalytics'), Clients: A('ClientAnalytics') }

const Z = (name) => lazy(() => import('./superadmin/pages/Zatca').then((m) => ({ default: m[name] })))
const ZF = (name) => lazy(() => import('./superadmin/pages/ZatcaFleet').then((m) => ({ default: m[name] })))

const Zatca = {
  Overview: Z('ZatcaOverview'), Sync: Z('ZatcaSync'), Attention: Z('ZatcaAttention'),
  Merchants: ZF('ZatcaMerchants'), Devices: ZF('ZatcaDevices'),
  Documents: ZF('ZatcaDocuments'), Logs: ZF('ZatcaLogs'),
  Onboarding: lazy(() => import('./superadmin/pages/ZatcaOnboarding')
    .then((m) => ({ default: m.ZatcaOnboardingBoard }))),
  Trial: lazy(() => import('./superadmin/pages/ZatcaTrial')
    .then((m) => ({ default: m.ZatcaTrial }))),
  Tester: lazy(() => import('./superadmin/pages/ZatcaTester')
    .then((m) => ({ default: m.ZatcaTester }))),
  Registrations: lazy(() => import('./superadmin/pages/ZatcaRegistrations')
    .then((m) => ({ default: m.ZatcaRegistrations }))),
  Qa: lazy(() => import('./superadmin/pages/ZatcaQa').then((m) => ({ default: m.ZatcaQa }))),
  Config: lazy(() => import('./superadmin/pages/ZatcaQa').then((m) => ({ default: m.ZatcaConfig }))),
  Audit: lazy(() => import('./superadmin/pages/ZatcaQa').then((m) => ({ default: m.ZatcaAudit }))),
}

const Settings = {
  Administrators: S('Administrators'), Notifications: S('Notifications'),
  Platform: S('PlatformSettings'),
}

const Loading = () => (
  /* Kept blank and quiet: a page's code arrives in a blink, and a "Loading…" line flashing on every page change
     reads as the whole site refreshing. */
  <div className="min-h-[50vh]" aria-busy="true" />
)

const P = (C) => <Suspense fallback={<Loading />}><C /></Suspense>

const router = createHashRouter([
  {
    path: '/superadmin',
    element: P(SuperAdminLayout),
    errorElement: <RouteError />,
    children: [
      { index: true, element: P(Overview) },

      { path: 'clients', element: P(SaClients) },
      { path: 'clients/new', element: P(SaClientNew) },
      { path: 'clients/:id', element: P(SaClientDetail) },

      { path: 'platform/devices', element: P(OP('Devices')) },
      { path: 'platform/users', element: P(Platform.Users) },
      { path: 'platform/usage', element: P(OP('ServerLoad')) },
      { path: 'platform/health', element: P(O('SystemHealth')) },

      { path: 'subscriptions', element: P(Business.Subscriptions) },
      { path: 'subscriptions/plans', element: P(Business.Plans) },
      { path: 'subscriptions/expiry', element: P(SaExpiry) },

      { path: 'revenue', element: P(OP('Revenue')) },
      { path: 'sessions', element: P(OP('Sessions')) },
      { path: 'orders/speed', element: P(OP('OrderSpeed')) },
      { path: 'trends', element: P(OP('TrendsPage')) },
      { path: 'revenue/clients', element: P(Business.ClientRevenue) },
      { path: 'revenue/payments', element: P(Business.Payments) },

      { path: 'analytics', element: P(Analytics.Platform) },
      { path: 'analytics/clients', element: P(Analytics.Clients) },
      { path: 'analytics/activity', element: P(O('ClientActivityAnalytics')) },
      { path: 'errors', element: P(O('Errors')) },
      { path: 'checkup', element: P(SaCheckup) },
      { path: 'messages', element: P(SaMessages) },
      { path: 'devices/health', element: P(SaDeviceHealth) },
      { path: 'calendar', element: P(SaCalendar) },

      /* ZATCA Phase 2. Its own section rather than a tab under Platform: the
         24-hour reporting deadline is a legal obligation, not a device
         statistic, and it needs to be one click from the overview. */
      { path: 'zatca', element: P(OP('Zatca')) },
      { path: 'zatca/sync', element: P(Zatca.Sync) },
      { path: 'zatca/attention', element: P(Zatca.Attention) },
      { path: 'zatca/merchants', element: P(Zatca.Merchants) },
      { path: 'zatca/devices', element: P(Zatca.Devices) },
      { path: 'zatca/documents', element: P(Zatca.Documents) },
      { path: 'zatca/onboarding', element: P(Zatca.Onboarding) },
      { path: 'zatca/trial', element: P(Zatca.Trial) },
      { path: 'zatca/tester', element: P(Zatca.Tester) },
      { path: 'zatca/registrations', element: P(Zatca.Registrations) },
      { path: 'zatca/qa', element: P(Zatca.Qa) },
      { path: 'zatca/config', element: P(Zatca.Config) },
      { path: 'zatca/audit', element: P(Zatca.Audit) },
      { path: 'zatca/logs', element: P(Zatca.Logs) },

      { path: 'support', element: <Navigate to="/superadmin/errors" replace /> },
      { path: 'audit', element: <Navigate to="/superadmin/audit/api" replace /> },
      { path: 'audit/admin', element: P(Business.Audit) },
      { path: 'audit/failures', element: P(OP('FailuresByClient')) },
      { path: 'audit/clients', element: P(SaClientAudit) },
      { path: 'audit/activity', element: P(O('RecentActivity')) },
      { path: 'audit/messages', element: P(SaClientMessages) },
      { path: 'audit/api', element: P(O('ApiPerformance')) },
      { path: 'audit/sql', element: P(O('SqlPerformance')) },
      { path: 'audit/frontend', element: P(O('FrontendAudit')) },


      /* Maintenance is the master data. Client create, edit, deactivate and
         restore live on the client itself, where the context already is. */
      { path: 'maintenance', element: P(SaMasterData) },
      { path: 'type-menu', element: P(SaTypeMenu) },
      { path: 'ai-menu', element: P(SaAiMenu) },
      { path: 'billing', element: P(SaBilling) },
      { path: 'billing/:section', element: P(SaBilling) },
      { path: 'legal', element: P(SaLegal) },
      { path: 'legal/:docId', element: P(SaLegal) },
      { path: 'maintenance/features', element: P(Features.Type) },
      { path: 'maintenance/plans', element: P(Features.Plan) },
      { path: 'maintenance/lookup', element: P(Features.Lookup) },
      { path: 'maintenance/devices', element: P(SaDevices) },

      { path: 'settings', element: P(OP('Administrators')) },
      { path: 'settings/reports', element: P(EmailReportsPage) },
      { path: 'settings/backups', element: P(BackupsPage) },
      { path: 'client-settings', element: P(ClientNotificationsPage) },
      { path: 'client-settings/qr', element: P(ClientNotificationsPage) },
      { path: 'client-settings/ai', element: P(ClientNotificationsPage) },
      { path: 'settings/notifications', element: P(Settings.Notifications) },
      { path: 'settings/platform', element: P(Settings.Platform) },

    ],
  },
  /*
   * Everything lives under /superadmin.
   *
   * The root redirects there rather than rendering a second dashboard. The
   * earlier POSSA screens are gone: two shells in one app meant the console
   * could be built and never seen.
   */
  { path: '/', element: <Navigate to="/superadmin" replace /> },
  { path: '*', element: <Navigate to="/superadmin" replace /> },
])

/* Light is the default. The console is read in an office, not a server room,
   and a dark panel of figures is harder to scan under strip lighting. */
document.documentElement.classList.remove('dark')
document.documentElement.classList.add('light')

function App() {
  const admin = useApp((s) => s.admin)
  const signOut = useApp((s) => s.signOut)

  /* The API dispatches this when a token is refused, so an expired session
     returns to the login screen rather than showing empty pages. */
  useEffect(() => {
    const out = () => signOut()
    window.addEventListener('possa:signed-out', out)
    return () => window.removeEventListener('possa:signed-out', out)
  }, [signOut])

  return (
    <ToastProvider>
      {admin ? <RouterProvider router={router} /> : <Login />}
    </ToastProvider>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode><App /></StrictMode>,
)
