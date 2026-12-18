/**
 * تخزين مشفّر (AES-GCM 256) مقيّد بمعرّف الجهاز
 * @module core/storage
 */
import { STORAGE_KEYS } from '../config/constants.js';

const VAULT_KEY = STORAGE_KEYS.VAULT;
const DEVICE_ID_KEY = STORAGE_KEYS.DEVICE_ID;

/* ==================== Device ID ==================== */

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = 'GX-DEV-' + generateDeviceSuffix();
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

function generateDeviceSuffix() {
  const bytes = new Uint8Array(3);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/* ==================== Crypto key ==================== */

const enc = new TextEncoder();
const dec = new TextDecoder();

async function deriveKey() {
  if (!window.crypto?.subtle) return null;
  const base = await crypto.subtle.importKey(
    'raw',
    enc.encode(getDeviceId()),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode('galaxy-vault-v2'),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/* ==================== Vault I/O ==================== */

function readVault() {
  try {
    return JSON.parse(localStorage.getItem(VAULT_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeVault(vault) {
  localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
}

/* ==================== Public API ==================== */

/**
 * حفظ قيمة مشفّرة
 * @param {string} key
 * @param {any} value
 */
export async function setSecret(key, value) {
  const vault = readVault();
  const json = JSON.stringify(value);
  const cryptoKey = await deriveKey();

  if (!cryptoKey) {
    // Fallback صريح — لا نخفي الحقيقة
    console.warn('[storage] Web Crypto غير متاح — يتم الحفظ بدون تشفير');
    vault[key] = { plain: json, encrypted: false };
    writeVault(vault);
    return;
  }

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    enc.encode(json)
  );

  vault[key] = {
    iv: btoa(String.fromCharCode(...iv)),
    data: btoa(String.fromCharCode(...new Uint8Array(ct))),
    encrypted: true,
  };
  writeVault(vault);
}

/**
 * قراءة قيمة مشفّرة
 * @param {string} key
 * @returns {Promise<any|null>}
 */
export async function getSecret(key) {
  const vault = readVault();
  const entry = vault[key];
  if (!entry) return null;

  if (!entry.encrypted) {
    try { return JSON.parse(entry.plain); } catch { return null; }
  }

  const cryptoKey = await deriveKey();
  if (!cryptoKey) {
    console.warn('[storage] تعذّر فك التشفير — Web Crypto غير متاح');
    return null;
  }

  try {
    const iv = Uint8Array.from(atob(entry.iv), (c) => c.charCodeAt(0));
    const data = Uint8Array.from(atob(entry.data), (c) => c.charCodeAt(0));
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      cryptoKey,
      data
    );
    return JSON.parse(dec.decode(pt));
  } catch (err) {
    console.error('[storage] فشل فك التشفير:', err.message);
    return null;
  }
}

export function removeSecret(key) {
  const vault = readVault();
  delete vault[key];
  writeVault(vault);
}

export function clearAllSecrets() {
  localStorage.removeItem(VAULT_KEY);
}

/* ==================== Plain (غير حساسة) ==================== */

export function setPlain(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function getPlain(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function removePlain(key) {
  localStorage.removeItem(key);
}
