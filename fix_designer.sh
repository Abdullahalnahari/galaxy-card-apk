#!/bin/bash
echo "═══════════════════════════════════════════"
echo "  🎨 بناء استوديو التصميم الاحترافي الكامل"
echo "═══════════════════════════════════════════"

# تحديث CSS للطباعة
cat >> src/style.css << 'CSSEND'

@media print {
  body { background: white !important; }
  .aurora-bg, #sidebar, header, .no-print, #toast-container, #sidebar-overlay { display: none !important; }
  main { padding: 0 !important; margin: 0 !important; max-width: 100% !important; }
  .glass-card, .glass-card-strong { border: none !important; box-shadow: none !important; background: white !important; }
  #print-preview-grid, #designer-controls { display: none !important; }
  .a4-page { box-shadow: none !important; margin: 0 !important; padding: 4mm !important; width: 210mm !important; page-break-after: always; break-after: page; background: white; }
  .a4-page:last-child { page-break-after: auto; break-after: auto; }
  .voucher-card { break-inside: avoid; page-break-inside: avoid; }
  @page { size: A4 portrait; margin: 0; }
}
CSSEND

# الملف الكامل للاستوديو
cat > src/features/designer/designer-tab.js << 'DESIGNEND'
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
  width: 230, height: 130, padding: 8, gap: 4,
  bgColor: '#0f172a', fontColor: '#ffffff', borderColor: '#60a5fa',
  fontSize: 10, borderWidth: 1, borderRadius: 8, borderStyle: 'solid',
  scratchX: 50, scratchY: 60, scratchW: 60, scratchH: 32,
  scratchBgMode: 'transparent', scratchTextColor: '#22d3ee', scratchFontSize: 13,
  scratchCover: false,
  cols: 3, rows: 17, serialStart: 7355,
  showNet: true, showProfile: true, showPrice: true, showSerial: true,
  showPass: true, showQr: false, showFooter: true
};

export function renderDesigner() {
  var batch = state.get('activeBatch');
  if (!batch || !batch.cards) {
    batch = {
      cards: [
        { username: 'GX-482910', password: '7391' },
        { username: 'GX-482911', password: '2048' },
        { username: 'GX-482912', password: '5511' },
        { username: 'GX-482913', password: '8802' },
        { username: 'GX-482914', password: '6103' },
        { username: 'GX-482915', password: '4477' }
      ],
      profile: { name: 'فئة 500 ريال', price: 500, speed: '6M/3M', system: 'Hotspot' }
    };
  }

  var h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 fade-in">';
  h += buildControlsPanel();
  h += buildPreviewPanel(batch);
  h += '</div>';
  return h;
}

