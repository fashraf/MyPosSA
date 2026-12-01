import { useEffect, useRef, useState } from 'react'
import { ArrowRight, AtSign, Eye, EyeOff, KeyRound, Lock, ShieldCheck, WifiOff } from 'lucide-react'
import { useApp } from '../store/app'
import { DEMO_ON } from '../lib/demo'
import { APP_VERSION } from '../lib/env'
import { PERSONAS, POSSA_OTP, POSSA_PASSWORD } from '../lib/personas'
import { AynMark, AynWord } from '../superadmin/ayn'

/**
 * Sign in to the control plane, then verify.
 *
 * Two steps for a typed sign-in: the password proves you know a secret, the
 * code proves you hold the phone — an account that can lock out every paying
 * client is worth both. In demo mode the persona cards skip both steps so a
 * tester can move between roles in one click.
 */
export default function Login() {
  const { signIn, signInAs } = useApp()
  const [step, setStep] = useState('credentials')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const otpBox = useRef(null)

  useEffect(() => {
    if (step !== 'verify' || seconds <= 0) return
    const t = setTimeout(() => setSeconds((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [step, seconds])

  useEffect(() => { if (step === 'verify') otpBox.current?.focus() }, [step])

  const submitCredentials = async (e) => {
    e.preventDefault()
    setError(''); setBusy(true)
    try {
      await signIn(email, password, { verifyOnly: true })
      setStep('verify')
      setSeconds(30)
    } catch (err) {
      setError(err.message ?? 'Could not reach the server.')
    } finally { setBusy(false) }
  }

  const submitOtp = async (e) => {
    e.preventDefault()
    setError(''); setBusy(true)
    try {
      if (DEMO_ON && otp !== POSSA_OTP) throw new Error('That code is not correct.')
      await signIn(email, password, { otp })
    } catch (err) {
      setError(err.message ?? 'Could not reach the server.')
    } finally { setBusy(false) }
  }

  const quick = async (persona) => {
    setEmail(persona.email); setPassword(POSSA_PASSWORD); setBusy(true); setError('')
    try { await signInAs(persona) } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]" style={{ background: 'var(--bg)' }}>
      {/* Left: the brand, quiet. Hidden on phones so the form is first. */}
      <aside className="hidden lg:flex relative overflow-hidden flex-col justify-between p-10" style={{ background: '#111113', color: '#FAFAFA' }}>
        <div className="absolute inset-0 opacity-[.35] ayn-dotgrid" aria-hidden="true" />
        <div className="relative flex items-center gap-3">
          <AynMark size={40} inverse />
          <div>
            <p className="text-lg font-semibold tracking-tight min-h-[28px]"><AynWord /></p>
            <p className="text-[length:calc(12px*var(--fz))] opacity-60">Control plane</p>
          </div>
        </div>
        <div className="relative max-w-md">
          <div className="mb-6 opacity-90"><AynMark size={64} rounded="rounded-2xl" inverse /></div>
          <p className="text-[length:calc(34px*var(--fz))] leading-[1.15] font-semibold tracking-tight">Ayn</p>
          <p className="mt-2 text-[length:calc(15px*var(--fz))] opacity-60">Clients, health, errors and activity in one place.</p>
          <div className="mt-8 grid grid-cols-3 gap-3 text-[length:calc(12px*var(--fz))]">
            {[['Clients', 'each in its own database'], ['Health', 'API, SQL and sign-ins live'], ['Audit', 'every action recorded']].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-dashed px-3 py-2.5" style={{ borderColor: 'rgba(255,255,255,.18)' }}>
                <p className="font-semibold">{k}</p><p className="opacity-60 mt-0.5">{v}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="relative flex items-end justify-between gap-4">
          <p className="text-[length:calc(11.5px*var(--fz))] opacity-50">© {new Date().getFullYear()} Ayn · wateeq.com · v{APP_VERSION}</p>
          <a href="https://nazadapp.com" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 opacity-80 hover:opacity-100">
            <img src="/nazad-mark.svg" alt="Nazad" className="w-[60px] h-[60px] rounded-[14px]" />
            <span className="text-[length:calc(11.5px*var(--fz))] leading-tight"><span className="block font-medium">Powered by Nazad</span><span className="block opacity-60">Proudly made in KSA · Riyadh</span></span>
          </a>
        </div>
      </aside>

      <main className="relative flex flex-col items-center justify-center p-5 sm:p-10">
        <div className="absolute inset-0 ayn-dotgrid opacity-60 lg:hidden" aria-hidden="true" />
        <div className="relative w-full max-w-[400px] space-y-4">
        <div className="ayn-card p-6 sm:p-8" style={{ boxShadow: 'var(--shadow-md)' }}>
          <div className="flex items-center gap-3 mb-6 lg:hidden">
            <AynMark size={36} />
            <div><p className="font-semibold min-h-[21px]" style={{ color: 'var(--text)' }}><AynWord /></p><p className="text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text3)' }}>Control plane</p></div>
          </div>

          <div className="flex items-center gap-2 mb-5">
            {[['credentials', 'Sign in'], ['verify', 'Verify']].map(([k, label], i) => (
              <div key={k} className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full grid place-items-center font-mono text-[length:calc(11px*var(--fz))]"
                      style={step === k || (k === 'credentials' && step === 'verify')
                        ? { background: k === 'credentials' && step === 'verify' ? 'var(--success)' : 'var(--primary)', color: 'var(--primary-fg)' }
                        : { background: 'var(--bg3)', color: 'var(--text3)' }}>{k === 'credentials' && step === 'verify' ? '✓' : i + 1}</span>
                <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: step === k ? 'var(--text)' : 'var(--text3)' }}>{label}</span>
                {i === 0 && <span className="w-8 border-b border-dotted" style={{ borderColor: 'var(--border2)' }} />}
              </div>
            ))}
          </div>
          {step === 'credentials' ? (
            <form onSubmit={submitCredentials} className="space-y-4">
              <div>
                <h1 className="text-[length:calc(22px*var(--fz))] font-semibold tracking-tight" style={{ color: 'var(--text)' }}>Welcome back</h1>
                <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>Sign in to Ayn with your platform account.</p>
              </div>

              <Field label={DEMO_ON ? "Email" : "Username or email"} icon={AtSign}>
                <input dir="ltr" type={DEMO_ON ? "email" : "text"} autoComplete="username" autoFocus required
                       value={email} onChange={(e) => setEmail(e.target.value)} placeholder={DEMO_ON ? "you@possa.io" : "admin"}
                       className="w-full py-2.5 bg-transparent outline-none" style={{ color: 'var(--text)' }} />
              </Field>

              <Field label="Password" icon={Lock}
                     trailing={
                       <button type="button" onClick={() => setShow(!show)}
                               aria-label={show ? 'Hide password' : 'Show password'} style={{ color: 'var(--text3)' }}>
                         {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                       </button>}>
                <input type={show ? 'text' : 'password'} autoComplete="current-password" required
                       value={password} onChange={(e) => setPassword(e.target.value)}
                       className="w-full py-2.5 bg-transparent outline-none" style={{ color: 'var(--text)' }} />
              </Field>

              {error && <p className="text-[length:calc(12.5px*var(--fz))]" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

              <button type="submit" disabled={busy}
                      className="w-full h-11 rounded-xl font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2"
                      style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
                {busy ? 'Checking…' : <>Continue <ArrowRight className="w-4 h-4" /></>}
              </button>

              {DEMO_ON && (
                <p className="text-[length:calc(12px*var(--fz))] text-center" style={{ color: 'var(--text3)' }}>
                  Demo password <code className="font-mono px-1.5 py-0.5 rounded" style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{POSSA_PASSWORD}</code>
                  {' '}· code <code className="font-mono px-1.5 py-0.5 rounded" style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{POSSA_OTP}</code>
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={submitOtp} className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>Verify it is you</h1>
                <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>
                  A code was sent to the mobile on <span className="font-mono" style={{ color: 'var(--text2)' }}>{email}</span>.
                </p>
              </div>

              <Field label="Verification code" icon={KeyRound}>
                <input ref={otpBox} inputMode="numeric" maxLength={6} required value={otp}
                       onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} placeholder={DEMO_ON ? POSSA_OTP : "1234"}
                       className="w-full py-2.5 bg-transparent outline-none font-mono tracking-[0.5em] text-center"
                       style={{ color: 'var(--text)' }} />
              </Field>

              {error && <p className="text-[length:calc(12.5px*var(--fz))]" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

              <button type="submit" disabled={busy || otp.length < 4}
                      className="w-full h-11 rounded-xl font-medium disabled:opacity-50"
                      style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
                {busy ? 'Verifying…' : 'Verify and sign in'}
              </button>

              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => { setStep('credentials'); setOtp(''); setError('') }}
                        className="text-[length:calc(12.5px*var(--fz))] hover:underline" style={{ color: 'var(--text3)' }}>
                  Use a different account
                </button>
                <button type="button" disabled={seconds > 0} onClick={() => setSeconds(30)}
                        className="text-[length:calc(12.5px*var(--fz))] disabled:opacity-50 hover:underline" style={{ color: 'var(--text)' }}>
                  {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}
        </div>
        <p className="text-center text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Protected area · every sign-in is recorded</p>
        {/* Phones and tablets: the small Nazad credit (the brand panel is hidden). */}
        <a href="https://nazadapp.com" target="_blank" rel="noopener noreferrer" className="lg:hidden mx-auto flex w-fit flex-col items-center text-center pt-2">
          <img src="/nazad-mark.svg" alt="Nazad" className="w-[60px] h-[60px] rounded-[14px]" />
          <span className="mt-1.5 text-[length:calc(11.5px*var(--fz))] font-medium" style={{ color: 'var(--text2)' }}>Powered by Nazad</span>
          <span className="text-[length:calc(10.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>Proudly made in KSA · Riyadh</span>
        </a>
        </div>
      </main>
        {DEMO_ON && (<div className="lg:col-span-2 p-5">
          <section className="rounded-2xl border p-5" style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="font-semibold" style={{ color: 'var(--text)' }}>Demo environment — predefined personas</h2>
                <p className="text-[length:calc(12.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>One click signs you in. Each persona sees only its scope.</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[length:calc(11px*var(--fz))] font-medium shrink-0"
                    style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text2)' }}>
                <WifiOff className="w-3 h-3" /> Offline
              </span>
            </div>
            <div className="space-y-2">
              {PERSONAS.map((p) => (
                <button key={p.id} type="button" disabled={busy} onClick={() => quick(p)}
                        className="group w-full flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition hover:shadow-sm disabled:opacity-60"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
                  <span className="w-10 h-10 rounded-lg grid place-items-center font-semibold text-[length:calc(12px*var(--fz))] shrink-0"
                        style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{p.initials}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-medium truncate" style={{ color: 'var(--text)' }}>{p.title}</span>
                      {p.readOnly && <span className="text-[length:calc(10.5px*var(--fz))] rounded border px-1" style={{ borderColor: 'var(--border)', color: 'var(--text3)' }}>read-only</span>}
                    </span>
                    <span className="block text-[length:calc(12px*var(--fz))] font-mono truncate" style={{ color: 'var(--text3)' }}>{p.email}</span>
                    <span className="block text-[length:calc(12px*var(--fz))] mt-0.5" style={{ color: 'var(--text2)' }}>{p.scope}</span>
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0 opacity-40 group-hover:opacity-100" style={{ color: 'var(--text)' }} />
                </button>
              ))}
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-[length:calc(12px*var(--fz))]" style={{ color: 'var(--text3)' }}>
              <ShieldCheck className="w-3.5 h-3.5" /> Every action is written to the audit trail under the persona's name.
            </p>
          </section></div>
        )}
    </div>
  )
}

function Field({ label, icon: Icon, trailing, children }) {
  return (
    <label className="block">
      <span className="text-[length:calc(12px*var(--fz))] font-medium" style={{ color: 'var(--text2)' }}>{label}</span>
      <div className="mt-1 flex items-center gap-2 px-3 h-11 rounded-xl border transition focus-within:ring-2 focus-within:ring-black/10"
           style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
        {Icon && <Icon className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />}
        {children}
        {trailing}
      </div>
    </label>
  )
}
