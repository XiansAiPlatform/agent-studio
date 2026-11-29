import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { mockXiansClient } from '@/lib/xians/mock-xians-client'
import { getOnBehalfOf } from '@/lib/xians/on-behalf-of'
import { MAX_FILES } from '@/lib/api/message-files'

vi.mock('server-only', () => ({}))
vi.mock('@/app/api/auth/[...nextauth]/route', () => ({ authOptions: {} }))

const { getServerSession, resolveShare, createXiansClient, sessionRef } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  resolveShare: vi.fn(),
  createXiansClient: vi.fn(),
  sessionRef: { current: null as unknown },
}))

vi.mock('next-auth', () => ({ getServerSession }))
vi.mock('@/lib/xians', () => ({ createXiansSDK: () => ({ agents: { resolveShare } }) }))
vi.mock('@/lib/xians/client', () => ({
  createXiansClient,
  xiansAdminHeaders: (h: Record<string, string>) => ({ 'X-Api-Key': 'k', ...h }),
}))

import { GET as historyGET } from './[secret]/history/route'
import { GET as topicsGET } from './[secret]/topics/route'
import { DELETE as messagesDELETE } from './[secret]/messages/route'
import { POST as sendPOST } from './[secret]/send/route'
import { GET as fileGET } from './[secret]/files/[fileId]/route'
import { GET as listenGET } from './[secret]/listen/route'

const VISITOR = 'visitor@example.com'
const SHARE = { tenantId: 'tenant-a', agentName: 'Support Bot', activationName: 'prod', active: true }

let secretSeq = 0
/** A fresh secret per test, so the resolve cache never carries over. */
function nextSecret() {
  secretSeq += 1
  return `secretValue${String(secretSeq).padStart(8, '0')}`
}

function ctx<P extends Record<string, string>>(params: P) {
  return { params: Promise.resolve(params) }
}

function req(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  return new NextRequest(`http://localhost${url}`, init)
}

