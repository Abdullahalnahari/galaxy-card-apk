/**
 * بوابة الدخول — تجمع نموذج الدخول ومولد المفاتيح
 * @module features/auth/auth-screen
 */
import { APP } from '../../config/constants.js';
import { renderLoginForm } from './login-form.js';
import { renderKeygenPanel } from './keygen-panel.js';

export function renderAuthScreen(app) {
  app.innerHTML = `
    <section class="relative z-20 min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div class="max-w-4xl w-full space-y-4 fade-in">
        <div class="glass-card rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 px-2">
            <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500/30 to-purple-500/30 border border-white/20 flex items-center justify-center text-blue-400">
              🛡️
            </div>
            <div>
              <span class="font-bold text-sm gemini-text" dir="ltr">${APP.NAME}</span>
              <span class="text-[11px] block" style="color: var(--text-muted);">بوابة الترخيص</span>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button id="tab-login" type="button"
                    class="px-3.5 py-2 rounded-xl text-xs font-semibold gemini-btn">تسجيل الدخول</button>
            <button id="tab-keygen" type="button"
                    class="px-3.5 py-2 rounded-xl text-xs font-medium glass-input hover:border-amber-400/50 transition">
              🔑 مولد المفاتيح
            </button>
          </div>
        </div>

        <div id="auth-login-slot"></div>
        <div id="auth-keygen-slot" class="hidden"></div>
      </div>
    </section>
  `;

  const slotLogin = document.getElementById('auth-login-slot');
  const slotKeygen = document.getElementById('auth-keygen-slot');

  renderLoginForm(slotLogin);
  renderKeygenPanel(slotKeygen);

  const btnLogin = document.getElementById('tab-login');
  const btnKeygen = document.getElementById('tab-keygen');

  btnLogin.addEventListener('click', () => {
    slotLogin.classList.remove('hidden');
    slotKeygen.classList.add('hidden');
    btnLogin.className = 'px-3.5 py-2 rounded-xl text-xs font-semibold gemini-btn';
    btnKeygen.className = 'px-3.5 py-2 rounded-xl text-xs font-medium glass-input hover:border-amber-400/50 transition';
  });

  btnKeygen.addEventListener('click', () => {
    slotLogin.classList.add('hidden');
    slotKeygen.classList.remove('hidden');
    btnKeygen.className = 'px-3.5 py-2 rounded-xl text-xs font-semibold gemini-btn';
    btnLogin.className = 'px-3.5 py-2 rounded-xl text-xs font-medium glass-input hover:border-blue-400/50 transition';
  });
}
