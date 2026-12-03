/* ==========================================================================
   YUDDHNITI ENTERPRISE INTELLIGENCE ANALYZER (v6 — STRICT AI + SANCTIONS + PORTS)
   - Trusts 100% Worker v5.0 AI-Verified Pinpoint Records, Scores & Triples
   - Auto-Flags AI-Extracted Actors/Assets Against Local OpenSanctions Index
   - Checks Strategic Proximity to WRI Power Plants, Submarine Cable Landings
     & NGA World Port Index (Strictly Gated — Zero False Alerts on Routine News)
   - Enriches with CISA KEV Exploited CVEs + Multi-Domain IODA / USGS Signals
   ========================================================================== */

import { haversineKm } from './geocoder.js';
import {
  loadPowerPlants,
  loadLandingPoints,
  loadStrategicPorts,
  loadSanctionsIndex,
  loadCisaKev,
  fetchGlobalIodaSnapshot,
  fetchUsgsSeismic
} from './feeds.js';

let decodeTextarea = null;
let powerPlantGrid = null;
let cableLandingGrid = null;
let strategicPortGrid = null;
let sanctionsExactMap = null;
let kevIndex = null;

export function decodeHTMLEntities(input = '') {
  if (!input || typeof input !== 'string') return '';
  if (!input.includes('&')) return input;
  if (!decodeTextarea) decodeTextarea = document.createElement('textarea');
  let str = input;
  for (let i = 0; i < 2; i++) {
    decodeTextarea.innerHTML = str;
    const next = decodeTextarea.value;
    if (next === str) break;
    str = next;
  }
  return str;
}

const STRATEGIC_CORRIDORS = [
  { name: 'Strait of Hormuz', lat: 26.5667, lng: 56.2500, radiusKm: 240 },
  { name: 'Bab el-Mandeb / Red Sea Corridor', lat: 12.6000, lng: 43.3333, radiusKm: 300 },
  { name: 'Suez Canal Maritime Artery', lat: 30.5852, lng: 32.2654, radiusKm: 160 },
  { name: 'Strait of Malacca', lat: 2.5000, lng: 101.2000, radiusKm: 260 },
  { name: 'Taiwan Strait', lat: 24.5000, lng: 119.5000, radiusKm: 250 },
  { name: 'Bosporus & Black Sea Grain Corridor', lat: 41.1200, lng: 29.0800, radiusKm: 230 },
  { name: 'Line of Control / Himalayan Frontier', lat: 34.1500, lng: 76.5000, radiusKm: 260 }
];

function buildGrid(points) {
  const grid = new Map();
  for (const pt of points) {
    if (!Number.isFinite(pt.lat) || !Number.isFinite(pt.lng)) continue;
    const key = `${Math.floor(pt.lat / 2)},${Math.floor(pt.lng / 2)}`;
    let arr = grid.get(key);
    if (!arr) { arr = []; grid.set(key, arr); }
    arr.push(pt);
  }
  return grid;
}

function findNearestInGrid(grid, lat, lng, maxKm) {
  if (!grid || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const cx = Math.floor(lat / 2);
  const cy = Math.floor(lng / 2);
  let best = null;
  let bestDist = maxKm;

  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const cell = grid.get(`${cx + dx},${cy + dy}`);
      if (!cell) continue;
      for (const pt of cell) {
        const d = haversineKm(lat, lng, pt.lat, pt.lng);
        if (d <= bestDist) { bestDist = d; best = pt; }
      }
    }
  }
  return best ? { ...best, proximityKm: Math.round(bestDist) } : null;
}

async function ensureStaticEnrichmentIndexes() {
  const tasks = [];
  if (!powerPlantGrid) {
    tasks.push(loadPowerPlants().then((raw) => { powerPlantGrid = buildGrid(Array.isArray(raw) ? raw : []); }));
  }
  if (!cableLandingGrid) {
    tasks.push(loadLandingPoints().then((lp) => {
      const pts = (lp?.features || [])
        .filter((f) => f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates))
        .map((f) => ({ n: f.properties?.name || 'Submarine Cable Landing Station', lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] }));
      cableLandingGrid = buildGrid(pts);
    }));
  }
  if (!strategicPortGrid) {
    tasks.push(loadStrategicPorts().then((gj) => {
      const pts = (gj?.features || [])
        .filter((f) => f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates))
        .map((f) => ({
          n: f.properties?.name || 'Strategic Port',
          c: f.properties?.country || '',
          size: f.properties?.size || '',
          lat: f.geometry.coordinates[1],
          lng: f.geometry.coordinates[0]
        }));
      strategicPortGrid = buildGrid(pts);
    }));
  }
  if (!sanctionsExactMap) {
    tasks.push(loadSanctionsIndex().then(({ byExact }) => { sanctionsExactMap = byExact; }));
  }
  if (!kevIndex) {
    tasks.push(loadCisaKev().then((kev) => {
      kevIndex = new Map();
      (kev?.vulnerabilities || []).forEach((v) => { if (v.cveID) kevIndex.set(v.cveID.toUpperCase(), v); });
    }));
  }
  if (tasks.length) await Promise.all(tasks);
}

