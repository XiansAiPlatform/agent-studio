import { NextRequest, NextResponse } from 'next/server'
import { xiansAdminHeaders } from '@/lib/xians/client'
import {
  boundedInt,
  shareHeaders,
  shareMessagingPath,
  unavailableActivationResponse,
  withShareVisit,
  type ShareVisitContext,
} from '@/lib/api/with-share'

/**
 * GET /api/share/{secret}/listen
 * SSE stream of the visitor's messages for the shared activation.
 */
export const GET = withShareVisit(async (request: NextRequest, { share, visitor, secret }: ShareVisitContext) => {
  if (!share.active) return unavailableActivationResponse()

  const baseUrl = process.env.XIANS_SERVER_URL?.replace(/\/$/, '')
  if (!baseUrl || !process.env.XIANS_APIKEY) {
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
  }

  const path = shareMessagingPath(share, visitor, 'listen', {
    heartbeatSeconds: boundedInt(request.nextUrl.searchParams.get('heartbeatSeconds'), 60, 300),
  })

  let upstream: Response
  try {
    upstream = await fetch(`${baseUrl}${path}`, {
      method: 'GET',
      headers: xiansAdminHeaders({
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        ...shareHeaders(secret),
      }),
      signal: request.signal,
    })
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 })
    throw error
  }

  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { error: 'Failed to connect to message stream' },
      { status: upstream.ok ? 502 : upstream.status }
    )
  }

  return new Response(upstream.body, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
})
