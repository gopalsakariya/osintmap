import {
  bootEnterprisePage,
  escapeHTML,
  toast
} from '../core/engine.js';
import {
  queryCloudflareDoH,
  queryRDAP,
  queryShodanInternetDB,
  queryCrtSh,
  queryNetlasWorker,
  queryAbuseChIOC,
  searchSanctionsLocal,
  loadSanctionsIndex,
  loadCisaKev,
  queryCloudflareRadar,
  fetchIodaCountryOutages,
  fetchNoaaSpaceWeather,
  analyzeImageVision,
  queryGdeltDoc,
  queryReliefWeb
} from '../core/feeds.js';
import {
  formatTacticalCoords,
  getExternalGeointLinks,
  computeSolarChronolocation,
  findMatchingSunTimes
} from '../core/tacticalTools.js';
import {
  getWorkbenchCache,
  saveWorkbenchCache,
  clearWorkbenchCache
} from '../core/aiCache.js';

let lastReconRaw = '';
let lastReconAction = null;
let lastTeleAction = null;
let lastImintAction = null;
let lastPressAction = null;

let uploadedFile = null;
let uploadedBase64 = '';
let uploadedMime = 'image/jpeg';

const SANCTION_LABELS = {
  P: 'Person',
  O: 'Organization',
  C: 'Company',
  L: 'Legal Entity',
  V: 'Vessel',
  A: 'Aircraft'
};

function fmtSaved(ts) {
  return ts ? `Saved ${new Date(ts).toLocaleString()}` : '';
}

function wireTabs() {
  const buttons = document.querySelectorAll('#wb-tabs button');
  const cards = document.querySelectorAll('[data-group]');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      buttons.forEach((b) => b.classList.remove('btn-primary'));
      btn.classList.add('btn-primary');
      cards.forEach((c) => {
        c.classList.toggle('hidden', tab !== 'all' && c.dataset.group !== tab);
      });
    });
  });
}

