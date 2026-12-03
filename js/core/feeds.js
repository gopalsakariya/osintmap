/* ==========================================================================
   YUDDHNITI MULTI-DOMAIN OSINT DATA HUB (v4.0 — WORKER v5.0 INTEGRATED)
   1. Curated Military Bases: Live Google Sheet CSV First (6s Timeout) ->
      Automatic Local GeoJSON Fallback (AirBaseDB & ArmyBaseDB)
   2. Local Static Datasets: NGA Strategic Ports, OpenSanctions Watchlist,
      WRI Power Plants, TeleGeography Cables & Landings, OurAirports,
      Natural Earth Countries, CISA KEV
   3. Worker v5.0 AI & Intelligence APIs: 6h PDB Briefing, Ask Yuddhniti
      Copilot, Multimodal Vision Triage, Directional Graph Triples,
      Vectorize Similar Incidents, Cloudflare Radar, Netlas.io
   4. Free Live Multi-Domain APIs: NASA GIBS (True Color + Nighttime Lights),
      adsb.lol Military ADS-B, Shodan InternetDB, NOAA Space Weather, crt.sh,
      IODA v2 + RIPEstat BGP, GDELT 2.0, CelesTrak, USGS, NASA EONET,
      RainViewer, OpenSky, Cloudflare DoH, RDAP, ReliefWeb, ThreatFox
   ========================================================================== */

import { getSettings } from './db.js';

const DEFAULT_WORKER_URL = 'https://osint-aggregator.sakariyag50.workers.dev/';

const CURATED_SHEET_URLS = {
  tacticalAirbases: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSGDHgHF6njpPsmVwKteXSVje1nPVh980bK6MnQgJ_aGDOi9vP_ag6JMgGBgKFrE74W1DjxgzI742rD/pub?gid=223259317&single=true&output=csv',
  armyBases: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSGDHgHF6njpPsmVwKteXSVje1nPVh980bK6MnQgJ_aGDOi9vP_ag6JMgGBgKFrE74W1DjxgzI742rD/pub?gid=1395980463&single=true&output=csv'
};

const memCache = new Map();
let iodaBackoffUntil = 0;

function getWorkerBase() {
  const raw = (getSettings().workerUrl || DEFAULT_WORKER_URL).trim();
  return raw.endsWith('/') ? raw : `${raw}/`;
}

async function fetchCached(key, fetcher, ttlMs = 300000) {
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data;
  const data = await fetcher();
  memCache.set(key, { at: Date.now(), data });
  return data;
}

