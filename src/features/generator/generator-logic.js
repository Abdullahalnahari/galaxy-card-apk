import { CHARSETS } from '../../config/constants.js';

function routerQuote(value, field = 'value') {
  const text = String(value ?? '');
  if (/[\r\n\x00-\x1F\x7F]/.test(text)) throw new Error(`قيمة ${field} تحتوي محارف غير مسموحة`);
  return '"' + text.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s]*[=+@\-]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function getCrypto() {
  const cryptoObj = globalThis.crypto || (typeof window !== 'undefined' ? window.msCrypto : null);
  if (!cryptoObj?.getRandomValues) throw new Error('مولّد الأرقام الآمن غير متاح في هذا السياق');
  return cryptoObj;
}

export function secureRandomString(len, charset) {
  const out = [];
  if (!Number.isInteger(len) || len < 1 || len > 128) throw new Error('طول الكود غير صالح');
  if (typeof charset !== 'string' || charset.length < 2 || charset.length > 256) throw new Error('مجموعة الحروف غير صالحة');
  const chars = [...new Set(charset)];
  const cryptoObj = getCrypto();
  const limit = 256 - (256 % chars.length);
  while (out.length < len) {
    const buf = new Uint8Array(len * 2);
    cryptoObj.getRandomValues(buf);
    for (let b of buf) {
      if (b < limit && out.length < len) out.push(chars[b % chars.length]);
    }
  }
  return out.join('');
}

/* ==================== Bijective Feistel Permutation + Entropy Filter ==================== */

function bigIntSqrt(n) {
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) >> 1n;
  while (y < x) {
    x = y;
    y = (x + n / x) >> 1n;
  }
  return x;
}

function randomKeys(rounds = 6) {
  const cryptoObj = getCrypto();
  const buf = new Uint32Array(rounds * 2);
  cryptoObj.getRandomValues(buf);
  const keys = [];
  for (let i = 0; i < rounds; i++) {
    keys.push((BigInt(buf[i * 2]) << 32n) | BigInt(buf[i * 2 + 1]));
  }
  return keys;
}

function randomOffset(maxN) {
  const cryptoObj = getCrypto();
  const buf = new Uint32Array(4);
  cryptoObj.getRandomValues(buf);
  const r = (BigInt(buf[0]) << 96n) | (BigInt(buf[1]) << 64n) | (BigInt(buf[2]) << 32n) | BigInt(buf[3]);
  return r % maxN;
}

/** دالة خلط غير خطية 64-بت (SplitMix64-inspired) */
function feistelRoundFn(val, roundKey) {
  let z = (val ^ roundKey) & 0xFFFFFFFFFFFFFFFFn;
  z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & 0xFFFFFFFFFFFFFFFFn;
  z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & 0xFFFFFFFFFFFFFFFFn;
  return (z ^ (z >> 31n)) & 0xFFFFFFFFFFFFFFFFn;
}

function createFeistelPermuter(domainSize) {
  const a = bigIntSqrt(domainSize);
  const b = (domainSize + a - 1n) / a;
  const keys = randomKeys(6);

  return function permute(indexBigInt) {
    let x = indexBigInt % domainSize;
    let safety = 0;
    do {
      let L = x / b;
      let R = x % b;
      for (let r = 0; r < keys.length; r++) {
        if ((r & 1) === 0) {
          L = (L + feistelRoundFn(R, keys[r])) % a;
        } else {
          R = (R + feistelRoundFn(L, keys[r])) % b;
        }
      }
      x = L * b + R;
      safety++;
    } while (x >= domainSize && safety < 32);
    return x < domainSize ? x : (x % domainSize);
  };
}

function indexToCode(valBigInt, chars, len) {
  const base = BigInt(chars.length);
  const out = new Array(len);
  let v = valBigInt;
  for (let i = len - 1; i >= 0; i--) {
    out[i] = chars[Number(v % base)];
    v /= base;
  }
  return out.join('');
}

/** فحص قوة الكود ومنع الأنماط السهلة التخمين */
export function isStrongCode(code, charsetLen) {
  const len = code.length;
  if (len <= 3) return true;

  // 1) منع تكرار نفس المحرف 3 مرات متتالية (مثل 111 أو AAA)
  let repeatRun = 1;
  // 2) منع التسلسل المتتالي (مثل 123 أو 987 أو ABC)
  let ascRun = 1;
  let descRun = 1;
  const unique = new Set([code[0]]);

  for (let i = 1; i < len; i++) {
    unique.add(code[i]);
    const prev = code.charCodeAt(i - 1);
    const curr = code.charCodeAt(i);

    if (curr === prev) {
      repeatRun++;
      if (repeatRun >= 3) return false;
    } else {
      repeatRun = 1;
    }

    if (curr - prev === 1) {
      ascRun++;
      if (ascRun >= 3) return false;
    } else {
      ascRun = 1;
    }

    if (prev - curr === 1) {
      descRun++;
      if (descRun >= 3) return false;
    } else {
      descRun = 1;
    }
  }

  // 3) حد أدنى لتنوع المحارف داخل الكود
  const minUnique = Math.min(len >= 6 ? 4 : 3, charsetLen);
  if (unique.size < minUnique) return false;

  return true;
}

