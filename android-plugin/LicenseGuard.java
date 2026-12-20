package com.galaxycard.mikrotik;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.util.Base64;

import org.json.JSONObject;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;

/**
 * Native Java Security Guard for Galaxy Card APK.
 * - Verifies ECDSA P-256 (SHA-256) license signatures (IEEE P1363 raw 64-byte -> ASN.1 DER).
 * - Protects hidden 1000-card trial counter & anti-clock-rollback lastSeenAt in private SharedPreferences.
 * - Checks APK signing certificate SHA-256 at runtime to detect tampering/re-signing.
 */
public class LicenseGuard {
    private static final String PREF_NAME = "gx_sec_vault_v1";
    private static final String KEY_LICENSE = "lic_token";
    private static final String KEY_DEVICE = "lic_dev";
    private static final String KEY_SERIAL = "lic_ser";
    private static final String KEY_LAST_SEEN = "last_seen_ts";
    private static final String KEY_CARDS_USED = "trial_used_cnt";

    public static final int HIDDEN_TRIAL_LIMIT = 1000;
    private static final long CLOCK_TOLERANCE_MS = 5L * 60L * 1000L;

    // ECDSA P-256 Public Key (safe to embed; private key exists ONLY in Galaxy Keygen)
    private static final String PUB_X_B64U = "12_w7HHx9PMfcpmO1RIUXfFqPTMjGtayP6IcJK1O2n8";
    private static final String PUB_Y_B64U = "wQPVstyee6AEeEDXrqWNZ62Pc-ng45FgzR20OpOyeF0";

    private static PublicKey cachedPubKey;
    private static Boolean cachedApkSigOk = null;
    private static boolean cachedLicValid = false;
    private static long cachedLicCheckedAt = 0L;

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    private static byte[] b64UrlDecode(String s) {
        String norm = s.replace('-', '+').replace('_', '/');
        int pad = (4 - (norm.length() % 4)) % 4;
        StringBuilder sb = new StringBuilder(norm);
        for (int i = 0; i < pad; i++) sb.append('=');
        return Base64.decode(sb.toString(), Base64.DEFAULT);
    }

    private static synchronized PublicKey getPublicKey() throws Exception {
        if (cachedPubKey != null) return cachedPubKey;
        byte[] xb = b64UrlDecode(PUB_X_B64U);
        byte[] yb = b64UrlDecode(PUB_Y_B64U);
        ECPoint point = new ECPoint(new BigInteger(1, xb), new BigInteger(1, yb));
        AlgorithmParameters params = AlgorithmParameters.getInstance("EC");
        params.init(new ECGenParameterSpec("secp256r1"));
        ECParameterSpec ecSpec = params.getParameterSpec(ECParameterSpec.class);
        ECPublicKeySpec pubSpec = new ECPublicKeySpec(point, ecSpec);
        cachedPubKey = KeyFactory.getInstance("EC").generatePublic(pubSpec);
        return cachedPubKey;
    }

    /**
     * Converts IEEE P1363 raw 64-byte ECDSA P-256 signature (r || s) from Web Crypto
     * into ASN.1 DER format required by Java SHA256withECDSA.
     */
    private static byte[] raw64ToDer(byte[] raw) {
        if (raw.length != 64) return raw; // Already DER or invalid
        byte[] r = trimUnsigned(raw, 0, 32);
        byte[] s = trimUnsigned(raw, 32, 32);
        int len = 2 + r.length + 2 + s.length;
        byte[] der = new byte[2 + len];
        int p = 0;
        der[p++] = 0x30;
        der[p++] = (byte) len;
        der[p++] = 0x02;
        der[p++] = (byte) r.length;
        System.arraycopy(r, 0, der, p, r.length);
        p += r.length;
        der[p++] = 0x02;
        der[p++] = (byte) s.length;
        System.arraycopy(s, 0, der, p, s.length);
        return der;
    }

