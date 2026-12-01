<!-- Committed to the repo and kept for audit. Never paste secrets, tenant data or personal data; describe them
     instead. Guidance sits in comments; the agent writes under the headings and leaves no {{placeholder}} behind.
     Follow the "Writing" rule in AGENTS.md: plain, relaxed sentences, readable by someone who has not opened the
     code. Signing this file unlocks code edits. -->
# Plan for #179 Share an agent as a sharable URL

**Profile:** full · **Spec:** spec.md · **Written:** 2026-11-28

## Summary

Studio gets a Share panel on each activation, where an owner, a Tenant Admin, or a SysAdmin turns sharing on, picks the audience, and copies or resets the link. The link opens a new light page at `/share/<secret>`. That page lives outside the dashboard and talks to the platform through new share routes. Those routes take the tenant from the platform's resolve answer and send the share secret on every messaging call. Sign-in from a share link returns to the chat, and every Admin API call Studio makes for a signed-in user now carries the `X-Enforce-On-Behalf-Of: true` opt-in, so the platform can turn away a share-only visitor on the management routes.

## Docs consulted

- `docs/glossary.md` in the home repository, for Tenant, Agent, Activation, Conversation and message, Participant, and Studio.
- `docs/coding-standards.md` in the home repository.
- `docs/cross-repo-items.md` in the home repository, because XiansAi.Server carries the platform half.
- This repository's `AGENTS.md`, which says to read the Next.js guide in `node_modules/next/dist/docs/` before writing code.
- `docs/auth/authorization-model.md`, for the route wrapper ladder and the service-key model.
- `docs/pr-review-tests/rule-tenantid-use.md` and `rule-api-access.md`, for the rule that the browser never chooses the tenant.
- `docs/implementation-notes/SSE_REAL_TIME_MESSAGING.md`, for the listen stream.
- The signed server plan in XiansAi.Server `docs/work-item-log/179/plan.md`, for the share routes, the `X-Share-Secret` header, and the opt-in header.
- The work-item log entry "Studio findings for the plan, and CR3" in `docs/work-item-log/179/log.md`.

## Gap analysis

The signed spec asks for four things in Studio. An owner, Tenant Admin, or SysAdmin can manage one share per activation (AC1, AC6, AC8). A matching signed-in visitor can chat with that activation and nothing else (AC2 to AC5, AC7). A visitor who is not signed in signs in once and lands on the chat, and a later visit does not ask again (AC14, AC15). The share page is light, and it is measured with Lighthouse (AC16).

**Managing the share.** Today the activation slider offers Configuration, Knowledge, and other links (`src/app/(dashboard)/agents/running/components/agent-actions-slider.tsx:284`), and the slider types are only `actions` and `configure` (`src/app/(dashboard)/agents/running/types.ts`). There is no share setting anywhere. The access-list routes use `assertCanManageAgentAccess` (`src/app/api/agent-deployments/[agentId]/access/_guard.ts:21`), which needs the agent's access lists by agent id. The share routes are keyed by activation, so they use the editability lookup instead (`src/lib/auth/agent-access.ts:70`). It returns whether the user is a SysAdmin or Tenant Admin and the user's level on each agent by name, and an Owner level or `canEditAll` admits the caller. The activation's agent name comes from the same activation lookup that `assertCanEditActivation` uses (`src/lib/auth/agent-access.ts:140`).

**Chatting as a visitor.** Every messaging route in Studio uses `withTenantFromSession`, which needs the `current-tenant-id` cookie and a tenant membership (`src/lib/api/with-tenant.ts:171` and `:180`). A share visitor has neither, so those routes cannot serve them. The new share routes under `/api/share/[secret]/...` use a new `withShareVisit` wrapper instead. It checks the session, binds `X-On-Behalf-Of` to the visitor's email, and calls the platform's resolve with the secret. It then hands the handler the tenant id, agent name, and activation name from that answer (CR3). The browser never sends a tenant, an agent, or an activation, and any it does send are rejected as `rejectClientTenantId` does today (`src/lib/api/with-tenant.ts:95`). Each upstream messaging call carries `X-Share-Secret`, so the platform re-checks the share on every call, as its signed plan requires. Studio caches a resolve answer for `TENANT_LOOKUP_TTL_MS` (10 seconds, `src/lib/xians/cache.ts:87`), keyed by a hash of the secret and the email, so a chat does not resolve on every message. Turning sharing off still takes effect at once, because the platform checks the secret on every call.

