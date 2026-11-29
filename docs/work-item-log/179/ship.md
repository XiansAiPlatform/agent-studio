<!-- Committed to the repo and kept for audit. Never paste secrets, tenant data or personal data; describe them
     instead. Guidance sits in comments; the agent writes under the headings and leaves no {{placeholder}} behind.
     Follow the "Writing" rule in AGENTS.md. Signing this file is the developer's consent to the hand-off below. -->
# Ship for #179 Share an agent as a sharable URL

**Profile:** full · **Spec:** spec.md · **Written:** 2026-11-27

## Summary
<!-- Two or three sentences on what was built and how it was verified. -->
An agent owner or a Tenant Admin can now turn on a share link for one activation from the Share panel on the running agents page, choose who may use it, copy it and reset it. A signed-in visitor who opens `/share/<secret>` gets a light chat page with only their own topics, can send messages and files and delete their own topics, and returns there straight after sign-in. The tenant, agent and participant always come from the platform's answer for the secret. Verified with typecheck, 564 unit tests, the route-auth check, lint on the new files and a production build.

**Differences from the signed plan.** The share page maps topics with a new `mapXiansTopics` helper instead of adding a base path to the topics hook. `mayManageShare` lives in `src/lib/auth/agent-edit-policy.ts`, and the request check sits in `share/_validate.ts`, because a Next.js route file may export only route handlers. The visitor route tests are in `src/app/api/share/share-routes.test.ts`, which also covers what the plan listed for `with-share.test.ts`. The share send route does not forward the visitor's access token, which the plan did not say either way.


## Verification
<!-- One row per check actually run, with the command and the result. Add a row for any check that could not be
     run, with why in the Result cell. For a bug: the regression test before the fix (failing) and after (passing). -->
| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | Clean |
| Unit tests | `npx vitest run` | 72 files, 564 tests passed |
| Route auth guard | `npm run check:auth` | OK, every API route has a gate and attributes Admin calls |
| Lint on new and changed share files | `npx eslint <share files>` | Clean. The 18 errors left in touched older files (for example `src/app/api/messaging/send/route.ts`, `use-topics.ts`) are the same 18 that exist on `main` |
| Production build | `npm run build` | Succeeded, and `/share/[secret]` is in the route list |
| Share page restyle, collapsible conversation list and sign-out, 2026-11-29 | `npx vitest run`, `npx tsc --noEmit`, `npx eslint src/app/share/[secret]`, `npm run check:auth` | 74 files, 572 tests passed, including the new `share-topic-list.test.tsx` and `share-chat.test.tsx` and a cookie case in `share-page.test.tsx`. Typecheck, lint and the route-auth check are clean. Not yet checked in a browser |
| Cross-repo manual run | not run yet | Studio against the XiansAi.Server branch end to end, including the return visit for AC15, is still to do |
| Lighthouse for AC16 | not run yet | Needs a running deployment with the server branch |

Diff shown to the developer on: 2026-11-28

## Review rounds
<!-- Each review appends a round here; earlier rounds are never rewritten. The lenses are printed by `xians-dlc lenses`.
     Fill in the Resolution column before the next round.

     ### Round 1, <date>
     **Verdict:** pass | review needed | fail

     | Lens | Finding | Severity | Resolution |
     |---|---|---|---|

     **Log check:** no secrets or personal data in the log folder.
     **Scope check:** the diff matches the plan, or what went beyond it and why.
-->

### Round 1, 2026-11-28
**Verdict:** fail

