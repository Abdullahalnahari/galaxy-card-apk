import state from '../../core/state.js';
import { getSecret, setSecret } from '../../core/storage.js';
import { toastSuccess, toastInfo } from '../../ui/toast.js';

export async function renderSaved() {
  const batches = (await getSecret('saved_batches')) || [];
  
  let h = '<div class="glass-card rounded-2xl p-5 space-y-4 fade-in">' +
    '<div class="flex items-center justify-between mb-4 border-b border-white/10 pb-4">' +
      '<h3 class="font-bold text-base flex items-center gap-2">🗄️ الأرشيف المحفوظ</h3>' +
      '<span class="text-xs text-slate-400">إجمالي الدفعات: ' + batches.length + '</span>' +
    '</div>';

  if (batches.length === 0) {
    h += '<div class="text-center py-10 opacity-60"><p>لا توجد دفعات محفوظة حتى الآن.</p><p class="text-xs mt-2">اذهب إلى "توليد الكروت" وقم بتوليد دفعة جديدة.</p></div>';
  } else {
    h += '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">';
    for (let i = 0; i < batches.length; i++) {
      let b = batches[i];
      let dateStr = new Date(b.date).toLocaleString('ar-EG');
      
      h += '<div class="p-4 rounded-xl glass-input space-y-3 relative group border border-white/5 hover:border-blue-400/30 transition">';
      h += '<div class="flex justify-between items-start"><div>';
      h += '<div class="font-bold text-sm text-cyan-300">' + b.profileName + '</div>';
      h += '<div class="text-[10px] text-slate-400 mt-1">' + dateStr + '</div>';
      h += '</div><span class="px-2 py-0.5 rounded bg-blue-500/20 text-[10px]">' + b.cards.length + ' كرت</span></div>';
      
      h += '<div class="flex gap-2 mt-2">';
      h += '<button onclick="window.loadBatchToDesigner(\'' + b.id + '\')" class="flex-1 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs hover:bg-emerald-500/30">تصميم</button>';
      h += '<button onclick="window.deleteBatch(\'' + b.id + '\')" class="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-xs hover:bg-rose-500/30">حذف</button>';
      h += '</div></div>';
    }
    h += '</div>';
  }
  h += '</div>';
  return h;
}

export function initSaved() {
  window.loadBatchToDesigner = async (id) => {
    const batches = (await getSecret('saved_batches')) || [];
    const batch = batches.find(b => b.id === id);
    if (batch) {
      state.set('activeBatch', { cards: batch.cards, profile: { name: batch.profileName, system: batch.system } });
      toastSuccess('تم تحميل الدفعة للتصميم');
      // الانتقال لتبويب المصمم
      document.querySelector('.nav-item[data-tab="designer"]').click();
    }
  };

  window.deleteBatch = async (id) => {
    if (!confirm('هل أنت متأكد من حذف هذه الدفعة؟')) return;
    let batches = (await getSecret('saved_batches')) || [];
    batches = batches.filter(b => b.id !== id);
    await setSecret('saved_batches', batches);
    toastInfo('تم حذف الدفعة');
    // إعادة رسم التبويب
    document.getElementById('tab-container').innerHTML = await renderSaved();
    initSaved();
  };
}
