export type AppRoute =
  | { kind: 'app' }
  | { kind: 'registro' }
  | { kind: 'reserva'; slug: string }
  | { kind: 'demo' }
  | { kind: 'demo-negocio' }
  | { kind: 'demo-cliente' }
  | { kind: 'unknown' }

/** Production public booking host. Path is `/<slug>`. */
export const PUBLIC_AGENDA_ORIGIN = 'https://agenda.gofio.app'

/**
 * First path segments that are never a business booking slug.
 * `studio-teal` stays routable: it is a real business, even though signup cannot claim it.
 */
export const RESERVED_PUBLIC_SEGMENTS = new Set([
  'app',
  'api',
  'demo',
  'registro',
  'reserva',
  'admin',
  'assets',
  'landing',
  'icons',
  'favicon.ico',
  'favicon.svg',
  'robots.txt',
  'sitemap.xml',
  'site.webmanifest',
  'gofio-logo.png',
  'aviso-legal.html',
  'privacidad.html',
  'cookies.html',
  'terminos.html',
])

const BUSINESS_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function isPublicBusinessSlug(segment: string): boolean {
  const slug = segment.trim().toLowerCase()
  if (!slug || slug.length > 80) return false
  if (!BUSINESS_SLUG.test(slug)) return false
  if (RESERVED_PUBLIC_SEGMENTS.has(slug)) return false
  return true
}

/** Minimal path router (no heavy router lib). */
export function parseAppRoute(pathname = window.location.pathname): AppRoute {
  const raw = pathname.split('?')[0] || '/'
  const path = raw.replace(/\/+$/, '') || '/'

  if (path === '/app' || path.startsWith('/app/')) {
    return { kind: 'app' }
  }

  if (path === '/registro') {
    return { kind: 'registro' }
  }

  if (path === '/demo') return { kind: 'demo' }
  if (path === '/demo/negocio') return { kind: 'demo-negocio' }
  if (path === '/demo/cliente') return { kind: 'demo-cliente' }

  const single = path.match(/^\/([^/]+)$/)
  if (single?.[1]) {
    const slug = decodeURIComponent(single[1])
    if (isPublicBusinessSlug(slug)) {
      return { kind: 'reserva', slug: slug.toLowerCase() }
    }
  }

  return { kind: 'unknown' }
}

export function ownerAppPath() {
  return '/app/'
}

export function registroPath() {
  return '/registro'
}

/** Same-origin public booking path: `/<slug>`. */
export function businessAgendaPath(slug: string) {
  return `/${encodeURIComponent(slug.trim().toLowerCase())}`
}

/** Canonical public booking URL shown to owners and customers. */
export function businessAgendaUrl(slug: string) {
  return `${PUBLIC_AGENDA_ORIGIN}${businessAgendaPath(slug)}`
}
