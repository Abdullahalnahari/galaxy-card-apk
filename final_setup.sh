#!/bin/bash
echo "════════════════════════════════════════════════"
echo "   🚀 Galaxy Card - Final Auto Installer"
echo "════════════════════════════════════════════════"

echo "⏳ جارٍ تثبيت مكتبة QR Code..."
npm install qrcode > /dev/null 2>&1

echo "📝 تحديث محرك التوليد (generator-logic.js)..."
cat > src/features/generator/generator-logic.js << 'EOF'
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

export function buildRsc(cards, profile) {
  let script = '# Galaxy Card Generator - RouterOS Script\n';
  script += '# Generated: ' + new Date().toISOString() + '\n';
  script += '# Profile: ' + profile.name + ' | System: ' + profile.system + '\n\n';

  cards.forEach(c => {
    if (profile.system === 'Hotspot' || profile.system === 'Hotspot + UserMan') {
      script += '/ip hotspot user add name="' + c.username + '" password="' + c.password + '" profile="' + profile.name + '"\n';
    }
    if (profile.system === 'UserMan' || profile.system === 'Hotspot + UserMan') {
      script += '/tool user-manager user add username="' + c.username + '" password="' + c.password + '" customer=admin\n';
    }
  });
  return script;
}

export function buildCsv(cards, profile) {
  let csv = 'Username,Password,Profile,System,Price\n';
  cards.forEach(c => {
    csv += '"' + c.username + '","' + c.password + '","' + profile.name + '","' + profile.system + '","' + (profile.price || 0) + '"\n';
  });
  return csv;
}
EOF

echo "📝 تحديث محرك الواجهة (generator-tab.js)..."
cat > src/features/generator/generator-tab.js << 'EOF'
import { createIcons, icons } from 'lucide';
import { CHARSETS } from '../../config/constants.js';
import { generateBatch, buildRsc, buildCsv } from './generator-logic.js';
import { toastSuccess, toastError, toastInfo } from '../../ui/toast.js';
import state from '../../core/state.js';
import { getSecret, setSecret } from '../../core/storage.js';

let currentCards = [];

