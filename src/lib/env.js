/**
 * POSSA runtime configuration — one switch for the whole console.
 *
 *   VITE_DATA_SOURCE=mock  (default) seeded platform, fully offline, personas on
 *   VITE_DATA_SOURCE=api   POSSA-API through /api
 *
 * The older VITE_DEMO / VITE_SA_MOCKS flags are still honoured: setting either
 * to "false" means api. With no .env at all, the console runs in mock mode.
 */
const env = import.meta.env

function resolve() {
  const explicit = (env.VITE_DATA_SOURCE ?? '').trim().toLowerCase()
  if (explicit === 'mock' || explicit === 'api') return explicit
  if (env.VITE_DEMO === 'false' || env.VITE_SA_MOCKS === 'false') return 'api'
  return 'mock'
}

export const DATA_SOURCE = resolve()
export const USE_MOCKS = DATA_SOURCE === 'mock'

/** Release number of this Ayn build, e.g. 1.12 (set by the deploy). */
export const APP_VERSION = (env.VITE_APP_VERSION ?? '').trim() || 'dev'
