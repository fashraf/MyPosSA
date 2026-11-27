import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * POSSA (SuperAdmin control plane) — Vite configuration.
 *
 *   npm run dev   → http://localhost:5174 (and your LAN IP)
 *
 * Hash routing (#/superadmin/...) means the build runs from any static host or
 * sub-path with no rewrite rules; `base: './'` keeps asset URLs relative.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const port = Number(env.PORT || 5174)
  const dataSource = (env.VITE_DATA_SOURCE || 'mock').toLowerCase()

  return {
    plugins: [react()],
    base: env.VITE_BASE_PATH || './',
    server: {
      port,
      strictPort: true,
      host: true,
      proxy: dataSource === 'api'
        ? { '/api': { target: env.API_PROXY_TARGET || 'http://localhost:5002', changeOrigin: true } }
        : undefined,
    },
    preview: { port, strictPort: true, host: true },
    build: {
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: { manualChunks: { react: ['react', 'react-dom', 'react-router-dom'], charts: ['recharts'], xlsx: ['xlsx'] } },
      },
    },
  }
})
