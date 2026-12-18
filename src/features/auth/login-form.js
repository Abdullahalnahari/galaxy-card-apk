/**
 * نموذج التفعيل والدخول
 * @module features/auth/login-form
 */
import state from '../../core/state.js';
import { setSecret } from '../../core/storage.js';
import { validateKey } from './license.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

export function renderLoginForm(container) {
  const lic = state.get('license');

  container.innerHTML = `
    <div class="glass-card-strong rounded-3xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6">
      <!-- Info column -->
      <div class="md:col-span-5 space-y-4 flex flex-col justify-between">
        <div>
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-300 border border-amber-400/25 mb-3">
            بانتظار التفعيل
          </span>
          <h2 class="text-xl font-bold mb-2">تفعيل ودخول النظام</h2>
          <p class="text-xs leading-relaxed" style="color: var(--text-secondary);">
            أدخل مفتاح التفعيل المُصدر لجهازك. المفتاح مرتبط بمعرّف الجهاز والسيريال ولا يعمل على جهاز آخر.
          </p>
        </div>
        <div class="p-4 rounded-2xl glass-input space-y-3 border border-white/10">
          <div>
            <div class="text-[11px] mb-1" style="color: var(--text-muted);">معرّف الجهاز</div>
            <code class="font-mono text-sm font-bold text-cyan-300" dir="ltr">${lic.deviceId || '---'}</code>
          </div>
          <div>
            <div class="text-[11px] mb-1" style="color: var(--text-muted);">حالة الترخيص</div>
            <div class="text-xs font-medium text-slate-300">غير مفعّل</div>
          </div>
        </div>
      </div>

      <!-- Form column -->
      <form id="login-form" class="md:col-span-7 space-y-3.5">
        <div>
          <label class="block text-xs mb-1" style="color: var(--text-secondary);">الرقم التسلسلي لجهاز MikroTik</label>
          <input id="lg-serial" type="text" required dir="ltr" value="8A4F09C12E11"
                 placeholder="مثال: 8A4F09C12E11"
                 class="w-full px-3 py-2.5 rounded-xl glass-input text-xs font-mono text-left uppercase" />
        </div>

        <div>
          <label class="block text-xs mb-1" style="color: var(--text-secondary);">رمز التفعيل (Activation Key)</label>
          <input id="lg-key" type="text" required dir="ltr"
                 placeholder="GX-XXXX-XXXX-XXXX-XXXX"
                 class="w-full px-3 py-2.5 rounded-xl glass-input text-xs font-mono text-left uppercase tracking-wider" />
        </div>

        <div class="flex items-center justify-between gap-2 pt-1">
          <label class="flex items-center gap-2 text-xs cursor-pointer">
            <input id="lg-remember" type="checkbox" checked class="w-4 h-4 accent-blue-500 rounded" />
            <span>تذكر التفعيل على هذا الجهاز</span>
          </label>
        </div>

        <button type="submit"
                class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn inline-flex items-center justify-center gap-2">
          <span>🔓</span>
          <span>تفعيل ودخول</span>
        </button>
      </form>
    </div>
  `;

  // استقبال مفتاح من مولد المفاتيح
  document.addEventListener('kg-apply-key', (e) => {
    const input = document.getElementById('lg-key');
    if (input) input.value = e.detail;
  }, { once: true });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const serial = document.getElementById('lg-serial').value.trim();
    const key = document.getElementById('lg-key').value.trim();
    const remember = document.getElementById('lg-remember').checked;

    const result = validateKey(key, {
      deviceId: lic.deviceId,
      serial,
    });

    if (!result.valid) {
      toastError(result.reason || 'مفتاح غير صالح');
      return;
    }

    // ✅ المفتاح صالح — حفظ الترخيص
    const licenseRecord = {
      key,
      deviceId: lic.deviceId,
      mikrotikSerial: serial,
      plan: result.lifetime ? 'LIFETIME' : 'TIMED',
      activatedAt: Date.now(),
      expiresAt: result.expiresAt,
    };

    if (remember) {
      await setSecret('license_record', licenseRecord);
    }

    state.patch({
      license: {
        active: true,
        deviceId: lic.deviceId,
        mikrotikSerial: serial,
        plan: licenseRecord.plan,
        expiresAt: result.expiresAt,
      },
    });

    toastSuccess(result.lifetime ? 'تم التفعيل — ترخيص دائم' : 'تم التفعيل بنجاح');
    state.set('bootStage', 'router');
  });
}