async function fetchWithTimeout(url, init = {}, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function viaWorkerProxy(targetUrl) {
  const customProxy = (getSettings().corsProxyUrl || '').trim();
  if (customProxy) {
    return customProxy.includes('{url}')
      ? customProxy.replace('{url}', encodeURIComponent(targetUrl))
      : `${customProxy}${encodeURIComponent(targetUrl)}`;
  }
  return `${getWorkerBase()}proxy?url=${encodeURIComponent(targetUrl)}`;
}

// RFC-4180 CSV parser (handles commas, escaped quotes, and multiline Details cells)
function parseCSVRows(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function parseCoordsString(str) {
  if (!str) return null;
  const nums = str.match(/-?\d+(?:\.\d+)?/g);
  const dirs = str.match(/[NSEW]/gi);

  if (nums && dirs && dirs.length >= 2) {
    let lat;
    let lng;
    if (nums.length >= 6) {
      lat = Math.abs(parseFloat(nums[0])) + parseFloat(nums[1]) / 60 + parseFloat(nums[2]) / 3600;
      lng = Math.abs(parseFloat(nums[3])) + parseFloat(nums[4]) / 60 + parseFloat(nums[5]) / 3600;
    } else if (nums.length >= 4) {
      lat = Math.abs(parseFloat(nums[0])) + parseFloat(nums[1]) / 60;
      lng = Math.abs(parseFloat(nums[2])) + parseFloat(nums[3]) / 60;
    } else if (nums.length >= 2) {
      lat = Math.abs(parseFloat(nums[0]));
      lng = Math.abs(parseFloat(nums[1]));
    } else {
      return null;
    }
    if (dirs[0].toUpperCase() === 'S') lat *= -1;
    if (dirs[1].toUpperCase() === 'W') lng *= -1;
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return [Number(lng.toFixed(5)), Number(lat.toFixed(5))];
    }
    return null;
  }

  if (nums && nums.length === 2) {
    const lat = parseFloat(nums[0]);
    const lng = parseFloat(nums[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return [Number(lng.toFixed(5)), Number(lat.toFixed(5))];
    }
  }
  return null;
}

// =========================================================================
// 1. CURATED MILITARY BASES (LIVE GOOGLE SHEET FIRST -> AUTO LOCAL FALLBACK)
// =========================================================================
export function loadTacticalAirbases() {
  return fetchCached('tactical-airbases', async () => {
    try {
      const res = await fetchWithTimeout(CURATED_SHEET_URLS.tacticalAirbases, { cache: 'no-store' }, 6000);
      if (res.ok) {
        const text = await res.text();
        if (text && !/^\s*<!doctype|^\s*<html/i.test(text)) {
          const rows = parseCSVRows(text);
          const features = [];
          for (let i = 1; i < rows.length; i++) {
            const c = rows[i];
            if (c.length < 4) continue;
            const coords = parseCoordsString(c[3]);
            if (!coords) continue;
            features.push({
              type: 'Feature',
              properties: {
                country: c[0],
                name: c[1],
                type: c[2],
                coords: c[3],
                isCivil: c[2].toLowerCase().includes('civil')
              },
              geometry: { type: 'Point', coordinates: coords }
            });
          }
          if (features.length > 0) {
            return { type: 'FeatureCollection', _source: 'LIVE_SHEET', features };
          }
        }
      }
    } catch {}

    try {
      const local = await fetch('./data/tactical-airbases.geojson');
      if (local.ok) {
        const gj = await local.json();
        if (Array.isArray(gj?.features) && gj.features.length) return { ...gj, _source: 'LOCAL_FALLBACK' };
      }
    } catch {}

    return { type: 'FeatureCollection', _source: 'EMPTY', features: [] };
  }, 300000);
}

export function loadArmyBases() {
  return fetchCached('army-bases', async () => {
    try {
      const res = await fetchWithTimeout(CURATED_SHEET_URLS.armyBases, { cache: 'no-store' }, 6000);
      if (res.ok) {
        const text = await res.text();
        if (text && !/^\s*<!doctype|^\s*<html/i.test(text)) {
          const rows = parseCSVRows(text);
          const features = [];
          for (let i = 1; i < rows.length; i++) {
            const c = rows[i];
            if (c.length < 4) continue;
            const coords = parseCoordsString(c[1]);
            if (!coords) continue;
            const det = (c[3] || '').trim();
            features.push({
              type: 'Feature',
              properties: {
                name: c[0],
                coords: c[1],
                operator: c[2],
                detachment: det,
                details: c[4] || '',
                hasForeign: Boolean(det) && !['none', 'n/a', '-'].includes(det.toLowerCase())
              },
              geometry: { type: 'Point', coordinates: coords }
            });
          }
          if (features.length > 0) {
            return { type: 'FeatureCollection', _source: 'LIVE_SHEET', features };
          }
        }
      }
    } catch {}

    try {
      const local = await fetch('./data/army-bases.geojson');
      if (local.ok) {
        const gj = await local.json();
        if (Array.isArray(gj?.features) && gj.features.length) return { ...gj, _source: 'LOCAL_FALLBACK' };
      }
    } catch {}

    return { type: 'FeatureCollection', _source: 'EMPTY', features: [] };
  }, 300000);
}

// =========================================================================
// 2. LOCAL STATIC DATASETS (./data/) — PORTS, SANCTIONS, INFRA, KEV
// =========================================================================
export function loadStrategicPorts() {
  return fetchCached('strategic-ports', async () => {
    try {
      const res = await fetch('./data/ports.geojson');
      if (res.ok) return await res.json();
    } catch {}
    return { type: 'FeatureCollection', features: [] };
  }, 3600000);
}

export function loadSanctionsIndex() {
  return fetchCached('opensanctions-local', async () => {
    try {
      const res = await fetch('./data/sanctions.json');
      if (!res.ok) return { list: [], byExact: new Map() };
      const list = await res.json();
      const byExact = new Map();
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item?.n && item.n.length >= 4) {
            byExact.set(item.n.toLowerCase(), item);
          }
        }
      }
      return { list: Array.isArray(list) ? list : [], byExact };
    } catch {
      return { list: [], byExact: new Map() };
    }
  }, 3600000);
}

