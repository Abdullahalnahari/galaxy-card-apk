#!/bin/bash
echo "═══════════════════════════════════════════════"
echo "  🎨 إصلاح استوديو التصميم الشامل (Designer v3)"
echo "═══════════════════════════════════════════════"

# 1. تنظيف CSS القديم للطباعة
sed -i '/^\/\* Print CSS/,/^\/\* END Print CSS/d' src/style.css
sed -i '/@media print/,$d' src/style.css

# 2. إضافة CSS احترافي للطباعة
cat >> src/style.css << 'CSSEND'

/* ========== Print CSS ========== */
#print-container { display: none; }

@media print {
  * {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }
  @page { size: A4 portrait; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  body > *:not(#print-container) { display: none !important; }
  #print-container { display: block !important; }
  .a4-page {
    width: 210mm !important;
    height: 297mm !important;
    padding: 4mm !important;
    background: #ffffff !important;
    box-sizing: border-box !important;
    page-break-after: always;
    break-after: page;
    position: relative;
    overflow: hidden;
    margin: 0 !important;
  }
  .a4-page:last-child { page-break-after: auto; break-after: auto; }
  .voucher-card { break-inside: avoid; page-break-inside: avoid; }
}

/* Drag styles */
.scratch-box { cursor: move; }
.scratch-box.dragging { opacity: 0.85; box-shadow: 0 0 20px rgba(251,191,36,0.8); }
.voucher-card { user-select: none; }
CSSEND

# 3. إعادة كتابة المصمم بالكامل
cat > src/features/designer/designer-tab.js << 'DESIGNERJS'
import state from '../../core/state.js';
import { toastSuccess, toastInfo } from '../../ui/toast.js';

var TEMPLATES = {
  galaxy:  { bg: '#0f172a', font: '#ffffff', border: '#60a5fa', accent: 'linear-gradient(90deg,#4285f4,#9b72cb,#d96570)' },
  classic: { bg: '#ffffff', font: '#111827', border: '#d1d5db', accent: 'linear-gradient(90deg,#111827,#4b5563)' },
  gold:    { bg: '#1a1508', font: '#fbbf24', border: '#f59e0b', accent: 'linear-gradient(90deg,#f59e0b,#fbbf24)' },
  thermal: { bg: '#ffffff', font: '#000000', border: '#000000', accent: '#000000' }
};

var design = {
  template: 'galaxy',
  netName: 'شبكة جالاكسي واي فاي',
  loginUrl: 'galaxy.net',
  footer: 'للدعم: 770000000',
  width: 230, height: 58, padding: 6, gap: 4,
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

function getCurrentCards() {
  var batch = state.get('activeBatch');
  if (!batch || !batch.cards || batch.cards.length === 0) {
    return {
      cards: [
        { username: 'GX-482910', password: '7391' },
        { username: 'GX-482911', password: '2048' },
        { username: 'GX-482912', password: '5511' }
      ],
      profile: { name: 'فئة 500 ريال', price: 500, speed: '6M/3M', system: 'Hotspot' }
    };
  }
  return batch;
}

export function renderDesigner() {
  var batch = getCurrentCards();
  var h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4 fade-in">';
  h += buildControls();
  h += '<div class="lg:col-span-8 glass-card rounded-2xl p-4">';
  h += '<div class="no-print flex justify-between items-center mb-3 pb-3 border-b border-white/10">';
  h += '<div><h3 class="font-bold text-sm">معاينة مباشرة</h3><p class="text-[10px] text-slate-400" id="preview-meta">' + batch.cards.length + ' كرت - ' + design.cols + '×' + design.rows + ' = ' + (design.cols * design.rows) + ' كرت/صفحة</p></div>';
  h += '<button id="btn-a4" class="px-3 py-1.5 rounded-lg bg-blue-500/20 text-blue-300 text-xs font-semibold border border-blue-400/30">🖥 معاينة A4</button>';
  h += '</div>';
  h += '<div id="preview-grid" class="flex flex-wrap gap-3 justify-center bg-slate-900/40 p-4 rounded-xl min-h-[400px] border border-white/5">';
  for (var i = 0; i < Math.min(batch.cards.length, 9); i++) {
    h += renderCard(batch.cards[i], i + 1, batch.profile);
  }
  h += '</div></div></div>';
  return h;
}

function buildControls() {
  var h = '<div id="designer-controls" class="no-print lg:col-span-4 glass-card-strong rounded-2xl p-4 space-y-3 overflow-y-auto" style="max-height:calc(100vh - 100px);">';
  h += '<h3 class="font-bold text-sm sticky top-0 bg-[var(--bg-surface-strong)] py-2 -mt-2 -mx-2 px-2 z-10 flex items-center gap-2">🎨 استوديو التصميم</h3>';

  // Template
  h += '<div><label class="block text-[10px] text-slate-400 mb-1 font-semibold">القالب</label><div class="grid grid-cols-2 gap-1.5">';
  ['galaxy|✦ جالاكسي','classic|□ كلاسيكي','gold|◆ ذهبي','thermal|▤ حراري'].forEach(function(t){
    var parts = t.split('|');
    var active = parts[0] === design.template ? 'border-blue-400/60 bg-blue-500/10' : '';
    h += '<button data-tpl="' + parts[0] + '" class="tpl-btn p-2 rounded-lg glass-input text-[11px] font-semibold text-right ' + active + '">' + parts[1] + '</button>';
  });
  h += '</div></div>';

  // Basic Info
  h += '<div class="grid grid-cols-1 gap-1.5">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-0.5">اسم الشبكة</label><input id="d-net" type="text" value="' + design.netName + '" class="w-full px-2 py-1 rounded-lg glass-input text-[11px]" /></div>';
  h += '<div class="grid grid-cols-2 gap-1.5"><div><label class="block text-[10px] text-slate-400 mb-0.5">رابط الدخول</label><input id="d-url" type="text" value="' + design.loginUrl + '" dir="ltr" class="w-full px-2 py-1 rounded-lg glass-input text-[11px] text-left" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-0.5">التذييل</label><input id="d-footer" type="text" value="' + design.footer + '" class="w-full px-2 py-1 rounded-lg glass-input text-[11px]" /></div></div></div>';

  // Image Upload
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-pink-400/30">';
  h += '<div class="text-[10px] font-bold text-pink-300 mb-1">🖼 صورة الخلفية</div>';
  h += '<div class="flex gap-1.5">';
  h += '<label class="flex-1 px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] text-center cursor-pointer border border-white/10">📁 رفع صورة<input id="d-img" type="file" accept="image/*" class="hidden" /></label>';
  h += '<button id="d-img-clear" class="px-2 py-1.5 rounded-lg bg-rose-500/10 text-rose-400 text-[10px]">✕</button>';
  h += '</div>';
  h += '<label class="flex items-center justify-between pt-1 cursor-pointer"><span class="text-[10px] text-blue-300">التصميم الجاهز (صورة+خدش فقط)</span><input id="d-bg-only" type="checkbox" ' + (design.bgOnly ? 'checked' : '') + ' class="w-3.5 h-3.5 accent-blue-500" /></label>';
  h += '</div>';

  // Dimensions
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-cyan-400/20">';
  h += '<div class="text-[10px] font-bold text-cyan-300 mb-1">📐 الأبعاد (A4 = 51 كرت افتراضي)</div>';
  h += '<div class="grid grid-cols-2 gap-1.5">';
  h += rangeHtml('d-w','v-w','width',140,380,design.width,'px');
  h += rangeHtml('d-h','v-h','height',42,260,design.height,'px');
  h += rangeHtml('d-p','v-p','padding',2,20,design.padding,'px');
  h += rangeHtml('d-g','v-g','gap',1,20,design.gap,'px');
  h += '</div>';
  h += '<button id="d-reset-size" class="w-full mt-1 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 text-[10px]">↺ إعادة ضبط (230×58)</button>';
  h += '</div>';

  // Colors
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-purple-400/20">';
  h += '<div class="text-[10px] font-bold text-purple-300 mb-1">🎨 الألوان</div>';
  h += '<div class="grid grid-cols-3 gap-1.5">';
  h += colorHtml('d-bg','bgColor',design.bgColor,'خلفية');
  h += colorHtml('d-fc','fontColor',design.fontColor,'خط');
  h += colorHtml('d-bc','borderColor',design.borderColor,'حدود');
  h += '</div>';
  h += '<div class="grid grid-cols-3 gap-1.5 mt-1">';
  h += '<div><label class="block text-[9px] text-slate-400">خط</label><input id="d-fs" type="number" min="7" max="18" value="' + design.fontSize + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">سمك</label><input id="d-bw" type="number" min="0" max="6" value="' + design.borderWidth + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">استدارة</label><input id="d-br" type="number" min="0" max="28" value="' + design.borderRadius + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '</div></div>';

  // Scratch
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-amber-400/30">';
  h += '<div class="flex justify-between items-center mb-1"><span class="text-[10px] font-bold text-amber-300">✂ مكان الخدش</span>';
  h += '<div class="flex gap-1"><button data-snap="center" class="snap-btn px-1.5 py-0.5 rounded bg-white/10 text-[9px]">وسط</button><button data-snap="bottom" class="snap-btn px-1.5 py-0.5 rounded bg-white/10 text-[9px]">أسفل</button></div></div>';
  h += '<p class="text-[9px] text-amber-300/70 mb-1">💡 اسحب المربع في المعاينة لتحديد مكانه</p>';
  h += '<div class="grid grid-cols-2 gap-1.5">';
  h += rangeHtml('d-sx','v-sx','scratchX',0,90,design.scratchX,'%');
  h += rangeHtml('d-sy','v-sy','scratchY',0,90,design.scratchY,'%');
  h += rangeHtml('d-sw','v-sw','scratchW',18,95,design.scratchW,'%');
  h += rangeHtml('d-sh','v-sh','scratchH',12,70,design.scratchH,'%');
  h += '</div>';
  h += '<div class="grid grid-cols-2 gap-1.5 mt-1">';
  h += '<div><label class="block text-[9px] text-slate-400">خلفية</label><select id="d-sbg" class="w-full px-1.5 py-1 rounded glass-input text-[10px]"><option value="transparent">شفاف</option><option value="white">أبيض</option><option value="silver">فضي</option></select></div>';
  h += '<div><label class="block text-[9px] text-slate-400">لون الكود</label><input id="d-stc" type="color" value="' + design.scratchTextColor + '" class="w-full h-7 rounded cursor-pointer border border-white/15" /></div>';
  h += '</div>';
  h += '<div class="flex flex-wrap gap-2 pt-1 text-[10px]">';
  h += '<label class="flex items-center gap-1 cursor-pointer"><input id="d-show-user" type="checkbox" ' + (design.scratchShowUser ? 'checked' : '') + ' class="w-3 h-3 accent-cyan-500" /> اسم المستخدم</label>';
  h += '<label class="flex items-center gap-1 cursor-pointer"><input id="d-show-pass" type="checkbox" ' + (design.scratchShowPass ? 'checked' : '') + ' class="w-3 h-3 accent-cyan-500" /> كلمة المرور</label>';
  h += '<label class="flex items-center gap-1 cursor-pointer"><input id="d-cover" type="checkbox" class="w-3 h-3 accent-slate-400" /> غطاء</label>';
  h += '</div></div>';

  // Grid
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-blue-400/20">';
  h += '<div class="text-[10px] font-bold text-blue-300 mb-1">📄 تخطيط A4</div>';
  h += '<div class="grid grid-cols-3 gap-1.5">';
  h += '<div><label class="block text-[9px] text-slate-400">أعمدة</label><input id="d-cols" type="number" min="1" max="8" value="' + design.cols + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">صفوف</label><input id="d-rows" type="number" min="1" max="30" value="' + design.rows + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">بداية #</label><input id="d-serial" type="number" min="1" value="' + design.serialStart + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '</div></div>';

  // Visibility
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-emerald-400/20">';
  h += '<div class="text-[10px] font-bold text-emerald-300 mb-1">👁 إظهار في الكرت</div>';
  h += '<div class="grid grid-cols-2 gap-1 text-[10px]">';
  h += checkHtml('v-net','showNet','اسم الشبكة',true);
  h += checkHtml('v-prof','showProfile','الباقة',true);
  h += checkHtml('v-price','showPrice','السعر',true);
  h += checkHtml('v-serial','showSerial','التسلسل',true);
  h += checkHtml('v-pass','showPass','كلمة المرور',true);
  h += checkHtml('v-footer','showFooter','التذييل',true);
  h += '</div></div>';

  // Buttons
  h += '<div class="grid grid-cols-2 gap-1.5 sticky bottom-0 bg-[var(--bg-surface-strong)] py-2 -mx-2 px-2">';
  h += '<button id="btn-a4-2" class="py-2.5 rounded-xl text-[11px] font-semibold glass-input border-blue-400/40">👁 معاينة A4</button>';
  h += '<button id="btn-print" class="py-2.5 rounded-xl text-[11px] font-semibold gemini-btn">🖨 طباعة / PDF</button>';
  h += '</div></div>';
  return h;
}

function rangeHtml(id, labelId, key, min, max, val, suffix) {
  return '<div><label class="flex justify-between text-[9px] text-slate-400"><span>' + key + '</span><span id="' + labelId + '">' + val + suffix + '</span></label><input id="' + id + '" type="range" min="' + min + '" max="' + max + '" value="' + val + '" class="w-full accent-blue-500" /></div>';
}
function colorHtml(id, key, val, label) {
  return '<div><label class="block text-[9px] text-slate-400">' + label + '</label><input id="' + id + '" type="color" value="' + val + '" class="w-full h-7 rounded cursor-pointer border border-white/15" /></div>';
}
function checkHtml(id, key, label, checked) {
  return '<label class="flex items-center justify-between p-1 rounded bg-white/5 cursor-pointer"><span>' + label + '</span><input id="' + id + '" type="checkbox" ' + (checked ? 'checked' : '') + ' class="w-3 h-3 accent-blue-500" /></label>';
}

function renderCard(card, idx, profile) {
  var scratchBg = design.scratchBgMode === 'white' ? '#ffffff' : (design.scratchBgMode === 'silver' ? '#c0c0c0' : 'rgba(0,0,0,0.4)');
  var serialNum = (design.serialStart || 1) + idx - 1;
  var accent = TEMPLATES[design.template] ? TEMPLATES[design.template].accent : TEMPLATES.galaxy.accent;

  var h = '<div class="voucher-card" data-idx="' + idx + '" style="position:relative;width:' + design.width + 'px;height:' + design.height + 'px;background:' + design.bgColor + ';color:' + design.fontColor + ';border:' + design.borderWidth + 'px ' + design.borderStyle + ' ' + design.borderColor + ';border-radius:' + design.borderRadius + 'px;overflow:hidden;font-family:system-ui,sans-serif;box-sizing:border-box;">';

  // Background Image (using img tag - prints reliably)
  if (design.bgImage) {
    h += '<img src="' + design.bgImage + '" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;z-index:0;pointer-events:none;" />';
  }

  // Accent bar
  if (!design.bgOnly) {
    h += '<div style="position:absolute;top:0;left:0;right:0;height:3px;background:' + accent + ';z-index:1;"></div>';
  }

  // Content wrapper
  h += '<div style="position:absolute;top:0;left:0;right:0;bottom:0;z-index:1;padding:' + design.padding + 'px;display:flex;flex-direction:column;box-sizing:border-box;">';

  if (!design.bgOnly) {
    // Header
    h += '<div style="display:flex;justify-content:space-between;font-size:' + Math.max(6, design.fontSize - 2) + 'px;opacity:0.85;line-height:1;margin-top:2px;">';
    if (design.showNet) h += '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%;">' + design.netName + '</span>';
    if (design.showSerial) h += '<span style="font-family:monospace;font-size:' + Math.max(6, design.fontSize - 3) + 'px;">#' + serialNum + '</span>';
    h += '</div>';

    // Profile
    if (design.showProfile && profile) {
      h += '<div style="margin-top:2px;font-weight:bold;font-size:' + design.fontSize + 'px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (profile.name || '') + '</div>';
    }
  }

  // Scratch Box (draggable)
  h += '<div class="scratch-box" style="position:absolute;left:' + design.scratchX + '%;top:' + design.scratchY + '%;transform:translate(-50%,-50%);width:' + design.scratchW + '%;height:' + design.scratchH + '%;background:' + scratchBg + ';border:1px dashed rgba(251,191,36,0.7);border-radius:3px;display:flex;flex-direction:column;justify-content:center;align-items:center;z-index:2;">';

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

  // Footer
  if (!design.bgOnly) {
    h += '<div style="margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;font-size:' + Math.max(6, design.fontSize - 2) + 'px;opacity:0.9;line-height:1;">';
    if (design.showPrice && profile && profile.price) h += '<span style="font-weight:bold;color:#22d3ee;">' + profile.price + ' ريال</span>';
    if (design.showFooter) h += '<span style="font-size:' + Math.max(5, design.fontSize - 3) + 'px;">' + design.loginUrl + '</span>';
    h += '</div>';
  }

  h += '</div>'; // content wrapper
  h += '</div>'; // card
  return h;
}

function renderA4Pages(cards, profile) {
  var cols = Math.max(1, Math.min(8, Number(design.cols) || 3));
  var rows = Math.max(1, Math.min(30, Number(design.rows) || 17));
  var perPage = cols * rows;
  var totalPages = Math.ceil(cards.length / perPage) || 1;
  var html = '';

  for (var p = 0; p < totalPages; p++) {
    html += '<div class="a4-page">';
    html += '<div style="display:grid;grid-template-columns:repeat(' + cols + ',' + design.width + 'px);gap:' + design.gap + 'px;justify-content:center;align-content:flex-start;">';
    var start = p * perPage;
    var end = Math.min(start + perPage, cards.length);
    for (var i = start; i < end; i++) {
      html += renderCard(cards[i], i + 1, profile);
    }
    html += '</div></div>';
  }
  return html;
}

function ensurePrintContainer() {
  var container = document.getElementById('print-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'print-container';
    document.body.appendChild(container);
  }
  return container;
}

function openA4Preview() {
  var batch = getCurrentCards();
  var cards = batch.cards;
  var container = ensurePrintContainer();
  container.innerHTML = renderA4Pages(cards, batch.profile);

  var existingModal = document.getElementById('a4-modal');
  if (existingModal) existingModal.remove();

  var modal = document.createElement('div');
  modal.id = 'a4-modal';
  modal.className = 'fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col';

  var modalHeader = document.createElement('div');
  modalHeader.className = 'no-print bg-black/60 p-3 flex justify-between items-center border-b border-white/15 flex-shrink-0';
  modalHeader.innerHTML = '<div class="text-white text-sm">👁 معاينة A4 — ' + cards.length + ' كرت — ' + design.cols + '×' + design.rows + ' = ' + (design.cols * design.rows) + ' كرت/صفحة</div>' +
    '<div class="flex gap-2">' +
    '<button id="modal-print" class="px-4 py-2 rounded-lg bg-blue-500 text-white text-xs font-semibold">🖨 طباعة / PDF</button>' +
    '<button id="modal-close" class="px-4 py-2 rounded-lg bg-white/10 text-white text-xs">✕</button>' +
    '</div>';
  modal.appendChild(modalHeader);

  var modalBody = document.createElement('div');
  modalBody.className = 'flex-1 overflow-auto p-4 flex flex-col items-center';
  modalBody.style.background = '#1a1a1a';

  var pages = container.querySelectorAll('.a4-page');
  pages.forEach(function(page) {
    var clone = page.cloneNode(true);
    clone.style.transform = 'scale(0.75)';
    clone.style.transformOrigin = 'top center';
    clone.style.marginBottom = '-74mm';
    clone.style.boxShadow = '0 4px 20px rgba(0,0,0,0.5)';
    modalBody.appendChild(clone);
  });
  modal.appendChild(modalBody);
  document.body.appendChild(modal);

  document.getElementById('modal-close').onclick = function() { modal.remove(); };
  document.getElementById('modal-print').onclick = function() {
    window.print();
  };
}

export function initDesigner() {
  // Templates
  document.querySelectorAll('.tpl-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      design.template = btn.dataset.tpl;
      var tpl = TEMPLATES[design.template];
      design.bgColor = tpl.bg;
      design.fontColor = tpl.font;
      design.borderColor = tpl.border;
      document.getElementById('d-bg').value = design.bgColor;
      document.getElementById('d-fc').value = design.fontColor;
      document.getElementById('d-bc').value = design.borderColor;
      document.querySelectorAll('.tpl-btn').forEach(function(b){ b.classList.remove('border-blue-400/60','bg-blue-500/10'); });
      btn.classList.add('border-blue-400/60','bg-blue-500/10');
      updatePreview();
    });
  });

  // Image upload with compression
  document.getElementById('d-img').addEventListener('change', function(e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(ev) {
      var img = new Image();
      img.onload = function() {
        var MAX_W = 600, MAX_H = 400;
        var w = img.width, h = img.height;
        if (w > MAX_W) { h = h * MAX_W / w; w = MAX_W; }
        if (h > MAX_H) { w = w * MAX_H / h; h = MAX_H; }
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        design.bgImage = canvas.toDataURL('image/jpeg', 0.75);
        updatePreview();
        toastSuccess('تم رفع الصورة');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('d-img-clear').addEventListener('click', function() {
    design.bgImage = '';
    updatePreview();
    toastInfo('تم مسح الصورة');
  });

  document.getElementById('d-bg-only').addEventListener('change', function(e) {
    design.bgOnly = e.target.checked;
    updatePreview();
  });

  // Reset size
  document.getElementById('d-reset-size').addEventListener('click', function() {
    design.width = 230; design.height = 58; design.padding = 6; design.gap = 4;
    design.cols = 3; design.rows = 17;
    document.getElementById('d-w').value = 230; document.getElementById('v-w').textContent = '230px';
    document.getElementById('d-h').value = 58; document.getElementById('v-h').textContent = '58px';
    document.getElementById('d-p').value = 6; document.getElementById('v-p').textContent = '6px';
    document.getElementById('d-g').value = 4; document.getElementById('v-g').textContent = '4px';
    document.getElementById('d-cols').value = 3;
    document.getElementById('d-rows').value = 17;
    updatePreview();
    toastSuccess('تمت إعادة الضبط (51 كرت/صفحة)');
  });

  // Bindings
  bindText('d-net','netName');
  bindText('d-url','loginUrl');
  bindText('d-footer','footer');
  bindRange('d-w','width','v-w','px');
  bindRange('d-h','height','v-h','px');
  bindRange('d-p','padding','v-p','px');
  bindRange('d-g','gap','v-g','px');
  bindColor('d-bg','bgColor');
  bindColor('d-fc','fontColor');
  bindColor('d-bc','borderColor');
  bindNumber('d-fs','fontSize');
  bindNumber('d-bw','borderWidth');
  bindNumber('d-br','borderRadius');
  bindRange('d-sx','scratchX','v-sx','%');
  bindRange('d-sy','scratchY','v-sy','%');
  bindRange('d-sw','scratchW','v-sw','%');
  bindRange('d-sh','scratchH','v-sh','%');
  bindSelect('d-sbg','scratchBgMode');
  bindColor('d-stc','scratchTextColor');
  bindNumber('d-cols','cols');
  bindNumber('d-rows','rows');
  bindNumber('d-serial','serialStart');
  bindCheck('d-show-user','scratchShowUser');
  bindCheck('d-show-pass','scratchShowPass');
  bindCheck('d-cover','scratchCover');
  bindCheck('v-net','showNet');
  bindCheck('v-prof','showProfile');
  bindCheck('v-price','showPrice');
  bindCheck('v-serial','showSerial');
  bindCheck('v-pass','showPass');
  bindCheck('v-footer','showFooter');

  // Snap buttons
  document.querySelectorAll('.snap-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      if (btn.dataset.snap === 'center') { design.scratchX = 50; design.scratchY = 50; }
      if (btn.dataset.snap === 'bottom') { design.scratchX = 50; design.scratchY = 75; }
      updatePreview();
    });
  });

  // A4 buttons
  document.getElementById('btn-a4').addEventListener('click', openA4Preview);
  document.getElementById('btn-a4-2').addEventListener('click', openA4Preview);
  document.getElementById('btn-print').addEventListener('click', function() {
    var batch = getCurrentCards();
    var container = ensurePrintContainer();
    container.innerHTML = renderA4Pages(batch.cards, batch.profile);
    window.print();
  });

  // Init drag on scratch boxes
  setupDrag();
}

function setupDrag() {
  document.querySelectorAll('.scratch-box').forEach(function(box) {
    box.addEventListener('mousedown', startDrag);
    box.addEventListener('touchstart', startDrag, { passive: false });
  });
}

function startDrag(e) {
  e.preventDefault();
  var box = e.currentTarget;
  var card = box.closest('.voucher-card');
  if (!card) return;
  var cardRect = card.getBoundingClientRect();
  box.classList.add('dragging');

  function onMove(ev) {
    ev.preventDefault();
    var clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
    var clientY = ev.touches ? ev.touches[0].clientY : ev.clientY;
    var x = ((clientX - cardRect.left) / cardRect.width) * 100;
    var y = ((clientY - cardRect.top) / cardRect.height) * 100;
    design.scratchX = Math.max(5, Math.min(95, x));
    design.scratchY = Math.max(5, Math.min(95, y));
    box.style.left = design.scratchX + '%';
    box.style.top = design.scratchY + '%';
    syncScratchSliders();
  }

  function onEnd() {
    box.classList.remove('dragging');
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onEnd);
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend', onEnd);
  }

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onEnd);
  document.addEventListener('touchmove', onMove, { passive: false });
  document.addEventListener('touchend', onEnd);
}