// =========================================================================
// 1. NETWORK & INFRASTRUCTURE RECON (PERSISTENT CACHE + REFRESH / CLEAR)
// =========================================================================
function wireReconTools() {
  const targetIn = document.getElementById('recon-target');
  const wrap = document.getElementById('recon-wrap');
  const titleEl = document.getElementById('recon-meta-title');
  const timeEl = document.getElementById('recon-meta-time');
  const box = document.getElementById('recon-out');
  const refreshBtn = document.getElementById('btn-recon-refresh');

  const renderReconState = (entry) => {
    if (!entry) {
      wrap.classList.add('hidden');
      box.textContent = '';
      lastReconRaw = '';
      lastReconAction = null;
      return;
    }
    lastReconAction = entry.action || null;
    lastReconRaw = entry.raw || '';
    if (entry.target && !targetIn.value.trim()) targetIn.value = entry.target;
    wrap.classList.remove('hidden');
    titleEl.textContent = entry.title || 'SAVED RECON';
    timeEl.textContent = fmtSaved(entry.savedAt);
    box.textContent = lastReconRaw;
  };

  const runReconAction = async (action, triggerBtn = null) => {
    const val = targetIn.value.trim();
    if (!val) return toast('Enter an IPv4 address, domain, or query first', 'err');

    lastReconAction = action;
    if (triggerBtn) triggerBtn.disabled = true;
    refreshBtn.disabled = true;
    wrap.classList.remove('hidden');
    timeEl.textContent = 'Running...';

    try {
      let title = '';
      let payload = null;

      if (action === 'shodan') {
        title = `SHODAN INTERNETDB — ${val}`;
        titleEl.textContent = title;
        box.textContent = `Querying open ports, CPEs & CVEs for ${val}...`;
        payload = await queryShodanInternetDB(val);
      } else if (action === 'dns') {
        title = `DNS + RDAP — ${val}`;
        titleEl.textContent = title;
        box.textContent = `Resolving Cloudflare DoH & RDAP registration for ${val}...`;
        const isIP = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(val) || val.includes(':');
        const [dns, rdap] = await Promise.allSettled([
          isIP ? Promise.resolve({ note: 'Skipped DoH for raw IP' }) : queryCloudflareDoH(val),
          queryRDAP(val)
        ]);
        payload = {
          dns: dns.status === 'fulfilled' ? dns.value : { error: dns.reason?.message },
          rdap: rdap.status === 'fulfilled'
            ? {
                handle: rdap.value.handle,
                name: rdap.value.ldhName || rdap.value.name,
                country: rdap.value.country,
                status: rdap.value.status,
                events: rdap.value.events,
                nameservers: (rdap.value.nameservers || []).map((n) => n.ldhName)
              }
            : { error: rdap.reason?.message }
        };
      } else if (action === 'crt') {
        titleEl.textContent = `CRT.SH — ${val}`;
        box.textContent = `Enumerating subdomains for ${val}...`;
        const data = await queryCrtSh(val);
        title = `CRT.SH — ${data.count} SUBDOMAINS (${val})`;
        payload = data;
      } else if (action === 'netlas') {
        const q = val.includes(':') ? val : (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(val) ? `ip:${val}` : `host:${val}`);
        titleEl.textContent = `NETLAS.IO — ${q}`;
        box.textContent = `Querying Netlas Worker proxy for "${q}"...`;
        const data = await queryNetlasWorker(q, 'responses');
        const compact = (data?.items || []).slice(0, 15).map((it) => ({
          ip: it.data?.ip,
          host: it.data?.host,
          port: it.data?.port,
          protocol: it.data?.protocol,
          title: it.data?.http?.title,
          server: it.data?.http?.headers?.server?.[0],
          geo: it.data?.geo?.country
        }));
        title = `NETLAS.IO (${compact.length} / ${data?.took ?? 0}ms)`;
        payload = compact.length ? compact : data;
      } else if (action === 'ioc') {
        title = `THREATFOX IOC — ${val}`;
        titleEl.textContent = title;
        box.textContent = `Querying abuse.ch ThreatFox for ${val}...`;
        payload = await queryAbuseChIOC(val);
      }

      const raw = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
      const saved = saveWorkbenchCache('recon', { action, target: val, title, raw });
      renderReconState(saved);
    } catch (err) {
      titleEl.textContent = `${action.toUpperCase()} ERROR`;
      timeEl.textContent = 'Error';
      box.textContent = err.message;
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
      refreshBtn.disabled = false;
    }
  };

  document.getElementById('btn-recon-shodan')?.addEventListener('click', (e) => runReconAction('shodan', e.currentTarget));
  document.getElementById('btn-recon-dns')?.addEventListener('click', (e) => runReconAction('dns', e.currentTarget));
  document.getElementById('btn-recon-crt')?.addEventListener('click', (e) => runReconAction('crt', e.currentTarget));
  document.getElementById('btn-recon-netlas')?.addEventListener('click', (e) => runReconAction('netlas', e.currentTarget));
  document.getElementById('btn-recon-ioc')?.addEventListener('click', (e) => runReconAction('ioc', e.currentTarget));

  refreshBtn?.addEventListener('click', () => {
    if (lastReconAction) runReconAction(lastReconAction, refreshBtn);
  });

  document.getElementById('btn-recon-clear')?.addEventListener('click', () => {
    clearWorkbenchCache('recon');
    renderReconState(null);
    toast('Recon output cleared', 'ok');
  });

  document.getElementById('btn-recon-copy')?.addEventListener('click', () => {
    if (!lastReconRaw) return toast('Run a recon query first', 'err');
    navigator.clipboard?.writeText(lastReconRaw);
    toast('Recon JSON copied to clipboard', 'ok');
  });

  // Restore saved Recon result
  const cached = getWorkbenchCache('recon');
  if (cached) renderReconState(cached);
}

