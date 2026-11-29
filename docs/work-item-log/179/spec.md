# Spec for #179 Share an agent as a sharable URL

**Type:** feat · **Profile:** full · **Issue:** XiansAiPlatform/agent-studio#179 · **Captured:** 2026-11-27

## Summary

An owner of an agent, or a tenant or system administrator, can turn on a share URL for one activation of that agent and choose who the URL admits. Afterwards a person who matches the chosen audience can open the URL, sign in, and chat with that activation. The platform stores the setting on that activation and allows or denies the chat. Today the only way to reach an activation is to already be inside the tenant and open Conversations. The agent access screen only grants named users Read, Write, or Owner (`src/app/(dashboard)/settings/agent-store/components/manage-access-dialog.tsx:22`).

The questions below are the places to change this behaviour. The acceptance criteria follow the proposed answers. Disagree in the Developer column, or under Developer notes, before signing.

## From the issue, verbatim



we should be able to share an agent as a URL. sharing can be done anyone with the link, anyone in an email domain, or already has access for (tenant participants above)

## In the developer's words

"lets work on https://github.com/XiansAiPlatform/agent-studio/issues/179"

"proceed. we also need to spec the server changes needed"

"the user interface should feel light and highly performant when user clicks on the shared link. ideally the authentication saved once a user has logged in for subsequent visits"

## Questions



| Question | Proposed default | Developer |
| --- | --- | --- |
| What is the open audience called? | "Signed-in users with the link". The visitor signs in with a normal Studio account. The URL is not an anonymous session. Middleware already requires a session for every app route (`middleware.ts:63`). | yes, anyone means a signed in user. probably we should change anyone -> 'signed users with the link' |
| What can a link visitor or a domain visitor do? | Chat with that one activation in the owning tenant. They are not added to the tenant, they do not appear in the user list, and they cannot open settings, other agents, other activations, knowledge, or access management. | |
| What does "already has access (tenant participants and above)" mean? | A third audience called existing access. The URL works for a TenantParticipant, TenantParticipantAdmin, Developer (TenantUser), TenantAdmin, or SysAdmin of that tenant, and for anyone who already has an explicit Read, Write, or Owner grant on the agent. Opening it grants nothing new. | |
| One share setting, or many links? | One setting per activation: an audience, optional email domains, and one secret in the URL. Resetting the link replaces the secret for that activation. Turning sharing off rejects every previous URL for that activation. Another activation of the same agent has its own setting and its own link. | |
| Where is the setting stored, and who enforces it? | On the platform server, on that activation, in the owning tenant. Studio has no database of its own. The server allows or denies secret lookup, conversation send, and conversation read. Studio still decides who may edit the share before it calls the admin API, as it does for the access lists (`src/app/api/agent-deployments/[agentId]/access/_guard.ts:16`). The server criteria are AC9 to AC13 below. XiansAi.Server lists those criteria, with the same numbers, in its own spec. | |
| How long is a sign-in remembered for a share visitor? | The existing Studio session: 7 days, renewed while the visitor keeps using it (`src/app/api/auth/[...nextauth]/route.ts:591`). No separate setting for visitors. | |
| What does "light and highly performant" mean, in a way a test can check? | The share page does not use the dashboard shell, so it has no sidebar, no tenant switcher, and no tenant list fetch. It makes one call to resolve the share before it shows the chat, and it loads only the latest page of messages. On a signed-in visit, a Lighthouse run of the share page scores Largest Contentful Paint at or under 2.5 seconds, which is Google's "good" threshold. | |

## Assumptions



| Assumption | Status (confirmed or open) | Developer |
| --- | --- | --- |
| The same people who can manage access today can create, change, and reset the share for an activation: an owner of the agent, a Tenant Admin, or a SysAdmin (`src/app/api/agent-deployments/[agentId]/access/_guard.ts:21`). | confirmed | |
| A link or domain visitor is treated as Read for that activation. They can send and read messages in their own conversation with that activation. They cannot edit the agent or the activation. | confirmed | |
| An email domain is the part after @, compared exactly and without case. `acme.com` does not include `sub.acme.com`. The owner can list more than one domain. | confirmed | |
| The URL looks like `/share/<secret>` and lands on the conversation for that activation. The secret is unguessable. The page names the activation and its agent, and does not reveal the tenant's other data when access is denied. | confirmed | |
| Sharing is a setting on one activation. The owner turns it on for that activation, and the URL opens only that activation's conversation. Other activations of the same agent stay unshared. If that activation is not active, the visitor sees that it is unavailable. | confirmed | the sharing is done on an activation. not at the agent level |
| Existing Read, Write, and Owner grants stay on the agent. The share setting lives on the activation and does not replace that editor. | confirmed | sharing is not at the agent level. its at activation level |
| The conversation still runs inside the owning tenant. A share never exposes another tenant. | confirmed | |
| Glossary: Tenant, Agent, Activation, Conversation and message, Participant, Studio. "Developer" in the UI is the TenantUser role. | confirmed | |
| The admin API keeps today's service-credential check. Studio remains the per-user gate for creating or changing a share. The server enforces the audience on secret lookup and on conversation send and read, and it rejects a share write for a different tenant. | open | |