export function renderGenerator() {
  let profiles = state.get('profiles') || [];
  let opts = '';
  for (let i = 0; i < profiles.length; i++) {
    let p = profiles[i];
    opts += '<option value="' + p.id + '">' + p.name + ' (' + p.system + ')</option>';
  }

  var h = '<div class="space-y-6 fade-in">' +
    '<div class="grid grid-cols-1 lg:grid-cols-12 gap-6">' +
      '<div class="lg:col-span-5 glass-card-strong rounded-2xl p-5">' +
        '<h3 class="font-bold text-base mb-4 flex items-center gap-2"><i data-lucide="wand-2" class="w-4 h-4 text-cyan-400"></i> إعدادات التوليد</h3>' +
        '<form id="gen-form" class="space-y-4">' +
          '<div class="grid grid-cols-2 gap-3">' +
            '<div class="col-span-2">' +
              '<label class="block text-xs mb-1 text-slate-400">الباقة المستهدفة</label>' +
              '<select id="gen-profile" class="w-full px-3 py-2 rounded-xl glass-input text-sm">' + opts + '</select>' +
            '</div>' +
            '<div>' +
              '<label class="block text-xs mb-1 text-slate-400">العدد</label>' +
              '<input id="gen-qty" type="number" value="10" min="1" max="1000" class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" />' +
            '</div>' +
            '<div>' +
              '<label class="block text-xs mb-1 text-slate-400">البادئة</label>' +
              '<input id="gen-prefix" type="text" placeholder="VIP-" class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" />' +
            '</div>' +
          '</div>' +
          '<div>' +
            '<label class="block text-xs mb-1 text-slate-400">طريقة الدخول</label>' +
            '<select id="gen-auth" class="w-full px-3 py-2 rounded-xl glass-input text-sm">' +
              '<option value="separate" selected>اسم مستخدم + كلمة مرور</option>' +
              '<option value="same">اسم المستخدم = كلمة المرور</option>' +
              '<option value="user_only">اسم مستخدم فقط</option>' +
            '</select>' +
          '</div>' +
          '<div class="grid grid-cols-2 gap-3">' +
            '<div>' +
              '<label class="block text-xs mb-1 text-slate-400">طول المستخدم</label>' +
              '<input id="gen-ulen" type="number" value="8" min="3" max="24" class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" />' +
            '</div>' +
            '<div id="gen-plen-wrap">' +
              '<label class="block text-xs mb-1 text-slate-400">طول المرور</label>' +
              '<input id="gen-plen" type="number" value="6" min="3" max="24" class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" />' +
            '</div>' +
          '</div>' +
          '<div class="grid grid-cols-2 gap-3">' +
            '<div>' +
              '<label class="block text-xs mb-1 text-slate-400">نوع المستخدم</label>' +
              '<select id="gen-charset" class="w-full px-2 py-2 rounded-xl glass-input text-xs">' +
                '<option value="num" selected>أرقام (0-9)</option>' +
                '<option value="alnum_upper">حروف وأرقام</option>' +
              '</select>' +
            '</div>' +
            '<div id="gen-pcharset-wrap">' +
              '<label class="block text-xs mb-1 text-slate-400">نوع المرور</label>' +
              '<select id="gen-pcharset" class="w-full px-2 py-2 rounded-xl glass-input text-xs">' +
                '<option value="num" selected>أرقام</option>' +
                '<option value="alnum_upper">حروف وأرقام</option>' +
              '</select>' +
            '</div>' +
          '</div>' +
          '<button type="submit" class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn mt-2">⚡ توليد الآن</button>' +
        '</form>' +
      '</div>' +
      '<div class="lg:col-span-7 glass-card rounded-2xl p-5 flex flex-col h-[600px]">' +
        '<div class="flex items-center justify-between mb-4 flex-wrap gap-2">' +
          '<h3 class="font-bold text-base">الكروت (<span id="gen-count">0</span>)</h3>' +
          '<div class="flex gap-2">' +
            '<button id="btn-push-router" class="px-3 py-1.5 rounded-lg glass-input text-xs font-semibold border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/20" disabled>☁️ رفع للراوتر</button>' +
            '<button id="btn-copy-rsc" class="px-3 py-1.5 rounded-lg glass-input text-xs hover:bg-white/10" disabled>📋 .rsc</button>' +
            '<button id="btn-export-csv" class="px-3 py-1.5 rounded-lg glass-input text-xs hover:bg-white/10" disabled>📊 CSV</button>' +
          '</div>' +
        '</div>' +
        '<div class="flex-1 overflow-auto rounded-xl border border-white/10 bg-black/20">' +
          '<table class="w-full text-xs text-right">' +
            '<thead class="sticky top-0 bg-[var(--bg-surface-strong)] border-b border-white/10 text-slate-400">' +
              '<tr><th class="py-2 px-3">#</th><th class="py-2 px-3">اسم المستخدم</th><th class="py-2 px-3">كلمة المرور</th></tr>' +
            '</thead>' +
            '<tbody id="gen-tbody" class="divide-y divide-white/5">' +
              '<tr><td colspan="3" class="text-center py-8 text-slate-500">لم يتم التوليد بعد</td></tr>' +
            '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
  return h;
}

