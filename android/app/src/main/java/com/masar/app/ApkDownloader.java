package com.masar.app;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/* Secure APK download (HTTPS only, manual redirects that must stay on HTTPS), streamed to a
   ".part" file with a running SHA-256. Pure Java (no Android classes) so it is unit-tested on a JVM.
   The file is renamed to its final name only after every check passed. The APK is never executed. */
final class ApkDownloader {
    interface Opener { HttpURLConnection open(URL url) throws IOException; }
    interface Progress { void on(long received, long total); }

    static final class Failure extends Exception {
        final String code;   // offline | download | checksum | storage | cancelled | manifest
        Failure(String code, String message) { super(message); this.code = code; }
    }

    static final String FINAL_NAME = "masar-update.apk";
    static final String PART_NAME = "masar-update.apk.part";
    private static final int MAX_REDIRECTS = 5;

    private final Opener opener;
    private final File dir;

    ApkDownloader(Opener opener, File dir) { this.opener = opener; this.dir = dir; }

    static boolean isHttps(URL u) {
        return u != null && "https".equalsIgnoreCase(u.getProtocol()) && u.getHost() != null && !u.getHost().isEmpty() && u.getUserInfo() == null;
    }

    static String hex(byte[] b) {
        StringBuilder s = new StringBuilder(b.length * 2);
        for (byte x : b) s.append(String.format(Locale.US, "%02x", x));
        return s.toString();
    }

    private HttpURLConnection connect(String start) throws Failure {
        URL u;
        try { u = new URL(start); } catch (IOException e) { throw new Failure("manifest", "bad url"); }
        for (int i = 0; i <= MAX_REDIRECTS; i++) {
            if (!isHttps(u)) throw new Failure("manifest", "https required");
            HttpURLConnection c;
            try {
                c = opener.open(u);
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(15000);
                c.setReadTimeout(30000);
                c.setRequestProperty("Accept", "application/octet-stream");
                int code = c.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String loc = c.getHeaderField("Location");
                    c.disconnect();
                    if (loc == null) throw new Failure("download", "redirect without location");
                    u = new URL(u, loc);
                    continue;
                }
                if (code != 200) { c.disconnect(); throw new Failure("download", "http " + code); }
                return c;
            } catch (Failure f) { throw f;
            } catch (java.net.UnknownHostException | java.net.ConnectException | java.net.SocketTimeoutException e) {
                throw new Failure("offline", String.valueOf(e.getMessage()));
            } catch (IOException e) { throw new Failure("download", String.valueOf(e.getMessage())); }
        }
        throw new Failure("download", "too many redirects");
    }

    /* Returns the verified file. expectedSha256 / expectedSize are optional (empty / 0). freeBytes < 0 means unknown. */
    File download(String url, String expectedSha256, long expectedSize, long freeBytes, Progress progress, AtomicBoolean cancel) throws Failure {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Failure("storage", "cannot create dir");
        File part = new File(dir, PART_NAME), done = new File(dir, FINAL_NAME);
        part.delete(); done.delete();
        HttpURLConnection c = connect(url);
        try {
            long total = c.getContentLengthLong();
            if (expectedSize > 0 && total > 0 && total != expectedSize) throw new Failure("download", "size differs from manifest");
            long need = total > 0 ? total : expectedSize;
            if (freeBytes >= 0 && need > 0 && freeBytes < need + need / 10 + 1048576) throw new Failure("storage", "not enough space");
            MessageDigest md;
            try { md = MessageDigest.getInstance("SHA-256"); } catch (Exception e) { throw new Failure("download", "no sha-256"); }
            long got = 0, lastTick = 0, lastBytes = 0;
            byte[] buf = new byte[32768];
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part)) {
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (cancel != null && cancel.get()) throw new Failure("cancelled", "cancelled");
                    out.write(buf, 0, n);
                    md.update(buf, 0, n);
                    got += n;
                    long now = System.currentTimeMillis();
                    if (progress != null && (got - lastBytes >= 65536) && now - lastTick >= 100) { progress.on(got, total > 0 ? total : expectedSize); lastTick = now; lastBytes = got; }
                }
                out.getFD().sync();
            } catch (Failure f) { part.delete(); throw f;
            } catch (IOException e) {
                part.delete();
                String m = String.valueOf(e.getMessage());
                throw new Failure(m.contains("ENOSPC") || m.toLowerCase(Locale.US).contains("no space") ? "storage" : "download", m);
            }
            if (total > 0 && got != total) { part.delete(); throw new Failure("download", "interrupted: " + got + "/" + total); }
            if (expectedSize > 0 && got != expectedSize) { part.delete(); throw new Failure("download", "size differs from manifest"); }
            if (got == 0) { part.delete(); throw new Failure("download", "empty"); }
            if (progress != null) progress.on(got, total > 0 ? total : got);
            String actual = hex(md.digest());
            if (expectedSha256 != null && !expectedSha256.isEmpty() && !actual.equalsIgnoreCase(expectedSha256)) { part.delete(); throw new Failure("checksum", "sha-256 mismatch"); }
            if (!part.renameTo(done)) { part.delete(); throw new Failure("storage", "cannot finalize"); }
            return done;
        } finally { c.disconnect(); }
    }
}
