// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Message } from '@/types/conversation'
import { MessagesArea } from './messages-area'

vi.mock('next/image', () => ({
  default: ({ alt }: { alt?: string }) => <img alt={alt ?? ''} />,
}))

vi.mock('@/hooks/use-tenant', () => ({
  useTenant: () => ({
    currentTenant: { tenant: { name: 'Acme', metadata: {} } },
    currentTenantId: 'tenant-1',
    tenants: [],
    isLoading: false,
  }),
}))

const message: Message = {
  id: 'msg-1',
  content: 'Already on screen',
  role: 'user',
  timestamp: '2026-01-01T00:00:00.000Z',
}

const baseProps = {
  agentName: 'Support',
  topicName: 'General Discussions',
  isLoadingMessages: false,
  isLoadingMoreMessages: false,
  isTyping: false,
  onLoadMoreMessages: vi.fn(),
  messagesContainerRef: { current: null },
  messagesEndRef: { current: null },
}

describe('MessagesArea load earlier', () => {
  afterEach(() => {
    cleanup()
  })

  it('shows Load earlier messages when another page exists and the thread is empty', () => {
    render(
      <MessagesArea
        {...baseProps}
        messages={[]}
        hasMoreMessages
      />
    )
    expect(screen.getByRole('button', { name: 'Load earlier messages' })).toBeTruthy()
  })

  it('hides Load earlier messages when the history fits on one page', () => {
    render(
      <MessagesArea
        {...baseProps}
        messages={[message]}
        hasMoreMessages={false}
      />
    )
    expect(screen.queryByRole('button', { name: 'Load earlier messages' })).toBeNull()
  })
})
