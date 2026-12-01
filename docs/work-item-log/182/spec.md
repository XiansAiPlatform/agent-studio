<!-- Committed to the repo and kept for audit. Never paste secrets, tenant data or personal data (names, emails,
     phone numbers); describe them instead. Guidance sits in comments like this one; the agent writes under the
     headings and leaves no {{placeholder}} behind. Follow the "Writing" rule in AGENTS.md: plain, relaxed
     sentences, readable by someone who has not opened the code.
     Light profile: this one file carries the spec and the plan, and signing it unlocks code. -->
# Spec for #182 Conversation history is empty until a message is sent

**Type:** fix · **Profile:** light · **Issue:** XiansAiPlatform/agent-studio#182 · **Captured:** 2026-11-30

## Summary

Opening an agent conversation sometimes shows an empty thread even though that topic already has messages. The "Load earlier messages" button stays hidden until the user sends a new message. Afterwards the latest page of history is on screen as soon as the conversation opens, and the button is visible whenever another page exists, including when the thread on screen is still empty.

## From the issue, verbatim
When visiting an agent conversation, the message history is sometimes empty even though earlier messages exist. The "Load earlier messages" button does not appear until a new message is sent.

## Report

on agent studio when i visit the agent conversation, sometimes the 'load earlier messages' button does not appear until i send a message to the agent. we need to fix this as sometimes the message history is empty when loading the agent, however there are history messages available.

## In the developer's words

"on agent studio when i visit the agent conversation, sometimes the 'load earlier messages' button does not appear until i send a message to the agent. we need to fix this as sometimes the message history is empty when loading the agent, however there are history messages available."

## Questions
| Question | Proposed default | Developer |
|---|---|---|
| Is the fix limited to the conversation page in Studio? | Yes. The history API already returns the messages. The page drops them when they arrive before the topic list has created the conversation. Share links keep their own loader. | |
| When should "Load earlier messages" show if the thread on screen is empty? | Whenever the loaded page was full, so the user can reach history without sending a message first. A short history that fits on one page still hides the button. | |

## Assumptions
| Assumption | Status (confirmed or open) | Developer |
|---|---|---|
| This is one task on agent-studio, light profile. | open | |
| The empty thread is intermittent because the history request and the topic-list request race. Whichever finishes first decides whether the messages stick. | open | |

## Acceptance criteria

AC1. Given a topic that already has messages, when the history response arrives before the conversation state exists, then those messages are shown once the topic list is on screen, without sending a new message.

AC2. Given the first history page is full, when the conversation has finished loading, then "Load earlier messages" is visible even if the thread on screen is still empty.

AC3. Given the history fits on one page, when the conversation loads, then those messages are shown and "Load earlier messages" stays hidden.

AC4. Given history was restored by AC1, when the user sends a message, then the earlier messages stay on screen together with the new one.

AC5. Given the user opens a different activation or workflow, when its topic list is ready, then that activation's history is fetched again and shown. A previous activation's cached page does not count as already loaded.

**Out of scope**

- Changes to how the server stores or pages message history.
- The share-link page's own history loader.
- Changing the page size of the first history request.

## Docs consulted

- docs/glossary.md (Conversation and message, Studio)
- repos/agent-studio/src/app/(dashboard)/conversations/ARCHITECTURE.md (conversation page owns the thread)
- repos/agent-studio/AGENTS.md

## Gap analysis

The chat renders `conversation.topics[].messages`. The page also keeps a separate cache, `messageStates`, with the page cursor and `hasMore`. The button reads `hasMore` from that cache and the bubbles from the conversation.

On open, the page can select `general-discussions` as soon as the workflow is known (`page.tsx:586`). The history fetch then starts (`page.tsx:648`) while `useTopics` is still in flight and `conversation` is still null. `updateTopicMessages` returns the previous value unchanged when that value is null (`use-conversation-state.ts:162`), so the fetched messages are discarded. The cache is still written, including `hasMore: data.length === MESSAGE_PAGE_SIZE` (`page.tsx:730`). A later run of the fetch sees `messageStates[topic]` already set and returns (`page.tsx:666`), so nothing retries after the topic list arrives and the conversation is created with empty messages (`use-conversation-state.ts:46`).

