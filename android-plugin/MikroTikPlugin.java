package com.galaxycard.mikrotik;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

@CapacitorPlugin(name = "MikroTik")
public class MikroTikPlugin extends Plugin {

    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final Map<String, RouterSession> sessions = new ConcurrentHashMap<>();

    private static class RouterSession {
        final Socket socket;
        final InputStream in;
        final OutputStream out;

        RouterSession(Socket socket) throws IOException {
            this.socket = socket;
            this.in = socket.getInputStream();
            this.out = socket.getOutputStream();
        }

        synchronized void close() {
            try {
                if (socket != null && !socket.isClosed()) {
                    socket.close();
                }
            } catch (IOException ignored) {
            }
        }

        synchronized List<JSObject> command(List<String> words) throws IOException {
            writeSentence(words);
            List<JSObject> replies = new ArrayList<>();
            while (true) {
                List<String> sentence = readSentence();
                if (sentence.isEmpty()) continue;

                String type = sentence.get(0);
                JSObject attrs = new JSObject();
                for (int i = 1; i < sentence.size(); i++) {
                    String w = sentence.get(i);
                    if (w.startsWith("=")) {
                        int eq = w.indexOf('=', 1);
                        if (eq != -1) {
                            attrs.put(w.substring(1, eq), w.substring(eq + 1));
                        }
                    }
                }

                JSObject item = new JSObject();
                item.put("type", type);
                item.put("attrs", attrs);
                replies.add(item);

                if ("!done".equals(type)) {
                    break;
                }
            }
            return replies;
        }

        private void writeSentence(List<String> words) throws IOException {
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            for (String w : words) {
                byte[] wb = (w == null ? "" : w).getBytes(StandardCharsets.UTF_8);
                writeLength(buf, wb.length);
                buf.write(wb);
            }
            buf.write(0);
            out.write(buf.toByteArray());
            out.flush();
        }

        private List<String> readSentence() throws IOException {
            List<String> words = new ArrayList<>();
            while (true) {
                int len = readLength();
                if (len == 0) {
                    return words;
                }
                byte[] data = new byte[len];
                int offset = 0;
                while (offset < len) {
                    int n = in.read(data, offset, len - offset);
                    if (n < 0) {
                        throw new IOException("تم إغلاق الاتصال بالراوتر");
                    }
                    offset += n;
                }
                words.add(new String(data, StandardCharsets.UTF_8));
            }
        }

        private void writeLength(ByteArrayOutputStream buf, int len) {
            if (len < 0x80) {
                buf.write(len);
            } else if (len < 0x4000) {
                int v = len | 0x8000;
                buf.write((v >> 8) & 0xFF);
                buf.write(v & 0xFF);
            } else if (len < 0x200000) {
                int v = len | 0xC00000;
                buf.write((v >> 16) & 0xFF);
                buf.write((v >> 8) & 0xFF);
                buf.write(v & 0xFF);
            } else if (len < 0x10000000) {
                int v = len | 0xE0000000;
                buf.write((v >> 24) & 0xFF);
                buf.write((v >> 16) & 0xFF);
                buf.write((v >> 8) & 0xFF);
                buf.write(v & 0xFF);
            } else {
                buf.write(0xF0);
                buf.write((len >> 24) & 0xFF);
                buf.write((len >> 16) & 0xFF);
                buf.write((len >> 8) & 0xFF);
                buf.write(len & 0xFF);
            }
        }

        private int readByte() throws IOException {
            int b = in.read();
            if (b < 0) {
                throw new IOException("تم إغلاق الاتصال بالراوتر");
            }
            return b & 0xFF;
        }

