#!/bin/bash
echo "═══════════════════════════════════════════"
echo "  🔧 إصلاح PDF الفارغ + سكربت RSC الكامل"
echo "═══════════════════════════════════════════"

# ═══════════ FIX 1: pdf-builder.js ═══════════
cat > src/features/generator/pdf-builder.js << 'PB_END'
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

export async function pickSaveLocation(suggestedName) {
  if (!window.showSaveFilePicker) return null;
  try {
    return await window.showSaveFilePicker({
      suggestedName: suggestedName,
      types: [{ description: 'PDF Document', accept: { 'application/pdf': ['.pdf'] } }]
    });
  } catch (err) {
    if (err.name === 'AbortError') return 'cancelled';
    console.error('[Picker]', err);
    return null;
  }
}

export async function generatePDFFromHTML(container, onPageProgress) {
  // ═══ FIX: Force display block (overrides CSS display:none !important) ═══
  const prevStyle = container.getAttribute('style') || '';
  container.style.setProperty('display', 'block', 'important');
  container.style.setProperty('visibility', 'visible', 'important');
  container.style.setProperty('opacity', '1', 'important');
  container.style.setProperty('position', 'absolute', 'important');
  container.style.setProperty('left', '-99999px', 'important');
  container.style.setProperty('top', '0', 'important');
  container.style.setProperty('width', '210mm', 'important');
  container.style.setProperty('background', '#ffffff', 'important');
  container.style.setProperty('z-index', '-1', 'important');

  // انتظر إعادة تخطيط
  await new Promise(r => setTimeout(r, 200));

  const pages = container.querySelectorAll('.a4-page');
  if (pages.length === 0) {
    container.setAttribute('style', prevStyle);
    throw new Error('لا توجد صفحات للطباعة');
  }

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pw = 210, ph = 297;

  for (let i = 0; i < pages.length; i++) {
    if (i > 0) pdf.addPage();
    if (onPageProgress) onPageProgress(i, pages.length);

    const canvas = await html2canvas(pages[i], {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      allowTaint: true,
      scrollX: 0,
      scrollY: 0,
      onclone: function(clonedDoc) {
        var clonedContainer = clonedDoc.getElementById('print-container');
        if (clonedContainer) {
          clonedContainer.style.cssText = 'display:block!important;position:static!important;left:0!important;top:0!important;width:210mm!important;background:#ffffff!important;';
        }
        var clonedPages = clonedDoc.querySelectorAll('.a4-page');
        clonedPages.forEach(function(pg) {
          pg.style.boxShadow = 'none';
          pg.style.transform = 'none';
          pg.style.margin = '0';
        });
      }
    });

    if (canvas.width === 0 || canvas.height === 0) {
      console.warn('[PDF] Empty canvas on page ' + (i + 1));
      continue;
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, pw, ph);
  }

  container.setAttribute('style', prevStyle);
  return pdf;
}

export async function saveToHandle(pdf, fileHandle) {
  const writable = await fileHandle.createWritable();
  const blob = pdf.output('blob');
  await writable.write(blob);
  await writable.close();
}

export function downloadPDF(pdf, filename) {
  pdf.save(filename);
}
PB_END

# ═══════════ FIX 2: generator-logic.js — RSC شامل ═══════════
cat > src/features/generator/generator-logic.js << 'GL_END'
import { CHARSETS } from '../../config/constants.js';

export function secureRandomString(len, charset) {
  const out = [];
  const chars = charset.split('');
  const cryptoObj = window.crypto || window.msCrypto;
  const limit = 256 - (256 % chars.length);
  while (out.length < len) {
    const buf = new Uint8Array(len * 2);
    cryptoObj.getRandomValues(buf);
    for (let b of buf) {
      if (b < limit && out.length < len) {
        out.push(chars[b % chars.length]);
      }
    }
  }
  return out.join('');
}

export function generateBatch({ qty, userLen, passLen, authMode, charset, passCharset, prefix }) {
  const cards = [];
  const seen = new Set();
  let attempts = 0;
  const maxAttempts = qty * 100;
  while (cards.length < qty && attempts < maxAttempts) {
    attempts++;
    const username = prefix + secureRandomString(userLen, charset);
    if (seen.has(username)) continue;
    seen.add(username);
    let password = '';
    if (authMode === 'separate') password = secureRandomString(passLen, passCharset);
    else if (authMode === 'same') password = username;
    cards.push({ username, password });
  }
  return cards;
}

