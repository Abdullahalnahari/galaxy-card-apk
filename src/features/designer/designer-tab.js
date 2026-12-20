import state from '../../core/state.js';
import { toastSuccess, toastInfo, toastError } from '../../ui/toast.js';
import {
  saveDesignToProfile,
  getDesignForProfile,
  getDefaultDesign,
  computeA4Layout,
  pxToMm,
  buildHotspotLoginUrl,
} from '../../core/design-store.js';
import QRCode from 'qrcode';
import { compressBgImageForCard } from '../../core/image-compress.js';

var TEMPLATES = {
  galaxy:  { bg: '#0f172a', font: '#ffffff', border: '#60a5fa', accent: '#4285f4' },
  classic: { bg: '#ffffff', font: '#111827', border: '#d1d5db', accent: '#4285f4' },
  gold:    { bg: '#1a1508', font: '#fbbf24', border: '#f59e0b', accent: '#4285f4' },
  thermal: { bg: '#ffffff', font: '#000000', border: '#000000', accent: '#000000' }
};

var design = getDefaultDesign();
var editingProfileId = null;
var rawBgImage = '';
var recompressTimer = null;


async function hydrateQrImages(rootEl) {
  if (!rootEl) return;
  const imgs = rootEl.querySelectorAll('img[data-qr-url]');
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i];
    const url = img.getAttribute('data-qr-url');
    if (!url || img.src) continue;
    try {
      img.src = await QRCode.toDataURL(url, { width: 140, margin: 1 });
    } catch {}
  }
}

function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function syncDesignLayout() {
  var layout = computeA4Layout(design);
  design.cols = layout.cols;
  design.rows = layout.rows;
  design.cardWidthMm = layout.cardWMm;
  design.cardHeightMm = layout.cardHMm;
  design.width = layout.widthPx;
  design.height = layout.heightPx;
  design.gapMm = layout.gapMm;
  design.pagePaddingMm = layout.pagePaddingMm;
  return layout;
}

function scheduleBgRecompress() {
  if (!rawBgImage && !design.bgImage) return;
  if (recompressTimer) clearTimeout(recompressTimer);
  recompressTimer = setTimeout(async function() {
    try {
      var src = rawBgImage || design.bgImage;
      var res = await compressBgImageForCard(src, design);
      design.bgImage = res.dataUrl;
      design.bgImageMeta = { width: res.width, height: res.height, sizeKB: res.sizeKB };
      updateBgMetaLabel();
      updatePreview();
    } catch (err) {
      console.warn('[ImageCompress]', err);
    }
  }, 220);
}

function updateBgMetaLabel() {
  var el = document.getElementById('d-img-meta');
  if (!el) return;
  if (!design.bgImage) {
    el.textContent = 'لا توجد صورة خلفية';
    return;
  }
  if (design.bgImageMeta) {
    el.textContent = 'مضغوطة تلقائياً: ' + design.bgImageMeta.width + '×' + design.bgImageMeta.height + 'px • ' + design.bgImageMeta.sizeKB + ' KB';
  } else {
    var kb = Math.round((design.bgImage.length * 3) / 4 / 1024);
    el.textContent = 'حجم الصورة: ~' + kb + ' KB';
  }
}

function getCurrentCards() {
  var batch = state.get('activeBatch');
  if (!batch || !batch.cards || batch.cards.length === 0) {
    return {
      cards: [
        { username: 'GX-482910', password: '7391' },
        { username: 'GX-482911', password: '2048' },
        { username: 'GX-482912', password: '5511' }
      ],
      profile: { name: 'معاينة', price: 500, speed: '6M/3M', system: 'Hotspot' }
    };
  }
  return batch;
}

export function renderDesigner() {
  var targetId = state.get('designerTargetProfile');
  if (targetId) {
    design = getDesignForProfile(targetId);
    editingProfileId = targetId;
    rawBgImage = design.bgImage || '';
    state.set('designerTargetProfile', null);
  }
  var layout = syncDesignLayout();

  var batch = getCurrentCards();
  var h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4 fade-in">';
  h += buildControls(layout);
  h += '<div class="lg:col-span-8 glass-card rounded-2xl p-4">';
  h += '<div class="no-print flex justify-between items-center mb-3 pb-3 border-b border-white/10">';
  h += '<div><h3 class="font-bold text-sm">معاينة مباشرة</h3>';
  h += '<p class="text-[10px] text-slate-400" id="preview-meta">' + batch.cards.length + ' كرت - ' + layout.cols + '×' + layout.rows + ' = ' + layout.perPage + ' كرت/صفحة A4 (' + layout.cardWMm + '×' + layout.cardHMm + 'mm)</p></div>';
  h += '<button id="btn-a4" class="px-3 py-1.5 rounded-lg bg-blue-500/20 text-blue-300 text-xs font-semibold border border-blue-400/30">🖥 معاينة A4</button>';
  h += '</div>';
  h += '<div id="preview-grid" class="flex flex-wrap gap-3 justify-center bg-slate-900/40 p-4 rounded-xl min-h-[400px] border border-white/5">';
  for (var i = 0; i < Math.min(batch.cards.length, 9); i++) {
    h += renderCard(batch.cards[i], i + 1, batch.profile, false);
  }
  h += '</div></div></div>';
  return h;
}

