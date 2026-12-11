/** Client-side square crop + JPEG encode before specialist photo upload. */

const TARGET_PX = 192
const JPEG_QUALITY = 0.85

export async function fileToAvatarDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('PHOTO_TYPE')
  }
  const bitmap = await loadImageBitmap(file)
  try {
    const size = Math.min(bitmap.width, bitmap.height)
    if (size < 16) throw new Error('PHOTO_TYPE')
    const sx = Math.floor((bitmap.width - size) / 2)
    const sy = Math.floor((bitmap.height - size) / 2)
    const canvas = document.createElement('canvas')
    canvas.width = TARGET_PX
    canvas.height = TARGET_PX
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('PHOTO_TYPE')
    ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, TARGET_PX, TARGET_PX)
    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY)
    if (!dataUrl.startsWith('data:image/jpeg;base64,')) {
      throw new Error('PHOTO_TYPE')
    }
    return dataUrl
  } finally {
    bitmap.close()
  }
}

function loadImageBitmap(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file)
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('PHOTO_TYPE'))
        return
      }
      ctx.drawImage(img, 0, 0)
      createImageBitmap(canvas).then(resolve, reject)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('PHOTO_TYPE'))
    }
    img.src = url
  })
}
