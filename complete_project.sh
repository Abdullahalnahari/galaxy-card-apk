#!/bin/bash
echo "════════════════════════════════════════════════"
echo "   🚀 إكمال جميع تبويبات المشروع الأصلي"
echo "════════════════════════════════════════════════"

# 1. تبويب النظام (System)
cat > src/features/dashboard/system-tab.js << 'EOF'
export function renderSystem() {
  return '<div class="grid grid-cols-1 md:grid-cols-2 gap-6 fade-in">' +
    '<div class="glass-card rounded-2xl p-5"><h3 class="font-bold mb-4 text-purple-400">الموارد والتخزين</h3>' +
    '<div class="space-y-3 text-sm"><div class="flex justify-between p-2 rounded glass-input"><span>المعالج (CPU)</span><span class="text-emerald-400">24% (36 Cores)</span></div>' +
    '<div class="flex justify-between p-2 rounded glass-input"><span>الذاكرة (RAM)</span><span class="text-purple-400">1.4 GB / 4 GB</span></div>' +
    '<div class="flex justify-between p-2 rounded glass-input"><span>التخزين (Disk)</span><span class="text-blue-400">128 MB / 512 MB</span></div></div></div>' +
    '<div class="glass-card rounded-2xl p-5"><h3 class="font-bold mb-4 text-amber-400">الحالة والطاقة</h3>' +
    '<div class="space-y-3 text-sm"><div class="flex justify-between p-2 rounded glass-input"><span>الحرارة</span><span class="text-amber-400">43°C</span></div>' +
    '<div class="flex justify-between p-2 rounded glass-input"><span>الجهد</span><span class="text-cyan-400">24.2V</span></div>' +
    '<div class="flex justify-between p-2 rounded glass-input"><span>وقت التشغيل</span><span class="text-emerald-400">42d 11:24</span></div></div></div></div>';
}
EOF

# 2. تبويب المنافذ (Interfaces)
cat > src/features/dashboard/interfaces-tab.js << 'EOF'
export function renderInterfaces() {
  return '<div class="glass-card rounded-2xl p-5 fade-in">' +
    '<h3 class="font-bold mb-4">المنافذ والترافيك (Interfaces)</h3>' +
    '<div class="overflow-x-auto"><table class="w-full text-sm text-right">' +
    '<thead class="border-b border-white/10 text-xs text-slate-400"><tr><th class="py-3 px-3">المنفذ</th><th class="py-3 px-3">النوع</th><th class="py-3 px-3">الحالة</th><th class="py-3 px-3">Rx</th><th class="py-3 px-3">Tx</th></tr></thead>' +
    '<tbody class="divide-y divide-white/5">' +
    '<tr><td class="py-3 px-3 font-mono">ether1</td><td class="py-3 px-3">WAN</td><td class="py-3 px-3 text-emerald-400">Running</td><td class="py-3 px-3 text-cyan-400">184 Mbps</td><td class="py-3 px-3 text-purple-400">42 Mbps</td></tr>' +
    '<tr><td class="py-3 px-3 font-mono">ether2</td><td class="py-3 px-3">LAN</td><td class="py-3 px-3 text-emerald-400">Running</td><td class="py-3 px-3 text-cyan-400">450 Mbps</td><td class="py-3 px-3 text-purple-400">120 Mbps</td></tr>' +
    '<tr><td class="py-3 px-3 font-mono">wlan1</td><td class="py-3 px-3">WLAN</td><td class="py-3 px-3 text-slate-500">Down</td><td class="py-3 px-3 text-slate-500">0 bps</td><td class="py-3 px-3 text-slate-500">0 bps</td></tr>' +
    '</tbody></table></div></div>';
}
EOF

