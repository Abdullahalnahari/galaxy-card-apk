/**
 * مولّد ومدقق مفاتيح الترخيص
 * ⚠️ DEMO ONLY — يجب أن ينتقل التوليد والتحقق إلى الخادم قبل الإنتاج
 * @module features/auth/license
 */

const SALT = 'GX-DEMO-SALT-v2-CHANGE-IN-PROD';

/* ==================== Hash primitives ==================== */

function fnv1a(str) {
  let h = 0x811c9dc5 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function h4(str) {
  return fnv1a(String(str)).toString(36).toUpperCase().padStart(4, '0').slice(-4);
}

function h8(str) {
  return h4(str) + h4(str + '|seg2');
}

/* ==================== Generate ==================== */

export function generateKey({ deviceId, serial, expiresAt }) {
  if (!deviceId || !serial) throw new Error('deviceId و serial مطلوبان');
  const dh = h8(deviceId.toUpperCase() + '|' + serial.toUpperCase());
  const D1 = dh.slice(0, 4);
  const D2 = dh.slice(4, 8);

  let EXP;
  if (expiresAt === 'lifetime') {
    EXP = 'ZZZZ';
  } else {
    const days = Math.floor(Number(expiresAt) / 86400000);
    EXP = days.toString(36).toUpperCase().padStart(4, '0').slice(-4);
  }

  const CK = h4(D1 + D2 + EXP + SALT);
  return `GX-${D1}-${D2}-${EXP}-${CK}`;
}

/* ==================== Validate ==================== */

export function validateKey(key, { deviceId, serial }) {
  const clean = String(key || '').toUpperCase().replace(/\s+/g, '');

  const m = /^GX-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/.exec(clean);
  if (!m) {
    return { valid: false, reason: 'صيغة المفتاح غير صحيحة' };
  }
  const [, D1, D2, EXP, CK] = m;

  if (h4(D1 + D2 + EXP + SALT) !== CK) {
    return { valid: false, reason: 'رمز التحقق غير صحيح — المفتاح تالف' };
  }

  const dh = h8((deviceId || '').toUpperCase() + '|' + (serial || '').toUpperCase());
  if (D1 !== dh.slice(0, 4) || D2 !== dh.slice(4, 8)) {
    return { valid: false, reason: 'هذا المفتاح لا يطابق معرّف الجهاز أو السيريال' };
  }

  if (EXP === 'ZZZZ') {
    return { valid: true, expiresAt: null, lifetime: true };
  }
  const expMs = parseInt(EXP, 36) * 86400000;
  if (Date.now() > expMs) {
    return { valid: false, reason: 'انتهت صلاحية المفتاح' };
  }
  return { valid: true, expiresAt: expMs, lifetime: false };
}
