import { KEYS } from '../core/db.js';
import {
  bootEnterprisePage,
  queryD1Archive,
  escapeHTML,
  stripHTML,
  openPinToCaseModal,
  downloadFile,
  toast
} from '../core/engine.js';

let currentRows = [];

function getHistory() {
  try { return JSON.parse(localStorage.getItem(KEYS.archiveHistory) || '[]'); } catch { return []; }
}

function pushHistory(term) {
  const list = [term, ...getHistory().filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 10);
  localStorage.setItem(KEYS.archiveHistory, JSON.stringify(list));
  renderHistory();
}

function renderHistory() {
  const host = document.getElementById('v-history');
  const list = getHistory();
  if (!list.length) {
    host.innerHTML = '';
    return;
  }
  host.innerHTML = '<span class="mono muted" style="font-size:10.5px;">RECENT:</span>' +
    list.map((t) => `<button class="btn btn-sm" data-hq="${escapeHTML(t)}">${escapeHTML(t)}</button>`).join('');
  host.querySelectorAll('[data-hq]').forEach((b) => {
    b.addEventListener('click', () => {
      document.getElementById('v-input').value = b.dataset.hq;
      runSearch();
    });
  });
}

async function runSearch() {
  const input = document.getElementById('v-input');
  const btn = document.getElementById('btn-v-search');
  const status = document.getElementById('v-status');
  const grid = document.getElementById('v-results');

  const term = input.value.trim();
  if (term.length < 2) return toast('Enter at least 2 characters to query D1', 'err');

  btn.disabled = true;
  btn.textContent = 'Querying...';
  status.textContent = `Querying Cloudflare D1 database for "${term}"...`;
  grid.innerHTML = '';

  try {
    const limit = document.getElementById('v-limit').value;
    currentRows = await queryD1Archive(term, limit);
    pushHistory(term);
    status.textContent = `Retrieved ${currentRows.length} archived record(s) for "${term}".`;

    if (!currentRows.length) {
      grid.innerHTML = '<div class="card empty-box" style="grid-column:1/-1;">No archived records found matching that query.</div>';
      return;
    }

    const frag = document.createDocumentFragment();
    currentRows.forEach((r, idx) => {
      const ts = Number(r.time) || Date.now();
      const dt = new Date(ts).toLocaleString();
      const cleanDesc = stripHTML(r.desc || '');

      const card = document.createElement('article');
      card.className = 'vault-card';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span class="tag tag-brand">${escapeHTML(r.location_name || 'Global')}</span>
          <span class="mono muted" style="font-size:10.5px;">${escapeHTML(dt)}</span>
        </div>
        <a class="vault-title" href="${escapeHTML(r.link || '#')}" target="_blank" rel="noopener noreferrer">${escapeHTML(r.title || 'Untitled Record')}</a>
        <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.5;flex:1;">${escapeHTML(cleanDesc.slice(0, 260))}${cleanDesc.length > 260 ? '...' : ''}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:6px;border-top:1px solid var(--border-subtle);">
          <span class="mono muted" style="font-size:11px;">${escapeHTML(r.source || 'Unknown')}</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm btn-primary" data-pin="${idx}">Pin to Case</button>
            <a class="btn btn-sm" href="${escapeHTML(r.link || '#')}" target="_blank" rel="noopener noreferrer">Open &nearr;</a>
          </div>
        </div>
      `;

      card.querySelector('[data-pin]')?.addEventListener('click', () => {
        openPinToCaseModal({
          id: String(r.id || `D1-${ts}-${idx}`),
          title: r.title || 'Archived Record',
          source: r.source || 'D1 Archive',
          time: ts,
          displayDate: dt,
          loc: { n: r.location_name || 'Global', lat: Number(r.lat) || 0, lng: Number(r.lng) || 0 },
          catLabel: 'D1 ARCHIVE',
          threat_analysis: null,
          link: r.link || '#',
          desc: r.desc || ''
        });
      });

      frag.appendChild(card);
    });
    grid.appendChild(frag);
  } catch (err) {
    console.error(err);
    status.textContent = 'Query failed — Cloudflare D1 Worker endpoint did not respond.';
    toast('D1 Archive query failed', 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Query D1 Vault';
  }
}

async function init() {
  await bootEnterprisePage({ pageId: 'archive', title: 'Cloudflare D1 Historical Vault' });
  renderHistory();

  document.getElementById('btn-v-search').addEventListener('click', runSearch);
  document.getElementById('v-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') runSearch(); });

  document.getElementById('btn-v-csv').addEventListener('click', () => {
    if (!currentRows.length) return toast('No query results to export', 'err');
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      ['Time', 'Location', 'Title', 'Source', 'URL'].map(esc).join(','),
      ...currentRows.map((r) => [new Date(Number(r.time || 0)).toISOString(), r.location_name, r.title, r.source, r.link].map(esc).join(','))
    ].join('\n');
    downloadFile(`Yuddhniti_D1_Vault_${Date.now()}.csv`, csv, 'text/csv;charset=utf-8');
    toast(`Exported ${currentRows.length} D1 records to CSV`, 'ok');
  });

  document.getElementById('btn-v-json').addEventListener('click', () => {
    if (!currentRows.length) return toast('No query results to export', 'err');
    downloadFile(`Yuddhniti_D1_Vault_${Date.now()}.json`, JSON.stringify(currentRows, null, 2), 'application/json');
    toast(`Exported ${currentRows.length} D1 records to JSON`, 'ok');
  });

  const qParam = new URLSearchParams(location.search).get('q');
  if (qParam) {
    document.getElementById('v-input').value = qParam;
    runSearch();
  }
}

init();