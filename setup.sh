#!/bin/bash
echo "====================================================="
echo "  Galaxy Card Generator - Auto Installer (Final)"
echo "====================================================="

# 1. تنظيف شامل لأي بقايا
find src -type f -name "*.js" -exec sed -i '/__JS_END__/d; /^EOF$/d' {} \;

# 2. إنشاء ملف المبيعات (Sales)
cat > src/features/dashboard/sales-tab.js << 'EOF'
export function renderSales() {
  return '<div class="space-y-6 fade-in">' +
    '<div class="grid grid-cols-2 md:grid-cols-4 gap-4">' +
      '<div class="glass-card rounded-2xl p-4"><div class="text-xs text-slate-400">إجمالي المبيعات</div><div class="text-xl font-bold text-blue-400 mt-1">12,500</div></div>' +
      '<div class="glass-card rounded-2xl p-4"><div class="text-xs text-slate-400">المحصل</div><div class="text-xl font-bold text-emerald-400 mt-1">9,000</div></div>' +
      '<div class="glass-card rounded-2xl p-4"><div class="text-xs text-slate-400">الآجل</div><div class="text-xl font-bold text-amber-400 mt-1">3,500</div></div>' +
      '<div class="glass-card rounded-2xl p-4"><div class="text-xs text-slate-400">صافي العمولة</div><div class="text-xl font-bold text-purple-400 mt-1">1,250</div></div>' +
    '</div>' +
    '<div class="glass-card rounded-2xl p-5">' +
      '<h3 class="font-bold mb-4">قائمة الموزعين (Demo)</h3>' +
      '<div class="text-xs text-slate-400 text-center py-8">سيتم بناء نظام الموزعين المتكامل قريباً.</div>' +
    '</div>' +
  '</div>';
}
export function initSales() {}
EOF

# 3. إنشاء ملف تقرير الكروت (Vouchers)
cat > src/features/dashboard/vouchers-tab.js << 'EOF'
export function renderVouchers() {
  return '<div class="space-y-6 fade-in">' +
    '<div class="grid grid-cols-3 md:grid-cols-6 gap-3">' +
      '<div class="glass-card rounded-2xl p-3 text-center"><div class="text-xs text-slate-400">الإجمالي</div><div class="text-lg font-bold text-white mt-1">1,500</div></div>' +
      '<div class="glass-card rounded-2xl p-3 text-center"><div class="text-xs text-emerald-400">متاح</div><div class="text-lg font-bold text-emerald-400 mt-1">1,240</div></div>' +
      '<div class="glass-card rounded-2xl p-3 text-center"><div class="text-xs text-blue-400">مباع</div><div class="text-lg font-bold text-blue-400 mt-1">200</div></div>' +
      '<div class="glass-card rounded-2xl p-3 text-center"><div class="text-xs text-cyan-400">مستخدم</div><div class="text-lg font-bold text-cyan-400 mt-1">50</div></div>' +
      '<div class="glass-card rounded-2xl p-3 text-center"><div class="text-xs text-rose-400">منتهي</div><div class="text-lg font-bold text-rose-400 mt-1">10</div></div>' +
      '<div class="glass-card rounded-2xl p-3 text-center"><div class="text-xs text-purple-400">مجاني</div><div class="text-lg font-bold text-purple-400 mt-1">0</div></div>' +
    '</div>' +
    '<div class="glass-card rounded-2xl p-5">' +
      '<h3 class="font-bold mb-4">حالة الكروت</h3>' +
      '<div class="text-xs text-slate-400 text-center py-8">سيتم جلب بيانات الكروت الحقيقية من MikroTik هنا.</div>' +
    '</div>' +
  '</div>';
}
export function initVouchers() {}
EOF

