import com.batoulapps.adhan.*;
import com.batoulapps.adhan.data.DateComponents;
import java.util.*;
import java.text.SimpleDateFormat;

/* Mirrors NativePrayerScheduler's day loop (Cairo-day iteration, true instants).
   Prints "id atMillis" per prayer; identical output under any device timezone proves
   the timezone-independence invariant. */
public class Align {
    public static void main(String[] a) {
        double lat = Double.parseDouble(a[0]), lon = Double.parseDouble(a[1]);
        int days = Integer.parseInt(a[2]);
        TimeZone CAIRO = TimeZone.getTimeZone("Africa/Cairo");
        CalculationParameters params = CalculationMethod.EGYPTIAN.getParameters();
        params.adjustments.maghrib = 2; // exercise adjustments
        long nowMs = Long.parseLong(a[3]);
        Calendar today = Calendar.getInstance(CAIRO);
        today.setTimeInMillis(nowMs);
        for (int d = 0; d < days; d++) {
            Calendar day = (Calendar) today.clone();
            day.add(Calendar.DAY_OF_YEAR, d);
            int y = day.get(Calendar.YEAR), mo = day.get(Calendar.MONTH) + 1, dy = day.get(Calendar.DAY_OF_MONTH);
            PrayerTimes times = new PrayerTimes(new Coordinates(lat, lon), new DateComponents(y, mo, dy), params);
            Date[] pt = {times.fajr, times.dhuhr, times.asr, times.maghrib, times.isha};
            Calendar utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
            utc.clear(); utc.set(y, mo - 1, dy);
            int serial = (int) (utc.getTimeInMillis() / 86400000);
            for (int i = 0; i < 5; i++) {
                Date raw = pt[i];
                if (raw == null) continue;
                Date at = new Date(((raw.getTime() + 30000) / 60000) * 60000);
                if (at.getTime() <= nowMs) continue;
                System.out.println(((serial % 100000) * 10 + i + 1) + " " + at.getTime());
            }
        }
    }
}
