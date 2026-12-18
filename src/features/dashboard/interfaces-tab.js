import { fetchRouterTelemetry, formatBytes } from '../router/telemetry-client.js';
import { toastError } from '../../ui/toast.js';

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderInterfaces() {
  return `
    <div class="glass-card rounded-2xl p-5 fade-in">
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-bold">المنافذ والترافيك (Interfaces)</h3>
        <button type="button" id="btn-refresh-if" class="px-3 py-1.5 rounded-xl glass-input text-xs hover:bg-white/10">🔄 تحديث</button>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-right">
          <thead class="border-b border-white/10 text-xs text-slate-400">
            <tr><th class="py-3 px-3">المنفذ</th><th class="py-3 px-3">النوع</th><th class="py-3 px-3">الحالة</th><th class="py-3 px-3">إجمالي Rx</th><th class="py-3 px-3">إجمالي Tx</th></tr>
          </thead>
          <tbody id="if-tbody" class="divide-y divide-white/5">
            <tr><td colspan="5" class="py-8 text-center text-slate-400 text-xs">جاري جلب المنافذ من الراوتر...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export async function initInterfaces() {
  async function load() {
    const tbody = document.getElementById('if-tbody');
    if (!tbody) return;
    try {
      const data = await fetchRouterTelemetry();
      const list = data.interfaces || [];
      if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-400 text-xs">لا توجد منافذ</td></tr>';
        return;
      }
      tbody.innerHTML = list.map((i) => {
        const status = i.disabled
          ? '<span class="text-rose-400">Disabled</span>'
          : (i.running ? '<span class="text-emerald-400">Running</span>' : '<span class="text-slate-500">Down</span>');
        return `<tr>
          <td class="py-2.5 px-3 font-mono">${esc(i.name)}</td>
          <td class="py-2.5 px-3 text-xs text-slate-400">${esc(i.type)}</td>
          <td class="py-2.5 px-3 text-xs">${status}</td>
          <td class="py-2.5 px-3 font-mono text-cyan-400" dir="ltr">${formatBytes(i.rxByte)}</td>
          <td class="py-2.5 px-3 font-mono text-purple-400" dir="ltr">${formatBytes(i.txByte)}</td>
        </tr>`;
      }).join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-rose-400 text-xs">تعذر الجلب: ${esc(err.message)}</td></tr>`;
      toastError(err.message);
    }
  }
  document.getElementById('btn-refresh-if')?.addEventListener('click', load);
  await load();
}
