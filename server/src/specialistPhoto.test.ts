/**
 * Unit checks for specialist photo parsing (no live Blob/API required).
 */
import assert from 'node:assert/strict'
import {
  parsePhotoDataUrl,
  SPECIALIST_PHOTO_MAX_BYTES,
} from './specialistPhoto.js'

function jpegStub(bytes = 64): Buffer {
  const buf = Buffer.alloc(bytes, 0)
  buf[0] = 0xff
  buf[1] = 0xd8
  buf[bytes - 2] = 0xff
  buf[bytes - 1] = 0xd9
  return buf
}

function dataUrl(mime: string, buffer: Buffer): string {
  return `data:${mime};base64,${buffer.toString('base64')}`
}

{
  const parsed = parsePhotoDataUrl(dataUrl('image/jpeg', jpegStub()))
  assert.ok(parsed)
  assert.equal(parsed.mime, 'image/jpeg')
  assert.equal(parsed.ext, 'jpg')
  assert.equal(parsed.buffer[0], 0xff)
  console.log('specialistPhoto: jpeg ok')
}

{
  const png = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
  ])
  const parsed = parsePhotoDataUrl(dataUrl('image/png', png))
  assert.ok(parsed)
  assert.equal(parsed.ext, 'png')
  console.log('specialistPhoto: png ok')
}

{
  assert.equal(parsePhotoDataUrl('not-an-image'), null)
  assert.equal(parsePhotoDataUrl(dataUrl('image/gif', jpegStub())), null)
  assert.equal(
    parsePhotoDataUrl(dataUrl('image/jpeg', Buffer.from([1, 2, 3, 4]))),
    null,
  )
  console.log('specialistPhoto: rejects invalid')
}

{
  const huge = jpegStub(SPECIALIST_PHOTO_MAX_BYTES + 8)
  assert.equal(parsePhotoDataUrl(dataUrl('image/jpeg', huge)), null)
  console.log('specialistPhoto: rejects oversized')
}

console.log('specialistPhoto.test: all OK')
