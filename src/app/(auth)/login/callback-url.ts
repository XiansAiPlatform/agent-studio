/**
 * The only sign-in return address Studio honours besides its defaults is a share
 * link. Anything else keeps today's `/dashboard` or `/no-access` behaviour, so a
 * crafted `callbackUrl` cannot send a user elsewhere.
 */

const SHARE_PATH = /^\/share\/[A-Za-z0-9_-]{16,128}\/?$/

/**
 * Returns `/share/<secret>` when `raw` is that path, or an absolute URL for it on
 * `origin`. Returns null for anything else, including other origins, other
 * paths, dot segments, and query strings.
 */
export function shareCallbackPath(raw: unknown, origin?: string | null): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) return null

  if (value.startsWith('/') && !value.startsWith('//')) {
    return SHARE_PATH.test(value) ? value : null
  }

  if (!origin) return null
  let url: URL
  let expected: URL
  try {
    url = new URL(value)
    expected = new URL(origin)
  } catch {
    return null
  }
  if (url.origin !== expected.origin || url.search || url.hash) return null
  return SHARE_PATH.test(url.pathname) ? url.pathname : null
}
