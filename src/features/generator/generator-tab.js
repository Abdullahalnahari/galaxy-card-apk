import state from '../../core/state.js';
import { getSecret, setSecret } from '../../core/storage.js';
import { toastSuccess, toastError, toastInfo } from '../../ui/toast.js';
import { CHARSETS } from '../../config/constants.js';
import { generateBatch, generateBatchFast, buildRsc, buildCsv } from './generator-logic.js';
import { getDefaultDesign, getDesignForProfile } from '../../core/design-store.js';
import { renderCard, renderAllA4Pages } from '../../core/card-renderer.js';
import { createProgressOverlay, sleep } from './progress-overlay.js';
import { generatePDFFromHTML, downloadPDF } from './pdf-builder.js';
import { createIcons, icons } from 'lucide';

let currentCards = [];
let currentProfile = null;
let currentDesign = null;

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function loadPosPoints() {
  for (const key of ['pos_points_v1', 'posPoints']) {
    try {
      const v = await getSecret(key);
      if (Array.isArray(v) && v.length) return v;
    } catch (e) {}
  }
  return [];
}

export function renderGenerator() {
  const profiles = state.get('profiles') || [];
  let opts = '';
  if (!profiles.length) {
    opts = '<option value="">⚠ لا توجد باقات — أضف باقة أولاً</option>';
  } else {
    for (const p of profiles) {
      opts += '<option value="' + esc(p.id) + '">' + esc(p.name) + (p.design ? ' 🎨' : '') + '</option>';
    }
  }

  let h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4 fade-in">';
  h += '<div class="lg:col-span-5 glass-card-strong rounded-2xl p-5 space-y-3">';
  h += '<h3 class="font-bold text-base flex items-center gap-2"><i data-lucide="wand-2" class="w-4 h-4 text-cyan-400"></i> توليد الكروت</h3>';
  h += '<form id="gen-form" class="space-y-3">';
  h += '<div><label class="block text-xs mb-1 text-slate-400">الباقة</label>';
  h += '<select id="gen-profile" class="w-full px-3 py-2 rounded-xl glass-input text-sm">' + opts + '</select></div>';
  h += '<div id="design-preview-area" class="p-2 rounded-xl bg-black/30 border border-white/10 min-h-[90px] flex items-center justify-center"><span class="text-slate-500 text-xs">اختر باقة للمعاينة</span></div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">العدد</label>';
  h += '<input id="gen-qty" type="number" value="51" min="1" max="5000" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">البادئة</label>';
  h += '<input id="gen-prefix" type="text" placeholder="اختياري" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">طريقة الدخول</label>';
  h += '<select id="gen-auth" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm">';
  h += '<option value="separate" selected>اسم + كلمة مرور</option>';
  h += '<option value="same">اسم = كلمة مرور</option>';
  h += '<option value="user_only">اسم فقط</option></select></div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">طول المستخدم</label>';
  h += '<input id="gen-ulen" type="number" value="10" min="3" max="24" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">طول المرور</label>';
  h += '<input id="gen-plen" type="number" value="8" min="3" max="24" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">نوع المستخدم</label>';
  h += '<select id="gen-charset" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs">';
  h += '<option value="alnum_upper" selected>حروف وأرقام</option>';
  h += '<option value="num">أرقام</option></select></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">نوع المرور</label>';
  h += '<select id="gen-pcharset" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs">';
  h += '<option value="alnum_upper" selected>حروف وأرقام</option>';
  h += '<option value="num">أرقام</option></select></div>';
  h += '</div>';
  h += '<div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 space-y-2">';
  h += '<div class="text-[11px] font-bold text-emerald-300">🏪 ربط الدفعة</div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">نقطة البيع</label>';
  h += '<select id="gen-pos" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm"><option value="">— الشبكة الرئيسية —</option></select></div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">الدفع</label>';
  h += '<select id="gen-pay" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm">';
  h += '<option value="cash">نقداً</option><option value="deferred">آجل</option><option value="wallet">محفظة</option></select></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">اسم الدافع</label>';
  h += '<input id="gen-pay-name" type="text" placeholder="اختياري" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm" /></div>';
  h += '</div></div>';
  h += '<button type="submit" id="btn-generate" class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn mt-2">🚀 توليد + حفظ PDF</button>';
  h += '<p class="text-[10px] text-center text-slate-500">سيُحفظ PDF في مجلد Download</p>';
  h += '</form></div>';

  h += '<div class="lg:col-span-7 glass-card rounded-2xl p-5 flex flex-col h-[650px]">';
  h += '<div class="flex items-center justify-between mb-3 pb-2 border-b border-white/10">';
  h += '<h3 class="font-bold text-base">الكروت (<span id="gen-count">0</span>)</h3>';
  h += '<span class="text-[10px] text-slate-400" id="gen-meta">جاهز للتوليد</span></div>';
  h += '<div class="flex-1 overflow-auto rounded-xl border border-white/10 bg-black/20">';
  h += '<table class="w-full text-xs text-right">';
  h += '<thead class="sticky top-0 bg-[var(--bg-surface-strong)] border-b border-white/10 text-slate-400">';
  h += '<tr><th class="py-2 px-3">#</th><th class="py-2 px-3">المستخدم</th><th class="py-2 px-3">المرور</th></tr>';
  h += '</thead><tbody id="gen-tbody" class="divide-y divide-white/5">';
  h += '<tr><td colspan="3" class="text-center py-8 text-slate-500">لم يتم التوليد بعد</td></tr>';
  h += '</tbody></table></div></div>';
  h += '</div>';
  return h;
}

