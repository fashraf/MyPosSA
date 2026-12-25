import { useEffect, useRef, useState } from 'react'
import { ArrowRight, AtSign, Copy, Download, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Smartphone, WifiOff } from 'lucide-react'
import QRCode from 'qrcode'
import { api } from '../lib/api'
import { useApp } from '../store/app'
import { DEMO_ON } from '../lib/demo'
import { APP_VERSION } from '../lib/env'
import { PERSONAS, POSSA_OTP, POSSA_PASSWORD } from '../lib/personas'
import { AynMark, AynWord } from '../superadmin/ayn'

/**
 * Sign in to the control plane: who you are (password, or Google for administrators added that way), then the
 * 6-digit code from your authenticator app (Google Authenticator, Microsoft Authenticator…). The first time, a QR
 * code adds Ayn to the app and 10 one-time recovery codes are shown to keep. An account that can lock out every
 * paying client is worth both steps. In demo mode the persona cards skip both.
 */
export default function Login() {
  const { signIn, signInAs, finishSignIn } = useApp()
  const [stepToken, setStepToken] = useState('')
  const [enroll, setEnroll] = useState(null)
  const [qr, setQr] = useState('')
  const [recovery, setRecovery] = useState(null)
  const [pending, setPending] = useState(null)
  const [googleId, setGoogleId] = useState(null)
  const googleBox = useRef(null)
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

  useEffect(() => { if (step === 'verify' || step === 'enroll') otpBox.current?.focus() }, [step])
  useEffect(() => { if (enroll?.uri) QRCode.toDataURL(enroll.uri, { margin: 1, width: 220 }).then(setQr).catch(() => setQr('')) }, [enroll])

  /* "Sign in with Google": shown when the server has a Google client id. */
  useEffect(() => { api.authOptions().then((o) => setGoogleId(o?.googleClientId || null)).catch(() => {}) }, [])
  useEffect(() => {
    if (!googleId || step !== 'credentials') return
    const draw = () => {
      if (!window.google?.accounts?.id || !googleBox.current) return
      window.google.accounts.id.initialize({ client_id: googleId, callback: (r) => afterIdentity(() => api.authGoogle(r.credential)) })
      window.google.accounts.id.renderButton(googleBox.current, { theme: 'outline', size: 'large', width: 336, text: 'signin_with' })
    }
    if (window.google?.accounts?.id) { draw(); return }
    const tag = document.createElement('script')
    tag.src = 'https://accounts.google.com/gsi/client'; tag.async = true; tag.onload = draw
    document.head.appendChild(tag)
  }, [googleId, step])

  /* Step 1 done (password or Google): ask for the code, or set up the authenticator. */
  const afterIdentity = async (run) => {
    setError(''); setBusy(true)
    try {
      const r = await run()
      if (r.accessToken) { finishSignIn(r, email); return }   // demo / older server
      setStepToken(r.stepToken); setOtp('')
      if (r.twoFactor === 'enroll') { setEnroll(r.enroll); setStep('enroll') } else setStep('verify')
    } catch (err) {
      setError(err.message ?? 'Could not reach the server.')
    } finally { setBusy(false) }
  }

  const submitCredentials = async (e) => {
    e.preventDefault()
    if (DEMO_ON) {
      setError(''); setBusy(true)
      try { await signIn(email, password, { verifyOnly: true }); setStep('verify'); setSeconds(30) }
      catch (err) { setError(err.message ?? 'Could not reach the server.') } finally { setBusy(false) }
      return
    }
    await afterIdentity(() => api.login(email, password))
  }

  const submitOtp = async (e) => {
    e.preventDefault()
    setError(''); setBusy(true)
    try {
      if (DEMO_ON) {
        if (otp !== POSSA_OTP) throw new Error('That code is not correct.')
        await signIn(email, password, { otp })
        return
      }
      const r = step === 'enroll' ? await api.authEnroll(stepToken, otp) : await api.authTotp(stepToken, otp)
      if (r.recoveryCodes?.length) { setRecovery(r.recoveryCodes); setPending(r); setStep('recovery'); return }
      finishSignIn(r, email)
    } catch (err) {
      setError(err.message ?? 'Could not reach the server.')
      if (['step_expired', 'too_many', 'not_enrolling'].includes(err.code)) { setStep('credentials'); setOtp(''); setEnroll(null) }
    } finally { setBusy(false) }
  }

  const saveCodes = () => {
    const text = `Ayn recovery codes for ${email || pending?.email}\nEach works once instead of the authenticator code.\n\n${recovery.join('\n')}\n`
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = 'ayn-recovery-codes.txt'; a.click()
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
            {[['credentials', 'Sign in'], ['verify', 'Authenticator']].map(([k, label], i) => (
              <div key={k} className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full grid place-items-center font-mono text-[length:calc(11px*var(--fz))]"
                      style={step === k || (k === 'credentials' && step !== 'credentials') || (k === 'verify' && step !== 'credentials')
                        ? { background: k === 'credentials' && step !== 'credentials' ? 'var(--success)' : 'var(--primary)', color: 'var(--primary-fg)' }
                        : { background: 'var(--bg3)', color: 'var(--text3)' }}>{k === 'credentials' && step !== 'credentials' ? '✓' : i + 1}</span>
                <span className="text-[length:calc(12.5px*var(--fz))]" style={{ color: step === k || (k === 'verify' && step !== 'credentials') ? 'var(--text)' : 'var(--text3)' }}>{label}</span>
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

              {googleId && !DEMO_ON && (
                <>
                  <div className="flex items-center gap-3 text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>
                    <span className="flex-1 border-t" style={{ borderColor: 'var(--border)' }} /> or <span className="flex-1 border-t" style={{ borderColor: 'var(--border)' }} />
                  </div>
                  <div ref={googleBox} className="flex justify-center min-h-[44px]" data-testid="google-signin" />
                </>
              )}

              {DEMO_ON && (
                <p className="text-[length:calc(12px*var(--fz))] text-center" style={{ color: 'var(--text3)' }}>
                  Demo password <code className="font-mono px-1.5 py-0.5 rounded" style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{POSSA_PASSWORD}</code>
                  {' '}· code <code className="font-mono px-1.5 py-0.5 rounded" style={{ background: 'var(--bg3)', color: 'var(--text)' }}>{POSSA_OTP}</code>
                </p>
              )}
            </form>
          ) : step === 'recovery' ? (
            <div className="space-y-4" data-testid="recovery-codes">
              <div>
                <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>Keep these recovery codes</h1>
                <p className="text-[length:calc(12.5px*var(--fz))] mt-1" style={{ color: 'var(--text3)' }}>
                  If you lose your phone, each code signs you in once instead of the authenticator. They are shown only now: save or print them, and keep them away from your phone.
                </p>
              </div>
              <ol className="grid grid-cols-2 gap-2 font-mono text-[length:calc(13.5px*var(--fz))] rounded-xl border p-3" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
                {recovery.map((c) => <li key={c} className="text-center">{c}</li>)}
              </ol>
              <div className="flex gap-2">
                <button type="button" onClick={saveCodes} className="flex-1 h-10 rounded-xl border inline-flex items-center justify-center gap-1.5" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}><Download className="w-4 h-4" /> Save as file</button>
                <button type="button" onClick={() => navigator.clipboard?.writeText(recovery.join('\n'))} className="flex-1 h-10 rounded-xl border inline-flex items-center justify-center gap-1.5" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}><Copy className="w-4 h-4" /> Copy</button>
              </div>
              <button type="button" onClick={() => finishSignIn(pending, email)} className="w-full h-11 rounded-xl font-medium" style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
                I saved them — open Ayn
              </button>
            </div>
          ) : (
            <form onSubmit={submitOtp} className="space-y-4">
              {step === 'enroll' ? (
                <div data-testid="enroll">
                  <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>Set up your authenticator</h1>
                  <ol className="mt-2 space-y-1 text-[length:calc(12.5px*var(--fz))] list-decimal ps-4" style={{ color: 'var(--text2)' }}>
                    <li>Open <b>Google Authenticator</b> (or Microsoft Authenticator) on your phone and tap <b>+</b>.</li>
                    <li>Scan this code. It adds <b>Nazad Ayn</b> with your email.</li>
                    <li>Type the 6-digit code it shows.</li>
                  </ol>
                  <div className="mt-3 flex flex-col items-center gap-2">
                    {qr ? <img src={qr} alt="QR code for your authenticator app" className="w-[200px] h-[200px] rounded-lg border bg-white p-1" style={{ borderColor: 'var(--border)' }} /> : null}
                    <details className="text-[length:calc(11.5px*var(--fz))] text-center" style={{ color: 'var(--text3)' }}>
                      <summary className="cursor-pointer">Can't scan? Type this key instead</summary>
                      <code dir="ltr" className="block mt-1 font-mono break-all select-all" style={{ color: 'var(--text)' }}>{enroll?.secret?.match(/.{1,4}/g)?.join(' ')}</code>
                    </details>
                  </div>
                </div>
              ) : (
                <div>
                  <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>Authenticator code</h1>
                  <p className="text-[length:calc(12.5px*var(--fz))] mt-1 flex items-start gap-1.5" style={{ color: 'var(--text3)' }}>
                    <Smartphone className="w-4 h-4 shrink-0 mt-0.5" />
                    {DEMO_ON ? <span>A code was sent to the mobile on <span className="font-mono" style={{ color: 'var(--text2)' }}>{email}</span>.</span>
                      : <span>Open your authenticator app and type the 6-digit code for <b>Nazad Ayn</b>. Lost your phone? Type one of your recovery codes.</span>}
                  </p>
                </div>
              )}

              <Field label={step === 'enroll' ? 'Code from the app' : 'Code'} icon={KeyRound}>
                <input ref={otpBox} inputMode={step === 'enroll' ? 'numeric' : 'text'} autoComplete="one-time-code" maxLength={step === 'enroll' ? 6 : 11} required value={otp}
                       onChange={(e) => setOtp(step === 'enroll' || /^\d*$/.test(e.target.value) ? e.target.value.replace(/\D/g, '') : e.target.value.toUpperCase())}
                       placeholder={DEMO_ON ? POSSA_OTP : '123456'} data-testid="totp-code"
                       className="w-full py-2.5 bg-transparent outline-none font-mono tracking-[0.4em] text-center"
                       style={{ color: 'var(--text)' }} />
              </Field>

              {error && <p className="text-[length:calc(12.5px*var(--fz))]" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

              <button type="submit" disabled={busy || otp.length < (DEMO_ON ? 4 : 6)}
                      className="w-full h-11 rounded-xl font-medium disabled:opacity-50"
                      style={{ background: 'var(--primary)', color: 'var(--primary-fg)' }}>
                {busy ? 'Checking…' : step === 'enroll' ? 'Confirm and sign in' : 'Sign in'}
              </button>

              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => { setStep('credentials'); setOtp(''); setError(''); setEnroll(null) }}
                        className="text-[length:calc(12.5px*var(--fz))] hover:underline" style={{ color: 'var(--text3)' }}>
                  Use a different account
                </button>
                {DEMO_ON && (
                  <button type="button" disabled={seconds > 0} onClick={() => setSeconds(30)}
                          className="text-[length:calc(12.5px*var(--fz))] disabled:opacity-50 hover:underline" style={{ color: 'var(--text)' }}>
                    {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
                  </button>
                )}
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
