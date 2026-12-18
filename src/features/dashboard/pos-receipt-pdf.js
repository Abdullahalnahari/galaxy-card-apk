import { jsPDF } from 'jspdf';

const METHOD_LABELS = {
  cash: 'نقداً (Cash)',
  wallet: 'محفظة إلكترونية (Wallet)',
  credit: 'آجل (على الحساب)',
};

function drawRow(ctx, label, value, y, opts = {}) {
  const xRight = 1140;
  const xLeft = 100;
  ctx.fillStyle = opts.bg || '#f8fafc';
  ctx.fillRect(xLeft, y - 34, xRight - xLeft, 50);

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(xLeft, y - 34, xRight - xLeft, 50);

  ctx.textBaseline = 'middle';
  ctx.font = opts.bold ? 'bold 24px system-ui, sans-serif' : '22px system-ui, sans-serif';

  ctx.fillStyle = opts.labelColor || '#334155';
  ctx.textAlign = 'right';
  ctx.fillText(String(label), xRight - 20, y - 9);

  ctx.fillStyle = opts.valueColor || '#0f172a';
  ctx.textAlign = 'left';
  ctx.fillText(String(value), xLeft + 20, y - 9);
}

/**
 * توليد سند تسليم / تحصيل / كشف حساب PDF لنقطة بيع (يدعم العربية بالكامل)
 */
