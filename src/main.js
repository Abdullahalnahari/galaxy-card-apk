import './style.css';
import { APP } from './config/constants.js';
import state from './core/state.js';
import { getDeviceId, getSecret, removeSecret } from './core/storage.js';
import { toastWarning } from './ui/toast.js';
import { renderSplash } from './ui/splash.js';
import { renderAuthScreen } from './features/auth/auth-screen.js';
import { renderRouterScreen } from './features/router/router-screen.js';
import { renderDashboardScreen } from './features/dashboard/dashboard-screen.js';
import { validateKey } from './features/auth/license.js';

console.log(`%c🚀 ${APP.NAME} v${APP.VERSION}`, 'color:#60a5fa;font-size:16px;font-weight:bold;');

async function renderStage() {
  const app = document.getElementById('app');
  if (!app) return;
  const stage = state.get('bootStage');

  switch (stage) {
    case 'auth':
      renderAuthScreen(app);
      break;
    case 'router':
      await renderRouterScreen(app);
      break;
    case 'dashboard':
      renderDashboardScreen(app);
      break;
    default:
      app.innerHTML = '';
  }
}

state.subscribe(({ key }) => {
  if (key === 'bootStage') renderStage();
});

async function boot() {
  const app = document.getElementById('app');

  const deviceId = getDeviceId();
  state.patch({
    license: { ...state.get('license'), deviceId },
  });

  await renderSplash(app);

  const saved = await getSecret('license_record');
  if (saved) {
    const check = validateKey(saved.key, {
      deviceId: saved.deviceId,
      serial: saved.mikrotikSerial,
    });
    if (check.valid) {
      console.log('%c✅ ترخيص محفوظ صالح', 'color:#34d399');
      state.patch({
        license: {
          active: true,
          deviceId: saved.deviceId,
          mikrotikSerial: saved.mikrotikSerial,
          plan: saved.plan,
          expiresAt: check.expiresAt,
        },
      });
      state.set('bootStage', 'router');
      return;
    }
    removeSecret('license_record');
    toastWarning('انتهت الصلاحية');
  }

  state.set('bootStage', 'auth');
}

boot().catch((err) => {
  console.error('Boot failed:', err);
  const app = document.getElementById('app');
  if (app) {
    app.innerHTML = `
      <div class="min-h-screen flex items-center justify-center p-4">
        <div class="glass-card-strong rounded-2xl p-6 max-w-md text-center space-y-3">
          <div class="text-3xl">⚠️</div>
          <h2 class="font-bold">فشل بدء التشغيل</h2>
          <code class="block text-xs p-2 rounded bg-black/40 text-rose-300" dir="ltr">${err.message}</code>
          <button onclick="location.reload()" class="px-4 py-2 rounded-xl gemini-btn text-xs">إعادة المحاولة</button>
        </div>
      </div>
    `;
  }
});
