import { fetchRouterTelemetry, formatBytes } from '../router/telemetry-client.js';
import { toastError } from '../../ui/toast.js';

export function renderSystem() {
  return `
    <div class="space-y-4 fade-in">
      <div class="flex items-center justify-between">
        <span id="sys-board-info" class="text-xs text-slate-400">جاري جلب بيانات السيرفر...</span>
        <button type="button" id="btn-refresh-sys" class="px-3 py-1.5 rounded-xl glass-input text-xs hover:bg-white/10">🔄 تحديث</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div class="glass-card rounded-2xl p-5">
          <h3 class="font-bold mb-4 text-purple-400">الموارد والتخزين</h3>
          <div class="space-y-3 text-sm">
            <div class="flex justify-between p-2.5 rounded-xl glass-input"><span>المعالج (CPU)</span><span id="sys-cpu" class="text-emerald-400 font-mono">--</span></div>
            <div class="flex justify-between p-2.5 rounded-xl glass-input"><span>الذاكرة (RAM)</span><span id="sys-ram" class="text-purple-400 font-mono">--</span></div>
            <div class="flex justify-between p-2.5 rounded-xl glass-input"><span>التخزين (Disk)</span><span id="sys-disk" class="text-blue-400 font-mono">--</span></div>
          </div>
        </div>
        <div class="glass-card rounded-2xl p-5">
          <h3 class="font-bold mb-4 text-amber-400">الحالة والطاقة</h3>
          <div class="space-y-3 text-sm">
            <div class="flex justify-between p-2.5 rounded-xl glass-input"><span>الحرارة</span><span id="sys-temp" class="text-amber-400 font-mono">--</span></div>
            <div class="flex justify-between p-2.5 rounded-xl glass-input"><span>الجهد</span><span id="sys-volt" class="text-cyan-400 font-mono">--</span></div>
            <div class="flex justify-between p-2.5 rounded-xl glass-input"><span>وقت التشغيل</span><span id="sys-uptime" class="text-emerald-400 font-mono">--</span></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function initSystem() {
  async function load() {
    const infoEl = document.getElementById('sys-board-info');
    try {
      const data = await fetchRouterTelemetry();
      const r = data.resource || {};
      const h = data.health || {};
      const usedRam = Math.max(0, (r.totalMemory || 0) - (r.freeMemory || 0));
      const usedDisk = Math.max(0, (r.totalHdd || 0) - (r.freeHdd || 0));

      if (infoEl) infoEl.textContent = `${r.boardName || 'MikroTik'} • RouterOS ${r.version || ''}`;
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      set('sys-cpu', `${r.cpuLoad ?? 0}% (${r.cpuCount || 1} Cores @ ${r.cpuFreq || 0}MHz)`);
      set('sys-ram', `${formatBytes(usedRam)} / ${formatBytes(r.totalMemory)}`);
      set('sys-disk', `${formatBytes(usedDisk)} / ${formatBytes(r.totalHdd)}`);
      set('sys-temp', h.temperature ? `${h.temperature}°C` : 'غير مدعوم');
      set('sys-volt', h.voltage ? `${h.voltage}V` : 'غير مدعوم');
      set('sys-uptime', r.uptime || '--');
    } catch (err) {
      if (infoEl) infoEl.textContent = '⚠ تعذر الجلب: ' + err.message;
      toastError(err.message);
    }
  }
  document.getElementById('btn-refresh-sys')?.addEventListener('click', load);
  await load();
}
