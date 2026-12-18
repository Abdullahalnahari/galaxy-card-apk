/**
 * منطق اختبار الاتصال بـ MikroTik عبر جسر RouterOS API
 */
const HOST_REGEX = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$|^[a-zA-Z0-9][a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$|^localhost$|^[a-zA-Z0-9-]+\.(?:local|lan|internal)$/i;

export function validateConfig(cfg) {
  const errors = [];
  if (!cfg.name || cfg.name.trim().length < 2) errors.push('اسم الراوتر مطلوب');
  if (!cfg.host || !HOST_REGEX.test(cfg.host.trim())) errors.push('عنوان IP غير صحيح');
  const port = Number(cfg.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push('المنفذ غير صحيح');
  if (!cfg.user || cfg.user.trim().length === 0) errors.push('اسم المستخدم مطلوب');
  return { ok: errors.length === 0, errors };
}

export async function testConnection(cfg, log = () => {}) {
  const validation = validateConfig(cfg);
  if (!validation.ok) {
    log('✗ فشل التحقق من المدخلات:', 'err');
    validation.errors.forEach((e) => log('  → ' + e, 'err'));
    return { ok: false, latency: 0, reason: validation.errors[0] };
  }
  log(`> Connecting to ${cfg.host}:${cfg.port} (${cfg.protocol || 'api'})...`);
  try {
    const resp = await fetch('/api/mikrotik/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        host: cfg.host.trim(),
        port: Number(cfg.port) || 8728,
        user: cfg.user.trim(),
        pass: cfg.pass || '',
        useTls: Number(cfg.port) === 8729 || cfg.protocol === 'api-ssl',
      }),
    });
    const data = await resp.json();
    if (!data.ok) {
      const reason = data.error || 'تعذر الاتصال بالراوتر';
      log(`✗ ${reason}`, 'err');
      return { ok: false, latency: 0, reason };
    }
    log(`✓ Connected to "${data.identity}" in ${data.latency} ms`, 'ok');
    log(`✓ RouterOS API Ready`, 'ok');
    return { ok: true, latency: data.latency, identity: data.identity, serial: data.serial || data.rbSerial || data.softwareId || '' };
  } catch (err) {
    const reason = err.message || 'فشل الاتصال بجسر API';
    log(`✗ ${reason}`, 'err');
    return { ok: false, latency: 0, reason };
  }
}
