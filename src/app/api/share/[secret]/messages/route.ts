import { NextRequest, NextResponse } from 'next/server'
import { createXiansClient } from '@/lib/xians/client'
import { handleApiError, validationError } from '@/lib/api/error-handler'
import { shareHeaders, shareMessagingPath, withShareVisit, type ShareVisitContext } from '@/lib/api/with-share'

/**
 * DELETE /api/share/{secret}/messages?topic=...
 * Delete one of the visitor's own topics; an empty topic is the default one.
 * The platform deletes only the visitor's messages, because the participant is
 * always the visitor.
 */
export const DELETE = withShareVisit(async (request: NextRequest, { share, visitor, secret }: ShareVisitContext) => {
  try {
    const topic = request.nextUrl.searchParams.get('topic')
    if (topic === null) return validationError('topic is required (empty for the default topic)')

    const path = shareMessagingPath(share, visitor, 'messages', { topic: topic.trim() })
    await createXiansClient().delete(path, { headers: shareHeaders(secret) })
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError(error, 'Share delete topic')
  }
})
