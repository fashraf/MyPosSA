import { useEffect, useRef, useState } from 'react'
import { ArrowRight, AtSign, Eye, EyeOff, KeyRound, Lock, ShieldCheck, WifiOff } from 'lucide-react'
import { useApp } from '../store/app'
import { DEMO_ON } from '../lib/demo'
import { PERSONAS, POSSA_OTP, POSSA_PASSWORD } from '../lib/personas'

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
    <div className="min-h-screen grid place-items-center p-4" style={{ background: 'var(--bg)' }}>
      <div className="w-full max-w-5xl grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="rounded-2xl border p-7 sm:p-9" style={{ background: 'var(--card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}>
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl grid place-items-center font-bold text-[12.5px]"
                 style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>SA</div>
            <div>
              <p className="font-semibold" style={{ color: 'var(--text)' }}>PosComplete · Control plane</p>
              <p className="text-[12px]" style={{ color: 'var(--text3)' }}>Super Admin · POSSA</p>
            </div>
          </div>

          <div className="flex items-center gap-2 mb-5">
            {[['credentials', 'Sign in'], ['verify', 'Verify']].map(([k, label], i) => (
              <div key={k} className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full grid place-items-center font-mono text-[11px]"
                      style={step === k
                        ? { background: 'var(--primary)', color: 'var(--primary-fg)' }
                        : { background: 'var(--bg3)', color: 'var(--text3)' }}>{i + 1}</span>
                <span className="text-[12.5px]" style={{ color: step === k ? 'var(--text)' : 'var(--text3)' }}>{label}</span>
                {i === 0 && <span className="w-6 border-b border-dotted" style={{ borderColor: 'var(--border2)' }} />}
              </div>
            ))}
          </div>

          {step === 'credentials' ? (
            <form onSubmit={submitCredentials} className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>Welcome back</h1>
                <p className="text-[12.5px] mt-1" style={{ color: 'var(--text3)' }}>Sign in with your platform account.</p>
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

              {error && <p className="text-[12.5px]" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

              <button type="submit" disabled={busy}
                      className="w-full h-10 rounded-lg font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2"
                      style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
                {busy ? 'Checking…' : <>Continue <ArrowRight className="w-4 h-4" /></>}
              </button>

              {DEMO_ON && (
                <p className="text-[12px] text-center" style={{ color: 'var(--text3)' }}>
                  Demo password <code className="font-mono px-1.5 py-0.5 rounded" style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{POSSA_PASSWORD}</code>
                  {' '}· code <code className="font-mono px-1.5 py-0.5 rounded" style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{POSSA_OTP}</code>
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={submitOtp} className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>Verify it is you</h1>
                <p className="text-[12.5px] mt-1" style={{ color: 'var(--text3)' }}>
                  A code was sent to the mobile on <span className="font-mono" style={{ color: 'var(--text2)' }}>{email}</span>.
                </p>
              </div>

              <Field label="Verification code" icon={KeyRound}>
                <input ref={otpBox} inputMode="numeric" maxLength={6} required value={otp}
                       onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} placeholder={DEMO_ON ? POSSA_OTP : "1234"}
                       className="w-full py-2.5 bg-transparent outline-none font-mono tracking-[0.5em] text-center"
                       style={{ color: 'var(--text)' }} />
              </Field>

              {error && <p className="text-[12.5px]" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

              <button type="submit" disabled={busy || otp.length < 4}
                      className="w-full h-10 rounded-lg font-medium disabled:opacity-50"
                      style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
                {busy ? 'Verifying…' : 'Verify and sign in'}
              </button>

              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => { setStep('credentials'); setOtp(''); setError('') }}
                        className="text-[12.5px] hover:underline" style={{ color: 'var(--text3)' }}>
                  Use a different account
                </button>
                <button type="button" disabled={seconds > 0} onClick={() => setSeconds(30)}
                        className="text-[12.5px] disabled:opacity-50 hover:underline" style={{ color: 'var(--text)' }}>
                  {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}
        </div>

        {DEMO_ON && (
          <section className="rounded-2xl border p-5" style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="font-semibold" style={{ color: 'var(--text)' }}>Demo environment — predefined personas</h2>
                <p className="text-[12.5px]" style={{ color: 'var(--text3)' }}>One click signs you in. Each persona sees only its scope.</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium shrink-0"
                    style={{ borderColor: 'var(--border)', background: 'var(--card)', color: 'var(--text2)' }}>
                <WifiOff className="w-3 h-3" /> Offline
              </span>
            </div>
            <div className="space-y-2">
              {PERSONAS.map((p) => (
                <button key={p.id} type="button" disabled={busy} onClick={() => quick(p)}
                        className="group w-full flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition hover:shadow-sm disabled:opacity-60"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
                  <span className="w-10 h-10 rounded-lg grid place-items-center font-semibold text-[12px] shrink-0"
                        style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{p.initials}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-medium truncate" style={{ color: 'var(--text)' }}>{p.title}</span>
                      {p.readOnly && <span className="text-[10.5px] rounded border px-1" style={{ borderColor: 'var(--border)', color: 'var(--text3)' }}>read-only</span>}
                    </span>
                    <span className="block text-[12px] font-mono truncate" style={{ color: 'var(--text3)' }}>{p.email}</span>
                    <span className="block text-[12px] mt-0.5" style={{ color: 'var(--text2)' }}>{p.scope}</span>
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0 opacity-40 group-hover:opacity-100" style={{ color: 'var(--text)' }} />
                </button>
              ))}
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-[12px]" style={{ color: 'var(--text3)' }}>
              <ShieldCheck className="w-3.5 h-3.5" /> Every action is written to the audit trail under the persona's name.
            </p>
          </section>
        )}
      </div>
    </div>
  )
}

function Field({ label, icon: Icon, trailing, children }) {
  return (
    <label className="block">
      <span className="text-[12px] font-medium" style={{ color: 'var(--text2)' }}>{label}</span>
      <div className="mt-1 flex items-center gap-2 px-3 rounded-lg border"
           style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
        {Icon && <Icon className="w-4 h-4 shrink-0" style={{ color: 'var(--text3)' }} />}
        {children}
        {trailing}
      </div>
    </label>
  )
}
