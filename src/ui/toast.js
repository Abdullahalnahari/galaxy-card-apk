/**
 * نظام إشعارات Toast — لا يعتمد على مكتبات خارجية
 * @module ui/toast
 */

const ICONS = {
  success: 'M20 6 9 17l-5-5',
  error:   'M18 6 6 18M6 6l12 12',
  warning: 'M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
  info:    'M12 16v-4M12 8h.01M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z',
};

const STYLES = {
  success: { bg: 'rgba(16,185,129,0.15)', border: 'rgba(16,185,129,0.35)', color: '#34d399' },
  error:   { bg: 'rgba(244,63,94,0.15)',  border: 'rgba(244,63,94,0.35)',  color: '#fb7185' },
  warning: { bg: 'rgba(245,158,11,0.15)', border: 'rgba(245,158,11,0.35)', color: '#fbbf24' },
  info:    { bg: 'rgba(59,130,246,0.15)', border: 'rgba(59,130,246,0.35)', color: '#60a5fa' },
};

let container = null;

function ensureContainer() {
  if (!container) {
    container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className =
        'fixed top-4 left-4 z-[999] flex flex-col gap-2 max-w-sm w-full pointer-events-none';
      document.body.appendChild(container);
    }
  }
  return container;
}

/**
 * @param {string} message
 * @param {'success'|'error'|'warning'|'info'} [type='info']
 * @param {number} [duration=3500]
 */
export function toast(message, type = 'info', duration = 3500) {
  const root = ensureContainer();
  const style = STYLES[type] || STYLES.info;
  const path = ICONS[type] || ICONS.info;

  const el = document.createElement('div');
  el.className = 'pointer-events-auto rounded-xl px-4 py-3 text-sm flex items-start gap-2.5 shadow-lg';
  el.style.background = style.bg;
  el.style.border = `1px solid ${style.border}`;
  el.style.color = style.color;
  el.style.backdropFilter = 'blur(14px)';
  el.style.transform = 'translateX(-120%)';
  el.style.transition = 'transform 0.28s cubic-bezier(0.4,0,0.2,1), opacity 0.28s';

  el.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" stroke-linejoin="round"
         style="width:18px;height:18px;flex-shrink:0;margin-top:1px">
      <path d="${path}"></path>
    </svg>
    <span style="flex:1;line-height:1.5">${escapeHtml(message)}</span>
    <button type="button" aria-label="إغلاق"
            style="opacity:0.6;background:none;border:none;color:inherit;cursor:pointer;font-size:16px;line-height:1">
      ×
    </button>
  `;

  el.querySelector('button').addEventListener('click', () => dismiss());
  root.appendChild(el);

  requestAnimationFrame(() => {
    el.style.transform = 'translateX(0)';
  });

  let timer = duration > 0 ? setTimeout(dismiss, duration) : null;

  function dismiss() {
    if (timer) clearTimeout(timer);
    el.style.transform = 'translateX(-120%)';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }

  return dismiss;
}

/** منع XSS */
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const toastSuccess = (m, d) => toast(m, 'success', d);
export const toastError   = (m, d) => toast(m, 'error',   d);
export const toastWarning = (m, d) => toast(m, 'warning', d);
export const toastInfo    = (m, d) => toast(m, 'info',    d);
