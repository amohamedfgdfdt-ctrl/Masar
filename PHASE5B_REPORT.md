# Phase 5B: نظام التحديث داخل التطبيق (v1.7 / versionCode 8)

## اللي اتبنى
- `src/core/update.js`: منطق نقي (مقارنة الإصدارات، التحقق من الـmanifest، القرار none/optional/mandatory/invalid، throttle، snooze).
- `src/services/updater.js`: خدمة الفحص (timeout, no-store, حد 64KB, بدون credentials) وحالة التحميل/التثبيت.
- `src/features/update-ui.js` + CSS في `phase4.css`: كارت في الرئيسية، شاشة التحديث RTL (النسخة المثبتة/الجديدة/الحجم/الملاحظات/progress/تثبيت/لاحقًا/إلغاء/خطأ وإعادة محاولة/خطوة الإذن)، صف "التحديثات" في الإعدادات. بتظهر على أندرويد فقط.
- `ApkDownloader.java` (HTTPS فقط حتى في الـredirect، تنزيل لـ`.part` ثم إعادة تسمية، sha256 أثناء التدفق، فحص المساحة، إلغاء، تنظيف عند الفشل) و`MasarUpdatePlugin.java` (getInfo/download/install/openInstallSettings/cancel + فحص اسم الحزمة والإصدار الأعلى وبصمة التوقيع + FileProvider + ACTION_VIEW). مسجّل في `MainActivity`. صلاحية `REQUEST_INSTALL_PACKAGES`.
- `update.json` (بدون APK منشور), `scripts/update-manifest.mjs`, `.github/workflows/release-android.yml`, `RELEASING.md`.
- الـAPK ما بيتنفذ كود منه ولا بيتحمّل ديناميكيًا. ما فيش مسح بيانات ولا إلغاء تثبيت.

## الاختبارات
انظر تقرير الـParent للأرقام الدقيقة. `npm test` (237 = 87+41+16+14+79)، `npm run test:java` (30، منفصل)، `tests/update-ui-smoke.mjs` (24 فحص Chrome headless بمحاكاة plugin و fetch، مش جهاز).

## ما لم يُختبر
جهاز أو محاكي حقيقي (التحميل والتثبيت الفعليين وشاشة مثبّت أندرويد)، تشغيل الـWorkflow على GitHub، إنشاء Release حقيقي، وقرار مفتاح التوقيع (RELEASING.md).
