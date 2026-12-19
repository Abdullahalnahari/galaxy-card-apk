import './style.css';
import { APP, DEMO_PROFILES } from './config/constants.js';
import state from './core/state.js';
import { getDeviceId, getSecret, removeSecret } from './core/storage.js';
import { toastWarning } from './ui/toast.js';
import { renderSplash } from './ui/splash.js';
import { renderAuthScreen } from './features/auth/auth-screen.js';
import { renderRouterScreen } from './features/router/router-screen.js';
import { renderDashboardScreen } from './features/dashboard/dashboard-screen.js';
import { validateKey } from './features/auth/license.js';

console.log('%c🚀 ' + APP.NAME + ' v' + APP.VERSION, 'color:#60a5fa;font-size:16px;font-weight:bold;');

async function loadPersistence() {
  try {
    const profileData = await getSecret('custom_profiles');
    if (Array.isArray(profileData) && profileData.length > 0) {
      state.set('profiles', profileData);
      console.log('%c✓ ' + profileData.length + ' باقات محفوظة', 'color:#34d399');
    } else {
      state.set('profiles', [...DEMO_PROFILES]);
    }
    const map = [
      ['distributors', 'distributors'],
      ['network_cards', 'networkCards'],
      ['network_vouchers_v1', 'networkVouchers'],
      ['sales_records', 'salesRecords'],
      ['batches', 'batches'],
      ['invoices', 'invoices'],
      ['collectionVouchers', 'collectionVouchers'],
      ['pos_points_v1', 'posPoints']
    ];
    for (const [storageKey, stateKey] of map) {
      const v = await getSecret(storageKey);
      if (Array.isArray(v)) state.set(stateKey, v);
    }
  } catch (e) { console.warn('[Boot] loadPersistence:', e); }
}

async function renderStage() {
  const app = document.getElementById('app');
  if (!app) return;
  const stage = state.get('bootStage');
  if (stage === 'auth') renderAuthScreen(app);
  else if (stage === 'router') await renderRouterScreen(app);
  else if (stage === 'dashboard') renderDashboardScreen(app);
  else app.innerHTML = '';
}

state.subscribe(({ key }) => { if (key === 'bootStage') renderStage(); });

async function boot() {
  const app = document.getElementById('app');
  if (!app) return;
  const deviceId = getDeviceId();
  state.patch({ license: { ...state.get('license'), deviceId } });
  await renderSplash(app);
  await loadPersistence();
  const saved = await getSecret('license_record');
  if (saved) {
    const check = validateKey(saved.key, { deviceId: saved.deviceId, serial: saved.mikrotikSerial });
    if (check.valid) {
      state.patch({
        license: { active: true, deviceId: saved.deviceId, mikrotikSerial: saved.mikrotikSerial, plan: saved.plan, expiresAt: check.expiresAt }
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
  if (app) app.innerHTML = '<div style="padding:40px;text-align:center;color:#f00"><h2>خطأ في التحميل</h2><pre style="direction:ltr;text-align:left;font-size:12px">' + (err.message || err) + '</pre></div>';
});
