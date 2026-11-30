'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { MoreHorizontal, SquarePen, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Topic } from '@/types/conversation'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface ShareTopicListProps {
  topics: Topic[]
  selectedTopicId: string
  onSelectTopic: (topicId: string) => void
  onCreateTopic?: (name: string) => void
  onDeleteTopic?: (topicId: string) => Promise<void>
  unreadCounts?: Record<string, number>
  /** Whether the new chat name field is open. The header's New chat button opens it too. */
  creating: boolean
  onCreatingChange: (creating: boolean) => void
}

const DAY_MS = 24 * 60 * 60 * 1000

// Buckets use elapsed time, not calendar days, so the server render and the
// browser agree whatever their time zones are.
const GROUPS = [
  { label: 'Last 24 hours', maxAgeMs: DAY_MS },
  { label: 'Previous 7 days', maxAgeMs: 7 * DAY_MS },
  { label: 'Previous 30 days', maxAgeMs: 30 * DAY_MS },
  { label: 'Older', maxAgeMs: Infinity },
]

function activityTime(topic: Topic): number {
  const time = Date.parse(topic.lastMessageAt || topic.createdAt)
  return Number.isNaN(time) ? 0 : time
}

function groupByRecency(topics: Topic[], now: number) {
  const sorted = [...topics].sort((a, b) => activityTime(b) - activityTime(a))
  return GROUPS.map(({ label, maxAgeMs }, i) => {
    const minAgeMs = i === 0 ? -Infinity : GROUPS[i - 1].maxAgeMs
    return {
      label,
      topics: sorted.filter((t) => {
        const age = now - activityTime(t)
        return age > minAgeMs && age <= maxAgeMs
      }),
    }
  }).filter((g) => g.topics.length > 0)
}

/**
 * The visitor's conversations as a plain text list, newest first, in the
 * style of ChatGPT and Claude. The default conversation stays pinned on top.
 */
export function ShareTopicList({
  topics,
  selectedTopicId,
  onSelectTopic,
  onCreateTopic,
  onDeleteTopic,
  unreadCounts = {},
  creating,
  onCreatingChange: setCreating,
}: ShareTopicListProps) {
  const [newName, setNewName] = useState('')
  const [toDelete, setToDelete] = useState<Topic | null>(null)
  const [deleting, setDeleting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  // Taken once per mount. A chat newer than this lands in the first group.
  const [now] = useState(() => Date.now())

  useEffect(() => {
    if (creating) inputRef.current?.focus()
  }, [creating])

  const pinned = useMemo(() => topics.filter((t) => t.isDefault), [topics])
  const groups = useMemo(
    () =>
      groupByRecency(
        topics.filter((t) => !t.isDefault),
        now
      ),
    [topics, now]
  )

  const finishCreate = () => {
    const name = newName.trim()
    if (name && onCreateTopic) onCreateTopic(name)
    setCreating(false)
    setNewName('')
  }

  const confirmDelete = async () => {
    if (!toDelete || !onDeleteTopic) return
    setDeleting(true)
    try {
      await onDeleteTopic(toDelete.id)
      setToDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  const renderRow = (topic: Topic) => {
    const selected = topic.id === selectedTopicId
    const unread = unreadCounts[topic.id] ?? 0
    return (
      <li key={topic.id} className="group/row relative">
        <button
          type="button"
          onClick={() => onSelectTopic(topic.id)}
          aria-current={selected ? 'page' : undefined}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors',
            onDeleteTopic && 'pr-9',
            selected ? 'bg-muted font-medium text-foreground' : 'text-foreground/80 hover:bg-muted/60'
          )}
        >
          <span className="min-w-0 flex-1 truncate">{topic.name}</span>
          {unread > 0 && (
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-primary group-hover/row:hidden"
              aria-label={`${unread} unread`}
            />
          )}
        </button>
        {onDeleteTopic && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Actions for ${topic.name}`}
                className={cn(
                  'absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground',
                  'opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/row:opacity-100 data-[state=open]:opacity-100',
                  selected && 'opacity-100'
                )}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-36">
              <DropdownMenuItem variant="destructive" onClick={() => setToDelete(topic)}>
                <Trash2 className="h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </li>
    )
  }

  return (
    <nav aria-label="Conversations" className="flex h-full flex-col">
      <div className="shrink-0 p-2">
        {onCreateTopic &&
          (creating ? (
            <input
              ref={inputRef}
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onBlur={() => !newName.trim() && setCreating(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  finishCreate()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  setCreating(false)
                  setNewName('')
                }
              }}
              placeholder="Name your chat, then press Enter"
              aria-label="New chat name"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary/60"
            />
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/60"
            >
              <SquarePen className="h-4 w-4" />
              New chat
            </button>
          ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {pinned.length > 0 && <ul className="space-y-0.5">{pinned.map(renderRow)}</ul>}
        {groups.map((group) => (
          <section key={group.label} className="mt-4">
            <h2 className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.label}</h2>
            <ul className="space-y-0.5">{group.topics.map(renderRow)}</ul>
          </section>
        ))}
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete chat?</AlertDialogTitle>
            <AlertDialogDescription>
              Your messages in &quot;{toDelete?.name}&quot; will be deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleting}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </nav>
  )
}