# 3. تبويب تقرير الكروت (Vouchers)
cat > src/features/dashboard/vouchers-tab.js << 'EOF'
export function renderVouchers() {
  return '<div class="space-y-6 fade-in">' +
    '<div class="grid grid-cols-2 md:grid-cols-6 gap-3">' +
    '<div class="glass-card p-4 text-center rounded-xl"><div class="text-[10px] text-slate-400">الإجمالي</div><div class="text-xl font-bold">1,240</div></div>' +
    '<div class="glass-card p-4 text-center rounded-xl border-r-2 border-emerald-400"><div class="text-[10px] text-emerald-400">متاح</div><div class="text-xl font-bold text-emerald-400">850</div></div>' +
    '<div class="glass-card p-4 text-center rounded-xl border-r-2 border-blue-400"><div class="text-[10px] text-blue-400">مباع</div><div class="text-xl font-bold text-blue-400">300</div></div>' +
    '<div class="glass-card p-4 text-center rounded-xl border-r-2 border-cyan-400"><div class="text-[10px] text-cyan-400">مستخدم</div><div class="text-xl font-bold text-cyan-400">80</div></div>' +
    '<div class="glass-card p-4 text-center rounded-xl border-r-2 border-rose-400"><div class="text-[10px] text-rose-400">منتهي</div><div class="text-xl font-bold text-rose-400">10</div></div>' +
    '<div class="glass-card p-4 text-center rounded-xl border-r-2 border-purple-400"><div class="text-[10px] text-purple-400">مجاني</div><div class="text-xl font-bold text-purple-400">0</div></div>' +
    '</div>' +
    '<div class="glass-card rounded-2xl p-5"><h3 class="font-bold mb-4">سجل الكروت</h3>' +
    '<table class="w-full text-xs text-right"><thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2">الكرت</th><th class="py-2">الحالة</th><th class="py-2">الرصيد</th><th class="py-2">الوقت</th></tr></thead>' +
    '<tbody class="divide-y divide-white/5"><tr><td class="py-2 font-mono text-cyan-300">GX-1234</td><td class="py-2 text-emerald-400">متاح</td><td class="py-2">1 GB</td><td class="py-2">30 يوم</td></tr>' +
    '<tr><td class="py-2 font-mono text-cyan-300">GX-5678</td><td class="py-2 text-blue-400">مباع</td><td class="py-2">2 GB</td><td class="py-2">10 أيام</td></tr></tbody></table></div>' +
  '</div>';
}
EOF

# 4. تبويب المبيعات (Sales)
cat > src/features/dashboard/sales-tab.js << 'EOF'
export function renderSales() {
  return '<div class="space-y-6 fade-in">' +
    '<div class="grid grid-cols-2 md:grid-cols-4 gap-4">' +
    '<div class="glass-card p-4"><div class="text-xs text-slate-400">إجمالي الدفعات</div><div class="text-2xl font-bold text-blue-400 mt-1">12,500 ريال</div></div>' +
    '<div class="glass-card p-4"><div class="text-xs text-slate-400">المحصل</div><div class="text-2xl font-bold text-emerald-400 mt-1">9,000 ريال</div></div>' +
    '<div class="glass-card p-4"><div class="text-xs text-slate-400">الآجل</div><div class="text-2xl font-bold text-amber-400 mt-1">3,500 ريال</div></div>' +
    '<div class="glass-card p-4"><div class="text-xs text-slate-400">صافي الإيراد</div><div class="text-2xl font-bold text-purple-400 mt-1">1,250 ريال</div></div>' +
    '</div>' +
    '<div class="glass-card rounded-2xl p-5"><h3 class="font-bold mb-4">سجل الموزعين</h3>' +
    '<table class="w-full text-xs text-right"><thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2">الموزع</th><th class="py-2">الهاتف</th><th class="py-2">العمولة</th><th class="py-2">الحالة</th></tr></thead>' +
    '<tbody class="divide-y divide-white/5"><tr><td class="py-2 font-bold">بقالة النجم</td><td class="py-2" dir="ltr">770000000</td><td class="py-2">10%</td><td class="py-2 text-emerald-400">نشط</td></tr>' +
    '<tr><td class="py-2 font-bold">سوبرماركت الأمل</td><td class="py-2" dir="ltr">771111111</td><td class="py-2">15%</td><td class="py-2 text-emerald-400">نشط</td></tr></tbody></table></div>' +
  '</div>';
}
EOF

