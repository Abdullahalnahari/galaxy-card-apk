import { getActiveRouterPayload, formatBytes } from '../router/telemetry-client.js';
import { toastSuccess, toastError } from '../../ui/toast.js';
import { createIcons, icons } from 'lucide';
import { renderProfiles, initProfiles } from '../profiles/profiles-tab.js';
import { renderGenerator, initGenerator } from '../generator/generator-tab.js';
import state from '../../core/state.js';
import { setSecret } from '../../core/storage.js';

let umData = null;
let activeSubTab = 'users'; // users | profiles | sessions | reports | maintenance
let userStatusFilter = 'all';
let userSearch = '';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function callUmApi(path, body = {}) {
  const resp = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ router: getActiveRouterPayload(), ...body }),
  });
  const res = await resp.json();
  if (!res.ok) throw new Error(res.error || 'فشل الاتصال بـ User Manager');
  return res;
}

export function renderUserMan() {
  return `
    <div class="space-y-4 fade-in" id="um-root">
      <div class="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="font-bold text-base text-cyan-300">إدارة User Manager الشاملة <span id="um-ver-badge" class="text-[11px] px-2 py-0.5 rounded bg-blue-500/20 text-blue-300">--</span></h3>
          <p class="text-[11px] text-slate-400">اليوزرات، البروفايلات، الجلسات، المبيعات، التقارير، الصيانة والنسخ الاحتياطي</p>
        </div>
        <button type="button" id="btn-um-refresh" class="px-3.5 py-2 rounded-xl gemini-btn text-xs font-semibold">🔄 جلب وتحديث من السيرفر</button>
      </div>

      <div class="flex flex-wrap gap-2">
        ${[
          ['users', '👥 اليوزرات والكروت'],
          ['manage-profiles', '📦 الباقات (إضافة/تعديل/جلب)'],
          ['generator', '🎫 توليد وطباعة الكروت'],
          ['profiles', '📋 بروفايلات السيرفر'],
          ['sessions', '📡 الجلسات والإجمالي'],
          ['reports', '💰 المبيعات والتقارير'],
          ['maintenance', '🛠 الصيانة والنسخ الاحتياطي'],
        ].map(([id, label]) => `
          <button type="button" data-um-sub="${id}" class="um-sub-btn px-3.5 py-2 rounded-xl text-xs font-semibold ${activeSubTab === id ? 'bg-blue-500 text-white' : 'glass-input text-slate-300 hover:bg-white/10'}">${label}</button>
        `).join('')}
      </div>

      <div id="um-content" class="min-h-[260px]">
        <div class="glass-card rounded-2xl p-8 text-center text-slate-400 text-xs">جاري جلب بيانات User Manager من الراوتر...</div>
      </div>
    </div>
  `;
}


function switchUmSubTab(subId) {
  activeSubTab = subId;
  document.querySelectorAll('.um-sub-btn').forEach((b) => {
    b.className = 'um-sub-btn px-3.5 py-2 rounded-xl text-xs font-semibold ' +
      (b.dataset.umSub === activeSubTab ? 'bg-blue-500 text-white' : 'glass-input text-slate-300 hover:bg-white/10');
  });
  renderSubView();
}

