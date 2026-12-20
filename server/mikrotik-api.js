import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';

export function encodeLength(len) {
  if (len < 0x80) return Buffer.from([len]);
  if (len < 0x4000) {
    const v = len | 0x8000;
    return Buffer.from([(v >> 8) & 0xff, v & 0xff]);
  }
  if (len < 0x200000) {
    const v = len | 0xc00000;
    return Buffer.from([(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]);
  }
  if (len < 0x10000000) {
    const v = len | 0xe0000000;
    return Buffer.from([(v >> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]);
  }
  const b = Buffer.alloc(5);
  b[0] = 0xf0;
  b.writeUInt32BE(len, 1);
  return b;
}

export function encodeSentence(words) {
  const parts = [];
  for (const w of words) {
    const wb = Buffer.from(String(w), 'utf8');
    parts.push(encodeLength(wb.length), wb);
  }
  parts.push(Buffer.from([0]));
  return Buffer.concat(parts);
}

export function decodeLength(buf, offset) {
  if (offset >= buf.length) return null;
  const b0 = buf[offset];
  if ((b0 & 0x80) === 0) return { len: b0, next: offset + 1 };
  if ((b0 & 0xc0) === 0x80) {
    if (offset + 2 > buf.length) return null;
    return { len: ((b0 & 0x3f) << 8) | buf[offset + 1], next: offset + 2 };
  }
  if ((b0 & 0xe0) === 0xc0) {
    if (offset + 3 > buf.length) return null;
    return { len: ((b0 & 0x1f) << 16) | (buf[offset + 1] << 8) | buf[offset + 2], next: offset + 3 };
  }
  if ((b0 & 0xf0) === 0xe0) {
    if (offset + 4 > buf.length) return null;
    return {
      len: ((b0 & 0x0f) << 24) | (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3],
      next: offset + 4,
    };
  }
  if (b0 === 0xf0) {
    if (offset + 5 > buf.length) return null;
    return { len: buf.readUInt32BE(offset + 1), next: offset + 5 };
  }
  throw new Error('Invalid MikroTik API length byte: ' + b0);
}

export class MikroTikClient {
  constructor({ host, port = 8728, useTls = false, timeout = 12000 }) {
    this.host = host;
    this.port = Number(port) || 8728;
    this.useTls = Boolean(useTls);
    this.timeout = timeout;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.currentWords = [];
    this.currentReply = [];
    this.queue = [];
    this.activeCmd = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const failAll = (err) => {
        if (!settled) { settled = true; reject(err); }
        if (this.activeCmd) {
          this.activeCmd.reject(err);
          this.activeCmd = null;
        }
        while (this.queue.length > 0) {
          const item = this.queue.shift();
          item.reject(err);
        }
      };

      const onConnect = () => {
        settled = true;
        this.socket.setTimeout(this.timeout);
        resolve();
      };
      const opts = { host: this.host, port: this.port, rejectUnauthorized: false };
      this.socket = this.useTls ? tls.connect(opts, onConnect) : net.createConnection(opts, onConnect);

      this.socket.on('data', (chunk) => this._onData(chunk));
      this.socket.on('error', (err) => failAll(err));
      this.socket.on('close', () => failAll(new Error('تم إغلاق الاتصال بالراوتر')));
      this.socket.on('timeout', () => {
        failAll(new Error('انتهت مهلة الاتصال بالراوتر'));
        this.close();
      });
    });
  }

  _onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (true) {
      const dec = decodeLength(this.buffer, 0);
      if (!dec) break;
      if (dec.len === 0) {
        this.buffer = this.buffer.subarray(dec.next);
        this._handleSentence(this.currentWords);
        this.currentWords = [];
        continue;
      }
      if (dec.next + dec.len > this.buffer.length) break;
      const word = this.buffer.subarray(dec.next, dec.next + dec.len).toString('utf8');
      this.buffer = this.buffer.subarray(dec.next + dec.len);
      this.currentWords.push(word);
    }
  }

  _handleSentence(words) {
    if (!words.length) return;
    const type = words[0];
    const attrs = {};
    for (let i = 1; i < words.length; i++) {
      const w = words[i];
      if (w.startsWith('=')) {
        const eq = w.indexOf('=', 1);
        if (eq !== -1) attrs[w.slice(1, eq)] = w.slice(eq + 1);
      }
    }
    this.currentReply.push({ type, attrs });

    if (type === '!done') {
      const reply = this.currentReply;
      this.currentReply = [];
      if (this.activeCmd) {
        const cmd = this.activeCmd;
        this.activeCmd = null;
        cmd.resolve(reply);
      }
      this._pump();
    }
  }

  _pump() {
    if (this.activeCmd || this.queue.length === 0) return;
    if (!this.socket || this.socket.destroyed) {
      const err = new Error('الاتصال غير مفتوح');
      while (this.queue.length > 0) this.queue.shift().reject(err);
      return;
    }
    const next = this.queue.shift();
    this.activeCmd = next;
    this.currentReply = [];
    this.socket.write(encodeSentence(next.words));
  }

  command(words) {
    return new Promise((resolve, reject) => {
      if (!this.socket || this.socket.destroyed) {
        reject(new Error('الاتصال غير مفتوح'));
        return;
      }
      this.queue.push({ words, resolve, reject });
      this._pump();
    });
  }

  async login(user, password = '') {
    const res = await this.command(['/login', '=name=' + user, '=password=' + password]);
    const trap = res.find((r) => r.type === '!trap' || r.type === '!fatal');
    if (trap) throw new Error(trap.attrs.message || 'فشل تسجيل الدخول للمايكروتك');

    const done = res.find((r) => r.type === '!done');
    if (done && done.attrs.ret) {
      const challenge = Buffer.from(done.attrs.ret, 'hex');
      const md5 = crypto
        .createHash('md5')
        .update(Buffer.concat([Buffer.from([0]), Buffer.from(password, 'utf8'), challenge]))
        .digest('hex');
      const res2 = await this.command(['/login', '=name=' + user, '=response=00' + md5]);
      const trap2 = res2.find((r) => r.type === '!trap' || r.type === '!fatal');
      if (trap2) throw new Error(trap2.attrs.message || 'اسم المستخدم أو كلمة المرور غير صحيحة');
    }
  }

  close() {
    if (this.socket && !this.socket.destroyed) this.socket.destroy();
  }
}

