<!-- Committed to the repo and kept for audit. Never paste secrets, tenant data or personal data (names, emails,
     phone numbers); describe them instead. Guidance sits in comments like this one; the agent writes under the
     headings and leaves no {{placeholder}} behind. Follow the "Writing" rule in AGENTS.md: plain, relaxed
     sentences, readable by someone who has not opened the code.
     Light profile: this one file carries the spec and the plan, and signing it unlocks code. -->
# Spec for #183 Deleting Document DB data fails when the range is a full year

**Type:** fix · **Profile:** light · **Issue:** XiansAiPlatform/agent-studio#183 · **Captured:** 2026-11-30

## Summary

Deleting or creating a record on the Document DB screen reloads the type list with a date range the platform rejects once that range is already a full year. The reload will keep the same window length, at most 365 days, and still include the current time so the list matches what was just saved or removed.

## From the issue, verbatim
Deleting data in the Document DB screen of Agent Studio throws `Date range cannot exceed 365 days`.

The console stack is `useDataSchema.useCallback[fetchSchema]` in `src/app/(dashboard)/settings/database/hooks/use-data-schema.ts`.

## Report

deleting data in document db of agent studio threw this error -- Date range cannot exceed 365 days

    at useDataSchema.useCallback[fetchSchema] (src/app/(dashboard)/settings/database/hooks/use-data-schema.ts:46:15)

The screen is on the Last 12 months range. After a delete, the schema reload reports that error.

## In the developer's words

"deleting data in document db of agent studio threw this error"

"create an issue and proceed"

## Questions
| Question | Proposed default | Developer |
|---|---|---|
| When a refresh moves the end to the current time, what happens to the start? | A window that would pass 365 days moves its start forward so the span stays 365 days. A shorter window keeps its start and only moves its end. | |

## Assumptions
| Assumption | Status (confirmed or open) | Developer |
|---|---|---|
| This is one task in agent-studio, light profile. The checkout was already on #182, so this branch lives in a separate worktree. | open | |
| The platform limit stays 365 days (`AdminDataService.cs:22`). Studio sends a range the existing check accepts. | open | |
| The delete and create requests keep using the range on screen. Only the reload that follows may slide the window. | open | |
| Glossary terms used: Studio, Tenant, Agent, Activation. Document DB is the Studio settings screen for an activation's stored documents. The glossary has no separate term for it. | open | |

## Acceptance criteria

AC1. Given the Document DB screen is showing a 365-day range whose end is already in the past, when the user deletes a data type, deletes a record, or creates a record, then the schema request that follows uses a range of at most 365 days and its end is the current time.

AC2. Given the screen is showing a range shorter than 365 days, when that same reload runs, then the start stays where it was and the end moves to the current time.

AC3. Given the user opens the screen or selects Last 12 months, when the range is built, then it comes from one clock reading and spans 365 days, so the first schema request is within the platform limit.

AC4. Given the user confirms a delete for the range on screen, when the delete request is sent, then it uses that range. The start moves only on the reload that follows.

**Out of scope**

- Raising the platform limit above 365 days.
- Letting a custom From and To span more than 365 days.
- The performance screen, which already keeps its year preset inside the limit.
- How the server deletes documents.

## Docs consulted

- docs/glossary.md (Studio, Tenant, Agent, Activation)
- repos/agent-studio/AGENTS.md
- repos/agent-studio/src/app/(dashboard)/settings/database/hooks/use-database-page.ts
- repos/agent-studio/src/app/(dashboard)/settings/performance/utils/date-helpers.ts (the year preset already stays inside 365 days)
- repos/XiansAi.Server/XiansAi.Server.Src/Shared/Services/AdminDataService.cs and AdminDataService.Query.cs

## Gap analysis

The screen opens on Last 12 months (`use-database-page.ts:69`). That preset is built once, when the module loads, as 365 days between two separate clock readings (`types.ts:83`). The platform accepts a span of 365 days and rejects a longer one (`AdminDataService.Query.cs:327`).