export async function searchSanctionsLocal(query, limit = 30) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const { list } = await loadSanctionsIndex();
  const hits = [];
  for (const item of list) {
    if (item.n.toLowerCase().includes(q)) {
      hits.push(item);
      if (hits.length >= limit) break;
    }
  }
  return hits;
}

export function loadPowerPlants() {
  return fetchCached('power-plants', async () => {
    try {
      const res = await fetch('./data/power-plants.json');
      if (!res.ok) return [];
      const arr = await res.json();
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }, 3600000);
}

export function loadAirbases() {
  return fetchCached('airbases', async () => {
    try {
      const res = await fetch('./data/airbases.json');
      if (!res.ok) return [];
      const arr = await res.json();
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }, 3600000);
}

export function loadSubmarineCables() {
  return fetchCached('cables', async () => {
    try {
      const res = await fetch('./data/cables.geojson');
      if (res.ok) return await res.json();
    } catch {}
    return { type: 'FeatureCollection', features: [] };
  }, 3600000);
}

export function loadLandingPoints() {
  return fetchCached('landing-points', async () => {
    try {
      const res = await fetch('./data/landing-points.geojson');
      if (res.ok) return await res.json();
    } catch {}
    return { type: 'FeatureCollection', features: [] };
  }, 3600000);
}

export function loadCountriesGeoJSON() {
  return fetchCached('countries', async () => {
    try {
      const res = await fetch('./data/countries.geojson');
      if (res.ok) return await res.json();
    } catch {}
    return { type: 'FeatureCollection', features: [] };
  }, 3600000);
}

export function loadCisaKev({ preferLive = false } = {}) {
  return fetchCached(`cisa-kev-${preferLive}`, async () => {
    if (preferLive) {
      try {
        const live = await fetch('https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json', { cache: 'no-store' });
        if (live.ok) return await live.json();
      } catch {}
    }
    try {
      const local = await fetch('./data/cisa-kev.json');
      if (local.ok) return await local.json();
    } catch {}
    return { catalogVersion: 'Offline', count: 0, vulnerabilities: [] };
  }, 1800000);
}

// =========================================================================
// 3. WORKER v5.0 AI, VECTORIZE, RADAR & NETLAS ENDPOINTS
// =========================================================================
export function fetchPdbBriefing({ forceRefresh = false } = {}) {
  const key = forceRefresh ? `pdb-${Date.now()}` : 'pdb-latest';
  return fetchCached(key, async () => {
    const url = `${getWorkerBase()}briefing${forceRefresh ? '?refresh=1' : ''}`;
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, 25000);
    if (!res.ok) throw new Error(`Briefing HTTP ${res.status}`);
    return await res.json();
  }, 300000);
}

export async function askYuddhnitiCopilot(question) {
  const res = await fetchWithTimeout(`${getWorkerBase()}ai-ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: String(question || '').trim() })
  }, 26000);
  if (!res.ok) throw new Error(`Copilot HTTP ${res.status}`);
  return await res.json();
}

export async function analyzeImageVision({ imageUrl = '', base64 = '', mimeType = 'image/jpeg', context = '' }) {
  const res = await fetchWithTimeout(`${getWorkerBase()}ai-vision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageUrl, base64, mimeType, context })
  }, 28000);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.details || err.error || `Vision HTTP ${res.status}`);
  }
  return await res.json();
}

export function fetchGraphRelations(limit = 350) {
  return fetchCached(`graph-relations-${limit}`, async () => {
    try {
      const res = await fetchWithTimeout(`${getWorkerBase()}relations?limit=${limit}`, { cache: 'no-store' }, 8000);
      if (res.ok) {
        const arr = await res.json();
        return Array.isArray(arr) ? arr : [];
      }
    } catch {}
    return [];
  }, 180000);
}

export async function fetchSimilarIntel(id) {
  const res = await fetchWithTimeout(`${getWorkerBase()}similar?id=${encodeURIComponent(id)}`, { cache: 'no-store' }, 8000);
  if (!res.ok) return { matches: [] };
  return await res.json();
}