// =========================================================================
// 2. OPENSANCTIONS & CISA KEV WATCHLISTS
// =========================================================================
async function wireSanctionsAndKev() {
  const sancIn = document.getElementById('sanc-q');
  const sancOut = document.getElementById('sanc-out');
  const sancTag = document.getElementById('sanc-count-tag');

  loadSanctionsIndex().then(({ list }) => {
    if (sancTag) sancTag.textContent = `${list.length.toLocaleString()} Entities`;
  });

  const runSanctions = async () => {
    const q = sancIn.value.trim();
    if (q.length < 2) return toast('Enter at least 2 characters to screen', 'err');
    const hits = await searchSanctionsLocal(q, 35);
    if (!hits.length) {
      sancOut.innerHTML = `<div class="wb-item ok">No OpenSanctions match found for "${escapeHTML(q)}".</div>`;
      return;
    }
    sancOut.innerHTML = hits.map((h) => `
      <div class="wb-item crit">
        <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <strong>${escapeHTML(h.n)}</strong>
          <span class="tag tag-critical">${escapeHTML(SANCTION_LABELS[h.s] || 'Entity')}</span>
        </div>
        <div class="mono muted" style="font-size:10.5px;margin-top:3px;">
          Jurisdiction: ${escapeHTML(h.c || 'International')} · List: ${escapeHTML(h.d || 'OpenSanctions')}
        </div>
      </div>
    `).join('');
  };

  document.getElementById('btn-sanc-search')?.addEventListener('click', runSanctions);
  sancIn?.addEventListener('keydown', (e) => { if (e.key === 'Enter') runSanctions(); });

  let kevData = await loadCisaKev({ preferLive: false });
  const kevIn = document.getElementById('kev-q');
  const kevOut = document.getElementById('kev-out');
  const kevTag = document.getElementById('kev-meta-tag');

  const renderKev = (q = '') => {
    const list = kevData?.vulnerabilities || [];
    if (kevTag) kevTag.textContent = `${list.length} CVEs`;
    const term = q.trim().toLowerCase();
    const matches = list
      .filter((v) => !term || `${v.cveID} ${v.vendorProject} ${v.product} ${v.vulnerabilityName}`.toLowerCase().includes(term))
      .slice(0, 25);

    if (!matches.length) {
      kevOut.innerHTML = `<div class="empty-box">No CISA KEV entries match "${escapeHTML(q)}".</div>`;
      return;
    }
    kevOut.innerHTML = matches.map((v) => `
      <div class="wb-item crit">
        <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <strong class="mono" style="color:var(--sev-critical);">${escapeHTML(v.cveID)}</strong>
          <span class="mono muted" style="font-size:10px;">Added ${escapeHTML(v.dateAdded || '')}${v.knownRansomwareCampaignUse === 'Known' ? ' · RANSOMWARE' : ''}</span>
        </div>
        <div style="font-weight:700;margin-top:2px;">${escapeHTML(v.vendorProject)} — ${escapeHTML(v.product)}</div>
        <div class="muted" style="font-size:11.5px;margin-top:2px;">${escapeHTML(v.vulnerabilityName)}</div>
      </div>
    `).join('');
  };

  renderKev('');
  document.getElementById('btn-kev-search')?.addEventListener('click', () => renderKev(kevIn.value));
  kevIn?.addEventListener('keydown', (e) => { if (e.key === 'Enter') renderKev(kevIn.value); });
  document.getElementById('btn-kev-live')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Syncing...';
    try {
      kevData = await loadCisaKev({ preferLive: true });
      renderKev(kevIn.value);
      toast(`Loaded live CISA KEV catalog (${kevData?.vulnerabilities?.length || 0} CVEs)`, 'ok');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Live Sync';
    }
  });
}