function renderSubView() {
  const box = document.getElementById('um-content');
  if (!box) return;
  if (activeSubTab === 'manage-profiles') {
    const opts = {
      mode: 'userman',
      targetId: 'um-content',
      onGenerate: (pid) => {
        state.set('generatorTargetProfile', pid);
        switchUmSubTab('generator');
      },
    };
    box.innerHTML = renderProfiles(opts);
    createIcons({ icons });
    initProfiles(opts);
    return;
  }
  if (activeSubTab === 'generator') {
    box.innerHTML = renderGenerator({ mode: 'userman' });
    createIcons({ icons });
    initGenerator();
    return;
  }
  if (!umData) {
    box.innerHTML = '<div class="glass-card rounded-2xl p-8 text-center text-slate-400 text-xs">اضغط "جلب وتحديث من السيرفر" لتحميل البيانات.</div>';
    return;
  }

  const s = umData.summary || {};
  const verBadge = document.getElementById('um-ver-badge');
  if (verBadge) verBadge.textContent = 'v' + (umData.version || 6);

  if (activeSubTab === 'users') {
    const filtered = (umData.users || []).filter((u) => {
      if (userStatusFilter !== 'all' && u.status !== userStatusFilter) return false;
      if (userSearch) {
        const q = userSearch.toLowerCase();
        return u.username.toLowerCase().includes(q) || u.profile.toLowerCase().includes(q) || u.comment.toLowerCase().includes(q);
      }
      return true;
    });

    const profOpts = (umData.profiles || []).map((p) => `<option value="${esc(p.name)}">${esc(p.name)} (${p.price} ريال)</option>`).join('');
    const badgeMap = {
      available: '<span class="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-300">متاح</span>',
      used: '<span class="px-2 py-0.5 rounded-full text-[10px] bg-cyan-500/20 text-cyan-300">مستخدم</span>',
      expired: '<span class="px-2 py-0.5 rounded-full text-[10px] bg-rose-500/20 text-rose-300">منتهي</span>',
      disabled: '<span class="px-2 py-0.5 rounded-full text-[10px] bg-slate-500/30 text-slate-300">معطل</span>',
    };

    box.innerHTML = `
      <div class="space-y-4">
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div class="glass-card p-3 rounded-xl text-center"><div class="text-[10px] text-slate-400">إجمالي اليوزرات</div><div class="text-lg font-bold">${s.totalUsers || 0}</div></div>
          <div class="glass-card p-3 rounded-xl text-center"><div class="text-[10px] text-emerald-400">متاح (جديد)</div><div class="text-lg font-bold text-emerald-400">${s.availableUsers || 0}</div></div>
          <div class="glass-card p-3 rounded-xl text-center"><div class="text-[10px] text-cyan-400">قيد الاستخدام</div><div class="text-lg font-bold text-cyan-400">${s.usedUsers || 0}</div></div>
          <div class="glass-card p-3 rounded-xl text-center"><div class="text-[10px] text-rose-400">منتهي / معطل</div><div class="text-lg font-bold text-rose-400">${s.expiredUsers || 0}</div></div>
        </div>

        <div class="glass-card rounded-2xl p-4 space-y-3 overflow-x-auto">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-2">
              <input id="um-search" type="text" value="${esc(userSearch)}" placeholder="بحث باليوزر أو الباقة..." class="px-3 py-1.5 rounded-lg glass-input text-xs w-48" />
              <select id="um-status-filter" class="px-2.5 py-1.5 rounded-lg glass-input text-xs">
                <option value="all" ${userStatusFilter === 'all' ? 'selected' : ''}>كل الحالات</option>
                <option value="available" ${userStatusFilter === 'available' ? 'selected' : ''}>متاح</option>
                <option value="used" ${userStatusFilter === 'used' ? 'selected' : ''}>مستخدم</option>
                <option value="expired" ${userStatusFilter === 'expired' ? 'selected' : ''}>منتهي</option>
                <option value="disabled" ${userStatusFilter === 'disabled' ? 'selected' : ''}>معطل</option>
              </select>
            </div>
            <div class="flex items-center gap-2 text-xs">
              <span class="text-slate-400">باقة التجديد:</span>
              <select id="um-renew-prof" class="px-2.5 py-1.5 rounded-lg glass-input text-xs">${profOpts || '<option value="">لا توجد باقات</option>'}</select>
            </div>
          </div>

          <table class="w-full text-xs text-right min-w-[760px]">
            <thead class="border-b border-white/10 text-slate-400">
              <tr><th class="py-2 px-2">المستخدم</th><th class="py-2 px-2">المرور</th><th class="py-2 px-2">الباقة</th><th class="py-2 px-2">الحالة</th><th class="py-2 px-2">الوقت</th><th class="py-2 px-2">الاستهلاك</th><th class="py-2 px-2">إجراءات</th></tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              ${filtered.slice(0, 200).map((u) => `
                <tr class="hover:bg-white/5">
                  <td class="py-2 px-2 font-mono text-cyan-300 font-bold">${esc(u.username)}</td>
                  <td class="py-2 px-2 font-mono text-slate-300">${esc(u.password || '—')}</td>
                  <td class="py-2 px-2">${esc(u.profile)}</td>
                  <td class="py-2 px-2">${badgeMap[u.status] || badgeMap.available}</td>
                  <td class="py-2 px-2 font-mono">${esc(u.uptime)}</td>
                  <td class="py-2 px-2 font-mono text-purple-300" dir="ltr">${formatBytes(u.totalBytes)}</td>
                  <td class="py-2 px-2">
                    <div class="flex flex-wrap gap-1">
                      <button data-um-act="renew" data-id="${esc(u.id)}" data-user="${esc(u.username)}" class="um-act-btn px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px]" title="إضافة رصيد / تجديد بالباقة المختارة">➕ رصيد</button>
                      <button data-um-act="reset" data-id="${esc(u.id)}" class="um-act-btn px-2 py-1 rounded bg-cyan-500/20 text-cyan-300 text-[10px]" title="تصفير العدادات">🔄 تصفير</button>
                      <button data-um-act="edit" data-id="${esc(u.id)}" data-pass="${esc(u.password)}" data-shared="${esc(u.sharedUsers)}" data-comment="${esc(u.comment)}" class="um-act-btn px-2 py-1 rounded bg-blue-500/20 text-blue-300 text-[10px]">✏️</button>
                      <button data-um-act="toggle" data-id="${esc(u.id)}" class="um-act-btn px-2 py-1 rounded bg-amber-500/20 text-amber-300 text-[10px]">${u.disabled ? '▶' : '⏸'}</button>
                      <button data-um-act="delete" data-id="${esc(u.id)}" class="um-act-btn px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">🗑</button>
                    </div>
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="7" class="py-8 text-center text-slate-500">لا توجد نتائج</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (activeSubTab === 'profiles') {
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-4 overflow-x-auto">
        <h4 class="font-bold text-sm mb-3">البروفايلات والقيود داخل User Manager (${(umData.profiles || []).length})</h4>
        <table class="w-full text-xs text-right min-w-[680px]">
          <thead class="border-b border-white/10 text-slate-400">
            <tr><th class="py-2 px-3">الباقة</th><th class="py-2 px-3">السعر</th><th class="py-2 px-3">الصلاحية</th><th class="py-2 px-3">الأجهزة</th><th class="py-2 px-3">حد الوقت</th><th class="py-2 px-3">حد الحجم</th><th class="py-2 px-3">السرعة Rx/Tx</th><th class="py-2 px-3">إجراءات</th></tr>
          </thead>
          <tbody class="divide-y divide-white/5">
            ${(umData.profiles || []).map((p) => `
              <tr>
                <td class="py-2 px-3 font-bold text-cyan-300">${esc(p.name)}</td>
                <td class="py-2 px-3 text-emerald-300">${p.price} ريال</td>
                <td class="py-2 px-3 font-mono">${esc(p.validity)}</td>
                <td class="py-2 px-3">${esc(p.shared)}</td>
                <td class="py-2 px-3 font-mono">${esc(p.uptimeLimit)}</td>
                <td class="py-2 px-3 font-mono">${p.transferLimit !== '—' ? formatBytes(p.transferLimit) : '—'}</td>
                <td class="py-2 px-3 font-mono" dir="ltr">${esc(p.rx)} / ${esc(p.tx)}</td>
                <td class="py-2 px-3">
                  <div class="flex flex-wrap gap-1">
                    <button type="button" data-um-prof-edit="${esc(p.name)}" class="px-2 py-1 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">✏️ تعديل وتصدير</button>
                    <button type="button" data-um-prof-gen="${esc(p.name)}" class="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">🖨 توليد كروت</button>
                  </div>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="8" class="py-6 text-center text-slate-500">لا توجد بروفايلات</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  } else if (activeSubTab === 'sessions') {
    box.innerHTML = `
      <div class="space-y-4">
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div class="glass-card p-3 rounded-xl text-center"><div class="text-[10px] text-slate-400">إجمالي الجلسات</div><div class="text-lg font-bold">${s.totalSessions || 0}</div></div>
          <div class="glass-card p-3 rounded-xl text-center"><div class="text-[10px] text-emerald-400">الجلسات النشطة الآن</div><div class="text-lg font-bold text-emerald-400">${s.activeSessions || 0}</div></div>
          <div class="glass-card p-3 rounded-xl text-center"><div class="text-[10px] text-cyan-400">إجمالي التحميل</div><div class="text-lg font-bold text-cyan-400" dir="ltr">${formatBytes(s.totalDl || 0)}</div></div>
          <div class="glass-card p-3 rounded-xl text-center"><div class="text-[10px] text-purple-400">إجمالي الرفع</div><div class="text-lg font-bold text-purple-400" dir="ltr">${formatBytes(s.totalUl || 0)}</div></div>
        </div>
        <div class="glass-card rounded-2xl p-4 overflow-x-auto">
          <table class="w-full text-xs text-right min-w-[720px]">
            <thead class="border-b border-white/10 text-slate-400">
              <tr><th class="py-2 px-2">المستخدم</th><th class="py-2 px-2">IP / MAC</th><th class="py-2 px-2">البدء</th><th class="py-2 px-2">المدة</th><th class="py-2 px-2">تحميل/رفع</th><th class="py-2 px-2">الحالة</th><th class="py-2 px-2">إجراء</th></tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              ${(umData.sessions || []).map((se) => `
                <tr>
                  <td class="py-2 px-2 font-mono text-cyan-300">${esc(se.user)}</td>
                  <td class="py-2 px-2 font-mono" dir="ltr">${esc(se.ip || '—')}</td>
                  <td class="py-2 px-2 text-[10px] text-slate-400" dir="ltr">${esc(se.fromTime || '—')}</td>
                  <td class="py-2 px-2 font-mono">${esc(se.uptime)}</td>
                  <td class="py-2 px-2 font-mono" dir="ltr">${formatBytes(se.dl)} / ${formatBytes(se.ul)}</td>
                  <td class="py-2 px-2">${se.active ? '<span class="text-emerald-400 font-bold">🟢 نشطة</span>' : '<span class="text-slate-500">مغلقة</span>'}</td>
                  <td class="py-2 px-2">${se.active ? `<button data-um-act="close-session" data-id="${esc(se.id)}" class="um-act-btn px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">فصل</button>` : '—'}</td>
                </tr>
              `).join('') || '<tr><td colspan="7" class="py-6 text-center text-slate-500">لا توجد جلسات</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (activeSubTab === 'reports') {
    box.innerHTML = `
      <div class="space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div class="glass-card p-4 rounded-xl text-center"><div class="text-xs text-slate-400">إجمالي مبيعات السيرفر</div><div class="text-2xl font-bold text-emerald-400 mt-1">${(s.totalRevenue || 0).toLocaleString()} ريال</div></div>
          <div class="glass-card p-4 rounded-xl text-center"><div class="text-xs text-slate-400">إجمالي استهلاك البيانات</div><div class="text-2xl font-bold text-cyan-400 mt-1" dir="ltr">${formatBytes((s.totalDl || 0) + (s.totalUl || 0))}</div></div>
          <div class="glass-card p-4 rounded-xl text-center"><div class="text-xs text-slate-400">عدد عمليات الدفع المسجلة</div><div class="text-2xl font-bold text-blue-400 mt-1">${(umData.payments || []).length}</div></div>
        </div>
        <div class="glass-card rounded-2xl p-4 overflow-x-auto">
          <h4 class="font-bold text-sm mb-3">سجل مدفوعات ومبيعات User Manager</h4>
          <table class="w-full text-xs text-right">
            <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-3">المستخدم</th><th class="py-2 px-3">المبلغ</th><th class="py-2 px-3">الطريقة</th><th class="py-2 px-3">التاريخ</th><th class="py-2 px-3">الحالة</th></tr></thead>
            <tbody class="divide-y divide-white/5">
              ${(umData.payments || []).map((p) => `
                <tr><td class="py-2 px-3 font-mono text-cyan-300">${esc(p.user)}</td><td class="py-2 px-3 text-emerald-400 font-bold">${p.price}</td><td class="py-2 px-3">${esc(p.method)}</td><td class="py-2 px-3 text-[10px]" dir="ltr">${esc(p.date)}</td><td class="py-2 px-3">${esc(p.result)}</td></tr>
              `).join('') || '<tr><td colspan="5" class="py-6 text-center text-slate-500">لا توجد سجلات مبيعات مسجلة في الراوتر</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (activeSubTab === 'maintenance') {
    box.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="glass-card rounded-2xl p-5 space-y-3">
          <h4 class="font-bold text-sm text-rose-300">🧹 تنظيف الكروت المنتهية والمعطلة</h4>
          <p class="text-xs text-slate-400">حذف الكروت المعطلة أو التي انتهت باقتها لتخفيف الحمل على قاعدة بيانات User Manager.</p>
          <button type="button" data-um-act="cleanup-expired" class="um-act-btn w-full py-2.5 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-semibold hover:bg-rose-500/30">تنفيذ التنظيف</button>
        </div>
        <div class="glass-card rounded-2xl p-5 space-y-3">
          <h4 class="font-bold text-sm text-amber-300">🗂 تنظيف سجل الجلسات المغلقة</h4>
          <p class="text-xs text-slate-400">حذف الجلسات القديمة غير النشطة لتحرير مساحة التخزين داخل الراوتر.</p>
          <button type="button" data-um-act="cleanup-sessions" class="um-act-btn w-full py-2.5 rounded-xl bg-amber-500/20 text-amber-300 text-xs font-semibold hover:bg-amber-500/30">تنظيف الجلسات</button>
        </div>
        <div class="glass-card rounded-2xl p-5 space-y-3">
          <h4 class="font-bold text-sm text-emerald-300">💾 نسخ احتياطي كامل (JSON)</h4>
          <p class="text-xs text-slate-400">تصدير جميع اليوزرات والبروفايلات والقيود في ملف احتياطي على جهازك.</p>
          <button type="button" id="btn-um-backup" class="w-full py-2.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/30">⬇ تنزيل النسخة الاحتياطية</button>
        </div>
      </div>
    `;
  }

  bindDynamicHandlers();
}

function bindDynamicHandlers() {

  document.querySelectorAll('[data-um-prof-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pname = btn.dataset.umProfEdit;
      const local = (state.get('profiles') || []).find((p) => p.name === pname);
      if (!local) return toastError('اضغط "جلب وتحديث من السيرفر" أولاً');
      switchUmSubTab('manage-profiles');
      setTimeout(() => {
        if (typeof window.editProf === 'function') window.editProf(local.id);
      }, 60);
    });
  });

  document.querySelectorAll('[data-um-prof-gen]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pname = btn.dataset.umProfGen;
      const local = (state.get('profiles') || []).find((p) => p.name === pname);
      if (!local) return toastError('اضغط "جلب وتحديث من السيرفر" أولاً');
      state.set('generatorTargetProfile', local.id);
      switchUmSubTab('generator');
    });
  });

  document.getElementById('um-search')?.addEventListener('input', (e) => { userSearch = e.target.value; renderSubView(); });
  document.getElementById('um-status-filter')?.addEventListener('change', (e) => { userStatusFilter = e.target.value; renderSubView(); });

  document.getElementById('btn-um-backup')?.addEventListener('click', () => {
    if (!umData) return;
    const blob = new Blob([JSON.stringify(umData, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `userman-backup-${Date.now()}.json`;
    a.click();
    toastSuccess('تم تنزيل النسخة الاحتياطية لليوزر منجر');
  });

  document.querySelectorAll('.um-act-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.umAct;
      const id = btn.dataset.id;
      const username = btn.dataset.user;

      if (action === 'delete' && !confirm('حذف هذا اليوزر نهائياً من User Manager؟')) return;
      if ((action === 'cleanup-expired' || action === 'cleanup-sessions') && !confirm('هل أنت متأكد من تنفيذ عملية الصيانة؟')) return;

      let payload = { action, id, username };
      if (action === 'renew') {
        const prof = document.getElementById('um-renew-prof')?.value;
        if (!prof) return toastError('اختر باقة التجديد أولاً');
        payload.profile = prof;
      } else if (action === 'edit') {
        const newPass = prompt('كلمة المرور الجديدة:', btn.dataset.pass || '');
        if (newPass === null) return;
        const newShared = prompt('عدد الأجهزة (Shared Users):', btn.dataset.shared || '1');
        if (newShared === null) return;
        const newComment = prompt('التعليق / الملاحظة:', btn.dataset.comment || '');
        if (newComment === null) return;
        payload.password = newPass;
        payload.sharedUsers = newShared;
        payload.comment = newComment;
      }

      btn.disabled = true;
      try {
        const res = await callUmApi('/api/mikrotik/userman-action', payload);
        toastSuccess(res.removed !== undefined ? `تم تنظيف ${res.removed} سجل بنجاح` : 'تم تنفيذ العملية بنجاح');
        await refreshAll();
      } catch (err) {
        toastError(err.message);
        btn.disabled = false;
      }
    });
  });
}


