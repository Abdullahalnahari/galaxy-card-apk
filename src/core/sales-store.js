import { getSecret, setSecret } from './storage.js';

const POS_KEY = 'pos_points_v1';
const TX_KEY = 'pos_transactions_v1';
const PAYMENTS_KEY = 'pos_payments_v1';
const VOUCHERS_KEY = 'network_vouchers_v1';

function todayIso() {
  return new Date().toISOString();
}

function defaultPosPoints() {
  return [
    {
      id: 'pos_1',
      pointNumber: 'POS-101',
      pointName: 'بقالة النجم',
      ownerName: 'أحمد محمد',
      phone: '770000001',
      commissionPct: 5,
      minStockAlert: 25,
      allocations: [
        { profileName: 'فئة 100 ريال', price: 100, total: 200, sold: 120, used: 95, returned: 10 },
        { profileName: 'فئة 300 ريال', price: 300, total: 100, sold: 60, used: 45, returned: 5 },
      ],
      createdAt: todayIso(),
    },
    {
      id: 'pos_2',
      pointNumber: 'POS-102',
      pointName: 'سوبرماركت الأمل',
      ownerName: 'سالم علي',
      phone: '771111112',
      commissionPct: 7,
      minStockAlert: 60,
      allocations: [
        { profileName: 'فئة 500 ريال', price: 500, total: 150, sold: 90, used: 70, returned: 8 },
      ],
      createdAt: todayIso(),
    },
  ];
}

function defaultTransactions() {
  const now = new Date();
  return [
    { id: 'tx_1', posId: 'pos_1', type: 'sold', profileName: 'فئة 100 ريال', price: 100, qty: 45, sold: 45, used: 38, returned: 3, date: now.toISOString() },
    { id: 'tx_2', posId: 'pos_1', type: 'sold', profileName: 'فئة 300 ريال', price: 300, qty: 20, sold: 20, used: 15, returned: 2, date: now.toISOString() },
    { id: 'tx_3', posId: 'pos_2', type: 'sold', profileName: 'فئة 500 ريال', price: 500, qty: 30, sold: 30, used: 22, returned: 1, date: now.toISOString() },
  ];
}

function defaultPayments() {
  const now = new Date();
  return [
    { id: 'pay_1', posId: 'pos_1', amount: 22000, note: 'دفعة نقدية أولى', date: now.toISOString() },
    { id: 'pay_2', posId: 'pos_2', amount: 30000, note: 'تحويل بنكي', date: now.toISOString() },
  ];
}

function defaultVouchers() {
  const now = new Date();
  return [
    { id: 'v_1', username: 'GX-849201', password: '4821', profileName: 'فئة 100 ريال', price: 100, dataLimit: '350 MB', validity: '5d 05h', status: 'available', posName: 'بقالة النجم', updatedAt: now.toISOString() },
    { id: 'v_2', username: 'GX-731059', password: '9104', profileName: 'فئة 300 ريال', price: 300, dataLimit: '1 GB', validity: '10d 10h', status: 'sold', posName: 'بقالة النجم', updatedAt: now.toISOString() },
    { id: 'v_3', username: 'GX-512884', password: '3376', profileName: 'فئة 500 ريال', price: 500, dataLimit: '2 GB', validity: '20d 20h', status: 'used', posName: 'سوبرماركت الأمل', updatedAt: now.toISOString() },
    { id: 'v_4', username: 'GX-190442', password: '6620', profileName: 'فئة 100 ريال', price: 100, dataLimit: '350 MB', validity: 'منتهي', status: 'expired', posName: 'الشبكة الرئيسية', updatedAt: now.toISOString() },
  ];
}

export async function loadPosPoints() {
  const data = await getSecret(POS_KEY);
  if (Array.isArray(data) && data.length > 0) return data;
  const seed = defaultPosPoints();
  await setSecret(POS_KEY, seed);
  return seed;
}

export async function savePosPoints(points) {
  await setSecret(POS_KEY, points);
}

export async function loadTransactions() {
  const data = await getSecret(TX_KEY);
  if (Array.isArray(data) && data.length > 0) return data;
  const seed = defaultTransactions();
  await setSecret(TX_KEY, seed);
  return seed;
}

export async function saveTransactions(txs) {
  await setSecret(TX_KEY, txs);
}

export async function loadPayments() {
  const data = await getSecret(PAYMENTS_KEY);
  if (Array.isArray(data) && data.length > 0) return data;
  const seed = defaultPayments();
  await setSecret(PAYMENTS_KEY, seed);
  return seed;
}

export async function savePayments(payments) {
  await setSecret(PAYMENTS_KEY, payments);
}

export async function loadVouchers() {
  const data = await getSecret(VOUCHERS_KEY);
  if (Array.isArray(data) && data.length > 0) return data;
  const seed = defaultVouchers();
  await setSecret(VOUCHERS_KEY, seed);
  return seed;
}

export async function saveVouchers(vouchers) {
  await setSecret(VOUCHERS_KEY, vouchers);
}