export function generatePosReceiptPDF(opts) {
  const {
    type = 'delivery', // 'delivery' | 'payment' | 'statement'
    point,
    receiptNo = 'REC-' + Date.now().toString().slice(-6),
    date = new Date().toISOString(),
    profileName = '',
    qty = 0,
    unitPrice = 0,
    grossAmount = 0,
    commissionPct = 5,
    commissionAmount = 0,
    netAmount = 0,
    paidNow = 0,
    totalPaid = 0,
    remainingBalance = 0,
    availableCards = 0,
    serialRange = '',
    batchCode = '',
    paymentMethod = 'cash',
    note = '',
  } = opts;

  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d');

  // خلفية بيضاء
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // رأس السند
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(60, 60, 1120, 190);

  const title =
    type === 'delivery'
      ? 'سند تسليم دفعة كروت — نقطة بيع'
      : type === 'payment'
        ? 'سند قبض / تحصيل مالي — نقطة بيع'
        : 'كشف حساب تفصيلي — نقطة بيع';

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('Galaxy Card System', 1140, 88);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(title, 1140, 146);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('رقم السند: ' + receiptNo, 100, 100);
  if (batchCode) ctx.fillText('كود الدفعة: ' + batchCode, 100, 184);
  ctx.fillText('التاريخ: ' + new Date(date).toLocaleString('ar-EG'), 100, 142);

  // بيانات نقطة البيع
  let y = 310;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('بيانات نقطة البيع والموزع', 1140, y - 48);

  drawRow(ctx, 'اسم النقطة', point.pointName || '—', y, { bold: true }); y += 54;
  drawRow(ctx, 'رقم النقطة', point.pointNumber || '—', y); y += 54;
  drawRow(ctx, 'اسم صاحب النقطة', point.ownerName || '—', y); y += 54;
  drawRow(ctx, 'رقم الهاتف', point.phone || '—', y); y += 54;
  drawRow(ctx, 'نسبة العمولة المتفق عليها', commissionPct + '%', y, { valueColor: '#7c3aed', bold: true }); y += 84;

  // التفاصيل المالية والكمية
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('التفاصيل المالية والكميات', 1140, y - 48);
  if (batchCode) { drawRow(ctx, 'كود الدفعة', batchCode, y, { bold: true, valueColor: '#0284c7' }); y += 54; }
  drawRow(ctx, 'طريقة الدفع / التحصيل', METHOD_LABELS[paymentMethod] || paymentMethod, y, { bold: true, valueColor: paymentMethod === 'credit' ? '#d97706' : '#059669' }); y += 54;

  if (type === 'delivery') {
    drawRow(ctx, 'نوع الكرت (الفئة)', profileName, y, { bold: true }); y += 54;
    drawRow(ctx, 'عدد الكروت المُسلّمة', qty.toLocaleString() + ' كرت', y, { bold: true }); y += 54;
    if (serialRange) { drawRow(ctx, 'نطاق الأرقام التسلسلية', serialRange, y, { bold: true, valueColor: '#0284c7' }); y += 54; }
    drawRow(ctx, 'سعر الكرت الواحد', unitPrice.toLocaleString() + ' ريال', y); y += 54;
    drawRow(ctx, 'إجمالي قيمة الدفعة', grossAmount.toLocaleString() + ' ريال', y, { bold: true }); y += 54;
    drawRow(ctx, 'قيمة العمولة (' + commissionPct + '%)', commissionAmount.toLocaleString() + ' ريال', y, { valueColor: '#7c3aed' }); y += 54;
    drawRow(ctx, 'صافي المستحق من هذه الدفعة', netAmount.toLocaleString() + ' ريال', y, { bold: true, valueColor: '#0284c7' }); y += 54;
    drawRow(ctx, 'المدفوع عند التسليم', paidNow.toLocaleString() + ' ريال', y, { valueColor: '#059669', bold: true }); y += 54;
  } else if (type === 'payment') {
    drawRow(ctx, 'المبلغ المستلم في هذا السند', paidNow.toLocaleString() + ' ريال', y, { bold: true, valueColor: '#059669', bg: '#ecfdf5' }); y += 54;
    drawRow(ctx, 'إجمالي المبيعات المستحقة', netAmount.toLocaleString() + ' ريال', y); y += 54;
    drawRow(ctx, 'إجمالي المدفوع حتى الآن', totalPaid.toLocaleString() + ' ريال', y, { valueColor: '#059669' }); y += 54;
  } else {
    drawRow(ctx, 'إجمالي قيمة المبيعات', grossAmount.toLocaleString() + ' ريال', y); y += 54;
    drawRow(ctx, 'إجمالي العمولة (' + commissionPct + '%)', commissionAmount.toLocaleString() + ' ريال', y, { valueColor: '#7c3aed' }); y += 54;
    drawRow(ctx, 'صافي المستحق على النقطة', netAmount.toLocaleString() + ' ريال', y, { bold: true, valueColor: '#0284c7' }); y += 54;
    drawRow(ctx, 'إجمالي المبالغ المدفوعة', totalPaid.toLocaleString() + ' ريال', y, { bold: true, valueColor: '#059669' }); y += 54;
  }

  drawRow(ctx, 'الرصيد المتاح لدى النقطة حالياً', availableCards.toLocaleString() + ' كرت', y); y += 54;
  drawRow(ctx, 'المتبقي الآجل على النقطة', remainingBalance.toLocaleString() + ' ريال', y, {
    bold: true,
    bg: remainingBalance > 0 ? '#fffbeb' : '#ecfdf5',
    valueColor: remainingBalance > 0 ? '#d97706' : '#059669',
  });
  y += 64;

  if (note) {
    drawRow(ctx, 'ملاحظات', note, y);
    y += 64;
  }

  // التواقيع
  const sigY = 1480;
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, sigY);
  ctx.lineTo(480, sigY);
  ctx.moveTo(760, sigY);
  ctx.lineTo(1100, sigY);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('توقيع صاحب النقطة / المستلم', 310, sigY + 35);
  ctx.fillText('توقيع إدارة الشبكة', 930, sigY + 35);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('تم إصدار هذا السند آلياً عبر نظام Galaxy Card', 620, 1660);

  const imgData = canvas.toDataURL('image/jpeg', 0.9);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
  const safeNum = String(point.pointNumber || 'pos').replace(/[^a-zA-Z0-9_-]/g, '');
  pdf.save(`receipt-${safeNum}-${receiptNo}.pdf`);
}
