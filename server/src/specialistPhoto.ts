/**
 * Specialist profile photos → Vercel Blob when BLOB_READ_WRITE_TOKEN is set,
 * otherwise a compact data URL (local/CI). Stored path on Specialist.photoUrl.
 */
import { del, put } from '@vercel/blob'

export const SPECIALIST_PHOTO_MAX_BYTES = 200_000
export const SPECIALIST_PHOTO_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

const DATA_URL_RE =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i

export type ParsedPhoto = {
  mime: string
  buffer: Buffer
  ext: 'jpg' | 'png' | 'webp'
}

export function parsePhotoDataUrl(raw: string): ParsedPhoto | null {
  const match = DATA_URL_RE.exec(String(raw || '').trim())
  if (!match) return null
  const mime = match[1].toLowerCase()
  if (!SPECIALIST_PHOTO_MIME.has(mime)) return null
  let buffer: Buffer
  try {
    buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64')
  } catch {
    return null
  }
  if (!buffer.length || buffer.length > SPECIALIST_PHOTO_MAX_BYTES) return null
  if (!looksLikeImage(buffer, mime)) return null
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
  return { mime, buffer, ext }
}

function looksLikeImage(buffer: Buffer, mime: string): boolean {
  if (mime === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8
  }
  if (mime === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    )
  }
  if (mime === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    )
  }
  return false
}

export function blobTokenConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
}

export function isBlobPhotoUrl(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const host = new URL(url).hostname
    return host.endsWith('.blob.vercel-storage.com')
  } catch {
    return false
  }
}

export async function storeSpecialistPhoto(opts: {
  businessId: string
  specialistId: string
  photo: ParsedPhoto
  previousUrl?: string | null
}): Promise<string> {
  const { businessId, specialistId, photo, previousUrl } = opts
  let nextUrl: string

  if (blobTokenConfigured()) {
    const pathname = `specialists/${businessId}/${specialistId}.${photo.ext}`
    const uploaded = await put(pathname, photo.buffer, {
      access: 'public',
      contentType: photo.mime,
      addRandomSuffix: false,
      allowOverwrite: true,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    })
    nextUrl = uploaded.url
  } else {
    nextUrl = `data:${photo.mime};base64,${photo.buffer.toString('base64')}`
  }

  if (
    previousUrl &&
    previousUrl !== nextUrl &&
    isBlobPhotoUrl(previousUrl) &&
    blobTokenConfigured()
  ) {
    try {
      await del(previousUrl, { token: process.env.BLOB_READ_WRITE_TOKEN })
    } catch (err) {
      console.warn('specialist photo: failed to delete previous blob', err)
    }
  }

  return nextUrl
}

export async function deleteStoredSpecialistPhoto(
  url: string | null | undefined,
): Promise<void> {
  if (!url || !isBlobPhotoUrl(url) || !blobTokenConfigured()) return
  try {
    await del(url, { token: process.env.BLOB_READ_WRITE_TOKEN })
  } catch (err) {
    console.warn('specialist photo: failed to delete blob', err)
  }
}