function parseProfileLimits(profile) {
  const pname = String(profile.name || 'galaxy').trim();
  const days = Math.max(0, Number(profile.days) || 0);
  const hours = Math.max(0, Number(profile.hours) || 0);
  const totalHours = days * 24 + hours;
  const pad2 = (n) => String(n).padStart(2, '0');
  let timeStr = '';
  if (totalHours > 0) {
    timeStr = days > 0 ? `${days}d${pad2(hours)}:00:00` : `${pad2(hours)}:00:00`;
  }

  const limitVal = Number(profile.limitVal) || 0;
  const limitUnit = profile.limitUnit || 'MB';
  const isUnlimited = profile.limit === 'UNLIMITED' || limitVal <= 0;
  const transferBytes = !isUnlimited
    ? String(limitUnit === 'GB' ? limitVal * 1024 * 1024 * 1024 : limitVal * 1024 * 1024)
    : '';

  const speed = profile.speed && profile.speed !== 'Unlimited' ? String(profile.speed).trim() : '';
  let rx = '';
  let tx = '';
  if (speed) {
    const parts = speed.split('/');
    rx = (parts[0] || '').trim();
    tx = (parts[1] || parts[0] || '').trim();
  }

  return {
    pname,
    shared: String(Math.max(1, Number(profile.shared) || 1)),
    price: String(Math.max(0, Number(profile.price) || 0)),
    timeStr,
    transferBytes,
    speed,
    rx,
    tx,
  };
}

/* ==================== HOTSPOT ==================== */

export async function ensureHotspotProfile(client, profile) {
  const { pname, shared, speed } = parseProfileLimits(profile);
  const existing = await client.command(['/ip/hotspot/user/profile/print', '?name=' + pname]);
  const row = existing.find((r) => r.type === '!re');
  if (row && row.attrs['.id']) {
    const args = ['/ip/hotspot/user/profile/set', '=.id=' + row.attrs['.id'], '=shared-users=' + shared];
    if (speed) args.push('=rate-limit=' + speed);
    await client.command(args);
  } else {
    const args = ['/ip/hotspot/user/profile/add', '=name=' + pname, '=shared-users=' + shared];
    if (speed) args.push('=rate-limit=' + speed);
    await client.command(args);
  }
}

export async function addHotspotUsersBatch(client, cards, profile) {
  const { pname, timeStr, transferBytes } = parseProfileLimits(profile);
  let added = 0;
  let skipped = 0;
  const errors = [];

  for (const c of cards) {
    const args = [
      '/ip/hotspot/user/add',
      '=name=' + String(c.username),
      '=password=' + String(c.password || ''),
      '=profile=' + pname,
      '=comment=galaxy-card',
    ];
    if (timeStr) args.push('=limit-uptime=' + timeStr);
    if (transferBytes) args.push('=limit-bytes-total=' + transferBytes);

    const res = await client.command(args);
    const trap = res.find((r) => r.type === '!trap');
    if (trap) {
      const msg = trap.attrs.message || '';
      if (msg.includes('already exists')) skipped++;
      else errors.push(c.username + ': ' + msg);
    } else {
      added++;
    }
  }
  return { added, skipped, errors };
}

/* ==================== USER MANAGER (v6 + v7 Auto-Detect) ==================== */

async function detectUserManVersion(client) {
  const res6 = await client.command(['/tool/user-manager/profile/print']);
  const trap6 = res6.find((r) => r.type === '!trap');
  if (!trap6 || !String(trap6.attrs.message || '').includes('no such command')) {
    return 6;
  }
  const res7 = await client.command(['/user-manager/profile/print']);
  const trap7 = res7.find((r) => r.type === '!trap');
  if (!trap7 || !String(trap7.attrs.message || '').includes('no such command')) {
    return 7;
  }
  throw new Error('حزمة User Manager غير مثبتة أو غير مفعلة على هذا الراوتر');
}

function checkTrap(res, label = '') {
  const trap = Array.isArray(res) ? res.find((r) => r.type === '!trap' || r.type === '!fatal') : null;
  if (trap) {
    const msg = trap.attrs?.message || 'خطأ غير معروف من المايكروتك';
    throw new Error(label ? `${label}: ${msg}` : msg);
  }
  return res;
}

function parseRateToBps(rateStr) {
  if (!rateStr) return '';
  const s = String(rateStr).trim();
  if (!s || s === '0' || s.toLowerCase() === 'unlimited') return '';
  if (/^\d+$/.test(s)) return s;
  const m = s.match(/^([\d.]+)\s*([kKmMgG])?$/);
  if (!m) return s;
  const num = Number(m[1]);
  const unit = (m[2] || '').toUpperCase();
  if (unit === 'K') return String(Math.round(num * 1000));
  if (unit === 'M') return String(Math.round(num * 1000000));
  if (unit === 'G') return String(Math.round(num * 1000000000));
  return String(Math.round(num));
}

