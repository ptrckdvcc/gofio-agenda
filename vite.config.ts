import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { landingInjectPlugin } from './scripts/vite-landing-inject.js'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

const RESERVED_PUBLIC_SEGMENTS = new Set([
  'app',
  'api',
  'demo',
  'registro',
  'reserva',
  'admin',
  'assets',
  'landing',
  'icons',
])

function isPublicBusinessPath(path: string) {
  const match = path.match(/^\/([^/]+)$/)
  if (!match?.[1] || match[1].includes('.')) return false
  const slug = decodeURIComponent(match[1]).toLowerCase()
  return (
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) &&
    !RESERVED_PUBLIC_SEGMENTS.has(slug)
  )
}

/** Serve the React app HTML for /<slug>, /registro and /demo/* during dev/preview. */
function spaFallback(): Plugin {
  const rewrite = (url: string | undefined) => {
    if (!url) return url
    const path = url.split('?')[0] || ''
    if (
      isPublicBusinessPath(path) ||
      path === '/registro' ||
      path === '/demo' ||
      path.startsWith('/demo/') ||
      path === '/app' ||
      (path.startsWith('/app/') && !path.includes('.'))
    ) {
      return '/app/index.html'
    }
    return url
  }
  return {
    name: 'gofio-app-spa-fallback',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewrite(req.url) || req.url
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewrite(req.url) || req.url
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: '/app/',
  plugins: [react(), landingInjectPlugin(rootDir), spaFallback()],
  build: {
    rollupOptions: {
      input: {
        landing: resolve(rootDir, 'index.html'),
        app: resolve(rootDir, 'app/index.html'),
        avisoLegal: resolve(rootDir, 'aviso-legal.html'),
        privacidad: resolve(rootDir, 'privacidad.html'),
        cookies: resolve(rootDir, 'cookies.html'),
        terminos: resolve(rootDir, 'terminos.html'),
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
})
