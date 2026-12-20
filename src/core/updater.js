export const APP_VERSION = '3.3.0';
export const UPDATE_MANIFEST_URL = 'https://gist.githubusercontent.com/Abdullahalnahari/8da9f1527d5f343419e1d5dbfff3a4c7/raw/version.json';

function compareVersions(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map(Number);
  const pb = String(b).replace(/^v/i, '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export async function checkForUpdates({ silent = false } = {}) {
  try {
    const res = await fetch(`${UPDATE_MANIFEST_URL}?t=${Date.now()}`, {
      cache: 'no-store'
    });
    if (!res.ok) throw new Error('تعذر الاتصال بخادم التحديثات');

    const data = await res.json();
    const remoteVersion = data.version || '0.0.0';

    if (compareVersions(remoteVersion, APP_VERSION) > 0) {
      showUpdateDialog(data);
      return { updateAvailable: true, data };
    }

    if (!silent) {
      alert(`أنت تستخدم أحدث إصدار (${APP_VERSION}).`);
    }
    return { updateAvailable: false, data };
  } catch (err) {
    if (!silent) {
      alert('تعذر التحقق من التحديثات حالياً. تأكد من الاتصال بالإنترنت.');
    }
    return { updateAvailable: false, error: err.message };
  }
}

function showUpdateDialog(info) {
  const existing = document.getElementById('gs-update-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'gs-update-modal';
  modal.style.cssText =
    'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font-family:inherit;';

  modal.innerHTML = `
    <div style="background:#ffffff;color:#111827;border-radius:14px;max-width:360px;width:100%;padding:20px;box-shadow:0 20px 25px -5px rgba(0,0,0,0.3);">
      <h3 style="margin:0 0 8px;font-size:18px;font-weight:700;">تحديث جديد متوفر (v${info.version})</h3>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#374151;">
        ${info.notes || 'يتوفر إصدار أحدث من تطبيق Galaxy Card.'}
      </p>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button id="gs-update-close" style="padding:8px 14px;border-radius:8px;border:1px solid #d1d5db;background:#f9fafb;color:#374151;cursor:pointer;">لاحقاً</button>
        <a href="${info.url}" target="_blank" rel="noopener" style="padding:8px 16px;border-radius:8px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;">تحميل التحديث</a>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  document.getElementById('gs-update-close').onclick = () => modal.remove();
}
