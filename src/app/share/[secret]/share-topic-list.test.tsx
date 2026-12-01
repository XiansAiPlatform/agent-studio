// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState, type ComponentProps } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Topic } from '@/types/conversation'
import { ShareTopicList } from './share-topic-list'

type ListProps = Omit<ComponentProps<typeof ShareTopicList>, 'creating' | 'onCreatingChange'>

function List(props: ListProps) {
  const [creating, setCreating] = useState(false)
  return <ShareTopicList {...props} creating={creating} onCreatingChange={setCreating} />
}

const HOUR = 60 * 60 * 1000

function topic(id: string, hoursAgo: number, extra: Partial<Topic> = {}): Topic {
  const at = new Date(Date.now() - hoursAgo * HOUR).toISOString()
  return { id, name: id, createdAt: at, lastMessageAt: at, status: 'active', messages: [], ...extra }
}

const TOPICS = [
  topic('General', 500, { isDefault: true }),
  topic('Old one', 24 * 40),
  topic('This week', 48),
  topic('Earlier today', 5),
  topic('Just now', 0.1),
]

describe('ShareTopicList', () => {
  afterEach(() => {
    cleanup()
  })

  it('pins the default chat and groups the rest newest first', () => {
    render(<List topics={TOPICS} selectedTopicId="General" onSelectTopic={vi.fn()} />)

    const rows = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual(['General', 'Just now', 'Earlier today', 'This week', 'Old one'])
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual([
      'Last 24 hours',
      'Previous 7 days',
      'Older',
    ])
    expect(screen.getByRole('button', { name: 'General' }).getAttribute('aria-current')).toBe('page')
  })

  it('creates a named chat from New chat', () => {
    const onCreate = vi.fn()
    render(<List topics={TOPICS} selectedTopicId="General" onSelectTopic={vi.fn()} onCreateTopic={onCreate} />)

    fireEvent.click(screen.getByRole('button', { name: 'New chat' }))
    const input = screen.getByRole('textbox', { name: 'New chat name' })
    fireEvent.change(input, { target: { value: '  Billing ' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onCreate).toHaveBeenCalledWith('Billing')
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('hides New chat and row actions when the handlers are absent', () => {
    render(<List topics={TOPICS} selectedTopicId="General" onSelectTopic={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'New chat' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Actions for/ })).toBeNull()
  })

  it('deletes a chat only after confirming', async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined)
    render(<List topics={TOPICS} selectedTopicId="General" onSelectTopic={vi.fn()} onDeleteTopic={onDelete} />)

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Actions for Just now' }), { button: 0, ctrlKey: false })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    expect(onDelete).not.toHaveBeenCalled()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith('Just now'))
  })

  it('marks unread chats and selects on click', () => {
    const onSelect = vi.fn()
    render(
      <List
        topics={TOPICS}
        selectedTopicId="General"
        onSelectTopic={onSelect}
        unreadCounts={{ 'This week': 3 }}
      />
    )
    const row = screen.getByRole('button', { name: /This week/ })
    expect(within(row).queryByLabelText('3 unread')).not.toBeNull()
    fireEvent.click(row)
    expect(onSelect).toHaveBeenCalledWith('This week')
  })
})
