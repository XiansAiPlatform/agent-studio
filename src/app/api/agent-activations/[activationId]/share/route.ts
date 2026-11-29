import { NextRequest, NextResponse } from 'next/server'
import { withTenantFromSession, ApiContext } from '@/lib/api/with-tenant'
import { createXiansSDK } from '@/lib/xians'
import { handleApiError, validationError } from '@/lib/api/error-handler'
import { assertCanManageActivationShare } from '@/lib/auth/share-access'
import { parseUpdate } from './_validate'

type Params = { activationId: string }

/**
 * GET /api/agent-activations/{activationId}/share
 * The activation's share, for its agent's owner, a Tenant Admin, or a SysAdmin.
 */
export const GET = withTenantFromSession<Params>(
  async (_request: NextRequest, { session, tenantId, params }: ApiContext<Params>) => {
    try {
      const denied = await assertCanManageActivationShare(session, tenantId, params.activationId)
      if (denied) return denied

      const share = await createXiansSDK().agents.getActivationShare(tenantId, params.activationId)
      return NextResponse.json(share)
    } catch (error) {
      return handleApiError(error, 'Activation share')
    }
  }
)

/**
 * PUT /api/agent-activations/{activationId}/share
 * Save who may use the link, and whether sharing is on.
 */
export const PUT = withTenantFromSession<Params>(
  async (request: NextRequest, { session, tenantId, params }: ApiContext<Params>) => {
    try {
      const body = parseUpdate(await request.json().catch(() => null))
      if (typeof body === 'string') return validationError(body)

      const denied = await assertCanManageActivationShare(session, tenantId, params.activationId)
      if (denied) return denied

      const share = await createXiansSDK().agents.updateActivationShare(tenantId, params.activationId, body)
      return NextResponse.json(share)
    } catch (error) {
      return handleApiError(error, 'Activation share')
    }
  }
)
