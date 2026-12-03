/* ==========================================================================
   YUDDHNITI PERSISTENT AI & ANALYSIS CACHE (localStorage)
   Survives page switches, reloads, and full browser restarts until an analyst
   explicitly clicks Refresh or Clear. Automatically prunes oldest entries so
   localStorage stays well below browser quota limits.
   ========================================================================== */

const STORAGE_KEYS = {
  copilot: 'yn_ai_copilot_v1',
  pdb: 'yn_ai_pdb_v1',
  dossier: 'yn_ai_dossier_v1',
  workbench: 'yn_ai_workbench_v1'
};

const MAX_DOSSIER_ITEMS = 80;

function safeRead(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // If localStorage is full, prune oldest half of dossier cache and retry once
    try {
      const map = safeRead(STORAGE_KEYS.dossier, {});
      const entries = Object.entries(map).sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
      const trimmed = Object.fromEntries(entries.slice(0, Math.floor(entries.length / 2)));
      localStorage.setItem(STORAGE_KEYS.dossier, JSON.stringify(trimmed));
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
}

// =========================================================================
// 1. ASK YUDDHNITI AI COPILOT CACHE (index.html)
// =========================================================================
export function getCopilotCache() {
  return safeRead(STORAGE_KEYS.copilot, null);
}

export function saveCopilotCache({ question, answer, provider, citations = [] }) {
  const entry = {
    question: String(question || ''),
    answer: String(answer || ''),
    provider: String(provider || 'AI'),
    citations: Array.isArray(citations) ? citations : [],
    savedAt: Date.now()
  };
  safeWrite(STORAGE_KEYS.copilot, entry);
  return entry;
}

export function clearCopilotCache() {
  try { localStorage.removeItem(STORAGE_KEYS.copilot); } catch {}
}

// =========================================================================
// 2. 6-HOUR PDB EXECUTIVE BRIEFING CACHE (index.html)
// =========================================================================
export function getPdbCache() {
  return safeRead(STORAGE_KEYS.pdb, null);
}

export function savePdbCache(data, expanded = false) {
  const entry = {
    data,
    expanded: Boolean(expanded),
    cleared: false,
    savedAt: Date.now()
  };
  safeWrite(STORAGE_KEYS.pdb, entry);
  return entry;
}

export function setPdbExpanded(expanded) {
  const cur = getPdbCache();
  if (!cur || cur.cleared) return;
  cur.expanded = Boolean(expanded);
  safeWrite(STORAGE_KEYS.pdb, cur);
}

export function clearPdbCache() {
  // Explicitly marks as cleared so page reloads do not auto-repopulate until Refresh is clicked
  safeWrite(STORAGE_KEYS.pdb, { data: null, expanded: false, cleared: true, savedAt: Date.now() });
}

// =========================================================================
// 3. MAP INTEL DOSSIER PER-ARTICLE AI CACHE (map.html)
//    Stores Vision, Vector Similar, GDELT & EXIF per intelId
// =========================================================================
export function getDossierCache(intelId) {
  if (!intelId) return null;
  const all = safeRead(STORAGE_KEYS.dossier, {});
  return all[String(intelId)] || null;
}

export function getDossierToolResult(intelId, toolKey) {
  const rec = getDossierCache(intelId);
  return rec?.tools?.[toolKey] || null;
}

export function saveDossierToolResult(intelId, toolKey, payload) {
  if (!intelId || !toolKey) return null;
  const id = String(intelId);
  const all = safeRead(STORAGE_KEYS.dossier, {});
  const existing = all[id] || { activeTool: toolKey, updatedAt: Date.now(), tools: {} };

  const record = {
    ...payload,
    toolKey,
    savedAt: Date.now()
  };

  existing.tools = existing.tools || {};
  existing.tools[toolKey] = record;
  existing.activeTool = toolKey;
  existing.updatedAt = Date.now();
  all[id] = existing;

  // Keep storage bounded to most recent MAX_DOSSIER_ITEMS articles
  const keys = Object.keys(all);
  if (keys.length > MAX_DOSSIER_ITEMS) {
    const sorted = keys.sort((a, b) => (all[b]?.updatedAt || 0) - (all[a]?.updatedAt || 0));
    sorted.slice(MAX_DOSSIER_ITEMS).forEach((oldKey) => delete all[oldKey]);
  }

  safeWrite(STORAGE_KEYS.dossier, all);
  return record;
}

export function clearDossierToolResult(intelId, toolKey = null) {
  if (!intelId) return;
  const id = String(intelId);
  const all = safeRead(STORAGE_KEYS.dossier, {});
  const rec = all[id];
  if (!rec) return;

  if (!toolKey) {
    delete all[id];
  } else if (rec.tools) {
    delete rec.tools[toolKey];
    const remaining = Object.keys(rec.tools);
    if (!remaining.length) {
      delete all[id];
    } else {
      rec.activeTool = remaining[remaining.length - 1];
      rec.updatedAt = Date.now();
      all[id] = rec;
    }
  }
  safeWrite(STORAGE_KEYS.dossier, all);
}

// =========================================================================
// 4. OSINT WORKBENCH PANEL CACHE (tools.html)
// =========================================================================
export function getWorkbenchCache(panelKey) {
  if (!panelKey) return null;
  const all = safeRead(STORAGE_KEYS.workbench, {});
  return all[panelKey] || null;
}

export function saveWorkbenchCache(panelKey, payload) {
  if (!panelKey) return null;
  const all = safeRead(STORAGE_KEYS.workbench, {});
  all[panelKey] = { ...payload, savedAt: Date.now() };
  safeWrite(STORAGE_KEYS.workbench, all);
  return all[panelKey];
}

export function clearWorkbenchCache(panelKey) {
  if (!panelKey) return;
  const all = safeRead(STORAGE_KEYS.workbench, {});
  delete all[panelKey];
  safeWrite(STORAGE_KEYS.workbench, all);
}