function jsonReq(url: string, method: string, body: unknown) {
  return req(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

describe('share visitor routes', () => {
  let secret: string

  beforeEach(() => {
    secret = nextSecret()
    sessionRef.current = { user: { id: 'u1', email: VISITOR }, accessToken: 'tok' }
    getServerSession.mockReset().mockImplementation(async () => sessionRef.current)
    resolveShare.mockReset().mockResolvedValue(SHARE)
    createXiansClient.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('reads history with the share target, the visitor, and X-Share-Secret', async () => {
    const get = vi.fn().mockResolvedValue({ messages: [] })
    createXiansClient.mockReturnValue(mockXiansClient({ get }))

    const res = await historyGET(req(`/api/share/${secret}/history?pageSize=500&topic=t1`), ctx({ secret }))

    expect(res.status).toBe(200)
    const [path, options] = get.mock.calls[0]
    expect(path).toContain('/api/v1/admin/tenants/tenant-a/messaging/history?')
    const query = new URL(`http://x${path}`).searchParams
    expect(query.get('participantId')).toBe(VISITOR)
    expect(query.get('agentName')).toBe('Support Bot')
    expect(query.get('pageSize')).toBe('50')
    expect(query.get('topic')).toBe('t1')
    expect(options.headers['X-Share-Secret']).toBe(secret)
  })

  it('resolves the secret inside the visitor on-behalf-of scope', async () => {
    let scoped: string | undefined
    resolveShare.mockImplementation(async () => {
      scoped = getOnBehalfOf()
      return SHARE
    })
    createXiansClient.mockReturnValue(mockXiansClient({ get: vi.fn().mockResolvedValue({ topics: [] }) }))

    await topicsGET(req(`/api/share/${secret}/topics`), ctx({ secret }))

    expect(resolveShare).toHaveBeenCalledWith(secret, VISITOR)
    expect(scoped).toBe(VISITOR)
  })

  it.each([
    ['tenantId', `/history?tenantId=other`],
    ['participantId', `/history?participantId=someone@example.com`],
    ['agentName', `/topics?agentName=Other`],
  ])('rejects a %s in the query', async (_field, suffix) => {
    const res = await historyGET(req(`/api/share/${secret}${suffix}`), ctx({ secret }))
    expect(res.status).toBe(400)
    expect(resolveShare).not.toHaveBeenCalled()
  })

  it('rejects an x-tenant-id header', async () => {
    const res = await historyGET(
      req(`/api/share/${secret}/history`, { headers: { 'x-tenant-id': 'other' } }),
      ctx({ secret })
    )
    expect(res.status).toBe(400)
  })

  it('rejects a participantId in a send body', async () => {
    const res = await sendPOST(
      jsonReq(`/api/share/${secret}/send`, 'POST', { text: 'hi', participantId: 'x@example.com' }),
      ctx({ secret })
    )
    expect(res.status).toBe(400)
    expect(createXiansClient).not.toHaveBeenCalled()
  })

  it('returns 401 without a session', async () => {
    sessionRef.current = null
    const res = await historyGET(req(`/api/share/${secret}/history`), ctx({ secret }))
    expect(res.status).toBe(401)
    expect(resolveShare).not.toHaveBeenCalled()
  })

  it('returns 404 for a malformed secret without calling the platform', async () => {
    const res = await historyGET(req('/api/share/short/history'), ctx({ secret: 'short' }))
    expect(res.status).toBe(404)
    expect(resolveShare).not.toHaveBeenCalled()
  })

  it.each([403, 404])('returns 404 when resolve answers %i', async (status) => {
    resolveShare.mockRejectedValue(Object.assign(new Error('denied'), { status }))
    const res = await historyGET(req(`/api/share/${secret}/history`), ctx({ secret }))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'This link is not available.' })
  })

  it('passes a platform 403 on a messaging call through', async () => {
    const get = vi.fn().mockRejectedValue(Object.assign(new Error('This share link is not valid for you.'), { status: 403 }))
    createXiansClient.mockReturnValue(mockXiansClient({ get }))
    const res = await historyGET(req(`/api/share/${secret}/history`), ctx({ secret }))
    expect(res.status).toBe(403)
  })

  it('sends text as the visitor with X-Share-Secret', async () => {
    const post = vi.fn().mockResolvedValue({ id: 'm1' })
    createXiansClient.mockReturnValue(mockXiansClient({ post }))

    const res = await sendPOST(jsonReq(`/api/share/${secret}/send`, 'POST', { text: 'hello', topic: ' t1 ' }), ctx({ secret }))

    expect(res.status).toBe(200)
    const [path, body, options] = post.mock.calls[0]
    expect(path).toBe('/api/v1/admin/tenants/tenant-a/messaging/send')
    expect(body).toMatchObject({ agentName: 'Support Bot', activationName: 'prod', participantId: VISITOR, text: 'hello', topic: 't1', type: 0 })
    expect(body).not.toHaveProperty('authorization')
    expect(options.headers['X-Share-Secret']).toBe(secret)
  })

  it('returns 409 when sending to an inactive activation', async () => {
    resolveShare.mockResolvedValue({ ...SHARE, active: false })
    const res = await sendPOST(jsonReq(`/api/share/${secret}/send`, 'POST', { text: 'hello' }), ctx({ secret }))
    expect(res.status).toBe(409)
    expect(createXiansClient).not.toHaveBeenCalled()
  })

  it('sends files through /send/file', async () => {
    const post = vi.fn().mockResolvedValue({ id: 'm1' })
    createXiansClient.mockReturnValue(mockXiansClient({ post }))
    const files = [{ fileName: 'a.txt', contentType: 'text/plain', content: 'aGk=', size: 2 }]

    const res = await sendPOST(jsonReq(`/api/share/${secret}/send`, 'POST', { type: 'File', data: { files } }), ctx({ secret }))

    expect(res.status).toBe(200)
    expect(post.mock.calls[0][0]).toBe('/api/v1/admin/tenants/tenant-a/messaging/send/file')
    expect(post.mock.calls[0][1].files).toEqual(files)
    expect(post.mock.calls[0][1]).not.toHaveProperty('authorization')
    expect(post.mock.calls[0][2].headers['X-Share-Secret']).toBe(secret)
  })

  it('enforces the upload limits', async () => {
    const post = vi.fn()
    createXiansClient.mockReturnValue(mockXiansClient({ post }))
    const files = Array.from({ length: MAX_FILES + 1 }, (_, i) => ({ fileName: `f${i}.txt`, contentType: 'text/plain', content: 'aGk=', size: 2 }))
    const res = await sendPOST(jsonReq(`/api/share/${secret}/send`, 'POST', { type: 'File', data: { files } }), ctx({ secret }))
    expect(res.status).toBe(400)
    expect(post).not.toHaveBeenCalled()
  })

  it('deletes the default topic when topic is empty', async () => {
    const del = vi.fn().mockResolvedValue(undefined)
    createXiansClient.mockReturnValue(mockXiansClient({ delete: del }))

    const res = await messagesDELETE(req(`/api/share/${secret}/messages?topic=`, { method: 'DELETE' }), ctx({ secret }))

    expect(res.status).toBe(200)
    const [path, options] = del.mock.calls[0]
    expect(path).toMatch(/participantId=visitor%40example\.com.*&topic=$/)
    expect(options.headers['X-Share-Secret']).toBe(secret)
  })

  it('requires a topic parameter to delete', async () => {
    const res = await messagesDELETE(req(`/api/share/${secret}/messages`, { method: 'DELETE' }), ctx({ secret }))
    expect(res.status).toBe(400)
  })

  it('checks the session before reading the body', async () => {
    sessionRef.current = null
    const res = await sendPOST(
      jsonReq(`/api/share/${secret}/send`, 'POST', { text: 'hi', participantId: 'x@example.com' }),
      ctx({ secret })
    )
    expect(res.status).toBe(401)
  })

  describe('listen', () => {
    beforeEach(() => {
      process.env.XIANS_SERVER_URL = 'http://platform/'
      process.env.XIANS_APIKEY = 'k'
    })

    it('streams the visitor conversation with X-Share-Secret', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('data: {}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } })
      )

      const res = await listenGET(req(`/api/share/${secret}/listen?heartbeatSeconds=9999`), ctx({ secret }))

      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('text/event-stream')
      const [url, init] = fetchMock.mock.calls[0]
      const parsed = new URL(String(url))
      expect(parsed.pathname).toBe('/api/v1/admin/tenants/tenant-a/messaging/listen')
      expect(parsed.searchParams.get('participantId')).toBe(VISITOR)
      expect(parsed.searchParams.get('heartbeatSeconds')).toBe('300')
      expect((init?.headers as Record<string, string>)['X-Share-Secret']).toBe(secret)
      fetchMock.mockRestore()
    })

    it('returns 409 for an inactive activation without connecting', async () => {
      resolveShare.mockResolvedValue({ ...SHARE, active: false })
      const fetchMock = vi.spyOn(globalThis, 'fetch')
      const res = await listenGET(req(`/api/share/${secret}/listen`), ctx({ secret }))
      expect(res.status).toBe(409)
      expect(fetchMock).not.toHaveBeenCalled()
      fetchMock.mockRestore()
    })
  })

  describe('files', () => {
    beforeEach(() => {
      process.env.XIANS_SERVER_URL = 'http://platform'
      process.env.XIANS_APIKEY = 'k'
    })

    it('streams the file with X-Share-Secret and no caching', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('data', { status: 200, headers: { 'content-type': 'text/plain' } })
      )
      const res = await fileGET(req(`/api/share/${secret}/files/file-1`), ctx({ secret, fileId: 'file-1' }))

      expect(res.status).toBe(200)
      expect(res.headers.get('cache-control')).toBe('private, no-store')
      const [url, init] = fetchMock.mock.calls[0]
      expect(url).toBe('http://platform/api/v1/admin/tenants/tenant-a/messaging/files/file-1')
      expect((init?.headers as Record<string, string>)['X-Share-Secret']).toBe(secret)
      fetchMock.mockRestore()
    })

    it('turns an upstream 403 into 404', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status: 403 }))
      const res = await fileGET(req(`/api/share/${secret}/files/file-1`), ctx({ secret, fileId: 'file-1' }))
      expect(res.status).toBe(404)
      fetchMock.mockRestore()
    })
  })
})
