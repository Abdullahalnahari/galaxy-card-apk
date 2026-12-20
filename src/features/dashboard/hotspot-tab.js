import { getActiveRouterPayload, formatBytes } from '../router/telemetry-client.js';
import { toastSuccess, toastError } from '../../ui/toast.js';
import { createIcons, icons } from 'lucide';
import { renderProfiles, initProfiles } from '../profiles/profiles-tab.js';
import { renderGenerator, initGenerator } from '../generator/generator-tab.js';
import state from '../../core/state.js';

let hsData = null;
let hsSubTab = 'active'; // active | users | servers | sprofiles | uprofiles | hosts | bindings | cookies
let hsSearch = '';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function callHsApi(path, body = {}) {
  const resp = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ router: getActiveRouterPayload(), ...body }),
  });
  const res = await resp.json();
  if (!res.ok) throw new Error(res.error || 'فشل الاتصال بـ Hotspot');
  return res;
}

export function renderHotspot() {
  return `
    <div class="space-y-4 fade-in">
      <div class="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="font-bold text-base text-purple-300">إدارة Hotspot الشاملة</h3>
          <p class="text-[11px] text-slate-400">السيرفرات، البروفايلات، اليوزرات، المتصلين، الهوست، البايندنج والكوكيز</p>
        </div>
        <button type="button" id="btn-hs-refresh" class="px-3.5 py-2 rounded-xl gemini-btn text-xs font-semibold">🔄 جلب وتحديث من السيرفر</button>
      </div>

      <div class="flex flex-wrap gap-1.5">
        ${[
          ['active', '🟢 المتصلون'],
          ['users', '👥 اليوزرات'],
          ['servers', '🖥 السيرفرات'],
          ['sprofiles', '⚙ سرفر بروفايل'],
          ['manage-profiles', '📦 باقات الهوتسبوت'],
          ['generator', '🎫 توليد وطباعة الكروت'],
          ['uprofiles', '📋 بروفايلات السيرفر'],
          ['hosts', '🌐 الهوست'],
          ['bindings', '🔗 البايندنج'],
          ['cookies', '🍪 الكوكيز'],
        ].map(([id, label]) => `
          <button type="button" data-hs-sub="${id}" class="hs-sub-btn px-3 py-1.5 rounded-xl text-xs font-semibold ${hsSubTab === id ? 'bg-purple-500 text-white' : 'glass-input text-slate-300 hover:bg-white/10'}">${label}</button>
        `).join('')}
      </div>

      <div id="hs-content" class="min-h-[260px]">
        <div class="glass-card rounded-2xl p-8 text-center text-slate-400 text-xs">جاري جلب بيانات Hotspot من الراوتر...</div>
      </div>
    </div>
  `;
}


function switchHsSubTab(subId) {
  hsSubTab = subId;
  document.querySelectorAll('.hs-sub-btn').forEach((b) => {
    b.className = 'hs-sub-btn px-3 py-1.5 rounded-xl text-xs font-semibold ' +
      (b.dataset.hsSub === hsSubTab ? 'bg-purple-500 text-white' : 'glass-input text-slate-300 hover:bg-white/10');
  });
  renderHsSubView();
}