export function initGenerator() {
  const $ = (id) => document.getElementById(id);
  const profileSel = $('gen-profile');
  const previewArea = $('design-preview-area');
  const tbody = $('gen-tbody');
  const countLabel = $('gen-count');
  const metaLabel = $('gen-meta');

  (async function populatePos() {
    try {
      const points = await loadPosPoints();
      const posSel = $('gen-pos');
      if (posSel && points.length) {
        points.forEach(p => {
          const o = document.createElement('option');
          o.value = p.id;
          o.textContent = p.pointName || p.name || 'نقطة';
          posSel.appendChild(o);
        });
      }
    } catch (e) { console.warn('POS:', e); }
  })();

  function updatePreview() {
    const pid = profileSel.value;
    const profiles = state.get('profiles') || [];
    const profile = profiles.find(p => p.id === pid);
    if (!profile) {
      previewArea.innerHTML = '<span class="text-slate-500 text-xs">اختر باقة للمعاينة</span>';
      currentDesign = null;
      currentProfile = null;
      return;
    }
    currentProfile = profile;
    currentDesign = getDesignForProfile(pid);
    const sample = { username: 'GX-000000', password: '0000' };
    try {
      previewArea.innerHTML = '<div style="display:flex;justify-content:center;padding:4px;">' +
        renderCard(sample, 1, profile, currentDesign) + '</div>';
    } catch (e) {
      previewArea.innerHTML = '<span class="text-slate-500 text-xs">المعاينة غير متاحة</span>';
    }
  }

  profileSel.addEventListener('change', updatePreview);
  if (profileSel.value) updatePreview();

  $('gen-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentProfile) { toastError('اختر باقة أولاً'); return; }
    const qty = Number($('gen-qty').value);
    if (!qty || qty < 1 || qty > 5000) { toastError('العدد يجب أن يكون بين 1 و 5000'); return; }
    const price = Number(currentProfile.price) || 0;
    const totalValue = qty * price;
    const posSel = $('gen-pos');
    const posId = posSel ? posSel.value : '';
    const posName = posSel && posSel.selectedIndex > 0
      ? posSel.options[posSel.selectedIndex].textContent
      : 'الشبكة الرئيسية';

    const msg = 'تأكيد التوليد\n\n' +
      'الباقة: ' + currentProfile.name + '\n' +
      'العدد: ' + qty + ' كرت\n' +
      'السعر: ' + price + ' ريال/كرت\n' +
      'القيمة الإجمالية: ' + totalValue + ' ريال\n' +
      'نقطة البيع: ' + posName + '\n\n' +
      'هل تريد المتابعة؟';

    if (!confirm(msg)) {
      toastInfo('تم إلغاء عملية التوليد');
      return;
    }

    await runGeneration({ qty, posId, posName, totalValue });
  });

  async function runGeneration(opts) {
    const { qty, posId, posName } = opts;
    const overlay = createProgressOverlay();
    overlay.setTitle('جارٍ التوليد...');
    overlay.setIcon('⚡');
    overlay.update(5, 'توليد ' + qty + ' كرت', '');
    await sleep(200);

    let cards;
    try {
      const userLen = Number($('gen-ulen').value) || 10;
      const passLen = Number($('gen-plen').value) || 8;
      const authMode = $('gen-auth').value;
      const charset = CHARSETS[$('gen-charset').value];
      const passCharset = CHARSETS[$('gen-pcharset').value];
      const prefix = ($('gen-prefix').value || '').trim();

      if (typeof generateBatchFast === 'function') {
        cards = await generateBatchFast({
          qty, userLen, passLen, authMode, charset, passCharset, prefix,
          onProgress: (done, total) => overlay.update(5 + (done / total) * 25, 'توليد ' + done + '/' + total, '')
        });
      } else {
        cards = generateBatch({ qty, userLen, passLen, authMode, charset, passCharset, prefix });
      }
    } catch (err) {
      overlay.close();
      toastError('فشل التوليد: ' + err.message);
      return;
    }

    currentCards = cards;
    overlay.update(32, 'حفظ الكروت...', cards.length + ' كرت');

    try {
      const now = Date.now();
      const newVouchers = cards.map((c, i) => ({
        id: 'v_' + now + '_' + i + '_' + Math.floor(Math.random() * 9999),
        username: c.username,
        password: c.password || '',
        profileId: currentProfile.id,
        profileName: currentProfile.name,
        price: Number(currentProfile.price) || 0,
        dataLimit: currentProfile.limit || '',
        validity: (currentProfile.days || 0) + 'd ' + (currentProfile.hours || 0) + 'h',
        status: 'available',
        posName: posName,
        posId: posId || '',
        createdAt: now,
        updatedAt: now
      }));

      const existingV = await getSecret('network_vouchers_v1');
      const mergedV = [...newVouchers, ...(Array.isArray(existingV) ? existingV : [])];
      await setSecret('network_vouchers_v1', mergedV);
      state.set('networkVouchers', mergedV);

      const newCards = cards.map((c, i) => ({
        id: 'card_' + now + '_' + i + '_' + Math.floor(Math.random() * 9999),
        username: c.username,
        password: c.password || '',
        profileId: currentProfile.id,
        profileName: currentProfile.name,
        price: Number(currentProfile.price) || 0,
        status: 'available',
        posId: posId || '',
        posName: posName,
        createdAt: now
      }));
      const existingC = await getSecret('network_cards');
      const mergedC = [...newCards, ...(Array.isArray(existingC) ? existingC : [])];
      await setSecret('network_cards', mergedC);
      state.set('networkCards', mergedC);

      toastSuccess('✅ حُفظ ' + cards.length + ' كرت في السجلات');
    } catch (err) {
      console.error('[Save]', err);
      toastError('فشل الحفظ: ' + err.message);
    }

    let rowsHtml = '';
    const limit = Math.min(cards.length, 200);
    for (let i = 0; i < limit; i++) {
      rowsHtml += '<tr class="hover:bg-white/5">';
      rowsHtml += '<td class="py-1.5 px-3 text-slate-500">' + (i + 1) + '</td>';
      rowsHtml += '<td class="py-1.5 px-3 font-mono text-cyan-300 font-bold">' + esc(cards[i].username) + '</td>';
      rowsHtml += '<td class="py-1.5 px-3 font-mono text-slate-300">' + esc(cards[i].password || '—') + '</td>';
      rowsHtml += '</tr>';
    }
    tbody.innerHTML = rowsHtml;
    countLabel.textContent = cards.length;
    metaLabel.textContent = 'تم التوليد — ' + new Date().toLocaleTimeString('ar-EG');

    overlay.update(35, 'بناء PDF...', 'الرجاء الانتظار');
    overlay.setIcon('📄');

    try {
      const design = currentDesign || getDefaultDesign();
      const batchInfo = { code: 'BATCH-' + Date.now(), profileName: currentProfile.name, distributorName: posName, createdAt: Date.now() };

      let container = document.getElementById('print-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'print-container';
        container.style.cssText = 'position:fixed;left:-99999px;top:0;width:210mm;background:#fff;';
        document.body.appendChild(container);
      }

      if (typeof renderAllA4Pages === 'function') {
        container.innerHTML = renderAllA4Pages(cards, currentProfile, design, batchInfo);
      } else {
        const pages = [];
        for (let i = 0; i < cards.length; i += 51) {
          const slice = cards.slice(i, i + 51);
          pages.push('<div class="a4-page" style="width:210mm;height:297mm;padding:2mm;background:#fff;box-sizing:border-box;page-break-after:always;"><div style="display:flex;flex-wrap:wrap;justify-content:center;gap:1mm;">' +
            slice.map((c, j) => renderCard(c, i + j + 1, currentProfile, design)).join('') +
            '</div></div>');
        }
        container.innerHTML = pages.join('');
      }

      const pdf = await generatePDFFromHTML(container, (idx, total) => {
        overlay.update(40 + (idx / total) * 50, 'معالجة صفحة ' + (idx + 1) + '/' + total, '');
      });

      overlay.update(95, 'حفظ الملف...', '');
      overlay.setIcon('💾');

      const safeName = currentProfile.name.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '-');
      const filename = 'galaxy-cards-' + safeName + '-' + Date.now() + '.pdf';
      downloadPDF(pdf, filename);

      overlay.update(100, 'اكتمل بنجاح ✅', 'PDF جاهز في مجلد Download');
      overlay.setIcon('✅');
      toastSuccess('✅ تم تنزيل PDF في مجلد Download');

      await sleep(2000);
      overlay.close();
    } catch (err) {
      console.error('[PDF]', err);
      overlay.close();
      toastError('فشل بناء PDF: ' + err.message);
    }
  }
}0px] flex flex-col items-center justify-center">';
  h += '<span class="text-slate-500 text-xs">اختر باقة لعرض المعاينة</span>';
  h += '</div>';

  // Settings grid
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">العدد (حتى ' + LIMITS.QTY_MAX.toLocaleString() + ')</label><input id="gen-qty" type="number" value="51" min="' + LIMITS.QTY_MIN + '" max="' + LIMITS.QTY_MAX + '" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">البادئة</label><input id="gen-prefix" type="text" placeholder="VIP-" maxlength="8" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';

  // Quick quantity presets
  h += '<div class="flex flex-wrap gap-1.5">';
  [51, 500, 1000, 5000, 10000].forEach(function(q) {
    h += '<button type="button" data-qty="' + q + '" class="qty-preset px-2 py-0.5 rounded bg-white/5 hover:bg-cyan-500/20 border border-white/10 text-[10px] text-slate-300 font-mono">' + q.toLocaleString() + '</button>';
  });
  h += '</div>';

  // Password
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">طريقة الدخول</label><select id="gen-auth" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm"><option value="separate" selected>اسم + كلمة مرور</option><option value="same">اسم = كلمة مرور</option><option value="user_only">اسم فقط</option></select></div>';

  // Lengths
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">طول المستخدم</label><input id="gen-ulen" type="number" value="8" min="3" max="24" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '<div id="gen-plen-wrap"><label class="block text-[10px] text-slate-400 mb-1">طول المرور</label><input id="gen-plen" type="number" value="6" min="3" max="24" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';

  // Charsets
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">نوع المستخدم</label><select id="gen-charset" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs"><option value="num" selected>أرقام مشفرة</option><option value="alnum_safe">أحرف وأرقام آمنة (بدون 0/O/1/I)</option><option value="alnum_upper">حروف وأرقام كاملة</option></select></div>';
  h += '<div id="gen-pcharset-wrap"><label class="block text-[10px] text-slate-400 mb-1">نوع المرور</label><select id="gen-pcharset" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs"><option value="num" selected>أرقام مشفرة</option><option value="alnum_safe">أحرف وأرقام آمنة</option><option value="alnum_upper">حروف وأرقام كاملة</option></select></div>';
  h += '</div>';

  // Direct MikroTik 8728 upload settings
  var rCfg = state.get('router') || {};
  var rHost = rCfg.host || '172.16.0.1';
  var rPort = rCfg.port || 8728;
  var rUser = rCfg.user || 'admin';
  var rPass = rCfg.pass || '';
  h += '<div class="p-2.5 rounded-xl bg-blue-500/10 border border-blue-400/30 space-y-2">';
  h += '<label class="flex items-center justify-between cursor-pointer text-[11px] font-bold text-blue-300"><span>🔌 رفع مباشر للمايكروتك (منفذ 8728)</span><input id="gen-direct-upload" type="checkbox" checked class="w-3.5 h-3.5 accent-blue-500" /></label>';
  h += '<div id="gen-router-fields" class="grid grid-cols-4 gap-1.5">';
  h += '<div class="col-span-2"><input id="gen-r-host" type="text" value="' + rHost + '" placeholder="172.16.0.1" dir="ltr" class="w-full px-2 py-1 rounded glass-input text-[11px] font-mono text-left" /></div>';
  h += '<div><input id="gen-r-port" type="number" value="' + rPort + '" placeholder="8728" dir="ltr" class="w-full px-2 py-1 rounded glass-input text-[11px] font-mono text-left" /></div>';
  h += '<div><input id="gen-r-user" type="text" value="' + rUser + '" placeholder="admin" dir="ltr" class="w-full px-2 py-1 rounded glass-input text-[11px] font-mono text-left" /></div>';
  h += '<div class="col-span-4"><input id="gen-r-pass" type="password" value="' + rPass + '" placeholder="كلمة مرور الراوتر (إن وجدت)" dir="ltr" class="w-full px-2 py-1 rounded glass-input text-[11px] text-left" /></div>';
  h += '<div class="col-span-2"><label class="block text-[9px] text-slate-400 mb-0.5">نظام الرفع</label><select id="gen-mt-mode" class="w-full px-2 py-1 rounded glass-input text-[11px]"><option value="userman" selected>User Manager (يوزر منجر)</option><option value="hotspot">Hotspot (هوت سبوت)</option><option value="both">الاثنان معاً</option><option value="auto">تلقائي حسب الباقة</option></select></div>';
  h += '<div class="col-span-2"><label class="block text-[9px] text-slate-400 mb-0.5">Customer (ليوزر منجر)</label><input id="gen-mt-customer" type="text" value="admin" placeholder="admin" dir="ltr" class="w-full px-2 py-1 rounded glass-input text-[11px] font-mono text-left" /></div>';
  h += '</div></div>';

  // Main button
  h += '<button type="submit" id="btn-generate" class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn mt-2">🚀 توليد + رفع للمايكروتك + PDF</button>';
  h += '<p class="text-[10px] text-center text-slate-500">خوارزمية Feistel غير قابلة للتخمين • يدعم +10,000 كرت</p>';

  // Secondary buttons
  h += '<div class="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">';
  h += '<button type="button" id="btn-copy-rsc" class="py-2 rounded-lg glass-input text-xs" disabled>📋 سكربت .rsc</button>';
  h += '<button type="button" id="btn-export-csv" class="py-2 rounded-lg glass-input text-xs" disabled>📊 CSV</button>';
  h += '</div>';

  h += '</form></div>';

  // RIGHT: Results table
  h += '<div class="lg:col-span-7 glass-card rounded-2xl p-5 flex flex-col h-[650px]">';
  h += '<div class="flex items-center justify-between mb-3 pb-2 border-b border-white/10">';
  h += '<h3 class="font-bold text-base">الكروت المولدة (<span id="gen-count">0</span>)</h3>';
  h += '<span class="text-[10px] text-slate-400" id="gen-meta">جاهز للتوليد</span>';
  h += '</div>';
  h += '<div class="flex-1 overflow-auto rounded-xl border border-white/10 bg-black/20">';
  h += '<table class="w-full text-xs text-right">';
  h += '<thead class="sticky top-0 bg-[var(--bg-surface-strong)] border-b border-white/10 text-slate-400"><tr><th class="py-2 px-3">#</th><th class="py-2 px-3">المستخدم</th><th class="py-2 px-3">المرور</th><th class="py-2 px-3">الحالة</th></tr></thead>';
  h += '<tbody id="gen-tbody" class="divide-y divide-white/5"><tr><td colspan="4" class="text-center py-8 text-slate-500">لم يتم التوليد بعد</td></tr></tbody>';
  h += '</table></div></div>';

  h += '</div>';
  return h;
}

