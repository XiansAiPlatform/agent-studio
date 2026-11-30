<!-- Committed to the repo and kept for audit. Never paste secrets, tenant data or personal data (names, emails,
     phone numbers); describe them instead. Guidance sits in comments like this one; the agent writes under the
     headings and leaves no {{placeholder}} behind. Follow the "Writing" rule in AGENTS.md: plain, relaxed
     sentences, readable by someone who has not opened the code.
     Light profile: this one file carries the spec and the plan, and signing it unlocks code. -->
# Spec for #186 Bump Next.js past the moderate audit advisories

**Type:** fix · **Profile:** light · **Issue:** XiansAiPlatform/agent-studio#186 · **Captured:** 2026-11-30

## Summary

`npm audit` on the dependency pull request reports one moderate finding because Next.js 16.4.3 sits inside the vulnerable range 16.0.0 to 16.4.4. This change raises `next` and `eslint-config-next` to 16.4.6, and it also installs every other direct dependency that `npm outdated` already allows inside its declared range. Five majors stay where they are, because each one changes an API or the toolchain. No feature work.

## From the issue, verbatim

`npm audit` on the current dependency tree reports one moderate finding: Next.js 16.4.3 is inside the vulnerable range 16.0.0–16.4.4.

Bump `next` and `eslint-config-next` to 16.4.6 so `npm audit` is clean.

## In the developer's words

[the developer] asked to see the audit warning and fix it, then said to create an issue with no detailed spec, and then said "apply". Before signing the spec they added: "lets make updates to out dated other dependencies too. see what makes sense".

## Questions

| Question | Proposed default | Developer |
|---|---|---|
| Leave the five major upgrades deferred? | Yes. `@hookform/resolvers` 7, `lucide-react` 1, `eslint` 10, TypeScript 7, and `jsdom` 31 each need their own review. | |

## Assumptions

| Assumption | Status (confirmed or open) | Developer |
|---|---|---|
| The bump is applied on the dependency pull request branch, because `main` already declares Next.js 16.4.6 | confirmed | |
| An in-range update is one `npm outdated` lists with wanted above current. A newer latest on a higher major is not taken | confirmed | |
| `@types/node` stays on the 24 line, matching `engines.node` of `>=24.15.0`. The patch 24.19.4 is in. Types for Node 26 are not | confirmed | |
| A source edit is in scope only when one of these bumps fails the typecheck or the tests, and only the smallest fix | open | |

## Acceptance criteria

1. AC1. Given `package.json` on this branch, when dependencies are installed, then the packages in the update list resolve to the versions named there.
2. AC2. Given that install, when `npm audit` runs, then it reports zero vulnerabilities.
3. AC3. Given the same install, when the deferred packages are read, then they are still `@hookform/resolvers` 5.x, `lucide-react` 0.562.x, `eslint` 9.x, TypeScript 5.9.x, and `jsdom` 30.x.

Update list:

| Package | From | To |
|---|---|---|
| next | 16.4.3 | 16.4.6 |
| eslint-config-next | 16.4.3 | 16.4.6 |
| tailwindcss | 4.3.3 | 4.3.5 |
| @tailwindcss/postcss | 4.3.3 | 4.3.5 |
| tailwind-merge | 3.7.0 | 3.7.1 |
| @types/node | 24.19.2 | 24.19.4 |
| @types/react | 19.3.0 | 19.3.3 |
| @uiw/react-md-editor | 4.2.0 | 4.2.6 |
| react-hook-form | 7.91.0 | 7.92.0 |
| recharts | 3.10.1 | 3.11.3 |
| zustand | 5.0.16 | 5.1.0 |
| knip | 6.44.1 | 6.49.0 |
| vitest | 5.0.5 | 5.1.2 |

**Out of scope**

