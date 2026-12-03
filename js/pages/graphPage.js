import {
  bootEnterprisePage,
  store,
  onData,
  escapeHTML,
  threatMeta,
  downloadFile,
  toast
} from '../core/engine.js';
import { fetchGraphRelations } from '../core/feeds.js';
import { getThemeConfig, SEVERITY_PALETTES } from '../core/themeEngine.js';

let canvas = null;
let ctx = null;
let rafId = null;

let d1Relations = [];
let nodes = [];
let edges = [];
let nodeById = new Map();

// Interactive Viewport & Physics State
let cam = { x: 0, y: 0, scale: 1 };
let dragNode = null;
let panActive = false;
let panStart = { x: 0, y: 0 };
let selectedNodeId = null;
let hoveredNodeId = null;
let pathNodeIds = new Set();
let pathEdgeKeys = new Set();
let physicsSteps = 0;

let themePalette = null;

function hexToRgba(hex, alpha) {
  const clean = String(hex || '#6366F1').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function computeGraphPalette() {
  const cfg = getThemeConfig();
  if (cfg.syncVisuals === false) {
    return {
      isLight: false,
      clearBg: '#05080F',
      transparentGlass: false,
      actor: '#6366F1',
      location: '#EF4444',
      asset: '#06B6D4',
      entity: '#A855F7',
      path: '#10B981',
      pathLabel: '#6EE7B7',
      sanctioned: '#F43F5E',
      dirEdge: 'rgba(56,189,248,0.55)',
      dirEdgeDim: 'rgba(56,189,248,0.12)',
      dirArrow: '#38BDF8',
      dirLabel: 'rgba(125,211,252,0.88)',
      coEdge: 'rgba(148,163,184,0.28)',
      coEdgeDim: 'rgba(148,163,184,0.08)',
      labelText: '#E2E8F0',
      labelSelected: '#FFFFFF',
      nodeStroke: '#0B1120',
      nodeStrokeSelected: '#FFFFFF'
    };
  }

  const isLight = cfg.mode === 'light';
  const c = cfg.colors;
  const sev = SEVERITY_PALETTES[cfg.severityPalette] || SEVERITY_PALETTES.standard;
  const useGlass = Boolean((cfg.liquidGlass || cfg.hasWallpaper) && !cfg.performanceMode);

  const wrap = document.querySelector('.graph-canvas-wrap');
  if (wrap) {
    wrap.style.background = useGlass ? 'transparent' : c.app;
  }

  // Update legend dots to match active palette
  const dots = document.querySelectorAll('.graph-legend .lg-dot');
  if (dots[0]) dots[0].style.background = c.brand;
  if (dots[1]) dots[1].style.background = sev.critical;
  if (dots[2]) dots[2].style.background = c.cyan;
  if (dots[3]) dots[3].style.background = sev.low;
  if (dots[4]) dots[4].style.borderColor = sev.critical;

  return {
    isLight,
    clearBg: useGlass ? hexToRgba(c.app, isLight ? 0.35 : 0.48) : c.app,
    transparentGlass: useGlass,
    actor: c.brand,
    location: sev.critical,
    asset: c.cyan,
    entity: isLight ? '#7C3AED' : '#A855F7',
    path: sev.low,
    pathLabel: isLight ? sev.low : '#6EE7B7',
    sanctioned: sev.critical,
    dirEdge: hexToRgba(c.cyan, isLight ? 0.65 : 0.56),
    dirEdgeDim: hexToRgba(c.cyan, 0.12),
    dirArrow: c.cyan,
    dirLabel: isLight ? c.textSecondary : hexToRgba(c.cyan, 0.92),
    coEdge: hexToRgba(c.textMuted, isLight ? 0.36 : 0.30),
    coEdgeDim: hexToRgba(c.textMuted, 0.09),
    labelText: c.text,
    labelSelected: isLight ? '#000000' : '#FFFFFF',
    nodeStroke: c.card,
    nodeStrokeSelected: isLight ? c.text : '#FFFFFF'
  };
}

function normId(label) {
  return String(label || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function buildGraphModel() {
  const mode = document.getElementById('gr-mode')?.value || 'hybrid';
  const minRisk = Number(document.getElementById('gr-risk')?.value || 0);
  const search = (document.getElementById('gr-search')?.value || '').trim().toLowerCase();
  const focusIntelId = new URLSearchParams(location.search).get('focus');

  const nMap = new Map();
  const eMap = new Map();

  const ensureNode = (rawLabel, type, { intelId = null, risk = 30, sanctioned = false } = {}) => {
    const label = String(rawLabel || '').trim();
    if (label.length < 2 || label.toLowerCase() === 'global') return null;
    const id = normId(label);
    let node = nMap.get(id);
    if (!node) {
      node = {
        id,
        label,
        type,
        degree: 0,
        maxRisk: risk,
        sanctioned,
        intelIds: new Set(),
        x: (Math.random() - 0.5) * 480,
        y: (Math.random() - 0.5) * 340,
        vx: 0,
        vy: 0
      };
      nMap.set(id, node);
    } else {
      if (node.type === 'ENTITY' && type !== 'ENTITY') node.type = type;
      node.maxRisk = Math.max(node.maxRisk, risk);
      if (sanctioned) node.sanctioned = true;
    }
    if (intelId) node.intelIds.add(intelId);
    return node;
  };

  const addEdge = (a, b, { label = '', directional = false, intelId = null, risk = 30 } = {}) => {
    if (!a || !b || a.id === b.id) return;
    const key = directional ? `${a.id}->${b.id}:${label}` : [a.id, b.id].sort().join('--');
    let edge = eMap.get(key);
    if (!edge) {
      edge = { key, source: a.id, target: b.id, label, directional, weight: 1, maxRisk: risk, intelIds: new Set() };
      eMap.set(key, edge);
      a.degree += 1;
      b.degree += 1;
    } else {
      edge.weight += 1;
      edge.maxRisk = Math.max(edge.maxRisk, risk);
      if (label && !edge.label) edge.label = label;
    }
    if (intelId) edge.intelIds.add(intelId);
  };

  const sanctionedNames = new Set();
  store.intel.forEach((it) => {
    (it.sanctionedHits || []).forEach((s) => sanctionedNames.add(normId(s.name)));
  });

  if (mode === 'hybrid' || mode === 'triples') {
    const allTriples = [...d1Relations];
    store.intel.forEach((it) => {
      if (Array.isArray(it.relations)) {
        it.relations.forEach((r) => {
          allTriples.push({
            intel_id: it.id,
            subject: r.s,
            predicate: r.p,
            object: r.o,
            threat_score: it.threat_analysis?.score ?? 40
          });
        });
      }
    });

    for (const tr of allTriples) {
      const risk = Number(tr.threat_score ?? 40);
      if (focusIntelId && tr.intel_id !== focusIntelId) continue;
      if (!focusIntelId && risk < minRisk) continue;
      const sNode = ensureNode(tr.subject, 'ACTOR', {
        intelId: tr.intel_id,
        risk,
        sanctioned: sanctionedNames.has(normId(tr.subject))
      });
      const oNode = ensureNode(tr.object, 'ENTITY', {
        intelId: tr.intel_id,
        risk,
        sanctioned: sanctionedNames.has(normId(tr.object))
      });
      addEdge(sNode, oNode, { label: String(tr.predicate || '').replace(/_/g, ' '), directional: true, intelId: tr.intel_id, risk });
    }
  }

  if (mode === 'hybrid' || mode === 'cooccur') {
    const items = store.intel.filter((it) => {
      if (focusIntelId) return it.id === focusIntelId;
      return (it.threat_analysis?.score ?? 0) >= minRisk;
    }).slice(0, 120);

    for (const it of items) {
      const risk = it.threat_analysis?.score ?? 35;
      const locNode = !it.hq && it.loc?.n
        ? ensureNode(it.loc.n, 'LOCATION', { intelId: it.id, risk })
        : null;

      const entNodes = [];
      for (const e of (it.entities || []).slice(0, 6)) {
        const eType = e.t === 'ASSET' ? 'ASSET' : 'ACTOR';
        const en = ensureNode(e.n, eType, {
          intelId: it.id,
          risk,
          sanctioned: sanctionedNames.has(normId(e.n))
        });
        if (en) {
          entNodes.push(en);
          if (locNode) addEdge(en, locNode, { label: 'active in', directional: false, intelId: it.id, risk });
        }
      }
      for (let i = 0; i < entNodes.length; i++) {
        for (let j = i + 1; j < Math.min(entNodes.length, i + 3); j++) {
          addEdge(entNodes[i], entNodes[j], { label: '', directional: false, intelId: it.id, risk });
        }
      }
    }
  }

  let keptNodes = Array.from(nMap.values());
  let keptEdges = Array.from(eMap.values());

  if (search) {
    const direct = new Set(keptNodes.filter((n) => n.label.toLowerCase().includes(search)).map((n) => n.id));
    const expanded = new Set(direct);
    keptEdges.forEach((e) => {
      if (direct.has(e.source) || direct.has(e.target)) {
        expanded.add(e.source);
        expanded.add(e.target);
      }
    });
    keptNodes = keptNodes.filter((n) => expanded.has(n.id));
    keptEdges = keptEdges.filter((e) => expanded.has(e.source) && expanded.has(e.target));
  }

  if (keptNodes.length > 110) {
    keptNodes.sort((a, b) => (b.degree * 12 + b.maxRisk) - (a.degree * 12 + a.maxRisk));
    keptNodes = keptNodes.slice(0, 110);
    const keepIds = new Set(keptNodes.map((n) => n.id));
    keptEdges = keptEdges.filter((e) => keepIds.has(e.source) && keepIds.has(e.target));
  }

  nodes = keptNodes;
  edges = keptEdges;
  nodeById = new Map(nodes.map((n) => [n.id, n]));
  physicsSteps = 180;

  const dl = document.getElementById('gr-node-datalist');
  if (dl) {
    dl.innerHTML = nodes
      .slice()
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((n) => `<option value="${escapeHTML(n.label)}"></option>`)
      .join('');
  }

  const tripleCount = edges.filter((e) => e.directional).length;
  const statsEl = document.getElementById('gr-stats');
  if (statsEl) {
    statsEl.textContent = `${nodes.length} entities · ${edges.length} links (${tripleCount} directional AI triples)`;
  }
}

function runShortestPath() {
  const rawA = (document.getElementById('gr-path-a')?.value || '').trim().toLowerCase();
  const rawB = (document.getElementById('gr-path-b')?.value || '').trim().toLowerCase();
  const out = document.getElementById('gr-path-out');

  if (!rawA || !rawB) return toast('Enter both From and To entity names', 'err');
  const start = nodes.find((n) => n.id === rawA) || nodes.find((n) => n.label.toLowerCase().includes(rawA));
  const end = nodes.find((n) => n.id === rawB) || nodes.find((n) => n.label.toLowerCase().includes(rawB));
  if (!start || !end) return toast('One or both entities are not in the current graph view', 'err');
  if (start.id === end.id) return toast('Select two different entities', 'err');

  const adj = new Map();
  nodes.forEach((n) => adj.set(n.id, []));
  edges.forEach((e) => {
    adj.get(e.source)?.push({ next: e.target, edge: e });
    adj.get(e.target)?.push({ next: e.source, edge: e });
  });

  const visited = new Set([start.id]);
  const parent = new Map();
  const queue = [start.id];
  let found = false;

  while (queue.length) {
    const cur = queue.shift();
    if (cur === end.id) { found = true; break; }
    for (const step of (adj.get(cur) || [])) {
      if (!visited.has(step.next)) {
        visited.add(step.next);
        parent.set(step.next, { prev: cur, edge: step.edge });
        queue.push(step.next);
      }
    }
  }

  pathNodeIds.clear();
  pathEdgeKeys.clear();

  if (!found) {
    out.innerHTML = `<div class="insp-card"><div class="mono" style="color:var(--sev-medium);font-size:11px;">NO LINK PATH FOUND</div><div class="muted" style="font-size:12px;margin-top:4px;">No chain connects "${escapeHTML(start.label)}" and "${escapeHTML(end.label)}" under current filters. Try lowering Min Risk.</div></div>`;
    return;
  }

  const chain = [];
  let cur = end.id;
  pathNodeIds.add(cur);
  while (cur !== start.id) {
    const p = parent.get(cur);
    pathNodeIds.add(p.prev);
    pathEdgeKeys.add(p.edge.key);
    chain.unshift({ from: nodeById.get(p.prev), to: nodeById.get(cur), edge: p.edge });
    cur = p.prev;
  }

  out.innerHTML = `
    <div class="insp-card">
      <div class="mono" style="font-size:10.5px;color:var(--sev-low);font-weight:800;margin-bottom:6px;">SHORTEST PATH (${chain.length} HOP${chain.length > 1 ? 'S' : ''})</div>
      ${chain.map((s) => `<div class="path-step">${escapeHTML(s.from.label)} <span style="color:var(--cyan);">—[${escapeHTML(s.edge.label || 'linked')}]→</span> ${escapeHTML(s.to.label)}</div>`).join('')}
    </div>
  `;
  toast(`Found ${chain.length}-hop chain between ${start.label} and ${end.label}`, 'ok');
}

function renderNodeInspector(node) {
  const host = document.getElementById('gr-node-detail');
  if (!node) { host.innerHTML = ''; return; }

  const connectedEdges = edges.filter((e) => e.source === node.id || e.target === node.id);
  const relatedIntel = Array.from(node.intelIds)
    .map((id) => store.intel.find((x) => x.id === id))
    .filter(Boolean)
    .slice(0, 8);

  host.innerHTML = `
    <div class="insp-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
        <span class="tag tag-brand">${escapeHTML(node.type)}</span>
        ${node.sanctioned ? '<span class="tag tag-critical">SANCTIONED</span>' : ''}
        <span class="mono muted" style="font-size:10.5px;">MAX RISK ${node.maxRisk}</span>
      </div>
      <div style="font-weight:800;font-size:15px;margin-bottom:8px;">${escapeHTML(node.label)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button id="insp-set-a" class="btn btn-sm">Set Path Start</button>
        <button id="insp-set-b" class="btn btn-sm">Set Path Target</button>
      </div>
    </div>

    <div class="insp-card">
      <div class="mono muted" style="font-size:10px;font-weight:700;margin-bottom:7px;">CONNECTED RELATIONSHIPS (${connectedEdges.length})</div>
      ${connectedEdges.slice(0, 14).map((e) => {
        const s = nodeById.get(e.source)?.label || e.source;
        const t = nodeById.get(e.target)?.label || e.target;
        return `<div class="triple-row"><strong>${escapeHTML(s)}</strong> <span style="color:var(--cyan);font-family:var(--font-mono);font-size:11px;">${e.directional ? `—[${escapeHTML(e.label || 'relates')}]→` : '↔'}</span> <strong>${escapeHTML(t)}</strong></div>`;
      }).join('') || '<div class="muted" style="font-size:12px;">No active links.</div>'}
    </div>

    <div class="insp-card">
      <div class="mono muted" style="font-size:10px;font-weight:700;margin-bottom:7px;">LINKED TRANSMISSIONS (${relatedIntel.length})</div>
      ${relatedIntel.map((it) => `
        <div style="padding:7px 0;border-bottom:1px solid var(--border-subtle);">
          <div style="font-size:12px;font-weight:600;line-height:1.35;">${escapeHTML(it.title)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
            <span class="mono muted" style="font-size:10px;">${escapeHTML(it.loc.n)} · <strong style="color:${threatMeta(it.threat_analysis?.score).color};">R${it.threat_analysis?.score ?? '?'}</strong></span>
            <a class="btn btn-ghost btn-sm" style="height:22px;" href="./map.html?focus=${encodeURIComponent(it.id)}">Map &rarr;</a>
          </div>
        </div>
      `).join('') || '<div class="muted" style="font-size:12px;">Stored in D1 historical archive.</div>'}
    </div>
  `;

  host.querySelector('#insp-set-a')?.addEventListener('click', () => {
    document.getElementById('gr-path-a').value = node.label;
  });
  host.querySelector('#insp-set-b')?.addEventListener('click', () => {
    document.getElementById('gr-path-b').value = node.label;
  });
}

function stepPhysics() {
  if (physicsSteps <= 0 || !nodes.length) return;
  physicsSteps--;

  const repulsion = 2400;
  const springLen = 110;
  const springK = 0.025;
  const centerPull = 0.008;

  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      const dx = b.x - a.x || 0.1;
      const dy = b.y - a.y || 0.1;
      const distSq = dx * dx + dy * dy + 80;
      const force = repulsion / distSq;
      const dist = Math.sqrt(distSq);
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      a.vx -= fx; a.vy -= fy;
      b.vx += fx; b.vy += fy;
    }
    a.vx -= a.x * centerPull;
    a.vy -= a.y * centerPull;
  }

  for (const e of edges) {
    const a = nodeById.get(e.source);
    const b = nodeById.get(e.target);
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const diff = (dist - springLen) * springK;
    const fx = (dx / dist) * diff;
    const fy = (dy / dist) * diff;
    a.vx += fx; a.vy += fy;
    b.vx -= fx; b.vy -= fy;
  }

  for (const n of nodes) {
    if (dragNode === n) { n.vx = 0; n.vy = 0; continue; }
    n.vx *= 0.84;
    n.vy *= 0.84;
    n.x += Math.max(-18, Math.min(18, n.vx));
    n.y += Math.max(-18, Math.min(18, n.vy));
  }
}

function drawGraph() {
  if (!canvas || !ctx) return;
  const pal = themePalette || (themePalette = computeGraphPalette());
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = pal.clearBg;
  ctx.fillRect(0, 0, w, h);

  ctx.translate(w / 2 + cam.x, h / 2 + cam.y);
  ctx.scale(cam.scale, cam.scale);

  const hasPath = pathNodeIds.size > 0;

  for (const e of edges) {
    const a = nodeById.get(e.source);
    const b = nodeById.get(e.target);
    if (!a || !b) continue;
    const onPath = pathEdgeKeys.has(e.key);
    const dimmed = hasPath && !onPath;

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = onPath
      ? pal.path
      : e.directional
        ? (dimmed ? pal.dirEdgeDim : pal.dirEdge)
        : (dimmed ? pal.coEdgeDim : pal.coEdge);
    ctx.lineWidth = onPath ? 2.8 : e.directional ? 1.5 : 1;
    ctx.stroke();

    if (e.directional && !dimmed) {
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const rB = Math.min(18, 6 + Math.sqrt(b.degree) * 2.5) + 4;
      const ax = b.x - Math.cos(ang) * rB;
      const ay = b.y - Math.sin(ang) * rB;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - 7 * Math.cos(ang - 0.42), ay - 7 * Math.sin(ang - 0.42));
      ctx.lineTo(ax - 7 * Math.cos(ang + 0.42), ay - 7 * Math.sin(ang + 0.42));
      ctx.closePath();
      ctx.fillStyle = onPath ? pal.path : pal.dirArrow;
      ctx.fill();

      if (e.label && (cam.scale >= 0.72 || onPath)) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        ctx.font = '600 9px monospace';
        ctx.fillStyle = onPath ? pal.pathLabel : pal.dirLabel;
        ctx.textAlign = 'center';
        ctx.fillText(e.label.slice(0, 22), mx, my - 4);
      }
    }
  }

  for (const n of nodes) {
    const r = Math.min(18, 6 + Math.sqrt(n.degree) * 2.4);
    const onPath = pathNodeIds.has(n.id);
    const isSel = selectedNodeId === n.id || hoveredNodeId === n.id;
    const dimmed = hasPath && !onPath;

    const nodeColor = n.type === 'LOCATION'
      ? pal.location
      : n.type === 'ASSET'
        ? pal.asset
        : n.type === 'ENTITY'
          ? pal.entity
          : pal.actor;

    if (n.sanctioned) {
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = pal.sanctioned;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fillStyle = onPath ? pal.path : nodeColor;
    ctx.globalAlpha = dimmed ? 0.22 : 0.95;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = isSel ? 2.5 : 1.4;
    ctx.strokeStyle = isSel ? pal.nodeStrokeSelected : pal.nodeStroke;
    ctx.stroke();

    if (!dimmed || isSel) {
      ctx.font = `${isSel || onPath ? '700' : '600'} 10.5px sans-serif`;
      ctx.fillStyle = isSel ? pal.labelSelected : pal.labelText;
      ctx.textAlign = 'center';
      ctx.fillText(n.label.slice(0, 26), n.x, n.y + r + 12);
    }
  }

  ctx.restore();
}

function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - rect.width / 2 - cam.x) / cam.scale,
    y: (clientY - rect.top - rect.height / 2 - cam.y) / cam.scale
  };
}

