import { useEffect, useState } from 'react'
import { BookingCalendar } from './components/BookingCalendar'
import { BusinessHome } from './components/BusinessHome'
import { BusinessSettings } from './components/BusinessSettings'
import { Login } from './components/Login'
import { Onboarding } from './components/Onboarding'
import { PortraitGate } from './components/PortraitGate'
import { LanguageSwitcher } from './lib/i18n'
import {
  ensureSeed,
  getSession,
  setSession,
  upsertCustomer,
} from './lib/storage'
import type { Session } from './lib/types'

type View = 'login' | 'onboarding' | 'customer' | 'business' | 'settings'

export default function App() {
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<View>('login')
  const [session, setLocalSession] = useState<Session | null>(null)

  useEffect(() => {
    ensureSeed()
    const existing = getSession()
    if (existing?.role === 'customer' && existing.name) {
      setLocalSession(existing)
      setView('customer')
    } else if (existing?.role === 'business') {
      setLocalSession(existing)
      setView('business')
    } else if (existing?.role === 'customer' && !existing.name) {
      setLocalSession(existing)
      setView('onboarding')
    }
    setReady(true)
  }, [])

  function persist(next: Session | null) {
    setSession(next)
    setLocalSession(next)
  }

  function logout() {
    persist(null)
    setView('login')
  }

  if (!ready) {
    return (
      <PortraitGate>
        <main className="screen splash">
          <img src="/lama-logo.jpg" alt="Lama" className="login__logo" />
        </main>
        <LanguageSwitcher />
      </PortraitGate>
    )
  }

  return (
    <PortraitGate>
      {view === 'login' ? (
        <Login
          onCustomerReady={(next, needsName) => {
            persist(next)
            setView(needsName ? 'onboarding' : 'customer')
          }}
          onBusinessReady={(next) => {
            persist(next)
            setView('business')
          }}
        />
      ) : null}

      {view === 'onboarding' && session ? (
        <Onboarding
          phone={session.phone}
          onBack={logout}
          onComplete={(name) => {
            upsertCustomer({ phone: session.phone, name })
            const next = { ...session, name }
            persist(next)
            setView('customer')
          }}
        />
      ) : null}

      {view === 'customer' && session ? (
        <BookingCalendar
          session={session}
          onLogout={logout}
          onSessionUpdate={(next) => persist(next)}
          onAccountDeleted={logout}
        />
      ) : null}

      {view === 'business' && session ? (
        <BusinessHome
          session={session}
          onLogout={logout}
          onOpenSettings={() => setView('settings')}
        />
      ) : null}

      {view === 'settings' && session?.role === 'business' ? (
        <BusinessSettings onBack={() => setView('business')} />
      ) : null}

      <LanguageSwitcher />
    </PortraitGate>
  )
}
