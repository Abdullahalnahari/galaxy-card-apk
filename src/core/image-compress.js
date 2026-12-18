import { pxToMm } from './design-store.js';

/**
 * ضغط صورة الخلفية ديناميكياً حسب مقاس الكرت الفعلي دون قصّ حواف التصميم.
 * يحافظ على كامل الصورة (Full Frame) لتتناسب مع أي تعديل في أبعاد الكرت.
 */
export function compressBgImageForCard(imageSrc, design, opts = {}) {
  const dpi = opts.dpi || 220;
  const maxKB = opts.maxKB || 55;
  const cardWMm = Number(design?.cardWidthMm) || pxToMm(design?.width || 253);
  const cardHMm = Number(design?.cardHeightMm) || pxToMm(design?.height || 59);

  const rawW = Math.round((cardWMm / 25.4) * dpi);
  const rawH = Math.round((cardHMm / 25.4) * dpi);
  const targetW = Math.max(240, Math.min(1200, rawW));
  const targetH = Math.max(90, Math.min(900, rawH));

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const fitMode = design?.bgFitMode || 'fill';
        if (fitMode === 'cover') {
          const srcRatio = img.width / img.height;
          const dstRatio = targetW / targetH;
          let sx = 0, sy = 0, sw = img.width, sh = img.height;
          if (srcRatio > dstRatio) {
            sw = img.height * dstRatio;
            sx = (img.width - sw) / 2;
          } else {
            sh = img.width / dstRatio;
            sy = (img.height - sh) / 2;
          }
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        } else {
          // fill / contain: رسم كامل الصورة بدون قص أي جزء من الإطار
          ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, targetW, targetH);
        }

        const qualities = [0.85, 0.75, 0.65, 0.55];
        let dataUrl = '';
        let sizeKB = 0;
        for (let i = 0; i < qualities.length; i++) {
          dataUrl = canvas.toDataURL('image/jpeg', qualities[i]);
          sizeKB = Math.round((dataUrl.length * 3) / 4 / 1024);
          if (sizeKB <= maxKB) break;
        }

        resolve({
          dataUrl,
          width: targetW,
          height: targetH,
          sizeKB,
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('تعذر تحميل الصورة للضغط'));
    img.src = imageSrc;
  });
}
