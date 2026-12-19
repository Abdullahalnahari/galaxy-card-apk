import state from '../../core/state.js';
import { setSecret, getSecret } from '../../core/storage.js';
import { validateKey } from '../auth/license.js';
import { toastSuccess, toastError, toastInfo } from '../../ui/toast.js';
import { testConnection } from './connection-logic.js';

const SAVED_KEY = 'saved_routers';

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export async function renderRouterScreen(app) {
  const saved = (await getSecret(SAVED_KEY)) || [];
  const last = saved[0] || state.get('router') || {};
  const defName = last.name || 'Main-Core';
  const defHost = last.host || '172.16.0.1';
  const defProtocol = last.protocol || 'api';
  const defPort = last.port || 8728;
  const defVersion = last.version || 'v6';
  const defUser = last.user || 'admin';
  const defPass = last.pass || '';

  app.innerHTML = `
    <section class="relative z-20 min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div class="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 fade-in">
        <div class="lg:col-span-5 glass-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <h3 class="text-2xl font-bold mb-3">الاتصال بسيرفر مايكروتك</h3>
            <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-xs mb-5 text-right">
              <span class="text-emerald-400">🔌</span> <strong class="text-emerald-300">اتصال مباشر (API):</strong> يتم حفظ بيانات الراوتر بأمان ومشاركتها مع كافة الشاشات. بعد الاتصال يتم التحقق من ترخيص الراوتر تلقائياً.
            </div>
            <div class="mb-6">
              <div class="text-xs font-semibold mb-2">راوترات محفوظة (${saved.length})</div>
              <div id="saved-list" class="space-y-2">
                ${saved.length === 0 ? '<p class="text-xs text-slate-500">لا توجد راوترات محفوظة</p>' :
                  saved.map((r, i) => `
                    <button type="button" data-idx="${i}" class="saved-router-btn w-full p-3 rounded-xl glass-input hover:border-blue-400/50 transition text-right">
                      <div class="font-bold text-xs truncate">${esc(r.name)}</div>
                      <div class="text-[10px] font-mono text-slate-400" dir="ltr">${esc(r.host)}:${esc(r.port)} (${esc(r.user || 'admin')})</div>
                    </button>
                  `).join('')}
              </div>
            </div>
          </div>
          <div class="rounded-2xl p-4 border border-white/10 text-[11px] font-mono bg-black/40" dir="ltr">
            <div class="flex justify-between mb-2 pb-2 border-b border-white/10">
              <span class="text-slate-400">Console</span>
              <span id="console-latency" class="text-cyan-400">-- ms</span>
            </div>
            <div id="connection-log" class="text-slate-300 space-y-1 max-h-32 overflow-y-auto">
              <div class="text-slate-500">Ready...</div>
            </div>
          </div>
        </div>

        <div class="lg:col-span-7 glass-card-strong rounded-3xl p-6 sm:p-8">
          <form id="router-form" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs mb-1 text-slate-400">اسم الراوتر</label>
                <input id="r-name" type="text" required value="${esc(defName)}" class="w-full px-3 py-2.5 rounded-xl glass-input text-sm" />
              </div>
              <div>
                <label class="block text-xs mb-1 text-slate-400">عنوان IP</label>
                <input id="r-host" type="text" required value="${esc(defHost)}" dir="ltr" class="w-full px-3 py-2.5 rounded-xl glass-input text-sm text-left font-mono" />
              </div>
            </div>
            <div class="grid grid-cols-3 gap-4">
              <div>
                <label class="block text-xs mb-1 text-slate-400">البروتوكول</label>
                <select id="r-protocol" class="w-full px-3 py-2.5 rounded-xl glass-input text-sm">
                  <option value="api" ${defProtocol === 'api' ? 'selected' : ''}>RouterOS API</option>
                  <option value="api-ssl" ${defProtocol === 'api-ssl' ? 'selected' : ''}>API-SSL</option>
                </select>
              </div>
              <div>
                <label class="block text-xs mb-1 text-slate-400">المنفذ</label>
                <input id="r-port" type="number" required value="${esc(defPort)}" class="w-full px-3 py-2.5 rounded-xl glass-input text-sm text-left font-mono" dir="ltr" />
              </div>
              <div>
                <label class="block text-xs mb-1 text-slate-400">الإصدار</label>
                <select id="r-version" class="w-full px-3 py-2.5 rounded-xl glass-input text-sm">
                  <option value="v6" ${defVersion === 'v6' ? 'selected' : ''}>v6</option>
                  <option value="v7" ${defVersion === 'v7' ? 'selected' : ''}>v7</option>
                </select>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs mb-1 text-slate-400">المستخدم</label>
                <input id="r-user" type="text" required value="${esc(defUser)}" dir="ltr" class="w-full px-3 py-2.5 rounded-xl glass-input text-sm text-left font-mono" />
              </div>
              <div>
                <label class="block text-xs mb-1 text-slate-400">كلمة المرور</label>
                <input id="r-pass" type="password" value="${esc(defPass)}" placeholder="(اتركه فارغاً إن لم توجد)" dir="ltr" class="w-full px-3 py-2.5 rounded-xl glass-input text-sm text-left" />
              </div>
            </div>
            <div class="flex items-center justify-between p-3 rounded-xl glass-input mt-2">
              <span class="text-xs">حفظ بيانات الراوتر مشفرة للدخول التلقائي</span>
              <input id="r-save" type="checkbox" checked class="w-4 h-4 accent-blue-500" />
            </div>
            <div class="flex gap-3 pt-3">
              <button id="btn-test" type="button" class="px-4 py-3 rounded-xl text-sm glass-input hover:bg-white/10">⚡ فحص</button>
              <button id="btn-connect" type="submit" class="flex-1 py-3 rounded-xl text-sm font-semibold gemini-btn">🔌 اتصال ودخول</button>
            </div>
          </form>
        </div>
      </div>
    </section>
  `;
  bindRouterEvents(saved);
}

