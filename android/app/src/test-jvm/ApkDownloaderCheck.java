package com.masar.app;

import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;

/* Plain JVM checks for ApkDownloader (no Android needed). Exit code 1 on any failure. */
public class ApkDownloaderCheck {
    static int pass = 0, fail = 0;
    static void ok(String name, boolean c) { if (c) pass++; else { fail++; System.out.println("FAIL " + name); } }

    static class Fake extends HttpURLConnection {
        int code; byte[] body; Map<String, String> h = new HashMap<>(); boolean cut; long len;
        Fake(URL u, int code, byte[] body) { super(u); this.code = code; this.body = body; this.len = body == null ? -1 : body.length; }
        public void disconnect() {} public boolean usingProxy() { return false; } public void connect() {}
        public int getResponseCode() { return code; }
        public String getHeaderField(String n) { return h.get(n); }
        public long getContentLengthLong() { return len; }
        public InputStream getInputStream() throws IOException {
            if (cut) return new InputStream() { int i = 0; public int read() throws IOException { if (i++ < 100) return 1; throw new IOException("connection reset"); } public int read(byte[] b, int o, int l) throws IOException { if (i >= 100) throw new IOException("connection reset"); int n = Math.min(l, 100 - i); Arrays.fill(b, o, o + n, (byte) 1); i += n; return n; } };
            return new ByteArrayInputStream(body);
        }
    }
    static String sha(byte[] b) throws Exception { return ApkDownloader.hex(MessageDigest.getInstance("SHA-256").digest(b)); }
    static String code(Callable c) { try { c.run(); return "none"; } catch (ApkDownloader.Failure f) { return f.code; } catch (Exception e) { return "EXC " + e; } }
    interface Callable { void run() throws Exception; }

