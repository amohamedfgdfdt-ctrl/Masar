# Building the Masar Android app

The Android project is in `android/` (Capacitor 8, app id `com.masar.app`, name مَسَار). The app uses the web build bundled inside the APK, so it does not need the GitHub Pages site or internet.

## Requirements
JDK 21 (Capacitor 8 needs exactly 21), Android SDK with `platforms;android-36` and `build-tools;36.0.0`, Node 22. Set `JAVA_HOME` and `ANDROID_HOME`, and make sure `android/local.properties` has `sdk.dir=/path/to/sdk` (Android Studio writes it for you; the file is not committed).

## Debug APK
```bash
npm ci
npm test
npm run android:debug          # = VITE_BASE=./ npm run build && npx cap sync android && cd android && ./gradlew assembleDebug
# result: android/app/build/outputs/apk/debug/app-debug.apk
```
`VITE_BASE=./` is required for the APK (relative paths). The GitHub Pages build keeps using plain `npm run build` (base `/Masar/`).

## Open in Android Studio
```bash
npm run build:android && npx cap open android
```

## Signed release APK
1. Create a key once and keep it (and its passwords) outside the repository. Back it up: if you lose it you cannot update the app in place.
   `keytool -genkeypair -v -keystore ~/masar-release.jks -alias masar -keyalg RSA -keysize 2048 -validity 10000`
2. Build with the credentials in the environment (nothing is stored in the repo):
```bash
export MASAR_KEYSTORE=$HOME/masar-release.jks MASAR_KEY_ALIAS=masar
export MASAR_KEYSTORE_PASSWORD=... MASAR_KEY_PASSWORD=...
npm run android:release
# result: android/app/build/outputs/apk/release/app-release.apk
```
Without those variables the release build produces `app-release-unsigned.apk`, which Android will not install.
Important: Android only updates an installed app in place when the new APK has the same signing key. The debug APKs (v1.5 and v1.6) share the standard debug key. A release APK signed with a new key must be installed after uninstalling the debug build, which deletes the app data. Export a backup from the app first.

## Installing the APK on a phone
Copy `app-debug.apk` to the phone, open it, allow "install unknown apps" for the app you opened it from, and install. If a previous Masar (same key) is installed it updates in place and keeps its data. Allow notifications when asked.

## CI
`.github/workflows/android-debug.yml` can build the debug APK on GitHub (manual run, uploaded as an artifact). It was not run by the author.
