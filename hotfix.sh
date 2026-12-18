#!/bin/bash
echo "════════════════════════════════════════════════"
echo "   🛠️ إصلاح سريع: انهيار مصمم الكروت (Hotfix)"
echo "════════════════════════════════════════════════"

# 1. استبدال دالة renderA4Page لحماية الكود من الأصفار
sed -i 's/var perPage = design.cols \* design.rows;/var cols = Math.max(1, Number(design.cols) || 3); var rows = Math.max(1, Number(design.rows) || 17); var perPage = cols * rows;/g' src/features/designer/designer-tab.js
sed -i 's/repeat('"'"' + design.cols + '"'"',max-content)/repeat('"'"' + cols + '"'"',max-content)/g' src/features/designer/designer-tab.js
sed -i 's/grid-template-columns:repeat('"'"' + design.cols + '"'"',max-content)/grid-template-columns:repeat('"'"' + cols + '"'"',max-content)/g' src/features/designer/designer-tab.js

# 2. تحديث دالة رفع الصورة لضغطها تلقائياً (لأن الصور الكبيرة تسبب انهيار A4)
cat > /tmp/patch_designer.js << 'PATCH_END'
const fs = require('fs');
let content = fs.readFileSync('src/features/designer/designer-tab.js', 'utf8');

// استبدال حدث رفع الصورة بالكامل
const imageUploadRegex = /document\.getElementById\('d-img-input'\)\.addEventListener\('change', \(e\) => \{[\s\S]*?reader\.readAsDataURL\(file\);\s*\}\);/;

const newImageUpload = `document.getElementById('d-img-input').addEventListener('change', (e) => {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = (ev) => {
      var img = new Image();
      img.onload = function() {
        var canvas = document.createElement('canvas');
        var MAX_WIDTH = 500;
        var MAX_HEIGHT = 300;
        var width = img.width;
        var height = img.height;
        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }
        canvas.width = width;
        canvas.height = height;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        design.bgImage = canvas.toDataURL('image/jpeg', 0.7);
        updatePreview();
        toastSuccess('تم رفع الصورة كخلفية');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
});`;

content = content.replace(imageUploadRegex, newImageUpload);
fs.writeFileSync('src/features/designer/designer-tab.js', content);
PATCH_END

node /tmp/patch_designer.js

echo "🧹 تنظيف وتشغيل..."
rm -rf node_modules/.vite
npm run dev