function matchCisaKev(text) {
  if (!kevIndex || !kevIndex.size) return [];
  const cves = text.match(/\bCVE-\d{4}-\d{4,7}\b/gi);
  if (!cves) return [];
  const matches = [];
  const seen = new Set();
  for (const raw of cves) {
    const id = raw.toUpperCase();
    if (seen.has(id)) continue;
    seen.add(id);
    const entry = kevIndex.get(id);
    if (entry) {
      matches.push({
        cveID: entry.cveID,
        vendorProject: entry.vendorProject,
        product: entry.product,
        vulnerabilityName: entry.vulnerabilityName,
        knownRansomwareCampaignUse: entry.knownRansomwareCampaignUse
      });
    }
  }
  return matches;
}

const SANCTION_SCHEMA_NAMES = { P: 'Person', O: 'Organization', C: 'Company', L: 'Entity', V: 'Vessel', A: 'Aircraft' };

function matchSanctionedEntities(entities) {
  if (!sanctionsExactMap || !sanctionsExactMap.size || !entities.length) return [];
  const hits = [];
  const seen = new Set();
  for (const e of entities) {
    const name = (e?.n || '').trim();
    if (name.length < 5) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    const hit = sanctionsExactMap.get(key);
    if (hit) {
      seen.add(key);
      hits.push({
        name: hit.n,
        schema: SANCTION_SCHEMA_NAMES[hit.s] || 'Entity',
        country: hit.c || '',
        dataset: hit.d || 'OpenSanctions'
      });
    }
  }
  return hits;
}

function checkStrictStrategicProximity(item, lat, lng, precision) {
  let critical_infra = item.critical_infra || null;
  let geopolitics = item.geopolitics || null;
  let cable_landing = null;
  let strategic_port = null;

  const isPinned = precision === 'AI_PINPOINT' || precision === 'AI_PHOTON' || precision === 'AI_SHEET';
  const score = Number(item.threat_analysis?.score || 0);
  const cat = item.catLabel;
  const isSecurityDomain = ['CONFLICT', 'CYBER', 'MARITIME', 'DISASTER'].includes(cat);

  if (isPinned && (item.infra_threat === true || (isSecurityDomain && score >= 60))) {
    if (!critical_infra) {
      const nearestPlant = findNearestInGrid(powerPlantGrid, lat, lng, 45);
      if (nearestPlant) {
        const label = nearestPlant.f === 'Nuclear'
          ? `${nearestPlant.n} (Nuclear · ${nearestPlant.mw || '?'} MW)`
          : `${nearestPlant.n} (${nearestPlant.f || 'Grid'} · ${nearestPlant.mw || '?'} MW)`;
        critical_infra = { name: label, proximityKm: nearestPlant.proximityKm, fuel: nearestPlant.f };
      }
    }
    if (cat === 'CYBER' || cat === 'MARITIME' || item.infra_threat === true) {
      const nearestCable = findNearestInGrid(cableLandingGrid, lat, lng, 35);
      if (nearestCable) cable_landing = { name: nearestCable.n, proximityKm: nearestCable.proximityKm };
    }
    if (cat === 'MARITIME' || cat === 'CONFLICT' || item.infra_threat === true) {
      const nearestPort = findNearestInGrid(strategicPortGrid, lat, lng, 30);
      if (nearestPort) {
        strategic_port = {
          name: `${nearestPort.n}${nearestPort.c ? ` (${nearestPort.c})` : ''}`,
          proximityKm: nearestPort.proximityKm,
          size: nearestPort.size
        };
      }
    }
  }

  if (isPinned && !geopolitics && (isSecurityDomain || score >= 50)) {
    for (const cor of STRATEGIC_CORRIDORS) {
      const km = haversineKm(lat, lng, cor.lat, cor.lng);
      if (km <= cor.radiusKm) { geopolitics = { corridorName: cor.name, proximityKm: Math.round(km) }; break; }
    }
  }

  return { critical_infra, geopolitics, cable_landing, strategic_port };
}