// =========================================================================
// 3. CLOUDFLARE RADAR + IODA TELECOM OUTAGES (PERSISTENT CACHE + REFRESH / CLEAR)
// =========================================================================
function wireTelemetryTools() {
  const ccIn = document.getElementById('tele-cc');
  const typeSel = document.getElementById('radar-type');
  const wrap = document.getElementById('tele-wrap');
  const titleEl = document.getElementById('tele-meta-title');
  const timeEl = document.getElementById('tele-meta-time');
  const out = document.getElementById('tele-out');
  const refreshBtn = document.getElementById('btn-tele-refresh');

  const renderTeleState = (entry) => {
    if (!entry) {
      wrap.classList.add('hidden');
      out.textContent = '';
      lastTeleAction = null;
      return;
    }
    lastTeleAction = entry.action || null;
    if (entry.cc) ccIn.value = entry.cc;
    if (entry.radarType) typeSel.value = entry.radarType;
    wrap.classList.remove('hidden');
    titleEl.textContent = entry.title || 'SAVED TELEMETRY';
    timeEl.textContent = fmtSaved(entry.savedAt);
    out.textContent = entry.text || '';
  };

  const runTele = async (action, triggerBtn = null) => {
    const cc = ccIn.value.trim().toUpperCase();
    const radarType = typeSel.value;
    if (action === 'ioda' && cc.length !== 2) {
      return toast('Enter a 2-letter country code (e.g. IN, UA, IR)', 'err');
    }

    lastTeleAction = action;
    if (triggerBtn) triggerBtn.disabled = true;
    refreshBtn.disabled = true;
    wrap.classList.remove('hidden');
    timeEl.textContent = 'Querying...';

    try {
      let title = '';
      let text = '';
      if (action === 'radar') {
        title = `CLOUDFLARE RADAR · ${radarType.toUpperCase()} ${cc || 'GLOBAL'}`;
        titleEl.textContent = title;
        out.textContent = `Querying Cloudflare Radar (${radarType}${cc ? ` · ${cc}` : ''})...`;
        const data = await queryCloudflareRadar(radarType, cc);
        text = JSON.stringify(data.result || data, null, 2);
      } else {
        title = `IODA v2 / RIPEstat BGP · ${cc}`;
        titleEl.textContent = title;
        out.textContent = `Querying IODA v2 & RIPEstat BGP routing telemetry for ${cc}...`;
        const alerts = await fetchIodaCountryOutages(cc, 48);
        text = alerts.length
          ? `${alerts.length} ANOMALY EVENT(S) IN LAST 48H:\n${JSON.stringify(alerts, null, 2)}`
          : 'No active country-wide internet outages or major BGP prefix drops detected in the last 48h.';
      }
      const saved = saveWorkbenchCache('telemetry', { action, cc, radarType, title, text });
      renderTeleState(saved);
    } catch (err) {
      titleEl.textContent = `${action.toUpperCase()} ERROR`;
      timeEl.textContent = 'Error';
      out.textContent = err.message;
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
      refreshBtn.disabled = false;
    }
  };

  document.getElementById('btn-radar-run')?.addEventListener('click', (e) => runTele('radar', e.currentTarget));
  document.getElementById('btn-ioda-run')?.addEventListener('click', (e) => runTele('ioda', e.currentTarget));
  refreshBtn?.addEventListener('click', () => { if (lastTeleAction) runTele(lastTeleAction, refreshBtn); });
  document.getElementById('btn-tele-clear')?.addEventListener('click', () => {
    clearWorkbenchCache('telemetry');
    renderTeleState(null);
    toast('Telemetry output cleared', 'ok');
  });

  const cached = getWorkbenchCache('telemetry');
  if (cached) renderTeleState(cached);
}