## Acceptance criteria



AC1. Given an owner, Tenant Admin, or SysAdmin has an activation, when they turn sharing on for that activation and choose "signed-in users with the link", then Studio shows one URL they can copy, and that URL is for that activation only.

AC2. Given sharing for an activation is "signed-in users with the link", when a signed-in user who is not a member of the tenant opens that URL, then they can chat with that activation, and they cannot open settings, other agents, other activations, knowledge, or the tenant user list.

AC3. Given sharing for an activation is "email domain" and the owner has listed one or more domains, when a signed-in user whose email domain is on the list opens the URL, then they get the same chat-only access as AC2. When the domain is not on the list, then they see a denial and no conversation is loaded.

AC4. Given sharing for an activation is "existing access", when a TenantParticipant or higher role of that tenant, or a user with an explicit Read, Write, or Owner grant on the agent, opens the URL, then they reach that activation's conversation. When anyone else opens it, then they see a denial and receive no new access.

AC5. Given sharing is off for an activation, or the owner has reset that activation's link, when someone opens a URL that was issued for that activation before the change, then the URL is denied. A link for another activation of the same agent still works.

AC6. Given a signed-in user who is not an owner of the agent and not a Tenant Admin or SysAdmin, when they try to view or change the share setting of an activation, then the request is rejected.

AC7. Given a link visitor or a domain visitor is in the shared conversation, when they call an edit, settings, knowledge, schedule, or access-management action for that activation or its agent, then the action is rejected.

AC8. Given an owner saves the audience, the domains, or a new link secret for an activation, when another session loads the same activation, then it sees the saved setting. The record is stored for that activation in that tenant on the platform. Studio does not keep a second copy.

AC1, AC2, AC6, and AC14 to AC16 are Studio. AC3, AC4, AC5, AC7, and AC8 are enforced by the server as well. AC9 to AC13 are the platform rules behind them. XiansAi.Server's spec lists AC3, AC4, AC5, and AC7 to AC13 with these same numbers.

AC9. Given a signed-in user presents a secret, when the secret matches one live share and the user matches that share's audience, then the platform returns that activation's tenant id, agent name, activation name, and whether the activation is active, and no other data from the tenant. Studio keeps the tenant id on its server and does not send it to the browser. When the secret is unknown, sharing is off, the secret has been replaced, or the user does not match the audience, then the platform returns a denial and no activation content.

AC10. Given a signed-in user matches the audience of a live share and the activation is active, when they send or read messages for that activation through the share URL, or delete one of their own topics there, then the platform accepts the request. A visitor can delete only their own topics. The platform does not add the user to the tenant and does not add a Read, Write, or Owner grant. A messaging request made through the share URL carries the share secret. A request without it keeps today's behaviour.

AC11. Given a signed-in user does not match the audience, or the activation is not active, when they send, read, or delete messages through the share URL, then the platform denies the request, does not create a conversation, and deletes nothing.

AC12. Given a user is admitted only by "signed-in users with the link" or by an email domain, when they request an agent edit, an activation edit, knowledge, a schedule, or an access-list change, then the platform rejects the request.

AC13. Given a share is written for an activation, when the activation belongs to another tenant, then the platform rejects the write. A share write is accepted only on the admin surface for that activation's tenant, after Studio has allowed the caller, as it does for the access lists (`src/app/api/agent-deployments/[agentId]/access/_guard.ts:16`).

AC14. Given a visitor is not signed in, when they open a share URL, then they are asked to sign in once and land on that activation's chat afterwards. They are not sent to the dashboard or to the no-access page, even when they belong to no tenant. Today the sign-in form always returns to `/dashboard` (`src/app/(auth)/login/sign-in-form.tsx:67`) and a signed-in user with no tenant is sent to `/no-access` (`src/app/(auth)/login/page.tsx:40`).

AC15. Given a visitor signed in within the session lifetime, when they open the same share URL or another one later, then the chat opens without a sign-in prompt.

AC16. Given a signed-in visitor opens a share URL, when the page loads, then it renders without the dashboard shell and without fetching the tenant list. It makes one call to resolve the share before showing the chat, and it loads only the latest page of messages. A Lighthouse run of the page scores Largest Contentful Paint at or under 2.5 seconds.

**Out of scope**

- Use of the URL with no sign-in.
- Sending the URL by email, or inviting a specific address.
- More than one live link per activation.
- One URL that covers every activation of an agent.
- Granting Write or Owner through the URL.
- Adding the visitor to the tenant directory.
- Sharing an activation into another tenant, or publishing the agent as a template.
- Replacing the existing named-user Read, Write, and Owner editor.
- A change to Xians.Lib. Studio calls the platform admin API, as it does for access lists and messages.

## Definition of done

- [ ] Every acceptance criterion is covered by a test
- [ ] Docs updated where behaviour, setup or a public contract changed
- [ ] Review rounds in ship.md resolved
- [ ] PR opened and linked to the issue

## Change requests



### CR1, 2026-11-27, raised at plan