# 4. تحديث الشريط الجانبي (Sidebar)
cat > src/features/dashboard/sidebar.js << 'EOF'
import state from '../../core/state.js';
export function renderSidebar() {
  const router = state.get('router');
  return '<div id="sidebar-overlay" class="fixed inset-0 bg-black/50 z-40 hidden lg:hidden transition-opacity"></div>' +
    '<aside id="sidebar" class="fixed lg:sticky top-0 right-0 h-screen w-72 glass-card-strong border-l border-white/10 p-5 flex flex-col justify-between z-50 transform translate-x-full lg:translate-x-0 transition-transform duration-300">' +
      '<div>' +
        '<div class="flex items-center justify-between mb-6">' +
          '<div class="flex items-center gap-3">' +
            '<div class="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500/30 to-purple-500/30 border border-white/20 flex items-center justify-center"><i data-lucide="sparkles" class="w-5 h-5 text-blue-400"></i></div>' +
            '<div><h1 class="font-bold text-sm gemini-text" dir="ltr">Galaxy Card</h1><p class="text-[11px] text-slate-400">v2.0</p></div>' +
          '</div>' +
          '<button id="close-sidebar" class="lg:hidden p-1.5 rounded-lg hover:bg-white/10"><i data-lucide="x" class="w-5 h-5"></i></button>' +
        '</div>' +
        '<div class="p-3.5 rounded-2xl glass-input mb-6 border border-emerald-500/20">' +
          '<div class="flex items-center justify-between mb-1.5"><span class="text-xs font-semibold text-emerald-400 flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> متصل</span></div>' +
          '<div class="font-bold text-sm truncate">' + (router.name || 'Main Router') + '</div>' +
          '<div class="text-xs mt-0.5 font-mono text-slate-400" dir="ltr">' + (router.host || '192.168.88.1') + '</div>' +
        '</div>' +
        '<nav class="space-y-1" id="sidebar-nav">' +
          '<button data-tab="overview" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right active bg-blue-500/10 text-blue-300 border border-blue-400/20"><i data-lucide="layout-dashboard" class="w-4 h-4"></i> نظرة عامة</button>' +
          '<button data-tab="profiles" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="package" class="w-4 h-4"></i> إدارة الباقات</button>' +
          '<button data-tab="generator" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="ticket" class="w-4 h-4"></i> توليد الكروت</button>' +
          '<button data-tab="designer" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="palette" class="w-4 h-4"></i> التصميم والطباعة</button>' +
          '<button data-tab="saved" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="archive" class="w-4 h-4"></i> الأرشيف المحفوظ</button>' +
          '<button data-tab="vouchers" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="clipboard-list" class="w-4 h-4"></i> تقرير الكروت</button>' +
          '<button data-tab="sales" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="store" class="w-4 h-4"></i> المبيعات والموزعين</button>' +
          '<button data-tab="backup" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="database-backup" class="w-4 h-4"></i> النسخ الاحتياطي</button>' +
          '<button data-tab="logs" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400"><i data-lucide="scroll-text" class="w-4 h-4"></i> سجل النظام</button>' +
        '</nav>' +
      '</div>' +
      '<div class="pt-4 border-t border-white/10"><button id="btn-disconnect" class="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition"><i data-lucide="log-out" class="w-4 h-4"></i> قطع الاتصال</button></div>' +
    '</aside>';
}
EOF

# 5. تحديث الراوتر للوحة التحكم
cat > src/features/dashboard/dashboard-screen.js << 'EOF'
import state from '../../core/state.js';
import { createIcons, icons } from 'lucide';
import { renderSidebar } from './sidebar.js';
import { renderOverview, initOverviewCharts, destroyOverviewCharts } from './overview-tab.js';
import { renderGenerator, initGenerator } from '../generator/generator-tab.js';
import { renderDesigner, initDesigner } from '../designer/designer-tab.js';
import { renderSaved, initSaved } from './saved-tab.js';
import { renderLogs, initLogs } from './logs-tab.js';
import { renderProfiles, initProfiles } from '../profiles/profiles-tab.js';
import { renderBackup, initBackup } from './backup-tab.js';
import { renderSales, initSales } from './sales-tab.js';
import { renderVouchers, initVouchers } from './vouchers-tab.js';
import { toastInfo } from '../../ui/toast.js';

