import { getCases, saveCases, createCase } from '../core/db.js';
import {
  bootEnterprisePage,
  normalizeWorkerUrl,
  escapeHTML,
  stripHTML,
  threatMeta,
  downloadFile,
  exportSTIXBundle,
  updateSidebarBadges,
  toast
} from '../core/engine.js';
import { generateNeuralSummary } from '../core/neuralAI.js';

let activeCaseId = null;

function getActiveCase() {
  return getCases().find((c) => c.id === activeCaseId) || null;
}

function updateActiveCase(mutator) {
  const list = getCases();
  const idx = list.findIndex((c) => c.id === activeCaseId);
  if (idx < 0) return;
  mutator(list[idx]);
  list[idx].updatedAt = Date.now();
  saveCases(list);
  updateSidebarBadges();
  renderCaseList();
  renderWorkspace();
}

function renderCaseList() {
  const all = getCases();
  const q = (document.getElementById('case-search')?.value || '').trim().toLowerCase();
  const statusF = document.getElementById('case-status-filter')?.value || 'ALL';

  document.getElementById('cases-total').textContent = String(all.length);

  const filtered = all.filter((c) => {
    if (statusF !== 'ALL' && c.status !== statusF) return false;
    if (q && !`${c.title} ${c.id} ${c.summary} ${c.lead}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const host = document.getElementById('case-list');
  if (!filtered.length) {
    host.innerHTML = '<div class="empty-box">No casefiles found.</div>';
    return;
  }

  host.innerHTML = '';
  filtered.forEach((c) => {
    const row = document.createElement('div');
    row.className = `case-row ${c.id === activeCaseId ? 'active' : ''}`;
    const pCls = c.priority === 'P1' ? 'tag-critical' : c.priority === 'P2' ? 'tag-high' : 'tag-brand';
    const sCls = c.status === 'ACTIVE' ? 'tag-low' : c.status === 'REVIEW' ? 'tag-medium' : 'tag-neutral';
    row.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <span class="mono muted" style="font-size:10px;">${escapeHTML(c.id)}</span>
        <div style="display:flex;gap:4px;">
          <span class="tag ${pCls}">${escapeHTML(c.priority)}</span>
          <span class="tag ${sCls}">${escapeHTML(c.status)}</span>
        </div>
      </div>
      <div style="font-weight:700;font-size:13px;">${escapeHTML(c.title)}</div>
      <div class="mono muted" style="font-size:10.5px;">${c.items.length} evidence · ${c.iocs.length} IOCs · ${c.notes.length} notes</div>
    `;
    row.addEventListener('click', () => {
      activeCaseId = c.id;
      renderCaseList();
      renderWorkspace();
    });
    host.appendChild(row);
  });
}

function renderWorkspace() {
  const host = document.getElementById('case-workspace');
  const c = getActiveCase();

  if (!c) {
    host.innerHTML = '<div class="card empty-box">Select an investigation casefile from the left directory or create a new one.</div>';
    return;
  }

  host.innerHTML = `
    <!-- CASE HEADER & METADATA -->
    <div class="card">
      <div class="card-head" style="flex-wrap:wrap;">
        <div>
          <span class="mono" style="font-size:11px;color:var(--brand);font-weight:700;">${escapeHTML(c.id)}</span>
          <span class="mono muted" style="font-size:11px;margin-left:10px;">Updated ${new Date(c.updatedAt).toLocaleString()}</span>
        </div>
        <div class="page-actions no-print">
          <button id="btn-case-ai-brief" class="btn btn-sm" title="Generate Executive Brief via Gemini / Cloudflare Workers AI (with offline fallback)">AI Auto-Brief</button>
          <button id="btn-case-print" class="btn btn-sm btn-primary">Print / Save PDF Report</button>
          <button id="btn-case-stix" class="btn btn-sm">Export STIX 2.1</button>
          <button id="btn-case-json" class="btn btn-sm">Export JSON</button>
          <button id="btn-case-delete" class="btn btn-sm btn-danger">Delete</button>
        </div>
      </div>

      <div class="meta-edit-grid">
        <div class="form-group">
          <label>Casefile Title</label>
          <input id="edit-title" class="input" value="${escapeHTML(c.title)}" />
        </div>
        <div class="form-group">
          <label>Priority</label>
          <select id="edit-priority" class="select">
            <option value="P1" ${c.priority === 'P1' ? 'selected' : ''}>P1 Crit</option>
            <option value="P2" ${c.priority === 'P2' ? 'selected' : ''}>P2 High</option>
            <option value="P3" ${c.priority === 'P3' ? 'selected' : ''}>P3 Norm</option>
          </select>
        </div>
        <div class="form-group">
          <label>Status</label>
          <select id="edit-status" class="select">
            <option value="ACTIVE" ${c.status === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
            <option value="REVIEW" ${c.status === 'REVIEW' ? 'selected' : ''}>REVIEW</option>
            <option value="CLOSED" ${c.status === 'CLOSED' ? 'selected' : ''}>CLOSED</option>
          </select>
        </div>
        <div class="form-group">
          <label>Lead Analyst</label>
          <input id="edit-lead" class="input" value="${escapeHTML(c.lead || '')}" />
        </div>
      </div>

      <div class="form-group" style="margin-top:12px;">
        <label>Executive Assessment &amp; Summary</label>
        <textarea id="edit-summary" class="textarea" style="min-height:140px;" placeholder="Write analytical findings, key judgments, or click AI Auto-Brief to synthesize from pinned evidence...">${escapeHTML(c.summary || '')}</textarea>
      </div>

      <div class="no-print" style="margin-top:10px;display:flex;justify-content:flex-end;">
        <button id="btn-save-meta" class="btn btn-primary btn-sm">Save Case Metadata</button>
      </div>
    </div>

    <!-- INDICATORS OF COMPROMISE (IOCs) & ENTITIES -->
    <div class="card">
      <div class="card-head">
        <h3 class="card-title">Indicators of Compromise (IOCs) &amp; Tracked Entities (${c.iocs.length})</h3>
      </div>
      <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;">
        <select id="ioc-type" class="select" style="width:130px;">
          <option value="ACTOR">Actor / Org</option>
          <option value="LOCATION">Location</option>
          <option value="DOMAIN">Domain</option>
          <option value="IP">IP Address</option>
          <option value="HASH">File Hash</option>
          <option value="HANDLE">Social Handle</option>
        </select>
        <input id="ioc-val" class="input" style="flex:1;min-width:180px;" placeholder="Add entity, IP, domain, SHA256, or actor..." />
        <button id="btn-add-ioc" class="btn btn-primary">Add IOC</button>
      </div>
      <div class="ioc-list">
        ${c.iocs.length ? c.iocs.map((ioc, i) => `
          <span class="ioc-chip">
            <span class="tag tag-brand">${escapeHTML(ioc.type)}</span>
            <span>${escapeHTML(ioc.value)}</span>
            <button class="no-print" data-del-ioc="${i}" title="Remove IOC">&times;</button>
          </span>
        `).join('') : '<div class="muted mono" style="font-size:11.5px;margin-top:4px;">No IOCs attached yet.</div>'}
      </div>
    </div>

    <!-- PINNED INTELLIGENCE EVIDENCE -->
    <div class="card">
      <div class="card-head">
        <h3 class="card-title">Pinned Intelligence Transmissions (${c.items.length})</h3>
        <a class="btn btn-ghost btn-sm no-print" href="./feed.html">Browse Triage Desk to Pin &rarr;</a>
      </div>
      <div>
        ${c.items.length ? c.items.map((it, idx) => {
          const tm = threatMeta(it.threat);
          return `
            <div class="evidence-item">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div style="display:flex;gap:6px;align-items:center;">
                  <span class="tag ${tm.cls}">${it.threat != null ? `RISK ${it.threat}` : escapeHTML(it.catLabel || 'INTEL')}</span>
                  <span class="tag tag-brand">${escapeHTML(it.loc?.n || 'Global')}</span>
                </div>
                <span class="mono muted" style="font-size:10.5px;">${escapeHTML(it.displayDate || '')}</span>
              </div>
              <div style="font-weight:700;font-size:13.5px;">${escapeHTML(it.title)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="mono muted" style="font-size:11px;">Source: ${escapeHTML(it.source)}</span>
                <div class="no-print" style="display:flex;gap:6px;">
                  <a class="btn btn-sm" href="./map.html?focus=${encodeURIComponent(it.id)}">Locate on Map</a>
                  <a class="btn btn-sm" href="${escapeHTML(it.link)}" target="_blank" rel="noopener noreferrer">Source &nearr;</a>
                  <button class="btn btn-sm btn-danger" data-del-ev="${idx}">Unpin</button>
                </div>
              </div>
            </div>
          `;
        }).join('') : '<div class="empty-box">No transmissions pinned yet. Use "Pin to Case" from Executive Briefing, Map, Triage Desk, or D1 Vault.</div>'}
      </div>
    </div>

    <!-- ANALYST LOG & BRIEFING NOTES -->
    <div class="card">
      <div class="card-head">
        <h3 class="card-title">Analyst Investigation Log (${c.notes.length})</h3>
      </div>
      <div class="no-print" style="display:flex;gap:8px;margin-bottom:12px;">
        <input id="note-input" class="input" placeholder="Log an analytical observation, verification result, or collection task..." />
        <button id="btn-add-note" class="btn btn-primary">Log Note</button>
      </div>
      <div>
        ${c.notes.length ? c.notes.map((n, idx) => `
          <div class="note-item">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <span class="mono muted" style="font-size:10.5px;">${new Date(n.at).toLocaleString()} · ${escapeHTML(n.author || 'Analyst')}</span>
              <button class="btn btn-ghost btn-sm no-print" data-del-note="${idx}">&times;</button>
            </div>
            <div style="font-size:13px;white-space:pre-wrap;">${escapeHTML(n.text)}</div>
          </div>
        `).join('') : '<div class="muted mono" style="font-size:11.5px;">No analyst notes recorded yet.</div>'}
      </div>
    </div>
  `;

  // Priority 1: Instant Worker /ai-brief (Gemini 4 Hydrogen -> Gemini 3.5 Flash-Lite -> CF Workers AI)
  // Priority 2: Automatic Local Browser Fallback if Worker AI is offline
  host.querySelector('#btn-case-ai-brief')?.addEventListener('click', async (ev) => {
    if (!c.items.length && !c.notes.length) {
      return toast('Pin at least 1 intel report or log a note first', 'err');
    }
    const btn = ev.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Synthesizing (AI)...';

    try {
      const workerBriefUrl = `${normalizeWorkerUrl()}ai-brief`;
      const res = await fetch(workerBriefUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: c.title, items: c.items, notes: c.notes })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.summary) {
          updateActiveCase((item) => { item.summary = data.summary; });
          toast(`Executive brief generated via ${data.provider || 'Worker AI'}`, 'ok');
          return;
        }
      }
      throw new Error('Worker AI brief unavailable — falling back to local model');
    } catch {
      try {
        const corpus = [
          ...c.items.map((x) => `${x.title}. ${stripHTML(x.desc || '').slice(0, 260)}`),
          ...c.notes.map((n) => n.text)
        ].join('\n');
        const summary = await generateNeuralSummary(corpus, (msg) => { btn.textContent = msg.slice(0, 22); });
        if (summary) {
          updateActiveCase((item) => { item.summary = summary; });
          toast('Executive brief generated via local offline engine', 'ok');
        }
      } catch (err2) {
        toast(`AI Brief failed: ${err2.message}`, 'err');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'AI Auto-Brief';
    }
  });

  host.querySelector('#btn-save-meta')?.addEventListener('click', () => {
    updateActiveCase((item) => {
      item.title = host.querySelector('#edit-title').value.trim() || item.title;
      item.priority = host.querySelector('#edit-priority').value;
      item.status = host.querySelector('#edit-status').value;
      item.lead = host.querySelector('#edit-lead').value.trim();
      item.summary = host.querySelector('#edit-summary').value;
    });
    toast('Casefile metadata saved', 'ok');
  });

  host.querySelector('#btn-case-print')?.addEventListener('click', () => window.print());

  host.querySelector('#btn-case-json')?.addEventListener('click', () => {
    downloadFile(`${c.id}.json`, JSON.stringify(c, null, 2), 'application/json');
    toast(`Exported ${c.id}.json`, 'ok');
  });

  host.querySelector('#btn-case-stix')?.addEventListener('click', () => {
    if (!c.items.length) return toast('Pin at least one intel item to export STIX 2.1', 'err');
    const mapped = c.items.map((x) => ({
      ...x,
      threat_analysis: x.threat != null ? { score: x.threat } : null,
      cred: { score: 80 }
    }));
    exportSTIXBundle(mapped, c.id);
  });

  host.querySelector('#btn-case-delete')?.addEventListener('click', () => {
    if (!confirm(`Delete casefile "${c.title}" permanently?`)) return;
    const next = getCases().filter((x) => x.id !== c.id);
    saveCases(next);
    activeCaseId = next[0]?.id || null;
    updateSidebarBadges();
    renderCaseList();
    renderWorkspace();
    toast('Casefile deleted', 'ok');
  });

  const addIoc = () => {
    const type = host.querySelector('#ioc-type').value;
    const val = host.querySelector('#ioc-val').value.trim();
    if (!val) return;
    updateActiveCase((item) => item.iocs.push({ type, value: val, at: Date.now() }));
  };
  host.querySelector('#btn-add-ioc')?.addEventListener('click', addIoc);
  host.querySelector('#ioc-val')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addIoc(); });
  host.querySelectorAll('[data-del-ioc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delIoc);
      updateActiveCase((item) => item.iocs.splice(idx, 1));
    });
  });

  host.querySelectorAll('[data-del-ev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delEv);
      updateActiveCase((item) => item.items.splice(idx, 1));
    });
  });

  const addNote = () => {
    const text = host.querySelector('#note-input').value.trim();
    if (!text) return;
    updateActiveCase((item) => item.notes.unshift({ text, author: item.lead || 'Analyst', at: Date.now() }));
  };
  host.querySelector('#btn-add-note')?.addEventListener('click', addNote);
  host.querySelector('#note-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addNote(); });
  host.querySelectorAll('[data-del-note]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delNote);
      updateActiveCase((item) => item.notes.splice(idx, 1));
    });
  });
}

