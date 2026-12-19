/*!
 * PeerPulse - WebRTC Peer Locator (ISOLATED Content Script & HUD)
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */
(() => {
  if (window.__PEERPULSE_CONTENT__ || window.__OMETV_LOC_CONTENT__) return;
  window.__PEERPULSE_CONTENT__ = true;
  window.__OMETV_LOC_CONTENT__ = true;

  const DEFAULT_SETTINGS = {
    hudVisible: true,
    hudCollapsed: false,
    hudExpandedDetails: false,
    privacyMode: false,
    autoUniversalHud: true,
    mutedSites: [],
    hudPosition: null,
    hudSize: { width: 276, scale: 0.94 }
  };

  const BRIDGE_NONCE =
    typeof crypto?.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;

  const CURATED_CHAT_SUFFIXES = [
    'ome.tv',
    'ometv.chat',
    'ometv.tv',
    'ometv.live',
    'ometv.org',
    'ome.chat',
    'ome.live',
    'opentalk.to',
    'opentalk.app',
    'opentalk.chat',
    'opentalk.live',
    'monkey.app',
    'monkey.cool',
    'monkeytalk.app',
    'monkeytalk.io',
    'uhmegle.com',
    'uhmingle.com',
    'omegle.com',
    'omegle.cc',
    'omegle.tv',
    'omegleweb.com',
    'omegleapp.me',
    'omegle.fm',
    'minichat.com',
    'chatruletka.com',
    'chatroulette.com',
    'videochat.ru',
    'chatalternative.com',
    'chatrandom.com',
    'camsurf.com',
    'emeraldchat.com',
    'thundr.com',
    'thundr.tv',
    'chitchat.gg',
    'bazoocam.org',
    'camloo.com',
    'shagle.com',
    'tinychat.com',
    'flingster.com',
    'coomeet.com',
    'joingy.com',
    'strangercam.com',
    'azarlive.com',
    'talkwithstranger.com',
    'chatous.com',
    'faceflow.com',
    'chatspin.com'
  ];

  const currentHost = (window.location?.hostname || '').toLowerCase();
  const isCuratedChatSite = CURATED_CHAT_SUFFIXES.some(
    (d) => currentHost === d || currentHost.endsWith(`.${d}`)
  );

  // On non-curated websites, stay completely dormant (no DOM injection) until a real WebRTC peer connects
  let universalActivated = isCuratedChatSite;

  function isSiteMuted() {
    const list = Array.isArray(settings.mutedSites) ? settings.mutedSites : [];
    return list.some((s) => {
      const h = String(s || '').toLowerCase();
      return h && (currentHost === h || currentHost.endsWith(`.${h}`));
    });
  }

  function wakeUniversalHud() {
    if (isSiteMuted() || settings.autoUniversalHud === false) return false;
    if (!universalActivated) {
      universalActivated = true;
    }
    if (!hostEl) {
      createHud();
    } else {
      applySettingsToHud();
    }
    return true;
  }

  function isDescendantWindow(win) {
    if (!win) return false;
    if (win === window) return true;
    try {
      let cur = win;
      let hops = 0;
      while (cur && hops < 10) {
        if (cur === window) return true;
        if (cur.parent === cur) break;
        cur = cur.parent;
        hops += 1;
      }
    } catch (_) {
      return false;
    }
    return false;
  }

  let settings = { ...DEFAULT_SETTINGS };
  let currentPeer = null;
  let currentPcId = null;
  let connectionState = 'waiting';
  let diagnosticNote = '';
  let hookReady = false;
  let nonceVerified = false;
  let lookupSeq = 0;
  let pendingRtt = null;
  let pendingMedia = null;
  let lastMediaSyncAt = 0;
  const closedPcs = new Set();

  let hostEl = null;
  let shadow = null;
  let ui = {};
  let dragState = null;
  let resizeState = null;
  let contextInvalidated = false;
  let timeTimer = null;
  let domObserver = null;
  let enrichPort = null;
  let enrichPortTimer = null;

  function openEnrichmentKeepAlive() {
    if (!isExtensionContextValid()) return;
    try {
      if (enrichPortTimer) clearTimeout(enrichPortTimer);
      if (!enrichPort) {
        enrichPort = chrome.runtime.connect({ name: 'peerpulse-enrichment' });
        enrichPort.onDisconnect.addListener(() => {
          enrichPort = null;
        });
      }
      enrichPortTimer = setTimeout(closeEnrichmentKeepAlive, 12000);
    } catch (_) {}
  }

  function closeEnrichmentKeepAlive() {
    if (enrichPortTimer) {
      clearTimeout(enrichPortTimer);
      enrichPortTimer = null;
    }
    if (enrichPort) {
      try { enrichPort.disconnect(); } catch (_) {}
      enrichPort = null;
    }
  }

  function isExtensionContextValid() {
    if (contextInvalidated) return false;
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch (_) {
      return false;
    }
  }

  function handleContextInvalidated() {
    if (contextInvalidated) return;
    contextInvalidated = true;
    window.removeEventListener('message', handleMainWorldMessage);
    if (timeTimer) {
      clearInterval(timeTimer);
      timeTimer = null;
    }
    if (domObserver) {
      domObserver.disconnect();
      domObserver = null;
    }
    closeEnrichmentKeepAlive();
    if (ui.statusTitle) {
      ui.statusTitle.textContent = 'PeerPulse • Reload Tab';
    }
    if (ui.statusDot) {
      ui.statusDot.className = 'dot disconnected';
    }
  }

  function safeStorageGet(keys, cb) {
    if (!isExtensionContextValid()) {
      handleContextInvalidated();
      return;
    }
    try {
      chrome.storage.local.get(keys, (res) => {
        if (!isExtensionContextValid()) {
          handleContextInvalidated();
          return;
        }
        cb(res || {});
      });
    } catch (_) {
      handleContextInvalidated();
    }
  }

  function safeStorageSet(obj) {
    if (!isExtensionContextValid()) {
      handleContextInvalidated();
      return;
    }
    try {
      chrome.storage.local.set(obj);
    } catch (_) {
      handleContextInvalidated();
    }
  }

  function safeSendMessage(msg, cb) {
    if (!isExtensionContextValid()) {
      handleContextInvalidated();
      return;
    }
    try {
      chrome.runtime.sendMessage(msg, (response) => {
        if (!isExtensionContextValid()) {
          handleContextInvalidated();
          return;
        }
        if (chrome.runtime.lastError) {
          if (cb) cb({ ok: false, error: chrome.runtime.lastError.message || 'Background error' });
          return;
        }
        if (cb) cb(response);
      });
    } catch (_) {
      handleContextInvalidated();
    }
  }

  function publishLiveSession(stateLabel, note = '') {
    if (!universalActivated && stateLabel === 'waiting') return;
    safeStorageSet({
      liveSession: {
        state: stateLabel,
        site: currentHost || 'active-tab',
        hookReady,
        note,
        updatedAt: Date.now()
      }
    });
  }

  function formatLocalTime(timezone, utcOffset, tzAbbr) {
    if (!timezone) return utcOffset || '-';
    try {
      const t = new Intl.DateTimeFormat(undefined, {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).format(new Date());
      const base = utcOffset ? `${t} (${utcOffset})` : t;
      return tzAbbr ? `${base} [${tzAbbr}]` : base;
    } catch (_) {
      return utcOffset || '-';
    }
  }

  function maskIp(ip) {
    if (!ip) return '-';
    if (ip.includes('.')) {
      const parts = ip.split('.');
      return `${parts[0]}.${parts[1]}.•••.•••`;
    }
    return `${ip.slice(0, 8)}••••`;
  }

  function getMountContainer() {
    if (document.fullscreenElement && document.fullscreenElement.nodeType === 1) {
      return document.fullscreenElement;
    }
    return document.documentElement || document.body;
  }

  function ensureHudMounted() {
    if (!hostEl) return;
    const target = getMountContainer();
    if (target && hostEl.parentNode !== target) {
      target.appendChild(hostEl);
    }
  }

  function createHud() {
    if (hostEl) {
      ensureHudMounted();
      return;
    }
    const target = getMountContainer();
    if (!target) return;

    hostEl = document.createElement('div');
    hostEl.id = 'peerpulse-hud-host';
    hostEl.style.cssText = 'all: initial; position: fixed; z-index: 2147483647; pointer-events: none;';
    shadow = hostEl.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      }
      * { box-sizing: border-box; }
      .hud {
        pointer-events: auto;
        position: fixed;
        top: 14px;
        right: 14px;
        width: 276px;
        max-width: calc(100vw - 16px);
        background: rgba(11, 13, 17, 0.94);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        border: 1px solid #262E3A;
        border-radius: 12px;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.62), 0 0 0 1px rgba(255, 255, 255, 0.04) inset;
        color: #F0F3F6;
        font-size: 11px;
        line-height: 1.38;
        user-select: none;
        overflow: hidden;
        transition: opacity 0.16s ease;
      }
      .hud.hidden { display: none; }
      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 7px 10px;
        background: #12161D;
        border-bottom: 1px solid #222934;
        cursor: grab;
        touch-action: none;
      }
      .header:active { cursor: grabbing; }
      .brand {
        display: flex;
        align-items: center;
        gap: 7px;
        font-weight: 600;
        font-size: 11.5px;
        color: #F0F3F6;
        min-width: 0;
      }
      .brand-mark {
        width: 15px;
        height: 15px;
        flex-shrink: 0;
      }
      .brand span:last-child {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #6B7280;
        flex-shrink: 0;
      }
      .dot.connecting {
        background: #F59E0B;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.2);
      }
      .dot.connected {
        background: #10B981;
        box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.22);
      }
      .dot.disconnected { background: #64748B; }
      .controls {
        display: flex;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      .icon-btn {
        background: transparent;
        border: 1px solid transparent;
        color: #8B949E;
        width: 22px;
        height: 22px;
        border-radius: 6px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        text-decoration: none;
        transition: background 0.14s, color 0.14s, border-color 0.14s;
      }
      .icon-btn svg {
        width: 13px;
        height: 13px;
        stroke: currentColor;
        fill: none;
        stroke-width: 1.85;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .icon-btn:hover {
        background: #1C222C;
        color: #F8FAFC;
      }
      .icon-btn.active {
        color: #34D399;
        background: rgba(16, 185, 129, 0.14);
        border-color: rgba(16, 185, 129, 0.35);
      }
      .icon-btn.disabled {
        opacity: 0.3;
        pointer-events: none;
      }
      .body {
        padding: 9px 10px;
        display: flex;
        flex-direction: column;
        gap: 7px;
        max-height: calc(100vh - 76px);
        overflow-y: auto;
        scrollbar-width: thin;
        scrollbar-color: #2A323F transparent;
      }
      .body::-webkit-scrollbar { width: 4px; }
      .body::-webkit-scrollbar-thumb { background: #2D3644; border-radius: 99px; }
      .hud.collapsed .body { display: none; }
      .hud.collapsed .header { border-bottom: none; }
      .hud.collapsed { width: auto !important; min-width: 204px; }

      .empty-state {
        text-align: center;
        padding: 11px 6px;
        color: #9CA3AF;
        font-size: 11px;
        line-height: 1.42;
      }
      .empty-sub {
        margin-top: 4px;
        font-size: 10px;
        color: #6E7785;
      }

      .hero-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .country-pill {
        min-width: 34px;
        height: 28px;
        padding: 0 6px;
        border-radius: 7px;
        background: #161C24;
        border: 1px solid #2A3342;
        color: #34D399;
        font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
        font-size: 11.5px;
        font-weight: 700;
        letter-spacing: 0.5px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .loc-text {
        min-width: 0;
        flex: 1;
      }
      .primary-loc {
        font-size: 12.5px;
        font-weight: 700;
        color: #F8FAFC;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .secondary-loc {
        font-size: 11px;
        color: #8B949E;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .quick-map-btn {
        background: #10B981;
        color: #06281E;
        text-decoration: none;
        font-size: 10.5px;
        font-weight: 700;
        padding: 5px 9px;
        border-radius: 7px;
        flex-shrink: 0;
        transition: filter 0.15s;
      }
      .quick-map-btn:hover { filter: brightness(1.08); }
      .quick-map-btn.disabled { opacity: 0.35; pointer-events: none; }

      .badges {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .badge {
        font-size: 9.5px;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 5px;
        letter-spacing: 0.15px;
      }
      .badge-clean {
        background: rgba(16, 185, 129, 0.12);
        color: #34D399;
        border: 1px solid rgba(16, 185, 129, 0.28);
      }
      .badge-warn {
        background: rgba(245, 158, 11, 0.13);
        color: #FBBF24;
        border: 1px solid rgba(245, 158, 11, 0.3);
      }
      .badge-relay {
        background: rgba(96, 165, 250, 0.13);
        color: #93C5FD;
        border: 1px solid rgba(96, 165, 250, 0.3);
      }
      .badge-mobile {
        background: rgba(167, 139, 250, 0.14);
        color: #C4B5FD;
        border: 1px solid rgba(167, 139, 250, 0.32);
      }
      .badge-neutral {
        background: #161B22;
        color: #CBD5E1;
        border: 1px solid #262E3B;
      }

      .signal-hint {
        font-size: 10.5px;
        color: #9CA3AF;
        padding: 0 2px;
      }

      .area-box {
        background: #131820;
        border: 1px solid #252D3A;
        border-left: 2px solid #10B981;
        border-radius: 8px;
        padding: 7px 9px;
        font-size: 11px;
        color: #E5E7EB;
        user-select: text;
      }
      .landmark-line {
        color: #34D399;
        font-weight: 600;
        font-size: 10.5px;
        margin-top: 3px;
      }

      .grid {
        display: grid;
        grid-template-columns: 58px 1fr;
        gap: 5px 8px;
        background: #12161D;
        border: 1px solid #222934;
        border-radius: 9px;
        padding: 8px 9px;
      }
      .label {
        color: #8691A1;
        font-size: 10.5px;
        font-weight: 500;
        align-self: center;
      }
      .value {
        color: #E5E7EB;
        font-size: 11px;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        user-select: text;
      }
      .row-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 5px;
        min-width: 0;
      }
      .btn-group {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .mono-text {
        font-family: ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace;
        font-variant-numeric: tabular-nums;
        color: #34D399;
        font-size: 10.5px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        user-select: text;
      }
      .mini-btn {
        background: #19202A;
        border: 1px solid #2B3544;
        color: #CBD5E1;
        font-size: 10px;
        font-weight: 600;
        padding: 2px 6px;
        border-radius: 5px;
        cursor: pointer;
        text-decoration: none;
        flex-shrink: 0;
      }
      .mini-btn:hover { background: #232C3A; color: #FFFFFF; }
      .mini-btn.disabled { opacity: 0.35; pointer-events: none; }

      .details-toggle {
        display: flex;
        align-items: center;
        justify-content: space-between;
        background: transparent;
        border: none;
        color: #8B949E;
        font-size: 10.5px;
        font-weight: 600;
        padding: 2px 2px 0;
        cursor: pointer;
        width: 100%;
      }
      .details-toggle:hover { color: #F0F3F6; }

      .extra-grid {
        display: none;
        grid-template-columns: 64px 1fr;
        gap: 4px 8px;
        background: #0E1217;
        border: 1px solid #222934;
        border-radius: 8px;
        padding: 7px 9px;
      }
      .extra-grid.open { display: grid; }

      .hud-credit {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 5px 14px 0 0;
        border-top: 1px solid rgba(255, 255, 255, 0.05);
        font-size: 9.5px;
        color: #6B7280;
        font-family: ui-monospace, Consolas, monospace;
      }
      .hud-credit strong { color: #9CA3AF; font-weight: 600; }

      .resize-handle {
        position: absolute;
        right: 3px;
        bottom: 3px;
        width: 14px;
        height: 14px;
        cursor: nwse-resize;
        touch-action: none;
        opacity: 0.55;
        transition: opacity 0.15s;
      }
      .resize-handle:hover { opacity: 1; }
      .resize-handle::before {
        content: "";
        position: absolute;
        right: 3px;
        bottom: 3px;
        width: 8px;
        height: 8px;
        border-right: 2px solid #10B981;
        border-bottom: 2px solid #10B981;
        border-bottom-right-radius: 2px;
      }
      .hud.collapsed .resize-handle { display: none; }
    `;

    const hud = document.createElement('div');
    hud.className = 'hud';
    hud.innerHTML = `
      <div class="header" id="dragHeader">
        <div class="brand">
          <svg class="brand-mark" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="0.5" y="0.5" width="15" height="15" rx="3.5" fill="#0B0D11" stroke="#2D3748" stroke-width="1"/>
            <circle cx="8" cy="8" r="5" fill="none" stroke="#10B981" stroke-width="1.6"/>
            <circle cx="8" cy="8" r="2.1" fill="#F59E0B"/>
          </svg>
          <span class="dot" id="statusDot"></span>
          <span id="statusTitle">PeerPulse</span>
        </div>
        <div class="controls">
          <a class="icon-btn disabled" id="hdrMapBtn" href="#" target="_blank" rel="noopener noreferrer" title="Open in Google Maps">
            <svg viewBox="0 0 24 24"><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z"/><circle cx="12" cy="11" r="2.2"/></svg>
          </a>
          <button class="icon-btn" id="privacyBtn" title="Hide / Show IP Address (Alt+Shift+M)">
            <svg viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>
          </button>
          <button class="icon-btn" id="collapseBtn" title="Minimize / Expand">
            <svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>
          </button>
          <button class="icon-btn" id="closeBtn" title="Hide Box (Alt+Shift+P)">
            <svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
      </div>
      <div class="body">
        <div class="empty-state" id="emptyState">
          <div id="emptyTitle">Ready to find location…</div>
          <div class="empty-sub" id="emptySub">Match with someone on video chat. Their city, country, distance, and provider appear automatically.</div>
        </div>
        <div id="peerContent" style="display:none; flex-direction:column; gap:7px;">
          <div class="hero-row">
            <div class="country-pill" id="flagEl">-</div>
            <div class="loc-text">
              <div class="primary-loc" id="primaryLocEl">-</div>
              <div class="secondary-loc" id="secondaryLocEl">-</div>
            </div>
            <a class="quick-map-btn disabled" id="mapLink" href="#" target="_blank" rel="noopener noreferrer">Maps ↗</a>
          </div>
          <div class="badges" id="badgesEl"></div>
          <div class="signal-hint" id="signalHintEl" style="display:none;"></div>
          <div class="area-box" id="areaBox">
            <div id="areaTextEl">-</div>
            <div class="landmark-line" id="dbCitiesEl" style="display:none;"></div>
          </div>
          <div class="grid">
            <div class="label">Using</div>
            <div class="value" id="connModeEl">-</div>

            <div class="label">Provider</div>
            <div class="value" id="ispEl">-</div>

            <div class="label">Time</div>
            <div class="value" id="timeEl">-</div>

            <div class="label">IP</div>
            <div class="row-actions">
              <span class="mono-text" id="ipEl">-</span>
              <button class="mini-btn" id="copyIpBtn">Copy</button>
            </div>

            <div class="label">Map Pin</div>
            <div class="row-actions">
              <span class="mono-text" id="coordsEl">-</span>
              <div class="btn-group">
                <button class="mini-btn" id="copyCoordsBtn">Copy</button>
                <a class="mini-btn disabled" id="satLink" href="#" target="_blank" rel="noopener noreferrer">Sat ↗</a>
              </div>
            </div>
          </div>
          <button class="details-toggle" id="detailsToggle" type="button">
            <span>More details</span>
            <span id="detailsArrow">▾</span>
          </button>
          <div class="extra-grid" id="extraGrid">
            <div class="label">State</div>
            <div class="value" id="stateEl">-</div>

            <div class="label">Area</div>
            <div class="value" id="districtEl">-</div>

            <div class="label">ZIP Code</div>
            <div class="value" id="postalEl">-</div>

            <div class="label">Distance</div>
            <div class="value" id="distanceEl">-</div>

            <div class="label">Dial / Cur</div>
            <div class="value" id="localeEl">-</div>

            <div class="label">Website</div>
            <div class="value" id="ispDomainEl">-</div>

            <div class="label">Server</div>
            <div class="value" id="rdnsEl">-</div>

            <div class="label">City Hub</div>
            <div class="value" id="ptrPopEl">-</div>

            <div class="label">IP Block</div>
            <div class="value" id="bgpEl">-</div>

            <div class="label">Video</div>
            <div class="value" id="videoEl">-</div>

            <div class="label">Audio</div>
            <div class="value" id="audioEl">-</div>

            <div class="label">App</div>
            <div class="value" id="engineEl">-</div>

            <div class="label">Speed</div>
            <div class="value" id="webrtcEl">-</div>

            <div class="label">Source</div>
            <div class="value" id="providerEl">-</div>
          </div>
          <div class="hud-credit">
            <span>PeerPulse v3.0</span>
            <span>by <strong>Ved Mangukiya</strong></span>
          </div>
        </div>
      </div>
      <div class="resize-handle" id="resizeHandle" title="Drag to resize HUD"></div>
    `;

    shadow.appendChild(style);
    shadow.appendChild(hud);
    target.appendChild(hostEl);

    ui = {
      hud,
      dragHeader: shadow.getElementById('dragHeader'),
      statusDot: shadow.getElementById('statusDot'),
      statusTitle: shadow.getElementById('statusTitle'),
      hdrMapBtn: shadow.getElementById('hdrMapBtn'),
      privacyBtn: shadow.getElementById('privacyBtn'),
      collapseBtn: shadow.getElementById('collapseBtn'),
      closeBtn: shadow.getElementById('closeBtn'),
      emptyState: shadow.getElementById('emptyState'),
      emptyTitle: shadow.getElementById('emptyTitle'),
      emptySub: shadow.getElementById('emptySub'),
      peerContent: shadow.getElementById('peerContent'),
      flagEl: shadow.getElementById('flagEl'),
      primaryLocEl: shadow.getElementById('primaryLocEl'),
      secondaryLocEl: shadow.getElementById('secondaryLocEl'),
      mapLink: shadow.getElementById('mapLink'),
      badgesEl: shadow.getElementById('badgesEl'),
      signalHintEl: shadow.getElementById('signalHintEl'),
      areaTextEl: shadow.getElementById('areaTextEl'),
      dbCitiesEl: shadow.getElementById('dbCitiesEl'),
      connModeEl: shadow.getElementById('connModeEl'),
      ispEl: shadow.getElementById('ispEl'),
      timeEl: shadow.getElementById('timeEl'),
      ipEl: shadow.getElementById('ipEl'),
      copyIpBtn: shadow.getElementById('copyIpBtn'),
      coordsEl: shadow.getElementById('coordsEl'),
      copyCoordsBtn: shadow.getElementById('copyCoordsBtn'),
      satLink: shadow.getElementById('satLink'),
      detailsToggle: shadow.getElementById('detailsToggle'),
      detailsArrow: shadow.getElementById('detailsArrow'),
      extraGrid: shadow.getElementById('extraGrid'),
      stateEl: shadow.getElementById('stateEl'),
      districtEl: shadow.getElementById('districtEl'),
      postalEl: shadow.getElementById('postalEl'),
      distanceEl: shadow.getElementById('distanceEl'),
      localeEl: shadow.getElementById('localeEl'),
      ispDomainEl: shadow.getElementById('ispDomainEl'),
      rdnsEl: shadow.getElementById('rdnsEl'),
      ptrPopEl: shadow.getElementById('ptrPopEl'),
      bgpEl: shadow.getElementById('bgpEl'),
      videoEl: shadow.getElementById('videoEl'),
      audioEl: shadow.getElementById('audioEl'),
      engineEl: shadow.getElementById('engineEl'),
      webrtcEl: shadow.getElementById('webrtcEl'),
      providerEl: shadow.getElementById('providerEl'),
      resizeHandle: shadow.getElementById('resizeHandle')
    };

    bindHudEvents();
    applySettingsToHud();
    renderHud();
    startDomGuard();
  }

  function startDomGuard() {
    if (domObserver || !document.documentElement) return;
    domObserver = new MutationObserver(() => {
      if (hostEl && !hostEl.isConnected) {
        ensureHudMounted();
      }
    });
    domObserver.observe(document.documentElement, { childList: true });
    document.addEventListener('fullscreenchange', ensureHudMounted);
  }

  function bindHudEvents() {
    ui.privacyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      settings.privacyMode = !settings.privacyMode;
      safeStorageSet({ privacyMode: settings.privacyMode });
      applySettingsToHud();
      renderHud();
    });

    ui.collapseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      settings.hudCollapsed = !settings.hudCollapsed;
      safeStorageSet({ hudCollapsed: settings.hudCollapsed });
      applySettingsToHud();
    });

    ui.closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      settings.hudVisible = false;
      safeStorageSet({ hudVisible: false });
      applySettingsToHud();
    });

    ui.detailsToggle.addEventListener('click', () => {
      settings.hudExpandedDetails = !settings.hudExpandedDetails;
      safeStorageSet({ hudExpandedDetails: settings.hudExpandedDetails });
      applySettingsToHud();
    });

    ui.copyIpBtn.addEventListener('click', async () => {
      if (!currentPeer?.ip) return;
      try {
        await navigator.clipboard.writeText(currentPeer.ip);
        ui.copyIpBtn.textContent = 'Copied';
        setTimeout(() => {
          if (ui.copyIpBtn) ui.copyIpBtn.textContent = 'Copy';
        }, 1200);
      } catch (_) {}
    });

    ui.copyCoordsBtn.addEventListener('click', async () => {
      if (typeof currentPeer?.lat !== 'number' || typeof currentPeer?.lon !== 'number') return;
      const coords = `${currentPeer.lat.toFixed(6)}, ${currentPeer.lon.toFixed(6)}`;
      try {
        await navigator.clipboard.writeText(coords);
        ui.copyCoordsBtn.textContent = 'Copied';
        setTimeout(() => {
          if (ui.copyCoordsBtn) ui.copyCoordsBtn.textContent = 'Copy';
        }, 1200);
      } catch (_) {}
    });

    ui.dragHeader.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a')) return;
      const rect = ui.hud.getBoundingClientRect();
      try { ui.dragHeader.setPointerCapture(e.pointerId); } catch (_) {}
      dragState = {
        pointerId: e.pointerId,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top
      };
      e.preventDefault();
    });

    ui.dragHeader.addEventListener('pointermove', (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId || !ui.hud) return;
      const scale = Number(settings.hudSize?.scale) || 1;
      const maxLeft = Math.max(8, window.innerWidth - ui.hud.offsetWidth * scale - 8);
      const maxTop = Math.max(8, window.innerHeight - 48);
      const left = Math.min(Math.max(8, e.clientX - dragState.offsetX), maxLeft);
      const top = Math.min(Math.max(8, e.clientY - dragState.offsetY), maxTop);
      ui.hud.style.left = `${Math.round(left)}px`;
      ui.hud.style.top = `${Math.round(top)}px`;
      ui.hud.style.right = 'auto';
      ui.hud.style.transformOrigin = 'top left';
    });

    const endDrag = (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId || !ui.hud) return;
      try { ui.dragHeader.releasePointerCapture(e.pointerId); } catch (_) {}
      dragState = null;
      const rect = ui.hud.getBoundingClientRect();
      settings.hudPosition = { left: Math.round(rect.left), top: Math.round(rect.top) };
      safeStorageSet({ hudPosition: settings.hudPosition });
    };
    ui.dragHeader.addEventListener('pointerup', endDrag);
    ui.dragHeader.addEventListener('pointercancel', endDrag);

    ui.resizeHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      try { ui.resizeHandle.setPointerCapture(e.pointerId); } catch (_) {}
      const rect = ui.hud.getBoundingClientRect();
      const currentSize = settings.hudSize || { width: 276, scale: 0.94 };
      const scale = Number(currentSize.scale) || 0.94;
      ui.hud.style.left = `${Math.round(rect.left)}px`;
      ui.hud.style.top = `${Math.round(rect.top)}px`;
      ui.hud.style.right = 'auto';
      ui.hud.style.transformOrigin = 'top left';
      resizeState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startWidth: Number(currentSize.width) || 276,
        startScale: scale
      };
    });

    ui.resizeHandle.addEventListener('pointermove', (e) => {
      if (!resizeState || e.pointerId !== resizeState.pointerId || !ui.hud) return;
      const dx = (e.clientX - resizeState.startX) / resizeState.startScale;
      const dy = e.clientY - resizeState.startY;
      const newWidth = Math.round(Math.min(Math.max(228, resizeState.startWidth + dx), 440));
      const newScale = Number(
        Math.min(Math.max(0.75, resizeState.startScale + dy / 340), 1.25).toFixed(2)
      );
      settings.hudSize = { width: newWidth, scale: newScale };
      applySettingsToHud();
    });

    const endResize = (e) => {
      if (!resizeState || e.pointerId !== resizeState.pointerId || !ui.hud) return;
      try { ui.resizeHandle.releasePointerCapture(e.pointerId); } catch (_) {}
      resizeState = null;
      const rect = ui.hud.getBoundingClientRect();
      settings.hudPosition = { left: Math.round(rect.left), top: Math.round(rect.top) };
      safeStorageSet({ hudSize: settings.hudSize, hudPosition: settings.hudPosition });
    };
    ui.resizeHandle.addEventListener('pointerup', endResize);
    ui.resizeHandle.addEventListener('pointercancel', endResize);

    window.addEventListener('resize', () => {
      if (ui.hud) applySettingsToHud();
    });

    window.addEventListener('keydown', (e) => {
      if (!e.altKey || !e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === 'p') {
        universalActivated = true;
        settings.hudVisible = !settings.hudVisible;
        safeStorageSet({ hudVisible: settings.hudVisible });
        if (!hostEl) createHud();
        applySettingsToHud();
      } else if (k === 'm') {
        settings.privacyMode = !settings.privacyMode;
        safeStorageSet({ privacyMode: settings.privacyMode });
        if (hostEl) {
          applySettingsToHud();
          renderHud();
        }
      }
    });
  }

  function applySettingsToHud() {
    if (!ui.hud) return;
    const shouldShow = Boolean(settings.hudVisible) && universalActivated && !isSiteMuted();
    ui.hud.classList.toggle('hidden', !shouldShow);
    ui.hud.classList.toggle('collapsed', Boolean(settings.hudCollapsed));
    ui.collapseBtn.innerHTML = settings.hudCollapsed
      ? '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>';
    ui.privacyBtn.classList.toggle('active', Boolean(settings.privacyMode));

    if (ui.extraGrid && ui.detailsArrow) {
      const open = Boolean(settings.hudExpandedDetails);
      ui.extraGrid.classList.toggle('open', open);
      ui.detailsArrow.textContent = open ? '▴' : '▾';
    }

    const size = settings.hudSize || { width: 276, scale: 0.94 };
    const width = Math.min(Math.max(228, Number(size.width) || 276), 440);
    const scale = Math.min(Math.max(0.75, Number(size.scale) || 0.94), 1.25);
    ui.hud.style.width = `${width}px`;
    ui.hud.style.transform = scale === 1 ? 'none' : `scale(${scale})`;

    if (settings.hudPosition && typeof settings.hudPosition.left === 'number') {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const maxLeft = Math.max(8, Math.floor(vw - width * scale - 8));
      const maxTop = Math.max(8, Math.floor(vh - 60));
      const left = Math.min(Math.max(8, settings.hudPosition.left), maxLeft);
      const top = Math.min(Math.max(8, settings.hudPosition.top), maxTop);
      ui.hud.style.transformOrigin = 'top left';
      ui.hud.style.left = `${left}px`;
      ui.hud.style.top = `${top}px`;
      ui.hud.style.right = 'auto';
    } else {
      ui.hud.style.transformOrigin = 'top right';
      ui.hud.style.left = 'auto';
      ui.hud.style.top = '14px';
      ui.hud.style.right = '14px';
    }
  }

  function addBadge(text, className) {
    const span = document.createElement('span');
    span.className = `badge ${className}`;
    span.textContent = text;
    ui.badgesEl.appendChild(span);
  }

  function renderHud() {
    if (!ui.hud) return;

    ui.statusDot.className = `dot ${connectionState}`;
    const titleMap = {
      waiting: hookReady ? 'PeerPulse • Ready' : 'PeerPulse • Standby',
      connecting: 'PeerPulse • Finding…',
      connected: 'PeerPulse • Found',
      disconnected: 'PeerPulse • Next Match'
    };
    ui.statusTitle.textContent = titleMap[connectionState] || 'PeerPulse';

    if (!currentPeer) {
      ui.emptyState.style.display = 'block';
      ui.peerContent.style.display = 'none';
      ui.hdrMapBtn.href = '#';
      ui.hdrMapBtn.classList.add('disabled');

      if (diagnosticNote) {
        ui.emptyTitle.textContent = 'Location hidden on this match';
        ui.emptySub.textContent = diagnosticNote;
      } else if (connectionState === 'connecting') {
        ui.emptyTitle.textContent = 'Finding location…';
        ui.emptySub.textContent = 'Matching with person and checking city, provider, and map…';
      } else {
        ui.emptyTitle.textContent = hookReady ? 'Ready - match with someone' : 'Waiting for video match…';
        ui.emptySub.textContent = 'Match with someone on video chat. Their city, country, distance, and provider appear automatically.';
      }
      return;
    }

    ui.emptyState.style.display = 'none';
    ui.peerContent.style.display = 'flex';

    const stateName = currentPeer.state || currentPeer.region || '';
    const primaryParts = [currentPeer.city, stateName].filter((v, i, a) => v && a.indexOf(v) === i);
    ui.flagEl.textContent = (currentPeer.countryCode || '-').toUpperCase();
    ui.primaryLocEl.textContent = primaryParts.join(', ') || currentPeer.country || 'Unknown Location';
    const countryLine = [
      currentPeer.country,
      currentPeer.callingCode ? `(${currentPeer.callingCode})` : '',
      currentPeer.continent
    ].filter(Boolean).join(' • ');
    ui.secondaryLocEl.textContent = countryLine || '-';

    ui.badgesEl.innerHTML = '';
    if (currentPeer.candidateType === 'relay') {
      addBadge('Hidden by Server', 'badge-warn');
    } else if (currentPeer.anycast) {
      addBadge('Shared Server', 'badge-warn');
    } else if (currentPeer.proxy) {
      addBadge('VPN / Proxy', 'badge-warn');
    } else if (currentPeer.hosting) {
      addBadge('Cloud Server', 'badge-warn');
    } else if (currentPeer.signalClass === 'mobile' || currentPeer.mobile) {
      addBadge('Mobile Data 4G/5G', 'badge-mobile');
    } else {
      addBadge('Home Wi-Fi', 'badge-clean');
    }

    if (currentPeer.consensusStatus === 'verified') {
      addBadge(`High Match ${currentPeer.accuracyScore || ''}%`.trim(), 'badge-clean');
    } else if (currentPeer.consensusStatus === 'majority') {
      addBadge(`Likely ${currentPeer.accuracyScore || ''}%`.trim(), 'badge-relay');
    } else if (currentPeer.consensusStatus === 'mixed') {
      addBadge(`Approx ${currentPeer.accuracyScore || ''}%`.trim(), 'badge-warn');
    }

    if (currentPeer.distanceText) {
      addBadge(currentPeer.distanceText.replace(' from you', ''), 'badge-neutral');
    }
    if (typeof currentPeer.rttMs === 'number') {
      addBadge(`${currentPeer.rttMs} ms ping`, 'badge-neutral');
    }
    if (currentPeer.physicsStatus === 'impossible') {
      addBadge('Likely VPN', 'badge-warn');
    } else if (currentPeer.physicsStatus === 'unlikely') {
      addBadge('Closer Than Shown', 'badge-warn');
    } else if (currentPeer.physicsStatus === 'consistent') {
      addBadge('Speed Check OK', 'badge-clean');
    }
    if (currentPeer.ptrPopCode) {
      addBadge(`Hub: ${currentPeer.ptrPopCode}`, 'badge-relay');
    }
    const dev = currentPeer.media?.deviceVerdict;
    if (dev?.label) {
      addBadge(dev.label, dev.virtualCamSuspected ? 'badge-warn' : 'badge-neutral');
    }
    if (Array.isArray(currentPeer.shodanPorts) && currentPeer.shodanPorts.length) {
      const portsPreview = currentPeer.shodanPorts.slice(0, 4).join(',');
      const tagStr = currentPeer.shodanTags?.length ? ` (${currentPeer.shodanTags.join(',')})` : '';
      addBadge(`Ports ${portsPreview}${tagStr}`, currentPeer.shodanTags?.length ? 'badge-warn' : 'badge-neutral');
    }
    const vid = currentPeer.media?.video;
    if (vid && vid.width > 0 && vid.height > 0) {
      const fpsStr = typeof vid.fps === 'number' ? ` ${vid.fps}fps` : '';
      addBadge(`${vid.width}×${vid.height}${fpsStr}`, 'badge-neutral');
    }

    const combinedHint = [
      currentPeer.physicsStatus === 'impossible' || currentPeer.physicsStatus === 'unlikely'
        ? currentPeer.physicsNote
        : '',
      currentPeer.vpnDetourScore >= 45 && currentPeer.vpnDetourLabel ? currentPeer.vpnDetourLabel : '',
      currentPeer.signalHint
    ].filter(Boolean).join(' • ');

    if (combinedHint) {
      ui.signalHintEl.style.display = 'block';
      ui.signalHintEl.textContent = combinedHint;
    } else {
      ui.signalHintEl.style.display = 'none';
    }

    ui.areaTextEl.textContent = currentPeer.consensusLabel || currentPeer.fullLocationText || 'Checking location sources…';

    if (ui.dbCitiesEl) {
      if (currentPeer.dbCitiesText) {
        ui.dbCitiesEl.style.display = 'block';
        ui.dbCitiesEl.textContent = `Checked: ${currentPeer.dbCitiesText}`;
      } else if (!currentPeer.enriched) {
        ui.dbCitiesEl.style.display = 'block';
        ui.dbCitiesEl.textContent = 'Double-checking across 12+ location sources…';
      } else {
        ui.dbCitiesEl.style.display = 'none';
        ui.dbCitiesEl.textContent = '';
      }
    }

    const connLabel = [
      currentPeer.connectionMode || (currentPeer.mobile ? 'SIM Card / Cellular' : 'Wi-Fi / Broadband'),
      currentPeer.accessTech,
      currentPeer.ipAssignment
    ].filter(Boolean).join(' • ');
    ui.connModeEl.textContent = connLabel;
    ui.connModeEl.title = connLabel;

    const ispLabel = [currentPeer.isp || currentPeer.org, currentPeer.asn].filter(Boolean).join(' • ');
    ui.ispEl.textContent = ispLabel || 'Unknown ISP';
    ui.ispEl.title = ispLabel;

    ui.timeEl.textContent = formatLocalTime(currentPeer.timezone, currentPeer.utcOffset, currentPeer.tzAbbr);
    const maskedOrIp = settings.privacyMode ? maskIp(currentPeer.ip) : currentPeer.ip;
    ui.ipEl.textContent = currentPeer.ipVersion ? `${maskedOrIp} (${currentPeer.ipVersion})` : maskedOrIp;

    const hasCoords = typeof currentPeer.lat === 'number' && typeof currentPeer.lon === 'number';
    if (hasCoords) {
      ui.coordsEl.textContent = `${currentPeer.lat.toFixed(4)}, ${currentPeer.lon.toFixed(4)}`;
      const gMapsUrl = `https://www.google.com/maps?q=${currentPeer.lat},${currentPeer.lon}`;
      const satUrl = `https://www.google.com/maps/@?api=1&map_action=map&center=${currentPeer.lat},${currentPeer.lon}&zoom=16&basemap=satellite`;
      ui.mapLink.href = gMapsUrl;
      ui.hdrMapBtn.href = gMapsUrl;
      ui.satLink.href = satUrl;
      ui.mapLink.classList.remove('disabled');
      ui.hdrMapBtn.classList.remove('disabled');
      ui.satLink.classList.remove('disabled');
      ui.copyCoordsBtn.style.display = 'inline-block';
    } else {
      ui.coordsEl.textContent = 'Unavailable';
      ui.mapLink.href = '#';
      ui.hdrMapBtn.href = '#';
      ui.satLink.href = '#';
      ui.mapLink.classList.add('disabled');
      ui.hdrMapBtn.classList.add('disabled');
      ui.satLink.classList.add('disabled');
      ui.copyCoordsBtn.style.display = 'none';
    }

    ui.stateEl.textContent = stateName || 'Unavailable';
    const districtCity = [currentPeer.district, currentPeer.city]
      .filter((v, i, a) => Boolean(v) && a.indexOf(v) === i)
      .join(', ');
    ui.districtEl.textContent = districtCity || 'Unavailable';
    ui.postalEl.textContent = currentPeer.postal
      ? `${currentPeer.postal}${currentPeer.postalSource === 'isp-geofeed' ? ' (ISP Geofeed)' : currentPeer.postalSource === 'nominatim-median' ? ' (Median)' : ''}`
      : 'Unavailable';
    ui.distanceEl.textContent = currentPeer.distanceText || 'Unavailable';
    const currStr = currentPeer.currency
      ? `${currentPeer.currency}${currentPeer.currencySymbol ? ` (${currentPeer.currencySymbol})` : ''}`
      : '';
    ui.localeEl.textContent = [currentPeer.callingCode, currStr, currentPeer.capital ? `Cap: ${currentPeer.capital}` : '']
      .filter(Boolean)
      .join(' • ') || 'Unavailable';
    ui.ispDomainEl.textContent = currentPeer.ispDomain || 'Unavailable';
    ui.rdnsEl.textContent = currentPeer.rdns || 'None';
    ui.rdnsEl.title = currentPeer.rdns || '';
    if (ui.ptrPopEl) {
      ui.ptrPopEl.textContent = currentPeer.ptrPopCode
        ? `${currentPeer.ptrPopCode} (${currentPeer.ptrPopCity})`
        : (currentPeer.ipmapIata ? `${currentPeer.ipmapIata} (RIPE IPmap)` : 'None');
    }
    if (ui.bgpEl) {
      ui.bgpEl.textContent = currentPeer.bgpPrefix || 'Unavailable';
    }
    if (ui.videoEl) {
      const v = currentPeer.media?.video;
      if (v && v.width > 0) {
        const parts = [
          `${v.width}×${v.height}`,
          v.streamMegapixels ? `${v.streamMegapixels} MP` : '',
          typeof v.fps === 'number' ? `${v.fps}fps` : '',
          v.codec || '',
          typeof v.bitrateKbps === 'number' ? `${v.bitrateKbps} kbps` : ''
        ].filter(Boolean);
        ui.videoEl.textContent = parts.join(' • ');
        ui.videoEl.title = [v.orientation, v.decoderImpl].filter(Boolean).join(' • ');
      } else {
        ui.videoEl.textContent = 'Waiting for frames…';
      }
    }
    if (ui.audioEl) {
      const a = currentPeer.media?.audio;
      if (a && (a.codec || typeof a.audioLevelPct === 'number')) {
        ui.audioEl.textContent = [
          a.codec || 'Audio',
          typeof a.bitrateKbps === 'number' ? `${a.bitrateKbps} kbps` : '',
          typeof a.audioLevelPct === 'number' ? `Vol ${a.audioLevelPct}%` : ''
        ].filter(Boolean).join(' • ');
      } else {
        ui.audioEl.textContent = 'Waiting…';
      }
    }
    if (ui.engineEl) {
      const sdpFp = currentPeer.media?.sdpFingerprint;
      const orient = currentPeer.media?.video?.orientation || '';
      ui.engineEl.textContent = [sdpFp?.browserEngineClue, orient].filter(Boolean).join(' • ') || 'Unavailable';
      ui.engineEl.title = ui.engineEl.textContent;
    }
    const webrtcParts = [
      currentPeer.candidateType ? currentPeer.candidateType.toUpperCase() : '',
      currentPeer.protocol ? currentPeer.protocol.toUpperCase() : '',
      currentPeer.port ? `:${currentPeer.port}` : '',
      typeof currentPeer.rttMs === 'number' ? `${currentPeer.rttMs} ms` : ''
    ].filter(Boolean);
    ui.webrtcEl.textContent = webrtcParts.join(' • ') || 'Unavailable';
    ui.providerEl.textContent = currentPeer.provider || '-';
  }

  function handleMainWorldMessage(event) {
    if (!isDescendantWindow(event.source)) return;
    const data = event.data;
    if (!data || data.source !== 'PEERPULSE_MAIN') return;

    const { type, payload, nonce } = data;
    if (!payload || typeof payload !== 'object') return;

    if (typeof nonce === 'string' && nonce) {
      if (nonce !== BRIDGE_NONCE) return;
      nonceVerified = true;
    } else if (type !== 'HOOK_READY' && nonceVerified) {
      return;
    }

    if (type === 'HOOK_READY') {
      hookReady = true;
      if (nonce !== BRIDGE_NONCE) {
        try {
          const targetWin = event.source && typeof event.source.postMessage === 'function' ? event.source : window;
          const targetOrigin = event.origin && event.origin !== 'null' ? event.origin : '*';
          targetWin.postMessage({ source: 'PEERPULSE_CONTENT', type: 'PING_HOOK', nonce: BRIDGE_NONCE }, targetOrigin);
        } catch (_) {}
      }
      publishLiveSession(connectionState);
      renderHud();
      return;
    }

    if (type === 'PEER_CONNECTING') {
      const isActiveConnected = Boolean(currentPeer && connectionState === 'connected' && currentPcId && payload.pcId !== currentPcId);
      // Ignore background non-media DataChannel PC creation when already tracking a live peer
      if (isActiveConnected && !payload.reset && !payload.hasMedia) {
        return;
      }
      if (payload.pcId !== currentPcId || payload.reset) {
        currentPeer = null;
        pendingRtt = null;
        pendingMedia = null;
        diagnosticNote = '';
        lookupSeq += 1;
      }
      closedPcs.delete(payload.pcId);
      currentPcId = payload.pcId;
      connectionState = 'connecting';
      if (universalActivated) {
        publishLiveSession('connecting');
        renderHud();
      }
      return;
    }

    if (type === 'PEER_STATE' && payload.phase === 'checking') {
      if (!closedPcs.has(payload.pcId) && payload.pcId !== currentPcId && !currentPeer && connectionState === 'waiting') {
        currentPcId = payload.pcId;
        connectionState = 'connecting';
        if (universalActivated) {
          publishLiveSession('connecting');
          renderHud();
        }
      }
      return;
    }

    if (type === 'PEER_CONNECTED') {
      if (payload.hasMedia) {
        wakeUniversalHud();
      }
      if (!closedPcs.has(payload.pcId) && (currentPcId === null || payload.pcId === currentPcId || connectionState !== 'connected')) {
        currentPcId = payload.pcId;
        connectionState = 'connected';
        if (universalActivated) {
          publishLiveSession('connected');
          renderHud();
        }
      }
      return;
    }

    if (type === 'PEER_DIAGNOSTIC') {
      if (currentPcId === payload.pcId && !currentPeer) {
        diagnosticNote =
          payload.reason === 'mdns_only'
            ? 'Their browser hid their IP address for privacy, so no location was shared.'
            : 'This video chat server blocked direct IP sharing for this match.';
        if (universalActivated) {
          publishLiveSession(connectionState, diagnosticNote);
          renderHud();
        }
      }
      return;
    }

    if (type === 'PEER_DISCONNECTED') {
      closedPcs.add(payload.pcId);
      if (currentPcId === null || payload.pcId === currentPcId) {
        connectionState = 'disconnected';
        if (universalActivated) {
          publishLiveSession('disconnected');
          renderHud();
        }
      }
      return;
    }

    if (type === 'PEER_MEDIA') {
      if (closedPcs.has(payload.pcId)) return;
      wakeUniversalHud();
      if (currentPcId && payload.pcId !== currentPcId && currentPeer) return;
      if (currentPeer) {
        currentPeer.media = payload;
        renderHud();
        const now = Date.now();
        if (now - lastMediaSyncAt > 1500) {
          lastMediaSyncAt = now;
          safeSendMessage({
            type: 'UPDATE_PEER_MEDIA',
            pcId: payload.pcId,
            ip: currentPeer.ip,
            media: payload
          });
        }
      } else {
        pendingMedia = payload;
      }
      return;
    }

    if (type === 'PEER_RTT' && typeof payload.ip === 'string' && payload.ip.length <= 64 && typeof payload.rttMs === 'number') {
      if (closedPcs.has(payload.pcId)) return;
      if (currentPeer && currentPeer.ip === payload.ip && (!currentPcId || payload.pcId === currentPcId)) {
        currentPeer.rttMs = payload.rttMs;
        currentPeer.rttSampleCount = payload.rttSampleCount || currentPeer.rttSampleCount;
        renderHud();
        safeSendMessage({
          type: 'UPDATE_PEER_RTT',
          ip: payload.ip,
          pcId: payload.pcId,
          lookupId: currentPeer.lookupId || null,
          rttMs: payload.rttMs,
          rttSampleCount: payload.rttSampleCount || 1
        });
      } else if (!currentPeer && (!currentPcId || payload.pcId === currentPcId)) {
        pendingRtt = { ip: payload.ip, pcId: payload.pcId, rttMs: payload.rttMs, rttSampleCount: payload.rttSampleCount || 1 };
      }
      return;
    }

    if (type === 'PEER_IP' && typeof payload.ip === 'string' && payload.ip.length <= 64) {
      if (closedPcs.has(payload.pcId)) return;
      if (isSiteMuted()) return;
      wakeUniversalHud();
      const isSecondaryPc = Boolean(currentPcId && payload.pcId !== currentPcId);
      if (isSecondaryPc) {
        const shouldPromote = Boolean(payload.nominated) || Boolean(payload.hasMedia) || connectionState === 'disconnected' || !currentPeer;
        if (!shouldPromote) return;
        currentPeer = null;
        pendingRtt = null;
        pendingMedia = null;
        diagnosticNote = '';
        lookupSeq += 1;
      }
      currentPcId = payload.pcId;
      diagnosticNote = '';
      const requestSeq = ++lookupSeq;
      const requestPcId = payload.pcId;

      openEnrichmentKeepAlive();

      safeSendMessage(
        {
          type: 'LOOKUP_IP',
          ip: payload.ip,
          candidateType: payload.candidateType,
          protocol: payload.protocol,
          port: payload.port,
          nominated: Boolean(payload.nominated),
          rttMs: typeof payload.rttMs === 'number' ? payload.rttMs : null,
          rttSampleCount: payload.rttSampleCount || 0,
          pcId: payload.pcId,
          pageUrl: currentHost || 'webrtc-site'
        },
        (response) => {
          if (requestSeq !== lookupSeq || requestPcId !== currentPcId) return;
          if (!response || !response.ok) {
            closeEnrichmentKeepAlive();
            if (response?.error && !currentPeer) {
              diagnosticNote = `Lookup failed: ${response.error}`;
              renderHud();
            }
            return;
          }
          currentPeer = response.data;
          if (pendingMedia && (!pendingMedia.pcId || pendingMedia.pcId === requestPcId)) {
            currentPeer.media = pendingMedia;
            pendingMedia = null;
            safeSendMessage({
              type: 'UPDATE_PEER_MEDIA',
              pcId: requestPcId,
              ip: currentPeer.ip,
              media: currentPeer.media
            });
          }
          if (pendingRtt && pendingRtt.ip === currentPeer.ip && pendingRtt.pcId === requestPcId) {
            const bufferedRtt = pendingRtt;
            pendingRtt = null;
            currentPeer.rttMs = bufferedRtt.rttMs;
            currentPeer.rttSampleCount = bufferedRtt.rttSampleCount;
            safeSendMessage({
              type: 'UPDATE_PEER_RTT',
              ip: currentPeer.ip,
              pcId: requestPcId,
              lookupId: currentPeer.lookupId || null,
              rttMs: bufferedRtt.rttMs,
              rttSampleCount: bufferedRtt.rttSampleCount
            });
          }
          if (connectionState === 'waiting' || connectionState === 'connecting') {
            connectionState = 'connected';
          }
          publishLiveSession('connected');
          renderHud();
          if (currentPeer?.enriched) {
            closeEnrichmentKeepAlive();
          }
        }
      );
    }
  }

  window.addEventListener('message', handleMainWorldMessage);

  function pingMainWorldHook() {
    if (hookReady && nonceVerified) return;
    try {
      window.postMessage({ source: 'PEERPULSE_CONTENT', type: 'PING_HOOK', nonce: BRIDGE_NONCE }, '*');
    } catch (_) {}
  }

  pingMainWorldHook();
  setTimeout(pingMainWorldHook, 600);

  safeStorageGet(Object.keys(DEFAULT_SETTINGS), (stored) => {
    settings = { ...DEFAULT_SETTINGS, ...stored };
    if (isCuratedChatSite && !isSiteMuted()) {
      universalActivated = true;
      createHud();
      publishLiveSession(connectionState);
    }
  });

  if (isExtensionContextValid()) {
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (!isExtensionContextValid()) {
          handleContextInvalidated();
          return;
        }
        if (area !== 'local') return;
        let changed = false;
        for (const key of Object.keys(DEFAULT_SETTINGS)) {
          if (changes[key]) {
            settings[key] = changes[key].newValue;
            changed = true;
          }
        }
        if (changes.latestPeer?.newValue && currentPeer) {
          const nextPeer = changes.latestPeer.newValue;
          const sameTarget =
            (nextPeer.lookupId && currentPeer.lookupId && nextPeer.lookupId === currentPeer.lookupId) ||
            (nextPeer.ip === currentPeer.ip &&
              ((nextPeer.pcId && currentPeer.pcId && nextPeer.pcId === currentPeer.pcId) ||
                nextPeer.timestamp === currentPeer.timestamp));
          if (sameTarget) {
            currentPeer = nextPeer;
            changed = true;
            if (nextPeer.enriched) {
              closeEnrichmentKeepAlive();
            }
          }
        }
        if (changed && hostEl) {
          applySettingsToHud();
          renderHud();
        }
      });
    } catch (_) {
      handleContextInvalidated();
    }
  }

  if (isCuratedChatSite) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        if (!isSiteMuted()) createHud();
      });
    } else if (!isSiteMuted()) {
      createHud();
    }
  }

  timeTimer = setInterval(() => {
    if (!isExtensionContextValid()) {
      handleContextInvalidated();
      return;
    }
    ensureHudMounted();
    if (currentPeer?.timezone && ui.timeEl) {
      ui.timeEl.textContent = formatLocalTime(currentPeer.timezone, currentPeer.utcOffset, currentPeer.tzAbbr);
    }
  }, 15000);
})();
