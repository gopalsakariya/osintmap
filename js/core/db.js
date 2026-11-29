/* ==========================================================================
   YUDDHNITI ENTERPRISE — PERSISTENCE LAYER (v3)
   IndexedDB (Intel Snapshot + Geocode Cache) & LocalStorage (Cases/Rules/Config)
   ========================================================================== */

const IDB_NAME = 'YuddhnitiEnterpriseDB';
const IDB_VERSION = 2;
const SNAPSHOT_STORE = 'snapshots';
const GEO_STORE = 'geocode_cache';
const SNAPSHOT_KEY = 'cloudflare_intel_latest';

export const KEYS = {
  settings: 'yn_ent_settings_v1',
  cases: 'yn_ent_cases_v1',
  rules: 'yn_ent_rules_v1',
  alerts: 'yn_ent_alerts_v1',
  archiveHistory: 'yn_ent_archive_hist_v1',
  mapPrefs: 'yn_ent_map_prefs_v1'
};

export const DEFAULT_SETTINGS = {
  workerUrl: 'https://osint-aggregator.sakariyag50.workers.dev/',
  refreshMinutes: 5,
  autoSync: true,
  theme: 'dark',
  desktopNotify: false,
  audioAlert: true,
  sidebarCollapsed: false,
  localAnalysis: true,
  liveGeoFallback: true,
  compoundCorrelate: true,
  neuralAIEnabled: false,
  // Optional Free-Registration / External Integration Keys
  firmsKey: '9a045820a50308c73271b371e4261a18',
  reliefWebAppName: '',
  abuseChAuthKey: '',
  corsProxyUrl: ''
};

// --- IndexedDB ---
function openIDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return resolve(null);
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) db.createObjectStore(SNAPSHOT_STORE);
      if (!db.objectStoreNames.contains(GEO_STORE)) db.createObjectStore(GEO_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function readSnapshot() {
  try {
    const db = await openIDB();
    if (!db) return null;
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
      const req = tx.objectStore(SNAPSHOT_STORE).get(SNAPSHOT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function replaceSnapshot(items) {
  const savedAt = Date.now();
  try {
    const db = await openIDB();
    if (!db) return savedAt;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      const store = tx.objectStore(SNAPSHOT_STORE);
      store.clear();
      store.put({ savedAt, count: items.length, items }, SNAPSHOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB replaceSnapshot warning:', err);
  }
  return savedAt;
}

export async function purgeSnapshot() {
  try {
    const db = await openIDB();
    if (!db) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      tx.objectStore(SNAPSHOT_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

// --- Persistent Geocode Cache ---
export async function getAllGeoCache() {
  try {
    const db = await openIDB();
    if (!db) return new Map();
    return await new Promise((resolve) => {
      const out = new Map();
      const tx = db.transaction(GEO_STORE, 'readonly');
      const req = tx.objectStore(GEO_STORE).openCursor();
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          out.set(cursor.key, cursor.value);
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => resolve(out);
    });
  } catch {
    return new Map();
  }
}

export async function putGeoCache(key, value) {
  try {
    const db = await openIDB();
    if (!db) return;
    await new Promise((resolve) => {
      const tx = db.transaction(GEO_STORE, 'readwrite');
      tx.objectStore(GEO_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

// --- Structured JSON Stores ---
function getJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function setJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...getJSON(KEYS.settings, {}) };
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  setJSON(KEYS.settings, next);
  return next;
}

// --- Case Management Store ---
export function getCases() {
  return getJSON(KEYS.cases, []);
}

export function saveCases(list) {
  setJSON(KEYS.cases, list);
}

export function createCase({ title, priority = 'P2', status = 'ACTIVE', lead = 'Analyst', summary = '', tags = [] }) {
  const list = getCases();
  const c = {
    id: `CASE-${Date.now().toString(36).toUpperCase()}`,
    title: title.trim() || 'Untitled Investigation',
    priority,
    status,
    lead,
    summary,
    tags,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    items: [],
    notes: [],
    iocs: []
  };
  list.unshift(c);
  saveCases(list);
  return c;
}

export function pinIntelToCase(caseId, intelItem) {
  const list = getCases();
  const target = list.find((c) => c.id === caseId);
  if (!target) return false;
  if (!target.items.some((x) => x.id === intelItem.id)) {
    target.items.unshift({
      id: intelItem.id,
      title: intelItem.title,
      source: intelItem.source,
      time: intelItem.time,
      displayDate: intelItem.displayDate,
      loc: intelItem.loc,
      catLabel: intelItem.catLabel,
      threat: intelItem.threat_analysis?.score ?? null,
      link: intelItem.link,
      desc: intelItem.desc,
      pinnedAt: Date.now()
    });
    target.updatedAt = Date.now();
    saveCases(list);
  }
  return true;
}

// --- Watchlist Alert Rules & Triggered Inbox ---
export function getRules() {
  const existing = getJSON(KEYS.rules, null);
  if (Array.isArray(existing)) return existing;
  const starter = [
    {
      id: 'RULE-CRIT-01',
      name: 'Critical Kinetic & Escalation Monitor',
      keywords: '',
      location: '',
      minThreat: 78,
      verifiedOnly: false,
      enabled: true,
      createdAt: Date.now()
    },
    {
      id: 'RULE-IND-02',
      name: 'India & South Asia Strategic Watchlist',
      keywords: 'india, delhi, mumbai, kashmir, ladakh, gujarat, border, pakistan, china',
      location: '',
      minThreat: 0,
      verifiedOnly: false,
      enabled: true,
      createdAt: Date.now()
    }
  ];
  setJSON(KEYS.rules, starter);
  return starter;
}

export function saveRules(rules) {
  setJSON(KEYS.rules, rules);
}

export function getAlerts() {
  return getJSON(KEYS.alerts, []);
}

export function saveAlerts(alerts) {
  setJSON(KEYS.alerts, alerts.slice(0, 400));
}

export function exportWorkspaceBackup() {
  return {
    product: 'Yuddhniti Enterprise OSINT Suite',
    exportedAt: new Date().toISOString(),
    settings: getSettings(),
    cases: getCases(),
    rules: getRules(),
    alerts: getAlerts()
  };
}

export function importWorkspaceBackup(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('Invalid backup file');
  if (payload.settings) saveSettings(payload.settings);
  if (Array.isArray(payload.cases)) saveCases(payload.cases);
  if (Array.isArray(payload.rules)) saveRules(payload.rules);
  if (Array.isArray(payload.alerts)) saveAlerts(payload.alerts);
}