// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Topic } from '@/types/conversation'

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }))

vi.mock('next-auth/react', () => ({ signOut }))
vi.mock('@/hooks/use-message-listener', () => ({ useMessageListener: () => ({ ensureConnected: vi.fn() }) }))
vi.mock('@/components/features/conversations/chat-interface', () => ({ ChatInterface: () => null }))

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

function renderChat(initialSidebarOpen = true) {
  return render(
    <ShareChat
      secret="s1"
      agentName="Support Bot"
      activationName="prod"
      active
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
})
