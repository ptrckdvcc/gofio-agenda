import { useEffect, useState } from 'react'
import { BookingCalendar } from './components/BookingCalendar'
import { BusinessHome } from './components/BusinessHome'
import { BusinessSettings } from './components/BusinessSettings'
import { DemoBanner } from './components/DemoBanner'
import { DemoSplitView } from './components/DemoSplitView'
import { Login } from './components/Login'
import { Onboarding } from './components/Onboarding'
import { PortraitGate } from './components/PortraitGate'
import { Signup } from './components/Signup'
import {
  claimDemoSession,
  customerRegister,
  fetchBusinessBySlug,
  fetchMe,
  fetchMyBusiness,
  startDemoSandbox,
  type PublicBusiness,
} from './lib/api'
import { assetUrl } from './lib/assets'
import type { PendingBooking } from './lib/booking'
import {
  clearTicketStorage,
  getDemoMemoryBusiness,
  getDemoTicket,
  isEmbeddedFrame,
  readTicketFromHash,
  readTicketFromStorage,
  writeTicketHash,
} from './lib/demoAuth'
import { LanguageSwitcher, useLocale } from './lib/i18n'
import { DEFAULT_OPENING_HOURS } from './lib/openingHours'
import { ownerAppPath, parseAppRoute, registroPath } from './lib/routes'
import {
  clearAuth,
  persistAuth,
  persistDemoAuth,
  readPersistedSession,
} from './lib/session'
import {
  clearLegacyClientData,
  DEMO_BUSINESS,
  setCallingPrefix,
} from './lib/storage'
import type { Session } from './lib/types'

type View = 'login' | 'signup' | 'onboarding' | 'customer' | 'business' | 'settings'

function withStudioDefaults(pub: PublicBusiness): PublicBusiness {
  return {
    ...pub,
    address: pub.address || DEMO_BUSINESS.address,
    openingHours: pub.openingHours || DEFAULT_OPENING_HOURS,
    specialists: pub.specialists || [],
    maxUpcomingAppointments: pub.maxUpcomingAppointments || 1,
    defaultPriceCents: pub.defaultPriceCents ?? null,
    closedDates: pub.closedDates || [],
    closedWeekdays: pub.closedWeekdays || [],
    openDates: pub.openDates || [],
  }
}

function DemoStub({ title, body }: { title: string; body: string }) {
  return (
    <main className="screen splash" style={{ textAlign: 'center', gap: '1rem' }}>
      <img src={assetUrl('gofio-logo.png')} alt="agenda" className="login__logo" />
      <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', margin: 0 }}>{title}</h1>
      <p style={{ maxWidth: '22rem', opacity: 0.75 }}>{body}</p>
      <a href={ownerAppPath()} className="btn btn--primary">
        Ir al panel
      </a>
    </main>
  )
}

function usePreferDesktopSplit(routeKind: string) {
  const [prefer, setPrefer] = useState(() => {
    if (typeof window === 'undefined') return false
    if (isEmbeddedFrame()) return false
    return window.matchMedia('(min-width: 860px)').matches
  })
  useEffect(() => {
    if (isEmbeddedFrame()) {
      setPrefer(false)
      return
    }
    const mq = window.matchMedia('(min-width: 860px)')
    const update = () => setPrefer(mq.matches)
    update()
    mq.addEventListener?.('change', update)
    return () => mq.removeEventListener?.('change', update)
  }, [routeKind])
  return prefer
}