    private static byte[] trimUnsigned(byte[] src, int offset, int len) {
        int start = offset;
        int end = offset + len;
        while (start < end - 1 && src[start] == 0) start++;
        boolean needPad = (src[start] & 0x80) != 0;
        int outLen = (end - start) + (needPad ? 1 : 0);
        byte[] out = new byte[outLen];
        if (needPad) {
            out[0] = 0;
            System.arraycopy(src, start, out, 1, end - start);
        } else {
            System.arraycopy(src, start, out, 0, end - start);
        }
        return out;
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) sb.append(String.format("%02X", b & 0xFF));
        return sb.toString();
    }

    public static boolean isApkSignatureValid(Context ctx) {
        if (cachedApkSigOk != null) return cachedApkSigOk;
        boolean ok = checkApkSignatureUncached(ctx);
        cachedApkSigOk = ok;
        return ok;
    }

    private static boolean checkApkSignatureUncached(Context ctx) {
        String expected = "";
        try {
            expected = BuildConfig.EXPECTED_CERT_SHA256;
        } catch (Throwable ignored) {
            return true;
        }
        if (expected == null || expected.trim().isEmpty()) {
            return true; // Skip check when built without permanent keystore secret
        }
        String normExpected = expected.replace(":", "").trim().toUpperCase();
        try {
            PackageManager pm = ctx.getPackageManager();
            String pkg = ctx.getPackageName();
            Signature[] sigs;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                sigs = pi.signingInfo != null ? pi.signingInfo.getApkContentsSigners() : new Signature[0];
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                sigs = pi.signatures != null ? pi.signatures : new Signature[0];
            }
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            for (Signature sig : sigs) {
                String actual = bytesToHex(md.digest(sig.toByteArray()));
                if (normExpected.equals(actual)) return true;
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    public static class ValidationResult {
        public boolean valid;
        public boolean lifetime;
        public long expiresAt;
        public String reason;

        ValidationResult(boolean valid, boolean lifetime, long expiresAt, String reason) {
            this.valid = valid;
            this.lifetime = lifetime;
            this.expiresAt = expiresAt;
            this.reason = reason;
        }
    }

    public static ValidationResult verifyToken(Context ctx, String token, String deviceId, String serial) {
        if (!isApkSignatureValid(ctx)) {
            return new ValidationResult(false, false, 0, "تم اكتشاف تعديل غير مصرح به في حزمة التطبيق");
        }
        String clean = token == null ? "" : token.replaceAll("\\s+", "");
        String[] parts = clean.split("\\.");
        if (parts.length != 3 || !"GX2".equals(parts[0])) {
            return new ValidationResult(false, false, 0, "صيغة مفتاح التفعيل غير صحيحة (يجب أن يبدأ بـ GX2.)");
        }
        try {
            byte[] payloadBytes = b64UrlDecode(parts[1]);
            byte[] sigRaw = b64UrlDecode(parts[2]);
            byte[] sigDer = raw64ToDer(sigRaw);

            java.security.Signature sig = java.security.Signature.getInstance("SHA256withECDSA");
            sig.initVerify(getPublicKey());
            sig.update(parts[1].getBytes(StandardCharsets.UTF_8));
            if (!sig.verify(sigDer)) {
                return new ValidationResult(false, false, 0, "توقيع المفتاح غير صالح — المفتاح مزوّر أو معدّل");
            }

            JSONObject payload = new JSONObject(new String(payloadBytes, StandardCharsets.UTF_8));
            String expDev = deviceId == null ? "" : deviceId.trim().toUpperCase();
            String expSer = serial == null ? "" : serial.trim().toUpperCase();
            if (payload.optInt("v", 0) != 2
                    || !expDev.equals(payload.optString("d", "").toUpperCase())
                    || !expSer.equals(payload.optString("s", "").toUpperCase())) {
                return new ValidationResult(false, false, 0, "هذا المفتاح لا يطابق معرّف الجهاز أو سيريال الراوتر");
            }

            SharedPreferences p = prefs(ctx);
            long now = System.currentTimeMillis();
            long lastSeen = p.getLong(KEY_LAST_SEEN, 0L);
            if (lastSeen > 0 && now + CLOCK_TOLERANCE_MS < lastSeen) {
                return new ValidationResult(false, false, 0, "تم اكتشاف تغيير في تاريخ/ساعة الجهاز — يرجى ضبط الوقت الصحيح");
            }
            if (now > lastSeen) {
                p.edit().putLong(KEY_LAST_SEEN, now).apply();
            }

            String plan = payload.optString("p", "");
            long expMs = payload.optLong("e", 0L);
            if ("LIFETIME".equals(plan) || expMs == 0L) {
                return new ValidationResult(true, true, 0L, "");
            }
            if (now > expMs) {
                return new ValidationResult(false, false, expMs, "انتهت صلاحية مفتاح التفعيل");
            }
            return new ValidationResult(true, false, expMs, "");
        } catch (Exception e) {
            return new ValidationResult(false, false, 0, "تعذر التحقق التشفيري من المفتاح");
        }
    }

    public static ValidationResult activateAndSave(Context ctx, String token, String deviceId, String serial) {
        ValidationResult res = verifyToken(ctx, token, deviceId, serial);
        cachedLicValid = res.valid;
        cachedLicCheckedAt = System.currentTimeMillis();
        if (res.valid) {
            String clean = token.replaceAll("\\s+", "");
            prefs(ctx).edit()
                    .putString(KEY_LICENSE, clean)
                    .putString(KEY_DEVICE, deviceId.trim().toUpperCase())
                    .putString(KEY_SERIAL, serial.trim().toUpperCase())
                    .apply();
        }
        return res;
    }

    public static boolean isStoredLicenseValid(Context ctx) {
        long now = System.currentTimeMillis();
        if (cachedLicCheckedAt > 0 && (now - cachedLicCheckedAt) < 30000L) {
            return cachedLicValid;
        }
        boolean v = checkStoredLicenseUncached(ctx);
        cachedLicValid = v;
        cachedLicCheckedAt = now;
        return v;
    }

    private static boolean checkStoredLicenseUncached(Context ctx) {
        SharedPreferences p = prefs(ctx);
        String token = p.getString(KEY_LICENSE, "");
        String dev = p.getString(KEY_DEVICE, "");
        String ser = p.getString(KEY_SERIAL, "");
        if (token.isEmpty()) return false;
        return verifyToken(ctx, token, dev, ser).valid;
    }

    public static int getTrialUsed(Context ctx) {
        return Math.max(0, prefs(ctx).getInt(KEY_CARDS_USED, 0));
    }

    public static int getTrialRemaining(Context ctx) {
        return Math.max(0, HIDDEN_TRIAL_LIMIT - getTrialUsed(ctx));
    }

    public static synchronized boolean consumeCards(Context ctx, int count) {
        if (!isApkSignatureValid(ctx)) return false;
        if (isStoredLicenseValid(ctx)) return true;
        int n = Math.max(0, count);
        int used = getTrialUsed(ctx);
        if (used + n > HIDDEN_TRIAL_LIMIT) {
            return false;
        }
        prefs(ctx).edit().putInt(KEY_CARDS_USED, used + n).apply();
        return true;
    }

    public static JSONObject buildStatusJson(Context ctx, String deviceId, String serial) throws Exception {
        JSONObject out = new JSONObject();
        boolean sigOk = isApkSignatureValid(ctx);
        out.put("tamperDetected", !sigOk);
        if (!sigOk) {
            out.put("licensed", false);
            out.put("remaining", 0);
            out.put("exhausted", true);
            out.put("reason", "تم اكتشاف تعديل غير مصرح به في حزمة التطبيق");
            return out;
        }
        SharedPreferences p = prefs(ctx);
        String token = p.getString(KEY_LICENSE, "");
        String d = (deviceId != null && !deviceId.isEmpty()) ? deviceId : p.getString(KEY_DEVICE, "");
        String s = (serial != null && !serial.isEmpty()) ? serial : p.getString(KEY_SERIAL, "");
        ValidationResult res = token.isEmpty()
                ? new ValidationResult(false, false, 0, "")
                : verifyToken(ctx, token, d, s);
        int remaining = getTrialRemaining(ctx);
        out.put("licensed", res.valid);
        out.put("lifetime", res.lifetime);
        out.put("expiresAt", res.expiresAt);
        out.put("remaining", res.valid ? 999999 : remaining);
        out.put("exhausted", !res.valid && remaining <= 0);
        out.put("reason", res.reason);
        return out;
    }
}
