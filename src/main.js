import "./ui-polish.css";
import { checkForUpdates } from "./core/updater.js";
import './core/native-mikrotik.js';
import './style.css';
import { APP } from './config/constants.js';
import state from './core/state.js';
import { getDeviceId } from './core/storage.js';
import { renderSplash } from './ui/splash.js';
import { renderAuthScreen } from './features/auth/auth-screen.js';
import { renderRouterScreen } from './features/router/router-screen.js';
import { renderDashboardScreen } from './features/dashboard/dashboard-screen.js';

console.log(`%c🚀 ${APP.NAME} v${APP.VERSION}`, 'color:#60a5fa;font-size:16px;font-weight:bold;');

async function renderStage() {
  const app = document.getElementById('app');
  if (!app) return;
  const stage = state.get('bootStage');

  switch (stage) {
    case 'router':
      await renderRouterScreen(app);
      break;
    case 'auth':
      renderAuthScreen(app);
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

  // الدخول أولاً للاتصال بالميكروتك، ثم التحقق من التفعيل بناءً على سيريال الراوتر
  state.set('bootStage', 'router');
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

setTimeout(() => { checkForUpdates({ silent: true }); }, 4000);