function bindRouterEvents(saved) {
  const $ = (id) => document.getElementById(id);
  const readCfg = () => ({
    name: $('r-name').value.trim(),
    host: $('r-host').value.trim(),
    port: Number($('r-port').value) || 8728,
    protocol: $('r-protocol').value,
    version: $('r-version').value,
    user: $('r-user').value.trim() || 'admin',
    pass: $('r-pass').value || '',
  });

  $('r-protocol').addEventListener('change', () => {
    const portMap = { api: 8728, 'api-ssl': 8729 };
    $('r-port').value = portMap[$('r-protocol').value] || 8728;
  });

  $('btn-test').addEventListener('click', async () => {
    const cfg = readCfg();
    $('connection-log').innerHTML = '';
    const btn = $('btn-test');
    btn.disabled = true;
    const orig = btn.innerHTML;
    btn.innerHTML = '...';
    try {
      const res = await testConnection(cfg, (l, c) => {
        const d = document.createElement('div');
        d.className = c === 'ok' ? 'text-emerald-400' : (c === 'err' ? 'text-rose-400' : 'text-slate-300');
        d.textContent = l;
        $('connection-log').appendChild(d);
        $('connection-log').scrollTop = 9999;
      });
      if (res.ok) {
        $('console-latency').textContent = res.latency + ' ms';
        toastSuccess('نجح الاتصال بـ ' + (res.identity || cfg.host));
      } else {
        toastError(res.reason);
      }
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  $('router-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cfg = readCfg();
    const btn = $('btn-connect');
    btn.disabled = true;
    const orig = btn.innerHTML;
    btn.innerHTML = '⏳ جاري الاتصال...';
    try {
      const res = await testConnection(cfg, (l, c) => {
        const d = document.createElement('div');
        d.className = c === 'ok' ? 'text-emerald-400' : (c === 'err' ? 'text-rose-400' : 'text-slate-300');
        d.textContent = l;
        $('connection-log').appendChild(d);
      });
      if (!res.ok) return toastError(res.reason);
      if ($('r-save').checked) {
        const list = (await getSecret(SAVED_KEY)) || [];
        await setSecret(SAVED_KEY, [cfg, ...list.filter((r) => r.host !== cfg.host || r.name !== cfg.name)].slice(0, 10));
      }

      const routerSerial = String(res.serial || cfg.host || '').trim().toUpperCase();
      const licState = state.get('license') || {};
      const deviceId = licState.deviceId || '';

      state.patch({
        router: {
          connected: true,
          name: res.identity || cfg.name,
          host: cfg.host,
          protocol: cfg.protocol,
          port: cfg.port,
          version: cfg.version,
          user: cfg.user,
          pass: cfg.pass,
          serial: routerSerial,
          customer: cfg.user || 'admin',
          isDemo: false,
        },
        license: {
          ...licState,
          mikrotikSerial: routerSerial,
        },
      });

      const cleanRouterSerial = String(routerSerial || '').trim().toUpperCase();
      let savedForRouter = cleanRouterSerial ? await getSecret('license_for_' + cleanRouterSerial) : null;
      if (!savedForRouter) {
        try {
          const raw = (cleanRouterSerial && localStorage.getItem('gs_license_' + cleanRouterSerial)) || localStorage.getItem('gs_active_license');
          if (raw) savedForRouter = JSON.parse(raw);
        } catch {}
      }
      const fallbackRecord = await getSecret('license_record');
      const rec = savedForRouter || fallbackRecord;

      let isActivated = false;
      if (rec && rec.key && deviceId) {
        const check = await validateKey(rec.key, {
          deviceId,
          serial: cleanRouterSerial,
        });
        if (check.valid) {
          isActivated = true;
          state.patch({
            license: {
              active: true,
              deviceId,
              mikrotikSerial: cleanRouterSerial,
              plan: check.lifetime ? 'LIFETIME' : 'TIMED',
              expiresAt: check.expiresAt,
            },
          });
        }
      }

      if (isActivated) {
        toastSuccess('تم الاتصال والتحقق من التفعيل بنجاح (النسخة الكاملة)');
      } else {
        state.patch({
          license: {
            active: false,
            deviceId,
            mikrotikSerial: cleanRouterSerial,
            plan: 'TRIAL',
            expiresAt: null,
          },
        });
        toastInfo('تم الاتصال في الوضع التجريبي المقيّد (الحد: 100 كرت) — فعّل النسخة الكاملة لفتح كل المزايا');
      }

      // جلب باقات اليوزر منجر تلقائياً عند الاتصال
      try {
        const umResp = await fetch('/api/mikrotik/userman-profiles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            router: {
              host: cfg.host,
              port: cfg.port,
              protocol: cfg.protocol,
              user: cfg.user,
              pass: cfg.pass,
            },
          }),
        });
        const umData = await umResp.json();
        if (umData && umData.ok && Array.isArray(umData.profiles) && umData.profiles.length > 0) {
          const existing = state.get('profiles') || [];
          const existingByName = new Map(existing.map((pr) => [String(pr.name || '').trim().toLowerCase(), pr]));
          const merged = [...existing];
          for (const up of umData.profiles) {
            const key = String(up.name || '').trim().toLowerCase();
            if (!key) continue;
            const prev = existingByName.get(key);
            if (prev) {
              Object.assign(prev, up, {
                id: prev.id,
                design: prev.design || up.design || null,
                system: 'UserMan',
              });
            } else {
              merged.push({
                id: 'um_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                name: up.name,
                system: 'UserMan',
                speed: up.speed || 'Unlimited',
                limit: up.limit || 'UNLIMITED',
                limitVal: up.limitVal || 0,
                limitUnit: up.limitUnit || 'MB',
                days: Number(up.days) || 0,
                hours: Number(up.hours) || 0,
                price: Number(up.price) || 0,
                shared: Number(up.shared) || 1,
              });
            }
          }
          state.set('profiles', merged);
          await setSecret('custom_profiles', merged);
          toastSuccess('تم جلب ' + umData.profiles.length + ' باقة من اليوزر منجر تلقائياً');
        }
      } catch (syncErr) {
        console.warn('[Router] Auto UserMan profile sync skipped:', syncErr);
      }

      state.set('bootStage', 'dashboard');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  document.querySelectorAll('.saved-router-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = saved[btn.dataset.idx];
      if (!r) return;
      $('r-name').value = r.name || 'Main-Core';
      $('r-host').value = r.host || '172.16.0.1';
      $('r-protocol').value = r.protocol || 'api';
      $('r-port').value = r.port || 8728;
      $('r-version').value = r.version || 'v6';
      $('r-user').value = r.user || 'admin';
      $('r-pass').value = r.pass || '';
      toastInfo('تم تحميل بيانات الراوتر');
    });
  });
}
