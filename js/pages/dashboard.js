import { getCases, getAlerts, createCase } from '../core/db.js';
import {
  bootEnterprisePage,
  store,
  onData,
  escapeHTML,
  threatMeta,
  formatTimeAgo,
  openPinToCaseModal,
  exportIntelCSV,
  exportSTIXBundle,
  updateSidebarBadges,
  toast
} from '../core/engine.js';

let wireMode = 'priority';

function computeGlobalThreatIndex(intel) {
  if (!intel.length) return { score: 0, posture: 'STANDBY', cls: 'tag-neutral', color: '#64748B' };
  const recent = intel.slice(0, 180);
  const scored = recent.filter((n) => typeof n.threat_analysis?.score === 'number');
  const avg = scored.length ? scored.reduce((s, n) => s + n.threat_analysis.score, 0) / scored.length : 30;
  const critCount = recent.filter((n) => (n.threat_analysis?.score ?? 0) >= 75).length;
  const infraCount = recent.filter((n) => n.critical_infra).length;

  const raw = Math.round(Math.min(100, avg * 0.72 + Math.min(25, critCount * 1.4) + Math.min(10, infraCount * 1.5)));
  if (raw >= 75) return { score: raw, posture: 'SEVERE POSTURE', cls: 'tag-critical', color: '#EF4444' };
  if (raw >= 58) return { score: raw, posture: 'HIGH ALERT', cls: 'tag-high', color: '#F97316' };
  if (raw >= 42) return { score: raw, posture: 'ELEVATED WATCH', cls: 'tag-medium', color: '#F59E0B' };
  return { score: raw, posture: 'GUARDED', cls: 'tag-low', color: '#10B981' };
}

function renderDashboard() {
  const intel = store.intel || [];
  const alerts = getAlerts();
  const cases = getCases();

  // Subtitle
  const sub = document.getElementById('dash-subtitle');
  if (sub) {
    sub.textContent = intel.length
      ? `Monitoring ${intel.length.toLocaleString()} localized intelligence records synced from Cloudflare.`
      : 'Waiting for Cloudflare intelligence snapshot...';
  }

  // Global Threat Index Gauge
  const gti = computeGlobalThreatIndex(intel);
  const arc = document.getElementById('gti-arc');
  if (arc) {
    const arcLen = 251.3;
    arc.style.strokeDashoffset = String(arcLen - (arcLen * gti.score) / 100);
    arc.style.stroke = gti.color;
  }
  document.getElementById('gti-score').textContent = intel.length ? String(gti.score) : '--';
  document.getElementById('gti-score').style.color = gti.color;

  const badge = document.getElementById('gti-posture-badge');
  badge.className = `tag ${gti.cls}`;
  badge.textContent = gti.posture;

  document.getElementById('gti-updated').textContent = store.lastSyncAt
    ? `Snapshot updated ${store.lastSyncAt.toLocaleTimeString()}`
    : 'No local snapshot yet';

  // KPI Metrics
  const last24h = intel.filter((n) => Date.now() - n.time <= 86400000).length;
  const criticalItems = intel.filter((n) => (n.threat_analysis?.score ?? 0) >= 75);
  const infraItems = intel.filter((n) => n.critical_infra);
  const corridorItems = intel.filter((n) => n.geopolitics);
  const verifiedItems = intel.filter((n) => n.corroborated);
  const verifiedPct = intel.length ? Math.round((verifiedItems.length / intel.length) * 100) : 0;
  const unreadAlerts = alerts.filter((a) => !a.read).length;
  const activeCases = cases.filter((c) => c.status !== 'CLOSED').length;

  document.getElementById('kpi-total').textContent = intel.length.toLocaleString();
  document.getElementById('kpi-velocity').textContent = `${last24h.toLocaleString()} events in last 24h`;
  document.getElementById('kpi-critical').textContent = criticalItems.length.toLocaleString();
  document.getElementById('kpi-infra').textContent = `${infraItems.length} infra · ${corridorItems.length} corridor overlaps`;
  document.getElementById('kpi-verified').textContent = verifiedItems.length.toLocaleString();
  document.getElementById('kpi-verified-pct').textContent = `${verifiedPct}% multi-source corroborated`;
  document.getElementById('kpi-ops').textContent = `${unreadAlerts} / ${activeCases}`;

  // Hero highlights
  const hl = document.getElementById('gti-highlights');
  hl.innerHTML = `
    <span class="tag tag-critical">${criticalItems.length} Critical Events</span>
    <span class="tag tag-cyan">${corridorItems.length} Strategic Corridors</span>
    <span class="tag tag-low">${verifiedItems.length} Corroborated Reports</span>
    <span class="tag tag-neutral">${new Set(intel.map((n) => n.source)).size} Distinct Sources</span>
  `;

  // Category Pills
  const catCounts = new Map();
  intel.forEach((n) => catCounts.set(n.catLabel, (catCounts.get(n.catLabel) || 0) + 1));
  const sortedCats = Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1]);
  const catWrap = document.getElementById('dash-categories');
  catWrap.innerHTML = sortedCats.length
    ? sortedCats.map(([cat, cnt]) => `<a class="cat-pill" href="./feed.html?cat=${encodeURIComponent(cat)}">${escapeHTML(cat)} <span>${cnt}</span></a>`).join('')
    : '<div class="muted mono">No categories available yet.</div>';

  renderPriorityWire(intel);
  renderHotspots(intel);
  renderRecentAlerts(alerts);
  renderActiveCases(cases);
}

