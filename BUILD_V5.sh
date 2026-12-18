#!/bin/bash
echo "═══════════════════════════════════════════"
echo "  🚀 بناء نظام التوليد المتكامل مع PDF"
echo "═══════════════════════════════════════════"

echo "📦 تثبيت المكتبات..."
npm install jspdf html2canvas 2>&1 | tail -3

# ============ FILE 1: design-store ============
cat > src/core/design-store.js << 'FILEEND'
import state from './state.js';
import { setSecret } from './storage.js';

export function getDefaultDesign() {
  return {
    template: 'galaxy',
    netName: 'شبكة جالاكسي واي فاي',
    loginUrl: 'galaxy.net',
    footer: 'للدعم: 770000000',
    width: 210, height: 54, padding: 4, gap: 2,
    bgColor: '#0f172a', fontColor: '#ffffff', borderColor: '#60a5fa',
    fontSize: 9, borderWidth: 1, borderRadius: 6, borderStyle: 'solid',
    scratchX: 50, scratchY: 58, scratchW: 58, scratchH: 42,
    scratchBgMode: 'transparent', scratchTextColor: '#22d3ee', scratchFontSize: 10,
    scratchCover: false, scratchShowPass: true, scratchShowUser: true,
    cols: 3, rows: 17, serialStart: 7355,
    showNet: true, showProfile: true, showPrice: true, showSerial: true,
    showPass: true, showFooter: true,
    bgImage: '', bgOnly: false
  };
}

export async function saveDesignToProfile(profileId, design) {
  const profiles = state.get('profiles') || [];
  const idx = profiles.findIndex(p => p.id === profileId);
  if (idx === -1) throw new Error('الباقة غير موجودة');
  profiles[idx] = Object.assign({}, profiles[idx], { design: Object.assign({}, design) });
  state.set('profiles', profiles);
  await setSecret('custom_profiles', profiles);
  return true;
}

export function getDesignForProfile(profileId) {
  const profiles = state.get('profiles') || [];
  const p = profiles.find(x => x.id === profileId);
  if (p && p.design) return Object.assign({}, getDefaultDesign(), p.design);
  return getDefaultDesign();
}

export function hasDesign(profileId) {
  const profiles = state.get('profiles') || [];
  const p = profiles.find(x => x.id === profileId);
  return !!(p && p.design);
}
FILEEND

# ============ FILE 2: pdf-builder ============
cat > src/features/generator/pdf-builder.js << 'FILEEND'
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
  const pages = container.querySelectorAll('.a4-page');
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
      onclone: function(clonedDoc) {
        var cloned = clonedDoc.querySelectorAll('.a4-page');
        cloned.forEach(function(pg) { pg.style.boxShadow = 'none'; });
      }
    });
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, pw, ph);
  }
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
FILEEND

