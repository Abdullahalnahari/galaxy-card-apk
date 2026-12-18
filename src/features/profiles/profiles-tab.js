import state from '../../core/state.js';
import { setSecret } from '../../core/storage.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

let editingProfileId = null;
let editingOriginalName = null;
let activeProfileCtx = { mode: 'all', targetId: 'tab-container', onGenerate: null };

function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function getProfilePreview(p) {
  const days = Number(p.days) || 0;
  const hours = Number(p.hours) || 0;
  const totalH = days * 24 + hours;
  let timeText = '∞ Unlimited';
  if (totalH > 0) {
    const parts = [];
    if (days > 0) parts.push(days + ' يوم');
    if (hours > 0) parts.push(hours + ' ساعة');
    timeText = parts.join(' + ') + ' (' + totalH + 'h)';
  }
  let dataText = '∞ Unlimited';
  if (p.limit !== 'UNLIMITED' && Number(p.limitVal) > 0) {
    dataText = p.limitVal + ' ' + (p.limitUnit || 'MB');
  }
  const speedText = (p.speed && p.speed !== 'Unlimited') ? p.speed : '∞ Unlimited';
  return { timeText, dataText, speedText };
}

export function renderProfiles(opts = {}) {
  if (opts && (opts.mode || opts.targetId || opts.onGenerate)) {
    activeProfileCtx = {
      mode: opts.mode || 'all',
      targetId: opts.targetId || 'tab-container',
      onGenerate: opts.onGenerate || null,
    };
  }
  const allProfiles = state.get('profiles') || [];
  const mode = activeProfileCtx.mode;
  const profiles = allProfiles.filter((p) => {
    const sys = String(p.system || '').toLowerCase();
    if (mode === 'userman') return sys.includes('userman');
    if (mode === 'hotspot') return sys.includes('hotspot');
    return true;
  });
  let h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 fade-in">';

  // ═══════════ FORM ═══════════
  h += '<div class="lg:col-span-5 glass-card-strong rounded-2xl p-5">';
  h += '<div class="flex items-center justify-between mb-1"><h3 id="prof-form-title" class="font-bold text-base flex items-center gap-2">➕ إضافة باقة (User Manager Style)</h3><button type="button" id="btn-cancel-edit" class="hidden px-2 py-0.5 rounded bg-white/10 text-[10px] text-slate-300">✕ إلغاء التعديل</button></div>';
  h += '<p class="text-[10px] text-slate-400 mb-4">كل باقة تحتوي: وقت + حجم + سرعة + سعر</p>';
  h += '<form id="prof-form" class="space-y-3">';

  // Name
  h += '<div class="grid grid-cols-2 gap-3">';
  h += '<div><label class="block text-xs mb-1 text-slate-400">اسم الباقة <span class="text-rose-400">*</span></label>';
  h += '<input id="p-name" type="text" required placeholder="مثال: 100" class="w-full px-3 py-2 rounded-xl glass-input text-sm" /></div>';
  h += '<div><label class="block text-xs mb-1 text-slate-400">النظام</label>';
  h += '<select id="p-system" class="w-full px-2 py-2 rounded-xl glass-input text-sm">';
  h += '<option value="Hotspot"' + (mode === 'hotspot' ? ' selected' : '') + '>Hotspot</option>';
  h += '<option value="UserMan"' + (mode !== 'hotspot' ? ' selected' : '') + '>User Manager</option>';
  h += '<option value="Hotspot + UserMan">الاثنان</option>';
  h += '</select></div></div>';

  // Price
  h += '<div><label class="block text-xs mb-1 text-slate-400">💰 السعر (ريال)</label>';
  h += '<input id="p-price" type="number" value="100" min="0" required class="w-full px-3 py-2 rounded-xl glass-input text-sm text-left" dir="ltr" /></div>';

  // Time (User Manager style)
  h += '<div class="p-3 rounded-xl bg-blue-500/10 border border-blue-400/30 space-y-2">';
  h += '<div class="text-[11px] font-bold text-blue-300 flex items-center gap-1">⏱ الصلاحية (Validity)</div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">📅 أيام</label>';
  h += '<input id="p-days" type="number" value="3" min="0" max="3650" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">🕐 ساعات</label>';
  h += '<input id="p-hours" type="number" value="3" min="0" max="23" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';
  h += '<div id="p-time-preview" class="text-[10px] text-blue-300/70 text-center">إجمالي: 3 يوم + 3 ساعة (75h)</div>';
  h += '</div>';

  // Data
  h += '<div class="p-3 rounded-xl bg-cyan-500/10 border border-cyan-400/30 space-y-2">';
  h += '<div class="text-[11px] font-bold text-cyan-300 flex items-center gap-1">📦 حجم البيانات (Data Limit)</div>';
  h += '<div class="grid grid-cols-3 gap-2">';
  h += '<input id="p-limit-val" type="number" value="350" min="0" class="col-span-2 px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" />';
  h += '<select id="p-limit-unit" class="px-2 py-1.5 rounded-lg glass-input text-sm">';
  h += '<option value="MB">MB</option><option value="GB">GB</option>';
  h += '</select></div>';
  h += '<label class="flex items-center gap-2 text-[10px] text-cyan-300 cursor-pointer">';
  h += '<input id="p-limit-unlim" type="checkbox" class="w-3.5 h-3.5 accent-cyan-500 rounded" />';
  h += '<span>بيانات غير محدودة (Unlimited)</span></label>';
  h += '</div>';

  // Speed
  h += '<div class="p-3 rounded-xl bg-purple-500/10 border border-purple-400/30 space-y-2">';
  h += '<div class="text-[11px] font-bold text-purple-300 flex items-center gap-1">⚡ السرعة (Rate Limit)</div>';
  h += '<div class="grid grid-cols-2 gap-2">';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">Rx / Tx</label>';
  h += '<select id="p-speed" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm" dir="ltr">';
  h += '<option value="Unlimited" selected>∞ Unlimited</option>';
  h += '<option value="512k/256k">512k / 256k</option>';
  h += '<option value="1M/512k">1M / 512k</option>';
  h += '<option value="2M/1M">2M / 1M</option>';
  h += '<option value="4M/2M">4M / 2M</option>';
  h += '<option value="6M/3M">6M / 3M</option>';
  h += '<option value="10M/5M">10M / 5M</option>';
  h += '<option value="20M/10M">20M / 10M</option>';
  h += '<option value="custom">⌨ تخصيص...</option>';
  h += '</select></div>';
  h += '<div><label class="block text-[10px] text-slate-400 mb-1">📱 الأجهزة (Shared)</label>';
  h += '<input id="p-shared" type="number" value="1" min="1" max="20" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" dir="ltr" /></div>';
  h += '</div>';
  h += '<div id="p-speed-custom-wrap" class="hidden"><input id="p-speed-custom" type="text" placeholder="مثال: 5M/2M" dir="ltr" class="w-full px-2 py-1.5 rounded-lg glass-input text-sm text-left" /></div>';
  h += '</div>';

  // Direct sync to MikroTik User Manager
  h += '<div class="' + (mode === 'hotspot' ? 'hidden ' : '') + 'p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 space-y-1.5">';
  h += '<label class="flex items-center gap-2 text-[11px] font-bold text-emerald-300 cursor-pointer"><input id="p-sync-mt" type="checkbox" checked class="w-3.5 h-3.5 accent-emerald-500" /> 🔌 إضافة / تعديل الباقة داخل سيرفر الميكروتك (User Manager)</label>';
  h += '<div class="flex items-center gap-2"><span class="text-[10px] text-slate-400">Customer:</span><input id="p-mt-customer" type="text" value="admin" dir="ltr" class="w-28 px-2 py-1 rounded glass-input text-[11px] font-mono text-left" /></div>';
  h += '</div>';

  // Save
  h += '<button type="submit" id="btn-save-prof" class="w-full py-2.5 rounded-xl text-sm font-semibold gemini-btn mt-2">💾 حفظ الباقة</button>';
  h += '</form></div>';

  // ═══════════ LIST ═══════════
  const rCfg = state.get('router') || {};
  h += '<div class="lg:col-span-7 glass-card rounded-2xl p-5">';
  h += '<div class="flex flex-wrap justify-between items-center gap-2 mb-3">';
  h += '<h3 class="font-bold text-base">الباقات المتوفرة (<span id="prof-count">' + profiles.length + '</span>)</h3>';
  if (mode !== 'hotspot') h += '<button type="button" id="btn-toggle-um-fetch" class="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/30 text-cyan-300 text-xs font-semibold">🔄 جلب الباقات من اليوزر منجر</button>';
  h += '</div>';

  h += '<div id="um-fetch-box" class="' + (mode === 'hotspot' ? 'hidden ' : '') + 'mb-4 p-3 rounded-xl bg-blue-500/10 border border-blue-400/30 space-y-2">';
  if (false) h += '<div id="um-fetch-box-unused" class="mb-4 p-3 rounded-xl bg-blue-500/10 border border-blue-400/30 space-y-2">';
  h += '<div class="text-[11px] font-bold text-blue-300">🔌 جلب باقات User Manager مباشرة من الراوتر</div>';
  h += '<div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5">';
  h += '<input id="um-r-host" type="text" value="' + esc(rCfg.host || '172.16.0.1') + '" placeholder="172.16.0.1" dir="ltr" class="px-2 py-1.5 rounded-lg glass-input text-xs font-mono text-left" />';
  h += '<input id="um-r-port" type="number" value="' + esc(rCfg.port || 8728) + '" placeholder="8728" dir="ltr" class="px-2 py-1.5 rounded-lg glass-input text-xs font-mono text-left" />';
  h += '<input id="um-r-user" type="text" value="' + esc(rCfg.user || 'admin') + '" placeholder="admin" dir="ltr" class="px-2 py-1.5 rounded-lg glass-input text-xs font-mono text-left" />';
  h += '<input id="um-r-pass" type="password" value="' + esc(rCfg.pass || '') + '" placeholder="كلمة المرور" dir="ltr" class="px-2 py-1.5 rounded-lg glass-input text-xs text-left" />';
  h += '<button type="button" id="btn-fetch-userman" class="px-3 py-1.5 rounded-lg gemini-btn text-xs font-semibold">⬇ جلب</button>';
  h += '</div></div>';
  h += '<div id="prof-grid" class="grid grid-cols-1 sm:grid-cols-2 gap-4">';

  if (profiles.length === 0) {
    h += '<div class="col-span-2 text-center py-8 text-slate-400 text-sm">لا توجد باقات. أضف باقة من النموذج.</div>';
  } else {
    profiles.forEach(function(p) {
      const preview = getProfilePreview(p);
      const hasDesign = !!p.design;
      const designBadge = hasDesign
        ? '<span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">🎨 له تصميم</span>'
        : '<span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">⚠ بلا تصميم</span>';

      h += '<div class="p-4 rounded-xl glass-input border border-white/5 hover:border-blue-400/30 transition">';
      // Header
      h += '<div class="flex justify-between items-start mb-3">';
      h += '<div><div class="font-bold text-base text-cyan-300">' + esc(p.name) + '</div>';
      h += '<div class="text-[10px] text-slate-500 mt-0.5">' + esc(p.system) + '</div></div>';
      h += '<div class="text-right"><div class="font-bold text-lg text-emerald-300">' + (p.price || 0) + '</div>';
      h += '<div class="text-[9px] text-slate-500">ريال</div></div>';
      h += '</div>';

      // Info table (User Manager style)
      h += '<div class="space-y-1 text-[11px] border-t border-white/10 pt-2">';
      h += '<div class="flex justify-between"><span class="text-slate-400">الصلاحية:</span><span class="text-blue-300 font-medium">' + preview.timeText + '</span></div>';
      h += '<div class="flex justify-between"><span class="text-slate-400">الحجم:</span><span class="text-cyan-300 font-medium">' + preview.dataText + '</span></div>';
      h += '<div class="flex justify-between"><span class="text-slate-400">السرعة:</span><span class="text-purple-300 font-medium">' + preview.speedText + '</span></div>';
      h += '<div class="flex justify-between"><span class="text-slate-400">الأجهزة:</span><span class="text-pink-300 font-medium">' + (p.shared || 1) + '</span></div>';
      h += '</div>';

      // Design badge
      h += '<div class="mt-2">' + designBadge + '</div>';

      // Actions
      h += '<div class="grid grid-cols-2 gap-1.5 mt-3">';
      h += '<button onclick="window.generateForProfile(\'' + p.id + '\')" class="py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold hover:bg-emerald-500/30">🖨 توليد وطباعة</button>';
      h += '<button onclick="window.syncProfToMikrotik(\'' + p.id + '\')" class="py-1.5 rounded-lg bg-blue-500/20 text-blue-300 text-[10px] font-semibold hover:bg-blue-500/30">☁️ مزامنة للسيرفر</button>';
      h += '<button onclick="window.editProf(\'' + p.id + '\')" class="py-1.5 rounded-lg bg-amber-500/20 text-amber-300 text-[10px] font-semibold hover:bg-amber-500/30">✏️ تعديل</button>';
      h += '<div class="flex gap-1"><button onclick="window.designFor(\'' + p.id + '\')" class="flex-1 py-1.5 rounded-lg bg-purple-500/20 text-purple-300 text-[10px] font-semibold hover:bg-purple-500/30">' + (hasDesign ? '🎨 التصميم' : '🎨 تصميم') + '</button>';
      h += '<button onclick="window.delProf(\'' + p.id + '\')" class="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-[10px] hover:bg-rose-500/30" title="حذف">✕</button></div>';
      h += '</div></div>';
    });
  }
  h += '</div></div></div>';
  return h;
}

