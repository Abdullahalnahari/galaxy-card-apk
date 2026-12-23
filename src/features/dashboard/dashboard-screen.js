import state from '../../core/state.js';
import { createIcons, icons } from 'lucide';
import { renderSidebar } from './sidebar.js';
import { renderOverview, initOverviewCharts, destroyOverviewCharts } from './overview-tab.js';
import { renderSystem, initSystem } from './system-tab.js';
import { renderInterfaces, initInterfaces } from './interfaces-tab.js';
import { renderProfiles, initProfiles } from '../profiles/profiles-tab.js';
import { renderGenerator, initGenerator } from '../generator/generator-tab.js';
import { renderDesigner, initDesigner } from '../designer/designer-tab.js';
import { renderSaved, initSaved } from './saved-tab.js';
import { renderVouchers, initVouchers } from './vouchers-tab.js';
import { renderSales, initSales } from './sales-tab.js';
import { renderUsers, initUsers } from './users-tab.js';
import { renderBackup, initBackup } from './backup-tab.js';
import { renderSetupWizard, initSetupWizard } from './setup-wizard-tab.js';
import { renderPortalTab, initPortalTab } from './portal-tab.js';
import { renderInstantTab, initInstantTab } from './instant-tab.js';
import { renderLogs, initLogs } from './logs-tab.js';
import { renderUserMan, initUserMan } from './userman-tab.js';
import { renderHotspot, initHotspot } from './hotspot-tab.js';
import { renderNetworkSecurity, initNetworkSecurity } from './network-security-tab.js';
import { toastInfo } from '../../ui/toast.js';
import { getTrialRemaining, buildAdminWhatsAppUrl } from '../auth/license.js';
import { TRIAL } from '../../config/constants.js';