The button is rendered only when `hasMoreMessages && messages.length > 0` (`messages-area.tsx:94`). An empty thread hides it. Sending a message appends one bubble and leaves `hasMore` as it was (`page.tsx:866`), so the button appears on the next paint. That matches the report.

The same skip also drops history when the activation or workflow changes. The effect reads `messageStates` from the render that started it, then a later effect clears the cache (`page.tsx:590`). The fetch has already decided the topic was loaded, so the new activation stays empty.

**Confidence:** high, **Assumed:** the history endpoint returns the rows and the client drops them, **Not verified:** a click-through in the running Studio

## Impact
| Affected | Effect | Severity | Mitigation | Traced by |
|---|---|---|---|---|
| Conversation page | History shows on open, and the load-earlier control no longer waits for a send | normal | AC1 to AC5 | unit tests below |
| Share chat | The shared message list shows "Load earlier messages" when another page exists, even if the visible list is empty | low | Same button rule; share's own fetch is unchanged | messages-area test |

## Change plan
| Category | Files | Change | Breaking | Risk | Rollback |
|---|---|---|---|---|---|
| Data model | Not applicable, no stored shape changes. | Not applicable, no stored shape changes. | no | none | revert the PR |
| Public contracts | Not applicable, the history request stays the same. | Not applicable, the history request stays the same. | no | none | revert the PR |
| Temporal workflows | Not applicable, Studio does not run workflows. | Not applicable, Studio does not run workflows. | no | none | revert the PR |
| Config and secrets | Not applicable, no configuration. | Not applicable, no configuration. | no | none | revert the PR |
| Security and tenancy | Not applicable, the page still loads history for the signed-in participant in the current tenant. | Not applicable, the page still loads history for the signed-in participant in the current tenant. | no | none | revert the PR |
| Tests | `use-conversation-state.test.tsx`, `messages-area.test.tsx` | Hold history that arrives before the conversation exists and apply it when the topic list arrives. Show "Load earlier messages" when another page exists. Ignore a stale "already loaded" cache when the activation or workflow changes. | no | A stale response from the previous activation could paint the wrong thread if the generation check is missed. | revert the PR |
| Docs | Not applicable, no setup or public contract change. | Not applicable, no setup or public contract change. | no | none | revert the PR |

## Diagrams

History is kept when it arrives before the conversation exists, then applied as soon as the topic list creates the thread. The hold and apply steps are the new part.

```mermaid
flowchart TD
  visit[Open conversation] --> fetch[Fetch the latest history page]
  fetch --> ready{Conversation exists for this activation?}
  ready -->|yes| show[Show the messages]
  ready -->|no| hold[Hold the fetched messages]
  hold --> topics[Topic list arrives]
  topics --> apply[Apply the held messages]
  apply --> show
  show --> more{Page was full?}
  more -->|yes| button[Show Load earlier messages]
  more -->|no| done[Leave the button hidden]
  class hold,apply changed
  classDef changed fill:#e8f5e9,stroke:#2e7d32
```

## Test cases
| Case | Covers | Type | Steps | Expected |
|---|---|---|---|---|
| History arrives before any topic list | AC1, AC4 | unit | Call the message update while topics are empty, then provide the topic list, then append a new message | The fetched messages appear on the topic, and the new message is added after them |
| Full page and an empty visible list | AC2 | unit | Render the message list with no bubbles and hasMore true | "Load earlier messages" is shown |
| Short history | AC3 | unit | Render the message list with messages and hasMore false | The button is absent |
| Activation change does not reuse the previous cache | AC5 | unit | Mark a topic loaded, change the activation scope, and ask whether that topic should fetch again | The topic is fetched again |

## Definition of done
- [ ] Every acceptance criterion is covered by a test
- [ ] Docs updated where behaviour, setup or a public contract changed
- [ ] Review rounds in ship.md resolved
- [ ] PR opened and linked to the issue

## Change requests
None yet.

## Developer notes