export async function initProfiles(opts = {}) {
  if (opts && (opts.mode || opts.targetId || opts.onGenerate)) {
    activeProfileCtx = { mode: opts.mode || activeProfileCtx.mode, targetId: opts.targetId || activeProfileCtx.targetId, onGenerate: opts.onGenerate || activeProfileCtx.onGenerate };
  }
  // Live preview for time
  function updateTimePreview() {
    const d = Number(document.getElementById('p-days').value) || 0;
    const hh = Number(document.getElementById('p-hours').value) || 0;
    const total = d * 24 + hh;
    const parts = [];
    if (d > 0) parts.push(d + ' يوم');
    if (hh > 0) parts.push(hh + ' ساعة');
    const text = parts.length ? ('إجمالي: ' + parts.join(' + ') + ' (' + total + 'h)') : 'بلا حد زمني (Unlimited)';
    document.getElementById('p-time-preview').textContent = text;
  }
  document.getElementById('p-days').addEventListener('input', updateTimePreview);
  document.getElementById('p-hours').addEventListener('input', updateTimePreview);

  // Speed custom
  document.getElementById('p-speed').addEventListener('change', function(e) {
    var wrap = document.getElementById('p-speed-custom-wrap');
    if (e.target.value === 'custom') wrap.classList.remove('hidden');
    else wrap.classList.add('hidden');
  });

  // Unlimited data
  document.getElementById('p-limit-unlim').addEventListener('change', function(e) {
    var valEl = document.getElementById('p-limit-val');
    var unitEl = document.getElementById('p-limit-unit');
    valEl.disabled = e.target.checked;
    unitEl.disabled = e.target.checked;
    if (e.target.checked) valEl.style.opacity = '0.4';
    else valEl.style.opacity = '1';
  });

  function getRouterFromBox() {
    return {
      host: (document.getElementById('um-r-host')?.value || '').trim() || (state.get('router')?.host) || '172.16.0.1',
      port: Number(document.getElementById('um-r-port')?.value) || (state.get('router')?.port) || 8728,
      user: (document.getElementById('um-r-user')?.value || '').trim() || (state.get('router')?.user) || 'admin',
      pass: document.getElementById('um-r-pass')?.value ?? (state.get('router')?.pass) ?? '',
    };
  }

  async function pushProfileToUserMan(profObj, originalName) {
    var routerPayload = getRouterFromBox();
    var customer = (document.getElementById('p-mt-customer')?.value || '').trim() || 'admin';
    var resp = await fetch('/api/mikrotik/userman-save-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        router: routerPayload,
        profile: profObj,
        customer: customer,
        originalName: originalName || null,
      }),
    });
    var res = await resp.json();
    if (!res.ok) throw new Error(res.error || 'فشل حفظ الباقة في السيرفر');
    state.patch({ router: Object.assign({}, state.get('router') || {}, routerPayload) });
    return res;
  }

  var cancelEditBtn = document.getElementById('btn-cancel-edit');
  if (cancelEditBtn) {
    cancelEditBtn.addEventListener('click', function() {
      editingProfileId = null;
      editingOriginalName = null;
      const _t = document.getElementById(activeProfileCtx.targetId); if (_t) { _t.innerHTML = renderProfiles(activeProfileCtx); initProfiles(activeProfileCtx); }
    });
  }

  // Form submit (Add or Edit locally + optional MikroTik UserMan sync)
  document.getElementById('prof-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    var isUnlim = document.getElementById('p-limit-unlim').checked;
    var limitVal = isUnlim ? 0 : Number(document.getElementById('p-limit-val').value);
    var limitUnit = isUnlim ? 'UNLIMITED' : document.getElementById('p-limit-unit').value;

    var speedVal = document.getElementById('p-speed').value;
    if (speedVal === 'custom') {
      speedVal = document.getElementById('p-speed-custom').value.trim() || 'Unlimited';
    }

    var profData = {
      name: document.getElementById('p-name').value.trim(),
      system: document.getElementById('p-system').value,
      price: Number(document.getElementById('p-price').value),
      limitVal: limitVal,
      limitUnit: limitUnit,
      limit: isUnlim ? 'UNLIMITED' : (limitVal + ' ' + limitUnit),
      days: Number(document.getElementById('p-days').value),
      hours: Number(document.getElementById('p-hours').value),
      speed: speedVal,
      shared: Number(document.getElementById('p-shared').value)
    };

    if (!profData.name) return toastError('اسم الباقة مطلوب');

    var profiles = state.get('profiles') || [];
    var prevOriginalName = editingOriginalName;
    if (editingProfileId) {
      var idx = profiles.findIndex(function(p) { return p.id === editingProfileId; });
      if (idx !== -1) {
        profiles[idx] = Object.assign({}, profiles[idx], profData);
      } else {
        profiles.push(Object.assign({ id: 'p_' + Date.now() }, profData));
      }
    } else {
      profiles.push(Object.assign({ id: 'p_' + Date.now() }, profData));
    }

    state.set('profiles', profiles);
    await setSecret('custom_profiles', profiles);

    var syncMt = document.getElementById('p-sync-mt')?.checked;
    if (syncMt && String(profData.system).toLowerCase().includes('userman')) {
      var saveBtn = document.getElementById('btn-save-prof');
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '⏳ جاري الحفظ في السيرفر...'; }
      try {
        var mtRes = await pushProfileToUserMan(profData, prevOriginalName);
        var actText = mtRes.action === 'updated' ? 'تعديل' : 'إضافة';
        toastSuccess('✅ تم ' + actText + ' الباقة في اليوزر منجر (v' + mtRes.version + '): ' + profData.name);
      } catch (mtErr) {
        toastError('حُفظت محلياً، لكن فشل الحفظ في الميكروتك: ' + mtErr.message);
      } finally {
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '💾 حفظ الباقة'; }
      }
    } else {
      toastSuccess(editingProfileId ? '✅ تم تعديل الباقة: ' + profData.name : '✅ تمت إضافة الباقة: ' + profData.name);
    }

    editingProfileId = null;
    editingOriginalName = null;
    const _t = document.getElementById(activeProfileCtx.targetId); if (_t) { _t.innerHTML = renderProfiles(activeProfileCtx); initProfiles(activeProfileCtx); }
  });

  window.editProf = function(pid) {
    var profiles = state.get('profiles') || [];
    var p = profiles.find(function(x) { return x.id === pid; });
    if (!p) return;
    editingProfileId = p.id;
    editingOriginalName = p.name;

    document.getElementById('prof-form-title').textContent = '✏️ تعديل باقة: ' + p.name;
    document.getElementById('btn-cancel-edit').classList.remove('hidden');
    document.getElementById('btn-save-prof').textContent = '💾 حفظ التعديلات (محلي + السيرفر)';

    document.getElementById('p-name').value = p.name || '';
    document.getElementById('p-system').value = p.system || 'UserMan';
    document.getElementById('p-price').value = Number(p.price) || 0;
    document.getElementById('p-days').value = Number(p.days) || 0;
    document.getElementById('p-hours').value = Number(p.hours) || 0;
    document.getElementById('p-shared').value = Number(p.shared) || 1;
    updateTimePreview();

    var isUnlim = p.limit === 'UNLIMITED' || !Number(p.limitVal);
    var unlimChk = document.getElementById('p-limit-unlim');
    var valEl = document.getElementById('p-limit-val');
    var unitEl = document.getElementById('p-limit-unit');
    unlimChk.checked = isUnlim;
    valEl.disabled = isUnlim;
    unitEl.disabled = isUnlim;
    valEl.style.opacity = isUnlim ? '0.4' : '1';
    if (!isUnlim) {
      valEl.value = p.limitVal || 0;
      unitEl.value = p.limitUnit || 'MB';
    }

    var speedSel = document.getElementById('p-speed');
    var customWrap = document.getElementById('p-speed-custom-wrap');
    var customInput = document.getElementById('p-speed-custom');
    var sp = p.speed || 'Unlimited';
    var hasOpt = Array.from(speedSel.options).some(function(o) { return o.value === sp; });
    if (hasOpt) {
      speedSel.value = sp;
      customWrap.classList.add('hidden');
    } else {
      speedSel.value = 'custom';
      customWrap.classList.remove('hidden');
      customInput.value = sp;
    }
    document.getElementById('prof-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  window.syncProfToMikrotik = async function(pid) {
    var profiles = state.get('profiles') || [];
    var p = profiles.find(function(x) { return x.id === pid; });
    if (!p) return;
    try {
      var mtRes = await pushProfileToUserMan(p, null);
      var actText = mtRes.action === 'updated' ? 'تحديث' : 'إضافة';
      toastSuccess('✅ تم ' + actText + ' الباقة "' + p.name + '" داخل اليوزر منجر (v' + mtRes.version + ')');
    } catch (err) {
      toastError('فشل مزامنة الباقة: ' + err.message);
    }
  };

  // Toggle & Fetch User Manager profiles
  var toggleUmBtn = document.getElementById('btn-toggle-um-fetch');
  var umBox = document.getElementById('um-fetch-box');
  if (toggleUmBtn && umBox) {
    toggleUmBtn.addEventListener('click', function() {
      umBox.classList.toggle('hidden');
    });
  }

  var fetchUmBtn = document.getElementById('btn-fetch-userman');
  if (fetchUmBtn) {
    fetchUmBtn.addEventListener('click', async function() {
      var routerPayload = {
        host: (document.getElementById('um-r-host')?.value || '').trim() || '172.16.0.1',
        port: Number(document.getElementById('um-r-port')?.value) || 8728,
        user: (document.getElementById('um-r-user')?.value || '').trim() || 'admin',
        pass: document.getElementById('um-r-pass')?.value || '',
      };
      fetchUmBtn.disabled = true;
      fetchUmBtn.textContent = '⏳ جاري الجلب...';
      try {
        var resp = await fetch('/api/mikrotik/userman-profiles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ router: routerPayload }),
        });
        var res = await resp.json();
        if (!res.ok) {
          toastError('فشل الجلب: ' + (res.error || 'خطأ غير معروف'));
          return;
        }
        state.patch({ router: Object.assign({}, state.get('router') || {}, routerPayload) });
        var fetched = Array.isArray(res.profiles) ? res.profiles : [];
        if (fetched.length === 0) {
          toastError('لم يتم العثور على باقات في User Manager');
          return;
        }
        var profiles = state.get('profiles') || [];
        var added = 0;
        var updated = 0;
        fetched.forEach(function(fp, idx) {
          var existing = profiles.find(function(p) { return p.name === fp.name; });
          if (existing) {
            Object.assign(existing, fp, { id: existing.id, design: existing.design });
            updated++;
          } else {
            profiles.push(Object.assign({ id: 'um_' + Date.now() + '_' + idx }, fp));
            added++;
          }
        });
        state.set('profiles', profiles);
        await setSecret('custom_profiles', profiles);
        toastSuccess('✅ تم جلب ' + fetched.length + ' باقة (جديد: ' + added + '، محدث: ' + updated + ')');
        const _t = document.getElementById(activeProfileCtx.targetId); if (_t) { _t.innerHTML = renderProfiles(activeProfileCtx); initProfiles(activeProfileCtx); }
      } catch (err) {
        toastError('تعذر الاتصال بالراوتر: ' + err.message);
      } finally {
        fetchUmBtn.disabled = false;
        fetchUmBtn.textContent = '⬇ جلب';
      }
    });
  }

  // Generate & Print directly for selected profile
  window.generateForProfile = function(pid) {
    if (typeof activeProfileCtx.onGenerate === 'function') {
      activeProfileCtx.onGenerate(pid);
      return;
    }
    state.set('generatorTargetProfile', pid);
    var nav = document.querySelector('.nav-item[data-tab="generator"]');
    if (nav) nav.click();
  };

  // Design button
  window.designFor = function(pid) {
    state.set('designerTargetProfile', pid);
    var nav = document.querySelector('.nav-item[data-tab="designer"]');
    if (nav) nav.click();
  };

  // Delete
  window.delProf = async function(id) {
    if (!confirm('حذف الباقة؟')) return;
    var profiles = state.get('profiles') || [];
    profiles = profiles.filter(function(p) { return p.id !== id; });
    state.set('profiles', profiles);
    await setSecret('custom_profiles', profiles);
    toastSuccess('تم الحذف');
    const _t = document.getElementById(activeProfileCtx.targetId); if (_t) { _t.innerHTML = renderProfiles(activeProfileCtx); initProfiles(activeProfileCtx); }
  };
}