export async function queryCloudflareRadar(type = 'outages', cc = '') {
  const url = `${getWorkerBase()}radar?type=${encodeURIComponent(type)}${cc ? `&cc=${encodeURIComponent(cc)}` : ''}`;
  const res = await fetchWithTimeout(url, { cache: 'no-store' }, 9000);
  if (!res.ok) throw new Error(`Radar HTTP ${res.status}`);
  return await res.json();
}

export async function queryNetlasWorker(query, index = 'responses') {
  const url = `${getWorkerBase()}netlas?q=${encodeURIComponent(query)}&index=${encodeURIComponent(index)}`;
  const res = await fetchWithTimeout(url, { cache: 'no-store' }, 10000);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Netlas HTTP ${res.status}`);
  }
  return await res.json();
}

// =========================================================================
// 4. FREE LIVE MULTI-DOMAIN OSINT SENSORS & TELEMETRY
// =========================================================================

// NASA GIBS Near-Real-Time Satellite Tiles (No API key, CORS-enabled)
// Modes: 'viirs-true' | 'modis-true' | 'viirs-night'
export function getNasaGibsTileUrl(mode = 'viirs-true', isoDate = '') {
  const dateStr = isoDate || new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (mode === 'viirs-night') {
    return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_DayNightBand_At_Sensor_Radiance/default/${dateStr}/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png`;
  }
  if (mode === 'modis-true') {
    return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${dateStr}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
  }
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${dateStr}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
}

// adsb.lol Unfiltered Live Military / Recon Aircraft (via Worker /proxy)
export async function fetchAdsbLolMilitary() {
  const url = viaWorkerProxy('https://api.adsb.lol/v2/mil');
  const res = await fetchWithTimeout(url, { cache: 'no-store' }, 9500);
  if (!res.ok) throw new Error(`adsb.lol HTTP ${res.status}`);
  const data = await res.json();
  const ac = Array.isArray(data?.ac) ? data.ac : [];
  return {
    type: 'FeatureCollection',
    features: ac
      .filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lon))
      .slice(0, 800)
      .map((a) => ({
        type: 'Feature',
        properties: {
          hex: a.hex || '',
          callsign: (a.flight || a.r || a.hex || 'MIL').trim(),
          type: a.t || 'MIL',
          desc: a.desc || a.ownOp || 'Military / Government Aircraft',
          altFt: a.alt_baro === 'ground' ? 0 : (Number(a.alt_baro) || 0),
          speedKts: Math.round(Number(a.gs) || 0),
          heading: Math.round(Number(a.track) || 0),
          squawk: a.squawk || ''
        },
        geometry: { type: 'Point', coordinates: [a.lon, a.lat] }
      }))
  };
}

// Shodan InternetDB (Free, no key — Instant IP Open Ports, CPEs & CVEs)
export async function queryShodanInternetDB(ip) {
  const clean = String(ip || '').trim();
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(clean)) {
    throw new Error('Enter a valid IPv4 address for Shodan InternetDB.');
  }
  const url = viaWorkerProxy(`https://internetdb.shodan.io/${encodeURIComponent(clean)}`);
  const res = await fetchWithTimeout(url, { cache: 'no-store' }, 8000);
  if (res.status === 404) return { ip: clean, ports: [], cpes: [], hostnames: [], tags: [], vulns: [], notFound: true };
  if (!res.ok) throw new Error(`InternetDB HTTP ${res.status}`);
  return await res.json();
}

// NOAA SWPC Live Space Weather (Geomagnetic Kp Index & Radio/GPS Storm Scales)
export function fetchNoaaSpaceWeather() {
  return fetchCached('noaa-swpc', async () => {
    try {
      const [scalesRes, kpRes] = await Promise.all([
        fetchWithTimeout(viaWorkerProxy('https://services.swpc.noaa.gov/products/noaa-scales.json'), {}, 7000),
        fetchWithTimeout(viaWorkerProxy('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'), {}, 7000)
      ]);
      const scales = scalesRes.ok ? await scalesRes.json() : null;
      const kpRows = kpRes.ok ? await kpRes.json() : [];
      const current = scales?.['0'] || {};
      const latestKp = Array.isArray(kpRows) && kpRows.length > 1 ? kpRows[kpRows.length - 1] : null;
      return {
        updatedAt: current.DateStamp ? `${current.DateStamp} ${current.TimeStamp || ''} UTC` : new Date().toUTCString(),
        radioBlackout: { scale: Number(current?.R?.Scale || 0), text: current?.R?.Text || 'none' },
        solarRadiation: { scale: Number(current?.S?.Scale || 0), text: current?.S?.Text || 'none' },
        geomagnetic: { scale: Number(current?.G?.Scale || 0), text: current?.G?.Text || 'none' },
       let kpIndex = null;
    if (Array.isArray(kpArr) && kpArr.length) {
      const last = kpArr[kpArr.length - 1];
      const rawKp = Array.isArray(last)
        ? last[1]
        : (last?.Kp ?? last?.kp ?? last?.kp_index);
      const parsed = Number.parseFloat(rawKp);
      kpIndex = Number.isFinite(parsed) ? parsed : null;
    }
      };
    } catch {
      return null;
    }
  }, 600000);
}