/** حساب الملخص المالي والمخزوني الإجمالي لنقطة بيع */
export function getPosFinancials(point, payments) {
  let available = 0;
  let deliveredTotal = 0;
  let soldTotal = 0;
  let grossSoldValue = 0;
  let grossDeliveredValue = 0;

  (point.allocations || []).forEach((a) => {
    const tot = Number(a.total) || 0;
    const sld = Number(a.sold) || 0;
    const ret = Number(a.returned) || 0;
    const prc = Number(a.price) || 0;
    const av = Math.max(0, tot - sld - ret);
    available += av;
    deliveredTotal += tot;
    soldTotal += sld;
    grossSoldValue += sld * prc;
    grossDeliveredValue += Math.max(0, tot - ret) * prc;
  });

  const pct = Number(point.commissionPct ?? 5);
  const commissionOnSold = Math.round((grossSoldValue * pct) / 100);
  const netDue = Math.max(0, grossSoldValue - commissionOnSold);

  const paidAmount = (payments || [])
    .filter((p) => p.posId === point.id && p.paymentMethod !== 'credit')
    .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

  const remainingDebt = Math.max(0, netDue - paidAmount);
  const minAlert = Number(point.minStockAlert ?? 20);
  const isLowStock = available <= minAlert;

  return {
    available,
    deliveredTotal,
    soldTotal,
    grossSoldValue,
    grossDeliveredValue,
    pct,
    commissionOnSold,
    netDue,
    paidAmount,
    remainingDebt,
    minAlert,
    isLowStock,
  };
}

export function filterByPeriod(items, period, dateKey = 'date') {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let cutoff = 0;

  if (period === 'daily') {
    cutoff = startOfDay;
  } else if (period === 'weekly') {
    cutoff = startOfDay - 6 * 86400000;
  } else if (period === 'monthly') {
    cutoff = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  } else if (period === 'yearly') {
    cutoff = new Date(now.getFullYear(), 0, 1).getTime();
  } else {
    return items;
  }

  return items.filter((item) => {
    const t = new Date(item[dateKey] || 0).getTime();
    return t >= cutoff;
  });
}

const ASSIGNMENTS_KEY = 'pos_assignments_v1';

function defaultAssignments() {
  const now = new Date().toISOString();
  return [
    { id: 'asg_1', posId: 'pos_1', pointNumber: 'POS-101', pointName: 'بقالة النجم', profileName: 'فئة 100 ريال', qty: 200, serialStart: 1001, serialEnd: 1200, date: now },
    { id: 'asg_2', posId: 'pos_1', pointNumber: 'POS-101', pointName: 'بقالة النجم', profileName: 'فئة 300 ريال', qty: 100, serialStart: 1201, serialEnd: 1300, date: now },
    { id: 'asg_3', posId: 'pos_2', pointNumber: 'POS-102', pointName: 'سوبرماركت الأمل', profileName: 'فئة 500 ريال', qty: 150, serialStart: 1301, serialEnd: 1450, date: now },
  ];
}

export async function loadAssignments() {
  const data = await getSecret(ASSIGNMENTS_KEY);
  if (Array.isArray(data) && data.length > 0) return data;
  const seed = defaultAssignments();
  await setSecret(ASSIGNMENTS_KEY, seed);
  return seed;
}

export async function saveAssignments(list) {
  await setSecret(ASSIGNMENTS_KEY, list);
}

export function getNextSerialStart(assignments) {
  let maxEnd = 1000;
  (assignments || []).forEach((a) => {
    if (Number(a.serialEnd) > maxEnd) maxEnd = Number(a.serialEnd);
  });
  return maxEnd + 1;
}

export function findSerialOverlap(serialStart, serialEnd, assignments) {
  const s = Number(serialStart);
  const e = Number(serialEnd);
  if (!s || !e || e < s) return null;
  return (assignments || []).find((a) => s <= Number(a.serialEnd) && e >= Number(a.serialStart)) || null;
}

export function traceCardOwner(query, assignments, vouchers) {
  const q = String(query || '').trim();
  if (!q) return null;

  const numMatch = q.replace(/^#/, '');
  if (/^\d+$/.test(numMatch)) {
    const serial = Number(numMatch);
    const hit = (assignments || []).find((a) => serial >= Number(a.serialStart) && serial <= Number(a.serialEnd));
    if (hit) {
      return {
        matchedBy: 'serial',
        serial,
        pointName: hit.pointName,
        pointNumber: hit.pointNumber,
        profileName: hit.profileName,
        serialRange: `#${hit.serialStart} — #${hit.serialEnd}`,
        date: hit.date,
      };
    }
  }

  const lower = q.toLowerCase();
  const vHit = (vouchers || []).find((v) => String(v.username || '').toLowerCase() === lower);
  if (vHit) {
    return {
      matchedBy: 'code',
      code: vHit.username,
      pointName: vHit.posName || 'الشبكة الرئيسية',
      pointNumber: '—',
      profileName: vHit.profileName,
      serialRange: vHit.status || '—',
      date: vHit.updatedAt,
    };
  }

  const aCodeHit = (assignments || []).find((a) => Array.isArray(a.codes) && a.codes.some((c) => String(c).toLowerCase() === lower));
  if (aCodeHit) {
    return {
      matchedBy: 'code',
      code: q,
      pointName: aCodeHit.pointName,
      pointNumber: aCodeHit.pointNumber,
      profileName: aCodeHit.profileName,
      serialRange: `#${aCodeHit.serialStart} — #${aCodeHit.serialEnd}`,
      date: aCodeHit.date,
    };
  }

  return null;
}

export function generateBatchCode(prefix = 'BCH') {
  const d = new Date();
  const y = String(d.getFullYear()).slice(-2);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let rand = '';
  const buf = new Uint8Array(4);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < 4; i++) buf[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < 4; i++) rand += chars[buf[i] % chars.length];
  return `${prefix}-${y}${m}${day}-${rand}`;
}
