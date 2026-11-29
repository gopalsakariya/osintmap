import { getCases, saveCases } from '../core/db.js';
import { bootEnterprisePage, store, escapeHTML, toast } from '../core/engine.js';
import {
  loadCisaKev,
  fetchIodaCountryOutages,
  queryGdeltDoc,
  queryCloudflareDoH,
  queryRDAP,
  queryReliefWeb,
  queryAbuseChIOC
} from '../core/feeds.js';
import {
  isWebGPUSupported,
  runNeuralNER,
  runSemanticDeduplication,
  generateNeuralSummary
} from '../core/neuralAI.js';

let lastExtractedIOCs = [];
let kevVulns = [];

// --- Tab Switcher ---
function bindTabs() {
  document.querySelectorAll('#tool-tabs .tool-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('#tool-tabs .tool-tab').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tool-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`panel-${target}`)?.classList.add('active');
      if (target === 'signals' && !kevVulns.length) loadKevUI(false);
    });
  });
}

// --- 1. EXIF Forensics ---
async function runExif(source) {
  const out = document.getElementById('exif-output');
  const sum = document.getElementById('exif-summary');
  sum.innerHTML = '';
  out.textContent = 'Parsing binary EXIF/IPTC/GPS headers...';

  try {
    const data = window.exifr ? await exifr.parse(source, true) : null;
    if (!data || !Object.keys(data).length) {
      out.textContent = 'No EXIF metadata present in this image (stripped or unsupported format).';
      return;
    }
    const tags = [];
    if (data.Make || data.Model) tags.push(`<span class="tag tag-brand">DEVICE: ${escapeHTML(`${data.Make || ''} ${data.Model || ''}`.trim())}</span>`);
    if (data.DateTimeOriginal) tags.push(`<span class="tag tag-cyan">CAPTURED: ${escapeHTML(String(data.DateTimeOriginal))}</span>`);
    if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
      tags.push(`<a class="tag tag-critical" style="text-decoration:none;" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=${data.latitude}&mlon=${data.longitude}#map=14/${data.latitude}/${data.longitude}">GPS: ${data.latitude.toFixed(5)}, ${data.longitude.toFixed(5)} &nearr;</a>`);
    }
    sum.innerHTML = tags.join('');
    out.textContent = JSON.stringify(data, null, 2);
    toast('EXIF metadata extracted', 'ok');
  } catch (err) {
    out.textContent = `Could not inspect image: ${err?.message || 'CORS blocked or invalid image file.'}`;
  }
}