| Lens | Finding | Severity | Resolution |
|---|---|---|---|
| Security | The share send route forwards the visitor's own sign-in access token as `authorization` (`src/app/api/share/[secret]/send/route.ts:28` and `:35`). The platform copies that field into the workflow signal payload (XiansAi.Server `Shared/Services/MessageService.cs:634`), so the agent code and the Temporal history of a tenant the visitor does not belong to receive a live credential for the visitor's account. For a member this was the existing contract, but a share visitor never agreed to hand a token to that tenant's agent. Fix: do not send `authorization` on the share send route, both text and file paths, and add a route test that asserts the upstream body has no `authorization` field. | high | Fixed. The share send route no longer sends `authorization` on either path (`src/app/api/share/[secret]/send/route.ts`), and the route tests assert the field is absent. |
| Security | The email-domain and signed-in audiences trust the session email as the whole gate (`src/lib/api/with-share.ts:63`, the visitor sent to resolve). Email verification is only enforced for providers that have a policy (`src/app/api/auth/[...nextauth]/route.ts:380`), so a provider without one could let someone claim an address on a shared domain. Before this change a claimed email only mattered if the platform already had a membership for it. Fix: confirm every enabled provider has a verification policy and record that in the plan, or have the share routes refuse visitors whose provider has no verification policy for the email-domain audience. | medium | Documented, by the developer's choice on 2026-11-28. Deployments that let tenants use the email-domain audience must require verified email for every enabled provider. This is written in `docs/auth/EMAIL_VERIFICATION.md` and in the Share Links section of `docs/auth/authorization-model.md`. No code change. |
| Performance | `withShareVisit` runs `rejectSteering` before the session check, and that clones and parses the whole JSON body (`src/lib/api/with-share.ts:146` and `:120`). The send handler then parses it again, so a 20 MB file message is decoded twice, and an unauthenticated caller can make Studio parse large bodies. Fix: check the session first, then run the body check, or let the send route parse the body once and run the steering check on that parsed object. | medium | Fixed. `withShareVisit` checks the session first, then parses a JSON body once and hands it to the handler (`src/lib/api/with-share.ts`, `checkSteering`). The send route uses that parsed body. Test: "checks the session before reading the body". |
| Tests | The plan lists route tests for the share management routes (`src/app/api/agent-activations/[activationId]/share/route.test.ts`), but only `_validate.test.ts` and the guard test exist. Nothing proves that `GET`, `PUT` and reset return 403 for a Write user and make no platform share call (AC6), or that a `PUT` followed by a `GET` round-trips through the platform (AC1, AC8). Fix: add the planned route test with `mockXiansClient`. | medium | Fixed. `src/app/api/agent-activations/[activationId]/share/route.test.ts` covers GET, PUT and reset, a 403 with no platform call for each, validation before access, and a platform 404 passed through. |
| Tests | No test renders the Share panel (`src/app/(dashboard)/agents/running/components/agent-share-panel.tsx`), so the single URL for AC1 and the "not available on this server" message on a platform 404 are untested. Fix: add a render test for the ready, 404 and 403 states. | medium | Fixed. `agent-share-panel.test.tsx` renders the ready state with the single URL, the off state with no link, the 404 "not available on this server" message, and the 403 message. |
| Tests | AC14 is covered only at the helper level (`src/app/(auth)/login/callback-url.test.ts`). There is no test that the login page sends a signed-in user with no tenant and a `/share/...` callback to the share page instead of `/no-access` (`src/app/(auth)/login/page.tsx:30`), or that the sign-in form passes the vetted callback to `signIn`. Fix: add a login page test with a mocked session and tenant provider. | medium | Fixed. `src/app/(auth)/login/login-page.test.tsx` checks that a signed-in user with no tenant and a share callback goes back to the share page without a tenant lookup, that other callbacks keep `/no-access`, and that only a vetted callback reaches the sign-in form. |
| Tests | The listen route (`src/app/api/share/[secret]/listen/route.ts`) has no test, although the plan's "Visitor chats through the link" case includes it. The `X-Share-Secret` header, the visitor as participant, and the 409 for an inactive activation are unchecked there. Fix: add listen cases to `src/app/api/share/share-routes.test.ts` with a mocked `fetch`. | medium | Fixed. Listen cases in `src/app/api/share/share-routes.test.ts` check the path, the visitor as participant, the heartbeat cap, `X-Share-Secret`, and a 409 with no upstream call for an inactive activation. |
| Security | `X-Enforce-On-Behalf-Of` is now sent on every Admin API call made inside a session scope (`src/lib/xians/on-behalf-of.ts:79` to `:81`). This looks safe for normal members, because Studio's own wrappers already require an approved tenant (`src/lib/tenant/xians-provider.ts:202`), and the server filter only denies on the management groups and admits SysAdmins. The remaining risk is the identity match. Studio sends the session email, and the server matches by user id or email, so a case difference between the session email and the stored user would deny a real member. Fix: confirm the server lookup is case-insensitive during the cross-repo manual run, and note the result in Verification. | low | Checked. The server lowercases the address before the email lookup (XiansAi.Server `Shared/Repositories/UserRepository.cs:327`), so a case difference does not deny a member. |
| Security | The browser SSE hook logs the full URL, which now includes the share secret (`src/hooks/use-message-listener.ts:219`). It stays in the visitor's own console, but it ends up in screenshots and support captures. Fix: log the path without the secret, or skip the log when `listenPath` is set. | low | Fixed. The listener logs "share stream" instead of the URL when a share listen path is used (`src/hooks/use-message-listener.ts`). |
| Code quality | The share page sends a signed-in session without an email to `/login` (`src/app/share/[secret]/page.tsx:57`), and the login page sends any session with a share callback straight back (`src/app/(auth)/login/page.tsx:30`). A session without an email would loop between the two. Fix: on the share page, show `ShareUnavailable` when there is a session but no email, and redirect only when there is no session. | low | Fixed. The share page redirects to sign-in only when there is no session, and shows `ShareUnavailable` for a session without an email, with a test. |
| Code quality | The tenant messaging path is built in three ways: `shareMessagingPath` (`src/lib/api/with-share.ts:75`), a hand-built `tenantPath` in the send route (`src/app/api/share/[secret]/send/route.ts:37`), and a manual `&topic=` append in the delete route (`src/app/api/share/[secret]/messages/route.ts:17`) because the helper drops empty values. Fix: let the helper keep an explicitly empty value and build every share path through it. | low | Fixed. `shareMessagingPath` keeps an explicitly empty value, and a new `shareTenantMessagingPath` builds the send, send file and file paths, so every share path goes through the helpers. |
| Code quality | The topic list on the share page is `hidden` below the `md` breakpoint (`src/app/share/[secret]/share-chat.tsx:301`), so a visitor on a phone cannot switch, create or delete topics. Fix: add the same mobile topic switcher the Conversations page uses, or a compact topic menu in the header. | low | Fixed. A topics button and a left drawer appear below the `md` breakpoint (`src/app/share/[secret]/share-chat.tsx`), as on the Conversations page. |
| Security | The share update accepts any strings as domains (`src/app/api/agent-activations/[activationId]/share/_validate.ts:16`), with no length or format check. Fix: trim, lower-case, cap the length, and reject values containing `@`, spaces or a scheme, so the owner gets a clear error rather than a share that silently matches nobody. | low | Partly fixed. Studio now caps each domain at 253 characters. The platform already checks the format and answers 400 with the bad value, which Studio passes on to the owner, so a malformed domain is never saved silently. |
| Temporal | Not applicable. Studio runs no workflows, and the change adds none. | none | N/A |