The share page reuses `ChatInterface` (`src/components/features/conversations/chat-interface.tsx:50`) with feedback turned off, because feedback routes are tenant-member routes. Two pieces hard-code the member routes. The listener builds `/api/messaging/listen` (`src/hooks/use-message-listener.ts:209`), and file links point at `/api/messaging/files` (`src/app/(dashboard)/conversations/utils/index.ts:96`). Both gain an optional base path. The topics hook calls `/api/messaging/topics` (`src/app/(dashboard)/conversations/hooks/use-topics.ts:72`) and gets the same optional base path.

A visitor can create their own topics and upload files, as you asked. A new topic exists only in the browser until its first message is sent with that topic name (`src/app/(dashboard)/conversations/[agentName]/[activationName]/page.tsx:472`). The share page therefore needs a topics list route and the send route, and nothing new on the platform. The platform's signed plan already checks the share secret on `/topics` and on `/send/file`. The page shows `TopicList` (`src/components/features/conversations`) for this one activation, without the activation picker. Its delete action calls a new share delete route (CR4). That route forwards to the platform's `DELETE .../messaging/messages` with the share secret, the resolved activation, the chosen topic, and the visitor's email as participant. The platform's signed plan checks the share there and deletes only that visitor's messages in that topic. File uploads use the same limits as the member send route: 5 files, 10 MB each, and 20 MB per message (`src/app/api/messaging/send/route.ts:8`). The file check moves into a shared module so that both routes use it. A visitor can download files from their own conversation only, which the platform enforces.

**Signing in from a link.** The middleware matcher has no `/share` entry (`middleware.ts:69`). Once `/share/:path*` is added, `withAuth` sends a visitor without a session to `/login` with a `callbackUrl`. The login page then ignores it. A signed-in user goes to `/dashboard`, or to `/no-access` when they have no tenant (`src/app/(auth)/login/page.tsx:31` and `:40`). The sign-in form always asks for `/dashboard` (`src/app/(auth)/login/sign-in-form.tsx:67` and `:123`). Both will honour a `callbackUrl` that is a same-origin path starting with `/share/`, and skip the tenant check for it. Any other value keeps today's behaviour. NextAuth's `redirect` callback already refuses other origins (`src/app/api/auth/[...nextauth]/route.ts:568`).

**Remembering the sign-in.** This needs no session change. The `signIn` callback admits a user with no tenant (`src/app/api/auth/[...nextauth]/route.ts:435`), and the session lasts 7 days and renews while in use (`:591`). The only gap was the redirects above.