function buildControlsPanel() {
  var h = '<div id="designer-controls" class="no-print lg:col-span-4 glass-card-strong rounded-2xl p-5 space-y-4 overflow-y-auto" style="max-height: calc(100vh - 100px);">';
  h += '<h3 class="font-bold text-base flex items-center gap-2 sticky top-0 bg-[var(--bg-surface-strong)] py-2 -mt-2 z-10"><span>🎨</span> استوديو التصميم</h3>';

  // Templates
  h += '<div>';
  h += '<label class="block text-[10px] mb-1.5 text-slate-400 font-semibold">القالب</label>';
  h += '<div class="grid grid-cols-2 gap-2" id="tpl-container">';
  var tpls = [
    { id: 'galaxy', label: '✦ جالاكسي', icon: '✦' },
    { id: 'classic', label: '□ كلاسيكي', icon: '□' },
    { id: 'gold', label: '◆ ذهبي VIP', icon: '◆' },
    { id: 'thermal', label: '▤ حراري', icon: '▤' }
  ];
  for (var i = 0; i < tpls.length; i++) {
    var t = tpls[i];
    var active = t.id === design.template ? 'border-blue-400/60 bg-blue-500/10' : '';
    h += '<button data-tpl="' + t.id + '" class="tpl-btn p-2 rounded-lg glass-input text-xs font-semibold text-right hover:bg-white/5 ' + active + '">' + t.label + '</button>';
  }
  h += '</div></div>';

  // Basic info
  h += '<div class="grid grid-cols-1 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">اسم الشبكة</label><input id="d-net" type="text" value="' + design.netName + '" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs" /></div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">رابط الدخول</label><input id="d-url" type="text" value="' + design.loginUrl + '" dir="ltr" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs text-left" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">التذييل</label><input id="d-footer" type="text" value="' + design.footer + '" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs" /></div>';
  h += '</div></div>';

  // Dimensions
  h += '<div class="p-3 rounded-xl glass-input space-y-2 border border-cyan-400/20">';
  h += '<div class="text-[11px] font-bold text-cyan-300 mb-1">📐 الأبعاد</div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += buildRange('d-w', 'width', 'v-w', 140, 380, design.width, 'px');
  h += buildRange('d-h', 'height', 'v-h', 60, 260, design.height, 'px');
  h += buildRange('d-p', 'padding', 'v-p', 2, 26, design.padding, 'px');
  h += buildRange('d-g', 'gap', 'v-g', 2, 28, design.gap, 'px');
  h += '</div></div>';

  // Colors
  h += '<div class="p-3 rounded-xl glass-input space-y-2 border border-purple-400/20">';
  h += '<div class="text-[11px] font-bold text-purple-300 mb-1">🎨 الألوان والحدود</div>';
  h += '<div class="grid grid-cols-3 gap-2">';
  h += buildColor('d-bg', 'bgColor', design.bgColor, 'الخلفية');
  h += buildColor('d-fc', 'fontColor', design.fontColor, 'الخط');
  h += buildColor('d-bc', 'borderColor', design.borderColor, 'الحدود');
  h += '</div>';
  h += '<div class="grid grid-cols-3 gap-2">';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">حجم الخط</label><input id="d-fs" type="number" min="7" max="18" value="' + design.fontSize + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px] text-left" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">سُمك</label><input id="d-bw" type="number" min="0" max="6" value="' + design.borderWidth + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px] text-left" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">استدارة</label><input id="d-br" type="number" min="0" max="28" value="' + design.borderRadius + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px] text-left" /></div>';
  h += '</div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">نمط الحدود</label><select id="d-bs" class="w-full px-2 py-1 rounded glass-input text-[11px]"><option value="solid">متصل</option><option value="dashed">متقطع</option><option value="dotted">منقط</option><option value="double">مزدوج</option></select></div>';
  h += '</div>';

  // Scratch
  h += '<div class="p-3 rounded-xl glass-input space-y-2 border border-amber-400/30">';
  h += '<div class="flex items-center justify-between mb-1">';
  h += '<span class="text-[11px] font-bold text-amber-300">✂️ مكان الخدش</span>';
  h += '<div class="flex gap-1">';
  h += '<button data-snap="center" class="snap-btn px-1.5 py-0.5 rounded bg-white/10 text-[9px] hover:bg-white/20">وسط</button>';
  h += '<button data-snap="bottom" class="snap-btn px-1.5 py-0.5 rounded bg-white/10 text-[9px] hover:bg-white/20">أسفل</button>';
  h += '</div></div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += buildRange('d-sx', 'scratchX', 'v-sx', 0, 90, design.scratchX, '%');
  h += buildRange('d-sy', 'scratchY', 'v-sy', 0, 90, design.scratchY, '%');
  h += buildRange('d-sw', 'scratchW', 'v-sw', 18, 95, design.scratchW, '%');
  h += buildRange('d-sh', 'scratchH', 'v-sh', 12, 70, design.scratchH, '%');
  h += '</div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">خلفية الخدش</label><select id="d-sbg" class="w-full px-1.5 py-1 rounded glass-input text-[10px]"><option value="transparent">شفاف</option><option value="white">أبيض</option><option value="silver">فضي</option></select></div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">لون الكود</label><input id="d-stc" type="color" value="' + design.scratchTextColor + '" class="w-full h-7 rounded cursor-pointer bg-transparent border border-white/15" /></div>';
  h += '</div>';
  h += '<label class="flex items-center justify-between pt-1 cursor-pointer"><span class="text-[10px] text-slate-400">معاينة غطاء الخدش</span><input id="d-cover" type="checkbox" class="w-3.5 h-3.5 accent-slate-400 rounded" /></label>';
  h += '</div>';

  // Grid
  h += '<div class="p-3 rounded-xl glass-input space-y-2 border border-blue-400/20">';
  h += '<div class="text-[11px] font-bold text-blue-300 mb-1">📄 تخطيط A4</div>';
  h += '<div class="grid grid-cols-3 gap-2">';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">أعمدة</label><input id="d-cols" type="number" min="1" max="6" value="' + design.cols + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">صفوف</label><input id="d-rows" type="number" min="1" max="25" value="' + design.rows + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">بداية #</label><input id="d-serial" type="number" min="1" value="' + design.serialStart + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px]" /></div>';
  h += '</div></div>';

  // Visibility
  h += '<div class="p-3 rounded-xl glass-input space-y-2 border border-emerald-400/20">';
  h += '<div class="text-[11px] font-bold text-emerald-300 mb-1">👁 ما يظهر في الكرت</div>';
  h += '<div class="grid grid-cols-2 gap-1.5 text-[10px]">';
  h += buildCheck('v-net', 'showNet', 'اسم الشبكة', true);
  h += buildCheck('v-prof', 'showProfile', 'الباقة', true);
  h += buildCheck('v-price', 'showPrice', 'السعر', true);
  h += buildCheck('v-serial', 'showSerial', 'التسلسل', true);
  h += buildCheck('v-pass', 'showPass', 'كلمة المرور', true);
  h += buildCheck('v-qr', 'showQr', 'QR Code', false);
  h += '<label class="flex items-center justify-between p-1.5 rounded bg-white/5 cursor-pointer col-span-2"><span>التذييل والرابط</span><input id="v-footer" type="checkbox" ' + (design.showFooter ? 'checked' : '') + ' class="w-3.5 h-3.5 accent-pink-400" /></label>';
  h += '</div></div>';

  // Buttons
  h += '<div class="grid grid-cols-2 gap-2 sticky bottom-0 bg-[var(--bg-surface-strong)] py-2 -mx-1">';
  h += '<button id="btn-a4-preview" class="py-2.5 rounded-xl text-xs font-semibold glass-input border-blue-400/40 hover:bg-blue-500/20 transition">👁 معاينة A4</button>';
  h += '<button id="btn-print" class="py-2.5 rounded-xl text-xs font-semibold gemini-btn">🖨 طباعة</button>';
  h += '</div>';

  h += '</div>';
  return h;
}

