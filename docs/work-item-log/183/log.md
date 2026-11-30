# Log for #183 Deleting Document DB data fails when the range is a full year

Short entries, newest last, written with `xians-dlc log --title "..."`. What was done, decided and verified, so
the next session can continue without re-reading everything. Clarifications that leave the acceptance criteria
unchanged go here too.

## 2026-11-30 12:13 Keep document db reloads inside 365 days

Last 12 months is built from one clock reading. After a delete or create, extendRangeToNow moves the end to now and pulls the start forward only when the span would pass 365 days. The delete request still uses the range on screen. The four new utils tests failed before the helpers existed and pass after them. Typecheck is clean. A click-through was not run because the running Studio checkout is the other branch.
