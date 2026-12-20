/**
 * Native Android TCP/TLS bridge for Capacitor APK.
 * Intercepts /api/mikrotik/* and /api/telegram/* fetch calls when running inside
 * the Android APK and executes them directly over TCP port 8728/8729 via the
 * registered MikroTik Java Capacitor plugin (no Termux or Node server required).
 */
import {
  ensureHotspotProfile,
  addHotspotUsersBatch,
  ensureUserManProfile,
  addUserManUsersBatch,
  fetchUserManProfiles,
  fetchSystemTelemetry,
  disconnectActiveSession,
  fetchMikrotikVouchers,
  fetchRouterLogs,
  fetchUserManFull,
  userManAction,
  fetchHotspotFull,
  hotspotAction,
  fetchNetworkSecurity,
  addDhcpAlert,
  removeDhcpAlert,
  enableCoa,
} from './mikrotik-logic.js';

function getNativePlugin() {
  const cap = window.Capacitor;
  if (!cap) return null;
  const isNative = typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : cap.platform === 'android' || cap.platform === 'ios';
  if (!isNative) return null;
  return cap.Plugins && cap.Plugins.MikroTik ? cap.Plugins.MikroTik : null;
}

class NativeMikroTikClient {
  constructor(plugin, { host, port = 8728, useTls = false, timeout = 12000 }) {
    this.plugin = plugin;
    this.host = String(host || '').trim();
    this.port = Number(port) || 8728;
    this.useTls = Boolean(useTls);
    this.timeout = Number(timeout) || 12000;
    this.sessionId = null;
    this._user = 'admin';
    this._pass = '';
  }

  async connect() {
    // Connection + login happen atomically inside plugin.open() when login() is called
    // so we avoid keeping unauthenticated sockets open.
  }

  async login(user, password = '') {
    this._user = String(user || 'admin');
    this._pass = String(password || '');
    const res = await this.plugin.open({
      host: this.host,
      port: this.port,
      user: this._user,
      pass: this._pass,
      useTls: this.useTls,
      timeout: this.timeout,
    });
    if (!res || !res.sessionId) {
      throw new Error('تعذر فتح جلسة اتصال بالراوتر');
    }
    this.sessionId = res.sessionId;
  }

  async command(words) {
    if (!this.sessionId) {
      throw new Error('الاتصال غير مفتوح');
    }
    const res = await this.plugin.command({
      sessionId: this.sessionId,
      words: Array.isArray(words) ? words.map(String) : [],
    });
    return Array.isArray(res?.reply) ? res.reply : [];
  }

  async batchCommands(commands) {
    if (!this.sessionId) {
      throw new Error('الاتصال غير مفتوح');
    }
    if (!Array.isArray(commands) || commands.length === 0) return [];
    if (typeof this.plugin.batchCommand === 'function') {
      const res = await this.plugin.batchCommand({
        sessionId: this.sessionId,
        commands: commands.map((words) => (Array.isArray(words) ? words.map(String) : [])),
      });
      return Array.isArray(res?.replies) ? res.replies : [];
    }
    const out = [];
    for (const words of commands) {
      out.push(await this.command(words));
    }
    return out;
  }

  close() {
    if (this.sessionId) {
      const sid = this.sessionId;
      this.sessionId = null;
      this.plugin.close({ sessionId: sid }).catch(() => {});
    }
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function resolveUploadMode(mode, profile) {
  const m = String(mode || 'auto').toLowerCase();
  if (m === 'userman' || m === 'hotspot' || m === 'both') return m;
  const sys = String(profile?.system || '').toLowerCase();
  if (sys.includes('hotspot') && sys.includes('userman')) return 'both';
  if (sys.includes('userman')) return 'userman';
  return 'hotspot';
}

async function withNativeClient(plugin, router, timeout, fn) {
  if (!router || !router.host) {
    return jsonResponse({ ok: false, error: 'عنوان IP للراوتر مطلوب' }, 400);
  }
  const client = new NativeMikroTikClient(plugin, {
    host: String(router.host).trim(),
    port: Number(router.port) || 8728,
    useTls: Number(router.port) === 8729 || router.protocol === 'api-ssl' || Boolean(router.useTls),
    timeout,
  });
  try {
    await client.connect();
    await client.login(router.user || 'admin', router.pass || '');
    const result = await fn(client);
    client.close();
    return jsonResponse({ ok: true, ...result });
  } catch (err) {
    client.close();
    return jsonResponse({ ok: false, error: err?.message || String(err) || 'خطأ اتصال بالراوتر' });
  }
}

function parseUrlPath(input) {
  const raw = typeof input === 'string' ? input : input?.url || '';
  if (raw.startsWith('/')) return raw.split('?')[0];
  try {
    return new URL(raw).pathname;
  } catch {
    return raw;
  }
}

async function handleTelegramConfig(method, body, originalFetch) {
  const KEY = 'gs_telegram_config';
  if (method === 'GET') {
    let config = { token: '', chatId: '', enabled: false };
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) config = { ...config, ...JSON.parse(raw) };
    } catch {}
    return jsonResponse({ ok: true, config });
  }
  if (method === 'POST') {
    const saved = {
      token: String(body.token || '').trim(),
      chatId: String(body.chatId || '').trim(),
      enabled: Boolean(body.enabled),
    };
    localStorage.setItem(KEY, JSON.stringify(saved));
    return jsonResponse({ ok: true, config: saved });
  }
  return originalFetch('/api/telegram/config');
}

