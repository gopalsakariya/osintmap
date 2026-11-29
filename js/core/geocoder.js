/* ==========================================================================
   YUDDHNITI 3-TIER GLOBAL PRECISION GEOCODER (v3)
   - Alternate Spellings & Indian/Global Aliases (Kyiv/Kiev, Bengaluru/Bangalore...)
   - Tier 1: Local 150,000+ GeoNames Cities Gazetteer (./data/cities.json)
   - Tier 2: Persistent IndexedDB Geocode Cache
   - Tier 3: Free No-Key Live APIs (Open-Meteo Geocoding + Komoot Photon)
   ========================================================================== */

import { getAllGeoCache, putGeoCache } from './db.js';

let cityIndex = null;
let gazetteerLoadPromise = null;
let geoCache = new Map();
let cacheLoaded = false;

// --- High-Confidence Alternate Names & Major Strategic Cities (Prevents Wrong Small-Town Collisions) ---
const CITY_ALIASES = {
  'kiev': { n: 'Kyiv, UA', cc: 'UA', lat: 50.4501, lng: 30.5234 },
  'kyiv': { n: 'Kyiv, UA', cc: 'UA', lat: 50.4501, lng: 30.5234 },
  'kharkov': { n: 'Kharkiv, UA', cc: 'UA', lat: 49.9935, lng: 36.2304 },
  'odessa': { n: 'Odesa, UA', cc: 'UA', lat: 46.4825, lng: 30.7233 },
  'bombay': { n: 'Mumbai, IN', cc: 'IN', lat: 19.0760, lng: 72.8777 },
  'mumbai': { n: 'Mumbai, IN', cc: 'IN', lat: 19.0760, lng: 72.8777 },
  'bangalore': { n: 'Bengaluru, IN', cc: 'IN', lat: 12.9716, lng: 77.5946 },
  'bengaluru': { n: 'Bengaluru, IN', cc: 'IN', lat: 12.9716, lng: 77.5946 },
  'calcutta': { n: 'Kolkata, IN', cc: 'IN', lat: 22.5726, lng: 88.3639 },
  'kolkata': { n: 'Kolkata, IN', cc: 'IN', lat: 22.5726, lng: 88.3639 },
  'madras': { n: 'Chennai, IN', cc: 'IN', lat: 13.0827, lng: 80.2707 },
  'chennai': { n: 'Chennai, IN', cc: 'IN', lat: 13.0827, lng: 80.2707 },
  'allahabad': { n: 'Prayagraj, IN', cc: 'IN', lat: 25.4358, lng: 81.8463 },
  'prayagraj': { n: 'Prayagraj, IN', cc: 'IN', lat: 25.4358, lng: 81.8463 },
  'gurgaon': { n: 'Gurugram, IN', cc: 'IN', lat: 28.4595, lng: 77.0266 },
  'gurugram': { n: 'Gurugram, IN', cc: 'IN', lat: 28.4595, lng: 77.0266 },
  'baroda': { n: 'Vadodara, IN', cc: 'IN', lat: 22.3072, lng: 73.1812 },
  'poona': { n: 'Pune, IN', cc: 'IN', lat: 18.5204, lng: 73.8567 },
  'cochin': { n: 'Kochi, IN', cc: 'IN', lat: 9.9312, lng: 76.2673 },
  'benares': { n: 'Varanasi, IN', cc: 'IN', lat: 25.3176, lng: 82.9739 },
  'trivandrum': { n: 'Thiruvananthapuram, IN', cc: 'IN', lat: 8.5241, lng: 76.9366 },
  'mysore': { n: 'Mysuru, IN', cc: 'IN', lat: 12.2958, lng: 76.6394 },
  'shahdara': { n: 'Shahdara, Delhi', cc: 'IN', lat: 28.6731, lng: 77.2891 },
  'noida': { n: 'Noida, UP', cc: 'IN', lat: 28.5355, lng: 77.3910 },
  'peking': { n: 'Beijing, CN', cc: 'CN', lat: 39.9042, lng: 116.4074 },
  'canton': { n: 'Guangzhou, CN', cc: 'CN', lat: 23.1291, lng: 113.2644 },
  'saigon': { n: 'Ho Chi Minh City, VN', cc: 'VN', lat: 10.8231, lng: 106.6297 },
  'rangoon': { n: 'Yangon, MM', cc: 'MM', lat: 16.8661, lng: 96.1951 },
  'tehran': { n: 'Tehran, IR', cc: 'IR', lat: 35.6892, lng: 51.3890 },
  'tel aviv': { n: 'Tel Aviv, IL', cc: 'IL', lat: 32.0853, lng: 34.7818 },
  'jerusalem': { n: 'Jerusalem, IL', cc: 'IL', lat: 31.7683, lng: 35.2137 },
  'gaza city': { n: 'Gaza City, PS', cc: 'PS', lat: 31.5017, lng: 34.4668 },
  'rafah': { n: 'Rafah, PS', cc: 'PS', lat: 31.2969, lng: 34.2436 },
  'khan younis': { n: 'Khan Younis, PS', cc: 'PS', lat: 31.3462, lng: 34.3060 },
  'beirut': { n: 'Beirut, LB', cc: 'LB', lat: 33.8938, lng: 35.5018 },
  'washington': { n: 'Washington, D.C., US', cc: 'US', lat: 38.9072, lng: -77.0369 },
  'new york': { n: 'New York, US', cc: 'US', lat: 40.7128, lng: -74.0060 },
  'los angeles': { n: 'Los Angeles, US', cc: 'US', lat: 34.0522, lng: -118.2437 },
  'london': { n: 'London, GB', cc: 'GB', lat: 51.5072, lng: -0.1276 },
  'paris': { n: 'Paris, FR', cc: 'FR', lat: 48.8566, lng: 2.3522 },
  'moscow': { n: 'Moscow, RU', cc: 'RU', lat: 55.7558, lng: 37.6173 }
};

