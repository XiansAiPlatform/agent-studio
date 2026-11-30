import { describe, expect, it } from 'vitest'
import {
  claimTopicHistoryLoad,
  forgetTopicHistoryLoad,
  type HistoryLoadState,
} from './history-load'

const empty = (): HistoryLoadState => ({
  scope: '',
  loadedTopicIds: new Set(),
  requestToken: 0,
})

describe('claimTopicHistoryLoad', () => {
  it('fetches a topic again after the activation scope changes', () => {
    const first = claimTopicHistoryLoad(empty(), 'tenant|agent|act-a|wf|', 'general-discussions', false)
    expect(first.fetch).toBe(true)

    const again = claimTopicHistoryLoad(first.state, 'tenant|agent|act-a|wf|', 'general-discussions', false)
    expect(again.fetch).toBe(false)

    const switched = claimTopicHistoryLoad(
      again.state,
      'tenant|agent|act-b|wf|',
      'general-discussions',
      false
    )
    expect(switched.fetch).toBe(true)
    expect(switched.token).not.toBe(first.token)
  })

  it('fetches General Discussions again after a topic delete forgets it', () => {
    const scope = 'tenant|agent|act-a|wf|'
    const general = claimTopicHistoryLoad(empty(), scope, 'general-discussions', false)
    const billing = claimTopicHistoryLoad(general.state, scope, 'billing', false)

    const forgotten = forgetTopicHistoryLoad(billing.state, ['billing', 'general-discussions'])
    const reopened = claimTopicHistoryLoad(forgotten, scope, 'general-discussions', false)

    expect(reopened.fetch).toBe(true)
    expect(reopened.token).toBe(general.token)
  })
})