// --- 2. IOC Extractor & Defanger ---
function extractIOCs(text) {
  const refanged = text.replace(/hxxps?/gi, (m) => m.toLowerCase().replace('xx', 'tt')).replace(/\[\.\]/g, '.');
  const uniq = (arr) => Array.from(new Set(arr || []));

  const ipv4 = uniq(refanged.match(/\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g));
  const urls = uniq(refanged.match(/https?:\/\/[^\s"'<>]+/gi));
  const emails = uniq(refanged.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g));
  const domains = uniq(refanged.match(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|gov|mil|edu|io|co|in|ru|cn|ir|il|uk|de|fr|ua|xyz|info|biz|top)\b/gi));
  const sha256 = uniq(refanged.match(/\b[a-fA-F0-9]{64}\b/g));
  const sha1 = uniq(refanged.match(/\b[a-fA-F0-9]{40}\b/g));
  const md5 = uniq(refanged.match(/\b[a-fA-F0-9]{32}\b/g));
  const cves = uniq(refanged.match(/\bCVE-\d{4}-\d{4,7}\b/gi));

  lastExtractedIOCs = [
    ...ipv4.map((v) => ({ type: 'IP', value: v })),
    ...domains.map((v) => ({ type: 'DOMAIN', value: v })),
    ...sha256.map((v) => ({ type: 'HASH', value: v })),
    ...sha1.map((v) => ({ type: 'HASH', value: v })),
    ...md5.map((v) => ({ type: 'HASH', value: v }))
  ];

  const sections = [
    ['IPv4 Addresses', ipv4], ['Domains', domains], ['URLs', urls], ['Emails', emails],
    ['CVEs', cves], ['SHA-256 Hashes', sha256], ['SHA-1 Hashes', sha1], ['MD5 Hashes', md5]
  ];
  const lines = [];
  sections.forEach(([label, arr]) => {
    if (arr.length) {
      lines.push(`=== ${label} (${arr.length}) ===`);
      arr.forEach((v) => lines.push(`  ${v}`));
      lines.push('');
    }
  });
  document.getElementById('ioc-results').textContent = lines.length ? lines.join('\n') : 'No standard IOCs detected in input text.';
}

// --- 3. Live Technical Recon (Cloudflare DoH + RDAP + abuse.ch ThreatFox) ---
function bindReconTools() {
  const targetEl = document.getElementById('recon-target');
  const dnsOut = document.getElementById('recon-dns-out');
  const rdapOut = document.getElementById('recon-rdap-out');

  document.getElementById('btn-recon-dns').addEventListener('click', async () => {
    const t = targetEl.value.trim();
    if (!t) return toast('Enter a domain to resolve', 'err');
    dnsOut.textContent = `Resolving DNS via Cloudflare 1.1.1.1 DoH for ${t}...`;
    try {
      const res = await queryCloudflareDoH(t);
      const lines = [`DOMAIN: ${res.domain}`, ''];
      Object.entries(res.records).forEach(([type, list]) => {
        lines.push(`[${type}] (${list.length})`);
        if (!list.length) lines.push('  (none)');
        else list.forEach((r) => lines.push(`  ${r.data}  (TTL ${r.ttl}s)`));
        lines.push('');
      });
      dnsOut.textContent = lines.join('\n');
    } catch (err) {
      dnsOut.textContent = `DNS query failed: ${err.message}`;
    }
  });

  document.getElementById('btn-recon-rdap').addEventListener('click', async () => {
    const t = targetEl.value.trim();
    if (!t) return toast('Enter a domain or IP address', 'err');
    rdapOut.textContent = `Querying RDAP.org registration record for ${t}...`;
    try {
      const data = await queryRDAP(t);
      const summary = {
        handle: data.handle || data.ldhName || t,
        name: data.name || data.ldhName,
        country: data.country || null,
        status: data.status || [],
        events: (data.events || []).map((e) => `${e.eventAction}: ${e.eventDate}`),
        nameservers: (data.nameservers || []).map((n) => n.ldhName)
      };
      rdapOut.textContent = JSON.stringify(summary, null, 2);
    } catch (err) {
      rdapOut.textContent = `RDAP lookup failed: ${err.message}`;
    }
  });

  document.getElementById('btn-recon-tf').addEventListener('click', async () => {
    const t = targetEl.value.trim();
    if (!t) return toast('Enter an IP, domain, URL, or hash', 'err');
    rdapOut.textContent = `Querying abuse.ch ThreatFox for "${t}"...`;
    try {
      const res = await queryAbuseChIOC(t);
      rdapOut.textContent = JSON.stringify(res, null, 2);
    } catch (err) {
      rdapOut.textContent = `ThreatFox error: ${err.message}`;
    }
  });
}

// --- 4. SunCalc Shadow Chronolocation ---
function runChronolocation() {
  if (!window.SunCalc) return toast('SunCalc library not loaded', 'err');
  const lat = Number(document.getElementById('ch-lat').value);
  const lng = Number(document.getElementById('ch-lng').value);
  const dateStr = document.getElementById('ch-date').value;
  const targetAz = document.getElementById('ch-az').value !== '' ? Number(document.getElementById('ch-az').value) : null;
  const targetRatio = document.getElementById('ch-ratio').value !== '' ? Number(document.getElementById('ch-ratio').value) : null;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !dateStr) return toast('Enter valid coordinates and date', 'err');

  const baseDate = new Date(`${dateStr}T12:00:00Z`);
  const times = SunCalc.getTimes(baseDate, lat, lng);
  const fmt = (d) => d && !isNaN(d)
    ? `${d.toISOString().slice(11, 16)} UTC (${d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST)`
    : '--';

  const lines = [
    `LOCATION: ${lat.toFixed(4)}, ${lng.toFixed(4)} | DATE: ${dateStr}`,
    `Sunrise:    ${fmt(times.sunrise)}`,
    `Solar Noon: ${fmt(times.solarNoon)}`,
    `Sunset:     ${fmt(times.sunset)}`,
    ''
  ];

  // Scan every 10 minutes across the UTC day to find best chronolocation match
  let bestMatch = null;
  let bestErr = Infinity;
  const hourly = [];

  for (let mins = 0; mins < 1440; mins += 10) {
    const dt = new Date(Date.parse(`${dateStr}T00:00:00Z`) + mins * 60000);
    const pos = SunCalc.getPosition(dt, lat, lng);
    const elevDeg = pos.altitude * (180 / Math.PI);
    if (elevDeg <= 1) continue;

    // SunCalc azimuth is measured from South (+West). Convert to Compass True North (0=N, 90=E, 180=S, 270=W)
    const sunAz = ((pos.azimuth * 180 / Math.PI) + 180 + 360) % 360;
    const shadowAz = (sunAz + 180) % 360;
    const shadowRatio = 1 / Math.tan(pos.altitude);

    if (mins % 60 === 0) {
      hourly.push(`  ${dt.toISOString().slice(11, 16)} UTC  |  Sun Elev ${elevDeg.toFixed(1).padStart(4)}°  |  Shadow Dir ${shadowAz.toFixed(0).padStart(3)}°  |  Ratio ${shadowRatio.toFixed(2)}x`);
    }

    if (targetAz !== null || targetRatio !== null) {
      let err = 0;
      if (targetAz !== null) {
        const diff = Math.abs(shadowAz - targetAz);
        err += Math.min(diff, 360 - diff);
      }
      if (targetRatio !== null) {
        err += Math.abs(shadowRatio - targetRatio) * 35;
      }
      if (err < bestErr) {
        bestErr = err;
        bestMatch = { dt, elevDeg, shadowAz, shadowRatio };
      }
    }
  }

  if (bestMatch) {
    lines.push('=== ESTIMATED CAPTURE WINDOW ===');
    lines.push(`Best Match: ${fmt(bestMatch.dt)}`);
    lines.push(`Predicted Shadow Azimuth: ${bestMatch.shadowAz.toFixed(1)}° True | Ratio: ${bestMatch.shadowRatio.toFixed(2)}x | Sun Elev: ${bestMatch.elevDeg.toFixed(1)}°`);
    lines.push('');
  }

  lines.push('=== HOURLY DAYLIGHT SHADOW TABLE ===');
  lines.push(...(hourly.length ? hourly : ['  (Polar night — sun remains below horizon)']));

  document.getElementById('ch-output').textContent = lines.join('\n');
}