// =========================================================================
// 4. IMINT AI VISION + EXIF FORENSICS (PERSISTENT CACHE + REFRESH / CLEAR)
// =========================================================================
function wireImintLab() {
  const urlIn = document.getElementById('imint-url');
  const fileIn = document.getElementById('imint-file');
  const ctxIn = document.getElementById('imint-ctx');
  const preview = document.getElementById('imint-preview');
  const wrap = document.getElementById('imint-wrap');
  const titleEl = document.getElementById('imint-meta-title');
  const timeEl = document.getElementById('imint-meta-time');
  const out = document.getElementById('imint-out');
  const refreshBtn = document.getElementById('btn-imint-refresh');

  const renderImintState = (entry) => {
    if (!entry) {
      wrap.classList.add('hidden');
      out.textContent = '';
      lastImintAction = null;
      return;
    }
    lastImintAction = entry.action || null;
    if (entry.imageUrl && !urlIn.value.trim()) {
      urlIn.value = entry.imageUrl;
      preview.src = entry.imageUrl;
      preview.classList.remove('hidden');
    }
    if (entry.context && !ctxIn.value.trim()) ctxIn.value = entry.context;
    wrap.classList.remove('hidden');
    titleEl.textContent = entry.title || 'SAVED IMINT ANALYSIS';
    timeEl.textContent = fmtSaved(entry.savedAt);
    out.textContent = entry.text || '';
  };

  urlIn?.addEventListener('input', () => {
    if (urlIn.value.trim()) {
      uploadedFile = null;
      uploadedBase64 = '';
      if (fileIn) fileIn.value = '';
    }
  });

  fileIn?.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    uploadedFile = f || null;
    uploadedBase64 = '';
    if (!f) {
      preview.classList.add('hidden');
      return;
    }
    if (f.size > 4_200_000) {
      toast('Image is larger than 4MB — resize before running AI Vision', 'err');
    }
    uploadedMime = f.type || 'image/jpeg';
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      preview.src = dataUrl;
      preview.classList.remove('hidden');
      const comma = dataUrl.indexOf(',');
      uploadedBase64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
    };
    reader.readAsDataURL(f);
  });

  const runImint = async (action, triggerBtn = null) => {
    const imgUrl = urlIn.value.trim();
    const ctx = ctxIn.value.trim();

    if (action === 'vision' && !imgUrl && !uploadedBase64) {
      return toast('Paste an image URL or select a local photo first', 'err');
    }
    if (action === 'exif' && !imgUrl && !uploadedFile) {
      return toast('Select a local image file or paste an image URL first', 'err');
    }

    lastImintAction = action;
    if (triggerBtn) triggerBtn.disabled = true;
    refreshBtn.disabled = true;
    wrap.classList.remove('hidden');
    timeEl.textContent = 'Analyzing...';

    try {
      let title = '';
      let text = '';

      if (action === 'vision') {
        title = 'AI VISION IMINT';
        titleEl.textContent = title;
        out.textContent = 'Running Multimodal IMINT inspection via Gemini Vision / Llama 3.2 Vision...';
        if (imgUrl && !uploadedBase64) {
          preview.src = imgUrl;
          preview.classList.remove('hidden');
        }
        const res = await analyzeImageVision({
          imageUrl: uploadedBase64 ? '' : imgUrl,
          base64: uploadedBase64,
          mimeType: uploadedMime,
          context: ctx
        });
        title = `AI VISION IMINT · ${res.provider}${uploadedFile ? ` · ${uploadedFile.name}` : ''}`;
        text = res.analysis || 'No analysis returned.';
      } else {
        title = `EXIF FORENSIC METADATA${uploadedFile ? ` · ${uploadedFile.name}` : ''}`;
        titleEl.textContent = title;
        out.textContent = 'Extracting EXIF camera, timestamp & GPS coordinates...';
        if (!window.exifr) throw new Error('exifr library not loaded');
        const data = await window.exifr.parse(uploadedFile || imgUrl);
        if (!data || !Object.keys(data).length) {
          text = 'No EXIF metadata embedded (most social media platforms strip EXIF on upload).';
        } else {
          if (Number.isFinite(data.latitude) && Number.isFinite(data.longitude)) {
            document.getElementById('geo-lat').value = data.latitude.toFixed(5);
            document.getElementById('geo-lng').value = data.longitude.toFixed(5);
            toast('EXIF GPS coordinates auto-filled into SunCalc & MGRS tool', 'ok');
          }
          text = JSON.stringify(data, null, 2);
        }
      }

      const saved = saveWorkbenchCache('imint', {
        action,
        imageUrl: uploadedBase64 ? '' : imgUrl,
        fileName: uploadedFile?.name || '',
        context: ctx,
        title,
        text
      });
      renderImintState(saved);
      toast('IMINT result saved locally', 'ok');
    } catch (err) {
      titleEl.textContent = `${action.toUpperCase()} ERROR`;
      timeEl.textContent = 'Error';
      out.textContent = err.message;
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
      refreshBtn.disabled = false;
    }
  };

  document.getElementById('btn-imint-vision')?.addEventListener('click', (e) => runImint('vision', e.currentTarget));
  document.getElementById('btn-imint-exif')?.addEventListener('click', (e) => runImint('exif', e.currentTarget));
  refreshBtn?.addEventListener('click', () => {
    if (!lastImintAction) return;
    if (!urlIn.value.trim() && !uploadedBase64 && !uploadedFile) {
      return toast('Re-select your local image file or paste an image URL to refresh', 'info');
    }
    runImint(lastImintAction, refreshBtn);
  });
  document.getElementById('btn-imint-clear')?.addEventListener('click', () => {
    clearWorkbenchCache('imint');
    uploadedFile = null;
    uploadedBase64 = '';
    urlIn.value = '';
    ctxIn.value = '';
    if (fileIn) fileIn.value = '';
    preview.classList.add('hidden');
    preview.removeAttribute('src');
    renderImintState(null);
    toast('IMINT output cleared', 'ok');
  });

  const cached = getWorkbenchCache('imint');
  if (cached) renderImintState(cached);
}

