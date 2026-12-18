#!/bin/bash
echo "════════════════════════════════════════════════"
echo "   🚀 إصلاح الباقات (Profiles) والتصميم (Designer)"
echo "════════════════════════════════════════════════"

# 1. بناء تبويب الباقات المتكامل (profiles-tab.js)
cat > src/features/profiles/profiles-tab.js << 'EOF'
import state from '../../core/state.js';
import { setSecret } from '../../core/storage.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

export function renderProfiles() {
  let profiles = state.get('profiles') || [];
  
  var h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 fade-in">';
  
  // Form Panel
  h += '<div class="lg:col-span-5 glass-card-strong rounded-2xl p-5">';
  h += '<h3 class="font-bold text-base mb-4 flex items-center gap-2"><i data-lucide="plus-circle" class="w-4 h-4 text-emerald-400"></i> إضافة باقة جديدة</h3>';
  h += '<form id="prof-form" class="space-y-3">';
  
  h += '<div class="grid grid-cols-2 gap-3">';
  h += '<div><label class="block text-xs mb-1 text-slate-400">اسم الباقة</label><input id="p-name" type="text" required placeholder="باقة 500 ريال" class="w-full px-3 py-2 rounded-xl glass-input text-sm" /></div>';
  h += '<div><label class="block text-xs mb-1 text-slate-400">النظام</label><select id="p-system" class="w-full px-2 py-2 rounded-xl glass-input text-sm"><option value="UserMan">UserMan</option><option value="Hotspot">Hotspot</option><option value="Hotspot + UserMan">الاثنان</option></select></div>';
  h += '</div>';

  h += '<div><label class="block text-xs mb-1 text-slate-400">1. سعر الباقة (ريال)</label><input id="p-price" type="number" value="500" required class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" /></div>';

  h += '<div><label class="block text-xs mb-1 text-slate-400">2. حجم الباقة (ميجابايت / جيجابايت)</label>';
  h += '<div class="grid grid-cols-3 gap-2">';
  h += '<input id="p-limit-val" type="number" value="2000" required class="col-span-2 px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" />';
  h += '<select id="p-limit-unit" class="px-2 py-2 rounded-xl glass-input text-sm"><option value="MB">ميجا (MB)</option><option value="GB">جيجا (GB)</option><option value="UNLIMITED">مفتوح</option></select>';
  h += '</div></div>';

  h += '<div class="grid grid-cols-2 gap-3">';
  h += '<div><label class="block text-xs mb-1 text-slate-400">3. صلاحية الأيام</label><input id="p-days" type="number" value="20" required class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" /></div>';
  h += '<div><label class="block text-xs mb-1 text-slate-400">4. صلاحية الساعات</label><input id="p-hours" type="number" value="20" required class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';

  h += '<div class="grid grid-cols-3 gap-2">';
  h += '<div class="col-span-2"><label class="block text-xs mb-1 text-slate-400">5. تحديد السرعة (Rx/Tx)</label><select id="p-speed" class="w-full px-2 py-2 rounded-xl glass-input text-sm" dir="ltr"><option value="1M/512k">1M/512k</option><option value="2M/1M">2M/1M</option><option value="4M/2M" selected>4M/2M</option><option value="10M/5M">10M/5M</option><option value="Unlimited">Unlimited</option></select></div>';
  h += '<div><label class="block text-xs mb-1 text-slate-400">الأجهزة</label><input id="p-shared" type="number" value="1" class="w-full px-2 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';

  h += '<button type="submit" class="w-full py-2.5 rounded-xl text-sm font-semibold gemini-btn mt-2">حفظ الباقة</button>';
  h += '</form></div>';

  // List Panel
  h += '<div class="lg:col-span-7 glass-card rounded-2xl p-5">';
  h += '<div class="flex justify-between items-center mb-4"><h3 class="font-bold text-base">الباقات المتوفرة (<span id="prof-count">' + profiles.length + '</span>)</h3></div>';
  h += '<div id="prof-grid" class="grid grid-cols-1 sm:grid-cols-2 gap-4">';
  if (profiles.length === 0) {
    h += '<div class="col-span-2 text-center py-8 text-slate-400">لا توجد باقات. أضف واحدة.</div>';
  } else {
    profiles.forEach(p => {
      var limitText = p.limit === 'UNLIMITED' ? 'مفتوح' : (p.limitVal + ' ' + p.limitUnit);
      h += '<div class="p-4 rounded-xl glass-input relative group border border-white/5 hover:border-blue-400/30 transition">';
      h += '<div class="flex justify-between items-start mb-2"><div class="font-bold text-sm text-cyan-300">' + p.name + '</div><span class="px-2 py-0.5 rounded bg-blue-500/20 text-[10px]">' + p.system + '</span></div>';
      h += '<div class="text-[11px] text-slate-400 space-y-1 mt-2">';
      h += '<div>💰 السعر: ' + p.price + ' ريال</div>';
      h += '<div>⚡ السرعة: ' + p.speed + '</div>';
      h += '<div>📦 الحجم: ' + limitText + '</div>';
      h += '<div>⏳ الصلاحية: ' + p.days + ' يوم / ' + p.hours + ' ساعة</div>';
      h += '<div>📱 الأجهزة: ' + p.shared + '</div>';
      h += '</div>';
      h += '<button onclick="window.delProf(\'' + p.id + '\')" class="absolute top-2 left-2 text-rose-400 opacity-0 group-hover:opacity-100 transition text-xs hover:bg-rose-500/20 px-2 py-1 rounded">حذف</button>';
      h += '</div>';
    });
  }
  h += '</div></div></div>';
  return h;
}

