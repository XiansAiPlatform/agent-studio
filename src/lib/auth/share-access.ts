/**
 * Who may manage an activation's share link.
 *
 * Studio calls the platform with the service key, so this is the per-user gate
 * for the share routes. Tenant Admins and SysAdmins (`canEditAll`) may manage
 * every share, and otherwise only an explicit Owner grant on the activation's
 * agent does. Write access, a role default, or Read is not enough.
 */

import type { Session } from 'next-auth'
import type { NextResponse } from 'next/server'
import { createXiansClient } from '@/lib/xians/client'
import { forbiddenError, validationError } from '@/lib/api/error-handler'
import { resolveAgentEditabilityFor } from '@/lib/auth/agent-access'
import { mayManageShare } from '@/lib/auth/agent-edit-policy'

/**
 * Route-handler gate: returns a NextResponse to short-circuit with, or null when
 * the session user may manage the share of `activationId` in `tenantId`.
 */
export async function assertCanManageActivationShare(
  session: Session | null,
  tenantId: string,
  activationId: string | null | undefined
): Promise<NextResponse | null> {
  if (!activationId) return validationError('Activation id is required')

  let agentName: string | undefined
  try {
    const activation = await createXiansClient().get<{ agentName?: string }>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentActivations/${encodeURIComponent(activationId)}`,
      { headers: { 'X-Tenant-Id': tenantId } }
    )
    agentName = activation?.agentName
  } catch {
    return forbiddenError('Unable to verify access to this activation.')
  }
  if (!agentName) return forbiddenError('Unable to verify access to this activation.')

  const access = await resolveAgentEditabilityFor(session?.user?.email, tenantId)
  if (mayManageShare(access, agentName)) return null
  return forbiddenError('Only the agent owner or a Tenant Admin can share this activation.')
}
