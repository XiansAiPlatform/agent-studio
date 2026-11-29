import type { Metadata } from 'next'
import { getServerSession } from 'next-auth'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { authOptions } from '@/app/api/auth/[...nextauth]/route'
import { runWithSessionOnBehalfOf } from '@/lib/xians/on-behalf-of'
import { createXiansClient } from '@/lib/xians/client'
import { isShareSecret, resolveShareFor, shareHeaders, shareMessagingPath } from '@/lib/api/with-share'
import { mapXiansMessageToMessage, mapXiansTopics } from '@/app/(dashboard)/conversations/utils'
import type { XiansMessage, XiansTopicsResponse } from '@/lib/xians/types'
import type { Message, Topic } from '@/types/conversation'
import { ShareChat } from './share-chat'
import { SHARE_MESSAGE_PAGE_SIZE, SHARE_SIDEBAR_COOKIE } from './share-config'
import { ShareUnavailable } from './share-unavailable'

export const metadata: Metadata = {
  title: 'Shared agent',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

interface FirstPage {
  topics: Topic[]
  messages: Message[]
}

/** The first page of topics and the latest messages of the default topic, in parallel. */
async function loadFirstPage(
  share: NonNullable<Awaited<ReturnType<typeof resolveShareFor>>>,
  visitor: string,
  secret: string
): Promise<FirstPage> {
  const client = createXiansClient()
  const options = { headers: shareHeaders(secret) }
  const [topicsResult, historyResult] = await Promise.allSettled([
    client.get<XiansTopicsResponse>(shareMessagingPath(share, visitor, 'topics', { page: '1', pageSize: '20' }), options),
    client.get<XiansMessage[]>(
      shareMessagingPath(share, visitor, 'history', { page: '1', pageSize: String(SHARE_MESSAGE_PAGE_SIZE), sortOrder: 'desc' }),
      options
    ),
  ])

  const filesBase = `/api/share/${secret}/files`
  return {
    topics: mapXiansTopics(topicsResult.status === 'fulfilled' ? topicsResult.value.topics ?? [] : []),
    messages:
      historyResult.status === 'fulfilled' && Array.isArray(historyResult.value)
        ? historyResult.value.map((row) => mapXiansMessageToMessage(row, filesBase)).reverse()
        : [],
  }
}

export default async function SharePage({ params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params
  const session = await getServerSession(authOptions)
  const visitor = session?.user?.email

  if (!session) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/share/${secret}`)}`)
  }
  // The login page sends a signed-in user straight back here, so redirecting
  // a session that has no email would loop.
  if (!visitor || !isShareSecret(secret)) {
    return <ShareUnavailable />
  }

  const result = await runWithSessionOnBehalfOf(session, async () => {
    const share = await resolveShareFor(secret, visitor)
    if (!share) return null
    const firstPage = share.active ? await loadFirstPage(share, visitor, secret) : { topics: mapXiansTopics([]), messages: [] }
    return { share, firstPage }
  })

  if (!result) {
    return <ShareUnavailable />
  }

  const sidebarOpen = (await cookies()).get(SHARE_SIDEBAR_COOKIE)?.value !== 'closed'

  return (
    <ShareChat
      secret={secret}
      agentName={result.share.agentName}
      activationName={result.share.activationName}
      active={result.share.active}
      visitor={visitor}
      initialTopics={result.firstPage.topics}
      initialMessages={result.firstPage.messages}
      initialSidebarOpen={sidebarOpen}
    />
  )
}
