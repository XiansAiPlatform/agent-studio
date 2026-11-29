import { NextRequest, NextResponse } from 'next/server'
import { createXiansClient } from '@/lib/xians/client'
import { handleApiError, validationError } from '@/lib/api/error-handler'
import { validateFilePayload } from '@/lib/api/message-files'
import {
  shareHeaders,
  shareTenantMessagingPath,
  unavailableActivationResponse,
  withShareVisit,
  type ShareVisitContext,
} from '@/lib/api/with-share'

/**
 * POST /api/share/{secret}/send
 * Send a message, or files through the platform's `/send/file`, to the shared
 * activation as the visitor. The body may carry text, topic, type, data, and
 * requestId; the tenant, agent, activation, and participant come from the share.
 * The visitor's access token is never forwarded: it would reach the agent of a
 * tenant the visitor does not belong to.
 */
export const POST = withShareVisit(async (_request: NextRequest, { share, visitor, secret, json }: ShareVisitContext) => {
  try {
    if (!share.active) return unavailableActivationResponse()

    const body = json as Record<string, unknown> | undefined
    if (!body || typeof body !== 'object') return validationError('A JSON body is required')

    const text = typeof body.text === 'string' ? body.text : undefined
    const topic = typeof body.topic === 'string' && body.topic.trim() ? body.topic.trim() : undefined
    const requestId = typeof body.requestId === 'string' ? body.requestId : undefined
    const base = {
      agentName: share.agentName,
      activationName: share.activationName,
      participantId: visitor,
      topic,
      requestId,
    }
    const client = createXiansClient()
    const options = { headers: shareHeaders(secret) }

    if (body.type === 'File') {
      const fileError = validateFilePayload(body.data)
      if (fileError) return validationError(fileError)
      const response = await client.post(
        shareTenantMessagingPath(share, 'send/file'),
        { ...base, text: text ?? '', files: (body.data as { files: unknown }).files },
        options
      )
      return NextResponse.json(response)
    }

    if (!text) return validationError('text is required')
    const response = await client.post(shareTenantMessagingPath(share, 'send'), { ...base, text, type: 0 }, options)
    return NextResponse.json(response)
  } catch (error) {
    return handleApiError(error, 'Share send')
  }
})
