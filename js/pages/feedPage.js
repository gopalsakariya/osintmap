import {
  bootEnterprisePage,
  store,
  onData,
  escapeHTML,
  sanitizeHTML,
  stripHTML,
  threatMeta,
  formatTimeAgo,
  openPinToCaseModal,
  exportIntelCSV,
  exportSTIXBundle,
  downloadFile,
  toast
} from '../core/engine.js';

let filtered = [];
let renderLimit = 80;
let activeIndex = -1;

const filters = {
  q: '',
  cat: 'all',
  sort: 'newest',
  minThreat: 0,
  verified: false,
  strategic: false
};

function populateCategories() {
  const sel = document.getElementById('f-cat');
  const cats = Array.from(new Set(store.intel.map((n) => n.catLabel))).sort();
  sel.innerHTML = `<option value="all">All Categories (${store.intel.length})</option>` +
    cats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
  sel.value = cats.includes(filters.cat) ? filters.cat : 'all';
}

function applyTriageFilters(preserveSelectedId = null) {
  const q = filters.q.trim().toLowerCase();
  filtered = store.intel.filter((n) => {
    if (filters.cat !== 'all' && n.catLabel !== filters.cat) return false;
    if ((n.threat_analysis?.score ?? 0) < filters.minThreat) return false;
    if (filters.verified && !n.corroborated) return false;
    if (filters.strategic && !n.critical_infra && !n.geopolitics) return false;
    if (q) {
      const hay = `${n.title} ${n.loc.n} ${n.source} ${n.catLabel} ${stripHTML(n.desc)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filters.sort === 'threat') {
    filtered.sort((a, b) => (b.threat_analysis?.score ?? 0) - (a.threat_analysis?.score ?? 0) || b.time - a.time);
  } else if (filters.sort === 'cred') {
    filtered.sort((a, b) => (b.cred?.score ?? 100) - (a.cred?.score ?? 100) || b.time - a.time);
  } else {
    filtered.sort((a, b) => b.time - a.time);
  }

  document.getElementById('q-count').textContent = `${filtered.length.toLocaleString()} TRANSMISSIONS`;
  renderLimit = 80;

  if (preserveSelectedId) {
    const idx = filtered.findIndex((n) => n.id === preserveSelectedId);
    activeIndex = idx >= 0 ? idx : (filtered.length ? 0 : -1);
  } else {
    activeIndex = filtered.length ? 0 : -1;
  }

  renderQueue(true);
  if (activeIndex >= 0 && window.innerWidth > 900) {
    renderDetail(filtered[activeIndex]);
  } else if (activeIndex < 0) {
    document.getElementById('detail-host').innerHTML = '<div class="empty-box">No transmissions match current triage filters.</div>';
  }
}

function renderQueue(reset = true) {
  const list = document.getElementById('q-list');
  if (reset) list.innerHTML = '';

  if (!filtered.length) {
    list.innerHTML = '<div class="empty-box">No intelligence records match your filters.</div>';
    return;
  }

  const start = reset ? 0 : list.children.length;
  const chunk = filtered.slice(start, renderLimit);
  const frag = document.createDocumentFragment();

  chunk.forEach((n, offset) => {
    const idx = start + offset;
    const score = n.threat_analysis?.score;
    const tm = threatMeta(score);
    const sevCls = score >= 75 ? 'sev-crit' : score >= 60 ? 'sev-high' : score >= 45 ? 'sev-med' : 'sev-low';

    const row = document.createElement('article');
    row.className = `q-row ${sevCls} ${idx === activeIndex ? 'active' : ''}`;
    row.dataset.idx = String(idx);
    row.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px;">
        <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
          <span class="tag ${tm.cls}">${score != null ? `${tm.level} ${score}` : escapeHTML(n.catLabel)}</span>
          ${n.corroborated ? '<span class="tag tag-low">VERIFIED</span>' : ''}
          ${n.critical_infra ? '<span class="tag tag-critical">INFRA</span>' : ''}
        </div>
        <span class="mono muted" style="font-size:10px;">${escapeHTML(formatTimeAgo(n.time))}</span>
      </div>
      <div style="font-size:13px;font-weight:700;line-height:1.38;margin-bottom:6px;">${escapeHTML(n.title)}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-family:var(--font-mono);font-size:10.5px;">
        <span class="muted">${escapeHTML(n.source)}</span>
        <span class="tag tag-brand">${escapeHTML(n.loc.n)}</span>
      </div>
    `;
    row.addEventListener('click', () => selectIndex(idx, true));
    frag.appendChild(row);
  });

  list.appendChild(frag);
}

function selectIndex(idx, openMobile = false) {
  if (idx < 0 || idx >= filtered.length) return;
  activeIndex = idx;

  // Expand render window if keyboard navigation passes current chunk
  if (idx >= renderLimit) {
    renderLimit = idx + 40;
    renderQueue(false);
  }

  document.querySelectorAll('.q-row.active').forEach((el) => el.classList.remove('active'));
  const targetRow = document.querySelector(`.q-row[data-idx="${idx}"]`);
  if (targetRow) {
    targetRow.classList.add('active');
    targetRow.scrollIntoView({ block: 'nearest' });
  }

  renderDetail(filtered[idx]);
  if (openMobile && window.innerWidth <= 900) {
    document.getElementById('triage-detail').classList.add('mob-open');
  }
}

function renderDetail(item) {
  const host = document.getElementById('detail-host');
  const t = item.threat_analysis;
  const tm = threatMeta(t?.score);
  const credScore = item.cred?.score ?? 100;
  const safeDesc = sanitizeHTML(item.desc);

  host.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <span class="tag tag-brand">${escapeHTML(item.catLabel)}</span>
        <span class="tag ${tm.cls}">${t ? `${tm.level} (${t.score}/100)` : 'UNSCORED'}</span>
        ${item.corroborated ? '<span class="tag tag-low">MULTI-SOURCE CORROBORATED</span>' : ''}
      </div>
      <span class="mono muted" style="font-size:11px;">ID: ${escapeHTML(item.id)}</span>
    </div>

    <h1 class="detail-title">${escapeHTML(item.title)}</h1>

    <div class="mono muted" style="font-size:11.5px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
      <span>Source: <strong style="color:var(--text-primary);">${escapeHTML(item.source)}</strong></span>
      <span>•</span>
      <span>${escapeHTML(item.displayDate)}</span>
      <span>•</span>
      <span>Location: <strong style="color:var(--brand);">${escapeHTML(item.loc.n)}</strong> (${item.loc.lat.toFixed(4)}, ${item.loc.lng.toFixed(4)})</span>
    </div>

    <div style="display:flex;flex-wrap:wrap;gap:8px;">
      <button id="det-pin" class="btn btn-primary">Pin to Casefile (P)</button>
      <a class="btn" href="./map.html?focus=${encodeURIComponent(item.id)}">Locate on GEOINT Map (M)</a>
      <a class="btn" href="./graph.html?focus=${encodeURIComponent(item.id)}">Entity Link Graph</a>
      <button id="det-json" class="btn">Copy Raw JSON</button>
      <a class="btn" href="${escapeHTML(item.link)}" target="_blank" rel="noopener noreferrer">Open Source &nearr;</a>
    </div>

    <div class="detail-metrics">
      <div class="dm-card">
        <div class="dm-label">Threat Score</div>
        <div class="dm-val" style="color:${tm.color};">${t ? `${t.score}/100` : '--'}</div>
      </div>
      <div class="dm-card">
        <div class="dm-label">Sentiment</div>
        <div class="dm-val">${t ? `${t.sentiment > 0 ? '+' : ''}${t.sentiment}` : '--'}</div>
      </div>
      <div class="dm-card">
        <div class="dm-label">Escalation Vector</div>
        <div class="dm-val" style="font-size:12.5px;color:${tm.color};">${escapeHTML(t?.vectorStatus || 'NOMINAL')}</div>
      </div>
      <div class="dm-card">
        <div class="dm-label">Source Credibility</div>
        <div class="dm-val" style="color:${credScore < 80 ? 'var(--sev-medium)' : 'var(--sev-low)'};">${credScore}/100</div>
      </div>
    </div>

    ${item.critical_infra ? `<div class="detail-callout red"><strong>CRITICAL INFRASTRUCTURE PROXIMITY:</strong> Event located approx <strong>${escapeHTML(String(item.critical_infra.proximityKm))} km</strong> from <u>${escapeHTML(item.critical_infra.name)}</u>. Potential for severe operational disruption.</div>` : ''}
    ${item.geopolitics ? `<div class="detail-callout"><strong>STRATEGIC GEOPOLITICAL CORRIDOR:</strong> Located approx <strong>${escapeHTML(String(item.geopolitics.proximityKm))} km</strong> from <u>${escapeHTML(item.geopolitics.corridorName)}</u>.</div>` : ''}
    ${item.historical_context ? `<div class="detail-callout amber"><strong>HISTORICAL CONTEXT (${escapeHTML(item.historical_context.regionName)}):</strong> ${escapeHTML(item.historical_context.summary || '')}</div>` : ''}
    ${item.cred && item.cred.score < 100 && item.cred.flags?.length ? `<div class="detail-callout amber"><strong>CREDIBILITY / BIAS FLAGS:</strong> ${escapeHTML(item.cred.flags.join(', '))}</div>` : ''}

    ${item.video ? `<div class="detail-media"><video controls muted loop src="${escapeHTML(item.video)}"></video></div>` : item.image ? `<div class="detail-media"><img src="${escapeHTML(item.image)}" alt="Extracted Intel Media" loading="lazy" /></div>` : ''}

    <div class="detail-body-box">${safeDesc || 'No extended transmission body provided.'}</div>

    ${item.entities.length ? `
      <div class="card">
        <div class="card-head" style="margin-bottom:8px;">
          <h3 class="card-title">Extracted Named Entities (${item.entities.length})</h3>
          <a class="btn btn-ghost btn-sm" href="./graph.html?focus=${encodeURIComponent(item.id)}">Visualize Network &rarr;</a>
        </div>
        <div class="entity-chips">
          ${item.entities.map((e) => `<a class="tag tag-brand" style="text-decoration:none;" href="./feed.html?q=${encodeURIComponent(e.n)}">${escapeHTML(e.n)}</a>`).join('')}
        </div>
      </div>
    ` : ''}
  `;

  host.querySelector('#det-pin')?.addEventListener('click', () => openPinToCaseModal(item));
  host.querySelector('#det-json')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(JSON.stringify(item, null, 2));
    toast('Transmission JSON copied to clipboard', 'ok');
  });
}

async function init() {
  await bootEnterprisePage({ pageId: 'feed', title: 'Intelligence Triage Desk', fullBleed: true });

  // Hydrate URL query parameters (?q=, ?cat=, ?focus=)
  const params = new URLSearchParams(location.search);
  if (params.get('q')) {
    filters.q = params.get('q');
    document.getElementById('f-search').value = filters.q;
  }
  if (params.get('cat')) filters.cat = params.get('cat').toUpperCase();
  const focusId = params.get('focus');

  // Filter Bindings
  document.getElementById('f-search').addEventListener('input', (e) => { filters.q = e.target.value; applyTriageFilters(); });
  document.getElementById('f-cat').addEventListener('change', (e) => { filters.cat = e.target.value; applyTriageFilters(); });
  document.getElementById('f-sort').addEventListener('change', (e) => { filters.sort = e.target.value; applyTriageFilters(); });
  document.getElementById('f-threat').addEventListener('input', (e) => {
    filters.minThreat = Number(e.target.value);
    document.getElementById('f-threat-val').textContent = String(filters.minThreat);
    applyTriageFilters();
  });
  document.getElementById('f-verified').addEventListener('change', (e) => { filters.verified = e.target.checked; applyTriageFilters(); });
  document.getElementById('f-strategic').addEventListener('change', (e) => { filters.strategic = e.target.checked; applyTriageFilters(); });

  document.getElementById('btn-f-reset').addEventListener('click', () => {
    filters.q = ''; filters.cat = 'all'; filters.sort = 'newest'; filters.minThreat = 0; filters.verified = false; filters.strategic = false;
    document.getElementById('f-search').value = '';
    document.getElementById('f-cat').value = 'all';
    document.getElementById('f-sort').value = 'newest';
    document.getElementById('f-threat').value = '0';
    document.getElementById('f-threat-val').textContent = '0';
    document.getElementById('f-verified').checked = false;
    document.getElementById('f-strategic').checked = false;
    applyTriageFilters();
  });

  // Bulk Exports
  document.getElementById('btn-f-csv').addEventListener('click', () => {
    if (!filtered.length) return toast('No filtered records to export', 'err');
    exportIntelCSV(filtered, 'Yuddhniti_Triage');
  });
  document.getElementById('btn-f-json').addEventListener('click', () => {
    if (!filtered.length) return toast('No filtered records to export', 'err');
    downloadFile(`Yuddhniti_Triage_${Date.now()}.json`, JSON.stringify(filtered, null, 2), 'application/json');
    toast(`Exported ${filtered.length} records to JSON`, 'ok');
  });
  document.getElementById('btn-f-stix').addEventListener('click', () => {
    if (!filtered.length) return toast('No filtered records to export', 'err');
    exportSTIXBundle(filtered, 'Yuddhniti_Triage_STIX21');
  });

  // Infinite Scroll
  const qList = document.getElementById('q-list');
  qList.addEventListener('scroll', () => {
    if (qList.scrollTop + qList.clientHeight >= qList.scrollHeight - 90) {
      if (renderLimit < filtered.length) {
        renderLimit += 80;
        renderQueue(false);
      }
    }
  });

  document.getElementById('btn-mob-back').addEventListener('click', () => {
    document.getElementById('triage-detail').classList.remove('mob-open');
  });

  // Analyst Keyboard Shortcuts (J/K navigate, P pin, M map, / focus search)
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === '/') {
      e.preventDefault();
      document.getElementById('f-search').focus();
    } else if (e.key.toLowerCase() === 'j') {
      selectIndex(Math.min(filtered.length - 1, activeIndex + 1));
    } else if (e.key.toLowerCase() === 'k') {
      selectIndex(Math.max(0, activeIndex - 1));
    } else if (e.key.toLowerCase() === 'p' && filtered[activeIndex]) {
      openPinToCaseModal(filtered[activeIndex]);
    } else if (e.key.toLowerCase() === 'm' && filtered[activeIndex]) {
      location.href = `./map.html?focus=${encodeURIComponent(filtered[activeIndex].id)}`;
    }
  });

  onData('intel:updated', () => {
    const currentId = filtered[activeIndex]?.id || focusId;
    populateCategories();
    applyTriageFilters(currentId);
  });

  populateCategories();
  applyTriageFilters(focusId);
}

init();