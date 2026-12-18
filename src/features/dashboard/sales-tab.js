import state from '../../core/state.js';
import { toastSuccess, toastError, toastInfo } from '../../ui/toast.js';
import {
  loadPosPoints,
  savePosPoints,
  loadTransactions,
  saveTransactions,
  loadPayments,
  savePayments,
  getPosFinancials,
  filterByPeriod,
  loadAssignments,
  saveAssignments,
  loadVouchers,
  getNextSerialStart,
  findSerialOverlap,
  traceCardOwner,
  generateBatchCode,
} from '../../core/sales-store.js';
import { generatePosReceiptPDF } from './pos-receipt-pdf.js';

let currentPeriod = 'daily';
let posPoints = [];
let transactions = [];
let payments = [];
let assignments = [];
let vouchers = [];
let lookupQuery = '';
let lookupResult = null;
let lookupSearched = false;

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getProfileOptionsHtml() {
  const profiles = state.get('profiles') || [];
  if (profiles.length === 0) {
    return '<option value="فئة 100 ريال" data-price="100">فئة 100 ريال (100)</option>';
  }
  return profiles
    .map((p) => `<option value="${esc(p.name)}" data-price="${Number(p.price) || 0}">${esc(p.name)} (${Number(p.price) || 0} ريال)</option>`)
    .join('');
}

function computePosPeriodSummary(point, periodTxs) {
  const fin = getPosFinancials(point, payments);
  const txs = periodTxs.filter((t) => t.posId === point.id);
  let sold = 0;
  let used = 0;
  let returned = 0;
  let revenue = 0;

  if (txs.length > 0) {
    txs.forEach((t) => {
      sold += t.sold || 0;
      used += t.used || 0;
      returned += t.returned || 0;
      revenue += (t.sold || 0) * (t.price || 0);
    });
  } else if (currentPeriod === 'yearly') {
    sold = fin.soldTotal;
    used = (point.allocations || []).reduce((a, x) => a + (x.used || 0), 0);
    returned = (point.allocations || []).reduce((a, x) => a + (x.returned || 0), 0);
    revenue = fin.grossSoldValue;
  }

  const commission = Math.round((revenue * fin.pct) / 100);
  return { ...fin, periodSold: sold, periodUsed: used, periodReturned: returned, periodRevenue: revenue, periodCommission: commission };
}


function getBatchesForPos(posId) {
  return (assignments || []).filter((a) => a.posId === posId && (a.batchCode || a.batchName));
}

function renderBatchOptionsForPos(posId) {
  const list = getBatchesForPos(posId);
  let opts = list.map((a) => {
    const code = a.batchCode || a.batchName;
    return `<option value="${esc(code)}">${esc(code)} — ${esc(a.profileName)} (${a.qty} كرت)</option>`;
  }).join('');
  opts += `<option value="__NEW__">+ كود تحصيل جديد (${generateBatchCode('PAY')})</option>`;
  return opts;
}

function getDefaultPayBatchCode(posId) {
  const list = getBatchesForPos(posId);
  if (list.length > 0) return list[0].batchCode || list[0].batchName;
  return generateBatchCode('PAY');
}

