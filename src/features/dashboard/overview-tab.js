import Chart from 'chart.js/auto';
import state from '../../core/state.js';
import { fetchRouterTelemetry, formatBytes } from '../router/telemetry-client.js';

export function renderOverview() {
  const r = state.get('router') || {};
  return `
    <div class="space-y-6 fade-in">
      <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2" style="color: var(--text-secondary);">
          <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>متصل بالسيرفر: <strong id="ov-router-label" class="text-emerald-300 font-mono" dir="ltr">${r.host || '172.16.0.1'}:${r.port || 8728}</strong></span>
        </div>
        <span id="ov-status-msg" class="text-[11px] text-slate-400">جاري جلب القراءات الحية...</span>
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        ${renderKpi('kpi-cpu', 'حمل المعالج', 'cpu', 'blue', '--', 'جاري القراءة...', 'kpi-cpu-sub')}
        ${renderKpi('kpi-ram', 'الذاكرة (RAM)', 'memory-stick', 'purple', '--', 'جاري القراءة...', 'kpi-ram-sub')}
        ${renderKpi('kpi-users', 'المتصلون الآن', 'wifi', 'cyan', '--', 'Hotspot & UserMan', 'kpi-users-sub')}
        ${renderKpi('kpi-uptime', 'وقت التشغيل', 'clock', 'pink', '--', 'الحالة والجهد', 'kpi-uptime-sub')}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-8 glass-card rounded-2xl p-5">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 class="font-bold text-base">مراقب الترافيك المباشر</h3>
              <p class="text-xs" style="color: var(--text-muted);">معدل التحميل (Rx) والرفع (Tx) الفعلي Mbps</p>
            </div>
            <div class="flex items-center gap-4 text-xs" dir="ltr">
              <span class="inline-flex items-center gap-1.5 text-cyan-400 font-semibold"><span class="w-2.5 h-2.5 rounded-full bg-cyan-400"></span> Rx</span>
              <span class="inline-flex items-center gap-1.5 text-purple-400 font-semibold"><span class="w-2.5 h-2.5 rounded-full bg-purple-400"></span> Tx</span>
            </div>
          </div>
          <div class="relative h-64">
            <canvas id="trafficChart"></canvas>
          </div>
        </div>

        <div class="lg:col-span-4 glass-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h3 class="font-bold text-base">توزيع الجلسات</h3>
            <p class="text-xs mb-4" style="color: var(--text-muted);">UserMan vs Hotspot</p>
          </div>
          <div class="relative h-48 flex justify-center">
            <canvas id="sessionsChart"></canvas>
          </div>
          <div class="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-center text-xs">
            <div><div id="ov-um-count" class="font-bold text-blue-400">0</div><div style="color: var(--text-muted);">UserMan</div></div>
            <div><div id="ov-hs-count" class="font-bold text-purple-400">0</div><div style="color: var(--text-muted);">Hotspot</div></div>
            <div><div id="ov-prof-count" class="font-bold text-emerald-400">${(state.get('profiles') || []).length}</div><div style="color: var(--text-muted);">الباقات</div></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderKpi(id, title, icon, color, value, subtitle, subId) {
  return `
    <div class="glass-card rounded-2xl p-5">
      <div class="flex items-center justify-between mb-3">
        <span class="text-xs font-medium" style="color: var(--text-secondary);">${title}</span>
        <div class="w-8 h-8 rounded-xl bg-${color}-500/15 flex items-center justify-center text-${color}-400">
          <i data-lucide="${icon}" class="w-4 h-4"></i>
        </div>
      </div>
      <div class="flex items-baseline justify-between">
        <span id="${id}" class="text-2xl font-bold" dir="ltr">${value}</span>
      </div>
      <div id="${subId}" class="text-[10px] mt-2 text-${color}-300" dir="ltr">${subtitle}</div>
    </div>
  `;
}

let trafficChartInstance = null;
let sessionsChartInstance = null;
let liveInterval = null;
let prevTotals = null;

export function initOverviewCharts() {
  prevTotals = null;
  const ctxTraffic = document.getElementById('trafficChart');
  if (ctxTraffic) {
    if (trafficChartInstance) trafficChartInstance.destroy();
    const gradientRx = ctxTraffic.getContext('2d').createLinearGradient(0, 0, 0, 200);
    gradientRx.addColorStop(0, 'rgba(34, 211, 238, 0.4)');
    gradientRx.addColorStop(1, 'rgba(34, 211, 238, 0)');
    const gradientTx = ctxTraffic.getContext('2d').createLinearGradient(0, 0, 0, 200);
    gradientTx.addColorStop(0, 'rgba(168, 85, 247, 0.4)');
    gradientTx.addColorStop(1, 'rgba(168, 85, 247, 0)');

    trafficChartInstance = new Chart(ctxTraffic, {
      type: 'line',
      data: {
        labels: Array(10).fill('').map((_, i) => `-${(10 - i) * 4}s`),
        datasets: [
          { label: 'Rx (Mbps)', data: Array(10).fill(0), borderColor: '#22d3ee', backgroundColor: gradientRx, borderWidth: 2, tension: 0.4, fill: true, pointRadius: 0 },
          { label: 'Tx (Mbps)', data: Array(10).fill(0), borderColor: '#a855f7', backgroundColor: gradientTx, borderWidth: 2, tension: 0.4, fill: true, pointRadius: 0 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { mode: 'index', intersect: false } },
        scales: {
          x: { grid: { display: false, color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#6c7896', font: { size: 10 } } },
          y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#6c7896', font: { size: 10 } }, min: 0 },
        },
        animation: { duration: 0 },
      },
    });
  }

  const ctxSessions = document.getElementById('sessionsChart');
  if (ctxSessions) {
    if (sessionsChartInstance) sessionsChartInstance.destroy();
    sessionsChartInstance = new Chart(ctxSessions, {
      type: 'doughnut',
      data: {
        labels: ['UserMan', 'Hotspot'],
        datasets: [{ data: [0, 0], backgroundColor: ['#3b82f6', '#a855f7'], borderWidth: 0, hoverOffset: 4 }],
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '75%', plugins: { legend: { display: false } } },
    });
  }

  async function poll() {
    if (state.get('activeTab') !== 'overview') return;
    const statusEl = document.getElementById('ov-status-msg');
    try {
      const data = await fetchRouterTelemetry();
      const res = data.resource || {};
      const health = data.health || {};
      const usedRam = Math.max(0, (res.totalMemory || 0) - (res.freeMemory || 0));
      const ramPct = res.totalMemory ? Math.round((usedRam / res.totalMemory) * 100) : 0;
      const umCnt = (data.usermanActive || []).length;
      const hsCnt = (data.hotspotActive || []).length;

      const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setText('kpi-cpu', `${res.cpuLoad ?? 0}%`);
      setText('kpi-cpu-sub', `${res.cpuCount || 1} Cores @ ${res.cpuFreq || 0}MHz`);
      setText('kpi-ram', formatBytes(usedRam));
      setText('kpi-ram-sub', `${ramPct}% / ${formatBytes(res.totalMemory)}`);
      setText('kpi-users', String(umCnt + hsCnt));
      setText('kpi-users-sub', `${umCnt} UserMan • ${hsCnt} Hotspot`);
      setText('kpi-uptime', res.uptime || '--');
      setText('kpi-uptime-sub', `${health.temperature ? health.temperature + '°C' : res.boardName || 'MikroTik'} ${health.voltage ? '/ ' + health.voltage + 'V' : ''}`);
      setText('ov-um-count', String(umCnt));
      setText('ov-hs-count', String(hsCnt));
      if (statusEl) statusEl.textContent = '✓ محدّث: ' + new Date().toLocaleTimeString('ar-EG');

      if (sessionsChartInstance) {
        sessionsChartInstance.data.datasets[0].data = (umCnt + hsCnt) > 0 ? [umCnt, hsCnt] : [1, 1];
        sessionsChartInstance.update();
      }

      const now = Date.now();
      const totalRx = (data.interfaces || []).reduce((s, i) => s + (i.rxByte || 0), 0);
      const totalTx = (data.interfaces || []).reduce((s, i) => s + (i.txByte || 0), 0);
      if (prevTotals && trafficChartInstance) {
        const dt = Math.max(1, (now - prevTotals.time) / 1000);
        const rxMbps = Math.max(0, ((totalRx - prevTotals.rx) * 8) / (dt * 1000000));
        const txMbps = Math.max(0, ((totalTx - prevTotals.tx) * 8) / (dt * 1000000));
        const rxData = trafficChartInstance.data.datasets[0].data;
        const txData = trafficChartInstance.data.datasets[1].data;
        rxData.shift();
        rxData.push(Number(rxMbps.toFixed(2)));
        txData.shift();
        txData.push(Number(txMbps.toFixed(2)));
        trafficChartInstance.update();
      }
      prevTotals = { rx: totalRx, tx: totalTx, time: now };
    } catch (err) {
      if (statusEl) statusEl.textContent = '⚠ ' + err.message;
    }
  }

  poll();
  if (liveInterval) clearInterval(liveInterval);
  liveInterval = setInterval(poll, 4000);
}

export function destroyOverviewCharts() {
  if (trafficChartInstance) { trafficChartInstance.destroy(); trafficChartInstance = null; }
  if (sessionsChartInstance) { sessionsChartInstance.destroy(); sessionsChartInstance = null; }
  if (liveInterval) { clearInterval(liveInterval); liveInterval = null; }
}