export async function ensureUserManProfile(client, profile, customer = 'admin', originalName = null) {
  const ver = await detectUserManVersion(client);
  const { pname, shared, price, timeStr, transferBytes, rx, tx } = parseProfileLimits(profile);
  const lookupName = (originalName && String(originalName).trim()) ? String(originalName).trim() : pname;
  const safeSuffix = pname.replace(/[^a-zA-Z0-9_-]/g, '');
  const limName = 'lim_' + (safeSuffix || ('p_' + Buffer.from(pname).toString('hex').slice(0, 10)));
  const rxBps = parseRateToBps(rx);
  const txBps = parseRateToBps(tx);
  const hasLim = Boolean(timeStr || transferBytes || rxBps || txBps);

  if (ver === 6) {
    // 1) Limitation (v6)
    if (hasLim) {
      const exLim = await client.command(['/tool/user-manager/profile/limitation/print', '?name=' + limName]);
      const limRow = exLim.find((r) => r.type === '!re');
      const limArgs = limRow
        ? ['/tool/user-manager/profile/limitation/set', '=.id=' + limRow.attrs['.id']]
        : ['/tool/user-manager/profile/limitation/add', '=name=' + limName, '=owner=' + customer];
      if (timeStr) limArgs.push('=uptime-limit=' + timeStr);
      if (transferBytes) limArgs.push('=transfer-limit=' + transferBytes);
      if (rxBps) limArgs.push('=rate-limit-rx=' + rxBps, '=rate-limit-min-rx=' + rxBps);
      if (txBps) limArgs.push('=rate-limit-tx=' + txBps, '=rate-limit-min-tx=' + txBps);
      checkTrap(await client.command(limArgs), 'تحديث قيود الباقة (Limitation)');
    }

    // 2) Profile (v6: Create or Update)
    const exProf = await client.command(['/tool/user-manager/profile/print', '?name=' + lookupName]);
    const profRow = exProf.find((r) => r.type === '!re');
    let action = 'created';

    if (profRow && profRow.attrs['.id']) {
      action = 'updated';
      const setArgs = [
        '/tool/user-manager/profile/set',
        '=.id=' + profRow.attrs['.id'],
        '=name=' + pname,
        '=name-for-users=' + pname,
        '=price=' + price,
        '=override-shared-users=' + shared,
      ];
      if (timeStr) setArgs.push('=validity=' + timeStr);
      checkTrap(await client.command(setArgs), 'تعديل الباقة في اليوزر منجر');
    } else {
      const addArgs = [
        '/tool/user-manager/profile/add',
        '=name=' + pname,
        '=name-for-users=' + pname,
        '=owner=' + customer,
        '=price=' + price,
        '=starts-at=logon',
        '=override-shared-users=' + shared,
      ];
      if (timeStr) addArgs.push('=validity=' + timeStr);
      checkTrap(await client.command(addArgs), 'إضافة الباقة في اليوزر منجر');
    }

    // 3) Link Limitation to Profile if not already linked
    if (hasLim) {
      const links = await client.command(['/tool/user-manager/profile/profile-limitation/print', '?profile=' + pname]);
      const alreadyLinked = links.some((r) => r.type === '!re' && r.attrs?.limitation === limName);
      if (!alreadyLinked) {
        checkTrap(
          await client.command([
            '/tool/user-manager/profile/profile-limitation/add',
            '=profile=' + pname,
            '=limitation=' + limName,
          ]),
          'ربط القيود بالباقة'
        );
      }
    }
    return { version: 6, action, name: pname };
  }

  // RouterOS v7 User Manager
  if (hasLim) {
    const exLim = await client.command(['/user-manager/limitation/print', '?name=' + limName]);
    const limRow = exLim.find((r) => r.type === '!re');
    const limArgs = limRow
      ? ['/user-manager/limitation/set', '=.id=' + limRow.attrs['.id']]
      : ['/user-manager/limitation/add', '=name=' + limName];
    if (timeStr) limArgs.push('=uptime-limit=' + timeStr);
    if (transferBytes) limArgs.push('=transfer-limit=' + transferBytes);
    if (rxBps) limArgs.push('=rate-limit-rx=' + rxBps);
    if (txBps) limArgs.push('=rate-limit-tx=' + txBps);
    checkTrap(await client.command(limArgs), 'تحديث قيود الباقة v7');
  }

  const exProf = await client.command(['/user-manager/profile/print', '?name=' + lookupName]);
  const profRow = exProf.find((r) => r.type === '!re');
  let action = 'created';

  if (profRow && profRow.attrs['.id']) {
    action = 'updated';
    const setArgs = [
      '/user-manager/profile/set',
      '=.id=' + profRow.attrs['.id'],
      '=name=' + pname,
      '=name-for-users=' + pname,
      '=price=' + price,
      '=override-shared-users=' + shared,
    ];
    if (timeStr) setArgs.push('=validity=' + timeStr);
    checkTrap(await client.command(setArgs), 'تعديل الباقة في اليوزر منجر v7');
  } else {
    const addArgs = [
      '/user-manager/profile/add',
      '=name=' + pname,
      '=name-for-users=' + pname,
      '=price=' + price,
      '=starts-when=first-auth',
      '=override-shared-users=' + shared,
    ];
    if (timeStr) addArgs.push('=validity=' + timeStr);
    checkTrap(await client.command(addArgs), 'إضافة الباقة في اليوزر منجر v7');
  }

  if (hasLim) {
    const links = await client.command(['/user-manager/profile-limitation/print', '?profile=' + pname]);
    const alreadyLinked = links.some((r) => r.type === '!re' && r.attrs?.limitation === limName);
    if (!alreadyLinked) {
      checkTrap(
        await client.command([
          '/user-manager/profile-limitation/add',
          '=profile=' + pname,
          '=limitation=' + limName,
        ]),
        'ربط القيود بالباقة v7'
      );
    }
  }
  return { version: 7, action, name: pname };
}

export async function addUserManUsersBatch(client, cards, profile, customer = 'admin', ver = 6) {
  const { pname, shared } = parseProfileLimits(profile);
  let added = 0;
  let skipped = 0;
  const errors = [];

  for (const c of cards) {
    const username = String(c.username);
    const password = String(c.password || c.username);

    if (ver === 6) {
      const res = await client.command([
        '/tool/user-manager/user/add',
        '=customer=' + customer,
        '=username=' + username,
        '=password=' + password,
        '=shared-users=' + shared,
        '=comment=galaxy-card',
      ]);
      const trap = res.find((r) => r.type === '!trap');
      if (trap) {
        const msg = trap.attrs.message || '';
        if (msg.includes('already exists')) skipped++;
        else errors.push(username + ': ' + msg);
        continue;
      }
      const actRes = await client.command([
        '/tool/user-manager/user/create-and-activate-profile',
        '=numbers=' + username,
        '=customer=' + customer,
        '=profile=' + pname,
      ]);
      const actTrap = actRes.find((r) => r.type === '!trap');
      if (actTrap) errors.push(username + ' (تفعيل الباقة): ' + (actTrap.attrs?.message || ''));
      added++;
    } else {
      const res = await client.command([
        '/user-manager/user/add',
        '=name=' + username,
        '=password=' + password,
        '=shared-users=' + shared,
        '=comment=galaxy-card',
      ]);
      const trap = res.find((r) => r.type === '!trap');
      if (trap) {
        const msg = trap.attrs.message || '';
        if (msg.includes('already exists')) skipped++;
        else errors.push(username + ': ' + msg);
        continue;
      }
      const actRes = await client.command([
        '/user-manager/user-profile/add',
        '=user=' + username,
        '=profile=' + pname,
      ]);
      const actTrap = actRes.find((r) => r.type === '!trap');
      if (actTrap) errors.push(username + ' (تفعيل الباقة): ' + (actTrap.attrs?.message || ''));
      added++;
    }
  }

  return { added, skipped, errors, usermanVersion: ver };
}

