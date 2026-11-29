import {
  bootEnterprisePage,
  store,
  onData,
  escapeHTML,
  exportIntelCSV,
  toast
} from '../core/engine.js';

const charts = {};
let windowedData = [];

function filterByWindow(items, win) {
  if (win === 'all') return items;
  const ms = win === '24h' ? 86400000 : win === '72h' ? 259200000 : 604800000;
  const cutoff = Date.now() - ms;
  return items.filter((n) => n.time >= cutoff);
}

function makeChart(key, id, config) {
  const el = document.getElementById(id);
  if (!el || !window.Chart) return;
  if (charts[key]) charts[key].destroy();
  charts[key] = new Chart(el, config);
}

function renderAnalytics() {
  const win = document.getElementById('an-window')?.value || 'all';
  windowedData = filterByWindow(store.intel || [], win);
  const data = windowedData;

  const total = data.length;
  const crit = data.filter((n) => (n.threat_analysis?.score ?? 0) >= 75).length;
  const ver = data.filter((n) => n.corroborated).length;
  const scored = data.filter((n) => typeof n.threat_analysis?.score === 'number');
  const meanThreat = scored.length ? (scored.reduce((s, n) => s + n.threat_analysis.score, 0) / scored.length).toFixed(1) : '--';
  const sentItems = data.filter((n) => typeof n.threat_analysis?.sentiment === 'number');
  const meanSent = sentItems.length ? (sentItems.reduce((s, n) => s + n.threat_analysis.sentiment, 0) / sentItems.length).toFixed(2) : '--';
  const credItems = data.filter((n) => typeof n.cred?.score === 'number');
  const meanCred = credItems.length ? (credItems.reduce((s, n) => s + n.cred.score, 0) / credItems.length).toFixed(1) : '--';
  const srcCount = new Set(data.map((n) => n.source)).size;

  document.getElementById('an-total').textContent = total.toLocaleString();
  document.getElementById('an-sources').textContent = `${srcCount} distinct publishers`;
  document.getElementById('an-crit').textContent = crit.toLocaleString();
  document.getElementById('an-crit-pct').textContent = `${total ? ((crit / total) * 100).toFixed(1) : 0}% of volume`;
  document.getElementById('an-mean').textContent = String(meanThreat);
  document.getElementById('an-sent').textContent = `Mean sentiment: ${meanSent}`;
  document.getElementById('an-ver').textContent = `${total ? Math.round((ver / total) * 100) : 0}%`;
  document.getElementById('an-cred').textContent = `Mean credibility: ${meanCred}/100`;

  if (window.Chart) {
    Chart.defaults.color = '#94A3B8';
    Chart.defaults.borderColor = 'rgba(148,163,184,0.12)';
    Chart.defaults.font.family = "'JetBrains Mono', monospace";
    Chart.defaults.font.size = 11;

    // 1. Timeline Velocity
    const buckets = new Map();
    [...data].reverse().forEach((n) => {
      const d = new Date(n.time);
      const label = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:00`;
      if (!buckets.has(label)) buckets.set(label, { total: 0, crit: 0 });
      const b = buckets.get(label);
      b.total += 1;
      if ((n.threat_analysis?.score ?? 0) >= 75) b.crit += 1;
    });
    const tKeys = Array.from(buckets.keys()).slice(-30);
    makeChart('timeline', 'ch-timeline', {
      type: 'line',
      data: {
        labels: tKeys,
        datasets: [
          { label: 'All Events', data: tKeys.map((k) => buckets.get(k).total), borderColor: '#6366F1', backgroundColor: 'rgba(99,102,241,0.18)', fill: true, tension: 0.3 },
          { label: 'Critical (75+)', data: tKeys.map((k) => buckets.get(k).crit), borderColor: '#EF4444', backgroundColor: 'rgba(239,68,68,0.2)', fill: true, tension: 0.3 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });

    // 2. Threat Distribution Histogram
    const bins = [0, 0, 0, 0, 0];
    data.forEach((n) => {
      const s = n.threat_analysis?.score;
      if (typeof s !== 'number') return;
      if (s < 25) bins[0]++;
      else if (s < 45) bins[1]++;
      else if (s < 60) bins[2]++;
      else if (s < 75) bins[3]++;
      else bins[4]++;
    });
    makeChart('dist', 'ch-dist', {
      type: 'bar',
      data: {
        labels: ['0–24 Low', '25–44 Guarded', '45–59 Elevated', '60–74 High', '75–100 Critical'],
        datasets: [{ label: 'Events', data: bins, backgroundColor: ['#10B981', '#06B6D4', '#F59E0B', '#F97316', '#EF4444'], borderRadius: 5 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });

    // 3. Category Doughnut
    const cats = new Map();
    data.forEach((n) => cats.set(n.catLabel, (cats.get(n.catLabel) || 0) + 1));
    const topCats = Array.from(cats.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
    makeChart('cats', 'ch-cats', {
      type: 'doughnut',
      data: {
        labels: topCats.map(([k]) => k),
        datasets: [{ data: topCats.map(([, v]) => v), backgroundColor: ['#6366F1', '#EF4444', '#F59E0B', '#10B981', '#06B6D4', '#A855F7', '#EC4899', '#64748B'], borderWidth: 0 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    });

    // 4. Top Hotspots Stacked Bar
    const locs = new Map();
    data.forEach((n) => {
      const k = n.loc.n || 'Global';
      if (!locs.has(k)) locs.set(k, { total: 0, crit: 0 });
      const e = locs.get(k);
      e.total += 1;
      if ((n.threat_analysis?.score ?? 0) >= 75) e.crit += 1;
    });
    const topLocs = Array.from(locs.entries()).sort((a, b) => b[1].total - a[1].total).slice(0, 12);
    makeChart('hotspots', 'ch-hotspots', {
      type: 'bar',
      data: {
        labels: topLocs.map(([k]) => k),
        datasets: [
          { label: 'Standard', data: topLocs.map(([, v]) => v.total - v.crit), backgroundColor: '#6366F1', borderRadius: 4 },
          { label: 'Critical (75+)', data: topLocs.map(([, v]) => v.crit), backgroundColor: '#EF4444', borderRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { x: { stacked: true }, y: { stacked: true } }
      }
    });
  }

  renderSourceMatrix(data);
}

function renderSourceMatrix(data) {
  const q = (document.getElementById('an-src-filter')?.value || '').trim().toLowerCase();
  const map = new Map();

  data.forEach((n) => {
    const k = n.source || 'Unknown';
    if (!map.has(k)) map.set(k, { source: k, count: 0, ver: 0, crit: 0, threatSum: 0, threatN: 0, credSum: 0, credN: 0 });
    const s = map.get(k);
    s.count += 1;
    if (n.corroborated) s.ver += 1;
    if ((n.threat_analysis?.score ?? 0) >= 75) s.crit += 1;
    if (typeof n.threat_analysis?.score === 'number') { s.threatSum += n.threat_analysis.score; s.threatN += 1; }
    if (typeof n.cred?.score === 'number') { s.credSum += n.cred.score; s.credN += 1; }
  });

  const rows = Array.from(map.values())
    .filter((r) => !q || r.source.toLowerCase().includes(q))
    .sort((a, b) => b.count - a.count)
    .slice(0, 60);

  const tbody = document.getElementById('an-matrix-body');
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-box">No publishers matched.</td></tr>';
    return;
  }

  tbody.innerHTML = rows.map((r) => {
    const verPct = Math.round((r.ver / r.count) * 100);
    const avgT = r.threatN ? (r.threatSum / r.threatN).toFixed(1) : '--';
    const avgC = r.credN ? Math.round(r.credSum / r.credN) : 100;
    const cColor = avgC >= 85 ? 'var(--sev-low)' : avgC >= 65 ? 'var(--sev-medium)' : 'var(--sev-critical)';
    return `
      <tr>
        <td style="font-weight:700;">${escapeHTML(r.source)}</td>
        <td class="mono">${r.count}</td>
        <td class="mono">${verPct}% (${r.ver})</td>
        <td class="mono" style="color:${r.crit ? 'var(--sev-critical)' : 'var(--text-muted)'};">${r.crit}</td>
        <td class="mono">${avgT}</td>
        <td class="mono">
          <span class="meter-bar"><span class="meter-fill" style="width:${avgC}%;background:${cColor};"></span></span>${avgC}
        </td>
        <td><a class="btn btn-sm" href="./feed.html?q=${encodeURIComponent(r.source)}">Filter Feed</a></td>
      </tr>
    `;
  }).join('');
}

async function init() {
  await bootEnterprisePage({ pageId: 'analytics', title: 'Threat Intelligence Analytics' });

  document.getElementById('an-window').addEventListener('change', renderAnalytics);
  document.getElementById('an-src-filter').addEventListener('input', () => renderSourceMatrix(windowedData));
  document.getElementById('btn-an-print').addEventListener('click', () => window.print());
  document.getElementById('btn-an-csv').addEventListener('click', () => {
    if (!windowedData.length) return toast('No dataset loaded', 'err');
    exportIntelCSV(windowedData, 'Yuddhniti_Analytics');
  });

  onData('intel:updated', renderAnalytics);
  renderAnalytics();
}

init();