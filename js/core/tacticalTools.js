/* ==========================================================================
   YUDDHNITI TACTICAL GEOSPATIAL, CHRONOLOCATION & CRYPTO ENGINE (100% LOCAL)
   - MGRS / DMS Coordinate Formatting & Deep GEOINT Links
   - Concentric Tactical Range Rings (Turf.js: Artillery, Drone, Jet, Missile)
   - SunCalc Solar Azimuth, Elevation & Shadow Chronolocation Solver
   - Web Crypto API (AES-GCM 256-bit + PBKDF2) Casefile Encryption (.ynsec)
   ========================================================================== */

export function toDMS(deg, isLat) {
  const dir = isLat ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
  const abs = Math.abs(Number(deg) || 0);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = ((mFloat - m) * 60).toFixed(1);
  return `${d}°${String(m).padStart(2, '0')}'${String(s).padStart(4, '0')}"${dir}`;
}

export function toMGRS(lat, lng, accuracy = 4) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 84) return 'OUT-OF-GRID';
  if (window.mgrs?.forward) {
    try {
      const raw = window.mgrs.forward([lng, lat], accuracy);
      // Format cleanly like "43Q FG 1234 5678"
      const m = raw.match(/^(\d{1,2}[A-Z])([A-Z]{2})(\d+)$/);
      if (m) {
        const half = m[3].length / 2;
        return `${m[1]} ${m[2]} ${m[3].slice(0, half)} ${m[3].slice(half)}`;
      }
      return raw;
    } catch {}
  }
  return `${toDMS(lat, true)} ${toDMS(lng, false)}`;
}

export function formatTacticalCoords(lat, lng) {
  return {
    decimal: `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`,
    dms: `${toDMS(lat, true)} ${toDMS(lng, false)}`,
    mgrs: toMGRS(lat, lng, 4)
  };
}

export function getExternalGeointLinks(lat, lng) {
  const la = Number(lat).toFixed(5);
  const ln = Number(lng).toFixed(5);
  return [
    { label: 'Google Earth', url: `https://earth.google.com/web/@${la},${ln},2500a,5000d,35y,0h,0t,0r` },
    { label: 'Sentinel EO', url: `https://apps.sentinel-hub.com/eo-browser/?zoom=13&lat=${la}&lng=${ln}` },
    { label: 'Zoom Earth', url: `https://zoom.earth/maps/satellite/#view=${la},${ln},13z` },
    { label: 'Wikimapia', url: `https://wikimapia.org/#lang=en&lat=${la}&lon=${ln}&z=13` },
    { label: 'MarineTraffic', url: `https://www.marinetraffic.com/en/ais/home/centerx:${ln}/centery:${la}/zoom:10` }
  ];
}

// Default tactical radii (km): Artillery/SAM, Tactical Drone, Fighter Radius, Cruise Missile
export const DEFAULT_RANGE_RINGS = [
  { km: 50, label: '50 km · Artillery / SHORAD', color: '#F59E0B' },
  { km: 300, label: '300 km · Tactical UAV / S-400', color: '#F97316' },
  { km: 800, label: '800 km · Fighter Combat Radius', color: '#EF4444' },
  { km: 1500, label: '1,500 km · Cruise / MRBM', color: '#A855F7' }
];

export function buildRangeRingsGeoJSON(lat, lng, originLabel = 'Origin', rings = DEFAULT_RANGE_RINGS) {
  if (!window.turf || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { type: 'FeatureCollection', features: [] };
  }
  const features = [];
  for (const r of rings) {
    try {
      const circle = turf.circle([lng, lat], r.km, { steps: 72, units: 'kilometers' });
      circle.properties = { km: r.km, label: r.label, color: r.color, origin: originLabel };
      features.push(circle);
      // North label anchor point on the ring perimeter
      const northPt = turf.destination([lng, lat], r.km, 0, { units: 'kilometers' });
      northPt.properties = { km: r.km, label: `${r.km} km`, color: r.color, isLabel: true };
      features.push(northPt);
    } catch {}
  }
  return { type: 'FeatureCollection', features };
}

// SunCalc Solar Chronolocation (Shadow Bearing & Elevation Analysis)
export function computeSolarChronolocation(lat, lng, dateInput) {
  if (!window.SunCalc) throw new Error('SunCalc library not loaded.');
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) throw new Error('Invalid date/time.');

  const pos = window.SunCalc.getPosition(dt, lat, lng);
  const times = window.SunCalc.getTimes(dt, lat, lng);
  const deg = 180 / Math.PI;

  const elevationDeg = pos.altitude * deg;
  // SunCalc azimuth is radians clockwise from South -> convert to compass bearing from North
  const sunBearingDeg = ((pos.azimuth * deg) + 180 + 360) % 360;
  const shadowBearingDeg = (sunBearingDeg + 180) % 360;
  const shadowRatio = elevationDeg > 0.5 ? Number((1 / Math.tan(pos.altitude)).toFixed(2)) : null;

  return {
    utc: dt.toISOString(),
    sunBearingDeg: Number(sunBearingDeg.toFixed(1)),
    shadowBearingDeg: Number(shadowBearingDeg.toFixed(1)),
    elevationDeg: Number(elevationDeg.toFixed(1)),
    shadowRatio,
    daylight: elevationDeg > 0,
    sunrise: times.sunrise ? times.sunrise.toISOString() : null,
    solarNoon: times.solarNoon ? times.solarNoon.toISOString() : null,
    sunset: times.sunset ? times.sunset.toISOString() : null
  };
}

// Given an observed shadow bearing (deg from North) on a date, estimate candidate UTC times
export function findMatchingSunTimes(lat, lng, dateStr, observedShadowDeg, toleranceDeg = 6) {
  if (!window.SunCalc) return [];
  const baseMs = Date.parse(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(baseMs)) return [];
  const matches = [];

  for (let mins = 0; mins < 1440; mins += 5) {
    const dt = new Date(baseMs + mins * 60000);
    const info = computeSolarChronolocation(lat, lng, dt);
    if (!info.daylight) continue;
    let diff = Math.abs(info.shadowBearingDeg - observedShadowDeg);
    if (diff > 180) diff = 360 - diff;
    if (diff <= toleranceDeg) {
      matches.push({ ...info, errorDeg: Number(diff.toFixed(1)) });
    }
  }
  return matches.sort((a, b) => a.errorDeg - b.errorDeg).slice(0, 6);
}

// =========================================================================
// WEB CRYPTO API — AES-GCM 256-BIT ENCRYPTED CASEFILE BUNDLES (.ynsec)
// =========================================================================
async function deriveAesKey(password, salt) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function bytesToB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function encryptBundleAES(plainObject, password) {
  if (!password || password.length < 4) throw new Error('Passphrase must be at least 4 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(plainObject));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return JSON.stringify({
    format: 'YUDDHNITI_ENCRYPTED_CASE_V1',
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-120000',
    salt: bytesToB64(salt),
    iv: bytesToB64(iv),
    ciphertext: bytesToB64(new Uint8Array(cipher))
  }, null, 2);
}

export async function decryptBundleAES(ynsecText, password) {
  const pkg = typeof ynsecText === 'string' ? JSON.parse(ynsecText) : ynsecText;
  if (pkg?.format !== 'YUDDHNITI_ENCRYPTED_CASE_V1') throw new Error('Not a valid .ynsec encrypted bundle.');
  const salt = b64ToBytes(pkg.salt);
  const iv = b64ToBytes(pkg.iv);
  const ciphertext = b64ToBytes(pkg.ciphertext);
  const key = await deriveAesKey(password, salt);
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(plainBuf));
}