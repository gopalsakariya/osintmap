/* ==========================================================================
   YUDDHNITI HYBRID INTELLIGENCE ANALYZER (v4 — WORKER AI TRUST + LOCAL ENRICH)
   - Preserves Worker AI Pinpoint Coordinates, Scores, Entities & Clusters
   - Runs Local Compromise NLP + 171k Gazetteer on Older Non-AI Legacy Records
   - Adds Local Spatial Proximity: WRI Power Plants, Submarine Cable Landings
     & CISA KEV Exploited CVEs + Multi-Domain IODA / USGS Correlation
   ========================================================================== */

import { ensureGazetteerLoaded, resolvePrecisionLocation, haversineKm } from './geocoder.js';
import {
  loadPowerPlants,
  loadLandingPoints,
  loadCisaKev,
  fetchGlobalIodaSnapshot,
  fetchUsgsSeismic
} from './feeds.js';

let nlpLoadPromise = null;
let decodeTextarea = null;

let powerPlantGrid = null;
let cableLandingGrid = null;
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

export function ensureCompromiseLoaded() {
  if (window.nlp) return Promise.resolve(window.nlp);
  if (nlpLoadPromise) return nlpLoadPromise;

  nlpLoadPromise = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = './vendor/compromise.min.js';
    s.async = true;
    s.onload = () => resolve(window.nlp || null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return nlpLoadPromise;
}

const STRATEGIC_CORRIDORS = [
  { name: 'Strait of Hormuz', lat: 26.5667, lng: 56.2500, radiusKm: 260 },
  { name: 'Bab el-Mandeb / Red Sea Corridor', lat: 12.6000, lng: 43.3333, radiusKm: 320 },
  { name: 'Suez Canal Maritime Artery', lat: 30.5852, lng: 32.2654, radiusKm: 180 },
  { name: 'Strait of Malacca', lat: 2.5000, lng: 101.2000, radiusKm: 280 },
  { name: 'Taiwan Strait', lat: 24.5000, lng: 119.5000, radiusKm: 260 },
  { name: 'Bosporus & Black Sea Grain Corridor', lat: 41.1200, lng: 29.0800, radiusKm: 250 },
  { name: 'Line of Control / Himalayan Frontier', lat: 34.1500, lng: 76.5000, radiusKm: 280 },
  { name: 'Panama Canal Corridor', lat: 9.0800, lng: -79.6800, radiusKm: 140 },
  { name: 'South China Sea Spratly Transit', lat: 10.5000, lng: 114.5000, radiusKm: 380 }
];

const FALLBACK_FACILITIES = [
  { n: 'Zaporizhzhia Nuclear Power Plant', f: 'Nuclear', mw: 5700, lat: 47.5083, lng: 34.5858 },
  { n: 'Natanz Nuclear Facility', f: 'Nuclear', mw: 0, lat: 33.7244, lng: 51.7272 },
  { n: 'Kudankulam Nuclear Power Plant', f: 'Nuclear', mw: 2000, lat: 8.1686, lng: 77.7125 },
  { n: 'Tarapur Atomic Power Station', f: 'Nuclear', mw: 1400, lat: 19.8300, lng: 72.6594 },
  { n: 'Ras Tanura Oil Terminal', f: 'Energy', mw: 0, lat: 26.6442, lng: 50.1592 },
  { n: 'Mundra & Kandla Port Complex', f: 'Maritime', mw: 0, lat: 22.7400, lng: 69.7000 }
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
  if (!powerPlantGrid) {
    const rawPlants = await loadPowerPlants();
    powerPlantGrid = buildGrid(rawPlants.length ? rawPlants : FALLBACK_FACILITIES);
  }
  if (!cableLandingGrid) {
    const lp = await loadLandingPoints();
    const pts = (lp?.features || [])
      .filter((f) => f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates))
      .map((f) => ({ n: f.properties?.name || 'Submarine Cable Landing Station', lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] }));
    cableLandingGrid = buildGrid(pts);
  }
  if (!kevIndex) {
    const kev = await loadCisaKev();
    kevIndex = new Map();
    (kev?.vulnerabilities || []).forEach((v) => { if (v.cveID) kevIndex.set(v.cveID.toUpperCase(), v); });
  }
}

