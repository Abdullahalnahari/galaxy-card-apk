import { getSecret, setSecret } from '../../core/storage.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

export function renderBackup() {
  return '<div class="grid grid-cols-1 md:grid-cols-2 gap-6 fade-in">' +
    '<div class="glass-card-strong rounded-2xl p-6 space-y-4">' +
      '<h3 class="font-bold text-lg flex items-center gap-2"><i data-lucide="database" class="w-5 h-5 text-blue-400"></i> إنشاء نسخة احتياطية</h3>' +
      '<p class="text-xs text-slate-400 leading-relaxed">سيتم تصدير جميع البيانات (الترخيص، الراوترات، الباقات، أرشيف الكروت) في ملف JSON واحد.</p>' +
      '<button id="btn-export-backup" class="w-full py-3 rounded-xl text-sm font-semibold gemini-btn mt-4">📥 تنزيل النسخة الاحتياطية</button>' +
    '</div>' +
    '<div class="glass-card-strong rounded-2xl p-6 space-y-4">' +
      '<h3 class="font-bold text-lg flex items-center gap-2"><i data-lucide="upload-cloud" class="w-5 h-5 text-emerald-400"></i> استعادة نسخة احتياطية</h3>' +
      '<p class="text-xs text-slate-400 leading-relaxed">اختر ملف النسخة الاحتياطية (json) لاستعادة بياناتك. سيتم استبدال البيانات الحالية.</p>' +
      '<input type="file" id="import-file" accept=".json" class="hidden" />' +
      '<button id="btn-import-backup" class="w-full py-3 rounded-xl text-sm font-semibold glass-input border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/15 mt-4">📤 رفع ملف الاستعادة</button>' +
    '</div>' +
  '</div>';
}

export function initBackup() {
  document.getElementById('btn-export-backup').addEventListener('click', async () => {
    const data = {
      license: await getSecret('license_record'),
      routers: await getSecret('saved_routers'),
      profiles: await getSecret('custom_profiles'),
      batches: await getSecret('saved_batches'),
      exportedAt: new Date().toISOString()
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'galaxy_backup_' + Date.now() + '.json';
    a.click();
    URL.revokeObjectURL(url);
    toastSuccess('تم تصدير البيانات');
  });

  document.getElementById('btn-import-backup').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });

  document.getElementById('import-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.license) await setSecret('license_record', data.license);
        if (data.routers) await setSecret('saved_routers', data.routers);
        if (data.profiles) await setSecret('custom_profiles', data.profiles);
        if (data.batches) await setSecret('saved_batches', data.batches);
        
        toastSuccess('تمت استعادة البيانات بنجاح! سيتم إعادة التشغيل.');
        setTimeout(() => location.reload(), 1500);
      } catch (err) {
        toastError('ملف غير صالح');
      }
    };
    reader.readAsText(file);
  });
}
