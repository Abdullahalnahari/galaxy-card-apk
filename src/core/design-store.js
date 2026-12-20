import state from './state.js';
import { setSecret } from './storage.js';
import { A4_SPEC } from '../config/constants.js';

export const PX_PER_MM = 96 / 25.4;

export function mmToPx(mm) {
  return Math.round(mm * PX_PER_MM);
}

export function pxToMm(px) {
  return Number((px / PX_PER_MM).toFixed(2));
}

/**
 * حساب تخطيط ورقة A4:
 * - في وضع Fit Page: يضبط أبعاد الكرت تلقائياً لملء الورقة بالكامل بـ (cols × rows) كرت (افتراضياً 3×17 = 51 كرت).
 * - في وضع الحجم الحر: يحسب أقصى عدد أعمدة وصفوف يناسب الورقة حسب حجم الكرت والمسافة (gapMm).
 */
export function computeA4Layout(design) {
  const pad = Math.max(0, Math.min(15, Number(design.pagePaddingMm ?? A4_SPEC.DEFAULT_PADDING_MM)));
  const gap = Math.max(0, Math.min(10, Number(design.gapMm ?? A4_SPEC.DEFAULT_GAP_MM)));
  const usableW = A4_SPEC.WIDTH_MM - pad * 2;
  const usableH = A4_SPEC.HEIGHT_MM - pad * 2;

  if (design.fitPage !== false) {
    const cols = Math.max(1, Math.min(12, Number(design.cols) || A4_SPEC.DEFAULT_COLS));
    const rows = Math.max(1, Math.min(40, Number(design.rows) || A4_SPEC.DEFAULT_ROWS));
    const cardWMm = Number(((usableW - (cols - 1) * gap) / cols).toFixed(2));
    const cardHMm = Number(((usableH - (rows - 1) * gap) / rows).toFixed(2));
    return {
      cols,
      rows,
      perPage: cols * rows,
      pagePaddingMm: pad,
      gapMm: gap,
      cardWMm,
      cardHMm,
      widthPx: mmToPx(cardWMm),
      heightPx: mmToPx(cardHMm),
      usableW,
      usableH,
    };
  }

  const cardWMm = Math.max(20, Math.min(usableW, Number(design.cardWidthMm) || pxToMm(design.width || 210)));
  const cardHMm = Math.max(8, Math.min(usableH, Number(design.cardHeightMm) || pxToMm(design.height || 54)));
  const cols = Math.max(1, Math.floor((usableW + gap + 0.01) / (cardWMm + gap)));
  const rows = Math.max(1, Math.floor((usableH + gap + 0.01) / (cardHMm + gap)));

  return {
    cols,
    rows,
    perPage: cols * rows,
    pagePaddingMm: pad,
    gapMm: gap,
    cardWMm,
    cardHMm,
    widthPx: mmToPx(cardWMm),
    heightPx: mmToPx(cardHMm),
    usableW,
    usableH,
  };
}

export function getDefaultDesign() {
  const base = {
    template: 'galaxy',
    netName: 'شبكة جالاكسي واي فاي',
    loginUrl: 'galaxy.net',
    footer: 'للدعم: 770000000',
    fitPage: true,
    pagePaddingMm: A4_SPEC.DEFAULT_PADDING_MM,
    gapMm: A4_SPEC.DEFAULT_GAP_MM,
    cardWidthMm: 67,
    cardHeightMm: 15.7,
    width: mmToPx(67),
    height: mmToPx(15.7),
    padding: 4,
    gap: mmToPx(A4_SPEC.DEFAULT_GAP_MM),
    bgColor: '#0f172a', fontColor: '#ffffff', borderColor: '#60a5fa',
    fontSize: 9, borderWidth: 1, borderRadius: 6, borderStyle: 'solid',
    scratchX: 50, scratchY: 58, scratchW: 58, scratchH: 42,
    scratchBgMode: 'transparent', scratchBgColor: '#0f172a', scratchRadius: 6, scratchTextColor: '#22d3ee', scratchFontSize: 10,
    scratchCover: false, scratchShowPass: true, scratchShowUser: true,
    cols: A4_SPEC.DEFAULT_COLS,
    rows: A4_SPEC.DEFAULT_ROWS,
    serialStart: 7355,
    showNet: true, showProfile: true, showPrice: true, showSerial: true,
    showPass: true, showFooter: true,
    showQr: false, qrX: 14, qrY: 50, qrSize: 38,
    bgImage: '', bgImageMeta: null, bgFitMode: 'fill', bgOnly: false
  };
  const layout = computeA4Layout(base);
  base.cardWidthMm = layout.cardWMm;
  base.cardHeightMm = layout.cardHMm;
  base.width = layout.widthPx;
  base.height = layout.heightPx;
  return base;
}

export async function saveDesignToProfile(profileId, design) {
  const profiles = state.get('profiles') || [];
  const idx = profiles.findIndex(p => p.id === profileId);
  if (idx === -1) throw new Error('الباقة غير موجودة');
  const designCopy = Object.assign({}, design);
  profiles[idx] = Object.assign({}, profiles[idx], { design: designCopy });
  state.set('profiles', profiles);
  await setSecret('custom_profiles', profiles);
  try {
    const nameKey = String(profiles[idx].name || '').trim().toLowerCase();
    if (nameKey) localStorage.setItem('gx_design_by_name_' + nameKey, JSON.stringify(designCopy));
    localStorage.setItem('gx_design_by_id_' + profileId, JSON.stringify(designCopy));
  } catch (e) {
    console.warn('[DesignStore] localStorage backup warning:', e);
  }
  return true;
}

function loadBackupDesign(profile) {
  if (!profile) return null;
  try {
    const nameKey = String(profile.name || '').trim().toLowerCase();
    const raw = (nameKey && localStorage.getItem('gx_design_by_name_' + nameKey))
      || (profile.id && localStorage.getItem('gx_design_by_id_' + profile.id));
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

export function getDesignForProfile(profileId) {
  const profiles = state.get('profiles') || [];
  const p = profiles.find(x => x.id === profileId);
  if (p && p.design) return Object.assign({}, getDefaultDesign(), p.design);
  const bkp = loadBackupDesign(p);
  if (bkp) return Object.assign({}, getDefaultDesign(), bkp);
  return getDefaultDesign();
}

export function hasDesign(profileId) {
  const profiles = state.get('profiles') || [];
  const p = profiles.find(x => x.id === profileId);
  return !!(p && (p.design || loadBackupDesign(p)));
}

export function buildHotspotLoginUrl(design, card) {
  let base = String(design?.loginUrl || 'login.net').trim();
  if (!/^https?:\/\//i.test(base)) base = 'http://' + base;
  base = base.replace(/\/+$/, '');
  const u = encodeURIComponent(String(card?.username || ''));
  const p = encodeURIComponent(String(card?.password || ''));
  return p ? `${base}/login?username=${u}&password=${p}` : `${base}/login?username=${u}`;
}
