/**
 * Share-link visitor routes (`/api/share/[secret]/...`).
 *
 * A visitor may have no tenant, so these routes cannot use the tenant cookie.
 * The platform resolves the secret for the signed-in user instead, and the
 * tenant, agent, and activation come only from that answer. The browser never
 * names them, and a request that tries is rejected. Every upstream messaging
 * call carries `X-Share-Secret` so the platform re-checks the share each time.
 */

import { createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession, type Session } from 'next-auth'
import { authOptions } from '@/app/api/auth/[...nextauth]/route'
import { sessionExpiredResponse } from '@/lib/api/session-expired'
import { runWithSessionOnBehalfOf } from '@/lib/xians/on-behalf-of'
import { createXiansSDK } from '@/lib/xians'
import { createTtlCache, TENANT_LOOKUP_TTL_MS } from '@/lib/xians/cache'
import type { ShareResolution } from '@/lib/xians/types'
import type { AppRouteContext } from '@/lib/api/with-tenant'

export const SHARE_SECRET_HEADER = 'X-Share-Secret'

/** Names the browser must never send to a share route. */
const STEERING_FIELDS = ['tenantId', 'agentName', 'activationName', 'participantId', 'workflowType'] as const

const SECRET_PATTERN = /^[A-Za-z0-9_-]{16,128}$/

export interface ShareVisitContext<P extends Record<string, string> = Record<string, string>> {
  session: Session
  /** The signed-in visitor's email, sent as participant and `X-On-Behalf-Of`. */
  visitor: string
  secret: string
  share: ShareResolution
  params: P
  /** The JSON body, parsed once for the steering check; undefined for other requests. */
  json?: unknown
}

export type ShareVisitHandler<P extends Record<string, string>> = (
  request: NextRequest,
  context: ShareVisitContext<P>
) => Promise<Response>

// Keyed by a hash of the secret and the visitor, so the cache never holds the
// secret itself. Failures are not cached, so a denial is re-checked next time.
const resolveCache = createTtlCache<ShareResolution>(TENANT_LOOKUP_TTL_MS)

export function isShareSecret(value: unknown): value is string {
  return typeof value === 'string' && SECRET_PATTERN.test(value)
}

export function shareHeaders(secret: string): Record<string, string> {
  return { [SHARE_SECRET_HEADER]: secret }
}

/**
 * Resolve a secret for a visitor, or null when the platform denies it. Must run
 * inside the visitor's on-behalf-of scope.
 */
export async function resolveShareFor(secret: string, visitor: string): Promise<ShareResolution | null> {
  if (!isShareSecret(secret) || !visitor) return null
  const key = `${createHash('sha256').update(secret).digest('hex')}|${visitor.toLowerCase()}`
  try {
    return await resolveCache.get(key, () => createXiansSDK().agents.resolveShare(secret, visitor))
  } catch (error) {
    const status = (error as { status?: number })?.status
    if (status === 403 || status === 404) return null
    throw error
  }
}

/** Admin API messaging path for the resolved tenant, without a query. */
export function shareTenantMessagingPath(share: ShareResolution, path: string): string {
  return `/api/v1/admin/tenants/${encodeURIComponent(share.tenantId)}/messaging/${path}`
}

/**
 * Admin API messaging path for the resolved activation, with the visitor as
 * participant. `extra` adds query values; null and undefined ones are skipped,
 * and an empty string is kept.
 */
export function shareMessagingPath(
  share: ShareResolution,
  visitor: string,
  path: string,
  extra: Record<string, string | null | undefined> = {}
): string {
  const query = new URLSearchParams({
    agentName: share.agentName,
    activationName: share.activationName,
    participantId: visitor,
  })
  for (const [key, value] of Object.entries(extra)) {
    if (value !== null && value !== undefined) query.set(key, value)
  }
  return `${shareTenantMessagingPath(share, path)}?${query.toString()}`
}

export function unavailableActivationResponse(): NextResponse {
  return NextResponse.json({ error: 'This agent is not available right now.' }, { status: 409 })
}

/** Clamp a positive integer query value, falling back to `fallback`. */
export function boundedInt(raw: string | null, fallback: number, max: number): string {
  const n = Number.parseInt(raw ?? '', 10)
  if (!Number.isFinite(n) || n < 1) return String(fallback)
  return String(Math.min(n, max))
}

export function notAvailableResponse(): NextResponse {
  return NextResponse.json({ error: 'This link is not available.' }, { status: 404 })
}

interface SteeringCheck {
  rejected: NextResponse | null
  json?: unknown
}

/**
 * Rejects a browser attempt to name the tenant, agent, activation, or
 * participant. A JSON body is parsed once here and handed to the handler.
 */
export async function checkSteering(request: NextRequest): Promise<SteeringCheck> {
  const rejected = NextResponse.json(
    { error: 'Share links choose the agent and participant on the server.' },
    { status: 400 }
  )
  const params = request.nextUrl.searchParams
  if (STEERING_FIELDS.some((f) => params.has(f)) || request.headers.get('x-tenant-id')) {
    return { rejected }
  }

  const method = request.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD') return { rejected: null }
  const contentType = request.headers.get('content-type') ?? ''
  try {
    if (contentType.includes('application/json')) {
      const json: unknown = await request.json()
      if (json && typeof json === 'object' && STEERING_FIELDS.some((f) => f in json)) {
        return { rejected }
      }
      return { rejected: null, json }
    }
    if (contentType.includes('form-data') || contentType.includes('x-www-form-urlencoded')) {
      const form = await request.clone().formData()
      if (STEERING_FIELDS.some((f) => form.has(f))) return { rejected }
    }
  } catch {
    // An unparseable body names nothing a handler could read.
  }
  return { rejected: null }
}

/**
 * Wrapper for `/api/share/[secret]/...` routes: requires a signed-in user,
 * rejects steering fields, binds the visitor for attribution, and resolves the
 * secret. A denied or malformed secret returns 404 with no tenant detail. The
 * session is checked before the body is read, so an anonymous caller cannot
 * make Studio parse a large upload.
 */
export function withShareVisit<P extends { secret: string } = { secret: string }>(
  handler: ShareVisitHandler<P>
) {
  return async (request: NextRequest, routeContext?: AppRouteContext<P>) => {
    try {
      const session = await getServerSession(authOptions)
      const visitor = session?.user?.email
      if (!session || !session.user?.id || !visitor) {
        return sessionExpiredResponse({ error: 'Unauthorized' })
      }

      const steering = await checkSteering(request)
      if (steering.rejected) return steering.rejected

      const params = ((await routeContext?.params) ?? {}) as P
      if (!isShareSecret(params.secret)) return notAvailableResponse()

      return await runWithSessionOnBehalfOf(session, async () => {
        const share = await resolveShareFor(params.secret, visitor)
        if (!share) return notAvailableResponse()
        return handler(request, { session, visitor, secret: params.secret, share, params, json: steering.json })
      })
    } catch (error) {
      // Message and status only: an upstream error body may echo the visitor or the tenant.
      const status = (error as { status?: number })?.status
      console.error('[withShareVisit] Error:', error instanceof Error ? error.message : 'unknown error', status ?? '')
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
  }
}
