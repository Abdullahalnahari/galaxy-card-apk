
import state from '../../core/state.js';
import { getSecret, setSecret } from '../../core/storage.js';
import { toastSuccess, toastError, toastInfo } from '../../ui/toast.js';
import { CHARSETS, LIMITS } from '../../config/constants.js';
import { generateBatchAsync, buildRsc, buildCsv } from './generator-logic.js';
import QRCode from 'qrcode';
import {
  getDefaultDesign, getDesignForProfile, hasDesign,
  computeA4Layout, buildHotspotLoginUrl
} from '../../core/design-store.js';
import { createProgressOverlay, sleep } from './progress-overlay.js';
import { pickSaveLocation, generateFastPDF, saveToHandle, downloadPDF } from './pdf-builder.js';
import {
  loadPosPoints, savePosPoints, loadAssignments, saveAssignments,
  loadPayments, savePayments, getPosFinancials,
  getNextSerialStart, generateBatchCode
} from '../../core/sales-store.js';
import { generatePosReceiptPDF } from '../dashboard/pos-receipt-pdf.js';

let currentCards = [];
let currentProfile = null;
let currentDesign = null;

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ============ CARD RENDERER ============
function renderCard(card, idx, profile, design, fillGrid) {
  if (!design) design = getDefaultDesign();
  if (!profile) profile = { name: 'باقة', price: 0 };

  const scratchBg = design.scratchBgMode === 'custom'
    ? (design.scratchBgColor || '#0f172a')
    : (design.scratchBgMode === 'white' ? '#ffffff' : (design.scratchBgMode === 'silver' ? '#c0c0c0' : 'rgba(0,0,0,0.35)'));

  const serialNum = (design.serialStart || 1) + idx - 1;
  const sizeStyle = fillGrid ? 'width:100%;height:100%;' : `width:${design.width}px;height:${design.height}px;`;

  let h = `<div class="voucher-card" style="position:relative;${sizeStyle}background:${design.bgColor};color:${design.fontColor};border:${design.borderWidth}px ${design.borderStyle} ${design.borderColor};border-radius:${design.borderRadius}px;overflow:hidden;font-family:system-ui,sans-serif;box-sizing:border-box;">`;

  if (design.bgImage) {
    h += `<img src="${design.bgImage}" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:${design.bgFitMode || 'fill'};object-position:center;z-index:0;pointer-events:none;" />`;
  }

  if (!design.bgOnly && !design.bgImage) {
    h += `<div style="position:absolute;top:0;left:0;right:0;height:3px;background:${design.template === 'classic' ? '#111827' : (design.template === 'gold' ? '#f59e0b' : (design.template === 'thermal' ? '#000' : '#4285f4'))};z-index:1;"></div>`;
  }

  h += `<div style="position:absolute;top:0;left:0;right:0;bottom:0;z-index:1;padding:${design.padding}px;display:flex;flex-direction:column;box-sizing:border-box;">`;

  if (!design.bgOnly) {
    h += `<div style="display:flex;justify-content:space-between;font-size:${Math.max(6, design.fontSize - 2)}px;opacity:0.85;margin-top:2px;">`;
    if (design.showNet) h += `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%;">${esc(design.netName)}</span>`;
    if (design.showSerial) h += `<span style="font-family:monospace;font-size:${Math.max(6, design.fontSize - 3)}px;">#${serialNum}</span>`;
    h += `</div>`;
    if (design.showProfile && profile.name) {
      h += `<div style="margin-top:2px;font-weight:bold;font-size:${design.fontSize}px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(profile.name)}</div>`;
    }
  }

  // Scratch area
  const sw = design.scratchW || 50;
  const sh = design.scratchH || 30;
  h += `<div style="position:absolute;left:${design.scratchX || 50}%;top:${design.scratchY || 50}%;transform:translate(-50%,-50%);width:${sw}%;height:${sh}%;background:${scratchBg};border:1px dashed rgba(251,191,36,0.7);border-radius:${design.scratchRadius || 3}px;display:flex;flex-direction:column;justify-content:center;align-items:center;z-index:2;">`;

  if (design.scratchCover) {
    h += `<div style="font-size:${Math.max(6, design.scratchFontSize - 3)}px;letter-spacing:1px;color:#999;">✦ SCRATCH ✦</div>`;
  } else {
    if (design.scratchShowUser) {
      h += `<div style="font-family:monospace;font-weight:bold;font-size:${design.scratchFontSize || 10}px;color:${design.scratchTextColor || '#22d3ee'};line-height:1;white-space:nowrap;">${esc(card.username)}</div>`;
    }
    if (design.scratchShowPass && design.showPass && card.password) {
      h += `<div style="font-family:monospace;font-size:${Math.max(7, (design.scratchFontSize || 10) - 2)}px;color:${design.scratchTextColor || '#22d3ee'};opacity:0.85;line-height:1;margin-top:1px;white-space:nowrap;">P: ${esc(card.password)}</div>`;
    }
  }
  h += `</div>`;

  // QR Code
  if (design.showQr) {
    const qrSz = Math.max(18, Math.round((design.qrSize || 38) * ((design.width || 253) / 253)));
    const qrUrl = buildHotspotLoginUrl(design, card);
    h += `<div style="position:absolute;bottom:${design.padding}px;left:${design.padding}px;width:${qrSz}px;height:${qrSz}px;background:#fff;padding:2px;border-radius:3px;z-index:2;"><img data-qr-url="${esc(qrUrl)}" style="width:100%;height:100%;" /></div>`;
  }

  if (!design.bgOnly) {
    h += `<div style="margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;font-size:${Math.max(6, design.fontSize - 2)}px;opacity:0.9;">`;
    if (design.showPrice && profile.price) h += `<span style="font-weight:bold;color:#22d3ee;">${profile.price} ريال</span>`;
    if (design.showFooter) h += `<span style="font-size:${Math.max(5, design.fontSize - 3)}px;">${esc(design.loginUrl)}</span>`;
    h += `</div>`;
  }

  h += `</div></div>`;
  return h;
}