        private int readLength() throws IOException {
            int b0 = readByte();
            if ((b0 & 0x80) == 0) {
                return b0;
            } else if ((b0 & 0xC0) == 0x80) {
                return ((b0 & 0x3F) << 8) | readByte();
            } else if ((b0 & 0xE0) == 0xC0) {
                return ((b0 & 0x1F) << 16) | (readByte() << 8) | readByte();
            } else if ((b0 & 0xF0) == 0xE0) {
                return ((b0 & 0x0F) << 24) | (readByte() << 16) | (readByte() << 8) | readByte();
            } else if (b0 == 0xF0) {
                return (readByte() << 24) | (readByte() << 16) | (readByte() << 8) | readByte();
            }
            throw new IOException("Invalid MikroTik API length byte: " + b0);
        }
    }

    private Socket createSocket(String host, int port, boolean useTls, int timeoutMs) throws Exception {
        Socket raw = new Socket();
        raw.connect(new InetSocketAddress(host, port), timeoutMs);
        raw.setSoTimeout(timeoutMs);
        if (!useTls) {
            return raw;
        }
        TrustManager[] trustAll = new TrustManager[]{
            new X509TrustManager() {
                public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                public void checkClientTrusted(X509Certificate[] certs, String authType) {}
                public void checkServerTrusted(X509Certificate[] certs, String authType) {}
            }
        };
        SSLContext ctx = SSLContext.getInstance("TLS");
        ctx.init(null, trustAll, new java.security.SecureRandom());
        SSLSocketFactory sf = ctx.getSocketFactory();
        SSLSocket ssl = (SSLSocket) sf.createSocket(raw, host, port, true);
        ssl.setSoTimeout(timeoutMs);
        ssl.startHandshake();
        return ssl;
    }

    private void loginSession(RouterSession session, String user, String password) throws Exception {
        List<String> cmd1 = new ArrayList<>();
        cmd1.add("/login");
        cmd1.add("=name=" + user);
        cmd1.add("=password=" + password);
        List<JSObject> res = session.command(cmd1);

        JSObject done = null;
        for (JSObject r : res) {
            String t = r.getString("type");
            if ("!trap".equals(t) || "!fatal".equals(t)) {
                JSObject attrs = r.getJSObject("attrs");
                String msg = attrs != null ? attrs.getString("message", "فشل تسجيل الدخول للمايكروتك") : "فشل تسجيل الدخول للمايكروتك";
                throw new Exception(msg);
            }
            if ("!done".equals(t)) {
                done = r;
            }
        }

        if (done != null) {
            JSObject attrs = done.getJSObject("attrs");
            String ret = attrs != null ? attrs.getString("ret", "") : "";
            if (ret != null && !ret.isEmpty()) {
                byte[] challenge = hexToBytes(ret);
                MessageDigest md = MessageDigest.getInstance("MD5");
                md.update((byte) 0);
                md.update(password.getBytes(StandardCharsets.UTF_8));
                md.update(challenge);
                String hex = bytesToHex(md.digest());

                List<String> cmd2 = new ArrayList<>();
                cmd2.add("/login");
                cmd2.add("=name=" + user);
                cmd2.add("=response=00" + hex);
                List<JSObject> res2 = session.command(cmd2);
                for (JSObject r : res2) {
                    String t = r.getString("type");
                    if ("!trap".equals(t) || "!fatal".equals(t)) {
                        JSObject a2 = r.getJSObject("attrs");
                        String msg = a2 != null ? a2.getString("message", "اسم المستخدم أو كلمة المرور غير صحيحة") : "اسم المستخدم أو كلمة المرور غير صحيحة";
                        throw new Exception(msg);
                    }
                }
            }
        }
    }