function buildRange(id, key, labelId, min, max, val, suffix) {
  return '<div><label class="flex justify-between text-[9px] text-slate-400 mb-1"><span>' + key + '</span><span id="' + labelId + '">' + val + suffix + '</span></label><input id="' + id + '" type="range" min="' + min + '" max="' + max + '" value="' + val + '" class="w-full accent-blue-500" /></div>';
}

function buildColor(id, key, val, label) {
  return '<div><label class="block text-[9px] text-slate-400 mb-1">' + label + '</label><input id="' + id + '" type="color" value="' + val + '" class="w-full h-8 rounded cursor-pointer bg-transparent border border-white/15" /></div>';
}

function buildCheck(id, key, label, checked) {
  return '<label class="flex items-center justify-between p-1.5 rounded bg-white/5 cursor-pointer"><span>' + label + '</span><input id="' + id + '" type="checkbox" ' + (checked ? 'checked' : '') + ' class="w-3.5 h-3.5 accent-blue-500 rounded" /></label>';
}

function buildPreviewPanel(batch) {
  var h = '<div class="lg:col-span-8 glass-card rounded-2xl p-5">';
  h += '<div class="no-print flex items-center justify-between mb-4 pb-3 border-b border-white/10">';
  h += '<div><h3 class="font-bold text-sm">معاينة الكروت الحية</h3><p class="text-[11px] text-slate-400">' + (batch.cards ? batch.cards.length : 0) + ' كرت - اضبط الإعدادات وراقب التغيير</p></div>';
  h += '<button id="btn-a4-preview-2" class="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-400/30 hover:bg-blue-500/30 transition">🖥 عرض A4 كامل</button>';
  h += '</div>';
  h += '<div id="print-preview-grid" class="flex flex-wrap gap-3 justify-center bg-slate-900/50 p-4 rounded-xl min-h-[400px] border border-white/5">';

  var cards = batch.cards || [];
  var limit = Math.min(cards.length, 6);
  for (var i = 0; i < limit; i++) {
    h += renderCard(cards[i], i + 1, batch.profile);
  }
  if (cards.length === 0) {
    h += '<p class="text-slate-500 text-sm py-8">لا توجد كروت. ولّد دفعة أولاً من قسم التوليد.</p>';
  }

  h += '</div></div>';
  return h;
}

