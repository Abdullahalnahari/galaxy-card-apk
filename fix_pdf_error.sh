#!/bin/bash
echo "🔧 إصلاح مشكلة التدرج اللوني في PDF..."

# 1. إصلاح التدرجات في designer-tab.js
node -e '
const fs = require("fs");
let f1 = "src/features/designer/designer-tab.js";
let c1 = fs.readFileSync(f1, "utf8");
c1 = c1.replace(/accent: '"'"'linear-gradient\([^)]+\)'"'"'/g, "accent: '"'"'#4285f4'"'"'");
fs.writeFileSync(f1, c1);

let f2 = "src/features/generator/generator-tab.js";
let c2 = fs.readFileSync(f2, "utf8");
c2 = c2.replace(/background:linear-gradient\(90deg,#4285f4,#9b72cb,#d96570\)/g, "background:#4285f4");
fs.writeFileSync(f2, c2);
console.log("✅ تم استبدال التدرجات بألوان صلبة");
'

# 2. حماية إضافية في pdf-builder.js
cat > src/features/generator/pdf-builder.js << 'PB_JS'
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

export async function pickSaveLocation(suggestedName) {
  if (!window.showSaveFilePicker) return null;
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

export async function generatePDFFromHTML(container, onPageProgress) {
  const pages = container.querySelectorAll('.a4-page');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pw = 210, ph = 297;

  for (let i = 0; i < pages.length; i++) {
    if (i > 0) pdf.addPage();
    if (onPageProgress) onPageProgress(i, pages.length);
    
    // استخراج الأبعاد بدقة وتثبيتها على البكسل لتفادي NaN
    const canvas = await html2canvas(pages[i], {
      scale: 2,
      width: 794, // 210mm at 96dpi
      height: 1123, // 297mm at 96dpi
      windowWidth: 794,
      windowHeight: 1123,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      allowTaint: true,
      onclone: function(clonedDoc) {
        // إزالة أي تأثيرات قد تسبب انهيار
        const cloned = clonedDoc.querySelectorAll('.a4-page');
        cloned.forEach(function(pg) { pg.style.boxShadow = 'none'; });
        
        // استبدال أي تدرج متبقٍ بلون صلب (شبكة أمان)
        const allEls = clonedDoc.querySelectorAll('*');
        allEls.forEach(function(el) {
          if (el.style && el.style.background && el.style.background.indexOf('gradient') !== -1) {
            el.style.background = '#4285f4';
            el.style.backgroundImage = 'none';
          }
        });
      }
    });
    
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, pw, ph);
  }
  return pdf;
}

export async function saveToHandle(pdf, fileHandle) {
  const writable = await fileHandle.createWritable();
  const blob = pdf.output('blob');
  await writable.write(blob);
  await writable.close();
}

export function downloadPDF(pdf, filename) {
  pdf.save(filename);
}
PB_JS

echo "🧹 تنظيف وتشغيل..."
find src -type f -name "*.js" -exec sed -i '/^PB_JS$/d; /^PDF_FIX_END$/d' {} \;
rm -rf node_modules/.vite
npm run dev
