package com.masar.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;
import com.batoulapps.adhan.CalculationMethod;
import com.batoulapps.adhan.CalculationParameters;
import com.batoulapps.adhan.Coordinates;
import com.batoulapps.adhan.PrayerTimes;
import com.batoulapps.adhan.data.DateComponents;
import com.capacitorjs.plugins.localnotifications.LocalNotification;
import com.capacitorjs.plugins.localnotifications.LocalNotificationManager;
import com.capacitorjs.plugins.localnotifications.NotificationChannelManager;
import com.capacitorjs.plugins.localnotifications.NotificationStorage;
import com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher;
import com.getcapacitor.CapConfig;
import com.getcapacitor.JSObject;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/* Native, date-correct prayer notification scheduling. Mirrors the web layer
   (src/services/notif-schedule.js + prayer-calculator.js) exactly:
   - 30 days of exact one-shot alarms, deterministic id per (device-local day, prayer)
   - times computed with the Egyptian General Authority method + per-prayer
     minute adjustments, formatted as Africa/Cairo wall-clock (all supported
     cities are Egyptian), then armed at the device-local clock reading
   - a self-renewal exact alarm at day 29 rolls the window forward while the
     app stays closed, so the horizon never silently expires
   Runs from the boot/time/update broadcast receiver; no persistent service. */
public class NativePrayerScheduler {
    private NativePrayerScheduler() {}

    /* Takbir channel plays through the ALARM stream (bounded: the bundled clip plays once,
       ~11s, and respects system alarm volume/DND rules; no full-screen intent involved).
       Channel sound attributes lock at creation, so this must run before any notification
       posts to the channel; MainActivity also calls it at app start. */
    public static void createTakbirChannel(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel("prayers-takbir-alarm-v4", "تنبيهات الصلاة (تكبير)", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("إشعارات مواقيت الصلاة بصوت التكبير بمستوى صوت المنبّه");
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            ch.setSound(Uri.parse("android.resource://" + context.getPackageName() + "/raw/takbir"), attrs);
            ch.enableVibration(true);
            nm.createNotificationChannel(ch);
        } catch (Throwable t) { Log.e(TAG, "takbir channel create failed", t); }
    }
    static final String PREFS = "masar_prayer";
    static final String ACTION_RESCHEDULE = "com.masar.app.ACTION_RESCHEDULE";
    private static final String TAG = "MasarPrayerSched";
    private static final String[] KEYS = {"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"};
    private static final String[] NAMES = {"الفجر", "الظهر", "العصر", "المغرب", "العشاء"};
    private static final int DAYS = 30;
    private static final int RENEWAL_ID = 1000009; // inside managed cancel range? no: kept outside
    private static final TimeZone CAIRO = TimeZone.getTimeZone("Africa/Cairo");

    public static void reschedule(Context context) {
        try {
            SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (!p.getBoolean("enabled", false)) {
                cancelManaged(context);
                cancelRenewal(context);
                return;
            }
            float lat = p.getFloat("lat", 0f), lon = p.getFloat("lon", 0f);
            if (lat == 0f && lon == 0f) return;

            CapConfig config = CapConfig.loadDefault(context);
            NotificationStorage storage = new NotificationStorage(context);
            LocalNotificationManager manager = new LocalNotificationManager(storage, null, context, config);

            try {
                NotificationChannelManager channels = new NotificationChannelManager(context);
                channels.createChannel(channelJson("prayers-default", "تنبيهات الصلاة", "إشعارات مواقيت الصلاة بصوت التنبيه الافتراضي", true));
                createTakbirChannel(context);
                channels.createChannel(channelJson("prayers-silent", "تنبيهات الصلاة (صامت)", "إشعارات مواقيت الصلاة بدون صوت مع اهتزاز", false));
            } catch (Throwable t) { Log.e(TAG, "channel create failed", t); }

            String channelId = "silent".equals(p.getString("sound", "default")) ? "prayers-silent" : "prayers-default";

            CalculationParameters params = CalculationMethod.EGYPTIAN.getParameters();
            params.adjustments.fajr = p.getInt("adj_Fajr", 0);
            params.adjustments.dhuhr = p.getInt("adj_Dhuhr", 0);
            params.adjustments.asr = p.getInt("adj_Asr", 0);
            params.adjustments.maghrib = p.getInt("adj_Maghrib", 0);
            params.adjustments.isha = p.getInt("adj_Isha", 0);

            SimpleDateFormat cairoHm = new SimpleDateFormat("HH:mm", Locale.US);
            cairoHm.setTimeZone(CAIRO);

            List<LocalNotification> wanted = new ArrayList<>();
            List<Integer> wantedIds = new ArrayList<>();
            long nowMs = System.currentTimeMillis();
            // Iterate Cairo calendar days and arm each prayer at its TRUE instant, so the
            // alarm epoch is identical whatever the device timezone is (matches
            // notif-schedule.js buildSchedule). Only the body text is Cairo wall-clock.
            Calendar today = Calendar.getInstance(CAIRO);
            for (int d = 0; d < DAYS; d++) {
                Calendar day = (Calendar) today.clone();
                day.add(Calendar.DAY_OF_YEAR, d);
                int y = day.get(Calendar.YEAR), mo = day.get(Calendar.MONTH) + 1, dy = day.get(Calendar.DAY_OF_MONTH);
                DateComponents dc = new DateComponents(y, mo, dy);
                PrayerTimes times = new PrayerTimes(new Coordinates(lat, lon), dc, params);
                Date[] pt = {times.fajr, times.dhuhr, times.asr, times.maghrib, times.isha};
                int serial = daySerial(y, mo, dy);
                for (int i = 0; i < 5; i++) {
                    if (!p.getBoolean("en_" + KEYS[i], true)) continue;
                    Date raw = pt[i];
                    if (raw == null) continue;
                    // Round to the nearest minute: matches adhan-js output (and the web
                    // scheduler's instants) and clears sub-second computation noise.
                    Date at = new Date(((raw.getTime() + 30000) / 60000) * 60000);
                    if (at.getTime() <= nowMs) continue; // past times skipped
                    int id = (serial % 100000) * 10 + i + 1;
                    wantedIds.add(id);
                    String[] hm = cairoHm.format(at).split(":");
                    wanted.add(notificationJson(id, NAMES[i], t12(hm), at, channelId));
                }
            }

            // cancel managed-range alarms that are no longer wanted
            cancelStale(context, storage, wantedIds);

            if (!wanted.isEmpty()) {
                try { manager.schedule(null, wanted); } catch (Throwable t) { Log.e(TAG, "schedule failed", t); }
            }
            armRenewal(context);
        } catch (Throwable t) {
            Log.e(TAG, "reschedule failed", t);
        }
    }