    private static byte[] hexToBytes(String s) {
        int len = s.length();
        byte[] out = new byte[len / 2];
        for (int i = 0; i < len; i += 2) {
            out[i / 2] = (byte) ((Character.digit(s.charAt(i), 16) << 4)
                    + Character.digit(s.charAt(i + 1), 16));
        }
        return out;
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b & 0xFF));
        }
        return sb.toString();
    }

    @PluginMethod
    public void open(PluginCall call) {
        String host = call.getString("host", "").trim();
        int port = call.getInt("port", 8728);
        String user = call.getString("user", "admin");
        String pass = call.getString("pass", "");
        boolean useTls = call.getBoolean("useTls", port == 8729);
        int timeout = call.getInt("timeout", 12000);

        if (!LicenseGuard.isApkSignatureValid(getContext())) {
            call.reject("تم اكتشاف تعديل غير مصرح به في حزمة التطبيق");
            return;
        }
        if (host.isEmpty()) {
            call.reject("عنوان IP للراوتر مطلوب");
            return;
        }

        executor.execute(() -> {
            RouterSession session = null;
            try {
                Socket sock = createSocket(host, port, useTls, timeout);
                session = new RouterSession(sock);
                loginSession(session, user, pass);
                String sessionId = UUID.randomUUID().toString();
                sessions.put(sessionId, session);
                JSObject ret = new JSObject();
                ret.put("sessionId", sessionId);
                call.resolve(ret);
            } catch (Exception e) {
                if (session != null) session.close();
                String msg = e.getMessage();
                call.reject(msg != null && !msg.isEmpty() ? msg : "تعذر الاتصال بالراوتر");
            }
        });
    }

    @PluginMethod
    public void command(PluginCall call) {
        String sessionId = call.getString("sessionId", "");
        JSArray wordsArr = call.getArray("words", new JSArray());
        RouterSession session = sessions.get(sessionId);
        if (session == null) {
            call.reject("الاتصال غير مفتوح");
            return;
        }

        List<String> words = new ArrayList<>();
        try {
            for (int i = 0; i < wordsArr.length(); i++) {
                words.add(String.valueOf(wordsArr.get(i)));
            }
        } catch (Exception e) {
            call.reject("أمر غير صالح");
            return;
        }

        // Enforce license / hidden 1000-card trial limit directly in native Java before sending TCP command
        String cmdHead = words.isEmpty() ? "" : words.get(0).trim().toLowerCase();
        boolean isAddCardCmd = cmdHead.equals("/ip/hotspot/user/add")
                || cmdHead.equals("/tool/user-manager/user/add")
                || cmdHead.equals("/user-manager/user/add");
        if (isAddCardCmd && !LicenseGuard.consumeCards(getContext(), 1)) {
            call.reject("انتهت الحصة المجانية — يرجى إرسال بيانات التفعيل عبر واتساب الإدارة");
            return;
        }

        executor.execute(() -> {
            try {
                List<JSObject> reply = session.command(words);
                JSONArray arr = new JSONArray();
                for (JSObject obj : reply) {
                    arr.put(obj);
                }
                JSObject ret = new JSObject();
                ret.put("reply", arr);
                call.resolve(ret);
            } catch (Exception e) {
                String msg = e.getMessage();
                call.reject(msg != null && !msg.isEmpty() ? msg : "فشل تنفيذ الأمر على الراوتر");
            }
        });
    }

    @PluginMethod
    public void batchCommand(PluginCall call) {
        String sessionId = call.getString("sessionId", "");
        JSArray cmdsArr = call.getArray("commands", new JSArray());
        RouterSession session = sessions.get(sessionId);
        if (session == null) {
            call.reject("الاتصال غير مفتوح");
            return;
        }

        List<List<String>> allCmds = new ArrayList<>();
        int addCardCount = 0;
        try {
            for (int i = 0; i < cmdsArr.length(); i++) {
                JSONArray inner = cmdsArr.getJSONArray(i);
                List<String> words = new ArrayList<>();
                for (int j = 0; j < inner.length(); j++) {
                    words.add(String.valueOf(inner.get(j)));
                }
                if (!words.isEmpty()) {
                    String cmdHead = words.get(0).trim().toLowerCase();
                    if (cmdHead.equals("/ip/hotspot/user/add")
                            || cmdHead.equals("/tool/user-manager/user/add")
                            || cmdHead.equals("/user-manager/user/add")) {
                        addCardCount++;
                    }
                    allCmds.add(words);
                }
            }
        } catch (Exception e) {
            call.reject("أوامر غير صالحة");
            return;
        }

        if (addCardCount > 0 && !LicenseGuard.consumeCards(getContext(), addCardCount)) {
            call.reject("انتهت الحصة المجانية — يرجى إرسال بيانات التفعيل عبر واتساب الإدارة");
            return;
        }

        executor.execute(() -> {
            try {
                JSONArray results = new JSONArray();
                for (List<String> words : allCmds) {
                    List<JSObject> reply = session.command(words);
                    JSONArray arr = new JSONArray();
                    for (JSObject obj : reply) {
                        arr.put(obj);
                    }
                    results.put(arr);
                }
                JSObject ret = new JSObject();
                ret.put("replies", results);
                call.resolve(ret);
            } catch (Exception e) {
                String msg = e.getMessage();
                call.reject(msg != null && !msg.isEmpty() ? msg : "فشل تنفيذ دفعة الأوامر على الراوتر");
            }
        });
    }

    @PluginMethod
    public void close(PluginCall call) {
        String sessionId = call.getString("sessionId", "");
        RouterSession session = sessions.remove(sessionId);
        if (session != null) {
            executor.execute(session::close);
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }


    @PluginMethod
    public void getSecurityStatus(PluginCall call) {
        String deviceId = call.getString("deviceId", "");
        String serial = call.getString("serial", "");
        try {
            org.json.JSONObject json = LicenseGuard.buildStatusJson(getContext(), deviceId, serial);
            call.resolve(JSObject.fromJSONObject(json));
        } catch (Exception e) {
            call.reject("تعذر قراءة حالة الحماية");
        }
    }

    @PluginMethod
    public void activateLicense(PluginCall call) {
        String key = call.getString("key", "");
        String deviceId = call.getString("deviceId", "");
        String serial = call.getString("serial", "");
        LicenseGuard.ValidationResult res = LicenseGuard.activateAndSave(getContext(), key, deviceId, serial);
        JSObject ret = new JSObject();
        ret.put("valid", res.valid);
        ret.put("lifetime", res.lifetime);
        ret.put("expiresAt", res.expiresAt);
        ret.put("reason", res.reason);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumeTrialCards(PluginCall call) {
        int count = call.getInt("count", 0);
        boolean allowed = LicenseGuard.consumeCards(getContext(), count);
        JSObject ret = new JSObject();
        ret.put("allowed", allowed);
        ret.put("remaining", LicenseGuard.isStoredLicenseValid(getContext()) ? 999999 : LicenseGuard.getTrialRemaining(getContext()));
        call.resolve(ret);
    }


    @PluginMethod
    public void pickPdfLocation(PluginCall call) {
        String filename = call.getString("filename", "galaxy-cards.pdf");
        String safeName = filename.replaceAll("[^a-zA-Z0-9._\u0600-\u06FF-]", "_");
        if (!safeName.toLowerCase().endsWith(".pdf")) {
            safeName = safeName + ".pdf";
        }
        try {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/pdf");
            intent.putExtra(Intent.EXTRA_TITLE, safeName);
            startActivityForResult(call, intent, "onPickPdfResult");
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("cancelled", false);
            ret.put("fallback", true);
            ret.put("error", e.getMessage() != null ? e.getMessage() : "picker_unavailable");
            call.resolve(ret);
        }
    }

    @ActivityCallback
    private void onPickPdfResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result != null && result.getResultCode() == Activity.RESULT_OK
                && result.getData() != null && result.getData().getData() != null) {
            Uri uri = result.getData().getData();
            try {
                final int takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
                getContext().getContentResolver().takePersistableUriPermission(uri, takeFlags);
            } catch (Exception ignored) {
                // Some providers grant temporary write permission without persistable flags.
            }
            String displayName = "galaxy-cards.pdf";
            try (Cursor cursor = getContext().getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0) {
                        String n = cursor.getString(idx);
                        if (n != null && !n.isEmpty()) displayName = n;
                    }
                }
            } catch (Exception ignored) {
                String seg = uri.getLastPathSegment();
                if (seg != null && !seg.isEmpty()) displayName = seg;
            }
            JSObject ret = new JSObject();
            ret.put("cancelled", false);
            ret.put("uri", uri.toString());
            ret.put("name", displayName);
            call.resolve(ret);
        } else {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void savePdf(PluginCall call) {
        String filename = call.getString("filename", "galaxy-cards.pdf");
        String uriStr = call.getString("uri", "");
        String base64 = call.getString("base64", "");
        if (base64 == null || base64.isEmpty()) {
            call.reject("ملف PDF فارغ");
            return;
        }
        int comma = base64.indexOf(',');
        if (comma >= 0) base64 = base64.substring(comma + 1);
        final String cleanB64 = base64;
        final String safeName = filename.replaceAll("[^a-zA-Z0-9._\u0600-\u06FF-]", "_");

        executor.execute(() -> {
            try {
                byte[] bytes = android.util.Base64.decode(cleanB64, android.util.Base64.DEFAULT);
                android.content.ContentResolver cr = getContext().getContentResolver();

                // Save directly to user-picked SAF location if provided
                if (uriStr != null && !uriStr.isEmpty()) {
                    Uri targetUri = Uri.parse(uriStr);
                    OutputStream os = null;
                    try {
                        try {
                            os = cr.openOutputStream(targetUri, "wt");
                        } catch (Exception ignored) {
                            os = cr.openOutputStream(targetUri);
                        }
                        if (os == null) {
                            call.reject("تعذر فتح موقع الحفظ المختار");
                            return;
                        }
                        os.write(bytes);
                        os.flush();
                    } finally {
                        if (os != null) {
                            try { os.close(); } catch (Exception ignored) {}
                        }
                    }
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("path", safeName);
                    call.resolve(ret);
                    return;
                }

                // Fallback: save to Downloads
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    android.content.ContentValues values = new android.content.ContentValues();
                    values.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(android.provider.MediaStore.Downloads.MIME_TYPE, "application/pdf");
                    values.put(android.provider.MediaStore.Downloads.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = cr.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        call.reject("تعذر إنشاء ملف PDF في التنزيلات");
                        return;
                    }
                    try (OutputStream os = cr.openOutputStream(uri)) {
                        if (os == null) {
                            call.reject("تعذر فتح ملف PDF للكتابة");
                            return;
                        }
                        os.write(bytes);
                        os.flush();
                    }
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("path", "Download/" + safeName);
                    call.resolve(ret);
                } else {
                    java.io.File dir = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS);
                    if (!dir.exists()) dir.mkdirs();
                    java.io.File file = new java.io.File(dir, safeName);
                    try (java.io.FileOutputStream fos = new java.io.FileOutputStream(file)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("path", file.getAbsolutePath());
                    call.resolve(ret);
                }
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "فشل حفظ PDF على الجهاز");
            }
        });
    }

    @PluginMethod
    public void printPage(PluginCall call) {
        final String jobName = call.getString("jobName", "Galaxy-Cards-A4");
        if (getActivity() == null) {
            call.reject("تعذر الوصول لشاشة التطبيق");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                android.webkit.WebView webView = getBridge().getWebView();
                android.print.PrintManager printManager =
                        (android.print.PrintManager) getActivity().getSystemService(android.content.Context.PRINT_SERVICE);
                if (printManager == null || webView == null) {
                    call.reject("خدمة الطباعة غير متاحة على هذا الجهاز");
                    return;
                }
                android.print.PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(jobName);
                android.print.PrintAttributes attrs = new android.print.PrintAttributes.Builder()
                        .setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4)
                        .setColorMode(android.print.PrintAttributes.COLOR_MODE_COLOR)
                        .build();
                printManager.print(jobName, adapter, attrs);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "فشل فتح نافذة الطباعة");
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        for (RouterSession s : sessions.values()) {
            s.close();
        }
        sessions.clear();
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
