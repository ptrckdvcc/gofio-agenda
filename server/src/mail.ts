/**
 * Lightweight outbound mail. Uses Resend when RESEND_API_KEY is set;
 * otherwise logs a masked recipient + subject only (never OTP/NIF/phone/email body).
 */

export type MailMessage = {
  to: string
  subject: string
  text: string
}

export function signupNotifyAddress(): string {
  return (
    process.env.SIGNUP_NOTIFY_EMAIL ||
    process.env.PATRICK_EMAIL ||
    'hola@gofio.app'
  )
}

/** Mask email for logs: a***@example.com */
export function maskEmail(email: string): string {
  const trimmed = email.trim()
  const at = trimmed.indexOf('@')
  if (at <= 0) return '***'
  const local = trimmed.slice(0, at)
  const domain = trimmed.slice(at + 1)
  const keep = local.slice(0, Math.min(1, local.length))
  return `${keep}***@${domain || '***'}`
}

function logMailFallback(message: MailMessage, tag: string) {
  console.log(tag, {
    to: maskEmail(message.to),
    subject: message.subject,
  })
}

export async function sendMail(message: MailMessage): Promise<'sent' | 'logged'> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from =
    process.env.MAIL_FROM?.trim() || 'agenda <onboarding@resend.dev>'

  if (apiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
        }),
      })
      if (!res.ok) {
        const body = await res.text().catch(() => '')
        console.error('[mail] resend failed', res.status, body.slice(0, 200))
        logMailFallback(message, '[mail:fallback]')
        return 'logged'
      }
      return 'sent'
    } catch (err) {
      console.error('[mail] resend error', err)
      logMailFallback(message, '[mail:fallback]')
      return 'logged'
    }
  }

  logMailFallback(message, '[mail]')
  return 'logged'
}