**A light page.** `src/app/share/[secret]/page.tsx` sits outside the `(dashboard)` group, so the dashboard layout's tenant list fetch and sidebar never run (`src/app/(dashboard)/layout.tsx:25`). The page is a server component. It resolves the share on the server. It then loads the first page of topics and the latest page of messages for the default topic in parallel: 10 messages, as the conversation page does (`src/app/(dashboard)/conversations/[agentName]/[activationName]/page.tsx:37`). The first paint therefore already shows the chat. Only the chat island is a client component. The root layout's providers stay, because the session, theme, and idle-timeout guard apply to every page (`src/app/layout.tsx:101`). The share page and its routes send `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, and `Cache-Control: no-store`, so the secret does not leak through a referrer, a search index, or a shared cache.

**The opt-in header.** `applyOnBehalfOfHeader` (`src/lib/xians/on-behalf-of.ts:57`) adds `X-Enforce-On-Behalf-Of: true` whenever it sets `X-On-Behalf-Of` from the request's session scope. A call with no session user, such as the sign-in tenant lookup made with an explicit fallback, still sends `X-On-Behalf-Of` without the opt-in. Studio's own wrappers already require a tenant role on the management routes, so members, Tenant Admins, and SysAdmins see no change.

**Older server.** When the platform does not have the share routes yet, the Share panel receives a 404. It then shows "Sharing is not available on this server" and does not offer the switch.

**Confidence:** high, **Assumed:** None, **Not verified:** the Lighthouse number, which can only be measured once the page exists

## Impact

| Affected | Effect | Severity | Mitigation | Traced by |
|---|---|---|---|---|
| Owners, Tenant Admins, and SysAdmins | A Share entry in the activation slider, for active and inactive activations. Others do not see it, and the routes reject them. | low | The routes gate on Owner level or `canEditAll`. The panel is hidden when that is false. | `agent-actions-slider.tsx:284`, `src/lib/auth/agent-access.ts:70` |
| Share visitors | A new `/share/<secret>` page and `/api/share/[secret]/...` routes. They can chat with one activation only. | high | The tenant, agent, and activation come only from resolve. Every upstream call carries `X-Share-Secret`. The page has no links into the dashboard. | `src/lib/api/with-tenant.ts:171`, server plan "Messaging on a share visit" |
| Existing members using Conversations | No change. The member messaging routes, the listener, the topics hook, and file links keep their current paths by default. The member send route uses the moved file check, which behaves the same. | low | The base path is an optional argument with today's value as the default. Existing tests run unchanged. | `src/hooks/use-message-listener.ts:209`, `src/app/(dashboard)/conversations/utils/index.ts:96`, `use-topics.ts:72`, `src/app/api/messaging/send/route.ts:21` |
| Sign-in | A `callbackUrl` under `/share/` is honoured. Every other sign-in still goes to `/dashboard` or `/no-access`. | medium | Only same-origin paths starting with `/share/` are accepted. NextAuth's redirect callback still refuses other origins. | `src/app/(auth)/login/page.tsx:31`, `sign-in-form.tsx:67`, `route.ts:568` |
| Every Admin API call made for a session user | Now carries `X-Enforce-On-Behalf-Of: true`. The platform may reject a management call for a user with no tenant role. | medium | Studio's wrappers already demand that role on those routes. A unit test pins which calls carry the opt-in. | `src/lib/xians/on-behalf-of.ts:57`, `src/lib/api/with-tenant.ts:224` |
| Route authorization check | `scripts/check-route-auth.mjs` does not know the new wrapper, so it would fail the share routes. | low | Add `withShareVisit` to its auth and attribution lists. | `scripts/check-route-auth.mjs:40` |
| Page weight and speed | The share page skips the dashboard layout and its tenant list fetch. | low | The first page of messages is rendered on the server. Lighthouse is run before ship. | `src/app/(dashboard)/layout.tsx:25` |
| Rollout | Against an older server, the share routes return 404 and the older server ignores the new headers. | low | The panel shows that sharing is unavailable. Deploy the server first. | server plan "Rollout order" |

## Change plan

| Category | Files | Change | Breaking | Risk | Rollback |
|---|---|---|---|---|---|
| Data model | `src/lib/xians/types.ts`, `src/lib/xians/agents.ts` | Studio stores nothing (AC8). Add `ActivationShare` (audience `signed-in`, `email-domain`, or `existing-access`, domains, enabled, secret) and `ShareResolution` (tenant id, agent name, activation name, active). Add SDK methods `getActivationShare`, `updateActivationShare`, `resetActivationShare`, and `resolveShare` for the four new platform routes, beside `updateActivation` at `agents.ts:333`. | no | A field name that differs from the server's would fail the round-trip test. | Remove the types and methods. |
| Public contracts | `src/app/api/agent-activations/[activationId]/share/route.ts`, `src/app/api/agent-activations/[activationId]/share/reset/route.ts`, `src/app/api/share/[secret]/history/route.ts`, `src/app/api/share/[secret]/topics/route.ts`, `src/app/api/share/[secret]/messages/route.ts`, `src/app/api/share/[secret]/send/route.ts`, `src/lib/api/message-files.ts`, `src/app/api/messaging/send/route.ts`, `src/app/api/share/[secret]/listen/route.ts`, `src/app/api/share/[secret]/files/[fileId]/route.ts`, `middleware.ts`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/login/sign-in-form.tsx` | New Studio routes: `GET` and `PUT` for the share, and `POST` reset, under `/api/agent-activations/[activationId]/share`. New visitor routes under `/api/share/[secret]/` for history (latest page, newest first, by topic), topics (the visitor's own, paged), messages (`DELETE` one of the visitor's own topics), send (text, or files through the platform's `/send/file`), listen (SSE proxy), and files. The file payload check moves from the member send route into `src/lib/api/message-files.ts`, unchanged, and both send routes use it. Each forwards `X-Share-Secret` and never accepts a tenant, agent, activation, or participant from the browser. Add `/share/:path*` to the middleware matcher. The login page and the sign-in form honour a same-origin `/share/...` `callbackUrl` and skip the tenant check for it. | no | A `callbackUrl` check that is too loose would allow an open redirect inside the origin. | Remove the routes, the matcher entry, and the callback handling. |
| Temporal workflows | Not applicable, Studio does not run workflows. The platform keeps the existing message path. | | | | |
| Config and secrets | Not applicable, no new setting. The share secret is generated and stored by the platform. Studio holds it only in the page URL, the route path, and the short resolve cache, keyed by its hash. | | | | |
| Security and tenancy | `src/lib/api/with-share.ts`, `src/lib/auth/share-access.ts`, `src/lib/xians/on-behalf-of.ts`, `scripts/check-route-auth.mjs`, `next.config.ts` | `withShareVisit` checks the session, rejects client tenant ids, binds `X-On-Behalf-Of`, resolves the secret (10-second cache by secret hash and email), and passes tenant, agent, activation, and secret to the handler. A denial returns 404 with no tenant detail. `assertCanManageActivationShare` admits `canEditAll` or Owner level on the activation's agent, and everyone else gets 403 (AC6). `applyOnBehalfOfHeader` adds `X-Enforce-On-Behalf-Of: true` when the identity comes from the session scope. Add `withShareVisit` to the route-auth script. Add `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, and `Cache-Control: no-store` for `/share/:path*` and `/api/share/:path*` in `next.config.ts` headers (`:42`). | no | A share route that forgot the secret header would fall back to the platform's unchecked path. The route tests assert the header on every upstream call. | Revert the wrapper, the guard, the header change, and the config entry. |
| Tests | `src/lib/api/with-share.test.ts`, `src/lib/auth/share-access.test.ts`, `src/lib/xians/on-behalf-of.test.ts`, `src/app/api/share/[secret]/share-routes.test.ts`, `src/app/api/agent-activations/[activationId]/share/route.test.ts`, `src/app/(auth)/login/callback-url.test.ts`, `src/app/share/[secret]/share-page.test.tsx` | Vitest, in the style of `src/app/api/messaging/history/route.test.ts`, with `mockXiansClient`. Unit tests for the wrapper, the guard, the opt-in header, and the callback check. Route tests for the share and visitor routes. A render test for the share page and the Share panel. A manual Lighthouse run against a local server with both branches. | no | Mocks could drift from the real server contract. The cross-repo manual case runs Studio against the server branch. | Delete the new tests. |
| Docs | `docs/auth/authorization-model.md`, `docs/architecture/API_CONTRACT.md` | Describe the share visit as a second way into one activation, the `withShareVisit` wrapper, the `X-Share-Secret` and `X-Enforce-On-Behalf-Of` headers, and the `/share/` sign-in return. | no | None beyond the docs drifting from the code. | Revert the doc edits. |

## Diagrams

### A share visit

The page, the share routes, and the resolve step are new. The platform's messaging path is unchanged, except that it checks the secret.

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as /share/secret page
  participant R as /api/share/secret routes
  participant X as Platform Admin API
  B->>P: open link (session cookie)
  P->>X: resolve secret, visitor email
  X-->>P: tenant id, agent, activation, active
  P->>X: first topics page and latest history page, X-Share-Secret
  P-->>B: chat rendered, no tenant id
  B->>R: send text or files, new topic, delete own topic, history, or listen
  R->>X: resolve (cached 10 s), then messaging call with X-Share-Secret
  X-->>R: accepted or 403
  R-->>B: message, stream, or denial
```

### Sign-in from a link

New: the middleware covers `/share`, and the login page and form keep a `/share/` callback instead of going to the dashboard.

```mermaid
flowchart TD
  A[Open /share/secret] --> B{Session?}
  B -- yes --> S[Share page]
  B -- no --> L[/login with callbackUrl/]
  L --> F[Sign in once]
  F --> C{callbackUrl starts with /share/ and same origin?}
  C -- yes --> S
  C -- no --> D[Today: /dashboard or /no-access]
  class C changed
```

### Managing the share

New: a Share entry in the slider, a panel, and three Studio routes. The guard admits an owner, a Tenant Admin, or a SysAdmin only.

```mermaid
sequenceDiagram
  participant O as Owner in Studio
  participant S as /api/agent-activations/id/share
  participant G as share guard
  participant X as Platform Admin API
  O->>S: GET, PUT, or POST reset
  S->>G: Owner level or canEditAll?
  alt allowed
    S->>X: share call for the cookie tenant
    X-->>S: setting and link secret
    S-->>O: panel shows URL
  else not allowed
    S-->>O: 403
  end
```

## Test cases

| Case | Covers | Type | Steps | Expected |
|---|---|---|---|---|
| Owner turns sharing on | AC1, AC8 | integration | Call `PUT` then `GET /api/agent-activations/a1/share` as an owner with audience signed-in. Render the Share panel with that answer. | The panel shows one URL, `/share/<secret>`, for activation a1 only. The `GET` returns what the `PUT` saved, and Studio wrote nothing locally. |
| Non-owner cannot see or change the share | AC6 | integration | Call `GET`, `PUT`, and reset as a Developer with Write on the agent, and as a participant. | Each returns 403, and no platform share call is made. |
| Visitor chats through the link | AC2, AC10 | integration | With a resolve that admits a user from no tenant, call topics, history, send, send with files, listen, and a file download under `/api/share/s1/`. | Each upstream call goes to the resolved tenant and activation, carries `X-Share-Secret`, and uses the session email as participant. Files go to the platform's `/send/file`. |
| Visitor creates a topic | AC2, AC10 | integration | Render the share page, create a topic named "Billing", and send a message in it. | The send carries topic "Billing". The topic shows in the list, and a later topics call returns it. There is no activation picker. |
| Visitor deletes a topic | AC10, AC11 | integration | Delete "Billing" through `DELETE /api/share/s1/messages`. Then repeat with a platform answer of 403. | The upstream delete carries `X-Share-Secret`, the resolved activation, topic "Billing", and the session email as participant. A 403 is passed on, and the topic stays in the list. |
| Upload limits | AC2 | unit | Send 6 files, one 11 MB file, and files totalling 21 MB through the share send route. | Each is rejected with 400 and no upstream call, with the same messages as the member route. |
| Visitor cannot steer the call | AC2, AC7 | unit | Send `tenantId`, `agentName`, `activationName`, or `participantId` from the browser to a share route. | Each is rejected with 400, and no upstream call is made. |
| Denied resolve shows nothing | AC3, AC4, AC5, AC9 | integration | Render the share page and call a share route with a resolve that denies (wrong domain, no access, reset, or off). | The page shows a denial with no agent, activation, or tenant detail. The route returns 404, and no messaging call is made. |
| Inactive activation | AC11 | integration | Resolve answers active false. | The page names the activation and shows that it is unavailable, and the send box is disabled. |
| Platform denial is passed on | AC11 | integration | Resolve admits, but the platform's send returns 403. | The route returns 403 and the chat shows that the message was not sent. |
| Management calls carry the opt-in | AC7, AC12 | unit | Call `applyOnBehalfOfHeader` inside a session scope, and with only a fallback identity. | Inside the session scope both headers are set. With only a fallback, `X-On-Behalf-Of` is set without the opt-in. |
| Sign-in returns to the chat | AC14 | unit | Run the callback check on `/share/s1`, `/dashboard`, `//evil.example`, `https://evil.example/share/s1`, and `/share/../settings`. Render the login page for a signed-in user with no tenant and a `/share/s1` callback. | Only `/share/s1` is kept. The no-tenant user goes to `/share/s1`, not `/no-access`. |
| Return visit needs no sign-in | AC15 | manual | Sign in through a link, close the browser, and open the same link and another share link within 7 days. | Both open the chat with no sign-in prompt. |
| Light page | AC16 | integration and manual | Render the share page and record the platform calls. Then run Lighthouse on a signed-in visit with a production build. | One resolve, then one topics call and one history call with page size 10, and no tenant list call. Largest Contentful Paint is at or under 2.5 seconds. |
| Older server | AC1 | integration | The platform answers 404 on the share `GET`. | The panel says sharing is not available and shows no switch. |
| Member conversations unchanged | AC2 | unit | Run the existing listener and conversation tests with no base path. | The URLs are `/api/messaging/listen` and `/api/messaging/files/...`, as today. |

## Developer notes

Answered on 2026-11-28. You wrote: "visitor should be able to create own threads(topics). visitor can upload files. An owner can share an inactive activation, and the visitor then sees that it's unavailable."

1. Topics. The share page shows the visitor's own topics for this activation, and they can create new ones. A topic is created in the browser and becomes real with its first message, as on the Conversations page. A new share topics route lists them.
2. File uploads. The visitor can attach files with the same limits as members. The share send route forwards them to the platform's `/send/file`, which already checks the share secret.
3. Inactive activation. Kept as planned. The owner can share it, and the visitor sees that it is unavailable with the send box disabled.

These are plan details, so the spec does not change. They are recorded in `log.md` too.

4. Deleting topics. You wrote: "we need to let visitors delete their threads". This is CR4 in both specs, now signed. A new `DELETE /api/share/[secret]/messages` route forwards to the platform's delete-messages route with the share secret and the visitor's email as participant. The server plan, re-signed for CR4, checks the share there and deletes only that visitor's messages.
