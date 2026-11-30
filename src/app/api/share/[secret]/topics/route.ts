import { NextRequest, NextResponse } from 'next/server'
import { createXiansClient } from '@/lib/xians/client'
import { handleApiError } from '@/lib/api/error-handler'
import { boundedInt, shareHeaders, shareMessagingPath, withShareVisit, type ShareVisitContext } from '@/lib/api/with-share'

/**
 * GET /api/share/{secret}/topics
 * The visitor's own topics for the shared activation, paged.
 */
export const GET = withShareVisit(async (request: NextRequest, { share, visitor, secret }: ShareVisitContext) => {
  try {
    const params = request.nextUrl.searchParams
    const path = shareMessagingPath(share, visitor, 'topics', {
      page: boundedInt(params.get('page'), 1, 10_000),
      pageSize: boundedInt(params.get('pageSize'), 20, 50),
    })
    const topics = await createXiansClient().get(path, { headers: shareHeaders(secret) })
    return NextResponse.json(topics)
  } catch (error) {
    return handleApiError(error, 'Share topics')
  }
})