async function handleTelegramSend(body, originalFetch) {
  let cfg = body.config;
  if (!cfg || !cfg.token || !cfg.chatId) {
    try {
      cfg = JSON.parse(localStorage.getItem('gs_telegram_config') || '{}');
    } catch {
      cfg = {};
    }
  }
  if (!cfg.token || !cfg.chatId) {
    return jsonResponse({ ok: false, error: 'أدخل Bot Token و Chat ID أولاً' });
  }
  try {
    const resp = await originalFetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text: String(body.text || ''),
        parse_mode: 'HTML',
      }),
    });
    const out = await resp.json();
    if (!out.ok) return jsonResponse({ ok: false, error: out.description || 'فشل إرسال الرسالة' });
    return jsonResponse({ ok: true, result: out.result });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'فشل الإرسال إلى تيليجرام' });
  }
}

export function installNativeMikroTikBridge() {
  if (window.__gsNativeBridgeInstalled) return;
  const originalFetch = window.fetch.bind(window);
  window.__gsNativeBridgeInstalled = true;

  window.fetch = async (input, init = {}) => {
    const path = parseUrlPath(input);
    const plugin = getNativePlugin();

    if (!plugin || (!path.startsWith('/api/mikrotik/') && !path.startsWith('/api/telegram/'))) {
      return originalFetch(input, init);
    }

    const method = String(init.method || (typeof input !== 'string' ? input.method : 'GET') || 'GET').toUpperCase();
    let body = {};
    if (init.body && typeof init.body === 'string') {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = {};
      }
    }

    if (path === '/api/telegram/config') return handleTelegramConfig(method, body, originalFetch);
    if (path === '/api/telegram/send') return handleTelegramSend(body, originalFetch);

    if (method !== 'POST') {
      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    }

    switch (path) {
      case '/api/mikrotik/test': {
        const t0 = Date.now();
        return withNativeClient(
          plugin,
          {
            host: body.host,
            port: Number(body.port) || 8728,
            user: body.user || 'admin',
            pass: body.pass || '',
            useTls: Boolean(body.useTls) || Number(body.port) === 8729,
          },
          10000,
          async (client) => {
            const idRes = await client.command(['/system/identity/print']).catch(() => []);
            const identity = idRes.find((r) => r.type === '!re')?.attrs?.name || body.host;
            const rbRes = await client.command(['/system/routerboard/print']).catch(() => []);
            const rbSerial = rbRes.find((r) => r.type === '!re')?.attrs?.['serial-number'] || '';
            const licRes = await client.command(['/system/license/print']).catch(() => []);
            const softwareId = licRes.find((r) => r.type === '!re')?.attrs?.['software-id'] || '';
            const serial = String(rbSerial || softwareId || identity).trim().toUpperCase();
            return { identity, serial, rbSerial, softwareId, latency: Date.now() - t0 };
          }
        );
      }

      case '/api/mikrotik/telemetry':
        return withNativeClient(plugin, body.router, 12000, (client) => fetchSystemTelemetry(client));

      case '/api/mikrotik/disconnect-session':
        return withNativeClient(plugin, body.router, 10000, async (client) => {
          await disconnectActiveSession(client, { id: body.id, source: body.source || 'hotspot' });
          return {};
        });

      case '/api/mikrotik/logs':
        return withNativeClient(plugin, body.router, 12000, (client) => fetchRouterLogs(client, 60));

      case '/api/mikrotik/vouchers-status':
        return withNativeClient(plugin, body.router, 15000, (client) => fetchMikrotikVouchers(client));

      case '/api/mikrotik/security-scan':
        return withNativeClient(plugin, body.router, 15000, (client) => fetchNetworkSecurity(client));

      case '/api/mikrotik/dhcp-alert-add':
        return withNativeClient(plugin, body.router, 12000, (client) => addDhcpAlert(client, body));

      case '/api/mikrotik/dhcp-alert-remove':
        return withNativeClient(plugin, body.router, 12000, (client) => removeDhcpAlert(client, body));

      case '/api/mikrotik/enable-coa':
        return withNativeClient(plugin, body.router, 15000, (client) => enableCoa(client, body));

      case '/api/mikrotik/userman-full':
        return withNativeClient(plugin, body.router, 20000, (client) => fetchUserManFull(client));

      case '/api/mikrotik/userman-action':
        return withNativeClient(plugin, body.router, 15000, (client) => userManAction(client, body));

      case '/api/mikrotik/hotspot-full':
        return withNativeClient(plugin, body.router, 20000, (client) => fetchHotspotFull(client));

      case '/api/mikrotik/hotspot-action':
        return withNativeClient(plugin, body.router, 15000, (client) => hotspotAction(client, body));

      case '/api/mikrotik/userman-profiles':
        return withNativeClient(plugin, body.router, 15000, (client) => fetchUserManProfiles(client));

      case '/api/mikrotik/userman-save-profile': {
        const profile = body.profile || {};
        if (!profile.name) return jsonResponse({ ok: false, error: 'اسم الباقة مطلوب' }, 400);
        const customer = String(body.customer || 'admin').trim() || 'admin';
        return withNativeClient(plugin, body.router, 15000, (client) =>
          ensureUserManProfile(client, profile, customer, body.originalName || null)
        );
      }

      case '/api/mikrotik/upload-batch': {
        const {
          router = {},
          profile = {},
          cards = [],
          ensureProfile = true,
          mode = 'auto',
          customer = 'admin',
          usermanVersion = null,
        } = body;
        if (!Array.isArray(cards) || cards.length === 0) {
          return jsonResponse({ ok: false, error: 'لا توجد كروت للرفع' }, 400);
        }
        const targetMode = resolveUploadMode(mode, profile);
        const umCustomer = String(customer || 'admin').trim() || 'admin';
        return withNativeClient(plugin, router, 30000, async (client) => {
          let hsResult = null;
          let umResult = null;
          let umVer = usermanVersion ? Number(usermanVersion) : null;

          if (targetMode === 'hotspot' || targetMode === 'both') {
            if (ensureProfile) await ensureHotspotProfile(client, profile);
            hsResult = await addHotspotUsersBatch(client, cards, profile);
          }
          if (targetMode === 'userman' || targetMode === 'both') {
            if (ensureProfile || !umVer) {
              const umInfo = await ensureUserManProfile(client, profile, umCustomer);
              umVer = umInfo.version;
            }
            umResult = await addUserManUsersBatch(client, cards, profile, umCustomer, umVer);
          }
          if (targetMode === 'both') {
            return {
              mode: 'both',
              added: umResult ? umResult.added : hsResult.added,
              skipped: (umResult?.skipped || 0) + (hsResult?.skipped || 0),
              errors: [...(hsResult?.errors || []), ...(umResult?.errors || [])],
              hotspot: hsResult,
              userman: umResult,
              usermanVersion: umVer,
            };
          }
          if (targetMode === 'userman') {
            return { mode: 'userman', ...umResult, usermanVersion: umVer };
          }
          return { mode: 'hotspot', ...hsResult };
        });
      }

      case '/api/mikrotik/power-action': {
        return withClient(body, async (client) => {
          const action = String(body.action || '').trim().toLowerCase();
          if (action !== 'reboot' && action !== 'shutdown') {
            throw new Error('أمر طاقة غير صالح');
          }
          const cmd = action === 'reboot' ? '/system/reboot' : '/system/shutdown';
          try {
            await client.command([cmd]);
          } catch (e) {
            // RouterOS closes the TCP socket immediately on reboot/shutdown — that's expected
            const msg = String(e?.message || '').toLowerCase();
            if (!msg.includes('closed') && !msg.includes('reset') && !msg.includes('eof') && !msg.includes('broken')) {
              throw e;
            }
          }
          return { action, status: 'sent' };
        });
      }

      default:
        return jsonResponse({ ok: false, error: 'Unknown API endpoint: ' + path }, 404);
    }
  };
}

installNativeMikroTikBridge();