// --- 5. GEOINT Math ---
function toDMS(val, pos, neg) {
  const dir = val >= 0 ? pos : neg;
  const abs = Math.abs(val);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  return `${d}° ${m}' ${((mFloat - m) * 60).toFixed(2)}" ${dir}`;
}

function parseLatLng(str) {
  const parts = str.split(',').map((s) => Number(s.trim()));
  return (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) ? parts : null;
}

// --- 6. Global Signals (CISA KEV, IODA v2, GDELT 2.0, ReliefWeb v2) ---
async function loadKevUI(preferLive = false) {
  const meta = document.getElementById('kev-meta');
  meta.textContent = preferLive ? 'Downloading latest CISA KEV catalog from GitHub...' : 'Loading local CISA KEV catalog...';
  const data = await loadCisaKev({ preferLive });
  kevVulns = data.vulnerabilities || [];
  meta.textContent = `Catalog ${data.catalogVersion || '--'} · ${kevVulns.length.toLocaleString()} Actively Exploited CVEs`;
  renderKevList();
}

function renderKevList() {
  const q = (document.getElementById('kev-search')?.value || '').trim().toLowerCase();
  const host = document.getElementById('kev-list');
  const shown = kevVulns.filter((v) => !q || `${v.cveID} ${v.vendorProject} ${v.product} ${v.vulnerabilityName} ${v.knownRansomwareCampaignUse}`.toLowerCase().includes(q)).slice(0, 40);
  if (!shown.length) {
    host.innerHTML = '<div class="empty-box">No matching CISA KEV entries.</div>';
    return;
  }
  host.innerHTML = shown.map((v) => `
    <div class="signal-row">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <strong class="mono" style="color:var(--sev-critical);font-size:12px;">${escapeHTML(v.cveID)}</strong>
        <span class="tag ${v.knownRansomwareCampaignUse === 'Known' ? 'tag-critical' : 'tag-neutral'}">${v.knownRansomwareCampaignUse === 'Known' ? 'RANSOMWARE' : escapeHTML(v.dateAdded || '')}</span>
      </div>
      <div style="font-size:12.5px;font-weight:700;">${escapeHTML(v.vendorProject)} — ${escapeHTML(v.product)}</div>
      <div class="muted" style="font-size:11.5px;">${escapeHTML(v.vulnerabilityName)}</div>
    </div>
  `).join('');
}

