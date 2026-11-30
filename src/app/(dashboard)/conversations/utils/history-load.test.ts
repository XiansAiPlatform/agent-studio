import { describe, expect, it } from 'vitest'
import { claimTopicHistoryLoad, type HistoryLoadState } from './history-load'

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
})
