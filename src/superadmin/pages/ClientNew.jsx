import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle, Building2, Check, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck,
  CreditCard, Database, HelpCircle, Mail, MapPin, ShieldCheck, SlidersHorizontal, UserPlus,
} from 'lucide-react'
import { tenantService, masterService, observability } from '../services'
import { USE_MOCKS } from '../../lib/env'
import { request } from '../../lib/api'
import { PageHeader } from '../components'
import SearchSelect from '../components/SearchSelect'
import { sar, ConfirmDialog } from '../lib'
import { Note } from '../ayn'

/* On the server the 'Verify' step becomes 'Database': where this client's data lives (its own database). */
const STEPS = ['Company', 'Subscription', 'Admin user', 'Location', 'Configuration', 'Messaging', USE_MOCKS ? 'Verify' : 'Database', 'Review']

const BUSINESS_TYPES = ['Laundry', 'Retail Shop', 'Restaurant', 'Barber Shop', 'Grocery',
                        'Pharmacy', 'Cafe', 'Car Wash', 'Bakery']

const CITY_LIST = ['Riyadh', 'Jeddah', 'Makkah', 'Madinah', 'Dammam', 'Khobar', 'Dhahran',
                   'Tabuk', 'Abha', 'Buraydah', 'Hail', 'Najran', 'Jubail', 'Yanbu', 'Taif']

const METHODS = ['Cash', 'Mada', 'Bank transfer', 'Apple Pay', 'STC Pay', 'Visa', 'Mastercard']

/* The demo OTP. Stated in the form rather than hidden, because a code nobody
   can guess is a code nobody can test with. */
const DEMO_OTP = '0000'

/* One icon per step, so a step is recognisable before its label is read. */
const STEP_ICONS = [Building2, CreditCard, UserPlus, MapPin, SlidersHorizontal, Mail, USE_MOCKS ? ShieldCheck : Database, ClipboardCheck]

const PLAN_PRICE = { Basic: 29900, Pro: 79900, Enterprise: null }

/**
 * Creating a client, in five steps.
 *
 * Each step validates before it lets you past, so an error never surfaces four
 * screens later on a summary — by which point nobody remembers which field it
 * came from.
 */
