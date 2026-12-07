import { useEffect, useState } from 'react'
import { BookingCalendar } from './components/BookingCalendar'
import { BusinessHome } from './components/BusinessHome'
import { BusinessSettings } from './components/BusinessSettings'
import { Login } from './components/Login'
import { Onboarding } from './components/Onboarding'
import { PortraitGate } from './components/PortraitGate'
import {
  customerRegister,
  fetchMe,
  fetchPublicBusiness,
  type PublicBusiness,
} from './lib/api'
import type { PendingBooking } from './lib/booking'
import { LanguageSwitcher } from './lib/i18n'
import { DEFAULT_OPENING_HOURS } from './lib/openingHours'
import { clearAuth, persistAuth, readPersistedSession } from './lib/session'
import {
  clearLegacyClientData,
  DEMO_BUSINESS,
  setCallingPrefix,
} from './lib/storage'
import type { Session } from './lib/types'

type View = 'login' | 'onboarding' | 'customer' | 'business' | 'settings'

export default function App() {
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<View>('customer')
  const [session, setLocalSession] = useState<Session | null>(null)
  const [pendingPhone, setPendingPhone] = useState('')
  const [pendingBooking, setPendingBooking] = useState<PendingBooking | null>(
    null,
  )
  const [loginMode, setLoginMode] = useState<'customer' | 'business'>(
    'customer',
  )
  const [business, setBusiness] = useState<PublicBusiness | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      clearLegacyClientData()
      try {
        const pub = await fetchPublicBusiness()
        if (!cancelled) {
          setBusiness({
            ...pub,
            address: pub.address || DEMO_BUSINESS.address,
            openingHours: pub.openingHours || DEFAULT_OPENING_HOURS,
            specialists: pub.specialists || [],
            maxUpcomingAppointments: pub.maxUpcomingAppointments || 1,
            defaultPriceCents: pub.defaultPriceCents ?? null,
            closedDates: pub.closedDates || [],
            closedWeekdays: pub.closedWeekdays || [],
            openDates: pub.openDates || [],
          })
          setCallingPrefix(pub.callingPrefix || '34')
        }
      } catch {
        if (!cancelled) {
          setBusiness({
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
          })
        }
      }

      const existing = readPersistedSession()
      if (existing) {
        try {
          await fetchMe()
          if (cancelled) return
          if (existing.role === 'customer' && existing.name) {
            setLocalSession(existing)
            setView('customer')
          } else if (existing.role === 'business') {
            setLocalSession(existing)
            setView('business')
          } else {
            clearAuth()
          }
        } catch {
          if (!cancelled) clearAuth()
        }
      } else if (!cancelled) {
        clearAuth()
      }
      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  function logout() {
    clearAuth()
    setLocalSession(null)
    setPendingPhone('')
    setPendingBooking(null)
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
      <PortraitGate>
        <main className="screen splash">
          <img src="/gofio-logo.png" alt="agenda" className="login__logo" />
        </main>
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
            setView('business')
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

      {view === 'business' && session ? (
        <BusinessHome
          session={session}
          business={studio}
          onLogout={logout}
          onOpenSettings={() => setView('settings')}
        />
      ) : null}

      {view === 'settings' && session?.role === 'business' ? (
        <BusinessSettings
          business={studio}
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
