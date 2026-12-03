/**
 * Content-Security-Policy for Agent Studio pages.
 *
 * The policy is built per request by `middleware.ts`, with a fresh nonce each
 * time. Next.js reads the policy from the request headers and puts the nonce on
 * its own inline and chunk scripts, and the root layout puts it on the theme
 * bootstrap script. So scripts need neither 'unsafe-inline' nor (outside
 * development) 'unsafe-eval'.
 *
 * Why each remaining allowance exists:
 * - script-src 'strict-dynamic': scripts loaded by a nonced script (Next.js
 *   chunks, the ace editor inside jsoneditor) are trusted without listing them.
 *   'self' stays for browsers that predate 'strict-dynamic'.
 * - script-src 'unsafe-eval' (development only): React uses eval to rebuild
 *   server error stacks in the browser. Not needed in production.
 * - style-src 'unsafe-inline': sonner, the ace editor, Radix's scroll lock and
 *   React `style` props in server-rendered HTML all add inline styles without a
 *   nonce. With img-src, font-src and connect-src kept to this origin, injected
 *   CSS has no way to send data to another host.
 * - img-src data: blob:: base64 tenant logos and generated previews.
 *   Extra image hosts (for example where an identity provider serves profile
 *   pictures) can be added with CSP_IMG_SRC; see `extraImageSources`.
 * - worker-src blob:: the ace editor starts its syntax worker from a blob URL.
 */

const GOOGLE_AVATAR_HOST = 'https://*.googleusercontent.com'

// An https origin, optionally with a leading wildcard label and a port. Paths,
// quotes, semicolons and other schemes are refused so an env value cannot
// widen the policy or add directives.
const IMAGE_SOURCE_PATTERN = /^https:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?$/i

/** Returns a random, base64-encoded nonce (128 bits). */
export function createNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/**
 * Extra image origins, from CSP_IMG_SRC (space or comma separated https
 * origins, e.g. "https://avatars.example.com https://*.cdn.example.com").
 * The Google avatar host is added when Google sign-in is configured, since
 * Google profile pictures are shown in the user menu.
 */
export function extraImageSources(env: Record<string, string | undefined> = process.env): string[] {
  const sources = new Set<string>()
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    sources.add(GOOGLE_AVATAR_HOST)
  }
  for (const value of (env.CSP_IMG_SRC ?? '').split(/[\s,]+/)) {
    const source = value.trim().replace(/\/+$/, '')
    if (!source) continue
    if (IMAGE_SOURCE_PATTERN.test(source)) {
      sources.add(source)
    } else {
      console.warn(`[csp] Ignoring invalid CSP_IMG_SRC entry: ${JSON.stringify(value)}`)
    }
  }
  return [...sources]
}

export interface CspOptions {
  nonce: string
  isDev?: boolean
  imageSources?: string[]
}

/** Builds the Content-Security-Policy header value for a page response. */
export function buildContentSecurityPolicy({
  nonce,
  isDev = false,
  imageSources = [],
}: CspOptions): string {
  const scriptSrc = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"]
  if (isDev) scriptSrc.push("'unsafe-eval'")

  const directives: Array<[string, string[]]> = [
    ['default-src', ["'self'"]],
    ['script-src', scriptSrc],
    ['script-src-attr', ["'none'"]],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', ["'self'", 'data:', 'blob:', ...imageSources]],
    ['font-src', ["'self'"]],
    // 'self' covers the same-origin SSE stream. Dev adds ws: for Next's HMR socket.
    ['connect-src', isDev ? ["'self'", 'ws:'] : ["'self'"]],
    ['media-src', ["'self'"]],
    ['manifest-src', ["'self'"]],
    ['worker-src', ["'self'", 'blob:']],
    ['child-src', ["'self'", 'blob:']],
    ['frame-src', ["'none'"]],
    ['frame-ancestors', ["'self'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['object-src', ["'none'"]],
  ]

  const policy = directives.map(([name, values]) => `${name} ${values.join(' ')}`)
  if (!isDev) policy.push('upgrade-insecure-requests')
  return policy.join('; ')
}

/**
 * Policy for responses that are not pages (API routes, static files). They
 * should never run script or be framed, so almost everything is denied.
 */
export const NON_PAGE_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "img-src 'self' data:",
  "style-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ')
