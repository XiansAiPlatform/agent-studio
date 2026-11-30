// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import type { Topic } from '@/types/conversation'
import type { ChatInterface } from '@/components/features/conversations/chat-interface'

type ChatProps = ComponentProps<typeof ChatInterface>

const { signOut, toastError, chat } = vi.hoisted(() => ({
  signOut: vi.fn(),
  toastError: vi.fn(),
  chat: { props: null as unknown as ChatProps },
}))

vi.mock('next-auth/react', () => ({ signOut }))
vi.mock('sonner', () => ({ toast: { error: toastError } }))
vi.mock('@/hooks/use-message-listener', () => ({ useMessageListener: () => ({ ensureConnected: vi.fn() }) }))
vi.mock('@/components/features/conversations/chat-interface', () => ({
  ChatInterface: (props: ChatProps) => {
    chat.props = props
    return null
  },
}))

import { ShareChat } from './share-chat'

const GENERAL: Topic = {
  id: 'general-discussions',
  name: 'General Discussions',
  createdAt: '2026-11-01T00:00:00Z',
  status: 'active',
  messages: [],
  isDefault: true,
}

function setDesktop(desktop: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: desktop }) as unknown as typeof window.matchMedia
}

function renderChat(initialSidebarOpen = true, active = true) {
  return render(
    <ShareChat
      secret="s1"
      agentName="Support Bot"
      activationName="prod"
      active={active}
      visitor="visitor@example.com"
      initialTopics={[GENERAL]}
      initialMessages={[]}
      initialSidebarOpen={initialSidebarOpen}
    />
  )
}

function sidebar() {
  return screen.getByRole('complementary', { hidden: true })
}

describe('ShareChat', () => {
  beforeEach(() => {
    signOut.mockReset()
    // The cookie is scoped to /share, so it is only readable from there.
    window.history.pushState({}, '', '/share/s1')
    document.cookie = 'share-sidebar=; path=/share; max-age=0'
  })

  afterEach(() => {
    cleanup()
  })

  it('signs out back to the same share link', async () => {
    renderChat()
    const account = screen.getByRole('button', { name: 'Account' })
    fireEvent.pointerDown(account, { button: 0, ctrlKey: false })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/share/s1' })
  })

  it('collapses the sidebar on desktop and remembers it in a cookie', () => {
    setDesktop(true)
    renderChat()
    expect(sidebar().hasAttribute('inert')).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Show or hide conversations' }))

    expect(sidebar().hasAttribute('inert')).toBe(true)
    expect(document.cookie).toContain('share-sidebar=closed')
  })

  it('reopens a collapsed sidebar with the name field ready from New chat', () => {
    setDesktop(true)
    renderChat(false)
    expect(sidebar().hasAttribute('inert')).toBe(true)

    // The header button comes first; the list's own one is inside the collapsed sidebar.
    fireEvent.click(screen.getAllByRole('button', { name: 'New chat' })[0])

    expect(sidebar().hasAttribute('inert')).toBe(false)
    expect(screen.getByRole('textbox', { name: 'New chat name' })).not.toBeNull()
  })

  describe('sending', () => {
    function respond(status: number, body: unknown = {}) {
      return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
      )
    }

    function sentBody(fetchMock: ReturnType<typeof respond>) {
      const [url, init] = fetchMock.mock.calls[0]
      return { url, body: JSON.parse(String((init as RequestInit).body)) }
    }

    function send(text: string, topicId: string) {
      if (!chat.props.onSendMessage) throw new Error('ShareChat passed no onSendMessage')
      return act(() => chat.props.onSendMessage!(text, topicId))
    }

    function generalMessages() {
      return chat.props.conversation.topics.find((t) => t.id === GENERAL.id)!.messages
    }

    beforeEach(() => {
      vi.restoreAllMocks()
      toastError.mockReset()
      setDesktop(true)
    })

    it('posts text to the share send route and shows it in the chat', async () => {
      const fetchMock = respond(200)
      renderChat()

      await send('hello', GENERAL.id)

      expect(sentBody(fetchMock)).toEqual({ url: '/api/share/s1/send', body: { text: 'hello' } })
      expect(generalMessages().map((m) => m.content)).toEqual(['hello'])
    })

    it('shows the platform error and keeps the chat unchanged when a send is refused', async () => {
      respond(403, { error: 'This share link is not valid for you.' })
      renderChat()

      await send('hello', GENERAL.id)

      expect(toastError).toHaveBeenCalledWith('Message not sent', { description: 'This share link is not valid for you.' })
      expect(generalMessages()).toEqual([])
    })

    it('sends the first message of a new chat with its topic', async () => {
      const fetchMock = respond(200)
      renderChat()

      fireEvent.click(screen.getAllByRole('button', { name: 'New chat' })[0])
      const input = screen.getByRole('textbox', { name: 'New chat name' })
      fireEvent.change(input, { target: { value: 'Billing' } })
      fireEvent.keyDown(input, { key: 'Enter' })
      expect(chat.props.selectedTopicId).toBe('Billing')

      await send('invoice?', 'Billing')

      expect(sentBody(fetchMock).body).toEqual({ text: 'invoice?', topic: 'Billing' })
    })
  })

  it('shows an inactive activation as unavailable, with no way to start a chat', () => {
    renderChat(true, false)

    expect(screen.getByRole('status').textContent).toContain('This agent is not available right now')
    expect(screen.queryByRole('button', { name: 'New chat' })).toBeNull()
    expect(chat.props.isActivationActive).toBe(false)
  })
})