function renderPriorityWire(intel) {
  const wrap = document.getElementById('dash-wire');
  let list = [...intel];

  if (wireMode === 'critical') {
    list = list.filter((n) => (n.threat_analysis?.score ?? 0) >= 75);
  } else if (wireMode === 'strategic') {
    list = list.filter((n) => n.critical_infra || n.geopolitics);
  } else if (wireMode === 'verified') {
    list = list.filter((n) => n.corroborated);
  } else {
    // Priority: blend recent critical/strategic items first
    list.sort((a, b) => {
      const aScore = (a.threat_analysis?.score ?? 30) + (a.critical_infra ? 20 : 0) + (a.corroborated ? 10 : 0);
      const bScore = (b.threat_analysis?.score ?? 30) + (b.critical_infra ? 20 : 0) + (b.corroborated ? 10 : 0);
      return bScore - aScore || b.time - a.time;
    });
  }

  const top = list.slice(0, 12);
  if (!top.length) {
    wrap.innerHTML = '<div class="empty-box">No transmissions match this priority filter.</div>';
    return;
  }

  wrap.innerHTML = '';
  top.forEach((item) => {
    const score = item.threat_analysis?.score;
    const tm = threatMeta(score);
    const sevCls = score >= 75 ? 'sev-crit' : score >= 60 ? 'sev-high' : score >= 45 ? 'sev-med' : 'sev-low';

    const el = document.createElement('article');
    el.className = `wire-item ${sevCls}`;
    el.innerHTML = `
      <div class="wire-top">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="tag ${tm.cls}">${score != null ? `${tm.level} ${score}` : item.catLabel}</span>
          ${item.corroborated ? '<span class="tag tag-low">VERIFIED</span>' : ''}
          ${item.critical_infra ? '<span class="tag tag-critical">INFRA</span>' : ''}
          ${item.geopolitics ? '<span class="tag tag-cyan">CORRIDOR</span>' : ''}
        </div>
        <span class="mono muted" style="font-size:10.5px;">${escapeHTML(formatTimeAgo(item.time))}</span>
      </div>
      <h4 class="wire-title">${escapeHTML(item.title)}</h4>
      <div class="wire-foot">
        <span class="mono muted" style="font-size:11px;">${escapeHTML(item.source)} · <strong style="color:var(--text-primary);">${escapeHTML(item.loc.n)}</strong></span>
        <div class="wire-actions">
          <a class="btn btn-sm" href="./map.html?focus=${encodeURIComponent(item.id)}">Locate on Map</a>
          <button class="btn btn-sm" data-pin="${escapeHTML(item.id)}">Pin to Case</button>
          <a class="btn btn-ghost btn-sm" href="${escapeHTML(item.link)}" target="_blank" rel="noopener noreferrer">Source &nearr;</a>
        </div>
      </div>
    `;
    el.querySelector('[data-pin]')?.addEventListener('click', () => openPinToCaseModal(item));
    wrap.appendChild(el);
  });
}