export function renderDashboardScreen(app) {
  app.innerHTML = '<div class="relative z-10 min-h-screen flex bg-[var(--bg-base)]">' +
    renderSidebar() +
    '<main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 overflow-x-hidden">' +
      '<header class="lg:hidden flex items-center justify-between mb-4">' +
        '<button id="open-sidebar" class="p-2 rounded-xl glass-input"><i data-lucide="menu" class="w-5 h-5"></i></button>' +
        '<span class="font-bold text-sm gemini-text" dir="ltr">Galaxy Card</span><div class="w-9"></div>' +
      '</header>' +
      '<div class="flex flex-wrap items-center justify-between gap-4 mb-6">' +
        '<div><h2 id="page-title" class="text-xl sm:text-2xl font-bold">نظرة عامة</h2></div>' +
        '<button id="theme-toggle" class="p-2.5 rounded-xl glass-input hover:border-blue-400/50 transition"><i data-lucide="sun-moon" class="w-4 h-4"></i></button>' +
      '</div>' +
      '<div id="tab-container"></div>' +
    '</main></div>';

  createIcons({ icons });
  switchTab('overview');

  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  const openBtn = document.getElementById('open-sidebar');
  const closeBtn = document.getElementById('close-sidebar');

  const toggleSidebar = () => {
    sidebar.classList.toggle('translate-x-full');
    overlay.classList.toggle('hidden');
  };
  if (openBtn) openBtn.addEventListener('click', toggleSidebar);
  if (closeBtn) closeBtn.addEventListener('click', toggleSidebar);
  if (overlay) overlay.addEventListener('click', toggleSidebar);

  document.getElementById('btn-disconnect').addEventListener('click', () => {
    state.patch({ router: { ...state.get('router'), connected: false } });
    state.set('bootStage', 'router');
  });

  document.getElementById('theme-toggle').addEventListener('click', () => {
    const next = state.get('theme') === 'dark' ? 'light' : 'dark';
    state.set('theme', next);
    document.documentElement.classList.toggle('light-theme', next === 'light');
    toastInfo(next === 'dark' ? 'المظهر داكن' : 'المظهر فاتح');
  });

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', async () => {
      const tabId = btn.dataset.tab;
      document.querySelectorAll('.nav-item').forEach(b => {
        b.classList.remove('active', 'bg-blue-500/10', 'text-blue-300', 'border-blue-400/20');
        b.classList.add('text-slate-400', 'hover:bg-white/5');
      });
      btn.classList.add('active', 'bg-blue-500/10', 'text-blue-300', 'border', 'border-blue-400/20');
      btn.classList.remove('text-slate-400', 'hover:bg-white/5');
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

    if (tabId === 'overview') {
      title.textContent = 'نظرة عامة';
      container.innerHTML = renderOverview();
      createIcons({ icons });
      initOverviewCharts();
    } else if (tabId === 'generator') {
      title.textContent = 'توليد الكروت';
      container.innerHTML = renderGenerator();
      createIcons({ icons });
      initGenerator();
    } else if (tabId === 'designer') {
      title.textContent = 'استوديو التصميم';
      container.innerHTML = renderDesigner();
      createIcons({ icons });
      initDesigner();
    } else if (tabId === 'saved') {
      title.textContent = 'الأرشيف المحفوظ';
      container.innerHTML = await renderSaved();
      createIcons({ icons });
      initSaved();
    } else if (tabId === 'logs') {
      title.textContent = 'سجل النظام';
      container.innerHTML = renderLogs();
      createIcons({ icons });
      initLogs();
    } else if (tabId === 'profiles') {
      title.textContent = 'إدارة الباقات';
      container.innerHTML = renderProfiles();
      createIcons({ icons });
      initProfiles();
    } else if (tabId === 'backup') {
      title.textContent = 'النسخ الاحتياطي';
      container.innerHTML = renderBackup();
      createIcons({ icons });
      initBackup();
    } else if (tabId === 'sales') {
      title.textContent = 'المبيعات والموزعين';
      container.innerHTML = renderSales();
      createIcons({ icons });
      initSales();
    } else if (tabId === 'vouchers') {
      title.textContent = 'تقرير حالة الكروت';
      container.innerHTML = renderVouchers();
      createIcons({ icons });
      initVouchers();
    } else {
      title.textContent = 'قيد الإنشاء';
      container.innerHTML = '<div class="glass-card-strong rounded-3xl p-8 text-center space-y-4 fade-in"><div class="text-3xl">🚧</div><p>قريباً</p></div>';
    }
  }
}
EOF