/* ==================== FETCH USER MANAGER PROFILES (v6 + v7) ==================== */

function parseMikrotikDuration(val) {
  if (!val) return { days: 0, hours: 0 };
  const s = String(val).trim();
  let days = 0;
  let hours = 0;
  const wMatch = s.match(/(\d+)w/);
  if (wMatch) days += Number(wMatch[1]) * 7;
  const dMatch = s.match(/(\d+)d/);
  if (dMatch) days += Number(dMatch[1]);
  const hMatch = s.match(/(\d+)h/);
  if (hMatch) hours += Number(hMatch[1]);
  const clockMatch = s.match(/(\d+):(\d+):(\d+)/);
  if (clockMatch) {
    hours += Number(clockMatch[1]);
  }
  days += Math.floor(hours / 24);
  hours = hours % 24;
  return { days, hours };
}

function parseMikrotikDataLimit(val) {
  if (!val) return { limitVal: 0, limitUnit: 'UNLIMITED', limit: 'UNLIMITED' };
  const s = String(val).trim();
  if (!s || s === '0' || s.toLowerCase() === 'unlimited') {
    return { limitVal: 0, limitUnit: 'UNLIMITED', limit: 'UNLIMITED' };
  }
  let bytes = 0;
  if (/^\d+$/.test(s)) {
    bytes = Number(s);
  } else {
    const m = s.match(/^([\d.]+)\s*([kKmMgGtT])?/);
    if (m) {
      const n = Number(m[1]);
      const u = (m[2] || '').toUpperCase();
      if (u === 'K') bytes = n * 1024;
      else if (u === 'M') bytes = n * 1024 * 1024;
      else if (u === 'G') bytes = n * 1024 * 1024 * 1024;
      else if (u === 'T') bytes = n * 1024 * 1024 * 1024 * 1024;
      else bytes = n;
    }
  }
  if (bytes <= 0) return { limitVal: 0, limitUnit: 'UNLIMITED', limit: 'UNLIMITED' };
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1 && Number.isInteger(Math.round(gb * 100) / 100)) {
    const v = Math.round(gb * 100) / 100;
    return { limitVal: v, limitUnit: 'GB', limit: v + ' GB' };
  }
  const mb = Math.max(1, Math.round(bytes / (1024 * 1024)));
  return { limitVal: mb, limitUnit: 'MB', limit: mb + ' MB' };
}

function formatMikrotikRate(val) {
  if (!val) return '';
  const s = String(val).trim();
  if (!s || s === '0') return '';
  if (/[kKmMgG]$/.test(s)) return s;
  const bps = Number(s);
  if (!Number.isFinite(bps) || bps <= 0) return s;
  if (bps >= 1000000 && bps % 1000000 === 0) return (bps / 1000000) + 'M';
  if (bps >= 1024 * 1024 && bps % (1024 * 1024) === 0) return (bps / (1024 * 1024)) + 'M';
  if (bps >= 1000000) return Math.round(bps / 1000000) + 'M';
  return Math.max(1, Math.round(bps / 1000)) + 'k';
}

export async function fetchUserManProfiles(client) {
  const ver = await detectUserManVersion(client);
  const profCmd = ver === 6 ? ['/tool/user-manager/profile/print'] : ['/user-manager/profile/print'];
  const linkCmd = ver === 6 ? ['/tool/user-manager/profile/profile-limitation/print'] : ['/user-manager/profile-limitation/print'];
  const limCmd = ver === 6 ? ['/tool/user-manager/profile/limitation/print'] : ['/user-manager/limitation/print'];

  const profRes = await client.command(profCmd);
  const linkRes = await client.command(linkCmd).catch(() => []);
  const limRes = await client.command(limCmd).catch(() => []);

  const limByName = {};
  for (const r of limRes) {
    if (r.type === '!re' && r.attrs?.name) {
      limByName[r.attrs.name] = r.attrs;
    }
  }

  const limsByProfile = {};
  for (const r of linkRes) {
    if (r.type === '!re' && r.attrs?.profile && r.attrs?.limitation) {
      if (!limsByProfile[r.attrs.profile]) limsByProfile[r.attrs.profile] = [];
      limsByProfile[r.attrs.profile].push(r.attrs.limitation);
    }
  }

  const profiles = [];
  for (const r of profRes) {
    if (r.type !== '!re' || !r.attrs?.name) continue;
    const a = r.attrs;
    const linkedNames = limsByProfile[a.name] || [];
    const lim = linkedNames.map((n) => limByName[n]).find(Boolean) || {};

    const dur = parseMikrotikDuration(lim['uptime-limit'] || a.validity || '');
    const data = parseMikrotikDataLimit(lim['transfer-limit'] || '');
    const rx = formatMikrotikRate(lim['rate-limit-rx'] || '');
    const tx = formatMikrotikRate(lim['rate-limit-tx'] || '');
    const speed = (rx || tx) ? `${rx || tx}/${tx || rx}` : 'Unlimited';

    profiles.push({
      name: a.name,
      system: 'UserMan',
      price: Number(a.price) || 0,
      days: dur.days,
      hours: dur.hours,
      limitVal: data.limitVal,
      limitUnit: data.limitUnit,
      limit: data.limit,
      speed,
      shared: Math.max(1, Number(a['override-shared-users']) || 1),
      source: 'userman-v' + ver,
    });
  }

  return { profiles, version: ver };
}

/* ==================== LIVE TELEMETRY & SESSIONS ==================== */

