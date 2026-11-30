<!-- Committed to the repo and kept for audit. Never paste secrets, tenant data or personal data; describe them
     instead. Guidance sits in comments; the agent writes under the headings and leaves no {{placeholder}} behind.
     Follow the "Writing" rule in AGENTS.md. Signing this file is the developer's consent to the hand-off below. -->
# Ship for #182 Conversation history is empty until a message is sent

**Profile:** light · **Spec:** spec.md · **Written:** 2026-11-30

## Summary

Opening an agent conversation now keeps the history page when it arrives before the topic list has created the thread, and shows it as soon as that list is ready. "Load earlier messages" appears whenever that page is full, including when nothing is on screen yet. Switching activation or workflow fetches history again instead of treating the previous cache as already loaded. The regression tests failed before the change and pass after it, and the typecheck is clean.

## Verification
| Check | Command | Result |
|---|---|---|
| Regression before the fix | `npx vitest run src/app/(dashboard)/conversations/utils/history-load.test.ts src/app/(dashboard)/conversations/hooks/use-conversation-state.test.tsx src/components/features/conversations/messages-area.test.tsx` | Failed, as expected. The history helper was missing, the hook left the topic empty, and the load-earlier button was absent when the thread was empty. The short-history case already passed. |
| Regression after the fix | `npx vitest run "src/app/(dashboard)/conversations" "src/components/features/conversations"` | 7 files, 20 tests passed |
| Typecheck | `npx tsc --noEmit --pretty false --incremental false` | Clean |
| Round 2 regression before the fix | `npx vitest run src/app/(dashboard)/conversations/utils/history-load.test.ts` | Failed, as expected, because there was no way to mark a topic as not loaded |
| Round 2 after the fix | `npx vitest run "src/app/(dashboard)/conversations" "src/components/features/conversations"`, `npx tsc --noEmit`, `npx eslint` on the history helper files | 7 files, 21 tests passed. Typecheck and lint are clean |

Diff shown to the developer on: 2026-11-30

## Review rounds

### Round 1, 2026-11-30
**Verdict:** pass

| Lens | Finding | Severity | Resolution |
|---|---|---|---|
| Code quality | Clean. History that arrives early is held on the conversation hook and applied when the topic list creates the thread (`use-conversation-state.ts`). A scope change drops the previous "already loaded" mark before the fetch effect can skip (`history-load.ts`, `page.tsx`). | none | N/A |
| Performance | Clean. The hold is one page of messages per topic, and a later topic refresh drops the hold once those messages are visible so it is not reapplied over newer bubbles. | none | N/A |
| Security and tenancy | Clean. The history request is unchanged. The scope key includes the tenant, activation, workflow and view-as participant, so one participant's page is not treated as loaded for another. | none | N/A |
| Tests | Clean. AC1 and AC4 are the hook test, seen failing before the hold existed. AC2 and AC3 are the message-list test, and the empty-thread button case failed before the condition change. AC5 is the scope-claim test. | none | N/A |
| Temporal | Not applicable. Studio runs no workflows, and this change adds none. | none | N/A |

Done well: a response from a previous activation, or an older fetch of the same topic, is ignored because the scope token and the per-topic generation are checked before anything is written to the thread.

**Log check:** no secrets or personal data in the log folder.
**Scope check:** the diff matches the plan. The per-topic generation on the conversation page is the stale-response check named in the Tests risk row. Share chat's own loader is unchanged. The shared button now shows when another page exists even if the visible list is empty, which the impact table already called out.

### Round 2, 2026-11-30
**Verdict:** pass

| Lens | Finding | Severity | Resolution |
|---|---|---|---|
| Code quality | Deleting the open topic cleared the cached General Discussions history so it would be fetched again (`page.tsx:544`). The fetch effect now decides from its own loaded-topic record, which still listed General Discussions, so no fetch ran. The messages stayed on screen, but "Load earlier messages" disappeared and scrolling up did nothing. | medium | Fixed. `forgetTopicHistoryLoad` (`history-load.ts`) clears the deleted topic, and General Discussions when the page switches there, from that record. The delete handler also moves each topic's request counter forward so a reply still in flight for it is ignored. Test: "fetches General Discussions again after a topic delete forgets it". |
| Tests | AC5 is covered by the scope-claim helper test, not by the page effect, so a page that stopped calling the helper would not be caught. | low | Accepted. The page has no render harness, and the helper holds all of the decision. |
| Code quality | "Load earlier messages" can now appear on an empty thread above "Start a conversation by typing a message below". With the hook fix this state should be rare, and clicking still restores the first page from the cache. | low | Accepted as a fallback. |
| Code quality | `signoff.log` records the ship approval twice with the same time and hash. | low | Left as it is. The file is written only by the approval step, so the developer should check whether the approval ran twice. |
| Performance | Clean. Forgetting a topic is a small set copy, done only on delete. | none | N/A |
| Security and tenancy | Clean. No request or scope change. | none | N/A |
| Temporal | Not applicable. Studio runs no workflows. | none | N/A |

Done well: the fix keeps one source of truth for "already loaded" and does not go back to reading the stale `messageStates` snapshot that caused the activation-switch bug.

**Log check:** no secrets or personal data in the log folder.
**Scope check:** the diff stays inside the plan. Round 1 was written straight after implementing and missed the delete path, and Round 2 covers it.

## Hand-off
**Commit message:** `fix: refetch General Discussions after a topic delete #182`

**Files:**
- `src/app/(dashboard)/conversations/[agentName]/[activationName]/page.tsx`
- `src/app/(dashboard)/conversations/utils/history-load.ts`
- `src/app/(dashboard)/conversations/utils/history-load.test.ts`
- `docs/work-item-log/182/`

**PR title:** `fix: show conversation history when the page opens #182`

**PR body:**
Opening an agent conversation shows existing history even when that history arrives before the topic list. "Load earlier messages" shows whenever another page exists, without waiting for a new message. Changing activation or workflow loads that conversation's history instead of reusing the previous cache.

Test plan:
- Hook test: history applied after the topic list arrives, then a new message is appended
- Message list: the load-earlier button shows on an empty thread when another page exists, and stays hidden for a short history
- Scope claim: the same topic is fetched again after the activation changes
- Topic delete: General Discussions is fetched again after the open topic is deleted, so its "Load earlier messages" button comes back
- Manual: open a conversation that already has history and confirm the latest messages and, when there is more than one page, "Load earlier messages" are visible before sending anything

## Developer notes