function hitTest(wx, wy) {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    const r = Math.min(18, 6 + Math.sqrt(n.degree) * 2.4) + 5;
    const dx = wx - n.x;
    const dy = wy - n.y;
    if (dx * dx + dy * dy <= r * r) return n;
  }
  return null;
}

function startLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  const tick = () => {
    stepPhysics();
    drawGraph();
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

async function init() {
  await bootEnterprisePage({ pageId: 'graph', title: 'Entity Link Graph & Ontology', fullBleed: true });

  canvas = document.getElementById('graph-canvas');
  ctx = canvas.getContext('2d');
  themePalette = computeGraphPalette();

  window.addEventListener('yn:theme-changed', () => {
    themePalette = computeGraphPalette();
  });

  canvas.addEventListener('mousedown', (e) => {
    const pt = screenToWorld(e.clientX, e.clientY);
    const hit = hitTest(pt.x, pt.y);
    if (hit) {
      dragNode = hit;
      selectedNodeId = hit.id;
      renderNodeInspector(hit);
    } else {
      panActive = true;
      panStart = { x: e.clientX - cam.x, y: e.clientY - cam.y };
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (dragNode) {
      const pt = screenToWorld(e.clientX, e.clientY);
      dragNode.x = pt.x;
      dragNode.y = pt.y;
      physicsSteps = Math.max(physicsSteps, 25);
    } else if (panActive) {
      cam.x = e.clientX - panStart.x;
      cam.y = e.clientY - panStart.y;
    } else {
      const pt = screenToWorld(e.clientX, e.clientY);
      const hit = hitTest(pt.x, pt.y);
      hoveredNodeId = hit ? hit.id : null;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
    }
  });

  window.addEventListener('mouseup', () => { dragNode = null; panActive = false; });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    cam.scale = Math.max(0.35, Math.min(3.2, cam.scale * factor));
  }, { passive: false });

  const rebuild = () => {
    pathNodeIds.clear();
    pathEdgeKeys.clear();
    document.getElementById('gr-path-out').innerHTML = '';
    buildGraphModel();
  };
  document.getElementById('gr-search')?.addEventListener('input', rebuild);
  document.getElementById('gr-mode')?.addEventListener('change', rebuild);
  document.getElementById('gr-risk')?.addEventListener('input', (e) => {
    document.getElementById('gr-risk-val').textContent = e.target.value;
    rebuild();
  });

  document.getElementById('btn-gr-path')?.addEventListener('click', runShortestPath);
  document.getElementById('btn-gr-clear')?.addEventListener('click', () => {
    pathNodeIds.clear();
    pathEdgeKeys.clear();
    document.getElementById('gr-path-a').value = '';
    document.getElementById('gr-path-b').value = '';
    document.getElementById('gr-path-out').innerHTML = '';
  });
  document.getElementById('btn-gr-reset')?.addEventListener('click', () => {
    cam = { x: 0, y: 0, scale: 1 };
    physicsSteps = 120;
  });
  document.getElementById('btn-gr-export')?.addEventListener('click', () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      nodes: nodes.map(({ id, label, type, degree, maxRisk, sanctioned }) => ({ id, label, type, degree, maxRisk, sanctioned })),
      edges: edges.map(({ source, target, label, directional, weight, maxRisk }) => ({ source, target, label, directional, weight, maxRisk }))
    };
    downloadFile(`Yuddhniti_Ontology_${Date.now()}.json`, JSON.stringify(payload, null, 2), 'application/json');
    toast('Exported entity link graph JSON', 'ok');
  });

  d1Relations = await fetchGraphRelations(400);
  buildGraphModel();
  startLoop();

  onData('intel:updated', async () => {
    d1Relations = await fetchGraphRelations(400);
    buildGraphModel();
  });
}

init();