# 6. التأكد من ملف النسخ الاحتياطي (إذا لم يكن موجوداً)
if [ ! -f src/features/dashboard/backup-tab.js ]; then
cat > src/features/dashboard/backup-tab.js << 'EOF'
import { getSecret, setSecret } from '../../core/storage.js';
import { toastSuccess, toastError } from '../../ui/toast.js';
export function renderBackup() {
  return '<div class="grid grid-cols-1 md:grid-cols-2 gap-6 fade-in"><div class="glass-card-strong rounded-2xl p-6 space-y-4"><h3 class="font-bold text-lg text-blue-400">إنشاء نسخة احتياطية</h3><p class="text-xs text-slate-400">تصدير جميع البيانات في ملف JSON.</p><button id="btn-export-backup" class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn mt-4">📥 تنزيل النسخة</button></div><div class="glass-card-strong rounded-2xl p-6 space-y-4"><h3 class="font-bold text-lg text-emerald-400">استعادة نسخة</h3><p class="text-xs text-slate-400">استعادة البيانات من ملف.</p><input type="file" id="import-file" accept=".json" class="hidden" /><button id="btn-import-backup" class="w-full py-3 rounded-xl text-sm font-semibold glass-input border-emerald-400/40 text-emerald-300 mt-4">📤 رفع ملف</button></div></div>';
}
export function initBackup() {
  document.getElementById('btn-export-backup').addEventListener('click', async () => {
    const data = { license: await getSecret('license_record'), routers: await getSecret('saved_routers'), profiles: await getSecret('custom_profiles'), batches: await getSecret('saved_batches'), exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = 'galaxy_backup.json'; a.click(); URL.revokeObjectURL(url); toastSuccess('تم التصدير');
  });
  document.getElementById('btn-import-backup').addEventListener('click', () => document.getElementById('import-file').click());
  document.getElementById('import-file').addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.license) await setSecret('license_record', data.license);
        if (data.routers) await setSecret('saved_routers', data.routers);
        if (data.profiles) await setSecret('custom_profiles', data.profiles);
        if (data.batches) await setSecret('saved_batches', data.batches);
        toastSuccess('تمت الاستعادة!'); setTimeout(() => location.reload(), 1500);
      } catch { toastError('ملف غير صالح'); }
    }; reader.readAsText(file);
  });
}
EOF
fi

# 7. التأكد من ملف الباقات (إذا لم يكن موجوداً)
if [ ! -f src/features/profiles/profiles-tab.js ]; then
mkdir -p src/features/profiles
cat > src/features/profiles/profiles-tab.js << 'EOF'
import state from '../../core/state.js';
import { setSecret } from '../../core/storage.js';
import { toastSuccess } from '../../ui/toast.js';
export function renderProfiles() {
  let profiles = state.get('profiles') || [];
  let h = '<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 fade-in"><div class="lg:col-span-4 glass-card-strong rounded-2xl p-5"><h3 class="font-bold mb-4">إضافة باقة</h3><form id="prof-form" class="space-y-3"><input id="p-name" type="text" placeholder="اسم الباقة" required class="w-full px-3 py-2 rounded-xl glass-input text-sm" /><input id="p-price" type="number" value="500" class="w-full px-3 py-2 rounded-xl glass-input text-sm" /><select id="p-system" class="w-full px-2 py-2 rounded-xl glass-input text-sm"><option value="Hotspot">Hotspot</option><option value="UserMan">UserMan</option></select><button type="submit" class="w-full py-2 rounded-xl text-sm gemini-btn">حفظ</button></form></div><div class="lg:col-span-8 glass-card rounded-2xl p-5"><div id="prof-grid" class="grid grid-cols-2 gap-4">';
  profiles.forEach(p => { h += '<div class="p-3 rounded-xl glass-input"><div class="font-bold text-cyan-300">' + p.name + '</div><div class="text-xs text-slate-400">' + p.price + ' ريال</div></div>'; });
  h += '</div></div></div>'; return h;
}
export async function initProfiles() {
  document.getElementById('prof-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    let profiles = state.get('profiles') || [];
    profiles.push({ id: 'p_' + Date.now(), name: document.getElementById('p-name').value, price: Number(document.getElementById('p-price').value), system: document.getElementById('p-system').value });
    state.set('profiles', profiles); await setSecret('custom_profiles', profiles);
    toastSuccess('تمت الإضافة'); document.getElementById('tab-container').innerHTML = renderProfiles(); initProfiles();
  });
}
EOF
fi

# 8. مسح أي بقايا وتشغيل
find src -type f -name "*.js" -exec sed -i '/^EOF$/d' {} \;
echo "✅ تم تثبيت جميع الملفات بنجاح!"
echo "⏳ جارٍ تشغيل السيرفر..."
rm -rf node_modules/.vite
npm run dev
