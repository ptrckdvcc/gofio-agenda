/**
 * Lightweight outbound mail. Uses Resend when RESEND_API_KEY is set;
 * otherwise logs (dev / Hobby without mailbox).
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
        console.log('[mail:fallback]', message)
        return 'logged'
      }
      return 'sent'
    } catch (err) {
      console.error('[mail] resend error', err)
      console.log('[mail:fallback]', message)
      return 'logged'
    }
  }

  console.log('[mail]', {
    to: message.to,
    subject: message.subject,
    text: message.text,
  })
  return 'logged'
}