    /* Cancel every managed-range pending alarm (used when notifications are disabled). */
    private static void cancelManaged(Context context) {
        try {
            NotificationStorage storage = new NotificationStorage(context);
            cancelStale(context, storage, new ArrayList<Integer>());
        } catch (Throwable t) { Log.e(TAG, "cancelManaged failed", t); }
    }

    private static void cancelStale(Context context, NotificationStorage storage, List<Integer> keep) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        for (String sid : storage.getSavedNotificationIds()) {
            try {
                int id = Integer.parseInt(sid);
                if (id >= 1 && id < 1000010 && !keep.contains(id)) {
                    PendingIntent pi = PendingIntent.getBroadcast(context, id,
                            new Intent(context, TimedNotificationPublisher.class),
                            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
                    if (pi != null && am != null) am.cancel(pi);
                    storage.deleteNotification(sid);
                }
            } catch (Throwable ignored) {}
        }
    }

    /* Self-renewal: one exact alarm near the end of the 30-day window re-runs
       reschedule() while the app stays closed, extending the horizon forever.
       Falls back to inexact when the exact-alarm permission is revoked. */
    private static void armRenewal(Context context) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Calendar at = Calendar.getInstance();
            at.add(Calendar.DAY_OF_YEAR, DAYS - 1);
            at.set(Calendar.HOUR_OF_DAY, 3);
            at.set(Calendar.MINUTE, 0);
            at.set(Calendar.SECOND, 0);
            at.set(Calendar.MILLISECOND, 0);
            PendingIntent pi = renewalIntent(context, PendingIntent.FLAG_UPDATE_CURRENT);
            boolean exact = android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.S || am.canScheduleExactAlarms();
            try {
                if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), pi);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), pi);
            } catch (SecurityException se) {
                Log.e(TAG, "exact alarm denied, using inexact renewal", se);
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), pi);
            }
        } catch (Throwable t) { Log.e(TAG, "armRenewal failed", t); }
    }

    private static void cancelRenewal(Context context) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            PendingIntent pi = renewalIntent(context, PendingIntent.FLAG_NO_CREATE);
            if (pi != null && am != null) am.cancel(pi);
        } catch (Throwable ignored) {}
    }

    private static PendingIntent renewalIntent(Context context, int flags) {
        return PendingIntent.getBroadcast(context, RENEWAL_ID,
                new Intent(context, PrayerRescheduleReceiver.class).setAction(ACTION_RESCHEDULE),
                flags | PendingIntent.FLAG_IMMUTABLE);
    }

    /* Same as notif-schedule.js daySerial: UTC-midnight epoch-day of a Cairo calendar date. */
    private static int daySerial(int y, int m, int d) {
        Calendar utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        utc.clear();
        utc.set(y, m - 1, d);
        return (int) (utc.getTimeInMillis() / 86400000);
    }

    /* Same as notif-schedule.js t12(): 12-hour Arabic suffix from the Cairo HH:mm string. */
    private static String t12(String[] hm) {
        int h = Integer.parseInt(hm[0]);
        String ap = h < 12 ? "ص" : "م";
        int h12 = h % 12 == 0 ? 12 : h % 12;
        return h12 + ":" + hm[1] + " " + ap;
    }

    private static String isoUtc(Date d) {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
        return sdf.format(d);
    }

    private static LocalNotification notificationJson(int id, String name, String time12, Date at, String channelId) {
        JSObject schedule = new JSObject();
        schedule.put("at", isoUtc(at));
        schedule.put("allowWhileIdle", true);
        JSObject o = new JSObject();
        o.put("id", id);
        o.put("title", "حان الآن وقت صلاة " + name);
        o.put("body", name + " " + time12 + " · مَسَار");
        o.put("channelId", channelId);
        o.put("schedule", schedule);
        try {
            return LocalNotification.Companion.buildNotificationFromJSObject(o);
        } catch (ParseException e) {
            throw new IllegalStateException("date parse failed", e);
        }
    }

    private static JSObject channelJson(String id, String name, String desc, boolean sound) {
        JSObject o = new JSObject();
        o.put("id", id);
        o.put("name", name);
        o.put("description", desc);
        o.put("importance", sound ? 5 : 3);
        o.put("visibility", 1);
        o.put("vibration", true);
        if (!sound) o.put("sound", (String) null);
        return o;
    }
}
