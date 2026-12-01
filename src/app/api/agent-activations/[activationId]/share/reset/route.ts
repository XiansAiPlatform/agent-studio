import { NextRequest, NextResponse } from 'next/server'
import { withTenantFromSession, ApiContext } from '@/lib/api/with-tenant'
import { createXiansSDK } from '@/lib/xians'
import { handleApiError } from '@/lib/api/error-handler'
import { assertCanManageActivationShare } from '@/lib/auth/share-access'

type Params = { activationId: string }

/**
 * POST /api/agent-activations/{activationId}/share/reset
 * Issue a new link secret. The previous link stops working at once.
 */
export const POST = withTenantFromSession<Params>(
  async (_request: NextRequest, { session, tenantId, params }: ApiContext<Params>) => {
    try {
      const denied = await assertCanManageActivationShare(session, tenantId, params.activationId)
      if (denied) return denied

      const share = await createXiansSDK().agents.resetActivationShare(tenantId, params.activationId)
      return NextResponse.json(share)
    } catch (error) {
      return handleApiError(error, 'Activation share reset')
    }
  }
)
