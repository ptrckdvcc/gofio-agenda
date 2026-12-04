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
import { LanguageSwitcher } from './lib/i18n'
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
  const [view, setView] = useState<View>('login')
  const [session, setLocalSession] = useState<Session | null>(null)
  const [pendingPhone, setPendingPhone] = useState('')
  const [business, setBusiness] = useState<PublicBusiness | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      clearLegacyClientData()
      try {
        const pub = await fetchPublicBusiness()
        if (!cancelled) {
          setBusiness(pub)
          setCallingPrefix(pub.callingPrefix || '34')
        }
      } catch {
        if (!cancelled) {
          setBusiness({
            ...DEMO_BUSINESS,
            callingPrefix: '34',
            phone: '34624995407',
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
    setView('login')
  }

  if (!ready) {
    return (
      <PortraitGate>
        <main className="screen splash">
          <img src="/agenda-logo.jpg" alt="agenda" className="login__logo" />
        </main>
        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  const studio = business ?? {
    ...DEMO_BUSINESS,
    callingPrefix: '34',
    phone: '34624995407',
  }

  return (
    <PortraitGate>
      {view === 'login' ? (
        <Login
          ownerPhone={studio.phone}
          onCustomerNeedsName={(phone) => {
            setPendingPhone(phone)
            setView('onboarding')
          }}
          onCustomerReady={(token, next) => {
            persistAuth(token, next)
            setLocalSession(next)
            setView('customer')
          }}
          onBusinessReady={(token, next, biz) => {
            persistAuth(token, next)
            setLocalSession(next)
            setBusiness(biz)
            setView('business')
          }}
        />
      ) : null}

      {view === 'onboarding' ? (
        <Onboarding
          phone={pendingPhone}
          onBack={logout}
          onComplete={async (name) => {
            const result = await customerRegister(pendingPhone, name)
            persistAuth(result.token, result.session)
            setLocalSession(result.session)
            setPendingPhone('')
            setView('customer')
          }}
        />
      ) : null}

      {view === 'customer' && session ? (
        <BookingCalendar
          session={session}
          business={studio}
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
