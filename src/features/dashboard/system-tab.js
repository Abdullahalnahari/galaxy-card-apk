import { fetchRouterTelemetry, formatBytes } from '../router/telemetry-client.js';
import { toastError, toastSuccess } from '../../ui/toast.js';
import state from '../../core/state.js';

export function renderSystem() {
  return `
    <div class="space-y-4 fade-in">
      <div class="flex items-center justify-between flex-wrap gap-2">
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

      <div class="glass-card rounded-2xl p-5 border border-rose-500/20">
        <h3 class="font-bold mb-3 text-rose-400">التحكم بالطاقة (الراوتر)</h3>
        <div class="flex flex-wrap gap-3">
          <button type="button" id="btn-router-reboot" class="flex-1 min-w-[140px] py-2.5 px-4 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-400/30 font-bold text-xs hover:bg-amber-500/25 transition">
            🔄 إعادة تشغيل الراوتر
          </button>
          <button type="button" id="btn-router-shutdown" class="flex-1 min-w-[140px] py-2.5 px-4 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-400/30 font-bold text-xs hover:bg-rose-500/25 transition">
            ⏻ إيقاف تشغيل الراوتر
          </button>
        </div>
      </div>
    </div>
  `;
}

async function sendPowerCmd(cmd) {
  const router = state.get('router') || {};
  const isNative = Boolean(
    window.Capacitor &&
      (typeof window.Capacitor.isNativePlatform === 'function'
        ? window.Capacitor.isNativePlatform()
        : window.Capacitor.platform === 'android')
  );

  if (isNative && window.Capacitor.Plugins && window.Capacitor.Plugins.MikroTik) {
    return window.Capacitor.Plugins.MikroTik.execute({
      host: router.host,
      port: Number(router.port || 8728),
      user: router.user,
      password: router.password || '',
      useSsl: Boolean(router.ssl),
      command: cmd,
      args: {},
    });
  }

  const res = await fetch('/api/mikrotik/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ router, command: cmd, args: {} }),
  });
  if (!res.ok) throw new Error('تعذر تنفيذ الأمر');
  return res.json();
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

  document.getElementById('btn-router-reboot')?.addEventListener('click', async () => {
    if (!confirm('هل أنت متأكد من إعادة تشغيل الراوتر؟ سينقطع الاتصال مؤقتاً.')) return;
    try {
      await sendPowerCmd('/system/reboot');
      toastSuccess('تم إرسال أمر إعادة التشغيل للراوتر');
    } catch (err) {
      toastError('فشل إعادة التشغيل: ' + (err.message || err));
    }
  });

  document.getElementById('btn-router-shutdown')?.addEventListener('click', async () => {
    if (!confirm('تحذير: سيتم إيقاف تشغيل الراوتر بالكامل ولن يعود إلا بتشغيله يدوياً! هل أنت متأكد؟')) return;
    try {
      await sendPowerCmd('/system/shutdown');
      toastSuccess('تم إرسال أمر إيقاف التشغيل للراوتر');
    } catch (err) {
      toastError('فشل إيقاف التشغيل: ' + (err.message || err));
    }
  });

  await load();
}
