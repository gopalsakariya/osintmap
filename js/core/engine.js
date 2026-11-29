/* ==========================================================================
   YUDDHNITI ENTERPRISE — SHARED CORE ENGINE (v3.1)
   Cloudflare 5-Min Sync · Local NLP + WRI/Cables/KEV · MiniSearch · DarkReader Safe
   ========================================================================== */

import {
  readSnapshot,
  replaceSnapshot,
  purgeSnapshot,
  getSettings,
  saveSettings,
  getCases,
  createCase,
  pinIntelToCase,
  getRules,
  getAlerts,
  saveAlerts
} from './db.js';
import { analyzeAndEnrichBatch, correlateMultiDomainSignals, decodeHTMLEntities } from './intelAnalyzer.js';
import { queryLiveGeocoder } from './geocoder.js';
import { rebuildFuzzySearchIndex, fuzzySearchIntel } from './neuralAI.js';

const bus = new EventTarget();
const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';

export const store = {
  intel: [],
  lastSyncAt: null,
  secondsLeft: 300,
  syncStatus: 'syncing',
  isBusy: false
};

let countdownInterval = null;
let liveGeoRunning = false;

export { fuzzySearchIntel };

export function onData(eventName, handler) {
  const fn = (e) => handler(e.detail);
  bus.addEventListener(eventName, fn);
  return () => bus.removeEventListener(eventName, fn);
}

function emit(eventName, detail) {
  bus.dispatchEvent(new CustomEvent(eventName, { detail }));
}

