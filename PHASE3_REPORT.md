# Masar Phase 3: Data Layer and Core Features

Incremental on top of v1.5. No rebuild. No APK change, no native notification work.

## Features
**Habits** (independent of tasks): create / edit / delete (confirmation sheet), icon, category, frequency (daily, specific weekdays, N times per week), start date, pause/resume. Complete and undo per day, never duplicated. Current and best streak (day-based; week-based for weekly habits), 30-day rate, this-week / this-month counts, 4-week consistency, 28-day grid where past days can be ticked or undone. Days a habit is not scheduled, paused days and days before the start date are never counted as misses. Today not yet done does not break a streak.

**Goals**: short or long term, category, start and target date, optional numeric target + unit (progress = current / target), manual percent, or milestones. Complete, archive, reactivate, edit, delete (confirmation). Active / completed / archived lists are separate. A passed target date only shows a "late" badge; it never completes the goal.

**Advanced tasks**: recurrence daily, weekly, selected weekdays, monthly (day 31 clamps to month end), custom interval (every N days/weeks/months). Each occurrence is its own task with a stable id `seriesId_YYYY-MM-DD`; completing one never completes the series or another occurrence. Generation is idempotent (no duplicates), a deleted occurrence does not come back, catch-up after a long absence is capped at 60 days. Editing a series never changes done or past occurrences. Deleting a series keeps completed history. Overdue badge and count, filters Today / Upcoming / Overdue / Completed / Recurring, reschedule (today / tomorrow / next week / any date), cancel and re-activate, pause a series.

**Dashboard** on home: today's tasks done/total, overdue count, today's habits done/scheduled, active goals average %. Each tile opens its page. Home tiles added for Habits and Goals; FAB menu has new entries.

## Data architecture
- Stable ids everywhere (`h…`, `g…`, `r…`, tasks `t…`). New task ids no longer use bare `Date.now()` (collision risk).
- Storage keys (all `dv_` prefixed): `habits`, `hlog`, `goals`, `rec` (new); `tasks` gains optional `rid`, `x` (cancelled), `c` (completion date).
- `dv_version` 1 -> 2. Migration v1->v2: takes a verified safety copy (`dv_premigrate`), makes duplicate task ids unique (first keeps its id), writes the version LAST, and on any failure restores every touched key and keeps version 1 so it can run again. New keys need no conversion (empty defaults). Existing data is preserved byte for byte except duplicate task ids.
- Backup format 3 -> 4 (adds the four keys). Format-3 backups still restore (new sections become empty). Restore is full replacement with automatic safety copy, rollback on write failure, and one-time undo (the undo covers the new keys).
- Validation: every new section is validated on load (invalid data is copied to `dv_corrupt_<key>`, never silently overwritten) and before every save (`svv`); backups are validated before import.
- Dates use UTC day-number arithmetic on `YYYY-MM-DD` strings, so DST and the device timezone cannot shift a date.
- Week starts on Saturday.

## Files
Added: `src/core/{dateutil,recur,habits,goals}.js`, `src/features/{habits,goals,dashboard}.js`, `src/ui/forms.js`, `src/styles/phase3.css`, `tests/phase3-tests.js`, `PHASE3_REPORT.md`.
Modified: `index.html`, `package.json` (npm test also runs the Phase 3 tests), `src/main.js`, `src/store.js`, `src/core/{backup,constants,index}.js`, `src/features/{tasks,backup}.js`, `src/ui/{navigation,sheets}.js`, `tests/run-tests.js` (constants only: format numbers and key lists; no assertion removed or loosened).
Untouched: sw.js logic, scripts, the APK, notification code.

## Tests (exact)
- `tests/run-tests.js`: 87 passed, 0 failed (same count as before Phase 3).
- `tests/phase3-tests.js`: 39 passed, 0 failed (dates 2, habits 9, goals 6, recurring 12, data integrity 10).
- Total 126, both under `TZ=UTC` and `TZ=Africa/Cairo`.
- Data integrity tests: migration with duplicate ids, interrupted migration rollback (two failure points, then a successful re-run), backup/restore round trip of all new data, undo of a restore, invalid backup rejected with nothing changed, format-3 backup restore, corrupt data detection.
- UI smoke in headless Chrome against the built app (16 checks, all pass): create/complete/undo a habit (one log entry), create a goal and update progress (25%), create a daily recurring task, complete one occurrence (series stays), filters, dashboard numbers. Screenshots of home, habits, goals, tasks and two detail sheets were inspected: Arabic RTL, Phase 2 look. The smoke script is not part of the repo.
- **Offline check (service worker active, real Chrome headless):** the built app registered its service worker (28 entries in the cache), then the local server was stopped so there was no network. Reload and a fresh load worked offline, and the 16 habit / goal / recurring-task / filter / dashboard checks above all passed offline, with data kept in localStorage across a further offline reload. Not tested on a physical device.
- **APK:** `masar-debug.apk` in the repo is byte-for-byte the one already deployed (unchanged). Phase 3 is the web release only. The APK does not contain the Phase 3 features.

## Build
`VITE_BASE=/Masar/ npm run build`: success, 27 files precached by sw.js. CI uses the default base.

## Known limitations
- Not tested on a physical device. No native notifications for habits or tasks (out of scope, app-only later).
- Recurring occurrences are created when the app is opened (and on day change), not in the background.
- Editing a recurring series regenerates today's and future not-done occurrences; manual edits to those specific occurrences are replaced.
- Monthly rule uses the start date's day of month. Custom intervals are every N days / weeks / months, no "nth weekday of month".
- Weekly-count habits count per Saturday-to-Friday week.
- The old single "هدفك دائماً" text on home is unchanged and separate from the new Goals.
- The task page quick-add still makes simple one-off tasks; recurrence is set from "مهمة بتفاصيل أو تكرار".

## Deployment
Push to main. `.github/workflows/deploy.yml` runs `npm ci`, `npm test` under UTC and Africa/Cairo, then builds and deploys, so a failing test blocks deploy. No new dependencies.

## Fix 1 (after first device test): completed task showed a red "late" badge
Root cause: the overdue logic itself was right (completed and cancelled tasks are never counted overdue, never in the Overdue filter), but the badge on each row was drawn by a separate function that only compared the task date with today. In the Completed / Recurring / Upcoming lists a completed task with an old date therefore showed "متأخرة N يوم". Not a data or migration problem: legacy tasks keep `done:true` untouched (a regression test checks this). Fix: one shared rule `dueBadge` (no late/upcoming badge for completed or cancelled tasks; they show their date in a neutral badge). The list also gets more bottom padding so the floating + button no longer sits on the last row. Tests: 87 + 41 pass under UTC and Africa/Cairo (2 new: legacy-shaped completed data never late; migration keeps completed legacy tasks completed). Checked in headless Chrome with legacy-shaped data: Completed list shows neutral dates, Overdue shows only the open old task, and after scrolling to the end the last row is clear of the + button.
