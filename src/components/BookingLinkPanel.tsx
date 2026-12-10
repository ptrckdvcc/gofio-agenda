import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import type { PublicBusiness } from '../lib/api'
import { useLocale } from '../lib/i18n'
import { reservaPath } from '../lib/routes'
import { Toast } from './Toast'

type Props = {
  business: PublicBusiness
}

export function BookingLinkPanel({ business }: Props) {
  const { t } = useLocale()
  const [copied, setCopied] = useState(false)
  const [toast, setToast] = useState('')
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const slug = business.slug || ''
  const path = slug ? reservaPath(slug) : ''
  const absoluteUrl =
    typeof window !== 'undefined' && path
      ? `${window.location.origin}${path}`
      : path

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !absoluteUrl) return
    void QRCode.toCanvas(canvas, absoluteUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#1a1a1a', light: '#ffffff' },
    }).catch(() => {
      setToast(t('apiUnavailable'))
    })
  }, [absoluteUrl, t])

  async function copyLink() {
    if (!absoluteUrl) return
    try {
      await navigator.clipboard.writeText(absoluteUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setToast(t('bookingLinkCopyFailed'))
    }
  }

  if (!slug) return null

  return (
    <section className="panel">
      <h3>{t('bookingLinkTitle')}</h3>
      <p className="muted">{t('bookingLinkHelp')}</p>
      <p className="booking-link__url">
        <code>{absoluteUrl}</code>
      </p>
      <div className="booking-link__actions">
        <button type="button" className="btn btn--primary" onClick={() => void copyLink()}>
          {copied ? t('bookingLinkCopied') : t('bookingLinkCopy')}
        </button>
      </div>
      <div className="booking-link__qr">
        <canvas ref={canvasRef} aria-label={t('bookingLinkQr')} />
      </div>
      {toast ? <Toast message={toast} /> : null}
    </section>
  )
}