export async function initProfiles() {
  document.getElementById('prof-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    var limitUnit = document.getElementById('p-limit-unit').value;
    var newProf = {
      id: 'p_' + Date.now(),
      name: document.getElementById('p-name').value,
      system: document.getElementById('p-system').value,
      price: Number(document.getElementById('p-price').value),
      limitVal: Number(document.getElementById('p-limit-val').value),
      limitUnit: limitUnit,
      limit: limitUnit === 'UNLIMITED' ? 'UNLIMITED' : (document.getElementById('p-limit-val').value + ' ' + limitUnit),
      days: Number(document.getElementById('p-days').value),
      hours: Number(document.getElementById('p-hours').value),
      speed: document.getElementById('p-speed').value,
      shared: Number(document.getElementById('p-shared').value)
    };

    var profiles = state.get('profiles') || [];
    profiles.push(newProf);
    state.set('profiles', profiles);
    await setSecret('custom_profiles', profiles);
    
    toastSuccess('تمت إضافة الباقة');
    document.getElementById('tab-container').innerHTML = renderProfiles();
    initProfiles();
  });

  window.delProf = async (id) => {
    if (!confirm('حذف الباقة؟')) return;
    var profiles = state.get('profiles') || [];
    profiles = profiles.filter(p => p.id !== id);
    state.set('profiles', profiles);
    await setSecret('custom_profiles', profiles);
    toastSuccess('تم الحذف');
    document.getElementById('tab-container').innerHTML = renderProfiles();
    initProfiles();
  };
}
EOF

# 2. إضافة صورة الخلفية والتصميم الجاهز للاستوديو (designer-tab.js)
# سنقوم بتحديث الملف الحالي بإضافة العناصر الناقصة
cat > src/features/designer/designer-tab.js << 'EOF'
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
  showPass: true, showQr: false, showFooter: true,
  bgImage: '', bgOnly: false
};

