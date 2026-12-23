import { loadNetworkSettings } from '../../core/network-settings.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

const TOKEN_KEY = 'gs_server_admin_token';
const URL_KEY = 'gs_server_base_url';

function getServerUrl() {
  const saved = (localStorage.getItem(URL_KEY) || '').trim();
  if (saved) return saved.replace(/\/+$/, '');
  const s = loadNetworkSettings();
  return (s.instantRecharge?.vpsUrl || 'http://127.0.0.1:3080').trim().replace(/\/+$/, '');
}

function getToken() {
  return (localStorage.getItem(TOKEN_KEY) || '').trim();
}

function apiHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-admin-token': getToken(),
  };
}

export function renderInstantTab() {
  const s = loadNetworkSettings();
  const baseUrl = getServerUrl();
  const token = getToken();
  const tierOpts = (s.tiers || [])
    .map((t) => `<option value="${t.id}">${t.name} (${t.faceValue} ريال)</option>`)
    .join('');

  return `
    <div class="space-y-4 fade-in">
      <div class="glass-card rounded-2xl p-4 border border-cyan-500/20 space-y-2.5">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 class="font-bold text-sm text-white">⚡ الشحن الفوري والحصالة (ربط GS-SERVER)</h3>
            <p class="text-[10px] text-slate-400 mt-0.5">يتصل مباشرة بسيرفر الشحن وبوت الواتساب ومزامنة الإعدادات.</p>
          </div>
          <span id="inst-status" class="px-2.5 py-1 rounded-full bg-white/5 text-slate-400 border border-white/10 text-[10px] font-bold">غير مفحوص</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label class="block text-[10px] text-slate-400 mb-1">رابط السيرفر (VPS أو محلي)</label>
            <input id="inst-url" type="url" dir="ltr" value="${baseUrl}" placeholder="http://127.0.0.1:3080" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-400 mb-1">رمز الإدارة (ADMIN_TOKEN)</label>
            <input id="inst-token" type="password" dir="ltr" value="${token}" placeholder="Galaxy2026" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left" />
          </div>
        </div>
        <div class="flex flex-wrap gap-2 pt-1">
          <button type="button" id="inst-save-connect" class="flex-1 min-w-[130px] py-2 px-3 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 text-xs font-bold hover:bg-cyan-500/30 transition">
            🔌 حفظ وفحص الاتصال
          </button>
          <button type="button" id="inst-sync-settings" class="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs font-bold hover:bg-emerald-500/30 transition">
            🔄 مزامنة الإعدادات للسيرفر
          </button>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <div class="glass-card rounded-2xl p-3 text-center">
          <div class="text-[10px] text-slate-400">الحسابات</div>
          <div id="inst-k-accounts" class="text-lg font-bold text-cyan-300 font-mono mt-0.5">--</div>
        </div>
        <div class="glass-card rounded-2xl p-3 text-center">
          <div class="text-[10px] text-slate-400">إجمالي الأرصدة</div>
          <div id="inst-k-balance" class="text-lg font-bold text-emerald-300 font-mono mt-0.5">--</div>
        </div>
        <div class="glass-card rounded-2xl p-3 text-center">
          <div class="text-[10px] text-slate-400">الكروت المباعة</div>
          <div id="inst-k-cards" class="text-lg font-bold text-amber-300 font-mono mt-0.5">--</div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="glass-card rounded-2xl p-4 space-y-2.5">
          <h4 class="font-bold text-xs text-emerald-300">💰 شحن رصيد (حصالة / موزع)</h4>
          <input id="inst-t-phone" type="tel" dir="ltr" placeholder="رقم الهاتف (مثال: 770000001)" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left" />
          <div class="grid grid-cols-2 gap-2">
            <input id="inst-t-amount" type="number" value="1000" class="px-3 py-2 rounded-xl glass-input text-xs font-mono text-center" />
            <select id="inst-t-role" class="px-2 py-2 rounded-xl glass-input text-xs">
              <option value="client">مشترك (حصالة)</option>
              <option value="grocery">بقالة / عميل</option>
              <option value="agent">وكيل</option>
              <option value="distributor">موزع</option>
            </select>
          </div>
          <button type="button" id="inst-btn-topup" class="w-full py-2.5 rounded-xl bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-xs font-bold hover:bg-emerald-500/30 transition">
            شحن الرصيد
          </button>
          <div id="inst-t-out" class="text-[11px] text-slate-300 whitespace-pre-wrap min-h-[20px]"></div>
        </div>

        <div class="glass-card rounded-2xl p-4 space-y-2.5">
          <h4 class="font-bold text-xs text-cyan-300">⚡ إصدار كرت شحن فوري</h4>
          <input id="inst-r-phone" type="tel" dir="ltr" placeholder="رقم المشتري (مثال: 770000001)" class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left" />
          <select id="inst-r-tier" class="w-full px-3 py-2 rounded-xl glass-input text-xs">${tierOpts}</select>
          <button type="button" id="inst-btn-recharge" class="w-full py-2.5 rounded-xl bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 text-xs font-bold hover:bg-cyan-500/30 transition">
            إصدار كرت فوري
          </button>
          <div id="inst-r-out" class="text-[11px] text-slate-300 whitespace-pre-wrap min-h-[20px]"></div>
        </div>
      </div>
    </div>
  `;
}