function bindGlobalSignals() {
  document.getElementById('kev-search').addEventListener('input', renderKevList);
  document.getElementById('btn-kev-live').addEventListener('click', () => loadKevUI(true));

  document.getElementById('btn-ioda-check').addEventListener('click', async () => {
    const cc = document.getElementById('ioda-cc').value.trim().toUpperCase();
    const hrs = Number(document.getElementById('ioda-hrs').value) || 24;
    const host = document.getElementById('ioda-list');
    host.innerHTML = `<div class="empty-box">Querying Georgia Tech IODA v2 for ${escapeHTML(cc)}...</div>`;
    const alerts = await fetchIodaCountryOutages(cc, hrs);
    if (!alerts.length) {
      host.innerHTML = `<div class="signal-row"><span class="tag tag-low">NOMINAL</span><div>No BGP or active-probing internet outage alerts detected for <strong>${escapeHTML(cc)}</strong> in the past ${hrs}h.</div></div>`;
      return;
    }
    host.innerHTML = alerts.slice(0, 25).map((a) => `
      <div class="signal-row" style="border-left:3px solid ${a.level === 'critical' ? 'var(--sev-critical)' : 'var(--sev-medium)'};">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="tag ${a.level === 'critical' ? 'tag-critical' : 'tag-medium'}">${escapeHTML(String(a.level || 'ALERT').toUpperCase())}</span>
          <span class="mono muted" style="font-size:10.5px;">${a.time ? new Date(a.time * 1000).toLocaleString() : ''}</span>
        </div>
        <div style="font-size:12.5px;font-weight:600;">Datasource: ${escapeHTML(a.datasource || 'BGP/Ping')} · ${escapeHTML(a.condition || '')}</div>
        <div class="mono muted" style="font-size:11px;">Value: ${escapeHTML(String(a.value ?? '--'))} (History: ${escapeHTML(String(a.historyValue ?? '--'))})</div>
      </div>
    `).join('');
  });

  document.getElementById('btn-gdelt-run').addEventListener('click', async () => {
    const q = document.getElementById('gdelt-q').value.trim();
    if (!q) return toast('Enter a GDELT search query', 'err');
    const host = document.getElementById('gdelt-list');
    host.innerHTML = '<div class="empty-box">Querying GDELT 2.0 global press (5s throttle guard)...</div>';
    try {
      const arts = await queryGdeltDoc(q, 18);
      host.innerHTML = arts.length
        ? arts.map((a) => `
            <div class="signal-row">
              <a href="${escapeHTML(a.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-primary);font-weight:700;font-size:12.5px;text-decoration:none;">${escapeHTML(a.title)} &nearr;</a>
              <div class="mono muted" style="font-size:10.5px;">${escapeHTML(a.domain)} · ${escapeHTML(a.sourcecountry || '')} · ${escapeHTML(a.language || '')}</div>
            </div>
          `).join('')
        : '<div class="empty-box">No GDELT matches found.</div>';
    } catch (err) {
      host.innerHTML = `<div class="empty-box">GDELT query failed: ${escapeHTML(err.message)}</div>`;
    }
  });

  document.getElementById('btn-rw-run').addEventListener('click', async () => {
    const q = document.getElementById('rw-q').value.trim();
    if (!q) return toast('Enter a ReliefWeb crisis query', 'err');
    const host = document.getElementById('rw-list');
    host.innerHTML = '<div class="empty-box">Querying UN OCHA ReliefWeb v2...</div>';
    try {
      const rows = await queryReliefWeb(q, 15);
      host.innerHTML = rows.length
        ? rows.map((r) => `
            <div class="signal-row">
              <a href="${escapeHTML(r.fields?.url || '#')}" target="_blank" rel="noopener noreferrer" style="color:var(--text-primary);font-weight:700;font-size:12.5px;text-decoration:none;">${escapeHTML(r.fields?.title || 'ReliefWeb Report')} &nearr;</a>
              <div class="mono muted" style="font-size:10.5px;">ID: ${escapeHTML(String(r.id))} · Score: ${Number(r.score || 0).toFixed(1)}</div>
            </div>
          `).join('')
        : '<div class="empty-box">No ReliefWeb reports matched.</div>';
    } catch (err) {
      host.innerHTML = `<div class="empty-box">${escapeHTML(err.message)}</div>`;
    }
  });
}

