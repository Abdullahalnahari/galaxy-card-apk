import { getActiveRouterPayload } from '../router/telemetry-client.js';
import { toastSuccess, toastError } from '../../ui/toast.js';

let secData = null;
let secSub = 'dhcp'; // dhcp | neighbors | coa | login | telegram
let tgCfg = { token: '', chatId: '', enabled: false, minStock: 50, cpuAlert: 85 };

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getApCredsMap() {
  try {
    return JSON.parse(localStorage.getItem('gs_ap_creds') || '{}');
  } catch {
    return {};
  }
}

function saveApCred(mac, user, pass) {
  const m = getApCredsMap();
  m[mac] = { user, pass };
  localStorage.setItem('gs_ap_creds', JSON.stringify(m));
}

async function callSecApi(path, body = {}) {
  const resp = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ router: getActiveRouterPayload(), ...body }),
  });
  const res = await resp.json();
  if (!res.ok) throw new Error(res.error || 'فشل الاتصال بالسيرفر');
  return res;
}

export function renderNetworkSecurity() {
  return `
    <div class="space-y-4 fade-in">
      <div class="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="font-bold text-base text-amber-300">🛡 مراقبة الشبكة والأمان و CoA</h3>
          <p class="text-[11px] text-slate-400">كاشف DHCP الدخيل، خريطة الأكسسات، فحص CoA، صفحة الهوتسبوت وتنبيهات تيليجرام</p>
        </div>
        <button type="button" id="btn-sec-refresh" class="px-3.5 py-2 rounded-xl gemini-btn text-xs font-semibold">🔄 فحص وتحديث الآن</button>
      </div>

      <div class="flex flex-wrap gap-1.5">
        ${[
          ['dhcp', '🚨 كاشف DHCP الدخيل'],
          ['neighbors', '📡 خريطة الأكسسات (Neighbors)'],
          ['coa', '⚡ إعداد CoA (UserMan)'],
          ['login', '🎨 صفحة الهوتسبوت login.html'],
          ['telegram', '🤖 تنبيهات تيليجرام'],
        ].map(([id, label]) => `
          <button type="button" data-sec-sub="${id}" class="sec-sub-btn px-3 py-1.5 rounded-xl text-xs font-semibold ${secSub === id ? 'bg-amber-500 text-black' : 'glass-input text-slate-300 hover:bg-white/10'}">${label}</button>
        `).join('')}
      </div>

      <div id="sec-content" class="min-h-[260px]">
        <div class="glass-card rounded-2xl p-8 text-center text-slate-400 text-xs">جاري فحص الشبكة والأمان من الراوتر...</div>
      </div>
    </div>
  `;
}

