import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from 'next-auth'
import { mockXiansClient } from '@/lib/xians/mock-xians-client'
import { mayManageShare } from './agent-edit-policy'

vi.mock('server-only', () => ({}))

const { createXiansClient, resolveAgentEditabilityFor } = vi.hoisted(() => ({
  createXiansClient: vi.fn(),
  resolveAgentEditabilityFor: vi.fn(),
}))

vi.mock('@/lib/xians/client', () => ({ createXiansClient }))
vi.mock('@/lib/auth/agent-access', () => ({ resolveAgentEditabilityFor }))

import { assertCanManageActivationShare } from './share-access'

const session = { user: { email: 'owner@example.com' } } as Session

describe('mayManageShare', () => {
  it('allows canEditAll and an Owner grant only', () => {
    expect(mayManageShare({ canEditAll: true, levels: {} }, 'Bot')).toBe(true)
    expect(mayManageShare({ canEditAll: false, levels: { Bot: 'Owner' } }, 'Bot')).toBe(true)
    expect(mayManageShare({ canEditAll: false, levels: { Bot: 'Write' } }, 'Bot')).toBe(false)
    expect(mayManageShare({ canEditAll: false, levels: {} }, 'Bot')).toBe(false)
    expect(mayManageShare({ canEditAll: true, levels: {} }, null)).toBe(false)
  })
})

describe('assertCanManageActivationShare', () => {
  beforeEach(() => {
    createXiansClient.mockReset()
    resolveAgentEditabilityFor.mockReset()
  })

  function stubActivation(agentName: string | undefined) {
    const get = vi.fn().mockResolvedValue({ agentName })
    createXiansClient.mockReturnValue(mockXiansClient({ get }))
    return get
  }

  it('allows the agent owner', async () => {
    const get = stubActivation('Bot')
    resolveAgentEditabilityFor.mockResolvedValue({ canEditAll: false, roleDefaultWrite: false, levels: { Bot: 'Owner' } })

    expect(await assertCanManageActivationShare(session, 'tenant-a', 'act-1')).toBeNull()
    expect(get.mock.calls[0][0]).toBe('/api/v1/admin/tenants/tenant-a/agentActivations/act-1')
    expect(resolveAgentEditabilityFor).toHaveBeenCalledWith('owner@example.com', 'tenant-a')
  })

  it('denies a writer who is not the owner', async () => {
    stubActivation('Bot')
    resolveAgentEditabilityFor.mockResolvedValue({ canEditAll: false, roleDefaultWrite: true, levels: { Bot: 'Write' } })

    const res = await assertCanManageActivationShare(session, 'tenant-a', 'act-1')
    expect(res?.status).toBe(403)
  })

  it('denies when the activation cannot be read', async () => {
    createXiansClient.mockReturnValue(mockXiansClient({ get: vi.fn().mockRejectedValue(new Error('404')) }))
    resolveAgentEditabilityFor.mockResolvedValue({ canEditAll: true, roleDefaultWrite: false, levels: {} })
    const res = await assertCanManageActivationShare(session, 'tenant-a', 'act-1')
    expect(res?.status).toBe(403)
  })

  it('denies a role-default writer with no explicit level', async () => {
    stubActivation('Bot')
    resolveAgentEditabilityFor.mockResolvedValue({ canEditAll: false, roleDefaultWrite: true, levels: {} })

    const res = await assertCanManageActivationShare(session, 'tenant-a', 'act-1')
    expect(res?.status).toBe(403)
  })

  it('requires an activation id', async () => {
    const res = await assertCanManageActivationShare(session, 'tenant-a', '')
    expect(res?.status).toBe(400)
  })
})