export async function fetchSystemTelemetry(client) {
  const resArr = await client.command(['/system/resource/print']).catch(() => []);
  const healthArr = await client.command(['/system/health/print']).catch(() => []);
  const ifArr = await client.command(['/interface/print']).catch(() => []);
  const hsActiveArr = await client.command(['/ip/hotspot/active/print']).catch(() => []);

  let umActiveArr = await client.command(['/tool/user-manager/session/print', '?active=yes']).catch(() => []);
  const umTrap = umActiveArr.find((r) => r.type === '!trap');
  if (umTrap) {
    umActiveArr = await client.command(['/user-manager/session/print', '?active=yes']).catch(() => []);
  }

  const resAttrs = resArr.find((r) => r.type === '!re')?.attrs || {};
  const healthAttrs = {};
  for (const r of healthArr) {
    if (r.type !== '!re') continue;
    if (r.attrs?.name && r.attrs?.value !== undefined) {
      healthAttrs[r.attrs.name] = r.attrs.value;
    } else {
      Object.assign(healthAttrs, r.attrs);
    }
  }

  const interfaces = ifArr
    .filter((r) => r.type === '!re')
    .map((r) => ({
      id: r.attrs['.id'] || '',
      name: r.attrs.name || '',
      type: r.attrs.type || '',
      running: r.attrs.running === 'true',
      disabled: r.attrs.disabled === 'true',
      rxByte: Number(r.attrs['rx-byte']) || 0,
      txByte: Number(r.attrs['tx-byte']) || 0,
      comment: r.attrs.comment || '',
    }));

  const hotspotActive = hsActiveArr
    .filter((r) => r.type === '!re')
    .map((r) => ({
      id: r.attrs['.id'] || '',
      source: 'hotspot',
      user: r.attrs.user || '',
      address: r.attrs.address || '',
      mac: r.attrs['mac-address'] || '',
      uptime: r.attrs.uptime || '',
      timeLeft: r.attrs['session-time-left'] || '',
      bytesIn: Number(r.attrs['bytes-in']) || 0,
      bytesOut: Number(r.attrs['bytes-out']) || 0,
    }));

  const usermanActive = umActiveArr
    .filter((r) => r.type === '!re')
    .map((r) => ({
      id: r.attrs['.id'] || '',
      source: 'userman',
      user: r.attrs.user || r.attrs.username || '',
      address: r.attrs['user-ip'] || r.attrs['calling-station-id'] || '',
      uptime: r.attrs.uptime || '',
      bytesIn: Number(r.attrs.download || r.attrs['bytes-in']) || 0,
      bytesOut: Number(r.attrs.upload || r.attrs['bytes-out']) || 0,
    }));

  return {
    resource: {
      cpuLoad: Number(resAttrs['cpu-load']) || 0,
      cpuCount: Number(resAttrs['cpu-count']) || 1,
      cpuFreq: Number(resAttrs['cpu-frequency']) || 0,
      freeMemory: Number(resAttrs['free-memory']) || 0,
      totalMemory: Number(resAttrs['total-memory']) || 0,
      freeHdd: Number(resAttrs['free-hdd-space']) || 0,
      totalHdd: Number(resAttrs['total-hdd-space']) || 0,
      uptime: resAttrs.uptime || '0s',
      version: resAttrs.version || '',
      boardName: resAttrs['board-name'] || '',
    },
    health: {
      temperature: healthAttrs.temperature || healthAttrs['cpu-temperature'] || '',
      voltage: healthAttrs.voltage || '',
    },
    interfaces,
    hotspotActive,
    usermanActive,
  };
}

export async function disconnectActiveSession(client, { id, source = 'hotspot' }) {
  if (!id) throw new Error('معرّف الجلسة مطلوب');
  if (source === 'userman') {
    const res6 = await client.command(['/tool/user-manager/session/close-session', '=.id=' + id]);
    const trap6 = res6.find((r) => r.type === '!trap');
    if (trap6 && String(trap6.attrs?.message || '').includes('no such command')) {
      checkTrap(await client.command(['/user-manager/session/remove', '=.id=' + id]), 'فصل جلسة UserMan');
    } else {
      checkTrap(res6, 'فصل جلسة UserMan');
    }
    return { ok: true };
  }
  checkTrap(await client.command(['/ip/hotspot/active/remove', '=.id=' + id]), 'فصل جلسة Hotspot');
  return { ok: true };
}

/* ==================== FETCH VOUCHERS STATUS ==================== */

export async function fetchMikrotikVouchers(client) {
  const hsArr = await client.command(['/ip/hotspot/user/print']).catch(() => []);
  let umArr = await client.command(['/tool/user-manager/user/print']).catch(() => []);
  let umVer = 6;
  const umTrap = umArr.find((r) => r.type === '!trap');
  if (umTrap) {
    umArr = await client.command(['/user-manager/user/print']).catch(() => []);
    umVer = 7;
  }

  const list = [];
  for (const r of hsArr) {
    if (r.type !== '!re' || !r.attrs?.name) continue;
    if (r.attrs.name === 'default-trial') continue;
    const uptime = r.attrs.uptime || '0s';
    const bytesIn = Number(r.attrs['bytes-in']) || 0;
    const bytesOut = Number(r.attrs['bytes-out']) || 0;
    const disabled = r.attrs.disabled === 'true';
    const used = (uptime && uptime !== '0s') || bytesIn > 0 || bytesOut > 0;
    list.push({
      username: r.attrs.name,
      password: r.attrs.password || '',
      profile: r.attrs.profile || '',
      status: disabled ? 'expired' : (used ? 'used' : 'available'),
      uptime,
      bytesTotal: bytesIn + bytesOut,
      source: 'hotspot',
    });
  }

  for (const r of umArr) {
    if (r.type !== '!re') continue;
    const uname = r.attrs?.username || r.attrs?.name;
    if (!uname) continue;
    const uptime = r.attrs['uptime-used'] || r.attrs.uptime || '0s';
    const bytesIn = Number(r.attrs['download-used'] || r.attrs.download) || 0;
    const bytesOut = Number(r.attrs['upload-used'] || r.attrs.upload) || 0;
    const disabled = r.attrs.disabled === 'true';
    const used = (uptime && uptime !== '0s') || bytesIn > 0 || bytesOut > 0;
    list.push({
      username: uname,
      password: r.attrs.password || '',
      profile: r.attrs['actual-profile'] || r.attrs.profile || '',
      status: disabled ? 'expired' : (used ? 'used' : 'available'),
      uptime,
      bytesTotal: bytesIn + bytesOut,
      source: 'userman-v' + umVer,
    });
  }

  return { vouchers: list };
}

