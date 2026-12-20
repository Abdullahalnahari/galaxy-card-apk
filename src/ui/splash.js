/**
 * شاشة البداية — تعيد Promise عند الانتهاء
 * @module ui/splash
 */
import { APP } from '../config/constants.js';

/**
 * @param {HTMLElement} container
 * @returns {Promise<void>}
 */
export function renderSplash(container) {
  return new Promise((resolve) => {
    container.innerHTML = `
      <section id="splash" class="relative z-20 min-h-screen flex items-center justify-center p-4">
        <div class="glass-card-strong rounded-3xl p-8 sm:p-12 max-w-lg w-full text-center relative overflow-hidden">
          <div class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500"></div>

          <div class="relative w-24 h-24 mx-auto mb-6 flex items-center justify-center">
            <svg class="galaxy-ring absolute inset-0 w-full h-full opacity-75" viewBox="0 0 120 120" fill="none">
              <circle cx="60" cy="60" r="52" stroke="url(#gr1)" stroke-width="2" stroke-dasharray="10 8"/>
              <circle cx="60" cy="60" r="38" stroke="url(#gr2)" stroke-width="1.5" stroke-dasharray="5 6"/>
              <defs>
                <linearGradient id="gr1" x1="0" y1="0" x2="120" y2="120">
                  <stop offset="0%" stop-color="#4285f4"/><stop offset="50%" stop-color="#9b72cb"/><stop offset="100%" stop-color="#24c1e0"/>
                </linearGradient>
                <linearGradient id="gr2" x1="120" y1="0" x2="0" y2="120">
                  <stop offset="0%" stop-color="#d96570"/><stop offset="100%" stop-color="#4285f4"/>
                </linearGradient>
              </defs>
            </svg>
            <div class="sparkle-pulse w-16 h-16 rounded-2xl overflow-hidden bg-slate-900/80 border border-cyan-400/40 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <img src="./galaxy-logo.png" alt="جلاكسي نت" class="w-full h-full object-cover" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
              <span style="display:none;" class="w-full h-full items-center justify-center font-bold text-cyan-300 text-lg">GN</span>
            </div>
          </div>

          <h1 class="text-2xl sm:text-3xl font-bold text-white mb-1">جلاكسي نت</h1>
          <p class="text-xs font-bold tracking-widest text-cyan-300 mb-2" dir="ltr">GALAXY NET • v${APP.VERSION}</p>
          <p class="text-sm mb-5" style="color: var(--text-secondary);">
            منظومة احترافية لإدارة كروت <strong class="text-blue-400">MikroTik</strong>
          </p>
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-[11px] text-emerald-300 mb-5">
            <span>الدعم الفني:</span>
            <span class="font-mono font-bold" dir="ltr">783303489</span>
          </div>

          <div class="w-full h-2 rounded-full overflow-hidden mb-3" style="background: rgba(148,163,184,0.16);">
            <div id="splash-bar" class="h-full rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-cyan-400 transition-all duration-300" style="width: 10%;"></div>
          </div>
          <div class="flex items-center justify-between text-xs mb-6" style="color: var(--text-muted);">
            <span id="splash-status">تهيئة النظام...</span>
            <span id="splash-pct" dir="ltr">10%</span>
          </div>

          <button id="skip-splash" type="button" class="px-5 py-2.5 rounded-xl text-sm font-medium border border-white/15 hover:bg-white/10 transition">
            الدخول الآن ←
          </button>
        </div>
      </section>
    `;

    const bar = document.getElementById('splash-bar');
    const pct = document.getElementById('splash-pct');
    const status = document.getElementById('splash-status');

    const stages = [
      { at: 30, msg: 'تحميل الوحدات...' },
      { at: 60, msg: 'فحص الترخيص...' },
      { at: 90, msg: 'جاهز للدخول' },
      { at: 100, msg: 'اكتمل' },
    ];

    let p = 10;
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      clearInterval(interval);
      setTimeout(() => resolve(), 250);
    };

    const interval = setInterval(() => {
      p = Math.min(p + 12, 100);
      bar.style.width = p + '%';
      pct.textContent = p + '%';
      const s = stages.find(x => p >= x.at);
      if (s) status.textContent = s.msg;
      if (p >= 100) finish();
    }, 160);

    document.getElementById('skip-splash').addEventListener('click', finish);
  });
}
