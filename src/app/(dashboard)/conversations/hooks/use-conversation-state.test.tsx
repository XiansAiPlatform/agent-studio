// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Message, Topic } from '@/types/conversation'
import { useConversationState } from './use-conversation-state'

const topic = (id: string): Topic => ({
  id,
  name: id === 'general-discussions' ? 'General Discussions' : id,
  createdAt: '2026-01-01T00:00:00.000Z',
  status: 'active',
  messages: [],
})

const earlier: Message = {
  id: 'earlier-1',
  content: 'Hello from history',
  role: 'agent',
  timestamp: '2026-01-01T00:00:00.000Z',
}

const sent: Message = {
  id: 'sent-1',
  content: 'A new message',
  role: 'user',
  timestamp: '2026-01-01T00:01:00.000Z',
}

describe('useConversationState history restore', () => {
  it('keeps history that arrives before the topic list, then appends a new message', () => {
    const { result, rerender } = renderHook(
      ({ topics }: { topics: Topic[] }) =>
        useConversationState({
          tenantId: 'tenant-1',
          agentName: 'agent',
          activationName: 'activation',
          workflowType: 'workflow',
          topics,
          selectedTopicId: 'general-discussions',
        }),
      { initialProps: { topics: [] as Topic[] } }
    )

    act(() => {
      result.current.updateTopicMessages('general-discussions', [earlier])
    })
    expect(result.current.conversation).toBeNull()

    rerender({ topics: [topic('general-discussions')] })

    expect(result.current.conversation?.topics[0]?.messages.map((message) => message.id)).toEqual([
      'earlier-1',
    ])

    act(() => {
      result.current.addMessageToTopic('general-discussions', sent)
    })

    expect(result.current.conversation?.topics[0]?.messages.map((message) => message.id)).toEqual([
      'earlier-1',
      'sent-1',
    ])
  })
})