export async function fetchRouterLogs(client, limit = 60) {
  const res = await client.command(['/log/print']).catch(() => []);
  const rows = res
    .filter((r) => r.type === '!re')
    .slice(-limit)
    .map((r) => ({
      time: r.attrs.time || '',
      topics: r.attrs.topics || 'system',
      message: r.attrs.message || '',
    }));
  return { logs: rows };
}

/* ==================== FULL USER MANAGER SUITE (v6 + v7) ==================== */

function mapAttrs(arr) {
  return (arr || []).filter((r) => r.type === '!re').map((r) => ({ id: r.attrs['.id'] || '', ...r.attrs }));
}

export async function fetchUserManFull(client) {
  const ver = await detectUserManVersion(client);
  const is6 = ver === 6;

  const usersRaw = mapAttrs(await client.command([is6 ? '/tool/user-manager/user/print' : '/user-manager/user/print']).catch(() => []));
  const profsRaw = mapAttrs(await client.command([is6 ? '/tool/user-manager/profile/print' : '/user-manager/profile/print']).catch(() => []));
  const limsRaw = mapAttrs(await client.command([is6 ? '/tool/user-manager/profile/limitation/print' : '/user-manager/limitation/print']).catch(() => []));
  const linksRaw = mapAttrs(await client.command([is6 ? '/tool/user-manager/profile/profile-limitation/print' : '/user-manager/profile-limitation/print']).catch(() => []));
  const sessionsRaw = mapAttrs(await client.command([is6 ? '/tool/user-manager/session/print' : '/user-manager/session/print']).catch(() => []));
  const paymentsRaw = is6
    ? mapAttrs(await client.command(['/tool/user-manager/payment/print']).catch(() => []))
    : [];

  const users = usersRaw.map((u) => {
    const uname = u.username || u.name || '';
    const uptime = u['uptime-used'] || '0s';
    const dl = Number(u['download-used'] || 0);
    const ul = Number(u['upload-used'] || 0);
    const disabled = u.disabled === 'true';
    const prof = u['actual-profile'] || u.profile || '';
    const used = (uptime && uptime !== '0s') || dl > 0 || ul > 0;
    const expired = disabled || prof === 'none';
    return {
      id: u.id,
      username: uname,
      password: u.password || '',
      profile: prof || '—',
      customer: u.customer || 'admin',
      sharedUsers: u['shared-users'] || '1',
      uptime,
      dl,
      ul,
      totalBytes: dl + ul,
      disabled,
      comment: u.comment || '',
      status: disabled ? 'disabled' : (expired ? 'expired' : (used ? 'used' : 'available')),
    };
  });

  const limByName = {};
  limsRaw.forEach((l) => { if (l.name) limByName[l.name] = l; });
  const linkByProf = {};
  linksRaw.forEach((lk) => {
    if (lk.profile && lk.limitation) {
      if (!linkByProf[lk.profile]) linkByProf[lk.profile] = [];
      linkByProf[lk.profile].push(lk.limitation);
    }
  });

  const profiles = profsRaw.map((p) => {
    const limNames = linkByProf[p.name] || [];
    const lim = limNames.map((n) => limByName[n]).find(Boolean) || {};
    const dur = parseMikrotikDuration(lim['uptime-limit'] || p.validity || '');
    const data = parseMikrotikDataLimit(lim['transfer-limit'] || '');
    const rxFmt = formatMikrotikRate(lim['rate-limit-rx'] || '');
    const txFmt = formatMikrotikRate(lim['rate-limit-tx'] || '');
    const speed = (rxFmt || txFmt) ? `${rxFmt || txFmt}/${txFmt || rxFmt}` : 'Unlimited';
    return {
      id: p.id,
      name: p.name || '',
      system: 'UserMan',
      price: Number(p.price) || 0,
      validity: p.validity || '—',
      days: dur.days,
      hours: dur.hours,
      limitVal: data.limitVal,
      limitUnit: data.limitUnit,
      limit: data.limit,
      speed,
      shared: Math.max(1, Number(p['override-shared-users']) || 1),
      uptimeLimit: lim['uptime-limit'] || '—',
      transferLimit: lim['transfer-limit'] || '—',
      rx: rxFmt || lim['rate-limit-rx'] || '—',
      tx: txFmt || lim['rate-limit-tx'] || '—',
    };
  });

  const sessions = sessionsRaw.slice(-200).reverse().map((s) => ({
    id: s.id,
    user: s.user || s.username || '',
    ip: s['user-ip'] || s['calling-station-id'] || '',
    fromTime: s['from-time'] || s['started'] || '',
    tillTime: s['till-time'] || s['ended'] || '',
    uptime: s.uptime || '0s',
    dl: Number(s.download || 0),
    ul: Number(s.upload || 0),
    active: s.active === 'true' || s.active === 'yes',
  }));

  const payments = paymentsRaw.slice(-150).reverse().map((p) => ({
    id: p.id,
    user: p.user || '',
    price: Number(p.price) || 0,
    method: p.method || '—',
    date: p['trans-start'] || p.date || '',
    result: p['result-msg'] || p.status || 'ok',
  }));

  const totalDl = sessionsRaw.reduce((s, x) => s + (Number(x.download) || 0), 0);
  const totalUl = sessionsRaw.reduce((s, x) => s + (Number(x.upload) || 0), 0);
  const totalRevenue = payments.reduce((s, p) => s + p.price, 0);

  return {
    version: ver,
    users,
    profiles,
    limitations: limsRaw,
    sessions,
    payments,
    summary: {
      totalUsers: users.length,
      availableUsers: users.filter((u) => u.status === 'available').length,
      usedUsers: users.filter((u) => u.status === 'used').length,
      expiredUsers: users.filter((u) => u.status === 'expired' || u.status === 'disabled').length,
      totalSessions: sessionsRaw.length,
      activeSessions: sessionsRaw.filter((s) => s.active === 'true' || s.active === 'yes').length,
      totalDl,
      totalUl,
      totalRevenue,
    },
  };
}

