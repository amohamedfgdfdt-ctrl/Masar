# Masar Phase 4: premium UX/UI polish (web only)

Incremental on top of Phase 3. Identity and colors are unchanged: same dark palette, same gold, no light theme, no new colors. The Android APK is unchanged. This release is web only.

## What was verified and how
- Unit tests: `npm test` = 87 (core) + 41 (Phase 3) + 16 (Phase 4) = 144 passing, under both `TZ=UTC` and `TZ=Africa/Cairo`. No existing test was changed or weakened. (One Phase 3 test file edit: the earlier "late badge for completed tasks" fix tests.)
- `npm run build` passes (base `/Masar/`), service worker precache regenerated.
- Browser check in headless Chrome (not a real phone): `tests/ui-smoke.mjs`, 54 checks passing, 0 console or runtime errors. It covers dashboard ticks, settings persistence, back navigation, task priority, quick dates, month navigation, delete confirmation, stats sections, and no horizontal overflow on 6 pages at 320, 360, 412, 768 and 1280 px wide.
- Offline: after the service worker took control the server was stopped, and the app still loaded offline with the new dashboard and CSS.
- Not verified: a real phone, real touch gestures, screen readers, real notifications. Contrast was kept by reusing existing colors, not measured with a tool.

## UX audit (real findings)
1. The dashboard had no next prayer, no habits and no goals. It now has all of them.
2. Pages opened from home (prayers, planner, adhkar, habits, goals) had no back button, and the bottom bar did not show where you were. Added a back button, browser back support, and home stays highlighted.
3. No settings existed. Added a small settings sheet with only options that change real behavior.
4. Stats had no habit, goal or trend view. Added them.
5. Tasks had no priority. Added high/low priority.
6. Some tap targets were small. Added larger hit areas without changing the look.
7. Habit detail showed only the last weeks. Added a monthly grid with month navigation.
8. Goals with a numeric target needed the edit form to change progress. Added +/- buttons.

## Design improvements
- Smart dashboard: date, next prayer with remaining time, 4 live counters (tasks today, overdue, habits, goals), quick-add buttons, today's habits with inline tick, top 3 active goals. Empty states are tappable.
- Navigation: active state, back button, history integration (browser back closes a sheet first, then returns home).
- Components: gold focus ring, press feedback, check pop animation, consistent bars and chips.
- Habits: 7-day dots on each row, monthly grid (Saturday first).
- Goals: next milestone shown on the card, stepper for measurable goals.
- Stats: weekly (8) / monthly (6) completed-task bars, 30-day habit consistency, goal progress. All real data. No invented scores. A habit with nothing scheduled shows no percentage.
- Tasks: priority badge and chips, quick date chips (today / tomorrow / next week) in quick add, sorting is date, then priority, then time.

## Motion
Only transform and opacity. Reduced motion is respected from the OS or the new setting (class `rm` on the page; animations drop to about 0 ms, particles stop).

## Settings (device-only, key `dv_prefs`)
Motion (auto / reduced), dashboard sections on/off (prayer, quick actions, habits, goals), confirm before deleting a task. These are stored on the device and are not part of the backup file (documented decision, backups stay compatible). Notification settings are not on the web (the sheet says so).

## Decisions
- No light theme: the user asked to keep the identity and colors.
- No `alert`/`confirm` anywhere; destructive actions use the in-app confirmation sheet or an undo toast.
- No loading states: all data is local.
- Week starts on Saturday (as in the rest of the app).
- Priority `p` ('h' or 'l') is optional in backups, so old backups still import and new backups validate.

## Files
Modified: index.html, package.json, PHASE3_REPORT.md, src/core/{backup,index,recur}.js, src/features/{dashboard,goals,habits,prayers,statistics,tasks}.js, src/main.js, src/store.js, src/styles/phase3.css, src/ui/{motion,navigation,sheets}.js, tests/phase3-tests.js.
Added: src/core/{prefs,trends}.js, src/features/prefs-ui.js, src/styles/phase4.css, tests/phase4-tests.js, tests/ui-smoke.mjs (optional browser check, not part of `npm test`), PHASE4_REPORT.md.
The patch also contains the earlier completed-task "late" badge fix.

## Performance
JS bundle about 153 kB (50 kB gzip). No new dependencies. Dashboard refreshes every 15 s, only text and counters.

## Known limitations
- Checked in headless Chrome only.
- Settings are per device.
- Priority has two levels only.

## Deployment
Push to `main`. CI runs `npm ci`, `npm test` under UTC and Africa/Cairo, then builds and deploys to GitHub Pages. No APK change.

## Fix 2: add/edit sheets fit the screen
The shared bottom sheet had no height limit, so tall forms (new goal, new habit) were cut off on phones. The sheet is now capped at the screen height and the forms are more compact (smaller spacing and chips, type and progress-mode rows on one line). Checked in headless Chrome at 320x568, 360x640 and 390x844: the new goal, new habit and new task sheets fit without scrolling. If a sheet is ever taller than the screen (for example the habit detail sheet), its body scrolls instead of being cut off.

## Fix 3: sizing audit (all screens and sheets)
Checked 9 pages (home, tasks, habits, goals, stats, notes, planner, prayers, adhkar) and the new goal, new habit, new task, new note, settings, habit detail and goal detail sheets at 320x568, 360x640, 412x915, 768x1024 and 1280x800 in headless Chrome, with long Arabic titles and seeded data: horizontal overflow, clipped text, small tap targets, sheets taller than the screen.
Found and fixed:
- Planner (weekly schedule) days were squeezed to about 24 px. Cause: my Phase 4 habit dot class `.wd` clashed with the planner's `.wd`. Renamed the dots to `.wdt`. This was a Phase 4 regression.
- Home was wider than the screen on 320 px phones (dashboard grids). Fixed with min-width rules; quick actions become 2 columns under 340 px.
- Stats weekly bars were cut at the edge on 360 px. Fixed.
- Notes close button and goal milestone delete button were too small to tap. Enlarged.
Not changed on purpose: the adhkar pills row and task filter chips scroll sideways by design. On 320x568 phones the chips in add sheets are 28 px high so the form fits. The habit and goal detail sheets are longer than a small screen, so their body scrolls inside the sheet.
Not verified: real phones.
