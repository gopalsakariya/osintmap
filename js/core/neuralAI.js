/* ==========================================================================
   YUDDHNITI LOCAL AI & FUZZY SEARCH ENGINE
   1. MiniSearch (Local ./vendor/minisearch.min.js): Typo-Tolerant Instant Search
   2. Transformers.js v3 Browser ESM (On-Demand WebGPU/WASM): Neural NER,
      Semantic Embeddings (Deduplication) & Intelligence Summarization
   3. Clean Console Warning Guard + Offline Extractive Fallback Summarizer
   ========================================================================== */

let miniSearchLoadPromise = null;
let searchIndex = null;

let tfModule = null;
let nerPipe = null;
let embedPipe = null;
let summaryPipe = null;

export function ensureMiniSearchLoaded() {
  if (window.MiniSearch) return Promise.resolve(window.MiniSearch);
  if (miniSearchLoadPromise) return miniSearchLoadPromise;

  miniSearchLoadPromise = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = './vendor/minisearch.min.js';
    s.async = true;
    s.onload = () => resolve(window.MiniSearch || null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return miniSearchLoadPromise;
}

export async function rebuildFuzzySearchIndex(items) {
  const MS = await ensureMiniSearchLoaded();
  if (!MS) return null;

  const ms = new MS({
    fields: ['title', 'locName', 'source', 'catLabel', 'entitiesText'],
    storeFields: ['id', 'title', 'locName', 'source', 'catLabel'],
    searchOptions: {
      boost: { title: 3, locName: 2.5, entitiesText: 2 },
      fuzzy: 0.25,
      prefix: true
    }
  });

  const docs = items.map((n) => ({
    id: n.id,
    title: n.title || '',
    locName: n.loc?.n || '',
    source: n.source || '',
    catLabel: n.catLabel || '',
    entitiesText: (n.entities || []).map((e) => e.n).join(' ')
  }));

  ms.addAll(docs);
  searchIndex = ms;
  return ms;
}

export function fuzzySearchIntel(query, limit = 15) {
  if (!searchIndex || !query.trim()) return [];
  return searchIndex.search(query.trim()).slice(0, limit);
}

// =========================================================================
// ON-DEMAND TRANSFORMERS.JS BROWSER ESM (CLEAN CONSOLE + PROGRESS)
// =========================================================================
export function isWebGPUSupported() {
  return Boolean(navigator.gpu);
}

async function withQuietHubWarnings(fn) {
  const origWarn = console.warn;
  console.warn = (...args) => {
    const msg = String(args[0] || '');
    if (msg.includes('Unable to determine content-length')) return;
    origWarn.apply(console, args);
  };
  try {
    return await fn();
  } finally {
    console.warn = origWarn;
  }
}

async function loadTransformersRuntime(onProgress) {
  if (tfModule) return tfModule;
  onProgress?.('Loading Transformers.js...');

  tfModule = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3/dist/transformers.min.js');
  if (tfModule?.env) {
    tfModule.env.allowLocalModels = false;
    tfModule.env.useBrowserCache = true;
  }
  return tfModule;
}

async function createPipelineSafe(task, modelId, { preferWebGPU = false, onProgress } = {}) {
  const tf = await loadTransformersRuntime(onProgress);
  const progress_callback = (p) => {
    if (!p) return;
    if (p.status === 'progress' && typeof p.progress === 'number') {
      onProgress?.(`DL ${Math.round(p.progress)}%`);
    } else if (p.status === 'progress' && typeof p.loaded === 'number') {
      onProgress?.(`DL ${(p.loaded / 1048576).toFixed(1)} MB`);
    } else if (p.status === 'initiate' && p.file) {
      onProgress?.(`Init ${String(p.file).split('/').pop()}`);
    }
  };

  return await withQuietHubWarnings(async () => {
    if (preferWebGPU && isWebGPUSupported()) {
      try {
        return await tf.pipeline(task, modelId, { device: 'webgpu', dtype: 'fp32', progress_callback });
      } catch {
        onProgress?.('WASM fallback...');
      }
    }
    return await tf.pipeline(task, modelId, { device: 'wasm', dtype: 'q8', progress_callback });
  });
}

export async function runNeuralNER(text, onProgress) {
  if (!nerPipe) {
    onProgress?.('Loading BERT-NER...');
    nerPipe = await createPipelineSafe('token-classification', 'Xenova/bert-base-NER', {
      preferWebGPU: true,
      onProgress
    });
  }
  onProgress?.('Extracting entities...');
  return await nerPipe(text.slice(0, 1200), { aggregation_strategy: 'simple' });
}

function cosineSim(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

export async function runSemanticDeduplication(items, threshold = 0.76, onProgress) {
  if (!embedPipe) {
    onProgress?.('Loading MiniLM...');
    embedPipe = await createPipelineSafe('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
      preferWebGPU: true,
      onProgress
    });
  }

  const subset = items.slice(0, 60);
  const vectors = [];
  for (let i = 0; i < subset.length; i++) {
    onProgress?.(`Embedding ${i + 1}/${subset.length}...`);
    const out = await embedPipe(subset[i].title, { pooling: 'mean', normalize: true });
    vectors.push(Array.from(out.data));
  }

  const clusters = [];
  const used = new Set();
  for (let i = 0; i < subset.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const group = [subset[i]];
    for (let j = i + 1; j < subset.length; j++) {
      if (used.has(j)) continue;
      if (cosineSim(vectors[i], vectors[j]) >= threshold) {
        used.add(j);
        group.push(subset[j]);
      }
    }
    clusters.push(group);
  }
  return clusters.sort((a, b) => b.length - a.length);
}

// Fast zero-download TF-IDF extractive fallback if remote model weights fail/offline
function buildExtractiveFallback(text) {
  const sentences = text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25);

  if (sentences.length <= 3) return sentences.join(' ');

  const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'have', 'been', 'will', 'into', 'over', 'after', 'their', 'about', 'there', 'which', 'would', 'could']);
  const freq = new Map();
  sentences.forEach((s) => {
    s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).forEach((w) => {
      if (w.length > 3 && !stop.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
    });
  });

  const ranked = sentences.map((s, idx) => {
    const words = s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !stop.has(w));
    const score = words.reduce((acc, w) => acc + (freq.get(w) || 0), 0) / Math.max(4, words.length);
    return { s, idx, score };
  });

  return ranked
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .sort((a, b) => a.idx - b.idx)
    .map((x) => x.s)
    .join(' ');
}

export async function generateNeuralSummary(text, onProgress) {
  const cleanInput = text.replace(/\s+/g, ' ').trim().slice(0, 2600);
  try {
    if (!summaryPipe) {
      onProgress?.('Loading DistilBART...');
      summaryPipe = await createPipelineSafe('summarization', 'Xenova/distilbart-cnn-6-6', {
        preferWebGPU: false,
        onProgress
      });
    }
    onProgress?.('Synthesizing...');
    const res = await summaryPipe(cleanInput, { max_new_tokens: 130, min_new_tokens: 35 });
    return res?.[0]?.summary_text || buildExtractiveFallback(cleanInput);
  } catch (err) {
    console.warn('Neural summarizer fallback triggered:', err);
    return buildExtractiveFallback(cleanInput);
  }
}