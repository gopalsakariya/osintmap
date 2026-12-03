import {
  getSettings,
  saveSettings,
  getCases,
  saveCases,
  getRules,
  saveRules,
  getAlerts,
  saveAlerts
} from '../core/db.js';
import {
  bootEnterprisePage,
  store,
  onData,
  normalizeWorkerUrl,
  syncCloudflareNow,
  purgeLocalDatabase,
  escapeHTML,
  downloadFile,
  toast,
  updateTopbarSyncUI
} from '../core/engine.js';
import {
  renderThemeStudioInto,
  getThemeConfig,
  saveThemeConfig,
  getSavedProfiles
} from '../core/themeEngine.js';
import {
  clearCopilotCache,
  clearPdbCache
} from '../core/aiCache.js';

function populateForm() {
  const s = getSettings();
  document.getElementById('set-worker-url').value = s.workerUrl || 'https://osint-aggregator.sakariyag50.workers.dev/';
  document.getElementById('set-refresh-min').value = String(s.refreshMinutes || 5);
  document.getElementById('set-auto-sync').checked = s.autoSync !== false;
  document.getElementById('set-compound').checked = s.compoundCorrelate !== false;

  document.getElementById('set-firms-key').value = s.firmsKey || '';
  document.getElementById('set-rw-app').value = s.reliefWebAppName || '';
  document.getElementById('set-abuse-key').value = s.abuseChAuthKey || '';
  document.getElementById('set-cors-proxy').value = s.corsProxyUrl || '';
  document.getElementById('set-desktop-notify').checked = Boolean(s.desktopNotify);
}

function collectAndSaveSettings() {
  const workerUrl = document.getElementById('set-worker-url').value.trim() || 'https://osint-aggregator.sakariyag50.workers.dev/';
  const refreshMinutes = Math.max(1, Math.min(60, parseInt(document.getElementById('set-refresh-min').value, 10) || 5));

  saveSettings({
    workerUrl,
    refreshMinutes,
    autoSync: document.getElementById('set-auto-sync').checked,
    compoundCorrelate: document.getElementById('set-compound').checked,
    firmsKey: document.getElementById('set-firms-key').value.trim(),
    reliefWebAppName: document.getElementById('set-rw-app').value.trim(),
    abuseChAuthKey: document.getElementById('set-abuse-key').value.trim(),
    corsProxyUrl: document.getElementById('set-cors-proxy').value.trim(),
    desktopNotify: document.getElementById('set-desktop-notify').checked
  });

  store.secondsLeft = refreshMinutes * 60;
  updateTopbarSyncUI();
  toast('System settings saved', 'ok');
}

function renderStorageStats() {
  const count = store.intel.length;
  const badge = document.getElementById('db-count-badge');
  const dbLine = document.getElementById('db-status-line');
  const aiLine = document.getElementById('ai-cache-line');

  if (badge) badge.textContent = `${count.toLocaleString()} Records`;
  if (dbLine) {
    dbLine.textContent = count
      ? `${count.toLocaleString()} AI-verified records · Last sync ${store.lastSyncAt ? store.lastSyncAt.toLocaleString() : 'Active'}`
      : 'Local IndexedDB snapshot is empty — click Sync Fresh Snapshot Now.';
  }

  let dossierCount = 0;
  let hasCopilot = false;
  let hasPdb = false;
  try {
    const dos = JSON.parse(localStorage.getItem('yn_ai_dossier_v1') || '{}');
    dossierCount = Object.keys(dos).length;
    hasCopilot = Boolean(localStorage.getItem('yn_ai_copilot_v1'));
    const pdb = JSON.parse(localStorage.getItem('yn_ai_pdb_v1') || 'null');
    hasPdb = Boolean(pdb && !pdb.cleared && pdb.data);
  } catch {}

  if (aiLine) {
    aiLine.textContent = `Copilot: ${hasCopilot ? 'Saved' : 'Empty'} · PDB Brief: ${hasPdb ? 'Saved' : 'Empty'} · Dossier Analyses: ${dossierCount} article(s)`;
  }
}

