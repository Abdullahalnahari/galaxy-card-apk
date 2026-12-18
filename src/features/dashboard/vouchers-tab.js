import state from '../../core/state.js';
import { toastSuccess, toastError } from '../../ui/toast.js';
import { getActiveRouterPayload, formatBytes } from '../router/telemetry-client.js';
import { CHARSETS } from '../../config/constants.js';
import { generateBatch, buildRsc } from '../generator/generator-logic.js';
import {
  loadVouchers,
  saveVouchers,
  loadPosPoints,
  filterByPeriod,
} from '../../core/sales-store.js';

let vouchers = [];
let posPoints = [];
let reportScope = 'daily'; // 'daily' | 'all'
let statusFilter = 'all';
let searchQuery = '';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const STATUS_META = {
  available: { label: 'متاح', cls: 'bg-emerald-500/20 text-emerald-300' },
  sold:      { label: 'مباع', cls: 'bg-blue-500/20 text-blue-300' },
  used:      { label: 'مستخدم', cls: 'bg-cyan-500/20 text-cyan-300' },
  expired:   { label: 'منتهي', cls: 'bg-rose-500/20 text-rose-300' },
};

function renderVouchersContent() {
  const scoped = reportScope === 'daily'
    ? filterByPeriod(vouchers, 'daily', 'updatedAt')
    : vouchers;

  const counts = { total: scoped.length, available: 0, sold: 0, used: 0, expired: 0 };
  scoped.forEach((v) => {
    if (counts[v.status] !== undefined) counts[v.status]++;
  });

  const filtered = scoped.filter((v) => {
    if (statusFilter !== 'all' && v.status !== statusFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (v.username || '').toLowerCase().includes(q) ||
        (v.profileName || '').toLowerCase().includes(q) ||
        (v.posName || '').toLowerCase().includes(q);
    }
    return true;
  });

  const profiles = state.get('profiles') || [];
  const profileOpts = (profiles.length > 0 ? profiles : [{ name: 'فئة 100 ريال', price: 100, limit: '350 MB', days: 5, hours: 5 }])
    .map((p) => {
      const lim = p.limit || ((p.limitVal || 0) + ' ' + (p.limitUnit || 'MB'));
      const val = (p.days || 0) + 'd ' + String(p.hours || 0).padStart(2, '0') + 'h';
      return `<option value="${esc(p.name)}" data-price="${Number(p.price) || 0}" data-limit="${esc(lim)}" data-validity="${esc(val)}">${esc(p.name)} (${Number(p.price) || 0} ريال)</option>`;
    })
    .join('');

  const posOpts = '<option value="الشبكة الرئيسية">الشبكة الرئيسية</option>' +
    posPoints.map((pt) => `<option value="${esc(pt.pointName)}">${esc(pt.pointNumber)} - ${esc(pt.pointName)}</option>`).join('');

  const rowsHtml = filtered.map((v) => {
    const meta = STATUS_META[v.status] || STATUS_META.available;
    const dateStr = v.updatedAt ? new Date(v.updatedAt).toLocaleDateString('ar-EG') : '—';
    return `<tr class="hover:bg-white/5">
      <td class="py-2 px-3 font-mono text-cyan-300 font-bold">${esc(v.username)}</td>
      <td class="py-2 px-3 font-mono text-slate-300">${esc(v.password || '—')}</td>
      <td class="py-2 px-3">${esc(v.profileName)}</td>
      <td class="py-2 px-3">${esc(v.posName || 'الشبكة الرئيسية')}</td>
      <td class="py-2 px-3"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.cls}">${meta.label}</span></td>
      <td class="py-2 px-3 text-slate-300">${esc(v.dataLimit || '—')}</td>
      <td class="py-2 px-3 text-slate-300">${esc(v.validity || '—')}</td>
      <td class="py-2 px-3 text-[10px] text-slate-400">${dateStr}</td>
      <td class="py-2 px-3">
        <div class="flex flex-wrap gap-1">
          <button data-renew-v="${v.id}" class="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px]" title="تجديد صلاحية الكرت">🔄 تجديد</button>
          <button data-edit-v="${v.id}" class="px-2 py-1 rounded bg-blue-500/20 text-blue-300 text-[10px]">✏️ تعديل</button>
          <button data-rsc-v="${v.id}" class="px-2 py-1 rounded bg-purple-500/20 text-purple-300 text-[10px]">📋 RSC</button>
          <button data-del-v="${v.id}" class="px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">🗑</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  return `<div class="space-y-5 fade-in">
    <!-- نطاق التقرير -->
    <div class="flex flex-wrap items-center justify-between gap-3 glass-card rounded-2xl p-4">
      <div class="flex gap-2">
        <button data-scope="daily" class="v-scope-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold ${reportScope === 'daily' ? 'bg-blue-500 text-white' : 'glass-input text-slate-300'}">📅 تقرير اليوم</button>
        <button data-scope="all" class="v-scope-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold ${reportScope === 'all' ? 'bg-blue-500 text-white' : 'glass-input text-slate-300'}">📊 كل الكروت</button>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" id="btn-sync-vouchers" class="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/30 text-cyan-300 text-xs font-semibold">🔄 مزامنة من السيرفر</button>
        <span class="text-xs text-slate-400">تقرير كروت الشبكة العام (${reportScope === 'daily' ? 'اليوم' : 'الإجمالي'})</span>
      </div>
    </div>

    <!-- بطاقات الإحصائيات -->
    <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
      <div class="glass-card p-4 text-center rounded-xl"><div class="text-[10px] text-slate-400">الإجمالي</div><div class="text-xl font-bold mt-1">${counts.total.toLocaleString()}</div></div>
      <div class="glass-card p-4 text-center rounded-xl border-r-2 border-cyan-400"><div class="text-[10px] text-cyan-400">المستخدم</div><div class="text-xl font-bold text-cyan-400 mt-1">${counts.used.toLocaleString()}</div></div>
      <div class="glass-card p-4 text-center rounded-xl border-r-2 border-emerald-400"><div class="text-[10px] text-emerald-400">المتاح</div><div class="text-xl font-bold text-emerald-400 mt-1">${counts.available.toLocaleString()}</div></div>
      <div class="glass-card p-4 text-center rounded-xl border-r-2 border-blue-400"><div class="text-[10px] text-blue-400">المباع</div><div class="text-xl font-bold text-blue-400 mt-1">${counts.sold.toLocaleString()}</div></div>
      <div class="glass-card p-4 text-center rounded-xl border-r-2 border-rose-400"><div class="text-[10px] text-rose-400">المنتهي</div><div class="text-xl font-bold text-rose-400 mt-1">${counts.expired.toLocaleString()}</div></div>
    </div>

    <!-- نموذج إضافة كرت واحد فقط / تعديل كرت -->
    <form id="single-voucher-form" class="glass-card-strong rounded-2xl p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-bold text-sm text-cyan-300" id="v-form-title">➕ إضافة كرت واحد فقط / تعديل كرت</h3>
        <button type="button" id="v-auto-gen" class="px-3 py-1 rounded-lg bg-purple-500/20 text-purple-300 text-xs font-semibold border border-purple-400/30">⚡ توليد كود آلي قوي</button>
      </div>
      <input type="hidden" id="v-edit-id" value="" />
      <div class="grid grid-cols-2 md:grid-cols-5 gap-2">
        <div><label class="block text-[10px] text-slate-400 mb-1">اسم المستخدم</label><input id="v-user" type="text" required dir="ltr" placeholder="GX-123456" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs font-mono text-left" /></div>
        <div><label class="block text-[10px] text-slate-400 mb-1">كلمة المرور</label><input id="v-pass" type="text" dir="ltr" placeholder="اختياري" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs font-mono text-left" /></div>
        <div><label class="block text-[10px] text-slate-400 mb-1">الباقة / النوع</label><select id="v-profile" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs">${profileOpts}</select></div>
        <div><label class="block text-[10px] text-slate-400 mb-1">نقطة البيع</label><select id="v-pos" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs">${posOpts}</select></div>
        <div><label class="block text-[10px] text-slate-400 mb-1">الحالة</label>
          <select id="v-status" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs">
            <option value="available">متاح</option>
            <option value="sold">مباع</option>
            <option value="used">مستخدم</option>
            <option value="expired">منتهي</option>
          </select>
        </div>
      </div>
      <div class="flex gap-2">
        <button type="submit" class="px-5 py-2 rounded-xl gemini-btn text-xs font-semibold">💾 حفظ الكرت</button>
        <button type="button" id="v-cancel-edit" class="hidden px-4 py-2 rounded-xl glass-input text-xs">إلغاء التعديل</button>
      </div>
    </form>

    <!-- البحث والفلترة وجدول الكروت -->
    <div class="glass-card rounded-2xl p-4 space-y-3 overflow-x-auto">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-bold text-sm">📋 سجل الكروت (${filtered.length})</h3>
        <div class="flex flex-wrap gap-2">
          <input id="v-search" type="text" value="${esc(searchQuery)}" placeholder="بحث بالكود أو النقطة..." class="px-3 py-1.5 rounded-lg glass-input text-xs w-44" />
          <select id="v-filter-status" class="px-2.5 py-1.5 rounded-lg glass-input text-xs">
            <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>كل الحالات</option>
            <option value="available" ${statusFilter === 'available' ? 'selected' : ''}>متاح</option>
            <option value="sold" ${statusFilter === 'sold' ? 'selected' : ''}>مباع</option>
            <option value="used" ${statusFilter === 'used' ? 'selected' : ''}>مستخدم</option>
            <option value="expired" ${statusFilter === 'expired' ? 'selected' : ''}>منتهي</option>
          </select>
        </div>
      </div>
      <table class="w-full text-xs text-right min-w-[780px]">
        <thead class="border-b border-white/10 text-slate-400">
          <tr>
            <th class="py-2 px-3">الكرت</th>
            <th class="py-2 px-3">المرور</th>
            <th class="py-2 px-3">الباقة</th>
            <th class="py-2 px-3">النقطة</th>
            <th class="py-2 px-3">الحالة</th>
            <th class="py-2 px-3">الرصيد</th>
            <th class="py-2 px-3">الوقت</th>
            <th class="py-2 px-3">التاريخ</th>
            <th class="py-2 px-3">إجراء</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/5">
          ${rowsHtml || '<tr><td colspan="9" class="text-center py-6 text-slate-500">لا توجد كروت مطابقة</td></tr>'}
        </tbody>
      </table>
    </div>
  </div>`;
}

function bindVouchersEvents() {
  const container = document.getElementById('tab-container');
  if (!container) return;


  const syncBtn = document.getElementById('btn-sync-vouchers');
  if (syncBtn) {
    syncBtn.addEventListener('click', async () => {
      syncBtn.disabled = true;
      syncBtn.textContent = '⏳ جاري المزامنة...';
      try {
        const resp = await fetch('/api/mikrotik/vouchers-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ router: getActiveRouterPayload() }),
        });
        const res = await resp.json();
        if (!res.ok) throw new Error(res.error || 'فشلت المزامنة');
        const remote = res.vouchers || [];
        let updated = 0;
        let imported = 0;
        const now = new Date().toISOString();
        const byUser = new Map(vouchers.map((v) => [v.username, v]));
        remote.slice(0, 1000).forEach((rv, idx) => {
          const ex = byUser.get(rv.username);
          if (ex) {
            if (ex.status !== rv.status) { ex.status = rv.status; ex.updatedAt = now; updated++; }
            if (rv.bytesTotal) ex.dataLimit = formatBytes(rv.bytesTotal) + ' مستهلك';
            if (rv.uptime && rv.uptime !== '0s') ex.validity = rv.uptime;
          } else {
            vouchers.unshift({
              id: 'mt_' + Date.now() + '_' + idx,
              username: rv.username,
              password: rv.password || '',
              profileName: rv.profile || 'غير محدد',
              posName: 'الشبكة الرئيسية',
              status: rv.status,
              dataLimit: rv.bytesTotal ? formatBytes(rv.bytesTotal) + ' مستهلك' : '—',
              validity: rv.uptime || '—',
              updatedAt: now,
            });
            imported++;
          }
        });
        await saveVouchers(vouchers);
        toastSuccess('✅ تمت المزامنة: ' + remote.length + ' كرت (جديد: ' + imported + '، محدث: ' + updated + ')');
        refreshVouchersView();
      } catch (err) {
        toastError('فشل المزامنة: ' + err.message);
      } finally {
        syncBtn.disabled = false;
        syncBtn.textContent = '🔄 مزامنة من السيرفر';
      }
    });
  }

  container.querySelectorAll('.v-scope-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      reportScope = btn.dataset.scope;
      refreshVouchersView();
    });
  });

  const searchEl = document.getElementById('v-search');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      refreshVouchersView();
    });
  }

  const filterEl = document.getElementById('v-filter-status');
  if (filterEl) {
    filterEl.addEventListener('change', (e) => {
      statusFilter = e.target.value;
      refreshVouchersView();
    });
  }

  const autoBtn = document.getElementById('v-auto-gen');
  if (autoBtn) {
    autoBtn.addEventListener('click', () => {
      const [card] = generateBatch({
        qty: 1,
        userLen: 8,
        passLen: 6,
        authMode: 'separate',
        charset: CHARSETS.alnum_safe,
        passCharset: CHARSETS.num,
        prefix: 'GX-',
      });
      document.getElementById('v-user').value = card.username;
      document.getElementById('v-pass').value = card.password;
      toastSuccess('تم توليد كود كرت واحد قوي');
    });
  }

  const form = document.getElementById('single-voucher-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('v-edit-id').value;
      const username = document.getElementById('v-user').value.trim();
      const password = document.getElementById('v-pass').value.trim();
      const profSel = document.getElementById('v-profile');
      const opt = profSel.options[profSel.selectedIndex];
      const profileName = profSel.value;
      const price = Number(opt?.dataset.price || 0);
      const dataLimit = opt?.dataset.limit || '1 GB';
      const validity = opt?.dataset.validity || '30d 00h';
      const posName = document.getElementById('v-pos').value;
      const status = document.getElementById('v-status').value;

      if (!username) { toastError('أدخل اسم المستخدم للكرت'); return; }

      if (editId) {
        const idx = vouchers.findIndex((v) => v.id === editId);
        if (idx !== -1) {
          vouchers[idx] = {
            ...vouchers[idx],
            username,
            password,
            profileName,
            price,
            dataLimit,
            validity,
            posName,
            status,
            updatedAt: new Date().toISOString(),
          };
          toastSuccess('تم تعديل الكرت ' + username);
        }
      } else {
        vouchers.unshift({
          id: 'v_' + Date.now(),
          username,
          password,
          profileName,
          price,
          dataLimit,
          validity,
          posName,
          status,
          updatedAt: new Date().toISOString(),
        });
        toastSuccess('تمت إضافة الكرت ' + username);
      }

      await saveVouchers(vouchers);
      refreshVouchersView();
    });
  }

  const cancelBtn = document.getElementById('v-cancel-edit');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      document.getElementById('v-edit-id').value = '';
      form.reset();
      cancelBtn.classList.add('hidden');
    });
  }

  container.querySelectorAll('[data-renew-v]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const v = vouchers.find((x) => x.id === btn.dataset.renewV);
      if (!v) return;
      const profiles = state.get('profiles') || [];
      const prof = profiles.find((p) => p.name === v.profileName);
      v.status = 'available';
      v.validity = prof ? ((prof.days || 0) + 'd ' + String(prof.hours || 0).padStart(2, '0') + 'h') : (v.validity === 'منتهي' ? '30d 00h' : v.validity);
      v.updatedAt = new Date().toISOString();
      await saveVouchers(vouchers);
      toastSuccess('تم تجديد الكرت ' + v.username + ' وإعادته إلى المتاح');
      refreshVouchersView();
    });
  });

  container.querySelectorAll('[data-edit-v]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = vouchers.find((x) => x.id === btn.dataset.editV);
      if (!v) return;
      document.getElementById('v-edit-id').value = v.id;
      document.getElementById('v-user').value = v.username;
      document.getElementById('v-pass').value = v.password || '';
      document.getElementById('v-profile').value = v.profileName;
      document.getElementById('v-pos').value = v.posName || 'الشبكة الرئيسية';
      document.getElementById('v-status').value = v.status;
      document.getElementById('v-cancel-edit').classList.remove('hidden');
      document.getElementById('v-user').focus();
    });
  });

  container.querySelectorAll('[data-rsc-v]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const v = vouchers.find((x) => x.id === btn.dataset.rscV);
      if (!v) return;
      const profiles = state.get('profiles') || [];
      const prof = profiles.find((p) => p.name === v.profileName) || { name: v.profileName, system: 'Hotspot', price: v.price || 100, days: 5, hours: 0, shared: 1 };
      const rsc = buildRsc([{ username: v.username, password: v.password || '' }], prof);
      try {
        await navigator.clipboard.writeText(rsc);
        toastSuccess('تم نسخ سكربت .rsc للكرت ' + v.username);
      } catch {
        toastError('تعذر النسخ إلى الحافظة');
      }
    });
  });

  container.querySelectorAll('[data-del-v]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      vouchers = vouchers.filter((x) => x.id !== btn.dataset.delV);
      await saveVouchers(vouchers);
      toastSuccess('تم حذف الكرت');
      refreshVouchersView();
    });
  });
}

function refreshVouchersView() {
  const container = document.getElementById('tab-container');
  if (!container) return;
  container.innerHTML = renderVouchersContent();
  bindVouchersEvents();
}

export async function renderVouchers() {
  vouchers = await loadVouchers();
  posPoints = await loadPosPoints();
  return renderVouchersContent();
}

export function initVouchers() {
  bindVouchersEvents();
}