    public static void main(String[] a) throws Exception {
        Path tmp = Files.createTempDirectory("mu"); File dir = tmp.toFile();
        byte[] data = new byte[300000]; new Random(1).nextBytes(data); String good = sha(data);
        final ApkDownloader.Opener plain = u -> new Fake(u, 200, data);

        ok("https accepted", ApkDownloader.isHttps(new URL("https://a.example/x.apk")));
        ok("http rejected", !ApkDownloader.isHttps(new URL("http://a.example/x.apk")));
        ok("userinfo rejected", !ApkDownloader.isHttps(new URL("https://u:p@a.example/x.apk")));
        ok("file rejected", !ApkDownloader.isHttps(new URL("file:///etc/passwd")));

        File f = new ApkDownloader(plain, dir).download("https://a.example/m.apk", good, data.length, -1, null, new AtomicBoolean());
        ok("good download final name", f.getName().equals("masar-update.apk") && f.length() == data.length);
        ok("good download no part left", !new File(dir, "masar-update.apk.part").exists());
        ok("good download content", Arrays.equals(Files.readAllBytes(f.toPath()), data));
        ok("uppercase sha accepted", code(() -> new ApkDownloader(plain, dir).download("https://a.example/m.apk", good.toUpperCase(), 0, -1, null, null)).equals("none"));

        ok("http url refused", code(() -> new ApkDownloader(plain, dir).download("http://a.example/m.apk", good, 0, -1, null, null)).equals("manifest"));
        ok("checksum mismatch", code(() -> new ApkDownloader(plain, dir).download("https://a.example/m.apk", "0".repeat(64), 0, -1, null, null)).equals("checksum"));
        ok("mismatch deletes files", !new File(dir, "masar-update.apk").exists() && !new File(dir, "masar-update.apk.part").exists());
        ok("size differs from manifest", code(() -> new ApkDownloader(plain, dir).download("https://a.example/m.apk", good, data.length + 5, -1, null, null)).equals("download"));
        ok("low storage", code(() -> new ApkDownloader(plain, dir).download("https://a.example/m.apk", good, data.length, 1000, null, null)).equals("storage"));
        ok("enough storage", code(() -> new ApkDownloader(plain, dir).download("https://a.example/m.apk", good, data.length, 50_000_000L, null, null)).equals("none"));

        // redirects
        ApkDownloader.Opener redirOk = u -> { if (u.getPath().equals("/a")) { Fake r = new Fake(u, 302, null); r.h.put("Location", "https://cdn.example/b.apk"); return r; } return new Fake(u, 200, data); };
        ok("https redirect followed", code(() -> new ApkDownloader(redirOk, dir).download("https://a.example/a", good, 0, -1, null, null)).equals("none"));
        ApkDownloader.Opener redirHttp = u -> { Fake r = new Fake(u, 302, null); r.h.put("Location", "http://evil.example/b.apk"); return r; };
        ok("redirect to http refused", code(() -> new ApkDownloader(redirHttp, dir).download("https://a.example/a", good, 0, -1, null, null)).equals("manifest"));
        ApkDownloader.Opener loop = u -> { Fake r = new Fake(u, 302, null); r.h.put("Location", "https://a.example/a"); return r; };
        ok("redirect loop stops", code(() -> new ApkDownloader(loop, dir).download("https://a.example/a", good, 0, -1, null, null)).equals("download"));

        // http errors / network
        ok("http 404", code(() -> new ApkDownloader(u -> new Fake(u, 404, new byte[0]), dir).download("https://a.example/m", good, 0, -1, null, null)).equals("download"));
        ok("http 500", code(() -> new ApkDownloader(u -> new Fake(u, 500, new byte[0]), dir).download("https://a.example/m", good, 0, -1, null, null)).equals("download"));
        ok("offline (unknown host)", code(() -> new ApkDownloader(u -> { throw new UnknownHostException("x"); }, dir).download("https://a.example/m", good, 0, -1, null, null)).equals("offline"));
        ok("timeout reported offline", code(() -> new ApkDownloader(u -> { throw new SocketTimeoutException("t"); }, dir).download("https://a.example/m", good, 0, -1, null, null)).equals("offline"));
        ok("empty body", code(() -> new ApkDownloader(u -> new Fake(u, 200, new byte[0]), dir).download("https://a.example/m", "", 0, -1, null, null)).equals("download"));

        // interrupted: declared length 1000 but connection resets
        ApkDownloader.Opener cut = u -> { Fake c = new Fake(u, 200, new byte[0]); c.cut = true; c.len = 1000; return c; };
        ok("interrupted download", code(() -> new ApkDownloader(cut, dir).download("https://a.example/m", good, 0, -1, null, null)).equals("download"));
        ok("interrupted leaves no files", !new File(dir, "masar-update.apk").exists() && !new File(dir, "masar-update.apk.part").exists());
        // truncated: server closes early with no error
        ApkDownloader.Opener trunc = u -> { Fake c = new Fake(u, 200, Arrays.copyOf(data, 1000)); c.len = data.length; return c; };
        ok("truncated download", code(() -> new ApkDownloader(trunc, dir).download("https://a.example/m", "", 0, -1, null, null)).equals("download"));

        // cancel
        AtomicBoolean cancel = new AtomicBoolean(true);
        ok("cancel", code(() -> new ApkDownloader(plain, dir).download("https://a.example/m", good, 0, -1, null, cancel)).equals("cancelled"));
        ok("cancel leaves no files", !new File(dir, "masar-update.apk").exists() && !new File(dir, "masar-update.apk.part").exists());

        // progress
        List<long[]> ps = new ArrayList<>();
        new ApkDownloader(plain, dir).download("https://a.example/m", good, 0, -1, (g, t) -> ps.add(new long[]{g, t}), null);
        ok("progress reported", !ps.isEmpty());
        ok("progress ends at 100%", ps.get(ps.size() - 1)[0] == data.length && ps.get(ps.size() - 1)[1] == data.length);
        boolean mono = true; for (int i = 1; i < ps.size(); i++) if (ps.get(i)[0] < ps.get(i - 1)[0]) mono = false;
        ok("progress monotonic", mono);

        System.out.println("java checks: " + pass + " passed, " + fail + " failed");
        System.exit(fail == 0 ? 0 : 1);
    }
}
