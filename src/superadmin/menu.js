import {
  Activity, Bug, Building2, CalendarClock, CalendarDays, CreditCard, Database, FileCheck2, Gauge, HeartPulse, History, KeyRound, Landmark,
  Layers, LayoutDashboard, LayoutList, Mail, MonitorSmartphone, QrCode, Receipt, ScrollText, Send, Settings, Settings2, ShieldCheck, Smartphone,
  Sparkles, Stethoscope, Tag, Timer, TrendingUp, Users2, Wallet, Wrench, Undo2, Scale, FileSignature, DatabaseBackup,
} from 'lucide-react'

/*
  Ayn's menu: sections (what kind of work) → groups (one subject) → pages.

  One list feeds the sidebar, the breadcrumbs and the search, so a page is found by the same words wherever you look.
  `k` holds the other words people use for a page — English, Arabic and the usual misspellings — so typing
  "payments", "mada", "دفع", "zatka" or "فاتورة" lands on the right page.
  `perm` on a section or group hides it from administrators who cannot use it.
*/
export const MENU = [
  {
    section: 'Home', items: [
      { to: '/superadmin', end: true, icon: LayoutDashboard, label: 'Overview', perm: 'overview', d: 'Server, today, payments, anything critical', k: 'home dashboard start today pulse الرئيسية لوحة' },
      { to: '/superadmin/checkup', icon: Stethoscope, label: 'Check-up', perm: 'platform', d: 'Is anything wrong, and the fix', k: 'problems issues red health doctor فحص مشاكل' },
      { to: '/superadmin/calendar', icon: CalendarDays, label: 'Calendar', perm: 'platform', d: 'Issues and sales per day', k: 'day date history تقويم' },
    ],
  },
  {
    section: 'Clients', perm: 'clients', items: [
      { to: '/superadmin/clients', icon: Building2, label: 'All clients', d: 'Every client, their branches and status', k: 'customers tenants companies restaurants shops branches عملاء العملاء مطاعم فروع' },
      { to: '/superadmin/clients/new', icon: Building2, label: 'Add a client', d: 'Create a client and its owner', k: 'new create onboard register إضافة عميل جديد' },
      {
        label: 'Menus & master data', icon: LayoutList, children: [
          { to: '/superadmin/maintenance', icon: Wrench, label: 'Master data', d: 'Shared lists: units, categories, payment types', k: 'maintenance lists lookup بيانات أساسية' },
          { to: '/superadmin/type-menu', icon: LayoutList, label: 'Menu by business type', d: 'Starter menus per business type', k: 'type menu template starter قائمة نوع' },
          { to: '/superadmin/ai-menu', icon: Sparkles, label: 'AI menu import', d: 'Read a menu photo or PDF into items', k: 'ai import photo pdf scan claude ذكاء استيراد قائمة' },
        ],
      },
    ],
  },
  {
    section: 'Money', items: [
      {
        label: 'Payments', icon: Wallet, perm: 'subscriptions', children: [
          { to: '/superadmin/billing/invoices', icon: Wallet, label: 'Payments dashboard', d: 'Paid, processing, failed, why and the fix', k: 'payment payments paid failed failure declined refused processing cancelled report mada stc applepay card dashboard دفع مدفوعات فشل مرفوض' },
          { to: '/superadmin/billing/log', icon: ScrollText, label: 'Payment log', d: 'Every step with Moyasar, ids and answers', k: 'timeline steps webhook moyasar response log سجل الدفع' },
          { to: '/superadmin/billing', end: true, icon: Receipt, label: 'Billing per client', d: 'Each client’s plan, dates and invoices', k: 'billing invoice invoices client plan فواتير فاتورة' },
          { to: '/superadmin/billing/cancellations', icon: Undo2, label: 'Cancellations & refunds', d: 'Who cancelled, why, refunds to approve', k: 'cancel cancellation cancelled refund refunds churn leave money back إلغاء استرداد مسترد' },
        ],
      },
      {
        label: 'Subscriptions', icon: CreditCard, perm: 'subscriptions', children: [
          { to: '/superadmin/subscriptions', end: true, icon: CreditCard, label: 'Subscriptions overview', d: 'Plans and renewals', k: 'subscription subscribe renew اشتراك اشتراكات' },
          { to: '/superadmin/subscriptions/expiry', icon: CalendarClock, label: 'Expiry & renewals', d: 'Clients ending soon, renew in one click', k: 'expire expired ending renew renewal trial انتهاء تجديد' },
          { to: '/superadmin/billing/reminders', icon: Mail, label: 'Payment reminders', d: 'Emails and SMS before the end date', k: 'reminder remind notify تذكير' },
        ],
      },
      {
        label: 'Prices', icon: Tag, perm: 'subscriptions', children: [
          { to: '/superadmin/billing/plans', icon: Layers, label: 'Plans & prices', d: 'Basic, Management…, monthly and yearly', k: 'plan plans price pricing package packages features باقة باقات أسعار' },
          { to: '/superadmin/billing/coupons', icon: Tag, label: 'Coupons & discounts', d: 'Codes, client discounts, free days', k: 'coupon discount promo code offer خصم كوبون' },
        ],
      },
      { to: '/superadmin/revenue', icon: TrendingUp, label: 'Revenue', perm: 'revenue', d: 'MRR and money received', k: 'mrr income money sales earnings إيرادات دخل' },
    ],
  },
  {
    section: 'Compliance', perm: 'zatca', items: [
      { to: '/superadmin/zatca', icon: FileCheck2, label: 'ZATCA phase 2', d: 'E-invoicing per client, rejections and fixes', k: 'zatca zakat fatoora e-invoice einvoice tax vat csid onboarding rejected هيئة الزكاة فاتورة إلكترونية فوترة ضريبة' },
    ],
  },
  {
    section: 'Operations', perm: 'platform', items: [
      { to: '/superadmin/sessions', icon: CalendarClock, label: 'Sessions (open / close)', d: 'Open and closed business days', k: 'shift day close open session وردية جلسة' },
      { to: '/superadmin/orders/speed', icon: Timer, label: 'Order & print speed', d: 'How fast orders and prints are', k: 'orders print printer receipt slow speed sunmi طلبات طباعة' },
      { to: '/superadmin/platform/devices', icon: Smartphone, label: 'POS devices', d: 'Every till and tablet', k: 'device till tablet sunmi apk app pos أجهزة جهاز' },
      { to: '/superadmin/platform/users', icon: Users2, label: 'Users & sign-ins', d: 'Client users, sign-ins and lockouts', k: 'user users login signin sign-in locked password cashier مستخدم دخول' },
    ],
  },
  {
    section: 'Health & monitoring', items: [
      {
        label: 'Server & system', icon: HeartPulse, perm: 'platform', children: [
          { to: '/superadmin/platform/health', icon: HeartPulse, label: 'System health', d: 'API, database, disk', k: 'health status up down database api صحة النظام' },
          { to: '/superadmin/platform/usage', icon: Gauge, label: 'Usage & server load', d: 'CPU, memory, disk', k: 'cpu memory ram disk load server usage خادم' },
          { to: '/superadmin/errors', icon: Bug, label: 'Errors', d: 'Everything that failed', k: 'error errors exception crash bug fail أخطاء خطأ' },
          { to: '/superadmin/messages', icon: Mail, label: 'Messaging (email / SMS)', d: 'Sent and failed emails and SMS', k: 'email sms otp resend msegat message بريد رسائل' },
          { to: '/superadmin/devices/health', icon: Smartphone, label: 'Devices (live health)', d: 'Battery, printer and network of each device', k: 'device battery printer network live' },
        ],
      },
      {
        /* Watching the clients: their APIs, queries, failures and screens (not Ayn's own). */
        label: 'Client audit', icon: ScrollText, perm: 'audit', children: [
          { to: '/superadmin/audit/api', icon: Timer, label: 'API performance', d: 'Slow and failing calls', k: 'slow api performance latency بطء' },
          { to: '/superadmin/audit/sql', icon: Database, label: 'SQL performance', d: 'Slow queries', k: 'sql query database slow' },
          { to: '/superadmin/audit/failures', icon: Bug, label: 'Failures by client', d: 'What failed where', k: 'failures failed errors client' },
          { to: '/superadmin/audit/activity', icon: History, label: 'Recent activity', d: 'What clients just did', k: 'activity audit history log نشاط سجل' },
          { to: '/superadmin/audit/messages', icon: Send, label: 'Emails & SMS', d: 'Every message sent to clients', k: 'email sms sent message' },
          { to: '/superadmin/audit/frontend', icon: MonitorSmartphone, label: 'Front-end audit', d: 'Screens opened and script errors', k: 'frontend screens pages views' },
        ],
      },
    ],
  },
  {
    section: 'Analytics', perm: 'analytics', items: [
      { to: '/superadmin/trends', icon: TrendingUp, label: 'Trends', d: 'Today vs yesterday vs last week', k: 'trend compare growth chart تحليلات' },
      { to: '/superadmin/analytics/activity', icon: Activity, label: 'Client activity', d: 'Who is active and who went quiet', k: 'active inactive quiet churn engagement' },
    ],
  },
  {
    section: 'Settings', perm: 'settings', items: [
      {
        label: 'Payments setup', icon: KeyRound, perm: 'subscriptions', children: [
          { to: '/superadmin/billing/settings', icon: KeyRound, label: 'Moyasar keys & rules', d: 'Keys, test or live, methods, webhook, grace days', k: 'moyasar keys key secret publishable webhook apple pay stc mada test live gateway rules grace ميسر مفاتيح' },
        ],
      },
      {
        label: 'Legal', icon: Scale, children: [
          { to: '/superadmin/legal', icon: FileSignature, label: 'Terms of use', d: 'The agreement, its 10-point summary, versions, who accepted', k: 'terms conditions agreement legal contract policy privacy summary شروط الاستخدام اتفاقية الأحكام' },
          { to: '/superadmin/billing/cancel-policy', icon: Undo2, label: 'Cancellation policy', d: 'Refund rules for monthly and yearly plans, fee, approval', k: 'cancellation policy refund rules fee money back prorate سياسة الإلغاء الاسترداد رسوم' },
        ],
      },
      {
        label: 'For clients', icon: Settings2, children: [
          { to: '/superadmin/client-settings', icon: Send, label: 'Client notifications', end: true, d: 'Which emails and SMS clients get', k: 'notifications notify alerts إشعارات' },
          { to: '/superadmin/client-settings/qr', icon: QrCode, label: 'QR code on receipts', d: 'QR size and placement on bills', k: 'qr code receipt bill size scan باركود' },
          { to: '/superadmin/client-settings/ai', icon: Sparkles, label: 'AI menu import settings', d: 'The AI key and limits', k: 'ai anthropic claude key limit' },
        ],
      },
      {
        label: 'Administrators', icon: ShieldCheck, children: [
          { to: '/superadmin/settings', end: true, icon: Users2, label: 'Ayn accounts', d: 'Who can sign in to Ayn', k: 'admin administrators accounts roles permissions مدير صلاحيات' },
          { to: '/superadmin/audit/admin', icon: ScrollText, label: 'Ayn actions', d: 'What each administrator changed', k: 'admin audit actions changes who' },
          { to: '/superadmin/settings/reports', icon: Mail, label: 'Email reports', d: 'Daily and weekly reports by email', k: 'report reports email daily weekly تقارير' },
          { to: '/superadmin/settings/backups', icon: DatabaseBackup, label: 'Backups', d: 'Copies of every database off the server, daily summary', k: 'backup backups restore copy google cloud s3 bucket disaster recovery database dump نسخ احتياطي استعادة' },
        ],
      },
    ],
  },
]

