'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { signOut } from 'next-auth/react'
import { LogOut, PanelLeft, SquarePen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ChatInterface } from '@/components/features/conversations/chat-interface'
import type { FileUploadPayload } from '@/components/features/conversations/types'
import { useMessageListener } from '@/hooks/use-message-listener'
import {
  GENERAL_TOPIC_ID,
  getTopicParam,
  mapXiansMessageToMessage,
  mergeMessagesById,
} from '@/app/(dashboard)/conversations/utils'
import type { Conversation, Message, Topic } from '@/types/conversation'
import type { XiansMessage } from '@/lib/xians/types'
import { SHARE_MESSAGE_PAGE_SIZE, SHARE_SIDEBAR_COOKIE } from './share-config'
import { ShareTopicList } from './share-topic-list'

const DESKTOP_QUERY = '(min-width: 768px)'

interface ShareChatProps {
  secret: string
  agentName: string
  activationName: string
  active: boolean
  visitor: string
  initialTopics: Topic[]
  initialMessages: Message[]
  initialSidebarOpen: boolean
}

interface PageState {
  page: number
  hasMore: boolean
  loaded: boolean
  loadingMore: boolean
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json()
    if (typeof body?.error === 'string') return body.error
  } catch {
    // No JSON body.
  }
  return fallback
}

/**
 * The chat for one shared activation. Every call goes to `/api/share/<secret>/...`,
 * which resolves the tenant, agent, and activation on the server.
 */