export async function userManAction(client, { action, id, username, profile, password, sharedUsers, comment, customer = 'admin' }) {
  const ver = await detectUserManVersion(client);
  const is6 = ver === 6;

  if (action === 'toggle') {
    const p = is6 ? '/tool/user-manager/user/' : '/user-manager/user/';
    const cur = mapAttrs(await client.command([p + 'print', '?.id=' + id]));
    const isDisabled = cur[0]?.disabled === 'true';
    checkTrap(await client.command([p + (isDisabled ? 'enable' : 'disable'), '=.id=' + id]), 'تغيير حالة اليوزر');
    return { ok: true };
  }

  if (action === 'reset') {
    if (is6) {
      checkTrap(await client.command(['/tool/user-manager/user/reset-counters', '=.id=' + id]), 'تصفير العدادات');
    } else {
      checkTrap(await client.command(['/user-manager/user/set', '=.id=' + id, '=uptime-used=0s', '=download-used=0', '=upload-used=0']), 'تصفير العدادات');
    }
    return { ok: true };
  }

  if (action === 'renew') {
    if (!profile) throw new Error('اختر الباقة أولاً');
    if (is6) {
      checkTrap(await client.command([
        '/tool/user-manager/user/create-and-activate-profile',
        '=numbers=' + (username || id),
        '=customer=' + customer,
        '=profile=' + profile,
      ]), 'تجديد / إضافة رصيد للكرت');
    } else {
      checkTrap(await client.command([
        '/user-manager/user-profile/add',
        '=user=' + (username || id),
        '=profile=' + profile,
      ]), 'تجديد / إضافة رصيد للكرت');
    }
    return { ok: true };
  }

  if (action === 'edit') {
    const cmd = [is6 ? '/tool/user-manager/user/set' : '/user-manager/user/set', '=.id=' + id];
    if (password !== undefined) cmd.push('=password=' + password);
    if (sharedUsers !== undefined) cmd.push('=shared-users=' + String(sharedUsers));
    if (comment !== undefined) cmd.push('=comment=' + comment);
    checkTrap(await client.command(cmd), 'تعديل بيانات اليوزر');
    return { ok: true };
  }

  if (action === 'delete') {
    const p = is6 ? '/tool/user-manager/user/remove' : '/user-manager/user/remove';
    checkTrap(await client.command([p, '=.id=' + id]), 'حذف اليوزر');
    return { ok: true };
  }

  if (action === 'close-session') {
    if (is6) checkTrap(await client.command(['/tool/user-manager/session/close-session', '=.id=' + id]), 'إغلاق الجلسة');
    else checkTrap(await client.command(['/user-manager/session/remove', '=.id=' + id]), 'حذف الجلسة');
    return { ok: true };
  }

  if (action === 'cleanup-expired') {
    const p = is6 ? '/tool/user-manager/user/' : '/user-manager/user/';
    const users = mapAttrs(await client.command([p + 'print']));
    let removed = 0;
    for (const u of users) {
      if (u.disabled === 'true' || u['actual-profile'] === 'none') {
        await client.command([p + 'remove', '=.id=' + u.id]).catch(() => {});
        removed++;
      }
    }
    return { ok: true, removed };
  }

  if (action === 'cleanup-sessions') {
    const p = is6 ? '/tool/user-manager/session/' : '/user-manager/session/';
    const sess = mapAttrs(await client.command([p + 'print']));
    let removed = 0;
    for (const s of sess) {
      if (s.active !== 'true' && s.active !== 'yes') {
        await client.command([p + 'remove', '=.id=' + s.id]).catch(() => {});
        removed++;
        if (removed >= 300) break;
      }
    }
    return { ok: true, removed };
  }

  throw new Error('إجراء غير معروف: ' + action);
}

/* ==================== FULL HOTSPOT SUITE ==================== */

export async function fetchHotspotFull(client) {
  const servers = mapAttrs(await client.command(['/ip/hotspot/print']).catch(() => []));
  const serverProfiles = mapAttrs(await client.command(['/ip/hotspot/profile/print']).catch(() => []));
  const users = mapAttrs(await client.command(['/ip/hotspot/user/print']).catch(() => [])).filter((u) => u.name !== 'default-trial');
  const userProfiles = mapAttrs(await client.command(['/ip/hotspot/user/profile/print']).catch(() => []));
  const active = mapAttrs(await client.command(['/ip/hotspot/active/print']).catch(() => []));
  const hosts = mapAttrs(await client.command(['/ip/hotspot/host/print']).catch(() => []));
  const bindings = mapAttrs(await client.command(['/ip/hotspot/ip-binding/print']).catch(() => []));
  const cookies = mapAttrs(await client.command(['/ip/hotspot/cookie/print']).catch(() => []));

  return { servers, serverProfiles, users, userProfiles, active, hosts, bindings, cookies };
}

