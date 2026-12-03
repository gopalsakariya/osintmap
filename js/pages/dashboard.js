import { getCases, getAlerts } from '../core/db.js';
import {
  bootEnterprisePage,
  store,
  onData,
  escapeHTML,
  threatMeta,
  formatTimeAgo,
  exportIntelCSV,
  exportSTIXBundle,
  openPinToCaseModal,
  toast
} from '../core/engine.js';
import {
  fetchPdbBriefing,
  askYuddhnitiCopilot,
  fetchNoaaSpaceWeather
} from '../core/feeds.js';
import {
  getCopilotCache,
  saveCopilotCache,
  clearCopilotCache,
  getPdbCache,
  savePdbCache,
  setPdbExpanded,
  clearPdbCache
} from '../core/aiCache.js';

let wireFilter = 'top';
let latestPdb = null;
let pdbExpanded = false;
let pdbCleared = false;
let lastCopilotQuestion = '';

function renderDashboard(items) {
  const list = Array.isArray(items) ? items : [];
  const now = Date.now();
  const last24h = list.filter((n) => now - n.time <= 86400000);
  const critical = list.filter((n) => (n.threat_analysis?.score ?? 0) >= 75);
  const corroborated = list.filter((n) => n.corroborated);
  const infraHits = list.filter((n) => n.critical_infra || n.cable_landing || n.strategic_port);
  const corridors = list.filter((n) => n.geopolitics);
  const sanctioned = list.filter((n) => n.sanctionedHits?.length);
  const sources = new Set(list.map((n) => n.source));

  const topScores = list.slice(0, 60).map((n) => Number(n.threat_analysis?.score ?? 25)).sort((a, b) => b - a).slice(0, 25);
  const indexVal = topScores.length ? Math.round(topScores.reduce((a, b) => a + b, 0) / topScores.length) : 0;

  const arc = document.getElementById('gauge-arc');
  const gVal = document.getElementById('gauge-val');
  const badge = document.getElementById('posture-badge');
  const tm = threatMeta(indexVal);

  if (arc) {
    arc.setAttribute('stroke-dashoffset', String(Math.round(185 - (185 * Math.min(100, indexVal)) / 100)));
    arc.setAttribute('stroke', tm.color);
  }
  if (gVal) gVal.textContent = String(indexVal);
  if (badge) {
    badge.className = `tag ${tm.cls}`;
    badge.textContent = indexVal >= 75 ? 'CRITICAL' : indexVal >= 60 ? 'HIGH' : indexVal >= 45 ? 'ELEVATED' : 'GUARDED';
  }

  document.getElementById('dash-subtitle').textContent =
    `Monitoring ${list.length.toLocaleString()} AI-verified intelligence records across ${sources.size} distinct sources.`;
  document.getElementById('dash-updated').textContent =
    store.lastSyncAt ? `Snapshot updated ${store.lastSyncAt.toLocaleTimeString()}` : 'Syncing...';

  document.getElementById('hero-tags').innerHTML = `
    <span class="tag tag-critical">${critical.length} Critical Events</span>
    <span class="tag tag-brand">${corridors.length} Strategic Corridors</span>
    <span class="tag tag-low">${corroborated.length} Corroborated Reports</span>
    ${sanctioned.length ? `<span class="tag tag-high">${sanctioned.length} OpenSanctions Hits</span>` : ''}
    <span class="tag tag-neutral">${sources.size} Sources</span>
  `;

  document.getElementById('kpi-total').textContent = list.length.toLocaleString();
  document.getElementById('kpi-24h').textContent = `${last24h.length.toLocaleString()} events in last 24h`;
  document.getElementById('kpi-crit').textContent = String(critical.length);
  document.getElementById('kpi-infra').textContent = `${infraHits.length} infra · ${corridors.length} corridor · ${sanctioned.length} sanctioned`;
  document.getElementById('kpi-corr').textContent = String(corroborated.length);
  document.getElementById('kpi-corr-pct').textContent = `${list.length ? Math.round((corroborated.length / list.length) * 100) : 0}% multi-source / vector verified`;

  const unreadAlerts = getAlerts().filter((a) => !a.read).length;
  const openCases = getCases().filter((c) => c.status !== 'CLOSED').length;
  document.getElementById('kpi-alerts').textContent = `${unreadAlerts} / ${openCases}`;

  const catCounts = new Map();
  list.forEach((n) => catCounts.set(n.catLabel, (catCounts.get(n.catLabel) || 0) + 1));
  const sortedCats = Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1]);
  document.getElementById('domain-strip').innerHTML = sortedCats.length
    ? sortedCats.map(([c, cnt]) => `<a class="domain-chip" href="./feed.html?cat=${encodeURIComponent(c)}"><span>${escapeHTML(c)}</span><span style="color:var(--brand);">${cnt}</span></a>`).join('')
    : '<span class="muted mono" style="font-size:11.5px;">No domains synced yet.</span>';

  renderPriorityWire(list);
  renderHotspots(list);
}

