import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

vi.mock('server-only', () => ({}))

const { assertCanManageActivationShare, sdk } = vi.hoisted(() => ({
  assertCanManageActivationShare: vi.fn(),
  sdk: {
    getActivationShare: vi.fn(),
    updateActivationShare: vi.fn(),
    resetActivationShare: vi.fn(),
  },
}))

vi.mock('@/lib/auth/share-access', () => ({ assertCanManageActivationShare }))
vi.mock('@/lib/xians', () => ({ createXiansSDK: () => ({ agents: sdk }) }))
vi.mock('@/lib/api/with-tenant', () => ({
  withTenantFromSession:
    (handler: (request: NextRequest, ctx: unknown) => Promise<Response>) =>
    async (request: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler(request, {
        session: { user: { email: 'owner@example.com' } },
        tenantId: 'tenant-a',
        params: await ctx.params,
      }),
}))

import { GET, PUT } from './route'
import { POST as RESET } from './reset/route'

const ctx = { params: Promise.resolve({ activationId: 'act-1' }) }
const SHARE = {
  activationId: 'act-1',
  agentName: 'Bot',
  activationName: 'prod',
  audience: 'signed-in',
  domains: [],
  enabled: true,
  secret: 's3cret',
  updatedAt: null,
}

function put(body: unknown) {
  return new NextRequest('http://localhost/api/agent-activations/act-1/share', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('activation share management routes', () => {
  beforeEach(() => {
    assertCanManageActivationShare.mockReset().mockResolvedValue(null)
    Object.values(sdk).forEach((fn) => fn.mockReset())
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('reads the share for the owner', async () => {
    sdk.getActivationShare.mockResolvedValue(SHARE)
    const res = await GET(new NextRequest('http://localhost/x'), ctx)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual(SHARE)
    expect(assertCanManageActivationShare).toHaveBeenCalledWith(expect.anything(), 'tenant-a', 'act-1')
    expect(sdk.getActivationShare).toHaveBeenCalledWith('tenant-a', 'act-1')
  })

  it('saves a valid update', async () => {
    sdk.updateActivationShare.mockResolvedValue(SHARE)
    const res = await PUT(put({ audience: 'email-domain', domains: ['example.com'], enabled: true }), ctx)
    expect(res.status).toBe(200)
    expect(sdk.updateActivationShare).toHaveBeenCalledWith('tenant-a', 'act-1', {
      audience: 'email-domain',
      domains: ['example.com'],
      enabled: true,
    })
  })

  it.each([
    ['GET', () => GET(new NextRequest('http://localhost/x'), ctx)],
    ['PUT', () => PUT(put({ audience: 'signed-in', enabled: true }), ctx)],
    ['reset', () => RESET(new NextRequest('http://localhost/x', { method: 'POST' }), ctx)],
  ])('denies %s for a user who is not the owner, with no platform share call', async (_name, call) => {
    assertCanManageActivationShare.mockResolvedValue(NextResponse.json({ error: 'no' }, { status: 403 }))
    const res = await call()
    expect(res.status).toBe(403)
    expect(sdk.getActivationShare).not.toHaveBeenCalled()
    expect(sdk.updateActivationShare).not.toHaveBeenCalled()
    expect(sdk.resetActivationShare).not.toHaveBeenCalled()
  })

  it('rejects an invalid update before checking access', async () => {
    const res = await PUT(put({ audience: 'everyone', enabled: true }), ctx)
    expect(res.status).toBe(400)
    expect(sdk.updateActivationShare).not.toHaveBeenCalled()
  })

  it('passes a platform 404 through, so an older server shows "not available"', async () => {
    sdk.getActivationShare.mockRejectedValue(Object.assign(new Error('Not Found'), { status: 404 }))
    const res = await GET(new NextRequest('http://localhost/x'), ctx)
    expect(res.status).toBe(404)
  })

  it('resets the link', async () => {
    sdk.resetActivationShare.mockResolvedValue({ ...SHARE, secret: 'n3w' })
    const res = await RESET(new NextRequest('http://localhost/x', { method: 'POST' }), ctx)
    expect(res.status).toBe(200)
    expect((await res.json()).secret).toBe('n3w')
    expect(sdk.resetActivationShare).toHaveBeenCalledWith('tenant-a', 'act-1')
  })
})