function buildControls(layout) {
  var h = '<div id="designer-controls" class="no-print lg:col-span-4 glass-card-strong rounded-2xl p-4 space-y-3 overflow-y-auto" style="max-height:calc(100vh - 100px);">';

  if (editingProfileId) {
    var profiles = state.get('profiles') || [];
    var ep = profiles.find(function(p){ return p.id === editingProfileId; });
    if (ep) {
      h += '<div class="p-2 rounded-lg bg-purple-500/15 border border-purple-400/30 text-[10px] text-purple-300 text-center">🎨 تعديل تصميم: <strong>' + esc(ep.name) + '</strong></div>';
    }
  }

  h += '<h3 class="font-bold text-sm sticky top-0 bg-[var(--bg-surface-strong)] py-2 -mt-2 -mx-2 px-2 z-10 flex items-center gap-2">🎨 استوديو التصميم</h3>';

  // Templates
  h += '<div><label class="block text-[10px] text-slate-400 mb-1 font-semibold">القالب</label><div class="grid grid-cols-2 gap-1.5">';
  var tplList = [['galaxy','✦ جالاكسي'],['classic','□ كلاسيكي'],['gold','◆ ذهبي'],['thermal','▤ حراري']];
  tplList.forEach(function(t){
    var active = t[0] === design.template ? 'border-blue-400/60 bg-blue-500/10' : '';
    h += '<button data-tpl="' + t[0] + '" class="tpl-btn p-2 rounded-lg glass-input text-[11px] font-semibold text-right ' + active + '">' + t[1] + '</button>';
  });
  h += '</div></div>';

  // Basic info
  h += '<div class="grid grid-cols-1 gap-1.5">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-0.5">اسم الشبكة</label><input id="d-net" type="text" value="' + esc(design.netName) + '" class="w-full px-2 py-1 rounded-lg glass-input text-[11px]" /></div>';
  h += '<div class="grid grid-cols-2 gap-1.5"><div><label class="block text-[10px] text-slate-400 mb-0.5">رابط الدخول</label><input id="d-url" type="text" value="' + esc(design.loginUrl) + '" dir="ltr" class="w-full px-2 py-1 rounded-lg glass-input text-[11px] text-left" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-0.5">التذييل</label><input id="d-footer" type="text" value="' + esc(design.footer) + '" class="w-full px-2 py-1 rounded-lg glass-input text-[11px]" /></div></div></div>';

  // Image upload + auto compression info
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-pink-400/30">';
  h += '<div class="text-[10px] font-bold text-pink-300 mb-1">🖼 صورة الخلفية (ضغط تلقائي حسب الكرت)</div>';
  h += '<div class="flex gap-1.5">';
  h += '<label class="flex-1 px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] text-center cursor-pointer border border-white/10">📁 رفع صورة<input id="d-img" type="file" accept="image/*" class="hidden" /></label>';
  h += '<button id="d-img-clear" class="px-2 py-1.5 rounded-lg bg-rose-500/10 text-rose-400 text-[10px]">✕</button>';
  h += '</div>';
  h += '<div id="d-img-meta" class="text-[9px] text-pink-200/70"></div>';
  h += '<div><label class="block text-[9px] text-slate-400 mb-0.5">ملاءمة الصورة مع الكرت</label><select id="d-bg-fit" class="w-full px-1.5 py-1 rounded glass-input text-[10px]">';
  h += '<option value="fill"' + ((design.bgFitMode || 'fill') === 'fill' ? ' selected' : '') + '>ملء كامل بدون قص (مستحسن)</option>';
  h += '<option value="contain"' + (design.bgFitMode === 'contain' ? ' selected' : '') + '>احتواء مع الحفاظ على النسبة</option>';
  h += '<option value="cover"' + (design.bgFitMode === 'cover' ? ' selected' : '') + '>تغطية مع قص الزوائد</option>';
  h += '</select></div>';
  h += '<label class="flex items-center justify-between pt-1 cursor-pointer"><span class="text-[10px] text-blue-300">التصميم الجاهز (صورة+خدش فقط)</span><input id="d-bg-only" type="checkbox" ' + (design.bgOnly ? 'checked' : '') + ' class="w-3.5 h-3.5 accent-blue-500" /></label>';
  h += '</div>';

  // A4 Fit Page & Grid
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-blue-400/30">';
  h += '<div class="flex justify-between items-center mb-1"><span class="text-[10px] font-bold text-blue-300">📄 تخطيط A4 (افتراضي 51 كرت)</span><span id="a4-badge" class="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-200 font-mono">' + layout.perPage + ' كرت/صفحة</span></div>';
  h += '<label class="flex items-center justify-between cursor-pointer pb-1"><span class="text-[10px] text-emerald-300">تعبئة الورقة تلقائياً (Fit Page)</span><input id="d-fit-page" type="checkbox" ' + (design.fitPage !== false ? 'checked' : '') + ' class="w-3.5 h-3.5 accent-emerald-500" /></label>';
  h += '<div class="grid grid-cols-3 gap-1.5">';
  h += '<div><label class="block text-[9px] text-slate-400">أعمدة</label><input id="d-cols" type="number" min="1" max="12" value="' + layout.cols + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">صفوف</label><input id="d-rows" type="number" min="1" max="40" value="' + layout.rows + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">بداية #</label><input id="d-serial" type="number" min="1" value="' + design.serialStart + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '</div>';
  h += '<div class="grid grid-cols-2 gap-1.5 pt-1">';
  h += '<div><label class="block text-[9px] text-slate-400">هامش A4 (mm)</label><input id="d-padmm" type="number" min="0" max="15" step="0.5" value="' + layout.pagePaddingMm + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">فراغ الكروت (mm)</label><input id="d-gapmm" type="number" min="0" max="10" step="0.5" value="' + layout.gapMm + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '</div>';
  h += '</div>';

  // Dimensions
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-cyan-400/20">';
  h += '<div class="text-[10px] font-bold text-cyan-300 mb-1">📐 أبعاد الكرت (لزيادة العدد أوقف Fit Page وصغّر المقاس)</div>';
  h += '<div class="grid grid-cols-2 gap-1.5">';
  h += rangeHtml('d-w','v-w','عرض (px)',80,380,design.width,'px');
  h += rangeHtml('d-h','v-h','ارتفاع (px)',32,260,design.height,'px');
  h += rangeHtml('d-p','v-p','هامش داخلي',2,20,design.padding,'px');
  h += rangeHtml('d-fs-range','v-fs-range','حجم الخط',6,18,design.fontSize,'px');
  h += '</div>';
  h += '<button id="d-reset-size" class="w-full mt-1 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 text-[10px]">↺ إعادة ضبط Fit Page (51 كرت/صفحة)</button>';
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
  h += '<div><label class="block text-[9px] text-slate-400">خط</label><input id="d-fs" type="number" min="6" max="18" value="' + design.fontSize + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">سمك</label><input id="d-bw" type="number" min="0" max="6" value="' + design.borderWidth + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">استدارة</label><input id="d-br" type="number" min="0" max="28" value="' + design.borderRadius + '" dir="ltr" class="w-full px-1 py-1 rounded glass-input text-[10px]" /></div>';
  h += '</div></div>';

  // Scratch
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-amber-400/30">';
  h += '<div class="flex justify-between items-center mb-1"><span class="text-[10px] font-bold text-amber-300">✂ مكان الخدش</span>';
  h += '<div class="flex gap-1"><button data-snap="center" class="snap-btn px-1.5 py-0.5 rounded bg-white/10 text-[9px]">وسط</button><button data-snap="bottom" class="snap-btn px-1.5 py-0.5 rounded bg-white/10 text-[9px]">أسفل</button></div></div>';
  h += '<p class="text-[9px] text-amber-300/70 mb-1">💡 اسحب المربع في المعاينة</p>';
  h += '<div class="grid grid-cols-2 gap-1.5">';
  h += rangeHtml('d-sx','v-sx','scratchX',0,90,design.scratchX,'%');
  h += rangeHtml('d-sy','v-sy','scratchY',0,90,design.scratchY,'%');
  h += rangeHtml('d-sw','v-sw','scratchW',18,95,design.scratchW,'%');
  h += rangeHtml('d-sh','v-sh','scratchH',12,70,design.scratchH,'%');
  h += '</div>';
  h += '<div class="grid grid-cols-3 gap-1.5 mt-1">';
  h += '<div><label class="block text-[9px] text-slate-400">نمط الخدش</label><select id="d-sbg" class="w-full px-1.5 py-1 rounded glass-input text-[10px]"><option value="transparent"' + (design.scratchBgMode === 'transparent' ? ' selected' : '') + '>شفاف</option><option value="white"' + (design.scratchBgMode === 'white' ? ' selected' : '') + '>أبيض</option><option value="silver"' + (design.scratchBgMode === 'silver' ? ' selected' : '') + '>فضي</option><option value="custom"' + (design.scratchBgMode === 'custom' ? ' selected' : '') + '>لون يدوي</option></select></div>';
  h += '<div><label class="block text-[9px] text-slate-400">لون الخدش</label><input id="d-sbg-color" type="color" value="' + (design.scratchBgColor || '#0f172a') + '" class="w-full h-7 rounded cursor-pointer border border-white/15" /></div>';
  h += '<div><label class="block text-[9px] text-slate-400">لون الكود</label><input id="d-stc" type="color" value="' + design.scratchTextColor + '" class="w-full h-7 rounded cursor-pointer border border-white/15" /></div>';
  h += '</div>';
  h += '<div class="mt-1">' + rangeHtml('d-sbr','v-sbr','استدارة حواف الخدش',0,24,(design.scratchRadius ?? 6),'px') + '</div>';
  h += '<div class="flex flex-wrap gap-2 pt-1 text-[10px]">';
  h += '<label class="flex items-center gap-1 cursor-pointer"><input id="d-show-user" type="checkbox" ' + (design.scratchShowUser ? 'checked' : '') + ' class="w-3 h-3 accent-cyan-500" /> اسم المستخدم</label>';
  h += '<label class="flex items-center gap-1 cursor-pointer"><input id="d-show-pass" type="checkbox" ' + (design.scratchShowPass ? 'checked' : '') + ' class="w-3 h-3 accent-cyan-500" /> كلمة المرور</label>';
  h += '<label class="flex items-center gap-1 cursor-pointer"><input id="d-cover" type="checkbox" ' + (design.scratchCover ? 'checked' : '') + ' class="w-3 h-3 accent-slate-400" /> غطاء</label>';
  h += '</div></div>';

  // Visibility
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-emerald-400/20">';
  h += '<div class="text-[10px] font-bold text-emerald-300 mb-1">👁 إظهار في الكرت</div>';
  h += '<div class="grid grid-cols-2 gap-1 text-[10px]">';
  h += checkHtml('v-net','showNet','اسم الشبكة',design.showNet);
  h += checkHtml('v-prof','showProfile','الباقة',design.showProfile);
  h += checkHtml('v-price','showPrice','السعر',design.showPrice);
  h += checkHtml('v-serial','showSerial','التسلسل',design.showSerial);
  h += checkHtml('v-pass','showPass','كلمة المرور',design.showPass);
  h += checkHtml('v-footer','showFooter','التذييل',design.showFooter);
  h += '</div></div>';

  // QR Code section
  h += '<div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-cyan-400/30">';
  h += '<div class="text-[10px] font-bold text-cyan-300 mb-1">📱 QR Code للدخول السريع</div>';
  h += '<label class="flex items-center justify-between p-1 rounded bg-white/5 cursor-pointer text-[10px]"><span>تفعيل QR على الكرت</span><input id="d-show-qr" type="checkbox" ' + (design.showQr ? 'checked' : '') + ' class="w-3.5 h-3.5 accent-cyan-500" /></label>';
  h += '<div class="grid grid-cols-3 gap-1.5">';
  h += rangeHtml('d-qrx','v-qrx','أفقي',(0),95,(design.qrX ?? 14),'%');
  h += rangeHtml('d-qry','v-qry','عمودي',(5),95,(design.qrY ?? 50),'%');
  h += rangeHtml('d-qrs','v-qrs','الحجم',18,80,(design.qrSize ?? 38),'px');
  h += '</div>';
  h += '<p class="text-[9px] text-slate-400">يمسح العميل الرمز بالكاميرا للاتصال فوراً عبر ' + esc(design.loginUrl) + '</p>';
  h += '</div>';

  // Save to profile
  h += '<div class="p-3 rounded-xl bg-emerald-500/10 space-y-2 border-2 border-emerald-400/50">';
  h += '<div class="text-[11px] font-bold text-emerald-300 mb-1 flex items-center gap-1">💾 حفظ التصميم في باقة</div>';
  h += '<select id="d-save-profile" class="w-full px-2 py-2 rounded-lg glass-input text-[11px]">';
  h += '<option value="">— اختر الباقة —</option>';
  var profiles = state.get('profiles') || [];
  profiles.forEach(function(p) {
    var hasDes = p.design ? ' ✓' : '';
    var sel = (p.id === editingProfileId) ? ' selected' : '';
    h += '<option value="' + p.id + '"' + sel + '>' + esc(p.name) + hasDes + '</option>';
  });
  h += '</select>';
  h += '<button id="d-save-to-profile" class="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold transition">💾 حفظ التصميم لهذه الباقة</button>';
  h += '<p class="text-[9px] text-emerald-300/70 text-center">سيظهر التصميم تلقائياً في المولد عند اختيار الباقة</p>';
  h += '</div>';

  // Action buttons
  h += '<div class="grid grid-cols-2 gap-1.5 sticky bottom-0 bg-[var(--bg-surface-strong)] py-2 -mx-2 px-2">';
  h += '<button id="btn-a4-2" class="py-2.5 rounded-xl text-[11px] font-semibold glass-input border-blue-400/40">👁 معاينة A4</button>';
  h += '<button id="btn-print" class="py-2.5 rounded-xl text-[11px] font-semibold gemini-btn">🖨 طباعة</button>';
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

function renderCard(card, idx, profile, fillGrid) {
  var scratchBg = design.scratchBgMode === 'custom' ? (design.scratchBgColor || '#0f172a') : (design.scratchBgMode === 'white' ? '#ffffff' : (design.scratchBgMode === 'silver' ? '#c0c0c0' : 'rgba(0,0,0,0.4)'));
  var serialNum = (design.serialStart || 1) + idx - 1;
  var accent = TEMPLATES[design.template] ? TEMPLATES[design.template].accent : TEMPLATES.galaxy.accent;
  var sizeStyle = fillGrid ? 'width:100%;height:100%;' : ('width:' + design.width + 'px;height:' + design.height + 'px;');

  var h = '<div class="voucher-card" data-idx="' + idx + '" style="position:relative;' + sizeStyle + 'background:' + design.bgColor + ';color:' + design.fontColor + ';border:' + design.borderWidth + 'px ' + design.borderStyle + ' ' + design.borderColor + ';border-radius:' + design.borderRadius + 'px;overflow:hidden;font-family:system-ui,sans-serif;box-sizing:border-box;">';

  if (design.bgImage) {
    h += '<img src="' + design.bgImage + '" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:' + (design.bgFitMode || 'fill') + ';z-index:0;pointer-events:none;" />';
  }
  if (!design.bgOnly && !design.bgImage) {
    h += '<div style="position:absolute;top:0;left:0;right:0;height:3px;background:' + accent + ';z-index:1;"></div>';
  }
  h += '<div style="position:absolute;top:0;left:0;right:0;bottom:0;z-index:1;padding:' + design.padding + 'px;display:flex;flex-direction:column;box-sizing:border-box;">';

  if (!design.bgOnly) {
    h += '<div style="display:flex;justify-content:space-between;font-size:' + Math.max(6, design.fontSize - 2) + 'px;opacity:0.85;line-height:1;margin-top:2px;">';
    if (design.showNet) h += '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%;">' + esc(design.netName) + '</span>';
    if (design.showSerial) h += '<span style="font-family:monospace;font-size:' + Math.max(6, design.fontSize - 3) + 'px;">#' + serialNum + '</span>';
    h += '</div>';
    if (design.showProfile && profile) {
      h += '<div style="margin-top:2px;font-weight:bold;font-size:' + design.fontSize + 'px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(profile.name || '') + '</div>';
    }
  }

  h += '<div class="scratch-box" style="position:absolute;left:' + design.scratchX + '%;top:' + design.scratchY + '%;transform:translate(-50%,-50%);width:' + design.scratchW + '%;height:' + design.scratchH + '%;background:' + scratchBg + ';border:1px dashed rgba(251,191,36,0.7);border-radius:' + (design.scratchRadius ?? 6) + 'px;display:flex;flex-direction:column;justify-content:center;align-items:center;z-index:2;">';
  if (design.scratchCover) {
    h += '<div style="font-size:' + Math.max(6, design.scratchFontSize - 3) + 'px;letter-spacing:1px;color:#999;">✦ SCRATCH ✦</div>';
  } else {
    if (design.scratchShowUser) h += '<div style="font-family:monospace;font-weight:bold;font-size:' + design.scratchFontSize + 'px;color:' + design.scratchTextColor + ';line-height:1;white-space:nowrap;">' + esc(card.username) + '</div>';
    if (design.scratchShowPass && design.showPass && card.password) h += '<div style="font-family:monospace;font-size:' + Math.max(7, design.scratchFontSize - 2) + 'px;color:' + design.scratchTextColor + ';opacity:0.85;line-height:1;margin-top:1px;white-space:nowrap;">P: ' + esc(card.password) + '</div>';
  }
  h += '</div>';

  if (design.showQr) {
    var qrSz = design.qrSize || 38;
    var qrUrl = buildHotspotLoginUrl(design, card);
    h += '<div class="qr-box" style="position:absolute;left:' + (design.qrX ?? 14) + '%;top:' + (design.qrY ?? 50) + '%;transform:translate(-50%,-50%);width:' + qrSz + 'px;height:' + qrSz + 'px;background:#ffffff;padding:2px;border-radius:3px;z-index:3;box-sizing:border-box;display:flex;align-items:center;justify-content:center;">';
    h += '<img data-qr-url="' + esc(qrUrl) + '" style="width:100%;height:100%;display:block;" />';
    h += '</div>';
  }

  if (!design.bgOnly) {
    h += '<div style="margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;font-size:' + Math.max(6, design.fontSize - 2) + 'px;opacity:0.9;line-height:1;">';
    if (design.showPrice && profile && profile.price) h += '<span style="font-weight:bold;color:#22d3ee;">' + profile.price + ' ريال</span>';
    if (design.showFooter) h += '<span style="font-size:' + Math.max(5, design.fontSize - 3) + 'px;">' + esc(design.loginUrl) + '</span>';
    h += '</div>';
  }
  h += '</div></div>';
  return h;
}

function renderA4Pages(cards, profile) {
  var layout = syncDesignLayout();
  var perPage = layout.perPage;
  var totalPages = Math.ceil(cards.length / perPage) || 1;
  var html = '';

  for (var p = 0; p < totalPages; p++) {
    html += '<div class="a4-page" style="width:210mm;height:297mm;padding:' + layout.pagePaddingMm + 'mm;background:#ffffff;box-sizing:border-box;page-break-after:always;">';
    html += '<div style="display:grid;grid-template-columns:repeat(' + layout.cols + ', ' + layout.cardWMm + 'mm);grid-template-rows:repeat(' + layout.rows + ', ' + layout.cardHMm + 'mm);gap:' + layout.gapMm + 'mm;width:100%;height:100%;justify-content:center;align-content:start;">';
    for (var i = p * perPage; i < Math.min((p + 1) * perPage, cards.length); i++) {
      html += renderCard(cards[i], i + 1, profile, true);
    }
    html += '</div></div>';
  }
  return html;
}

async function triggerPrint(jobName) {
  const cap = window.Capacitor;
  const isNative = cap && (typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : cap.platform === 'android');
  const plugin = isNative ? cap.Plugins?.MikroTik : null;
  if (plugin && typeof plugin.printPage === 'function') {
    try {
      await plugin.printPage({ jobName: jobName || 'Galaxy-Cards-A4' });
      return;
    } catch (err) {
      toastError('فشل فتح الطباعة: ' + (err?.message || err));
      return;
    }
  }
  window.print();
}

function openA4Preview() {
  var batch = getCurrentCards();
  var layout = syncDesignLayout();
  var container = document.getElementById('print-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'print-container';
    document.body.appendChild(container);
  }
  container.innerHTML = renderA4Pages(batch.cards, batch.profile);

  var modal = document.createElement('div');
  modal.id = 'a4-modal';
  modal.className = 'fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col';
  modal.innerHTML = '<div class="no-print bg-black/60 p-3 flex justify-between items-center border-b border-white/15"><span class="text-white text-sm">👁 معاينة A4 (' + layout.cols + '×' + layout.rows + ' = ' + layout.perPage + ' كرت/صفحة) - ' + batch.cards.length + ' كرت</span><div class="flex gap-2"><button id="modal-print" class="px-4 py-2 rounded-lg bg-blue-500 text-white text-xs font-semibold">🖨 طباعة</button><button id="modal-close" class="px-4 py-2 rounded-lg bg-white/10 text-white text-xs">✕</button></div></div><div class="flex-1 overflow-auto p-4 flex flex-col items-center" style="background:#1a1a1a;" id="modal-body"></div>';
  document.body.appendChild(modal);

  var body = document.getElementById('modal-body');
  var pages = container.querySelectorAll('.a4-page');
  pages.forEach(function(pg) {
    var clone = pg.cloneNode(true);
    clone.style.transform = 'scale(0.7)';
    clone.style.transformOrigin = 'top center';
    clone.style.marginBottom = '-89mm';
    clone.style.boxShadow = '0 4px 20px rgba(0,0,0,0.5)';
    body.appendChild(clone);
  });

  hydrateQrImages(body);
  document.getElementById('modal-close').onclick = function() { modal.remove(); };
  document.getElementById('modal-print').onclick = function() { triggerPrint('Galaxy-Cards-' + (batch.profile?.name || 'A4')); };
}

function syncControlsFromLayout(layout) {
  var colsEl = document.getElementById('d-cols');
  var rowsEl = document.getElementById('d-rows');
  var wEl = document.getElementById('d-w');
  var hEl = document.getElementById('d-h');
  var vwEl = document.getElementById('v-w');
  var vhEl = document.getElementById('v-h');
  var badge = document.getElementById('a4-badge');

  if (colsEl) colsEl.value = layout.cols;
  if (rowsEl) rowsEl.value = layout.rows;
  if (wEl) wEl.value = layout.widthPx;
  if (hEl) hEl.value = layout.heightPx;
  if (vwEl) vwEl.textContent = layout.widthPx + 'px';
  if (vhEl) vhEl.textContent = layout.heightPx + 'px';
  if (badge) badge.textContent = layout.perPage + ' كرت/صفحة';
}

export function initDesigner() {
  updateBgMetaLabel();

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

  // Image upload with card-size-aware compression
  document.getElementById('d-img').addEventListener('change', function(e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = async function(ev) {
      rawBgImage = ev.target.result;
      try {
        var res = await compressBgImageForCard(rawBgImage, design);
        design.bgImage = res.dataUrl;
        design.bgImageMeta = { width: res.width, height: res.height, sizeKB: res.sizeKB };
        updateBgMetaLabel();
        updatePreview();
        toastSuccess('تم ضغط ورفع الصورة (' + res.width + '×' + res.height + ' • ' + res.sizeKB + ' KB)');
      } catch (err) {
        toastError('فشل ضغط الصورة: ' + err.message);
      }
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('d-img-clear').addEventListener('click', function() {
    rawBgImage = '';
    design.bgImage = '';
    design.bgImageMeta = null;
    updateBgMetaLabel();
    updatePreview();
    toastInfo('تم مسح الصورة');
  });

  document.getElementById('d-bg-only').addEventListener('change', function(e) {
    design.bgOnly = e.target.checked;
    updatePreview();
  });

  // Fit Page toggle
  document.getElementById('d-fit-page').addEventListener('change', function(e) {
    design.fitPage = e.target.checked;
    var layout = syncDesignLayout();
    syncControlsFromLayout(layout);
    scheduleBgRecompress();
    updatePreview();
  });

  // Cols / Rows / Padding / Gap
  ['d-cols', 'd-rows'].forEach(function(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', function() {
      design.cols = Number(document.getElementById('d-cols').value) || 3;
      design.rows = Number(document.getElementById('d-rows').value) || 17;
      design.fitPage = true;
      var fitEl = document.getElementById('d-fit-page');
      if (fitEl) fitEl.checked = true;
      var layout = syncDesignLayout();
      syncControlsFromLayout(layout);
      scheduleBgRecompress();
      updatePreview();
    });
  });

  document.getElementById('d-padmm').addEventListener('input', function(e) {
    design.pagePaddingMm = Number(e.target.value) || 0;
    var layout = syncDesignLayout();
    syncControlsFromLayout(layout);
    scheduleBgRecompress();
    updatePreview();
  });

  document.getElementById('d-gapmm').addEventListener('input', function(e) {
    design.gapMm = Number(e.target.value) || 0;
    var layout = syncDesignLayout();
    syncControlsFromLayout(layout);
    scheduleBgRecompress();
    updatePreview();
  });

  // Custom width/height sliders automatically compute max cards per A4 page
  document.getElementById('d-w').addEventListener('input', function(e) {
    var px = Number(e.target.value);
    design.fitPage = false;
    var fitEl = document.getElementById('d-fit-page');
    if (fitEl) fitEl.checked = false;
    design.width = px;
    design.cardWidthMm = pxToMm(px);
    var layout = syncDesignLayout();
    syncControlsFromLayout(layout);
    scheduleBgRecompress();
    updatePreview();
  });

  document.getElementById('d-h').addEventListener('input', function(e) {
    var px = Number(e.target.value);
    design.fitPage = false;
    var fitEl = document.getElementById('d-fit-page');
    if (fitEl) fitEl.checked = false;
    design.height = px;
    design.cardHeightMm = pxToMm(px);
    var layout = syncDesignLayout();
    syncControlsFromLayout(layout);
    scheduleBgRecompress();
    updatePreview();
  });

  // Reset size to 51 Fit Page
  document.getElementById('d-reset-size').addEventListener('click', function() {
    var def = getDefaultDesign();
    design.fitPage = true;
    design.cols = def.cols;
    design.rows = def.rows;
    design.pagePaddingMm = def.pagePaddingMm;
    design.gapMm = def.gapMm;
    design.padding = def.padding;
    var fitEl = document.getElementById('d-fit-page');
    if (fitEl) fitEl.checked = true;
    document.getElementById('d-padmm').value = def.pagePaddingMm;
    document.getElementById('d-gapmm').value = def.gapMm;
    document.getElementById('d-p').value = def.padding;
    document.getElementById('v-p').textContent = def.padding + 'px';
    var layout = syncDesignLayout();
    syncControlsFromLayout(layout);
    scheduleBgRecompress();
    updatePreview();
    toastSuccess('تمت إعادة الضبط (51 كرت/صفحة Fit Page)');
  });

  // Bindings
  bindText('d-net','netName');
  bindText('d-url','loginUrl');
  bindText('d-footer','footer');
  bindRange('d-p','padding','v-p','px');
  bindRange('d-fs-range','fontSize','v-fs-range','px');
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
  var sbgColorEl = document.getElementById('d-sbg-color');
  if (sbgColorEl) sbgColorEl.addEventListener('input', function(e) {
    design.scratchBgColor = e.target.value;
    design.scratchBgMode = 'custom';
    var sbgSel = document.getElementById('d-sbg');
    if (sbgSel) sbgSel.value = 'custom';
    updatePreview();
  });
  bindRange('d-sbr','scratchRadius','v-sbr','px');
  bindColor('d-stc','scratchTextColor');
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
  bindCheck('d-show-qr','showQr');
  bindRange('d-qrx','qrX','v-qrx','%');
  bindRange('d-qry','qrY','v-qry','%');
  bindRange('d-qrs','qrSize','v-qrs','px');
  var bgFitEl = document.getElementById('d-bg-fit');
  if (bgFitEl) bgFitEl.addEventListener('change', function(e) {
    design.bgFitMode = e.target.value;
    scheduleBgRecompress();
    updatePreview();
  });

  document.querySelectorAll('.snap-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      if (btn.dataset.snap === 'center') { design.scratchX = 50; design.scratchY = 50; }
      if (btn.dataset.snap === 'bottom') { design.scratchX = 50; design.scratchY = 75; }
      document.getElementById('d-sx').value = design.scratchX;
      document.getElementById('d-sy').value = design.scratchY;
      document.getElementById('v-sx').textContent = design.scratchX + '%';
      document.getElementById('v-sy').textContent = design.scratchY + '%';
      updatePreview();
    });
  });

  var saveBtn = document.getElementById('d-save-to-profile');
  if (saveBtn) {
    saveBtn.addEventListener('click', async function() {
      var pid = document.getElementById('d-save-profile').value;
      if (!pid) { toastError('اختر باقة أولاً'); return; }
      saveBtn.disabled = true;
      saveBtn.innerHTML = '⏳ جارٍ الحفظ...';
      try {
        await saveDesignToProfile(pid, design);
        editingProfileId = pid;
        var profiles = state.get('profiles') || [];
        var prof = profiles.find(function(p){ return p.id === pid; });
        toastSuccess('✅ تم حفظ التصميم في: ' + (prof ? prof.name : 'الباقة'));
        var sel = document.getElementById('d-save-profile');
        for (var i = 0; i < sel.options.length; i++) {
          if (sel.options[i].value === pid) {
            var base = sel.options[i].textContent.replace(' ✓', '');
            sel.options[i].textContent = base + ' ✓';
          }
        }
        state.set('designerTargetProfile', pid);
        var container = document.getElementById('tab-container');
        if (container) {
          var mod = await import('./designer-tab.js');
          container.innerHTML = mod.renderDesigner();
          mod.initDesigner();
        }
      } catch (err) {
        toastError('فشل: ' + err.message);
      } finally {
        saveBtn.disabled = false;
        saveBtn.innerHTML = '💾 حفظ التصميم لهذه الباقة';
      }
    });
  }

  document.getElementById('btn-a4').addEventListener('click', openA4Preview);
  document.getElementById('btn-a4-2').addEventListener('click', openA4Preview);
  document.getElementById('btn-print').addEventListener('click', function() {
    var batch = getCurrentCards();
    var container = document.getElementById('print-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'print-container';
      document.body.appendChild(container);
    }
    container.innerHTML = renderA4Pages(batch.cards, batch.profile);
    hydrateQrImages(container);
    setTimeout(function() { triggerPrint('Galaxy-Cards-' + (batch.profile?.name || 'A4')); }, 120);
  });

  setupDrag();
  hydrateQrImages(document.getElementById('preview-grid'));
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
    var sx = document.getElementById('d-sx'), sy = document.getElementById('d-sy');
    if (sx) sx.value = Math.round(design.scratchX);
    if (sy) sy.value = Math.round(design.scratchY);
    var vsx = document.getElementById('v-sx'), vsy = document.getElementById('v-sy');
    if (vsx) vsx.textContent = Math.round(design.scratchX) + '%';
    if (vsy) vsy.textContent = Math.round(design.scratchY) + '%';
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

