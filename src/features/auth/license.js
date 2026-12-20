import { TRIAL } from '../../config/constants.js';
/**
 * مدقق مفاتيح الترخيص بتوقيع رقمي غير متماثل (ECDSA P-256 / SHA-256)
 * يحتوي هذا الملف على المفتاح العام فقط (Public Key) — لا يمكن توليد مفاتيح من داخل التطبيق
 * @module features/auth/license
 */

const PUBLIC_JWK = {
  kty: 'EC',
  crv: 'P-256',
  x: '12_w7HHx9PMfcpmO1RIUXfFqPTMjGtayP6IcJK1O2n8',
  y: 'wQPVstyee6AEeEDXrqWNZ62Pc-ng45FgzR20OpOyeF0',
};

const LAST_SEEN_KEY = 'gx_last_seen_ts';
const CLOCK_DRIFT_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes tolerance

function b64UrlToBytes(b64u) {
  const b64 = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToText(bytes) {
  return new TextDecoder().decode(bytes);
}

function textToBytes(str) {
  return new TextEncoder().encode(String(str));
}

let cachedPubKey = null;
async function getPublicKey() {
  if (cachedPubKey) return cachedPubKey;
  cachedPubKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    PUBLIC_JWK,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify']
  );
  return cachedPubKey;
}

export function getLastSeen() {
  try {
    const v = Number(localStorage.getItem(LAST_SEEN_KEY) || 0);
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

export function touchLastSeen(now = Date.now()) {
  try {
    const prev = getLastSeen();
    if (now > prev) localStorage.setItem(LAST_SEEN_KEY, String(now));
  } catch {}
}

/**
 * يتحقق من صحة توقيع مفتاح الترخيص GX2.<payload>.<signature>
 * مع مطابقة Device ID وسيريال الميكروتك ومنع إرجاع ساعة الجهاز للخلف
 */
function getNativeSecurityPlugin() {
  const cap = globalThis.window?.Capacitor;
  if (!cap) return null;
  const isNative = typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : cap.platform === 'android';
  if (!isNative) return null;
  const p = cap.Plugins?.MikroTik;
  return p && typeof p.activateLicense === 'function' ? p : null;
}

export async function validateKey(key, { deviceId, serial }) {
  const nativePlugin = getNativeSecurityPlugin();
  if (nativePlugin) {
    try {
      const res = await nativePlugin.activateLicense({
        key: String(key || '').replace(/\s+/g, ''),
        deviceId: String(deviceId || '').trim().toUpperCase(),
        serial: String(serial || '').trim().toUpperCase(),
      });
      return {
        valid: Boolean(res?.valid),
        lifetime: Boolean(res?.lifetime),
        expiresAt: res?.expiresAt ? Number(res.expiresAt) : null,
        reason: res?.reason || '',
      };
    } catch (err) {
      return { valid: false, reason: err?.message || 'فشل التحقق داخل النظام الأصلي' };
    }
  }
  const clean = String(key || '').replace(/\s+/g, '');
  const parts = clean.split('.');
  if (parts.length !== 3 || parts[0] !== 'GX2') {
    return { valid: false, reason: 'صيغة مفتاح التفعيل غير صحيحة (يجب أن يبدأ بـ GX2.)' };
  }

  const [, payloadB64, sigB64] = parts;
  let sigBytes;
  let payloadBytes;
  try {
    payloadBytes = b64UrlToBytes(payloadB64);
    sigBytes = b64UrlToBytes(sigB64);
  } catch {
    return { valid: false, reason: 'مفتاح التفعيل تالف أو غير مكتمل' };
  }

  let isAuthentic = false;
  try {
    const pubKey = await getPublicKey();
    isAuthentic = await globalThis.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      sigBytes,
      textToBytes(payloadB64)
    );
  } catch {
    return { valid: false, reason: 'تعذر التحقق التشفيري من المفتاح على هذا الجهاز' };
  }

  if (!isAuthentic) {
    return { valid: false, reason: 'توقيع المفتاح غير صالح — المفتاح مزوّر أو معدّل' };
  }

  let payload;
  try {
    payload = JSON.parse(bytesToText(payloadBytes));
  } catch {
    return { valid: false, reason: 'بيانات الترخيص تالفة' };
  }

  const expectedDev = String(deviceId || '').trim().toUpperCase();
  const expectedSer = String(serial || '').trim().toUpperCase();
  if (!payload || payload.v !== 2 || payload.d !== expectedDev || payload.s !== expectedSer) {
    return { valid: false, reason: 'هذا المفتاح لا يطابق معرّف الجهاز أو سيريال الراوتر' };
  }

  const now = Date.now();
  const lastSeen = getLastSeen();
  if (lastSeen > 0 && now + CLOCK_DRIFT_TOLERANCE_MS < lastSeen) {
    return { valid: false, reason: 'تم اكتشاف تغيير في تاريخ/ساعة الجهاز — يرجى ضبط الوقت الصحيح' };
  }

  if (payload.p === 'LIFETIME' || payload.e === 0 || payload.e === null) {
    touchLastSeen(now);
    return { valid: true, expiresAt: null, lifetime: true };
  }

  const expMs = Number(payload.e);
  if (!Number.isFinite(expMs) || now > expMs) {
    return { valid: false, reason: 'انتهت صلاحية مفتاح التفعيل' };
  }

  touchLastSeen(now);
  return { valid: true, expiresAt: expMs, lifetime: false };
}

const TRIAL_USED_KEY = 'gx_trial_cards_used';

export function getTrialUsedCards() {
  try {
    const n = Number(localStorage.getItem(TRIAL_USED_KEY) || 0);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function addTrialUsedCards(count) {
  try {
    const next = getTrialUsedCards() + Math.max(0, Math.floor(Number(count) || 0));
    localStorage.setItem(TRIAL_USED_KEY, String(next));
    return next;
  } catch {
    return getTrialUsedCards();
  }
}

export function getTrialRemaining() {
  return Math.max(0, TRIAL.MAX_CARDS_TOTAL - getTrialUsedCards());
}

export function buildAdminWhatsAppUrl({ deviceId, serial, routerName, ownerName, ownerPhone, ownerAddress }) {
  const phone = String(TRIAL.ADMIN_WHATSAPP || '').replace(/[^0-9]/g, '');
  const saved = getOwnerProfile();
  const n = (ownerName ?? saved.name ?? '').trim();
  const ph = (ownerPhone ?? saved.phone ?? '').trim();
  const ad = (ownerAddress ?? saved.address ?? '').trim();
  const lines = [
    '🔑 طلب تفعيل النسخة الكاملة — Galaxy Card',
    `الراوتر: ${routerName || 'MikroTik'}`,
    `Device ID: ${deviceId || '---'}`,
    `Serial / Software ID: ${serial || '---'}`,
  ];
  if (n) lines.push(`الاسم: ${n}`);
  if (ph) lines.push(`الهاتف: ${ph}`);
  if (ad) lines.push(`العنوان: ${ad}`);
  lines.push('أرغب بتفعيل النسخة الكاملة للبرنامج.');
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

const OWNER_PROFILE_KEY = 'gx_owner_profile';

export function getOwnerProfile() {
  try {
    return JSON.parse(localStorage.getItem(OWNER_PROFILE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function saveOwnerProfile({ name = '', phone = '', address = '' } = {}) {
  try {
    const clean = {
      name: String(name || '').trim(),
      phone: String(phone || '').trim(),
      address: String(address || '').trim(),
    };
    localStorage.setItem(OWNER_PROFILE_KEY, JSON.stringify(clean));
    return clean;
  } catch {
    return {};
  }
}
