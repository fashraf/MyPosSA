/**
 * @type {import('tailwindcss').Config}
 *
 * ESM export, not module.exports: package.json sets "type": "module", so every
 * .js here is a module and CommonJS syntax throws when Tailwind loads it.
 */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        helm: {
          50: '#f0f9ff', 100: '#e0f2fe', 200: '#bae6fd', 300: '#7dd3fc',
          400: '#38bdf8', 500: '#0ea5e9', 600: '#0284c7', 700: '#0369a1',
          750: '#1a2a3a', 800: '#0d1f2d', 850: '#0a1622', 900: '#070e1a',
          950: '#040912',
        },
      },
      boxShadow: {
        'amber-glow': '0 0 20px rgba(245,158,11,0.4)',
        'amber-glow-sm': '0 0 10px rgba(245,158,11,0.3)',
        'blue-glow': '0 0 20px rgba(37,99,235,0.4)',
        'blue-glow-sm': '0 4px 14px rgba(37,99,235,0.35)',
      },
    },
  },
  plugins: [],
}