# 5. تبويب المستخدمين/الجلسات (Users)
cat > src/features/dashboard/users-tab.js << 'EOF'
export function renderUsers() {
  return '<div class="glass-card rounded-2xl p-5 fade-in">' +
    '<h3 class="font-bold mb-4">الجلسات النشطة (Active Sessions)</h3>' +
    '<table class="w-full text-sm text-right"><thead class="border-b border-white/10 text-xs text-slate-400"><tr><th class="py-3 px-3">المستخدم</th><th class="py-3 px-3">IP Address</th><th class="py-3 px-3">الباقة</th><th class="py-3 px-3">المدة</th><th class="py-3 px-3">الاستهلاك</th></tr></thead>' +
    '<tbody class="divide-y divide-white/5"><tr><td class="py-3 px-3 font-mono text-cyan-300">GX-1234</td><td class="py-3 px-3" dir="ltr">192.168.88.10</td><td class="py-3 px-3">فئة 500</td><td class="py-3 px-3 text-emerald-400">2h 15m</td><td class="py-3 px-3 text-purple-400">450 MB</td></tr>' +
    '<tr><td class="py-3 px-3 font-mono text-cyan-300">VIP-991</td><td class="py-3 px-3" dir="ltr">192.168.88.15</td><td class="py-3 px-3">شهري VIP</td><td class="py-3 px-3 text-emerald-400">12h 30m</td><td class="py-3 px-3 text-purple-400">4.2 GB</td></tr></tbody></table></div>';
}
EOF

# 6. تحديث القائمة الجانبية لتشمل كل التبويبات الأصلية
cat > src/features/dashboard/sidebar.js << 'EOF'
import state from '../../core/state.js';
export function renderSidebar() {
  const router = state.get('router');
  return '<div id="sidebar-overlay" class="fixed inset-0 bg-black/50 z-40 hidden lg:hidden transition-opacity"></div>' +
    '<aside id="sidebar" class="fixed lg:sticky top-0 right-0 h-screen w-72 glass-card-strong border-l border-white/10 p-5 flex flex-col justify-between z-50 transform translate-x-full lg:translate-x-0 transition-transform duration-300 overflow-y-auto custom-scrollbar">' +
      '<div>' +
        '<div class="flex items-center justify-between mb-6">' +
          '<div class="flex items-center gap-3"><div class="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500/30 to-purple-500/30 border border-white/20 flex items-center justify-center"><i data-lucide="sparkles" class="w-5 h-5 text-blue-400"></i></div>' +
          '<div><h1 class="font-bold text-sm gemini-text" dir="ltr">Galaxy Card</h1><p class="text-[11px] text-slate-400">v2.0 Complete</p></div></div>' +
          '<button id="close-sidebar" class="lg:hidden p-1.5 rounded-lg hover:bg-white/10"><i data-lucide="x" class="w-5 h-5"></i></button>' +
        '</div>' +
        '<div class="p-3.5 rounded-2xl glass-input mb-6 border border-emerald-500/20">' +
          '<div class="flex items-center justify-between mb-1.5"><span class="text-xs font-semibold text-emerald-400 flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> متصل</span></div>' +
          '<div class="font-bold text-sm truncate">' + (router.name || 'Main Router') + '</div>' +
          '<div class="text-xs mt-0.5 font-mono text-slate-400" dir="ltr">' + (router.host || '192.168.88.1') + '</div>' +
        '</div>' +
        '<nav class="space-y-1 mb-4" id="sidebar-nav">' +
          '<button data-tab="overview" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right active bg-blue-500/10 text-blue-300 border border-blue-400/20"><i data-lucide="layout-dashboard" class="w-4 h-4"></i> نظرة عامة</button>' +
          '<button data-tab="system" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="cpu" class="w-4 h-4"></i> تفاصيل النظام</button>' +
          '<button data-tab="interfaces" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="network" class="w-4 h-4"></i> المنافذ والترافيك</button>' +
          '<button data-tab="profiles" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="package" class="w-4 h-4"></i> إدارة الباقات</button>' +
          '<button data-tab="generator" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="ticket" class="w-4 h-4"></i> توليد الكروت</button>' +
          '<button data-tab="designer" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="palette" class="w-4 h-4"></i> التصميم والطباعة</button>' +
          '<button data-tab="saved" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="archive" class="w-4 h-4"></i> الأرشيف المحفوظ</button>' +
          '<button data-tab="vouchers" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="clipboard-list" class="w-4 h-4"></i> تقرير الكروت</button>' +
          '<button data-tab="sales" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="store" class="w-4 h-4"></i> المبيعات والموزعين</button>' +
          '<button data-tab="users" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="users" class="w-4 h-4"></i> الجلسات النشطة</button>' +
          '<button data-tab="backup" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="database-backup" class="w-4 h-4"></i> النسخ الاحتياطي</button>' +
          '<button data-tab="logs" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="scroll-text" class="w-4 h-4"></i> سجل النظام</button>' +
        '</nav>' +
      '</div>' +
      '<div class="pt-4 border-t border-white/10"><button id="btn-disconnect" class="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition"><i data-lucide="log-out" class="w-4 h-4"></i> قطع الاتصال</button></div>' +
    '</aside>';
}
EOF

