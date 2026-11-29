import {
  getSettings,
  saveSettings,
  getCases,
  getRules,
  exportWorkspaceBackup,
  importWorkspaceBackup
} from '../core/db.js';
import {
  bootEnterprisePage,
  store,
  onData,
  syncCloudflareNow,
  purgeLocalDatabase,
  downloadFile,
  toast
} from '../core/engine.js';
import { getGeocoderStats } from '../core/geocoder.js';
import { isWebGPUSupported } from '../core/neuralAI.js';

function renderDiagnostics() {
  const s = getSettings();
  document.getElementById('s-worker').value = s.workerUrl;
  document.getElementById('s-interval').value = s.refreshMinutes;
  document.getElementById('s-theme').value = s.theme;
  document.getElementById('s-autosync').checked = Boolean(s.autoSync);
  document.getElementById('s-local-analysis').checked = s.localAnalysis !== false;
  document.getElementById('s-live-geo').checked = s.liveGeoFallback !== false;
  document.getElementById('s-compound').checked = s.compoundCorrelate !== false;
  document.getElementById('s-audio').checked = Boolean(s.audioAlert);
  document.getElementById('s-notify').checked = Boolean(s.desktopNotify);

  document.getElementById('s-firms').value = s.firmsKey || '';
  document.getElementById('s-reliefweb').value = s.reliefWebAppName || '';
  document.getElementById('s-abusech').value = s.abuseChAuthKey || '';
  document.getElementById('s-proxy').value = s.corsProxyUrl || '';

  const intel = store.intel || [];
  document.getElementById('set-db-count').textContent = intel.length.toLocaleString();
  const bytes = new Blob([JSON.stringify(intel)]).size;
  document.getElementById('set-db-size').textContent = bytes > 1048576
    ? `${(bytes / 1048576).toFixed(2)} MB cached`
    : `${Math.round(bytes / 1024)} KB cached`;

  const exactPins = intel.filter((n) => n.geoPrecision === 'CITY_EXACT' || n.geoPrecision?.startsWith('API_')).length;
  const gStats = getGeocoderStats();
  document.getElementById('set-exact-pins').textContent = exactPins.toLocaleString();
  document.getElementById('set-geo-cache').textContent = `${gStats.cachedPlaces} API places cached`;

  document.getElementById('set-db-time').textContent = store.lastSyncAt
    ? store.lastSyncAt.toLocaleTimeString()
    : 'Not synced';
  document.getElementById('set-webgpu').textContent = isWebGPUSupported() ? 'WebGPU AI Ready' : 'WASM CPU AI Mode';

  const compoundCount = intel.filter((n) => n.compoundSignals?.length).length;
  document.getElementById('set-ops-count').textContent = `${getCases().length} / ${getRules().length} / ${compoundCount}`;
}

async function init() {
  await bootEnterprisePage({ pageId: 'settings', title: 'System Administration & Local DB' });

  document.getElementById('btn-s-save').addEventListener('click', async () => {
    const patch = {
      workerUrl: document.getElementById('s-worker').value.trim(),
      refreshMinutes: Math.max(1, Math.min(60, Number(document.getElementById('s-interval').value) || 5)),
      theme: document.getElementById('s-theme').value,
      autoSync: document.getElementById('s-autosync').checked,
      localAnalysis: document.getElementById('s-local-analysis').checked,
      liveGeoFallback: document.getElementById('s-live-geo').checked,
      compoundCorrelate: document.getElementById('s-compound').checked,
      audioAlert: document.getElementById('s-audio').checked,
      desktopNotify: document.getElementById('s-notify').checked,
      firmsKey: document.getElementById('s-firms').value.trim(),
      reliefWebAppName: document.getElementById('s-reliefweb').value.trim(),
      abuseChAuthKey: document.getElementById('s-abusech').value.trim(),
      corsProxyUrl: document.getElementById('s-proxy').value.trim()
    };

    if (patch.desktopNotify && 'Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }

    saveSettings(patch);
    document.documentElement.setAttribute('data-theme', patch.theme);
    await syncCloudflareNow();
    renderDiagnostics();
  });

  document.getElementById('btn-s-purge').addEventListener('click', async () => {
    await purgeLocalDatabase();
    renderDiagnostics();
  });

  document.getElementById('btn-s-export').addEventListener('click', () => {
    const backup = exportWorkspaceBackup();
    downloadFile(`Yuddhniti_Workspace_Backup_${Date.now()}.json`, JSON.stringify(backup, null, 2), 'application/json');
    toast('Workspace backup downloaded', 'ok');
  });

  document.getElementById('s-import-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      importWorkspaceBackup(parsed);
      toast('Workspace restored — reloading...', 'ok');
      setTimeout(() => location.reload(), 650);
    } catch {
      toast('Invalid workspace backup JSON file', 'err');
    }
  });

  document.getElementById('btn-s-reset').addEventListener('click', async () => {
    if (!confirm('This will permanently delete all cases, watchlists, alerts, settings, and local cache. Continue?')) return;
    await purgeLocalDatabase();
    localStorage.clear();
    toast('Factory reset complete — reloading...', 'ok');
    setTimeout(() => location.reload(), 650);
  });

  onData('intel:updated', renderDiagnostics);
  renderDiagnostics();
}

init();