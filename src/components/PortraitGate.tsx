import type { ReactNode } from 'react'

export function PortraitGate({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="portrait-gate" aria-hidden="true">
        <img src="/lama-logo.jpg" alt="" className="portrait-gate__logo" />
        <p className="portrait-gate__title">Rotate your phone</p>
        <p className="portrait-gate__copy">
          Lama is designed for portrait. Turn your device upright to continue.
        </p>
      </div>
      <div className="app-shell">{children}</div>
    </>
  )
}
