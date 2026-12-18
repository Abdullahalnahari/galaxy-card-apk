export function createProgressOverlay() {
  var el = document.createElement('div');
  el.id = 'progress-overlay';
  el.className = 'fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4';
  
  var h = '<div class="glass-card-strong rounded-3xl p-6 w-full max-w-md space-y-4">';
  h += '<div class="text-center">';
  h += '<div class="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 flex items-center justify-center text-3xl mb-3" id="po-icon-wrap"><span id="po-icon">⚙️</span></div>';
  h += '<h3 class="font-bold text-lg mb-1" id="po-title">جارٍ التوليد...</h3>';
  h += '<p class="text-xs text-slate-400" id="po-subtitle">الرجاء الانتظار</p>';
  h += '</div>';
  h += '<div class="w-full h-2.5 rounded-full overflow-hidden bg-white/10"><div id="po-bar" class="h-full rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-cyan-400 transition-all duration-200" style="width:0%"></div></div>';
  h += '<div class="flex justify-between text-xs text-slate-400"><span id="po-status">بدء العملية...</span><span id="po-percent" class="font-mono">0%</span></div>';
  h += '<div id="po-preview" class="rounded-xl p-2 bg-black/40 border border-white/10 min-h-[70px] flex items-center justify-center overflow-hidden"><span class="text-slate-500 text-xs">معاينة الكرت...</span></div>';
  h += '<div class="text-[10px] text-center text-slate-500" id="po-hint">لا تغلق الصفحة حتى تنتهي العملية</div>';
  h += '</div>';
  
  el.innerHTML = h;
  document.body.appendChild(el);

  var $ = function(sel) { return el.querySelector(sel); };

  return {
    update: function(percent, status, subtitle) {
      if (percent !== undefined) {
        $('#po-bar').style.width = Math.max(0, Math.min(100, Math.round(percent))) + '%';
        $('#po-percent').textContent = Math.round(percent) + '%';
      }
      if (status) $('#po-status').textContent = status;
      if (subtitle !== undefined) $('#po-subtitle').textContent = subtitle;
    },
    setTitle: function(t) { $('#po-title').textContent = t; },
    setIcon: function(icon) { $('#po-icon').textContent = icon; },
    setPreview: function(html) { $('#po-preview').innerHTML = html; },
    setHint: function(t) { $('#po-hint').textContent = t; },
    close: function() { if (el && el.parentNode) el.parentNode.removeChild(el); }
  };
}

export function sleep(ms) {
  return new Promise(function(r) { setTimeout(r, ms); });
}
