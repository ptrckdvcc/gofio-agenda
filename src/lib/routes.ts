export type AppRoute =
  | { kind: 'app' }
  | { kind: 'registro' }
  | { kind: 'reserva'; slug: string }
  | { kind: 'demo' }
  | { kind: 'demo-negocio' }
  | { kind: 'demo-cliente' }
  | { kind: 'unknown' }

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

  const reserva = path.match(/^\/reserva\/([^/]+)$/)
  if (reserva?.[1]) {
    return { kind: 'reserva', slug: decodeURIComponent(reserva[1]) }
  }

  if (path === '/demo') return { kind: 'demo' }
  if (path === '/demo/negocio') return { kind: 'demo-negocio' }
  if (path === '/demo/cliente') return { kind: 'demo-cliente' }

  return { kind: 'unknown' }
}

export function ownerAppPath() {
  return '/app/'
}

export function registroPath() {
  return '/registro'
}

export function reservaPath(slug: string) {
  return `/reserva/${encodeURIComponent(slug)}`
}

/** Public booking URL for a business, including origin. */
export function businessAgendaUrl(
  slug: string,
  origin = typeof window !== 'undefined' ? window.location.origin : '',
) {
  return `${origin.replace(/\/$/, '')}${reservaPath(slug)}`
}
