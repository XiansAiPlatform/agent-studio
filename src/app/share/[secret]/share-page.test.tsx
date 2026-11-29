import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'
import { mockXiansClient } from '@/lib/xians/mock-xians-client'

vi.mock('server-only', () => ({}))
vi.mock('@/app/api/auth/[...nextauth]/route', () => ({ authOptions: {} }))

const { getServerSession, resolveShare, createXiansClient, redirect, cookieValue } = vi.hoisted(() => ({
  cookieValue: { current: undefined as string | undefined },
  getServerSession: vi.fn(),
  resolveShare: vi.fn(),
  createXiansClient: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`)
  }),
}))

vi.mock('next-auth', () => ({ getServerSession }))
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (cookieValue.current ? { value: cookieValue.current } : undefined) }),
}))
vi.mock('@/lib/xians', () => ({ createXiansSDK: () => ({ agents: { resolveShare } }) }))
vi.mock('@/lib/xians/client', () => ({ createXiansClient }))
vi.mock('./share-chat', () => ({ ShareChat: () => null }))

import SharePage from './page'
import { ShareChat } from './share-chat'
import { ShareUnavailable } from './share-unavailable'

const VISITOR = 'visitor@example.com'
const SHARE = { tenantId: 'tenant-a', agentName: 'Support Bot', activationName: 'prod', active: true }

let seq = 0
function nextSecret() {
  seq += 1
  return `pageSecretValue${String(seq).padStart(6, '0')}`
}

async function render(secret: string) {
  return (await SharePage({ params: Promise.resolve({ secret }) })) as ReactElement<Record<string, unknown>>
}

describe('share page', () => {
  beforeEach(() => {
    getServerSession.mockReset().mockResolvedValue({ user: { id: 'u1', email: VISITOR } })
    resolveShare.mockReset().mockResolvedValue(SHARE)
    createXiansClient.mockReset()
    redirect.mockClear()
    cookieValue.current = undefined
  })

  it('sends a signed-out visitor to sign in and back', async () => {
    getServerSession.mockResolvedValue(null)
    const secret = nextSecret()
    await expect(render(secret)).rejects.toThrow('REDIRECT')
    expect(redirect).toHaveBeenCalledWith(`/login?callbackUrl=${encodeURIComponent(`/share/${secret}`)}`)
  })

  it('shows the unavailable page, not a sign-in loop, for a session without an email', async () => {
    getServerSession.mockResolvedValue({ user: { id: 'u1' } })
    const el = await render(nextSecret())
    expect(el.type).toBe(ShareUnavailable)
    expect(redirect).not.toHaveBeenCalled()
  })

  it('shows the generic unavailable page for a denied link', async () => {
    resolveShare.mockRejectedValue(Object.assign(new Error('denied'), { status: 403 }))
    const el = await render(nextSecret())
    expect(el.type).toBe(ShareUnavailable)
    expect(createXiansClient).not.toHaveBeenCalled()
  })

  it('shows the unavailable page for a malformed secret without calling the platform', async () => {
    const el = await render('bad')
    expect(el.type).toBe(ShareUnavailable)
    expect(resolveShare).not.toHaveBeenCalled()
  })

  it('loads topics and the latest messages in parallel, with X-Share-Secret', async () => {
    const secret = nextSecret()
    const get = vi.fn().mockImplementation(async (path: string) =>
      path.includes('/topics?')
        ? { topics: [{ topic: 't1', messageCount: 1, lastMessageAt: '2026-11-01T00:00:00Z' }] }
        : [
            { id: 'm2', text: 'newer', direction: 'Outgoing', createdAt: '2026-11-01T00:00:02Z' },
            { id: 'm1', text: 'older', direction: 'Incoming', createdAt: '2026-11-01T00:00:01Z' },
          ]
    )
    createXiansClient.mockReturnValue(mockXiansClient({ get }))

    const el = await render(secret)

    expect(el.type).toBe(ShareChat)
    expect(get).toHaveBeenCalledTimes(2)
    for (const [path, options] of get.mock.calls) {
      expect(path).toContain('participantId=visitor%40example.com')
      expect(options.headers['X-Share-Secret']).toBe(secret)
    }
    const messages = el.props.initialMessages as { id: string }[]
    expect(messages.map((m) => m.id)).toEqual(['m1', 'm2'])
    expect(el.props).toMatchObject({ agentName: 'Support Bot', activationName: 'prod', active: true, visitor: VISITOR })
  })

  it('skips the messaging calls for an inactive activation', async () => {
    resolveShare.mockResolvedValue({ ...SHARE, active: false })
    const el = await render(nextSecret())
    expect(el.type).toBe(ShareChat)
    expect(el.props.active).toBe(false)
    expect(createXiansClient).not.toHaveBeenCalled()
  })

  it('opens the conversation list unless the visitor collapsed it', async () => {
    resolveShare.mockResolvedValue({ ...SHARE, active: false })
    expect((await render(nextSecret())).props.initialSidebarOpen).toBe(true)
    cookieValue.current = 'closed'
    expect((await render(nextSecret())).props.initialSidebarOpen).toBe(false)
  })

  it('still renders when the first page fails to load', async () => {
    createXiansClient.mockReturnValue(mockXiansClient({ get: vi.fn().mockRejectedValue(new Error('down')) }))
    const el = await render(nextSecret())
    expect(el.type).toBe(ShareChat)
    expect(el.props.initialMessages).toEqual([])
  })
})
