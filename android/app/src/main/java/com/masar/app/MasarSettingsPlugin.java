package com.masar.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/* Mirrors prayer-notification settings into native SharedPreferences so the
   native reschedule receiver can recompute date-correct prayer times while the
   app is closed (boot, timezone/date change, app update). */
@CapacitorPlugin(name = "MasarSettings")
public class MasarSettingsPlugin extends Plugin {
    @PluginMethod
    public void sync(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = c.getSharedPreferences("masar_prayer", Context.MODE_PRIVATE);
        JSObject o = call.getObject("settings") != null ? call.getObject("settings") : new JSObject();
        SharedPreferences.Editor e = p.edit();
        e.putBoolean("enabled", o.optBoolean("enabled", false));
        e.putFloat("lat", (float) o.optDouble("lat", 0));
        e.putFloat("lon", (float) o.optDouble("lon", 0));
        e.putString("sound", o.optString("sound", "default"));
        String[] keys = {"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"};
        for (String k : keys) {
            e.putInt("adj_" + k, o.optInt("adj_" + k, 0));
            e.putBoolean("en_" + k, o.optBoolean("en_" + k, true));
        }
        e.apply();
        NativePrayerScheduler.reschedule(c);
        call.resolve();
    }
}