// --- 7. Neural AI Lab (Transformers.js WebGPU / WASM) ---
function bindNeuralAI() {
  const hw = document.getElementById('ai-hw-status');
  const pill = document.getElementById('ai-progress-pill');
  hw.textContent = isWebGPUSupported()
    ? 'Hardware Acceleration: WebGPU Available (Fast GPU Neural Inference)'
    : 'Hardware Acceleration: WebAssembly CPU Mode (WebGPU not detected)';

  const setStatus = (msg) => { pill.textContent = msg; };

  document.getElementById('btn-ai-ner').addEventListener('click', async (e) => {
    const text = document.getElementById('ai-text-in').value.trim();
    if (!text) return toast('Paste text to analyze first', 'err');
    const btn = e.currentTarget;
    const out = document.getElementById('ai-text-out');
    btn.disabled = true;
    try {
      const ents = await runNeuralNER(text, setStatus);
      const grouped = { PER: [], ORG: [], LOC: [], MISC: [] };
      ents.forEach((x) => {
        const g = x.entity_group || 'MISC';
        if (!grouped[g]) grouped[g] = [];
        grouped[g].push(`${x.word} (${Math.round(x.score * 100)}%)`);
      });
      out.textContent = JSON.stringify(grouped, null, 2);
      setStatus('READY');
      toast(`Extracted ${ents.length} neural entities`, 'ok');
    } catch (err) {
      out.textContent = `Neural NER error: ${err.message}`;
      setStatus('ERROR');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('btn-ai-sum').addEventListener('click', async (e) => {
    const text = document.getElementById('ai-text-in').value.trim();
    if (text.length < 80) return toast('Paste at least 2 sentences to summarize', 'err');
    const btn = e.currentTarget;
    const out = document.getElementById('ai-text-out');
    btn.disabled = true;
    try {
      const summary = await generateNeuralSummary(text, setStatus);
      out.textContent = `=== NEURAL EXECUTIVE SUMMARY ===\n\n${summary}`;
      setStatus('READY');
      toast('Neural summary generated', 'ok');
    } catch (err) {
      out.textContent = `Neural summarizer error: ${err.message}`;
      setStatus('ERROR');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('btn-ai-dedup').addEventListener('click', async (e) => {
    if (!store.intel.length) return toast('Wait for Cloudflare local snapshot to load first', 'err');
    const btn = e.currentTarget;
    const host = document.getElementById('ai-dedup-out');
    const thresh = Number(document.getElementById('ai-sim-thresh').value) || 0.76;
    btn.disabled = true;
    try {
      const clusters = await runSemanticDeduplication(store.intel, thresh, setStatus);
      const multi = clusters.filter((g) => g.length > 1);
      setStatus(`${clusters.length} THREADS (${multi.length} MERGED)`);
      host.innerHTML = clusters.slice(0, 30).map((grp) => `
        <div class="ai-cluster">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
            <span class="tag ${grp.length > 1 ? 'tag-low' : 'tag-neutral'}">${grp.length} SOURCE${grp.length > 1 ? 'S' : ''}</span>
            <span class="tag tag-brand">${escapeHTML(grp[0].loc.n)}</span>
          </div>
          <div style="font-weight:700;font-size:12.5px;margin-bottom:4px;">${escapeHTML(grp[0].title)}</div>
          ${grp.length > 1 ? `<div class="mono muted" style="font-size:10.5px;">Corroborated across: ${grp.map((x) => escapeHTML(x.source)).join(', ')}</div>` : ''}
        </div>
      `).join('');
      toast(`Deduplicated 60 headlines into ${clusters.length} unique incident threads`, 'ok');
    } catch (err) {
      host.innerHTML = `<div class="empty-box">Semantic clustering error: ${escapeHTML(err.message)}</div>`;
      setStatus('ERROR');
    } finally {
      btn.disabled = false;
    }
  });
}

// --- 8. OSINT Pivots & Google Dorks ---
function buildPivots(raw) {
  const target = raw.trim();
  if (!target) return toast('Enter a domain, IP, handle, or org', 'err');
  const enc = encodeURIComponent(target);

  const links = [
    { name: 'Google: Indexed PDFs & Reports', sub: `site:${target} filetype:pdf`, url: `https://www.google.com/search?q=${encodeURIComponent(`site:${target} (filetype:pdf OR filetype:docx OR filetype:xlsx)`)}` },
    { name: 'Google: Subdomains & Exposed Portals', sub: `site:*.${target}`, url: `https://www.google.com/search?q=${encodeURIComponent(`site:*.${target} -www`)}` },
    { name: 'Google: Paste / Leak Mentions', sub: `pastebin / github / telegram`, url: `https://www.google.com/search?q=${encodeURIComponent(`"${target}" (site:pastebin.com OR site:github.com OR site:t.me)`)}` },
    { name: 'crt.sh Certificate Transparency', sub: 'SSL/TLS subdomain history', url: `https://crt.sh/?q=${enc}` },
    { name: 'Wayback Machine Archive', sub: 'Historical web snapshots', url: `https://web.archive.org/web/*/${target}` },
    { name: 'VirusTotal Intelligence', sub: 'Reputation & passive DNS', url: `https://www.virustotal.com/gui/search/${enc}` },
    { name: 'Shodan Infrastructure Search', sub: 'Exposed ports & banners', url: `https://www.shodan.io/search?query=${enc}` },
    { name: 'WHOIS / RDAP Lookup', sub: 'Domain registration', url: `https://who.is/whois/${enc}` },
    { name: 'OpenStreetMap Nominatim', sub: 'Geolocation lookup', url: `https://www.openstreetmap.org/search?query=${enc}` }
  ];

  document.getElementById('pivot-output').innerHTML = links.map((l) => `
    <a class="pivot-link" href="${l.url}" target="_blank" rel="noopener noreferrer">
      <strong style="font-size:12.5px;">${escapeHTML(l.name)} &nearr;</strong>
      <span class="mono muted" style="font-size:10.5px;">${escapeHTML(l.sub)}</span>
    </a>
  `).join('');
}

async function init() {
  await bootEnterprisePage({ pageId: 'tools', title: 'OSINT Forensics & Neural AI Lab' });
  bindTabs();
  bindReconTools();
  bindGlobalSignals();
  bindNeuralAI();

  document.getElementById('ch-date').value = new Date().toISOString().slice(0, 10);
  document.getElementById('btn-ch-calc').addEventListener('click', runChronolocation);

  // EXIF handlers
  document.getElementById('exif-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prev = document.getElementById('exif-preview');
    prev.src = URL.createObjectURL(file);
    prev.classList.remove('hidden');
    runExif(file);
  });
  document.getElementById('btn-exif-url').addEventListener('click', () => {
    const url = document.getElementById('exif-url').value.trim();
    if (!url) return;
    const prev = document.getElementById('exif-preview');
    prev.src = url;
    prev.classList.remove('hidden');
    runExif(url);
  });
  document.getElementById('btn-exif-copy').addEventListener('click', () => {
    navigator.clipboard?.writeText(document.getElementById('exif-output').textContent);
    toast('EXIF JSON copied', 'ok');
  });

  // IOC handlers
  document.getElementById('btn-ioc-extract').addEventListener('click', () => extractIOCs(document.getElementById('ioc-input').value));
  document.getElementById('btn-ioc-defang').addEventListener('click', () => {
    const el = document.getElementById('ioc-input');
    el.value = el.value.replace(/https?:\/\//gi, (m) => m.toLowerCase().replace('tt', 'xx')).replace(/\./g, '[.]');
    toast('Indicators defanged safely', 'ok');
  });
  document.getElementById('btn-ioc-refang').addEventListener('click', () => {
    const el = document.getElementById('ioc-input');
    el.value = el.value.replace(/hxxps?:\/\//gi, (m) => m.toLowerCase().replace('xx', 'tt')).replace(/\[\.\]/g, '.');
    toast('Indicators refanged', 'ok');
  });
  document.getElementById('btn-ioc-copy').addEventListener('click', () => {
    navigator.clipboard?.writeText(document.getElementById('ioc-results').textContent);
    toast('Extracted IOCs copied', 'ok');
  });
  document.getElementById('btn-ioc-push-case').addEventListener('click', () => {
    if (!lastExtractedIOCs.length) return toast('Extract IOCs first', 'err');
    const cases = getCases();
    if (!cases.length) return toast('Create an investigation in Case Management first', 'err');
    const target = cases[0];
    const existing = new Set(target.iocs.map((x) => `${x.type}:${x.value}`));
    let added = 0;
    lastExtractedIOCs.forEach((ioc) => {
      const k = `${ioc.type}:${ioc.value}`;
      if (!existing.has(k)) { target.iocs.push({ ...ioc, at: Date.now() }); existing.add(k); added++; }
    });
    target.updatedAt = Date.now();
    saveCases(cases);
    toast(`Pushed ${added} IOC(s) to latest casefile "${target.title}"`, 'ok');
  });

  // GEOINT handlers
  document.getElementById('btn-dd-to-dms').addEventListener('click', () => {
    const lat = Number(document.getElementById('geo-dd-lat').value);
    const lng = Number(document.getElementById('geo-dd-lng').value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return toast('Invalid coordinates', 'err');
    document.getElementById('geo-dms-out').textContent =
      `DMS:     ${toDMS(lat, 'N', 'S')}, ${toDMS(lng, 'E', 'W')}\nDecimal: ${lat.toFixed(6)}, ${lng.toFixed(6)}\nGeoJSON: [${lng.toFixed(6)}, ${lat.toFixed(6)}]\nOSM URL: https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=12/${lat}/${lng}`;
  });

  document.getElementById('btn-geo-calc').addEventListener('click', () => {
    const a = parseLatLng(document.getElementById('geo-pt-a').value);
    const b = parseLatLng(document.getElementById('geo-pt-b').value);
    if (!a || !b || !window.turf) return toast('Enter valid "Lat, Lng" pairs', 'err');
    const ptA = turf.point([a[1], a[0]]);
    const ptB = turf.point([b[1], b[0]]);
    const km = turf.distance(ptA, ptB, { units: 'kilometers' });
    const brg = (turf.bearing(ptA, ptB) + 360) % 360;
    const mid = turf.midpoint(ptA, ptB).geometry.coordinates;
    document.getElementById('geo-vec-out').textContent =
      `Great-Circle Distance: ${km.toFixed(2)} km | ${(km * 0.539957).toFixed(2)} NM | ${(km * 0.621371).toFixed(2)} mi\nInitial Bearing:       ${brg.toFixed(1)}° True\nMidpoint (Lat, Lng):   ${mid[1].toFixed(5)}, ${mid[0].toFixed(5)}`;
  });

  // Pivot handlers
  document.getElementById('btn-pivot-build').addEventListener('click', () => buildPivots(document.getElementById('pivot-target').value));
  document.getElementById('pivot-target').addEventListener('keydown', (e) => { if (e.key === 'Enter') buildPivots(e.target.value); });
}

init();