import {
  bootEnterprisePage,
  store,
  onData,
  escapeHTML,
  openPinToCaseModal,
  toast
} from '../core/engine.js';

let cy = null;
let focusId = null;
let mode = 'macro';
let pathStartNode = null;

function buildGraph() {
  const stage = document.getElementById('cy-stage');
  if (!stage || !window.cytoscape) return;
  if (cy) { cy.destroy(); cy = null; }
  pathStartNode = null;

  const minDeg = mode === 'focus' ? 1 : Number(document.getElementById('g-min-deg').value) || 1;
  const sourceList = mode === 'focus'
    ? store.intel.filter((n) => n.id === focusId)
    : store.intel.slice(0, 180);

  const nodeMap = new Map();
  const edges = new Map();

  sourceList.forEach((art) => {
    if (!art.loc?.n || !art.entities?.length) return;
    const locId = `loc:${art.loc.n}`;
    if (!nodeMap.has(locId)) nodeMap.set(locId, { id: locId, label: art.loc.n, type: 'loc', articles: [], deg: 0 });
    nodeMap.get(locId).articles.push(art);

    art.entities.forEach((ent) => {
      if (!ent?.n || ent.n === art.loc.n) return;
      const entId = `ent:${ent.n}`;
      if (!nodeMap.has(entId)) nodeMap.set(entId, { id: entId, label: ent.n, type: 'ent', articles: [], deg: 0 });
      nodeMap.get(entId).articles.push(art);

      const eKey = `${locId}-->${entId}`;
      if (!edges.has(eKey)) {
        edges.set(eKey, { id: eKey, source: locId, target: entId, weight: 1 });
        nodeMap.get(locId).deg += 1;
        nodeMap.get(entId).deg += 1;
      } else {
        edges.get(eKey).weight += 1;
      }
    });
  });

  // Keep nodes meeting min degree threshold
  const keptNodes = new Map();
  nodeMap.forEach((n, id) => {
    if (n.deg >= minDeg) keptNodes.set(id, n);
  });

  const elements = [];
  keptNodes.forEach((n) => {
    elements.push({
      data: {
        id: n.id,
        label: n.label,
        type: n.type,
        size: Math.min(44, 18 + n.articles.length * 2.5),
        articles: n.articles
      }
    });
  });

  let edgeCount = 0;
  edges.forEach((e) => {
    if (keptNodes.has(e.source) && keptNodes.has(e.target)) {
      elements.push({ data: e });
      edgeCount++;
    }
  });

  document.getElementById('g-stats').textContent = `${keptNodes.size} Nodes · ${edgeCount} Edges`;

  const layoutName = document.getElementById('g-layout').value || 'cose';
  cy = cytoscape({
    container: stage,
    elements,
    style: [
      {
        selector: 'node[type="loc"]',
        style: {
          'background-color': '#EF4444',
          label: 'data(label)',
          color: '#F8FAFC',
          'font-size': 10,
          'font-family': 'JetBrains Mono, monospace',
          width: 'data(size)',
          height: 'data(size)',
          'border-width': 1.8,
          'border-color': '#FCA5A5',
          'text-valign': 'bottom',
          'text-margin-y': 5
        }
      },
      {
        selector: 'node[type="ent"]',
        style: {
          'background-color': '#6366F1',
          label: 'data(label)',
          color: '#E2E8F0',
          'font-size': 9.5,
          'font-family': 'JetBrains Mono, monospace',
          width: 'data(size)',
          height: 'data(size)',
          'border-width': 1.2,
          'border-color': '#A5B4FC',
          'text-valign': 'bottom',
          'text-margin-y': 5
        }
      },
      {
        selector: 'edge',
        style: {
          width: 'mapData(weight, 1, 6, 1.2, 4)',
          'line-color': 'rgba(148,163,184,0.32)',
          'curve-style': 'bezier'
        }
      },
      { selector: '.dim', style: { opacity: 0.16 } },
      { selector: '.path-hi', style: { 'background-color': '#06B6D4', 'line-color': '#06B6D4', width: 3.5, opacity: 1 } }
    ],
    layout: { name: layoutName, animate: false, padding: 36 }
  });

  cy.on('tap', 'node', (evt) => {
    const node = evt.target;
    const d = node.data();

    // Shortest path tracing between 2 clicked nodes
    if (pathStartNode && pathStartNode.id() !== node.id()) {
      cy.elements().removeClass('dim path-hi');
      const res = cy.elements().dijkstra(pathStartNode);
      const path = res.pathTo(node);
      if (path && path.length > 1) {
        cy.elements().addClass('dim');
        path.removeClass('dim').addClass('path-hi');
        toast(`Shortest path: ${pathStartNode.data('label')} → ${d.label} (${Math.floor(path.length / 2)} hops)`, 'ok');
      }
      pathStartNode = node;
    } else {
      pathStartNode = node;
      cy.elements().removeClass('dim path-hi');
      const hood = node.closedNeighborhood();
      cy.elements().not(hood).addClass('dim');
    }

    openInspector(d);
  });

  cy.on('tap', (evt) => {
    if (evt.target === cy) {
      cy.elements().removeClass('dim path-hi');
      pathStartNode = null;
    }
  });
}