// --- Country, Demonym & State Reference ---
const COUNTRIES_AND_REGIONS = {
  'india': { cc: 'IN', n: 'India', lat: 20.5937, lng: 78.9629 },
  'indian': { cc: 'IN', n: 'India', lat: 20.5937, lng: 78.9629 },
  'united states': { cc: 'US', n: 'United States', lat: 39.8283, lng: -98.5795 },
  'usa': { cc: 'US', n: 'United States', lat: 39.8283, lng: -98.5795 },
  'u.s.': { cc: 'US', n: 'United States', lat: 39.8283, lng: -98.5795 },
  'american': { cc: 'US', n: 'United States', lat: 39.8283, lng: -98.5795 },
  'israel': { cc: 'IL', n: 'Israel', lat: 31.7683, lng: 35.2137 },
  'israeli': { cc: 'IL', n: 'Israel', lat: 31.7683, lng: 35.2137 },
  'iran': { cc: 'IR', n: 'Iran', lat: 35.6892, lng: 51.3890 },
  'iranian': { cc: 'IR', n: 'Iran', lat: 35.6892, lng: 51.3890 },
  'ukraine': { cc: 'UA', n: 'Ukraine', lat: 50.4501, lng: 30.5234 },
  'ukrainian': { cc: 'UA', n: 'Ukraine', lat: 50.4501, lng: 30.5234 },
  'russia': { cc: 'RU', n: 'Russia', lat: 55.7558, lng: 37.6173 },
  'russian': { cc: 'RU', n: 'Russia', lat: 55.7558, lng: 37.6173 },
  'china': { cc: 'CN', n: 'China', lat: 39.9042, lng: 116.4074 },
  'chinese': { cc: 'CN', n: 'China', lat: 39.9042, lng: 116.4074 },
  'pakistan': { cc: 'PK', n: 'Pakistan', lat: 33.6844, lng: 73.0479 },
  'pakistani': { cc: 'PK', n: 'Pakistan', lat: 33.6844, lng: 73.0479 },
  'bangladesh': { cc: 'BD', n: 'Bangladesh', lat: 23.8103, lng: 90.4125 },
  'sri lanka': { cc: 'LK', n: 'Sri Lanka', lat: 6.9271, lng: 79.8612 },
  'nepal': { cc: 'NP', n: 'Nepal', lat: 27.7172, lng: 85.3240 },
  'afghanistan': { cc: 'AF', n: 'Afghanistan', lat: 34.5553, lng: 69.2075 },
  'myanmar': { cc: 'MM', n: 'Myanmar', lat: 19.7633, lng: 96.0785 },
  'gaza': { cc: 'PS', n: 'Gaza Strip', lat: 31.5017, lng: 34.4668 },
  'palestine': { cc: 'PS', n: 'Palestine', lat: 31.9522, lng: 35.2332 },
  'palestinian': { cc: 'PS', n: 'Palestine', lat: 31.9522, lng: 35.2332 },
  'west bank': { cc: 'PS', n: 'West Bank', lat: 31.9466, lng: 35.3027 },
  'lebanon': { cc: 'LB', n: 'Lebanon', lat: 33.8938, lng: 35.5018 },
  'syria': { cc: 'SY', n: 'Syria', lat: 33.5138, lng: 36.2765 },
  'iraq': { cc: 'IQ', n: 'Iraq', lat: 33.3152, lng: 44.3661 },
  'yemen': { cc: 'YE', n: 'Yemen', lat: 15.3694, lng: 44.1910 },
  'saudi arabia': { cc: 'SA', n: 'Saudi Arabia', lat: 24.7136, lng: 46.6753 },
  'uae': { cc: 'AE', n: 'UAE', lat: 24.4539, lng: 54.3773 },
  'qatar': { cc: 'QA', n: 'Qatar', lat: 25.2854, lng: 51.5310 },
  'turkey': { cc: 'TR', n: 'Turkey', lat: 39.9334, lng: 32.8597 },
  'egypt': { cc: 'EG', n: 'Egypt', lat: 30.0444, lng: 31.2357 },
  'sudan': { cc: 'SD', n: 'Sudan', lat: 15.5007, lng: 32.5599 },
  'ethiopia': { cc: 'ET', n: 'Ethiopia', lat: 9.0320, lng: 38.7469 },
  'somalia': { cc: 'SO', n: 'Somalia', lat: 2.0469, lng: 45.3182 },
  'nigeria': { cc: 'NG', n: 'Nigeria', lat: 9.0765, lng: 7.3986 },
  'south africa': { cc: 'ZA', n: 'South Africa', lat: -25.7479, lng: 28.2293 },
  'united kingdom': { cc: 'GB', n: 'United Kingdom', lat: 51.5072, lng: -0.1276 },
  'britain': { cc: 'GB', n: 'United Kingdom', lat: 51.5072, lng: -0.1276 },
  'france': { cc: 'FR', n: 'France', lat: 48.8566, lng: 2.3522 },
  'germany': { cc: 'DE', n: 'Germany', lat: 52.5200, lng: 13.4050 },
  'italy': { cc: 'IT', n: 'Italy', lat: 41.9028, lng: 12.4964 },
  'spain': { cc: 'ES', n: 'Spain', lat: 40.4168, lng: -3.7038 },
  'poland': { cc: 'PL', n: 'Poland', lat: 52.2297, lng: 21.0122 },
  'japan': { cc: 'JP', n: 'Japan', lat: 35.6762, lng: 139.6503 },
  'south korea': { cc: 'KR', n: 'South Korea', lat: 37.5665, lng: 126.9780 },
  'north korea': { cc: 'KP', n: 'North Korea', lat: 39.0392, lng: 125.7625 },
  'taiwan': { cc: 'TW', n: 'Taiwan', lat: 25.0330, lng: 121.5654 },
  'philippines': { cc: 'PH', n: 'Philippines', lat: 14.5995, lng: 120.9842 },
  'indonesia': { cc: 'ID', n: 'Indonesia', lat: -6.2088, lng: 106.8456 },
  'vietnam': { cc: 'VN', n: 'Vietnam', lat: 21.0285, lng: 105.8542 },
  'australia': { cc: 'AU', n: 'Australia', lat: -35.2809, lng: 149.1300 },
  'canada': { cc: 'CA', n: 'Canada', lat: 45.4215, lng: -75.6972 },
  'mexico': { cc: 'MX', n: 'Mexico', lat: 19.4326, lng: -99.1332 },
  'brazil': { cc: 'BR', n: 'Brazil', lat: -15.7975, lng: -47.8919 },
  'venezuela': { cc: 'VE', n: 'Venezuela', lat: 10.4806, lng: -66.9036 },
  'colombia': { cc: 'CO', n: 'Colombia', lat: 4.7110, lng: -74.0721 },
  'argentina': { cc: 'AR', n: 'Argentina', lat: -34.6037, lng: -58.3816 },

  // Indian States & UTs
  'andhra pradesh': { cc: 'IN', n: 'Andhra Pradesh', lat: 15.9129, lng: 79.7400 },
  'arunachal pradesh': { cc: 'IN', n: 'Arunachal Pradesh', lat: 28.2180, lng: 94.7278 },
  'assam': { cc: 'IN', n: 'Assam', lat: 26.2006, lng: 92.9376 },
  'bihar': { cc: 'IN', n: 'Bihar', lat: 25.0961, lng: 85.3131 },
  'chhattisgarh': { cc: 'IN', n: 'Chhattisgarh', lat: 21.2787, lng: 81.8661 },
  'delhi': { cc: 'IN', n: 'Delhi', lat: 28.6139, lng: 77.2090 },
  'new delhi': { cc: 'IN', n: 'New Delhi', lat: 28.6139, lng: 77.2090 },
  'goa': { cc: 'IN', n: 'Goa', lat: 15.2993, lng: 74.1240 },
  'gujarat': { cc: 'IN', n: 'Gujarat', lat: 22.2587, lng: 71.1924 },
  'haryana': { cc: 'IN', n: 'Haryana', lat: 29.0588, lng: 76.0856 },
  'himachal pradesh': { cc: 'IN', n: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734 },
  'jharkhand': { cc: 'IN', n: 'Jharkhand', lat: 23.6102, lng: 85.2799 },
  'jammu and kashmir': { cc: 'IN', n: 'Jammu & Kashmir', lat: 33.7782, lng: 76.5762 },
  'kashmir': { cc: 'IN', n: 'Kashmir', lat: 34.0837, lng: 74.7973 },
  'ladakh': { cc: 'IN', n: 'Ladakh', lat: 34.1526, lng: 77.5771 },
  'karnataka': { cc: 'IN', n: 'Karnataka', lat: 15.3173, lng: 75.7139 },
  'kerala': { cc: 'IN', n: 'Kerala', lat: 10.8505, lng: 76.2711 },
  'madhya pradesh': { cc: 'IN', n: 'Madhya Pradesh', lat: 22.9734, lng: 78.6569 },
  'maharashtra': { cc: 'IN', n: 'Maharashtra', lat: 19.7515, lng: 75.7139 },
  'manipur': { cc: 'IN', n: 'Manipur', lat: 24.6637, lng: 93.9063 },
  'meghalaya': { cc: 'IN', n: 'Meghalaya', lat: 25.4670, lng: 91.3662 },
  'mizoram': { cc: 'IN', n: 'Mizoram', lat: 23.1645, lng: 92.9376 },
  'nagaland': { cc: 'IN', n: 'Nagaland', lat: 26.1584, lng: 94.5624 },
  'odisha': { cc: 'IN', n: 'Odisha', lat: 20.9517, lng: 85.0985 },
  'punjab': { cc: 'IN', n: 'Punjab', lat: 31.1471, lng: 75.3412 },
  'rajasthan': { cc: 'IN', n: 'Rajasthan', lat: 27.0238, lng: 74.2179 },
  'sikkim': { cc: 'IN', n: 'Sikkim', lat: 27.5330, lng: 88.5122 },
  'tamil nadu': { cc: 'IN', n: 'Tamil Nadu', lat: 11.1271, lng: 78.6569 },
  'telangana': { cc: 'IN', n: 'Telangana', lat: 18.1124, lng: 79.0193 },
  'tripura': { cc: 'IN', n: 'Tripura', lat: 23.9408, lng: 91.9882 },
  'uttar pradesh': { cc: 'IN', n: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  'uttarakhand': { cc: 'IN', n: 'Uttarakhand', lat: 30.0668, lng: 79.0193 },
  'west bengal': { cc: 'IN', n: 'West Bengal', lat: 22.9868, lng: 87.8550 },

  'red sea': { cc: 'YE', n: 'Red Sea', lat: 20.0, lng: 38.5 },
  'black sea': { cc: 'UA', n: 'Black Sea', lat: 43.4, lng: 34.2 },
  'south china sea': { cc: 'CN', n: 'South China Sea', lat: 12.5, lng: 114.0 },
  'strait of hormuz': { cc: 'IR', n: 'Strait of Hormuz', lat: 26.5667, lng: 56.25 },
  'crimea': { cc: 'UA', n: 'Crimea', lat: 45.3453, lng: 34.4997 },
  'donbas': { cc: 'UA', n: 'Donbas', lat: 48.0159, lng: 37.8028 },
  'california': { cc: 'US', n: 'California', lat: 36.7783, lng: -119.4179 },
  'texas': { cc: 'US', n: 'Texas', lat: 31.9686, lng: -99.9018 },
  'florida': { cc: 'US', n: 'Florida', lat: 27.6648, lng: -81.5158 }
};

const PLACE_BLOCKLIST = new Set([
  'netanyahu', 'benjamin netanyahu', 'trump', 'donald trump', 'biden', 'joe biden', 'putin', 'vladimir putin',
  'zelensky', 'zelenskyy', 'modi', 'narendra modi', 'musk', 'elon musk', 'starlink', 'eisenkot', 'gadi eisenkot',
  'khamenei', 'xi jinping', 'macron', 'starmer', 'scholz', 'erdogan', 'hamas', 'hezbollah', 'houthi', 'houthis',
  'nato', 'un', 'eu', 'who', 'imf', 'cia', 'fbi', 'idf', 'irgc', 'isi', 'raw', 'bjp', 'congress', 'pentagon',
  'kremlin', 'white house', 'parliament', 'police', 'army', 'navy', 'forces', 'military', 'government', 'minister',
  'president', 'prime minister', 'court', 'supreme court', 'report', 'reports', 'breaking', 'update', 'live',
  'news', 'watch', 'video', 'today', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'north', 'south', 'east', 'west', 'central', 'upper', 'lower', 'new', 'old', 'first', 'second', 'third', 'four', 'five',
  'dead', 'killed', 'injured', 'fire', 'attack', 'attacks', 'strike', 'strikes', 'war', 'peace', 'deal', 'talks',
  'national', 'highway', 'road', 'house', 'city', 'town', 'village', 'district', 'state', 'country', 'world', 'global',
  'man', 'woman', 'child', 'children', 'people', 'family', 'oil', 'gas', 'gold', 'bank', 'market', 'tech', 'ai',
  'spring', 'summer', 'winter', 'fall', 'unity', 'delta', 'alpha', 'beta', 'prime', 'union', 'metro', 'orange', 'green',
  'reading', 'mobile', 'normal', 'nice', 'bath', 'york', 'page', 'post', 'times', 'star', 'sun', 'mirror', 'express'
]);

export async function ensureGazetteerLoaded() {
  if (!cacheLoaded) {
    geoCache = await getAllGeoCache();
    cacheLoaded = true;
  }
  if (cityIndex) return cityIndex;
  if (gazetteerLoadPromise) return gazetteerLoadPromise;

  gazetteerLoadPromise = (async () => {
    const idx = new Map();
    try {
      const res = await fetch('./data/cities.json');
      if (!res.ok) throw new Error('cities.json not found locally');
      const arr = await res.json();
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i];
        if (!c?.name) continue;
        const key = c.name.toLowerCase().trim();
        if (key.length < 3 || PLACE_BLOCKLIST.has(key)) continue;
        const lat = parseFloat(c.lat);
        const lng = parseFloat(c.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        let bucket = idx.get(key);
        if (!bucket) {
          bucket = [];
          idx.set(key, bucket);
        }
        bucket.push({ name: c.name, cc: c.country || '', lat, lng });
      }
      cityIndex = idx;
      console.info(`[Yuddhniti Geocoder] Indexed ${arr.length.toLocaleString()} global cities locally.`);
    } catch (err) {
      console.warn('[Yuddhniti Geocoder] data/cities.json unavailable — falling back to aliases, regions & live APIs.', err);
      cityIndex = idx;
    }
    return cityIndex;
  })();

  return gazetteerLoadPromise;
}

