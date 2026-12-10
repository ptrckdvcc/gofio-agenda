/** Public-dir asset URL respecting Vite `base` (`/app/`). */
export function assetUrl(path: string) {
  const base = import.meta.env.BASE_URL || '/'
  const clean = path.replace(/^\//, '')
  return `${base}${clean}`
}