function renderHsSubView() {
  const box = document.getElementById('hs-content');
  if (!box) return;
  if (hsSubTab === 'manage-profiles') {
    const opts = {
      mode: 'hotspot',
      targetId: 'hs-content',
      onGenerate: (pid) => {
        state.set('generatorTargetProfile', pid);
        switchHsSubTab('generator');
      },
    };
    box.innerHTML = renderProfiles(opts);
    createIcons({ icons });
    initProfiles(opts);
    return;
  }
  if (hsSubTab === 'generator') {
    box.innerHTML = renderGenerator({ mode: 'hotspot' });
    createIcons({ icons });
    initGenerator();
    return;
  }
  if (!hsData) {
    box.innerHTML = '<div class="glass-card rounded-2xl p-8 text-center text-slate-400 text-xs">اضغط "جلب وتحديث من السيرفر" لتحميل البيانات.</div>';
    return;
  }

  if (hsSubTab === 'active') {
    const list = hsData.active || [];
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-4 overflow-x-auto">
        <h4 class="font-bold text-sm mb-3">المتصلون الآن (${list.length})</h4>
        <table class="w-full text-xs text-right min-w-[700px]">
          <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-2">المستخدم</th><th class="py-2 px-2">IP</th><th class="py-2 px-2">MAC</th><th class="py-2 px-2">المدة</th><th class="py-2 px-2">المتبقي</th><th class="py-2 px-2">الاستهلاك</th><th class="py-2 px-2">إجراء</th></tr></thead>
          <tbody class="divide-y divide-white/5">
            ${list.map((a) => `
              <tr>
                <td class="py-2 px-2 font-mono text-cyan-300 font-bold">${esc(a.user)}</td>
                <td class="py-2 px-2 font-mono" dir="ltr">${esc(a.address)}</td>
                <td class="py-2 px-2 font-mono text-slate-400" dir="ltr">${esc(a['mac-address'])}</td>
                <td class="py-2 px-2 font-mono text-emerald-400">${esc(a.uptime)}</td>
                <td class="py-2 px-2 font-mono">${esc(a['session-time-left'] || '∞')}</td>
                <td class="py-2 px-2 font-mono text-purple-300" dir="ltr">${formatBytes((Number(a['bytes-in']) || 0) + (Number(a['bytes-out']) || 0))}</td>
                <td class="py-2 px-2"><button data-hs-act="kick-active" data-id="${esc(a.id)}" class="hs-act-btn px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">فصل</button></td>
              </tr>
            `).join('') || '<tr><td colspan="7" class="py-8 text-center text-slate-500">لا يوجد متصلون حالياً</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  } else if (hsSubTab === 'users') {
    const list = (hsData.users || []).filter((u) => !hsSearch || u.name.toLowerCase().includes(hsSearch.toLowerCase()) || (u.profile || '').toLowerCase().includes(hsSearch.toLowerCase()));
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-4 space-y-3 overflow-x-auto">
        <div class="flex flex-wrap justify-between items-center gap-2">
          <input id="hs-search" type="text" value="${esc(hsSearch)}" placeholder="بحث باليوزر أو البروفايل..." class="px-3 py-1.5 rounded-lg glass-input text-xs w-56" />
          <button data-hs-act="cleanup-expired-users" class="hs-act-btn px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-xs">🧹 حذف المعطلين</button>
        </div>
        <table class="w-full text-xs text-right min-w-[740px]">
          <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-2">المستخدم</th><th class="py-2 px-2">المرور</th><th class="py-2 px-2">البروفايل</th><th class="py-2 px-2">الوقت</th><th class="py-2 px-2">الاستهلاك</th><th class="py-2 px-2">الحالة</th><th class="py-2 px-2">إجراءات</th></tr></thead>
          <tbody class="divide-y divide-white/5">
            ${list.slice(0, 200).map((u) => `
              <tr>
                <td class="py-2 px-2 font-mono text-cyan-300 font-bold">${esc(u.name)}</td>
                <td class="py-2 px-2 font-mono">${esc(u.password || '—')}</td>
                <td class="py-2 px-2">${esc(u.profile || 'default')}</td>
                <td class="py-2 px-2 font-mono">${esc(u.uptime || '0s')}</td>
                <td class="py-2 px-2 font-mono" dir="ltr">${formatBytes((Number(u['bytes-in']) || 0) + (Number(u['bytes-out']) || 0))}</td>
                <td class="py-2 px-2">${u.disabled === 'true' ? '<span class="text-rose-400">معطل</span>' : '<span class="text-emerald-400">مفعل</span>'}</td>
                <td class="py-2 px-2 flex gap-1">
                  <button data-hs-act="reset-user" data-id="${esc(u.id)}" class="hs-act-btn px-2 py-1 rounded bg-cyan-500/20 text-cyan-300 text-[10px]">🔄 تصفير</button>
                  <button data-hs-act="edit-user" data-id="${esc(u.id)}" data-pass="${esc(u.password)}" data-prof="${esc(u.profile)}" data-comment="${esc(u.comment)}" class="hs-act-btn px-2 py-1 rounded bg-blue-500/20 text-blue-300 text-[10px]">✏️</button>
                  <button data-hs-act="toggle-user" data-id="${esc(u.id)}" class="hs-act-btn px-2 py-1 rounded bg-amber-500/20 text-amber-300 text-[10px]">${u.disabled === 'true' ? '▶' : '⏸'}</button>
                  <button data-hs-act="delete-user" data-id="${esc(u.id)}" class="hs-act-btn px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">🗑</button>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="7" class="py-6 text-center text-slate-500">لا توجد يوزرات</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  } else if (hsSubTab === 'servers') {
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-4 overflow-x-auto">
        <h4 class="font-bold text-sm mb-3">سيرفرات Hotspot (${(hsData.servers || []).length})</h4>
        <table class="w-full text-xs text-right">
          <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-3">الاسم</th><th class="py-2 px-3">المنفذ (Interface)</th><th class="py-2 px-3">Address Pool</th><th class="py-2 px-3">Server Profile</th><th class="py-2 px-3">Idle Timeout</th><th class="py-2 px-3">الحالة</th></tr></thead>
          <tbody class="divide-y divide-white/5">
            ${(hsData.servers || []).map((sv) => `<tr><td class="py-2 px-3 font-bold text-cyan-300">${esc(sv.name)}</td><td class="py-2 px-3 font-mono">${esc(sv.interface)}</td><td class="py-2 px-3 font-mono">${esc(sv['address-pool'] || 'none')}</td><td class="py-2 px-3">${esc(sv.profile)}</td><td class="py-2 px-3 font-mono">${esc(sv['idle-timeout'] || 'none')}</td><td class="py-2 px-3">${sv.disabled === 'true' ? '<span class="text-rose-400">معطل</span>' : '<span class="text-emerald-400">يعمل</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="py-6 text-center text-slate-500">لا توجد سيرفرات</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  } else if (hsSubTab === 'sprofiles') {
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-4 overflow-x-auto">
        <h4 class="font-bold text-sm mb-3">سرفر بروفايل (Server Profiles)</h4>
        <table class="w-full text-xs text-right">
          <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-3">الاسم</th><th class="py-2 px-3">Hotspot IP</th><th class="py-2 px-3">DNS Name</th><th class="py-2 px-3">HTML Dir</th><th class="py-2 px-3">طرق الدخول (Login By)</th></tr></thead>
          <tbody class="divide-y divide-white/5">
            ${(hsData.serverProfiles || []).map((sp) => `<tr><td class="py-2 px-3 font-bold text-cyan-300">${esc(sp.name)}</td><td class="py-2 px-3 font-mono" dir="ltr">${esc(sp['hotspot-address'] || '—')}</td><td class="py-2 px-3 font-mono" dir="ltr">${esc(sp['dns-name'] || '—')}</td><td class="py-2 px-3 font-mono">${esc(sp['html-directory'] || 'hotspot')}</td><td class="py-2 px-3 font-mono text-[10px]">${esc(sp['login-by'] || '—')}</td></tr>`).join('') || '<tr><td colspan="6" class="py-6 text-center text-slate-500">لا توجد بيانات</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  } else if (hsSubTab === 'uprofiles') {
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-4 overflow-x-auto">
        <h4 class="font-bold text-sm mb-3">بروفايلات اليوزرات (User Profiles)</h4>
        <table class="w-full text-xs text-right">
          <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-3">الاسم</th><th class="py-2 px-3">الأجهزة (Shared)</th><th class="py-2 px-3">السرعة (Rate Limit)</th><th class="py-2 px-3">Session Timeout</th><th class="py-2 px-3">Keepalive</th><th class="py-2 px-3">إجراءات</th></tr></thead>
          <tbody class="divide-y divide-white/5">
            ${(hsData.userProfiles || []).map((up) => `<tr><td class="py-2 px-3 font-bold text-cyan-300">${esc(up.name)}</td><td class="py-2 px-3">${esc(up['shared-users'] || '1')}</td><td class="py-2 px-3 font-mono" dir="ltr">${esc(up['rate-limit'] || 'Unlimited')}</td><td class="py-2 px-3 font-mono">${esc(up['session-timeout'] || 'none')}</td><td class="py-2 px-3 font-mono">${esc(up['keepalive-timeout'] || '—')}</td><td class="py-2 px-3"><button data-hs-act="edit-user-profile" data-id="${esc(up.id)}" data-name="${esc(up.name)}" data-shared="${esc(up['shared-users'] || '1')}" data-rate="${esc(up['rate-limit'] || '')}" data-session="${esc(up['session-timeout'] || '')}" data-keepalive="${esc(up['keepalive-timeout'] || '')}" class="hs-act-btn px-2 py-1 rounded bg-blue-500/20 text-blue-300 text-[10px]">✏️ تعديل</button></td></tr>`).join('') || '<tr><td colspan="6" class="py-6 text-center text-slate-500">لا توجد بيانات</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  } else if (hsSubTab === 'hosts') {
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-4 overflow-x-auto">
        <h4 class="font-bold text-sm mb-3">الأجهزة المتصلة بالشبكة - Hosts (${(hsData.hosts || []).length})</h4>
        <table class="w-full text-xs text-right min-w-[700px]">
          <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-2">MAC Address</th><th class="py-2 px-2">IP Address</th><th class="py-2 px-2">To Address</th><th class="py-2 px-2">الحالة</th><th class="py-2 px-2">Idle Time</th><th class="py-2 px-2">إجراءات</th></tr></thead>
          <tbody class="divide-y divide-white/5">
            ${(hsData.hosts || []).slice(0, 200).map((ho) => `
              <tr>
                <td class="py-2 px-2 font-mono text-cyan-300" dir="ltr">${esc(ho['mac-address'])}</td>
                <td class="py-2 px-2 font-mono" dir="ltr">${esc(ho.address)}</td>
                <td class="py-2 px-2 font-mono" dir="ltr">${esc(ho['to-address'])}</td>
                <td class="py-2 px-2">${ho.bypassed === 'true' ? '<span class="text-emerald-400">Bypassed</span>' : (ho.authorized === 'true' ? '<span class="text-blue-400">Authorized</span>' : '<span class="text-slate-400">Dynamic</span>')}</td>
                <td class="py-2 px-2 font-mono">${esc(ho['idle-time'] || '0s')}</td>
                <td class="py-2 px-2 flex gap-1">
                  <button data-hs-act="host-bypass" data-mac="${esc(ho['mac-address'])}" data-ip="${esc(ho.address)}" class="hs-act-btn px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">✓ Bypass</button>
                  <button data-hs-act="host-block" data-mac="${esc(ho['mac-address'])}" data-ip="${esc(ho.address)}" class="hs-act-btn px-2 py-1 rounded bg-amber-500/20 text-amber-300 text-[10px]">⛔ Block</button>
                  <button data-hs-act="delete-host" data-id="${esc(ho.id)}" class="hs-act-btn px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">🗑</button>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="py-8 text-center text-slate-500">لا توجد أجهزة في Hosts</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  } else if (hsSubTab === 'bindings') {
    box.innerHTML = `
      <div class="space-y-4">
        <form id="hs-bind-form" class="glass-card rounded-2xl p-4 grid grid-cols-2 md:grid-cols-5 gap-2">
          <input id="hb-mac" type="text" placeholder="MAC (AA:BB:CC:11:22:33)" dir="ltr" class="px-2.5 py-1.5 rounded-lg glass-input text-xs font-mono text-left" />
          <input id="hb-ip" type="text" placeholder="IP (اختياري)" dir="ltr" class="px-2.5 py-1.5 rounded-lg glass-input text-xs font-mono text-left" />
          <select id="hb-type" class="px-2.5 py-1.5 rounded-lg glass-input text-xs">
            <option value="bypassed">Bypassed (فتح مباشر)</option>
            <option value="blocked">Blocked (حظر)</option>
            <option value="regular">Regular (عادي)</option>
          </select>
          <input id="hb-comment" type="text" placeholder="اسم الجهاز / ملاحظة" class="px-2.5 py-1.5 rounded-lg glass-input text-xs" />
          <button type="submit" class="px-3 py-1.5 rounded-lg gemini-btn text-xs font-semibold">➕ إضافة Binding</button>
        </form>
        <div class="glass-card rounded-2xl p-4 overflow-x-auto">
          <table class="w-full text-xs text-right">
            <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-3">MAC</th><th class="py-2 px-3">IP</th><th class="py-2 px-3">النوع</th><th class="py-2 px-3">التعليق</th><th class="py-2 px-3">حذف</th></tr></thead>
            <tbody class="divide-y divide-white/5">
              ${(hsData.bindings || []).map((b) => `
                <tr>
                  <td class="py-2 px-3 font-mono text-cyan-300" dir="ltr">${esc(b['mac-address'] || '—')}</td>
                  <td class="py-2 px-3 font-mono" dir="ltr">${esc(b.address || '—')}</td>
                  <td class="py-2 px-3">${b.type === 'bypassed' ? '<span class="text-emerald-400">bypassed</span>' : (b.type === 'blocked' ? '<span class="text-rose-400">blocked</span>' : esc(b.type))}</td>
                  <td class="py-2 px-3">${esc(b.comment || '—')}</td>
                  <td class="py-2 px-3"><button data-hs-act="delete-binding" data-id="${esc(b.id)}" class="hs-act-btn px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">🗑</button></td>
                </tr>
              `).join('') || '<tr><td colspan="5" class="py-6 text-center text-slate-500">لا توجد قيود Binding</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (hsSubTab === 'cookies') {
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-4 overflow-x-auto">
        <h4 class="font-bold text-sm mb-3">كوكيز الهوتسبوت - Cookies (${(hsData.cookies || []).length})</h4>
        <table class="w-full text-xs text-right">
          <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-3">المستخدم</th><th class="py-2 px-3">MAC</th><th class="py-2 px-3">الانتهاء خلال</th><th class="py-2 px-3">حذف</th></tr></thead>
          <tbody class="divide-y divide-white/5">
            ${(hsData.cookies || []).map((c) => `
              <tr>
                <td class="py-2 px-3 font-mono text-cyan-300">${esc(c.user)}</td>
                <td class="py-2 px-3 font-mono" dir="ltr">${esc(c['mac-address'])}</td>
                <td class="py-2 px-3 font-mono">${esc(c['expires-in'] || '—')}</td>
                <td class="py-2 px-3"><button data-hs-act="delete-cookie" data-id="${esc(c.id)}" class="hs-act-btn px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">🗑</button></td>
              </tr>
            `).join('') || '<tr><td colspan="4" class="py-6 text-center text-slate-500">لا توجد كوكيز محفوظة</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  bindHsDynamicHandlers();
}

function bindHsDynamicHandlers() {
  document.getElementById('hs-search')?.addEventListener('input', (e) => { hsSearch = e.target.value; renderHsSubView(); });

  document.getElementById('hs-bind-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mac = document.getElementById('hb-mac').value.trim();
    const address = document.getElementById('hb-ip').value.trim();
    const type = document.getElementById('hb-type').value;
    const comment = document.getElementById('hb-comment').value.trim();
    if (!mac && !address) return toastError('أدخل MAC أو IP على الأقل');
    try {
      await callHsApi('/api/mikrotik/hotspot-action', { action: 'add-binding', data: { mac, address, type, comment } });
      toastSuccess('تمت إضافة IP Binding');
      await refreshHs();
    } catch (err) {
      toastError(err.message);
    }
  });

  document.querySelectorAll('.hs-act-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.hsAct;
      const id = btn.dataset.id;
      let payload = { action, id, data: {} };

      if (action === 'delete-user' && !confirm('حذف هذا اليوزر من الهوتسبوت؟')) return;
      if (action === 'cleanup-expired-users' && !confirm('حذف جميع اليوزرات المعطلة؟')) return;

      if (action === 'host-bypass' || action === 'host-block') {
        payload.action = 'add-binding';
        payload.data = { mac: btn.dataset.mac, address: btn.dataset.ip, type: action === 'host-bypass' ? 'bypassed' : 'blocked', comment: 'من Hosts' };
      } else if (action === 'edit-user-profile') {
        const shared = prompt('عدد الأجهزة المسموح (shared-users) لـ ' + (btn.dataset.name || '') + ':', btn.dataset.shared || '1');
        if (shared === null) return;
        const rate = prompt('السرعة (rate-limit مثال 2M/1M أو اتركه فارغاً):', btn.dataset.rate || '');
        if (rate === null) return;
        const session = prompt('مدة الجلسة (session-timeout مثال 1d أو none):', btn.dataset.session || '');
        if (session === null) return;
        const keepalive = prompt('Keepalive Timeout (مثال 00:02:00):', btn.dataset.keepalive || '');
        if (keepalive === null) return;
        payload.data = { shared, rate, session, keepalive };
      } else if (action === 'edit-user') {
        const password = prompt('كلمة المرور:', btn.dataset.pass || '');
        if (password === null) return;
        const profile = prompt('اسم البروفايل:', btn.dataset.prof || '');
        if (profile === null) return;
        const comment = prompt('الملاحظة:', btn.dataset.comment || '');
        if (comment === null) return;
        payload.data = { password, profile, comment };
      }

      btn.disabled = true;
      try {
        const res = await callHsApi('/api/mikrotik/hotspot-action', payload);
        toastSuccess(res.removed !== undefined ? `تم حذف ${res.removed} مستخدم معطل` : 'تم التنفيذ بنجاح');
        await refreshHs();
      } catch (err) {
        toastError(err.message);
        btn.disabled = false;
      }
    });
  });
}

async function refreshHs() {
  const btn = document.getElementById('btn-hs-refresh');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ جاري الجلب...'; }
  try {
    hsData = await callHsApi('/api/mikrotik/hotspot-full');
    renderHsSubView();
  } catch (err) {
    const box = document.getElementById('hs-content');
    if (box) box.innerHTML = `<div class="glass-card rounded-2xl p-6 text-center text-rose-400 text-xs">⚠ ${esc(err.message)}</div>`;
    toastError(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 جلب وتحديث من السيرفر'; }
  }
}

export async function initHotspot() {
  document.getElementById('btn-hs-refresh')?.addEventListener('click', refreshHs);
  document.querySelectorAll('.hs-sub-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchHsSubTab(btn.dataset.hsSub));
  });
  await refreshHs();
}