export function renderDesigner() {
  var batch = state.get('activeBatch');
  if (!batch || !batch.cards) {
    batch = { cards: [{ username: 'GX-482910', password: '7391' }], profile: { name: 'فئة 500 ريال', price: 500, speed: '6M/3M', system: 'Hotspot' } };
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
  h += '<div><label class="block text-[10px] mb-1.5 text-slate-400 font-semibold">القالب</label><div class="grid grid-cols-2 gap-2" id="tpl-container">';
  var tpls = [{ id: 'galaxy', label: '✦ جالاكسي' }, { id: 'classic', label: '□ كلاسيكي' }, { id: 'gold', label: '◆ ذهبي VIP' }, { id: 'thermal', label: '▤ حراري' }];
  tpls.forEach(t => {
    var active = t.id === design.template ? 'border-blue-400/60 bg-blue-500/10' : '';
    h += '<button data-tpl="' + t.id + '" class="tpl-btn p-2 rounded-lg glass-input text-xs font-semibold text-right hover:bg-white/5 ' + active + '">' + t.label + '</button>';
  });
  h += '</div></div>';

  // Basic info
  h += '<div class="grid grid-cols-1 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">اسم الشبكة</label><input id="d-net" type="text" value="' + design.netName + '" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs" /></div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">رابط الدخول</label><input id="d-url" type="text" value="' + design.loginUrl + '" dir="ltr" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs text-left" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">التذييل</label><input id="d-footer" type="text" value="' + design.footer + '" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs" /></div>';
  h += '</div></div>';

  // Image Upload & Ready Mode
  h += '<div class="p-3 rounded-xl glass-input space-y-2 border border-pink-400/30">';
  h += '<div class="text-[11px] font-bold text-pink-300 mb-1">🖼️ صورة الخلفية والتصميم الجاهز</div>';
  h += '<div class="flex gap-2">';
  h += '<label class="flex-1 px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] text-center cursor-pointer border border-white/10">رفع صورة<input id="d-img-input" type="file" accept="image/*" class="hidden" /></label>';
  h += '<button id="d-img-clear" class="px-2 py-1.5 rounded-lg bg-rose-500/10 text-rose-400 text-[10px] hover:bg-rose-500/20">✕</button>';
  h += '</div>';
  h += '<label class="flex items-center justify-between pt-1 cursor-pointer"><span class="text-[10px] text-blue-300">وضع التصميم الجاهز (صورة + الخدش فقط)</span><input id="d-bg-only" type="checkbox" ' + (design.bgOnly ? 'checked' : '') + ' class="w-3.5 h-3.5 accent-blue-500 rounded" /></label>';
  h += '</div>';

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
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">سُمك الحد</label><input id="d-bw" type="number" min="0" max="6" value="' + design.borderWidth + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px] text-left" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">استدارة</label><input id="d-br" type="number" min="0" max="28" value="' + design.borderRadius + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px] text-left" /></div>';
  h += '</div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">نمط الحدود</label><select id="d-bs" class="w-full px-2 py-1 rounded glass-input text-[11px]"><option value="solid">متصل</option><option value="dashed">متقطع</option><option value="dotted">منقط</option><option value="double">مزدوج</option></select></div>';
  h += '</div>';

  // Scratch
  h += '<div class="p-3 rounded-xl glass-input space-y-2 border border-amber-400/30">';
  h += '<div class="flex items-center justify-between mb-1"><span class="text-[11px] font-bold text-amber-300">✂️ مكان الخدش</span></div>';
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

  // Grid & Visibility
  h += '<div class="p-3 rounded-xl glass-input space-y-2 border border-blue-400/20">';
  h += '<div class="text-[11px] font-bold text-blue-300 mb-1">📄 تخطيط A4 والمحتوى</div>';
  h += '<div class="grid grid-cols-3 gap-2">';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">أعمدة</label><input id="d-cols" type="number" min="1" max="6" value="' + design.cols + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">صفوف</label><input id="d-rows" type="number" min="1" max="25" value="' + design.rows + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-1">بداية #</label><input id="d-serial" type="number" min="1" value="' + design.serialStart + '" dir="ltr" class="w-full px-1.5 py-1 rounded glass-input text-[11px]" /></div>';
  h += '</div>';
  h += '<div class="grid grid-cols-2 gap-1.5 text-[10px] mt-2">';
  h += buildCheck('v-net', 'showNet', 'اسم الشبكة', true);
  h += buildCheck('v-prof', 'showProfile', 'الباقة', true);
  h += buildCheck('v-price', 'showPrice', 'السعر', true);
  h += buildCheck('v-pass', 'showPass', 'كلمة المرور', true);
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
  var h = '<div class="lg:col-span-8 glass-card rounded-2xl p-5"><div class="no-print flex items-center justify-between mb-4 pb-3 border-b border-white/10"><h3 class="font-bold text-sm">معاينة الكروت</h3></div>';
  h += '<div id="print-preview-grid" class="flex flex-wrap gap-3 justify-center bg-slate-900/50 p-4 rounded-xl min-h-[400px] border border-white/5">';
  var cards = batch.cards || [];
  for (var i = 0; i < Math.min(cards.length, 6); i++) {
    h += renderCard(cards[i], i + 1, batch.profile);
  }
  h += '</div></div>';
  return h;
}