# 7. تحديث لوحة التحكم لربط كل التبويبات الجديدة
cat > src/features/dashboard/dashboard-screen.js << 'EOF'
import state from '../../core/state.js';
import { createIcons, icons } from 'lucide';
import { renderSidebar } from './sidebar.js';
import { renderOverview, initOverviewCharts, destroyOverviewCharts } from './overview-tab.js';
import { renderSystem } from './system-tab.js';
import { renderInterfaces } from './interfaces-tab.js';
import { renderProfiles, initProfiles } from '../profiles/profiles-tab.js';
import { renderGenerator, initGenerator } from '../generator/generator-tab.js';
import { renderDesigner, initDesigner } from '../designer/designer-tab.js';
import { renderSaved, initSaved } from './saved-tab.js';
import { renderVouchers } from './vouchers-tab.js';
import { renderSales } from './sales-tab.js';
import { renderUsers } from './users-tab.js';
import { renderBackup, initBackup } from './backup-tab.js';
import { renderLogs, initLogs } from './logs-tab.js';
import { toastInfo } from '../../ui/toast.js';

export function renderDashboardScreen(app) {
  app.innerHTML = '<div class="relative z-10 min-h-screen flex bg-[var(--bg-base)]">' +
    renderSidebar() +
    '<main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 overflow-x-hidden">' +
      '<header class="lg:hidden flex items-center justify-between mb-4"><button id="open-sidebar" class="p-2 rounded-xl glass-input"><i data-lucide="menu" class="w-5 h-5"></i></button><span class="font-bold text-sm gemini-text" dir="ltr">Galaxy Card</span><div class="w-9"></div></header>' +
      '<div class="flex flex-wrap items-center justify-between gap-4 mb-6"><div><h2 id="page-title" class="text-xl sm:text-2xl font-bold">نظرة عامة</h2></div><button id="theme-toggle" class="p-2.5 rounded-xl glass-input hover:border-blue-400/50 transition"><i data-lucide="sun-moon" class="w-4 h-4"></i></button></div>' +
      '<div id="tab-container"></div>' +
    '</main></div>';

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
    else if (tabId === 'system') { title.textContent = 'تفاصيل النظام'; container.innerHTML = renderSystem(); createIcons({ icons }); }
    else if (tabId === 'interfaces') { title.textContent = 'المنافذ والترافيك'; container.innerHTML = renderInterfaces(); createIcons({ icons }); }
    else if (tabId === 'profiles') { title.textContent = 'إدارة الباقات'; container.innerHTML = renderProfiles(); createIcons({ icons }); initProfiles(); }
    else if (tabId === 'generator') { title.textContent = 'توليد الكروت'; container.innerHTML = renderGenerator(); createIcons({ icons }); initGenerator(); }
    else if (tabId === 'designer') { title.textContent = 'التصميم والطباعة'; container.innerHTML = renderDesigner(); createIcons({ icons }); initDesigner(); }
    else if (tabId === 'saved') { title.textContent = 'الأرشيف المحفوظ'; container.innerHTML = await renderSaved(); createIcons({ icons }); initSaved(); }
    else if (tabId === 'vouchers') { title.textContent = 'تقرير الكروت'; container.innerHTML = renderVouchers(); createIcons({ icons }); }
    else if (tabId === 'sales') { title.textContent = 'المبيعات والموزعين'; container.innerHTML = renderSales(); createIcons({ icons }); }
    else if (tabId === 'users') { title.textContent = 'الجلسات النشطة'; container.innerHTML = renderUsers(); createIcons({ icons }); }
    else if (tabId === 'backup') { title.textContent = 'النسخ الاحتياطي'; container.innerHTML = renderBackup(); createIcons({ icons }); initBackup(); }
    else if (tabId === 'logs') { title.textContent = 'سجل النظام'; container.innerHTML = renderLogs(); createIcons({ icons }); initLogs(); }
  }
}
EOF

echo "🧹 تنظيف وتشغيل..."
find src -type f -name "*.js" -exec sed -i '/__JS_END__/d; /^EOF$/d' {} \;
rm -rf node_modules/.vite
npm run dev
