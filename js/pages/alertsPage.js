import { getRules, saveRules, getAlerts, saveAlerts, getSettings, saveSettings } from '../core/db.js';
import {
  bootEnterprisePage,
  store,
  onData,
  escapeHTML,
  stripHTML,
  threatMeta,
  formatTimeAgo,
  openPinToCaseModal,
  updateSidebarBadges,
  toast
} from '../core/engine.js';

function evaluateNow(silent = false) {
  const rules = getRules().filter((r) => r.enabled);
  const existing = getAlerts();
  const seen = new Set(existing.map((a) => `${a.ruleId}::${a.intelId}`));
  const added = [];

  const pool = store.intel.slice(0, 400);
  rules.forEach((rule) => {
    const kws = (rule.keywords || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const loc = (rule.location || '').trim().toLowerCase();
    const minT = Number(rule.minThreat) || 0;

    pool.forEach((item) => {
      const k = `${rule.id}::${item.id}`;
      if (seen.has(k)) return;
      const score = item.threat_analysis?.score ?? 0;
      if (score < minT) return;
      if (rule.verifiedOnly && !item.corroborated) return;
      if (loc && !item.loc.n.toLowerCase().includes(loc)) return;
      if (kws.length) {
        const hay = `${item.title} ${item.loc.n} ${item.source} ${stripHTML(item.desc)}`.toLowerCase();
        if (!kws.some((w) => hay.includes(w))) return;
      }
      seen.add(k);
      added.push({
        id: `ALT-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        ruleId: rule.id,
        ruleName: rule.name,
        intelId: item.id,
        title: item.title,
        location: item.loc.n,
        source: item.source,
        threat: score,
        time: item.time,
        triggeredAt: Date.now(),
        read: false
      });
    });
  });

  if (added.length) {
    saveAlerts([...added, ...existing]);
    updateSidebarBadges();
  }
  renderAll();
  if (!silent) toast(`Scan complete: ${added.length} new alert match(es)`, added.length ? 'ok' : 'info');
}

function renderAll() {
  const rules = getRules();
  const alerts = getAlerts();

  document.getElementById('al-kpi-rules').textContent = `${rules.filter((r) => r.enabled).length} / ${rules.length}`;
  document.getElementById('al-kpi-unread').textContent = String(alerts.filter((a) => !a.read).length);
  document.getElementById('al-kpi-total').textContent = String(alerts.length);
  document.getElementById('al-kpi-scanned').textContent = store.intel.length.toLocaleString();

  // Rule Filter Dropdown
  const rSel = document.getElementById('al-filter-rule');
  const prevRule = rSel.value;
  rSel.innerHTML = '<option value="all">All Rules</option>' +
    rules.map((r) => `<option value="${escapeHTML(r.id)}">${escapeHTML(r.name)}</option>`).join('');
  rSel.value = rules.some((r) => r.id === prevRule) ? prevRule : 'all';

  // Render Configured Rules
  const rHost = document.getElementById('rules-list');
  if (!rules.length) {
    rHost.innerHTML = '<div class="empty-box">No watchlist rules configured yet.</div>';
  } else {
    rHost.innerHTML = '';
    rules.forEach((rule) => {
      const matchCount = alerts.filter((a) => a.ruleId === rule.id).length;
      const div = document.createElement('div');
      div.className = 'rule-item';
      div.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="font-size:13px;">${escapeHTML(rule.name)}</strong>
          <span class="tag ${rule.enabled ? 'tag-low' : 'tag-neutral'}">${rule.enabled ? 'ACTIVE' : 'PAUSED'}</span>
        </div>
        <div class="mono muted" style="font-size:10.5px;">
          ${rule.keywords ? `KW: ${escapeHTML(rule.keywords)} · ` : ''}
          ${rule.location ? `LOC: ${escapeHTML(rule.location)} · ` : ''}
          MIN THREAT: ${rule.minThreat || 0}
          ${rule.verifiedOnly ? ' · VERIFIED ONLY' : ''}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
          <span class="mono muted" style="font-size:10.5px;">${matchCount} triggered</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm" data-toggle="${escapeHTML(rule.id)}">${rule.enabled ? 'Pause' : 'Enable'}</button>
            <button class="btn btn-sm btn-danger" data-del="${escapeHTML(rule.id)}">Delete</button>
          </div>
        </div>
      `;
      div.querySelector('[data-toggle]')?.addEventListener('click', () => {
        const next = getRules().map((x) => x.id === rule.id ? { ...x, enabled: !x.enabled } : x);
        saveRules(next);
        renderAll();
      });
      div.querySelector('[data-del]')?.addEventListener('click', () => {
        saveRules(getRules().filter((x) => x.id !== rule.id));
        renderAll();
        toast('Watchlist rule removed', 'ok');
      });
      rHost.appendChild(div);
    });
  }

  // Render Triggered Inbox
  const statusF = document.getElementById('al-filter-status').value;
  const ruleF = document.getElementById('al-filter-rule').value;
  const shown = alerts.filter((a) => {
    if (statusF === 'unread' && a.read) return false;
    if (statusF === 'critical' && (a.threat ?? 0) < 75) return false;
    if (ruleF !== 'all' && a.ruleId !== ruleF) return false;
    return true;
  });

  const inbox = document.getElementById('alerts-inbox');
  if (!shown.length) {
    inbox.innerHTML = '<div class="empty-box">No alerts match the current inbox filter. Click "Evaluate Rules Now" to scan local data.</div>';
    return;
  }

  inbox.innerHTML = '';
  shown.slice(0, 120).forEach((al) => {
    const tm = threatMeta(al.threat);
    const card = document.createElement('article');
    card.className = `alert-card ${al.read ? 'is-read' : ''}`;
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          ${!al.read ? '<span class="tag tag-critical">NEW</span>' : ''}
          <span class="tag tag-brand">${escapeHTML(al.ruleName)}</span>
          ${al.threat ? `<span class="tag ${tm.cls}">RISK ${al.threat}</span>` : ''}
        </div>
        <span class="mono muted" style="font-size:10.5px;">${escapeHTML(formatTimeAgo(al.time || al.triggeredAt))}</span>
      </div>
      <div style="font-weight:700;font-size:13.5px;line-height:1.35;">${escapeHTML(al.title)}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="mono muted" style="font-size:11px;">${escapeHTML(al.source)} · <strong style="color:var(--text-primary);">${escapeHTML(al.location)}</strong></span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <a class="btn btn-sm" href="./map.html?focus=${encodeURIComponent(al.intelId)}">Locate on Map</a>
          <button class="btn btn-sm" data-escalate="${escapeHTML(al.id)}">Escalate to Case</button>
          <button class="btn btn-sm" data-read="${escapeHTML(al.id)}">${al.read ? 'Mark Unread' : 'Mark Read'}</button>
          <button class="btn btn-ghost btn-sm" data-dismiss="${escapeHTML(al.id)}">&times;</button>
        </div>
      </div>
    `;

    card.querySelector('[data-read]')?.addEventListener('click', () => {
      saveAlerts(getAlerts().map((x) => x.id === al.id ? { ...x, read: !x.read } : x));
      updateSidebarBadges();
      renderAll();
    });

    card.querySelector('[data-dismiss]')?.addEventListener('click', () => {
      saveAlerts(getAlerts().filter((x) => x.id !== al.id));
      updateSidebarBadges();
      renderAll();
    });

    card.querySelector('[data-escalate]')?.addEventListener('click', () => {
      const full = store.intel.find((n) => n.id === al.intelId) || {
        id: al.intelId,
        title: al.title,
        source: al.source,
        time: al.time,
        displayDate: new Date(al.time || Date.now()).toLocaleString(),
        loc: { n: al.location, lat: 0, lng: 0 },
        catLabel: 'ALERT',
        threat_analysis: { score: al.threat },
        link: '#',
        desc: ''
      };
      openPinToCaseModal(full);
    });

    inbox.appendChild(card);
  });
}

async function init() {
  await bootEnterprisePage({ pageId: 'alerts', title: 'Watchlists & Automated Alerting' });

  const notifyBtn = document.getElementById('btn-notify-perm');
  const syncNotifyBtn = () => {
    const enabled = getSettings().desktopNotify && Notification?.permission === 'granted';
    notifyBtn.textContent = enabled ? 'Desktop Alerts: ON' : 'Enable Desktop Alerts';
  };
  syncNotifyBtn();

  notifyBtn.addEventListener('click', async () => {
    if (!('Notification' in window)) return toast('Browser does not support desktop notifications', 'err');
    const perm = await Notification.requestPermission();
    saveSettings({ desktopNotify: perm === 'granted' });
    syncNotifyBtn();
    toast(perm === 'granted' ? 'Desktop alerts enabled' : 'Notification permission denied', perm === 'granted' ? 'ok' : 'err');
  });

  document.getElementById('btn-create-rule').addEventListener('click', () => {
    const name = document.getElementById('r-name').value.trim();
    if (!name) return toast('Enter a rule name', 'err');
    const rules = getRules();
    rules.unshift({
      id: `RULE-${Date.now().toString(36).toUpperCase()}`,
      name,
      keywords: document.getElementById('r-keywords').value.trim(),
      location: document.getElementById('r-loc').value.trim(),
      minThreat: Number(document.getElementById('r-threat').value) || 0,
      verifiedOnly: document.getElementById('r-verified').checked,
      enabled: true,
      createdAt: Date.now()
    });
    saveRules(rules);
    document.getElementById('r-name').value = '';
    document.getElementById('r-keywords').value = '';
    document.getElementById('r-loc').value = '';
    document.getElementById('r-threat').value = '0';
    document.getElementById('r-verified').checked = false;
    toast('Watchlist rule created — scanning local intel...', 'ok');
    evaluateNow(true);
  });

  document.getElementById('btn-eval-now').addEventListener('click', () => evaluateNow(false));

  document.getElementById('btn-mark-all-read').addEventListener('click', () => {
    saveAlerts(getAlerts().map((a) => ({ ...a, read: true })));
    updateSidebarBadges();
    renderAll();
    toast('All alerts marked as read', 'ok');
  });

  document.getElementById('btn-clear-alerts').addEventListener('click', () => {
    if (!confirm('Clear all triggered alerts from the inbox?')) return;
    saveAlerts([]);
    updateSidebarBadges();
    renderAll();
    toast('Alert inbox cleared', 'ok');
  });

  document.getElementById('al-filter-status').addEventListener('change', renderAll);
  document.getElementById('al-filter-rule').addEventListener('change', renderAll);

  onData('intel:updated', renderAll);
  renderAll();
}

init();