async function syncUmProfilesToState(fetchedProfiles) {
  if (!Array.isArray(fetchedProfiles) || fetchedProfiles.length === 0) return;
  const profiles = state.get('profiles') || [];
  let changed = false;
  fetchedProfiles.forEach((fp, idx) => {
    const existing = profiles.find((p) => p.name === fp.name);
    const normalized = {
      name: fp.name,
      system: 'UserMan',
      price: Number(fp.price) || 0,
      days: Number(fp.days) || 0,
      hours: Number(fp.hours) || 0,
      limitVal: Number(fp.limitVal) || 0,
      limitUnit: fp.limitUnit || 'UNLIMITED',
      limit: fp.limit || 'UNLIMITED',
      speed: fp.speed || 'Unlimited',
      shared: Math.max(1, Number(fp.shared) || 1),
      source: 'userman-v' + (umData?.version || 6),
    };
    if (existing) {
      Object.assign(existing, normalized, { id: existing.id, design: existing.design });
      changed = true;
    } else {
      profiles.push({ id: 'um_' + Date.now() + '_' + idx, ...normalized });
      changed = true;
    }
  });
  if (changed) {
    state.set('profiles', profiles);
    await setSecret('custom_profiles', profiles).catch(() => {});
  }
}

async function refreshAll() {
  const btn = document.getElementById('btn-um-refresh');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ جاري الجلب...'; }
  try {
    umData = await callUmApi('/api/mikrotik/userman-full');
    await syncUmProfilesToState(umData.profiles || []);
    renderSubView();
  } catch (err) {
    const box = document.getElementById('um-content');
    if (box) box.innerHTML = `<div class="glass-card rounded-2xl p-6 text-center text-rose-400 text-xs">⚠ ${esc(err.message)}</div>`;
    toastError(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 جلب وتحديث من السيرفر'; }
  }
}

export async function initUserMan() {
  document.getElementById('btn-um-refresh')?.addEventListener('click', refreshAll);
  document.querySelectorAll('.um-sub-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchUmSubTab(btn.dataset.umSub));
  });
  await refreshAll();
}