function generateHotspotLoginHtml(netName, primaryColor) {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${netName} - تسجيل الدخول</title>
<style>
  *{box-sizing:border-box;font-family:system-ui,sans-serif}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1020;color:#fff;padding:16px}
  .card{width:100%;max-width:360px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);border-radius:20px;padding:28px;text-align:center}
  h1{margin:0 0 8px;font-size:22px;color:${primaryColor}}
  p{margin:0 0 20px;font-size:13px;color:#94a3b8}
  input{width:100%;padding:12px 14px;margin-bottom:12px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.35);color:#fff;font-size:15px;text-align:center}
  button{width:100%;padding:12px;border:none;border-radius:12px;background:${primaryColor};color:#000;font-weight:700;font-size:15px;cursor:pointer}
  .err{color:#fb7185;font-size:12px;margin-bottom:10px}
</style>
</head>
<body>
  <div class="card">
    <h1>${netName}</h1>
    <p>أدخل رقم الكرت للاتصال بالإنترنت</p>
    $(if error)<div class="err">$(error)</div>$(endif)
    <form name="login" action="$(link-login-only)" method="post">
      <input type="hidden" name="dst" value="$(link-orig)" />
      <input type="hidden" name="popup" value="true" />
      <input name="username" type="text" value="$(username)" placeholder="اسم المستخدم / رقم الكرت" required autocomplete="off" />
      <input name="password" type="password" placeholder="كلمة المرور (إن وجدت)" />
      <button type="submit">دخول إلى الشبكة</button>
    </form>
  </div>
</body>
</html>`;
}

function renderSecSubView() {
  const box = document.getElementById('sec-content');
  if (!box) return;

  if (secSub === 'dhcp') {
    const alerts = secData?.dhcpAlerts || [];
    const ifaces = secData?.interfaces || [];
    const ifaceOpts = ifaces.map((i) => `<option value="${esc(i)}">${esc(i)}</option>`).join('');
    box.innerHTML = `
      <div class="space-y-4">
        <form id="dhcp-alert-form" class="glass-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
          <div>
            <label class="block text-[10px] text-slate-400 mb-1">المنفذ / Bridge</label>
            <select id="da-iface" class="w-full px-2.5 py-2 rounded-lg glass-input text-xs">${ifaceOpts || '<option value="bridge">bridge</option>'}</select>
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[10px] text-slate-400 mb-1">MAC السيرفر الشرعي (اختياري)</label>
            <input id="da-valid" type="text" placeholder="مثال: AA:BB:CC:11:22:33" dir="ltr" class="w-full px-2.5 py-2 rounded-lg glass-input text-xs font-mono text-left" />
          </div>
          <button type="submit" class="px-3 py-2 rounded-lg gemini-btn text-xs font-semibold">➕ تفعيل المراقب</button>
        </form>

        <div class="glass-card rounded-2xl p-4 overflow-x-auto">
          <h4 class="font-bold text-sm mb-3">مراقبات DHCP الدخيل النشطة (${alerts.length})</h4>
          <table class="w-full text-xs text-right min-w-[600px]">
            <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-3">المنفذ</th><th class="py-2 px-3">السيرفر الشرعي</th><th class="py-2 px-3">سيرفر دخيل مكتشف</th><th class="py-2 px-3">التعليق</th><th class="py-2 px-3">إجراء</th></tr></thead>
            <tbody class="divide-y divide-white/5">
              ${alerts.map((a) => `
                <tr>
                  <td class="py-2 px-3 font-mono text-cyan-300">${esc(a.interface)}</td>
                  <td class="py-2 px-3 font-mono" dir="ltr">${esc(a.validServer || 'تلقائي')}</td>
                  <td class="py-2 px-3 font-mono ${a.unknownServer ? 'text-rose-400 font-bold' : 'text-emerald-400'}" dir="ltr">${esc(a.unknownServer || '✓ لا يوجد دخيل')}</td>
                  <td class="py-2 px-3 text-slate-400">${esc(a.comment || '—')}</td>
                  <td class="py-2 px-3"><button data-del-alert="${esc(a.id)}" class="px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">حذف</button></td>
                </tr>
              `).join('') || '<tr><td colspan="5" class="py-6 text-center text-slate-500">لا توجد مراقبات مفعلة — أضف مراقباً من النموذج أعلاه لحماية شبكتك.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (secSub === 'neighbors') {
    const list = secData?.neighbors || [];
    const creds = getApCredsMap();
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-4 overflow-x-auto">
        <h4 class="font-bold text-sm mb-3">خريطة الأكسسات والأجهزة المتصلة - Neighbors (${list.length})</h4>
        <table class="w-full text-xs text-right min-w-[740px]">
          <thead class="border-b border-white/10 text-slate-400"><tr><th class="py-2 px-2">الاسم</th><th class="py-2 px-2">IP Address</th><th class="py-2 px-2">MAC Address</th><th class="py-2 px-2">المنفذ</th><th class="py-2 px-2">النوع / الإصدار</th><th class="py-2 px-2">إجراءات</th></tr></thead>
          <tbody class="divide-y divide-white/5">
            ${list.map((n) => {
              const saved = creds[n.mac];
              return `
                <tr>
                  <td class="py-2 px-2 font-bold text-cyan-300">${esc(n.identity)}</td>
                  <td class="py-2 px-2 font-mono" dir="ltr">${esc(n.address || '—')}</td>
                  <td class="py-2 px-2 font-mono text-slate-400" dir="ltr">${esc(n.mac || '—')}</td>
                  <td class="py-2 px-2 font-mono">${esc(n.interface)}</td>
                  <td class="py-2 px-2 text-[10px]">${esc(n.board || n.platform)} ${esc(n.version)}</td>
                  <td class="py-2 px-2 flex flex-wrap gap-1">
                    ${n.address ? `<a href="http://${esc(n.address)}" target="_blank" class="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">🌐 فتح</a>` : ''}
                    <button data-ap-cred="${esc(n.mac)}" class="px-2 py-1 rounded bg-blue-500/20 text-blue-300 text-[10px]">${saved ? '🔑 عرض/تعديل' : '🔑 حفظ دخول'}</button>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="6" class="py-8 text-center text-slate-500">لا توجد أجهزة مكتشفة في /ip/neighbor</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  } else if (secSub === 'coa') {
    const c = secData?.coa || {};
    box.innerHTML = `
      <div class="space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div class="glass-card p-4 rounded-xl text-center">
            <div class="text-xs text-slate-400">حالة Radius Incoming (CoA)</div>
            <div class="text-xl font-bold mt-1 ${c.accept ? 'text-emerald-400' : 'text-rose-400'}">${c.accept ? '✓ مفعّل' : '✕ معطّل'}</div>
          </div>
          <div class="glass-card p-4 rounded-xl text-center">
            <div class="text-xs text-slate-400">منفذ CoA</div>
            <div class="text-xl font-bold font-mono text-cyan-300 mt-1">${c.port || 3799}</div>
          </div>
          <div class="glass-card p-4 rounded-xl text-center">
            <div class="text-xs text-slate-400">Interim Update</div>
            <div class="text-xl font-bold font-mono text-purple-300 mt-1">${esc(c.interimUpdate || 'غير محدد')}</div>
          </div>
        </div>
        <div class="glass-card rounded-2xl p-5 space-y-3">
          <h4 class="font-bold text-sm text-amber-300">⚡ تفعيل CoA لترقية وفصل الكروت لحظياً</h4>
          <p class="text-xs text-slate-400">يقوم هذا الإجراء بتفعيل <code>/radius/incoming/set accept=yes port=3799</code> وضبط <code>radius-interim-update</code> في بروفايلات الهوتسبوت حتى تتطبق التغييرات فوراً دون انتظار خروج العميل.</p>
          <div class="flex flex-wrap gap-2 items-center">
            <select id="coa-interim" class="px-3 py-2 rounded-lg glass-input text-xs">
              <option value="2m">كل 2 دقيقة</option>
              <option value="5m" selected>كل 5 دقائق (موصى به)</option>
              <option value="10m">كل 10 دقائق</option>
            </select>
            <button type="button" id="btn-enable-coa" class="px-4 py-2 rounded-xl gemini-btn text-xs font-semibold">⚡ تفعيل CoA الآن بضغطة واحدة</button>
          </div>
        </div>
      </div>
    `;
  } else if (secSub === 'login') {
    box.innerHTML = `
      <div class="glass-card rounded-2xl p-5 space-y-3">
        <h4 class="font-bold text-sm text-cyan-300">🎨 مولّد صفحة الدخول للهوتسبوت (login.html)</h4>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="hl-name" type="text" value="شبكتي نت" placeholder="اسم الشبكة" class="px-3 py-2 rounded-lg glass-input text-xs" />
          <input id="hl-color" type="color" value="#22d3ee" class="w-full h-9 rounded-lg glass-input cursor-pointer" />
          <button type="button" id="btn-hl-download" class="px-4 py-2 rounded-xl gemini-btn text-xs font-semibold">⬇ تنزيل ملف login.html</button>
        </div>
        <textarea id="hl-preview" rows="8" dir="ltr" class="w-full p-3 rounded-xl bg-black/50 border border-white/10 text-[11px] font-mono text-slate-300"></textarea>
        <p class="text-[11px] text-slate-400">بعد تنزيل <code>login.html</code>، اسحبه إلى مجلد <code>hotspot/</code> داخل ملفات الميكروتك (Files) عبر Winbox أو FTP.</p>
      </div>
    `;
    const syncPreview = () => {
      const n = document.getElementById('hl-name')?.value || 'شبكتي نت';
      const c = document.getElementById('hl-color')?.value || '#22d3ee';
      const ta = document.getElementById('hl-preview');
      if (ta) ta.value = generateHotspotLoginHtml(n, c);
    };
    syncPreview();
    document.getElementById('hl-name')?.addEventListener('input', syncPreview);
    document.getElementById('hl-color')?.addEventListener('input', syncPreview);
  } else if (secSub === 'telegram') {
    box.innerHTML = `
      <form id="tg-form" class="glass-card rounded-2xl p-5 space-y-3 max-w-2xl">
        <h4 class="font-bold text-sm text-cyan-300">🤖 إعداد تنبيهات تيليجرام التلقائية</h4>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[10px] text-slate-400 mb-1">Bot Token</label>
            <input id="tg-token" type="password" value="${esc(tgCfg.token)}" placeholder="123456:ABC-DEF..." dir="ltr" class="w-full px-3 py-2 rounded-lg glass-input text-xs font-mono text-left" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-400 mb-1">Chat ID</label>
            <input id="tg-chat" type="text" value="${esc(tgCfg.chatId)}" placeholder="987654321" dir="ltr" class="w-full px-3 py-2 rounded-lg glass-input text-xs font-mono text-left" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-400 mb-1">حد تنبيه المخزون (كرت)</label>
            <input id="tg-stock" type="number" value="${tgCfg.minStock ?? 50}" class="w-full px-3 py-2 rounded-lg glass-input text-xs" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-400 mb-1">حد تنبيه المعالج CPU (%)</label>
            <input id="tg-cpu" type="number" value="${tgCfg.cpuAlert ?? 85}" class="w-full px-3 py-2 rounded-lg glass-input text-xs" />
          </div>
        </div>
        <label class="flex items-center gap-2 text-xs text-emerald-300 cursor-pointer">
          <input id="tg-enabled" type="checkbox" ${tgCfg.enabled ? 'checked' : ''} class="w-4 h-4 accent-emerald-500" />
          <span>تفعيل إشعارات تيليجرام</span>
        </label>
        <div class="flex flex-wrap gap-2 pt-2">
          <button type="submit" class="px-4 py-2 rounded-xl gemini-btn text-xs font-semibold">💾 حفظ الإعدادات</button>
          <button type="button" id="btn-tg-test" class="px-4 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-semibold">📨 إرسال رسالة تجريبية</button>
        </div>
      </form>
    `;
  }

  bindSecDynamic();
}

function bindSecDynamic() {
  document.getElementById('dhcp-alert-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const iface = document.getElementById('da-iface').value;
    const validServer = document.getElementById('da-valid').value.trim();
    try {
      await callSecApi('/api/mikrotik/dhcp-alert-add', { iface, validServer });
      toastSuccess('تم تفعيل مراقب DHCP الدخيل بنجاح');
      await refreshSec();
    } catch (err) {
      toastError(err.message);
    }
  });

  document.querySelectorAll('[data-del-alert]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await callSecApi('/api/mikrotik/dhcp-alert-remove', { id: btn.dataset.delAlert });
        toastSuccess('تم حذف المراقب');
        await refreshSec();
      } catch (err) {
        toastError(err.message);
      }
    });
  });

  document.querySelectorAll('[data-ap-cred]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mac = btn.dataset.apCred;
      const cur = getApCredsMap()[mac] || { user: 'admin', pass: '' };
      const u = prompt('اسم مستخدم الأكسس:', cur.user);
      if (u === null) return;
      const p = prompt('كلمة مرور الأكسس:', cur.pass);
      if (p === null) return;
      saveApCred(mac, u, p);
      toastSuccess('تم حفظ بيانات دخول الأكسس محلياً');
      renderSecSubView();
    });
  });

  document.getElementById('btn-enable-coa')?.addEventListener('click', async () => {
    const interim = document.getElementById('coa-interim')?.value || '5m';
    try {
      const res = await callSecApi('/api/mikrotik/enable-coa', { interim });
      toastSuccess(res.message || 'تم تفعيل CoA بنجاح');
      await refreshSec();
    } catch (err) {
      toastError(err.message);
    }
  });

  document.getElementById('btn-hl-download')?.addEventListener('click', () => {
    const html = document.getElementById('hl-preview')?.value || '';
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'login.html';
    a.click();
    toastSuccess('تم تنزيل login.html');
  });

  document.getElementById('tg-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      token: document.getElementById('tg-token').value.trim(),
      chatId: document.getElementById('tg-chat').value.trim(),
      minStock: Number(document.getElementById('tg-stock').value) || 50,
      cpuAlert: Number(document.getElementById('tg-cpu').value) || 85,
      enabled: document.getElementById('tg-enabled').checked,
    };
    try {
      const resp = await fetch('/api/telegram/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const res = await resp.json();
      if (!res.ok) throw new Error(res.error);
      tgCfg = res.config;
      toastSuccess('تم حفظ إعدادات تيليجرام');
    } catch (err) {
      toastError(err.message);
    }
  });

  document.getElementById('btn-tg-test')?.addEventListener('click', async () => {
    const config = {
      token: document.getElementById('tg-token').value.trim(),
      chatId: document.getElementById('tg-chat').value.trim(),
    };
    try {
      const resp = await fetch('/api/telegram/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config, text: '✅ <b>Galaxy Card</b>: تم ربط بوت التنبيهات بنجاح!' }),
      });
      const res = await resp.json();
      if (!res.ok) throw new Error(res.error);
      toastSuccess('تم إرسال الرسالة التجريبية إلى تيليجرام');
    } catch (err) {
      toastError(err.message);
    }
  });
}

async function refreshSec() {
  const btn = document.getElementById('btn-sec-refresh');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ جاري الفحص...'; }
  try {
    secData = await callSecApi('/api/mikrotik/security-scan');
    try {
      const tResp = await fetch('/api/telegram/config');
      const tRes = await tResp.json();
      if (tRes.ok && tRes.config) tgCfg = tRes.config;
    } catch {}
    renderSecSubView();
  } catch (err) {
    renderSecSubView();
    toastError(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 فحص وتحديث الآن'; }
  }
}

export async function initNetworkSecurity() {
  document.getElementById('btn-sec-refresh')?.addEventListener('click', refreshSec);
  document.querySelectorAll('.sec-sub-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      secSub = btn.dataset.secSub;
      document.querySelectorAll('.sec-sub-btn').forEach((b) => {
        b.className = 'sec-sub-btn px-3 py-1.5 rounded-xl text-xs font-semibold ' +
          (b.dataset.secSub === secSub ? 'bg-amber-500 text-black' : 'glass-input text-slate-300 hover:bg-white/10');
      });
      renderSecSubView();
    });
  });
  await refreshSec();
}