// ============ INIT ============
export function initGenerator() {
  var form = document.getElementById('gen-form');
  var profileSel = document.getElementById('gen-profile');
  var previewArea = document.getElementById('design-preview-area');
  var tbody = document.getElementById('gen-tbody');
  var countLabel = document.getElementById('gen-count');
  var metaLabel = document.getElementById('gen-meta');
  var btnCopy = document.getElementById('btn-copy-rsc');
  var btnCsv = document.getElementById('btn-export-csv');
  var authSel = document.getElementById('gen-auth');
  var newBatchBtn = document.getElementById('btn-new-batch-code');
  if (newBatchBtn) {
    newBatchBtn.addEventListener('click', function() {
      var bEl = document.getElementById('gen-batch-name');
      if (bEl) bEl.value = generateBatchCode('BCH');
    });
  }
  var posSel = document.getElementById('gen-pos');
  var cachedPosPoints = [];
  if (posSel) {
    loadPosPoints().then(function(pts) {
      cachedPosPoints = pts || [];
      pts.forEach(function(pt) {
        var opt = document.createElement('option');
        opt.value = pt.id;
        opt.textContent = pt.pointNumber + ' - ' + pt.pointName;
        posSel.appendChild(opt);
      });
    }).catch(function() {});
  }

  document.querySelectorAll('.qty-preset').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var qInput = document.getElementById('gen-qty');
      if (qInput) qInput.value = btn.dataset.qty;
    });
  });

  authSel.addEventListener("change", function(e) {
    var m = e.target.value;
    var plenWrap = document.getElementById("gen-plen-wrap");
    var pcharsetWrap = document.getElementById("gen-pcharset-wrap");
    if (plenWrap) plenWrap.style.opacity = m === "separate" ? "1" : "0.3";
    if (pcharsetWrap) pcharsetWrap.style.opacity = m === "separate" ? "1" : "0.3";
  });

  function updatePreview() {
    var pid = profileSel.value;
    var profiles = state.get('profiles') || [];
    var profile = profiles.find(function(p) { return p.id === pid; });
    if (!profile) {
      previewArea.innerHTML = '<span class="text-slate-500 text-xs">اختر باقة</span>';
      currentDesign = null;
      currentProfile = null;
      return;
    }
    currentProfile = profile;
    currentDesign = getDesignForProfile(pid);
    var layout = computeA4Layout(currentDesign);
    var sampleCard = { username: 'GX-000000', password: '0000' };
    previewArea.innerHTML = renderMiniPreview(sampleCard, profile, currentDesign) +
      '<div class="text-[10px] text-cyan-300/80 mt-1">📄 A4: ' + layout.cols + '×' + layout.rows + ' = ' + layout.perPage + ' كرت/صفحة (' + layout.cardWMm + '×' + layout.cardHMm + 'mm)</div>';
    previewArea.querySelectorAll('img[data-qr-url]').forEach(function(img) {
      QRCode.toDataURL(img.getAttribute('data-qr-url'), { width: 120, margin: 1 }).then(function(u) { img.src = u; }).catch(function() {});
    });

    var mtModeEl = document.getElementById('gen-mt-mode');
    if (mtModeEl && profile.system) {
      var sys = String(profile.system).toLowerCase();
      if (sys.includes('hotspot') && sys.includes('userman')) mtModeEl.value = 'both';
      else if (sys.includes('userman')) mtModeEl.value = 'userman';
      else if (sys.includes('hotspot')) mtModeEl.value = 'hotspot';
    }

    if (!hasDesign(pid)) {
      var notice = document.createElement('div');
      notice.className = 'text-[10px] text-amber-300 text-center mt-1';
      notice.textContent = '⚠ هذه الباقة بلا تصميم محفوظ - سيُستخدم التصميم الافتراضي';
      previewArea.appendChild(notice);
    }
  }

  var targetPid = state.get('generatorTargetProfile');
  if (targetPid) {
    state.set('generatorTargetProfile', null);
    profileSel.value = targetPid;
  }
  var forceMode = state.get('generatorForceMode');
  if (forceMode) {
    var mtModeInit = document.getElementById('gen-mt-mode');
    if (mtModeInit) mtModeInit.value = forceMode;
  }

  profileSel.addEventListener('change', updatePreview);
  if (profileSel.value) updatePreview();

  // ============ MAIN GENERATE FLOW ============
  form.addEventListener('submit', async function(e) {
    e.preventDefault();
    if (!currentProfile) {
      toastError('اختر باقة أولاً');
      return;
    }
    await runGenerationFlow();
  });

  async function runGenerationFlow() {
    var qty = Number(document.getElementById('gen-qty').value);
    var userLen = Number(document.getElementById('gen-ulen').value);
    var passLen = Number(document.getElementById('gen-plen').value);
    var authMode = document.getElementById('gen-auth').value;
    var charsetKey = document.getElementById('gen-charset').value;
    var pCharsetKey = document.getElementById('gen-pcharset').value;
    var prefix = document.getElementById('gen-prefix').value.trim();

    if (!Number.isInteger(qty) || qty < LIMITS.QTY_MIN || qty > LIMITS.QTY_MAX) {
      toastError('العدد يجب أن يكون بين ' + LIMITS.QTY_MIN + ' و ' + LIMITS.QTY_MAX.toLocaleString());
      return;
    }

    var suggestedName = 'galaxy-cards-' + currentProfile.name.replace(/[^a-z0-9\u0600-\u06FF]/gi, '-') + '-' + Date.now() + '.pdf';
    var fileHandle = null;

    if (window.showSaveFilePicker) {
      toastInfo('اختر موقع الحفظ...');
      var result = await pickSaveLocation(suggestedName);
      if (result === 'cancelled') {
        toastInfo('تم إلغاء العملية');
        return;
      }
      fileHandle = result;
      if (fileHandle) toastSuccess('موقع الحفظ: ' + fileHandle.name);
    } else {
      toastInfo('متصفحك لا يدعم اختيار موقع الحفظ مسبقاً - سيتم التنزيل بعد التوليد');
    }

    var t0 = performance.now();
    var overlay = createProgressOverlay();
    overlay.update(2, 'توليد الكروت...', 'خوارزمية Feistel لـ ' + qty.toLocaleString() + ' كرت');
    overlay.setIcon('⚡');

    // 1. توليد غير متزامن على دفعات
    var cards = [];
    try {
      cards = await generateBatchAsync({
        qty: qty,
        userLen: userLen,
        passLen: passLen,
        authMode: authMode,
        charset: CHARSETS[charsetKey] || CHARSETS.num,
        passCharset: CHARSETS[pCharsetKey] || CHARSETS.num,
        prefix: prefix
      }, function(done, total) {
        var pct = 2 + (done / total) * 28;
        overlay.update(pct, 'توليد الكروت ' + done.toLocaleString() + '/' + total.toLocaleString(), '');
      });
      currentCards = cards;
      toastSuccess('تم توليد ' + cards.length.toLocaleString() + ' كرت آمن');
    } catch (err) {
      overlay.close();
      toastError('فشل التوليد: ' + err.message);
      return;
    }

    // 2. عرض أول 100 صف فقط في الجدول للحفاظ على سرعة الواجهة
    var previewLimit = Math.min(cards.length, 100);
    var rowsArr = [];
    for (var i = 0; i < previewLimit; i++) {
      rowsArr.push(
        '<tr class="hover:bg-white/5"><td class="py-1.5 px-3 text-slate-500">' + (i + 1) + '</td>' +
        '<td class="py-1.5 px-3 font-mono text-cyan-300 font-bold">' + cards[i].username + '</td>' +
        '<td class="py-1.5 px-3 font-mono text-slate-300">' + (cards[i].password || '—') + '</td>' +
        '<td class="py-1.5 px-3 text-emerald-400 text-[10px]">✓ جاهز</td></tr>'
      );
    }
    if (cards.length > previewLimit) {
      rowsArr.push(
        '<tr class="bg-cyan-500/10"><td colspan="4" class="py-2.5 px-3 text-center text-cyan-300 text-xs font-semibold">' +
        'يُعرض أول ' + previewLimit + ' كرت فقط للأداء — باقي ' + (cards.length - previewLimit).toLocaleString() + ' كرت جاهز في الـ PDF و CSV و .rsc' +
        '</td></tr>'
      );
    }
    tbody.innerHTML = rowsArr.join('');
    countLabel.textContent = cards.length.toLocaleString();
    btnCopy.disabled = false;
    btnCsv.disabled = false;
    metaLabel.textContent = 'تم التوليد - ' + new Date().toLocaleTimeString('ar-EG');

    // 3. الرفع الفعلي إلى راوتر MikroTik عبر منفذ 8728
    var directUpload = document.getElementById('gen-direct-upload')?.checked;
    overlay.update(32, 'الاتصال بالمايكروتك...', '');
    overlay.setIcon('🔌');
    overlay.setPreview(renderMiniPreview(cards[0], currentProfile, currentDesign));

    if (directUpload) {
      var routerPayload = {
        host: (document.getElementById('gen-r-host')?.value || '').trim() || '172.16.0.1',
        port: Number(document.getElementById('gen-r-port')?.value) || 8728,
        user: (document.getElementById('gen-r-user')?.value || '').trim() || 'admin',
        pass: document.getElementById('gen-r-pass')?.value || '',
      };
      var mtMode = document.getElementById('gen-mt-mode')?.value || 'userman';
      var mtCustomer = (document.getElementById('gen-mt-customer')?.value || '').trim() || 'admin';
      var umVer = null;
      var resolvedMode = mtMode;
      var chunkSize = 200;
      var totalAdded = 0;
      var uploadFailed = false;

      for (var u = 0; u < cards.length; u += chunkSize) {
        var chunk = cards.slice(u, u + chunkSize);
        var pct = 32 + (Math.min(u + chunk.length, cards.length) / cards.length) * 18;
        overlay.update(pct, 'رفع للمايكروتك ' + Math.min(u + chunk.length, cards.length).toLocaleString() + '/' + cards.length.toLocaleString(), routerPayload.host + ':' + routerPayload.port);
        try {
          var resp = await fetch('/api/mikrotik/upload-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              router: routerPayload,
              profile: currentProfile,
              cards: chunk,
              ensureProfile: u === 0,
              mode: mtMode,
              customer: mtCustomer,
              usermanVersion: umVer,
            }),
          });
          var resData = await resp.json();
          if (!resData.ok) {
            toastError('فشل الرفع للمايكروتك: ' + (resData.error || 'خطأ اتصال'));
            uploadFailed = true;
            break;
          }
          if (resData.usermanVersion) umVer = resData.usermanVersion;
          if (resData.mode) resolvedMode = resData.mode;
          totalAdded += resData.added || 0;
        } catch (netErr) {
          toastError('تعذر الاتصال بجسر المايكروتك: ' + netErr.message);
          uploadFailed = true;
          break;
        }
      }
      if (!uploadFailed) {
        var modeLabel = resolvedMode === 'userman' ? ('User Manager' + (umVer ? ' v' + umVer : '')) : (resolvedMode === 'both' ? 'Hotspot + UserMan' : 'Hotspot');
        toastSuccess('تم رفع ' + totalAdded.toLocaleString() + ' كرت (' + modeLabel + ') إلى ' + routerPayload.host + ':' + routerPayload.port);
      }
    } else {
      toastInfo('تم تخطي الرفع المباشر — يمكنك التصدير بـ .rsc لاحقاً');
    }
    overlay.update(52, 'بناء PDF فائق السرعة...', 'رسم متجهي + إعادة استخدام الخلفية');
    overlay.setIcon('📄');

    // 4. بناء PDF سريع مباشر بدون html2canvas
    var pdf;
    try {
      var selectedPosId = posSel ? posSel.value : '';
      var selectedPos = cachedPosPoints.find(function(p) { return p.id === selectedPosId; }) || null;
      var posLabel = selectedPos ? (selectedPos.pointName + ' (' + selectedPos.pointNumber + ')') : '';
      var batchName = (document.getElementById('gen-batch-name')?.value || '').trim() || generateBatchCode('BCH');
      var showHeader = document.getElementById('gen-show-header')?.checked !== false;

      if (selectedPos) {
        try {
          var asgs = await loadAssignments();
          var sStart = Number(currentDesign.serialStart) || getNextSerialStart(asgs);
          var sEnd = sStart + cards.length - 1;
          asgs.unshift({
            id: 'asg_' + Date.now(),
            posId: selectedPos.id,
            pointNumber: selectedPos.pointNumber,
            pointName: selectedPos.pointName,
            profileName: currentProfile.name,
            qty: cards.length,
            serialStart: sStart,
            serialEnd: sEnd,
            codes: cards.length <= 500 ? cards.map(function(c) { return c.username; }) : undefined,
            batchCode: batchName,
            batchName: batchName,
            date: new Date().toISOString(),
          });
          await saveAssignments(asgs);
          if (!selectedPos.allocations) selectedPos.allocations = [];
          var alloc = selectedPos.allocations.find(function(a) { return a.profileName === currentProfile.name; });
          if (!alloc) {
            alloc = { profileName: currentProfile.name, price: Number(currentProfile.price) || 0, total: 0, sold: 0, used: 0, returned: 0 };
            selectedPos.allocations.push(alloc);
          }
          alloc.total += cards.length;
          await savePosPoints(cachedPosPoints);

          var genPayMethod = document.getElementById('gen-pay-method')?.value || 'credit';
          var genAutoInv = document.getElementById('gen-auto-invoice')?.checked !== false;
          var unitPrice = Number(currentProfile.price) || 0;
          var grossAmt = cards.length * unitPrice;
          var pct = Number(selectedPos.commissionPct ?? 5);
          var commAmt = Math.round((grossAmt * pct) / 100);
          var netAmt = Math.max(0, grossAmt - commAmt);
          var paidNow = genPayMethod === 'credit' ? 0 : netAmt;

          var allPays = await loadPayments();
          allPays.unshift({
            id: 'pay_' + Date.now(),
            posId: selectedPos.id,
            batchCode: batchName,
            paymentMethod: genPayMethod,
            amount: paidNow,
            note: 'فاتورة آلية لدفعة ' + cards.length + ' كرت (' + currentProfile.name + ')',
            date: new Date().toISOString(),
          });
          await savePayments(allPays);

          if (genAutoInv) {
            var fin = getPosFinancials(selectedPos, allPays);
            generatePosReceiptPDF({
              type: 'delivery',
              point: selectedPos,
              profileName: currentProfile.name,
              qty: cards.length,
              unitPrice: unitPrice,
              grossAmount: grossAmt,
              commissionPct: pct,
              commissionAmount: commAmt,
              netAmount: netAmt,
              paidNow: paidNow,
              totalPaid: fin.paidAmount,
              remainingBalance: fin.remainingDebt,
              availableCards: fin.available,
              serialRange: '#' + sStart + ' — #' + sEnd,
              batchCode: batchName,
              paymentMethod: genPayMethod,
              note: 'فاتورة تسليم آلية بعد التوليد',
            });
          }
        } catch (posErr) { console.warn('[POS Assign]', posErr); }
      }

      pdf = await generateFastPDF(cards, currentProfile, currentDesign, function(pageIdx, totalPages) {
        var pct = 52 + ((pageIdx + 1) / totalPages) * 43;
        overlay.update(pct, 'معالجة صفحة ' + (pageIdx + 1) + '/' + totalPages, cards.length.toLocaleString() + ' كرت');
      }, {
        showHeader: showHeader,
        posLabel: posLabel,
        batchName: batchName,
        dateStr: new Date().toLocaleDateString('ar-EG'),
      });
    } catch (err) {
      overlay.close();
      toastError('فشل بناء PDF: ' + err.message);
      return;
    }

    // 5. حفظ الملف
    overlay.update(97, 'حفظ الملف...', suggestedName);
    overlay.setIcon('💾');

    try {
      if (fileHandle) {
        await saveToHandle(pdf, fileHandle);
        toastSuccess('تم الحفظ: ' + fileHandle.name);
      } else {
        downloadPDF(pdf, suggestedName);
        toastSuccess('تم تنزيل الملف');
      }
    } catch (err) {
      overlay.close();
      toastError('فشل الحفظ: ' + err.message);
      return;
    }

    var elapsed = ((performance.now() - t0) / 1000).toFixed(1);
    overlay.update(100, 'اكتمل في ' + elapsed + ' ثانية! 🎉', cards.length.toLocaleString() + ' كرت - ' + suggestedName);
    overlay.setIcon('✅');
    overlay.setPreview('<div class="text-center text-emerald-400 text-xs font-bold">✅ ملف PDF جاهز للطباعة (' + elapsed + 's)</div>');
    overlay.setHint('يمكنك الآن طباعة الملف أو فتحه');

    // 6. حفظ الأرشيف بأمان دون تجاوز حد localStorage
    try {
      var storedCards = cards.length > 500 ? cards.slice(0, 200) : cards;
      var batchRecord = {
        id: 'batch_' + Date.now(),
        date: new Date().toISOString(),
        profileName: currentProfile.name,
        system: currentProfile.system,
        totalCount: cards.length,
        truncated: cards.length > 500,
        cards: storedCards
      };
      var saved = (await getSecret('saved_batches')) || [];
      saved.unshift(batchRecord);
      await setSecret('saved_batches', saved.slice(0, 25));
      state.set('activeBatch', { cards: cards.slice(0, 51), profile: currentProfile });
    } catch (err) { console.warn('[Archive] تم تجاوز الحفظ الكامل في المتصفح:', err); }

    await sleep(1500);
    overlay.close();
  }

  // ============ SECONDARY BUTTONS ============
  btnCopy.addEventListener('click', async function() {
    if (!currentCards.length) return;
    var rsc = buildRsc(currentCards, currentProfile);
    try {
      await navigator.clipboard.writeText(rsc);
      toastSuccess('تم نسخ سكربت .rsc (' + currentCards.length.toLocaleString() + ' كرت)');
    } catch (err) {
      // Fallback download if clipboard size limit exceeded
      var blob = new Blob([rsc], { type: 'text/plain;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'cards-' + Date.now() + '.rsc';
      a.click();
      URL.revokeObjectURL(url);
      toastInfo('السكربت كبير على الحافظة — تم تنزيله كملف .rsc');
    }
  });

  btnCsv.addEventListener('click', function() {
    if (!currentCards.length) return;
    var csv = buildCsv(currentCards, currentProfile);
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'cards-' + Date.now() + '.csv';
    a.click();
    URL.revokeObjectURL(url);
    toastSuccess('تم تصدير CSV');
  });
}
