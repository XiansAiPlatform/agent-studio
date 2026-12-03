import { withAuth, type NextRequestWithAuth } from "next-auth/middleware"
import { NextRequest, NextResponse, type NextFetchEvent } from "next/server"
import { hasCapability } from "@/lib/auth/capabilities"
import { getCapabilitiesFromToken } from "@/lib/auth/server-capabilities"
import { buildContentSecurityPolicy, createNonce, extraImageSources } from "@/lib/security/csp"

const CURRENT_TENANT_COOKIE = 'current-tenant-id'

async function canAccessSettings(
  token: { email?: string | null; accessToken?: string } | null,
  tenantId: string | null
): Promise<boolean> {
  if (!tenantId) return false
  const capabilities = await getCapabilitiesFromToken(token, tenantId)
  return hasCapability(capabilities, 'settings:view')
}

async function canAccessSystemAdmin(
  token: { email?: string | null; accessToken?: string } | null
): Promise<boolean> {
  const capabilities = await getCapabilitiesFromToken(token, null)
  return hasCapability(capabilities, 'system:admin')
}

/**
 * Continues to the page, passing on the request headers set by `middleware`
 * below (the CSP nonce). Next.js only sees changed request headers when they
 * are handed to `NextResponse.next`.
 */
function continueWithNonce(req: NextRequest) {
  return NextResponse.next({ request: { headers: new Headers(req.headers) } })
}

// Paths that need a signed-in user. Every other page only gets the CSP header.
const PROTECTED_PATHS = [
  '/dashboard',
  '/agents',
  '/conversations',
  '/tasks',
  '/knowledge',
  '/enable-tenant',
  '/settings',
  '/system-admin',
  '/share',
]

function isProtectedPath(path: string): boolean {
  return PROTECTED_PATHS.some(p => path === p || path.startsWith(`${p}/`))
}

const authMiddleware = withAuth(
  async function middleware(req) {
    const token = req.nextauth.token
    const path = req.nextUrl.pathname

    // Public paths that don't require tenant validation
    const publicPaths = ['/login', '/no-access', '/enable-tenant']
    const isPublicPath = publicPaths.some(p => path.startsWith(p))

    if (isPublicPath) {
      return continueWithNonce(req)
    }

    // Agent Settings surfaces require settings:view (TenantUser /
    // TenantParticipantAdmin / TenantAdmin / system admin). The Knowledge Base
    // is part of this surface — its data is tenant-wide agent configuration and
    // its APIs require the same capability — so gate the page here too, rather
    // than letting a plain participant load a page that only errors on fetch.
    if (path.startsWith('/settings') || path.startsWith('/knowledge')) {
      const tenantId = req.cookies.get(CURRENT_TENANT_COOKIE)?.value ?? null
      const allowed = await canAccessSettings(token, tenantId)
      if (!allowed) {
        return NextResponse.redirect(new URL('/dashboard', req.nextUrl.origin))
      }
    }

    // System admin paths require the user to be a platform system administrator
    if (path.startsWith('/system-admin')) {
      const allowed = await canAccessSystemAdmin(token)
      if (!allowed) {
        return NextResponse.redirect(new URL('/dashboard', req.nextUrl.origin))
      }
    }

    // For all other protected routes, user just needs to be authenticated
    return continueWithNonce(req)
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
  }
)

/**
 * Adds a per-request Content-Security-Policy (with a fresh script nonce) to
 * every page, then runs the sign-in and capability checks on protected paths.
 * The nonce is passed to Next.js in the request headers, so it can put it on
 * its own scripts, and to the root layout via `x-nonce`.
 */
export default async function middleware(req: NextRequest, event: NextFetchEvent) {
  const nonce = createNonce()
  const csp = buildContentSecurityPolicy({
    nonce,
    isDev: process.env.NODE_ENV === 'development',
    imageSources: extraImageSources(),
  })

  const requestHeaders = new Headers(req.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', csp)
  const request = new NextRequest(req, { headers: requestHeaders })

  const response = isProtectedPath(req.nextUrl.pathname)
    ? await authMiddleware(request as NextRequestWithAuth, event)
    : continueWithNonce(request)

  const result = response instanceof Response ? response : continueWithNonce(request)
  result.headers.set('Content-Security-Policy', csp)
  return result
}

export const config = {
  matcher: [
    // Every page. API routes and build assets get their (stricter) policy
    // from next.config.ts and don't need a nonce.
    "/((?!api/|_next/static/|_next/image/|favicon.ico).*)",
  ]
}