export function ShareChat({
  secret,
  agentName,
  activationName,
  active,
  visitor,
  initialTopics,
  initialMessages,
  initialSidebarOpen,
}: ShareChatProps) {
  const base = `/api/share/${secret}`
  const filesBase = `${base}/files`

  const [topics, setTopics] = useState<Topic[]>(() =>
    initialTopics.map((t) => (t.id === GENERAL_TOPIC_ID ? { ...t, messages: initialMessages } : t))
  )
  const [pages, setPages] = useState<Record<string, PageState>>(() => ({
    [GENERAL_TOPIC_ID]: {
      page: 1,
      hasMore: initialMessages.length >= SHARE_MESSAGE_PAGE_SIZE,
      loaded: true,
      loadingMore: false,
    },
  }))
  const [selectedTopicId, setSelectedTopicId] = useState(GENERAL_TOPIC_ID)
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const selectedRef = useRef(selectedTopicId)
  useEffect(() => {
    selectedRef.current = selectedTopicId
  }, [selectedTopicId])

  const setTopicMessages = useCallback((topicId: string, update: (messages: Message[]) => Message[]) => {
    setTopics((prev) => prev.map((t) => (t.id === topicId ? { ...t, messages: update(t.messages) } : t)))
  }, [])

  const fetchPage = useCallback(
    async (topicId: string, page: number): Promise<Message[] | null> => {
      const query = new URLSearchParams({
        topic: getTopicParam(topicId),
        page: String(page),
        pageSize: String(SHARE_MESSAGE_PAGE_SIZE),
        sortOrder: 'desc',
      })
      const response = await fetch(`${base}/history?${query.toString()}`)
      if (!response.ok) return null
      const rows = (await response.json()) as XiansMessage[]
      return Array.isArray(rows) ? rows.map((row) => mapXiansMessageToMessage(row, filesBase)).reverse() : []
    },
    [base, filesBase]
  )

  const selectTopic = useCallback(
    async (topicId: string) => {
      setSelectedTopicId(topicId)
      setUnreadCounts((prev) => ({ ...prev, [topicId]: 0 }))
      if (pages[topicId]?.loaded) return

      const messages = await fetchPage(topicId, 1)
      if (messages === null) {
        toast.error('Could not load this conversation.')
        return
      }
      setTopicMessages(topicId, (existing) => mergeMessagesById(existing, messages))
      setPages((prev) => ({
        ...prev,
        [topicId]: { page: 1, hasMore: messages.length >= SHARE_MESSAGE_PAGE_SIZE, loaded: true, loadingMore: false },
      }))
    },
    [pages, fetchPage, setTopicMessages]
  )

  const loadMore = useCallback(async () => {
    const topicId = selectedTopicId
    const state = pages[topicId]
    if (!state?.hasMore || state.loadingMore) return
    setPages((prev) => ({ ...prev, [topicId]: { ...state, loadingMore: true } }))
    const older = await fetchPage(topicId, state.page + 1)
    setPages((prev) => ({
      ...prev,
      [topicId]: {
        page: older ? state.page + 1 : state.page,
        hasMore: older ? older.length >= SHARE_MESSAGE_PAGE_SIZE : state.hasMore,
        loaded: true,
        loadingMore: false,
      },
    }))
    if (older) setTopicMessages(topicId, (existing) => mergeMessagesById(older, existing))
  }, [selectedTopicId, pages, fetchPage, setTopicMessages])

  const handleIncoming = useCallback(
    (row: XiansMessage) => {
      if (row.direction !== 'Outgoing') return
      const message = mapXiansMessageToMessage(row, filesBase)
      const topicId = row.scope ?? GENERAL_TOPIC_ID
      setTopics((prev) => {
        const known = prev.some((t) => t.id === topicId)
        const list = known
          ? prev
          : [...prev, { id: topicId, name: topicId, createdAt: message.timestamp, status: 'active' as const, messages: [] }]
        return list.map((t) =>
          t.id === topicId && !t.messages.some((m) => m.id === message.id)
            ? { ...t, messages: [...t.messages, message], lastMessageAt: message.timestamp }
            : t
        )
      })
      const type = (row.messageType ?? 'Chat').toLowerCase()
      if ((type === 'chat' || type === 'file') && topicId !== selectedRef.current) {
        setUnreadCounts((prev) => ({ ...prev, [topicId]: (prev[topicId] ?? 0) + 1 }))
      }
    },
    [filesBase]
  )

  // The stream does not replay what arrived while it was down, so the open
  // topic is refreshed from history.
  const handleReconnect = useCallback(async () => {
    const topicId = selectedRef.current
    const latest = await fetchPage(topicId, 1)
    if (latest !== null) setTopicMessages(topicId, (existing) => mergeMessagesById(existing, latest))
  }, [fetchPage, setTopicMessages])

  const { ensureConnected } = useMessageListener({
    tenantId: null,
    agentName,
    activationName,
    workflowType: null,
    enabled: active,
    listenPath: `${base}/listen`,
    onMessage: handleIncoming,
    onReconnect: handleReconnect,
  })

  const handleSend = useCallback(
    async (content: string, topicId: string, files?: FileUploadPayload[]) => {
      const hasFiles = !!files && files.length > 0
      if (!content.trim() && !hasFiles) return
      ensureConnected()

      const topic = topicId === GENERAL_TOPIC_ID ? undefined : topicId
      const body = hasFiles
        ? {
            type: 'File',
            text: content,
            topic,
            data: {
              files: files!.map((f) => ({
                content: f.base64,
                fileName: f.fileName,
                contentType: f.contentType,
                ...(f.fileSize != null && { fileSize: f.fileSize }),
              })),
            },
          }
        : { text: content, topic }

      const response = await fetch(`${base}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        toast.error('Message not sent', { description: await errorMessage(response, 'Please try again.') })
        return
      }

      const sent: Message = {
        id: `temp-${Date.now()}`,
        content,
        role: 'user',
        timestamp: new Date().toISOString(),
        status: 'delivered',
        ...(hasFiles && {
          attachments: files!.map((f, i) => ({ type: 'file' as const, id: `file-${Date.now()}-${i}`, name: f.fileName })),
        }),
      }
      setTopics((prev) =>
        prev.map((t) =>
          t.id === topicId ? { ...t, messages: [...t.messages, sent], lastMessageAt: sent.timestamp } : t
        )
      )
    },
    [base, ensureConnected]
  )

  const handleCreateTopic = useCallback((name: string) => {
    setTopics((prev) => {
      if (prev.some((t) => t.id === name)) return prev
      const created: Topic = {
        id: name,
        name,
        createdAt: new Date().toISOString(),
        status: 'active',
        messages: [],
        isDefault: false,
        messageCount: 0,
        lastMessageAt: new Date().toISOString(),
      }
      const at = prev.findIndex((t) => t.isDefault) + 1
      return [...prev.slice(0, at), created, ...prev.slice(at)]
    })
    setPages((prev) => ({ ...prev, [name]: { page: 1, hasMore: false, loaded: true, loadingMore: false } }))
    setSelectedTopicId(name)
    setTimeout(() => inputRef.current?.focus(), 100)
  }, [])

  const handleDeleteTopic = useCallback(
    async (topicId: string) => {
      const query = new URLSearchParams({ topic: getTopicParam(topicId) })
      const response = await fetch(`${base}/messages?${query.toString()}`, { method: 'DELETE' })
      if (!response.ok) {
        toast.error('Could not delete this conversation', {
          description: await errorMessage(response, 'Please try again.'),
        })
        return
      }
      setTopics((prev) =>
        topicId === GENERAL_TOPIC_ID
          ? prev.map((t) => (t.id === topicId ? { ...t, messages: [], messageCount: 0 } : t))
          : prev.filter((t) => t.id !== topicId)
      )
      setPages((prev) => {
        const next = { ...prev }
        delete next[topicId]
        if (topicId === GENERAL_TOPIC_ID) next[topicId] = { page: 1, hasMore: false, loaded: true, loadingMore: false }
        return next
      })
      if (selectedRef.current === topicId) setSelectedTopicId(GENERAL_TOPIC_ID)
    },
    [base]
  )

  const conversation = useMemo<Conversation>(
    () => ({
      id: `share-${agentName}-${activationName}`,
      tenantId: '',
      user: { id: visitor, name: 'You' },
      agent: { id: agentName, name: agentName, status: active ? 'online' : 'offline' },
      startTime: '',
      lastActivity: '',
      status: active ? 'active' : 'inactive',
      topics,
    }),
    [agentName, activationName, visitor, active, topics]
  )

  const pageState = pages[selectedTopicId]
  const [topicsOpen, setTopicsOpen] = useState(false)
  const selectTopicMobile = useCallback(
    (topicId: string) => {
      selectTopic(topicId)
      setTopicsOpen(false)
    },
    [selectTopic]
  )
  const createTopicMobile = useCallback(
    (name: string) => {
      handleCreateTopic(name)
      setTopicsOpen(false)
    },
    [handleCreateTopic]
  )

  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen)
  const [creating, setCreating] = useState(false)
  const showSidebar = useCallback((open: boolean) => {
    setSidebarOpen(open)
    document.cookie = `${SHARE_SIDEBAR_COOKIE}=${open ? 'open' : 'closed'}; path=/share; max-age=31536000; samesite=lax`
  }, [])
  // One button: the drawer below the md breakpoint, the collapsible sidebar above it.
  const toggleConversations = useCallback(() => {
    if (window.matchMedia(DESKTOP_QUERY).matches) showSidebar(!sidebarOpen)
    else setTopicsOpen(true)
  }, [sidebarOpen, showSidebar])
  const startNewChat = useCallback(() => {
    if (window.matchMedia(DESKTOP_QUERY).matches) showSidebar(true)
    else setTopicsOpen(true)
    setCreating(true)
  }, [showSidebar])

  const headerButton =
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground'

  return (
    <div className="flex h-screen flex-col bg-background">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border/60 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleConversations}
            className={headerButton}
            aria-label="Show or hide conversations"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          {active && (
            <button
              type="button"
              onClick={startNewChat}
              className={cn(headerButton, sidebarOpen && 'md:hidden')}
              aria-label="New chat"
            >
              <SquarePen className="h-4 w-4" />
            </button>
          )}
          <div className="ml-1 min-w-0">
            <h1 className="truncate text-base font-semibold">{agentName}</h1>
            <p className="truncate text-xs text-muted-foreground">{activationName}</p>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold uppercase text-primary transition-colors hover:bg-primary/20"
            >
              {visitor.charAt(0)}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="font-normal">
              <span className="block text-xs text-muted-foreground">Signed in as</span>
              <span className="block truncate text-sm">{visitor}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {/* Back to this link, so the next sign-in, or another account, lands on this chat. */}
            <DropdownMenuItem onClick={() => signOut({ callbackUrl: `/share/${secret}` })}>
              <LogOut className="h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {!active && (
        <div role="status" className="shrink-0 border-b border-border/60 bg-muted/40 px-4 py-2 text-center text-sm text-muted-foreground">
          This agent is not available right now. You can come back to this link later.
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <aside
          aria-label="Conversation list"
          inert={!sidebarOpen}
          className={cn(
            'hidden shrink-0 overflow-hidden bg-muted/30 transition-[width] duration-200 md:flex md:flex-col',
            sidebarOpen ? 'w-64 border-r border-border/40' : 'w-0'
          )}
        >
          <div className="flex h-full w-64 flex-col">
            <ShareTopicList
              topics={topics}
              selectedTopicId={selectedTopicId}
              onSelectTopic={selectTopic}
              onCreateTopic={active ? handleCreateTopic : undefined}
              onDeleteTopic={active ? handleDeleteTopic : undefined}
              unreadCounts={unreadCounts}
              creating={creating}
              onCreatingChange={setCreating}
            />
          </div>
        </aside>
        <Sheet open={topicsOpen} onOpenChange={setTopicsOpen}>
          <SheetContent side="left" className="flex w-[85%] max-w-[360px] flex-col p-0 md:hidden">
            <SheetTitle className="sr-only">Conversations</SheetTitle>
            <ShareTopicList
              topics={topics}
              selectedTopicId={selectedTopicId}
              onSelectTopic={selectTopicMobile}
              onCreateTopic={active ? createTopicMobile : undefined}
              onDeleteTopic={active ? handleDeleteTopic : undefined}
              unreadCounts={unreadCounts}
              creating={creating}
              onCreatingChange={setCreating}
            />
          </SheetContent>
        </Sheet>
        <main className="min-w-0 flex-1">
          <ChatInterface
            conversation={conversation}
            selectedTopicId={selectedTopicId}
            onSendMessage={handleSend}
            allowFileUpload
            isLoadingMessages={!pageState?.loaded}
            onLoadMoreMessages={loadMore}
            isLoadingMoreMessages={pageState?.loadingMore ?? false}
            hasMoreMessages={pageState?.hasMore ?? false}
            activationName={activationName}
            hideHeader
            isActivationActive={active}
            inputRef={inputRef}
            disableFeedback
          />
        </main>
      </div>
    </div>
  )
}
