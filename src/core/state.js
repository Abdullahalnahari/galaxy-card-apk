/**
 * مخزن حالة مركزي بسيط (Reactive Store)
 * @module core/state
 */

/**
 * @typedef {Object} StoreListener
 * @property {(payload: {key: string, value: any, old: any}) => void} fn
 */

function createStore(initial = {}) {
  let state = { ...initial };
  /** @type {Set<Function>} */
  const listeners = new Set();

  function notify(key, value, old) {
    for (const fn of listeners) {
      try {
        fn({ key, value, old });
      } catch (err) {
        console.error('[state] listener error:', err);
      }
    }
  }

  return {
    /** @returns {any} */
    get(key) {
      return key ? state[key] : { ...state };
    },

    set(key, value) {
      const old = state[key];
      if (old === value) return;
      state[key] = value;
      notify(key, value, old);
    },

    /** دمج جزئي */
    patch(partial) {
      const prev = { ...state };
      Object.assign(state, partial);
      for (const [k, v] of Object.entries(partial)) {
        if (prev[k] !== v) notify(k, v, prev[k]);
      }
    },

    /** @param {StoreListener['fn']} fn */
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    reset() {
      state = {};
      notify('*', {}, null);
    },
  };
}

/** الحالة الافتراضية للتطبيق */
export const state = createStore({
  // عرض
  theme: 'dark',
  activeTab: 'overview',
  bootStage: 'idle', // idle | splash | auth | login | dashboard

  // اتصال
  router: {
    connected: false,
    name: 'Main-Core',
    host: '172.16.0.1',
    protocol: 'api',
    port: 8728,
    version: 'v6',
    user: 'admin',
    pass: '',
    customer: 'admin',
    module: 'both',
    isDemo: false,
  },

  // ترخيص
  license: {
    active: false,
    deviceId: '',
    mikrotikSerial: '',
    plan: '',
    expiresAt: null,
  },

  // بيانات
  profiles: [],
  batches: [],
  activeBatchId: null,
  distributors: [],

  // ضوابط
  liveEnabled: true,
  isLoading: false,
});

export default state;