async function init() {
  await bootEnterprisePage({ pageId: 'cases', title: 'Investigation Case Management' });

  const cases = getCases();
  const paramId = new URLSearchParams(location.search).get('id');
  activeCaseId = (paramId && cases.some((c) => c.id === paramId)) ? paramId : (cases[0]?.id || null);

  const modal = document.getElementById('new-case-modal');
  const openModal = () => { modal?.classList.remove('hidden'); document.getElementById('nc-title')?.focus(); };
  const closeModal = () => modal?.classList.add('hidden');

  document.getElementById('btn-new-case')?.addEventListener('click', openModal);
  document.getElementById('nc-close')?.addEventListener('click', closeModal);
  document.getElementById('nc-cancel')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  document.getElementById('nc-submit')?.addEventListener('click', () => {
    const title = document.getElementById('nc-title').value.trim();
    if (!title) return toast('Enter an investigation title', 'err');
    const created = createCase({
      title,
      priority: document.getElementById('nc-priority').value,
      lead: document.getElementById('nc-lead').value.trim() || 'Analyst',
      summary: document.getElementById('nc-summary').value.trim()
    });
    document.getElementById('nc-title').value = '';
    document.getElementById('nc-summary').value = '';
    closeModal();
    activeCaseId = created.id;
    updateSidebarBadges();
    renderCaseList();
    renderWorkspace();
    toast(`Created casefile ${created.id}`, 'ok');
  });

  document.getElementById('case-search')?.addEventListener('input', renderCaseList);
  document.getElementById('case-status-filter')?.addEventListener('change', renderCaseList);

  renderCaseList();
  renderWorkspace();
}

init();