function renderCard(card, idx, profile) {
  var scratchBg = design.scratchBgMode === 'white' ? '#ffffff' : (design.scratchBgMode === 'silver' ? '#c0c0c0' : 'rgba(0,0,0,0.5)');
  
  var h = '<div class="voucher-card" style="position:relative;width:' + design.width + 'px;height:' + design.height + 'px;background:' + design.bgColor + ';color:' + design.fontColor + ';border:' + design.borderWidth + 'px ' + design.borderStyle + ' ' + design.borderColor + ';border-radius:' + design.borderRadius + 'px;padding:' + design.padding + 'px;font-size:' + design.fontSize + 'px;overflow:hidden;display:flex;flex-direction:column;font-family:system-ui,sans-serif;';
  
  // Background Image Support
  if (design.bgImage) {
    h += 'background-image:url(' + design.bgImage + ');background-size:100% 100%;background-position:center;';
  }
  h += '">';

  // If "Design Ready Mode" (Image only + scratch)
  if (!design.bgOnly) {
    h += '<div style="position:absolute;top:0;left:0;right:0;height:3px;background:' + (TEMPLATES[design.template].accent) + ';"></div>';
    h += '<div style="display:flex;justify-content:space-between;font-size:' + (design.fontSize - 2) + 'px;opacity:0.75;margin-top:2px;">';
    if (design.showNet) h += '<span>' + design.netName + '</span>';
    if (design.showSerial) h += '<span>#' + (design.serialStart + idx - 1) + '</span>';
    h += '</div>';
    if (design.showProfile && profile) h += '<div style="margin-top:4px;font-weight:bold;font-size:' + design.fontSize + 'px;">' + profile.name + '</div>';
  }

  // Scratch Box
  h += '<div style="position:absolute;left:' + design.scratchX + '%;top:' + design.scratchY + '%;transform:translate(-50%,-50%);width:' + design.scratchW + '%;height:' + design.scratchH + '%;background:' + scratchBg + ';border:1px dashed rgba(251,191,36,0.6);border-radius:4px;display:flex;flex-direction:column;justify-content:center;align-items:center;">';
  if (design.scratchCover) {
    h += '<div style="font-size:8px;letter-spacing:2px;color:#777;">✦ ✦ ✦</div>';
  } else {
    h += '<div style="font-family:monospace;font-weight:bold;font-size:' + design.scratchFontSize + 'px;color:' + design.scratchTextColor + ';line-height:1.1;">' + card.username + '</div>';
    if (design.showPass && card.password) h += '<div style="font-family:monospace;font-size:' + (design.scratchFontSize - 3) + 'px;color:' + design.scratchTextColor + ';opacity:0.85;">PASS: ' + card.password + '</div>';
  }
  h += '</div>';

  // Price & Footer
  if (!design.bgOnly) {
    h += '<div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;font-size:' + (design.fontSize - 2) + 'px;opacity:0.85;padding-top:2px;">';
    if (design.showPrice && profile) h += '<span style="font-weight:bold;color:#22d3ee;">' + profile.price + ' ريال</span>';
    if (design.showFooter) h += '<span>' + design.loginUrl + '</span>';
    h += '</div>';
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
    for (var i = p * perPage; i < Math.min((p + 1) * perPage, cards.length); i++) {
      h += renderCard(cards[i], i + 1, profile);
    }
    h += '</div></div>';
  }
  return h;
}

