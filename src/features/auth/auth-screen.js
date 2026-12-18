/**
 * بوابة التفعيل المنفصلة (بدون مولد المفاتيح — التوليد يتم عبر التطبيق الخاص)
 * @module features/auth/auth-screen
 */
import { APP } from '../../config/constants.js';
import { renderLoginForm } from './login-form.js';
import state from '../../core/state.js';

export function renderAuthScreen(app) {
  const router = state.get('router') || {};
  app.innerHTML = `
    <section class="relative z-20 min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div class="max-w-3xl w-full space-y-4 fade-in">
        <div class="glass-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 px-1">
            <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500/30 to-purple-500/30 border border-white/20 flex items-center justify-center text-blue-400">
              🛡️
            </div>
            <div>
              <span class="font-bold text-sm gemini-text" dir="ltr">${APP.NAME}</span>
              <span class="text-[11px] block" style="color: var(--text-muted);">
                تفعيل بعد الاتصال بـ ${router.host || 'الراوتر'}
              </span>
            </div>
          </div>
          <button id="btn-back-router" type="button"
                  class="px-3.5 py-2 rounded-xl text-xs font-medium glass-input hover:border-blue-400/50 transition">
            ← تغيير الراوتر
          </button>
        </div>

        <div id="auth-login-slot"></div>
      </div>
    </section>
  `;

  renderLoginForm(document.getElementById('auth-login-slot'));

  document.getElementById('btn-back-router')?.addEventListener('click', () => {
    state.set('bootStage', 'router');
  });
}