function prepareGenerator({ qty, userLen, passLen, authMode, charset, passCharset, prefix = '' }) {
  if (!Number.isInteger(qty) || qty < 1) throw new Error('العدد غير صالح');
  const userChars = [...new Set(charset || CHARSETS.num)];
  if (userChars.length < 2) throw new Error('مجموعة حروف المستخدم غير صالحة');

  const userDomain = BigInt(userChars.length) ** BigInt(userLen);
  if (userDomain < BigInt(qty)) {
    throw new Error('مساحة الأكواد المتاحة أقل من العدد المطلوب — زد طول المستخدم أو اختر أحرفاً وأرقاماً');
  }

  const userPermute = createFeistelPermuter(userDomain);
  const userOffset = randomOffset(userDomain);
  const enforceEntropy = userDomain >= BigInt(qty) * 3n;

  let passChars = null;
  let passDomain = 0n;
  let passPermute = null;
  let passOffset = 0n;
  if (authMode === 'separate') {
    passChars = [...new Set(passCharset || CHARSETS.num)];
    if (passChars.length < 2) throw new Error('مجموعة حروف المرور غير صالحة');
    passDomain = BigInt(passChars.length) ** BigInt(passLen);
    passPermute = createFeistelPermuter(passDomain);
    passOffset = randomOffset(passDomain);
  }

  let userCursor = 0n;
  let passCursor = 0n;

  function nextStrongUser() {
    let skips = 0;
    while (userCursor < userDomain) {
      const candidateIdx = (userOffset + userCursor) % userDomain;
      userCursor++;
      const code = indexToCode(userPermute(candidateIdx), userChars, userLen);
      if (!enforceEntropy || skips >= 25 || isStrongCode(code, userChars.length)) {
        return prefix + code;
      }
      skips++;
    }
    throw new Error('تعذر توليد كود إضافي ضمن المساحة المتاحة');
  }

  function nextStrongPass(username) {
    if (authMode === 'same') return username;
    if (authMode !== 'separate') return '';
    let skips = 0;
    while (true) {
      const candidateIdx = (passOffset + passCursor) % passDomain;
      passCursor++;
      const pcode = indexToCode(passPermute(candidateIdx), passChars, passLen);
      if (skips >= 15 || passDomain < 1000n || isStrongCode(pcode, passChars.length)) {
        return pcode;
      }
      skips++;
    }
  }

  return { nextStrongUser, nextStrongPass };
}

export function generateBatch(opts) {
  const { qty } = opts;
  const { nextStrongUser, nextStrongPass } = prepareGenerator(opts);
  const cards = new Array(qty);
  for (let i = 0; i < qty; i++) {
    const username = nextStrongUser();
    const password = nextStrongPass(username);
    cards[i] = { username, password };
  }
  return cards;
}

