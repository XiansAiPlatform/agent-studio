# Log for #186 Bump Next.js past the moderate audit advisories

Short entries, newest last, written with `xians-dlc log --title "..."`. What was done, decided and verified, so
the next session can continue without re-reading everything. Clarifications that leave the acceptance criteria
unchanged go here too.

## 2026-11-30 13:29 Installed the in-range bumps

Updated the 13 packages in the spec. npm audit reports 0 vulnerabilities. npm test passed 328 tests. npm run build compiled on Next.js 16.4.6. Deferred majors unchanged.

## 2026-11-30 13:37 Resolved the merge with main

package.json and package-lock.json conflicted. Kept our newer ranges. npm test passed 587 tests and npm run build compiled on Next.js 16.4.6.

## 2026-12-01 05:25 Patched cross-spawn

npm audit reported a critical command-injection advisory in cross-spawn 7.0.6, pulled in by eslint. npm audit fix moved it to 7.1.2. npm audit now reports 0 vulnerabilities.
