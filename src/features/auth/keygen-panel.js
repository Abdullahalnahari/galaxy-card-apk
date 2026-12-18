/**
 * مولد مفاتيح الترخيص (خاص بالمالك) — DEMO
 * @module features/auth/keygen-panel
 */
import state from '../../core/state.js';
import { generateKey } from './license.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

// ⚠️ DEMO: PIN مرئي في الكود — غير آمن. ينتقل للخادم في الإنتاج.
const OWNER_PIN = '2026';

const PLANS = [
  { id: '030D', label: 'شهر (30 يوم)', days: 30 },
  { id: '090D', label: '3 أشهر (90 يوم)', days: 90 },
  { id: '365D', label: 'سنة (365 يوم)', days: 365 },
  { id: 'LIFE', label: 'مدى الحياة', days: null },
];

export function renderKeygenPanel(container) {
  container.innerHTML = `
    <div class="glass-card-strong rounded-3xl p-6 sm:p-8 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
        <div>
          <h2 class="text-lg font-bold flex items-center gap-2">
            <span class="text-amber-400">🔑</span>
            <span>مولد رموز التفعيل (المالك)</span>
          </h2>
          <p class="text-[11px] mt-1" style="color: var(--text-muted);">
            DEMO فقط — سيُبنى على الخادم في الإنتاج
          </p>
        </div>
        <span class="px-2.5 py-1 rounded-full text-[10px] bg-rose-500/15 text-rose-300 border border-rose-400/25">
          ⚠️ غير آمن — للمعاينة
        </span>
      </div>

      <!-- PIN Gate -->
      <div id="kg-gate" class="max-w-xs mx-auto p-5 rounded-2xl glass-input space-y-3 text-center">
        <div class="text-sm font-bold">أدخل رمز المالك (Master PIN)</div>
        <input id="kg-pin" type="password" inputmode="numeric" maxlength="8" placeholder="••••"
               class="w-full px-3 py-2.5 rounded-xl glass-input text-center font-mono tracking-widest text-sm" dir="ltr" />
        <button id="kg-unlock" type="button" class="w-full py-2.5 rounded-xl text-xs font-semibold gemini-btn">فتح المولد</button>
      </div>

      <!-- Workspace -->
      <div id="kg-workspace" class="hidden grid grid-cols-1 md:grid-cols-2 gap-5">
        <div class="space-y-3">
          <div>
            <label class="block text-xs mb-1" style="color: var(--text-secondary);">معرّف جهاز العميل</label>
            <div class="flex gap-2">
              <input id="kg-dev" type="text" dir="ltr" placeholder="GX-DEV-XXXXXX"
                     class="flex-1 px-3 py-2 rounded-xl glass-input text-xs font-mono text-left uppercase" />
              <button id="kg-use-current" type="button"
                      class="px-2.5 py-2 rounded-xl glass-input text-[10px] hover:border-blue-400/50">هذا الجهاز</button>
            </div>
          </div>
          <div>
            <label class="block text-xs mb-1" style="color: var(--text-secondary);">سيريال MikroTik</label>
            <input id="kg-serial" type="text" value="8A4F09C12E11" dir="ltr"
                   class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left uppercase" />
          </div>
          <div>
            <label class="block text-xs mb-1" style="color: var(--text-secondary);">مدة الترخيص</label>
            <select id="kg-plan" class="w-full px-3 py-2 rounded-xl glass-input text-xs">
              ${PLANS.map(p => `<option value="${p.id}"${p.id === '365D' ? ' selected' : ''}>${p.label}</option>`).join('')}
            </select>
          </div>
          <button id="kg-generate" type="button" class="w-full py-2.5 rounded-xl text-xs font-semibold gemini-btn">توليد المفتاح</button>
        </div>

        <div class="space-y-3">
          <div class="p-4 rounded-2xl glass-input border border-emerald-400/25">
            <div class="text-xs font-bold text-emerald-300 mb-2">المفتاح المُصدر</div>
            <div id="kg-output" class="font-mono text-sm font-bold text-cyan-300 tracking-wider break-all select-all" dir="ltr">---</div>
            <div class="flex gap-2 mt-3">
              <button id="kg-copy" type="button" class="px-3 py-1.5 rounded-lg glass-input text-[11px] hover:bg-white/10">نسخ</button>
              <button id="kg-apply" type="button"
                      class="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/30">
                تعبئة في الدخول ←
              </button>
            </div>
          </div>
          <div>
            <div class="text-xs font-bold mb-1.5" style="color: var(--text-secondary);">سجل المفاتيح المُصدرة</div>
            <div id="kg-history" class="space-y-1 max-h-40 overflow-y-auto text-[10px] font-mono" dir="ltr"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  bindKeygen();
}

function bindKeygen() {
  document.getElementById('kg-unlock').addEventListener('click', () => {
    const pin = document.getElementById('kg-pin').value.trim();
    if (pin !== OWNER_PIN) {
      toastError('PIN غير صحيح');
      return;
    }
    document.getElementById('kg-gate').classList.add('hidden');
    document.getElementById('kg-workspace').classList.remove('hidden');
    toastSuccess('تم فتح المولد');
  });

  document.getElementById('kg-use-current').addEventListener('click', () => {
    document.getElementById('kg-dev').value = state.get('license').deviceId || '';
  });

  const history = [];

  document.getElementById('kg-generate').addEventListener('click', () => {
    const deviceId = document.getElementById('kg-dev').value.trim();
    const serial = document.getElementById('kg-serial').value.trim();
    const planId = document.getElementById('kg-plan').value;

    if (!deviceId || !serial) {
      toastError('أدخل معرّف الجهاز والسيريال');
      return;
    }
    const plan = PLANS.find(p => p.id === planId);
    const expiresAt = plan.days === null ? 'lifetime' : Date.now() + plan.days * 86_400_000;

    try {
      const key = generateKey({ deviceId, serial, expiresAt });
      document.getElementById('kg-output').textContent = key;
      history.unshift({ key, plan: plan.label, ts: new Date().toLocaleTimeString('ar-EG') });
      renderHistory();
      toastSuccess('تم توليد المفتاح');
    } catch (err) {
      toastError(err.message);
    }
  });

  document.getElementById('kg-copy').addEventListener('click', async () => {
    const key = document.getElementById('kg-output').textContent;
    if (key === '---') return;
    try {
      await navigator.clipboard.writeText(key);
      toastSuccess('تم النسخ');
    } catch {
      toastError('فشل النسخ');
    }
  });

  document.getElementById('kg-apply').addEventListener('click', () => {
    const key = document.getElementById('kg-output').textContent;
    if (key === '---') return;
    document.dispatchEvent(new CustomEvent('kg-apply-key', { detail: key }));
    toastSuccess('تم التعبئة في نموذج الدخول');
  });

  function renderHistory() {
    const box = document.getElementById('kg-history');
    box.innerHTML = history.slice(0, 20).map(h => `
      <div class="p-1.5 rounded bg-white/5 flex items-center justify-between gap-1">
        <span class="text-cyan-300 truncate">${h.key}</span>
        <span class="text-[9px]" style="color: var(--text-muted);">${h.ts}</span>
      </div>
    `).join('');
  }
}