// =========================================================================
// 5. SUNCALC CHRONOLOCATION & MGRS CONVERTER
// =========================================================================
function wireChronolocation() {
  const latIn = document.getElementById('geo-lat');
  const lngIn = document.getElementById('geo-lng');
  const dateIn = document.getElementById('geo-date');
  const utcIn = document.getElementById('geo-utc');
  const shadowIn = document.getElementById('geo-shadow-deg');

  dateIn.value = new Date().toISOString().slice(0, 10);

  const renderCoordsAndSun = () => {
    const lat = parseFloat(latIn.value);
    const lng = parseFloat(lngIn.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return toast('Enter valid Latitude (-90..90) and Longitude (-180..180)', 'err');
    }

    const dtStr = `${dateIn.value || new Date().toISOString().slice(0, 10)}T${utcIn.value || '12:00'}:00Z`;
    const coords = formatTacticalCoords(lat, lng);
    const solar = computeSolarChronolocation(lat, lng, dtStr);
    const links = getExternalGeointLinks(lat, lng);

    document.getElementById('chrono-out').classList.remove('hidden');
    document.getElementById('chrono-cards').innerHTML = `
      <div class="chrono-box">
        <div class="mono muted" style="font-size:9.5px;">MGRS TACTICAL GRID</div>
        <div class="mono" style="font-size:14px;font-weight:800;color:var(--cyan);margin-top:3px;">${escapeHTML(coords.mgrs)}</div>
        <div class="mono muted" style="font-size:10px;margin-top:2px;">${escapeHTML(coords.dms)}</div>
      </div>
      <div class="chrono-box">
        <div class="mono muted" style="font-size:9.5px;">SOLAR AZIMUTH / ELEVATION</div>
        <div class="mono" style="font-size:14px;font-weight:800;margin-top:3px;">${solar.sunBearingDeg}° / ${solar.elevationDeg}°</div>
        <div class="mono muted" style="font-size:10px;margin-top:2px;">${solar.daylight ? 'DAYLIGHT' : 'NIGHT / BELOW HORIZON'} (${escapeHTML(dtStr)})</div>
      </div>
      <div class="chrono-box">
        <div class="mono muted" style="font-size:9.5px;">EXPECTED SHADOW BEARING</div>
        <div class="mono" style="font-size:14px;font-weight:800;color:var(--sev-medium);margin-top:3px;">${solar.shadowBearingDeg}° from North</div>
        <div class="mono muted" style="font-size:10px;margin-top:2px;">Length Ratio: ${solar.shadowRatio != null ? `${solar.shadowRatio}× object height` : 'N/A'}</div>
      </div>
    `;

    document.getElementById('chrono-links').innerHTML = links.map((l) =>
      `<a class="btn btn-sm" href="${l.url}" target="_blank" rel="noopener noreferrer">${escapeHTML(l.label)} &nearr;</a>`
    ).join('');
  };

  document.getElementById('btn-chrono-calc')?.addEventListener('click', renderCoordsAndSun);

  document.getElementById('btn-chrono-solve')?.addEventListener('click', () => {
    const lat = parseFloat(latIn.value);
    const lng = parseFloat(lngIn.value);
    const obsDeg = parseFloat(shadowIn.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(obsDeg)) {
      return toast('Enter valid Lat, Lng, and Observed Shadow Bearing (0–359°)', 'err');
    }
    renderCoordsAndSun();
    const dStr = dateIn.value || new Date().toISOString().slice(0, 10);
    const matches = findMatchingSunTimes(lat, lng, dStr, ((obsDeg % 360) + 360) % 360, 6);
    const mBox = document.getElementById('chrono-matches');
    mBox.classList.remove('hidden');
    if (!matches.length) {
      mBox.textContent = `No daylight UTC time on ${dStr} produces a shadow bearing within ±6° of ${obsDeg}° at (${lat}, ${lng}).`;
    } else {
      mBox.textContent = `CANDIDATE UTC TIMESTAMPS MATCHING SHADOW BEARING ${obsDeg}° ON ${dStr}:\n\n` +
        matches.map((m) => `• ${m.utc.slice(11, 16)} UTC — Shadow ${m.shadowBearingDeg}° (err ${m.errorDeg}°) · Sun Elev ${m.elevationDeg}° · Ratio ${m.shadowRatio}×`).join('\n');
    }
  });
}

