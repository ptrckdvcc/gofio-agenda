import { useEffect, useState } from 'react'
import { BookingCalendar } from './components/BookingCalendar'
import { BusinessHome } from './components/BusinessHome'
import { BusinessSettings } from './components/BusinessSettings'
import { DemoBanner } from './components/DemoBanner'
import { DemoChooser } from './components/DemoChooser'
import { DemoSplitView } from './components/DemoSplitView'
import { Login } from './components/Login'
import { Onboarding } from './components/Onboarding'
import { AppShell } from './components/AppShell'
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
  readTicketFromHash,
  readTicketFromStorage,
  wantsDemoSplit,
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

export default function App() {
  const route = parseAppRoute()
  const routeSlug = route.kind === 'reserva' ? route.slug : ''
  const { t } = useLocale()
  const showDemoSplit = route.kind === 'demo' && wantsDemoSplit()
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<View>('login')
  const [session, setLocalSession] = useState<Session | null>(null)
  const [pendingPhone, setPendingPhone] = useState('')
  const [pendingOtpCode, setPendingOtpCode] = useState('')
  const [pendingBooking, setPendingBooking] = useState<PendingBooking | null>(
    null,
  )
  const [loginMode, setLoginMode] = useState<'customer' | 'business'>('customer')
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

  // Deep link: /app/?owner=1 → Acceso negocio (phone + password).
  useEffect(() => {
    if (!ready || route.kind !== 'app') return
    const url = new URL(window.location.href)
    if (!url.searchParams.has('owner')) return
    url.searchParams.delete('owner')
    window.history.replaceState({}, '', url.pathname + url.search + url.hash)
    setPendingBooking(null)
    setLoginMode('business')
    setView('login')
  }, [ready, route.kind])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      clearLegacyClientData()

      if (route.kind === 'demo') {
        if (!cancelled) setReady(true)
        return
      }

      if (route.kind === 'demo-negocio' || route.kind === 'demo-cliente') {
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

      // /app/ anonymous home: Studio Teal calendar (same booking-first UX as /reserva).
      if (route.kind === 'app') {
        try {
          const pub = await fetchBusinessBySlug('studio-teal')
          if (!cancelled) {
            setBusiness(withStudioDefaults(pub))
            setCallingPrefix(pub.callingPrefix || '34')
            setLoadError('')
          }
        } catch {
          if (!cancelled) {
            setBusiness(null)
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
            } else if (existing.role === 'customer' && existing.name) {
              setLocalSession(existing)
              setView('customer')
            } else {
              clearAuth()
              setView('customer')
              setLoginMode('customer')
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
            setView('customer')
            setLoginMode('customer')
          }
        }
      } else if (!cancelled) {
        clearAuth()
        setView('customer')
        setLoginMode('customer')
      }
      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [route.kind, routeSlug, t])

  function logout() {
    clearAuth()
    setLocalSession(null)
    setPendingPhone('')
    setPendingBooking(null)
    if (route.kind === 'demo-negocio' || route.kind === 'demo-cliente') {
      window.location.assign('/')
      return
    }
    setLoginMode('customer')
    setView('customer')
  }

  function openLogin(mode: 'customer' | 'business' = 'customer') {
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
      <AppShell wide={showDemoSplit}>
        <main className="screen splash">
          <img
            src={assetUrl('gofio-logo.png')}
            alt="agenda"
            className="login__logo"
          />
        </main>
        <LanguageSwitcher />
      </AppShell>
    )
  }

  if (route.kind === 'demo' && showDemoSplit) {
    return (
      <AppShell wide>
        <DemoSplitView />
        <LanguageSwitcher />
      </AppShell>
    )
  }

  if (route.kind === 'demo') {
    return (
      <AppShell>
        <DemoChooser />
        <LanguageSwitcher />
      </AppShell>
    )
  }

  if (route.kind === 'demo-negocio' || route.kind === 'demo-cliente') {
    if (demoError || !session || !business) {
      return (
        <AppShell>
          <DemoStub
            title={t('demoTitle')}
            body={demoError || t('demoStartFailed')}
          />
          <LanguageSwitcher />
        </AppShell>
      )
    }

    const demoBusiness = business ?? getDemoMemoryBusiness()
    if (!demoBusiness) {
      return (
        <AppShell>
          <DemoStub title={t('demoTitle')} body={t('demoStartFailed')} />
          <LanguageSwitcher />
        </AppShell>
      )
    }

    if (route.kind === 'demo-negocio') {
      return (
        <AppShell>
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
        </AppShell>
      )
    }

    return (
      <AppShell>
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
      </AppShell>
    )
  }

  if (route.kind === 'registro') {
    return (
      <AppShell>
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
      </AppShell>
    )
  }

  if (route.kind === 'unknown') {
    return (
      <AppShell>
        <DemoStub title="404" body={loadError || 'Ruta no encontrada'} />
        <LanguageSwitcher />
      </AppShell>
    )
  }

  if (route.kind === 'reserva' && (loadError || !business)) {
    return (
      <AppShell>
        <DemoStub
          title="No encontrado"
          body={loadError || 'Negocio no encontrado'}
        />
        <LanguageSwitcher />
      </AppShell>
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

  // /app/ — anonymous Studio Teal calendar; owner login from the bottom link.
  if (route.kind === 'app') {
    if (view === 'business' && session?.role === 'business') {
      return (
        <AppShell>
          <BusinessHome
            session={session}
            business={business ?? studio}
            onLogout={logout}
            onOpenSettings={() => setView('settings')}
          />
          <LanguageSwitcher />
        </AppShell>
      )
    }

    if (view === 'settings' && session?.role === 'business') {
      return (
        <AppShell>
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
          <LanguageSwitcher />
        </AppShell>
      )
    }

    return (
      <AppShell>
        {view === 'signup' && !session ? (
          <Signup
            onBack={() => {
              const url = new URL(window.location.href)
              url.searchParams.delete('signup')
              window.history.replaceState({}, '', url.pathname + url.search)
              setView('customer')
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
            onSignup={() => {
              window.location.assign(registroPath())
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
              setView('business')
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
      </AppShell>
    )
  }

  // /reserva/:slug — customer booking
  return (
    <AppShell>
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
    </AppShell>
  )
}