function openInspector(d) {
  const panel = document.getElementById('g-inspector');
  document.getElementById('insp-title').textContent = `${d.type === 'loc' ? 'LOCATION' : 'ENTITY'}: ${d.label}`;
  const body = document.getElementById('insp-body');
  body.innerHTML = `<div class="mono muted" style="font-size:11px;">Linked to ${d.articles.length} intelligence transmission(s)</div>`;

  d.articles.slice(0, 25).forEach((art) => {
    const card = document.createElement('div');
    card.className = 'insp-card';
    card.innerHTML = `
      <div style="font-size:12.5px;font-weight:700;line-height:1.35;margin-bottom:4px;">${escapeHTML(art.title)}</div>
      <div class="mono muted" style="font-size:10px;margin-bottom:6px;">${escapeHTML(art.source)} · ${escapeHTML(art.displayDate)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <a class="btn btn-sm" href="./map.html?focus=${encodeURIComponent(art.id)}">Map</a>
        <a class="btn btn-sm" href="./feed.html?focus=${encodeURIComponent(art.id)}">Dossier</a>
        <button class="btn btn-sm btn-primary" data-pin="1">Pin</button>
      </div>
    `;
    card.querySelector('[data-pin]')?.addEventListener('click', () => openPinToCaseModal(art));
    body.appendChild(card);
  });

  panel.classList.remove('hidden');
}

async function init() {
  await bootEnterprisePage({ pageId: 'graph', title: 'Entity Link Analysis', fullBleed: true });

  focusId = new URLSearchParams(location.search).get('focus');
  const focusBtn = document.getElementById('btn-g-focus');
  const macroBtn = document.getElementById('btn-g-macro');

  if (focusId) {
    mode = 'focus';
    focusBtn.classList.remove('hidden');
    focusBtn.classList.add('btn-primary');
    macroBtn.classList.remove('btn-primary');
  }

  macroBtn.addEventListener('click', () => {
    mode = 'macro';
    macroBtn.classList.add('btn-primary');
    focusBtn.classList.remove('btn-primary');
    buildGraph();
  });

  focusBtn.addEventListener('click', () => {
    mode = 'focus';
    focusBtn.classList.add('btn-primary');
    macroBtn.classList.remove('btn-primary');
    buildGraph();
  });

  document.getElementById('g-layout').addEventListener('change', buildGraph);
  document.getElementById('g-min-deg').addEventListener('change', buildGraph);

  document.getElementById('g-find').addEventListener('input', (e) => {
    if (!cy) return;
    const q = e.target.value.trim().toLowerCase();
    cy.elements().removeClass('dim path-hi');
    if (!q) return;
    const matched = cy.nodes().filter((n) => n.data('label').toLowerCase().includes(q));
    if (matched.length) {
      cy.elements().addClass('dim');
      matched.closedNeighborhood().removeClass('dim');
      matched.addClass('path-hi');
      cy.fit(matched, 80);
    }
  });

  document.getElementById('btn-g-fit').addEventListener('click', () => cy?.fit(undefined, 36));
  document.getElementById('btn-g-clear').addEventListener('click', () => {
    cy?.elements().removeClass('dim path-hi');
    pathStartNode = null;
    document.getElementById('g-inspector').classList.add('hidden');
  });
  document.getElementById('btn-insp-close').addEventListener('click', () => {
    document.getElementById('g-inspector').classList.add('hidden');
  });
  document.getElementById('btn-g-png').addEventListener('click', () => {
    if (!cy) return;
    const a = document.createElement('a');
    a.href = cy.png({ bg: '#070A0F', full: true, scale: 2 });
    a.download = `Yuddhniti_LinkGraph_${Date.now()}.png`;
    a.click();
    toast('Graph exported to PNG', 'ok');
  });

  onData('intel:updated', buildGraph);
  buildGraph();
}

init();