#!/bin/bash
echo "═══════════════════════════════════════════════"
echo "  📦 إعادة بناء الباقات على نمط User Manager"
echo "═══════════════════════════════════════════════"

# ═══════════════════════════════════════════════════
# 1. generator-logic.js — RSC صحيح لكلا النظامين
# ═══════════════════════════════════════════════════
cat > src/features/generator/generator-logic.js << 'GL_JS_END'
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
      if (b < limit && out.length < len) out.push(chars[b % chars.length]);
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

function pad2(n) { return String(n).padStart(2, '0'); }

/**
 * يبني سكربت RouterOS كامل مع الوقت والحجم والسرعة
 * @param {Array} cards
 * @param {Object} profile
 */
export function buildRsc(cards, profile) {
  const days = Math.max(0, Number(profile.days) || 0);
  const hours = Math.max(0, Number(profile.hours) || 0);
  const totalHours = days * 24 + hours;

  const limitVal = Number(profile.limitVal) || 0;
  const limitUnit = profile.limitUnit || 'MB';
  const isUnlimitedData = profile.limit === 'UNLIMITED' || limitVal <= 0;

  const speed = profile.speed || '';
  const hasRateLimit = speed && speed !== 'Unlimited' && speed !== '';

  const shared = Math.max(1, Number(profile.shared) || 1);
  const price = Math.max(0, Number(profile.price) || 0);
  const pname = String(profile.name || 'galaxy').trim().replace(/"/g, '');
  const system = profile.system || 'Hotspot';

  // RouterOS time: "3d03:00:00" أو "03:00:00"
  let timeStr = '';
  if (totalHours > 0) {
    if (days > 0) timeStr = days + 'd' + pad2(hours) + ':00:00';
    else timeStr = pad2(hours) + ':00:00';
  }

  // Data in bytes
  let transferBytes = 0;
  let bytesStr = '';
  if (!isUnlimitedData) {
    transferBytes = limitUnit === 'GB' ? limitVal * 1024 * 1024 * 1024 : limitVal * 1024 * 1024;
    bytesStr = limitUnit === 'GB' ? limitVal + 'G' : limitVal + 'M';
  }

  // Rate
  let rx = null, tx = null;
  if (hasRateLimit) {
    const parts = String(speed).split('/');
    rx = parts[0].trim();
    tx = (parts[1] || parts[0]).trim();
  }

  // ═══════════════ HEADER ═══════════════
  let s = '';
  s += '# ═══════════════════════════════════════════════════════\n';
  s += '#  Galaxy Card Generator — RouterOS Script\n';
  s += '# ═══════════════════════════════════════════════════════\n';
  s += '#  Profile Name:  ' + pname + '\n';
  s += '#  System:        ' + system + '\n';
  s += '#  Price:         ' + price + ' SAR\n';
  s += '#  Validity:      ' + (timeStr || 'Unlimited') + ' (' + totalHours + ' hours)\n';
  s += '#  Data Limit:    ' + (isUnlimitedData ? 'Unlimited' : bytesStr + ' (' + transferBytes + ' bytes)') + '\n';
  s += '#  Speed:         ' + (hasRateLimit ? speed : 'Unlimited') + '\n';
  s += '#  Shared Users:  ' + shared + '\n';
  s += '#  Cards Count:   ' + cards.length + '\n';
  s += '#  Generated:     ' + new Date().toISOString() + '\n';
  s += '# ═══════════════════════════════════════════════════════\n\n';

  // ═══════════════ HOTSPOT ═══════════════
  if (system === 'Hotspot' || system === 'Hotspot + UserMan') {
    s += '# ══════════════════════════════════════════\n';
    s += '#  HOTSPOT SECTION\n';
    s += '# ══════════════════════════════════════════\n\n';

    s += '# 1) Create/Update Hotspot User Profile\n';
    s += ':if ([:len [/ip hotspot user profile find name="' + pname + '"]] = 0) do={\n';
    s += '  /ip hotspot user profile add \\\n';
    s += '    name="' + pname + '" \\\n';
    if (hasRateLimit) s += '    rate-limit="' + speed + '" \\\n';
    s += '    shared-users=' + shared + '\n';
    s += '} else={\n';
    s += '  /ip hotspot user profile set [find name="' + pname + '"] \\\n';
    if (hasRateLimit) s += '    rate-limit="' + speed + '" \\\n';
    else s += '    !rate-limit \\\n';
    s += '    shared-users=' + shared + '\n';
    s += '}\n\n';

    s += '# 2) Add ' + cards.length + ' Hotspot Users\n';
    s += '#    limit-uptime = الوقت     limit-bytes-total = الحجم\n';
    cards.forEach(function(c) {
      s += '/ip hotspot user add \\\n';
      s += '  name="' + c.username + '" \\\n';
      s += '  password="' + (c.password || '') + '" \\\n';
      s += '  profile="' + pname + '"';
      if (timeStr) s += ' \\\n  limit-uptime=' + timeStr;
      if (bytesStr) s += ' \\\n  limit-bytes-total=' + bytesStr;
      s += ' \\\n  comment="galaxy-card"\n';
    });
    s += '\n';
  }

  // ═══════════════ USER MANAGER ═══════════════
  if (system === 'UserMan' || system === 'Hotspot + UserMan') {
    const limName = 'lim-' + pname.replace(/[^a-zA-Z0-9-]/g, '-');
    const hasLimitation = transferBytes > 0 || rx || tx;

    s += '# ══════════════════════════════════════════\n';
    s += '#  USER MANAGER SECTION\n';
    s += '# ══════════════════════════════════════════\n\n';

    let step = 1;

    if (hasLimitation) {
      s += '# ' + step + ') Profile-Limitation (الحجم + السرعة)\n';
      step++;
      s += ':if ([:len [/tool user-manager profile-limitation find name="' + limName + '"]] = 0) do={\n';
      s += '  /tool user-manager profile-limitation add \\\n';
      s += '    name="' + limName + '"';
      if (transferBytes > 0) s += ' \\\n    transfer-limit=' + transferBytes;
      if (rx) s += ' \\\n    rate-limit-rx=' + rx;
      if (tx) s += ' \\\n    rate-limit-tx=' + tx;
      s += '\n';
      s += '} else={\n';
      s += '  /tool user-manager profile-limitation set [find name="' + limName + '"]';
      if (transferBytes > 0) s += ' \\\n    transfer-limit=' + transferBytes;
      else s += ' \\\n    transfer-limit=0';
      if (rx) s += ' \\\n    rate-limit-rx=' + rx;
      if (tx) s += ' \\\n    rate-limit-tx=' + tx;
      s += '\n';
      s += '}\n\n';
    }

    s += '# ' + step + ') User Manager Profile (الوقت + السعر)\n';
    step++;
    s += ':if ([:len [/tool user-manager profile find name="' + pname + '"]] = 0) do={\n';
    s += '  /tool user-manager profile add \\\n';
    s += '    name="' + pname + '" \\\n';
    s += '    name-for-users="' + pname + '"';
    if (timeStr) s += ' \\\n    validity=' + timeStr;
    s += ' \\\n    price=' + price;
    if (hasLimitation) s += ' \\\n    profile-limitation="' + limName + '"';
    s += '\n';
    s += '} else={\n';
    s += '  /tool user-manager profile set [find name="' + pname + '"]';
    if (timeStr) s += ' \\\n    validity=' + timeStr;
    s += ' \\\n    price=' + price;
    if (hasLimitation) s += ' \\\n    profile-limitation="' + limName + '"';
    s += '\n';
    s += '}\n\n';

    s += '# ' + step + ') Add ' + cards.length + ' User Manager Users\n';
    cards.forEach(function(c) {
      s += '/tool user-manager user add \\\n';
      s += '  username="' + c.username + '" \\\n';
      s += '  password="' + (c.password || '') + '" \\\n';
      s += '  customer=admin \\\n';
      s += '  profile="' + pname + '" \\\n';
      s += '  comment="galaxy-card"\n';
    });
    s += '\n';
  }

  s += '# ═══════════════════════════════════════════════════════\n';
  s += '#  END OF SCRIPT\n';
  s += '#  الصق في Terminal: /system script add name=rsc-editor source="..."\n';
  s += '#  أو مباشرة: الصق كل الأوامر في الطرفية\n';
  s += '# ═══════════════════════════════════════════════════════\n';

  return s;
}

export function buildCsv(cards, profile) {
  const days = Number(profile.days) || 0;
  const hours = Number(profile.hours) || 0;
  const totalHours = days * 24 + hours;
  let bytesStr = 'Unlimited';
  if (profile.limit !== 'UNLIMITED' && Number(profile.limitVal) > 0) {
    bytesStr = profile.limitVal + ' ' + (profile.limitUnit || 'MB');
  }

  let csv = 'Username,Password,Profile,System,Price,Validity,DataLimit,Speed,Shared\n';
  cards.forEach(function(c) {
    csv += '"' + c.username + '","' + (c.password || '') + '","' + profile.name + '","' + (profile.system || '') + '","' + (profile.price || 0) + '","' + days + 'd ' + hours + 'h (' + totalHours + 'h)","' + bytesStr + '","' + (profile.speed || 'Unlimited') + '","' + (profile.shared || 1) + '"\n';
  });
  return csv;
}
GL_JS_END

# ═══════════════════════════════════════════════════
# 2. profiles-tab.js — واجهة على نمط User Manager
# ═══════════════════════════════════════════════════
cat > src/features/profiles/profiles-tab.js << 'PT_JS_END'
import state from '../../core/state.js';
import { setSecret } from '../../core/storage.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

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

export function renderProfiles() {
  const profiles = state.get('profiles') || [];
  let h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 fade-in">';

  // ═══════════ FORM ═══════════
  h += '<div class="lg:col-span-5 glass-card-strong rounded-2xl p-5">';
  h += '<h3 class="font-bold text-base mb-1 flex items-center gap-2">➕ إضافة باقة (User Manager Style)</h3>';
  h += '<p class="text-[10px] text-slate-400 mb-4">كل باقة تحتوي: وقت + حجم + سرعة + سعر</p>';
  h += '<form id="prof-form" class="space-y-3">';

  // Name
  h += '<div class="grid grid-cols-2 gap-3">';
  h += '<div><label class="block text-xs mb-1 text-slate-400">اسم الباقة <span class="text-rose-400">*</span></label>';
  h += '<input id="p-name" type="text" required placeholder="مثال: 100" class="w-full px-3 py-2 rounded-xl glass-input text-sm" /></div>';
  h += '<div><label class="block text-xs mb-1 text-slate-400">النظام</label>';
  h += '<select id="p-system" class="w-full px-2 py-2 rounded-xl glass-input text-sm">';
  h += '<option value="Hotspot">Hotspot</option>';
  h += '<option value="UserMan">User Manager</option>';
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

  // Save
  h += '<button type="submit" class="w-full py-2.5 rounded-xl text-sm font-semibold gemini-btn mt-2">💾 حفظ الباقة</button>';
  h += '</form></div>';

  // ═══════════ LIST ═══════════
  h += '<div class="lg:col-span-7 glass-card rounded-2xl p-5">';
  h += '<div class="flex justify-between items-center mb-4">';
  h += '<h3 class="font-bold text-base">الباقات المتوفرة (<span id="prof-count">' + profiles.length + '</span>)</h3>';
  h += '</div>';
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
      h += '<div class="flex gap-1.5 mt-3">';
      h += '<button onclick="window.designFor(\'' + p.id + '\')" class="flex-1 py-1.5 rounded-lg bg-purple-500/20 text-purple-300 text-[10px] font-semibold hover:bg-purple-500/30">' + (hasDesign ? '🎨 تعديل التصميم' : '🎨 تصميم الكرت') + '</button>';
      h += '<button onclick="window.delProf(\'' + p.id + '\')" class="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-[10px] hover:bg-rose-500/30" title="حذف">✕</button>';
      h += '</div></div>';
    });
  }
  h += '</div></div></div>';
  return h;
}

