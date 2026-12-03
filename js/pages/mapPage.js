import { KEYS } from '../core/db.js';
import {
  bootEnterprisePage,
  normalizeWorkerUrl,
  store,
  onData,
  escapeHTML,
  sanitizeHTML,
  threatMeta,
  openPinToCaseModal,
  toast
} from '../core/engine.js';
import {
  getDossierCache,
  getDossierToolResult,
  saveDossierToolResult,
  clearDossierToolResult
} from '../core/aiCache.js';
import { getThemeConfig } from '../core/themeEngine.js';
import {
  loadTacticalAirbases,
  loadArmyBases,
  loadStrategicPorts,
  loadPowerPlants,
  loadAirbases,
  loadSubmarineCables,
  loadLandingPoints,
  loadCountriesGeoJSON,
  fetchUsgsSeismic,
  fetchNasaEonet,
  fetchRainViewerTileUrl,
  getFirmsWmsUrl,
  getNasaGibsTileUrl,
  fetchOpenSkyFlights,
  fetchAdsbLolMilitary,
  queryGdeltDoc,
  analyzeImageVision,
  fetchSimilarIntel
} from '../core/feeds.js';
import {
  formatTacticalCoords,
  getExternalGeointLinks,
  buildRangeRingsGeoJSON
} from '../core/tacticalTools.js';

const FREE_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
const EMPTY_FC = { type: 'FeatureCollection', features: [] };

const DOSSIER_TOOL_LABELS = {
  similar: 'Vectorize Similar',
  vision: 'AI Vision IMINT',
  gdelt: 'GDELT 2.0 Press',
  exif: 'EXIF Metadata'
};

let map = null;
let styleReady = false;
let activePopup = null;
let activePopupCoordKey = null;
let filtered = [];
let selectedId = null;
let pendingFocusId = new URLSearchParams(location.search).get('focus');

// Mobile Multi-News Point Sheet State
let activeMobPointItems = [];

// Filter & Spatial State
let searchQ = '';
let quickMode = 'all';
let catFilter = 'all';
let scrubTime = Infinity;
let playTimer = null;

let coordMode = 'dec'; // 'dec' | 'mgrs' | 'dms'
let lastCursorPos = { lat: 24, lng: 42 };

let drawMode = null;
let drawPts = [];
let geofencePoly = null;
let drawGeoJSON = EMPTY_FC;
let ringsGeoJSON = EMPTY_FC;
let lastKnownIds = new Set();

const overlayData = {
  tacAirbases: EMPTY_FC,
  armyBases: EMPTY_FC,
  ports: EMPTY_FC,
  cables: EMPTY_FC,
  landings: EMPTY_FC,
  plants: EMPTY_FC,
  airbases: EMPTY_FC,
  countries: EMPTY_FC,
  usgs: EMPTY_FC,
  eonet: EMPTY_FC,
  flights: EMPTY_FC,
  milFlights: EMPTY_FC,
  satellites: EMPTY_FC,
  satTrack: EMPTY_FC,
  radarUrl: null
};
const loadedOverlays = new Set();
let satRecords = [];
let satLoopTimer = null;
let flightLoopTimer = null;
let milFlightLoopTimer = null;

const yesterdayISO = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

const DEFAULT_LAYERS = {
  nodes: true,
  heat: false,
  theaters: false,
  choropleth: false,
  'tac-airbases': false,
  'army-bases': false,
  ports: false,
  cables: false,
  plants: false,
  airbases: false,
  gibs: false,
  'mil-flights': false,
  satellites: false,
  flights: false,
  usgs: false,
  eonet: false,
  firms: false,
  radar: false,
  terminator: false
};

function isMobileViewport() {
  return window.innerWidth <= 860;
}

function loadMapPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEYS.mapPrefs) || '{}');
    return {
      basemap: raw.basemap || 'dark-raster',
      projection: raw.projection || 'mercator',
      center: Array.isArray(raw.center) ? raw.center : [42, 24],
      zoom: Number.isFinite(raw.zoom) ? raw.zoom : 2.3,
      satGroup: raw.satGroup || 'stations',
      gibsMode: raw.gibsMode || 'viirs-true',
      gibsDate: raw.gibsDate || yesterdayISO,
      gibsOpacity: Number.isFinite(raw.gibsOpacity) ? raw.gibsOpacity : 0.85,
      layers: { ...DEFAULT_LAYERS, ...(raw.layers || {}) }
    };
  } catch {
    return {
      basemap: 'dark-raster',
      projection: 'mercator',
      center: [42, 24],
      zoom: 2.3,
      satGroup: 'stations',
      gibsMode: 'viirs-true',
      gibsDate: yesterdayISO,
      gibsOpacity: 0.85,
      layers: { ...DEFAULT_LAYERS }
    };
  }
}

let prefs = loadMapPrefs();
function savePrefs() {
  localStorage.setItem(KEYS.mapPrefs, JSON.stringify(prefs));
}

function syncMapBasemapWithTheme(cfg = getThemeConfig()) {
  if (!cfg || cfg.syncVisuals === false) return;
  const stage = document.querySelector('.geo-stage');
  if (stage && cfg.colors?.app) stage.style.background = cfg.colors.app;

  const isLight = cfg.mode === 'light';
  let target = null;
  if (isLight && prefs.basemap === 'dark-raster') target = 'light-raster';
  else if (!isLight && prefs.basemap === 'light-raster') target = 'dark-raster';
  else if (isLight && (prefs.basemap === 'ofm-dark' || prefs.basemap === 'ofm-fiord')) target = 'ofm-liberty';
  else if (!isLight && prefs.basemap === 'ofm-liberty') target = 'ofm-dark';

  if (target && target !== prefs.basemap) {
    prefs.basemap = target;
    savePrefs();
    const sel = document.getElementById('geo-basemap');
    if (sel) sel.value = target;
    if (map) {
      styleReady = false;
      map.setStyle(buildBasemapStyle(target));
    }
  }
}

function coordKeyFor(item) {
  return `${Number(item.loc.lat).toFixed(4)},${Number(item.loc.lng).toFixed(4)}`;
}

function getCoLocatedItems(item) {
  const targetKey = coordKeyFor(item);
  const inFiltered = filtered.filter((n) => coordKeyFor(n) === targetKey);
  if (inFiltered.some((n) => n.id === item.id)) return inFiltered;
  return store.intel.filter((n) => coordKeyFor(n) === targetKey);
}