// ============ A4 PAGES ============
export function renderA4Pages(cards, profile, design) {
  const layout = computeA4Layout(design);
  const perPage = layout.perPage;
  const totalPages = Math.ceil(cards.length / perPage) || 1;
  let html = '';

  for (let p = 0; p < totalPages; p++) {
    html += `<div class="a4-page" style="width:210mm;min-height:297mm;padding:${layout.pagePaddingMm}mm;background:#fff;box-sizing:border-box;display:flex;flex-direction:column;page-break-after:always;font-family:system-ui,sans-serif;">`;
    html += `<div style="flex:1;display:flex;flex-wrap:wrap;align-content:flex-start;justify-content:center;gap:${layout.gapMm}mm;">`;
    const start = p * perPage;
    const end = Math.min(start + perPage, cards.length);
    for (let i = start; i < end; i++) {
      html += renderCard(cards[i], i + 1, profile, design, true);
    }
    html += `</div></div>`;
  }
  return html;
}

function renderMiniPreview(card, profile, design) {
  const miniDesign = Object.assign({}, design, { width: 180, height: 46, fontSize: 7, scratchFontSize: 8 });
  return `<div style="display:flex;justify-content:center;padding:4px;">${renderCard(card, 1, profile, miniDesign, false)}</div>`;
}