export function initGenerator() {
  const form = document.getElementById('gen-form');
  const tbody = document.getElementById('gen-tbody');
  const countLabel = document.getElementById('gen-count');
  const btnCopy = document.getElementById('btn-copy-rsc');
  const btnCsv = document.getElementById('btn-export-csv');
  const btnPush = document.getElementById('btn-push-router');
  const authSelect = document.getElementById('gen-auth');

  authSelect.addEventListener('change', (e) => {
    const mode = e.target.value;
    document.getElementById('gen-plen-wrap').style.opacity = mode === 'separate' ? '1' : '0.3';
    document.getElementById('gen-pcharset-wrap').style.opacity = mode === 'separate' ? '1' : '0.3';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const profiles = state.get('profiles') || [];
    const profileId = document.getElementById('gen-profile').value;
    const profile = profiles.find(p => p.id === profileId);
    
    if (!profile) return toastError('الرجاء اختيار باقة صحيحة');

    const qty = Number(document.getElementById('gen-qty').value);
    const userLen = Number(document.getElementById('gen-ulen').value);
    const passLen = Number(document.getElementById('gen-plen').value);
    const authMode = document.getElementById('gen-auth').value;
    const charsetKey = document.getElementById('gen-charset').value;
    const pCharsetKey = document.getElementById('gen-pcharset').value;
    const prefix = document.getElementById('gen-prefix').value.trim();

    try {
      currentCards = generateBatch({ qty, userLen, passLen, authMode, charset: CHARSETS[charsetKey], passCharset: CHARSETS[pCharsetKey], prefix });
      
      let rowsHtml = '';
      for (let i = 0; i < currentCards.length; i++) {
        let c = currentCards[i];
        rowsHtml += '<tr class="hover:bg-white/5">';
        rowsHtml += '<td class="py-2 px-3 text-slate-500">' + (i + 1) + '</td>';
        rowsHtml += '<td class="py-2 px-3 font-mono text-cyan-300 font-bold">' + c.username + '</td>';
        rowsHtml += '<td class="py-2 px-3 font-mono text-slate-300">' + (c.password || '---') + '</td>';
        rowsHtml += '</tr>';
      }
      tbody.innerHTML = rowsHtml;
      countLabel.textContent = currentCards.length;
      
      btnCopy.disabled = false;
      btnCsv.disabled = false;
      btnPush.disabled = false;
      
      const batchRecord = {
        id: 'batch_' + Date.now(),
        date: new Date().toISOString(),
        profileName: profile.name,
        system: profile.system,
        cards: currentCards
      };
      
      const savedBatches = (await getSecret('saved_batches')) || [];
      savedBatches.unshift(batchRecord);
      await setSecret('saved_batches', savedBatches.slice(0, 50));

      toastSuccess('تم توليد ' + currentCards.length + ' كرت وحفظهم');
      state.set('activeBatch', { cards: currentCards, profile });

    } catch (err) {
      toastError(err.message);
    }
  });

  btnPush.addEventListener('click', () => {
    toastInfo('جارٍ الاتصال بالراوتر...');
    btnPush.innerHTML = '⏳ جارٍ الرفع...';
    btnPush.disabled = true;
    setTimeout(() => {
      toastSuccess('تم رفع الكروت بنجاح إلى MikroTik (محاكاة)');
      btnPush.innerHTML = '✅ تم الرفع';
    }, 2500);
  });

  btnCopy.addEventListener('click', async () => {
    const profiles = state.get('profiles') || [];
    const profile = profiles.find(p => p.id === document.getElementById('gen-profile').value);
    const rsc = buildRsc(currentCards, profile);
    try {
      await navigator.clipboard.writeText(rsc);
      toastSuccess('تم نسخ سكربت .rsc');
    } catch { toastError('فشل النسخ'); }
  });

  btnCsv.addEventListener('click', () => {
    const profiles = state.get('profiles') || [];
    const profile = profiles.find(p => p.id === document.getElementById('gen-profile').value);
    const csv = buildCsv(currentCards, profile);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cards_' + profile.name + '_' + Date.now() + '.csv';
    a.click();
    URL.revokeObjectURL(url);
    toastSuccess('تم تحميل CSV');
  });
}
EOF

echo "📝 تحديث المصمم لإضافة رمز QR (designer-tab.js)..."
cat > src/features/designer/designer-tab.js << 'EOF'
import state from '../../core/state.js';
import { createIcons, icons } from 'lucide';
import QRCode from 'qrcode';

let design = {
  template: 'galaxy',
  bg: '#111827',
  text: '#ffffff',
  border: '#60a5fa',
  width: 220,
  height: 120,
  showPrice: true,
  showSerial: true,
  showQr: true
};

export function renderDesigner() {
  const batch = state.get('activeBatch') || { cards: [{ username: 'DEMO-123', password: '123' }], profile: { name: 'باقة تجريبية', price: 500 } };
  
  let cardsHtml = '';
  for (let i = 0; i < Math.min(batch.cards.length, 12); i++) {
    cardsHtml += renderCard(batch.cards[i], i + 1, batch.profile);
  }

  var h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 fade-in">' +
    '<div class="lg:col-span-4 no-print glass-card-strong rounded-2xl p-5 space-y-4">' +
      '<h3 class="font-bold text-base flex items-center gap-2"><i data-lucide="palette" class="w-4 h-4 text-amber-300"></i> استوديو التصميم</h3>' +
      '<div class="grid grid-cols-2 gap-2">' +
        '<div><label class="block text-xs mb-1 text-slate-400">العرض (px)</label><input id="d-w" type="number" value="220" class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" /></div>' +
        '<div><label class="block text-xs mb-1 text-slate-400">الطول (px)</label><input id="d-h" type="number" value="120" class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" /></div>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-2">' +
        '<div><label class="block text-xs mb-1 text-slate-400">لون الخلفية</label><input id="d-bg" type="color" value="#111827" class="w-full h-8 rounded cursor-pointer" /></div>' +
        '<div><label class="block text-xs mb-1 text-slate-400">لون النص</label><input id="d-text" type="color" value="#ffffff" class="w-full h-8 rounded cursor-pointer" /></div>' +
      '</div>' +
      '<div class="flex flex-wrap gap-4 pt-2">' +
        '<label class="flex items-center gap-2 text-xs cursor-pointer"><input id="d-price" type="checkbox" checked class="w-4 h-4 accent-blue-500" /> إظهار السعر</label>' +
        '<label class="flex items-center gap-2 text-xs cursor-pointer"><input id="d-serial" type="checkbox" checked class="w-4 h-4 accent-blue-500" /> إظهار التسلسل</label>' +
        '<label class="flex items-center gap-2 text-xs cursor-pointer"><input id="d-qr" type="checkbox" checked class="w-4 h-4 accent-blue-500" /> إظهار QR</label>' +
      '</div>' +
      '<button id="btn-print" class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn mt-4">🖨️ طباعة / PDF</button>' +
    '</div>' +
    '<div class="lg:col-span-8 glass-card rounded-2xl p-5">' +
      '<div class="flex justify-between items-center mb-4 no-print"><h3 class="font-bold text-sm">معاينة الكروت (' + batch.cards.length + ' كرت)</h3></div>' +
      '<div id="print-area" class="grid gap-3 bg-white/5 p-4 rounded-xl border border-white/10" style="grid-template-columns: repeat(auto-fill, minmax(' + design.width + 'px, 1fr));">' +
        cardsHtml +
      '</div>' +
    '</div>' +
  '</div>';
  return h;
}