/** Every page with its place in the menu, for the search and the breadcrumbs. */
export function menuLeaves(allowed = () => true) {
  const out = []
  for (const s of MENU) {
    if (!allowed(s.perm)) continue
    for (const it of s.items) {
      if (!allowed(it.perm)) continue
      if (it.children) it.children.forEach((c) => out.push({ ...c, path: [s.section, it.label] }))
      else out.push({ ...it, path: [s.section] })
    }
  }
  return out
}

/** The breadcrumb for a page from the menu, or null. */
export function crumbFor(pathname) {
  const leaf = menuLeaves().find((l) => l.to === pathname)
  return leaf ? [...leaf.path, leaf.label] : null
}

/* ───────── search that forgives: case, Arabic letter forms, word order and one or two typos ───────── */

export function norm(s) {
  return (s ?? '').toString().toLowerCase()
    .replace(/[ً-ْـ]/g, '')          // Arabic marks and tatweel
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[&/()·,.\-–—_’']/g, ' ').replace(/\s+/g, ' ').trim()
}

function dist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

/** How well one typed word fits a list of words: 3 starts a word, 2 inside a word, 1 a near miss (typo), 0 none. */
function wordScore(t, words) {
  let best = 0
  for (const w of words) {
    if (w.startsWith(t)) return 3
    if (w.includes(t)) best = Math.max(best, 2)
    else if (t.length >= 4) {
      const allow = t.length >= 7 ? 2 : 1
      const piece = w.slice(0, Math.max(t.length, Math.min(w.length, t.length + allow)))
      if (dist(t, piece, allow) <= allow || dist(t, w, allow) <= allow) best = Math.max(best, 1)
    }
  }
  return best
}

/**
 * Rank items against what was typed. Every typed word has to fit the title, the description, the menu path or the
 * other words; title hits rank above the rest, exact starts above typo matches. Returns the best first.
 */
export function rank(query, items, fields) {
  const q = norm(query)
  if (!q) return []
  const terms = q.split(' ')
  const scored = []
  for (const it of items) {
    const f = fields(it)
    const title = norm(f.title).split(' ')
    const rest = norm([f.d, f.path, f.k].filter(Boolean).join(' ')).split(' ')
    let score = 0
    let ok = true
    for (const t of terms) {
      const a = wordScore(t, title)
      const b = a ? 0 : wordScore(t, rest)
      if (!a && !b) { ok = false; break }
      score += a ? a * 3 : b
    }
    if (!ok) continue
    if (norm(f.title).startsWith(q)) score += 10
    scored.push([score, it])
  }
  return scored.sort((x, y) => y[0] - x[0]).map(([, it]) => it)
}

/** Menu pages for a query, with "Section › Group" as the subtitle. */
export function findPages(query, allowed) {
  return rank(query, menuLeaves(allowed), (l) => ({ title: l.label, d: l.d, path: l.path.join(' '), k: l.k }))
}

/* Icons used by the layout only for sections without their own. */
export const SECTION_ICON = { Home: LayoutDashboard, Clients: Building2, Money: Landmark, Compliance: FileCheck2, Operations: Activity, 'Health & monitoring': HeartPulse, Analytics: TrendingUp, Settings }
