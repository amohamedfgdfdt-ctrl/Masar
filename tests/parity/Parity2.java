import com.batoulapps.adhan.*;
import com.batoulapps.adhan.data.DateComponents;
import java.util.*;
import java.text.SimpleDateFormat;

public class Parity2 {
    static String fmt(Date d, String tz) {
        SimpleDateFormat f = new SimpleDateFormat("HH:mm");
        f.setTimeZone(TimeZone.getTimeZone(tz));
        return f.format(d);
    }
    static String row(CalculationParameters p, double lat, double lon, int y, int m, int d, String tz) {
        PrayerTimes t = new PrayerTimes(new Coordinates(lat, lon), new DateComponents(y, m, d), p);
        return fmt(t.fajr, tz) + " " + fmt(t.dhuhr, tz) + " " + fmt(t.asr, tz) + " " + fmt(t.maghrib, tz) + " " + fmt(t.isha, tz);
    }
    public static void main(String[] a) {
        System.out.println("EGY Cairo 2026-03-11   " + row(CalculationMethod.EGYPTIAN.getParameters(), 30.0444, 31.2357, 2026, 3, 11, "Africa/Cairo"));
        System.out.println("MWL Cairo 2026-03-11   " + row(CalculationMethod.MUSLIM_WORLD_LEAGUE.getParameters(), 30.0444, 31.2357, 2026, 3, 11, "Africa/Cairo"));
        System.out.println("KAR Karachi 2026-03-11 " + row(CalculationMethod.KARACHI.getParameters(), 24.8607, 67.0011, 2026, 3, 11, "Asia/Karachi"));
        System.out.println("MWL NY 2026-03-08 DST  " + row(CalculationMethod.MUSLIM_WORLD_LEAGUE.getParameters(), 40.7128, -74.0060, 2026, 3, 8, "America/New_York"));
        System.out.println("MWL NY 2026-11-01 DST  " + row(CalculationMethod.MUSLIM_WORLD_LEAGUE.getParameters(), 40.7128, -74.0060, 2026, 11, 1, "America/New_York"));
        System.out.println("UMM Riyadh 2026-12-31  " + row(CalculationMethod.UMM_AL_QURA.getParameters(), 24.7136, 46.6753, 2026, 12, 31, "Asia/Riyadh"));
        CalculationParameters p = CalculationMethod.EGYPTIAN.getParameters();
        p.adjustments.fajr = 3; p.adjustments.dhuhr = -2; p.adjustments.asr = 1; p.adjustments.maghrib = 2; p.adjustments.isha = -1;
        System.out.println("EGY Cairo adj 3/-2/1/2/-1 " + row(p, 30.0444, 31.2357, 2026, 6, 15, "Africa/Cairo"));
    }
}