function renderSalesContent() {
  const periodTxs = filterByPeriod(transactions, currentPeriod, 'date');

  let sumAvailable = 0;
  let sumSold = 0;
  let sumUsed = 0;
  let sumReturned = 0;
  let sumRevenue = 0;
  let sumPaid = 0;
  let sumDebt = 0;
  const lowStockList = [];

  const rowsHtml = posPoints.map((pt) => {
    const st = computePosPeriodSummary(pt, periodTxs);
    sumAvailable += st.available;
    sumSold += st.periodSold;
    sumUsed += st.periodUsed;
    sumReturned += st.periodReturned;
    sumRevenue += st.periodRevenue;
    sumPaid += st.paidAmount;
    sumDebt += st.remainingDebt;

    if (st.isLowStock) {
      lowStockList.push({ pointName: pt.pointName, pointNumber: pt.pointNumber, available: st.available, minAlert: st.minAlert });
    }

    const typesSummary = (pt.allocations || [])
      .map((a) => {
        const av = Math.max(0, (a.total || 0) - (a.sold || 0) - (a.returned || 0));
        return `<span class="inline-block px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] mr-1 mb-1">${esc(a.profileName)}: <b>${a.total || 0}</b> (متاح ${av})</span>`;
      })
      .join('') || '<span class="text-slate-500 text-[10px]">لا توجد دفعات</span>';

    const stockBadge = st.isLowStock
      ? `<span class="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">⚠️ رصيد منخفض (≤${st.minAlert})</span>`
      : '';

    return `<tr class="hover:bg-white/5 align-top">
      <td class="py-2.5 px-3 font-mono text-cyan-300 font-bold">${esc(pt.pointNumber)}</td>
      <td class="py-2.5 px-3 font-bold">${esc(pt.pointName)}<div>${stockBadge}</div></td>
      <td class="py-2.5 px-3">${esc(pt.ownerName)}<div class="text-[10px] text-slate-400" dir="ltr">${esc(pt.phone || '')}</div></td>
      <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold">${st.pct}%</span></td>
      <td class="py-2.5 px-3 max-w-[200px]">${typesSummary}</td>
      <td class="py-2.5 px-3 text-blue-400 font-bold">${st.periodSold.toLocaleString()}</td>
      <td class="py-2.5 px-3 text-emerald-400 font-bold">${st.available.toLocaleString()}</td>
      <td class="py-2.5 px-3 text-cyan-400 font-bold">${st.periodUsed.toLocaleString()}</td>
      <td class="py-2.5 px-3 text-rose-400 font-bold">${st.periodReturned.toLocaleString()}</td>
      <td class="py-2.5 px-3 text-emerald-300 font-bold">${st.paidAmount.toLocaleString()} ريال</td>
      <td class="py-2.5 px-3 ${st.remainingDebt > 0 ? 'text-amber-300' : 'text-emerald-400'} font-bold">${st.remainingDebt.toLocaleString()} ريال</td>
      <td class="py-2.5 px-3">
        <div class="flex flex-wrap gap-1">
          <button data-stmt-pos="${pt.id}" class="px-2 py-1 rounded bg-purple-500/20 text-purple-300 text-[10px]" title="كشف حساب PDF">📄 كشف حساب</button>
          <button data-edit-pos="${pt.id}" class="px-2 py-1 rounded bg-blue-500/20 text-blue-300 text-[10px]">تعديل</button>
          <button data-del-pos="${pt.id}" class="px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">حذف</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  const lowStockBanner = lowStockList.length > 0
    ? `<div class="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-400/40 flex flex-wrap items-center justify-between gap-2">
        <div class="text-xs text-rose-200">
          <span class="font-bold">⚠️ تنبيه انخفاض رصيد الكروت:</span>
          ${lowStockList.map((l) => `<span class="inline-block px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/30 mx-1">${esc(l.pointName)} (${esc(l.pointNumber)}): متبقي <b>${l.available}</b> كرت</span>`).join('')}
        </div>
      </div>`
    : '';

  const periodLabels = [
    ['daily', 'تقرير يومي'],
    ['weekly', 'تقرير أسبوعي'],
    ['monthly', 'تقرير شهري'],
    ['yearly', 'تقرير سنوي'],
  ];

  const posSelectOpts = posPoints
    .map((pt) => `<option value="${pt.id}">${esc(pt.pointNumber)} - ${esc(pt.pointName)}</option>`)
    .join('');

  const methodLabels = { cash: '💵 نقد', wallet: '📱 محفظة', credit: '📝 آجل' };
  const recentPaymentsHtml = payments.slice(0, 15).map((pay) => {
    const mLabel = methodLabels[pay.paymentMethod || 'cash'] || '💵 نقد';
    const pt = posPoints.find((p) => p.id === pay.posId);
    const ptLabel = pt ? `${pt.pointNumber} - ${pt.pointName}` : 'نقطة محذوفة';
    return `<tr class="hover:bg-white/5">
      <td class="py-2 px-3 font-mono text-cyan-300">${esc(pay.batchCode || '—')}</td>
      <td class="py-2 px-3">${esc(ptLabel)}</td>
      <td class="py-2 px-3 text-xs">${mLabel}</td>
      <td class="py-2 px-3 text-emerald-400 font-bold">${Number(pay.amount || 0).toLocaleString()} ريال</td>
      <td class="py-2 px-3 text-slate-300">${esc(pay.note || '—')}</td>
      <td class="py-2 px-3 text-[10px] text-slate-400">${new Date(pay.date).toLocaleString('ar-EG')}</td>
      <td class="py-2 px-3">
        <button data-pay-pdf="${pay.id}" class="px-2 py-1 rounded bg-blue-500/20 text-blue-300 text-[10px]">🖨 سند قبض PDF</button>
      </td>
    </tr>`;
  }).join('');

  return `<div class="space-y-5 fade-in">
    ${lowStockBanner}

    <!-- أزرار الفترة الزمنية -->
    <div class="flex flex-wrap items-center justify-between gap-3 glass-card rounded-2xl p-4">
      <div class="flex flex-wrap gap-2">
        ${periodLabels.map(([id, lbl]) => {
          const active = currentPeriod === id ? 'bg-blue-500 text-white' : 'glass-input text-slate-300 hover:bg-white/10';
          return `<button data-period="${id}" class="pos-period-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${active}">${lbl}</button>`;
        }).join('')}
      </div>
      <button id="btn-export-sales-csv" class="px-3 py-1.5 rounded-xl glass-input text-xs text-emerald-300 border border-emerald-400/30">📊 تصدير تقرير نقاط البيع CSV</button>
    </div>

    <!-- بطاقات الملخص -->
    <div class="grid grid-cols-2 md:grid-cols-7 gap-3">
      <div class="glass-card p-3 rounded-xl border-r-2 border-blue-400"><div class="text-[10px] text-slate-400">المباع</div><div class="text-lg font-bold text-blue-400 mt-1">${sumSold.toLocaleString()}</div></div>
      <div class="glass-card p-3 rounded-xl border-r-2 border-emerald-400"><div class="text-[10px] text-slate-400">المتاح</div><div class="text-lg font-bold text-emerald-400 mt-1">${sumAvailable.toLocaleString()}</div></div>
      <div class="glass-card p-3 rounded-xl border-r-2 border-cyan-400"><div class="text-[10px] text-slate-400">المستخدم</div><div class="text-lg font-bold text-cyan-400 mt-1">${sumUsed.toLocaleString()}</div></div>
      <div class="glass-card p-3 rounded-xl border-r-2 border-rose-400"><div class="text-[10px] text-slate-400">الراجع</div><div class="text-lg font-bold text-rose-400 mt-1">${sumReturned.toLocaleString()}</div></div>
      <div class="glass-card p-3 rounded-xl border-r-2 border-purple-400"><div class="text-[10px] text-slate-400">مبيعات الفترة</div><div class="text-base font-bold text-purple-300 mt-1">${sumRevenue.toLocaleString()}</div></div>
      <div class="glass-card p-3 rounded-xl border-r-2 border-emerald-500"><div class="text-[10px] text-slate-400">إجمالي المدفوع</div><div class="text-base font-bold text-emerald-300 mt-1">${sumPaid.toLocaleString()}</div></div>
      <div class="glass-card p-3 rounded-xl border-r-2 border-amber-400"><div class="text-[10px] text-slate-400">الآجل المتبقي</div><div class="text-base font-bold text-amber-300 mt-1">${sumDebt.toLocaleString()}</div></div>
    </div>

    <!-- نماذج الإضافة والحركات والمدفوعات -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <!-- 1. إضافة / تعديل نقطة بيع -->
      <form id="pos-form" class="glass-card-strong rounded-2xl p-4 space-y-2.5">
        <h3 class="font-bold text-sm text-cyan-300">🏪 إضافة / تعديل نقطة بيع</h3>
        <input type="hidden" id="pos-edit-id" value="" />
        <div class="grid grid-cols-2 gap-2">
          <div><label class="block text-[10px] text-slate-400 mb-1">اسم النقطة</label><input id="pos-name" type="text" required placeholder="بقالة النجم" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs" /></div>
          <div><label class="block text-[10px] text-slate-400 mb-1">رقم النقطة</label><input id="pos-num" type="text" required placeholder="POS-103" dir="ltr" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs text-left" /></div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="block text-[10px] text-slate-400 mb-1">صاحب النقطة</label><input id="pos-owner" type="text" required placeholder="الاسم" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs" /></div>
          <div><label class="block text-[10px] text-slate-400 mb-1">الهاتف</label><input id="pos-phone" type="text" dir="ltr" placeholder="770000000" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs text-left" /></div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="block text-[10px] text-slate-400 mb-1">النسبة % (افتراضي 5%)</label><input id="pos-pct" type="number" min="0" max="50" step="0.5" value="5" dir="ltr" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs text-left" /></div>
          <div><label class="block text-[10px] text-slate-400 mb-1">تنبيه انخفاض الرصيد ≤</label><input id="pos-min-alert" type="number" min="0" value="20" dir="ltr" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs text-left" /></div>
        </div>
        <div class="flex gap-2 pt-1">
          <button type="submit" class="flex-1 py-2 rounded-xl gemini-btn text-xs font-semibold">💾 حفظ نقطة البيع</button>
          <button type="button" id="pos-cancel-edit" class="hidden px-3 py-2 rounded-xl glass-input text-xs">إلغاء</button>
        </div>
      </form>

      <!-- 2. تسليم كروت + سند تسليم PDF -->
      <form id="pos-tx-form" class="glass-card-strong rounded-2xl p-4 space-y-2.5">
        <h3 class="font-bold text-sm text-emerald-300">📦 تسليم دفعة كروت / تسجيل حركة</h3>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="block text-[10px] text-slate-400 mb-1">نقطة البيع</label><select id="tx-pos" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs">${posSelectOpts}</select></div>
          <div><label class="block text-[10px] text-slate-400 mb-1">نوع الكرت (الباقة)</label><select id="tx-profile" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs">${getProfileOptionsHtml()}</select></div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="block text-[10px] text-slate-400 mb-1">العملية</label>
            <select id="tx-action" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs">
              <option value="supply">تسليم كروت جديدة (متاح)</option>
              <option value="sold">تسجيل مبيعات (مباع)</option>
              <option value="used">تسجيل استخدام (مستخدم)</option>
              <option value="returned">تسجيل راجع (مرتجع)</option>
            </select>
          </div>
          <div><label class="block text-[10px] text-slate-400 mb-1">عدد الكروت</label><input id="tx-qty" type="number" min="1" value="50" dir="ltr" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs text-left" /></div>
        </div>
        <div id="tx-supply-extra" class="space-y-1.5">
          <div class="grid grid-cols-3 gap-2">
            <div><label class="block text-[10px] text-slate-400 mb-0.5">كود الدفعة</label><input id="tx-batch-code" type="text" value="${generateBatchCode('BCH')}" dir="ltr" class="w-full px-2 py-1 rounded-lg glass-input text-[11px] text-left font-mono" /></div>
            <div><label class="block text-[10px] text-slate-400 mb-0.5">من تسلسل #</label><input id="tx-serial-start" type="number" min="1" value="${getNextSerialStart(assignments)}" dir="ltr" class="w-full px-2 py-1 rounded-lg glass-input text-xs text-left font-mono" /></div>
            <div><label class="block text-[10px] text-slate-400 mb-0.5">إلى تسلسل #</label><input id="tx-serial-end" type="number" min="1" value="${getNextSerialStart(assignments) + 49}" readonly dir="ltr" class="w-full px-2 py-1 rounded-lg glass-input text-xs text-left font-mono opacity-80" /></div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div><label class="block text-[10px] text-slate-400 mb-0.5">نوع التحصيل</label><select id="tx-pay-method" class="w-full px-2 py-1 rounded-lg glass-input text-xs"><option value="credit">آجل</option><option value="cash">نقد</option><option value="wallet">محفظة</option></select></div>
            <div><label class="block text-[10px] text-slate-400 mb-0.5">المبلغ المستلم الآن</label><input id="tx-paid-now" type="number" min="0" value="0" dir="ltr" class="w-full px-2 py-1 rounded-lg glass-input text-xs text-left" /></div>
          </div>
          <label class="flex items-center gap-2 text-[10px] text-emerald-300 cursor-pointer"><input id="tx-auto-pdf" type="checkbox" checked class="w-3.5 h-3.5 accent-emerald-500" /> توليد سند تسليم PDF تلقائياً</label>
        </div>
        <button type="submit" class="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition">✓ تنفيذ + إصدار السند</button>
      </form>

      <!-- 3. سجل مدفوعات النقطة (المدفوع / الآجل) -->
      <form id="pos-payment-form" class="glass-card-strong rounded-2xl p-4 space-y-2.5">
        <h3 class="font-bold text-sm text-amber-300">💵 تحصيل دفعة مالية من نقطة بيع</h3>
        <div class="grid grid-cols-1 gap-2">
          <div><label class="block text-[10px] text-slate-400 mb-1">نقطة البيع</label><select id="pay-pos" class="w-full px-2.5 py-1.5 rounded-lg glass-input text-xs">${posSelectOpts}</select></div>
          <div class="grid grid-cols-2 gap-2">
            <div><label class="block text-[10px] text-slate-400 mb-1">دفعات النقطة المرتبطة</label><select id="pay-batch-select" class="w-full px-2 py-1.5 rounded-lg glass-input text-[11px] font-mono">${renderBatchOptionsForPos(posPoints[0]?.id || '')}</select></div>
            <div><label class="block text-[10px] text-slate-400 mb-1">كود الدفعة (تلقائي)</label><input id="pay-batch-code" type="text" value="${esc(getDefaultPayBatchCode(posPoints[0]?.id || ''))}" dir="ltr" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs font-mono text-left" /></div>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div><label class="block text-[10px] text-slate-400 mb-1">نوع التحصيل</label><select id="pay-method" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs"><option value="cash">نقد</option><option value="wallet">محفظة</option><option value="credit">آجل</option></select></div>
          <div><label class="block text-[10px] text-slate-400 mb-1">المبلغ (ريال)</label><input id="pay-amount" type="number" min="1" required placeholder="5000" dir="ltr" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs text-left" /></div>
          <div><label class="block text-[10px] text-slate-400 mb-1">ملاحظة</label><input id="pay-note" type="text" placeholder="رقم المرجع" class="w-full px-2 py-1.5 rounded-lg glass-input text-xs" /></div>
        </div>
        <label class="flex items-center gap-2 text-[10px] text-amber-300 cursor-pointer"><input id="pay-auto-pdf" type="checkbox" checked class="w-3.5 h-3.5 accent-amber-500" /> توليد سند تحصيل PDF تلقائياً</label>
        <button type="submit" class="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition">💵 تسجيل الدفعة + سند PDF</button>
      </form>
    </div>

    <!-- جدول نقاط البيع -->
    <div class="glass-card rounded-2xl p-4 overflow-x-auto">
      <h3 class="font-bold text-sm mb-3">📋 سجل نقاط البيع وكشف الحساب</h3>
      <table class="w-full text-xs text-right min-w-[960px]">
        <thead class="border-b border-white/10 text-slate-400">
          <tr>
            <th class="py-2 px-3">رقم النقطة</th>
            <th class="py-2 px-3">اسم النقطة</th>
            <th class="py-2 px-3">صاحب النقطة</th>
            <th class="py-2 px-3">النسبة</th>
            <th class="py-2 px-3">الكروت ونوعها</th>
            <th class="py-2 px-3">المباع</th>
            <th class="py-2 px-3">المتاح</th>
            <th class="py-2 px-3">المستخدم</th>
            <th class="py-2 px-3">الراجع</th>
            <th class="py-2 px-3">المدفوع</th>
            <th class="py-2 px-3">الآجل المتبقي</th>
            <th class="py-2 px-3">إجراء</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/5">
          ${rowsHtml || '<tr><td colspan="12" class="text-center py-6 text-slate-500">لا توجد نقاط بيع مسجلة</td></tr>'}
        </tbody>
      </table>
    </div>

    <!-- سجل المدفوعات -->
    <div class="glass-card rounded-2xl p-4 overflow-x-auto">
      <h3 class="font-bold text-sm mb-3">🧾 سجل مدفوعات نقاط البيع</h3>
      <table class="w-full text-xs text-right min-w-[600px]">
        <thead class="border-b border-white/10 text-slate-400">
          <tr>
            <th class="py-2 px-3">كود الدفعة</th>
            <th class="py-2 px-3">النقطة</th>
            <th class="py-2 px-3">النوع</th>
            <th class="py-2 px-3">المبلغ</th>
            <th class="py-2 px-3">ملاحظة</th>
            <th class="py-2 px-3">التاريخ</th>
            <th class="py-2 px-3">السند</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/5">
          ${recentPaymentsHtml || '<tr><td colspan="7" class="text-center py-4 text-slate-500">لا توجد مدفوعات مسجلة</td></tr>'}
        </tbody>
      </table>
    </div>

    <!-- كشف وتتبع الكروت بين الموزعين -->
    <div class="glass-card rounded-2xl p-4 space-y-3 overflow-x-auto">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h3 class="font-bold text-sm text-cyan-300">🔍 تتبع الكروت ومعرفة الموزع (بالكود أو الرقم التسلسلي)</h3>
        <form id="pos-lookup-form" class="flex gap-2">
          <input id="pos-card-lookup" type="text" value="${esc(lookupQuery)}" placeholder="مثال: 1150 أو GX-849201" dir="ltr" class="px-3 py-1.5 rounded-lg glass-input text-xs font-mono text-left w-48" />
          <button type="submit" class="px-3.5 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-300 text-xs font-semibold border border-cyan-400/30">🔍 كشف الموزع</button>
        </form>
      </div>
      ${lookupSearched ? (lookupResult
        ? `<div class="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200 flex flex-wrap gap-4">
            <span>✅ <b>الموزع:</b> ${esc(lookupResult.pointName)} (${esc(lookupResult.pointNumber)})</span>
            <span>📦 <b>الباقة:</b> ${esc(lookupResult.profileName)}</span>
            <span>🔢 <b>النطاق:</b> ${esc(lookupResult.serialRange)}</span>
            <span>📅 <b>تاريخ التسليم:</b> ${new Date(lookupResult.date).toLocaleDateString('ar-EG')}</span>
          </div>`
        : `<div class="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">❌ لم يتم العثور على هذا الكرت أو الرقم التسلسلي لدى أي موزع.</div>`) : ''}
      <table class="w-full text-xs text-right min-w-[680px]">
        <thead class="border-b border-white/10 text-slate-400">
          <tr>
            <th class="py-2 px-3">كود الدفعة</th>
            <th class="py-2 px-3">نقطة البيع</th>
            <th class="py-2 px-3">الباقة</th>
            <th class="py-2 px-3">العدد</th>
            <th class="py-2 px-3">من تسلسل #</th>
            <th class="py-2 px-3">إلى تسلسل #</th>
            <th class="py-2 px-3">التاريخ</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/5">
          ${assignments.slice(0, 20).map((a) => `<tr class="hover:bg-white/5">
            <td class="py-2 px-3 font-mono text-cyan-300">${esc(a.batchCode || a.batchName || '—')}</td>
            <td class="py-2 px-3 font-bold">${esc(a.pointNumber)} - ${esc(a.pointName)}</td>
            <td class="py-2 px-3">${esc(a.profileName)}</td>
            <td class="py-2 px-3 text-cyan-300 font-bold">${Number(a.qty || 0).toLocaleString()}</td>
            <td class="py-2 px-3 font-mono text-emerald-300">#${a.serialStart}</td>
            <td class="py-2 px-3 font-mono text-emerald-300">#${a.serialEnd}</td>
            <td class="py-2 px-3 text-[10px] text-slate-400">${new Date(a.date).toLocaleDateString('ar-EG')}</td>
          </tr>`).join('') || '<tr><td colspan="7" class="text-center py-4 text-slate-500">لا توجد نطاقات تسلسلية مسجلة</td></tr>'}
        </tbody>
      </table>
    </div>
  </div>`;
}

function bindSalesEvents() {
  const container = document.getElementById('tab-container');
  if (!container) return;

  container.querySelectorAll('.pos-period-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentPeriod = btn.dataset.period;
      refreshSalesView();
    });
  });

  const txActionSel = document.getElementById('tx-action');
  const txSupplyExtra = document.getElementById('tx-supply-extra');
  if (txActionSel && txSupplyExtra) {
    txActionSel.addEventListener('change', () => {
      txSupplyExtra.style.display = txActionSel.value === 'supply' ? 'block' : 'none';
    });
  }

  const posForm = document.getElementById('pos-form');
  if (posForm) {
    posForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('pos-edit-id').value;
      const pointName = document.getElementById('pos-name').value.trim();
      const pointNumber = document.getElementById('pos-num').value.trim();
      const ownerName = document.getElementById('pos-owner').value.trim();
      const phone = document.getElementById('pos-phone').value.trim();
      const commissionPct = Math.max(0, Math.min(50, Number(document.getElementById('pos-pct').value) || 5));
      const minStockAlert = Math.max(0, Number(document.getElementById('pos-min-alert').value) || 20);

      if (!pointName || !pointNumber || !ownerName) {
        toastError('أكمل بيانات نقطة البيع');
        return;
      }

      if (editId) {
        const idx = posPoints.findIndex((p) => p.id === editId);
        if (idx !== -1) {
          posPoints[idx] = { ...posPoints[idx], pointName, pointNumber, ownerName, phone, commissionPct, minStockAlert };
          toastSuccess('تم تحديث نقطة البيع');
        }
      } else {
        posPoints.unshift({
          id: 'pos_' + Date.now(),
          pointName,
          pointNumber,
          ownerName,
          phone,
          commissionPct,
          minStockAlert,
          allocations: [],
          createdAt: new Date().toISOString(),
        });
        toastSuccess('تمت إضافة نقطة البيع بنجاح');
      }

      await savePosPoints(posPoints);
      refreshSalesView();
    });
  }

  const cancelBtn = document.getElementById('pos-cancel-edit');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      document.getElementById('pos-edit-id').value = '';
      posForm.reset();
      document.getElementById('pos-pct').value = '5';
      document.getElementById('pos-min-alert').value = '20';
      cancelBtn.classList.add('hidden');
    });
  }

  const txForm = document.getElementById('pos-tx-form');
  if (txForm) {
    txForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const posId = document.getElementById('tx-pos').value;
      const profSel = document.getElementById('tx-profile');
      const profileName = profSel.value;
      const price = Number(profSel.options[profSel.selectedIndex]?.dataset.price || 0);
      const action = document.getElementById('tx-action').value;
      const qty = Math.max(1, Number(document.getElementById('tx-qty').value) || 0);
      const paidNow = Math.max(0, Number(document.getElementById('tx-paid-now')?.value) || 0);
      const autoPdf = document.getElementById('tx-auto-pdf')?.checked;

      const pt = posPoints.find((p) => p.id === posId);
      if (!pt) { toastError('اختر نقطة بيع'); return; }
      if (!pt.allocations) pt.allocations = [];

      let alloc = pt.allocations.find((a) => a.profileName === profileName);
      if (!alloc) {
        alloc = { profileName, price, total: 0, sold: 0, used: 0, returned: 0 };
        pt.allocations.push(alloc);
      }

      const tx = {
        id: 'tx_' + Date.now(),
        posId,
        type: action,
        profileName,
        price,
        qty,
        sold: 0,
        used: 0,
        returned: 0,
        date: new Date().toISOString(),
      };

      if (action === 'supply') {
        const batchCode = (document.getElementById('tx-batch-code')?.value || '').trim() || generateBatchCode('BCH');
        const serialStart = Math.max(1, Number(document.getElementById('tx-serial-start')?.value) || getNextSerialStart(assignments));
        const serialEnd = serialStart + qty - 1;
        const overlap = findSerialOverlap(serialStart, serialEnd, assignments);
        if (overlap) {
          toastError(`النطاق #${serialStart}–#${serialEnd} متداخل مع دفعة مُسلّمة مسبقاً لـ ${overlap.pointName} (#${overlap.serialStart}–#${overlap.serialEnd})`);
          return;
        }
        assignments.unshift({
          id: 'asg_' + Date.now(),
          posId,
          pointNumber: pt.pointNumber,
          pointName: pt.pointName,
          profileName,
          qty,
          batchCode,
          serialStart,
          serialEnd,
          date: new Date().toISOString(),
        });
        await saveAssignments(assignments);
        alloc.total += qty;
        transactions.unshift(tx);

        if (paidNow > 0 || txPayMethod === 'credit') {
          payments.unshift({
            id: 'pay_' + Date.now(),
            posId,
            paymentMethod: txPayMethod,
            amount: paidNow,
            batchCode,
            note: `دفعة عند تسليم ${qty} كرت (${profileName})`,
            date: new Date().toISOString(),
          });
          await savePayments(payments);
        }

        await savePosPoints(posPoints);
        await saveTransactions(transactions);

        if (autoPdf) {
          const fin = getPosFinancials(pt, payments);
          const gross = qty * price;
          const comm = Math.round((gross * fin.pct) / 100);
          const net = gross - comm;
          generatePosReceiptPDF({
            type: 'delivery',
            point: pt,
            profileName,
            qty,
            unitPrice: price,
            grossAmount: gross,
            commissionPct: fin.pct,
            commissionAmount: comm,
            netAmount: net,
            paidNow,
            totalPaid: fin.paidAmount,
            remainingBalance: fin.remainingDebt,
            availableCards: fin.available,
            serialRange: `#${serialStart} — #${serialEnd}`,
            batchCode,
            paymentMethod: txPayMethod,
            note: `تسليم دفعة ${qty} كرت (${profileName})`,
          });
        }

        toastSuccess(`تم تسليم ${qty} كرت (${profileName}) إلى ${pt.pointName}`);
      } else if (action === 'sold') {
        alloc.sold += qty;
        tx.sold = qty;
        transactions.unshift(tx);
        await savePosPoints(posPoints);
        await saveTransactions(transactions);
        toastSuccess(`تم تسجيل بيع ${qty} كرت في ${pt.pointName}`);
      } else if (action === 'used') {
        alloc.used += qty;
        tx.used = qty;
        transactions.unshift(tx);
        await savePosPoints(posPoints);
        await saveTransactions(transactions);
        toastSuccess(`تم تسجيل استخدام ${qty} كرت في ${pt.pointName}`);
      } else if (action === 'returned') {
        alloc.returned += qty;
        tx.returned = qty;
        transactions.unshift(tx);
        await savePosPoints(posPoints);
        await saveTransactions(transactions);
        toastSuccess(`تم تسجيل إرجاع ${qty} كرت من ${pt.pointName}`);
      }

      refreshSalesView();
    });
  }

  const payPosSel = document.getElementById('pay-pos');
  const payBatchSel = document.getElementById('pay-batch-select');
  const payBatchInput = document.getElementById('pay-batch-code');

  if (payPosSel && payBatchSel && payBatchInput) {
    const syncPosBatches = () => {
      const pid = payPosSel.value;
      payBatchSel.innerHTML = renderBatchOptionsForPos(pid);
      payBatchInput.value = getDefaultPayBatchCode(pid);
    };
    payPosSel.addEventListener('change', syncPosBatches);
    payBatchSel.addEventListener('change', () => {
      if (payBatchSel.value === '__NEW__') {
        payBatchInput.value = generateBatchCode('PAY');
      } else {
        payBatchInput.value = payBatchSel.value;
      }
    });
  }

  const payForm = document.getElementById('pos-payment-form');
  if (payForm) {
    payForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const posId = document.getElementById('pay-pos').value;
      const amount = Math.max(1, Number(document.getElementById('pay-amount').value) || 0);
      const batchCode = (document.getElementById('pay-batch-code')?.value || '').trim() || generateBatchCode('PAY');
      const paymentMethod = document.getElementById('pay-method')?.value || 'cash';
      const note = document.getElementById('pay-note').value.trim() || 'سند تحصيل';
      const autoPdf = document.getElementById('pay-auto-pdf')?.checked;
      const pt = posPoints.find((p) => p.id === posId);
      if (!pt) { toastError('اختر نقطة بيع'); return; }

      const payment = {
        id: 'pay_' + Date.now(),
        posId,
        batchCode,
        paymentMethod,
        amount,
        note,
        date: new Date().toISOString(),
      };
      payments.unshift(payment);
      await savePayments(payments);

      if (autoPdf) {
        const fin = getPosFinancials(pt, payments);
        generatePosReceiptPDF({
          type: 'payment',
          point: pt,
          receiptNo: payment.id.toUpperCase(),
          date: payment.date,
          commissionPct: fin.pct,
          netAmount: fin.netDue,
          paidNow: amount,
          totalPaid: fin.paidAmount,
          remainingBalance: fin.remainingDebt,
          availableCards: fin.available,
          batchCode,
          paymentMethod,
          note,
        });
      }

      toastSuccess(`تم تسجيل دفعة ${amount.toLocaleString()} ريال من ${pt.pointName}`);
      refreshSalesView();
    });
  }

  container.querySelectorAll('[data-stmt-pos]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pt = posPoints.find((p) => p.id === btn.dataset.stmtPos);
      if (!pt) return;
      const fin = getPosFinancials(pt, payments);
      generatePosReceiptPDF({
        type: 'statement',
        point: pt,
        grossAmount: fin.grossSoldValue,
        commissionPct: fin.pct,
        commissionAmount: fin.commissionOnSold,
        netAmount: fin.netDue,
        totalPaid: fin.paidAmount,
        remainingBalance: fin.remainingDebt,
        availableCards: fin.available,
        note: 'كشف حساب شامل للنقطة',
      });
      toastInfo('تم تنزيل كشف حساب ' + pt.pointName);
    });
  });

  container.querySelectorAll('[data-pay-pdf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pay = payments.find((p) => p.id === btn.dataset.payPdf);
      if (!pay) return;
      const pt = posPoints.find((p) => p.id === pay.posId);
      if (!pt) return;
      const fin = getPosFinancials(pt, payments);
      generatePosReceiptPDF({
        type: 'payment',
        point: pt,
        receiptNo: pay.id.toUpperCase(),
        date: pay.date,
        commissionPct: fin.pct,
        netAmount: fin.netDue,
        paidNow: Number(pay.amount) || 0,
        totalPaid: fin.paidAmount,
        remainingBalance: fin.remainingDebt,
        availableCards: fin.available,
        batchCode: pay.batchCode || '',
        paymentMethod: pay.paymentMethod || 'cash',
        note: pay.note || 'سند تحصيل',
      });
    });
  });

  container.querySelectorAll('[data-edit-pos]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pt = posPoints.find((p) => p.id === btn.dataset.editPos);
      if (!pt) return;
      document.getElementById('pos-edit-id').value = pt.id;
      document.getElementById('pos-name').value = pt.pointName;
      document.getElementById('pos-num').value = pt.pointNumber;
      document.getElementById('pos-owner').value = pt.ownerName;
      document.getElementById('pos-phone').value = pt.phone || '';
      document.getElementById('pos-pct').value = pt.commissionPct ?? 5;
      document.getElementById('pos-min-alert').value = pt.minStockAlert ?? 20;
      document.getElementById('pos-cancel-edit').classList.remove('hidden');
      document.getElementById('pos-name').focus();
    });
  });

  container.querySelectorAll('[data-del-pos]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      posPoints = posPoints.filter((p) => p.id !== btn.dataset.delPos);
      await savePosPoints(posPoints);
      toastSuccess('تم حذف نقطة البيع');
      refreshSalesView();
    });
  });

  const sStartEl = document.getElementById('tx-serial-start');
  const sEndEl = document.getElementById('tx-serial-end');
  const txQtyEl = document.getElementById('tx-qty');
  const syncSerialEnd = () => {
    if (sStartEl && sEndEl && txQtyEl) {
      const st = Math.max(1, Number(sStartEl.value) || 1);
      const q = Math.max(1, Number(txQtyEl.value) || 1);
      sEndEl.value = st + q - 1;
    }
  };
  if (sStartEl) sStartEl.addEventListener('input', syncSerialEnd);
  if (txQtyEl) txQtyEl.addEventListener('input', syncSerialEnd);

  const lookupForm = document.getElementById('pos-lookup-form');
  if (lookupForm) {
    lookupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      lookupQuery = document.getElementById('pos-card-lookup').value.trim();
      lookupSearched = true;
      lookupResult = traceCardOwner(lookupQuery, assignments, vouchers);
      refreshSalesView();
    });
  }

  const exportBtn = document.getElementById('btn-export-sales-csv');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const periodTxs = filterByPeriod(transactions, currentPeriod, 'date');
      const lines = ['PointNumber,PointName,Owner,CommissionPct,Sold,Available,Used,Returned,Paid,RemainingDebt'];
      posPoints.forEach((pt) => {
        const st = computePosPeriodSummary(pt, periodTxs);
        lines.push([pt.pointNumber, pt.pointName, pt.ownerName, st.pct + '%', st.periodSold, st.available, st.periodUsed, st.periodReturned, st.paidAmount, st.remainingDebt].map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(','));
      });
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sales-${currentPeriod}-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toastSuccess('تم تصدير تقرير نقاط البيع');
    });
  }
}

function refreshSalesView() {
  const container = document.getElementById('tab-container');
  if (!container) return;
  container.innerHTML = renderSalesContent();
  bindSalesEvents();
}

export async function renderSales() {
  posPoints = await loadPosPoints();
  transactions = await loadTransactions();
  payments = await loadPayments();
  assignments = await loadAssignments();
  vouchers = await loadVouchers();
  return renderSalesContent();
}

export function initSales() {
  bindSalesEvents();
}
