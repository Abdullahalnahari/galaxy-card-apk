import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import QRCode from 'qrcode';
import { computeA4Layout, buildHotspotLoginUrl } from '../../core/design-store.js';

export async function pickSaveLocation(suggestedName) {
  const cap = globalThis.window?.Capacitor;
  const isNative = cap && (typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : cap.platform === 'android');
  const plugin = isNative ? cap.Plugins?.MikroTik : null;

  if (plugin && typeof plugin.pickPdfLocation === 'function') {
    try {
      const res = await plugin.pickPdfLocation({ filename: suggestedName });
      if (res && res.cancelled) return 'cancelled';
      if (res && res.uri) {
        return { kind: 'android-uri', uri: res.uri, name: res.name || suggestedName };
      }
      return null;
    } catch (err) {
      console.error('[NativePicker]', err);
      return null;
    }
  }

  if (!window.showSaveFilePicker || isNative) return null;
  try {
    return await window.showSaveFilePicker({
      suggestedName: suggestedName,
      types: [{ description: 'PDF Document', accept: { 'application/pdf': ['.pdf'] } }]
    });
  } catch (err) {
    if (err.name === 'AbortError') return 'cancelled';
    console.error('[Picker]', err);
    return null;
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * يرسم قالب الكرت الثابت (الخلفية + النصوص العربية الثابتة + إطار الخدش) مرة واحدة فقط
 * على Canvas بدقة الطباعة، ليُعاد استخدامه كـ XObject واحد داخل ملف PDF.
 */
async function renderCardTemplateDataUrl(profile, design, layout) {
  const dpi = 220;
  const pxPerMm = dpi / 25.4;
  const cw = Math.max(180, Math.round(layout.cardWMm * pxPerMm));
  const ch = Math.max(60, Math.round(layout.cardHMm * pxPerMm));
  const scale = cw / Math.max(1, design.width || layout.widthPx || 253);

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');

  const br = (design.borderRadius || 0) * scale;
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, cw, ch, br);
  ctx.clip();

  // خلفية لونية
  ctx.fillStyle = design.bgColor || '#0f172a';
  ctx.fillRect(0, 0, cw, ch);

  // صورة الخلفية (كاملة بدون قص في الوضع الافتراضي fill)
  if (design.bgImage) {
    try {
      const bg = await loadImage(design.bgImage);
      const fitMode = design.bgFitMode || 'fill';
      if (fitMode === 'cover') {
        const srcRatio = bg.width / bg.height;
        const dstRatio = cw / ch;
        let sx = 0, sy = 0, sw = bg.width, sh = bg.height;
        if (srcRatio > dstRatio) {
          sw = bg.height * dstRatio;
          sx = (bg.width - sw) / 2;
        } else {
          sh = bg.width / dstRatio;
          sy = (bg.height - sh) / 2;
        }
        ctx.drawImage(bg, sx, sy, sw, sh, 0, 0, cw, ch);
      } else if (fitMode === 'contain') {
        const scaleFit = Math.min(cw / bg.width, ch / bg.height);
        const dw = bg.width * scaleFit;
        const dh = bg.height * scaleFit;
        ctx.drawImage(bg, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
      } else {
        ctx.drawImage(bg, 0, 0, bg.width, bg.height, 0, 0, cw, ch);
      }
    } catch (err) {
      console.warn('[PDF] تعذر تحميل صورة الخلفية:', err);
    }
  }

  const pad = (design.padding || 4) * scale;
  const fs = (design.fontSize || 9) * scale;

  if (!design.bgOnly) {
    // شريط علوي (يُخفى عند وجود صورة خلفية حتى لا يغطيها)
    if (!design.bgImage) {
      ctx.fillStyle = '#4285f4';
      ctx.fillRect(0, 0, cw, Math.max(2, 3 * scale));
    }

    ctx.fillStyle = design.fontColor || '#ffffff';
    ctx.textBaseline = 'top';

    // اسم الشبكة
    if (design.showNet && design.netName) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.font = `${Math.max(8, fs - 2 * scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(String(design.netName), cw - pad, pad + 2 * scale, cw * 0.65);
      ctx.restore();
    }

    // اسم الباقة
    if (design.showProfile && profile?.name) {
      ctx.font = `bold ${Math.max(9, fs)}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(String(profile.name), cw - pad, pad + fs + 2 * scale, cw - pad * 2);
    }

    // السعر والتذييل في الأسفل
    ctx.textBaseline = 'bottom';
    if (design.showPrice && profile?.price) {
      ctx.fillStyle = '#22d3ee';
      ctx.font = `bold ${Math.max(8, fs - 1.5 * scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(`${profile.price} ريال`, cw - pad, ch - pad);
    }
    if (design.showFooter && design.loginUrl) {
      ctx.fillStyle = design.fontColor || '#ffffff';
      ctx.globalAlpha = 0.85;
      ctx.font = `${Math.max(7, fs - 2.5 * scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(String(design.loginUrl), pad, ch - pad);
      ctx.globalAlpha = 1;
    }
  }

  // منطقة الخدش
  const sw = cw * ((design.scratchW || 58) / 100);
  const sh = ch * ((design.scratchH || 42) / 100);
  const sx = cw * ((design.scratchX || 50) / 100) - sw / 2;
  const sy = ch * ((design.scratchY || 58) / 100) - sh / 2;

  ctx.fillStyle = design.scratchBgMode === 'custom'
    ? (design.scratchBgColor || '#0f172a')
    : (design.scratchBgMode === 'white'
      ? '#ffffff'
      : (design.scratchBgMode === 'silver' ? '#c0c0c0' : 'rgba(0,0,0,0.38)'));
  const sbr = (design.scratchRadius ?? 6) * scale;
  drawRoundedRectPath(ctx, sx, sy, sw, sh, sbr);
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
  ctx.lineWidth = Math.max(1, scale);
  ctx.setLineDash([3 * scale, 2 * scale]);
  drawRoundedRectPath(ctx, sx, sy, sw, sh, sbr);
  ctx.stroke();
  ctx.restore();

  if (design.scratchCover) {
    ctx.fillStyle = '#888888';
    ctx.font = `bold ${Math.max(8, (design.scratchFontSize || 10) * scale * 0.75)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦ SCRATCH ✦', sx + sw / 2, sy + sh / 2);
  }

  ctx.restore();

  // حدود الكرت
  const bw = (design.borderWidth || 0) * scale;
  if (bw > 0) {
    ctx.strokeStyle = design.borderColor || '#60a5fa';
    ctx.lineWidth = bw;
    drawRoundedRectPath(ctx, bw / 2, bw / 2, cw - bw, ch - bw, br);
    ctx.stroke();
  }

  return canvas.toDataURL('image/jpeg', 0.86);
}

/**
 * بناء PDF فائق السرعة لـ 5,000 - 25,000+ كرت عبر jsPDF Vector + Cached Template
 */

function renderHeaderStripDataUrl(meta) {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, canvas.height - 2);
  ctx.lineTo(canvas.width, canvas.height - 2);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  const posText = meta.posLabel ? ('نقطة البيع: ' + meta.posLabel) : 'الشبكة الرئيسية';
  const batchText = meta.batchName ? ('الدفعة: ' + meta.batchName) : '';
  const profText = meta.profileName ? ('الباقة: ' + meta.profileName) : '';
  const dateText = 'التاريخ: ' + (meta.dateStr || new Date().toLocaleDateString('ar-EG'));

  ctx.textAlign = 'right';
  const rightParts = [posText, profText, batchText].filter(Boolean).join('   |   ');
  ctx.fillText(rightParts, canvas.width - 18, 28, canvas.width - 360);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(dateText, 18, 28);

  return canvas.toDataURL('image/jpeg', 0.88);
}

function renderPageNumberDataUrl(pageNum, totalPages) {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 36;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`صفحة ${pageNum} من ${totalPages}`, canvas.width / 2, canvas.height / 2);
  return canvas.toDataURL('image/jpeg', 0.85);
}


function drawVectorQr(pdf, url, qx, qy, sizeMm) {
  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const pad = Math.min(0.6, sizeMm * 0.06);
  const inner = sizeMm - pad * 2;
  const cell = inner / count;

  pdf.setFillColor(255, 255, 255);
  pdf.rect(qx, qy, sizeMm, sizeMm, 'F');
  pdf.setFillColor(0, 0, 0);

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.modules.get(r, c)) {
        pdf.rect(qx + pad + c * cell, qy + pad + r * cell, cell + 0.02, cell + 0.02, 'F');
      }
    }
  }
}

export async function generateFastPDF(cards, profile, design, onPageProgress, printMeta = {}) {
  if (!cards || cards.length === 0) throw new Error('لا توجد كروت للطباعة');

  const showHeader = printMeta?.showHeader !== false;
  const headerH = showHeader ? 7.5 : 0;
  const footerH = showHeader ? 5.5 : 0;
  const baseLayout = computeA4Layout(design);
  const usableHAfterHeader = baseLayout.usableH - headerH - footerH;
  const adjustedCardHMm = design.fitPage !== false
    ? Number(((usableHAfterHeader - (baseLayout.rows - 1) * baseLayout.gapMm) / baseLayout.rows).toFixed(2))
    : baseLayout.cardHMm;
  const layout = { ...baseLayout, cardHMm: Math.max(8, adjustedCardHMm) };
  const { cols, rows, perPage, pagePaddingMm, gapMm, cardWMm, cardHMm } = layout;
  const totalPages = Math.ceil(cards.length / perPage) || 1;

  const tplDataUrl = await renderCardTemplateDataUrl(profile, design, layout);
  const headerDataUrl = showHeader
    ? renderHeaderStripDataUrl({
        posLabel: printMeta.posLabel || '',
        batchName: printMeta.batchName || '',
        profileName: profile?.name || '',
        dateStr: printMeta.dateStr || new Date().toLocaleDateString('ar-EG'),
      })
    : null;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const scratchColor = design.scratchTextColor || '#22d3ee';
  const fontColor = design.fontColor || '#ffffff';
  const showPass = Boolean(design.scratchShowPass && design.showPass);
  const showUser = design.scratchShowUser !== false;
  const showSerial = Boolean(!design.bgOnly && design.showSerial);
  const serialStart = Number(design.serialStart) || 1;

  // تحويل حجم الخط من px إلى pt تقريباً مع التناسب لمقاس الكرت الفعلي
  const mmToPt = 2.83465;
  const scaleFactor = cardWMm / Math.max(20, (design.width || layout.widthPx || 253) * 0.264583);
  const userFontPt = Math.max(5.5, Math.min(18, (design.scratchFontSize || 10) * 0.75 * scaleFactor));
  const passFontPt = Math.max(4.5, userFontPt - 1.5);
  const serialFontPt = Math.max(4.5, ((design.fontSize || 9) - 2) * 0.72 * scaleFactor);

  const sxRatio = (design.scratchX || 50) / 100;
  const syRatio = (design.scratchY || 58) / 100;

  for (let p = 0; p < totalPages; p++) {
    if (p > 0) pdf.addPage();
    if (onPageProgress) onPageProgress(p, totalPages);
    if (showHeader && headerDataUrl) {
      pdf.addImage(headerDataUrl, 'JPEG', pagePaddingMm, 1.5, 210 - pagePaddingMm * 2, 6, 'a4-hdr');
      const pgImg = renderPageNumberDataUrl(p + 1, totalPages);
      pdf.addImage(pgImg, 'JPEG', 80, 297 - 5, 50, 4);
    }

    const start = p * perPage;
    const end = Math.min(start + perPage, cards.length);

    for (let i = start; i < end; i++) {
      const slot = i - start;
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const x = pagePaddingMm + col * (cardWMm + gapMm);
      const y = pagePaddingMm + headerH + row * (cardHMm + gapMm);

      // إعادة استخدام نفس الصورة المرجعية داخل الـ PDF
      pdf.addImage(tplDataUrl, 'JPEG', x, y, cardWMm, cardHMm, 'card-tpl');

      const card = cards[i];

      // QR Code للدخول السريع
      if (design.showQr) {
        const qrSizeMm = Math.max(5, Math.min(cardHMm * 0.92, (design.qrSize || 38) * 0.264583 * scaleFactor));
        const qx = Math.max(x + 0.5, Math.min(x + cardWMm - qrSizeMm - 0.5, x + cardWMm * ((design.qrX ?? 14) / 100) - qrSizeMm / 2));
        const qy = Math.max(y + 0.5, Math.min(y + cardHMm - qrSizeMm - 0.5, y + cardHMm * ((design.qrY ?? 50) / 100) - qrSizeMm / 2));
        drawVectorQr(pdf, buildHotspotLoginUrl(design, card), qx, qy, qrSizeMm);
      }

      // رقم التسلسل
      if (showSerial) {
        pdf.setFont('courier', 'normal');
        pdf.setFontSize(serialFontPt);
        pdf.setTextColor(fontColor);
        pdf.text('#' + (serialStart + i), x + 1.5, y + 2.8, { baseline: 'top' });
      }

      // بيانات الكود داخل مربع الخدش
      if (!design.scratchCover) {
        const cx = x + cardWMm * sxRatio;
        const cy = y + cardHMm * syRatio;
        const hasPassLine = showPass && card.password;

        pdf.setFont('courier', 'bold');
        pdf.setTextColor(scratchColor);

        if (showUser && hasPassLine) {
          pdf.setFontSize(userFontPt);
          pdf.text(String(card.username), cx, cy - (passFontPt / mmToPt) * 0.55, { align: 'center', baseline: 'middle' });
          pdf.setFont('courier', 'normal');
          pdf.setFontSize(passFontPt);
          pdf.text('P: ' + String(card.password), cx, cy + (userFontPt / mmToPt) * 0.65, { align: 'center', baseline: 'middle' });
        } else if (showUser) {
          pdf.setFontSize(userFontPt);
          pdf.text(String(card.username), cx, cy, { align: 'center', baseline: 'middle' });
        } else if (hasPassLine) {
          pdf.setFontSize(passFontPt);
          pdf.text('P: ' + String(card.password), cx, cy, { align: 'center', baseline: 'middle' });
        }
      }
    }

    // إتاحة فرصة للواجهة للتحديث ومنع التجميد
    if (p % 5 === 4 && p + 1 < totalPages) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  return pdf;
}

export async function generatePDFFromHTML(container, onPageProgress) {
  const prevStyle = container.getAttribute('style') || '';
  container.style.setProperty('display', 'block', 'important');
  container.style.setProperty('visibility', 'visible', 'important');
  container.style.setProperty('opacity', '1', 'important');
  container.style.setProperty('position', 'absolute', 'important');
  container.style.setProperty('left', '-99999px', 'important');
  container.style.setProperty('top', '0', 'important');
  container.style.setProperty('width', '210mm', 'important');
  container.style.setProperty('background', '#ffffff', 'important');
  container.style.setProperty('z-index', '-1', 'important');

  await new Promise(r => setTimeout(r, 200));

  const pages = container.querySelectorAll('.a4-page');
  if (pages.length === 0) {
    container.setAttribute('style', prevStyle);
    throw new Error('لا توجد صفحات للطباعة');
  }

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pw = 210, ph = 297;

  for (let i = 0; i < pages.length; i++) {
    if (i > 0) pdf.addPage();
    if (onPageProgress) onPageProgress(i, pages.length);

    const canvas = await html2canvas(pages[i], {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      allowTaint: true,
      scrollX: 0,
      scrollY: 0,
      onclone: function(clonedDoc) {
        var clonedContainer = clonedDoc.getElementById('print-container');
        if (clonedContainer) {
          clonedContainer.style.cssText = 'display:block!important;position:static!important;left:0!important;top:0!important;width:210mm!important;background:#ffffff!important;';
        }
        var clonedPages = clonedDoc.querySelectorAll('.a4-page');
        clonedPages.forEach(function(pg) {
          pg.style.boxShadow = 'none';
          pg.style.transform = 'none';
          pg.style.margin = '0';
        });
      }
    });

    if (canvas.width === 0 || canvas.height === 0) {
      console.warn('[PDF] Empty canvas on page ' + (i + 1));
      continue;
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, pw, ph);
  }

  container.setAttribute('style', prevStyle);
  return pdf;
}

export async function saveToHandle(pdf, fileHandle) {
  if (fileHandle && fileHandle.kind === 'android-uri') {
    const plugin = globalThis.window?.Capacitor?.Plugins?.MikroTik;
    if (!plugin || typeof plugin.savePdf !== 'function') {
      throw new Error('ميزة حفظ الملف على الهاتف غير متاحة');
    }
    const dataUri = pdf.output('datauristring');
    return await plugin.savePdf({ filename: fileHandle.name || 'galaxy-cards.pdf', uri: fileHandle.uri, base64: dataUri });
  }
  const writable = await fileHandle.createWritable();
  const blob = pdf.output('blob');
  await writable.write(blob);
  await writable.close();
}

export async function downloadPDF(pdf, filename) {
  const cap = globalThis.window?.Capacitor;
  const isNative = cap && (typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : cap.platform === 'android');
  const plugin = isNative ? cap.Plugins?.MikroTik : null;
  if (plugin && typeof plugin.savePdf === 'function') {
    const dataUri = pdf.output('datauristring');
    const res = await plugin.savePdf({ filename, base64: dataUri });
    return res;
  }
  pdf.save(filename);
  return { ok: true, path: filename };
}