function syncScratchSliders() {
  var sx = document.getElementById('d-sx'), sy = document.getElementById('d-sy');
  var vsx = document.getElementById('v-sx'), vsy = document.getElementById('v-sy');
  if (sx) sx.value = Math.round(design.scratchX);
  if (sy) sy.value = Math.round(design.scratchY);
  if (vsx) vsx.textContent = Math.round(design.scratchX) + '%';
  if (vsy) vsy.textContent = Math.round(design.scratchY) + '%';
}

function updatePreview() {
  var grid = document.getElementById('preview-grid');
  if (!grid) return;
  var batch = getCurrentCards();
  var h = '';
  for (var i = 0; i < Math.min(batch.cards.length, 9); i++) {
    h += renderCard(batch.cards[i], i + 1, batch.profile);
  }
  grid.innerHTML = h || '<p class="text-slate-500 text-sm py-8">لا توجد كروت.</p>';
  setupDrag();
  var meta = document.getElementById('preview-meta');
  if (meta) meta.textContent = batch.cards.length + ' كرت - ' + design.cols + '×' + design.rows + ' = ' + (design.cols * design.rows) + ' كرت/صفحة';
}

function bindText(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('input', function(e){ design[key] = e.target.value; updatePreview(); }); }
function bindRange(id, key, labelId, suffix) { var el = document.getElementById(id); if (el) el.addEventListener('input', function(e){ design[key] = Number(e.target.value); var lbl = document.getElementById(labelId); if (lbl) lbl.textContent = e.target.value + suffix; updatePreview(); }); }
function bindColor(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('input', function(e){ design[key] = e.target.value; updatePreview(); }); }
function bindNumber(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('input', function(e){ design[key] = Number(e.target.value); updatePreview(); }); }
function bindSelect(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('change', function(e){ design[key] = e.target.value; updatePreview(); }); }
function bindCheck(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('change', function(e){ design[key] = e.target.checked; updatePreview(); }); }
DESIGNERJS

echo "🧹 تنظيف وتشغيل..."
find src -type f -name "*.js" -exec sed -i '/^DESIGNERJS$/d; /^CSSEND$/d' {} \;
rm -rf node_modules/.vite
npm run dev
