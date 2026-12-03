import { readSnapshot } from '../core/db.js';
import {
  store,
  onData,
  syncCloudflareNow,
  escapeHTML,
  threatMeta,
  formatTimeAgo
} from '../core/engine.js';
import {
  fetchNoaaSpaceWeather,
  fetchPdbBriefing
} from '../core/feeds.js';
import { initThemeEngine, getThemeConfig } from '../core/themeEngine.js';

const FREE_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

let map = null;
let styleReady = false;
let tourActive = true;
let tourTimer = null;
let tourIdx = 0;
let topHotspots = [];
let activeId = null;

function buildWallStyle(isLight) {
  const baseUrl = isLight
    ? 'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'
    : 'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
  const refUrl = isLight
    ? 'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'
    : 'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}';

  return {
    version: 8,
    glyphs: FREE_GLYPHS,
    sources: {
      base: { type: 'raster', tiles: [baseUrl], tileSize: 256, maxzoom: 16 },
      ref: { type: 'raster', tiles: [refUrl], tileSize: 256, maxzoom: 16 }
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': isLight ? '#E2E8F0' : '#04070B' } },
      { id: 'l-base', type: 'raster', source: 'base' },
      { id: 'l-ref', type: 'raster', source: 'ref' }
    ]
  };
}

function registerWallLayers() {
  if (!map) return;
  try { map.setProjection({ type: 'globe' }); } catch {}

  map.addSource('wall-intel', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({
    id: 'wall-halo',
    type: 'circle',
    source: 'wall-intel',
    filter: ['>=', ['get', 'threat'], 70],
    paint: {
      'circle-radius': 16,
      'circle-color': 'rgba(239, 68, 68, 0.28)',
      'circle-stroke-width': 1.4,
      'circle-stroke-color': 'rgba(239, 68, 68, 0.78)'
    }
  });
  map.addLayer({
    id: 'wall-pts',
    type: 'circle',
    source: 'wall-intel',
    paint: {
      'circle-radius': ['case', ['>=', ['get', 'threat'], 75], 8.5, 6],
      'circle-color': [
        'case',
        ['>=', ['get', 'threat'], 75], '#EF4444',
        ['>=', ['get', 'threat'], 60], '#F97316',
        ['>=', ['get', 'threat'], 45], '#F59E0B',
        '#38BDF8'
      ],
      'circle-stroke-width': 2,
      'circle-stroke-color': '#FFFFFF'
    }
  });
}

function syncWallMap(items) {
  if (!map || !styleReady || !map.getSource('wall-intel')) return;
  const features = items
    .filter((n) => !n.hq && Number.isFinite(n.loc?.lat) && Number.isFinite(n.loc?.lng))
    .slice(0, 250)
    .map((n) => ({
      type: 'Feature',
      properties: { id: n.id, threat: n.threat_analysis?.score ?? 35 },
      geometry: { type: 'Point', coordinates: [n.loc.lng, n.loc.lat] }
    }));
  map.getSource('wall-intel').setData({ type: 'FeatureCollection', features });
}

function focusHotspot(item) {
  if (!item) return;
  activeId = item.id;
  const score = item.threat_analysis?.score ?? 35;
  const tm = threatMeta(score);

  const card = document.getElementById('wall-focus-card');
  if (card) {
    card.classList.remove('hidden');
    card.style.borderLeftColor = tm.color;
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px;">
        <div style="display:flex;gap:6px;align-items:center;">
          <span class="tag ${tm.cls}">${tm.level} ${score}</span>
          <span class="tag tag-brand">${escapeHTML(item.loc.n)}</span>
          ${item.sanctionedHits?.length ? '<span class="tag tag-critical">SANCTIONED</span>' : ''}
        </div>
        <span class="mono muted" style="font-size:10.5px;">${formatTimeAgo(item.time)} · ${escapeHTML(item.source)}</span>
      </div>
      <div style="font-size:15px;font-weight:800;line-height:1.35;margin-bottom:4px;">${escapeHTML(item.title)}</div>
      ${item.ai_summary ? `<div class="muted" style="font-size:12px;line-height:1.45;">${escapeHTML(item.ai_summary)}</div>` : ''}
    `;
  }

  document.querySelectorAll('.wall-item').forEach((el) => {
    const isHit = el.dataset.id === item.id;
    el.classList.toggle('active', isHit);
    if (isHit) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  if (map && Number.isFinite(item.loc?.lat) && Number.isFinite(item.loc?.lng)) {
    map.flyTo({
      center: [item.loc.lng, item.loc.lat],
      zoom: 4.6,
      pitch: 28,
      duration: 2400
    });
  }
}

function renderWallData(items) {
  const list = Array.isArray(items) ? items : [];
  const critical = list.filter((n) => (n.threat_analysis?.score ?? 0) >= 75);
  const corroborated = list.filter((n) => n.corroborated);
  const sanctioned = list.filter((n) => n.sanctionedHits?.length);

  const topScores = list.slice(0, 60).map((n) => Number(n.threat_analysis?.score ?? 25)).sort((a, b) => b - a).slice(0, 25);
  const idxVal = topScores.length ? Math.round(topScores.reduce((a, b) => a + b, 0) / topScores.length) : 0;

  const idxEl = document.getElementById('w-kpi-idx');
  if (idxEl) {
    idxEl.textContent = String(idxVal);
    idxEl.style.color = threatMeta(idxVal).color;
  }
  document.getElementById('w-kpi-crit').textContent = String(critical.length);
  document.getElementById('w-kpi-corr').textContent = String(corroborated.length);
  document.getElementById('w-kpi-sanc').textContent = String(sanctioned.length);

  topHotspots = list
    .filter((n) => !n.hq)
    .slice()
    .sort((a, b) => ((b.threat_analysis?.score ?? 0) - (a.threat_analysis?.score ?? 0)) || (b.time - a.time))
    .slice(0, 14);

  const feedEl = document.getElementById('wall-feed');
  if (!topHotspots.length) {
    feedEl.innerHTML = '<div class="empty-box">No geolocated flashpoints synced yet.</div>';
  } else {
    feedEl.innerHTML = '';
    topHotspots.forEach((n) => {
      const score = n.threat_analysis?.score ?? 30;
      const tm = threatMeta(score);
      const row = document.createElement('div');
      row.className = `wall-item ${score >= 75 ? 'crit' : score >= 60 ? 'high' : ''} ${n.id === activeId ? 'active' : ''}`;
      row.dataset.id = n.id;
      row.innerHTML = `
        <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:10px;margin-bottom:3px;">
          <span style="color:${tm.color};font-weight:800;">RISK ${score} · ${escapeHTML(n.loc.n)}</span>
          <span class="muted">${formatTimeAgo(n.time)}</span>
        </div>
        <div style="font-size:12px;font-weight:700;line-height:1.35;">${escapeHTML(n.title)}</div>
      `;
      row.addEventListener('click', () => focusHotspot(n));
      feedEl.appendChild(row);
    });
  }

  const tickerEl = document.getElementById('wall-ticker-track');
  if (tickerEl && topHotspots.length) {
    tickerEl.textContent = topHotspots
      .map((n) => `[RISK ${n.threat_analysis?.score ?? '?'} · ${n.loc.n.toUpperCase()}] ${n.title} (${n.source})`)
      .join('   ///   ');
  }

  syncWallMap(list);
  if (topHotspots.length && !activeId) {
    tourIdx = 0;
    focusHotspot(topHotspots[0]);
  }
}

function startTourLoop() {
  if (tourTimer) clearInterval(tourTimer);
  tourTimer = setInterval(() => {
    if (!tourActive || !topHotspots.length) return;
    tourIdx = (tourIdx + 1) % Math.min(topHotspots.length, 10);
    focusHotspot(topHotspots[tourIdx]);
  }, 12000);
}

function startClocks() {
  const zones = [
    ['clk-utc', 'UTC'],
    ['clk-ist', 'Asia/Kolkata'],
    ['clk-dc', 'America/New_York'],
    ['clk-kyiv', 'Europe/Kyiv'],
    ['clk-teh', 'Asia/Tehran'],
    ['clk-bj', 'Asia/Shanghai']
  ];
  const tick = () => {
    const now = new Date();
    zones.forEach(([id, tz]) => {
      const el = document.getElementById(id);
      if (el) {
        try { el.textContent = now.toLocaleTimeString('en-GB', { timeZone: tz, hour12: false }); } catch {}
      }
    });
  };
  tick();
  setInterval(tick, 1000);
}

async function init() {
  initThemeEngine();
  startClocks();

  const cfg = getThemeConfig();
  let lastLightMode = cfg.mode === 'light';

  map = new maplibregl.Map({
    container: 'wall-map',
    style: buildWallStyle(lastLightMode),
    center: [45, 24],
    zoom: 2.1,
    minZoom: 1.4,
    maxZoom: 10,
    attributionControl: false
  });

  map.on('style.load', () => {
    styleReady = true;
    registerWallLayers();
    syncWallMap(store.intel);
  });

  window.addEventListener('yn:theme-changed', (ev) => {
    const isLight = ev.detail?.mode === 'light';
    if (isLight !== lastLightMode && map) {
      lastLightMode = isLight;
      styleReady = false;
      map.setStyle(buildWallStyle(isLight));
    }
  });

  const tourBtn = document.getElementById('btn-wall-tour');
  tourBtn?.addEventListener('click', () => {
    tourActive = !tourActive;
    tourBtn.textContent = tourActive ? 'Pause Tour' : 'Resume Tour';
    tourBtn.classList.toggle('btn-primary', tourActive);
  });

  document.getElementById('btn-wall-sync')?.addEventListener('click', () => syncCloudflareNow());

  document.getElementById('btn-wall-fs')?.addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  // Load NOAA SWPC & 6h PDB BLUF
  fetchNoaaSpaceWeather().then((sw) => {
    const el = document.getElementById('wall-swpc');
    if (!el) return;
    el.textContent = sw
      ? `NOAA SWPC · Kp ${sw.kpIndex ?? '--'} · Radio R${sw.radioBlackout.scale} · Solar S${sw.solarRadiation.scale} · Geomag G${sw.geomagnetic.scale}`
      : 'NOAA SWPC: Offline';
  });

  fetchPdbBriefing({ forceRefresh: false }).then((pdb) => {
    const el = document.getElementById('wall-pdb-mini');
    if (!el) return;
    el.innerHTML = pdb?.bluf
      ? `<span class="mono" style="font-size:10px;color:var(--cyan);font-weight:800;">6H PDB BLUF:</span> ${escapeHTML(pdb.bluf)}`
      : `<span class="mono muted" style="font-size:10px;">6H PDB BLUF:</span> Ready — generate from Executive Briefing.`;
  }).catch(() => {});

  // Hydrate from IndexedDB first, then sync live every 5 minutes
  onData('intel:updated', renderWallData);
  const cached = await readSnapshot();
  if (cached?.items?.length) {
    store.intel = cached.items;
    renderWallData(store.intel);
  }
  await syncCloudflareNow({ silent: true });
  startTourLoop();
  setInterval(() => syncCloudflareNow({ silent: true }), 300000);
}

init();