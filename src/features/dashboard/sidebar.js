import { checkForUpdates } from "../../core/updater.js";
import state from '../../core/state.js';
import { APP } from '../../config/constants.js';
import { getOwnerProfile } from '../auth/license.js';

export function renderSidebar() {
  const router = state.get('router') || {};
  const lic = state.get('license') || {};
  const isNative = Boolean(
    window.Capacitor &&
      (typeof window.Capacitor.isNativePlatform === 'function'
        ? window.Capacitor.isNativePlatform()
        : window.Capacitor.platform === 'android')
  );
  const guardLabel = isNative ? 'LicenseGuard: Active' : 'ECDSA P-256';

  let licStatusText = 'غير مفعّل';
  let licStatusCls = 'text-amber-300';
  if (lic.active) {
    licStatusCls = 'text-emerald-300';
    if (lic.plan === 'LIFETIME' || !lic.expiresAt) {
      licStatusText = 'مفعّل (مدى الحياة)';
    } else {
      const d = new Date(Number(lic.expiresAt));
      licStatusText =
        'مفعّل حتى ' +
        d.toLocaleDateString('ar-YE', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        });
    }
  }

  const owner = getOwnerProfile();
  const ownerRow = owner.name
    ? '<div class="flex items-center justify-between"><span class="text-slate-400">المالك</span><span class="font-semibold text-slate-200 truncate max-w-[140px]">' +
      owner.name +
      '</span></div>'
    : '';

  const licCardHtml =
    '<div class="p-3 rounded-2xl glass-input mb-3 border border-white/10 text-[11px] space-y-1.5">' +
    ownerRow +
    '<div class="flex items-center justify-between"><span class="text-slate-400">حالة الترخيص</span><span class="font-bold ' +
    licStatusCls +
    '">' +
    licStatusText +
    '</span></div>' +
    '<div class="flex items-center justify-between"><span class="text-slate-400">الحماية</span><span class="font-mono text-[10px] text-cyan-300" dir="ltr">' +
    guardLabel +
    '</span></div>' +
    '<div class="pt-1.5 mt-1.5 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-400">' +
      '<span>الدعم الفني:</span>' +
      '<a href="https://wa.me/967783303489" target="_blank" class="font-mono text-emerald-400 hover:text-emerald-300 font-bold" dir="ltr">783303489</a>' +
    '</div>' +
    (lic.active
      ? ''
      : '<button type="button" id="btn-sidebar-activate" class="w-full mt-1 py-1.5 rounded-xl bg-blue-500/20 text-blue-300 border border-blue-400/30 font-semibold text-[11px] hover:bg-blue-500/30 transition">🔑 إدخال مفتاح التفعيل</button>') +
    '<button type="button" id="btn-check-update" class="w-full mt-1 py-1.5 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/25 font-semibold text-[11px] hover:bg-cyan-500/25 transition">🔄 التحقق من التحديثات (v' +
    (APP.VERSION || '3.4.3') +
    ')</button>' +
    '</div>';

  const btnCls =
    'nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-white/5 text-slate-400';
  const subBtnCls =
    'sub-nav-item w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs transition text-right hover:bg-white/5 text-slate-400';

  return (
    '<div id="sidebar-overlay" class="fixed inset-0 bg-black/50 z-40 hidden lg:hidden transition-opacity"></div>' +
    '<aside id="sidebar" class="fixed lg:sticky top-0 right-0 h-screen w-72 glass-card-strong border-l border-white/10 p-5 flex flex-col justify-between z-50 transform translate-x-full lg:translate-x-0 transition-transform duration-300 overflow-y-auto custom-scrollbar">' +
      '<div>' +
        '<div class="flex items-center justify-between mb-4">' +
          '<div class="flex items-center gap-3">' +
            '<img src="./galaxy-logo.png" alt="جلاكسي نت" class="w-12 h-12 rounded-2xl object-cover border border-cyan-400/30 shadow-lg shadow-cyan-500/10" onerror="this.style.display=\'none\'" />' +
            '<div>' +
              '<h1 class="font-bold text-sm text-white leading-tight">جلاكسي نت</h1>' +
              '<p class="text-[10px] font-bold tracking-wider text-cyan-300" dir="ltr">GALAXY NET</p>' +
              '<p class="text-[9px] text-slate-400 mt-0.5">تصميم وبرمجة الشبكات</p>' +
            '</div>' +
          '</div>' +
          '<button id="close-sidebar" class="lg:hidden p-1.5 rounded-lg hover:bg-white/10"><i data-lucide="x" class="w-5 h-5"></i></button>' +
        '</div>' +

        '<div class="p-3.5 rounded-2xl glass-input mb-4 border border-emerald-500/20">' +
          '<div class="flex items-center justify-between mb-1"><span class="text-xs font-semibold text-emerald-400 flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> متصل</span></div>' +
          '<div class="font-bold text-sm truncate">' +
          (router.name || 'Main Router') +
          '</div>' +
          '<div class="text-xs mt-0.5 font-mono text-slate-400" dir="ltr">' +
          (router.host || '172.16.0.1') +
          ':' +
          (router.port || 8728) +
          '</div>' +
        '</div>' +

        '<nav class="space-y-1 mb-4" id="sidebar-nav">' +
          '<div class="px-3 pt-1 pb-1 text-[10px] font-bold text-slate-500">المراقبة والنظام</div>' +
          '<button data-tab="overview" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right active bg-blue-500/10 text-blue-300 border border-blue-400/20"><i data-lucide="layout-dashboard" class="w-4 h-4"></i> نظرة عامة</button>' +
          '<button data-tab="system" class="' + btnCls + '"><i data-lucide="cpu" class="w-4 h-4"></i> تفاصيل النظام</button>' +
          '<button data-tab="interfaces" class="' + btnCls + '"><i data-lucide="network" class="w-4 h-4"></i> المنافذ والترافيك</button>' +
          '<button data-tab="security" class="nav-item w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-amber-500/10 text-amber-300"><i data-lucide="shield-alert" class="w-4 h-4"></i> مراقبة الشبكة والأمان</button>' +
          '<button data-tab="logs" class="' + btnCls + '"><i data-lucide="scroll-text" class="w-4 h-4"></i> سجل النظام</button>' +

          '<div class="px-3 pt-3 pb-1 text-[10px] font-bold text-cyan-400/80">الأنظمة الرئيسية</div>' +

          '<div>' +
            '<button data-tab="userman" data-toggle-group="userman-sub" class="nav-item w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-cyan-500/10 text-cyan-300">' +
              '<span class="flex items-center gap-3"><i data-lucide="shield-check" class="w-4 h-4"></i> قسم اليوزر منجر</span>' +
              '<i data-lucide="chevron-down" class="w-3.5 h-3.5 opacity-70 transition-transform"></i>' +
            '</button>' +
            '<div id="userman-sub" class="mr-5 mt-1 pr-2 border-r border-cyan-500/20 space-y-0.5">' +
              '<button type="button" data-parent-tab="userman" data-sub-match="اليوزرات" class="' + subBtnCls + '">• اليوزرات والكروت</button>' +
              '<button type="button" data-parent-tab="userman" data-sub-match="الباقات" class="' + subBtnCls + '">• الباقات (إضافة / تعديل)</button>' +
              '<button type="button" data-parent-tab="userman" data-sub-match="توليد" class="' + subBtnCls + '">• توليد وطباعة الكروت</button>' +
              '<button type="button" data-parent-tab="userman" data-sub-match="بروفايلات" class="' + subBtnCls + '">• بروفايلات السيرفر</button>' +
              '<button type="button" data-parent-tab="userman" data-sub-match="الجلسات" class="' + subBtnCls + '">• الجلسات والإجمالي</button>' +
              '<button type="button" data-parent-tab="userman" data-sub-match="المبيعات" class="' + subBtnCls + '">• المبيعات والتقارير</button>' +
              '<button type="button" data-parent-tab="userman" data-sub-match="الصيانة" class="' + subBtnCls + '">• الصيانة والنسخ الاحتياطي</button>' +
            '</div>' +
          '</div>' +

          '<div class="pt-1">' +
            '<button data-tab="hotspot" data-toggle-group="hotspot-sub" class="nav-item w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-sm transition text-right hover:bg-purple-500/10 text-purple-300">' +
              '<span class="flex items-center gap-3"><i data-lucide="wifi" class="w-4 h-4"></i> قسم الهوتسبوت</span>' +
              '<i data-lucide="chevron-down" class="w-3.5 h-3.5 opacity-70 transition-transform"></i>' +
            '</button>' +
            '<div id="hotspot-sub" class="mr-5 mt-1 pr-2 border-r border-purple-500/20 space-y-0.5">' +
              '<button type="button" data-parent-tab="hotspot" data-sub-match="المستخدمين" class="' + subBtnCls + '">• المستخدمون والكروت</button>' +
              '<button type="button" data-parent-tab="hotspot" data-sub-match="البروفايلات" class="' + subBtnCls + '">• الباقات والبروفايلات</button>' +
              '<button type="button" data-parent-tab="hotspot" data-sub-match="النشط" class="' + subBtnCls + '">• المتصلون حالياً</button>' +
              '<button type="button" data-parent-tab="hotspot" data-sub-match="توليد" class="' + subBtnCls + '">• توليد وطباعة الكروت</button>' +
            '</div>' +
          '</div>' +

          '<div class="px-3 pt-3 pb-1 text-[10px] font-bold text-slate-500">التصميم والمبيعات والأرشيف</div>' +
          '<button data-tab="designer" class="' + btnCls + '"><i data-lucide="palette" class="w-4 h-4"></i> مصمم الكروت</button>' +
          '<button data-tab="sales" class="' + btnCls + '"><i data-lucide="store" class="w-4 h-4"></i> المبيعات والموزعين</button>' +
          '<button data-tab="vouchers" class="' + btnCls + '"><i data-lucide="clipboard-list" class="w-4 h-4"></i> تقرير الكروت</button>' +
          '<button data-tab="saved" class="' + btnCls + '"><i data-lucide="archive" class="w-4 h-4"></i> الأرشيف المحفوظ</button>' +
          '<button data-tab="backup" class="' + btnCls + '"><i data-lucide="database-backup" class="w-4 h-4"></i> النسخ الاحتياطي</button>' +
        '</nav>' +
      '</div>' +
      licCardHtml +
      '<div class="pt-3 border-t border-white/10"><button id="btn-disconnect" class="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition"><i data-lucide="log-out" class="w-4 h-4"></i> قطع الاتصال</button></div>' +
    '</aside>'
  );
}

document.addEventListener('click', (e) => {
  const upd = e.target.closest('#btn-check-update');
  if (upd) {
    checkForUpdates({ silent: false });
    return;
  }

  const toggleBtn = e.target.closest('[data-toggle-group]');
  if (toggleBtn) {
    const groupEl = document.getElementById(toggleBtn.getAttribute('data-toggle-group'));
    if (groupEl) groupEl.classList.toggle('hidden');
    return;
  }

  const subBtn = e.target.closest('[data-sub-match]');
  if (subBtn) {
    const parentTab = subBtn.getAttribute('data-parent-tab');
    const keyword = subBtn.getAttribute('data-sub-match');
    const mainTabBtn = document.querySelector(`[data-tab="${parentTab}"]`);
    if (mainTabBtn) mainTabBtn.click();

    setTimeout(() => {
      const candidates = Array.from(document.querySelectorAll('main button, [id*="tab"] button'));
      const target = candidates.find(
        (b) => !b.closest('#sidebar') && b.textContent && b.textContent.includes(keyword)
      );
      if (target) target.click();
    }, 150);
  }
});