const THREAT_WEIGHTS = [
  { rx: /\b(nuclear|ballistic|hypersonic|icbm|chemical weapon|radiological)\b/i, w: 42 },
  { rx: /\b(airstrike|missile|rocket|drone strike|artillery|bombing|shelling|invad\w+|warfare)\b/i, w: 32 },
  { rx: /\b(terror\w+|suicide bomb|hostage|massacre|assassination|coup|insurgent)\b/i, w: 30 },
  { rx: /\b(explosion|blast|attack|ambush|clash|gunfire|shooting|militant|air defense)\b/i, w: 22 },
  { rx: /\b(earthquake|tsunami|cyclone|hurricane|flood|wildfire|volcano|landslide|collapse)\b/i, w: 20 },
  { rx: /\b(cyberattack|ransomware|zero-day|data breach|espionage|sabotage|blackout|grid|subsea cable)\b/i, w: 20 },
  { rx: /\b(killed|dead|deaths|casualties|fatalities|wounded|injured|fire|accident|crash)\b/i, w: 16 },
  { rx: /\b(sanction|embargo|mobiliz\w+|deploy\w+|blockade|seized|intercept\w+|warning|alert)\b/i, w: 12 }
];

const NEG_WORDS = /\b(kill\w*|dead|death\w*|attack\w*|war|strike\w*|bomb\w*|crash\w*|fire|flood|quake|crisis|threat\w*|escalat\w*|fail\w*|collapse|warn\w*|fear|hostile|violenc\w*|casualt\w*)\b/gi;
const POS_WORDS = /\b(peace|ceasefire|treaty|agreement|rescue\w*|aid|recover\w*|accord|truce|released|safe|stabiliz\w*|talks|summit|cooperat\w*)\b/gi;

const CATEGORY_RULES = [
  { key: 'CONFLICT', rx: /\b(war|missile|drone|airstrike|army|military|troops|forces|attack|clash|shelling|idf|hamas|nato|rebel|militant|weapon)\b/i },
  { key: 'CYBER', rx: /\b(cyber|hack\w*|ransomware|malware|breach|phishing|ddos|vulnerability|cve-|zero-day|outage|blackout)\b/i },
  { key: 'MARITIME', rx: /\b(ship|vessel|tanker|navy|maritime|port|strait|red sea|cargo|submarine|piracy|cable)\b/i },
  { key: 'DISASTER', rx: /\b(earthquake|magnitude|aftershock|tsunami|flood|cyclone|wildfire|fire|landslide|storm|volcano|accident|crash|highway)\b/i },
  { key: 'ECONOMY', rx: /\b(inflation|gdp|tariff|sanction|oil price|stock|market|bank|currency|trade|economy|recession)\b/i },
  { key: 'POLITICS', rx: /\b(president|prime minister|\bpm\b|parliament|election|minister|government|coalition|diplomat|summit|senate|vote)\b/i }
];

