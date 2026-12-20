/**
 * نموذج التفعيل بعد الاتصال بالميكروتك (توقيع رقمي غير متماثل ECDSA P-256)
 * @module features/auth/login-form
 */
import state from '../../core/state.js';
import { setSecret } from '../../core/storage.js';
import { validateKey, buildAdminWhatsAppUrl, getOwnerProfile, saveOwnerProfile } from './license.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

export function renderLoginForm(container) {
  const lic = state.get('license') || {};
  const router = state.get('router') || {};
  const detectedSerial = String(router.serial || lic.mikrotikSerial || router.host || '').trim().toUpperCase();
  const owner = getOwnerProfile();

  container.innerHTML = `
    <div class="glass-card-strong rounded-3xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6">
      <div class="md:col-span-5 space-y-4 flex flex-col justify-between">
        <div>
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-400/25 mb-3">
            ✓ متصل بـ ${router.name || router.host || 'MikroTik'}
          </span>
          <h2 class="text-xl font-bold mb-2">تفعيل النظام للراوتر</h2>
          <p class="text-xs leading-relaxed" style="color: var(--text-secondary);">
            أرسل معرّف الجهاز والرقم التسلسلي للراوتر إلى تطبيق التفعيل الخاص بك لإصدار مفتاح موقّع رقمياً (` + 'ECDSA P-256' + `).
          </p>
        </div>

        <div class="p-4 rounded-2xl glass-input space-y-3 border border-white/10">
          <div>
            <div class="text-[11px] mb-1" style="color: var(--text-muted);">معرّف الجهاز (Device ID)</div>
            <div class="flex items-center justify-between gap-2">
              <code class="font-mono text-sm font-bold text-cyan-300" dir="ltr">${lic.deviceId || '---'}</code>
              <button type="button" id="btn-copy-devid" class="px-2 py-1 rounded bg-white/10 text-[10px]">نسخ</button>
            </div>
          </div>
          <div>
            <div class="text-[11px] mb-1" style="color: var(--text-muted);">السيريال / Software ID</div>
            <div class="flex items-center justify-between gap-2">
              <code id="txt-router-serial" class="font-mono text-sm font-bold text-amber-300" dir="ltr">${detectedSerial || '---'}</code>
              <button type="button" id="btn-copy-serial" class="px-2 py-1 rounded bg-white/10 text-[10px]">نسخ</button>
            </div>
          </div>
          <button type="button" id="btn-copy-both" class="w-full py-2 rounded-xl bg-cyan-500/15 text-cyan-300 text-xs font-semibold border border-cyan-400/25">
            📋 نسخ بيانات الطلب كاملة
          </button>
          <a href="${buildAdminWhatsAppUrl({ deviceId: lic.deviceId, serial: detectedSerial, routerName: router.name || router.host })}" target="_blank" rel="noopener"
             class="block text-center w-full py-2 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-semibold border border-emerald-400/35">
            📤 إرسال بيانات التفعيل عبر واتساب الإدارة
          </a>
          <button type="button" id="btn-back-trial" class="w-full py-2 rounded-xl bg-white/5 text-slate-300 text-xs border border-white/10">
            ← العودة إلى لوحة التحكم
          </button>
        </div>
      </div>

      <form id="login-form" class="md:col-span-7 space-y-3.5">
        <div>
          <label class="block text-xs mb-1" style="color: var(--text-secondary);">الرقم التسلسلي لجهاز MikroTik</label>
          <input id="lg-serial" type="text" required dir="ltr" value="${detectedSerial}"
                 placeholder="يُجلب تلقائياً من الراوتر"
                 class="w-full px-3 py-2.5 rounded-xl glass-input text-xs font-mono text-left uppercase" />
        </div>

        
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <div>
            <label class="block text-[11px] mb-1" style="color: var(--text-secondary);">اسم العميل / الشبكة (اختياري)</label>
            <input id="lg-owner-name" type="text" value="${owner.name || ''}" placeholder="مثال: شبكة النجم"
                   class="w-full px-3 py-2 rounded-xl glass-input text-xs" />
          </div>
          <div>
            <label class="block text-[11px] mb-1" style="color: var(--text-secondary);">رقم الهاتف (اختياري)</label>
            <input id="lg-owner-phone" type="tel" dir="ltr" value="${owner.phone || ''}" placeholder="77xxxxxxx"
                   class="w-full px-3 py-2 rounded-xl glass-input text-xs font-mono text-left" />
          </div>
        </div>
        <div>
          <label class="block text-[11px] mb-1" style="color: var(--text-secondary);">العنوان / المنطقة (اختياري)</label>
          <input id="lg-owner-address" type="text" value="${owner.address || ''}" placeholder="المدينة — الحي"
                 class="w-full px-3 py-2 rounded-xl glass-input text-xs" />
        </div>

        <div>
          <label class="block text-xs mb-1" style="color: var(--text-secondary);">مفتاح التفعيل الموقّع (Activation Token)</label>
          <textarea id="lg-key" rows="3" required dir="ltr"
                 placeholder="GX2.xxxxx.yyyyy"
                 class="w-full px-3 py-2.5 rounded-xl glass-input text-xs font-mono text-left break-all"></textarea>
        </div>

        <label class="flex items-center gap-2 text-xs cursor-pointer pt-1">
          <input id="lg-remember" type="checkbox" checked class="w-4 h-4 accent-blue-500 rounded" />
          <span>حفظ التفعيل لهذا الراوتر على الجهاز</span>
        </label>

        <button type="submit"
                class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn inline-flex items-center justify-center gap-2">
          <span>🔓</span>
          <span>تفعيل والدخول إلى لوحة التحكم</span>
        </button>
      </form>
    </div>
  `;

  const copyText = async (txt, msg) => {
    try {
      await navigator.clipboard.writeText(txt);
      toastSuccess(msg);
    } catch {
      toastError('تعذر النسخ التلقائي');
    }
  };

  document.getElementById('btn-copy-devid')?.addEventListener('click', () => copyText(lic.deviceId || '', 'تم نسخ معرّف الجهاز'));
  document.getElementById('btn-copy-serial')?.addEventListener('click', () => copyText(document.getElementById('lg-serial')?.value.trim() || detectedSerial, 'تم نسخ السيريال'));
  document.getElementById('btn-copy-both')?.addEventListener('click', () => {
    const s = document.getElementById('lg-serial')?.value.trim() || detectedSerial;
    const ownerData = saveOwnerProfile({
      name: document.getElementById('lg-owner-name')?.value,
      phone: document.getElementById('lg-owner-phone')?.value,
      address: document.getElementById('lg-owner-address')?.value,
    });
    const parts = [`Device ID: ${lic.deviceId}`, `Serial: ${s}`];
    if (ownerData.name) parts.push(`الاسم: ${ownerData.name}`);
    if (ownerData.phone) parts.push(`الهاتف: ${ownerData.phone}`);
    if (ownerData.address) parts.push(`العنوان: ${ownerData.address}`);
    copyText(parts.join('\n'), 'تم نسخ بيانات طلب التفعيل');
  });

  document.getElementById('btn-back-trial')?.addEventListener('click', () => state.set('bootStage', 'dashboard'));

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const serial = document.getElementById('lg-serial').value.trim().toUpperCase();
    saveOwnerProfile({
      name: document.getElementById('lg-owner-name')?.value,
      phone: document.getElementById('lg-owner-phone')?.value,
      address: document.getElementById('lg-owner-address')?.value,
    });
    const key = document.getElementById('lg-key').value.trim();
    const remember = document.getElementById('lg-remember').checked;

    const result = await validateKey(key, {
      deviceId: lic.deviceId,
      serial,
    });

    if (!result.valid) {
      toastError(result.reason || 'مفتاح غير صالح');
      return;
    }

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
      await setSecret('license_for_' + serial, licenseRecord);
      try {
        localStorage.setItem('gs_license_' + serial, JSON.stringify(licenseRecord));
        localStorage.setItem('gs_active_license', JSON.stringify(licenseRecord));
      } catch {}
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
    state.set('bootStage', 'dashboard');
  });
}
