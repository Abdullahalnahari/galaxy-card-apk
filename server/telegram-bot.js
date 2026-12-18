import fs from 'node:fs';
import path from 'node:path';

const CFG_PATH = path.resolve('server/data/telegram-config.json');

export function getTelegramConfig() {
  try {
    if (!fs.existsSync(CFG_PATH)) {
      return { token: '', chatId: '', enabled: false, minStock: 50, cpuAlert: 85 };
    }
    return JSON.parse(fs.readFileSync(CFG_PATH, 'utf8'));
  } catch {
    return { token: '', chatId: '', enabled: false, minStock: 50, cpuAlert: 85 };
  }
}

export function saveTelegramConfig(cfg = {}) {
  fs.mkdirSync(path.dirname(CFG_PATH), { recursive: true });
  const merged = {
    ...getTelegramConfig(),
    token: String(cfg.token ?? getTelegramConfig().token ?? '').trim(),
    chatId: String(cfg.chatId ?? getTelegramConfig().chatId ?? '').trim(),
    enabled: Boolean(cfg.enabled),
    minStock: Math.max(0, Number(cfg.minStock) || 50),
    cpuAlert: Math.min(100, Math.max(10, Number(cfg.cpuAlert) || 85)),
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(CFG_PATH, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

export async function sendTelegramMessage(text, overrideCfg = null) {
  const cfg = overrideCfg ? { ...getTelegramConfig(), ...overrideCfg } : getTelegramConfig();
  if (!cfg.token || !cfg.chatId) {
    throw new Error('يرجى إدخال Bot Token و Chat ID أولاً');
  }
  const url = `https://api.telegram.org/bot${cfg.token}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: cfg.chatId,
      text: String(text || ''),
      parse_mode: 'HTML',
    }),
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.description || 'فشل الإرسال إلى تيليجرام');
  }
  return { ok: true, messageId: data.result?.message_id };
}
