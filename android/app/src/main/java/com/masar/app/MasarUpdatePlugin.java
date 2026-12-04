package com.masar.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.StatFs;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

/* In-app update: download the APK over HTTPS, verify it (SHA-256, package id, higher version,
   same signing certificate as the installed app), then hand it to Android's own package
   installer. Android always shows its confirmation screen: nothing installs silently and
   nothing is uninstalled. App data is never touched. */
@CapacitorPlugin(name = "MasarUpdate")
public class MasarUpdatePlugin extends Plugin {
    private final AtomicBoolean cancel = new AtomicBoolean(false);
    private volatile boolean busy = false;

    private File dir() { return new File(getContext().getCacheDir(), "updates"); }
    private File apk() { return new File(dir(), ApkDownloader.FINAL_NAME); }

    @Override
    public void load() {
        // leftovers from interrupted downloads or from an update that is already installed
        try {
            File d = dir();
            File[] fs = d.listFiles();
            if (fs == null) return;
            for (File f : fs) {
                if (f.getName().endsWith(".part")) { f.delete(); continue; }
                if (f.getName().equals(ApkDownloader.FINAL_NAME)) {
                    PackageInfo ai = archive(f);
                    PackageInfo mine = installed();
                    if (ai == null || mine == null || code(ai) <= code(mine)) f.delete();
                }
            }
        } catch (Exception ignored) { }
    }

    private PackageInfo installed() {
        try {
            Context c = getContext();
            int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            return c.getPackageManager().getPackageInfo(c.getPackageName(), flags);
        } catch (Exception e) { return null; }
    }
    private PackageInfo archive(File f) {
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        return getContext().getPackageManager().getPackageArchiveInfo(f.getAbsolutePath(), flags);
    }
    private static long code(PackageInfo p) { return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode; }

    private static Set<String> certs(PackageInfo p) {
        Set<String> out = new HashSet<>();
        try {
            Signature[] sigs;
            if (Build.VERSION.SDK_INT >= 28) {
                sigs = p.signingInfo == null ? null : p.signingInfo.getApkContentsSigners();
            } else sigs = p.signatures;
            if (sigs == null) return out;
            for (Signature s : sigs) out.add(ApkDownloader.hex(MessageDigest.getInstance("SHA-256").digest(s.toByteArray())));
        } catch (Exception ignored) { }
        return out;
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls();
    }

    @PluginMethod
    public void getInfo(PluginCall call) {
        PackageInfo p = installed();
        if (p == null) { call.reject("no package info", "unknown"); return; }
        JSObject o = new JSObject();
        o.put("versionCode", code(p));
        o.put("versionName", p.versionName == null ? "" : p.versionName);
        o.put("packageName", getContext().getPackageName());
        o.put("canInstall", canInstall());
        call.resolve(o);
    }

    @PluginMethod
    public void download(final PluginCall call) {
        final String url = call.getString("url", "");
        final String sha = call.getString("sha256", "");
        final long size = call.getLong("size", 0L) == null ? 0L : call.getLong("size", 0L);
        if (busy) { call.reject("busy", "download"); return; }
        busy = true; cancel.set(false);
        new Thread(() -> {
            try {
                long free = -1;
                try { File d = dir(); d.mkdirs(); free = new StatFs(d.getAbsolutePath()).getAvailableBytes(); } catch (Exception ignored) { }
                ApkDownloader dl = new ApkDownloader((URL u) -> (HttpURLConnection) u.openConnection(), dir());
                File f = dl.download(url, sha, size, free, (got, total) -> {
                    JSObject e = new JSObject(); e.put("received", got); e.put("total", total);
                    notifyListeners("downloadProgress", e);
                }, cancel);
                PackageInfo ai = archive(f), mine = installed();
                if (ai == null || mine == null || !getContext().getPackageName().equals(ai.packageName)
                        || code(ai) <= code(mine) || certs(ai).isEmpty() || !certs(ai).equals(certs(mine))) {
                    f.delete();
                    call.reject("update does not match the installed app", "incompatible");
                    return;
                }
                JSObject r = new JSObject(); r.put("versionCode", code(ai)); r.put("versionName", ai.versionName);
                call.resolve(r);
            } catch (ApkDownloader.Failure fl) {
                call.reject(fl.getMessage(), fl.code);
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()), "download");
            } finally { busy = false; }
        }, "masar-update-download").start();
    }

    @PluginMethod
    public void cancel(PluginCall call) { cancel.set(true); call.resolve(); }

    @PluginMethod
    public void install(PluginCall call) {
        File f = apk();
        if (!f.isFile()) { call.reject("no downloaded file", "download"); return; }
        if (!canInstall()) { JSObject o = new JSObject(); o.put("needsPermission", true); call.resolve(o); return; }
        try {
            Context c = getContext();
            Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
            JSObject o = new JSObject(); o.put("started", true); call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage()), "install"); }
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        try {
            Context c = getContext();
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage()), "install"); }
    }
}
