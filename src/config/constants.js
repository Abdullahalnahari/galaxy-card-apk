/**
 * ثوابت التطبيق — لا تحتوي أي بيانات حساسة
 * @module config/constants
 */

export const APP = Object.freeze({
  NAME: 'Galaxy Card Generator',
  VERSION: '3.5.0',
  STORAGE_PREFIX: 'gx_v2_',
});

/** مفاتيح التخزين */
export const STORAGE_KEYS = Object.freeze({
  VAULT:        'gx_v2_vault',           // الحاوية المشفرة
  DEVICE_ID:    'gx_v2_device_id',       // معرّف الجهاز
  THEME:        'gx_v2_theme',           // المظهر
  LICENSE:      'gx_v2_license',         // الترخيص المحفوظ
  ROUTERS:      'gx_v2_saved_routers',   // الراوترات المحفوظة
  PROFILE_IDS:  'gx_v2_profile_ids',     // آخر باقة مستخدمة
});

/** مجموعات الحروف لتوليد الكروت */
export const CHARSETS = Object.freeze({
  num:           '0123456789',
  alnum_safe:    '23456789ABCDEFGHJKLMNPQRSTUVWXYZ',
  letters_upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  letters_lower: 'abcdefghijklmnopqrstuvwxyz',
  letters_mix:   'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  alnum_upper:   'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  symbols:       '!@#$%&*',
});

/** حدود التوليد */
export const LIMITS = Object.freeze({
  USER_LEN_MIN: 3,
  USER_LEN_MAX: 24,
  PASS_LEN_MIN: 3,
  PASS_LEN_MAX: 24,
  QTY_MIN: 1,
  QTY_MAX: 25000,
  PREFIX_MAX: 6,
});

/** مواصفات ورقة A4 الافتراضية (51 كرت = 3×17) */
export const A4_SPEC = Object.freeze({
  WIDTH_MM: 210,
  HEIGHT_MM: 297,
  DEFAULT_PADDING_MM: 3,
  DEFAULT_GAP_MM: 1.5,
  DEFAULT_COLS: 3,
  DEFAULT_ROWS: 17,
});

/** خريطة البروتوكولات إلى المنافذ */
export const PROTOCOL_PORT_MAP = Object.freeze({
  'api':       8728,
  'api-ssl':   8729,
  'rest-http': 80,
  'rest-https': 443,
});

export const PORT_PROTOCOL_MAP = Object.freeze(
  Object.fromEntries(
    Object.entries(PROTOCOL_PORT_MAP).map(([p, n]) => [n, p])
  )
);

/** قوالب التصميم */
export const TEMPLATES = Object.freeze([
  { id: 'galaxy',  label: 'جالاكسي الحديث', emoji: '✦' },
  { id: 'classic', label: 'كلاسيكي أبيض',   emoji: '□' },
  { id: 'gold',    label: 'ذهبي VIP',        emoji: '◆' },
  { id: 'thermal', label: 'حراري 80mm',      emoji: '▤' },
]);

/** تخطيطات الصفحة */
export const LAYOUTS = Object.freeze([
  { id: 'a4-51',  label: 'A4 (3×17 = 51)',  cols: 3, rows: 17 },
  { id: 'a4-60',  label: 'A4 (4×15 = 60)',  cols: 4, rows: 15 },
  { id: 'a4-72',  label: 'A4 (4×18 = 72)',  cols: 4, rows: 18 },
  { id: 'a4-40',  label: 'A4 (4×10 = 40)',  cols: 4, rows: 10 },
  { id: 'a4-24',  label: 'A4 (3×8 = 24)',   cols: 3, rows: 8  },
  { id: 'thermal', label: 'حراري 80mm',      cols: 1, rows: 1  },
]);

/** باقات افتراضية للعرض التجريبي */
export const DEMO_PROFILES = Object.freeze([
  { id: 'p1', name: 'فئة 100 ريال',         system: 'Hotspot',          speed: '2M/1M',  limit: '350 MB',  days: 5,  hours: 5,   price: 100,  shared: 1 },
  { id: 'p2', name: 'فئة 300 ريال',         system: 'UserMan',          speed: '4M/2M',  limit: '1 GB',    days: 10, hours: 10,  price: 300,  shared: 1 },
  { id: 'p3', name: 'فئة 500 ريال',         system: 'UserMan',          speed: '6M/3M',  limit: '2000 MB', days: 20, hours: 20,  price: 500,  shared: 1 },
  { id: 'p4', name: 'شهري VIP - 10 جيجا',   system: 'Hotspot + UserMan',speed: '10M/5M', limit: '10 GB',   days: 30, hours: 100, price: 2500, shared: 2 },
]);

/** إعدادات الوضع التجريبي المقيّد وواتساب الإدارة */
export const TRIAL = Object.freeze({
  MAX_CARDS_TOTAL: 1000,
  ADMIN_WHATSAPP: '967770000000', // استبدله برقم واتساب الإدارة بصيغة دولية بدون +
});