/** توليد غير متزامن على دفعات لتجنب تجميد الواجهة عند 10,000+ كرت */
export async function generateBatchAsync(opts, onProgress) {
  const { qty } = opts;
  const { nextStrongUser, nextStrongPass } = prepareGenerator(opts);
  const cards = new Array(qty);
  const chunkSize = 500;

  for (let start = 0; start < qty; start += chunkSize) {
    const end = Math.min(start + chunkSize, qty);
    for (let i = start; i < end; i++) {
      const username = nextStrongUser();
      const password = nextStrongPass(username);
      cards[i] = { username, password };
    }
    if (onProgress) onProgress(end, qty);
    if (end < qty) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  return cards;
}

function pad2(n) { return String(n).padStart(2, '0'); }

/**
 * يبني سكربت RouterOS كامل مع الوقت والحجم والسرعة باستخدام Array.join (سريع لـ 10,000+ كرت)
 * @param {Array} cards
 * @param {Object} profile
 */
export function buildRsc(cards, profile) {
  const days = Math.max(0, Number(profile.days) || 0);
  const hours = Math.max(0, Number(profile.hours) || 0);
  const totalHours = days * 24 + hours;

  const limitVal = Number(profile.limitVal) || 0;
  const limitUnit = profile.limitUnit || 'MB';
  const isUnlimitedData = profile.limit === 'UNLIMITED' || limitVal <= 0;

  const speed = profile.speed || '';
  const hasRateLimit = speed && speed !== 'Unlimited' && speed !== '';

  const shared = Math.max(1, Number(profile.shared) || 1);
  const price = Math.max(0, Number(profile.price) || 0);
  const pname = String(profile.name || 'galaxy').trim();
  if (!/^[\p{L}\p{N} _.-]{1,48}$/u.test(pname)) throw new Error('اسم الباقة يحتوي رموزاً غير مسموحة');
  const system = profile.system || 'Hotspot';
  if (!['Hotspot', 'UserMan', 'Hotspot + UserMan'].includes(system)) throw new Error('نوع النظام غير صالح');
  if (hasRateLimit && !/^\d+(?:k|M|G)?\/\d+(?:k|M|G)?$/i.test(String(speed))) throw new Error('صيغة السرعة غير صالحة');

  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    if (!/^[A-Za-z0-9_.-]{1,32}$/.test(String(card.username || ''))) throw new Error('اسم مستخدم غير صالح');
    if (!/^[A-Za-z0-9_.-]{0,32}$/.test(String(card.password || ''))) throw new Error('كلمة المرور تحتوي رموزاً غير مدعومة في سكربت MikroTik');
  }

  let timeStr = '';
  if (totalHours > 0) {
    if (days > 0) timeStr = days + 'd' + pad2(hours) + ':00:00';
    else timeStr = pad2(hours) + ':00:00';
  }

  let transferBytes = 0;
  let bytesStr = '';
  if (!isUnlimitedData) {
    transferBytes = limitUnit === 'GB' ? limitVal * 1024 * 1024 * 1024 : limitVal * 1024 * 1024;
    bytesStr = limitUnit === 'GB' ? limitVal + 'G' : limitVal + 'M';
  }

  let rx = null, tx = null;
  if (hasRateLimit) {
    const parts = String(speed).split('/');
    rx = parts[0].trim();
    tx = (parts[1] || parts[0]).trim();
  }

  const lines = [];
  const quotedPname = routerQuote(pname, 'اسم الباقة');

  lines.push('# ═══════════════════════════════════════════════════════');
  lines.push('#  Galaxy Card Generator — RouterOS Script');
  lines.push('# ═══════════════════════════════════════════════════════');
  lines.push('#  Profile Name:  ' + pname);
  lines.push('#  System:        ' + system);
  lines.push('#  Price:         ' + price + ' SAR');
  lines.push('#  Validity:      ' + (timeStr || 'Unlimited') + ' (' + totalHours + ' hours)');
  lines.push('#  Data Limit:    ' + (isUnlimitedData ? 'Unlimited' : bytesStr + ' (' + transferBytes + ' bytes)'));
  lines.push('#  Speed:         ' + (hasRateLimit ? speed : 'Unlimited'));
  lines.push('#  Shared Users:  ' + shared);
  lines.push('#  Cards Count:   ' + cards.length);
  lines.push('#  Generated:     ' + new Date().toISOString());
  lines.push('# ═══════════════════════════════════════════════════════\n');

  if (system === 'Hotspot' || system === 'Hotspot + UserMan') {
    lines.push('# ══════════════════════════════════════════');
    lines.push('#  HOTSPOT SECTION');
    lines.push('# ══════════════════════════════════════════\n');
    lines.push('# 1) Create/Update Hotspot User Profile');
    lines.push(':if ([:len [/ip hotspot user profile find name="' + pname + '"]] = 0) do={');
    lines.push('  /ip hotspot user profile add \\');
    lines.push('    name="' + pname + '" \\');
    if (hasRateLimit) lines.push('    rate-limit="' + speed + '" \\');
    lines.push('    shared-users=' + shared);
    lines.push('} else={');
    lines.push('  /ip hotspot user profile set [find name="' + pname + '"] \\');
    if (hasRateLimit) lines.push('    rate-limit="' + speed + '" \\');
    else lines.push('    !rate-limit \\');
    lines.push('    shared-users=' + shared);
    lines.push('}\n');

    lines.push('# 2) Add ' + cards.length + ' Hotspot Users');
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      let cmd = '/ip hotspot user add name="' + c.username + '" password="' + (c.password || '') + '" profile=' + quotedPname;
      if (timeStr) cmd += ' limit-uptime=' + timeStr;
      if (bytesStr) cmd += ' limit-bytes-total=' + bytesStr;
      cmd += ' comment="galaxy-card"';
      lines.push(cmd);
    }
    lines.push('');
  }

  if (system === 'UserMan' || system === 'Hotspot + UserMan') {
    const safeSuf = pname.replace(/[^a-zA-Z0-9_-]/g, '');
    const limName = 'lim_' + (safeSuf || 'profile');
    const toBps = (r) => {
      if (!r) return '';
      const m = String(r).trim().match(/^([\d.]+)\s*([kKmMgG])?$/);
      if (!m) return r;
      const n = Number(m[1]);
      const u = (m[2] || '').toUpperCase();
      if (u === 'K') return String(Math.round(n * 1000));
      if (u === 'M') return String(Math.round(n * 1000000));
      if (u === 'G') return String(Math.round(n * 1000000000));
      return String(Math.round(n));
    };
    const rxBps = toBps(rx);
    const txBps = toBps(tx);
    const hasLimitation = Boolean(timeStr || transferBytes > 0 || rxBps || txBps);

    lines.push('# ══════════════════════════════════════════');
    lines.push('#  USER MANAGER SECTION (RouterOS v6)');
    lines.push('# ══════════════════════════════════════════\n');

    let step = 1;
    if (hasLimitation) {
      lines.push('# ' + step + ') Limitation (الوقت + الحجم + السرعة)');
      step++;
      lines.push(':if ([:len [/tool user-manager profile limitation find name="' + limName + '"]] = 0) do={');
      lines.push('  /tool user-manager profile limitation add \\');
      lines.push('    name="' + limName + '" owner=admin' +
        (timeStr ? ' \\\n    uptime-limit=' + timeStr : '') +
        (transferBytes > 0 ? ' \\\n    transfer-limit=' + transferBytes : '') +
        (rxBps ? ' \\\n    rate-limit-rx=' + rxBps + ' rate-limit-min-rx=' + rxBps : '') +
        (txBps ? ' \\\n    rate-limit-tx=' + txBps + ' rate-limit-min-tx=' + txBps : ''));
      lines.push('} else={');
      lines.push('  /tool user-manager profile limitation set [find name="' + limName + '"]' +
        (timeStr ? ' \\\n    uptime-limit=' + timeStr : '') +
        (transferBytes > 0 ? ' \\\n    transfer-limit=' + transferBytes : ' \\\n    transfer-limit=0') +
        (rxBps ? ' \\\n    rate-limit-rx=' + rxBps + ' rate-limit-min-rx=' + rxBps : '') +
        (txBps ? ' \\\n    rate-limit-tx=' + txBps + ' rate-limit-min-tx=' + txBps : ''));
      lines.push('}\n');
    }

    lines.push('# ' + step + ') User Manager Profile (السعر + الصلاحية)');
    step++;
    lines.push(':if ([:len [/tool user-manager profile find name="' + pname + '"]] = 0) do={');
    lines.push('  /tool user-manager profile add \\');
    lines.push('    name="' + pname + '" \\');
    lines.push('    name-for-users="' + pname + '" \\');
    lines.push('    owner=admin starts-at=logon override-shared-users=' + shared +
      (timeStr ? ' \\\n    validity=' + timeStr : '') +
      ' \\\n    price=' + price);
    if (hasLimitation) {
      lines.push('  /tool user-manager profile profile-limitation add profile="' + pname + '" limitation="' + limName + '"');
    }
    lines.push('} else={');
    lines.push('  /tool user-manager profile set [find name="' + pname + '"]' +
      (timeStr ? ' \\\n    validity=' + timeStr : '') +
      ' \\\n    override-shared-users=' + shared +
      ' \\\n    price=' + price);
    lines.push('}\n');

    lines.push('# ' + step + ') Add & Activate ' + cards.length + ' User Manager Users');
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      lines.push('/tool user-manager user add customer=admin username="' + c.username + '" password="' + (c.password || c.username) + '" shared-users=' + shared + ' comment="galaxy-card"');
      lines.push('/tool user-manager user create-and-activate-profile numbers="' + c.username + '" customer=admin profile="' + pname + '"');
    }
    lines.push('');
  }

  lines.push('# ═══════════════════════════════════════════════════════');
  lines.push('#  END OF SCRIPT');
  lines.push('# ═══════════════════════════════════════════════════════');

  return lines.join('\n');
}

export function buildCsv(cards, profile) {
  const days = Number(profile.days) || 0;
  const hours = Number(profile.hours) || 0;
  const totalHours = days * 24 + hours;
  let bytesStr = 'Unlimited';
  if (profile.limit !== 'UNLIMITED' && Number(profile.limitVal) > 0) {
    bytesStr = profile.limitVal + ' ' + (profile.limitUnit || 'MB');
  }

  const validityStr = days + 'd ' + hours + 'h (' + totalHours + 'h)';
  const speedStr = profile.speed || 'Unlimited';
  const sharedStr = profile.shared || 1;
  const priceStr = profile.price || 0;
  const sysStr = profile.system || '';

  const lines = ['Username,Password,Profile,System,Price,Validity,DataLimit,Speed,Shared'];
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    lines.push([c.username, c.password || '', profile.name, sysStr, priceStr, validityStr, bytesStr, speedStr, sharedStr]
      .map(csvCell).join(','));
  }
  return lines.join('\n') + '\n';
}
