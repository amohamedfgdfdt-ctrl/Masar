#!/bin/sh
# JVM parity + timezone-invariance check: adhan-java 1.2.1 (native layer) vs the
# vendored adhan.esm.js scheduler (web layer).
# 1) Library parity: several methods/dates incl. DST switch days and year boundary.
# 2) Schedule alignment: native day loop (Align.java) vs notif-schedule.js buildSchedule,
#    run under device timezones Africa/Cairo, America/New_York and Pacific/Kiritimati.
#    The alarm epoch and id must be IDENTICAL across timezones (true-instant invariant)
#    and identical between the two implementations.
# Usage: sh tests/parity/run-parity.sh   (needs JAVA_HOME JDK 17+ and node; run
# ./gradlew assembleDebug once first so the adhan jar is in the Gradle cache)
set -e
JAR=$(echo ~/.gradle/caches/modules-2/files-2.1/com.batoulapps.adhan/adhan/1.2.1/*/adhan-1.2.1.jar)
[ -f "$JAR" ] || { echo "adhan jar not in gradle cache - run ./gradlew assembleDebug once first"; exit 1; }
rm -rf /tmp/masar-parity && mkdir -p /tmp/masar-parity
cp tests/parity/Parity2.java tests/parity/Align.java /tmp/masar-parity/
cd /tmp/masar-parity
"$JAVA_HOME/bin/javac" -cp "$JAR" Parity2.java Align.java
echo "== library parity (JVM adhan-java) =="
"$JAVA_HOME/bin/java" -cp ".:$JAR" Parity2
NOW=$(node -e 'console.log(Date.UTC(2026,5,15,8,0,0))')
for pair in "Africa/Cairo:cairo" "America/New_York:ny" "Pacific/Kiritimati:kir"; do
  TZ="${pair%%:*}"; tag="${pair##*:}"
  "$JAVA_HOME/bin/java" -Duser.timezone="$TZ" -cp ".:$JAR" Align 30.0444 31.2357 10 "$NOW" | sort -n > "/tmp/masar-parity/aj-$tag.txt"
  (cd "$OLDPWD" && TZ="$TZ" node --input-type=module -e "
import * as NS from './src/services/notif-schedule.js';
import { calcDayInstants } from './src/services/prayer-calculator.js';
const w = NS.buildSchedule({ now: new Date($NOW), days: 10, timesFor: (d) => { const r = calcDayInstants(30.0444, 31.2357, d); if (!r) return null; r[3] = new Date(r[3].getTime() + 2 * 60000); return r; }, enabled: {}, globalEnabled: true });
console.log(w.map(n => n.id + ' ' + n.at.getTime()).join('\n'));
" > "/tmp/masar-parity/js-$tag.txt")
done
ok=1
for f in "aj-ny aj-cairo" "aj-kir aj-cairo" "js-ny js-cairo" "js-kir js-cairo" "aj-cairo js-cairo" "aj-ny js-ny"; do
  set -- $f
  if diff -q "/tmp/masar-parity/$1.txt" "/tmp/masar-parity/$2.txt" >/dev/null; then echo "SAME: $1 == $2"; else echo "DIFF: $1 != $2"; ok=0; fi
done
[ "$ok" = 1 ] && echo "PARITY-OK: epochs+ids timezone-invariant and identical JVM-vs-JS" || exit 1