export async function initProfiles() {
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

  // Form submit
  document.getElementById('prof-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    var isUnlim = document.getElementById('p-limit-unlim').checked;
    var limitVal = isUnlim ? 0 : Number(document.getElementById('p-limit-val').value);
    var limitUnit = isUnlim ? 'UNLIMITED' : document.getElementById('p-limit-unit').value;

    var speedVal = document.getElementById('p-speed').value;
    if (speedVal === 'custom') {
      speedVal = document.getElementById('p-speed-custom').value.trim() || 'Unlimited';
    }

    var newProf = {
      id: 'p_' + Date.now(),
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

    if (!newProf.name) return toastError('اسم الباقة مطلوب');

    var profiles = state.get('profiles') || [];
    profiles.push(newProf);
    state.set('profiles', profiles);
    await setSecret('custom_profiles', profiles);
    toastSuccess('✅ تمت إضافة الباقة: ' + newProf.name);
    document.getElementById('tab-container').innerHTML = renderProfiles();
    initProfiles();
  });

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
    document.getElementById('tab-container').innerHTML = renderProfiles();
    initProfiles();
  };
}
PT_JS_END

# ═══════════════ تنظيف وتشغيل ═══════════════
echo "🧹 تنظيف..."
find src -type f -name "*.js" -exec sed -i '/^GL_JS_END$/d; /^PT_JS_END$/d; /^PROFILES_V2_END$/d' {} \;

echo "🔍 التحقق:"
grep -q "limit-bytes-total" src/features/generator/generator-logic.js && echo "  ✓ Hotspot data limit" || echo "  ✗"
grep -q "transfer-limit" src/features/generator/generator-logic.js && echo "  ✓ UserMan data limit" || echo "  ✗"
grep -q "validity=" src/features/generator/generator-logic.js && echo "  ✓ UserMan validity" || echo "  ✗"

echo "🔄 التشغيل..."
rm -rf node_modules/.vite
npm run dev
