import {
  loadNetworkSettings,
  saveNetworkSettings,
  calcTierPricing,
  exportSettingsJson,
} from '../../core/network-settings.js';
import { loadPosPoints, savePosPoints } from '../../core/sales-store.js';
import { toastSuccess, toastError, toastInfo } from '../../ui/toast.js';

let currentStep = 0; // 0 = overview list, 1..8 = wizard steps
let settings = null;

const STEPS = [
  { id: 1, title: 'صفحة الدخول واسم الشبكة', icon: '🌐', desc: 'هوية الشبكة وبيانات الدعم الفني' },
  { id: 2, title: 'الصيانة والنسخ الاحتياطي', icon: '🛡️', desc: 'نسخة من الكروت كل 5 ساعات ووقت الصيانة' },
  { id: 3, title: 'فئات وبادئات الكروت', icon: '🎟️', desc: 'الفئات الرسمية وأسعارها وبادئة كل فئة' },
  { id: 4, title: 'الشحن الفوري وبوت الواتساب', icon: '⚡', desc: 'إعدادات الربط المستقبلي مع سيرفر VPS' },
  { id: 5, title: 'نسب العمولة والتسعير', icon: '💹', desc: 'حساب تلقائي لسعر الموزع والوكيل والبقالة' },
  { id: 6, title: 'الحصالة والعمولات', icon: '💰', desc: 'رصيد المشترك وتحويل الرصيد وعمولة الكرت' },
  { id: 7, title: 'اجمع واربح (الولاء)', icon: '🎁', desc: 'جائزة مجانية بعد عدد محدد من الكروت' },
  { id: 8, title: 'الموزعون والمراجعة النهائية', icon: '👥', desc: 'إضافة موزع سريع واعتماد الإعدادات' },
];

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toggleRow(id, label, desc, checked) {
  return `
    <label class="flex items-center justify-between gap-3 p-3 rounded-xl glass-input cursor-pointer border border-white/5 hover:border-cyan-400/30 transition">
      <div class="min-w-0">
        <div class="text-xs font-bold text-slate-100">${label}</div>
        ${desc ? `<div class="text-[10px] text-slate-400 mt-0.5">${desc}</div>` : ''}
      </div>
      <input type="checkbox" id="${id}" ${checked ? 'checked' : ''} class="w-4 h-4 accent-emerald-500 shrink-0" />
    </label>
  `;
}

function markStepDone(stepId) {
  if (!settings.completedSteps.includes(stepId)) {
    settings.completedSteps.push(stepId);
  }
}

function renderProgressHeader() {
  const doneCount = settings.completedSteps.length;
  const pct = Math.round((doneCount / STEPS.length) * 100);
  const stepTitle =
    currentStep === 0
      ? `جاهز ${doneCount} من ${STEPS.length}`
      : `الخطوة ${currentStep} من ${STEPS.length} — ${STEPS[currentStep - 1].title}`;

  return `
    <div class="glass-card rounded-2xl p-4 border border-cyan-500/20">
      <div class="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div>
          <h3 class="font-bold text-sm text-white flex items-center gap-2">🧰 ضبط الإعدادات</h3>
          <p class="text-[11px] text-slate-400 mt-0.5">${stepTitle}</p>
        </div>
        <div class="flex items-center gap-2">
          <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${doneCount === STEPS.length ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' : 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/30'}">${pct}%</span>
          ${currentStep !== 0 ? `<button type="button" id="wiz-show-list" class="px-2.5 py-1 rounded-lg glass-input text-[11px] hover:bg-white/10">القائمة</button>` : ''}
        </div>
      </div>
      <div class="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div class="h-full bg-gradient-to-l from-emerald-400 to-cyan-400 transition-all duration-300" style="width:${pct}%"></div>
      </div>
    </div>
  `;
}