// ============ MAIN RENDER ============
export function renderGenerator(opts = {}) {
  const allProfiles = state.get('profiles') || [];
  const gMode = opts.mode || 'all';
  let profiles = allProfiles.filter((p) => {
    const sys = String(p.system || '').toLowerCase();
    if (gMode === 'userman') return sys.includes('userman');
    if (gMode === 'hotspot') return sys.includes('hotspot');
    return true;
  });
  if (profiles.length === 0) profiles = allProfiles;
  state.set('generatorForceMode', gMode === 'all' ? null : gMode);

  let profileOptions = '';
  if (profiles.length === 0) {
    profileOptions = '<option value="">⚠ لا توجد باقات - أضف باقة أولاً</option>';
  } else {
    for (const p of profiles) {
      const mark = p.design ? ' 🎨' : ' (بلا تصميم)';
      profileOptions += `<option value="${esc(p.id)}">${esc(p.name)}${mark}</option>`;
    }
  }

  const rCfg = state.get('router') || {};
  const rHost = rCfg.host || '172.16.0.1';
  const rPort = rCfg.port || 8728;
  const rUser = rCfg.user || 'admin';
  const rPass = rCfg.pass || '';

  return `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 fade-in">
      <!-- LEFT: Form -->
      <div class="lg:col-span-5 glass-card-strong rounded-2xl p-5 space-y-3">
        <h3 class="font-bold text-base flex items-center gap-2">
          <i data-lucide="wand-2" class="w-4 h-4 text-cyan-400"></i> توليد الكروت ورفعها
        </h3>
        <form id="gen-form" class="space-y-3">

          <div>
            <label class="block text-xs mb-1 text-slate-400">الباقة (التصميم يُحمّل تلقائياً)</label>
            <select id="gen-profile" class="w-full px-3 py-2 rounded-xl glass-input text-sm">${profileOptions}</select>
          </div>

          <div class="p-2.5 rounded-xl glass-input space-y-1.5 border border-purple-400/20">
            <div class="text-[10px] font-bold text-purple-300">ربط بنقطة البيع (اختياري)</div>
            <select id="gen-pos" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm">
              <option value="">— الشبكة الرئيسية —</option>
            </select>
            <div class="grid grid-cols-2 gap-2 mt-1">
              <div>
                <label class="block text-[10px] text-slate-400 mb-1">كود / اسم الدفعة (آلي)</label>
                <input id="gen-batch-name" type="text" class="w-full px-2 py-1 rounded-lg glass-input text-xs" dir="ltr" />
              </div>
              <div class="flex items-end">
                <button type="button" id="btn-new-batch-code" class="w-full px-2 py-1.5 rounded-lg bg-purple-500/20 text-purple-300 text-[10px]">🔄 كود جديد</button>
              </div>
            </div>
            <div>
              <label class="block text-[10px] text-slate-400 mb-1">نوع التحصيل للنقطة</label>
              <select id="gen-pay-method" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs">
                <option value="credit">آجل (على الحساب)</option>
                <option value="cash">نقد</option>
                <option value="wallet">محفظة</option>
              </select>
            </div>
            <label class="flex items-center gap-2 text-[10px] text-slate-300 cursor-pointer">
              <input id="gen-auto-invoice" type="checkbox" checked class="w-3.5 h-3.5 accent-purple-500" />
              إصدار فاتورة PDF آلياً للنقطة
            </label>
            <label class="flex items-center gap-2 text-[10px] text-slate-300 cursor-pointer">
              <input id="gen-show-header" type="checkbox" checked class="w-3.5 h-3.5 accent-blue-500" />
              طباعة الترويسة (النقطة، الدفع، التاريخ) وترقيم الصفحات
            </label>
          </div>

          <div id="design-preview-area" class="p-2 rounded-xl bg-black/30 border border-white/10 min-h-[90px] flex items-center justify-center">
            <span class="text-slate-500 text-xs">اختر باقة لعرض المعاينة</span>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[10px] text-slate-400 mb-1">العدد (حتى ${LIMITS.QTY_MAX.toLocaleString()})</label>
              <input id="gen-qty" type="number" value="51" min="1" max="${LIMITS.QTY_MAX}" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" />
            </div>
            <div>
              <label class="block text-[10px] text-slate-400 mb-1">البادئة</label>
              <input id="gen-prefix" type="text" placeholder="VIP-" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" />
            </div>
          </div>

          <div>
            <label class="block text-[10px] text-slate-400 mb-1">طريقة الدخول</label>
            <select id="gen-auth" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm">
              <option value="separate" selected>اسم مستخدم + كلمة مرور</option>
              <option value="same">اسم المستخدم = كلمة المرور</option>
              <option value="user_only">اسم مستخدم فقط</option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[10px] text-slate-400 mb-1">طول المستخدم</label>
              <input id="gen-ulen" type="number" value="10" min="3" max="24" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" />
            </div>
            <div id="gen-plen-wrap">
              <label class="block text-[10px] text-slate-400 mb-1">طول المرور</label>
              <input id="gen-plen" type="number" value="8" min="3" max="24" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[10px] text-slate-400 mb-1">نوع المستخدم</label>
              <select id="gen-charset" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs">
                <option value="num" selected>أرقام مشفرة</option>
                <option value="alnum_upper">أحرف وأرقام آمنة (بدون 0/O/1/I)</option>
                <option value="all">حروف وأرقام كاملة</option>
              </select>
            </div>
            <div>
              <label class="block text-[10px] text-slate-400 mb-1">نوع المرور</label>
              <select id="gen-pcharset" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs">
                <option value="num" selected>أرقام مشفرة</option>
                <option value="alnum_upper">أحرف وأرقام آمنة</option>
                <option value="all">حروف وأرقام كاملة</option>
              </select>
            </div>
          </div>

          <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold text-emerald-300">🚀 رفع مباشر للمايكروتك (منفذ 8728)</span>
              <input id="gen-direct-upload" type="checkbox" class="w-4 h-4 accent-emerald-500" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div><label class="block text-[10px] text-slate-400 mb-1">Host</label><input id="gen-r-host" type="text" value="${esc(rHost)}" class="w-full px-2 py-1 rounded-lg glass-input text-xs" dir="ltr" /></div>
              <div><label class="block text-[10px] text-slate-400 mb-1">Port</label><input id="gen-r-port" type="number" value="${rPort}" class="w-full px-2 py-1 rounded-lg glass-input text-xs" dir="ltr" /></div>
              <div><label class="block text-[10px] text-slate-400 mb-1">User</label><input id="gen-r-user" type="text" value="${esc(rUser)}" class="w-full px-2 py-1 rounded-lg glass-input text-xs" dir="ltr" /></div>
              <div><label class="block text-[10px] text-slate-400 mb-1">Pass</label><input id="gen-r-pass" type="password" value="${esc(rPass)}" class="w-full px-2 py-1 rounded-lg glass-input text-xs" dir="ltr" /></div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-[10px] text-slate-400 mb-1">نظام الرفع</label>
                <select id="gen-mt-mode" class="w-full px-2 py-1 rounded-lg glass-input text-xs">
                  <option value="auto">تلقائي حسب الباقة</option>
                  <option value="userman">User Manager (يوزر منجر)</option>
                  <option value="hotspot">Hotspot (هوت سبوت)</option>
                  <option value="both">الاثنان معاً</option>
                </select>
              </div>
              <div>
                <label class="block text-[10px] text-slate-400 mb-1">Customer (ليوزر منجر)</label>
                <input id="gen-mt-customer" type="text" value="admin" class="w-full px-2 py-1 rounded-lg glass-input text-xs" dir="ltr" />
              </div>
            </div>
          </div>

          <button type="submit" id="btn-generate" class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn mt-2">
            ⚡ توليد + رفع للمايكروتك + PDF
          </button>
          <p class="text-[10px] text-center text-slate-500">خوارزمية Feistel غير قابلة للتخمين • يدعم +10,000 كرت</p>

          <div class="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
            <button type="button" id="btn-copy-rsc" class="py-2 rounded-lg glass-input text-xs" disabled>📋 سكربت .rsc</button>
            <button type="button" id="btn-export-csv" class="py-2 rounded-lg glass-input text-xs" disabled>📊 CSV</button>
          </div>
        </form>
      </div>

      <!-- RIGHT: Results -->
      <div class="lg:col-span-7 glass-card rounded-2xl p-5 flex flex-col h-[650px]">
        <div class="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
          <h3 class="font-bold text-base">الكروت المولدة (<span id="gen-count">0</span>)</h3>
          <span class="text-[10px] text-slate-400" id="gen-meta">جاهز للتوليد</span>
        </div>
        <div class="flex-1 overflow-auto rounded-xl border border-white/10 bg-black/20">
          <table class="w-full text-xs text-right">
            <thead class="sticky top-0 bg-[var(--bg-surface-strong)] border-b border-white/10 text-slate-400">
              <tr>
                <th class="py-2 px-3">#</th>
                <th class="py-2 px-3">المستخدم</th>
                <th class="py-2 px-3">المرور</th>
                <th class="py-2 px-3">الحالة</th>
              </tr>
            </thead>
            <tbody id="gen-tbody" class="divide-y divide-white/5">
              <tr><td colspan="4" class="text-center py-8 text-slate-500">لم يتم التوليد بعد</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// ============ INIT ============
export function initGenerator() {
  const $ = (id) => document.getElementById(id);
  const form = $('gen-form');
  const profileSel = $('gen-profile');
  const previewArea = $('design-preview-area');
  const tbody = $('gen-tbody');
  const countLabel = $('gen-count');
  const metaLabel = $('gen-meta');
  const btnCopy = $('btn-copy-rsc');
  const btnCsv = $('btn-export-csv');
  const authSel = $('gen-auth');
  const posSel = $('gen-pos');
  let cachedPosPoints = [];

  // Batch code generator button
  const newBatchBtn = $('btn-new-batch-code');
  if (newBatchBtn) {
    newBatchBtn.addEventListener('click', () => {
      const bEl = $('gen-batch-name');
      if (bEl) bEl.value = generateBatchCode('BCH');
    });
  }
  // Set initial batch code
  const batchInput = $('gen-batch-name');
  if (batchInput && !batchInput.value) batchInput.value = generateBatchCode('BCH');

  // Load POS points
  if (posSel) {
    loadPosPoints().then((pts) => {
      cachedPosPoints = pts || [];
      pts.forEach((pt) => {
        const opt = document.createElement('option');
        opt.value = pt.id;
        opt.textContent = `${pt.pointNumber} - ${pt.pointName}`;
        posSel.appendChild(opt);
      });
    }).catch(() => {});
  }

  // Auth mode toggle
  authSel.addEventListener('change', (e) => {
    const m = e.target.value;
    const plenWrap = $('gen-plen-wrap');
    const pcharsetWrap = $('gen-pcharset-wrap');
    if (plenWrap) plenWrap.style.opacity = m === 'separate' ? '1' : '0.3';
    if (pcharsetWrap) pcharsetWrap.style.opacity = m === 'separate' ? '1' : '0.3';
  });

  function updatePreview() {
    const pid = profileSel.value;
    const profiles = state.get('profiles') || [];
    const profile = profiles.find((p) => p.id === pid);
    if (!profile) {
      previewArea.innerHTML = '<span class="text-slate-500 text-xs">اختر باقة</span>';
      currentDesign = null;
      currentProfile = null;
      return;
    }
    currentProfile = profile;
    currentDesign = getDesignForProfile(pid);
    const layout = computeA4Layout(currentDesign);
    const sampleCard = { username: 'GX-000000', password: '0000' };
    previewArea.innerHTML = renderMiniPreview(sampleCard, profile, currentDesign) +
      `<div class="text-[10px] text-slate-400 text-center mt-1">A4: ${layout.cols}×${layout.rows} = ${layout.perPage} كرت/صفحة (${layout.cardWMm}×${layout.cardHMm}mm)</div>`;

    // QR codes in preview
    previewArea.querySelectorAll('img[data-qr-url]').forEach((img) => {
      QRCode.toDataURL(img.getAttribute('data-qr-url'), { width: 120, margin: 1 })
        .then((u) => { img.src = u; }).catch(() => {});
    });

    // Sync MikroTik mode with profile system
    const mtModeEl = $('gen-mt-mode');
    if (mtModeEl && profile.system) {
      const sys = String(profile.system).toLowerCase();
      if (sys.includes('hotspot') && sys.includes('userman')) mtModeEl.value = 'both';
      else if (sys.includes('userman')) mtModeEl.value = 'userman';
      else if (sys.includes('hotspot')) mtModeEl.value = 'hotspot';
    }

    if (!hasDesign(pid)) {
      const notice = document.createElement('div');
      notice.className = 'text-[10px] text-amber-300 text-center mt-1';
      notice.textContent = '⚠ هذه الباقة بلا تصميم محفوظ - سيُستخدم التصميم الافتراضي';
      previewArea.appendChild(notice);
    }
  }

  profileSel.addEventListener('change', updatePreview);
  if (profileSel.value) updatePreview();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentProfile) {
      toastError('اختر باقة أولاً');
      return;
    }
    await runGenerationFlow();
  });

  async function runGenerationFlow() {
    const qty = Number($('gen-qty').value);
    const userLen = Number($('gen-ulen').value);
    const passLen = Number($('gen-plen').value);
    const authMode = $('gen-auth').value;
    const charsetKey = $('gen-charset').value;
    const pCharsetKey = $('gen-pcharset').value;
    const prefix = $('gen-prefix').value.trim();

    if (!Number.isInteger(qty) || qty < LIMITS.QTY_MIN || qty > LIMITS.QTY_MAX) {
      toastError(`العدد يجب أن يكون بين ${LIMITS.QTY_MIN} و ${LIMITS.QTY_MAX.toLocaleString()}`);
      return;
    }

    const suggestedName = `galaxy-cards-${currentProfile.name.replace(/[^a-z0-9\u0600-\u06FF]/gi, '-')}-${Date.now()}.pdf`;
    let fileHandle = null;
    if (window.showSaveFilePicker) {
      toastInfo('اختر موقع الحفظ...');
      const result = await pickSaveLocation(suggestedName);
      if (result === 'cancelled') {
        toastInfo('تم إلغاء العملية');
        return;
      }
      fileHandle = result;
      if (fileHandle) toastSuccess('موقع الحفظ: ' + fileHandle.name);
    } else {
      toastInfo('متصفحك لا يدعم اختيار موقع الحفظ مسبقاً - سيتم التنزيل بعد التوليد');
    }

    const t0 = performance.now();
    const overlay = createProgressOverlay();
    overlay.update(2, 'توليد الكروت...', `خوارزمية Feistel لـ ${qty.toLocaleString()} كرت`);
    overlay.setIcon('⚡');

    // 1. Generate cards
    let cards = [];
    try {
      cards = await generateBatchAsync({
        qty, userLen, passLen, authMode,
        charset: CHARSETS[charsetKey] || CHARSETS.num,
        passCharset: CHARSETS[pCharsetKey] || CHARSETS.num,
        prefix
      }, (done, total) => {
        const pct = 2 + (done / total) * 28;
        overlay.update(pct, `توليد الكروت ${done.toLocaleString()}/${total.toLocaleString()}`, '');
      });
      currentCards = cards;
      toastSuccess(`تم توليد ${cards.length.toLocaleString()} كرت آمن`);
    } catch (err) {
      overlay.close();
      toastError('فشل التوليد: ' + err.message);
      return;
    }

    // 2. Render table (first 100 rows)
    const previewLimit = Math.min(cards.length, 100);
    const rowsArr = [];
    for (let i = 0; i < previewLimit; i++) {
      rowsArr.push(
        `<tr class="hover:bg-white/5">
          <td class="py-1.5 px-3 text-slate-500">${i + 1}</td>
          <td class="py-1.5 px-3 font-mono text-cyan-300 font-bold">${esc(cards[i].username)}</td>
          <td class="py-1.5 px-3 font-mono text-slate-300">${esc(cards[i].password || '—')}</td>
          <td class="py-1.5 px-3 text-emerald-400 text-[10px]">✓ جاهز</td>
        </tr>`
      );
    }
    if (cards.length > previewLimit) {
      rowsArr.push(
        `<tr><td colspan="4" class="text-center py-2 text-slate-500 text-[11px]">يُعرض أول ${previewLimit} كرت فقط للأداء — باقي ${(cards.length - previewLimit).toLocaleString()} كرت جاهز في الـ PDF و CSV و .rsc</td></tr>`
      );
    }
    tbody.innerHTML = rowsArr.join('');
    countLabel.textContent = cards.length.toLocaleString();
    btnCopy.disabled = false;
    btnCsv.disabled = false;
    metaLabel.textContent = 'تم التوليد - ' + new Date().toLocaleTimeString('ar-EG');

    // 3. Direct upload to MikroTik
    const directUpload = $('gen-direct-upload')?.checked;
    overlay.update(32, 'الاتصال بالمايكروتك...', '');
    overlay.setIcon('☁️');
    overlay.setPreview(renderMiniPreview(cards[0], currentProfile, currentDesign));

    if (directUpload) {
      const routerPayload = {
        host: ($('gen-r-host')?.value || '').trim() || '172.16.0.1',
        port: Number($('gen-r-port')?.value) || 8728,
        user: ($('gen-r-user')?.value || '').trim() || 'admin',
        pass: $('gen-r-pass')?.value || '',
      };
      const mtMode = $('gen-mt-mode')?.value || 'userman';
      const mtCustomer = ($('gen-mt-customer')?.value || '').trim() || 'admin';
      let umVer = null;
      let resolvedMode = mtMode;
      const chunkSize = 200;
      let totalAdded = 0;
      let uploadFailed = false;

      for (let u = 0; u < cards.length; u += chunkSize) {
        const chunk = cards.slice(u, u + chunkSize);
        const pct = 32 + (Math.min(u + chunk.length, cards.length) / cards.length) * 18;
        overlay.update(pct, `رفع للمايكروتك ${Math.min(u + chunk.length, cards.length).toLocaleString()}/${cards.length.toLocaleString()}`, `${routerPayload.host}:${routerPayload.port}`);
        try {
          const resp = await fetch('/api/mikrotik/upload-batch', {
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
          const resData = await resp.json();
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
        const modeLabel = resolvedMode === 'userman'
          ? `User Manager${umVer ? ' v' + umVer : ''}`
          : (resolvedMode === 'both' ? 'Hotspot + UserMan' : 'Hotspot');
        toastSuccess(`تم رفع ${totalAdded.toLocaleString()} كرت (${modeLabel}) إلى ${routerPayload.host}:${routerPayload.port}`);
      }
    } else {
      toastInfo('تم تخطي الرفع المباشر — يمكنك التصدير بـ .rsc لاحقاً');
    }

    // 4. Build Fast PDF
    overlay.update(52, 'بناء PDF فائق السرعة...', 'رسم متجهي + إعادة استخدام الخلفية');
    overlay.setIcon('📄');

    let pdf;
    try {
      const selectedPosId = posSel ? posSel.value : '';
      const selectedPos = cachedPosPoints.find((p) => p.id === selectedPosId) || null;
      const posLabel = selectedPos ? `${selectedPos.pointName} (${selectedPos.pointNumber})` : '';
      const batchName = ($('gen-batch-name')?.value || '').trim() || generateBatchCode('BCH');
      const showHeader = $('gen-show-header')?.checked !== false;

      if (selectedPos) {
        try {
          const asgs = await loadAssignments();
          const sStart = Number(currentDesign.serialStart) || getNextSerialStart(asgs);
          const sEnd = sStart + cards.length - 1;
          asgs.unshift({
            id: 'asg_' + Date.now(),
            posId: selectedPos.id,
            pointNumber: selectedPos.pointNumber,
            pointName: selectedPos.pointName,
            profileName: currentProfile.name,
            qty: cards.length,
            serialStart: sStart,
            serialEnd: sEnd,
            codes: cards.length <= 500 ? cards.map((c) => c.username) : undefined,
            batchCode: batchName,
            batchName: batchName,
            date: new Date().toISOString(),
          });
          await saveAssignments(asgs);

          if (!selectedPos.allocations) selectedPos.allocations = [];
          let alloc = selectedPos.allocations.find((a) => a.profileName === currentProfile.name);
          if (!alloc) {
            alloc = {
              profileName: currentProfile.name,
              price: Number(currentProfile.price) || 0,
              total: 0, sold: 0, used: 0, returned: 0
            };
            selectedPos.allocations.push(alloc);
          }
          alloc.total += cards.length;
          await savePosPoints(cachedPosPoints);

          const genPayMethod = $('gen-pay-method')?.value || 'credit';
          const genAutoInv = $('gen-auto-invoice')?.checked !== false;
          const unitPrice = Number(currentProfile.price) || 0;
          const grossAmt = cards.length * unitPrice;
          const pct = Number(selectedPos.commissionPct ?? 5);
          const commAmt = Math.round((grossAmt * pct) / 100);
          const netAmt = Math.max(0, grossAmt - commAmt);
          const paidNow = genPayMethod === 'credit' ? 0 : netAmt;

          const allPays = await loadPayments();
          allPays.unshift({
            id: 'pay_' + Date.now(),
            posId: selectedPos.id,
            batchCode: batchName,
            paymentMethod: genPayMethod,
            amount: paidNow,
            note: `فاتورة آلية لدفعة ${cards.length} كرت (${currentProfile.name})`,
            date: new Date().toISOString(),
          });
          await savePayments(allPays);

          if (genAutoInv) {
            const fin = getPosFinancials(selectedPos, allPays);
            generatePosReceiptPDF({
              type: 'delivery',
              point: selectedPos,
              profileName: currentProfile.name,
              qty: cards.length,
              unitPrice,
              grossAmount: grossAmt,
              commissionPct: pct,
              commissionAmount: commAmt,
              netAmount: netAmt,
              paidNow,
              totalPaid: fin.paidAmount,
              remainingBalance: fin.remainingDebt,
              availableCards: fin.available,
              serialRange: `#${sStart} — #${sEnd}`,
              batchCode: batchName,
              paymentMethod: genPayMethod,
              note: 'فاتورة تسليم آلية بعد التوليد',
            });
          }
        } catch (posErr) {
          console.warn('[POS Assign]', posErr);
        }
      }

      pdf = await generateFastPDF(cards, currentProfile, currentDesign, (pageIdx, totalPages) => {
        const pct = 52 + ((pageIdx + 1) / totalPages) * 43;
        overlay.update(pct, `معالجة صفحة ${pageIdx + 1}/${totalPages}`, `${cards.length.toLocaleString()} كرت`);
      }, {
        showHeader,
        posLabel,
        batchName,
        dateStr: new Date().toLocaleDateString('ar-EG'),
      });
    } catch (err) {
      overlay.close();
      toastError('فشل بناء PDF: ' + err.message);
      return;
    }

    // 5. Save file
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

    const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
    overlay.update(100, `اكتمل في ${elapsed} ثانية! `, `${cards.length.toLocaleString()} كرت - ${suggestedName}`);
    overlay.setIcon('✅');
    overlay.setPreview(`<div class="text-center text-emerald-400 text-xs font-bold">✅ ملف PDF جاهز للطباعة (${elapsed}s)</div>`);
    overlay.setHint('يمكنك الآن طباعة الملف أو فتحه');

    // 6. Save archive
    try {
      const storedCards = cards.length > 500
        ? cards.slice(0, 500)
        : cards;
      const batchRecord = {
        id: 'batch_' + Date.now(),
        date: new Date().toISOString(),
        profileName: currentProfile.name,
        system: currentProfile.system,
        cards: storedCards,
      };
      const saved = (await getSecret('saved_batches')) || [];
      saved.unshift(batchRecord);
      await setSecret('saved_batches', saved.slice(0, 20));
      state.set('activeBatch', { cards: storedCards, profile: currentProfile });
    } catch (e) {
      console.warn('[Archive]', e);
    }

    // 7. Save to network vouchers (for reports)
    try {
      const now = Date.now();
      const newVouchers = cards.map((c, i) => ({
        id: 'v_' + now + '_' + i + '_' + Math.floor(Math.random() * 9999),
        username: c.username,
        password: c.password || '',
        profileName: currentProfile.name,
        price: Number(currentProfile.price) || 0,
        dataLimit: currentProfile.limit || '',
        validity: `${currentProfile.days || 0}d ${currentProfile.hours || 0}h`,
        status: 'available',
        posName: selectedPos ? selectedPos.pointName : 'الشبكة الرئيسية',
        updatedAt: new Date().toISOString(),
      }));
      const existingV = await getSecret('network_vouchers_v1');
      const mergedV = [...newVouchers, ...(Array.isArray(existingV) ? existingV : [])];
      await setSecret('network_vouchers_v1', mergedV);
      state.set('networkVouchers', mergedV);
    } catch (e) {
      console.warn('[Vouchers]', e);
    }

    await sleep(2000);
    overlay.close();
  }

  // Secondary buttons
  btnCopy.addEventListener('click', async () => {
    if (!currentCards.length) return;
    const rsc = buildRsc(currentCards, currentProfile);
    try {
      await navigator.clipboard.writeText(rsc);
      toastSuccess('تم نسخ سكربت .rsc');
    } catch {
      toastError('فشل النسخ');
    }
  });

  btnCsv.addEventListener('click', () => {
    if (!currentCards.length) return;
    const csv = buildCsv(currentCards, currentProfile);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cards-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toastSuccess('تم تصدير CSV');
  });
}