export default function App() {
  const route = parseAppRoute()
  const routeSlug = route.kind === 'reserva' ? route.slug : ''
  const { t } = useLocale()
  const preferDesktopSplit = usePreferDesktopSplit(route.kind)
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<View>('login')
  const [session, setLocalSession] = useState<Session | null>(null)
  const [pendingPhone, setPendingPhone] = useState('')
  const [pendingOtpCode, setPendingOtpCode] = useState('')
  const [pendingBooking, setPendingBooking] = useState<PendingBooking | null>(
    null,
  )
  const [loginMode, setLoginMode] = useState<'customer' | 'business'>(
    route.kind === 'app' ? 'business' : 'customer',
  )
  const [business, setBusiness] = useState<PublicBusiness | null>(null)
  const [loadError, setLoadError] = useState('')
  const [demoError, setDemoError] = useState('')
  const wantsSignup =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('signup')

  useEffect(() => {
    // Legacy /app/?signup=1 → /registro
    if (route.kind === 'app' && wantsSignup) {
      window.location.replace(registroPath())
    }
  }, [route.kind, wantsSignup])

  useEffect(() => {
    if (route.kind === 'registro') {
      setView('signup')
    }
  }, [route.kind])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      clearLegacyClientData()

      if (route.kind === 'demo') {
        if (!cancelled) setReady(true)
        return
      }

      if (route.kind === 'demo-negocio' || route.kind === 'demo-cliente') {
        // Desktop (not iframe): host side-by-side phones instead of single pane.
        if (preferDesktopSplit) {
          if (!cancelled) setReady(true)
          return
        }
        try {
          const role =
            route.kind === 'demo-negocio' ? 'business' : 'customer'
          let ticket =
            readTicketFromHash() ||
            getDemoTicket() ||
            readTicketFromStorage()
          let claimed = null as Awaited<
            ReturnType<typeof claimDemoSession>
          > | null
          if (ticket) {
            try {
              claimed = await claimDemoSession(ticket, role)
            } catch {
              // Expired / cleaned sandbox — mint a fresh ticket.
              clearTicketStorage()
              ticket = null
            }
          }
          if (!claimed) {
            const started = await startDemoSandbox()
            ticket = started.ticket
            writeTicketHash(ticket)
            claimed = await claimDemoSession(ticket, role)
          } else {
            writeTicketHash(claimed.ticket)
          }
          if (cancelled) return
          persistDemoAuth({
            token: claimed.token,
            session: claimed.session,
            business: claimed.business,
            ticket: claimed.ticket,
            slug: claimed.slug,
          })
          const pub = withStudioDefaults(claimed.business)
          setCallingPrefix(pub.callingPrefix || '34')
          setBusiness(pub)
          setLocalSession({ ...claimed.session, demo: true })
          setView(role === 'business' ? 'business' : 'customer')
          setDemoError('')
        } catch {
          if (!cancelled) {
            setDemoError(t('demoStartFailed'))
            setLocalSession(null)
            setBusiness(null)
          }
        }
        if (!cancelled) setReady(true)
        return
      }

      if (route.kind === 'registro') {
        if (!cancelled) setReady(true)
        return
      }

      if (route.kind === 'unknown') {
        if (!cancelled) {
          setLoadError('Ruta no encontrada')
          setReady(true)
        }
        return
      }

      if (route.kind === 'reserva' && routeSlug) {
        try {
          const pub = await fetchBusinessBySlug(routeSlug)
          if (!cancelled) {
            setBusiness(withStudioDefaults(pub))
            setCallingPrefix(pub.callingPrefix || '34')
            setLoadError('')
          }
        } catch {
          if (!cancelled) {
            setBusiness(null)
            setLoadError('Negocio no encontrado')
          }
        }
      }

      const existing = readPersistedSession()
      if (existing) {
        try {
          await fetchMe()
          if (cancelled) return
          if (route.kind === 'app') {
            if (existing.role === 'business') {
              setLocalSession(existing)
              setView('business')
              try {
                const mine = await fetchMyBusiness()
                if (!cancelled) setBusiness(withStudioDefaults(mine.business))
              } catch {
                /* agenda still works; settings refetch on open */
              }
            } else {
              clearAuth()
              setView('login')
              setLoginMode('business')
            }
          } else if (route.kind === 'reserva') {
            if (existing.role === 'customer' && existing.name) {
              setLocalSession(existing)
              setView('customer')
            } else if (existing.role === 'business') {
              // Owner session on booking URL — stay logged out of customer UI.
              setLocalSession(null)
              setView('customer')
            } else {
              clearAuth()
              setView('customer')
            }
          }
        } catch {
          if (!cancelled) {
            clearAuth()
            setView(route.kind === 'app' ? 'login' : 'customer')
            setLoginMode(route.kind === 'app' ? 'business' : 'customer')
          }
        }
      } else if (!cancelled) {
        clearAuth()
        setView(route.kind === 'app' ? 'login' : 'customer')
        setLoginMode(route.kind === 'app' ? 'business' : 'customer')
      }
      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [route.kind, routeSlug, preferDesktopSplit, t])

  function logout() {
    clearAuth()
    setLocalSession(null)
    setPendingPhone('')
    setPendingBooking(null)
    if (route.kind === 'demo-negocio' || route.kind === 'demo-cliente') {
      window.location.assign('/')
      return
    }
    if (route.kind === 'app') {
      setLoginMode('business')
      setView('login')
    } else {
      setLoginMode('customer')
      setView('customer')
    }
  }

  function openLogin(mode: 'customer' | 'business' = 'customer') {
    if (mode === 'business' && route.kind === 'reserva') {
      window.location.assign(ownerAppPath())
      return
    }
    setLoginMode(mode)
    setView('login')
  }

  function finishCustomerAuth(token: string, next: Session) {
    persistAuth(token, next)
    setLocalSession(next)
    setPendingPhone('')
    setView('customer')
  }

  const isDemoRoute =
    route.kind === 'demo' ||
    route.kind === 'demo-negocio' ||
    route.kind === 'demo-cliente'

  if (!ready) {
    return (
      <PortraitGate allowDesktop={isDemoRoute && preferDesktopSplit}>
        <main className="screen splash">
          <img
            src={assetUrl('gofio-logo.png')}
            alt="agenda"
            className="login__logo"
          />
        </main>
        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  if (
    route.kind === 'demo' ||
    ((route.kind === 'demo-negocio' || route.kind === 'demo-cliente') &&
      preferDesktopSplit)
  ) {
    return (
      <PortraitGate allowDesktop>
        <DemoSplitView />
        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  if (route.kind === 'demo-negocio' || route.kind === 'demo-cliente') {
    if (demoError || !session || !business) {
      return (
        <PortraitGate>
          <DemoStub
            title={t('demoTitle')}
            body={demoError || t('demoStartFailed')}
          />
          <LanguageSwitcher />
        </PortraitGate>
      )
    }

    const demoBusiness = business ?? getDemoMemoryBusiness()
    if (!demoBusiness) {
      return (
        <PortraitGate>
          <DemoStub title={t('demoTitle')} body={t('demoStartFailed')} />
          <LanguageSwitcher />
        </PortraitGate>
      )
    }

    if (route.kind === 'demo-negocio') {
      return (
        <PortraitGate>
          <DemoBanner side="business" />
          {view === 'settings' && session.role === 'business' ? (
            <BusinessSettings
              business={demoBusiness}
              demo
              onBack={() => setView('business')}
              onBusinessUpdated={(token, next, biz) => {
                persistAuth(token, { ...next, demo: true })
                setLocalSession({ ...next, demo: true })
                setBusiness(biz)
              }}
            />
          ) : (
            <BusinessHome
              session={session}
              business={demoBusiness}
              onLogout={logout}
              onOpenSettings={() => setView('settings')}
            />
          )}
          <LanguageSwitcher />
        </PortraitGate>
      )
    }

    return (
      <PortraitGate>
        <DemoBanner side="customer" />
        <BookingCalendar
          session={session.role === 'customer' ? session : null}
          business={demoBusiness}
          pendingBooking={pendingBooking}
          demo
          onClearPendingBooking={() => setPendingBooking(null)}
          onNeedAuth={(pending) => {
            setPendingBooking(pending)
            openLogin('customer')
          }}
          onOpenCustomerLogin={() => {
            setPendingBooking(null)
            openLogin('customer')
          }}
          onOpenOwnerLogin={() => {
            setPendingBooking(null)
            window.location.assign('/demo/negocio' + window.location.hash)
          }}
          onLogout={logout}
          onSessionUpdate={(token, next) => {
            persistAuth(token, { ...next, demo: true })
            setLocalSession({ ...next, demo: true })
          }}
          onAccountDeleted={logout}
        />
        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  if (route.kind === 'registro') {
    return (
      <PortraitGate>
        <Signup
          onBack={() => {
            window.location.assign('/')
          }}
          onComplete={(token, next) => {
            persistAuth(token, next)
            window.location.assign(ownerAppPath())
          }}
        />
        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  if (route.kind === 'unknown') {
    return (
      <PortraitGate>
        <DemoStub title="404" body={loadError || 'Ruta no encontrada'} />
        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  if (route.kind === 'reserva' && (loadError || !business)) {
    return (
      <PortraitGate>
        <DemoStub
          title="No encontrado"
          body={loadError || 'Negocio no encontrado'}
        />
        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  const studio = business ?? {
    ...DEMO_BUSINESS,
    callingPrefix: '34',
    phone: '34624995407',
    openingHours: DEFAULT_OPENING_HOURS,
    specialists: [],
    maxUpcomingAppointments: 1,
    defaultPriceCents: null,
    closedDates: [],
    closedWeekdays: [],
    openDates: [],
  }

  // /app/ — owner login + agenda only
  if (route.kind === 'app') {
    return (
      <PortraitGate>
        {view === 'signup' && !session ? (
          <Signup
            onBack={() => {
              const url = new URL(window.location.href)
              url.searchParams.delete('signup')
              window.history.replaceState({}, '', url.pathname + url.search)
              setView('login')
            }}
            onComplete={(token, next, biz) => {
              persistAuth(token, next)
              setLocalSession(next)
              setBusiness(biz)
              const url = new URL(window.location.href)
              url.searchParams.delete('signup')
              window.history.replaceState({}, '', url.pathname + url.search)
              setView('business')
            }}
          />
        ) : null}

        {(view === 'login' || (!session && view !== 'signup')) ? (
          <Login
            ownerPhone=""
            bookingContext={false}
            initialMode="business"
            allowModeSwitch={false}
            onSignup={() => {
              window.location.assign(registroPath())
            }}
            onCustomerNeedsName={() => undefined}
            onCustomerReady={() => undefined}
            onBusinessReady={(token, next, biz) => {
              persistAuth(token, next)
              setLocalSession(next)
              setBusiness(biz)
              setPendingBooking(null)
              setView('business')
            }}
          />
        ) : null}

        {view === 'business' && session ? (
          <BusinessHome
            session={session}
            business={business ?? studio}
            onLogout={logout}
            onOpenSettings={() => setView('settings')}
          />
        ) : null}

        {view === 'settings' && session?.role === 'business' ? (
          <BusinessSettings
            business={business ?? studio}
            demo={session.demo === true || business?.isDemo === true}
            onBack={() => setView('business')}
            onBusinessUpdated={(token, next, biz) => {
              persistAuth(token, next)
              setLocalSession(next)
              setBusiness(biz)
            }}
          />
        ) : null}

        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  // /reserva/:slug — customer booking
  return (
    <PortraitGate>
      {view === 'login' ? (
        <Login
          ownerPhone={studio.phone}
          bookingContext={Boolean(pendingBooking)}
          initialMode={loginMode}
          onBackToCalendar={() => {
            setPendingBooking(null)
            setLoginMode('customer')
            setView('customer')
          }}
          onCustomerNeedsName={(phone, code) => {
            setPendingPhone(phone)
            setPendingOtpCode(code)
            setView('onboarding')
          }}
          onCustomerReady={(token, next) => {
            finishCustomerAuth(token, next)
          }}
          onBusinessReady={(token, next, biz) => {
            persistAuth(token, next)
            setLocalSession(next)
            setBusiness(biz)
            setPendingBooking(null)
            window.location.assign(ownerAppPath())
          }}
        />
      ) : null}

      {view === 'onboarding' ? (
        <Onboarding
          phone={pendingPhone}
          onBack={() => openLogin('customer')}
          onComplete={async (name) => {
            const result = await customerRegister(
              pendingPhone,
              name,
              pendingOtpCode,
            )
            finishCustomerAuth(result.token, result.session)
          }}
        />
      ) : null}

      {view === 'customer' ? (
        <BookingCalendar
          session={session?.role === 'customer' ? session : null}
          business={studio}
          pendingBooking={pendingBooking}
          onClearPendingBooking={() => setPendingBooking(null)}
          onNeedAuth={(pending) => {
            setPendingBooking(pending)
            openLogin('customer')
          }}
          onOpenCustomerLogin={() => {
            setPendingBooking(null)
            openLogin('customer')
          }}
          onOpenOwnerLogin={() => {
            setPendingBooking(null)
            openLogin('business')
          }}
          onLogout={logout}
          onSessionUpdate={(token, next) => {
            persistAuth(token, next)
            setLocalSession(next)
          }}
          onAccountDeleted={logout}
        />
      ) : null}

      <LanguageSwitcher />
    </PortraitGate>
  )
}