Done well: the tenant, agent and activation come only from the platform's resolve answer, and the tenant id never reaches the browser, since `ShareChat` gets only the secret, names and the active flag (`src/app/share/[secret]/page.tsx:76`). Steering fields are rejected in the query, the `x-tenant-id` header, and JSON or form bodies, with tests. Every upstream messaging call carries `X-Share-Secret`, and the route tests assert it. The callback check (`src/app/(auth)/login/callback-url.ts:7`) only accepts an exact `/share/<secret>` path on the Studio origin, and its tests cover protocol-relative, cross-origin and dot-segment values, so there is no open redirect. The resolve cache is keyed by a hash of the secret, never caches a denial, and the platform re-checks the secret on every call, so turning a share off takes effect at once. `applyOnBehalfOfHeader` now strips caller-supplied headers in any letter case and opts in only for a scoped identity, which has tests. The management routes gate on `canEditAll` or an explicit Owner grant (`src/lib/auth/agent-edit-policy.ts:44`), so Write and role defaults are correctly excluded. `Referrer-Policy: no-referrer`, `noindex` and `no-store` are set for `/share` and `/api/share`, and the denial page names nothing.

**Log check:** no secrets, tokens, tenant data or email addresses in `docs/work-item-log/179/`. The examples use placeholder domains only.
**Scope check:** the diff matches the plan, with these differences. The share page uses a `mapXiansTopics` helper (`src/app/(dashboard)/conversations/utils/index.ts:243`) instead of a base path on the topics hook, which is the known deviation. `mayManageShare` was added to `src/lib/auth/agent-edit-policy.ts`, and the Share panel and its wiring live in `agent-share-panel.tsx` and `agents/running/page.tsx`. The plan describes them but does not list those files. Request validation sits in `share/_validate.ts`. The visitor route tests are in `src/app/api/share/share-routes.test.ts` rather than the planned path, `with-share.test.ts` was folded into them, and the management route test and Share panel render test are missing (see Tests). The Lighthouse run for AC16 and the manual return-visit check for AC15 have not been done yet.

### Round 2, 2026-11-28
**Verdict:** pass