function renderStepOverview() {
  return `
    <div class="space-y-2.5">
      ${STEPS.map((st) => {
        const isDone = settings.completedSteps.includes(st.id);
        return `
          <button type="button" data-wiz-goto="${st.id}" class="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl glass-card border border-white/10 hover:border-cyan-400/40 transition text-right">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-base shrink-0">${st.icon}</div>
              <div class="min-w-0">
                <div class="text-xs font-bold text-slate-100">${st.id}. ${st.title}</div>
                <div class="text-[10px] text-slate-400 truncate mt-0.5">${st.desc}</div>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${isDone ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' : 'bg-white/5 text-slate-400 border border-white/10'}">
              ${isDone ? 'جاهز ✓' : 'ضبط'}
            </span>
          </button>
        `;
      }).join('')}
      <div class="grid grid-cols-2 gap-2 pt-2">
        <button type="button" id="wiz-start-seq" class="py-2.5 px-4 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs font-bold hover:bg-emerald-500/30 transition">
          ▶ بدء المعالج خطوة بخطوة
        </button>
        <button type="button" id="wiz-export-json" class="py-2.5 px-4 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 text-xs font-bold hover:bg-cyan-500/25 transition">
          💾 تصدير الإعدادات JSON
        </button>
      </div>
    </div>
  `;
}

function renderPricingTableHtml() {
  return `
    <div class="space-y-2 mt-3" id="wiz-pricing-preview">
      ${settings.tiers
        .map((t) => {
          const p = calcTierPricing(t.faceValue, settings.commissions);
          return `
            <div class="p-3 rounded-xl glass-input border border-white/10">
              <div class="flex items-center justify-between mb-2">
                <span class="text-xs font-bold text-cyan-300">${esc(t.name)}</span>
                <span class="text-[10px] text-slate-400">قيمته ${p.faceValue} ريال</span>
              </div>
              <div class="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                <div class="p-1.5 rounded-lg bg-white/5"><div class="text-slate-400">الموزع</div><div class="font-bold text-emerald-300 font-mono mt-0.5">${p.distributor}</div></div>
                <div class="p-1.5 rounded-lg bg-white/5"><div class="text-slate-400">الوكيل</div><div class="font-bold text-cyan-300 font-mono mt-0.5">${p.agent}</div></div>
                <div class="p-1.5 rounded-lg bg-white/5"><div class="text-slate-400">البقالة</div><div class="font-bold text-amber-300 font-mono mt-0.5">${p.grocery}</div></div>
                <div class="p-1.5 rounded-lg bg-white/5"><div class="text-slate-400">العميل</div><div class="font-bold text-slate-200 font-mono mt-0.5">${p.client}</div></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderCurrentStepBody() {
  if (currentStep === 0) return renderStepOverview();

  if (currentStep === 1) {
    return `
      <div class="glass-card rounded-2xl p-4 space-y-3">
        <div class="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/20 text-[11px] text-cyan-200">
          تُستخدم هذه البيانات في صفحة دخول الهوتسبوت وترويسة طباعة الكروت ورسائل الدعم للعملاء.
        </div>
        <div>
          <label class="block text-[11px] text-slate-400 mb-1">اسم الشبكة</label>
          <input id="wiz-net-name" type="text" value="${esc(settings.networkName)}" class="w-full px-3 py-2 rounded-xl glass-input text-xs" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">رقم الدعم الفني</label>
            <input id="wiz-support-phone" type="tel" dir="ltr" value="${esc(settings.supportPhone)}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left" />
          </div>
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">رقم الواتساب</label>
            <input id="wiz-wa-phone" type="tel" dir="ltr" value="${esc(settings.whatsappPhone)}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left" />
          </div>
        </div>
        <div>
          <label class="block text-[11px] text-slate-400 mb-1">رابط DNS الهوتسبوت (مثال: g.net)</label>
          <input id="wiz-dns" type="text" dir="ltr" value="${esc(settings.dnsName)}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left" />
        </div>
        <div>
          <label class="block text-[11px] text-slate-400 mb-1">رسالة الترحيب بصفحة الدخول</label>
          <input id="wiz-welcome" type="text" value="${esc(settings.loginWelcome)}" class="w-full px-3 py-2 rounded-xl glass-input text-xs" />
        </div>
      </div>
    `;
  }

  if (currentStep === 2) {
    return `
      <div class="glass-card rounded-2xl p-4 space-y-3">
        <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/20 text-[11px] text-emerald-200">
          تذكير بالنسخ الاحتياطي الدوري لحماية كروتك وإعداداتك قبل أي تغيير على الراوتر.
        </div>
        ${toggleRow('wiz-auto-backup', 'تفعيل النسخ الاحتياطي الدوري', 'يحفظ نسخة من الإعدادات والبيانات المحلية دورياً', settings.autoBackupEnabled)}
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">الفاصل الزمني (ساعات)</label>
            <input id="wiz-backup-hours" type="number" min="1" max="48" value="${Number(settings.backupIntervalHours) || 5}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono" />
          </div>
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">وقت الصيانة اليومي</label>
            <input id="wiz-maint-time" type="time" value="${esc(settings.maintenanceTime || '03:00')}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono" />
          </div>
        </div>
        <button type="button" id="wiz-backup-now" class="w-full py-2 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 text-xs font-bold hover:bg-cyan-500/25 transition">
          💾 تنزيل نسخة احتياطية من الإعدادات الآن
        </button>
      </div>
    `;
  }

  if (currentStep === 3) {
    return `
      <div class="glass-card rounded-2xl p-4 space-y-3">
        <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/20 text-[11px] text-amber-200">
          حدد الفئات الرسمية وبادئة كل فئة. تُستخدم تلقائياً في حساب العمولات والأسعار.
        </div>
        <div class="space-y-2">
          ${settings.tiers
            .map(
              (t, idx) => `
              <div class="flex items-center gap-2 p-2.5 rounded-xl glass-input border border-white/10">
                <input data-tier-name="${idx}" type="text" value="${esc(t.name)}" placeholder="اسم الفئة" class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-white/5 text-xs border border-white/10" />
                <input data-tier-val="${idx}" type="number" min="1" value="${Number(t.faceValue) || 0}" placeholder="السعر" class="w-20 px-2 py-1.5 rounded-lg bg-white/5 text-xs font-mono border border-white/10 text-center" />
                <input data-tier-pfx="${idx}" type="text" maxlength="4" dir="ltr" value="${esc(t.prefix || '')}" placeholder="بادئة" class="w-14 px-2 py-1.5 rounded-lg bg-white/5 text-xs font-mono border border-white/10 text-center" />
                ${settings.tiers.length > 1 ? `<button type="button" data-tier-del="${idx}" class="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 text-xs">🗑</button>` : ''}
              </div>
            `
            )
            .join('')}
        </div>
        <button type="button" id="wiz-add-tier" class="w-full py-2 rounded-xl bg-white/5 text-cyan-300 border border-dashed border-cyan-400/30 text-xs font-bold hover:bg-cyan-500/10 transition">
          + إضافة فئة جديدة
        </button>
      </div>
    `;
  }

  if (currentStep === 4) {
    const ir = settings.instantRecharge;
    return `
      <div class="glass-card rounded-2xl p-4 space-y-3">
        <div class="p-2.5 rounded-xl bg-purple-500/10 border border-purple-400/20 text-[11px] text-purple-200">
          تعمل ميزات الشحن الفوري وبوت الواتساب عبر سيرفر خارجي (VPS) متصل بالراوتر — يمكنك تجهيز الإعدادات الآن وربطها بالسيرفر في المرحلة التالية.
        </div>
        ${toggleRow('wiz-ir-enabled', 'تفعيل وضع الشحن الفوري', 'يُفعّل واجهة الشحن عند ربط السيرفر', ir.enabled)}
        ${toggleRow('wiz-ir-autologin', 'الدخول التلقائي بعد الشحن', 'يدخل جوال المشترك المسجّل مباشرة دون كتابة الأرقام', ir.autoLogin)}
        <div>
          <label class="block text-[11px] text-slate-400 mb-1">كلمة طلب الكرت عبر الواتساب</label>
          <input id="wiz-ir-keyword" type="text" value="${esc(ir.whatsappKeyword || 'كرت')}" class="w-full px-3 py-2 rounded-xl glass-input text-xs" />
        </div>
        <div>
          <label class="block text-[11px] text-slate-400 mb-1">رابط سيرفر VPS (اختياري حالياً)</label>
          <input id="wiz-ir-url" type="url" dir="ltr" placeholder="https://api.example.com" value="${esc(ir.vpsUrl || '')}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left" />
        </div>
      </div>
    `;
  }

  if (currentStep === 5) {
    const c = settings.commissions;
    return `
      <div class="glass-card rounded-2xl p-4 space-y-3">
        <div class="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/20 text-[11px] text-cyan-200">
          اكتب نسبة كل فئة مرة واحدة، والأسعار تُحسب تلقائياً لكل كرت (مثال: كرت 200 بنسبة 10% يُحسب 180 ريال).
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">نسبة الموزع %</label>
            <input id="wiz-comm-dist" type="number" min="0" max="50" step="0.5" value="${Number(c.distributorPct) || 0}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-center" />
          </div>
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">نسبة الوكيل %</label>
            <input id="wiz-comm-agent" type="number" min="0" max="50" step="0.5" value="${Number(c.agentPct) || 0}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-center" />
          </div>
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">نسبة البقالة %</label>
            <input id="wiz-comm-grocery" type="number" min="0" max="50" step="0.5" value="${Number(c.groceryPct) || 0}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-center" />
          </div>
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">خصم العميل %</label>
            <input id="wiz-comm-client" type="number" min="0" max="50" step="0.5" value="${Number(c.clientPct) || 0}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-center" />
          </div>
        </div>
        ${renderPricingTableHtml()}
      </div>
    `;
  }

  if (currentStep === 6) {
    const w = settings.wallet;
    return `
      <div class="glass-card rounded-2xl p-4 space-y-2.5">
        <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/20 text-[11px] text-emerald-200">
          الحصالة هي رصيد للمشترك في صفحة الدخول يكسب فيه من الكروت والعمولات ويشتري منه لاحقاً.
        </div>
        ${toggleRow('wiz-w-enabled', 'تفعيل الحصالة للمشتركين', '', w.enabled)}
        ${toggleRow('wiz-w-transfer', 'تحويل الرصيد بين المشتركين', '', w.allowTransfer)}
        ${toggleRow('wiz-w-buy', 'شراء الكروت من رصيد الحصالة', '', w.allowBuyFromWallet)}
        ${toggleRow('wiz-w-agent-topup', 'الموزعون والعملاء يشحنون حصالة المشترك', '', w.allowAgentTopup)}
        <div class="grid grid-cols-2 gap-2 pt-1">
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">عمولة العميل عند الشحن %</label>
            <input id="wiz-w-cb-client" type="number" min="0" max="50" step="0.5" value="${Number(w.clientTopupBonusPct) || 0}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-center" />
          </div>
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">عمولة الوكيل عند الشحن %</label>
            <input id="wiz-w-cb-agent" type="number" min="0" max="50" step="0.5" value="${Number(w.agentTopupBonusPct) || 0}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-center" />
          </div>
        </div>
        <div class="pt-2 border-t border-white/10">
          <div class="text-[11px] font-bold text-slate-300 mb-2">عمولة المشترك من الكرت المطبوع (ريال)</div>
          <div class="space-y-1.5">
            ${settings.tiers
              .map(
                (t) => `
                <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl glass-input">
                  <span class="text-xs text-slate-200">${esc(t.name)}</span>
                  <input data-cb-tier="${esc(t.id)}" type="number" min="0" value="${Number(w.printedCardCashback?.[t.id]) || 0}" class="w-20 px-2 py-1 rounded-lg bg-white/5 text-xs font-mono text-center border border-white/10" />
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  if (currentStep === 7) {
    const l = settings.loyalty;
    return `
      <div class="glass-card rounded-2xl p-4 space-y-3">
        <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/20 text-[11px] text-amber-200">
          كل كرت يدخل به المشترك يُحسب له مرة واحدة، وعند اكتمال العدد يربح كرتاً مجانياً.
        </div>
        ${toggleRow('wiz-l-enabled', 'تفعيل برنامج «اجمع واربح»', '', l.enabled)}
        <div>
          <label class="block text-[11px] text-slate-400 mb-1">عدد الكروت المطلوبة للجائزة (2 إلى 100)</label>
          <input id="wiz-l-count" type="number" min="2" max="100" value="${Number(l.cardsRequired) || 10}" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-center" />
        </div>
        <div>
          <label class="block text-[11px] text-slate-400 mb-1">وصف الجائزة</label>
          <input id="wiz-l-reward" type="text" value="${esc(l.rewardDesc)}" class="w-full px-3 py-2 rounded-xl glass-input text-xs" />
        </div>
        ${toggleRow('wiz-l-auto', 'صرف الجائزة تلقائياً عند اكتمال العدد', '', l.autoGrant)}
      </div>
    `;
  }

  // Step 8: Quick distributor add + summary
  return `
    <div class="glass-card rounded-2xl p-4 space-y-3">
      <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/20 text-[11px] text-emerald-200">
        ملخص جاهزية الشبكة — يمكنك إضافة موزع جديد مباشرة إلى قسم المبيعات والموزعين.
      </div>
      <div class="p-3 rounded-xl glass-input border border-white/10 space-y-2">
        <div class="text-xs font-bold text-cyan-300">+ إضافة موزع / بقالة سريع</div>
        <div class="grid grid-cols-2 gap-2">
          <input id="wiz-pos-name" type="text" placeholder="اسم الموزع أو البقالة" class="px-2.5 py-2 rounded-lg bg-white/5 text-xs border border-white/10" />
          <input id="wiz-pos-phone" type="tel" dir="ltr" placeholder="77xxxxxxx" class="px-2.5 py-2 rounded-lg bg-white/5 text-xs font-mono text-left border border-white/10" />
        </div>
        <button type="button" id="wiz-add-pos" class="w-full py-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 text-xs font-bold hover:bg-cyan-500/30 transition">
          إضافة الموزع
        </button>
      </div>
      <div id="wiz-pos-count" class="text-[11px] text-slate-400 text-center">جارٍ تحميل عدد الموزعين...</div>
      <div class="space-y-1.5 text-[11px]">
        <div class="flex justify-between p-2 rounded-lg bg-white/5"><span class="text-slate-400">الشبكة</span><span class="font-bold text-slate-100">${esc(settings.networkName)}</span></div>
        <div class="flex justify-between p-2 rounded-lg bg-white/5"><span class="text-slate-400">عدد الفئات</span><span class="font-bold text-cyan-300">${settings.tiers.length} فئات</span></div>
        <div class="flex justify-between p-2 rounded-lg bg-white/5"><span class="text-slate-400">النسخ الاحتياطي</span><span class="font-bold text-emerald-300">${settings.autoBackupEnabled ? `كل ${settings.backupIntervalHours} ساعات` : 'معطّل'}</span></div>
        <div class="flex justify-between p-2 rounded-lg bg-white/5"><span class="text-slate-400">اجمع واربح</span><span class="font-bold text-amber-300">${settings.loyalty.enabled ? `كل ${settings.loyalty.cardsRequired} كروت` : 'معطّل'}</span></div>
      </div>
    </div>
  `;
}

function renderFooterActions() {
  if (currentStep === 0) return '';
  const isLast = currentStep === STEPS.length;
  return `
    <div class="flex gap-2 pt-1">
      <button type="button" id="wiz-prev" class="px-4 py-2.5 rounded-xl glass-input text-xs font-semibold hover:bg-white/10 transition" ${currentStep === 1 ? 'disabled style="opacity:.4"' : ''}>السابق</button>
      <button type="button" id="wiz-skip" class="px-3 py-2.5 rounded-xl glass-input text-xs text-slate-400 hover:bg-white/10 transition">تخطي</button>
      <button type="button" id="wiz-save-next" class="flex-1 py-2.5 rounded-xl bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 text-xs font-bold hover:bg-emerald-500/35 transition">
        ${isLast ? '✓ حفظ وإنهاء' : 'حفظ والتالي ←'}
      </button>
    </div>
  `;
}

function saveCurrentStepFields() {
  if (currentStep === 1) {
    settings.networkName = document.getElementById('wiz-net-name')?.value.trim() || settings.networkName;
    settings.supportPhone = document.getElementById('wiz-support-phone')?.value.trim() || settings.supportPhone;
    settings.whatsappPhone = document.getElementById('wiz-wa-phone')?.value.trim() || settings.whatsappPhone;
    settings.dnsName = document.getElementById('wiz-dns')?.value.trim() || settings.dnsName;
    settings.loginWelcome = document.getElementById('wiz-welcome')?.value.trim() || settings.loginWelcome;
  } else if (currentStep === 2) {
    settings.autoBackupEnabled = Boolean(document.getElementById('wiz-auto-backup')?.checked);
    settings.backupIntervalHours = Math.max(1, Math.min(48, Number(document.getElementById('wiz-backup-hours')?.value) || 5));
    settings.maintenanceTime = document.getElementById('wiz-maint-time')?.value || '03:00';
  } else if (currentStep === 3) {
    settings.tiers = settings.tiers.map((t, idx) => ({
      ...t,
      name: document.querySelector(`[data-tier-name="${idx}"]`)?.value.trim() || t.name,
      faceValue: Math.max(1, Number(document.querySelector(`[data-tier-val="${idx}"]`)?.value) || t.faceValue),
      prefix: (document.querySelector(`[data-tier-pfx="${idx}"]`)?.value || '').trim().toUpperCase(),
    }));
  } else if (currentStep === 4) {
    settings.instantRecharge = {
      enabled: Boolean(document.getElementById('wiz-ir-enabled')?.checked),
      autoLogin: Boolean(document.getElementById('wiz-ir-autologin')?.checked),
      whatsappKeyword: document.getElementById('wiz-ir-keyword')?.value.trim() || 'كرت',
      vpsUrl: document.getElementById('wiz-ir-url')?.value.trim() || '',
    };
  } else if (currentStep === 5) {
    settings.commissions = {
      distributorPct: Math.max(0, Math.min(50, Number(document.getElementById('wiz-comm-dist')?.value) || 0)),
      agentPct: Math.max(0, Math.min(50, Number(document.getElementById('wiz-comm-agent')?.value) || 0)),
      groceryPct: Math.max(0, Math.min(50, Number(document.getElementById('wiz-comm-grocery')?.value) || 0)),
      clientPct: Math.max(0, Math.min(50, Number(document.getElementById('wiz-comm-client')?.value) || 0)),
    };
  } else if (currentStep === 6) {
    const cb = { ...(settings.wallet.printedCardCashback || {}) };
    document.querySelectorAll('[data-cb-tier]').forEach((inp) => {
      cb[inp.dataset.cbTier] = Math.max(0, Number(inp.value) || 0);
    });
    settings.wallet = {
      enabled: Boolean(document.getElementById('wiz-w-enabled')?.checked),
      allowTransfer: Boolean(document.getElementById('wiz-w-transfer')?.checked),
      allowBuyFromWallet: Boolean(document.getElementById('wiz-w-buy')?.checked),
      allowAgentTopup: Boolean(document.getElementById('wiz-w-agent-topup')?.checked),
      clientTopupBonusPct: Math.max(0, Math.min(50, Number(document.getElementById('wiz-w-cb-client')?.value) || 0)),
      agentTopupBonusPct: Math.max(0, Math.min(50, Number(document.getElementById('wiz-w-cb-agent')?.value) || 0)),
      printedCardCashback: cb,
    };
  } else if (currentStep === 7) {
    settings.loyalty = {
      enabled: Boolean(document.getElementById('wiz-l-enabled')?.checked),
      cardsRequired: Math.max(2, Math.min(100, Number(document.getElementById('wiz-l-count')?.value) || 10)),
      rewardDesc: document.getElementById('wiz-l-reward')?.value.trim() || 'كرت مجاني',
      autoGrant: Boolean(document.getElementById('wiz-l-auto')?.checked),
    };
  }

  markStepDone(currentStep);
  settings = saveNetworkSettings(settings);
}

function rerender() {
  const root = document.getElementById('wizard-root');
  if (!root) return;
  root.innerHTML = renderProgressHeader() + renderCurrentStepBody() + renderFooterActions();
  bindEvents();
}

function bindEvents() {
  document.getElementById('wiz-show-list')?.addEventListener('click', () => {
    currentStep = 0;
    rerender();
  });
  document.getElementById('wiz-start-seq')?.addEventListener('click', () => {
    currentStep = 1;
    rerender();
  });
  document.getElementById('wiz-export-json')?.addEventListener('click', () => {
    exportSettingsJson(settings);
    toastSuccess('تم تصدير ملف الإعدادات بنجاح');
  });
  document.querySelectorAll('[data-wiz-goto]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentStep = Number(btn.dataset.wizGoto) || 1;
      rerender();
    });
  });

  // Step 2 backup now
  document.getElementById('wiz-backup-now')?.addEventListener('click', () => {
    settings.lastBackupAt = new Date().toISOString();
    saveNetworkSettings(settings);
    exportSettingsJson(settings);
    toastSuccess('تم أخذ نسخة احتياطية من الإعدادات');
  });

  // Step 3 add/delete tier
  document.getElementById('wiz-add-tier')?.addEventListener('click', () => {
    const id = 't_' + Date.now();
    settings.tiers.push({ id, name: 'فئة جديدة', faceValue: 300, distributorPrice: 290, clientPrice: 300, prefix: 'D' });
    rerender();
  });
  document.querySelectorAll('[data-tier-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.tierDel);
      if (settings.tiers.length > 1) {
        settings.tiers.splice(idx, 1);
        rerender();
      }
    });
  });

  // Step 5 live pricing preview recalculation
  if (currentStep === 5) {
    ['wiz-comm-dist', 'wiz-comm-agent', 'wiz-comm-grocery', 'wiz-comm-client'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', () => {
        settings.commissions = {
          distributorPct: Number(document.getElementById('wiz-comm-dist')?.value) || 0,
          agentPct: Number(document.getElementById('wiz-comm-agent')?.value) || 0,
          groceryPct: Number(document.getElementById('wiz-comm-grocery')?.value) || 0,
          clientPct: Number(document.getElementById('wiz-comm-client')?.value) || 0,
        };
        const box = document.getElementById('wiz-pricing-preview');
        if (box) box.outerHTML = renderPricingTableHtml();
      });
    });
  }

  // Step 8 quick add POS + count
  if (currentStep === 8) {
    loadPosPoints()
      .then((list) => {
        const el = document.getElementById('wiz-pos-count');
        if (el) el.textContent = `عدد الموزعين ونقاط البيع المسجلين حالياً: ${list.length}`;
      })
      .catch(() => {});

    document.getElementById('wiz-add-pos')?.addEventListener('click', async () => {
      const name = document.getElementById('wiz-pos-name')?.value.trim();
      const phone = document.getElementById('wiz-pos-phone')?.value.trim();
      if (!name) return toastError('اكتب اسم الموزع أولاً');
      try {
        const list = await loadPosPoints();
        list.push({
          id: 'pos_' + Date.now(),
          pointNumber: 'POS-' + (101 + list.length),
          pointName: name,
          ownerName: name,
          phone: phone || '',
          commissionPct: Number(settings.commissions.groceryPct) || 5,
          minStockAlert: 25,
          allocations: [],
          createdAt: new Date().toISOString(),
        });
        await savePosPoints(list);
        toastSuccess('تم إضافة الموزع: ' + name);
        rerender();
      } catch (err) {
        toastError('تعذر حفظ الموزع: ' + (err.message || err));
      }
    });
  }

  // Footer navigation
  document.getElementById('wiz-prev')?.addEventListener('click', () => {
    if (currentStep > 1) {
      currentStep--;
      rerender();
    }
  });
  document.getElementById('wiz-skip')?.addEventListener('click', () => {
    if (currentStep < STEPS.length) {
      currentStep++;
      rerender();
    } else {
      currentStep = 0;
      rerender();
    }
  });
  document.getElementById('wiz-save-next')?.addEventListener('click', () => {
    saveCurrentStepFields();
    if (currentStep < STEPS.length) {
      toastSuccess(`تم حفظ الخطوة ${currentStep}`);
      currentStep++;
      rerender();
    } else {
      settings.wizardCompleted = true;
      saveNetworkSettings(settings);
      toastSuccess('اكتمل إعداد النظام بالكامل 🎉');
      currentStep = 0;
      rerender();
    }
  });
}

export function renderSetupWizard() {
  settings = loadNetworkSettings();
  currentStep = 0;
  return `<div id="wizard-root" class="space-y-4 fade-in">${renderProgressHeader()}${renderCurrentStepBody()}${renderFooterActions()}</div>`;
}

export function initSetupWizard() {
  if (!settings) settings = loadNetworkSettings();
  bindEvents();
  toastInfo('يمكنك ضبط الإعدادات خطوة بخطوة');
}
