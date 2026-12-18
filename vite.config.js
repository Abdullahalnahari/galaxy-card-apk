import { getTelegramConfig, saveTelegramConfig, sendTelegramMessage } from './server/telegram-bot.js';
import { defineConfig } from 'vite';
import {
  MikroTikClient,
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
} from './server/mikrotik-api.js';

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function resolveUploadMode(mode, profile) {
  const m = String(mode || 'auto').toLowerCase();
  if (m === 'userman' || m === 'hotspot' || m === 'both') return m;
  const sys = String(profile?.system || '').toLowerCase();
  if (sys.includes('hotspot') && sys.includes('userman')) return 'both';
  if (sys.includes('userman')) return 'userman';
  return 'hotspot';
}

function attachMikroTikMiddleware(middlewares) {


  middlewares.use('/api/mikrotik/vouchers-status', async (req, res) => {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    let client = null;
    try {
      const { router = {} } = await readJsonBody(req);
      if (!router.host) return sendJson(res, 400, { ok: false, error: 'عنوان IP للراوتر مطلوب' });
      client = new MikroTikClient({
        host: String(router.host).trim(),
        port: Number(router.port) || 8728,
        useTls: Number(router.port) === 8729 || router.protocol === 'api-ssl',
        timeout: 15000,
      });
      await client.connect();
      await client.login(router.user || 'admin', router.pass || '');
      const data = await fetchMikrotikVouchers(client);
      client.close();
      return sendJson(res, 200, { ok: true, ...data });
    } catch (err) {
      if (client) client.close();
      return sendJson(res, 200, { ok: false, error: err.message || 'تعذر جلب حالة الكروت' });
    }
  });



  async function withRouterClient(req, res, timeout, fn) {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    let client = null;
    try {
      const body = await readJsonBody(req);
      const router = body.router || {};
      if (!router.host) return sendJson(res, 400, { ok: false, error: 'عنوان IP للراوتر مطلوب' });
      client = new MikroTikClient({
        host: String(router.host).trim(),
        port: Number(router.port) || 8728,
        useTls: Number(router.port) === 8729 || router.protocol === 'api-ssl',
        timeout,
      });
      await client.connect();
      await client.login(router.user || 'admin', router.pass || '');
      const result = await fn(client, body);
      client.close();
      return sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      if (client) client.close();
      return sendJson(res, 200, { ok: false, error: err.message || 'خطأ اتصال بالراوتر' });
    }
  }


  middlewares.use('/api/mikrotik/security-scan', (req, res) =>
    withRouterClient(req, res, 15000, (client) => fetchNetworkSecurity(client))
  );
  middlewares.use('/api/mikrotik/dhcp-alert-add', (req, res) =>
    withRouterClient(req, res, 12000, (client, body) => addDhcpAlert(client, body))
  );
  middlewares.use('/api/mikrotik/dhcp-alert-remove', (req, res) =>
    withRouterClient(req, res, 12000, (client, body) => removeDhcpAlert(client, body))
  );
  middlewares.use('/api/mikrotik/enable-coa', (req, res) =>
    withRouterClient(req, res, 15000, (client, body) => enableCoa(client, body))
  );
  middlewares.use('/api/telegram/config', async (req, res) => {
    try {
      if (req.method === 'GET') {
        return sendJson(res, 200, { ok: true, config: getTelegramConfig() });
      }
      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        const saved = saveTelegramConfig(body);
        return sendJson(res, 200, { ok: true, config: saved });
      }
      return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    } catch (err) {
      return sendJson(res, 200, { ok: false, error: err.message });
    }
  });
  middlewares.use('/api/telegram/send', async (req, res) => {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    try {
      const { text, config } = await readJsonBody(req);
      const out = await sendTelegramMessage(text, config || null);
      return sendJson(res, 200, out);
    } catch (err) {
      return sendJson(res, 200, { ok: false, error: err.message || 'فشل الإرسال إلى تيليجرام' });
    }
  });

  middlewares.use('/api/mikrotik/userman-full', (req, res) =>
    withRouterClient(req, res, 20000, (client) => fetchUserManFull(client))
  );
  middlewares.use('/api/mikrotik/userman-action', (req, res) =>
    withRouterClient(req, res, 15000, (client, body) => userManAction(client, body))
  );
  middlewares.use('/api/mikrotik/hotspot-full', (req, res) =>
    withRouterClient(req, res, 20000, (client) => fetchHotspotFull(client))
  );
  middlewares.use('/api/mikrotik/hotspot-action', (req, res) =>
    withRouterClient(req, res, 15000, (client, body) => hotspotAction(client, body))
  );

  middlewares.use('/api/mikrotik/logs', async (req, res) => {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    let client = null;
    try {
      const { router = {} } = await readJsonBody(req);
      if (!router.host) return sendJson(res, 400, { ok: false, error: 'عنوان IP للراوتر مطلوب' });
      client = new MikroTikClient({
        host: String(router.host).trim(),
        port: Number(router.port) || 8728,
        useTls: Number(router.port) === 8729 || router.protocol === 'api-ssl',
        timeout: 12000,
      });
      await client.connect();
      await client.login(router.user || 'admin', router.pass || '');
      const data = await fetchRouterLogs(client, 60);
      client.close();
      return sendJson(res, 200, { ok: true, ...data });
    } catch (err) {
      if (client) client.close();
      return sendJson(res, 200, { ok: false, error: err.message || 'تعذر جلب السجلات' });
    }
  });

  middlewares.use('/api/mikrotik/telemetry', async (req, res) => {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    let client = null;
    try {
      const { router = {} } = await readJsonBody(req);
      if (!router.host) return sendJson(res, 400, { ok: false, error: 'عنوان IP للراوتر مطلوب' });
      client = new MikroTikClient({
        host: String(router.host).trim(),
        port: Number(router.port) || 8728,
        useTls: Number(router.port) === 8729 || router.protocol === 'api-ssl',
        timeout: 12000,
      });
      await client.connect();
      await client.login(router.user || 'admin', router.pass || '');
      const data = await fetchSystemTelemetry(client);
      client.close();
      return sendJson(res, 200, { ok: true, ...data });
    } catch (err) {
      if (client) client.close();
      return sendJson(res, 200, { ok: false, error: err.message || 'تعذر جلب بيانات الراوتر' });
    }
  });

  middlewares.use('/api/mikrotik/disconnect-session', async (req, res) => {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    let client = null;
    try {
      const { router = {}, id, source = 'hotspot' } = await readJsonBody(req);
      if (!router.host) return sendJson(res, 400, { ok: false, error: 'عنوان IP للراوتر مطلوب' });
      client = new MikroTikClient({
        host: String(router.host).trim(),
        port: Number(router.port) || 8728,
        useTls: Number(router.port) === 8729 || router.protocol === 'api-ssl',
        timeout: 10000,
      });
      await client.connect();
      await client.login(router.user || 'admin', router.pass || '');
      await disconnectActiveSession(client, { id, source });
      client.close();
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      if (client) client.close();
      return sendJson(res, 200, { ok: false, error: err.message || 'فشل فصل الجلسة' });
    }
  });

  middlewares.use('/api/mikrotik/test', async (req, res) => {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    let client = null;
    try {
      const { host, port = 8728, user = 'admin', pass = '', useTls = false } = await readJsonBody(req);
      const t0 = Date.now();
      client = new MikroTikClient({ host, port: Number(port) || 8728, useTls, timeout: 8000 });
      await client.connect();
      await client.login(user, pass);
      const idRes = await client.command(['/system/identity/print']).catch(() => []);
      const identity = idRes.find((r) => r.type === '!re')?.attrs?.name || host;
      const rbRes = await client.command(['/system/routerboard/print']).catch(() => []);
      const rbSerial = rbRes.find((r) => r.type === '!re')?.attrs?.['serial-number'] || '';
      const licRes = await client.command(['/system/license/print']).catch(() => []);
      const softwareId = licRes.find((r) => r.type === '!re')?.attrs?.['software-id'] || '';
      const serial = String(rbSerial || softwareId || identity).trim().toUpperCase();
      client.close();
      return sendJson(res, 200, { ok: true, identity, serial, rbSerial, softwareId, latency: Date.now() - t0 });
    } catch (err) {
      if (client) client.close();
      return sendJson(res, 200, { ok: false, error: err.message || 'تعذر الاتصال بالراوتر' });
    }
  });



  middlewares.use('/api/mikrotik/userman-save-profile', async (req, res) => {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    let client = null;
    try {
      const { router = {}, profile = {}, customer = 'admin', originalName = null } = await readJsonBody(req);
      if (!router.host) return sendJson(res, 400, { ok: false, error: 'عنوان IP للراوتر مطلوب' });
      if (!profile.name) return sendJson(res, 400, { ok: false, error: 'اسم الباقة مطلوب' });
      client = new MikroTikClient({
        host: String(router.host).trim(),
        port: Number(router.port) || 8728,
        useTls: Number(router.port) === 8729 || router.protocol === 'api-ssl',
        timeout: 15000,
      });
      await client.connect();
      await client.login(router.user || 'admin', router.pass || '');
      const umInfo = await ensureUserManProfile(client, profile, String(customer || 'admin').trim() || 'admin', originalName);
      client.close();
      return sendJson(res, 200, { ok: true, ...umInfo });
    } catch (err) {
      if (client) client.close();
      return sendJson(res, 200, { ok: false, error: err.message || 'فشل حفظ الباقة في اليوزر منجر' });
    }
  });

  middlewares.use('/api/mikrotik/userman-profiles', async (req, res) => {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    let client = null;
    try {
      const { router = {} } = await readJsonBody(req);
      if (!router.host) return sendJson(res, 400, { ok: false, error: 'عنوان IP للراوتر مطلوب' });
      client = new MikroTikClient({
        host: String(router.host).trim(),
        port: Number(router.port) || 8728,
        useTls: Number(router.port) === 8729 || router.protocol === 'api-ssl',
        timeout: 15000,
      });
      await client.connect();
      await client.login(router.user || 'admin', router.pass || '');
      const data = await fetchUserManProfiles(client);
      client.close();
      return sendJson(res, 200, { ok: true, ...data });
    } catch (err) {
      if (client) client.close();
      return sendJson(res, 200, { ok: false, error: err.message || 'فشل جلب الباقات من اليوزر منجر' });
    }
  });

  middlewares.use('/api/mikrotik/upload-batch', async (req, res) => {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    let client = null;
    try {
      const {
        router = {},
        profile = {},
        cards = [],
        ensureProfile = true,
        mode = 'auto',
        customer = 'admin',
        usermanVersion = null,
      } = await readJsonBody(req);

      if (!router.host) return sendJson(res, 400, { ok: false, error: 'عنوان IP للراوتر مطلوب' });
      if (!Array.isArray(cards) || cards.length === 0) return sendJson(res, 400, { ok: false, error: 'لا توجد كروت للرفع' });

      const targetMode = resolveUploadMode(mode, profile);
      const umCustomer = String(customer || 'admin').trim() || 'admin';

      client = new MikroTikClient({
        host: String(router.host).trim(),
        port: Number(router.port) || 8728,
        useTls: Number(router.port) === 8729 || router.protocol === 'api-ssl',
        timeout: 25000,
      });
      await client.connect();
      await client.login(router.user || 'admin', router.pass || '');

      let hsResult = null;
      let umResult = null;
      let umVer = usermanVersion ? Number(usermanVersion) : null;

      if (targetMode === 'hotspot' || targetMode === 'both') {
        if (ensureProfile) {
          await ensureHotspotProfile(client, profile);
        }
        hsResult = await addHotspotUsersBatch(client, cards, profile);
      }

      if (targetMode === 'userman' || targetMode === 'both') {
        if (ensureProfile || !umVer) {
          const umInfo = await ensureUserManProfile(client, profile, umCustomer);
          umVer = umInfo.version;
        }
        umResult = await addUserManUsersBatch(client, cards, profile, umCustomer, umVer);
      }

      client.close();

      if (targetMode === 'both') {
        return sendJson(res, 200, {
          ok: true,
          mode: 'both',
          added: umResult ? umResult.added : hsResult.added,
          skipped: (umResult?.skipped || 0) + (hsResult?.skipped || 0),
          errors: [...(hsResult?.errors || []), ...(umResult?.errors || [])],
          hotspot: hsResult,
          userman: umResult,
          usermanVersion: umVer,
        });
      }

      if (targetMode === 'userman') {
        return sendJson(res, 200, {
          ok: true,
          mode: 'userman',
          ...umResult,
          usermanVersion: umVer,
        });
      }

      return sendJson(res, 200, {
        ok: true,
        mode: 'hotspot',
        ...hsResult,
      });
    } catch (err) {
      if (client) client.close();
      return sendJson(res, 200, { ok: false, error: err.message || 'فشل الرفع للمايكروتك' });
    }
  });
}

function mikrotikPlugin() {
  return {
    name: 'mikrotik-api-bridge',
    configureServer(server) {
      attachMikroTikMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMikroTikMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [mikrotikPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ['chart.js'],
          icons: ['lucide'],
        },
      },
    },
  },
});