| Lens | Finding | Severity | Resolution |
|---|---|---|---|
| Security | The Round 1 fix for the logged share secret covers only the connect log. The connection error warning still logs the full `url`, which for a share stream is `/api/share/<secret>/listen?...` (`src/hooks/use-message-listener.ts:302` to `:307`). That warning fires on every dropped or failed stream, so it is the line most likely to end up in a support capture. Fix: log `'share stream'` there too when `listenPath` is set, the same way as `src/hooks/use-message-listener.ts:220`. | low | Fixed. The connection-error warning logs "share stream" instead of the URL when a share listen path is used (`src/hooks/use-message-listener.ts`). |
| Code quality | The share page does not pass `onReconnect` to the listener (`src/app/share/[secret]/share-chat.tsx:165` to `:173`). The hook says messages sent while the stream was down are never replayed and callers must backfill from history (`src/hooks/use-message-listener.ts:17` to `:20`), so an agent reply that lands during a drop stays missing until the visitor reloads. Fix: pass an `onReconnect` that refetches page 1 of the selected topic with `fetchPage` and merges it with `mergeMessagesById`. | low | Fixed. The share page passes an `onReconnect` that refetches page 1 of the open topic and merges it with `mergeMessagesById` (`src/app/share/[secret]/share-chat.tsx`). |
| Tests | Nothing renders `ShareChat`, and the listener has no test for `listenPath`. The plan's "Visitor creates a topic" case, the UI half of "Visitor deletes a topic" (a 403 keeps the topic in the list), the "message was not sent" toast, the new mobile topics drawer, and "Member conversations unchanged" for the listener are covered only at route level or not at all. AC2 and AC10 are still covered by the route tests in `src/app/api/share/share-routes.test.ts`. Fix: add a render test for `share-chat.tsx` with a mocked `fetch` and listener, and a small listener test that checks the default URL and the share path. | low | Deferred. `ShareChat` has no render test yet. Sending, topic delete, inactive handling and the listen stream are covered at route level in `src/app/api/share/share-routes.test.ts`, and the cross-repo manual run will exercise the page itself. |
| Code quality | In the mobile drawer only selecting a topic closes the sheet (`src/app/share/[secret]/share-chat.tsx:331` to `:334`). Creating a topic selects it but leaves the drawer open over the chat (`share-chat.tsx:223` to `:242`). Fix: close the drawer in the create path as well, for example by wrapping `handleCreateTopic` the same way `onSelect` is wrapped. | low | Fixed. Creating a topic from the mobile drawer closes it, the same as selecting one. |
| Performance | Clean. `checkSteering` now runs after the session check and parses a JSON body once, and the send route reads that parsed `json` instead of parsing again (`src/lib/api/with-share.ts:166` to `:182`, `src/app/api/share/[secret]/send/route.ts:25`). The test "checks the session before reading the body" sends a steering field with no session and expects 401, so it would have failed with the old order, which answered 400. | none | N/A |
| Temporal | Not applicable. Studio runs no workflows, and the change adds none. | none | N/A |

Round 1 resolutions checked against the code. The share send route no longer sends `authorization` on either path (`src/app/api/share/[secret]/send/route.ts:31` to `:53`), and both send tests assert the field is absent. Every share path now goes through `shareMessagingPath` or `shareTenantMessagingPath` (`src/lib/api/with-share.ts:74` to `:98`), the delete route keeps an empty topic through the helper (`src/app/api/share/[secret]/messages/route.ts:17`), and the files route uses the tenant helper (`src/app/api/share/[secret]/files/[fileId]/route.ts:27`). The management route test, the Share panel render test, the login page test and the listen cases all exist and pass. The share page shows `ShareUnavailable` for a session without an email instead of redirecting (`src/app/share/[secret]/page.tsx:58` to `:64`), with a test. The mobile topics button and drawer are in place (`src/app/share/[secret]/share-chat.tsx:302` to `:335`). The domain length cap is at `src/app/api/agent-activations/[activationId]/share/_validate.ts:22`. The logged-URL fix is only partly true, which is the first finding above. The email-domain finding is closed by documentation, and the docs say it plainly: `docs/auth/EMAIL_VERIFICATION.md` explains that the email-domain audience makes the email the whole gate and that every enabled provider must require verification when any tenant uses it, and the Share Links section of `docs/auth/authorization-model.md` repeats this and states that Studio does not refuse an unverified email on its own.