const TIER1_SOURCES = /reuters|apnews|bbc|aljazeera|bloomberg|ft\.com|economist|thehindu|indianexpress|cbsnews|abcnews|nbcnews|theguardian|dw\.com|france24|nhk/i;
const SENSATIONAL_RX = /\b(shocking|unbelievable|explosive secret|you won't believe|destroyed in seconds|exposed!!)\b/i;

function computeLocalThreatAndSentiment(title, plainDesc, kevMatches = []) {
  const full = `${title}. ${plainDesc.slice(0, 350)}`;
  let score = 20;
  for (const r of THREAT_WEIGHTS) if (r.rx.test(full)) score += r.w;
  if (kevMatches.length) score += 26;
  const killMatch = full.match(/\b(\d{1,4})\s+(?:people\s+)?(?:killed|dead|slain|fatalities)\b/i);
  if (killMatch) score += Math.min(20, Math.ceil(Number(killMatch[1]) * 1.5));
  const magMatch = full.match(/\b([5-9]\.\d)\s*(?:magnitude|m\b)/i);
  if (magMatch) score += Math.round((parseFloat(magMatch[1]) - 4) * 10);
  score = Math.max(10, Math.min(98, Math.round(score)));

  const neg = (full.match(NEG_WORDS) || []).length;
  const pos = (full.match(POS_WORDS) || []).length;
  const sentiment = Math.max(-10, Math.min(10, Math.round((pos - neg) * 1.6)));
  const vectorStatus = score >= 78 ? 'CRITICAL ESCALATION'
    : score >= 62 ? 'HIGH VOLATILITY'
      : score >= 45 ? 'ELEVATED WATCH'
        : pos > neg ? 'DE-ESCALATING' : 'NOMINAL';
  return { score, sentiment, vectorStatus, localComputed: true };
}

function classifyCategory(title, plainDesc, existingLabel, kevMatches) {
  if (kevMatches.length) return 'CYBER';
  const text = `${title} ${plainDesc.slice(0, 200)}`;
  for (const r of CATEGORY_RULES) if (r.rx.test(text)) return r.key;
  return existingLabel && existingLabel !== 'GENERAL' ? existingLabel : 'GENERAL';
}

function computeCredibility(source, title, existingCred) {
  if (existingCred && typeof existingCred.score === 'number') return existingCred;
  let score = 78;
  const flags = [];
  if (TIER1_SOURCES.test(source)) score = 94;
  if (SENSATIONAL_RX.test(title) || (title === title.toUpperCase() && title.length > 20)) {
    score -= 18;
    flags.push('Sensationalist Framing');
  }
  return { score: Math.max(30, Math.min(100, score)), flags };
}

function checkStrategicProximity(lat, lng, precision, existingInfra, existingGeo) {
  let critical_infra = existingInfra || null;
  let geopolitics = existingGeo || null;
  let cable_landing = null;

  const isPrecise = precision === 'CITY_EXACT' || precision?.startsWith('API_') || precision?.startsWith('AI_');

  if (!critical_infra && isPrecise) {
    const nearestPlant = findNearestInGrid(powerPlantGrid, lat, lng, 55);
    if (nearestPlant) {
      const label = nearestPlant.f === 'Nuclear'
        ? `${nearestPlant.n} (Nuclear · ${nearestPlant.mw || '?'} MW)`
        : `${nearestPlant.n} (${nearestPlant.f || 'Grid'} · ${nearestPlant.mw || '?'} MW)`;
      critical_infra = { name: label, proximityKm: nearestPlant.proximityKm, fuel: nearestPlant.f };
    }
  }

  if (isPrecise) {
    const nearestCable = findNearestInGrid(cableLandingGrid, lat, lng, 40);
    if (nearestCable) cable_landing = { name: nearestCable.n, proximityKm: nearestCable.proximityKm };
  }

  if (!geopolitics) {
    for (const cor of STRATEGIC_CORRIDORS) {
      const km = haversineKm(lat, lng, cor.lat, cor.lng);
      if (km <= cor.radiusKm) { geopolitics = { corridorName: cor.name, proximityKm: Math.round(km) }; break; }
    }
  }

  return { critical_infra, geopolitics, cable_landing };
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

const STOPWORDS = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'have', 'been', 'will', 'into', 'over', 'after', 'says', 'said', 'report', 'reports', 'amid', 'near', 'about', 'their', 'what', 'when', 'were']);

function headlineTokens(title) {
  return new Set(
    title.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOPWORDS.has(w))
  );
}

function runLocalCorroboration(items) {
  const limit = Math.min(items.length, 380);
  const tokenSets = [];
  for (let i = 0; i < limit; i++) tokenSets.push(headlineTokens(items[i].title));

  for (let i = 0; i < limit; i++) {
    const a = items[i];
    const setA = tokenSets[i];
    if (setA.size < 3) continue;

    for (let j = i + 1; j < limit; j++) {
      const b = items[j];
      if (a.source === b.source) continue;
      if (Math.abs(a.time - b.time) > 86400000) continue;

      if (a.cluster_key && b.cluster_key && a.cluster_key === b.cluster_key) {
        a.corroborated = true;
        b.corroborated = true;
        continue;
      }

      const setB = tokenSets[j];
      if (setB.size < 3) continue;
      let inter = 0;
      setA.forEach((w) => { if (setB.has(w)) inter++; });
      const union = setA.size + setB.size - inter;
      if (union > 0 && inter / union >= 0.42) {
        a.corroborated = true;
        b.corroborated = true;
      }
    }
  }
}

