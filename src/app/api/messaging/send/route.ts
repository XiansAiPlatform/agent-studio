import { NextRequest, NextResponse } from 'next/server'
import { withTenantFromSession, ApiContext } from '@/lib/api/with-tenant'
import { createXiansClient } from '@/lib/xians/client'
import { handleApiError } from '@/lib/api/error-handler'
import { rejectClientViewAsParameter } from '@/lib/api/messaging-view-as-guards'
import { sessionExpiredResponse } from '@/lib/api/session-expired'
import { validateFilePayload } from '@/lib/api/message-files'

/**
 * POST /api/messaging/send
 * Send a message. Tenant is injected from session (httpOnly cookie).
 */
export const POST = withTenantFromSession(
  async (request: NextRequest, { tenantContext, session }: ApiContext) => {
    try {
      const tenantId = tenantContext.tenant.id
      const body = (await request.json()) as Record<string, unknown>

      const viewAsError = rejectClientViewAsParameter(
        new URL(request.url).searchParams,
        body
      )
      if (viewAsError) return viewAsError

      const {
        agentName,
        activationName,
        text,
        topic,
        data,
        type,
        requestId,
        hint,
        origin,
        workflowType,
      } = body as {
        agentName?: string
        activationName?: string
        text?: string
        topic?: string
        data?: unknown
        type?: string
        requestId?: string
        hint?: string
        origin?: string
        workflowType?: string
      }

      const isFileUpload = type === 'File'
      const participantId = session.user?.email

      if (!participantId) {
        return sessionExpiredResponse({ error: 'User email not found in session' })
      }

      if (!agentName || !activationName) {
        return NextResponse.json(
          { error: 'agentName and activationName are required' },
          { status: 400 }
        )
      }

      const xiansClient = createXiansClient()

      // File uploads use the specialized, strongly-typed /send/file endpoint.
      if (isFileUpload) {
        const fileError = validateFilePayload(data)
        if (fileError) {
          return NextResponse.json({ error: fileError }, { status: 400 })
        }

        const fileRequestBody = {
          agentName,
          activationName,
          participantId,
          text: text ?? '',
          files: (data as { files?: unknown }).files,
          topic,
          requestId,
          hint,
          origin,
          ...(typeof workflowType === 'string' && workflowType.trim()
            ? { workflowType: workflowType.trim() }
            : {}),
          authorization: (session as any)?.accessToken,
        }

        const fileResponse = await xiansClient.post(
          `/api/v1/admin/tenants/${tenantId}/messaging/send/file`,
          fileRequestBody
        )

        return NextResponse.json(fileResponse)
      }

      if (!text) {
        return NextResponse.json(
          { error: 'text is required' },
          { status: 400 }
        )
      }

      const requestBody = {
        agentName,
        activationName,
        participantId,
        text,
        topic,
        data,
        type: type ?? 0,
        requestId,
        hint,
        origin,
        ...(typeof workflowType === 'string' && workflowType.trim()
          ? { workflowType: workflowType.trim() }
          : {}),
        authorization: (session as any)?.accessToken,
      }

      const response = await xiansClient.post(
        `/api/v1/admin/tenants/${tenantId}/messaging/send`,
        requestBody
      )

      return NextResponse.json(response)
    } catch (error) {
      return handleApiError(error)
    }
  }
)