export async function hotspotAction(client, { action, id, data = {} }) {
  if (action === 'kick-active') {
    checkTrap(await client.command(['/ip/hotspot/active/remove', '=.id=' + id]), 'فصل المتصل');
    return { ok: true };
  }
  if (action === 'toggle-user') {
    const cur = mapAttrs(await client.command(['/ip/hotspot/user/print', '?.id=' + id]));
    const isDis = cur[0]?.disabled === 'true';
    checkTrap(await client.command(['/ip/hotspot/user/' + (isDis ? 'enable' : 'disable'), '=.id=' + id]), 'تغيير حالة اليوزر');
    return { ok: true };
  }
  if (action === 'reset-user') {
    checkTrap(await client.command(['/ip/hotspot/user/reset-counters', '=.id=' + id]), 'تصفير عدادات اليوزر');
    return { ok: true };
  }
  if (action === 'edit-user-profile') {
    const cmd = ['/ip/hotspot/user/profile/set', '=.id=' + id];
    if (data.shared !== undefined && String(data.shared).trim() !== '') cmd.push('=shared-users=' + String(data.shared).trim());
    if (data.rate !== undefined) cmd.push('=rate-limit=' + String(data.rate).trim());
    if (data.session !== undefined && String(data.session).trim() !== '') cmd.push('=session-timeout=' + String(data.session).trim());
    if (data.keepalive !== undefined && String(data.keepalive).trim() !== '') cmd.push('=keepalive-timeout=' + String(data.keepalive).trim());
    checkTrap(await client.command(cmd), 'تعديل بروفايل الهوتسبوت');
    return { ok: true };
  }
  if (action === 'edit-user') {
    const cmd = ['/ip/hotspot/user/set', '=.id=' + id];
    if (data.password !== undefined) cmd.push('=password=' + data.password);
    if (data.profile) cmd.push('=profile=' + data.profile);
    if (data.comment !== undefined) cmd.push('=comment=' + data.comment);
    checkTrap(await client.command(cmd), 'تعديل يوزر الهوتسبوت');
    return { ok: true };
  }
  if (action === 'delete-user') {
    checkTrap(await client.command(['/ip/hotspot/user/remove', '=.id=' + id]), 'حذف يوزر الهوتسبوت');
    return { ok: true };
  }
  if (action === 'add-binding') {
    const cmd = ['/ip/hotspot/ip-binding/add', '=type=' + (data.type || 'bypassed')];
    if (data.mac) cmd.push('=mac-address=' + data.mac);
    if (data.address) cmd.push('=address=' + data.address);
    if (data.comment) cmd.push('=comment=' + data.comment);
    checkTrap(await client.command(cmd), 'إضافة IP Binding');
    return { ok: true };
  }
  if (action === 'delete-binding') {
    checkTrap(await client.command(['/ip/hotspot/ip-binding/remove', '=.id=' + id]), 'حذف Binding');
    return { ok: true };
  }
  if (action === 'delete-host') {
    checkTrap(await client.command(['/ip/hotspot/host/remove', '=.id=' + id]), 'حذف Host');
    return { ok: true };
  }
  if (action === 'delete-cookie') {
    checkTrap(await client.command(['/ip/hotspot/cookie/remove', '=.id=' + id]), 'حذف Cookie');
    return { ok: true };
  }
  if (action === 'cleanup-expired-users') {
    const users = mapAttrs(await client.command(['/ip/hotspot/user/print']));
    let removed = 0;
    for (const u of users) {
      if (u.name !== 'default-trial' && u.disabled === 'true') {
        await client.command(['/ip/hotspot/user/remove', '=.id=' + u.id]).catch(() => {});
        removed++;
      }
    }
    return { ok: true, removed };
  }
  throw new Error('إجراء هوتسبوت غير معروف: ' + action);
}

/* ==================== NETWORK SECURITY, NEIGHBORS & CoA ==================== */

export async function fetchNetworkSecurity(client) {
  const neighborsRaw = mapAttrs(await client.command(['/ip/neighbor/print']).catch(() => []));
  const alertsRaw = mapAttrs(await client.command(['/ip/dhcp-server/alert/print']).catch(() => []));
  const ifRaw = mapAttrs(await client.command(['/interface/print']).catch(() => []));
  const radInRaw = mapAttrs(await client.command(['/radius/incoming/print']).catch(() => []));
  const radRaw = mapAttrs(await client.command(['/radius/print']).catch(() => []));
  const hsProfRaw = mapAttrs(await client.command(['/ip/hotspot/profile/print']).catch(() => []));

  const neighbors = neighborsRaw.map((n) => ({
    id: n.id,
    identity: n.identity || 'جهاز غير معروف',
    address: n.address || n.address4 || '',
    mac: n['mac-address'] || '',
    interface: n.interface || '',
    platform: n.platform || '',
    board: n.board || '',
    version: n.version || '',
    uptime: n.uptime || '',
  }));

  const dhcpAlerts = alertsRaw.map((a) => ({
    id: a.id,
    interface: a.interface || '',
    validServer: a['valid-server'] || '',
    unknownServer: a['unknown-server'] || '',
    disabled: a.disabled === 'true',
    comment: a.comment || '',
  }));

  const interfaces = ifRaw
    .filter((i) => i.type === 'bridge' || i.type === 'ether' || i.type === 'vlan' || i.type === 'wlan')
    .map((i) => i.name)
    .filter(Boolean);

  const radIn = radInRaw[0] || {};
  const coa = {
    accept: radIn.accept === 'true',
    port: Number(radIn.port) || 3799,
    radiusCount: radRaw.length,
    radiusServices: radRaw.map((r) => r.service).filter(Boolean).join(', '),
    interimUpdate: hsProfRaw[0]?.['radius-interim-update'] || 'غير محدد',
    hotspotProfiles: hsProfRaw.map((p) => ({
      id: p.id,
      name: p.name,
      useRadius: p['use-radius'] === 'true',
      interim: p['radius-interim-update'] || 'none',
    })),
  };

  return { neighbors, dhcpAlerts, interfaces, coa };
}

export async function addDhcpAlert(client, { iface, validServer = '' }) {
  if (!iface) throw new Error('اختر المنفذ أولاً');
  const cmd = [
    '/ip/dhcp-server/alert/add',
    '=interface=' + iface,
    '=alert-timeout=5m',
    '=comment=GS-CARD-Guard',
  ];
  if (validServer) cmd.push('=valid-server=' + validServer);
  checkTrap(await client.command(cmd), 'تفعيل كاشف DHCP الدخيل');
  return { ok: true };
}

export async function removeDhcpAlert(client, { id }) {
  if (!id) throw new Error('معرف المراقب مطلوب');
  checkTrap(await client.command(['/ip/dhcp-server/alert/remove', '=.id=' + id]), 'حذف مراقب DHCP');
  return { ok: true };
}

export async function enableCoa(client, { interim = '5m' } = {}) {
  checkTrap(await client.command(['/radius/incoming/set', '=accept=yes', '=port=3799']), 'تفعيل Radius Incoming (3799)');
  const hsProfs = mapAttrs(await client.command(['/ip/hotspot/profile/print']).catch(() => []));
  for (const p of hsProfs) {
    if (!p.id) continue;
    await client.command([
      '/ip/hotspot/profile/set',
      '=.id=' + p.id,
      '=use-radius=yes',
      '=radius-interim-update=' + interim,
    ]).catch(() => {});
  }
  return { ok: true, message: 'تم تفعيل CoA ومنفذ 3799 و interim-update بنجاح' };
}
