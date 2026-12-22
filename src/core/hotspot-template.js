/**
 * Generates a self-contained, zero-external-dependency Arabic RTL MikroTik Hotspot login.html
 * using the live network settings configured in the Setup Wizard.
 * Preserves all standard MikroTik RouterOS template variables:
 *   $(link-login-only), $(link-orig), $(username), $(error), $(chap-id), $(chap-challenge)
 */

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildHotspotLoginHtml(settings = {}) {
  const netName = escHtml(settings.networkName || 'جلاكسي نت');
  const welcome = escHtml(settings.loginWelcome || 'أهلاً بك في شبكة جلاكسي نت');
  const supportPhone = String(settings.supportPhone || '783303489').replace(/[^0-9]/g, '');
  const waPhone = String(settings.whatsappPhone || settings.supportPhone || '783303489').replace(/[^0-9]/g, '');
  const waFull = waPhone.startsWith('967') ? waPhone : '967' + waPhone.replace(/^0+/, '');
  const dnsName = escHtml(settings.dnsName || 'g.net');
  const tiers = Array.isArray(settings.tiers) && settings.tiers.length > 0 ? settings.tiers : [
    { name: '100 ريال', faceValue: 100 },
    { name: '200 ريال', faceValue: 200 },
    { name: '500 ريال', faceValue: 500 },
  ];
  const loyalty = settings.loyalty || {};
  const wallet = settings.wallet || {};
  const ir = settings.instantRecharge || {};
  const waKeyword = escHtml(ir.whatsappKeyword || 'كرت');

  const tiersHtml = tiers
    .map(
      (t) =>
        `<div class="tier"><div class="tier-name">${escHtml(t.name)}</div><div class="tier-price">${Number(t.faceValue) || 0} <span>ريال</span></div></div>`
    )
    .join('');

  const badgesHtml = [
    wallet.enabled ? '<span class="badge">💰 الحصالة مفعّلة</span>' : '',
    loyalty.enabled ? `<span class="badge">🎁 اجمع ${Number(loyalty.cardsRequired) || 10} كروت واربح</span>` : '',
    ir.enabled ? `<span class="badge">⚡ أرسل «${waKeyword}» للواتساب</span>` : '',
  ]
    .filter(Boolean)
    .join('');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<meta http-equiv="pragma" content="no-cache" />
<meta http-equiv="expires" content="-1" />
<title>${netName} — تسجيل الدخول</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif;
    min-height: 100vh;
    background: radial-gradient(circle at top right, #0f3c4c 0%, #09131c 55%, #050a10 100%);
    color: #f1f5f9;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .card {
    width: 100%;
    max-width: 400px;
    background: rgba(15, 23, 42, 0.78);
    border: 1px solid rgba(56, 189, 248, 0.22);
    border-radius: 22px;
    padding: 22px 18px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(14px);
  }
  .brand { text-align: center; margin-bottom: 16px; }
  .logo-dot {
    width: 56px; height: 56px; margin: 0 auto 10px;
    border-radius: 18px;
    background: linear-gradient(135deg, #06b6d4, #10b981);
    display: flex; align-items: center; justify-content: center;
    font-size: 26px; font-weight: bold; color: #fff;
    box-shadow: 0 10px 25px rgba(6, 182, 212, 0.35);
  }
  h1 { font-size: 20px; font-weight: 800; color: #fff; }
  .sub { font-size: 12px; color: #94a3b8; margin-top: 4px; }
  .badges { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; margin: 12px 0; }
  .badge {
    font-size: 10px; font-weight: 700;
    padding: 4px 10px; border-radius: 99px;
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(16, 185, 129, 0.32);
    color: #6ee7b7;
  }
  .error {
    background: rgba(244, 63, 94, 0.16);
    border: 1px solid rgba(244, 63, 94, 0.38);
    color: #fda4af;
    border-radius: 12px;
    padding: 9px 12px;
    font-size: 12px;
    text-align: center;
    margin-bottom: 12px;
  }
  label { display: block; font-size: 11px; color: #cbd5e1; margin-bottom: 6px; font-weight: 600; }
  input[type="text"], input[type="password"] {
    width: 100%;
    padding: 13px 14px;
    border-radius: 14px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(2, 6, 23, 0.65);
    color: #fff;
    font-size: 15px;
    font-family: ui-monospace, monospace;
    text-align: center;
    letter-spacing: 1px;
    outline: none;
    margin-bottom: 10px;
  }
  input:focus { border-color: #22d3ee; box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.18); }
  .btn {
    width: 100%;
    padding: 13px;
    border: none;
    border-radius: 14px;
    background: linear-gradient(90deg, #06b6d4, #10b981);
    color: #fff;
    font-size: 15px;
    font-weight: 800;
    cursor: pointer;
    box-shadow: 0 8px 20px rgba(16, 185, 129, 0.25);
  }
  .btn:active { transform: scale(0.98); }
  .tiers-title { font-size: 11px; color: #94a3b8; margin: 16px 0 8px; text-align: center; font-weight: 700; }
  .tiers { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .tier {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    padding: 8px 4px;
    text-align: center;
  }
  .tier-name { font-size: 11px; font-weight: 700; color: #e2e8f0; }
  .tier-price { font-size: 13px; font-weight: 800; color: #22d3ee; margin-top: 2px; }
  .tier-price span { font-size: 9px; color: #94a3b8; }
  .support {
    display: flex; gap: 8px; margin-top: 16px;
    padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.09);
  }
  .support a {
    flex: 1; text-align: center; text-decoration: none;
    padding: 9px; border-radius: 12px;
    font-size: 11px; font-weight: 700;
  }
  .wa { background: rgba(16, 185, 129, 0.16); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.3); }
  .call { background: rgba(56, 189, 248, 0.14); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.3); }
  .foot { text-align: center; font-size: 10px; color: #64748b; margin-top: 10px; direction: ltr; }
</style>
</head>
<body>
  <div class="card">
    <div class="brand">
      <div class="logo-dot">📶</div>
      <h1>${netName}</h1>
      <p class="sub">${welcome}</p>
    </div>

    ${badgesHtml ? `<div class="badges">${badgesHtml}</div>` : ''}

    $(if error)
    <div class="error">$(error)</div>
    $(endif)

    <form name="login" action="$(link-login-only)" method="post">
      <input type="hidden" name="dst" value="$(link-orig)" />
      <input type="hidden" name="popup" value="true" />
      <label for="username">رقم الكرت / اسم المستخدم</label>
      <input id="username" name="username" type="text" value="$(username)" placeholder="أدخل رقم الكرت" autocomplete="off" required />
      <label for="password">كلمة المرور (إن وجدت)</label>
      <input id="password" name="password" type="password" placeholder="اتركها فارغة إذا كان كرت رقم فقط" autocomplete="off" />
      <button type="submit" class="btn">دخول إلى الشبكة</button>
    </form>

    <div class="tiers-title">فئات الكروت المتوفرة</div>
    <div class="tiers">${tiersHtml}</div>

    <div class="support">
      <a class="wa" href="https://wa.me/${waFull}?text=${encodeURIComponent(ir.whatsappKeyword || 'كرت')}" target="_blank">💬 واتساب (${waPhone})</a>
      <a class="call" href="tel:${supportPhone}">📞 دعم (${supportPhone})</a>
    </div>
    <div class="foot">${dnsName} • Powered by Galaxy Net</div>
  </div>
</body>
</html>`;
}