export function getGeocoderStats() {
  return {
    gazetteerKeys: cityIndex ? cityIndex.size : 0,
    cachedPlaces: geoCache.size
  };
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function detectRegionalContext(textLower, sourceDomain = '') {
  const hints = [];
  for (const [key, info] of Object.entries(COUNTRIES_AND_REGIONS)) {
    const rx = new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (rx.test(textLower)) hints.push({ key, ...info });
  }
  const dom = sourceDomain.toLowerCase();
  const softCC = (dom.endsWith('.in') || /indiatv|ndtv|hindustantimes|indianexpress|timesofindia|thehindu|livemint|ani/.test(dom))
    ? 'IN' : null;
  return { hints, softCC };
}

function extractLocationCandidates(title, plainDesc, nlpPeopleSet, nlpPlaces) {
  const candidates = [];
  const seen = new Set();

  const add = (phrase, qualifier = '', priority = 50) => {
    const clean = phrase.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '').trim();
    const low = clean.toLowerCase();
    if (!clean || clean.length < 3 || PLACE_BLOCKLIST.has(low) || nlpPeopleSet.has(low)) return;
    const key = `${low}|${qualifier.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ phrase: clean, qualifier: qualifier.trim(), priority });
  };

  const possRx = /\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)[’']s\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b/g;
  let m;
  while ((m = possRx.exec(title)) !== null) {
    add(m[2], m[1], 100);
    add(m[1], '', 40);
  }

  const prepRx = /\b(?:in|at|near|across|outside|off|around|from|into)\s+(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/g;
  while ((m = prepRx.exec(title)) !== null) add(m[1], '', 88);

  const routeRx = /\b([A-Z][a-z]{3,})-([A-Z][a-z]{3,})\b/g;
  while ((m = routeRx.exec(title)) !== null) {
    add(m[1], '', 72);
    add(m[2], '', 70);
  }

  nlpPlaces.forEach((p, idx) => add(p, '', idx < 3 ? 82 : 60));

  const capRx = /\b([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)\b/g;
  while ((m = capRx.exec(title)) !== null) add(m[1], '', 55);

  const shortDesc = plainDesc.slice(0, 220);
  while ((m = possRx.exec(shortDesc)) !== null) add(m[2], m[1], 75);
  while ((m = prepRx.exec(shortDesc)) !== null) add(m[1], '', 50);

  return candidates.sort((a, b) => b.priority - a.priority);
}

function pickBestCityMatch(matches, context, qualifier = '') {
  if (!matches || !matches.length) return null;
  if (matches.length === 1) return matches[0];

  const qRegion = COUNTRIES_AND_REGIONS[qualifier.toLowerCase()];
  let best = matches[0];
  let bestScore = -Infinity;

  for (const c of matches) {
    let score = 0;
    if (qRegion) {
      if (c.cc === qRegion.cc) score += 80;
      const dist = haversineKm(c.lat, c.lng, qRegion.lat, qRegion.lng);
      score += Math.max(0, 120 - dist / 8);
    }
    for (const h of context.hints) {
      if (c.cc === h.cc) score += 45;
      const dist = haversineKm(c.lat, c.lng, h.lat, h.lng);
      if (dist < 400) score += 60 - dist / 10;
    }
    if (context.softCC && c.cc === context.softCC) score += 12;

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

export function resolvePrecisionLocation(item, { nlpPeopleSet, nlpPlaces, plainDesc }) {
  const title = item.title || '';
  const combinedLower = `${title} ${plainDesc.slice(0, 320)}`.toLowerCase();
  const context = detectRegionalContext(combinedLower, item.source || '');
  const candidates = extractLocationCandidates(title, plainDesc, nlpPeopleSet, nlpPlaces);

  const rawLocName = (item.loc?.n || '').trim();
  const rawLocLow = rawLocName.toLowerCase();
  const rawLocIsBad = !rawLocName || PLACE_BLOCKLIST.has(rawLocLow) || nlpPeopleSet.has(rawLocLow) ||
    !Number.isFinite(item.loc?.lat) || (item.loc.lat === 0 && item.loc.lng === 0);

  // 0. Check high-confidence major city aliases & alternate spellings first
  for (const cand of candidates) {
    const alias = CITY_ALIASES[cand.phrase.toLowerCase()];
    if (alias) {
      return {
        loc: { n: alias.n, lat: alias.lat, lng: alias.lng, cc: alias.cc },
        precision: 'CITY_EXACT',
        needsLiveLookup: null
      };
    }
  }

  // 1. Check IndexedDB Geocode Cache
  for (const cand of candidates) {
    const cacheKey = (cand.qualifier ? `${cand.phrase}, ${cand.qualifier}` : cand.phrase).toLowerCase();
    const cached = geoCache.get(cacheKey);
    if (cached && Number.isFinite(cached.lat)) {
      return {
        loc: { n: cached.n, lat: cached.lat, lng: cached.lng, cc: cached.cc || '' },
        precision: cached.precision || 'API_VERIFIED',
        needsLiveLookup: null
      };
    }
  }

  // 2. Local 150,000-City Gazetteer
  if (cityIndex && cityIndex.size > 0) {
    for (const cand of candidates) {
      const low = cand.phrase.toLowerCase();
      if (COUNTRIES_AND_REGIONS[low] && cand.priority < 95) continue;

      const matches = cityIndex.get(low);
      if (matches && matches.length) {
        const chosen = pickBestCityMatch(matches, context, cand.qualifier);
        if (chosen) {
          const label = cand.qualifier && cand.qualifier.toLowerCase() !== chosen.name.toLowerCase()
            ? `${chosen.name}, ${cand.qualifier}`
            : (chosen.cc ? `${chosen.name}, ${chosen.cc}` : chosen.name);
          return {
            loc: { n: label, lat: chosen.lat, lng: chosen.lng, cc: chosen.cc },
            precision: 'CITY_EXACT',
            needsLiveLookup: null
          };
        }
      }
    }
  }

  // 3. Queue unresolved small towns / neighborhoods for Tier 3 live resolution
  const bestUnresolved = candidates.find((c) => c.priority >= 80 && !COUNTRIES_AND_REGIONS[c.phrase.toLowerCase()]);
  const liveQuery = bestUnresolved
    ? (bestUnresolved.qualifier ? `${bestUnresolved.phrase}, ${bestUnresolved.qualifier}` : bestUnresolved.phrase)
    : null;

  // 4. Country / State Context Match
  if (context.hints.length > 0) {
    const specificHint = context.hints.find((h) => h.key !== 'india' && h.key !== 'united states' && h.key !== 'usa') || context.hints[0];
    return {
      loc: { n: specificHint.n, lat: specificHint.lat, lng: specificHint.lng, cc: specificHint.cc },
      precision: 'REGION',
      needsLiveLookup: liveQuery
    };
  }

  // 5. Fallback to Cloudflare location only if valid
  if (!rawLocIsBad) {
    return {
      loc: { n: rawLocName, lat: Number(item.loc.lat), lng: Number(item.loc.lng), cc: '' },
      precision: 'FEED_DEFAULT',
      needsLiveLookup: liveQuery
    };
  }

  return {
    loc: { n: 'Global', lat: 20, lng: 20, cc: '' },
    precision: 'UNRESOLVED',
    needsLiveLookup: liveQuery
  };
}

export async function queryLiveGeocoder(queryText) {
  const clean = queryText.trim();
  if (!clean || clean.length < 3) return null;

  const cacheKey = clean.toLowerCase();
  if (geoCache.has(cacheKey)) return geoCache.get(cacheKey);

  try {
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=3&language=en&format=json`);
    if (res.ok) {
      const data = await res.json();
      const top = data?.results?.[0];
      if (top && Number.isFinite(top.latitude) && Number.isFinite(top.longitude)) {
        const label = top.admin1 && top.admin1 !== top.name
          ? `${top.name}, ${top.admin1}`
          : (top.country_code ? `${top.name}, ${top.country_code}` : top.name);
        const result = { n: label, lat: top.latitude, lng: top.longitude, cc: top.country_code || '', precision: 'API_OPENMETEO' };
        geoCache.set(cacheKey, result);
        await putGeoCache(cacheKey, result);
        return result;
      }
    }
  } catch {}

  try {
    const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=1&lang=en`);
    if (res.ok) {
      const data = await res.json();
      const feat = data?.features?.[0];
      const coords = feat?.geometry?.coordinates;
      const p = feat?.properties;
      if (Array.isArray(coords) && coords.length === 2) {
        const uniqueParts = Array.from(new Set([p?.name, p?.city || p?.state, p?.countrycode].filter(Boolean))).slice(0, 2);
        const result = { n: uniqueParts.join(', ') || clean, lat: coords[1], lng: coords[0], cc: p?.countrycode || '', precision: 'API_PHOTON' };
        geoCache.set(cacheKey, result);
        await putGeoCache(cacheKey, result);
        return result;
      }
    }
  } catch {}

  return null;
}