export default function ClientNew() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState({})
  const [lists, setLists] = useState({ types: BUSINESS_TYPES, cities: CITY_LIST, methods: METHODS, plans: null })
  const [dbTest, setDbTest] = useState(null)

  /* Business types, cities, payment methods and plans come from the database, not this file. */
  useEffect(() => {
    if (USE_MOCKS) return
    Promise.all([masterService.services(), masterService.cities(), masterService.paymentMethods(), masterService.plans()])
      .then(([types, cities, methods, plans]) => setLists({
        types: types.map((x) => x.label), cities: cities.map((x) => x.label), methods: methods.map((x) => x.label),
        plans: plans.filter((x) => !x.isTrial),
      }))
      .catch((e) => setError(`Could not load the lists: ${e.message}`))
  }, [])
  const planPrice = (key) => lists.plans ? (lists.plans.find((x) => x.key === key)?.monthlyH ?? null) : PLAN_PRICE[key]

  const [form, setForm] = useState({
    companyName: '', cr: '', vat: '', industry: 'Laundry', country: 'Saudi Arabia',
    city: '', email: '', phone: '',
    plan: 'Pro', cycle: 'monthly', startsOn: new Date().toISOString().slice(0, 10), trial: false,
    adminName: '', adminEmail: '', adminPhone: '',
    adminUsername: '', adminPassword: 'Nazad@1234',
    branchName: 'Main Branch', branchAddress: '', latitude: '', longitude: '',
    businessType: 'Laundry',
    paymentMethods: ['Cash', 'Mada'],
    defaultVat: 15, pricesIncludeVat: true,
    certificate: '', certificateExpiry: '',
    otp: '',
    /* Email and SMS for this client: the platform default account, or its own (saved right after the client is created). */
    msg: { useDefault: true, emailEnabled: true, smtpHost: '', smtpPort: 465, smtpSecurity: 'ssl', smtpUser: '', smtpPassword: '', fromEmail: '', fromName: '', replyTo: '',
           smsEnabled: false, smsProvider: 'taqnyat', smsSender: '', smsKey: '' },
    slug: '', dbMode: 'new', db: { host: 'localhost', port: '5432', database: '', user: 'mypos_app', password: '' },
    notes: '',
  })
  const setMsg = (k) => (v) => setForm((f) => ({ ...f, msg: { ...f.msg, [k]: v } }))
  const setDb = (k) => (e) => { setDbTest(null); setForm((f) => ({ ...f, db: { ...f.db, [k]: e.target.value } })) }
  const testDb = async () => {
    setDbTest({ busy: true })
    try {
      const r = await request('POST', '/api/sa/test-connection', { ...form.db, port: Number(form.db.port) })
      setDbTest(r.ok === false || r.error ? { error: r.error ?? 'Could not connect.' } : { ok: true, info: r })
    } catch (e) { setDbTest({ error: e.message }) }
  }

  const toggleMethod = (m) => setForm((f) => ({
    ...f,
    paymentMethods: f.paymentMethods.includes(m)
      ? f.paymentMethods.filter((x) => x !== m)
      : [...f.paymentMethods, m],
  }))

  const set = (k) => (e) =>
    setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  /* Rule: an email is used once on the whole platform — checked against Ayn and every client as it is typed. */
  const [emailTaken, setEmailTaken] = useState(null)
  useEffect(() => {
    setEmailTaken(null)
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.adminEmail)) return
    const t = setTimeout(() => observability.emailInUse(form.adminEmail).then((r) => setEmailTaken(r.inUse ? r.where : null)).catch(() => {}), 400)
    return () => clearTimeout(t)
  }, [form.adminEmail])

  const errors = useMemo(() => {
    const e = {}
    if (!form.companyName.trim()) e.companyName = 'A company name is required.'
    if (form.vat && !/^\d{15}$/.test(form.vat)) e.vat = 'A VAT number is exactly 15 digits.'
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) e.email = 'That is not an email address.'
    if (form.phone && !/^0\d{9}$/.test(form.phone)) e.phone = 'Ten digits starting with 0.'

    if (!form.startsOn) e.startsOn = 'A start date is required.'

    if (!form.adminName.trim()) e.adminName = 'The admin needs a name.'
    if (!form.adminEmail.trim()) e.adminEmail = 'The admin needs an email.'
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.adminEmail)) e.adminEmail = 'That is not an email address.'
    else if (emailTaken) e.adminEmail = `Already used by ${emailTaken}. Every email must be unique.`
    if (form.adminPhone && !/^0\d{9}$/.test(form.adminPhone)) e.adminPhone = 'Ten digits starting with 0.'

    if (!form.branchName.trim()) e.branchName = 'The first branch needs a name.'

    if (!form.adminUsername.trim()) e.adminUsername = 'The admin needs a username.'
    else if (!/^[a-z0-9._-]{3,40}$/.test(form.adminUsername)) {
      e.adminUsername = 'Lowercase letters, digits, dot, dash or underscore.'
    }
    if ((form.adminPassword ?? '').length < 8) e.adminPassword = 'At least eight characters.'

    if (form.cr && !/^\d{10}$/.test(form.cr)) e.cr = 'A CR number is ten digits.'

    const m = form.msg
    if (!m.useDefault && m.emailEnabled) {
      if (!m.smtpHost.trim()) e.msgHost = 'Enter the SMTP host, e.g. smtp.resend.com.'
      if (!(Number(m.smtpPort) > 0 && Number(m.smtpPort) < 65536)) e.msgPort = 'Enter the port, e.g. 465.'
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m.fromEmail)) e.msgFrom = 'The From address on your verified sending domain.'
    }
    if (!m.useDefault && m.smsEnabled && !m.smsSender.trim()) e.msgSender = 'Enter the approved sender name.'

    if (!form.paymentMethods.length) e.paymentMethods = 'Choose at least one payment method.'
    if (form.defaultVat < 0 || form.defaultVat > 100) e.defaultVat = 'Between 0 and 100.'

    /* The OTP gate. It proves the contact number reaches somebody before an
       account is created against it. */
    if (USE_MOCKS) {
      if (form.otp && form.otp !== DEMO_OTP) e.otp = 'That code is not correct.'
      if (!form.otp) e.otp = 'Enter the code sent to the contact mobile.'
    } else {
      if (!/^[a-z0-9-]{3,40}$/.test(form.slug)) e.slug = 'Address name: 3-40 lowercase letters, digits or dashes (e.g. pos1).'
      if (form.dbMode === 'existing') {
        if (!form.db.host.trim() || !form.db.database.trim() || !form.db.user.trim()) e.db = 'Database host, name and user are required.'
        else if (!form.db.password) e.db = 'Enter the database password.'
      }
    }
    return e
  }, [form, emailTaken])

  /* Which errors belong to which step, so a step is blocked only by its own. */
  const STEP_FIELDS = [
    ['companyName', 'cr', 'vat', 'email', 'phone'],
    ['startsOn'],
    ['adminName', 'adminEmail', 'adminPhone', 'adminUsername', 'adminPassword'],
    ['branchName'],
    ['paymentMethods', 'defaultVat'],
    ['msgHost', 'msgPort', 'msgFrom', 'msgSender'],
    USE_MOCKS ? ['otp'] : ['slug', 'db'],
    [],
  ]

  const stepErrors = STEP_FIELDS[step].filter((f) => errors[f])
  const canAdvance = stepErrors.length === 0

  const next = () => {
    setTouched((t) => ({ ...t, ...Object.fromEntries(STEP_FIELDS[step].map((f) => [f, true])) }))
    if (canAdvance) setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }

  const [confirmCreate, setConfirmCreate] = useState(false)
  const submit = async () => {
    /* A new database is created on the server: ask once, plainly, before doing it. */
    if (!USE_MOCKS && form.dbMode === 'new' && !confirmCreate) { setConfirmCreate(true); return }
    setConfirmCreate(false)
    setBusy(true); setError('')
    try {
      const { msg, ...rest } = form
      const created = await tenantService.create({ ...rest, createDatabase: !USE_MOCKS && form.dbMode === 'new', db: form.dbMode === 'new' ? undefined : form.db })
      const newId = created?.client?.id
      /* Email and SMS: saved on the new client right away (same rules as its Messaging tab). */
      if (newId && !USE_MOCKS) {
        try { await observability.saveClientMessaging(newId, { ...msg, smtpPort: Number(msg.smtpPort) || null }) }
        catch (me) { setError(`The client was created, but its email/SMS settings were not saved: ${me.message}. Open the client → Messaging.`); navigate(`/superadmin/clients/${newId}`); return }
      }
      navigate(newId ? `/superadmin/clients/${newId}` : '/superadmin/clients')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const show = (k) => (touched[k] ? errors[k] : undefined)

  return (
    <div className="space-y-5">
      <PageHeader icon={UserPlus} title="Add client" description="Create an organisation and its first branch." />

      {/*
        The steps, with each state coloured.

        Green for done, filled for where you are, outlined for what is ahead —
        so progress is read at a glance rather than counted.
      */}
      <ol className="flex flex-wrap items-center gap-1.5">
        {STEPS.map((label, i) => {
          const done = i < step
          const here = i === step
          const Icon = STEP_ICONS[i]

          return (
            <li key={label} className="flex items-center gap-1.5">
              <button
                onClick={() => i < step && setStep(i)}
                disabled={i > step}
                title={done ? label + ' — done, click to go back'
                     : here ? label + ' — you are here' : label + ' — not yet'}
                className="flex items-center gap-2 px-3 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] font-medium transition-all disabled:cursor-default"
                style={done
                  ? { background: 'var(--success-light)', borderColor: 'var(--success)',
                      color: 'var(--success)' }
                  : here
                    ? { background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }
                    : { background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--text3)' }}
              >
                {done
                  ? <Check className="w-3.5 h-3.5 shrink-0" />
                  : <Icon className="w-3.5 h-3.5 shrink-0" />}
                {label}
              </button>

              {i < STEPS.length - 1 && (
                <span className="w-5 border-b border-dotted"
                      style={{ borderColor: done ? 'var(--success)' : 'var(--border)' }} />
              )}
            </li>
          )
        })}
      </ol>

      <div className="rounded-2xl border overflow-hidden"
           style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
        <div className="px-5 py-3 flex items-center gap-2"
             style={{ background: 'var(--bg2)', borderBottom: '2px solid var(--primary)' }}>
          {(() => { const StepIcon = STEP_ICONS[step]
            return <StepIcon className="w-4 h-4" style={{ color: 'var(--primary)' }} /> })()}
          <p className="ayn-heading"
             style={{ color: 'var(--primary)' }}>
            Step {step + 1} of {STEPS.length} — {STEPS[step]}
          </p>
        </div>

      <div className="p-5" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
        {step === 0 && (
          <Grid>
            <F label="Company name" required error={show('companyName')}
               hint="As it appears on the CR." tip="2 to 120 characters.">
              <I value={form.companyName} onChange={set('companyName')} maxLength={120}
                 placeholder="Al Faisaliah Laundry Est."
                 onBlur={() => setTouched({ ...touched, companyName: true })} />
            </F>

            <F label="Commercial registration" error={show('cr')} hint="Ten digits."
               tip="The CR number on the commercial register, without spaces.">
              <I value={form.cr} onChange={set('cr')} maxLength={10} placeholder="1010223344"
                 onBlur={() => setTouched({ ...touched, cr: true })} />
            </F>

            <F label="VAT number" error={show('vat')} hint="Fifteen digits, starting and ending with 3."
               tip="The ZATCA VAT registration number.">
              <I value={form.vat} onChange={set('vat')} maxLength={15} placeholder="310122393500003"
                 onBlur={() => setTouched({ ...touched, vat: true })} />
            </F>

            {/* Searchable, and rendered in place rather than over the next
                field — a dropdown that covers what it is next to is a dropdown
                people close to check. */}
            <F label="Business type" required tip="Drives reporting and the default till layout.">
              <SearchSelect value={form.industry} clearable={false}
                            onChange={(v) => setForm({ ...form, industry: v ?? form.industry })}
                            options={lists.types.map((b) => ({ value: b, label: b }))} />
            </F>

            <F label="Country"><I value={form.country} onChange={set('country')} /></F>

            <F label="City" tip="From the master list. Add new cities under Maintenance.">
              <SearchSelect value={form.city} onChange={(v) => setForm({ ...form, city: v })}
                            placeholder="Choose a city"
                            options={lists.cities.map((c2) => ({ value: c2, label: c2 }))} />
            </F>

            <F label="Email" error={show('email')} hint="Where invoices are sent.">
              <I value={form.email} onChange={set('email')} placeholder="accounts@faisaliah.sa"
                 onBlur={() => setTouched({ ...touched, email: true })} />
            </F>

            <F label="Phone" error={show('phone')} hint="Ten digits starting 05.">
              <I value={form.phone} onChange={set('phone')} maxLength={10} placeholder="0551234567"
                 onBlur={() => setTouched({ ...touched, phone: true })} />
            </F>
          </Grid>
        )}

        {step === 1 && (
          <Grid>
            <F label="Plan">
              <S value={form.plan} onChange={set('plan')} options={lists.plans ? lists.plans.map((x) => x.key) : ['Basic', 'Pro', 'Enterprise']} />
            </F>
            <F label="Billing cycle">
              <S value={form.cycle} onChange={set('cycle')} options={['monthly', 'annual']} />
            </F>
            <F label="Start date" required error={show('startsOn')}>
              <I type="date" value={form.startsOn} onChange={set('startsOn')} />
            </F>
            <F label="Trial">
              <label className="flex items-center gap-2 text-[length:calc(12.5px*var(--fz))] py-2" style={{ color: 'var(--text2)' }}>
                <input type="checkbox" checked={form.trial} onChange={set('trial')} />
                Start as a trial
              </label>
            </F>
            <div className="sm:col-span-2 rounded-lg border p-3 text-[length:calc(12.5px*var(--fz))]"
                 style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text2)' }}>
              {planPrice(form.plan) == null
                ? `${form.plan} is priced per agreement, so no amount is set here.`
                : `${sar(planPrice(form.plan))} per month on this plan.`}
              {form.trial && ' Billing starts when the trial ends.'}
            </div>
          </Grid>
        )}

        {step === 2 && (
          <>
            <p className="text-[length:calc(12.5px*var(--fz))] mb-4" style={{ color: 'var(--text3)' }}>
              This person owns the account inside Nazad. They create everyone else.
            </p>
            <Grid>
              <F label="Name" required error={show('adminName')}>
                <I value={form.adminName} onChange={set('adminName')} placeholder="Khalid Al Harbi"
                   onBlur={() => setTouched({ ...touched, adminName: true })} />
              </F>
              <F label="Email" required error={show('adminEmail')}>
                <I value={form.adminEmail} onChange={set('adminEmail')} placeholder="khalid@faisaliah.sa"
                   onBlur={() => setTouched({ ...touched, adminEmail: true })} />
              </F>
              <F label="Phone" error={show('adminPhone')}>
                <I value={form.adminPhone} onChange={set('adminPhone')} maxLength={10}
                   placeholder="0551234567"
                   onBlur={() => setTouched({ ...touched, adminPhone: true })} />
              </F>
              <F label="Username" required error={show('adminUsername')}>
                <I value={form.adminUsername}
                   onChange={(e) => setForm({ ...form, adminUsername: e.target.value.toLowerCase() })}
                   maxLength={40} placeholder="khalid"
                   onBlur={() => setTouched({ ...touched, adminUsername: true })} />
              </F>
              <F label="Starting password" required error={show('adminPassword')}
                 hint="They change it on first sign-in. Send it separately from the username.">
                <I value={form.adminPassword} onChange={set('adminPassword')}
                   onBlur={() => setTouched({ ...touched, adminPassword: true })} />
              </F>
            </Grid>
          </>
        )}

        {step === 3 && (
          <Grid>
            <F label="Branch name" required error={show('branchName')}>
              <I value={form.branchName} onChange={set('branchName')}
                 onBlur={() => setTouched({ ...touched, branchName: true })} />
            </F>
            <F label="Address"><I value={form.branchAddress} onChange={set('branchAddress')} /></F>
            <F label="Latitude" hint="Optional. Used for the branch map.">
              <I value={form.latitude} onChange={set('latitude')} placeholder="24.7136" />
            </F>
            <F label="Longitude">
              <I value={form.longitude} onChange={set('longitude')} placeholder="46.6753" />
            </F>
          </Grid>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <Grid>
              <F label="Business type" hint="Used for filtering and reporting across the platform.">
                <S value={form.businessType} onChange={set('businessType')} options={lists.types} />
              </F>
              <F label="Default VAT rate (%)" required error={show('defaultVat')}
                 hint="Saudi standard is 15%.">
                <I type="number" min="0" max="100" step="0.01" value={form.defaultVat}
                   onChange={(e) => setForm({ ...form, defaultVat: Number(e.target.value) })}
                   onBlur={() => setTouched({ ...touched, defaultVat: true })} />
              </F>
              <F label="Prices include VAT">
                <label className="flex items-center gap-2 text-[length:calc(12.5px*var(--fz))] py-2" style={{ color: 'var(--text2)' }}>
                  <input type="checkbox" checked={form.pricesIncludeVat}
                         onChange={(e) => setForm({ ...form, pricesIncludeVat: e.target.checked })} />
                  Shelf prices already include VAT
                </label>
              </F>
              <F label="ZATCA certificate" hint="Paste the certificate, or add it later.">
                <I value={form.certificate} onChange={set('certificate')} placeholder="Optional" />
              </F>
              <F label="Certificate expiry">
                <I type="date" value={form.certificateExpiry} onChange={set('certificateExpiry')} />
              </F>
            </Grid>

            <div>
              <p className="ayn-heading">
                Payment methods <span style={{ color: 'var(--danger)' }}>*</span>
              </p>
              <p className="text-[length:calc(12.5px*var(--fz))] mb-3" style={{ color: 'var(--text3)' }}>
                What this client can take at the till. Set per client, because a
                barber taking only cash and Mada should not see Apple Pay on the
                screen.
              </p>
              <div className="flex flex-wrap gap-2">
                {lists.methods.map((m) => {
                  const on = form.paymentMethods.includes(m)
                  return (
                    <button key={m} type="button" onClick={() => toggleMethod(m)}
                            className="px-3 py-2 rounded-xl border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
                            style={on
                              ? { background: 'var(--primary-light)', borderColor: 'var(--primary)',
                                  color: 'var(--primary)' }
                              : { background: 'var(--bg2)', borderColor: 'var(--border)',
                                  color: 'var(--text2)' }}>
                      {on && <Check className="w-3.5 h-3.5" />} {m}
                    </button>
                  )
                })}
              </div>
              {show('paymentMethods') && (
                <p className="text-[length:calc(12.5px*var(--fz))] mt-2 flex items-center gap-1" style={{ color: 'var(--danger)' }}>
                  <AlertCircle className="w-3.5 h-3.5" /> {errors.paymentMethods}
                </p>
              )}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <Note tone="info" title="How this client sends emails and SMS">
              Sign-in codes, password resets and order messages. Most clients use the platform's default account; a client with its own
              sending domain or SMS sender can have its own. You can change this later on the client's Messaging tab.
            </Note>
            <div className="flex gap-2">
              {[[true, 'Use the default account'], [false, 'Its own account']].map(([v, label]) => (
                <button key={label} type="button" onClick={() => setMsg('useDefault')(v)}
                        className="h-9 px-3 rounded-lg border text-[length:calc(13px*var(--fz))] font-semibold"
                        style={{ borderColor: form.msg.useDefault === v ? 'var(--accent)' : 'var(--border)', background: form.msg.useDefault === v ? 'var(--accent-soft, transparent)' : 'transparent', color: 'var(--text)' }}>{label}</button>
              ))}
            </div>
            {!form.msg.useDefault && (
              <>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.msg.emailEnabled} onChange={(e) => setMsg('emailEnabled')(e.target.checked)} /> Send email</label>
                {form.msg.emailEnabled && (
                  <Grid>
                    <F label="SMTP host" required error={show('msgHost')}><I value={form.msg.smtpHost} onChange={(e) => setMsg('smtpHost')(e.target.value)} placeholder="smtp.resend.com" /></F>
                    <F label="Port" required error={show('msgPort')}><I value={form.msg.smtpPort} onChange={(e) => setMsg('smtpPort')(e.target.value)} placeholder="465" /></F>
                    <F label="Security">
                      <select className="w-full h-10 px-3 rounded-lg border bg-transparent" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                              value={form.msg.smtpSecurity} onChange={(e) => setMsg('smtpSecurity')(e.target.value)}>
                        <option value="ssl">SSL/TLS (465)</option><option value="starttls">STARTTLS (587)</option><option value="none">None</option>
                      </select>
                    </F>
                    <F label="Username"><I value={form.msg.smtpUser} onChange={(e) => setMsg('smtpUser')(e.target.value)} placeholder="resend" /></F>
                    <F label="Password / API key" hint="Stored encrypted. Never shown again."><I type="password" value={form.msg.smtpPassword} onChange={(e) => setMsg('smtpPassword')(e.target.value)} /></F>
                    <F label="From address" required error={show('msgFrom')}><I value={form.msg.fromEmail} onChange={(e) => setMsg('fromEmail')(e.target.value)} placeholder="noreply@client.sa" /></F>
                    <F label="From name" hint="Defaults to the business name."><I value={form.msg.fromName} onChange={(e) => setMsg('fromName')(e.target.value)} placeholder={form.companyName} /></F>
                    <F label="Reply-to"><I value={form.msg.replyTo} onChange={(e) => setMsg('replyTo')(e.target.value)} placeholder={form.email} /></F>
                  </Grid>
                )}
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.msg.smsEnabled} onChange={(e) => setMsg('smsEnabled')(e.target.checked)} /> Send SMS</label>
                {form.msg.smsEnabled && (
                  <Grid>
                    <F label="SMS provider">
                      <select className="w-full h-10 px-3 rounded-lg border bg-transparent" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                              value={form.msg.smsProvider} onChange={(e) => setMsg('smsProvider')(e.target.value)}>
                        <option value="taqnyat">Taqnyat</option><option value="unifonic">Unifonic</option><option value="msegat">Msegat</option>
                      </select>
                    </F>
                    <F label="Sender name" required error={show('msgSender')}><I value={form.msg.smsSender} onChange={(e) => setMsg('smsSender')(e.target.value)} placeholder="NAZAD" /></F>
                    <F label="API key" hint="Stored encrypted."><I type="password" value={form.msg.smsKey} onChange={(e) => setMsg('smsKey')(e.target.value)} /></F>
                  </Grid>
                )}
              </>
            )}
          </div>
        )}

        {step === 6 && !USE_MOCKS && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {[['new', 'Create a new database for this client', 'Recommended. Ayn creates an empty database named after this client\'s ID (ayn_<guid>) and prepares every table.'],
                ['existing', 'Use a database I already created', 'For a database made in pgAdmin or on another server.']].map(([v, title, body]) => (
                <button key={v} type="button" onClick={() => { setDbTest(null); setForm({ ...form, dbMode: v }) }}
                        className="text-start rounded-xl border p-3.5 transition"
                        style={{ background: form.dbMode === v ? 'var(--primary-light)' : 'var(--card)', borderColor: form.dbMode === v ? 'var(--primary)' : 'var(--border)', borderWidth: form.dbMode === v ? 2 : 1 }}>
                  <p className="text-[length:calc(13px*var(--fz))] font-semibold" style={{ color: 'var(--text)' }}>{title}</p>
                  <p className="text-[length:calc(12px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>{body}</p>
                </button>
              ))}
            </div>
            <Grid>
              <F label="Address name" required error={show('slug')} hint={form.slug ? `Sign-in address: ${form.slug}.wateeq.com` : 'e.g. pos1'}>
                <I value={form.slug} maxLength={40} placeholder="pos1"
                   onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                   onBlur={() => setTouched({ ...touched, slug: true })} />
              </F>
              {form.dbMode === 'existing' && <>
              <F label="Database name" required><I value={form.db.database} onChange={setDb('database')} placeholder="CLIENT_POS1" /></F>
              <F label="Host" required><I value={form.db.host} onChange={setDb('host')} /></F>
              <F label="Port" required><I value={form.db.port} onChange={setDb('port')} maxLength={5} /></F>
              <F label="User" required><I value={form.db.user} onChange={setDb('user')} /></F>
              <F label="Password" required error={show('db')} hint="Stored encrypted.">
                <I type="password" value={form.db.password} onChange={setDb('password')}
                   onBlur={() => setTouched({ ...touched, db: true })} />
              </F>
              </>}
              <F label="Notes" hint="Optional, for your team (contract, contact preferences…)."><I value={form.notes} onChange={set('notes')} /></F>
            </Grid>
            {form.dbMode === 'new' && (
              <Note tone="info" title="What happens when you create this client">
                A new database is created on the same server as Ayn's own, every table is prepared, and only the admin account is
                made (with the username and starting password from step 3). The admin then creates the client's other users.
              </Note>
            )}
            {form.dbMode === 'existing' && <div className="flex items-center gap-3">
              <button type="button" onClick={testDb} disabled={dbTest?.busy || !!errors.db}
                      className="h-9 px-4 rounded-lg border text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50"
                      style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
                {dbTest?.busy ? 'Testing…' : 'Test connection'}
              </button>
              {dbTest?.ok && <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--success)' }}>Connected.</span>}
              {dbTest?.error && <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--danger)' }}>{dbTest.error}</span>}
            </div>}
          </div>
        )}

        {step === 6 && USE_MOCKS && (
          <div className="max-w-md space-y-4">
            <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
              A code has been sent to <span style={{ color: 'var(--text)' }}>
              {form.adminPhone || form.phone || 'the contact mobile'}</span>.
              This proves the number reaches somebody before an account is made
              against it.
            </p>

            <div className="rounded-xl border p-3 text-[length:calc(12.5px*var(--fz))]"
                 style={{ background: 'var(--warning-light)', borderColor: 'var(--warning)',
                          color: 'var(--warning)' }}>
              Demo mode — the code is <span className="font-mono font-bold">{DEMO_OTP}</span>.
            </div>

            <F label="Verification code" required error={show('otp')}>
              <I value={form.otp} maxLength={6}
                 onChange={(e) => setForm({ ...form, otp: e.target.value.replace(/\D/g, '') })}
                 onBlur={() => setTouched({ ...touched, otp: true })}
                 placeholder="0000"
                 className="font-mono tracking-[0.5em] text-center" />
            </F>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-5">
            {[
              ['Company', [['Name', form.companyName], ['CR', form.cr || '—'], ['VAT', form.vat || '—'],
                           ['Industry', form.industry], ['City', form.city || '—'],
                           ['Email', form.email || '—'], ['Phone', form.phone || '—']]],
              ...(USE_MOCKS ? [] : [['Database', form.dbMode === 'new'
                ? [['Address', `${form.slug}.wateeq.com`], ['Database', 'New — ayn_<client id>, created now'], ['Server', 'Same as Ayn']]
                : [['Address', `${form.slug}.wateeq.com`], ['Database', form.db.database], ['Server', `${form.db.host}:${form.db.port}`], ['User', form.db.user]]]]),
              ['Subscription', [['Plan', form.plan], ['Cycle', form.cycle],
                                ['Starts', form.startsOn], ['Trial', form.trial ? 'Yes' : 'No']]],
              ['Admin user', [['Name', form.adminName], ['Username', form.adminUsername],
                              ['Email', form.adminEmail], ['Phone', form.adminPhone || '—'],
                              ['Starting password', form.adminPassword]]],
              ['First branch', [['Name', form.branchName], ['Address', form.branchAddress || '—'],
                                ['Coordinates', form.latitude ? `${form.latitude}, ${form.longitude}` : '—']]],
              ['Configuration', [['Business type', form.businessType],
                                 ['Default VAT', `${form.defaultVat}%`],
                                 ['Prices include VAT', form.pricesIncludeVat ? 'Yes' : 'No'],
                                 ['Payment methods', form.paymentMethods.join(', ')],
                                 ['Certificate', form.certificate ? 'Provided' : 'Not yet']]],
            ].map(([title, rows]) => (
              <div key={title}>
                <p className="ayn-heading">{title}</p>
                <dl className="space-y-1.5">
                  {rows.map(([k, v]) => (
                    <div key={k} className="flex items-baseline gap-2">
                      <dt className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text3)' }}>{k}</dt>
                      <span className="flex-1 border-b border-dotted" style={{ borderColor: 'var(--border)' }} />
                      <dd className="text-[length:calc(12.5px*var(--fz))] shrink-0" style={{ color: 'var(--text)' }}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}

            <div className="rounded-lg border p-3" style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
              <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text2)' }}>
                Creating this client provisions its own database. That is not
                undone by deleting the client, so the details above are worth a
                second read.
              </p>
            </div>

            {error && (
              <p className="text-[length:calc(12.5px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--danger)' }}>
                <AlertCircle className="w-4 h-4" /> {error}
              </p>
            )}
          </div>
        )}
      </div>
      </div>

      {confirmCreate && (
        <ConfirmDialog
          title="Create a new database for this client?"
          body={`Ayn will create an empty database for ${form.companyName || 'this client'}, prepare every table, and create the admin ${form.adminUsername || ''}.`}
          consequences={[
            'A new database ayn_<client id> is created on the database server',
            `The client signs in at ${form.slug || 'its address'}.wateeq.com`,
            'Only the admin account is created; the client creates its other users',
            'Deleting the client later does not drop the database',
          ]}
          confirmLabel="Yes, create database and client"
          onCancel={() => setConfirmCreate(false)}
          onConfirm={submit}
        />
      )}

      <div className="flex items-center justify-between gap-3">
        {/* Named, not counted. "2 fields need attention" makes you hunt for
            which two. */}
        {stepErrors.length ? (
          <p className="text-[length:calc(12.5px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--danger)' }}>
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            {stepErrors.map((f2) => errors[f2]).join(' ')}
          </p>
        ) : (
          <p className="text-[length:calc(12.5px*var(--fz))] flex items-center gap-1.5" style={{ color: 'var(--success)' }}>
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {step === STEPS.length - 1 ? 'Everything checks out — review and create.'
                                       : `${STEPS[step]} looks complete.`}
          </p>
        )}

        <div className="flex gap-2">
          <button onClick={() => (step === 0 ? navigate('/superadmin/clients') : setStep(step - 1))}
                  disabled={busy}
                  className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] inline-flex items-center gap-1.5"
                  style={{ background: 'var(--card2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            <ChevronLeft className="w-4 h-4" /> {step === 0 ? 'Cancel' : 'Back'}
          </button>

          {step < STEPS.length - 1 ? (
            <button onClick={next}
                    className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] font-medium inline-flex items-center gap-1.5"
                    style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
              Next <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button onClick={submit} disabled={busy || Object.keys(errors).length > 0}
                    className="px-3.5 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] font-medium disabled:opacity-50"
                    style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
              {busy ? 'Creating…' : 'Create client'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const Grid = ({ children }) => (
  <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
    {children}
  </div>
)

/**
 * A field, with its example and its rule.
 *
 * The placeholder shows the shape, the hint states the limit, and the error
 * replaces the hint rather than appearing under it — two lines of guidance
 * under one input is a field nobody reads.
 */
function F({ label, required, hint, error, tip, children }) {
  return (
    <label className="block">
      <span className="text-[length:calc(12.5px*var(--fz))] font-bold uppercase tracking-widest flex items-center gap-1"
            style={{ color: 'var(--text3)' }}>
        {label}
        {required
          ? <span style={{ color: 'var(--danger)' }}>*</span>
          : <span className="font-normal normal-case tracking-normal"
                  style={{ color: 'var(--text3)' }}>— optional</span>}
        {tip && (
          <span title={tip} className="cursor-help"
                style={{ color: 'var(--text3)' }}><HelpCircle className="w-3 h-3" /></span>
        )}
      </span>

      <div className="mt-1">{children}</div>

      {error ? (
        <p className="text-[length:calc(12.5px*var(--fz))] mt-1 flex items-center gap-1" style={{ color: 'var(--danger)' }}>
          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
        </p>
      ) : hint ? (
        <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>{hint}</p>
      ) : null}
    </label>
  )
}

function OldF({ label, required, hint, error, children }) {
  return (
    <label className="block">
      <span className="ayn-heading">
        {label}{required && <span style={{ color: 'var(--danger)' }}> *</span>}
      </span>
      <div className="mt-1">{children}</div>
      {error
        ? <p className="text-[length:calc(12.5px*var(--fz))] mt-1 flex items-center gap-1" style={{ color: 'var(--danger)' }}>
            <AlertCircle className="w-3.5 h-3.5" /> {error}</p>
        : hint && <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>{hint}</p>}
    </label>
  )
}

const I = (props) => (
  <input {...props} className="w-full px-3 py-2 rounded-lg border text-[length:calc(12.5px*var(--fz))] outline-none"
         style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
)

const S = ({ options, value, onChange }) => (
  /* Searchable, like every other dropdown in the console. A form field that
     behaves differently from the filter above it is a small surprise repeated
     every time. */
  <SearchSelect value={value} clearable={false}
                onChange={(v) => onChange({ target: { value: v ?? value } })}
                options={options.map((o) => ({ value: o, label: o }))} />
)
