export type HistoryLoadState = {
  scope: string;
  loadedTopicIds: Set<string>;
  requestToken: number;
};

/**
 * Decide whether a topic still needs its first history page.
 * A new activation, workflow, tenant, or view-as participant is a new scope:
 * the previous topic cache does not count, and in-flight responses from the
 * old scope are ignored because their token no longer matches.
 */
export function claimTopicHistoryLoad(
  state: HistoryLoadState,
  scope: string,
  topicId: string,
  force: boolean
): { state: HistoryLoadState; fetch: boolean; token: number } {
  let requestToken = state.requestToken;
  let loadedTopicIds = state.loadedTopicIds;
  if (state.scope !== scope) {
    requestToken += 1;
    loadedTopicIds = new Set();
  }

  if (!force && loadedTopicIds.has(topicId)) {
    return {
      state: { scope, loadedTopicIds, requestToken },
      fetch: false,
      token: requestToken,
    };
  }

  const nextIds = new Set(loadedTopicIds);
  nextIds.add(topicId);
  return {
    state: { scope, loadedTopicIds: nextIds, requestToken },
    fetch: true,
    token: requestToken,
  };
}

/** Mark topics as not loaded, so the next time one is selected its first page is fetched again. */
export function forgetTopicHistoryLoad(
  state: HistoryLoadState,
  topicIds: string[]
): HistoryLoadState {
  const loadedTopicIds = new Set(state.loadedTopicIds);
  for (const topicId of topicIds) {
    loadedTopicIds.delete(topicId);
  }
  return { ...state, loadedTopicIds };
}