function renderCard(card, idx, profile) {
  var scratchBg = design.scratchBgMode === 'white' ? '#ffffff' :
                  (design.scratchBgMode === 'silver' ? '#c0c0c0' : 'rgba(0,0,0,0.35)');
  var tpl = TEMPLATES[design.template] || TEMPLATES.galaxy;
  var serialNum = (design.serialStart || 1) + idx - 1;

  var h = '<div class="voucher-card" style="position:relative;width:' + design.width + 'px;height:' + design.height + 'px;background:' + design.bgColor + ';color:' + design.fontColor + ';border:' + design.borderWidth + 'px ' + design.borderStyle + ' ' + design.borderColor + ';border-radius:' + design.borderRadius + 'px;padding:' + design.padding + 'px;font-size:' + design.fontSize + 'px;overflow:hidden;display:flex;flex-direction:column;font-family:system-ui,sans-serif;">';

  // Top accent bar
  h += '<div style="position:absolute;top:0;left:0;right:0;height:3px;background:' + tpl.accent + ';border-top-left-radius:' + design.borderRadius + 'px;border-top-right-radius:' + design.borderRadius + 'px;"></div>';

  // Header
  h += '<div style="display:flex;justify-content:space-between;align-items:center;font-size:' + (design.fontSize - 2) + 'px;opacity:0.75;margin-top:2px;">';
  if (design.showNet) h += '<span style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%;">' + design.netName + '</span>';
  if (design.showSerial) h += '<span style="font-family:monospace;">#' + serialNum + '</span>';
  h += '</div>';

  // Profile info
  if (design.showProfile && profile) {
    h += '<div style="margin-top:4px;font-weight:bold;font-size:' + (design.fontSize) + 'px;line-height:1.2;">' + (profile.name || '') + '</div>';
    if (profile.speed) {
      h += '<div style="font-size:' + (design.fontSize - 2) + 'px;opacity:0.65;">⚡ ' + profile.speed + '</div>';
    }
  }

  // Scratch area (absolute positioned)
  h += '<div style="position:absolute;left:' + design.scratchX + '%;top:' + design.scratchY + '%;transform:translate(-50%,-50%);width:' + design.scratchW + '%;height:' + design.scratchH + '%;background:' + scratchBg + ';border:1px dashed rgba(251,191,36,0.6);border-radius:4px;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:2px;box-sizing:border-box;">';

  if (design.scratchCover) {
    h += '<div style="font-size:8px;letter-spacing:2px;color:#777;">✦ ✦ ✦</div>';
    h += '<div style="font-size:7px;color:#999;margin-top:2px;">SCRATCH HERE</div>';
  } else {
    h += '<div style="font-family:monospace;font-weight:bold;font-size:' + design.scratchFontSize + 'px;color:' + design.scratchTextColor + ';letter-spacing:0.5px;line-height:1.1;">' + card.username + '</div>';
    if (design.showPass && card.password) {
      h += '<div style="font-family:monospace;font-size:' + (design.scratchFontSize - 3) + 'px;color:' + design.scratchTextColor + ';opacity:0.85;margin-top:1px;">PASS: ' + card.password + '</div>';
    }
  }
  h += '</div>';

  // QR (optional, uses API if enabled)
  if (design.showQr) {
    h += '<div style="position:absolute;bottom:' + design.padding + 'px;left:' + design.padding + 'px;width:32px;height:32px;background:#fff;padding:2px;border-radius:3px;">';
    h += '<img src="https://api.qrserver.com/v1/create-qr-code/?size=32x32&data=' + encodeURIComponent(card.username) + '" style="width:100%;height:100%;" />';
    h += '</div>';
  }

  // Footer
  h += '<div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;font-size:' + (design.fontSize - 2) + 'px;opacity:0.85;padding-top:2px;">';
  if (design.showPrice && profile && profile.price) {
    h += '<span style="font-weight:bold;color:#22d3ee;font-size:' + (design.fontSize - 1) + 'px;">' + profile.price + ' ريال</span>';
  }
  if (design.showFooter) {
    h += '<span style="font-size:' + (design.fontSize - 3) + 'px;opacity:0.7;">' + design.loginUrl + '</span>';
  }
  h += '</div>';

  if (design.showFooter) {
    h += '<div style="font-size:' + (design.fontSize - 3) + 'px;opacity:0.55;margin-top:1px;text-align:center;">' + design.footer + '</div>';
  }

  h += '</div>';
  return h;
}

