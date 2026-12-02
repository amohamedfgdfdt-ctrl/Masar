package com.masar.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/* Bounded native renewal: on boot, time/timezone/date change, app update, or
   the self-renewal alarm, recompute the next 30 days of prayer times natively
   (adhan-java, same algorithm as the web app's JS adhan) and re-arm the exact
   alarms. Work runs off the main thread via goAsync; no persistent service. */
public class PrayerRescheduleReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        final PendingResult pending = goAsync();
        final Context app = context.getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    NativePrayerScheduler.reschedule(app);
                } finally {
                    pending.finish();
                }
            }
        }, "masar-reschedule").start();
    }
}