function renderCard(card, idx, profile) {
  let h = '<div class="voucher-card relative overflow-hidden flex flex-col justify-between" style="width: ' + design.width + 'px; height: ' + design.height + 'px; padding: 10px; background: ' + design.bg + '; color: ' + design.text + '; border: 1px solid ' + design.border + '; border-radius: 8px;">';
  
  h += '<div class="text-[10px] opacity-70 flex justify-between"><span>WiFi Card</span>';
  if (design.showSerial) { h += '<span>#' + idx + '</span>'; }
  h += '</div>';
  
  h += '<div class="flex items-center justify-between mt-1">';
  h += '<div class="flex-1">';
  h += '<div class="font-mono text-sm font-bold tracking-widest">' + card.username + '</div>';
  h += '<div class="font-mono text-[10px] opacity-80">' + (card.password || '---') + '</div>';
  if (design.showPrice) { h += '<div class="text-[10px] font-bold mt-1 text-cyan-300">' + (profile.price || 500) + ' ريال</div>'; }
  h += '</div>';
  
  if (design.showQr) {
    h += '<div class="qr-container bg-white p-1 rounded" id="qr-' + idx + '" style="width: 45px; height: 45px;"></div>';
  }
  
  h += '</div></div>';
  return h;
}

export function initDesigner() {
  const update = () => {
    const batch = state.get('activeBatch') || { cards: [{ username: 'DEMO-123', password: '123' }], profile: { price: 500 } };
    let cardsHtml = '';
    for (let i = 0; i < Math.min(batch.cards.length, 12); i++) {
      cardsHtml += renderCard(batch.cards[i], i + 1, batch.profile);
    }
    const area = document.getElementById('print-area');
    if (area) {
      area.innerHTML = cardsHtml;
      generateQRCodes(batch.cards);
    }
  };

  const generateQRCodes = (cards) => {
    if (!design.showQr) return;
    cards.slice(0, 12).forEach((c, i) => {
      const el = document.getElementById('qr-' + (i + 1));
      if (el) {
        QRCode.toCanvas(el, c.username, { width: 45, margin: 0 }, (err) => {});
      }
    });
  };

  const elW = document.getElementById('d-w');
  const elH = document.getElementById('d-h');
  const elBg = document.getElementById('d-bg');
  const elText = document.getElementById('d-text');
  const elPrice = document.getElementById('d-price');
  const elSerial = document.getElementById('d-serial');
  const elQr = document.getElementById('d-qr');
  const btnPrint = document.getElementById('btn-print');

  if (elW) elW.addEventListener('input', (e) => { design.width = Number(e.target.value); update(); });
  if (elH) elH.addEventListener('input', (e) => { design.height = Number(e.target.value); update(); });
  if (elBg) elBg.addEventListener('input', (e) => { design.bg = e.target.value; update(); });
  if (elText) elText.addEventListener('input', (e) => { design.text = e.target.value; update(); });
  if (elPrice) elPrice.addEventListener('change', (e) => { design.showPrice = e.target.checked; update(); });
  if (elSerial) elSerial.addEventListener('change', (e) => { design.showSerial = e.target.checked; update(); });
  if (elQr) elQr.addEventListener('change', (e) => { design.showQr = e.target.checked; update(); });
  if (btnPrint) btnPrint.addEventListener('click', () => { window.print(); });

  // توليد QR عند فتح الصفحة
  const batch = state.get('activeBatch') || { cards: [{ username: 'DEMO-123', password: '123' }] };
  setTimeout(() => generateQRCodes(batch.cards), 100);
}
EOF

echo "🧹 تنظيف الملفات وتشغيل السيرفر..."
find src -type f -name "*.js" -exec sed -i '/__JS_END__/d; /^EOF$/d' {} \;
rm -rf node_modules/.vite
npm run dev