// crt.sh Certificate Transparency Subdomain Discovery (via Worker /proxy)
export async function queryCrtSh(domain) {
  const clean = String(domain || '').trim().replace(/^https?:\/\//i, '').split('/')[0];
  if (!clean || !clean.includes('.')) throw new Error('Enter a valid domain name.');
  const url = viaWorkerProxy(`https://crt.sh/?q=%25.${encodeURIComponent(clean)}&output=json`);
  const res = await fetchWithTimeout(url, { cache: 'no-store' }, 11000);
  if (!res.ok) throw new Error(`crt.sh HTTP ${res.status}`);
  const rows = await res.json();
  const subs = new Set();
  if (Array.isArray(rows)) {
    for (const r of rows) {
      String(r.name_value || '').split('\n').forEach((n) => {
        const s = n.trim().toLowerCase().replace(/^\*\./, '');
        if (s.endsWith(clean.toLowerCase())) subs.add(s);
      });
    }
  }
  return { domain: clean, count: subs.size, subdomains: Array.from(subs).sort().slice(0, 150) };
}

export function fetchUsgsSeismic() {
  return fetchCached('usgs-24h', async () => {
    try {
      const res = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson');
      if (res.ok) return await res.json();
    } catch {}
    return { type: 'FeatureCollection', features: [] };
  }, 300000);
}

export function fetchNasaEonet() {
  return fetchCached('nasa-eonet', async () => {
    try {
      const res = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events/geojson?status=open&limit=100');
      if (res.ok) {
        const data = await res.json();
        return { type: 'FeatureCollection', features: (data.features || []).filter((f) => f.geometry?.type === 'Point') };
      }
    } catch {}
    return { type: 'FeatureCollection', features: [] };
  }, 600000);
}

export function fetchRainViewerTileUrl() {
  return fetchCached('rainviewer', async () => {
    try {
      const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
      if (!res.ok) return null;
      const meta = await res.json();
      const past = meta?.radar?.past;
      if (meta?.host && Array.isArray(past) && past.length) {
        return `${meta.host}${past[past.length - 1].path}/256/{z}/{x}/{y}/2/1_1.png`;
      }
    } catch {}
    return null;
  }, 300000);
}

export function getFirmsWmsUrl() {
  const key = (getSettings().firmsKey || '9a045820a50308c73271b371e4261a18').trim();
  return `https://firms.modaps.eosdis.nasa.gov/mapserver/wms/fires/${key}/?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=fires_viirs_snpp_24,fires_modis_24&STYLES=&FORMAT=image/png&TRANSPARENT=true&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}`;
}

async function fetchRipeStatCountryBgp(cc) {
  try {
    const startIso = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 19);
    const url = `https://stat.ripe.net/data/country-routing-stats/data.json?resource=${encodeURIComponent(cc)}&starttime=${encodeURIComponent(startIso)}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = await res.json();
    const stats = Array.isArray(json?.data?.stats) ? json.data.stats : [];
    if (stats.length < 2) return [];

    const latest = stats[stats.length - 1];
    const baselineVals = stats.slice(0, -1).map((s) => Number(s.v4_prefixes_ris) || 0).filter((v) => v > 0);
    if (!baselineVals.length) return [];

    const baseline = Math.round(baselineVals.reduce((a, b) => a + b, 0) / baselineVals.length);
    const current = Number(latest.v4_prefixes_ris) || 0;
    const dropPct = baseline > 0 ? ((baseline - current) / baseline) * 100 : 0;

    if (dropPct >= 12) {
      return [{
        level: dropPct >= 30 ? 'critical' : 'warning',
        time: latest.timetag ? Math.floor(Date.parse(latest.timetag) / 1000) : Math.floor(Date.now() / 1000),
        datasource: 'RIPEstat RIS BGP (Fallback)',
        condition: `IPv4 routed prefixes dropped ${dropPct.toFixed(1)}% below 7-day baseline`,
        value: `${current} prefixes (${latest.asns_ris ?? '--'} ASNs)`,
        historyValue: `${baseline} avg prefixes`
      }];
    }
    return [];
  } catch {
    return [];
  }
}

function normalizeIodaEvent(ev) {
  const score = Number(ev.score ?? ev.overallScore ?? 0);
  const start = Number(ev.start ?? ev.time ?? Math.floor(Date.now() / 1000));
  const durationMin = ev.duration ? Math.round(ev.duration / 60) : null;
  const level = ev.level || (score >= 5000 ? 'critical' : 'warning');
  return {
    level,
    time: start,
    datasource: ev.datasource || 'IODA v2 Events (BGP / Ping / GTR)',
    condition: durationMin ? `Detected outage event (${durationMin} min duration)` : (ev.condition || 'Regional connectivity anomaly'),
    value: ev.value ?? `Score ${Math.round(score)}`,
    historyValue: ev.historyValue ?? (ev.location_name || ev.entity?.name || 'Baseline')
  };
}

export async function fetchIodaCountryOutages(countryCode, hoursBack = 24) {
  const cc = String(countryCode || '').toUpperCase().trim();
  if (!cc || cc.length !== 2) return [];

  return fetchCached(`outages-${cc}-${hoursBack}`, async () => {
    if (Date.now() >= iodaBackoffUntil) {
      const until = Math.floor(Date.now() / 1000) - 1200;
      const from = until - hoursBack * 3600;
      const url = `https://api.ioda.inetintel.cc.gatech.edu/v2/outages/events?entityType=country&entityCode=${encodeURIComponent(cc)}&from=${from}&until=${until}&limit=50`;
      try {
        const res = await fetch(url);
        if (res.ok) {
          const json = await res.json();
          const rows = Array.isArray(json?.data) ? json.data : [];
          return rows.length ? rows.map(normalizeIodaEvent) : [];
        }
        if (res.status >= 500) iodaBackoffUntil = Date.now() + 900000;
      } catch {
        iodaBackoffUntil = Date.now() + 900000;
      }
    }
    return await fetchRipeStatCountryBgp(cc);
  }, 300000);
}

