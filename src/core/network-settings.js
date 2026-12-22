const SETTINGS_KEY = 'gx_network_settings_v1';

export function getDefaultNetworkSettings() {
  return {
    networkName: 'جلاكسي نت',
    supportPhone: '783303489',
    whatsappPhone: '783303489',
    dnsName: 'g.net',
    loginWelcome: 'أهلاً بك في شبكة جلاكسي نت',
    autoBackupEnabled: true,
    backupIntervalHours: 5,
    maintenanceTime: '03:00',
    lastBackupAt: null,
    tiers: [
      { id: 't_100', name: '100 ريال', faceValue: 100, distributorPrice: 98, clientPrice: 100, prefix: 'A' },
      { id: 't_200', name: '200 ريال', faceValue: 200, distributorPrice: 196, clientPrice: 200, prefix: 'B' },
      { id: 't_500', name: '500 ريال', faceValue: 500, distributorPrice: 490, clientPrice: 500, prefix: 'C' },
    ],
    instantRecharge: {
      enabled: false,
      whatsappKeyword: 'كرت',
      autoLogin: true,
      vpsUrl: '',
    },
    commissions: {
      distributorPct: 2,
      agentPct: 8,
      clientPct: 0,
      groceryPct: 5,
    },
    wallet: {
      enabled: true,
      allowTransfer: true,
      allowBuyFromWallet: true,
      allowAgentTopup: true,
      clientTopupBonusPct: 5,
      agentTopupBonusPct: 5,
      printedCardCashback: {
        't_100': 0,
        't_200': 0,
        't_500': 0,
      },
    },
    loyalty: {
      enabled: true,
      cardsRequired: 10,
      rewardDesc: 'كرت مجاني من الفئة الأكثر استخداماً',
      autoGrant: true,
    },
    wizardCompleted: false,
    completedSteps: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadNetworkSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return getDefaultNetworkSettings();
    const parsed = JSON.parse(raw);
    const def = getDefaultNetworkSettings();
    return {
      ...def,
      ...parsed,
      instantRecharge: { ...def.instantRecharge, ...(parsed.instantRecharge || {}) },
      commissions: { ...def.commissions, ...(parsed.commissions || {}) },
      wallet: {
        ...def.wallet,
        ...(parsed.wallet || {}),
        printedCardCashback: {
          ...def.wallet.printedCardCashback,
          ...((parsed.wallet && parsed.wallet.printedCardCashback) || {}),
        },
      },
      loyalty: { ...def.loyalty, ...(parsed.loyalty || {}) },
      tiers: Array.isArray(parsed.tiers) && parsed.tiers.length > 0 ? parsed.tiers : def.tiers,
      completedSteps: Array.isArray(parsed.completedSteps) ? parsed.completedSteps : [],
    };
  } catch {
    return getDefaultNetworkSettings();
  }
}

export function saveNetworkSettings(settings) {
  const next = {
    ...settings,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export function calcTierPricing(faceValue, commissions = {}) {
  const val = Number(faceValue) || 0;
  const distPct = Number(commissions.distributorPct) || 0;
  const agentPct = Number(commissions.agentPct) || 0;
  const groceryPct = Number(commissions.groceryPct) || 0;
  const clientPct = Number(commissions.clientPct) || 0;

  const round2 = (n) => Math.max(0, Math.round(n * 100) / 100);
  return {
    faceValue: val,
    distributor: round2(val * (1 - distPct / 100)),
    agent: round2(val * (1 - agentPct / 100)),
    grocery: round2(val * (1 - groceryPct / 100)),
    client: round2(val * (1 - clientPct / 100)),
  };
}

export function exportSettingsJson(settings) {
  const payload = JSON.stringify(
    {
      app: 'Galaxy Card',
      type: 'network-settings-backup',
      exportedAt: new Date().toISOString(),
      settings,
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `galaxy-settings-${Date.now()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
