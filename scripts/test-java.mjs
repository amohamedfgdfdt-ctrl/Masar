/* Compiles and runs the JVM checks for ApkDownloader (needs a JDK on PATH). Not part of `npm test`. */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
var out = fs.mkdtempSync('/tmp/masar-java-');
var src = 'android/app/src/main/java/com/masar/app/ApkDownloader.java android/app/src/test-jvm/ApkDownloaderCheck.java';
execSync('javac -d ' + out + ' ' + src, { stdio: 'inherit' });
execSync('java -cp ' + out + ' com.masar.app.ApkDownloaderCheck', { stdio: 'inherit' });