export function renderDashboardScreen(app) {
  const licInfo = state.get('license') || {};
  const routerInfo = state.get('router') || {};
  const trialRemainingNow = getTrialRemaining();
  const trialBannerHtml = (licInfo.active || trialRemainingNow > 0) ? '' :
    '<div id="trial-banner" class="p-3.5 rounded-2xl border border-amber-400/35 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3 mb-4">' +
      '<div class="text-xs leading-relaxed">' +
        '<strong class="text-rose-300">🔒 انتهت صلاحية التجربة:</strong> ' +
        '<span class="text-slate-200">يرجى إرسال بيانات التفعيل إلى واتساب الإدارة للحصول على مفتاح النسخة الكاملة.</span>' +
      '</div>' +
      '<div class="flex items-center gap-2">' +
        '<a href="' + buildAdminWhatsAppUrl({ deviceId: licInfo.deviceId, serial: licInfo.mikrotikSerial || routerInfo.serial, routerName: routerInfo.name || routerInfo.host }) + '" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 hover:bg-emerald-500/30 transition">📤 واتساب الإدارة</a>' +
        '<button type="button" id="btn-open-activation" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/25 text-amber-200 border border-amber-400/40 hover:bg-amber-500/35 transition">🔑 تفعيل النسخة</button>' +
      '</div>' +
    '</div>';

  app.innerHTML = '<div class="relative z-10 min-h-screen flex bg-[var(--bg-base)]">' +
    renderSidebar() +
    '<main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 overflow-x-hidden">' +
      '<header class="lg:hidden flex items-center justify-between mb-4"><button id="open-sidebar" class="p-2 rounded-xl glass-input"><i data-lucide="menu" class="w-5 h-5"></i></button><span class="font-bold text-sm gemini-text" dir="ltr">Galaxy Card</span><div class="w-9"></div></header>' +
      '<div class="flex flex-wrap items-center justify-between gap-4 mb-6"><div><h2 id="page-title" class="text-xl sm:text-2xl font-bold">نظرة عامة</h2></div><button id="theme-toggle" class="p-2.5 rounded-xl glass-input hover:border-blue-400/50 transition"><i data-lucide="sun-moon" class="w-4 h-4"></i></button></div>' +
      trialBannerHtml + '<div id="tab-container"></div>' +
    '</main></div>';

  const actBtn = document.getElementById('btn-open-activation');
  if (actBtn) actBtn.addEventListener('click', () => state.set('bootStage', 'auth'));
  const sideActBtn = document.getElementById('btn-sidebar-activate');
  if (sideActBtn) sideActBtn.addEventListener('click', () => state.set('bootStage', 'auth'));

  const bindSidebarPower = (btnId, action, confirmMsg, okMsg) => {
    const el = document.getElementById(btnId);
    if (!el) return;
    el.addEventListener('click', async () => {
      if (!confirm(confirmMsg)) return;
      try {
        const router = state.get('router') || {};
        const res = await fetch('/api/mikrotik/power-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ router, action }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'تعذر تنفيذ الأمر');
        toastInfo(okMsg);
      } catch (err) {
        toastInfo('⚠ ' + (err.message || err));
      }
    });
  };
  bindSidebarPower('btn-side-reboot', 'reboot', 'هل أنت متأكد من إعادة تشغيل الراوتر؟ سينقطع الاتصال مؤقتاً.', 'تم إرسال أمر إعادة التشغيل للراوتر');
  bindSidebarPower('btn-side-shutdown', 'shutdown', 'تحذير: سيتم إيقاف تشغيل الراوتر بالكامل! هل أنت متأكد؟', 'تم إرسال أمر إيقاف التشغيل للراوتر');
  createIcons({ icons });
  switchTab('overview');

  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  const openBtn = document.getElementById('open-sidebar');
  const closeBtn = document.getElementById('close-sidebar');
  const toggleSidebar = () => { sidebar.classList.toggle('translate-x-full'); overlay.classList.toggle('hidden'); };
  if (openBtn) openBtn.addEventListener('click', toggleSidebar);
  if (closeBtn) closeBtn.addEventListener('click', toggleSidebar);
  if (overlay) overlay.addEventListener('click', toggleSidebar);

  document.getElementById('btn-disconnect').addEventListener('click', () => { state.patch({ router: { ...state.get('router'), connected: false } }); state.set('bootStage', 'router'); });
  document.getElementById('theme-toggle').addEventListener('click', () => { const next = state.get('theme') === 'dark' ? 'light' : 'dark'; state.set('theme', next); document.documentElement.classList.toggle('light-theme', next === 'light'); toastInfo(next === 'dark' ? 'المظهر داكن' : 'المظهر فاتح'); });

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', async () => {
      const tabId = btn.dataset.tab;
      document.querySelectorAll('.nav-item').forEach(b => { b.classList.remove('active', 'bg-blue-500/10', 'text-blue-300', 'border-blue-400/20'); b.classList.add('text-slate-400', 'hover:bg-white/5'); });
      btn.classList.add('active', 'bg-blue-500/10', 'text-blue-300', 'border', 'border-blue-400/20'); btn.classList.remove('text-slate-400', 'hover:bg-white/5');
      if (window.innerWidth < 1024) toggleSidebar();
      await switchTab(tabId);
    });
  });

  async function switchTab(tabId) {
    state.set('activeTab', tabId);
    const container = document.getElementById('tab-container');
    const title = document.getElementById('page-title');
    destroyOverviewCharts();
    container.innerHTML = '<div class="text-center py-10 text-slate-400">جارٍ التحميل...</div>';

    if (tabId === 'overview') { title.textContent = 'نظرة عامة'; container.innerHTML = renderOverview(); createIcons({ icons }); initOverviewCharts(); }
    else if (tabId === 'system') { title.textContent = 'تفاصيل النظام'; container.innerHTML = renderSystem(); createIcons({ icons }); initSystem(); }
    else if (tabId === 'interfaces') { title.textContent = 'المنافذ والترافيك'; container.innerHTML = renderInterfaces(); createIcons({ icons }); initInterfaces(); }
    else if (tabId === 'profiles') { title.textContent = 'إدارة الباقات'; container.innerHTML = renderProfiles(); createIcons({ icons }); initProfiles(); }
    else if (tabId === 'generator') { title.textContent = 'توليد الكروت'; container.innerHTML = renderGenerator(); createIcons({ icons }); initGenerator(); }
    else if (tabId === 'designer') { title.textContent = 'التصميم والطباعة'; container.innerHTML = renderDesigner(); createIcons({ icons }); initDesigner(); }
    else if (tabId === 'saved') { title.textContent = 'الأرشيف المحفوظ'; container.innerHTML = await renderSaved(); createIcons({ icons }); initSaved(); }
    else if (tabId === 'vouchers') { title.textContent = 'تقرير الكروت'; container.innerHTML = await renderVouchers(); createIcons({ icons }); initVouchers(); }
    else if (tabId === 'sales') { title.textContent = 'المبيعات والموزعين'; container.innerHTML = await renderSales(); createIcons({ icons }); initSales(); }
    else if (tabId === 'users') { title.textContent = 'الجلسات النشطة'; container.innerHTML = renderUsers(); createIcons({ icons }); initUsers(); }
    else if (tabId === 'backup') { title.textContent = 'النسخ الاحتياطي'; container.innerHTML = renderBackup(); createIcons({ icons }); initBackup(); }
    else if (tabId === 'wizard') { title.textContent = 'ضبط الإعدادات'; container.innerHTML = renderSetupWizard(); createIcons({ icons }); initSetupWizard(); }
    else if (tabId === 'portal') { title.textContent = 'صفحة الدخول (Hotspot)'; container.innerHTML = renderPortalTab(); createIcons({ icons }); initPortalTab(); }
    else if (tabId === 'instant') { title.textContent = 'الشحن الفوري والحصالة'; container.innerHTML = renderInstantTab(); createIcons({ icons }); initInstantTab(); }
    else if (tabId === 'userman') { title.textContent = 'قسم اليوزر منجر'; container.innerHTML = renderUserMan(); createIcons({ icons }); initUserMan(); }
    else if (tabId === 'hotspot') { title.textContent = 'قسم الهوتسبوت'; container.innerHTML = renderHotspot(); createIcons({ icons }); initHotspot(); }
    else if (tabId === 'security') { title.textContent = 'مراقبة الشبكة والأمان'; container.innerHTML = renderNetworkSecurity(); createIcons({ icons }); initNetworkSecurity(); }
    else if (tabId === 'logs') { title.textContent = 'سجل النظام'; container.innerHTML = renderLogs(); createIcons({ icons }); initLogs(); }
  }
}
