/* ==========================================================================
   YUDDHNITI ENTERPRISE — NATIVE ANDROID SHELL & GESTURE ENGINE (v1.0)
   - Auto-injects css/mobile-native.css & edge-to-edge viewport-fit=cover
   - Material 3 5-Tab Bottom Navigation + "All Apps" Modal Bottom Sheet
   - Clean Android Topbar Icon Actions (Search, Theme Studio, Live Sync)
   - Swipe-Down Sheet Dismiss, Pull-to-Refresh, Android Back-Gesture Support
   - Live Android Status-Bar theme-color Sync & Native PWA Install Prompt
   ========================================================================== */

import { getThemeConfig } from './themeEngine.js';

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';

const ALL_MODULES = [
  { id: 'dashboard', href: './index.html', label: 'Briefing', icon: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>' },
  { id: 'map', href: './map.html', label: 'GEOINT Map', icon: '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>' },
  { id: 'feed', href: './feed.html', label: 'Triage Desk', icon: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>' },
  { id: 'wall', href: './wall.html', label: 'Wall Mode', icon: '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>' },
  { id: 'cases', href: './cases.html', label: 'Casefiles', icon: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>' },
  { id: 'alerts', href: './alerts.html', label: 'Watchlists', badge: true, icon: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>' },
  { id: 'archive', href: './archive.html', label: 'D1 Vault', icon: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>' },
  { id: 'analytics', href: './analytics.html', label: 'Analytics', icon: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>' },
  { id: 'graph', href: './graph.html', label: 'Link Graph', icon: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>' },
  { id: 'tools', href: './tools.html', label: 'Workbench', icon: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>' },
  { id: 'settings', href: './settings.html', label: 'Settings', icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4"/>' }
];

const PRIMARY_TABS = new Set(['dashboard', 'map', 'feed', 'tools']);

let deferredInstallPrompt = null;
let sheetOpen = false;
let backTrapArmed = false;
let sheetClockTimer = null;

// Capture Android Chrome "Add to Home Screen / Install App" event early
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  updateInstallButtonUI();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  updateInstallButtonUI();
});

function haptic(ms = 10) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch {}
}

function isStandalonePWA() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function ensureMobileAssets() {
  // 1. Edge-to-edge viewport-fit=cover for Android gesture nav & display cutouts
  let vp = document.querySelector('meta[name="viewport"]');
  if (vp) {
    const c = vp.getAttribute('content') || '';
    if (!c.includes('viewport-fit=cover')) {
      vp.setAttribute('content', `${c}, viewport-fit=cover`);
    }
  } else {
    vp = document.createElement('meta');
    vp.name = 'viewport';
    vp.content = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
    document.head.appendChild(vp);
  }

  // 2. Auto-inject css/mobile-native.css once
  if (!document.getElementById('yn-mobile-native-css')) {
    const link = document.createElement('link');
    link.id = 'yn-mobile-native-css';
    link.rel = 'stylesheet';
    link.href = './css/mobile-native.css';
    document.head.appendChild(link);
  }
}

function syncAndroidStatusBarColor(cfg = getThemeConfig()) {
  const color = cfg?.colors?.surface || cfg?.colors?.app || '#070A0F';
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', color);
}

function updateInstallButtonUI() {
  const btn = document.getElementById('yn-mob-install-btn');
  if (!btn) return;
  if (deferredInstallPrompt && !isStandalonePWA()) {
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}

// =========================================================================
// 1. NATIVE ANDROID TOPBAR ICON ACTIONS (Search, Theme Studio, Live Sync)
// =========================================================================
function mountMobileTopbarActions({ onSearch, onSync, onOpenTheme }) {
  const right = document.querySelector('.topbar-right');
  if (!right || document.getElementById('yn-mob-topbar-actions')) return;

  const wrap = document.createElement('div');
  wrap.id = 'yn-mob-topbar-actions';
  wrap.className = 'yn-mob-topbar-actions';
  wrap.innerHTML = `
    <button id="yn-mob-btn-search" class="yn-mob-icon-btn" aria-label="Search">
      <svg ${SVG_NS} width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
    </button>
    <button id="yn-mob-btn-theme" class="yn-mob-icon-btn" aria-label="Themes">
      <svg ${SVG_NS} width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="13.5" cy="6.5" r=".7" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".7" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".7" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".7" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>
    </button>
    <button id="yn-mob-btn-sync" class="yn-mob-icon-btn" aria-label="Sync AI Intel">
      <svg ${SVG_NS} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
      <span id="yn-mob-sync-dot" class="yn-mob-sync-dot"></span>
    </button>
  `;
  right.appendChild(wrap);

  wrap.querySelector('#yn-mob-btn-search')?.addEventListener('click', () => {
    haptic(8);
    onSearch?.();
  });
  wrap.querySelector('#yn-mob-btn-theme')?.addEventListener('click', () => {
    haptic(8);
    onOpenTheme?.();
  });
  wrap.querySelector('#yn-mob-btn-sync')?.addEventListener('click', () => {
    haptic(12);
    onSync?.();
  });
}

// =========================================================================
// 2. MATERIAL 3 EXPRESSIVE 5-TAB BOTTOM BAR + "ALL APPS" BOTTOM SHEET
// =========================================================================
function upgradeBottomBarAndSheet({ pageId, onOpenTheme, onSync }) {
  const bar = document.querySelector('.ent-mobbar');
  if (!bar) return;

  const isMoreActive = !PRIMARY_TABS.has(pageId);

  const tabHtml = (id, href, label, iconSvg) => `
    <a class="mob-link ${pageId === id ? 'active' : ''}" href="${href}">
      <span class="mob-pill">
        <svg ${SVG_NS} viewBox="0 0 24 24" fill="none" stroke="currentColor">${iconSvg}</svg>
      </span>
      <span class="mob-lbl">${label}</span>
    </a>
  `;

  bar.innerHTML = `
    ${tabHtml('dashboard', './index.html', 'Home', '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>')}
    ${tabHtml('map', './map.html', 'Map', '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>')}
    ${tabHtml('feed', './feed.html', 'Feed', '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>')}
    ${tabHtml('tools', './tools.html', 'Tools', '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>')}
    <button type="button" id="yn-mob-more-btn" class="mob-link ${isMoreActive ? 'active' : ''}" aria-label="All Apps">
      <span class="mob-pill">
        <svg ${SVG_NS} viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>
        <span id="yn-mob-more-badge" class="mob-badge-dot hidden"></span>
      </span>
      <span class="mob-lbl">Apps</span>
    </button>
  `;

  bar.querySelectorAll('a.mob-link').forEach((a) => {
    a.addEventListener('click', () => haptic(8));
  });

  // Build All-Apps Android Modal Bottom Sheet
  document.getElementById('yn-mob-sheet-backdrop')?.remove();
  const backdrop = document.createElement('div');
  backdrop.id = 'yn-mob-sheet-backdrop';
  backdrop.className = 'yn-mob-sheet-backdrop';
  backdrop.innerHTML = `
    <div id="yn-mob-sheet" class="yn-mob-sheet" role="dialog" aria-label="All Modules">
      <div class="yn-sheet-handle"></div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div>
          <div class="mono" style="font-size:10px;color:var(--brand);font-weight:800;letter-spacing:0.9px;">YUDDHNITI OSINT v5.1</div>
          <div style="font-weight:800;font-size:16px;">All Intelligence Modules</div>
        </div>
        <div class="mono muted" style="text-align:right;font-size:10.5px;line-height:1.35;">
          <div>UTC <strong id="yn-sheet-utc" style="color:var(--text-primary);">--:--</strong></div>
          <div>IST <strong id="yn-sheet-ist" style="color:var(--cyan);">--:--</strong></div>
        </div>
      </div>

      <div class="yn-sheet-app-grid">
        ${ALL_MODULES.map((m) => `
          <a class="yn-sheet-app-tile ${m.id === pageId ? 'active' : ''}" href="${m.href}">
            <div class="yn-sheet-tile-ico">
              <svg ${SVG_NS} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${m.icon}</svg>
            </div>
            <span class="yn-sheet-tile-lbl">${m.label}</span>
            ${m.badge ? '<span id="yn-sheet-alert-badge" class="mob-badge-dot hidden" style="top:8px;right:8px;"></span>' : ''}
          </a>
        `).join('')}
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--border-subtle);">
        <button id="yn-sheet-theme-btn" class="btn btn-sm" style="flex:1;">Theme Studio (19)</button>
        <button id="yn-sheet-sync-btn" class="btn btn-sm" style="flex:1;">Sync AI Now</button>
      </div>

      <button id="yn-mob-install-btn" class="btn btn-primary hidden" style="width:100%;justify-content:center;">
        Install Yuddhniti Android App
      </button>
    </div>
  `;
  document.body.appendChild(backdrop);

  const openSheet = () => {
    haptic(10);
    sheetOpen = true;
    backdrop.classList.add('open');
    armBackButtonTrap();
  };

  const closeSheet = () => {
    if (!sheetOpen) return;
    sheetOpen = false;
    backdrop.classList.remove('open');
  };

  bar.querySelector('#yn-mob-more-btn')?.addEventListener('click', () => {
    if (sheetOpen) closeSheet();
    else openSheet();
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeSheet();
  });

  backdrop.querySelector('#yn-sheet-theme-btn')?.addEventListener('click', () => {
    closeSheet();
    onOpenTheme?.();
  });

  backdrop.querySelector('#yn-sheet-sync-btn')?.addEventListener('click', () => {
    closeSheet();
    onSync?.();
  });

  backdrop.querySelector('#yn-mob-install-btn')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    haptic(14);
    deferredInstallPrompt.prompt();
    try { await deferredInstallPrompt.userChoice; } catch {}
    deferredInstallPrompt = null;
    updateInstallButtonUI();
    closeSheet();
  });

  // Swipe down on the All-Apps sheet to dismiss cleanly
  attachSwipeDownDismiss(backdrop.querySelector('#yn-mob-sheet'), closeSheet);

  // Tick mini UTC/IST clocks inside the Apps sheet
  const tickSheetClocks = () => {
    const now = new Date();
    const u = document.getElementById('yn-sheet-utc');
    const i = document.getElementById('yn-sheet-ist');
    if (u) u.textContent = now.toLocaleTimeString('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: false });
    if (i) i.textContent = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
  };
  tickSheetClocks();
  if (sheetClockTimer) clearInterval(sheetClockTimer);
  sheetClockTimer = setInterval(tickSheetClocks, 15000);

  updateInstallButtonUI();
  return { openSheet, closeSheet };
}

// =========================================================================
// 3. SWIPE-DOWN DISMISS FOR ALL ANDROID BOTTOM SHEETS
// =========================================================================
function attachSwipeDownDismiss(sheetEl, onDismiss, handleEl = null) {
  if (!sheetEl || sheetEl.dataset.swipeBound === '1') return;
  sheetEl.dataset.swipeBound = '1';

  let startY = 0;
  let currentY = 0;
  let dragging = false;

  const target = handleEl || sheetEl;

  target.addEventListener('touchstart', (e) => {
    if (window.innerWidth > 860 || e.touches.length !== 1) return;
    // Only initiate swipe-down if scrolled to the top of the sheet
    if (!handleEl && sheetEl.scrollTop > 4) return;
    startY = e.touches[0].clientY;
    currentY = startY;
    dragging = true;
    sheetEl.style.transition = 'none';
  }, { passive: true });

  target.addEventListener('touchmove', (e) => {
    if (!dragging) return;
    currentY = e.touches[0].clientY;
    const dy = currentY - startY;
    if (dy > 0) {
      sheetEl.style.transform = `translateY(${Math.min(dy, 360)}px)`;
    }
  }, { passive: true });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    const dy = currentY - startY;
    sheetEl.style.transition = '';
    sheetEl.style.transform = '';
    if (dy > 85) {
      haptic(8);
      onDismiss?.();
    }
  };

  target.addEventListener('touchend', endDrag, { passive: true });
  target.addEventListener('touchcancel', endDrag, { passive: true });
}

function wirePageSheetsForSwipe() {
  // Map Intel Dossier (drag from header)
  const dossier = document.getElementById('geo-dossier');
  const dosTop = dossier?.querySelector('.dossier-top');
  if (dossier && dosTop) {
    attachSwipeDownDismiss(dossier, () => {
      document.getElementById('btn-dos-close')?.click();
    }, dosTop);
  }

  // Map GEOINT Stream Sheet (drag from header)
  const geoFeed = document.getElementById('geo-feed');
  const feedHead = geoFeed?.querySelector('.geo-feed-head');
  if (geoFeed && feedHead) {
    attachSwipeDownDismiss(geoFeed, () => {
      geoFeed.classList.remove('mob-open');
    }, feedHead);
  }
}

// =========================================================================
// 4. NATIVE PULL-TO-REFRESH (Scrollable Pages Only — Never on Map/Graph)
// =========================================================================
function wirePullToRefresh(onSync) {
  const stage = document.getElementById('ent-stage');
  if (!stage || stage.classList.contains('no-scroll')) return;

  document.getElementById('yn-ptr-indicator')?.remove();
  const ptr = document.createElement('div');
  ptr.id = 'yn-ptr-indicator';
  ptr.className = 'yn-ptr-indicator';
  ptr.innerHTML = `<svg ${SVG_NS} width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>`;
  document.body.appendChild(ptr);

  let startY = 0;
  let pulling = false;
  let pulledDist = 0;
  const THRESHOLD = 74;

  stage.addEventListener('touchstart', (e) => {
    if (window.innerWidth > 860 || e.touches.length !== 1 || stage.scrollTop > 2) return;
    startY = e.touches[0].clientY;
    pulling = true;
    pulledDist = 0;
  }, { passive: true });

  stage.addEventListener('touchmove', (e) => {
    if (!pulling) return;
    if (stage.scrollTop > 2) { pulling = false; return; }
    const dy = e.touches[0].clientY - startY;
    if (dy <= 0) {
      ptr.style.opacity = '0';
      ptr.style.transform = 'translate(-50%, -64px)';
      return;
    }
    pulledDist = Math.min(110, dy * 0.52);
    const pct = Math.min(1, pulledDist / THRESHOLD);
    ptr.style.opacity = String(pct);
    ptr.style.transform = `translate(-50%, ${Math.round(-40 + pulledDist)}px) rotate(${Math.round(pct * 220)}deg)`;
  }, { passive: true });

  const finishPull = () => {
    if (!pulling) return;
    pulling = false;
    if (pulledDist >= THRESHOLD) {
      haptic(14);
      ptr.style.opacity = '1';
      ptr.style.transform = 'translate(-50%, 14px)';
      ptr.querySelector('svg')?.classList.add('spin');
      Promise.resolve(onSync?.()).finally(() => {
        setTimeout(() => {
          ptr.querySelector('svg')?.classList.remove('spin');
          ptr.style.opacity = '0';
          ptr.style.transform = 'translate(-50%, -64px)';
        }, 450);
      });
    } else {
      ptr.style.opacity = '0';
      ptr.style.transform = 'translate(-50%, -64px)';
    }
    pulledDist = 0;
  };

  stage.addEventListener('touchend', finishPull, { passive: true });
  stage.addEventListener('touchcancel', finishPull, { passive: true });
}

// =========================================================================
// 5. ANDROID HARDWARE / GESTURE BACK BUTTON HANDLING
// =========================================================================
function armBackButtonTrap() {
  if (window.innerWidth > 860 || backTrapArmed) return;
  try {
    history.pushState({ ynMobOverlay: true }, '');
    backTrapArmed = true;
  } catch {}
}

function wireAndroidBackGesture(closeAppsSheet) {
  window.addEventListener('popstate', () => {
    backTrapArmed = false;
    if (window.innerWidth > 860) return;

    // 1. Close All-Apps Sheet
    if (sheetOpen) {
      closeAppsSheet();
      return;
    }
    // 2. Close Theme Studio Drawer
    const studio = document.getElementById('yn-studio-backdrop');
    if (studio) {
      studio.remove();
      return;
    }
    // 3. Close Command Palette or Pin-to-Case Modal
    const modal = document.querySelector('.modal-overlay:not(.hidden)');
    if (modal) {
      if (modal.id === 'global-cmd-modal' || modal.id === 'pin-case-modal') modal.remove();
      else modal.classList.add('hidden');
      return;
    }
    // 4. Close Map Layers Popover
    const layersPop = document.getElementById('geo-layers-pop');
    if (layersPop && !layersPop.classList.contains('hidden')) {
      layersPop.classList.add('hidden');
      document.getElementById('btn-geo-layers')?.classList.remove('active');
      return;
    }
    // 5. Close Map Intel Dossier
    const dos = document.getElementById('geo-dossier');
    if (dos && !dos.classList.contains('hidden')) {
      document.getElementById('btn-dos-close')?.click();
      return;
    }
    // 6. Close Map GEOINT Feed Sheet
    const geoFeed = document.getElementById('geo-feed');
    if (geoFeed && geoFeed.classList.contains('mob-open')) {
      geoFeed.classList.remove('mob-open');
    }
  });
}

// =========================================================================
// PUBLIC API (Called from engine.js)
// =========================================================================
export function syncMobileIndicators({ syncStatus = 'ok', isBusy = false, unreadAlerts = 0 } = {}) {
  const dot = document.getElementById('yn-mob-sync-dot');
  const syncBtn = document.getElementById('yn-mob-btn-sync');
  if (syncBtn) {
    syncBtn.disabled = Boolean(isBusy);
    syncBtn.querySelector('svg')?.classList.toggle('spin', Boolean(isBusy));
  }
  if (dot) {
    dot.className = `yn-mob-sync-dot ${syncStatus === 'syncing' || syncStatus === 'cached' ? 'busy' : syncStatus === 'err' ? 'err' : ''}`;
  }

  const label = unreadAlerts > 99 ? '99+' : unreadAlerts > 0 ? String(unreadAlerts) : '';
  ['yn-mob-more-badge', 'yn-sheet-alert-badge'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = label;
    el.classList.toggle('hidden', unreadAlerts <= 0);
  });
}

export function initMobileNativeShell({ pageId, onSearch, onSync, onOpenTheme }) {
  ensureMobileAssets();
  syncAndroidStatusBarColor(getThemeConfig());
  window.addEventListener('yn:theme-changed', (ev) => syncAndroidStatusBarColor(ev.detail));

  mountMobileTopbarActions({ onSearch, onSync, onOpenTheme });
  const { closeSheet } = upgradeBottomBarAndSheet({ pageId, onOpenTheme, onSync }) || {};
  wirePageSheetsForSwipe();
  wirePullToRefresh(onSync);
  wireAndroidBackGesture(closeSheet || (() => {}));
}