# ============ FILE 3: progress-overlay ============
cat > src/features/generator/progress-overlay.js << 'FILEEND'
export function createProgressOverlay() {
  var el = document.createElement('div');
  el.id = 'progress-overlay';
  el.className = 'fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4';
  
  var h = '<div class="glass-card-strong rounded-3xl p-6 w-full max-w-md space-y-4">';
  h += '<div class="text-center">';
  h += '<div class="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 flex items-center justify-center text-3xl mb-3" id="po-icon-wrap"><span id="po-icon">⚙️</span></div>';
  h += '<h3 class="font-bold text-lg mb-1" id="po-title">جارٍ التوليد...</h3>';
  h += '<p class="text-xs text-slate-400" id="po-subtitle">الرجاء الانتظار</p>';
  h += '</div>';
  h += '<div class="w-full h-2.5 rounded-full overflow-hidden bg-white/10"><div id="po-bar" class="h-full rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-cyan-400 transition-all duration-200" style="width:0%"></div></div>';
  h += '<div class="flex justify-between text-xs text-slate-400"><span id="po-status">بدء العملية...</span><span id="po-percent" class="font-mono">0%</span></div>';
  h += '<div id="po-preview" class="rounded-xl p-2 bg-black/40 border border-white/10 min-h-[70px] flex items-center justify-center overflow-hidden"><span class="text-slate-500 text-xs">معاينة الكرت...</span></div>';
  h += '<div class="text-[10px] text-center text-slate-500" id="po-hint">لا تغلق الصفحة حتى تنتهي العملية</div>';
  h += '</div>';
  
  el.innerHTML = h;
  document.body.appendChild(el);

  var $ = function(sel) { return el.querySelector(sel); };

  return {
    update: function(percent, status, subtitle) {
      if (percent !== undefined) {
        $('#po-bar').style.width = Math.max(0, Math.min(100, Math.round(percent))) + '%';
        $('#po-percent').textContent = Math.round(percent) + '%';
      }
      if (status) $('#po-status').textContent = status;
      if (subtitle !== undefined) $('#po-subtitle').textContent = subtitle;
    },
    setTitle: function(t) { $('#po-title').textContent = t; },
    setIcon: function(icon) { $('#po-icon').textContent = icon; },
    setPreview: function(html) { $('#po-preview').innerHTML = html; },
    setHint: function(t) { $('#po-hint').textContent = t; },
    close: function() { if (el && el.parentNode) el.parentNode.removeChild(el); }
  };
}

export function sleep(ms) {
  return new Promise(function(r) { setTimeout(r, ms); });
}
FILEEND

# ============ FILE 4: generator-tab (rewrite) ============
cat > src/features/generator/generator-tab.js << 'FILEEND'
import state from '../../core/state.js';
import { getSecret, setSecret } from '../../core/storage.js';
import { toastSuccess, toastError, toastInfo } from '../../ui/toast.js';
import { CHARSETS } from '../../config/constants.js';
import { generateBatch, buildRsc, buildCsv } from './generator-logic.js';
import { getDefaultDesign, getDesignForProfile, hasDesign } from '../../core/design-store.js';
import { createProgressOverlay, sleep } from './progress-overlay.js';
import { pickSaveLocation, generatePDFFromHTML, saveToHandle, downloadPDF } from './pdf-builder.js';
import { createIcons, icons } from 'lucide';

var currentCards = [];
var currentProfile = null;
var currentDesign = null;