- Rebasing this branch onto `main`.
- `@hookform/resolvers` 5 to 7. The zod resolver API changes across two majors.
- `lucide-react` 0.562 to 1.x. The caret on 0.x does not allow it, and icon exports often move on a major.
- `eslint` 9 to 10, TypeScript 5.9 to 7, and `jsdom` 30 to 31. Each is a toolchain major.
- `@types/node` 26, which does not match the Node 24 engine.
- Feature or layout work.

## Docs consulted

- `docs/glossary.md` (home): Studio is the agent-studio web application.
- `repos/agent-studio/README.md`: Studio is a Next.js app and installs with npm.
- `repos/agent-studio/package.json`: declared ranges and `engines.node`.
- `npm outdated` on this branch: wanted versus latest for each direct dependency.
- npm advisory range for Next.js 16.0.0 to 16.4.4, with the fix at 16.4.6.

## Gap analysis

The issue asks for a clean `npm audit` by moving Next.js off 16.4.3. On this branch `package.json:39` declares `next` at `^16.4.3` and `package.json:64` declares `eslint-config-next` at `^16.4.3`. The lockfile resolves `next` to 16.4.3, which `npm audit` flags as moderate. `origin/main` already declares and locks 16.4.6.

The developer then asked to update other outdated dependencies where it makes sense. `npm outdated` shows 13 direct packages whose wanted version is newer than current and still inside the declared range, including Next.js. Those are safe to take: they are the patches and minors npm itself would install. Five other packages are outdated only because a new major exists. Pull request 170 already left `@hookform/resolvers` and `lucide-react` for a manual review, and the same reasoning applies to `eslint` 10, TypeScript 7, and `jsdom` 31. Those stay deferred.

**Confidence:** high, **Assumed:** none of the in-range bumps need a source change, **Not verified:** `npm test` and `npm run build` after the install.

## Impact

| Affected | Effect | Severity | Mitigation | Traced by |
|---|---|---|---|---|
| Studio dev server and production build | They run Next.js 16.4.6 and the other in-range patches and minors | low | Stay inside current majors. Majors that change APIs are left out | npm outdated and package.json:39 |
| Unit tests and knip | vitest 5.1.2 and knip 6.49.0 replace the current dev tools | low | Dev-only. Tests are the check | npm outdated |

## Change plan

| Category | Files | Change | Breaking | Risk | Rollback |
|---|---|---|---|---|---|
| Data model | none | Not applicable, no stored data changes | no | none | none |
| Public contracts | none | Not applicable, no API or page contract changes | no | none | none |
| Temporal workflows | none | Not applicable, Studio does not define Temporal workflows | no | none | none |
| Config and secrets | package.json, package-lock.json | Set each package in the update list to its target version and refresh the lockfile | no | low, all in-range | restore the previous lockfile and ranges |
| Security and tenancy | package.json, package-lock.json | Clear the moderate Next.js advisories reported by npm audit | no | low | same rollback |
| Tests | none | Not applicable, no test code changes unless a bump breaks a test. Verify with npm test and npm audit | no | low | revert the bump that broke the test |
| Docs | none | Not applicable, setup and behaviour stay the same | no | none | none |

## Diagrams

Not applicable, a dependency version bump does not change a flow, a model, or a lifecycle.

## Test cases

| Case | Covers | Type | Steps | Expected |
|---|---|---|---|---|
| Installed versions | AC1 | manual | Install, then read the version of each package in the update list | Each version matches the To column |
| Audit | AC2 | manual | Run npm audit | Zero vulnerabilities |
| Deferred majors | AC3 | manual | Read the installed major of the five deferred packages | resolvers 5, lucide 0.562, eslint 9, TypeScript 5.9, jsdom 30 |
| Tests still pass | AC1 | unit | Run npm test | The existing suite passes |

## Definition of done

- [ ] Every acceptance criterion is covered by a test
- [ ] Docs updated where behaviour, setup or a public contract changed
- [ ] Review rounds in ship.md resolved
- [ ] PR opened and linked to the issue

## Change requests

None yet.

## Developer notes