export function escapeHTML(str = '') {
  const decoded = decodeHTMLEntities(String(str));
  return decoded
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHTML(html = '') {
  const decoded = decodeHTMLEntities(String(html));
  if (window.DOMPurify) {
    return window.DOMPurify.sanitize(decoded, { USE_PROFILES: { html: true } });
  }
  return escapeHTML(decoded);
}

export function stripHTML(html = '') {
  const decoded = decodeHTMLEntities(String(html));
  if (window.DOMPurify) return window.DOMPurify.sanitize(decoded, { ALLOWED_TAGS: [] });
  return decoded.replace(/<[^>]+>/g, '');
}

export function threatMeta(score) {
  const s = Number(score);
  if (!Number.isFinite(s)) return { level: 'INFO', cls: 'tag-neutral', color: '#3B82F6' };
  if (s >= 75) return { level: 'CRITICAL', cls: 'tag-critical', color: '#EF4444' };
  if (s >= 60) return { level: 'HIGH', cls: 'tag-high', color: '#F97316' };
  if (s >= 45) return { level: 'ELEVATED', cls: 'tag-medium', color: '#F59E0B' };
  return { level: 'STABLE', cls: 'tag-low', color: '#10B981' };
}

export function formatTimeAgo(ts) {
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function normalizeWorkerUrl() {
  const raw = (getSettings().workerUrl || '').trim();
  return raw.endsWith('/') ? raw : `${raw}/`;
}

// --- Background Tier 3 Live Precision Refinement + Multi-Domain Compound Correlation ---
async function runBackgroundEnrichment(liveQueue) {
  const settings = getSettings();
  let modified = false;

  if (settings.compoundCorrelate !== false) {
    try {
      const hits = await correlateMultiDomainSignals(store.intel);
      if (hits > 0) modified = true;
    } catch {}
  }

  if (liveQueue?.length && !liveGeoRunning && settings.liveGeoFallback !== false) {
    liveGeoRunning = true;
    for (const job of liveQueue) {
      try {
        const resolved = await queryLiveGeocoder(job.query);
        if (resolved) {
          const target = store.intel.find((n) => n.id === job.id);
          if (target) {
            target.loc = { n: resolved.n, lat: resolved.lat, lng: resolved.lng, cc: resolved.cc || '' };
            target.geoPrecision = resolved.precision;
            modified = true;
          }
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 350));
    }
    liveGeoRunning = false;
  }

  if (modified) {
    await replaceSnapshot(store.intel);
    await rebuildFuzzySearchIndex(store.intel);
    emit('intel:updated', store.intel);
  }
}

// --- Watchlist Alert Rule Evaluator ---
function evaluateWatchlists(freshItems) {
  const rules = getRules().filter((r) => r.enabled);
  if (!rules.length || !freshItems.length) return;

  const existing = getAlerts();
  const existingKeys = new Set(existing.map((a) => `${a.ruleId}::${a.intelId}`));
  const newlyTriggered = [];

  const candidates = freshItems.slice(0, 250);
  rules.forEach((rule) => {
    const kwList = (rule.keywords || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const locFilter = (rule.location || '').trim().toLowerCase();
    const minThreat = Number(rule.minThreat) || 0;

    candidates.forEach((item) => {
      const key = `${rule.id}::${item.id}`;
      if (existingKeys.has(key)) return;

      const score = item.threat_analysis?.score ?? 0;
      if (score < minThreat) return;
      if (rule.verifiedOnly && !item.corroborated) return;
      if (locFilter && !item.loc.n.toLowerCase().includes(locFilter)) return;

      if (kwList.length) {
        const hay = `${item.title} ${item.loc.n} ${item.source} ${stripHTML(item.desc)}`.toLowerCase();
        if (!kwList.some((kw) => hay.includes(kw))) return;
      }

      existingKeys.add(key);
      newlyTriggered.push({
        id: `ALT-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        ruleId: rule.id,
        ruleName: rule.name,
        intelId: item.id,
        title: item.title,
        location: item.loc.n,
        source: item.source,
        threat: score,
        time: item.time,
        triggeredAt: Date.now(),
        read: false
      });
    });
  });

  if (newlyTriggered.length) {
    saveAlerts([...newlyTriggered, ...existing]);
    updateSidebarBadges();
    const s = getSettings();
    if (s.desktopNotify && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(`Yuddhniti Alert: ${newlyTriggered[0].ruleName}`, {
        body: `${newlyTriggered.length} new match(es) — ${newlyTriggered[0].title}`
      });
    }
  }
}

// --- 5-Minute Cloudflare Auto-Download, Local Analysis & Purge Engine ---
export async function syncCloudflareNow({ silent = false } = {}) {
  if (store.isBusy) return;
  store.isBusy = true;
  store.syncStatus = 'syncing';
  updateTopbarSyncUI();

  try {
    const res = await fetch(normalizeWorkerUrl(), { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    if (!Array.isArray(raw)) throw new Error('Expected JSON array from Cloudflare Worker');

    const { enriched, liveQueue } = await analyzeAndEnrichBatch(raw, {
      runLocalAnalysis: getSettings().localAnalysis !== false
    });

    const savedAt = await replaceSnapshot(enriched);
    store.intel = enriched;
    store.lastSyncAt = new Date(savedAt);
    store.secondsLeft = Math.max(1, getSettings().refreshMinutes || 5) * 60;
    store.syncStatus = 'ok';

    await rebuildFuzzySearchIndex(enriched);
    evaluateWatchlists(enriched);
    emit('intel:updated', store.intel);
    updateSidebarBadges();

    if (!silent) {
      const exactCities = enriched.filter((n) => n.geoPrecision === 'CITY_EXACT' || n.geoPrecision?.startsWith('API_')).length;
      toast(`Synced & analyzed ${enriched.length} records (${exactCities} precision city pins)`, 'ok');
    }

    runBackgroundEnrichment(liveQueue);
  } catch (err) {
    console.error('Cloudflare sync failed:', err);
    store.syncStatus = store.intel.length ? 'cached' : 'err';
    if (!silent) toast('Cloudflare sync unreachable — running on local snapshot', 'err');
  } finally {
    store.isBusy = false;
    updateTopbarSyncUI();
  }
}

export async function purgeLocalDatabase() {
  await purgeSnapshot();
  store.intel = [];
  store.lastSyncAt = null;
  emit('intel:updated', []);
  updateSidebarBadges();
  toast('Local IndexedDB snapshot purged', 'ok');
}

export async function queryD1Archive(term, limit = 100) {
  const url = `${normalizeWorkerUrl()}?search=${encodeURIComponent(term)}&limit=${encodeURIComponent(limit)}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`D1 HTTP ${res.status}`);
  const rows = await res.json();
  return Array.isArray(rows)
    ? rows.map((r) => ({
        ...r,
        title: decodeHTMLEntities(String(r.title || '')),
        desc: decodeHTMLEntities(String(r.desc || '')),
        source: decodeHTMLEntities(String(r.source || '')),
        location_name: decodeHTMLEntities(String(r.location_name || 'Global'))
      }))
    : [];
}

function startCountdown() {
  if (countdownInterval) clearInterval(countdownInterval);
  countdownInterval = setInterval(() => {
    if (!getSettings().autoSync) return;
    store.secondsLeft -= 1;
    if (store.secondsLeft <= 0) {
      store.secondsLeft = Math.max(1, getSettings().refreshMinutes || 5) * 60;
      syncCloudflareNow({ silent: true });
    }
    updateTopbarSyncUI();
  }, 1000);
}

async function hydrateIntel() {
  const intervalMs = Math.max(1, getSettings().refreshMinutes || 5) * 60 * 1000;
  const cached = await readSnapshot();
  const isV3Enriched = (cached?.items?.[0]?.analysisVersion ?? 0) >= 3;

  if (cached && Array.isArray(cached.items) && cached.items.length > 0 && isV3Enriched) {
    store.intel = cached.items;
    store.lastSyncAt = new Date(cached.savedAt);
    await rebuildFuzzySearchIndex(store.intel);

    const age = Date.now() - cached.savedAt;
    if (age < intervalMs) {
      store.secondsLeft = Math.max(5, Math.ceil((intervalMs - age) / 1000));
      store.syncStatus = 'ok';
      emit('intel:updated', store.intel);
      updateTopbarSyncUI();
      updateSidebarBadges();
      startCountdown();
      return;
    }
    emit('intel:updated', store.intel);
  }

  await syncCloudflareNow({ silent: true });
  startCountdown();
}

// --- Toast & Export Utilities ---
export function toast(message, type = 'info') {
  let host = document.getElementById('ent-toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'ent-toasts';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = `ent-toast ${type === 'ok' ? 'ok' : type === 'err' ? 'err' : ''}`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

export function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportIntelCSV(items, prefix = 'Yuddhniti_Intel') {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = ['Timestamp', 'Category', 'Location', 'Precision', 'Lat', 'Lng', 'Headline', 'Source', 'ThreatScore', 'Corroborated', 'Credibility', 'CompoundSignals', 'URL'];
  const rows = items.map((n) => [
    new Date(n.time).toISOString(),
    n.catLabel,
    n.loc.n,
    n.geoPrecision || '',
    n.loc.lat,
    n.loc.lng,
    n.title,
    n.source,
    n.threat_analysis?.score ?? '',
    n.corroborated ? 'Yes' : 'No',
    n.cred?.score ?? '',
    (n.compoundSignals || []).join(' | '),
    n.link
  ]);
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  downloadFile(`${prefix}_${Date.now()}.csv`, csv, 'text/csv;charset=utf-8');
  toast(`Exported ${items.length} records to CSV`, 'ok');
}

export function exportSTIXBundle(items, bundleName = 'Yuddhniti_STIX21') {
  const bundle = {
    type: 'bundle',
    id: `bundle--${crypto.randomUUID ? crypto.randomUUID() : Date.now()}`,
    spec_version: '2.1',
    objects: items.map((n) => ({
      type: 'report',
      spec_version: '2.1',
      id: `report--${n.id.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 32) || Date.now()}`,
      created: new Date(n.time).toISOString(),
      modified: new Date(n.time).toISOString(),
      name: n.title,
      description: stripHTML(n.desc).slice(0, 800),
      report_types: ['threat-report', n.catLabel.toLowerCase()],
      published: new Date(n.time).toISOString(),
      confidence: n.cred?.score ?? 75,
      external_references: [{ source_name: n.source, url: n.link }],
      x_yuddhniti_location: n.loc,
      x_yuddhniti_geo_precision: n.geoPrecision || null,
      x_yuddhniti_threat_score: n.threat_analysis?.score ?? null,
      x_yuddhniti_compound_signals: n.compoundSignals || []
    }))
  };
  downloadFile(`${bundleName}_${Date.now()}.json`, JSON.stringify(bundle, null, 2), 'application/json');
  toast(`Exported STIX 2.1 bundle (${items.length} reports)`, 'ok');
}

// --- Pin-to-Case Modal ---
export function openPinToCaseModal(intelItem) {
  document.getElementById('pin-case-modal')?.remove();
  const cases = getCases();
  const modal = document.createElement('div');
  modal.id = 'pin-case-modal';
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-box">
      <div class="modal-head">
        <span>Pin Transmission to Investigation Casefile</span>
        <button class="btn btn-ghost btn-sm" id="pin-close">&times;</button>
      </div>
      <div class="modal-body">
        <div style="padding:10px;background:var(--bg-app);border:1px solid var(--border-subtle);border-radius:6px;">
          <div style="font-weight:700;font-size:13px;">${escapeHTML(intelItem.title)}</div>
          <div class="mono muted" style="font-size:11px;margin-top:3px;">${escapeHTML(intelItem.loc.n)} · ${escapeHTML(intelItem.source)}</div>
        </div>
        ${cases.length ? `
          <div class="form-group">
            <label>Select Existing Investigation</label>
            <select id="pin-existing-select" class="select">
              ${cases.map((c) => `<option value="${escapeHTML(c.id)}">[${escapeHTML(c.priority)}] ${escapeHTML(c.title)} (${c.items.length} pinned)</option>`).join('')}
            </select>
          </div>
          <button class="btn btn-primary" id="pin-existing-btn">Pin to Selected Casefile</button>
          <div class="mono muted" style="text-align:center;font-size:10.5px;">— OR CREATE NEW CASE —</div>
        ` : ''}
        <div class="form-group">
          <label>New Investigation Title</label>
          <input id="pin-new-title" class="input" placeholder="e.g. Regional Escalation Assessment" />
        </div>
        <button class="btn" id="pin-new-btn">Create Casefile &amp; Pin</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const close = () => modal.remove();
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  modal.querySelector('#pin-close')?.addEventListener('click', close);

  modal.querySelector('#pin-existing-btn')?.addEventListener('click', () => {
    const cid = modal.querySelector('#pin-existing-select').value;
    pinIntelToCase(cid, intelItem);
    updateSidebarBadges();
    toast('Intelligence pinned to investigation casefile', 'ok');
    close();
  });

  modal.querySelector('#pin-new-btn')?.addEventListener('click', () => {
    const title = modal.querySelector('#pin-new-title').value.trim();
    if (!title) return toast('Enter a casefile title first', 'err');
    const c = createCase({ title });
    pinIntelToCase(c.id, intelItem);
    updateSidebarBadges();
    toast(`Created "${c.title}" and pinned event`, 'ok');
    close();
  });
}

// --- Shared Enterprise Navigation Chrome ---
const NAV_SECTIONS = [
  {
    label: 'Command',
    items: [
      { id: 'dashboard', href: './index.html', label: 'Executive Briefing', icon: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>' },
      { id: 'map', href: './map.html', label: 'GEOINT Operations', icon: '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>' },
      { id: 'feed', href: './feed.html', label: 'Intel Triage Desk', badgeId: 'nav-badge-feed', icon: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>' }
    ]
  },
  {
    label: 'Investigations',
    items: [
      { id: 'cases', href: './cases.html', label: 'Case Management', badgeId: 'nav-badge-cases', icon: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>' },
      { id: 'alerts', href: './alerts.html', label: 'Watchlists & Alerts', badgeId: 'nav-badge-alerts', alertBadge: true, icon: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>' },
      { id: 'archive', href: './archive.html', label: 'D1 Historical Vault', icon: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>' }
    ]
  },
  {
    label: 'Analysis & Forensics',
    items: [
      { id: 'analytics', href: './analytics.html', label: 'Threat Analytics', icon: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>' },
      { id: 'graph', href: './graph.html', label: 'Entity Link Graph', icon: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>' },
      { id: 'tools', href: './tools.html', label: 'OSINT Workbench', icon: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>' }
    ]
  },
  {
    label: 'Administration',
    items: [
      { id: 'settings', href: './settings.html', label: 'System & Local DB', icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4"/>' }
    ]
  }
];

function formatMMSS(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function updateTopbarSyncUI() {
  const pill = document.getElementById('global-sync-pill');
  const txt = document.getElementById('global-sync-text');
  const syncBtn = document.getElementById('global-sync-btn');
  if (syncBtn) {
    syncBtn.disabled = store.isBusy;
    syncBtn.querySelector('svg')?.classList.toggle('spin', store.isBusy);
  }
  if (!pill || !txt) return;

  if (store.syncStatus === 'syncing') {
    pill.className = 'sync-pill busy';
    txt.textContent = 'ANALYZING...';
  } else if (store.syncStatus === 'err') {
    pill.className = 'sync-pill err';
    txt.textContent = 'OFFLINE';
  } else if (store.syncStatus === 'cached') {
    pill.className = 'sync-pill busy';
    txt.textContent = 'LOCAL CACHE';
  } else {
    pill.className = 'sync-pill ok';
    txt.textContent = getSettings().autoSync ? `LOCAL · ${formatMMSS(store.secondsLeft)}` : 'LOCAL READY';
  }
}

export function updateSidebarBadges() {
  const f = document.getElementById('nav-badge-feed');
  if (f) f.textContent = store.intel.length ? String(store.intel.length) : '';
  const c = document.getElementById('nav-badge-cases');
  const cases = getCases();
  if (c) c.textContent = cases.length ? String(cases.length) : '';
  const a = document.getElementById('nav-badge-alerts');
  const unread = getAlerts().filter((x) => !x.read).length;
  if (a) {
    a.textContent = unread ? String(unread) : '';
    a.classList.toggle('hidden', unread === 0);
  }
}

function openGlobalPalette() {
  document.getElementById('global-cmd-modal')?.remove();
  const modal = document.createElement('div');
  modal.id = 'global-cmd-modal';
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-box">
      <div style="display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--border-subtle);">
        <svg ${SVG_NS} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input id="global-cmd-in" style="flex:1;border:none;background:transparent;color:var(--text-primary);font-size:14px;outline:none;" placeholder="Fuzzy search 3,000+ intel records, jump to module, or query D1 Vault..." autocomplete="off" />
        <kbd style="font-family:var(--font-mono);font-size:10px;padding:2px 6px;border:1px solid var(--border-subtle);border-radius:4px;">ESC</kbd>
      </div>
      <div id="global-cmd-list" class="cmd-list"></div>
    </div>
  `;
  document.body.appendChild(modal);

  const input = modal.querySelector('#global-cmd-in');
  const list = modal.querySelector('#global-cmd-list');
  const close = () => modal.remove();

  function render(q) {
    const term = q.trim();
    const rows = [];

    if (term.length >= 2) {
      rows.push({
        title: `Search Cloudflare D1 Archive for "${term}"`,
        sub: 'D1 HISTORICAL VAULT',
        href: `./archive.html?q=${encodeURIComponent(term)}`
      });
    }

    NAV_SECTIONS.flatMap((s) => s.items)
      .filter((item) => !term || item.label.toLowerCase().includes(term.toLowerCase()))
      .slice(0, term ? 3 : 6)
      .forEach((item) => {
        rows.push({ title: `Open ${item.label}`, sub: 'MODULE', href: item.href });
      });

    const hits = term.length >= 2 ? fuzzySearchIntel(term, 8) : [];
    if (hits.length) {
      hits.forEach((h) => {
        rows.push({
          title: h.title,
          sub: `FUZZY MATCH · ${h.locName} · ${h.source}`,
          href: `./map.html?focus=${encodeURIComponent(h.id)}`
        });
      });
    } else {
      store.intel
        .filter((n) => !term || `${n.title} ${n.loc.n} ${n.source}`.toLowerCase().includes(term.toLowerCase()))
        .slice(0, 7)
        .forEach((n) => {
          rows.push({
            title: n.title,
            sub: `${n.loc.n} · ${n.source}`,
            href: `./map.html?focus=${encodeURIComponent(n.id)}`
          });
        });
    }

    list.innerHTML = rows.length
      ? rows.map((r) => `<a class="cmd-item" href="${r.href}"><div style="min-width:0;"><div style="font-weight:600;font-size:12.5px;">${escapeHTML(r.title)}</div><div class="mono muted" style="font-size:10.5px;">${escapeHTML(r.sub)}</div></div></a>`).join('')
      : '<div class="empty-box">No matching records or modules.</div>';
  }

  render('');
  input.focus();
  input.addEventListener('input', (e) => render(e.target.value));
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}

export async function bootEnterprisePage({ pageId, title, fullBleed = false }) {
  // Prevent Dark Reader extension from re-inverting our native dark UI or breaking inline SVGs
  if (!document.querySelector('meta[name="darkreader-lock"]')) {
    const meta = document.createElement('meta');
    meta.name = 'darkreader-lock';
    document.head.appendChild(meta);
  }

  const settings = getSettings();
  document.documentElement.setAttribute('data-theme', settings.theme || 'dark');

  const mount = document.getElementById('page-content');
  const pageNodes = mount ? Array.from(mount.childNodes) : [];

  const sidebarHtml = NAV_SECTIONS.map((sec) => `
    <div class="nav-section-label">${sec.label}</div>
    ${sec.items.map((item) => `
      <a class="nav-link ${item.id === pageId ? 'active' : ''}" href="${item.href}" title="${item.label}">
        <svg ${SVG_NS} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">${item.icon}</svg>
        <span class="nav-label">${item.label}</span>
        ${item.badgeId ? `<span id="${item.badgeId}" class="nav-badge ${item.alertBadge ? 'badge-alert hidden' : ''}"></span>` : ''}
      </a>
    `).join('')}
  `).join('');

  const shell = document.createElement('div');
  shell.className = 'ent-layout';
  shell.innerHTML = `
    <aside id="ent-sidebar" class="ent-sidebar ${settings.sidebarCollapsed ? 'collapsed' : ''}">
      <div class="sidebar-brand">
        <a class="brand-link" href="./index.html">
          <svg ${SVG_NS} class="brand-logo" width="28" height="28" viewBox="0 0 32 32" fill="none">
            <path d="M16 2L28 9V23L16 30L4 23V9L16 2Z" stroke="#6366F1" stroke-width="2.2"/>
            <circle cx="16" cy="16" r="5.5" stroke="#38BDF8" stroke-width="1.8"/>
            <circle cx="16" cy="16" r="2.2" fill="#EF4444"/>
          </svg>
          <div class="brand-meta">
            <span class="brand-title">YUDDHNITI</span>
            <span class="brand-tier">ENTERPRISE OSINT</span>
          </div>
        </a>
        <button id="btn-toggle-sidebar" class="btn btn-ghost btn-icon" title="Collapse Sidebar">
          <svg ${SVG_NS} width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
      </div>
      <nav class="sidebar-nav">${sidebarHtml}</nav>
      <div class="sidebar-footer">
        <div class="sidebar-foot-meta">
          <div>MULTI-DOMAIN ENGINE</div>
          <div>NLP · 171K GEO · KEV</div>
        </div>
        <button id="btn-theme-toggle" class="btn btn-ghost btn-icon" title="Toggle Dark / Light Theme">
          <svg ${SVG_NS} width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/></svg>
        </button>
      </div>
    </aside>

    <div class="ent-main">
      <header class="ent-topbar">
        <div class="topbar-left">
          <span class="page-crumb">${escapeHTML(title)}</span>
        </div>

        <button id="global-cmd-trigger" class="topbar-search">
          <svg ${SVG_NS} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <span>Fuzzy search intel, jump to module, or query D1 Vault...</span>
          <kbd>Ctrl K</kbd>
        </button>

        <div class="topbar-right">
          <div class="clock-strip">
            <span><strong>UTC</strong><span id="ent-clk-utc">--:--</span></span>
            <span class="clock-ist"><strong>IST</strong><span id="ent-clk-ist">--:--</span></span>
          </div>
          <div id="global-sync-pill" class="sync-pill busy">
            <span class="sync-dot"></span>
            <span id="global-sync-text">ANALYZING</span>
          </div>
          <button id="global-sync-btn" class="btn btn-sm" title="Download Fresh Cloudflare Data, Run Local NLP & Precision Geocode">
            <svg ${SVG_NS} width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
            <span>Sync</span>
          </button>
        </div>
      </header>

      <main id="ent-stage" class="ent-content ${fullBleed ? 'no-scroll' : ''}"></main>
    </div>

    <nav class="ent-mobbar">
      <a class="mob-link ${pageId === 'dashboard' ? 'active' : ''}" href="./index.html"><svg ${SVG_NS} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg><span>Home</span></a>
      <a class="mob-link ${pageId === 'map' ? 'active' : ''}" href="./map.html"><svg ${SVG_NS} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/></svg><span>Map</span></a>
      <a class="mob-link ${pageId === 'feed' ? 'active' : ''}" href="./feed.html"><svg ${SVG_NS} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/></svg><span>Feed</span></a>
      <a class="mob-link ${pageId === 'cases' ? 'active' : ''}" href="./cases.html"><svg ${SVG_NS} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg><span>Cases</span></a>
      <a class="mob-link ${pageId === 'tools' ? 'active' : ''}" href="./tools.html"><svg ${SVG_NS} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/></svg><span>Tools</span></a>
    </nav>
  `;

  document.body.innerHTML = '';
  document.body.appendChild(shell);

  const stage = document.getElementById('ent-stage');
  pageNodes.forEach((n) => stage.appendChild(n));

  document.getElementById('btn-toggle-sidebar')?.addEventListener('click', () => {
    const sb = document.getElementById('ent-sidebar');
    const collapsed = sb.classList.toggle('collapsed');
    saveSettings({ sidebarCollapsed: collapsed });
    window.dispatchEvent(new Event('resize'));
  });

  document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
    const next = getSettings().theme === 'dark' ? 'light' : 'dark';
    saveSettings({ theme: next });
    document.documentElement.setAttribute('data-theme', next);
  });

  document.getElementById('global-sync-btn')?.addEventListener('click', () => syncCloudflareNow());
  document.getElementById('global-cmd-trigger')?.addEventListener('click', openGlobalPalette);

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openGlobalPalette();
    }
  });

  const tickClock = () => {
    const now = new Date();
    const utc = document.getElementById('ent-clk-utc');
    const ist = document.getElementById('ent-clk-ist');
    if (utc) utc.textContent = now.toLocaleTimeString('en-GB', { timeZone: 'UTC', hour12: false });
    if (ist) ist.textContent = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
  };
  tickClock();
  setInterval(tickClock, 1000);

  updateSidebarBadges();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  await hydrateIntel();
}