async function runHealthCheck() {
  const btn = document.getElementById('btn-check-health');
  const grid = document.getElementById('worker-health-grid');
  const pre = document.getElementById('worker-diag-out');
  const base = (document.getElementById('set-worker-url').value.trim() || normalizeWorkerUrl()).replace(/\/?$/, '/');

  btn.disabled = true;
  btn.textContent = 'Checking...';
  pre.classList.remove('hidden');
  pre.textContent = `Fetching ${base}health ...`;

  try {
    const res = await fetch(`${base}health`, { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.details || data.error || `HTTP ${res.status}`);

    const b = data.bindings || {};
    const d1 = data.d1Stats || {};
    const ai = data.aiConfig || {};

    grid.classList.remove('hidden');
    grid.innerHTML = `
      <div class="health-cell">
        <div class="mono muted" style="font-size:9.5px;">WORKER VERSION</div>
        <div class="mono" style="font-size:12px;font-weight:800;color:var(--sev-low);margin-top:2px;">${escapeHTML(data.version || 'OK')}</div>
      </div>
      <div class="health-cell">
        <div class="mono muted" style="font-size:9.5px;">AI PIPELINE</div>
        <div class="mono" style="font-size:11.5px;font-weight:700;margin-top:2px;">${ai.geminiKeysConfigured || 0} Gemini Keys · CF AI ${ai.cfAiBound ? 'ON' : 'OFF'}</div>
      </div>
      <div class="health-cell">
        <div class="mono muted" style="font-size:9.5px;">D1 ARCHIVE STATS</div>
        <div class="mono" style="font-size:11.5px;font-weight:700;margin-top:2px;">${d1.geoLocationsCached ?? 0} Geo · ${d1.graphTriplesStored ?? 0} Triples · ${d1.briefingsStored ?? 0} PDB</div>
      </div>
      <div class="health-cell">
        <div class="mono muted" style="font-size:9.5px;">ACTIVE BINDINGS</div>
        <div class="mono" style="font-size:11px;font-weight:700;margin-top:2px;">VEC:${b.VECTORIZE ? '✓' : '×'} · RADAR:${b.CF_RADAR_TOKEN ? '✓' : '×'} · NETLAS:${b.NETLAS_API_KEY ? '✓' : '×'} · TG:${b.TELEGRAM_CONFIGURED ? '✓' : '×'}</div>
      </div>
    `;
    pre.textContent = JSON.stringify(data, null, 2);
    toast('Worker v5.1 health verified', 'ok');
  } catch (err) {
    grid.classList.add('hidden');
    pre.textContent = `Worker /health check failed: ${err.message}`;
    toast(`Health check failed: ${err.message}`, 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Check Worker /health';
  }
}

async function triggerRemoteSync() {
  const btn = document.getElementById('btn-remote-sync');
  const pre = document.getElementById('worker-diag-out');
  const base = (document.getElementById('set-worker-url').value.trim() || normalizeWorkerUrl()).replace(/\/?$/, '/');

  btn.disabled = true;
  btn.textContent = 'Running AI Sync...';
  pre.classList.remove('hidden');
  pre.textContent = `Triggering remote AI ingestion cycle at ${base}sync?run=1 ...`;

  try {
    const res = await fetch(`${base}sync?run=1`, { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.details || data.error || `HTTP ${res.status}`);
    pre.textContent = JSON.stringify(data, null, 2);
    toast(`Worker synced ${data.newlyAdded ?? 0} new AI items (rejected ${data.rejectedNoiseCount ?? 0} noise)`, 'ok');
    await syncCloudflareNow({ silent: true });
    renderStorageStats();
  } catch (err) {
    pre.textContent = `Remote Worker sync failed: ${err.message}`;
    toast(`Remote sync failed: ${err.message}`, 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Trigger Worker AI Sync';
  }
}

function wireSectionTabs() {
  const btns = document.querySelectorAll('#set-tabs button');
  const secs = document.querySelectorAll('[data-sec]');
  btns.forEach((b) => {
    b.addEventListener('click', () => {
      const tab = b.dataset.tab;
      btns.forEach((x) => x.classList.remove('btn-primary'));
      b.classList.add('btn-primary');
      secs.forEach((s) => s.classList.toggle('hidden', tab !== 'all' && s.dataset.sec !== tab));
    });
  });
}

function wireBackupAndRestore() {
  document.getElementById('btn-set-backup')?.addEventListener('click', () => {
    const payload = {
      format: 'YUDDHNITI_WORKSPACE_BACKUP_V2',
      exportedAt: new Date().toISOString(),
      settings: getSettings(),
      theme: getThemeConfig(),
      themeProfiles: getSavedProfiles(),
      cases: getCases(),
      rules: getRules(),
      alerts: getAlerts()
    };
    downloadFile(`Yuddhniti_Backup_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
    toast('Full workspace backup exported', 'ok');
  });

  document.getElementById('btn-set-restore')?.addEventListener('click', () => {
    const fIn = document.createElement('input');
    fIn.type = 'file';
    fIn.accept = '.json';
    fIn.onchange = async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (data.settings) saveSettings(data.settings);
        if (data.theme) saveThemeConfig(data.theme);
        if (Array.isArray(data.themeProfiles)) {
          localStorage.setItem('yn_theme_profiles_v1', JSON.stringify(data.themeProfiles));
        }
        if (Array.isArray(data.cases)) saveCases(data.cases);
        if (Array.isArray(data.rules)) saveRules(data.rules);
        if (Array.isArray(data.alerts)) saveAlerts(data.alerts);

        populateForm();
        renderThemeStudioInto(document.getElementById('settings-theme-studio'));
        renderStorageStats();
        toast('Workspace backup restored cleanly', 'ok');
      } catch (err) {
        toast(`Restore failed: ${err.message}`, 'err');
      }
    };
    fIn.click();
  });
}

async function init() {
  await bootEnterprisePage({ pageId: 'settings', title: 'System Configuration & Theme Studio' });

  wireSectionTabs();
  populateForm();
  renderThemeStudioInto(document.getElementById('settings-theme-studio'));
  renderStorageStats();
  wireBackupAndRestore();

  document.getElementById('btn-save-worker')?.addEventListener('click', collectAndSaveSettings);
  document.getElementById('btn-save-apis')?.addEventListener('click', collectAndSaveSettings);
  document.getElementById('btn-check-health')?.addEventListener('click', runHealthCheck);
  document.getElementById('btn-remote-sync')?.addEventListener('click', triggerRemoteSync);

  document.getElementById('btn-req-notify')?.addEventListener('click', async () => {
    if (!('Notification' in window)) return toast('Browser does not support desktop notifications', 'err');
    const perm = await Notification.requestPermission();
    toast(`Notification permission: ${perm}`, perm === 'granted' ? 'ok' : 'info');
  });

  document.getElementById('btn-sync-now')?.addEventListener('click', async () => {
    await syncCloudflareNow();
    renderStorageStats();
  });

  document.getElementById('btn-purge-db')?.addEventListener('click', async () => {
    await purgeLocalDatabase();
    renderStorageStats();
  });

  document.getElementById('btn-clear-ai-cache')?.addEventListener('click', () => {
    clearCopilotCache();
    clearPdbCache();
    try {
      localStorage.removeItem('yn_ai_dossier_v1');
      localStorage.removeItem('yn_ai_workbench_v1');
    } catch {}
    renderStorageStats();
    toast('Cleared all persistent AI summary caches', 'ok');
  });

  onData('intel:updated', renderStorageStats);
}

init();