export async function analyzeAndEnrichBatch(rawList, { runLocalAnalysis = true } = {}) {
  const [nlpFn] = await Promise.all([
    ensureCompromiseLoaded(),
    ensureGazetteerLoaded(),
    ensureStaticEnrichmentIndexes()
  ]);

  const liveQueue = [];
  const enriched = [];

  for (let i = 0; i < rawList.length; i++) {
    const raw = rawList[i];
    if (!raw) continue;

    const title = decodeHTMLEntities(String(raw.title || 'Untitled Transmission')).trim();
    const desc = decodeHTMLEntities(String(raw.desc || '')).trim();
    const source = decodeHTMLEntities(String(raw.source || 'Unknown Source')).trim();
    const plainDesc = desc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

    const time = Number(raw.time) || Date.now();
    const d = new Date(time);
    const id = String(raw.id ?? `${time}-${i}`);
    const rawCatLabel = (raw?.cat?.c || 'icon-general').replace(/^icon-/i, '').toUpperCase() || 'GENERAL';
    const kevMatches = matchCisaKev(`${title} ${plainDesc}`);

    // FAST PATH: Trust Worker v3.0 AI-analyzed & pinpoint-geocoded records directly!
    const hasWorkerAI = Boolean(raw.ai_analyzed && raw.loc && Number.isFinite(Number(raw.loc.lat)) && Number.isFinite(Number(raw.loc.lng)));
    const hasWorkerPin = hasWorkerAI && (raw.geoPrecision === 'AI_PINPOINT' || raw.geoPrecision === 'AI_PHOTON' || raw.geoPrecision === 'AI_SHEET');

    let loc;
    let geoPrecision;
    let entities = [];
    let threat_analysis;
    let catLabel;

    if (hasWorkerAI) {
      // Preserve AI-extracted entities cleanly
      entities = Array.isArray(raw.entities)
        ? raw.entities.filter((e) => e?.n).map((e) => ({ ...e, n: decodeHTMLEntities(String(e.n)).trim() })).slice(0, 12)
        : [];

      if (hasWorkerPin) {
        loc = { n: decodeHTMLEntities(String(raw.loc.n || 'Global')).trim(), lat: Number(raw.loc.lat), lng: Number(raw.loc.lng), cc: raw.loc.cc || '' };
        geoPrecision = raw.geoPrecision;
      } else {
        // AI ran but didn't pinpoint (e.g., quota/budget) -> refine locally with 171k gazetteer
        const geo = resolvePrecisionLocation(
          { title, source, loc: { n: decodeHTMLEntities(String(raw.loc.n || '')).trim(), lat: Number(raw.loc.lat), lng: Number(raw.loc.lng) } },
          { nlpPeopleSet: new Set(), nlpPlaces: [], plainDesc }
        );
        loc = geo.loc;
        geoPrecision = geo.precision;
        if (geo.needsLiveLookup && liveQueue.length < 25) liveQueue.push({ id, query: geo.needsLiveLookup });
      }

      threat_analysis = raw.threat_analysis
        ? { ...raw.threat_analysis, score: Math.min(98, Number(raw.threat_analysis.score || 30) + (kevMatches.length ? 15 : 0)) }
        : computeLocalThreatAndSentiment(title, plainDesc, kevMatches);

      catLabel = kevMatches.length ? 'CYBER' : rawCatLabel;
    } else {
      // LEGACY / FALLBACK PATH: Full local compromise.js NER + 171k Gazetteer + Local Scoring
      const nlpPeopleSet = new Set();
      const nlpPlaces = [];
      const extractedEntities = new Map();

      if (Array.isArray(raw.entities)) {
        raw.entities.forEach((e) => {
          if (e?.n) {
            const cleanName = decodeHTMLEntities(String(e.n)).trim();
            if (cleanName.length > 2) extractedEntities.set(cleanName.toLowerCase(), { n: cleanName, t: 'ENTITY' });
          }
        });
      }

      if (nlpFn && i < 450) {
        try {
          const doc = nlpFn(title);
          doc.people().out('array').forEach((p) => {
            const clean = p.replace(/[’']s$/i, '').trim();
            if (clean.length > 2) {
              nlpPeopleSet.add(clean.toLowerCase());
              clean.split(/\s+/).forEach((tok) => { if (tok.length > 2) nlpPeopleSet.add(tok.toLowerCase()); });
              extractedEntities.set(clean.toLowerCase(), { n: clean, t: 'PERSON' });
            }
          });
          doc.organizations().out('array').forEach((o) => {
            const clean = o.replace(/[’']s$/i, '').trim();
            if (clean.length > 2) extractedEntities.set(clean.toLowerCase(), { n: clean, t: 'ORG' });
          });
          doc.places().out('array').forEach((pl) => {
            const clean = pl.replace(/[’']s$/i, '').trim();
            if (clean.length > 2) nlpPlaces.push(clean);
          });
        } catch {}
      }

      const geo = resolvePrecisionLocation(
        { title, source, loc: { n: decodeHTMLEntities(String(raw?.loc?.n || '')).trim(), lat: Number(raw?.loc?.lat), lng: Number(raw?.loc?.lng) } },
        { nlpPeopleSet, nlpPlaces, plainDesc }
      );
      loc = geo.loc;
      geoPrecision = geo.precision;
      if (geo.needsLiveLookup && liveQueue.length < 30) liveQueue.push({ id, query: geo.needsLiveLookup });

      const localThreat = computeLocalThreatAndSentiment(title, plainDesc, kevMatches);
      const workerThreat = raw.threat_analysis;
      threat_analysis = runLocalAnalysis
        ? (workerThreat && typeof workerThreat.score === 'number'
          ? {
              score: Math.min(98, Math.round(workerThreat.score * 0.45 + localThreat.score * 0.55) + (kevMatches.length ? 12 : 0)),
              sentiment: typeof workerThreat.sentiment === 'number' ? workerThreat.sentiment : localThreat.sentiment,
              vectorStatus: localThreat.score >= 75 ? localThreat.vectorStatus : (workerThreat.vectorStatus || localThreat.vectorStatus),
              localComputed: true
            }
          : localThreat)
        : (workerThreat || localThreat);

      catLabel = runLocalAnalysis ? classifyCategory(title, plainDesc, rawCatLabel, kevMatches) : rawCatLabel;
      entities = Array.from(extractedEntities.values()).slice(0, 12);
    }

    const cred = computeCredibility(source, title, raw.cred);
    const { critical_infra, geopolitics, cable_landing } = checkStrategicProximity(
      loc.lat,
      loc.lng,
      geoPrecision,
      raw.critical_infra,
      raw.geopolitics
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
      analysisVersion: 4,
      catKey: `icon-${catLabel.toLowerCase()}`,
      catLabel,
      threat_analysis,
      cred,
      critical_infra,
      geopolitics,
      cable_landing,
      kevMatches,
      compoundSignals: [],
      corroborated: Boolean(raw.corroborated),
      entities,
      displayDate: `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} • ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
    });
  }

  enriched.sort((a, b) => b.time - a.time);
  if (runLocalAnalysis) runLocalCorroboration(enriched);

  return { enriched, liveQueue };
}

export async function correlateMultiDomainSignals(items) {
  if (!items.length) return 0;

  const [iodaMap, usgs] = await Promise.all([
    fetchGlobalIodaSnapshot(),
    fetchUsgsSeismic()
  ]);

  const majorQuakes = (usgs?.features || []).filter((f) => (f.properties?.mag ?? 0) >= 4.2 && Array.isArray(f.geometry?.coordinates));
  let correlatedCount = 0;

  const recent = items.slice(0, 250);
  for (const item of recent) {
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
      if (dist <= 130) {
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