// =========================================================================
// 6. GDELT 2.0 & RELIEFWEB V2 (PERSISTENT CACHE + REFRESH / CLEAR)
// =========================================================================
function wirePressTools() {
  const qIn = document.getElementById('press-q');
  const wrap = document.getElementById('press-wrap');
  const titleEl = document.getElementById('press-meta-title');
  const timeEl = document.getElementById('press-meta-time');
  const out = document.getElementById('press-out');
  const refreshBtn = document.getElementById('btn-press-refresh');

  const renderPressState = (entry) => {
    if (!entry) {
      wrap.classList.add('hidden');
      out.innerHTML = '';
      lastPressAction = null;
      return;
    }
    lastPressAction = entry.action || null;
    if (entry.query && !qIn.value.trim()) qIn.value = entry.query;
    wrap.classList.remove('hidden');
    titleEl.textContent = entry.title || 'SAVED PRESS SEARCH';
    timeEl.textContent = fmtSaved(entry.savedAt);

    const items = Array.isArray(entry.items) ? entry.items : [];
    if (!items.length) {
      out.innerHTML = `<div class="empty-box">${escapeHTML(entry.emptyMsg || 'No matching reports found.')}</div>`;
      return;
    }
    const cls = entry.action === 'reliefweb' ? 'ok' : 'cyan';
    out.innerHTML = items.map((a) => `
      <div class="wb-item ${cls}">
        <a href="${escapeHTML(a.url || '#')}" target="_blank" rel="noopener noreferrer" style="color:var(--text-primary);font-weight:700;text-decoration:none;">${escapeHTML(a.title || 'Report')} &nearr;</a>
        <div class="mono muted" style="font-size:10.5px;margin-top:3px;">${escapeHTML(a.meta || '')}</div>
      </div>
    `).join('');
  };

  const runPress = async (action, triggerBtn = null) => {
    const q = qIn.value.trim();
    if (!q) return toast('Enter search keywords first', 'err');

    lastPressAction = action;
    if (triggerBtn) triggerBtn.disabled = true;
    refreshBtn.disabled = true;
    wrap.classList.remove('hidden');
    timeEl.textContent = 'Searching...';
    titleEl.textContent = action === 'gdelt' ? `GDELT 2.0 — "${q}"` : `RELIEFWEB v2 — "${q}"`;
    out.innerHTML = `<div class="muted mono" style="padding:8px;">Querying ${action === 'gdelt' ? 'GDELT 2.0 Global Press' : 'ReliefWeb v2'} for "${escapeHTML(q)}"...</div>`;

    try {
      if (action === 'gdelt') {
        const arts = await queryGdeltDoc(q, 20);
        const items = arts.map((a) => ({
          title: a.title,
          url: a.url,
          meta: `${a.domain || ''} · ${a.sourcecountry || ''} · ${a.language || ''}`
        }));
        const saved = saveWorkbenchCache('press', {
          action: 'gdelt',
          query: q,
          title: `GDELT 2.0 (${items.length}) — "${q}"`,
          items,
          emptyMsg: 'No recent GDELT articles found.'
        });
        renderPressState(saved);
      } else {
        const rows = await queryReliefWeb(q, 15);
        const items = rows.map((r) => ({
          title: r.fields?.title || 'Report',
          url: r.fields?.url || '#',
          meta: r.fields?.date?.created?.slice(0, 10) || ''
        }));
        const saved = saveWorkbenchCache('press', {
          action: 'reliefweb',
          query: q,
          title: `RELIEFWEB v2 (${items.length}) — "${q}"`,
          items,
          emptyMsg: 'No ReliefWeb reports found.'
        });
        renderPressState(saved);
      }
    } catch (err) {
      timeEl.textContent = 'Error';
      out.innerHTML = `<div class="wb-item crit">${escapeHTML(err.message)}</div>`;
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
      refreshBtn.disabled = false;
    }
  };

  document.getElementById('btn-gdelt-run')?.addEventListener('click', (e) => runPress('gdelt', e.currentTarget));
  document.getElementById('btn-rw-run')?.addEventListener('click', (e) => runPress('reliefweb', e.currentTarget));
  refreshBtn?.addEventListener('click', () => { if (lastPressAction) runPress(lastPressAction, refreshBtn); });
  document.getElementById('btn-press-clear')?.addEventListener('click', () => {
    clearWorkbenchCache('press');
    qIn.value = '';
    renderPressState(null);
    toast('Press search output cleared', 'ok');
  });

  const cached = getWorkbenchCache('press');
  if (cached) renderPressState(cached);
}

async function loadSwpcBadge() {
  const pill = document.getElementById('wb-swpc-pill');
  const sw = await fetchNoaaSpaceWeather();
  if (!pill) return;
  if (!sw) { pill.textContent = 'NOAA SWPC: Offline'; return; }
  pill.className = `tag ${(sw.kpIndex ?? 0) >= 5 ? 'tag-critical' : 'tag-low'} mono`;
  pill.textContent = `NOAA SWPC · Kp ${sw.kpIndex ?? '--'} · R${sw.radioBlackout.scale} · G${sw.geomagnetic.scale}`;
}

async function init() {
  await bootEnterprisePage({ pageId: 'tools', title: 'OSINT Workbench & Forensics' });
  wireTabs();
  wireReconTools();
  await wireSanctionsAndKev();
  wireTelemetryTools();
  wireImintLab();
  wireChronolocation();
  wirePressTools();
  loadSwpcBadge();
}

init();