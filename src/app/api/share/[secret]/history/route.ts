import { NextRequest, NextResponse } from 'next/server'
import { createXiansClient } from '@/lib/xians/client'
import { handleApiError } from '@/lib/api/error-handler'
import { boundedInt, shareHeaders, shareMessagingPath, withShareVisit, type ShareVisitContext } from '@/lib/api/with-share'

/**
 * GET /api/share/{secret}/history
 * The visitor's own messages for the shared activation, by topic.
 */
export const GET = withShareVisit(async (request: NextRequest, { share, visitor, secret }: ShareVisitContext) => {
  try {
    const params = request.nextUrl.searchParams
    const sortOrder = params.get('sortOrder') === 'asc' ? 'asc' : 'desc'
    const path = shareMessagingPath(share, visitor, 'history', {
      page: boundedInt(params.get('page'), 1, 10_000),
      pageSize: boundedInt(params.get('pageSize'), 10, 50),
      sortOrder,
      chatOnly: params.get('chatOnly') === 'true' ? 'true' : 'false',
      topic: params.get('topic'),
    })
    const history = await createXiansClient().get(path, { headers: shareHeaders(secret) })
    return NextResponse.json(history)
  } catch (error) {
    return handleApiError(error, 'Share history')
  }
})
