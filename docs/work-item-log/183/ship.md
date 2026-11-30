<!-- Committed to the repo and kept for audit. Never paste secrets, tenant data or personal data; describe them
     instead. Guidance sits in comments; the agent writes under the headings and leaves no {{placeholder}} behind.
     Follow the "Writing" rule in AGENTS.md. Signing this file is the developer's consent to the hand-off below. -->
# Ship for #183 Deleting Document DB data fails when the range is a full year

**Profile:** light · **Spec:** spec.md · **Written:** 2026-11-30

## Summary

Deleting or creating a record on the Document DB screen now reloads the type list with a range of at most 365 days. A full-year window moves its start forward when the end moves to the current time. A shorter window keeps its start. The regression tests failed before the helpers existed and pass after them, and the typecheck is clean.

## Verification
| Check | Command | Result |
|---|---|---|
| Regression before the fix | `npx vitest run src/app/(dashboard)/settings/database/utils.test.ts` | Failed, as expected. `dateRangeFromPreset` and `extendRangeToNow` were missing, so the four new cases threw. The older helper tests passed. |
| Regression after the fix | `npx vitest run src/app/(dashboard)/settings/database/utils.test.ts` | 19 tests passed |
| Typecheck | `npx tsc --noEmit --pretty false --incremental false` | Clean |
| Click-through on the Document DB screen | Not run | The running Studio checkout is the conversation-history branch, not this worktree. The range math is covered by the unit tests. |

Diff shown to the developer on: 2026-11-30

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

### Round 1, 2026-11-30
**Verdict:** pass

| Lens | Finding | Severity | Resolution |
|---|---|---|---|
| Tests | `src/app/(dashboard)/settings/database/utils.test.ts:128`. AC4 says the delete request keeps the range on screen and only the reload slides it. The test shows `extendRangeToNow` returns a new object. Its arguments are strings, so they cannot change, and the test never calls `handleDeleteDataType`. A change that slid the range before the delete query would still pass. Add a hook test that stubs `fetch`, deletes with a 365-day range whose end is in the past, and asserts the DELETE query in `use-database-page.ts:180` keeps those dates while the schema request after `refetchAll` is the slid range. | low | Left as a suggestion. `handleDeleteDataType` still sends the dates on screen and calls `refetchAll` only after that request (`use-database-page.ts:178`). The planned tests cover the slide itself. A hook test would need the tenant provider and is not required for this pass. |
| Code quality | Clean. `dateRangeFromPreset` builds a preset from one clock reading, and `refetchAll` is the only place that slides the window. | none | N/A |
| Performance | Clean. A delete or create still causes one schema reload. The range math is a fixed amount of work and does not add a query. | none | N/A |
| Security and tenancy | Clean. The page still loads and deletes through the signed-in tenant session. The diff adds no endpoint, secret, or logged personal data. | none | N/A |
| Temporal determinism | Clean. The diff stays in the Document DB page helpers. Studio does not run workflows here. | none | N/A |

**Log check:** no secrets or personal data in the log folder.
**Scope check:** the diff matches the plan. Presets are built from one clock reading, a reload keeps a full-year window at 365 days and leaves a shorter window's start in place, and the delete request still sends the range on screen. `filters-section.tsx` only follows the preset rename.

## Hand-off
<!-- Signing this gate is the developer's consent to exactly this. The agent stages these files, commits with this
     message, pushes the branch and opens or updates the PR with this title and body. Each file in backticks, one
     per bullet; a folder ends with "/"; a bullet starting "Excluded" lists what stays out. -->
**Commit message:** `fix: keep document db reloads inside 365 days #183`

**Files:**
- `src/app/(dashboard)/settings/database/components/filters-section.tsx`
- `src/app/(dashboard)/settings/database/hooks/use-database-page.ts`
- `src/app/(dashboard)/settings/database/types.ts`
- `src/app/(dashboard)/settings/database/utils.test.ts`
- `src/app/(dashboard)/settings/database/utils.ts`
- `docs/work-item-log/183/`

**PR title:** `fix: keep document db reloads inside 365 days #183`

**PR body:**
Deleting or creating a record on the Document DB screen reloaded the type list with a date range longer than 365 days when the screen was on Last 12 months. The platform rejected that reload. The end still moves to the current time, and a window that would pass 365 days moves its start forward with it. A shorter window keeps its start. The delete request still uses the range on screen.

Test plan:
- Preset test: Last 12 months is built from one clock reading and spans 365 days
- Full-year refresh: extending the end by two hours keeps the span at 365 days
- Short window: the start stays put and the end moves
- The helper returns a new range and leaves the caller's start and end unchanged
- Manual: on Last 12 months, delete a data type and confirm the type list reloads without "Date range cannot exceed 365 days"

## Developer notes
<!-- The developer writes here. The agent reads it when the file changes, answers in the file, and requests
     the gate again. -->