function buildBasemapStyle(key) {
  if (key === 'ofm-dark') return 'https://tiles.openfreemap.org/styles/dark';
  if (key === 'ofm-fiord') return 'https://tiles.openfreemap.org/styles/fiord';
  if (key === 'ofm-liberty') return 'https://tiles.openfreemap.org/styles/liberty';

  if (key === 'light-raster') {
    return {
      version: 8, glyphs: FREE_GLYPHS,
      sources: {
        base: { type: 'raster', tiles: ['https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16, attribution: '&copy; Esri' },
        ref: { type: 'raster', tiles: ['https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16 }
      },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#E2E8F0' } }, { id: 'l-base', type: 'raster', source: 'base' }, { id: 'l-ref', type: 'raster', source: 'ref' }]
    };
  }
  if (key === 'osm') {
    return {
      version: 8, glyphs: FREE_GLYPHS,
      sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '&copy; OpenStreetMap' } },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#070A0F' } }, { id: 'l-osm', type: 'raster', source: 'osm' }]
    };
  }
  if (key === 'satellite') {
    return {
      version: 8, glyphs: FREE_GLYPHS,
      sources: { sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 17, attribution: '&copy; Esri, Maxar' } },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#04070B' } }, { id: 'l-sat', type: 'raster', source: 'sat' }]
    };
  }
  if (key === 'topo') {
    return {
      version: 8, glyphs: FREE_GLYPHS,
      sources: { topo: { type: 'raster', tiles: ['https://tile.opentopomap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 17, attribution: '&copy; OpenTopoMap' } },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#070A0F' } }, { id: 'l-topo', type: 'raster', source: 'topo' }]
    };
  }

  return {
    version: 8, glyphs: FREE_GLYPHS,
    sources: {
      base: { type: 'raster', tiles: ['https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16, attribution: '&copy; Esri' },
      ref: { type: 'raster', tiles: ['https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16 }
    },
    layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#070A0F' } }, { id: 'l-base', type: 'raster', source: 'base' }, { id: 'l-ref', type: 'raster', source: 'ref' }]
  };
}

// =========================================================================
// GPU CANVAS TACTICAL SYMBOLS
// =========================================================================
function createCanvasIcon(drawFn, size = 40) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, size);
  const imgData = ctx.getImageData(0, 0, size, size);
  return { width: size, height: size, data: new Uint8Array(imgData.data.buffer) };
}

function registerTacticalIcons() {
  if (!map) return;

  const drawJetBadge = (ringColor, fillBg, jetColor) => createCanvasIcon((ctx, s) => {
    const cx = s / 2;
    ctx.beginPath();
    ctx.arc(cx, cx, s * 0.43, 0, Math.PI * 2);
    ctx.fillStyle = fillBg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ringColor;
    ctx.stroke();

    ctx.fillStyle = jetColor;
    ctx.beginPath();
    ctx.moveTo(cx, s * 0.17);
    ctx.lineTo(cx + s * 0.06, s * 0.37);
    ctx.lineTo(cx + s * 0.31, s * 0.54);
    ctx.lineTo(cx + s * 0.31, s * 0.61);
    ctx.lineTo(cx + s * 0.06, s * 0.55);
    ctx.lineTo(cx + s * 0.05, s * 0.72);
    ctx.lineTo(cx + s * 0.15, s * 0.79);
    ctx.lineTo(cx + s * 0.15, s * 0.84);
    ctx.lineTo(cx, s * 0.79);
    ctx.lineTo(cx - s * 0.15, s * 0.84);
    ctx.lineTo(cx - s * 0.15, s * 0.79);
    ctx.lineTo(cx - s * 0.05, s * 0.72);
    ctx.lineTo(cx - s * 0.06, s * 0.55);
    ctx.lineTo(cx - s * 0.31, s * 0.61);
    ctx.lineTo(cx - s * 0.31, s * 0.54);
    ctx.lineTo(cx - s * 0.06, s * 0.37);
    ctx.closePath();
    ctx.fill();
  });

  const drawShieldBadge = (strokeColor, fillBg, coreColor, hasAmberRing) => createCanvasIcon((ctx, s) => {
    const cx = s / 2;
    if (hasAmberRing) {
      ctx.beginPath();
      ctx.arc(cx, cx, s * 0.46, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#F59E0B';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, s * 0.13);
    ctx.lineTo(s * 0.80, s * 0.25);
    ctx.lineTo(s * 0.80, s * 0.53);
    ctx.quadraticCurveTo(s * 0.80, s * 0.77, cx, s * 0.89);
    ctx.quadraticCurveTo(s * 0.20, s * 0.77, s * 0.20, s * 0.53);
    ctx.lineTo(s * 0.20, s * 0.25);
    ctx.closePath();
    ctx.fillStyle = fillBg;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, s * 0.35);
    ctx.lineTo(cx + s * 0.13, s * 0.50);
    ctx.lineTo(cx, s * 0.65);
    ctx.lineTo(cx - s * 0.13, s * 0.50);
    ctx.closePath();
    ctx.fillStyle = coreColor;
    ctx.fill();
  });

  if (!map.hasImage('tac-air-mil')) map.addImage('tac-air-mil', drawJetBadge('#F43F5E', '#180B12', '#FFFFFF'), { pixelRatio: 2 });
  if (!map.hasImage('tac-air-civ')) map.addImage('tac-air-civ', drawJetBadge('#A855F7', '#140E24', '#E9D5FF'), { pixelRatio: 2 });
  if (!map.hasImage('tac-mil-ac')) map.addImage('tac-mil-ac', drawJetBadge('#F97316', '#211106', '#FDBA74'), { pixelRatio: 2 });
  if (!map.hasImage('tac-army-std')) map.addImage('tac-army-std', drawShieldBadge('#10B981', '#062B20', '#6EE7B7', false), { pixelRatio: 2 });
  if (!map.hasImage('tac-army-for')) map.addImage('tac-army-for', drawShieldBadge('#10B981', '#062B20', '#FBBF24', true), { pixelRatio: 2 });
}

// =========================================================================
// TACTICAL RANGE RINGS, COORDS & SHEET CONTROLS
// =========================================================================
function plotRangeRings(lat, lng, label) {
  ringsGeoJSON = buildRangeRingsGeoJSON(lat, lng, label);
  if (styleReady) map?.getSource('rings-src')?.setData(ringsGeoJSON);
  const banner = document.getElementById('geo-ring-banner');
  banner?.classList.remove('hidden');
  const txt = document.getElementById('geo-ring-text');
  if (txt) txt.textContent = `RANGE RINGS: ${label} (50 · 300 · 800 · 1500 km)`;
  map?.flyTo({ center: [lng, lat], zoom: Math.min(map.getZoom(), 5.5), duration: 700 });
  toast(`Plotted concentric range rings around ${label}`, 'ok');
}

function clearRangeRings() {
  ringsGeoJSON = EMPTY_FC;
  if (styleReady) map?.getSource('rings-src')?.setData(EMPTY_FC);
  document.getElementById('geo-ring-banner')?.classList.add('hidden');
}

function updateCoordReadout() {
  const el = document.getElementById('geo-coords');
  if (!el || !map) return;
  const c = formatTacticalCoords(lastCursorPos.lat, lastCursorPos.lng);
  const z = map.getZoom().toFixed(1);
  if (coordMode === 'mgrs') el.textContent = `MGRS ${c.mgrs} · Z ${z}`;
  else if (coordMode === 'dms') el.textContent = `DMS ${c.dms} · Z ${z}`;
  else el.textContent = `LAT ${lastCursorPos.lat.toFixed(4)} | LNG ${lastCursorPos.lng.toFixed(4)} · Z ${z}`;
}

function clearPopup() {
  activePopup?.remove();
  activePopup = null;
  activePopupCoordKey = null;
}

function closeMobilePointSheet({ clearItems = false } = {}) {
  document.getElementById('mob-point-sheet')?.classList.add('hidden');
  if (clearItems) activeMobPointItems = [];
}

function updateDossierBackButton() {
  const backBtn = document.getElementById('btn-dos-back');
  if (!backBtn) return;
  const show = isMobileViewport() && activeMobPointItems.length > 1;
  backBtn.classList.toggle('hidden', !show);
  if (show) backBtn.innerHTML = `&larr; List (${activeMobPointItems.length})`;
}

function openMobilePointSheet(items, highlightId = null) {
  const sheet = document.getElementById('mob-point-sheet');
  const titleEl = document.getElementById('mob-point-title');
  const subEl = document.getElementById('mob-point-sub');
  const listEl = document.getElementById('mob-point-list');
  if (!sheet || !listEl || !items.length) return;

  activeMobPointItems = items;
  clearPopup();
  document.getElementById('geo-dossier')?.classList.add('hidden');
  document.getElementById('geo-feed')?.classList.remove('mob-open');

  const lead = items[0];
  if (titleEl) titleEl.textContent = `${lead.loc.n} · ${items.length} REPORTS`;
  if (subEl) subEl.textContent = `Tap any report to open full Intel Dossier`;

  listEl.innerHTML = '';
  let highlightedCard = null;

  items.forEach((it, idx) => {
    const score = it.threat_analysis?.score ?? 30;
    const tm = threatMeta(score);
    const isHit = highlightId && it.id === highlightId;
    const sevCls = score >= 75 ? 'crit' : score >= 60 ? 'high' : '';
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `mob-point-card ${sevCls} ${isHit ? 'active-highlight' : ''}`;
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
        <span class="mono" style="font-size:10px;font-weight:800;color:${tm.color};">#${idx + 1} · ${tm.level} ${score}</span>
        <div style="display:flex;gap:5px;align-items:center;">
          ${isHit ? '<span class="tag tag-brand" style="font-size:9px;padding:1px 6px;">VIEWED</span>' : ''}
          <span class="tag tag-neutral" style="font-size:9.5px;padding:1px 6px;">${escapeHTML(it.catLabel)}</span>
        </div>
      </div>
      <div style="font-size:13.5px;font-weight:700;line-height:1.35;color:var(--text-primary);margin-bottom:5px;">${escapeHTML(it.title)}</div>
      <div class="mono muted" style="font-size:10.5px;">${escapeHTML(it.source)} · ${escapeHTML(it.displayDate)}</div>
    `;
    card.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeMobilePointSheet({ clearItems: false });
      focusIntel(it.id, { openPopup: false, fly: false, keepBackToList: true });
    });
    if (isHit) highlightedCard = card;
    listEl.appendChild(card);
  });

  sheet.classList.remove('hidden');
  if (highlightedCard) {
    requestAnimationFrame(() => highlightedCard.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  } else {
    listEl.scrollTop = 0;
  }
}

function closeDossier({ alsoClosePointPopup = false } = {}) {
  const drawer = document.getElementById('geo-dossier');
  const wasOpen = drawer && !drawer.classList.contains('hidden');
  if (wasOpen) {
    drawer.classList.add('hidden');
    selectedId = null;
    renderMapFeed();
  }
  if (alsoClosePointPopup) {
    clearPopup();
    closeMobilePointSheet({ clearItems: true });
  }
}

// =========================================================================
// DESKTOP MULTI-NEWS POINT POPUP (AUTO-SCROLL + HIGHLIGHT + SYNCED)
// =========================================================================
function openPointListPopup(items, activeId) {
  if (!map || !items.length) return;
  const lead = items[0];
  const coordKey = coordKeyFor(lead);
  const lngLat = [lead.loc.lng, lead.loc.lat];

  clearPopup();

  const box = document.createElement('div');
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
      <div class="mono" style="font-size:11px;font-weight:800;color:var(--cyan);letter-spacing:0.4px;">
        ${escapeHTML(lead.loc.n)} · ${items.length} NEWS
      </div>
    </div>
    <div class="point-pop-list"></div>
  `;

  const listEl = box.querySelector('.point-pop-list');
  let activeRowEl = null;

  items.forEach((it, idx) => {
    const isActive = it.id === activeId;
    const score = it.threat_analysis?.score ?? 30;
    const tm = threatMeta(score);
    const row = document.createElement('div');
    row.className = `point-pop-item ${isActive ? 'active-highlight' : ''}`;
    row.dataset.id = it.id;
    row.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
        <span class="mono" style="font-size:9.5px;font-weight:800;color:${tm.color};">#${idx + 1} · RISK ${score}</span>
        ${isActive ? '<span class="tag tag-brand" style="font-size:9px;padding:1px 5px;">SELECTED</span>' : `<span class="mono muted" style="font-size:9.5px;">${escapeHTML(it.catLabel)}</span>`}
      </div>
      <div style="font-size:12px;font-weight:700;line-height:1.35;color:var(--text-primary);">${escapeHTML(it.title)}</div>
      <div class="mono muted" style="font-size:10px;margin-top:3px;">${escapeHTML(it.source)} · ${escapeHTML(it.displayDate)}</div>
    `;
    row.addEventListener('click', (ev) => {
      ev.stopPropagation();
      focusIntel(it.id, { openPopup: true, fly: false });
    });
    if (isActive) activeRowEl = row;
    listEl.appendChild(row);
  });

  box.addEventListener('click', (ev) => ev.stopPropagation());

  activePopupCoordKey = coordKey;
  activePopup = new maplibregl.Popup({ offset: 14, closeOnClick: false, maxWidth: '360px' })
    .setLngLat(lngLat)
    .setDOMContent(box)
    .addTo(map);

  activePopup.on('close', () => {
    activePopupCoordKey = null;
  });

  if (activeRowEl) {
    requestAnimationFrame(() => {
      activeRowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}

// --- Terminator, DBSCAN Theaters, Orbital SGP4 & Live Airspace ---
function computeTerminator(date = new Date()) {
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const start = new Date(Date.UTC(date.getUTCFullYear(), 0, 0));
  const doy = (date - start) / 86400000;
  const decl = -23.44 * Math.cos(rad * (360 / 365) * (doy + 10));
  const utcH = date.getUTCHours() + date.getUTCMinutes() / 60;
  const subLng = (12 - utcH) * 15;
  const coords = [];
  for (let lng = -180; lng <= 180; lng += 3) {
    const lat = Math.atan(-Math.cos((lng - subLng) * rad) / Math.tan(decl * rad)) * deg;
    coords.push([lng, Math.max(-85, Math.min(85, lat))]);
  }
  const pole = decl >= 0 ? -85 : 85;
  coords.push([180, pole], [-180, pole], coords[0]);
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [coords] } }] };
}

function computeTheaters(list) {
  if (!window.turf || list.length < 5) return EMPTY_FC;
  try {
    const pts = list.filter((n) => !n.hq).map((n) => turf.point([n.loc.lng, n.loc.lat], { time: n.time }));
    if (pts.length < 5) return EMPTY_FC;
    const clustered = turf.clustersDbscan(turf.featureCollection(pts), 15, { units: 'kilometers', minPoints: 5 });
    const buckets = new Map();
    clustered.features.forEach((f) => {
      const c = f.properties?.cluster;
      if (c !== undefined) {
        if (!buckets.has(c)) buckets.set(c, []);
        buckets.get(c).push(f);
      }
    });
    const hulls = [];
    buckets.forEach((arr) => {
      if (arr.length < 5) return;
      const times = arr.map((f) => f.properties.time);
      if (Math.max(...times) - Math.min(...times) <= 43200000) {
        const hull = turf.convex(turf.featureCollection(arr));
        if (hull) { hull.properties = { count: arr.length }; hulls.push(hull); }
      }
    });
    return { type: 'FeatureCollection', features: hulls };
  } catch { return EMPTY_FC; }
}

async function loadSatellitesForGroup(group) {
  if (!window.satellite) return toast('satellite.js library not loaded', 'err');
  try {
    toast(`Fetching CelesTrak "${group}" orbital elements...`);
    const target = `https://celestrak.org/NORAD/elements/gp.php?GROUP=${encodeURIComponent(group)}&FORMAT=tle`;
    let res = await fetch(`${normalizeWorkerUrl()}proxy?url=${encodeURIComponent(target)}`);
    if (!res.ok) res = await fetch(target);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed = [];
    for (let i = 0; i + 2 < lines.length && parsed.length < 75; i += 3) {
      if (!lines[i + 1].startsWith('1 ') || !lines[i + 2].startsWith('2 ')) continue;
      try {
        const satrec = satellite.twoline2satrec(lines[i + 1], lines[i + 2]);
        parsed.push({ name: lines[i], satrec, group });
      } catch {}
    }
    satRecords = parsed;
    propagateSatellitesNow();
    if (satLoopTimer) clearInterval(satLoopTimer);
    satLoopTimer = setInterval(() => { if (prefs.layers.satellites) propagateSatellitesNow(); }, 3000);
    toast(`Tracking ${parsed.length} live satellites (${group})`, 'ok');
  } catch {
    toast('CelesTrak orbital feed temporarily unreachable', 'err');
  }
}

function propagateSatellitesNow() {
  if (!window.satellite || !satRecords.length) return;
  const now = new Date();
  const gmst = satellite.gstime(now);
  const feats = [];

  for (let idx = 0; idx < satRecords.length; idx++) {
    const s = satRecords[idx];
    try {
      const pv = satellite.propagate(s.satrec, now);
      if (!pv?.position) continue;
      const geo = satellite.eciToGeodetic(pv.position, gmst);
      const lat = satellite.degreesLat(geo.latitude);
      const lng = satellite.degreesLong(geo.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      feats.push({
        type: 'Feature',
        properties: { idx, name: s.name, altKm: Math.round(geo.height), group: s.group },
        geometry: { type: 'Point', coordinates: [lng, lat] }
      });
    } catch {}
  }

  overlayData.satellites = { type: 'FeatureCollection', features: feats };
  if (styleReady) map?.getSource('sat-src')?.setData(overlayData.satellites);
}

function computeSatelliteGroundTrack(idx) {
  const s = satRecords[idx];
  if (!s || !window.satellite) return;
  const now = Date.now();
  const coords = [];
  for (let m = 0; m <= 90; m += 2) {
    const t = new Date(now + m * 60000);
    const pv = satellite.propagate(s.satrec, t);
    if (!pv?.position) continue;
    const geo = satellite.eciToGeodetic(pv.position, satellite.gstime(t));
    const lat = satellite.degreesLat(geo.latitude);
    const lng = satellite.degreesLong(geo.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) coords.push([lng, lat]);
  }
  const lines = [];
  let seg = [];
  for (let i = 0; i < coords.length; i++) {
    if (seg.length && Math.abs(coords[i][0] - seg[seg.length - 1][0]) > 180) {
      if (seg.length > 1) lines.push(seg);
      seg = [];
    }
    seg.push(coords[i]);
  }
  if (seg.length > 1) lines.push(seg);

  overlayData.satTrack = {
    type: 'FeatureCollection',
    features: lines.map((line) => ({ type: 'Feature', properties: { name: s.name }, geometry: { type: 'LineString', coordinates: line } }))
  };
  if (styleReady) map?.getSource('sat-track-src')?.setData(overlayData.satTrack);
}

async function refreshMilitaryFlights() {
  if (!map || !prefs.layers['mil-flights']) return;
  try {
    overlayData.milFlights = await fetchAdsbLolMilitary();
    if (styleReady) map.getSource('mil-flights-src')?.setData(overlayData.milFlights);
    toast(`Tracked ${overlayData.milFlights.features.length} live military aircraft (adsb.lol)`, 'ok');
  } catch (err) {
    toast(`adsb.lol military feed unavailable: ${err.message}`, 'err');
  }
}

async function refreshViewportFlights() {
  if (!map || !prefs.layers.flights) return;
  const b = map.getBounds();
  if ((b.getNorth() - b.getSouth()) > 40 || (b.getEast() - b.getWest()) > 55) {
    toast('Zoom into a region (Z4+) to fetch live OpenSky commercial aircraft', 'info');
    return;
  }
  try {
    overlayData.flights = await fetchOpenSkyFlights({
      lamin: Math.max(-85, b.getSouth()),
      lomin: Math.max(-180, b.getWest()),
      lamax: Math.min(85, b.getNorth()),
      lomax: Math.min(180, b.getEast())
    });
    if (styleReady) map.getSource('flights-src')?.setData(overlayData.flights);
  } catch {
    toast('OpenSky anonymous rate-limit hit — try again in a minute', 'err');
  }
}

function buildChoroplethGeoJSON() {
  if (!overlayData.countries?.features?.length) return EMPTY_FC;
  const counts = new Map();
  filtered.forEach((n) => {
    const cc = (n.loc?.cc || '').toUpperCase();
    if (!cc) return;
    counts.set(cc, (counts.get(cc) || 0) + ((n.threat_analysis?.score ?? 30) >= 75 ? 3 : 1));
  });

  return {
    type: 'FeatureCollection',
    features: overlayData.countries.features.map((f) => {
      const iso = (f.properties?.ISO_A2 || f.properties?.ISO_A2_EH || '').toUpperCase();
      return { ...f, properties: { ...f.properties, intensity: counts.get(iso) || 0 } };
    })
  };
}

function addOrUpdateGibsLayer() {
  if (!map || !styleReady) return;
  if (map.getLayer('gibs-layer')) map.removeLayer('gibs-layer');
  if (map.getSource('gibs-src')) map.removeSource('gibs-src');

  const maxzoom = prefs.gibsMode === 'viirs-night' ? 8 : 9;
  map.addSource('gibs-src', {
    type: 'raster',
    tiles: [getNasaGibsTileUrl(prefs.gibsMode, prefs.gibsDate)],
    tileSize: 256,
    maxzoom
  });

  const before = map.getLayer('choro-fill') ? 'choro-fill' : undefined;
  map.addLayer({
    id: 'gibs-layer',
    type: 'raster',
    source: 'gibs-src',
    layout: { visibility: vis(prefs.layers.gibs) },
    paint: { 'raster-opacity': prefs.gibsOpacity }
  }, before);
}

async function ensureOverlayLoaded(key) {
  if (key === 'gibs') { addOrUpdateGibsLayer(); return; }
  if (key === 'satellites') { await loadSatellitesForGroup(prefs.satGroup); return; }
  if (key === 'mil-flights') {
    await refreshMilitaryFlights();
    if (!milFlightLoopTimer) milFlightLoopTimer = setInterval(() => { if (prefs.layers['mil-flights']) refreshMilitaryFlights(); }, 60000);
    return;
  }
  if (key === 'flights') {
    await refreshViewportFlights();
    if (!flightLoopTimer) flightLoopTimer = setInterval(() => { if (prefs.layers.flights) refreshViewportFlights(); }, 45000);
    return;
  }
  if (loadedOverlays.has(key)) return;
  loadedOverlays.add(key);

  if (key === 'tac-airbases') {
    overlayData.tacAirbases = await loadTacticalAirbases();
    if (styleReady) map?.getSource('tac-airbases-src')?.setData(overlayData.tacAirbases);
    toast(`Loaded ${overlayData.tacAirbases.features.length} Tactical Airbases (${overlayData.tacAirbases._source || 'OK'})`, 'ok');
  } else if (key === 'army-bases') {
    overlayData.armyBases = await loadArmyBases();
    if (styleReady) map?.getSource('army-bases-src')?.setData(overlayData.armyBases);
    toast(`Loaded ${overlayData.armyBases.features.length} Army Commands (${overlayData.armyBases._source || 'OK'})`, 'ok');
  } else if (key === 'ports') {
    overlayData.ports = await loadStrategicPorts();
    if (styleReady) map?.getSource('ports-src')?.setData(overlayData.ports);
    toast(`Loaded ${overlayData.ports.features.length} NGA Strategic Ports`, 'ok');
  } else if (key === 'cables') {
    const [cables, landings] = await Promise.all([loadSubmarineCables(), loadLandingPoints()]);
    overlayData.cables = cables;
    overlayData.landings = landings;
    if (styleReady) {
      map?.getSource('cables-src')?.setData(cables);
      map?.getSource('landings-src')?.setData(landings);
    }
  } else if (key === 'plants') {
    const arr = await loadPowerPlants();
    overlayData.plants = {
      type: 'FeatureCollection',
      features: arr.map((p) => ({
        type: 'Feature',
        properties: { name: p.n, country: p.c, fuel: p.f, mw: p.mw, isNuclear: p.f === 'Nuclear' },
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] }
      }))
    };
    if (styleReady) map?.getSource('plants-src')?.setData(overlayData.plants);
  } else if (key === 'airbases') {
    const arr = await loadAirbases();
    overlayData.airbases = {
      type: 'FeatureCollection',
      features: arr.map((a) => ({
        type: 'Feature',
        properties: { id: a.id, name: a.n, country: a.c, type: a.t, isMil: Boolean(a.m) },
        geometry: { type: 'Point', coordinates: [a.lng, a.lat] }
      }))
    };
    if (styleReady) map?.getSource('airbases-src')?.setData(overlayData.airbases);
  } else if (key === 'choropleth') {
    overlayData.countries = await loadCountriesGeoJSON();
    if (styleReady) map?.getSource('choro-src')?.setData(buildChoroplethGeoJSON());
  } else if (key === 'usgs') {
    overlayData.usgs = await fetchUsgsSeismic();
    if (styleReady) map?.getSource('usgs-src')?.setData(overlayData.usgs);
  } else if (key === 'eonet') {
    overlayData.eonet = await fetchNasaEonet();
    if (styleReady) map?.getSource('eonet-src')?.setData(overlayData.eonet);
  } else if (key === 'radar') {
    overlayData.radarUrl = await fetchRainViewerTileUrl();
    if (overlayData.radarUrl && styleReady) addOrUpdateRadarLayer();
  }
}

function vis(flag) { return flag ? 'visible' : 'none'; }

function addOrUpdateRadarLayer() {
  if (!map || !styleReady || !overlayData.radarUrl) return;
  if (map.getLayer('radar-layer')) map.removeLayer('radar-layer');
  if (map.getSource('radar-src')) map.removeSource('radar-src');
  map.addSource('radar-src', { type: 'raster', tiles: [overlayData.radarUrl], tileSize: 256, minzoom: 2, maxzoom: 7 });
  const before = map.getLayer('firms-layer') ? 'firms-layer' : undefined;
  map.addLayer({ id: 'radar-layer', type: 'raster', source: 'radar-src', layout: { visibility: vis(prefs.layers.radar) }, paint: { 'raster-opacity': 0.52 } }, before);
}

function registerLayers() {
  const L = prefs.layers;
  registerTacticalIcons();
  addOrUpdateGibsLayer();

  map.addSource('choro-src', { type: 'geojson', data: L.choropleth ? buildChoroplethGeoJSON() : EMPTY_FC });
  map.addLayer({
    id: 'choro-fill', type: 'fill', source: 'choro-src',
    layout: { visibility: vis(L.choropleth) },
    paint: {
      'fill-color': ['interpolate', ['linear'], ['get', 'intensity'], 0, 'rgba(0,0,0,0)', 2, 'rgba(99,102,241,0.22)', 15, 'rgba(245,158,11,0.34)', 45, 'rgba(239,68,68,0.46)'],
      'fill-outline-color': 'rgba(148,163,184,0.22)'
    }
  });

  map.addSource('term-src', { type: 'geojson', data: L.terminator ? computeTerminator() : EMPTY_FC });
  map.addLayer({ id: 'term-fill', type: 'fill', source: 'term-src', layout: { visibility: vis(L.terminator) }, paint: { 'fill-color': '#020617', 'fill-opacity': 0.36 } });

  if (overlayData.radarUrl) addOrUpdateRadarLayer();
  map.addSource('firms-src', { type: 'raster', tiles: [getFirmsWmsUrl()], tileSize: 256, maxzoom: 12 });
  map.addLayer({ id: 'firms-layer', type: 'raster', source: 'firms-src', layout: { visibility: vis(L.firms) }, paint: { 'raster-opacity': 0.85 } });

  map.addSource('cables-src', { type: 'geojson', data: overlayData.cables });
  map.addLayer({ id: 'cables-line', type: 'line', source: 'cables-src', layout: { visibility: vis(L.cables) }, paint: { 'line-color': '#06B6D4', 'line-width': 1.4, 'line-opacity': 0.72 } });
  map.addSource('landings-src', { type: 'geojson', data: overlayData.landings });
  map.addLayer({ id: 'landings-pts', type: 'circle', source: 'landings-src', layout: { visibility: vis(L.cables) }, paint: { 'circle-radius': 3.5, 'circle-color': '#22D3EE', 'circle-stroke-width': 1, 'circle-stroke-color': '#070A0F' } });

  map.addSource('ports-src', { type: 'geojson', data: overlayData.ports });
  map.addLayer({
    id: 'ports-pts', type: 'circle', source: 'ports-src',
    layout: { visibility: vis(L.ports) },
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 2.2, 8, 5.2],
      'circle-color': '#38BDF8',
      'circle-stroke-width': 1, 'circle-stroke-color': '#082F49'
    }
  });

  map.addSource('plants-src', { type: 'geojson', data: overlayData.plants });
  map.addLayer({
    id: 'plants-pts', type: 'circle', source: 'plants-src',
    layout: { visibility: vis(L.plants) },
    paint: {
      'circle-radius': ['case', ['get', 'isNuclear'], 5.8, 3.6],
      'circle-color': ['case', ['get', 'isNuclear'], '#EC4899', '#F59E0B'],
      'circle-stroke-width': 1, 'circle-stroke-color': '#070A0F'
    }
  });

  map.addSource('airbases-src', { type: 'geojson', data: overlayData.airbases });
  map.addLayer({
    id: 'airbases-pts', type: 'circle', source: 'airbases-src',
    layout: { visibility: vis(L.airbases) },
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 2.5, 8, 5.5],
      'circle-color': ['case', ['get', 'isMil'], '#F43F5E', '#A855F7'],
      'circle-stroke-width': 1, 'circle-stroke-color': '#FFFFFF'
    }
  });

  map.addSource('tac-airbases-src', { type: 'geojson', data: overlayData.tacAirbases });
  map.addLayer({
    id: 'tac-airbases-layer', type: 'symbol', source: 'tac-airbases-src',
    layout: {
      visibility: vis(L['tac-airbases']),
      'icon-image': ['case', ['get', 'isCivil'], 'tac-air-civ', 'tac-air-mil'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.72, 6, 0.95, 11, 1.2],
      'icon-allow-overlap': true
    }
  });
  try {
    map.addLayer({
      id: 'tac-airbases-labels', type: 'symbol', source: 'tac-airbases-src', minzoom: 6.2,
      layout: { visibility: vis(L['tac-airbases']), 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 10.5, 'text-offset': [0, 1.45], 'text-anchor': 'top', 'text-optional': true },
      paint: { 'text-color': ['case', ['get', 'isCivil'], '#D8B4FE', '#FDA4AF'], 'text-halo-color': '#070A0F', 'text-halo-width': 1.4 }
    });
  } catch {}

  map.addSource('army-bases-src', { type: 'geojson', data: overlayData.armyBases });
  map.addLayer({
    id: 'army-bases-layer', type: 'symbol', source: 'army-bases-src',
    layout: {
      visibility: vis(L['army-bases']),
      'icon-image': ['case', ['get', 'hasForeign'], 'tac-army-for', 'tac-army-std'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.76, 6, 1.0, 11, 1.25],
      'icon-allow-overlap': true
    }
  });
  try {
    map.addLayer({
      id: 'army-bases-labels', type: 'symbol', source: 'army-bases-src', minzoom: 6.2,
      layout: { visibility: vis(L['army-bases']), 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 10.5, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-optional': true },
      paint: { 'text-color': ['case', ['get', 'hasForeign'], '#FCD34D', '#6EE7B7'], 'text-halo-color': '#070A0F', 'text-halo-width': 1.4 }
    });
  } catch {}

  map.addSource('usgs-src', { type: 'geojson', data: overlayData.usgs });
  map.addLayer({
    id: 'usgs-pts', type: 'circle', source: 'usgs-src', layout: { visibility: vis(L.usgs) },
    paint: { 'circle-radius': ['interpolate', ['linear'], ['coalesce', ['get', 'mag'], 3], 2.5, 4, 7, 15], 'circle-color': 'rgba(245,158,11,0.35)', 'circle-stroke-width': 1.8, 'circle-stroke-color': '#F59E0B' }
  });
  map.addSource('eonet-src', { type: 'geojson', data: overlayData.eonet });
  map.addLayer({ id: 'eonet-pts', type: 'circle', source: 'eonet-src', layout: { visibility: vis(L.eonet) }, paint: { 'circle-radius': 6, 'circle-color': '#14B8A6', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#070A0F' } });

  map.addSource('flights-src', { type: 'geojson', data: overlayData.flights });
  map.addLayer({ id: 'flights-pts', type: 'circle', source: 'flights-src', layout: { visibility: vis(L.flights) }, paint: { 'circle-radius': 4, 'circle-color': '#38BDF8', 'circle-stroke-width': 1, 'circle-stroke-color': '#070A0F' } });

  map.addSource('mil-flights-src', { type: 'geojson', data: overlayData.milFlights });
  map.addLayer({
    id: 'mil-flights-pts', type: 'symbol', source: 'mil-flights-src',
    layout: {
      visibility: vis(L['mil-flights']),
      'icon-image': 'tac-mil-ac',
      'icon-size': 0.72,
      'icon-rotate': ['coalesce', ['get', 'heading'], 0],
      'icon-rotation-alignment': 'map',
      'icon-allow-overlap': true
    }
  });

  map.addSource('sat-track-src', { type: 'geojson', data: overlayData.satTrack });
  map.addLayer({ id: 'sat-track-line', type: 'line', source: 'sat-track-src', layout: { visibility: vis(L.satellites) }, paint: { 'line-color': '#A855F7', 'line-width': 1.6, 'line-dasharray': [3, 2] } });
  map.addSource('sat-src', { type: 'geojson', data: overlayData.satellites });
  map.addLayer({ id: 'sat-pts', type: 'circle', source: 'sat-src', layout: { visibility: vis(L.satellites) }, paint: { 'circle-radius': 5.5, 'circle-color': '#C084FC', 'circle-stroke-width': 1.8, 'circle-stroke-color': '#FFFFFF' } });

  map.addSource('rings-src', { type: 'geojson', data: ringsGeoJSON });
  map.addLayer({ id: 'rings-fill', type: 'fill', source: 'rings-src', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.06 } });
  map.addLayer({ id: 'rings-line', type: 'line', source: 'rings-src', filter: ['==', '$type', 'Polygon'], paint: { 'line-color': ['get', 'color'], 'line-width': 1.8, 'line-dasharray': [4, 2] } });
  try {
    map.addLayer({
      id: 'rings-labels', type: 'symbol', source: 'rings-src', filter: ['==', ['get', 'isLabel'], true],
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': true },
      paint: { 'text-color': ['get', 'color'], 'text-halo-color': '#070A0F', 'text-halo-width': 1.6 }
    });
  } catch {}

  map.addSource('theaters-src', { type: 'geojson', data: EMPTY_FC });
  map.addLayer({ id: 'theaters-fill', type: 'fill', source: 'theaters-src', layout: { visibility: vis(L.theaters) }, paint: { 'fill-color': '#EF4444', 'fill-opacity': 0.2 } });
  map.addLayer({ id: 'theaters-line', type: 'line', source: 'theaters-src', layout: { visibility: vis(L.theaters) }, paint: { 'line-color': '#EF4444', 'line-width': 2, 'line-dasharray': [3, 2] } });

  map.addSource('draw-src', { type: 'geojson', data: drawGeoJSON });
  map.addLayer({ id: 'draw-fill', type: 'fill', source: 'draw-src', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#F59E0B', 'fill-opacity': 0.16 } });
  map.addLayer({ id: 'draw-line', type: 'line', source: 'draw-src', paint: { 'line-color': '#38BDF8', 'line-width': 2.2, 'line-dasharray': [2, 1.5] } });
  map.addLayer({ id: 'draw-pts', type: 'circle', source: 'draw-src', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 4.5, 'circle-color': '#38BDF8', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#070A0F' } });

  map.addSource('heat-src', { type: 'geojson', data: EMPTY_FC });
  map.addLayer({
    id: 'intel-heat', type: 'heatmap', source: 'heat-src', layout: { visibility: vis(L.heat) },
    paint: {
      'heatmap-weight': ['interpolate', ['linear'], ['get', 'threat'], 0, 0.3, 100, 1.5],
      'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 1, 9, 3],
      'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 14, 9, 32],
      'heatmap-opacity': 0.8,
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.2, '#4F46E5', 0.45, '#06B6D4', 0.72, '#F59E0B', 1, '#EF4444']
    }
  });

  const showNodes = vis(L.nodes && !L.heat);
  map.addSource('intel-src', {
    type: 'geojson',
    data: EMPTY_FC,
    cluster: true,
    clusterMaxZoom: 11,
    clusterRadius: 42,
    clusterProperties: { totalEvents: ['+', ['get', 'count']] }
  });

  map.addLayer({
    id: 'intel-clusters', type: 'circle', source: 'intel-src', filter: ['has', 'point_count'],
    layout: { visibility: showNodes },
    paint: {
      'circle-color': ['step', ['coalesce', ['get', 'totalEvents'], ['get', 'point_count']], '#4F46E5', 8, '#D97706', 25, '#DC2626'],
      'circle-radius': ['step', ['coalesce', ['get', 'totalEvents'], ['get', 'point_count']], 16, 8, 21, 25, 26],
      'circle-stroke-width': 2, 'circle-stroke-color': 'rgba(255,255,255,0.85)', 'circle-opacity': 0.92
    }
  });
  map.addLayer({
    id: 'intel-halo', type: 'circle', source: 'intel-src',
    filter: ['all', ['!', ['has', 'point_count']], ['>=', ['get', 'threat'], 75]],
    layout: { visibility: showNodes },
    paint: {
      'circle-radius': ['case', ['>', ['get', 'count'], 1], 19, 14],
      'circle-color': 'rgba(239,68,68,0.28)',
      'circle-stroke-width': 1.2,
      'circle-stroke-color': 'rgba(239,68,68,0.75)'
    }
  });
  map.addLayer({
    id: 'intel-points', type: 'circle', source: 'intel-src', filter: ['!', ['has', 'point_count']],
    layout: { visibility: showNodes },
    paint: {
      'circle-radius': [
        'case',
        ['>', ['get', 'count'], 1], 12.5,
        ['>=', ['get', 'threat'], 75], 8,
        6.5
      ],
      'circle-color': [
        'case',
        ['>=', ['get', 'threat'], 75], '#EF4444',
        ['>=', ['get', 'threat'], 55], '#F59E0B',
        ['get', 'corroborated'], '#10B981',
        '#6366F1'
      ],
      'circle-stroke-width': 2, 'circle-stroke-color': '#F8FAFC'
    }
  });
  try {
    map.addLayer({
      id: 'intel-cluster-count', type: 'symbol', source: 'intel-src', filter: ['has', 'point_count'],
      layout: {
        visibility: showNodes,
        'text-field': ['to-string', ['coalesce', ['get', 'totalEvents'], ['get', 'point_count']]],
        'text-font': ['Noto Sans Bold'],
        'text-size': 12,
        'text-allow-overlap': true
      },
      paint: { 'text-color': '#FFFFFF' }
    });
    map.addLayer({
      id: 'intel-point-count',
      type: 'symbol',
      source: 'intel-src',
      filter: ['all', ['!', ['has', 'point_count']], ['>', ['get', 'count'], 1]],
      layout: {
        visibility: showNodes,
        'text-field': ['to-string', ['get', 'count']],
        'text-font': ['Noto Sans Bold'],
        'text-size': 11,
        'text-allow-overlap': true
      },
      paint: { 'text-color': '#FFFFFF' }
    });
  } catch {}
}

function updateLayerVis() {
  if (!map || !styleReady) return;
  const L = prefs.layers;
  if (L.terminator) map.getSource('term-src')?.setData(computeTerminator());
  if (L.choropleth) map.getSource('choro-src')?.setData(buildChoroplethGeoJSON());

  const setV = (ids, on) => ids.forEach((id) => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis(on)); });
  setV(['intel-clusters', 'intel-cluster-count', 'intel-halo', 'intel-points', 'intel-point-count'], L.nodes && !L.heat);
  setV(['intel-heat'], L.heat);
  setV(['theaters-fill', 'theaters-line'], L.theaters);
  setV(['choro-fill'], L.choropleth);
  setV(['tac-airbases-layer', 'tac-airbases-labels'], L['tac-airbases']);
  setV(['army-bases-layer', 'army-bases-labels'], L['army-bases']);
  setV(['ports-pts'], L.ports);
  setV(['cables-line', 'landings-pts'], L.cables);
  setV(['plants-pts'], L.plants);
  setV(['airbases-pts'], L.airbases);
  setV(['gibs-layer'], L.gibs);
  setV(['mil-flights-pts'], L['mil-flights']);
  setV(['sat-pts', 'sat-track-line'], L.satellites);
  setV(['flights-pts'], L.flights);
  setV(['usgs-pts'], L.usgs);
  setV(['eonet-pts'], L.eonet);
  setV(['firms-layer'], L.firms);
  setV(['radar-layer'], L.radar);
  setV(['term-fill'], L.terminator);
}

function syncIntelToMap() {
  if (!map || !styleReady || !map.getSource('intel-src')) return;

  const groups = new Map();
  filtered.forEach((n) => {
    const k = coordKeyFor(n);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(n);
  });

  const features = [];
  groups.forEach((items) => {
    const lead = items[0];
    features.push({
      type: 'Feature',
      properties: {
        locName: lead.loc.n,
        count: items.length,
        threat: Math.max(...items.map((i) => i.threat_analysis?.score ?? 0)),
        corroborated: items.some((i) => i.corroborated),
        ids: JSON.stringify(items.map((i) => i.id))
      },
      geometry: { type: 'Point', coordinates: [lead.loc.lng, lead.loc.lat] }
    });
  });

  map.getSource('intel-src').setData({ type: 'FeatureCollection', features });
  map.getSource('heat-src')?.setData({
    type: 'FeatureCollection',
    features: filtered.map((n) => ({
      type: 'Feature',
      properties: { threat: n.threat_analysis?.score ?? 35 },
      geometry: { type: 'Point', coordinates: [n.loc.lng, n.loc.lat] }
    }))
  });
  map.getSource('theaters-src')?.setData(computeTheaters(filtered));
  if (prefs.layers.choropleth) map.getSource('choro-src')?.setData(buildChoroplethGeoJSON());
}

function populateCategorySelect() {
  const sel = document.getElementById('geo-cat-select');
  if (!sel) return;
  const cats = Array.from(new Set(store.intel.map((n) => n.catLabel))).sort();
  sel.innerHTML = `<option value="all">All Intelligence Categories (${store.intel.length})</option>` +
    cats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
  sel.value = cats.includes(catFilter) ? catFilter : 'all';
}

function applyMapFilters() {
  const q = searchQ.trim().toLowerCase();
  filtered = store.intel.filter((n) => {
    if (n.time > scrubTime) return false;
    if (catFilter !== 'all' && n.catLabel !== catFilter) return false;
    if (quickMode === 'critical' && (n.threat_analysis?.score ?? 0) < 75) return false;
    if (quickMode === 'verified' && !n.corroborated) return false;
    if (quickMode === 'strategic' && !n.critical_infra && !n.geopolitics && !n.cable_landing && !n.strategic_port) return false;
    if (quickMode === 'sanctioned' && !(n.sanctionedHits?.length)) return false;
    if (q && !`${n.title} ${n.loc.n} ${n.source}`.toLowerCase().includes(q)) return false;
    if (geofencePoly && window.turf) {
      try { if (!turf.booleanPointInPolygon(turf.point([n.loc.lng, n.loc.lat]), geofencePoly)) return false; } catch {}
    }
    return true;
  });

  document.getElementById('geo-count').textContent = String(filtered.length);
  renderMapFeed();
  syncIntelToMap();
}

function renderMapFeed({ scrollToSelected = false } = {}) {
  const list = document.getElementById('geo-feed-list');
  if (!filtered.length) {
    list.innerHTML = '<div class="empty-box">No events match active map filters.</div>';
    return;
  }

  const selIdx = selectedId ? filtered.findIndex((n) => n.id === selectedId) : -1;
  const renderLimit = Math.max(120, selIdx >= 0 ? selIdx + 10 : 120);

  const frag = document.createDocumentFragment();
  let selectedCard = null;

  filtered.slice(0, renderLimit).forEach((n) => {
    const score = n.threat_analysis?.score ?? 0;
    const sev = score >= 75 ? 'crit' : score >= 55 ? 'med' : n.corroborated ? 'low' : '';
    const isSel = selectedId === n.id;
    const card = document.createElement('div');
    card.className = `geo-item ${sev} ${isSel ? 'selected' : ''}`;
    card.dataset.id = n.id;
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:10px;color:var(--text-muted);margin-bottom:4px;">
        <span>${escapeHTML(n.catLabel)}${n.sanctionedHits?.length ? ' · <strong style="color:#EF4444;">SANCTIONED</strong>' : ''}</span>
        <span>${escapeHTML(n.displayDate)}</span>
      </div>
      <div style="font-size:12.5px;font-weight:600;line-height:1.35;margin-bottom:5px;">${escapeHTML(n.title)}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-family:var(--font-mono);font-size:10px;">
        <span class="muted">${escapeHTML(n.source)}</span>
        <span class="tag tag-brand">${escapeHTML(n.loc.n)}</span>
      </div>
    `;
    card.addEventListener('click', () => focusIntel(n.id, { openPopup: !isMobileViewport(), fly: true }));
    if (isSel) selectedCard = card;
    frag.appendChild(card);
  });

  list.innerHTML = '';
  list.appendChild(frag);

  if (scrollToSelected && selectedCard) {
    requestAnimationFrame(() => {
      selectedCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}

function focusIntel(id, { openPopup = true, fly = true, keepBackToList = false } = {}) {
  const item = store.intel.find((n) => n.id === id);
  if (!item) return;

  if (!filtered.some((n) => n.id === id)) {
    searchQ = '';
    quickMode = 'all';
    catFilter = 'all';
    scrubTime = Infinity;
    const sEl = document.getElementById('geo-search');
    if (sEl) sEl.value = '';
    const cEl = document.getElementById('geo-cat-select');
    if (cEl) cEl.value = 'all';
    document.querySelectorAll('#geo-quick-chips .geo-chip').forEach((x) => x.classList.toggle('active', x.dataset.q === 'all'));
    applyMapFilters();
  }

  selectedId = id;
  const mobile = isMobileViewport();
  const coLocated = getCoLocatedItems(item);

  if (mobile) {
    document.getElementById('geo-feed')?.classList.remove('mob-open');
    closeMobilePointSheet({ clearItems: false });
    clearPopup();
    // Keep "← List (N)" button available whenever 2+ reports share this location
    activeMobPointItems = coLocated.length > 1 ? coLocated : (keepBackToList ? activeMobPointItems : []);
  }

  openDossier(item);
  updateDossierBackButton();
  renderMapFeed({ scrollToSelected: true });

  if (!mobile) {
    if (openPopup && coLocated.length > 1) {
      openPointListPopup(coLocated, id);
    } else {
      clearPopup();
    }
  }

  if (fly && map) {
    const pad = !mobile
      ? { top: 60, bottom: 70, left: 30, right: 480 }
      : { top: 55, bottom: 200, left: 16, right: 16 };
    map.flyTo({
      center: [item.loc.lng, item.loc.lat],
      zoom: Math.max(map.getZoom(), 7.5),
      padding: pad,
      duration: 850
    });
  }
}

function tryPendingFocus() {
  if (!pendingFocusId || !styleReady || !store.intel.length) return;
  if (store.intel.some((n) => n.id === pendingFocusId)) {
    const id = pendingFocusId;
    pendingFocusId = null;
    focusIntel(id, { openPopup: !isMobileViewport(), fly: true });
  }
}

// =========================================================================
// INTEL DOSSIER WITH PERSISTENT AI CACHE (REFRESH + CLEAR BUTTONS)
// =========================================================================
function renderDossierToolPayload(container, toolKey, record) {
  if (!record) return;
  if (toolKey === 'similar') {
    const matches = Array.isArray(record.matches) ? record.matches : [];
    if (!matches.length) {
      container.textContent = record.note || 'No semantically similar incidents found above 0.68 cosine similarity yet.';
    } else {
      container.innerHTML = `<div style="font-weight:700;margin-bottom:6px;color:var(--cyan);">VECTORIZE SEMANTIC MATCHES (${matches.length}):</div>` +
        matches.map((m) => `<div style="margin-bottom:8px;"><a href="./map.html?focus=${encodeURIComponent(m.id)}" style="color:var(--text-primary);font-weight:600;">${escapeHTML(m.title || m.id)}</a><br><span class="muted">${Math.round((m.similarity || 0) * 100)}% match · ${escapeHTML(m.loc || '')} · ${escapeHTML(m.source || '')}</span></div>`).join('');
    }
    return;
  }
  if (toolKey === 'gdelt') {
    const arts = Array.isArray(record.articles) ? record.articles : [];
    if (!arts.length) {
      container.textContent = record.text || 'No matching global GDELT articles found in recent window.';
    } else {
      container.innerHTML = `<div style="font-weight:700;margin-bottom:6px;color:var(--cyan);">GDELT 2.0 CORROBORATING COVERAGE (${arts.length}):</div>` +
        arts.map((a) => `<div style="margin-bottom:8px;"><a href="${escapeHTML(a.url)}" target="_blank" rel="noopener" style="color:var(--text-primary);font-weight:600;">${escapeHTML(a.title)}</a><br><span class="muted">${escapeHTML(a.domain || '')} · ${escapeHTML(a.sourcecountry || '')}</span></div>`).join('');
    }
    return;
  }
  container.textContent = record.text || '';
}

function openDossier(item) {
  const drawer = document.getElementById('geo-dossier');
  const body = document.getElementById('dos-body');
  document.getElementById('dos-cat').textContent = item.catLabel;

  const t = item.threat_analysis;
  const tm = threatMeta(t?.score);
  const safeDesc = sanitizeHTML(item.desc);
  const coords = formatTacticalCoords(item.loc.lat, item.loc.lng);
  const extLinks = getExternalGeointLinks(item.loc.lat, item.loc.lng);

  const mediaHtml = item.video
    ? `<div class="d-media"><video controls autoplay muted playsinline loop src="${escapeHTML(item.video)}"></video></div>`
    : item.image
      ? `<div class="d-media"><img id="dos-media-img" src="${escapeHTML(item.image)}" alt="Intel Media" referrerpolicy="no-referrer" loading="eager" /></div>`
      : '';

  body.innerHTML = `
    <h2 style="margin:0;font-size:16px;font-weight:800;line-height:1.35;">${escapeHTML(item.title)}</h2>
    <div class="mono muted" style="font-size:11px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
      <span>${escapeHTML(item.source)}</span><span>•</span><span>${escapeHTML(item.displayDate)}</span>
      <span class="tag tag-brand">${escapeHTML(item.loc.n)}</span>
      ${item.geoPrecision ? `<span class="tag tag-low">${escapeHTML(item.geoPrecision)}</span>` : ''}
      ${item.confidence ? `<span class="tag tag-neutral">CONF ${item.confidence}%</span>` : ''}
    </div>
    <div class="mono muted" style="font-size:10.5px;padding:6px 9px;background:var(--bg-app);border-radius:5px;border:1px solid var(--border-subtle);">
      DEC: ${escapeHTML(coords.decimal)}<br>
      MGRS: <strong style="color:var(--cyan);">${escapeHTML(coords.mgrs)}</strong> · DMS: ${escapeHTML(coords.dms)}
    </div>
    ${t ? `
      <div class="dossier-metrics">
        <div class="d-metric"><div class="mono muted" style="font-size:9.5px;">AI THREAT</div><div class="mono" style="font-size:16px;font-weight:800;color:${tm.color};">${t.score}/100</div></div>
        <div class="d-metric"><div class="mono muted" style="font-size:9.5px;">SENTIMENT</div><div class="mono" style="font-size:16px;font-weight:800;">${t.sentiment > 0 ? '+' : ''}${t.sentiment}</div></div>
        <div class="d-metric"><div class="mono muted" style="font-size:9.5px;">VECTOR</div><div class="mono" style="font-size:11px;font-weight:800;color:${tm.color};">${escapeHTML(String(t.vectorStatus || '--'))}</div></div>
      </div>
    ` : ''}
    ${item.sanctionedHits?.length ? `<div class="d-callout red"><strong>OPENSANCTIONS WATCHLIST MATCH:</strong> ${item.sanctionedHits.map((s) => `${escapeHTML(s.name)} (${escapeHTML(s.schema)} · ${escapeHTML(s.dataset)})`).join(', ')}</div>` : ''}
    ${item.compoundSignals?.length ? `<div class="d-callout red"><strong>COMPOUND CORRELATION ALERT:</strong> ${escapeHTML(item.compoundSignals.join(' + '))}</div>` : ''}
    ${item.kevMatches?.length ? `<div class="d-callout red"><strong>CISA KEV EXPLOITED CVE:</strong> ${item.kevMatches.map((k) => `${escapeHTML(k.cveID)} (${escapeHTML(k.vendorProject)})`).join(', ')}</div>` : ''}
    ${item.critical_infra ? `<div class="d-callout red"><strong>CRITICAL INFRASTRUCTURE:</strong> ~${escapeHTML(String(item.critical_infra.proximityKm))} km from <u>${escapeHTML(item.critical_infra.name)}</u>.</div>` : ''}
    ${item.strategic_port ? `<div class="d-callout"><strong>STRATEGIC PORT PROXIMITY:</strong> ~${escapeHTML(String(item.strategic_port.proximityKm))} km from <u>${escapeHTML(item.strategic_port.name)}</u>.</div>` : ''}
    ${item.cable_landing ? `<div class="d-callout"><strong>SUBMARINE CABLE LANDING:</strong> ~${escapeHTML(String(item.cable_landing.proximityKm))} km from <u>${escapeHTML(item.cable_landing.name)}</u>.</div>` : ''}
    ${item.geopolitics ? `<div class="d-callout"><strong>STRATEGIC CORRIDOR:</strong> ~${escapeHTML(String(item.geopolitics.proximityKm))} km from <u>${escapeHTML(item.geopolitics.corridorName)}</u>.</div>` : ''}
    ${item.historical_context ? `<div class="d-callout amber"><strong>HISTORICAL CONTEXT (${escapeHTML(item.historical_context.regionName)}):</strong> ${escapeHTML(item.historical_context.summary || '')}</div>` : ''}
    ${item.cred && item.cred.score < 100 && item.cred.flags?.length ? `<div class="d-callout amber"><strong>CREDIBILITY (${item.cred.score}/100):</strong> ${escapeHTML(item.cred.flags.join(', '))}</div>` : ''}
    ${mediaHtml}
    <div style="display:flex;flex-wrap:wrap;gap:6px;">
      <button id="dos-pin" class="btn btn-sm btn-primary">Pin to Case</button>
      <button id="dos-rings" class="btn btn-sm">Range Rings</button>
      <button id="dos-similar" class="btn btn-sm">Similar (Vector)</button>
      <button id="dos-gdelt" class="btn btn-sm">GDELT</button>
      ${item.image ? '<button id="dos-vision" class="btn btn-sm">AI Vision</button>' : ''}
      ${item.image ? '<button id="dos-exif" class="btn btn-sm">EXIF</button>' : ''}
      <a class="btn btn-sm" href="./graph.html?focus=${encodeURIComponent(item.id)}">Graph</a>
      <button id="dos-copy" class="btn btn-sm">Copy MGRS</button>
    </div>

    <div id="dos-extra-wrap" class="d-extra-wrap hidden">
      <div class="d-extra-head">
        <div>
          <span id="dos-extra-title" class="mono" style="font-size:10.5px;font-weight:800;color:var(--cyan);">SAVED ANALYSIS</span>
          <span id="dos-extra-time" class="mono muted" style="font-size:10px;margin-left:6px;"></span>
        </div>
        <div style="display:flex;gap:5px;">
          <button id="dos-extra-refresh" class="btn btn-sm" style="height:22px;font-size:10.5px;">Refresh</button>
          <button id="dos-extra-clear" class="btn btn-sm btn-danger" style="height:22px;font-size:10.5px;">Clear</button>
        </div>
      </div>
      <div id="dos-extra-tabs" class="d-extra-tabs hidden"></div>
      <div id="dos-extra-out" class="d-exif"></div>
    </div>

    <div style="padding:12px;border-radius:6px;background:var(--bg-app);border:1px solid var(--border-subtle);font-size:13px;line-height:1.6;white-space:pre-wrap;">${safeDesc || 'No extended description provided.'}</div>
    <div style="display:flex;flex-wrap:wrap;gap:5px;">
      ${extLinks.map((l) => `<a class="btn btn-ghost btn-sm" href="${l.url}" target="_blank" rel="noopener noreferrer">${escapeHTML(l.label)} &nearr;</a>`).join('')}
    </div>
    <a class="btn btn-primary" href="${escapeHTML(item.link)}" target="_blank" rel="noopener noreferrer">Open Original Transmission &nearr;</a>
  `;

  drawer.classList.remove('hidden');
  body.scrollTop = 0;

  const imgEl = body.querySelector('#dos-media-img');
  imgEl?.addEventListener('error', () => {
    const wrap = imgEl.parentElement;
    if (wrap) {
      wrap.innerHTML = `<div class="mono muted" style="padding:12px;font-size:11px;text-align:center;">Remote image blocked direct embed by publisher. Use <strong>AI Vision</strong> or <strong>Open Original Transmission</strong>.</div>`;
    }
  });

  const extraWrap = body.querySelector('#dos-extra-wrap');
  const extraTitle = body.querySelector('#dos-extra-title');
  const extraTime = body.querySelector('#dos-extra-time');
  const extraTabs = body.querySelector('#dos-extra-tabs');
  const extraOut = body.querySelector('#dos-extra-out');
  const extraRefreshBtn = body.querySelector('#dos-extra-refresh');
  const extraClearBtn = body.querySelector('#dos-extra-clear');

  let activeToolKey = null;

  const renderSavedTabs = () => {
    const rec = getDossierCache(item.id);
    const savedKeys = rec?.tools ? Object.keys(rec.tools) : [];
    if (savedKeys.length <= 1) {
      extraTabs.classList.add('hidden');
      extraTabs.innerHTML = '';
      return;
    }
    extraTabs.classList.remove('hidden');
    extraTabs.innerHTML = savedKeys.map((k) =>
      `<button class="btn btn-sm ${k === activeToolKey ? 'btn-primary' : ''}" data-tk="${k}" style="height:22px;font-size:10px;">${escapeHTML(DOSSIER_TOOL_LABELS[k] || k)}</button>`
    ).join('');
    extraTabs.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => showCachedTool(b.dataset.tk));
    });
  };

  const showCachedTool = (toolKey, { scroll = false } = {}) => {
    const saved = getDossierToolResult(item.id, toolKey);
    if (!saved) return false;
    activeToolKey = toolKey;
    extraWrap.classList.remove('hidden');
    extraTitle.textContent = (DOSSIER_TOOL_LABELS[toolKey] || toolKey).toUpperCase();
    extraTime.textContent = saved.savedAt ? `Saved ${new Date(saved.savedAt).toLocaleTimeString()}` : '';
    renderDossierToolPayload(extraOut, toolKey, saved);
    renderSavedTabs();
    if (scroll) extraWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return true;
  };

  const runTool = async (toolKey, { force = false } = {}) => {
    if (!force && showCachedTool(toolKey, { scroll: true })) return;

    activeToolKey = toolKey;
    extraWrap.classList.remove('hidden');
    extraTitle.textContent = (DOSSIER_TOOL_LABELS[toolKey] || toolKey).toUpperCase();
    extraTime.textContent = 'Running...';
    extraRefreshBtn.disabled = true;
    extraWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    try {
      if (toolKey === 'similar') {
        extraOut.textContent = 'Querying Cloudflare Vectorize (bge-m3 multilingual embeddings)...';
        const data = await fetchSimilarIntel(item.id);
        const saved = saveDossierToolResult(item.id, 'similar', { matches: data?.matches || [], note: data?.note || '' });
        renderDossierToolPayload(extraOut, 'similar', saved);
        extraTime.textContent = `Saved ${new Date(saved.savedAt).toLocaleTimeString()}`;
      } else if (toolKey === 'vision') {
        extraOut.textContent = 'Running Multimodal IMINT inspection via Gemini Vision / Llama 3.2 Vision...';
        const res = await analyzeImageVision({ imageUrl: item.image, context: `${item.title} (${item.loc.n})` });
        const saved = saveDossierToolResult(item.id, 'vision', { text: `[IMINT ANALYSIS · ${res.provider}]\n\n${res.analysis}` });
        renderDossierToolPayload(extraOut, 'vision', saved);
        extraTime.textContent = `Saved ${new Date(saved.savedAt).toLocaleTimeString()}`;
      } else if (toolKey === 'gdelt') {
        const keywords = item.title.replace(/[^a-zA-Z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 4).slice(0, 4).join(' ');
        extraOut.textContent = `Querying GDELT 2.0 press for: "${keywords}"...`;
        const arts = await queryGdeltDoc(keywords || item.loc.n, 6);
        const saved = saveDossierToolResult(item.id, 'gdelt', { articles: arts, text: 'No matching global GDELT articles found in recent window.' });
        renderDossierToolPayload(extraOut, 'gdelt', saved);
        extraTime.textContent = `Saved ${new Date(saved.savedAt).toLocaleTimeString()}`;
      } else if (toolKey === 'exif') {
        extraOut.textContent = `Parsing EXIF metadata from ${item.image}...`;
        const data = window.exifr ? await exifr.parse(item.image) : null;
        const text = data && Object.keys(data).length
          ? JSON.stringify(data, null, 2)
          : 'No EXIF metadata embedded (stripped by publisher or CORS restricted).';
        const saved = saveDossierToolResult(item.id, 'exif', { text });
        renderDossierToolPayload(extraOut, 'exif', saved);
        extraTime.textContent = `Saved ${new Date(saved.savedAt).toLocaleTimeString()}`;
      }
      renderSavedTabs();
    } catch (err) {
      extraOut.textContent = `${DOSSIER_TOOL_LABELS[toolKey] || toolKey} failed: ${err.message}`;
      extraTime.textContent = 'Error';
    } finally {
      extraRefreshBtn.disabled = false;
    }
  };

  const cachedArticle = getDossierCache(item.id);
  if (cachedArticle?.activeTool && cachedArticle.tools?.[cachedArticle.activeTool]) {
    showCachedTool(cachedArticle.activeTool, { scroll: false });
  }

  extraRefreshBtn?.addEventListener('click', () => {
    if (activeToolKey) runTool(activeToolKey, { force: true });
  });

  extraClearBtn?.addEventListener('click', () => {
    if (!activeToolKey) return;
    clearDossierToolResult(item.id, activeToolKey);
    const nextCache = getDossierCache(item.id);
    if (nextCache?.activeTool && nextCache.tools?.[nextCache.activeTool]) {
      showCachedTool(nextCache.activeTool);
    } else {
      activeToolKey = null;
      extraWrap.classList.add('hidden');
      extraOut.textContent = '';
    }
    toast('Cleared cached analysis', 'ok');
  });

  body.querySelector('#dos-pin')?.addEventListener('click', () => openPinToCaseModal(item));
  body.querySelector('#dos-rings')?.addEventListener('click', () => {
    if (isMobileViewport()) closeDossier({ alsoClosePointPopup: false });
    plotRangeRings(item.loc.lat, item.loc.lng, item.loc.n);
  });
  body.querySelector('#dos-copy')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(`${coords.decimal} | MGRS ${coords.mgrs}`);
    toast('Decimal + MGRS coordinates copied', 'ok');
  });

  body.querySelector('#dos-similar')?.addEventListener('click', () => runTool('similar', { force: false }));
  body.querySelector('#dos-vision')?.addEventListener('click', () => runTool('vision', { force: false }));
  body.querySelector('#dos-gdelt')?.addEventListener('click', () => runTool('gdelt', { force: false }));
  body.querySelector('#dos-exif')?.addEventListener('click', () => runTool('exif', { force: false }));
}

// --- Spatial Drawing (Distance & Geofence) ---
function setDraw(mode) {
  if (drawMode === mode) { stopDraw(); return; }
  drawMode = mode;
  drawPts = [];
  map.getCanvas().style.cursor = 'crosshair';
  map.doubleClickZoom.disable();
  document.getElementById('btn-geo-measure').classList.toggle('active', mode === 'measure');
  document.getElementById('btn-geo-geofence').classList.toggle('active', mode === 'geofence');
  document.getElementById('geo-ms-banner').classList.remove('hidden');
  document.getElementById('geo-ms-text').textContent = mode === 'measure'
    ? 'DISTANCE MODE: Click points, double-click to finish'
    : 'GEOFENCE MODE: Click 3+ vertices, double-click to lock';
}

function stopDraw() {
  drawMode = null;
  map.getCanvas().style.cursor = '';
  map.doubleClickZoom.enable();
  document.getElementById('btn-geo-measure').classList.remove('active');
  document.getElementById('btn-geo-geofence').classList.remove('active');
}

function updateDrawPreview() {
  const feats = drawPts.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } }));
  if (drawMode === 'measure' && drawPts.length >= 2) {
    const line = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: drawPts } };
    feats.push(line);
    const km = turf.length(line, { units: 'kilometers' });
    document.getElementById('geo-ms-text').textContent = `DISTANCE: ${km.toFixed(2)} KM (${(km * 0.539957).toFixed(1)} NM) — Double-click to lock`;
  } else if (drawMode === 'geofence' && drawPts.length >= 2) {
    feats.push({
      type: 'Feature', properties: {},
      geometry: drawPts.length >= 3 ? { type: 'Polygon', coordinates: [[...drawPts, drawPts[0]]] } : { type: 'LineString', coordinates: drawPts }
    });
  }
  drawGeoJSON = { type: 'FeatureCollection', features: feats };
  map.getSource('draw-src')?.setData(drawGeoJSON);
}

function finishDraw() {
  if (drawMode === 'measure' && drawPts.length >= 2) {
    const line = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: drawPts } };
    const km = turf.length(line, { units: 'kilometers' });
    document.getElementById('geo-ms-text').textContent = `LOCKED: ${km.toFixed(2)} KM (${(km * 0.539957).toFixed(1)} NM)`;
    stopDraw();
    return;
  }
  if (drawMode === 'geofence' && drawPts.length >= 3) {
    geofencePoly = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...drawPts, drawPts[0]]] } };
    drawGeoJSON = { type: 'FeatureCollection', features: [geofencePoly] };
    map.getSource('draw-src')?.setData(drawGeoJSON);
    const area = turf.area(geofencePoly) / 1e6;
    document.getElementById('geo-ms-banner').classList.add('hidden');
    const gfb = document.getElementById('geo-gf-banner');
    gfb.classList.remove('hidden', 'geo-banner-breach');
    document.getElementById('geo-gf-text').textContent = `SPATIAL GEOFENCE ACTIVE (${area.toFixed(1)} SQ KM)`;
    stopDraw();
    applyMapFilters();
    toast('Geofence perimeter locked', 'ok');
    return;
  }
  clearDrawings();
}

function clearDrawings() {
  stopDraw();
  drawPts = [];
  geofencePoly = null;
  drawGeoJSON = EMPTY_FC;
  map?.getSource('draw-src')?.setData(drawGeoJSON);
  document.getElementById('geo-gf-banner').classList.add('hidden');
  document.getElementById('geo-ms-banner').classList.add('hidden');
  clearRangeRings();
  applyMapFilters();
}

function checkGeofenceBreaches(items) {
  if (!geofencePoly || !lastKnownIds.size || !window.turf) return;
  const fresh = items.filter((n) => !lastKnownIds.has(n.id) && turf.booleanPointInPolygon(turf.point([n.loc.lng, n.loc.lat]), geofencePoly));
  if (!fresh.length) return;
  document.getElementById('geo-gf-banner').classList.add('geo-banner-breach');
  document.getElementById('geo-gf-text').textContent = `BREACH: ${fresh.length} NEW EVENT(S) IN GEOFENCE`;
  toast(`Geofence Breach: ${fresh[0].title}`, 'err');
}

function showPopup(lngLat, title, html, accentColor = 'var(--brand)', onMount = null) {
  clearPopup();
  closeMobilePointSheet({ clearItems: false });
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `<div class="mono" style="font-size:11px;font-weight:800;color:${accentColor};margin-bottom:6px;letter-spacing:0.5px;">${escapeHTML(title)}</div><div style="font-size:12px;line-height:1.45;max-height:270px;overflow-y:auto;">${html}</div>`;
  wrapper.addEventListener('click', (ev) => ev.stopPropagation());
  if (typeof onMount === 'function') onMount(wrapper);
  activePopup = new maplibregl.Popup({ offset: 12, closeOnClick: false }).setLngLat(lngLat).setDOMContent(wrapper).addTo(map);
}

async function init() {
  await bootEnterprisePage({ pageId: 'map', title: 'GEOINT Operations Center', fullBleed: true });

  syncMapBasemapWithTheme(getThemeConfig());
  window.addEventListener('yn:theme-changed', (ev) => syncMapBasemapWithTheme(ev.detail));

  map = new maplibregl.Map({
    container: 'geo-map',
    style: buildBasemapStyle(prefs.basemap),
    center: prefs.center,
    zoom: prefs.zoom,
    minZoom: 1.5,
    maxZoom: 18,
    antialias: false,
    attributionControl: { compact: true }
  });

  map.on('style.load', () => {
    styleReady = true;
    try { map.setProjection({ type: prefs.projection === 'globe' ? 'globe' : 'mercator' }); } catch {}
    registerLayers();
    syncIntelToMap();
    tryPendingFocus();
  });
  map.on('load', () => {
    styleReady = true;
    syncIntelToMap();
    tryPendingFocus();
  });

  map.on('mousemove', (e) => {
    lastCursorPos = { lat: e.lngLat.lat, lng: e.lngLat.lng };
    updateCoordReadout();
  });

  document.getElementById('geo-coords')?.addEventListener('click', () => {
    coordMode = coordMode === 'dec' ? 'mgrs' : coordMode === 'mgrs' ? 'dms' : 'dec';
    updateCoordReadout();
  });

  map.on('moveend', () => {
    const c = map.getCenter();
    prefs.center = [c.lng, c.lat];
    prefs.zoom = map.getZoom();
    savePrefs();
    if (prefs.layers.flights) refreshViewportFlights();
  });

  const clickable = [
    'intel-clusters', 'intel-points', 'intel-point-count', 'theaters-fill',
    'tac-airbases-layer', 'army-bases-layer', 'ports-pts',
    'plants-pts', 'airbases-pts', 'landings-pts', 'cables-line',
    'sat-pts', 'flights-pts', 'mil-flights-pts', 'usgs-pts', 'eonet-pts'
  ];

  // Global Map Click: Handle Drawing OR Auto-Close Open Dossier / Mobile List Sheet
  map.on('click', (e) => {
    if (drawMode) {
      drawPts.push([e.lngLat.lng, e.lngLat.lat]);
      updateDrawPreview();
      return;
    }
    const intelLayers = ['intel-points', 'intel-point-count'].filter((lid) => map.getLayer(lid));
    const intelHits = intelLayers.length ? map.queryRenderedFeatures(e.point, { layers: intelLayers }) : [];
    const allInteractive = clickable.filter((lid) => map.getLayer(lid));
    const anyHits = allInteractive.length ? map.queryRenderedFeatures(e.point, { layers: allInteractive }) : [];

    if (!intelHits.length) {
      closeDossier({ alsoClosePointPopup: anyHits.length === 0 });
    }
  });
  map.on('dblclick', (e) => { if (!drawMode) return; e.preventDefault(); finishDraw(); });

  clickable.forEach((lid) => {
    map.on('mouseenter', lid, () => { if (!drawMode) map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', lid, () => { if (!drawMode) map.getCanvas().style.cursor = ''; });
  });

  map.on('click', 'intel-clusters', async (e) => {
    if (drawMode) return;
    closeDossier({ alsoClosePointPopup: true });
    const f = e.features?.[0];
    if (!f) return;
    try {
      const z = await map.getSource('intel-src').getClusterExpansionZoom(f.properties.cluster_id);
      map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(15, z + 0.5) });
    } catch {}
  });

  // Pin Click Behavior:
  // - Single news item: opens full Intel Dossier directly (mobile & desktop)
  // - Multiple news items on MOBILE: opens full-width Point News List Bottom Sheet FIRST (tap an item -> opens full Dossier with "← List")
  // - Multiple news items on DESKTOP: opens synchronized Point List Popup + Side Intel Dossier simultaneously
  const onIntelPointClick = (e) => {
    if (drawMode) return;
    const f = e.features?.[0];
    if (!f) return;
    const ids = JSON.parse(f.properties.ids || '[]');
    if (!ids.length) return;

    if (ids.length === 1) {
      activeMobPointItems = [];
      focusIntel(ids[0], { openPopup: false, fly: false });
      return;
    }

    const items = ids.map((id) => store.intel.find((n) => n.id === id)).filter(Boolean);
    if (!items.length) return;

    if (isMobileViewport()) {
      openMobilePointSheet(items, selectedId);
      return;
    }

    const pickId = ids.includes(selectedId) ? selectedId : ids[0];
    focusIntel(pickId, { openPopup: true, fly: false });
  };
  map.on('click', 'intel-points', onIntelPointClick);
  map.on('click', 'intel-point-count', onIntelPointClick);

  map.on('click', 'tac-airbases-layer', (e) => {
    if (drawMode) return;
    const hits = map.queryRenderedFeatures(e.point, { layers: ['tac-airbases-layer'] });
    if (!hits.length) return;
    const seen = new Set();
    const cards = [];
    hits.forEach((h) => {
      const p = h.properties;
      const key = `${p.name}|${p.type}`;
      if (seen.has(key)) return;
      seen.add(key);
      const isCiv = p.isCivil === true || p.isCivil === 'true';
      cards.push(`
        <div class="tac-pop-card" style="border-left:3px solid ${isCiv ? '#A855F7' : '#F43F5E'};">
          <div class="tac-pop-name">${escapeHTML(p.name)}</div>
          <div class="tac-pop-grid">
            <span class="tac-pop-k">COUNTRY</span><span>${escapeHTML(p.country)}</span>
            <span class="tac-pop-k">ROLE</span><span style="color:${isCiv ? '#D8B4FE' : '#FDA4AF'};">${escapeHTML(p.type)}</span>
            <span class="tac-pop-k">COORDS</span><span>${escapeHTML(p.coords)}</span>
          </div>
        </div>
      `);
    });
    const lead = hits[0].properties;
    const [lng, lat] = hits[0].geometry.coordinates;
    const html = `${cards.join('')}<button class="btn btn-sm btn-primary pop-ring-btn" style="width:100%;margin-top:6px;">Plot Combat Range Rings (50–1500 km)</button>`;
    showPopup(e.lngLat, cards.length > 1 ? `TACTICAL AIRBASE HUB (${cards.length} UNITS)` : (lead.isCivil ? 'CIVIL AVIATION HUB' : 'TACTICAL AIRBASE'), html, lead.isCivil ? '#A855F7' : '#F43F5E', (el) => {
      el.querySelector('.pop-ring-btn')?.addEventListener('click', () => { clearPopup(); plotRangeRings(lat, lng, lead.name); });
    });
  });

  map.on('click', 'army-bases-layer', (e) => {
    if (drawMode) return;
    const hits = map.queryRenderedFeatures(e.point, { layers: ['army-bases-layer'] });
    if (!hits.length) return;
    const seen = new Set();
    const cards = [];
    hits.forEach((h) => {
      const p = h.properties;
      const key = `${p.name}|${p.operator}`;
      if (seen.has(key)) return;
      seen.add(key);
      const hasFor = p.hasForeign === true || p.hasForeign === 'true';
      cards.push(`
        <div class="tac-pop-card" style="border-left:3px solid ${hasFor ? '#F59E0B' : '#10B981'};">
          <div class="tac-pop-name">${escapeHTML(p.name)}</div>
          <div class="tac-pop-grid">
            <span class="tac-pop-k">OPERATOR</span><span style="color:#6EE7B7;">${escapeHTML(p.operator)}</span>
            <span class="tac-pop-k">FOREIGN</span><span style="color:${hasFor ? '#FCD34D' : 'var(--text-muted)'};">${escapeHTML(p.detachment || 'None')}</span>
            <span class="tac-pop-k">COORDS</span><span>${escapeHTML(p.coords)}</span>
          </div>
          ${p.details ? `<div class="tac-pop-notes">${escapeHTML(p.details)}</div>` : ''}
        </div>
      `);
    });
    const lead = hits[0].properties;
    const [lng, lat] = hits[0].geometry.coordinates;
    const html = `${cards.join('')}<button class="btn btn-sm btn-primary pop-ring-btn" style="width:100%;margin-top:6px;">Plot Tactical Range Rings (50–1500 km)</button>`;
    showPopup(e.lngLat, cards.length > 1 ? `GROUND COMMANDS (${cards.length})` : 'ARMY & MILITARY COMMAND', html, '#10B981', (el) => {
      el.querySelector('.pop-ring-btn')?.addEventListener('click', () => { clearPopup(); plotRangeRings(lat, lng, lead.name); });
    });
  });

  map.on('click', 'ports-pts', (e) => {
    const f = e.features?.[0];
    if (!f) return;
    const p = f.properties;
    const [lng, lat] = f.geometry.coordinates;
    const html = `Country: <strong>${escapeHTML(p.country || '--')}</strong><br>Water Body: ${escapeHTML(p.water || '--')}<br>Harbor Size: ${escapeHTML(p.size || '--')} · Type: ${escapeHTML(p.type || '--')}${p.drydock ? `<br>Dry Dock: ${escapeHTML(p.drydock)}` : ''}<button class="btn btn-sm pop-ring-btn" style="width:100%;margin-top:7px;">Plot Maritime Range Rings</button>`;
    showPopup(e.lngLat, `STRATEGIC PORT: ${p.name}`, html, '#38BDF8', (el) => {
      el.querySelector('.pop-ring-btn')?.addEventListener('click', () => { clearPopup(); plotRangeRings(lat, lng, p.name); });
    });
  });

  map.on('click', 'mil-flights-pts', (e) => {
    const p = e.features?.[0]?.properties;
    if (p) showPopup(e.lngLat, `MILITARY AIRCRAFT: ${p.callsign}`, `ICAO Hex: ${escapeHTML(p.hex)}<br>Type: <strong>${escapeHTML(p.type)}</strong> · ${escapeHTML(p.desc)}<br>Altitude: ${p.altFt} ft · Speed: ${p.speedKts} kts · Hdg: ${p.heading}°${p.squawk ? `<br>Squawk: ${escapeHTML(p.squawk)}` : ''}`, '#F97316');
  });

  map.on('click', 'theaters-fill', (e) => {
    if (drawMode) return;
    const p = e.features?.[0]?.properties;
    if (p) showPopup(e.lngLat, 'ACTIVE OPERATIONS THEATER', `${p.count} kinetic events clustered within 15km over 12 hours.`, '#EF4444');
  });
  map.on('click', 'plants-pts', (e) => {
    const p = e.features?.[0]?.properties;
    if (p) showPopup(e.lngLat, `POWER STATION: ${p.name}`, `Fuel: <strong>${escapeHTML(p.fuel)}</strong><br>Capacity: ${p.mw} MW<br>Country: ${escapeHTML(p.country)}`, '#F59E0B');
  });
  map.on('click', 'airbases-pts', (e) => {
    const p = e.features?.[0]?.properties;
    if (p) showPopup(e.lngLat, `${p.isMil ? 'MILITARY AIRBASE' : 'AIRPORT'}: ${p.name}`, `ICAO: ${escapeHTML(p.id)}<br>Type: ${escapeHTML(p.type)}<br>Country: ${escapeHTML(p.country)}`);
  });
  map.on('click', 'landings-pts', (e) => {
    const p = e.features?.[0]?.properties;
    if (p) showPopup(e.lngLat, 'SUBMARINE CABLE LANDING', escapeHTML(p.name || 'Undersea Fiber Station'), '#06B6D4');
  });
  map.on('click', 'cables-line', (e) => {
    const p = e.features?.[0]?.properties;
    if (p) showPopup(e.lngLat, 'SUBMARINE FIBER CABLE', escapeHTML(p.name || 'International Subsea Artery'), '#06B6D4');
  });
  map.on('click', 'sat-pts', (e) => {
    const p = e.features?.[0]?.properties;
    if (!p) return;
    computeSatelliteGroundTrack(p.idx);
    showPopup(e.lngLat, `ORBITAL SATELLITE: ${p.name}`, `Altitude: <strong>${p.altKm} km</strong><br>Constellation: ${escapeHTML(p.group)}<br><span class="muted">Projected 90-min ground track plotted.</span>`, '#C084FC');
  });
  map.on('click', 'flights-pts', (e) => {
    const p = e.features?.[0]?.properties;
    if (p) showPopup(e.lngLat, `AIRCRAFT: ${p.callsign}`, `ICAO24: ${escapeHTML(p.icao24)}<br>Origin: ${escapeHTML(p.country)}<br>Altitude: ${p.altitudeM} m · Speed: ${p.speedKts} kts<br>Heading: ${p.heading}°`, '#38BDF8');
  });
  map.on('click', 'usgs-pts', (e) => {
    const p = e.features?.[0]?.properties;
    if (p) showPopup(e.lngLat, `SEISMIC M${Number(p.mag).toFixed(1)}`, `${escapeHTML(p.place || '')}<br>${new Date(p.time || 0).toUTCString()}`, '#F59E0B');
  });
  map.on('click', 'eonet-pts', (e) => {
    const p = e.features?.[0]?.properties;
    if (p) showPopup(e.lngLat, 'NASA EONET HAZARD', escapeHTML(p.title || 'Active Event'), '#14B8A6');
  });

  // UI Bindings
  const baseSel = document.getElementById('geo-basemap');
  baseSel.value = prefs.basemap;
  baseSel.addEventListener('change', (e) => {
    prefs.basemap = e.target.value;
    savePrefs();
    styleReady = false;
    map.setStyle(buildBasemapStyle(prefs.basemap));
  });

  const projBtn = document.getElementById('btn-geo-proj');
  const syncProjLabel = () => {
    const isGlobe = prefs.projection === 'globe';
    projBtn.textContent = isGlobe ? '3D GLOBE' : '2D FLAT';
    projBtn.classList.toggle('active', isGlobe);
  };
  syncProjLabel();
  projBtn.addEventListener('click', () => {
    prefs.projection = prefs.projection === 'globe' ? 'mercator' : 'globe';
    savePrefs();
    syncProjLabel();
    try { map.setProjection({ type: prefs.projection }); } catch {}
  });

  const popBtn = document.getElementById('btn-geo-layers');
  const pop = document.getElementById('geo-layers-pop');
  popBtn.addEventListener('click', (e) => { e.stopPropagation(); pop.classList.toggle('hidden'); popBtn.classList.toggle('active', !pop.classList.contains('hidden')); });
  document.addEventListener('click', (e) => { if (!pop.contains(e.target) && !popBtn.contains(e.target)) { pop.classList.add('hidden'); popBtn.classList.remove('active'); } });

  const gibsModeEl = document.getElementById('gibs-mode-select');
  const gibsDateEl = document.getElementById('gibs-date-input');
  const gibsOpEl = document.getElementById('gibs-opacity');
  gibsModeEl.value = prefs.gibsMode;
  gibsDateEl.value = prefs.gibsDate;
  gibsOpEl.value = String(Math.round(prefs.gibsOpacity * 100));

  gibsModeEl.addEventListener('change', (e) => { prefs.gibsMode = e.target.value; savePrefs(); if (prefs.layers.gibs) addOrUpdateGibsLayer(); });
  gibsDateEl.addEventListener('change', (e) => { if (!e.target.value) return; prefs.gibsDate = e.target.value; savePrefs(); if (prefs.layers.gibs) addOrUpdateGibsLayer(); });
  gibsOpEl.addEventListener('input', (e) => {
    prefs.gibsOpacity = Number(e.target.value) / 100;
    savePrefs();
    if (styleReady && map.getLayer('gibs-layer')) map.setPaintProperty('gibs-layer', 'raster-opacity', prefs.gibsOpacity);
  });

  const satSel = document.getElementById('sat-group-select');
  satSel.value = prefs.satGroup;
  satSel.addEventListener('change', (e) => { prefs.satGroup = e.target.value; savePrefs(); if (prefs.layers.satellites) loadSatellitesForGroup(prefs.satGroup); });

  Object.keys(DEFAULT_LAYERS).forEach((k) => {
    const cb = document.getElementById(`lyr-${k}`);
    if (!cb) return;
    cb.checked = Boolean(prefs.layers[k]);
    if (cb.checked) ensureOverlayLoaded(k);
    cb.addEventListener('change', async (e) => {
      prefs.layers[k] = e.target.checked;
      savePrefs();
      if (e.target.checked) await ensureOverlayLoaded(k);
      updateLayerVis();
    });
  });

  document.getElementById('btn-geo-measure').addEventListener('click', () => setDraw('measure'));
  document.getElementById('btn-geo-geofence').addEventListener('click', () => setDraw('geofence'));
  document.getElementById('btn-geo-clear').addEventListener('click', clearDrawings);
  document.getElementById('btn-gf-clear').addEventListener('click', clearDrawings);
  document.getElementById('btn-ms-clear').addEventListener('click', clearDrawings);
  document.getElementById('btn-ring-clear').addEventListener('click', clearRangeRings);
  document.getElementById('btn-geo-zin').addEventListener('click', () => map.zoomIn());
  document.getElementById('btn-geo-zout').addEventListener('click', () => map.zoomOut());
  document.getElementById('btn-geo-north').addEventListener('click', () => map.easeTo({ bearing: 0, pitch: 0 }));

  const feedEl = document.getElementById('geo-feed');
  const expBtn = document.getElementById('btn-geo-expand');
  document.getElementById('btn-geo-collapse').addEventListener('click', () => {
    if (isMobileViewport()) feedEl.classList.remove('mob-open');
    else { feedEl.classList.add('collapsed'); expBtn.classList.remove('hidden'); setTimeout(() => map.resize(), 220); }
  });
  expBtn.addEventListener('click', () => {
    if (isMobileViewport()) {
      closeMobilePointSheet({ clearItems: false });
      closeDossier({ alsoClosePointPopup: false });
      feedEl.classList.add('mob-open');
    } else {
      feedEl.classList.remove('collapsed'); expBtn.classList.add('hidden'); setTimeout(() => map.resize(), 220);
    }
  });
  if (isMobileViewport()) expBtn.classList.remove('hidden');

  document.getElementById('btn-mob-point-close')?.addEventListener('click', () => closeMobilePointSheet({ clearItems: true }));
  document.getElementById('btn-dos-back')?.addEventListener('click', () => {
    if (activeMobPointItems.length > 1) {
      const keepId = selectedId;
      document.getElementById('geo-dossier')?.classList.add('hidden');
      openMobilePointSheet(activeMobPointItems, keepId);
    }
  });
  document.getElementById('btn-dos-close').addEventListener('click', () => closeDossier({ alsoClosePointPopup: false }));

  document.getElementById('geo-search').addEventListener('input', (e) => { searchQ = e.target.value; applyMapFilters(); });
  document.getElementById('geo-cat-select').addEventListener('change', (e) => { catFilter = e.target.value; applyMapFilters(); });
  document.querySelectorAll('#geo-quick-chips .geo-chip').forEach((b) => {
    b.addEventListener('click', () => {
      quickMode = b.dataset.q;
      document.querySelectorAll('#geo-quick-chips .geo-chip').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      applyMapFilters();
    });
  });

  const slider = document.getElementById('geo-tl-slider');
  const tlLabel = document.getElementById('geo-tl-label');
  const playBtn = document.getElementById('btn-tl-play');
  const updateScrub = (val) => {
    const v = Number(val);
    if (v >= 100 || store.intel.length < 2) {
      scrubTime = Infinity;
      tlLabel.textContent = 'LIVE';
      tlLabel.style.color = 'var(--sev-low)';
    } else {
      const maxT = store.intel[0].time;
      const minT = store.intel[store.intel.length - 1].time;
      scrubTime = minT + (maxT - minT) * (v / 100);
      const d = new Date(scrubTime);
      tlLabel.textContent = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      tlLabel.style.color = 'var(--cyan)';
    }
    applyMapFilters();
  };
  slider.addEventListener('input', (e) => { clearInterval(playTimer); playTimer = null; playBtn.textContent = 'Play'; updateScrub(e.target.value); });
  playBtn.addEventListener('click', () => {
    if (playTimer) { clearInterval(playTimer); playTimer = null; playBtn.textContent = 'Play'; return; }
    if (Number(slider.value) >= 100) slider.value = '0';
    playBtn.textContent = 'Pause';
    playTimer = setInterval(() => {
      const next = Number(slider.value) + 2;
      if (next >= 100) { slider.value = '100'; updateScrub(100); clearInterval(playTimer); playTimer = null; playBtn.textContent = 'Play'; }
      else { slider.value = String(next); updateScrub(next); }
    }, 300);
  });

  const refreshFromStore = (items) => {
    checkGeofenceBreaches(items);
    lastKnownIds = new Set(items.map((n) => n.id));
    populateCategorySelect();
    applyMapFilters();
    tryPendingFocus();
  };

  onData('intel:updated', refreshFromStore);
  refreshFromStore(store.intel);

  window.addEventListener('resize', () => {
    updateDossierBackButton();
    map?.resize();
  });
}

init();