export async function fetchGlobalIodaSnapshot(hoursBack = 24) {
  return fetchCached(`ioda-global-${hoursBack}`, async () => {
    const results = new Map();
    if (Date.now() < iodaBackoffUntil) return results;

    const until = Math.floor(Date.now() / 1000) - 1200;
    const from = until - hoursBack * 3600;

    try {
      const evUrl = `https://api.ioda.inetintel.cc.gatech.edu/v2/outages/events?entityType=country&from=${from}&until=${until}&limit=100`;
      const res = await fetch(evUrl);
      if (res.ok) {
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        for (const ev of rows) {
          const rawLoc = String(ev?.location || ev?.entity?.code || '');
          const cc = rawLoc.includes('/') ? rawLoc.split('/').pop().toUpperCase() : rawLoc.toUpperCase();
          if (cc.length !== 2) continue;
          if (!results.has(cc)) results.set(cc, []);
          results.get(cc).push(normalizeIodaEvent(ev));
        }
        return results;
      }
      if (res.status >= 500) {
        const sumRes = await fetch(`https://api.ioda.inetintel.cc.gatech.edu/v2/outages/summary?entityType=country&from=${from}&until=${until}&limit=50`);
        if (sumRes.ok) {
          const sJson = await sumRes.json();
          for (const row of (sJson?.data || [])) {
            const cc = String(row?.entity?.code || '').toUpperCase();
            if (cc.length !== 2) continue;
            if (!results.has(cc)) results.set(cc, []);
            results.get(cc).push(normalizeIodaEvent(row));
          }
          return results;
        }
        iodaBackoffUntil = Date.now() + 900000;
      }
    } catch {
      iodaBackoffUntil = Date.now() + 900000;
    }

    return results;
  }, 300000);
}