function renderPriorityWire(list) {
  const host = document.getElementById('priority-wire');
  let subset = [...list];
  if (wireFilter === 'crit') subset = subset.filter((n) => (n.threat_analysis?.score ?? 0) >= 75);
  else if (wireFilter === 'infra') subset = subset.filter((n) => n.critical_infra || n.cable_landing || n.strategic_port || n.geopolitics || n.sanctionedHits?.length);
  else if (wireFilter === 'verified') subset = subset.filter((n) => n.corroborated);

  subset.sort((a, b) => ((b.threat_analysis?.score ?? 0) - (a.threat_analysis?.score ?? 0)) || (b.time - a.time));
  const top = subset.slice(0, 10);

  if (!top.length) {
    host.innerHTML = '<div class="empty-box">No transmissions match this priority filter.</div>';
    return;
  }

  host.innerHTML = '';
  top.forEach((n) => {
    const score = n.threat_analysis?.score ?? 30;
    const tm = threatMeta(score);
    const el = document.createElement('div');
    el.className = `wire-item ${score >= 75 ? 'crit' : score >= 60 ? 'high' : ''}`;
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
        <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
          <span class="tag ${tm.cls}">${tm.level} ${score}</span>
          <span class="tag tag-brand">${escapeHTML(n.loc.n)}</span>
          ${n.corroborated ? '<span class="tag tag-low">VERIFIED</span>' : ''}
          ${n.sanctionedHits?.length ? '<span class="tag tag-critical">SANCTIONED</span>' : ''}
          ${n.critical_infra ? '<span class="tag tag-high">INFRA</span>' : ''}
        </div>
        <span class="mono muted" style="font-size:10.5px;">${formatTimeAgo(n.time)}</span>
      </div>
      <div style="font-weight:700;font-size:13.5px;line-height:1.35;margin-bottom:4px;">${escapeHTML(n.title)}</div>
      ${n.ai_summary ? `<div class="muted" style="font-size:12px;line-height:1.45;margin-bottom:6px;">${escapeHTML(n.ai_summary)}</div>` : ''}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="mono muted" style="font-size:10.5px;">${escapeHTML(n.source)} · ${escapeHTML(n.catLabel)}</span>
        <div style="display:flex;gap:6px;">
          <a class="btn btn-sm" href="./map.html?focus=${encodeURIComponent(n.id)}">Locate</a>
          <button class="btn btn-sm btn-pin">Pin to Case</button>
        </div>
      </div>
    `;
    el.querySelector('.btn-pin')?.addEventListener('click', () => openPinToCaseModal(n));
    host.appendChild(el);
  });
}

function renderHotspots(list) {
  const host = document.getElementById('hotspot-list');
  const map = new Map();
  list.forEach((n) => {
    const k = n.loc?.n || 'Global';
    if (!map.has(k)) map.set(k, { name: k, count: 0, maxScore: 0, sampleId: n.id });
    const row = map.get(k);
    row.count += 1;
    row.maxScore = Math.max(row.maxScore, n.threat_analysis?.score ?? 0);
  });

  const ranked = Array.from(map.values())
    .sort((a, b) => (b.count * 10 + b.maxScore) - (a.count * 10 + a.maxScore))
    .slice(0, 10);

  if (!ranked.length) {
    host.innerHTML = '<div class="empty-box">No localized hotspots yet.</div>';
    return;
  }

  const maxCount = Math.max(...ranked.map((r) => r.count), 1);
  host.innerHTML = ranked.map((r) => `
    <div class="hot-row">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;">
        <a href="./map.html?focus=${encodeURIComponent(r.sampleId)}" style="color:var(--text-primary);font-weight:600;text-decoration:none;">${escapeHTML(r.name)}</a>
        <span class="mono muted" style="font-size:11px;">${r.count} events · <strong style="color:${threatMeta(r.maxScore).color};">MAX ${r.maxScore}</strong></span>
      </div>
      <div class="hot-bar-bg"><div class="hot-bar-fill" style="width:${Math.max(8, Math.round((r.count / maxCount) * 100))}%;"></div></div>
    </div>
  `).join('');
}

// =========================================================================
// PERSISTENT 6-HOUR PDB BRIEFING (LOCAL CACHE + REFRESH + CLEAR)
// =========================================================================
function renderPdbCard() {
  const metaEl = document.getElementById('pdb-meta');
  const boxEl = document.getElementById('pdb-content');
  const toggleBtn = document.getElementById('btn-pdb-toggle');

  if (pdbCleared) {
    metaEl.textContent = 'Briefing cleared locally — click Refresh Brief whenever you want to generate or reload.';
    boxEl.textContent = 'PDB Executive Briefing cleared. Click "Refresh Brief" to load a fresh report from Cloudflare D1.';
    if (toggleBtn) toggleBtn.classList.add('hidden');
    return;
  }

  if (!latestPdb || !latestPdb.full_brief) {
    metaEl.textContent = 'No automated 6-hour briefing cached yet — click "Refresh Brief".';
    boxEl.textContent = latestPdb?.message || 'Click Refresh Brief to generate a Presidential Daily Brief style situation report from your D1 archive.';
    if (toggleBtn) toggleBtn.classList.add('hidden');
    return;
  }

  if (toggleBtn) toggleBtn.classList.remove('hidden');
  const ts = latestPdb.created_at ? new Date(latestPdb.created_at).toLocaleString() : 'Recent';
  metaEl.textContent = `Window: Last ${latestPdb.window_hours || 6}h · ${latestPdb.event_count || 0} reports fused · Provider: ${latestPdb.provider || 'AI'} · Saved ${ts}`;
  boxEl.textContent = pdbExpanded
    ? latestPdb.full_brief
    : `BLUF: ${latestPdb.bluf}\n\n(Click "Expand Full Brief" for Escalating Theaters, Cyber Watch & 48h Outlook)`;
  if (toggleBtn) toggleBtn.textContent = pdbExpanded ? 'Show BLUF Only' : 'Expand Full Brief';
}

async function loadPdb(forceRefresh = false) {
  if (!forceRefresh) {
    const cached = getPdbCache();
    if (cached?.cleared) {
      pdbCleared = true;
      latestPdb = null;
      renderPdbCard();
      return;
    }
    if (cached?.data?.full_brief) {
      pdbCleared = false;
      latestPdb = cached.data;
      pdbExpanded = Boolean(cached.expanded);
      renderPdbCard();
      return;
    }
  }

  const btn = document.getElementById('btn-pdb-refresh');
  if (btn) { btn.disabled = true; btn.textContent = forceRefresh ? 'Generating...' : 'Loading...'; }
  try {
    const fresh = await fetchPdbBriefing({ forceRefresh });
    pdbCleared = false;
    latestPdb = fresh;
    if (fresh?.full_brief) {
      if (forceRefresh) pdbExpanded = true;
      savePdbCache(fresh, pdbExpanded);
      if (forceRefresh) toast('Fresh 6-hour PDB briefing generated & saved', 'ok');
    }
    renderPdbCard();
  } catch (err) {
    document.getElementById('pdb-content').textContent = `Unable to load PDB briefing: ${err.message}`;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Refresh Brief'; }
  }
}

// =========================================================================
// PERSISTENT "ASK YUDDHNITI" AI COPILOT (LOCAL CACHE + REFRESH + CLEAR)
// =========================================================================
function renderCopilotResult(entry) {
  const wrap = document.getElementById('copilot-out');
  const ansEl = document.getElementById('copilot-answer');
  const citesEl = document.getElementById('copilot-cites');
  const provEl = document.getElementById('copilot-provider');
  const metaEl = document.getElementById('copilot-saved-meta');

  if (!entry) {
    wrap.classList.add('hidden');
    ansEl.textContent = '';
    citesEl.innerHTML = '';
    if (provEl) provEl.textContent = 'Gemini / Llama 4 Scout';
    return;
  }

  lastCopilotQuestion = entry.question || '';
  const inp = document.getElementById('copilot-input');
  if (inp && !inp.value.trim() && entry.question) inp.value = entry.question;

  wrap.classList.remove('hidden');
  ansEl.textContent = entry.answer || 'No response generated.';
  if (provEl && entry.provider) provEl.textContent = `Answered by ${entry.provider}`;
  if (metaEl) {
    const timeStr = entry.savedAt ? new Date(entry.savedAt).toLocaleString() : 'Just now';
    metaEl.textContent = `"${(entry.question || '').slice(0, 68)}${(entry.question || '').length > 68 ? '...' : ''}" · Saved ${timeStr}`;
  }

  const cites = Array.isArray(entry.citations) ? entry.citations : [];
  citesEl.innerHTML = cites.map((c) => `
    <a class="cite-pill" href="./map.html?focus=${encodeURIComponent(c.id)}" title="${escapeHTML(c.title)}">
      <strong style="color:var(--brand);">[${escapeHTML(c.ref)}]</strong>
      <span>${escapeHTML((c.location || 'Global').slice(0, 22))}</span>
      <span style="color:${threatMeta(c.threat).color};">R${c.threat ?? '?'}</span>
    </a>
  `).join('');
}

async function runCopilot(questionText) {
  const q = String(questionText || '').trim();
  if (!q) return toast('Enter an intelligence question first', 'err');

  const btn = document.getElementById('btn-copilot-ask');
  const refBtn = document.getElementById('btn-copilot-refresh');
  const wrap = document.getElementById('copilot-out');
  const ansEl = document.getElementById('copilot-answer');
  const citesEl = document.getElementById('copilot-cites');
  const metaEl = document.getElementById('copilot-saved-meta');

  lastCopilotQuestion = q;
  btn.disabled = true;
  if (refBtn) refBtn.disabled = true;
  btn.textContent = 'Analyzing D1...';
  wrap.classList.remove('hidden');
  if (metaEl) metaEl.textContent = 'Querying Cloudflare D1 Archive...';
  ansEl.textContent = `Querying Cloudflare D1 Archive and synthesizing answer for: "${q}"...`;
  citesEl.innerHTML = '';

  try {
    const res = await askYuddhnitiCopilot(q);
    const saved = saveCopilotCache({
      question: q,
      answer: res.answer || 'No response generated.',
      provider: res.provider || 'AI',
      citations: res.citations || []
    });
    renderCopilotResult(saved);
    toast('Copilot briefing generated & persisted locally', 'ok');
  } catch (err) {
    ansEl.textContent = `AI Copilot failed: ${err.message}`;
  } finally {
    btn.disabled = false;
    if (refBtn) refBtn.disabled = false;
    btn.textContent = 'Ask AI';
  }
}

async function loadSpaceWeather() {
  const el = document.getElementById('swpc-strip');
  if (!el) return;
  const sw = await fetchNoaaSpaceWeather();
  if (!sw) {
    el.textContent = 'NOAA Space Weather: Unavailable (offline)';
    return;
  }
  const kpColor = (sw.kpIndex ?? 0) >= 5 ? 'var(--sev-critical)' : (sw.kpIndex ?? 0) >= 4 ? 'var(--sev-medium)' : 'var(--sev-low)';
  el.innerHTML = `
    <span><strong>NOAA SWPC:</strong></span>
    <span style="color:${kpColor};">Kp ${sw.kpIndex ?? '--'}</span>
    <span>Radio R${sw.radioBlackout.scale} (${escapeHTML(sw.radioBlackout.text)})</span>
    <span>Solar S${sw.solarRadiation.scale}</span>
    <span>Geomag G${sw.geomagnetic.scale}</span>
  `;
}

async function init() {
  await bootEnterprisePage({ pageId: 'dashboard', title: 'Executive Briefing' });

  document.getElementById('btn-dash-csv')?.addEventListener('click', () => exportIntelCSV(store.intel, 'Yuddhniti_Executive'));
  document.getElementById('btn-dash-stix')?.addEventListener('click', () => exportSTIXBundle(store.intel.slice(0, 200), 'Yuddhniti_STIX21'));

  document.querySelectorAll('#wire-tabs button').forEach((btn) => {
    btn.addEventListener('click', () => {
      wireFilter = btn.dataset.w;
      document.querySelectorAll('#wire-tabs button').forEach((b) => b.classList.remove('btn-primary'));
      btn.classList.add('btn-primary');
      renderPriorityWire(store.intel);
    });
  });

  // Copilot events + auto-restore saved briefing
  const copilotIn = document.getElementById('copilot-input');
  document.getElementById('btn-copilot-ask')?.addEventListener('click', () => runCopilot(copilotIn.value));
  copilotIn?.addEventListener('keydown', (e) => { if (e.key === 'Enter') runCopilot(copilotIn.value); });
  document.querySelectorAll('.copilot-preset').forEach((b) => {
    b.addEventListener('click', () => {
      copilotIn.value = b.dataset.q;
      runCopilot(b.dataset.q);
    });
  });
  document.getElementById('btn-copilot-refresh')?.addEventListener('click', () => {
    const q = copilotIn.value.trim() || lastCopilotQuestion;
    if (q) runCopilot(q);
  });
  document.getElementById('btn-copilot-clear')?.addEventListener('click', () => {
    clearCopilotCache();
    lastCopilotQuestion = '';
    copilotIn.value = '';
    renderCopilotResult(null);
    toast('Copilot briefing cleared', 'ok');
  });

  const savedCopilot = getCopilotCache();
  if (savedCopilot) renderCopilotResult(savedCopilot);

  // PDB events + auto-restore saved briefing
  document.getElementById('btn-pdb-toggle')?.addEventListener('click', () => {
    pdbExpanded = !pdbExpanded;
    setPdbExpanded(pdbExpanded);
    renderPdbCard();
  });
  document.getElementById('btn-pdb-refresh')?.addEventListener('click', () => loadPdb(true));
  document.getElementById('btn-pdb-clear')?.addEventListener('click', () => {
    clearPdbCache();
    pdbCleared = true;
    latestPdb = null;
    renderPdbCard();
    toast('PDB Executive Briefing cleared', 'ok');
  });

  onData('intel:updated', renderDashboard);
  renderDashboard(store.intel);

  loadPdb(false);
  loadSpaceWeather();
}

init();