**Developer's words:** "Only when the request carries the share secret; other callers stay unchanged" and "Let X-On-Behalf-Of deny a share-only visitor on those routes, never grant"

**Deviates from:** AC10 and AC11, which applied the share rule to every messaging request. AC7 and AC12 keep their wording. This entry records how the platform tells who the visitor is.

**Wanted:**

1. AC10 and AC11 apply to messaging requests made through the share URL. Those requests carry the share secret.
2. A messaging request without the share secret keeps today's behaviour for every caller.
3. For AC7 and AC12, the platform identifies the visitor from the identity Studio sends on behalf of the signed-in user. That identity can deny a user who has no role in the tenant, and it never grants access.

### CR2, 2026-11-27, raised at spec

**Developer's words:** "the user interface should feel light and highly performant when user clicks on the shared link. ideally the authentication saved once a user has logged in for subsequent visits"

**Deviates from:** No earlier criterion covered sign-in on the share URL, return visits, or page weight. AC14 to AC16 are new. The server criteria do not change.

**Wanted:**

1. A visitor who is not signed in signs in once and lands on the shared chat, never on the dashboard or the no-access page.
2. A visitor who signed in within the session lifetime opens any share URL without a sign-in prompt. The lifetime is the existing 7-day Studio session.
3. The share page loads without the dashboard shell or the tenant list fetch, resolves the share in one call, loads only the latest page of messages, and scores Largest Contentful Paint at or under 2.5 seconds in Lighthouse.

### CR3, 2026-11-28, raised at plan

**Developer's words:** "Resolve also returns the tenant id, kept on Studio's server and never sent to the browser"

**Deviates from:** AC9, which listed only the agent name, the activation name, and whether the activation is active. Every platform messaging route carries the tenant in its path, so Studio cannot make a share visitor's messaging calls without it. A share visitor has no tenant cookie, because they are not a member.

**Wanted:**

1. A successful resolve also returns the activation's tenant id.
2. Studio uses it only on its server, to call the platform for that share visit. It is not sent to the browser and is not taken from the browser.
3. A denial still returns no tenant id and no other tenant data.

### CR4, 2026-11-28, raised at plan

**Developer's words:** "we need to let visitors delete their threads"

**Deviates from:** AC10 and AC11, which covered only sending and reading through the share URL.

**Wanted:**

1. A visitor admitted by a live share can delete one of their own topics on the share page.
2. The platform checks the share secret on the delete-messages route in the same way as on send. It deletes only the visitor's own messages for that activation and topic.
3. A visitor who does not match, an inactive activation, or a secret for another activation is denied, and nothing is deleted.
4. A delete request without the share secret keeps today's behaviour.

## Developer notes

Answered on 2026-11-27, from the three comments in the Developer column.

1. Audience name. You wrote: "yes, anyone means a signed in user. probably we should change anyone -> 'signed users with the link'". The open audience is now "signed-in users with the link" in the questions and in AC1 and AC2. The visitor still signs in with a normal Studio account. The issue text above stays as it was written.

2. Activation, not the whole agent. You wrote: "the sharing is done on an activation. not at the agent level". The setting, the secret, and the URL belong to one activation. The URL opens that activation's conversation. Other activations of the same agent stay unshared until someone turns sharing on for each of them.

3. Where the control sits. You wrote: "sharing is not at the agent level. its at activation level". The named-user Read, Write, and Owner editor stays on the agent. The share setting is stored and edited on the activation.

Rows left blank are taken as accepted, and those assumptions are marked confirmed.

4. Server changes. You wrote: "proceed. we also need to spec the server changes needed". That message is not a whole-message approval, so this gate stays open. The platform rules are AC9 to AC13. The server also enforces AC3, AC4, AC5, AC7, and AC8. The short spec in XiansAi.Server, on `feat/179-share-agent-url`, lists those criteria with the same numbers. One assumption is still open: Studio keeps the per-user edit gate, and the server enforces lookup, chat, and tenant scope.

5. Light page and remembered sign-in. You wrote: "the user interface should feel light and highly performant when user clicks on the shared link. ideally the authentication saved once a user has logged in for subsequent visits". This is CR2, with AC14 to AC16. Studio already remembers a sign-in for 7 days. The gap is that sign-in returns to the dashboard and a user with no tenant is sent to the no-access page. Two new questions propose the session length and a measurable speed target. Change them in the Developer column if you want something else.

6. Tenant id on resolve. Found while writing the Studio plan on 2026-11-28. A share visitor has no tenant cookie, and every platform messaging route needs the tenant in its path. You chose: "Resolve also returns the tenant id, kept on Studio's server and never sent to the browser". This is CR3, and AC9 now lists the tenant id. XiansAi.Server mirrors it.

7. Deleting threads. You wrote: "we need to let visitors delete their threads". This is CR4. AC10 now includes deleting one's own topic through the share URL, and AC11 says a denial deletes nothing. The platform's delete route (`DELETE .../messaging/messages`) is keyed by participant, activation, and topic, and Studio always sends the visitor's own email as the participant. XiansAi.Server mirrors it. Topic creation and file uploads are plan details, recorded in `log.md` and the plan.