function renderA4Page(cards, profile) {
  var perPage = design.cols * design.rows;
  var totalPages = Math.ceil(cards.length / perPage);
  var h = '';

  for (var p = 0; p < totalPages; p++) {
    h += '<div class="a4-page" style="width:210mm;min-height:297mm;background:white;padding:4mm;box-sizing:border-box;margin-bottom:16px;box-shadow:0 4px 20px rgba(0,0,0,0.4);">';
    h += '<div style="display:grid;grid-template-columns:repeat(' + design.cols + ',max-content);gap:' + design.gap + 'px;justify-content:center;">';
    var start = p * perPage;
    var end = Math.min(start + perPage, cards.length);
    for (var i = start; i < end; i++) {
      h += renderCard(cards[i], i + 1, profile);
    }
    h += '</div></div>';
  }
  return h;
}

export function initDesigner() {
  // Templates
  document.querySelectorAll('.tpl-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var tplId = btn.dataset.tpl;
      design.template = tplId;
      var tpl = TEMPLATES[tplId];
      if (tpl) {
        design.bgColor = tpl.bg;
        design.fontColor = tpl.font;
        design.borderColor = tpl.border;
      }
      document.querySelectorAll('.tpl-btn').forEach(function(b) {
        b.classList.remove('border-blue-400/60', 'bg-blue-500/10');
      });
      btn.classList.add('border-blue-400/60', 'bg-blue-500/10');

      document.getElementById('d-bg').value = design.bgColor;
      document.getElementById('d-fc').value = design.fontColor;
      document.getElementById('d-bc').value = design.borderColor;
      updatePreview();
    });
  });

  // Bind all inputs
  bindText('d-net', 'netName');
  bindText('d-url', 'loginUrl');
  bindText('d-footer', 'footer');
  bindRange('d-w', 'width', 'v-w', 'px');
  bindRange('d-h', 'height', 'v-h', 'px');
  bindRange('d-p', 'padding', 'v-p', 'px');
  bindRange('d-g', 'gap', 'v-g', 'px');
  bindColor('d-bg', 'bgColor');
  bindColor('d-fc', 'fontColor');
  bindColor('d-bc', 'borderColor');
  bindNumber('d-fs', 'fontSize');
  bindNumber('d-bw', 'borderWidth');
  bindNumber('d-br', 'borderRadius');
  bindSelect('d-bs', 'borderStyle');
  bindRange('d-sx', 'scratchX', 'v-sx', '%');
  bindRange('d-sy', 'scratchY', 'v-sy', '%');
  bindRange('d-sw', 'scratchW', 'v-sw', '%');
  bindRange('d-sh', 'scratchH', 'v-sh', '%');
  bindSelect('d-sbg', 'scratchBgMode');
  bindColor('d-stc', 'scratchTextColor');
  bindNumber('d-cols', 'cols');
  bindNumber('d-rows', 'rows');
  bindNumber('d-serial', 'serialStart');

  bindCheck('v-net', 'showNet');
  bindCheck('v-prof', 'showProfile');
  bindCheck('v-price', 'showPrice');
  bindCheck('v-serial', 'showSerial');
  bindCheck('v-pass', 'showPass');
  bindCheck('v-qr', 'showQr');
  bindCheck('v-footer', 'showFooter');
  bindCheck('d-cover', 'scratchCover');

  // Snap buttons
  document.querySelectorAll('.snap-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      if (btn.dataset.snap === 'center') { design.scratchX = 50; design.scratchY = 50; }
      if (btn.dataset.snap === 'bottom') { design.scratchX = 50; design.scratchY = 72; }
      document.getElementById('d-sx').value = design.scratchX;
      document.getElementById('d-sy').value = design.scratchY;
      document.getElementById('v-sx').textContent = design.scratchX + '%';
      document.getElementById('v-sy').textContent = design.scratchY + '%';
      updatePreview();
    });
  });

  // Preview & Print buttons
  var btnPrev = document.getElementById('btn-a4-preview');
  var btnPrev2 = document.getElementById('btn-a4-preview-2');
  var btnPrint = document.getElementById('btn-print');
  if (btnPrev) btnPrev.addEventListener('click', openA4Modal);
  if (btnPrev2) btnPrev2.addEventListener('click', openA4Modal);
  if (btnPrint) btnPrint.addEventListener('click', function() { window.print(); });
}

