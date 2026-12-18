import { getActiveRouterPayload } from '../router/telemetry-client.js';
import { toastError } from '../../ui/toast.js';

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderLogs() {
  return `
    <div class="glass-card rounded-2xl p-5 space-y-4 fade-in">
      <div class="flex items-center justify-between mb-2">
        <h3 class="font-bold text-base">سجل الأحداث (RouterOS Logs)</h3>
        <button type="button" id="btn-refresh-logs" class="px-3 py-1.5 rounded-xl glass-input text-xs hover:bg-white/10">🔄 تحديث السجل</button>
      </div>
      <div id="logs-terminal" class="rounded-xl bg-black/60 p-4 font-mono text-xs h-96 overflow-y-auto space-y-1" dir="ltr">
        <div class="text-slate-400">جاري جلب السجلات من الراوتر...</div>
      </div>
    </div>
  `;
}

export async function initLogs() {
  async function load() {
    const terminal = document.getElementById('logs-terminal');
    if (!terminal) return;
    try {
      const resp = await fetch('/api/mikrotik/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ router: getActiveRouterPayload() }),
      });
      const res = await resp.json();
      if (!res.ok) throw new Error(res.error || 'تعذر جلب السجلات');
      const logs = res.logs || [];
      if (logs.length === 0) {
        terminal.innerHTML = '<div class="text-slate-500">لا توجد سجلات متاحة</div>';
        return;
      }
      terminal.innerHTML = logs.map((l) => `
        <div class="text-slate-300">
          <span class="text-slate-500">[${esc(l.time)}]</span>
          <span class="text-cyan-400">${esc(l.topics)}</span>: ${esc(l.message)}
        </div>
      `).join('');
      terminal.scrollTop = terminal.scrollHeight;
    } catch (err) {
      terminal.innerHTML = `<div class="text-rose-400">⚠ ${esc(err.message)}</div>`;
      toastError(err.message);
    }
  }
  document.getElementById('btn-refresh-logs')?.addEventListener('click', load);
  await load();
}