export function initInstantTab() {
  const statusEl = document.getElementById('inst-status');

  async function refreshSummary() {
    const url = getServerUrl();
    try {
      const h = await fetch(url + '/health').then((r) => r.json());
      if (statusEl) {
        statusEl.textContent = h.mikrotikHost ? `متصل بالراوتر (${h.mikrotikMode})` : 'متصل (وضع تجربة)';
        statusEl.className = 'px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-bold';
      }
      const s = await fetch(url + '/api/summary', { headers: apiHeaders() }).then((r) => r.json());
      if (s.ok) {
        document.getElementById('inst-k-accounts').textContent = s.totalAccounts;
        document.getElementById('inst-k-balance').textContent = s.totalBalance;
        document.getElementById('inst-k-cards').textContent = s.cardsSold;
      }
    } catch {
      if (statusEl) {
        statusEl.textContent = 'غير متصل';
        statusEl.className = 'px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/30 text-[10px] font-bold';
      }
    }
  }

  document.getElementById('inst-save-connect')?.addEventListener('click', async () => {
    const url = (document.getElementById('inst-url')?.value || '').trim().replace(/\/+$/, '');
    const tok = (document.getElementById('inst-token')?.value || '').trim();
    localStorage.setItem(URL_KEY, url);
    localStorage.setItem(TOKEN_KEY, tok);
    await refreshSummary();
    toastSuccess('تم حفظ إعدادات السيرفر وتحديث الحالة');
  });

  document.getElementById('inst-sync-settings')?.addEventListener('click', async () => {
    try {
      const s = loadNetworkSettings();
      const payload = {
        networkName: s.networkName,
        whatsappKeyword: s.instantRecharge?.whatsappKeyword || 'كرت',
        tiers: s.tiers.map((t) => ({ id: t.id, name: t.name, faceValue: t.faceValue, profile: t.name, prefix: t.prefix || 'GX' })),
        commissions: s.commissions,
        wallet: s.wallet,
        loyalty: s.loyalty,
      };
      const res = await fetch(getServerUrl() + '/api/settings/sync', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ settings: payload }),
      }).then((r) => r.json());
      if (!res.ok) throw new Error(res.error || 'فشلت المزامنة');
      toastSuccess('تمت مزامنة إعدادات الشبكة مع السيرفر');
    } catch (err) {
      toastError('تعذرت المزامنة: ' + (err.message || err));
    }
  });

  document.getElementById('inst-btn-topup')?.addEventListener('click', async () => {
    try {
      const res = await fetch(getServerUrl() + '/api/wallet/topup', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          phone: document.getElementById('inst-t-phone')?.value.trim(),
          amount: Number(document.getElementById('inst-t-amount')?.value),
          role: document.getElementById('inst-t-role')?.value,
        }),
      }).then((r) => r.json());
      const out = document.getElementById('inst-t-out');
      if (res.ok) {
        out.textContent = `✅ تم الشحن — الرصيد الجديد: ${res.account.balance} ريال (بونص: ${res.bonus})`;
        toastSuccess('تم شحن الرصيد بنجاح');
        refreshSummary();
      } else {
        out.textContent = `⚠ ${res.error}`;
      }
    } catch (err) {
      toastError(err.message);
    }
  });

  document.getElementById('inst-btn-recharge')?.addEventListener('click', async () => {
    try {
      const res = await fetch(getServerUrl() + '/api/recharge', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          buyerPhone: document.getElementById('inst-r-phone')?.value.trim(),
          tierId: document.getElementById('inst-r-tier')?.value,
        }),
      }).then((r) => r.json());
      const out = document.getElementById('inst-r-out');
      if (res.ok) {
        out.textContent =
          `✅ الكرت: ${res.code}\nالمخصوم: ${res.netCost} | المتبقي: ${res.balanceAfter}` +
          (res.rewardCard ? `\n🎁 كرت هدية: ${res.rewardCard}` : '');
        toastSuccess('تم إصدار الكرت الفوري');
        refreshSummary();
      } else {
        out.textContent = `⚠ ${res.error}`;
      }
    } catch (err) {
      toastError(err.message);
    }
  });

  refreshSummary();
}