function renderHotspots(intel) {
  const wrap = document.getElementById('dash-hotspots');
  const map = new Map();
  intel.forEach((n) => {
    const k = n.loc.n || 'Global';
    if (!map.has(k)) map.set(k, { name: k, count: 0, maxThreat: 0 });
    const entry = map.get(k);
    entry.count += 1;
    entry.maxThreat = Math.max(entry.maxThreat, n.threat_analysis?.score ?? 0);
  });

  const top = Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 7);
  if (!top.length) {
    wrap.innerHTML = '<div class="empty-box">No hotspot data available.</div>';
    return;
  }

  const maxCount = top[0].count || 1;
  wrap.innerHTML = top.map((h) => `
    <a href="./feed.html?q=${encodeURIComponent(h.name)}" style="text-decoration:none;color:inherit;display:block;" class="hotspot-row">
      <div class="hotspot-meta">
        <span style="font-weight:600;">${escapeHTML(h.name)}</span>
        <span class="mono muted" style="font-size:11px;">${h.count} events${h.maxThreat >= 75 ? ' · <strong style="color:#EF4444;">CRIT</strong>' : ''}</span>
      </div>
      <div class="hotspot-bar-bg">
        <div class="hotspot-bar-fill" style="width:${Math.max(8, Math.round((h.count / maxCount) * 100))}%;"></div>
      </div>
    </a>
  `).join('');
}

function renderRecentAlerts(alerts) {
  const wrap = document.getElementById('dash-alerts');
  const top = alerts.slice(0, 4);
  if (!top.length) {
    wrap.innerHTML = '<div class="muted mono" style="font-size:11.5px;padding:8px 0;">No watchlist alerts triggered yet. Configure rules in Watchlists &amp; Alerts.</div>';
    return;
  }
  wrap.innerHTML = top.map((a) => `
    <a class="mini-row" href="./map.html?focus=${encodeURIComponent(a.intelId)}">
      <div style="min-width:0;">
        <div style="font-size:12px;font-weight:600;">${escapeHTML(a.title)}</div>
        <div class="mono muted" style="font-size:10.5px;margin-top:2px;">Rule: ${escapeHTML(a.ruleName)} · ${escapeHTML(a.location)}</div>
      </div>
      <span class="tag ${a.read ? 'tag-neutral' : 'tag-critical'}">${a.read ? 'READ' : 'NEW'}</span>
    </a>
  `).join('');
}

function renderActiveCases(cases) {
  const wrap = document.getElementById('dash-cases');
  const open = cases.filter((c) => c.status !== 'CLOSED').slice(0, 4);
  if (!open.length) {
    wrap.innerHTML = '<div class="muted mono" style="font-size:11.5px;padding:8px 0;">No active investigations. Click "+ New Case" to start one.</div>';
    return;
  }
  wrap.innerHTML = open.map((c) => `
    <a class="mini-row" href="./cases.html?id=${encodeURIComponent(c.id)}">
      <div style="min-width:0;">
        <div style="font-size:12.5px;font-weight:700;">${escapeHTML(c.title)}</div>
        <div class="mono muted" style="font-size:10.5px;margin-top:2px;">${escapeHTML(c.id)} · ${c.items.length} pinned · ${c.notes.length} notes</div>
      </div>
      <span class="tag ${c.priority === 'P1' ? 'tag-critical' : 'tag-brand'}">${escapeHTML(c.priority)}</span>
    </a>
  `).join('');
}

async function init() {
  await bootEnterprisePage({ pageId: 'dashboard', title: 'Executive Briefing' });

  document.querySelectorAll('#wire-tabs .wire-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      wireMode = btn.dataset.mode;
      document.querySelectorAll('#wire-tabs .wire-tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderPriorityWire(store.intel);
    });
  });

  document.getElementById('btn-dash-csv')?.addEventListener('click', () => {
    if (!store.intel.length) return toast('No local intelligence loaded yet', 'err');
    exportIntelCSV(store.intel, 'Yuddhniti_Executive_Brief');
  });

  document.getElementById('btn-dash-stix')?.addEventListener('click', () => {
    if (!store.intel.length) return toast('No local intelligence loaded yet', 'err');
    exportSTIXBundle(store.intel.slice(0, 200), 'Yuddhniti_STIX21');
  });

  document.getElementById('btn-dash-new-case')?.addEventListener('click', () => {
    const title = prompt('Enter new Investigation Casefile title:');
    if (!title || !title.trim()) return;
    const created = createCase({ title });
    updateSidebarBadges();
    renderActiveCases(getCases());
    toast(`Created investigation ${created.id}`, 'ok');
  });

  onData('intel:updated', renderDashboard);
  renderDashboard();
}

init();