import { loadNetworkSettings } from '../../core/network-settings.js';
import { buildHotspotLoginHtml } from '../../core/hotspot-template.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

export function renderPortalTab() {
  const settings = loadNetworkSettings();
  const html = buildHotspotLoginHtml(settings);

  return `
    <div class="space-y-4 fade-in">
      <div class="glass-card rounded-2xl p-4 border border-cyan-500/20">
        <div class="flex items-center justify-between flex-wrap gap-2 mb-2">
          <div>
            <h3 class="font-bold text-sm text-white">📱 صفحة دخول الهوتسبوت (login.html)</h3>
            <p class="text-[11px] text-slate-400 mt-0.5">تُبنى تلقائياً من بياناتك في «ضبط الإعدادات» بدون أي ملفات خارجية.</p>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 text-[10px] font-bold">جاهزة للراوتر</span>
        </div>
        <div class="flex flex-wrap gap-2 mt-3">
          <button type="button" id="btn-portal-download" class="flex-1 min-w-[140px] py-2.5 px-4 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs font-bold hover:bg-emerald-500/30 transition">
            ⬇ تحميل ملف login.html
          </button>
          <button type="button" id="btn-portal-copy" class="flex-1 min-w-[120px] py-2.5 px-4 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 text-xs font-bold hover:bg-cyan-500/25 transition">
            📋 نسخ الكود
          </button>
        </div>
      </div>

      <div class="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-200 space-y-1">
        <div class="font-bold">🛡️ قبل رفع الصفحة الجديدة للراوتر:</div>
        <div>1. افتح Files في Winbox واسحب نسخة من مجلد <span class="font-mono">hotspot</span> إلى جهازك كاحتياط.</div>
        <div>2. ارفع ملف <span class="font-mono">login.html</span> الجديد داخل مجلد <span class="font-mono">hotspot/</span> فقط (لاسترجاع القديمة: أعد الملف المحفوظ).</div>
      </div>

      <div class="glass-card rounded-2xl p-3 border border-white/10">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs font-bold text-slate-300">معاينة مباشرة لصفحة الدخول</span>
          <span class="text-[10px] text-slate-500 font-mono" dir="ltr">login.html</span>
        </div>
        <div class="rounded-2xl overflow-hidden border border-white/10 bg-[#050a10]">
          <iframe id="portal-preview-frame" title="معاينة صفحة الدخول" class="w-full h-[540px] border-0"></iframe>
        </div>
      </div>

      <textarea id="portal-html-raw" class="hidden">${html.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</textarea>
    </div>
  `;
}

export function initPortalTab() {
  const settings = loadNetworkSettings();
  const html = buildHotspotLoginHtml(settings);
  const frame = document.getElementById('portal-preview-frame');
  if (frame) {
    frame.srcdoc = html;
  }

  document.getElementById('btn-portal-download')?.addEventListener('click', () => {
    try {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'login.html';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toastSuccess('تم تجهيز ملف login.html للتحميل');
    } catch (err) {
      toastError('تعذر تجهيز الملف: ' + (err.message || err));
    }
  });

  document.getElementById('btn-portal-copy')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(html);
      toastSuccess('تم نسخ كود login.html بنجاح');
    } catch {
      toastError('تعذر النسخ التلقائي');
    }
  });
}