// ═══════════════════════════════════════════════════════════════
//  RSC SCRIPT — يشمل الوقت + الحجم + السرعة + الأجهزة
// ═══════════════════════════════════════════════════════════════
export function buildRsc(cards, profile) {
  const days = Number(profile.days) || 0;
  const hours = Number(profile.hours) || 0;
  const totalHours = days * 24 + hours;

  // صيغة RouterOS للمدة: 20d00:00:00 أو 20:00:00
  let timeStr = '';
  if (days > 0) {
    timeStr = days + 'd' + String(hours).padStart(2, '0') + ':00:00';
  } else if (hours > 0) {
    timeStr = String(hours).padStart(2, '0') + ':00:00';
  }

  // صيغة الحجم: 2000M أو 10G
  let bytesStr = '';
  if (profile.limit !== 'UNLIMITED') {
    const val = Number(profile.limitVal) || 0;
    const unit = profile.limitUnit || 'MB';
    if (val > 0) bytesStr = unit === 'GB' ? (val + 'G') : (val + 'M');
  }

  // السرعة
  const speed = (profile.speed && profile.speed !== 'Unlimited') ? profile.speed : null;
  let rx = null, tx = null;
  if (speed) {
    const parts = speed.split('/');
    rx = parts[0];
    tx = parts[1] || parts[0];
  }

  const shared = Number(profile.shared) || 1;
  const pname = String(profile.name || 'galaxy-profile').replace(/"/g, '').replace(/[^a-zA-Z0-9\u0600-\u06FF _-]/g, '-');

  let s = '# ═══════════════════════════════════════════════════════════\n';
  s += '#   Galaxy Card Generator — RouterOS Script\n';
  s += '# ═══════════════════════════════════════════════════════════\n';
  s += '# Generated: ' + new Date().toISOString() + '\n';
  s += '# ───────────────────────────────────────────────────────────\n';
  s += '# Profile Name:   ' + pname + '\n';
  s += '# System:         ' + (profile.system || 'Hotspot') + '\n';
  s += '# Price:          ' + (profile.price || 0) + ' SAR\n';
  s += '# Time Limit:     ' + (timeStr || 'Unlimited') + ' (' + totalHours + ' hours)\n';
  s += '# Data Limit:     ' + (bytesStr || 'Unlimited') + '\n';
  s += '# Speed (Rx/Tx):  ' + (speed || 'Unlimited') + '\n';
  s += '# Shared Users:   ' + shared + '\n';
  s += '# Total Cards:    ' + cards.length + '\n';
  s += '# ═══════════════════════════════════════════════════════════\n\n';

  // ═══════ HOTSPOT ═══════
  if (profile.system === 'Hotspot' || profile.system === 'Hotspot + UserMan') {
    s += '\n# ═══════════ HOTSPOT PROFILE ═══════════\n';
    s += '# يحتوي على السرعة وعدد الأجهزة المسموحة\n';
    s += '/ip hotspot user profile\n';
    s += ':if ([:len [find name="' + pname + '"]] = 0) do={\n';
    s += '  add name="' + pname + '"';
    if (speed) s += ' rate-limit="' + speed + '"';
    s += ' shared-users=' + shared;
    s += '\n} else={\n';
    s += '  set [find name="' + pname + '"]';
    if (speed) s += ' rate-limit="' + speed + '"';
    s += ' shared-users=' + shared;
    s += '\n}\n\n';

    s += '# ═══════════ HOTSPOT USERS (' + cards.length + ') ═══════════\n';
    s += '# limit-uptime = الوقت + limit-bytes-total = الحجم\n';
    cards.forEach(function(c) {
      s += '/ip hotspot user add name="' + c.username + '" password="' + (c.password || '') + '"';
      s += ' profile="' + pname + '"';
      if (timeStr) s += ' limit-uptime=' + timeStr;
      if (bytesStr) s += ' limit-bytes-total=' + bytesStr;
      s += ' comment="galaxy-card"\n';
    });
    s += '\n';
  }

  // ═══════ USER MANAGER ═══════
  if (profile.system === 'UserMan' || profile.system === 'Hotspot + UserMan') {
    const plName = 'pl-' + pname;

    s += '\n# ═══════════ USER MANAGER PROFILE-LIMIT (السرعة) ═══════════\n';
    s += '/tool user-manager profile-limit\n';
    s += ':if ([:len [find name="' + plName + '"]] = 0) do={\n';
    s += '  add name="' + plName + '"';
    if (rx) s += ' rate-limit-rx=' + rx;
    if (tx) s += ' rate-limit-tx=' + tx;
    s += '\n} else={\n';
    s += '  set [find name="' + plName + '"]';
    if (rx) s += ' rate-limit-rx=' + rx;
    if (tx) s += ' rate-limit-tx=' + tx;
    s += '\n}\n\n';

    s += '# ═══════════ USER MANAGER PROFILE (الوقت + السعر) ═══════════\n';
    s += '/tool user-manager profile\n';
    s += ':if ([:len [find name="' + pname + '"]] = 0) do={\n';
    s += '  add name="' + pname + '" name-for-users="' + pname + '" starts-when=first-auth';
    if (timeStr) s += ' validity=' + timeStr;
    s += ' price=' + (profile.price || 0);
    if (rx || tx) s += ' profile-limit="' + plName + '"';
    s += '\n} else={\n';
    s += '  set [find name="' + pname + '"]';
    if (timeStr) s += ' validity=' + timeStr;
    s += ' price=' + (profile.price || 0);
    if (rx || tx) s += ' profile-limit="' + plName + '"';
    s += '\n}\n\n';

    s += '# ═══════════ USER MANAGER USERS (' + cards.length + ') ═══════════\n';
    s += '# الوقت والحجم يتم تطبيقهما من الباقة (Profile)\n';
    cards.forEach(function(c) {
      s += '/tool user-manager user add username="' + c.username + '" password="' + (c.password || '') + '" customer=admin profile="' + pname + '" comment="galaxy-card"\n';
    });
    s += '\n';
  }

  s += '# ═══════════════════════════════════════════════════════════\n';
  s += '# END OF SCRIPT\n';
  s += '# الصق هذا السكربت كاملاً في RouterOS Terminal\n';
  s += '# ═══════════════════════════════════════════════════════════\n';

  return s;
}

export function buildCsv(cards, profile) {
  const days = Number(profile.days) || 0;
  const hours = Number(profile.hours) || 0;
  let bytesStr = 'Unlimited';
  if (profile.limit !== 'UNLIMITED') {
    const val = Number(profile.limitVal) || 0;
    const unit = profile.limitUnit || 'MB';
    if (val > 0) bytesStr = val + ' ' + unit;
  }

  let csv = 'Username,Password,Profile,System,Price,TimeLimit,DataLimit,Speed,Shared\n';
  cards.forEach(function(c) {
    csv += '"' + c.username + '","' + (c.password || '') + '","' + profile.name + '","' + profile.system + '","' + (profile.price || 0) + '","' + days + 'd ' + hours + 'h","' + bytesStr + '","' + (profile.speed || '') + '","' + (profile.shared || 1) + '"\n';
  });
  return csv;
}
GL_END

# ═══════════ تنظيف وتشغيل ═══════════
echo "🧹 تنظيف..."
find src -type f -name "*.js" -exec sed -i '/^PB_END$/d; /^GL_END$/d; /^FIX_END$/d' {} \;

echo ""
echo "🔍 التحقق:"
grep -q "limit-bytes-total" src/features/generator/generator-logic.js && echo "  ✓ limit-bytes-total موجود" || echo "  ✗ مفقود"
grep -q "limit-uptime" src/features/generator/generator-logic.js && echo "  ✓ limit-uptime موجود" || echo "  ✗ مفقود"
grep -q "display.*block.*important" src/features/generator/pdf-builder.js && echo "  ✓ display:block!important موجود" || echo "  ✗ مفقود"

echo ""
echo "🔄 إعادة التشغيل..."
rm -rf node_modules/.vite
npm run dev
