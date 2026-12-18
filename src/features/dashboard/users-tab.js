import { fetchRouterTelemetry, kickRouterSession, formatBytes } from '../router/telemetry-client.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderUsers() {
  return `
    <div class="glass-card rounded-2xl p-5 fade-in">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h3 class="font-bold">الجلسات النشطة (<span id="users-count">0</span>)</h3>
        <button type="button" id="btn-refresh-users" class="px-3 py-1.5 rounded-xl glass-input text-xs hover:bg-white/10">🔄 تحديث</button>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-right">
          <thead class="border-b border-white/10 text-xs text-slate-400">
            <tr><th class="py-3 px-3">المستخدم</th><th class="py-3 px-3">النظام</th><th class="py-3 px-3">IP / MAC</th><th class="py-3 px-3">المدة</th><th class="py-3 px-3">الاستهلاك</th><th class="py-3 px-3">إجراء</th></tr>
          </thead>
          <tbody id="users-tbody" class="divide-y divide-white/5">
            <tr><td colspan="6" class="py-8 text-center text-slate-400 text-xs">جاري جلب المتصلين من الراوتر...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export async function initUsers() {
  async function load() {
    const tbody = document.getElementById('users-tbody');
    const countEl = document.getElementById('users-count');
    if (!tbody) return;
    try {
      const data = await fetchRouterTelemetry();
      const all = [...(data.hotspotActive || []), ...(data.usermanActive || [])];
      if (countEl) countEl.textContent = all.length;
      if (all.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400 text-xs">لا توجد جلسات نشطة حالياً</td></tr>';
        return;
      }
      tbody.innerHTML = all.map((u) => `
        <tr>
          <td class="py-2.5 px-3 font-mono text-cyan-300">${esc(u.user)}</td>
          <td class="py-2.5 px-3 text-xs">${u.source === 'userman' ? '<span class="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300">UserMan</span>' : '<span class="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300">Hotspot</span>'}</td>
          <td class="py-2.5 px-3 font-mono text-xs" dir="ltr">${esc(u.address || u.mac || '—')}</td>
          <td class="py-2.5 px-3 text-emerald-400 font-mono text-xs">${esc(u.uptime || '—')}</td>
          <td class="py-2.5 px-3 text-purple-300 font-mono text-xs" dir="ltr">${formatBytes((u.bytesIn || 0) + (u.bytesOut || 0))}</td>
          <td class="py-2.5 px-3"><button type="button" data-kick-id="${esc(u.id)}" data-kick-src="${esc(u.source)}" class="kick-btn px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px] hover:bg-rose-500/30">فصل</button></td>
        </tr>
      `).join('');

      tbody.querySelectorAll('.kick-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await kickRouterSession(btn.dataset.kickId, btn.dataset.kickSrc);
            toastSuccess('تم فصل الجلسة');
            await load();
          } catch (err) {
            toastError(err.message);
            btn.disabled = false;
          }
        });
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-rose-400 text-xs">تعذر الجلب: ${esc(err.message)}</td></tr>`;
      toastError(err.message);
    }
  }
  document.getElementById('btn-refresh-users')?.addEventListener('click', load);
  await load();
}
