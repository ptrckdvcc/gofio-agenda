import { useEffect, useState } from 'react'
import { BookingCalendar } from './components/BookingCalendar'
import { BusinessHome } from './components/BusinessHome'
import { BusinessSettings } from './components/BusinessSettings'
import { Login } from './components/Login'
import { Onboarding } from './components/Onboarding'
import { PortraitGate } from './components/PortraitGate'
import {
  customerRegister,
  fetchBusinessBySlug,
  fetchMe,
  fetchMyBusiness,
  type PublicBusiness,
} from './lib/api'
import { assetUrl } from './lib/assets'
import type { PendingBooking } from './lib/booking'
import { LanguageSwitcher } from './lib/i18n'
import { DEFAULT_OPENING_HOURS } from './lib/openingHours'
import { ownerAppPath, parseAppRoute } from './lib/routes'
import { clearAuth, persistAuth, readPersistedSession } from './lib/session'
import {
  clearLegacyClientData,
  DEMO_BUSINESS,
  setCallingPrefix,
} from './lib/storage'
import type { Session } from './lib/types'

type View = 'login' | 'onboarding' | 'customer' | 'business' | 'settings'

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

export default function App() {
  const route = parseAppRoute()
  const routeSlug = route.kind === 'reserva' ? route.slug : ''
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<View>('login')
  const [session, setLocalSession] = useState<Session | null>(null)
  const [pendingPhone, setPendingPhone] = useState('')
  const [pendingBooking, setPendingBooking] = useState<PendingBooking | null>(
    null,
  )
  const [loginMode, setLoginMode] = useState<'customer' | 'business'>(
    route.kind === 'app' ? 'business' : 'customer',
  )
  const [business, setBusiness] = useState<PublicBusiness | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      clearLegacyClientData()

      if (route.kind === 'demo-negocio') {
        if (!cancelled) setReady(true)
        return
      }
      if (route.kind === 'demo-cliente') {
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
  }, [route.kind, routeSlug])

  function logout() {
    clearAuth()
    setLocalSession(null)
    setPendingPhone('')
    setPendingBooking(null)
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

  if (!ready) {
    return (
      <PortraitGate>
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

  if (route.kind === 'demo-negocio') {
    return (
      <PortraitGate>
        <DemoStub
          title="Demo negocio"
          body="Sandbox demo del panel (Fase 2). Usa /app/ para el login real."
        />
        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  if (route.kind === 'demo-cliente') {
    return (
      <PortraitGate>
        <DemoStub
          title="Demo cliente"
          body="Sandbox demo de reserva (Fase 2). Prueba /reserva/studio-teal."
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
        {view === 'login' || !session ? (
          <Login
            ownerPhone=""
            bookingContext={false}
            initialMode="business"
            allowModeSwitch={false}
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
          onCustomerNeedsName={(phone) => {
            setPendingPhone(phone)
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
            const result = await customerRegister(pendingPhone, name)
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