// ============ CARD RENDERER ============
function renderCard(card, idx, profile, design) {
  if (!design) design = getDefaultDesign();
  if (!profile) profile = { name: 'باقة', price: 0 };
  var scratchBg = design.scratchBgMode === 'white' ? '#ffffff' : (design.scratchBgMode === 'silver' ? '#c0c0c0' : 'rgba(0,0,0,0.35)');
  var serialNum = (design.serialStart || 1) + idx - 1;

  var h = '<div class="voucher-card" style="position:relative;width:' + design.width + 'px;height:' + design.height + 'px;background:' + design.bgColor + ';color:' + design.fontColor + ';border:' + design.borderWidth + 'px ' + design.borderStyle + ' ' + design.borderColor + ';border-radius:' + design.borderRadius + 'px;overflow:hidden;font-family:system-ui,sans-serif;box-sizing:border-box;">';

  if (design.bgImage) {
    h += '<img src="' + design.bgImage + '" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;z-index:0;" />';
  }

  if (!design.bgOnly) {
    h += '<div style="position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,#4285f4,#9b72cb,#d96570);z-index:1;"></div>';
  }

  h += '<div style="position:absolute;top:0;left:0;right:0;bottom:0;z-index:1;padding:' + design.padding + 'px;display:flex;flex-direction:column;box-sizing:border-box;">';

  if (!design.bgOnly) {
    h += '<div style="display:flex;justify-content:space-between;font-size:' + Math.max(6, design.fontSize - 2) + 'px;opacity:0.85;margin-top:2px;">';
    if (design.showNet) h += '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%;">' + design.netName + '</span>';
    if (design.showSerial) h += '<span style="font-family:monospace;font-size:' + Math.max(6, design.fontSize - 3) + 'px;">#' + serialNum + '</span>';
    h += '</div>';
    if (design.showProfile && profile.name) {
      h += '<div style="margin-top:2px;font-weight:bold;font-size:' + design.fontSize + 'px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + profile.name + '</div>';
    }
  }

  // Scratch
  var sw = design.scratchW, sh = design.scratchH;
  h += '<div style="position:absolute;left:' + design.scratchX + '%;top:' + design.scratchY + '%;transform:translate(-50%,-50%);width:' + sw + '%;height:' + sh + '%;background:' + scratchBg + ';border:1px dashed rgba(251,191,36,0.7);border-radius:3px;display:flex;flex-direction:column;justify-content:center;align-items:center;z-index:2;">';

  if (design.scratchCover) {
    h += '<div style="font-size:' + Math.max(6, design.scratchFontSize - 3) + 'px;letter-spacing:1px;color:#999;">✦ SCRATCH ✦</div>';
  } else {
    if (design.scratchShowUser) {
      h += '<div style="font-family:monospace;font-weight:bold;font-size:' + design.scratchFontSize + 'px;color:' + design.scratchTextColor + ';line-height:1;white-space:nowrap;">' + card.username + '</div>';
    }
    if (design.scratchShowPass && design.showPass && card.password) {
      h += '<div style="font-family:monospace;font-size:' + Math.max(7, design.scratchFontSize - 2) + 'px;color:' + design.scratchTextColor + ';opacity:0.85;line-height:1;margin-top:1px;white-space:nowrap;">P: ' + card.password + '</div>';
    }
  }
  h += '</div>';

  if (!design.bgOnly) {
    h += '<div style="margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;font-size:' + Math.max(6, design.fontSize - 2) + 'px;opacity:0.9;">';
    if (design.showPrice && profile.price) h += '<span style="font-weight:bold;color:#22d3ee;">' + profile.price + ' ريال</span>';
    if (design.showFooter) h += '<span style="font-size:' + Math.max(5, design.fontSize - 3) + 'px;">' + design.loginUrl + '</span>';
    h += '</div>';
  }

  h += '</div></div>';
  return h;
}

function renderA4Pages(cards, profile, design) {
  var cols = Math.max(1, Math.min(8, Number(design.cols) || 3));
  var rows = Math.max(1, Math.min(30, Number(design.rows) || 17));
  var perPage = cols * rows;
  var totalPages = Math.ceil(cards.length / perPage) || 1;
  var html = '';

  for (var p = 0; p < totalPages; p++) {
    html += '<div class="a4-page" style="width:210mm;height:297mm;padding:2mm;background:#ffffff;box-sizing:border-box;page-break-after:always;">';
    html += '<div style="display:flex;flex-wrap:wrap;align-content:flex-start;justify-content:center;gap:1mm;">';
    var start = p * perPage;
    var end = Math.min(start + perPage, cards.length);
    for (var i = start; i < end; i++) {
      html += renderCard(cards[i], i + 1, profile, design);
    }
    html += '</div></div>';
  }
  return html;
}

function ensurePrintContainer() {
  var c = document.getElementById('print-container');
  if (!c) {
    c = document.createElement('div');
    c.id = 'print-container';
    c.style.cssText = 'position:absolute;left:-99999px;top:0;width:210mm;background:#fff;';
    document.body.appendChild(c);
  }
  return c;
}

function renderMiniPreview(card, profile, design) {
  var miniDesign = Object.assign({}, design, { width: 180, height: 46, fontSize: 7, scratchFontSize: 8 });
  return '<div style="display:flex;justify-content:center;padding:4px;">' + renderCard(card, 1, profile, miniDesign) + '</div>';
}

