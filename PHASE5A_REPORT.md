# Masar Phase 5A: Android native project completion and APK build

Scope: complete the Android foundation on top of Phases 1 to 4. Nothing was rebuilt. The web app, storage, prayer calculation, notification scheduling and settings are the existing ones.

## What was inspected first (and what the findings were)
- `package.json`: Capacitor 8.6.3 (core, cli, android) and `@capacitor/local-notifications` 8.3.1 were already installed and consistent. Nothing reinstalled.
- The task text said there is no Android platform or Capacitor config. That is true for the GitHub repository (it has no `android/`, no `capacitor.config.json`, and only an old `masar-debug.apk`), but the working project from the earlier notification phase already had a complete generated `android/` project, a valid `capacitor.config.json` (appId `com.masar.app`, name مَسَار, webDir `dist`) and a v1.5 debug APK. So the platform was repaired and committed instead of regenerated. The main gap was that these files never reached the repository.
- Existing and reused as is: `src/services/native-notifications.js`, `src/services/notif-schedule.js`, the notification settings (`npn`, `npnp`, `npsnd`, `padj`), channels (default, silent, takbir), the native `NativePrayerScheduler`, `PrayerRescheduleReceiver` (boot, time, timezone, date, app update) and `MasarSettingsPlugin`, plus their tests and the `takbir` sound.

## Notification connection (verified by code reading and automated tests, not on a device)
1. Five prayers per day for 30 days, as one-shot exact alarms, deterministic ids per Cairo day and prayer. Test: 150 entries, all unique, all in the future.
2. No duplicates: rebuilding gives the same ids and `diffSchedule` cancels nothing.
3. Stale schedules are cancelled (disabled prayer, feature off, days that moved on). Foreign ids are never cancelled.
4. City or adjustment change: times change, ids stay, the sync converges. App start, return to foreground, midnight and timezone change all call the sync.
5. Device timezone does not change the schedule (test under another timezone).
6. Permission request and exact-alarm setting are handled by the existing `requestPerms`.
7. Channels are created by `ensureChannels` and natively for the takbir sound.
8. Works offline: scheduling is local (AlarmManager through the plugin).
Nothing was missing, so no notification code was changed.

## Changes made
Modified:
- `android/app/build.gradle`: version 1.5 (code 6) to 1.6 (code 7); optional release signing read from environment or gradle properties (no secrets in the repo).
- `android/app/src/main/res/values/styles.xml`: dark window, status bar and navigation bar colors from the Masar palette, light status bar icons off.
- `package.json`: scripts `build:android`, `android:debug`, `android:release`, `android:open`; `npm test` now also runs the Phase 5A tests.
- `.gitignore`: Android build output, `local.properties`, keystores.
- `masar-debug.apk`: replaced by the new v1.6 debug APK (the Pages site serves this file as the download).
Added: `android/` (whole project, no build output), `capacitor.config.json`, `android/app/src/main/res/values/colors.xml` (the styles referenced colors that were not defined in source), `ANDROID_BUILD.md`, `PHASE5A_REPORT.md`, `tests/phase5a-tests.js`, `.github/workflows/android-debug.yml` (manual, not run), and the earlier Android notification docs.

## Data persistence
Storage is the existing WebView `localStorage` (`dv_*` keys). No migration, no clearing of WebView storage. The new APK keeps the same package id, the same signing key (checked: same SHA-256 certificate digest as v1.5, `eff29807...be9`) and the same Capacitor config (identical `capacitor.config.json` inside both APKs), so Android updates it in place and the WebView origin stays the same. Phase 4 preferences are stored on the device only. Not tested on a device: restart of the phone, install over the old app.

## Android experience
Edge-to-edge and safe areas: the page uses `viewport-fit=cover` and `env(safe-area-inset-*)`; Capacitor 8's SystemBars plugin handles the insets (code read, default settings kept). Back button: Capacitor goes back in the WebView history, and Phase 4 pushes history entries for pages opened from home, so back returns home before exit. RTL: `supportsRtl=true`. These were not verified on a device.

## Web, PWA and Pages protection
Default `npm run build` still uses base `/Masar/`; the service worker and precache are unchanged (27 files, same version hash as before). The APK uses `VITE_BASE=./` and bundled assets, so it does not need the website.

## Build results
- `npm test`: 87 + 41 + 16 + 14 = 158 passing under `TZ=UTC` and `TZ=Africa/Cairo`.
- `npm run build` (Pages): OK. `VITE_BASE=./ npm run build` + `npx cap sync android`: OK.
- `./gradlew assembleDebug` (JDK 21, SDK 36, Gradle 8.14.3): BUILD SUCCESSFUL. APK: package `com.masar.app`, versionCode 7, versionName 1.6, minSdk 24, target 36, label مَسَار, launcher activity `MainActivity`, signed with the debug key. Permissions in the APK: INTERNET, RECEIVE_BOOT_COMPLETED, WAKE_LOCK, POST_NOTIFICATIONS, SCHEDULE_EXACT_ALARM (exact alarms are used by the existing scheduling strategy).
- `./gradlew assembleRelease` without credentials gives `app-release-unsigned.apk`. With a throwaway test keystore (deleted) it produced a signed APK, so the signing path works. No release APK is delivered because the real key is yours to create (see `ANDROID_BUILD.md`).
- The web files extracted from the new APK were served over HTTP in headless Chrome and passed the 54-check UI smoke test (`tests/ui-smoke.mjs`, 0 console errors).

## Tests on a real device: none
No Android phone or emulator was available. Everything above about launching, notifications firing, boot and update behavior, back button, status bar and keyboard is NOT tested on a device. The existing real-device checklist is in `MASAR_ANDROID_NOTIFICATIONS_TESTS.md`.

## Left for Phase 5B
Real-device notification reliability (screen off, reboot, force-stop behavior, battery optimization, exact-alarm revocation), final tuning, release signing with your key.

## Known limitations
Android does not deliver scheduled notifications to a force-stopped app until it is opened again. The debug APK is signed with the shared debug key; use a release key for distribution. The GitHub Actions APK workflow was not run.

## Install on a phone
See `ANDROID_BUILD.md`: copy `masar-debug.apk`, allow installing from that source, install over the existing app (it updates in place), allow notifications.