// ==================== Helpers ====================

function bindText(id, key) {
  var el = document.getElementById(id);
  if (el) el.addEventListener('input', function(e) { design[key] = e.target.value; updatePreview(); });
}
function bindRange(id, key, labelId, suffix) {
  var el = document.getElementById(id);
  if (el) el.addEventListener('input', function(e) {
    design[key] = Number(e.target.value);
    var lbl = document.getElementById(labelId);
    if (lbl) lbl.textContent = e.target.value + suffix;
    updatePreview();
  });
}
function bindColor(id, key) {
  var el = document.getElementById(id);
  if (el) el.addEventListener('input', function(e) { design[key] = e.target.value; updatePreview(); });
}
function bindNumber(id, key) {
  var el = document.getElementById(id);
  if (el) el.addEventListener('input', function(e) { design[key] = Number(e.target.value); updatePreview(); });
}
function bindSelect(id, key) {
  var el = document.getElementById(id);
  if (el) el.addEventListener('change', function(e) { design[key] = e.target.value; updatePreview(); });
}
function bindCheck(id, key) {
  var el = document.getElementById(id);
  if (el) el.addEventListener('change', function(e) { design[key] = e.target.checked; updatePreview(); });
}

function updatePreview() {
  var grid = document.getElementById('print-preview-grid');
  if (!grid) return;
  var batch = state.get('activeBatch') || { cards: [], profile: {} };
  var cards = batch.cards || [];
  var h = '';
  for (var i = 0; i < Math.min(cards.length, 6); i++) {
    h += renderCard(cards[i], i + 1, batch.profile);
  }
  if (cards.length === 0) h = '<p class="text-slate-500 text-sm py-8">لا توجد كروت.</p>';
  grid.innerHTML = h;
}

function openA4Modal() {
  var batch = state.get('activeBatch') || { cards: [], profile: {} };
  var cards = batch.cards || [];
  if (cards.length === 0) {
    toastInfo('لا توجد كروت للمعاينة');
    return;
  }

  var existing = document.getElementById('a4-modal');
  if (existing) existing.remove();

  var modal = document.createElement('div');
  modal.id = 'a4-modal';
  modal.className = 'fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col';

  var header = '<div class="no-print bg-black/60 p-3 flex justify-between items-center border-b border-white/15">';
  header += '<div class="flex items-center gap-2"><span class="text-white font-bold text-sm">👁 معاينة A4 — ' + cards.length + ' كرت</span>';
  header += '<span class="text-slate-400 text-xs">(' + design.cols + '×' + design.rows + ' = ' + (design.cols * design.rows) + ' كرت/صفحة)</span></div>';
  header += '<div class="flex gap-2">';
  header += '<button id="a4-print" class="px-3 py-2 rounded-lg bg-blue-500 hover:bg-blue-600 text-white text-xs font-semibold">🖨 طباعة / PDF</button>';
  header += '<button id="a4-close" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold">✕ إغلاق</button>';
  header += '</div></div>';

  var body = '<div class="flex-1 overflow-auto p-4 flex flex-col items-center" style="background:#1a1a1a;">' + renderA4Page(cards, batch.profile) + '</div>';

  modal.innerHTML = header + body;
  document.body.appendChild(modal);

  document.getElementById('a4-close').addEventListener('click', function() { modal.remove(); });
  document.getElementById('a4-print').addEventListener('click', function() { window.print(); });
}
DESIGNEND

echo "🧹 تنظيف..."
find src -type f -name "*.js" -exec sed -i '/^DESIGNEND$/d; /^CSSEND$/d; /^SCRIPT_END$/d' {} \;

echo "🔄 إعادة التشغيل..."
rm -rf node_modules/.vite
npm run dev