let lastGdeltCall = 0;
export async function queryGdeltDoc(query, maxRecords = 20) {
  const wait = Math.max(0, 5000 - (Date.now() - lastGdeltCall));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastGdeltCall = Date.now();

  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=artlist&maxrecords=${maxRecords}&sort=datedesc&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GDELT HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data?.articles) ? data.articles : [];
}

export function fetchCelesTrakGroup(group = 'stations') {
  const safeGroup = encodeURIComponent(group);
  return fetchCached(`celestrak-${safeGroup}`, async () => {
    const url = viaWorkerProxy(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${safeGroup}&FORMAT=json`);
    try {
      const res = await fetchWithTimeout(url, {}, 8000);
      if (res.ok) return await res.json();
    } catch {}
    return [];
  }, 1800000);
}

export async function fetchOpenSkyFlights({ lamin, lomin, lamax, lomax }) {
  const q = `lamin=${lamin.toFixed(2)}&lomin=${lomin.toFixed(2)}&lamax=${lamax.toFixed(2)}&lomax=${lomax.toFixed(2)}`;
  const url = viaWorkerProxy(`https://opensky-network.org/api/states/all?${q}`);
  const res = await fetchWithTimeout(url, {}, 9000);
  if (!res.ok) throw new Error(`OpenSky HTTP ${res.status}`);
  const data = await res.json();
  const states = Array.isArray(data?.states) ? data.states : [];
  return {
    type: 'FeatureCollection',
    features: states
      .filter((s) => typeof s[5] === 'number' && typeof s[6] === 'number')
      .slice(0, 600)
      .map((s) => ({
        type: 'Feature',
        properties: {
          icao24: s[0],
          callsign: (s[1] || 'UNKNOWN').trim(),
          country: s[2] || '',
          altitudeM: Math.round(s[7] || s[13] || 0),
          speedKts: Math.round((s[9] || 0) * 1.94384),
          heading: Math.round(s[10] || 0),
          squawk: s[14] || ''
        },
        geometry: { type: 'Point', coordinates: [s[5], s[6]] }
      }))
  };
}

export async function queryCloudflareDoH(domain, recordTypes = ['A', 'AAAA', 'MX', 'NS', 'TXT']) {
  const clean = domain.trim().replace(/^https?:\/\//i, '').split('/')[0];
  const out = {};
  await Promise.all(recordTypes.map(async (type) => {
    try {
      const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(clean)}&type=${type}`, {
        headers: { Accept: 'application/dns-json' }
      });
      if (!res.ok) return;
      const data = await res.json();
      out[type] = (data.Answer || []).map((a) => ({ data: a.data, ttl: a.TTL }));
    } catch {
      out[type] = [];
    }
  }));
  return { domain: clean, records: out };
}

export async function queryRDAP(target) {
  const clean = target.trim().replace(/^https?:\/\//i, '').split('/')[0];
  const isIP = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(clean) || clean.includes(':');
  const url = isIP ? `https://rdap.org/ip/${encodeURIComponent(clean)}` : `https://rdap.org/domain/${encodeURIComponent(clean)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`RDAP HTTP ${res.status}`);
  return await res.json();
}

export async function queryReliefWeb(query, limit = 15) {
  const appname = (getSettings().reliefWebAppName || '').trim();
  if (!appname) throw new Error('Set your free ReliefWeb appname in System Settings first.');
  const url = `https://api.reliefweb.int/v2/reports?appname=${encodeURIComponent(appname)}&query[value]=${encodeURIComponent(query)}&limit=${limit}&preset=latest`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ReliefWeb HTTP ${res.status}`);
  const json = await res.json();
  return json.data || [];
}

export async function queryAbuseChIOC(ioc) {
  const authKey = (getSettings().abuseChAuthKey || '').trim();
  if (!authKey) throw new Error('Set your free abuse.ch Auth-Key in System Settings first.');
  const url = viaWorkerProxy('https://threatfox-api.abuse.ch/api/v1/');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Auth-Key': authKey },
    body: JSON.stringify({ query: 'search_ioc', search_term: ioc.trim() })
  });
  if (!res.ok) throw new Error(`ThreatFox HTTP ${res.status}`);
  return await res.json();
}