function updatePreview() {
  var grid = document.getElementById('preview-grid');
  if (!grid) return;
  var layout = syncDesignLayout();
  var batch = getCurrentCards();
  var h = '';
  for (var i = 0; i < Math.min(batch.cards.length, 9); i++) {
    h += renderCard(batch.cards[i], i + 1, batch.profile, false);
  }
  grid.innerHTML = h || '<p class="text-slate-500 text-sm py-8">لا توجد كروت.</p>';
  setupDrag();
  hydrateQrImages(grid);
  var meta = document.getElementById('preview-meta');
  if (meta) meta.textContent = batch.cards.length + ' كرت - ' + layout.cols + '×' + layout.rows + ' = ' + layout.perPage + ' كرت/صفحة A4 (' + layout.cardWMm + '×' + layout.cardHMm + 'mm)';
}

function bindText(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('input', function(e){ design[key] = e.target.value; updatePreview(); }); }
function bindRange(id, key, labelId, suffix) { var el = document.getElementById(id); if (el) el.addEventListener('input', function(e){ design[key] = Number(e.target.value); var lbl = document.getElementById(labelId); if (lbl) lbl.textContent = e.target.value + suffix; updatePreview(); }); }
function bindColor(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('input', function(e){ design[key] = e.target.value; updatePreview(); }); }
function bindNumber(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('input', function(e){ design[key] = Number(e.target.value); updatePreview(); }); }
function bindSelect(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('change', function(e){ design[key] = e.target.value; updatePreview(); }); }
function bindCheck(id, key) { var el = document.getElementById(id); if (el) el.addEventListener('change', function(e){ design[key] = e.target.checked; updatePreview(); }); }
