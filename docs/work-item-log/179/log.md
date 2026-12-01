# Log for #179 Share an agent as a sharable URL

Short entries, newest last, written with `xians-dlc log --title "..."`. What was done, decided and verified, so
the next session can continue without re-reading everything. Clarifications that leave the acceptance criteria
unchanged go here too.

## 2026-11-28 11:07 Studio findings for the plan, and CR3

Mapped the Studio code for the plan. CR3 (tenant id on resolve) came out of this and is waiting for the spec sign-off in both repositories.

- Share visitors cannot use the existing messaging routes. `withTenantFromSession` needs the tenant cookie and a tenant membership (`src/lib/api/with-tenant.ts:171` and `:180`). The plan adds a `withShareVisit` wrapper and `/api/share/[secret]/...` routes for history, send, listen, and files. The tenant comes from resolve on Studio's server. It is cached briefly by secret and email, and the platform still checks `X-Share-Secret` on every call.
- `scripts/check-route-auth.mjs` lists the approved wrappers, so the new wrapper is added to its auth and attribution lists.
- Unauthenticated visits: add `/share/:path*` to the `middleware.ts` matcher. `withAuth` then sends the visitor to `/login` with a `callbackUrl`. The login page (`src/app/(auth)/login/page.tsx:31`) and the sign-in form (`sign-in-form.tsx:67` and `:123`) have to honour a same-origin `/share/` callback instead of `/dashboard` or `/no-access`.
- Remembered sign-in: the `signIn` callback admits users with no tenant (`src/app/api/auth/[...nextauth]/route.ts:435`), and the session lasts 7 days (`:591`). No session change is needed.
- Light page: `src/app/share/[secret]/page.tsx` lives outside `(dashboard)`, so `getUserTenants` and the sidebar are skipped (`src/app/(dashboard)/layout.tsx:25`). The root layout still mounts the session, theme, favicon, and session-guard providers.
- Chat reuse: `ChatInterface` (`src/components/features/conversations/chat-interface.tsx:50`) with `disableFeedback`. `useMessageListener` hard-codes `/api/messaging/listen` (`src/hooks/use-message-listener.ts:209`), and file URLs hard-code `/api/messaging/files` (`src/app/(dashboard)/conversations/utils/index.ts:96`). Both need a base path.
- Owner UI: a new `share` slider type (`src/app/(dashboard)/agents/running/types.ts`) beside Configuration in `agent-actions-slider.tsx:284`. Studio routes `GET` and `PUT /api/agent-activations/[activationId]/share`, and `POST .../share/reset`, gated by `assertCanManageAgentAccess` (`src/app/api/agent-deployments/[agentId]/access/_guard.ts:21`).
- Opt-in header: `applyOnBehalfOfHeader` (`src/lib/xians/on-behalf-of.ts:57`) adds `X-Enforce-On-Behalf-Of: true` whenever a session user is in scope.

## 2026-11-28 11:45 Visitor topics and uploads

Clarification from the developer at the plan gate: "visitor should be able to create own threads(topics). visitor can upload files. An owner can share an inactive activation, and the visitor then sees that it's unavailable."

The acceptance criteria are unchanged. The Studio plan now has a share topics route and topic creation in the browser, which becomes real on the first send. The share send route forwards files to the platform's `/send/file` with the member limits. A visitor cannot delete a topic, because the server plan does not check the share on the delete-messages route. The server plan already checks the secret on `/topics` and `/send/file`, so it does not change.

## 2026-11-28 13:28 Review round 1 answered

Implementation is complete in Studio and the first review round is answered in ship.md. The review found that the share send route forwarded the visitor's access token to the agent, which is now removed, and asked for more tests, which are added: the share management routes, the Share panel, the login return and the listen route. The session is now checked before a share request body is read, the share page no longer loops for a session without an email, and the topic list works on phones. One finding is left for the developer: whether the email-domain audience should require a verified email when a deployment has not turned verification on.

## 2026-11-29 16:44 Share page conversation list restyled

The developer asked: "can we make its look consistent with chat gpt or claude modern user interfaces where the recent conversations (threads) are shown text lists than boxed?" This changes only the look, so the acceptance criteria stay as they are. The share page now uses its own ShareTopicList (src/app/share/[secret]/share-topic-list.tsx) instead of the dashboard TopicList, which the Conversations page keeps unchanged. It has a New chat button on top, keeps the default conversation pinned, and lists the rest as single-line titles, newest first, under Last 24 hours, Previous 7 days, Previous 30 days and Older. Each row has a hover menu for delete and a dot for unread messages. A sent message now moves its chat to the top. The plan named TopicList for this page, and this is the only difference. Four new tests pass.

## 2026-11-29 16:56 Collapsible conversation list and sign-out on the share page

The developer agreed to a collapsible conversation list and added: "also we need to let users sign out". Both change only the page and its controls, and AC15 still holds because signing out just ends the remembered session, so this is a clarification and not a change request.

On desktop the panel button in the header now collapses and reopens the list. The choice is kept in a `share-sidebar` cookie scoped to `/share`, which the server reads so the first render already matches (`src/app/share/[secret]/page.tsx`, `share-config.ts`). Below the `md` breakpoint the same button still opens the drawer. A New chat icon in the header shows when the list is hidden and opens it with the name field ready.

The header's right side is now an account menu with the visitor's email and Sign out. Sign out returns to the same share link, so the visitor goes through sign-in and lands back on the chat, possibly as another account. New tests are in `share-chat.test.tsx` and `share-page.test.tsx`, and the full suite passes with 572 tests.

## 2026-11-30 04:22 PR review round 1 answered

The developer asked: "check the review comments posted on github for both prs and fix what is appropriate to fix". All seven open threads on agent-studio#181 are in `pr-review.md` with a proposed decision.

Six are fixed. The share-management gate reads the activation and the user's access in parallel. `withShareVisit` logs only the error message and status. The topic grouping is memoized. New tests cover deleting a chat after confirmation, a role-default writer with no explicit level, and `ShareChat` sending, a refused send, a new chat's first message with its topic, and an inactive activation. The last closes the deferral from ship.md Round 2.

S1 (rate limiting the resolve path) is proposed as a follow-up issue, because the platform's Admin API has no limiter and sees all Studio calls from one address, so the limit would be a new Studio 429 behaviour. The full suite passes with 578 tests.

## 2026-11-30 08:28 Review round 1 shipped

The ship sign-off covered the review round 1 fixes. They are committed as 3058c28, pushed, and agent-studio#181 is updated. All seven review threads are replied to with the reasons recorded in pr-review.md and resolved.