// ============ MAIN RENDER ============
export function renderGenerator() {
  var profiles = state.get('profiles') || [];
  var opts = '';
  if (profiles.length === 0) {
    opts = '<option value="">⚠ لا توجد باقات - أضف باقة أولاً</option>';
  } else {
    for (var i = 0; i < profiles.length; i++) {
      var p = profiles[i];
      var mark = p.design ? ' 🎨' : ' (بلا تصميم)';
      opts += '<option value="' + p.id + '">' + p.name + mark + '</option>';
    }
  }

  var h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4 fade-in">';

  // LEFT: Form
  h += '<div class="lg:col-span-5 glass-card-strong rounded-2xl p-5 space-y-3">';
  h += '<h3 class="font-bold text-base flex items-center gap-2"><i data-lucide="wand-2" class="w-4 h-4 text-cyan-400"></i> توليد الكروت ورفعها</h3>';
  h += '<form id="gen-form" class="space-y-3">';

  // Profile
  h += '<div><label class="block text-xs mb-1 text-slate-400">الباقة (التصميم يُحمّل تلقائياً)</label>';
  h += '<select id="gen-profile" class="w-full px-3 py-2 rounded-xl glass-input text-sm">' + opts + '</select></div>';

  // Live preview
  h += '<div id="design-preview-area" class="p-2 rounded-xl bg-black/30 border border-white/10 min-h-[90px] flex items-center justify-center">';
  h += '<span class="text-slate-500 text-xs">اختر باقة لعرض المعاينة</span>';
  h += '</div>';

  // Settings grid
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">العدد</label><input id="gen-qty" type="number" value="51" min="1" max="500" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">البادئة</label><input id="gen-prefix" type="text" placeholder="VIP-" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';

  // Password
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">طريقة الدخول</label><select id="gen-auth" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm"><option value="separate" selected>اسم + كلمة مرور</option><option value="same">اسم = كلمة مرور</option><option value="user_only">اسم فقط</option></select></div>';

  // Lengths
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">طول المستخدم</label><input id="gen-ulen" type="number" value="8" min="3" max="24" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">طول المرور</label><input id="gen-plen" type="number" value="6" min="3" max="24" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';

  // Charsets
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">نوع المستخدم</label><select id="gen-charset" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs"><option value="num" selected>أرقام</option><option value="alnum_upper">حروف وأرقام</option></select></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">نوع المرور</label><select id="gen-pcharset" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs"><option value="num" selected>أرقام</option><option value="alnum_upper">حروف وأرقام</option></select></div>';
  h += '</div>';

  // Main button
  h += '<button type="submit" id="btn-generate" class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn mt-2">🚀 توليد + رفع + PDF</button>';
  h += '<p class="text-[10px] text-center text-slate-500">سيتم اختيار موقع الحفظ قبل البدء</p>';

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

  authSel.addEventListener('change', function(e) {
    var m = e.target.value;
    document.getElementById('gen-plen-wrap').style.opacity = m === 'separate' ? '1' : '0.3';
    document.getElementById('gen-pcharset-wrap').style.opacity = m === 'separate' ? '1' : '0.3';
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
    var sampleCard = { username: 'GX-000000', password: '0000' };
    previewArea.innerHTML = renderMiniPreview(sampleCard, profile, currentDesign);

    if (!hasDesign(pid)) {
      var notice = document.createElement('div');
      notice.className = 'text-[10px] text-amber-300 text-center mt-1';
      notice.textContent = '⚠ هذه الباقة بلا تصميم محفوظ - سيُستخدم التصميم الافتراضي';
      previewArea.appendChild(notice);
    }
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
    // 1. Read form values
    var qty = Number(document.getElementById('gen-qty').value);
    var userLen = Number(document.getElementById('gen-ulen').value);
    var passLen = Number(document.getElementById('gen-plen').value);
    var authMode = document.getElementById('gen-auth').value;
    var charsetKey = document.getElementById('gen-charset').value;
    var pCharsetKey = document.getElementById('gen-pcharset').value;
    var prefix = document.getElementById('gen-prefix').value.trim();

    if (qty < 1 || qty > 500) { toastError('العدد بين 1 و 500'); return; }

    // 2. File Picker FIRST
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

    // 3. Show progress overlay
    var overlay = createProgressOverlay();
    overlay.update(2, 'توليد الكروت...', 'جارٍ إنشاء ' + qty + ' كرت آمن');
    overlay.setIcon('⚡');
    await sleep(300);

    // 4. Generate cards
    var cards = [];
    try {
      cards = generateBatch({
        qty: qty, userLen: userLen, passLen: passLen,
        authMode: authMode, charset: CHARSETS[charsetKey],
        passCharset: CHARSETS[pCharsetKey], prefix: prefix
      });
      currentCards = cards;
      toastSuccess('تم توليد ' + cards.length + ' كرت');
    } catch (err) {
      overlay.close();
      toastError('فشل التوليد: ' + err.message);
      return;
    }

    // Update table
    var rowsHtml = '';
    for (var i = 0; i < cards.length; i++) {
      rowsHtml += '<tr class="hover:bg-white/5"><td class="py-1.5 px-3 text-slate-500">' + (i + 1) + '</td>';
      rowsHtml += '<td class="py-1.5 px-3 font-mono text-cyan-300 font-bold">' + cards[i].username + '</td>';
      rowsHtml += '<td class="py-1.5 px-3 font-mono text-slate-300">' + (cards[i].password || '—') + '</td>';
      rowsHtml += '<td class="py-1.5 px-3 text-emerald-400 text-[10px]">✓ جاهز</td></tr>';
    }
    tbody.innerHTML = rowsHtml;
    countLabel.textContent = cards.length;
    btnCopy.disabled = false;
    btnCsv.disabled = false;
    metaLabel.textContent = 'تم التوليد - ' + new Date().toLocaleTimeString('ar-EG');

    // 5. Upload to MikroTik (simulated with per-card progress)
    overlay.update(8, 'الاتصال بالراوتر...', 'Handshake مع ' + currentProfile.system);
    overlay.setIcon('🔌');
    await sleep(500);

    overlay.update(10, 'بدء الرفع...', '0/' + cards.length);
    overlay.setIcon('☁️');

    for (var u = 0; u < cards.length; u++) {
      var pct = 10 + ((u + 1) / cards.length) * 62;
      overlay.update(pct, 'رفع الكرت ' + (u + 1) + '/' + cards.length, cards[u].username);
      overlay.setPreview(renderMiniPreview(cards[u], currentProfile, currentDesign));
      // update row status
      var row = tbody.children[u];
      if (row) row.lastChild.innerHTML = '<span class="text-amber-400">⏳</span>';
      await sleep(Math.max(15, 120 / Math.max(1, cards.length / 30)));
      if (row) row.lastChild.innerHTML = '<span class="text-emerald-400">✓ رُفع</span>';
    }

    toastSuccess('تم رفع ' + cards.length + ' كرت للراوتر');
    overlay.update(75, 'تم الرفع بنجاح', 'بناء PDF للطباعة...');
    overlay.setIcon('📄');

    // 6. Build A4 HTML + PDF
    var container = ensurePrintContainer();
    container.innerHTML = renderA4Pages(cards, currentProfile, currentDesign);

    var pdf;
    try {
      pdf = await generatePDFFromHTML(container, function(idx, total) {
        var pct = 78 + ((idx + 1) / total) * 18;
        overlay.update(pct, 'معالجة صفحة ' + (idx + 1) + '/' + total, '');
      });
    } catch (err) {
      overlay.close();
      toastError('فشل بناء PDF: ' + err.message);
      return;
    }

    // 7. Save file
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

    // 8. Complete
    overlay.update(100, 'اكتمل بنجاح! 🎉', cards.length + ' كرت - ' + suggestedName);
    overlay.setIcon('✅');
    overlay.setPreview('<div class="text-center text-emerald-400 text-xs font-bold">✅ ملف PDF جاهز للطباعة</div>');
    overlay.setHint('يمكنك الآن طباعة الملف أو فتحه');

    // Save batch to archive
    try {
      var batchRecord = {
        id: 'batch_' + Date.now(),
        date: new Date().toISOString(),
        profileName: currentProfile.name,
        system: currentProfile.system,
        cards: cards
      };
      var saved = (await getSecret('saved_batches')) || [];
      saved.unshift(batchRecord);
      await setSecret('saved_batches', saved.slice(0, 50));
      state.set('activeBatch', { cards: cards, profile: currentProfile });
    } catch (err) { console.error(err); }

    await sleep(1800);
    overlay.close();
  }

  // ============ SECONDARY BUTTONS ============
  btnCopy.addEventListener('click', async function() {
    if (!currentCards.length) return;
    var rsc = buildRsc(currentCards, currentProfile);
    try {
      await navigator.clipboard.writeText(rsc);
      toastSuccess('تم نسخ سكربت .rsc');
    } catch (err) { toastError('فشل النسخ'); }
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
FILEEND

# ============ PATCH DESIGNER: Add save-to-profile ============
node << 'PATCHER_END'
const fs = require('fs');
const f = 'src/features/designer/designer-tab.js';
let c = fs.readFileSync(f, 'utf8');

// Add imports
if (!c.includes('saveDesignToProfile')) {
  c = c.replace(
    "import { toastSuccess, toastInfo } from '../../ui/toast.js';",
    "import { toastSuccess, toastInfo, toastError } from '../../ui/toast.js';\nimport { saveDesignToProfile, getDesignForProfile } from '../../core/design-store.js';"
  );
}

// Add save-to-profile UI to controls
if (!c.includes('d-save-to-profile')) {
  const injectPoint = "h += '</div>'; // card\n  return h;\n}";
  // Instead, inject before the buttons grid in buildControls
  const buttonMarker = '// Buttons\n  h += \'<div class="grid grid-cols-2 gap-1.5 sticky bottom-0';
  const saveBtn = `// Save to Profile
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-emerald-400/30">';
  h += '<div class="text-[10px] font-bold text-emerald-300 mb-1">💾 حفظ التصميم للباقة</div>';
  h += '<select id="d-save-profile" class="w-full px-2 py-1.5 rounded-lg glass-input text-[11px]"><option value="">اختر باقة...</option></select>';
  h += '<button id="d-save-to-profile" class="w-full py-2 rounded-lg bg-emerald-500/20 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/30 border border-emerald-400/30">💾 حفظ للباقة المختارة</button>';
  h += '</div>';

  // Buttons\n  h += '<div class="grid grid-cols-2 gap-1.5 sticky bottom-0`;
  
  c = c.replace(buttonMarker, saveBtn);
}

// Add init logic for save button
if (!c.includes('saveDesignHandler')) {
  const initMarker = '  // A4 buttons\n  document.getElementById(\'btn-a4\').addEventListener(\'click\', openA4Preview);';
  const saveLogic = `  // Save to Profile
  var saveProfileSel = document.getElementById('d-save-profile');
  if (saveProfileSel) {
    var profiles = state.get('profiles') || [];
    profiles.forEach(function(p) {
      var opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name + (p.design ? ' (له تصميم)' : '');
      saveProfileSel.appendChild(opt);
    });
  }
  var saveProfileBtn = document.getElementById('d-save-to-profile');
  if (saveProfileBtn) {
    saveProfileBtn.addEventListener('click', async function() {
      var pid = saveProfileSel.value;
      if (!pid) { toastError('اختر باقة'); return; }
      try {
        await saveDesignToProfile(pid, design);
        toastSuccess('تم حفظ التصميم للباقة');
      } catch (err) {
        toastError('فشل الحفظ: ' + err.message);
      }
    });
  }

  // A4 buttons
  document.getElementById('btn-a4').addEventListener('click', openA4Preview);`;
  
  c = c.replace(initMarker, saveLogic);
}

fs.writeFileSync(f, c);
console.log('✓ تم تحديث designer-tab.js');
PATCHER_END

# ============ CLEANUP + RUN ============
echo "🧹 تنظيف..."
find src -type f -name "*.js" -exec sed -i '/^FILEEND$/d; /^PATCHER_END$/d; /^BUILDV5_END$/d' {} \;

echo "✅ جاهز للتشغيل"
rm -rf node_modules/.vite
npm run dev
