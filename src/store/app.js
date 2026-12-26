import { create } from 'zustand'
import { api, setToken, hasToken } from '../lib/api'
import { currentPersona, findPersona, rememberPersona } from '../lib/personas'
import { DEMO_ON } from '../lib/demo'
import { demoStore } from '../lib/demoStore'

/* A demo session survives a reload (sessionStorage); a real one stays in memory. */
const restored = DEMO_ON ? currentPersona() : (hasToken() ? { name: (localStorage.getItem('possa.admin') ?? sessionStorage.getItem('possa.admin')) || 'Admin', permissions: null } : null)

/**
 * All state lives here, not in components.
 *
 * The session is held in memory only — closing the tab signs out. For an
 * account that can lock every client out, that is the right default rather
 * than an inconvenience.
 */
export const useApp = create((set, get) => ({
  admin: restored?.name ?? null,
  persona: restored,
  /* What this administrator may see. The navigation hides what is not here,
     so a menu never leads to a refusal. Null means everything. */
  permissions: restored?.permissions ?? null,
  theme: 'light',
  sidebarOpen: true,

  clients: [],
  dashboard: null,
  notifications: [],
  loading: false,
  error: '',

  /**
   * Sign in, or just check the credentials.
   *
   * verifyOnly stops short of a session, so the first step of login can be
   * validated without issuing a token before the code has been entered.
   */
  async signIn(identifier, password, { verifyOnly = false, otp } = {}) {
    const result = await api.login(identifier, password, verifyOnly ? undefined : otp)
    if (verifyOnly) return result
    get().finishSignIn(result, identifier)
  },

  /** The session from the last step (the authenticator code, or demo). */
  finishSignIn(result, identifier) {
    try { localStorage.setItem('possa.admin', result.name); if (result.email) localStorage.setItem('possa.email', result.email) } catch { /* private mode */ }
    setToken(result.accessToken)
    const persona = DEMO_ON ? findPersona(identifier) : null
    rememberPersona(persona)
    set({ admin: result.name, persona, permissions: persona?.permissions ?? null, signedInAt: Date.now(), mustChangePassword: !!result.mustChangePassword, isOwner: !!result.isOwner })
  },

  /** Demo only: become a predefined persona without the two steps. */
  async signInAs(persona) {
    setToken('demo')
    rememberPersona(persona)
    set({ admin: persona.name, persona, permissions: persona.permissions, signedInAt: Date.now() })
  },

  signOut() {
    setToken(null)
    rememberPersona(null)
    set({ admin: null, persona: null, permissions: null, clients: [], dashboard: null, notifications: [] })
  },

  /** Wipe console changes (provisioned clients, suspensions, renewals) back to seed. */
  resetDemo() {
    demoStore.reset()
    window.location.reload()
  },

  toggleTheme() {
    const next = get().theme === 'dark' ? 'light' : 'dark'
    document.documentElement.classList.remove('dark', 'light')
    document.documentElement.classList.add(next)
    set({ theme: next })
  },

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

  async load() {
    set({ loading: true, error: '' })
    try {
      const [dashboard, clients, notifications] = await Promise.all([
        api.dashboard(), api.clients(), api.notifications(),
      ])
      set({ dashboard, clients, notifications })
    } catch (e) {
      set({ error: e.message })
    } finally {
      set({ loading: false })
    }
  },

  unread: () => get().notifications.filter((n) => !n.read).length,
}))
