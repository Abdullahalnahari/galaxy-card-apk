import state from '../../core/state.js';

export function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b >= 1024 * 1024 * 1024) return (b / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + ' MB';
  if (b >= 1024) return (b / 1024).toFixed(0) + ' KB';
  return b + ' B';
}

export function getActiveRouterPayload() {
  const r = state.get('router') || {};
  return {
    host: r.host || '172.16.0.1',
    port: Number(r.port) || 8728,
    user: r.user || 'admin',
    pass: r.pass || '',
    protocol: r.protocol || 'api',
  };
}

export async function fetchRouterTelemetry() {
  const router = getActiveRouterPayload();
  const resp = await fetch('/api/mikrotik/telemetry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ router }),
  });
  const data = await resp.json();
  if (!data.ok) throw new Error(data.error || 'تعذر الاتصال بالراوتر');
  return data;
}

export async function kickRouterSession(id, source = 'hotspot') {
  const router = getActiveRouterPayload();
  const resp = await fetch('/api/mikrotik/disconnect-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ router, id, source }),
  });
  const data = await resp.json();
  if (!data.ok) throw new Error(data.error || 'فشل فصل الجلسة');
  return data;
}
