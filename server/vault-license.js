import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const DATA_DIR = path.resolve('server/data');
const DB_FILE = path.join(DATA_DIR, 'gs-vault.json');
const SECRET_SALT = process.env.GS_LICENSE_SECRET || 'GS-CARD-MASTER-2026-SEC-KEY';

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

export function readVault() {
  try {
    if (!fs.existsSync(DB_FILE)) return {};
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return {};
  }
}

export function writeVaultKey(key, value) {
  const db = readVault();
  db[key] = value;
  db._updatedAt = new Date().toISOString();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  return true;
}

export function generateServerLicense(deviceId, days = 365, owner = 'ADMIN') {
  const exp = Date.now() + Number(days) * 86400000;
  const payload = `${deviceId}|${exp}|${owner}`;
  const sig = crypto.createHmac('sha256', SECRET_SALT).update(payload).digest('hex').slice(0, 16).toUpperCase();
  const token = Buffer.from(payload).toString('base64url') + '.' + sig;
  writeVaultKey('active_license', { token, deviceId, exp, owner });
  return { ok: true, token, exp, owner };
}

export function verifyServerLicense(token, deviceId) {
  if (!token || !token.includes('.')) return { valid: false, reason: 'صيغة الترخيص غير صالحة' };
  const [b64, sig] = token.split('.');
  try {
    const payload = Buffer.from(b64, 'base64url').toString('utf8');
    const expectedSig = crypto.createHmac('sha256', SECRET_SALT).update(payload).digest('hex').slice(0, 16).toUpperCase();
    if (sig !== expectedSig) return { valid: false, reason: 'توقيع الترخيص مزوّر أو غير مطابق' };
    const [licDevice, expStr, owner] = payload.split('|');
    if (licDevice !== 'ALL' && deviceId && licDevice !== deviceId) {
      return { valid: false, reason: 'الترخيص مخصص لجهاز آخر' };
    }
    if (Date.now() > Number(expStr)) return { valid: false, reason: 'انتهت صلاحية الترخيص' };
    return { valid: true, owner, exp: Number(expStr), daysLeft: Math.ceil((Number(expStr) - Date.now()) / 86400000) };
  } catch {
    return { valid: false, reason: 'فشل فك تشفير الترخيص' };
  }
}
