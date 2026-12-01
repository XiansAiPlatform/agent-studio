// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { Sheet } from '@/components/ui/sheet'
import { SharePanel } from './agent-share-panel'
import type { Agent } from '../types'

vi.mock('@/lib/utils/error-handler', () => ({ showErrorToast: vi.fn(), showSuccessToast: vi.fn() }))

const agent = { id: 'act-1', name: 'prod', template: 'Bot' } as Agent

function respond(status: number, body: unknown = {}) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  )
}

function renderPanel() {
  return render(
    <Sheet open>
      <SharePanel agent={agent} />
    </Sheet>
  )
}

describe('SharePanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows the single share URL when sharing is on', async () => {
    const fetchMock = respond(200, {
      activationId: 'act-1',
      agentName: 'Bot',
      activationName: 'prod',
      audience: 'signed-in',
      domains: [],
      enabled: true,
      secret: 'AbCdEfGhIjKlMnOp_-12',
      updatedAt: null,
    })

    renderPanel()

    const input = (await screen.findByLabelText('Link')) as HTMLInputElement
    expect(input.value).toBe(`${window.location.origin}/share/AbCdEfGhIjKlMnOp_-12`)
    expect(fetchMock).toHaveBeenCalledWith('/api/agent-activations/act-1/share')
  })

  it('shows no link while sharing is off', async () => {
    respond(200, {
      activationId: 'act-1',
      agentName: 'Bot',
      activationName: 'prod',
      audience: 'signed-in',
      domains: [],
      enabled: false,
      secret: null,
      updatedAt: null,
    })

    renderPanel()

    await screen.findByLabelText('Share with a link')
    expect(screen.queryByLabelText('Link')).toBeNull()
  })

  it('says sharing is not available on an older server', async () => {
    respond(404)
    renderPanel()
    expect(await screen.findByText('Sharing is not available on this server.')).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('explains who may share when the user is not allowed', async () => {
    respond(403)
    renderPanel()
    await waitFor(() =>
      expect(screen.getByText('Only the agent owner or a Tenant Admin can share this agent.')).toBeTruthy()
    )
  })
})