export function initDesigner() {
  document.querySelectorAll('.tpl-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      design.template = btn.dataset.tpl;
      var tpl = TEMPLATES[design.template];
      design.bgColor = tpl.bg; design.fontColor = tpl.font; design.borderColor = tpl.border;
      document.getElementById('d-bg').value = design.bgColor;
      document.getElementById('d-fc').value = design.fontColor;
      document.getElementById('d-bc').value = design.borderColor;
      updatePreview();
    });
  });

  // Image Upload Logic
  document.getElementById('d-img-input').addEventListener('change', (e) => {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = (ev) => {
      design.bgImage = ev.target.result;
      updatePreview();
      toastSuccess('تم رفع الصورة كخلفية');
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('d-img-clear').addEventListener('click', () => {
    design.bgImage = '';
    updatePreview();
    toastInfo('تم مسح الصورة');
  });

  document.getElementById('d-bg-only').addEventListener('change', (e) => {
    design.bgOnly = e.target.checked;
    updatePreview();
  });

  // Bindings
  bindText('d-net', 'netName'); bindText('d-url', 'loginUrl'); bindText('d-footer', 'footer');
  bindRange('d-w', 'width', 'v-w', 'px'); bindRange('d-h', 'height', 'v-h', 'px');
  bindRange('d-p', 'padding', 'v-p', 'px'); bindRange('d-g', 'gap', 'v-g', 'px');
  bindColor('d-bg', 'bgColor'); bindColor('d-fc', 'fontColor'); bindColor('d-bc', 'borderColor');
  bindNumber('d-fs', 'fontSize'); bindNumber('d-bw', 'borderWidth'); bindNumber('d-br', 'borderRadius');
  bindSelect('d-bs', 'borderStyle');
  bindRange('d-sx', 'scratchX', 'v-sx', '%'); bindRange('d-sy', 'scratchY', 'v-sy', '%');
  bindRange('d-sw', 'scratchW', 'v-sw', '%'); bindRange('d-sh', 'scratchH', 'v-sh', '%');
  bindSelect('d-sbg', 'scratchBgMode'); bindColor('d-stc', 'scratchTextColor');
  bindNumber('d-cols', 'cols'); bindNumber('d-rows', 'rows'); bindNumber('d-serial', 'serialStart');
  bindCheck('v-net', 'showNet'); bindCheck('v-prof', 'showProfile'); bindCheck('v-price', 'showPrice');
  bindCheck('v-pass', 'showPass'); bindCheck('d-cover', 'scratchCover');

  document.getElementById('btn-a4-preview').addEventListener('click', openA4Modal);
  document.getElementById('btn-print').addEventListener('click', () => window.print());
}

function bindText(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('input', e => { design[key] = e.target.value; updatePreview(); }); }
function bindRange(id, key, labelId, suffix) { var el = document.getElementById(id); if (el) el.addEventListener('input', e => { design[key] = Number(e.target.value); var lbl = document.getElementById(labelId); if (lbl) lbl.textContent = e.target.value + suffix; updatePreview(); }); }
function bindColor(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('input', e => { design[key] = e.target.value; updatePreview(); }); }
function bindNumber(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('input', e => { design[key] = Number(e.target.value); updatePreview(); }); }
function bindSelect(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('change', e => { design[key] = e.target.value; updatePreview(); }); }
function bindCheck(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('change', e => { design[key] = e.target.checked; updatePreview(); }); }

function updatePreview() {
  var grid = document.getElementById('print-preview-grid');
  if (!grid) return;
  var batch = state.get('activeBatch') || { cards: [], profile: {} };
  var cards = batch.cards || [];
  var h = '';
  for (var i = 0; i < Math.min(cards.length, 6); i++) h += renderCard(cards[i], i + 1, batch.profile);
  grid.innerHTML = h || '<p class="text-slate-500 text-sm py-8">لا توجد كروت.</p>';
}

function openA4Modal() {
  var batch = state.get('activeBatch') || { cards: [], profile: {} };
  var cards = batch.cards || [];
  if (cards.length === 0) return toastInfo('لا توجد كروت للمعاينة');
  var existing = document.getElementById('a4-modal');
  if (existing) existing.remove();
  var modal = document.createElement('div');
  modal.id = 'a4-modal';
  modal.className = 'fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col';
  modal.innerHTML = '<div class="no-print bg-black/60 p-3 flex justify-between items-center border-b border-white/15"><span class="text-white font-bold text-sm">👁 معاينة A4</span><div class="flex gap-2"><button id="a4-print" class="px-3 py-2 rounded-lg bg-blue-500 text-white text-xs font-semibold">🖨 طباعة</button><button id="a4-close" class="px-3 py-2 rounded-lg bg-white/10 text-white text-xs">✕</button></div></div><div class="flex-1 overflow-auto p-4 flex flex-col items-center bg-[#1a1a1a]">' + renderA4Page(cards, batch.profile) + '</div>';
  document.body.appendChild(modal);
  document.getElementById('a4-close').onclick = () => modal.remove();
  document.getElementById('a4-print').onclick = () => window.print();
}
EOF

echo "🧹 تنظيف وتشغيل..."
find src -type f -name "*.js" -exec sed -i '/^EOF$/d; /^SCRIPT_END$/d' {} \;
rm -rf node_modules/.vite
npm run dev