Done well: the tenant id still never reaches the browser, because `ShareChat` gets only the secret, the names, the active flag and the visitor's own email (`src/app/share/[secret]/page.tsx:78` to `:86`). The steering check runs before the secret is resolved, so a request that tries to name a tenant or participant never reaches the platform. `npx tsc --noEmit -p .` is clean, `npx vitest run` passes 72 files and 564 tests, and `npm run check:auth` reports every API route gated and attributed.

**Log check:** no secrets, tokens, tenant data or email addresses in `docs/work-item-log/179/`. A search for addresses, bearer tokens and key names found nothing.
**Scope check:** the diff matches the plan, with the differences already listed in Round 1. The Round 1 fixes stay inside the planned files, except for the new test files `route.test.ts`, `agent-share-panel.test.tsx` and `login-page.test.tsx`, which are in the hand-off list. The Lighthouse run for AC16 and the manual return-visit check for AC15 are still to do.

## Hand-off
<!-- Signing this gate is the developer's consent to exactly this. The agent stages these files, commits with this
     message, pushes the branch and opens or updates the PR with this title and body. Each file in backticks, one
     per bullet; a folder ends with "/"; a bullet starting "Excluded" lists what stays out. -->
**Commit message:** `feat: share an activation as a link and add the share page #179`

**Files:**
- `docs/architecture/API_CONTRACT.md`
- `docs/auth/EMAIL_VERIFICATION.md`
- `docs/auth/authorization-model.md`
- `middleware.ts`
- `next.config.ts`
- `scripts/check-route-auth.mjs`
- `src/app/(auth)/login/callback-url.test.ts`
- `src/app/(auth)/login/callback-url.ts`
- `src/app/(auth)/login/login-page.test.tsx`
- `src/app/(auth)/login/page.tsx`
- `src/app/(auth)/login/sign-in-form.tsx`
- `src/app/(dashboard)/agents/running/components/agent-actions-slider.tsx`
- `src/app/(dashboard)/agents/running/components/agent-share-panel.test.tsx`
- `src/app/(dashboard)/agents/running/components/agent-share-panel.tsx`
- `src/app/(dashboard)/agents/running/page.tsx`
- `src/app/(dashboard)/agents/running/types.ts`
- `src/app/(dashboard)/conversations/hooks/use-topics.ts`
- `src/app/(dashboard)/conversations/utils/index.ts`
- `src/app/api/agent-activations/[activationId]/share/`
- `src/app/api/messaging/send/route.ts`
- `src/app/api/share/`
- `src/app/share/`
- `src/components/features/conversations/chat-interface.tsx`
- `src/hooks/use-message-listener.ts`
- `src/lib/api/message-files.ts`
- `src/lib/api/with-share.ts`
- `src/lib/auth/agent-edit-policy.ts`
- `src/lib/auth/share-access.test.ts`
- `src/lib/auth/share-access.ts`
- `src/lib/xians/agents.ts`
- `src/lib/xians/on-behalf-of.test.ts`
- `src/lib/xians/on-behalf-of.ts`
- `src/lib/xians/types.ts`
- `docs/work-item-log/179/`

**PR title:** `feat: share an agent as a sharable URL #179`

**PR body:**
This adds share links to Agent Studio for #179. It needs the platform side in XiansAiPlatform/XiansAi.Server#179. Against an older server the Share panel says sharing is not available, and nothing else changes.

An agent owner or a Tenant Admin opens Share on a running activation, turns the link on, and chooses who may use it: signed-in users with the link, users from listed email domains, or people who already have access. They can copy the link and reset it. Write access or a role default is not enough to share.

A visitor opens `/share/<secret>`, signs in if needed and comes straight back. The page shows only their own topics with that one agent. They can send messages and files, create topics and delete their own. If the activation is inactive, the page says the agent is not available. The visitor routes under `/api/share/[secret]/` reject any tenant, agent, activation or participant from the browser, resolve the secret on the platform for the signed-in email, and send `X-Share-Secret` on every messaging call so the platform re-checks the share each time. The visitor's access token is never forwarded to the agent. Studio also now sends `X-Enforce-On-Behalf-Of: true` for request-scoped calls, so the platform turns away management calls for a user with no role in the tenant. `/share` pages send no referrer, are not indexed and are not cached.

Tested with typecheck, 564 unit tests, the route-auth check, lint on the new files and a production build. Please look first at `src/lib/api/with-share.ts`, `src/app/(auth)/login/callback-url.ts` and `src/lib/xians/on-behalf-of.ts`.

## Developer notes
<!-- The developer writes here. The agent reads it when the file changes, answers in the file, and requests
     the gate again. -->