export async function analyzeAndEnrichBatch(rawList) {
  await ensureStaticEnrichmentIndexes();

  const aiOnly = rawList.filter((r) => r && r.ai_analyzed === true);
  const sourceRows = aiOnly.length > 0 ? aiOnly : rawList;

  const enriched = [];

  for (let i = 0; i < sourceRows.length; i++) {
    const raw = sourceRows[i];
    if (!raw) continue;

    const title = decodeHTMLEntities(String(raw.title || 'Untitled Transmission')).trim();
    const desc = decodeHTMLEntities(String(raw.desc || '')).trim();
    const source = decodeHTMLEntities(String(raw.source || 'Unknown Source')).trim();
    const time = Number(raw.time) || Date.now();
    const d = new Date(time);
    const id = String(raw.id ?? `${time}-${i}`);

    const rawCatLabel = (raw?.cat?.c || 'icon-general').replace(/^icon-/i, '').toUpperCase() || 'GENERAL';
    const kevMatches = matchCisaKev(`${title} ${desc}`);
    const catLabel = kevMatches.length ? 'CYBER' : rawCatLabel;

    const loc = {
      n: decodeHTMLEntities(String(raw?.loc?.n || 'Global')).trim(),
      lat: Number.isFinite(Number(raw?.loc?.lat)) ? Number(raw.loc.lat) : 20.0,
      lng: Number.isFinite(Number(raw?.loc?.lng)) ? Number(raw.loc.lng) : 15.0,
      cc: String(raw?.loc?.cc || '').toUpperCase()
    };

    const geoPrecision = raw.geoPrecision || (raw.ai_analyzed ? 'AI_PINPOINT' : 'LEGACY');

    const entities = Array.isArray(raw.entities)
      ? raw.entities.filter((e) => e?.n).map((e) => ({ ...e, n: decodeHTMLEntities(String(e.n)).trim() })).slice(0, 12)
      : [];

    const sanctionedHits = matchSanctionedEntities(entities);

    const baseScore = Number(raw?.threat_analysis?.score ?? 30);
    const threat_analysis = {
      score: Math.min(98, baseScore + (kevMatches.length ? 15 : 0) + (sanctionedHits.length ? 5 : 0)),
      sentiment: Number(raw?.threat_analysis?.sentiment ?? 0),
      vectorStatus: raw?.threat_analysis?.vectorStatus || 'NOMINAL',
      aiComputed: Boolean(raw.ai_analyzed)
    };

    const cred = raw.cred && typeof raw.cred.score === 'number'
      ? raw.cred
      : { score: 85, flags: [] };

    const draft = { ...raw, catLabel, threat_analysis };
    const { critical_infra, geopolitics, cable_landing, strategic_port } = checkStrictStrategicProximity(
      draft,
      loc.lat,
      loc.lng,
      geoPrecision
    );

    enriched.push({
      ...raw,
      id,
      time,
      title,
      desc,
      source,
      link: String(raw.link || '#'),
      loc,
      geoPrecision,
      analysisVersion: 6,
      catKey: `icon-${catLabel.toLowerCase()}`,
      catLabel,
      threat_analysis,
      cred,
      critical_infra,
      geopolitics,
      cable_landing,
      strategic_port,
      sanctionedHits,
      kevMatches,
      compoundSignals: [],
      corroborated: Boolean(raw.corroborated),
      entities,
      displayDate: `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} • ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
    });
  }

  enriched.sort((a, b) => b.time - a.time);
  return { enriched, liveQueue: [] };
}

export async function correlateMultiDomainSignals(items) {
  if (!items.length) return 0;

  const [iodaMap, usgs] = await Promise.all([
    fetchGlobalIodaSnapshot(),
    fetchUsgsSeismic()
  ]);

  const majorQuakes = (usgs?.features || []).filter((f) => (f.properties?.mag ?? 0) >= 4.5 && Array.isArray(f.geometry?.coordinates));
  let correlatedCount = 0;

  for (const item of items.slice(0, 250)) {
    if (item.hq) continue;
    const signals = [];

    const cc = (item.loc?.cc || '').toUpperCase();
    if (cc && iodaMap.has(cc)) {
      const alerts = iodaMap.get(cc);
      signals.push(`IODA Telecom Outage (${cc}: ${alerts.length} active BGP/ping alert${alerts.length > 1 ? 's' : ''})`);
    }

    for (const q of majorQuakes) {
      const qTime = q.properties?.time || 0;
      if (Math.abs(item.time - qTime) > 43200000) continue;
      const [qLng, qLat] = q.geometry.coordinates;
      const dist = haversineKm(item.loc.lat, item.loc.lng, qLat, qLng);
      if (dist <= 120) {
        signals.push(`USGS Seismic M${Number(q.properties.mag).toFixed(1)} (${Math.round(dist)} km away)`);
        break;
      }
    }

    if (signals.length) {
      item.compoundSignals = signals;
      if (item.threat_analysis && typeof item.threat_analysis.score === 'number') {
        item.threat_analysis.score = Math.min(99, item.threat_analysis.score + 8);
      }
      correlatedCount++;
    }
  }

  return correlatedCount;
}