After a delete or a create, `refetchAll` (`use-database-page.ts:119`) moves only the end to the current time. The end from page load is already in the past, so this always runs. The start stays at its original instant. The new span is 365 days plus the time the page has been open. The schema fetch then throws the error in the report (`use-data-schema.ts:46`). The delete request itself still uses the original range (`use-database-page.ts:178`), so the records can be removed and the reload is what fails. Creating a record uses the same reload (`use-database-page.ts:291`).

A shorter preset stays under the limit because the extra time is small. Last 12 months is the one that crosses it. Choosing Last 12 months again reapplies the timestamps frozen at module load (`use-database-page.ts:127`).

The performance screen already avoids this by building its year preset from one clock reading and keeping it inside 365 days (`date-helpers.ts:28`).

**Confidence:** high, **Assumed:** the schema route forwards the same start and end the screen sends, **Not verified:** a click-through on the running Studio

## Impact
| Affected | Effect | Severity | Mitigation | Traced by |
|---|---|---|---|---|
| Document DB screen | Delete, record delete, and create reload the type list without the 365-day error | normal | AC1 to AC4 | use-database-page.ts:119 |
| Records list | The same dates are sent for the open type, so that request stays inside the limit too | low | Same range as the schema request | use-data-records.ts:33 |
| Platform data API | No change. It still rejects a range longer than 365 days | none | Studio stops sending one | AdminDataService.Query.cs:327 |

## Change plan
| Category | Files | Change | Breaking | Risk | Rollback |
|---|---|---|---|---|---|
| Data model | Not applicable, no stored shape changes. | Not applicable, no stored shape changes. | no | none | revert the PR |
| Public contracts | Not applicable, the schema and delete requests stay the same. | Not applicable, the schema and delete requests stay the same. | no | none | revert the PR |
| Temporal workflows | Not applicable, Studio does not run workflows. | Not applicable, Studio does not run workflows. | no | none | revert the PR |
| Config and secrets | Not applicable, no configuration. | Not applicable, no configuration. | no | none | revert the PR |
| Security and tenancy | Not applicable, the page still loads and deletes documents for the signed-in user in the current tenant. | Not applicable, the page still loads and deletes documents for the signed-in user in the current tenant. | no | none | revert the PR |
| Tests | `src/app/(dashboard)/settings/database/utils.test.ts` | Build Last 12 months from one clock reading. When a reload moves the end to now, keep a full-year window at 365 days and leave a shorter window's start in place. | no | A refresh could hide the oldest slice of a year-long window. That slice was already outside the new 365 days. | revert the PR |
| Docs | Not applicable, no setup or public contract change. | Not applicable, no setup or public contract change. | no | none | revert the PR |

## Diagrams

The reload still moves the end to the current time. When that would pass 365 days, the start moves forward with it. That slide is the new part.

```mermaid
flowchart TD
  action[Delete or create a record] --> send[Send the request with the range on screen]
  send --> reload[Reload the type list]
  reload --> end[Move the end to the current time]
  end --> long{Span longer than 365 days?}
  long -->|yes| slide[Move the start forward]
  long -->|no| keep[Keep the start]
  slide --> fetch[Fetch the schema]
  keep --> fetch
  class slide changed
  classDef changed fill:#e8f5e9,stroke:#2e7d32
```

## Test cases
| Case | Covers | Type | Steps | Expected |
|---|---|---|---|---|
| Full-year window refreshed later | AC1 | unit | Start from a 365-day range, then extend the end by two hours | The new span is 365 days and the end is the later time |
| Short window refreshed later | AC2 | unit | Start from a 7-day range, then extend the end by three hours | The start is unchanged and the end is the later time |
| Last 12 months preset | AC3 | unit | Build the 12m preset from a fixed clock reading | Start and end come from that reading and the span is 365 days |
| Delete range is the range on screen | AC4 | unit | Confirm the reload helper does not replace the range until it is called | The helper is what slides the window, and the delete call site still passes the dates it was given |

## Definition of done
- [ ] Every acceptance criterion is covered by a test
- [ ] Docs updated where behaviour, setup or a public contract changed
- [ ] Review rounds in ship.md resolved
- [ ] PR opened and linked to the issue

## Change requests
None yet.

## Developer notes
