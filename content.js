/*!
 * PeerPulse v4.0 - ISOLATED Content Script, Nonce Bridge & Closed Shadow DOM HUD
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */
(() => {
  if (window.__PEERPULSE_CONTENT__ || window.__OMETV_LOC_CONTENT__) return;
  window.__PEERPULSE_CONTENT__ = true;
  window.__OMETV_LOC_CONTENT__ = true;

  const ACCENT_THEMES = {
    emerald: { main: '#10B981', bright: '#34D399', soft: 'rgba(16,185,129,0.14)', border: 'rgba(16,185,129,0.34)', ink: '#05261C' },
    cyan: { main: '#06B6D4', bright: '#22D3EE', soft: 'rgba(6,182,212,0.14)', border: 'rgba(6,182,212,0.34)', ink: '#04252C' },
    amber: { main: '#F59E0B', bright: '#FBBF24', soft: 'rgba(245,158,11,0.14)', border: 'rgba(245,158,11,0.34)', ink: '#291802' },
    violet: { main: '#8B5CF6', bright: '#A78BFA', soft: 'rgba(139,92,246,0.15)', border: 'rgba(139,92,246,0.34)', ink: '#1E0B42' },
    crimson: { main: '#F43F5E', bright: '#FB7185', soft: 'rgba(244,63,94,0.14)', border: 'rgba(244,63,94,0.34)', ink: '#320712' }
  };

  const DEFAULT_SETTINGS = {
    hudVisible: true,
    hudCollapsed: false,
    hudCompact: false,
    hudExpandedDetails: false,
    privacyMode: false,
    strictPrivacy: false,
    autoUniversalHud: true,
    mutedSites: [],
    hudPosition: null,
    hudSize: { width: 288, scale: 0.96 },
    themeAccent: 'emerald',
    distanceUnit: 'km',
    timeFormat24: false
  };

  const BRIDGE_NONCE =
    typeof crypto?.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;

  const CURATED_CHAT_SUFFIXES = [
    'ome.tv', 'ometv.chat', 'ometv.tv', 'ometv.live', 'ometv.org', 'ome.chat', 'ome.live',
    'opentalk.to', 'opentalk.app', 'opentalk.chat', 'opentalk.live',
    'monkey.app', 'monkey.cool', 'monkeytalk.app', 'monkeytalk.io',
    'uhmegle.com', 'uhmingle.com', 'omegle.com', 'omegle.cc', 'omegle.tv', 'omegleweb.com',
    'omegleapp.me', 'omegle.fm', 'minichat.com', 'chatruletka.com', 'chatroulette.com',
    'videochat.ru', 'chatalternative.com', 'chatrandom.com', 'camsurf.com',
    'emeraldchat.com', 'thundr.com', 'thundr.tv', 'chitchat.gg', 'bazoocam.org',
    'camloo.com', 'shagle.com', 'tinychat.com', 'flingster.com', 'coomeet.com',
    'joingy.com', 'strangercam.com', 'azarlive.com', 'talkwithstranger.com',
    'chatous.com', 'faceflow.com', 'chatspin.com', 'luckycrush.live', 'livu.me',
    'holla.world', 'chatub.com', 'cammatch.com', 'randomchat.live'
  ];

  const currentHost = (window.location?.hostname || '').toLowerCase();
  const isCuratedChatSite = CURATED_CHAT_SUFFIXES.some(
    (d) => currentHost === d || currentHost.endsWith(`.${d}`)
  );

  let universalActivated = isCuratedChatSite;
  const verifiedFrameWindows = new WeakSet();

  let settings = { ...DEFAULT_SETTINGS };
  let currentPeer = null;
  let currentPcId = null;
  let connectionState = 'waiting';
  let diagnosticNote = '';
  let hookReady = false;
  let lookupSeq = 0;
  let pendingRtt = null;
  let pendingMedia = null;
  let lastMediaSyncAt = 0;
  let sessionMatchCount = 0;
  let matchStartedAt = 0;
  const countedPcIds = new Set();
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

  function isSiteMuted() {
    const list = Array.isArray(settings.mutedSites) ? settings.mutedSites : [];
    return list.some((s) => {
      const h = String(s || '').toLowerCase();
      return h && (currentHost === h || currentHost.endsWith(`.${h}`));
    });
  }

  function wakeUniversalHud() {
    if (isSiteMuted() || settings.autoUniversalHud === false) return false;
    if (!universalActivated) universalActivated = true;
    if (!hostEl) createHud();
    else applySettingsToHud();
    return true;
  }

  function isDescendantWindow(win) {
    if (!win) return false;
    if (win === window) return true;
    try {
      let cur = win;
      let hops = 0;
      while (cur && hops < 12) {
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

  function openEnrichmentKeepAlive() {
    if (!isExtensionContextValid()) return;
    try {
      if (enrichPortTimer) clearTimeout(enrichPortTimer);
      if (!enrichPort) {
        enrichPort = chrome.runtime.connect({ name: 'peerpulse-enrichment' });
        enrichPort.onDisconnect.addListener(() => { enrichPort = null; });
      }
      enrichPortTimer = setTimeout(closeEnrichmentKeepAlive, 14000);
    } catch (_) {}
  }

  function closeEnrichmentKeepAlive() {
    if (enrichPortTimer) { clearTimeout(enrichPortTimer); enrichPortTimer = null; }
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
    if (timeTimer) { clearInterval(timeTimer); timeTimer = null; }
    if (domObserver) { domObserver.disconnect(); domObserver = null; }
    closeEnrichmentKeepAlive();
    if (ui.statusTitle) ui.statusTitle.textContent = 'PeerPulse • Reload Tab';
    if (ui.statusDot) ui.statusDot.className = 'dot disconnected';
  }

  function safeStorageGet(keys, cb) {
    if (!isExtensionContextValid()) return handleContextInvalidated();
    try {
      chrome.storage.local.get(keys, (res) => {
        if (!isExtensionContextValid()) return handleContextInvalidated();
        cb(res || {});
      });
    } catch (_) { handleContextInvalidated(); }
  }

  function safeStorageSet(obj) {
    if (!isExtensionContextValid()) return handleContextInvalidated();
    try { chrome.storage.local.set(obj); } catch (_) { handleContextInvalidated(); }
  }

  function safeSendMessage(msg, cb) {
    if (!isExtensionContextValid()) return handleContextInvalidated();
    try {
      chrome.runtime.sendMessage(msg, (response) => {
        if (!isExtensionContextValid()) return handleContextInvalidated();
        if (chrome.runtime.lastError) {
          if (cb) cb({ ok: false, error: chrome.runtime.lastError.message || 'Background error' });
          return;
        }
        if (cb) cb(response);
      });
    } catch (_) { handleContextInvalidated(); }
  }

  function publishLiveSession(stateLabel, note = '') {
    if (!universalActivated && stateLabel === 'waiting') return;
    safeStorageSet({
      liveSession: {
        state: stateLabel,
        site: currentHost || 'active-tab',
        hookReady,
        note,
        matchCount: sessionMatchCount,
        updatedAt: Date.now()
      }
    });
  }

  function formatDist(km, bearing, fallbackText) {
    if (km === 0) return 'Your IP';
    if (typeof km !== 'number' || !Number.isFinite(km)) return fallbackText || '';
    if (settings.distanceUnit === 'mi') {
      const mi = km * 0.621371;
      const d = mi < 100 ? `${mi.toFixed(1)} mi` : `${Math.round(mi).toLocaleString()} mi`;
      return `~${d}${bearing ? ` ${bearing}` : ''}`;
    }
    const d = km < 1 ? `${Math.round(km * 1000)} m` : km < 100 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString()} km`;
    return `~${d}${bearing ? ` ${bearing}` : ''}`;
  }

  function formatLocalTime(timezone, utcOffset, tzAbbr) {
    if (!timezone) return utcOffset || '-';
    try {
      const t = new Intl.DateTimeFormat(undefined, {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: !settings.timeFormat24
      }).format(new Date());
      const base = utcOffset ? `${t} (${utcOffset})` : t;
      return tzAbbr ? `${base} [${tzAbbr}]` : base;
    } catch (_) {
      return utcOffset || '-';
    }
  }

  function formatMatchElapsed() {
    if (!matchStartedAt || connectionState !== 'connected') return '';
    const sec = Math.max(0, Math.floor((Date.now() - matchStartedAt) / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function maskIp(ip) {
    if (!ip) return '-';
    if (ip.includes('.')) {
      const parts = ip.split('.');
      return `${parts[0]}.${parts[1]}.•••.•••`;
    }
    return `${ip.slice(0, 9)}••••`;
  }

  function maskRdns(rdns) {
    if (!rdns) return 'None';
    return rdns.replace(/\d{1,3}([.-])\d{1,3}([.-])\d{1,3}([.-])\d{1,3}/g, '•••$1•••$2•••$3•••').replace(/\b\d{4,}\b/g, '••••');
  }

  function renderRttSparkline(svgEl, samples) {
    if (!svgEl) return;
    while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
    const list = Array.isArray(samples) ? samples.filter((v) => typeof v === 'number' && v > 0) : [];
    if (list.length < 2) {
      svgEl.style.display = 'none';
      return;
    }
    svgEl.style.display = 'block';
    const w = 110, h = 22, pad = 2;
    const min = Math.min(...list);
    const max = Math.max(...list);
    const span = Math.max(5, max - min);
    const coords = list.map((v, i) => {
      const x = pad + (i / (list.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const NS = 'http://www.w3.org/2000/svg';
    const area = document.createElementNS(NS, 'polygon');
    area.setAttribute('points', `${pad},${h - pad} ${coords.join(' ')} ${w - pad},${h - pad}`);
    area.setAttribute('fill', 'var(--pp-soft)');
    svgEl.appendChild(area);
    const poly = document.createElementNS(NS, 'polyline');
    poly.setAttribute('points', coords.join(' '));
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', 'var(--pp-bright)');
    poly.setAttribute('stroke-width', '1.4');
    poly.setAttribute('stroke-linecap', 'round');
    poly.setAttribute('stroke-linejoin', 'round');
    svgEl.appendChild(poly);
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
    if (target && hostEl.parentNode !== target) target.appendChild(hostEl);
  }

  function createHud() {
    if (hostEl) { ensureHudMounted(); return; }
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
        --pp-accent: #10B981;
        --pp-bright: #34D399;
        --pp-soft: rgba(16,185,129,0.14);
        --pp-border: rgba(16,185,129,0.34);
        --pp-ink: #05261C;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      }
      * { box-sizing: border-box; }
      .hud {
        pointer-events: auto;
        position: fixed;
        top: 14px;
        right: 14px;
        width: 288px;
        max-width: calc(100vw - 16px);
        background: rgba(10, 13, 18, 0.94);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1px solid #262F3D;
        border-radius: 13px;
        box-shadow: 0 20px 48px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.04) inset;
        color: #F0F4F8;
        font-size: 11px;
        line-height: 1.38;
        user-select: none;
        overflow: hidden;
        transition: opacity 0.16s ease, box-shadow 0.16s ease;
      }
      .hud.hidden { display: none; }
      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 7px 9px;
        background: rgba(17, 22, 30, 0.96);
        border-bottom: 1px solid #222B37;
        cursor: grab;
        touch-action: none;
      }
      .header:active { cursor: grabbing; }
      .brand {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 650;
        font-size: 11px;
        color: #F0F4F8;
        min-width: 0;
        flex: 1;
      }
      .brand-mark { width: 15px; height: 15px; flex-shrink: 0; }
      .status-text {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .session-pill {
        font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
        font-size: 9.5px;
        color: #94A3B8;
        background: #151B24;
        border: 1px solid #26303F;
        padding: 1px 5px;
        border-radius: 99px;
        flex-shrink: 0;
      }
      .dot { width: 7px; height: 7px; border-radius: 50%; background: #64748B; flex-shrink: 0; }
      .dot.connecting { background: #F59E0B; box-shadow: 0 0 0 3px rgba(245,158,11,0.22); }
      .dot.connected { background: var(--pp-accent); box-shadow: 0 0 0 3px var(--pp-soft); }
      .dot.disconnected { background: #64748B; }
      .controls { display: flex; align-items: center; gap: 2px; flex-shrink: 0; }
      .icon-btn {
        background: transparent;
        border: 1px solid transparent;
        color: #8B97A8;
        width: 21px;
        height: 21px;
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
        width: 12.5px; height: 12.5px; stroke: currentColor; fill: none;
        stroke-width: 1.85; stroke-linecap: round; stroke-linejoin: round;
      }
      .icon-btn:hover { background: #1E2531; color: #FFFFFF; }
      .icon-btn.active { color: var(--pp-bright); background: var(--pp-soft); border-color: var(--pp-border); }
      .icon-btn.starred { color: #FBBF24; background: rgba(245,158,11,0.14); border-color: rgba(245,158,11,0.34); }
      .icon-btn.starred svg { fill: #FBBF24; }
      .icon-btn.disabled { opacity: 0.28; pointer-events: none; }

      /* Ultra-slim 1-line Compact Telemetry Pill Mode */
      .compact-bar {
        display: none;
        align-items: center;
        gap: 7px;
        padding: 6px 9px;
        background: rgba(11, 15, 20, 0.96);
        cursor: grab;
        touch-action: none;
        font-size: 11px;
      }
      .compact-bar:active { cursor: grabbing; }
      .hud.compact { width: auto !important; min-width: 220px; max-width: 480px; border-radius: 999px; }
      .hud.compact .header, .hud.compact .body, .hud.compact .resize-handle { display: none !important; }
      .hud.compact .compact-bar { display: flex; }
      .compact-text {
        font-weight: 600;
        color: #F1F5F9;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 300px;
      }
      .compact-chip {
        font-family: ui-monospace, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 700;
        color: var(--pp-bright);
        background: var(--pp-soft);
        border: 1px solid var(--pp-border);
        border-radius: 99px;
        padding: 1px 6px;
        flex-shrink: 0;
      }

      .body {
        padding: 9px 10px 8px;
        display: flex;
        flex-direction: column;
        gap: 7px;
        max-height: calc(100vh - 76px);
        overflow-y: auto;
        scrollbar-width: thin;
        scrollbar-color: #2B3544 transparent;
      }
      .body::-webkit-scrollbar { width: 4px; }
      .body::-webkit-scrollbar-thumb { background: #2E3949; border-radius: 99px; }
      .hud.collapsed .body { display: none; }
      .hud.collapsed .header { border-bottom: none; }
      .hud.collapsed { width: auto !important; min-width: 210px; }

      .empty-state { text-align: center; padding: 11px 6px; color: #94A3B8; font-size: 11px; line-height: 1.44; }
      .empty-sub { margin-top: 4px; font-size: 10px; color: #6B7789; }

      .hero-row { display: flex; align-items: center; gap: 8px; }
      .country-pill {
        min-width: 36px; height: 30px; padding: 0 6px; border-radius: 8px;
        background: #151B24; border: 1px solid #2A3546; color: var(--pp-bright);
        font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
        font-size: 11.5px; font-weight: 700; letter-spacing: 0.5px;
        display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      .loc-text { min-width: 0; flex: 1; }
      .primary-loc { font-size: 12.5px; font-weight: 700; color: #F8FAFC; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .secondary-loc { font-size: 10.5px; color: #94A3B8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .quick-map-btn {
        background: var(--pp-accent); color: var(--pp-ink); text-decoration: none;
        font-size: 10.5px; font-weight: 700; padding: 5px 9px; border-radius: 7px; flex-shrink: 0;
      }
      .quick-map-btn:hover { filter: brightness(1.08); }
      .quick-map-btn.disabled { opacity: 0.35; pointer-events: none; }

      /* Measured Confidence Bar */
      .meter-row { display: flex; align-items: center; gap: 7px; }
      .meter-track { flex: 1; height: 4px; border-radius: 99px; background: #1C2430; overflow: hidden; }
      .meter-fill { height: 100%; width: 0%; background: var(--pp-accent); border-radius: 99px; transition: width 0.25s ease, background 0.25s ease; }
      .meter-label { font-family: ui-monospace, Consolas, monospace; font-size: 9.5px; color: #94A3B8; flex-shrink: 0; }
      .rtt-spark { width: 82px; height: 18px; flex-shrink: 0; display: none; }

      .badges { display: flex; flex-wrap: wrap; gap: 4px; }
      .badge { font-size: 9.5px; font-weight: 600; padding: 2px 6.5px; border-radius: 5px; letter-spacing: 0.1px; }
      .badge-clean { background: var(--pp-soft); color: var(--pp-bright); border: 1px solid var(--pp-border); }
      .badge-warn { background: rgba(245,158,11,0.13); color: #FBBF24; border: 1px solid rgba(245,158,11,0.32); }
      .badge-danger { background: rgba(239,68,68,0.14); color: #FCA5A5; border: 1px solid rgba(239,68,68,0.34); }
      .badge-relay { background: rgba(96,165,250,0.13); color: #93C5FD; border: 1px solid rgba(96,165,250,0.3); }
      .badge-mobile { background: rgba(167,139,250,0.14); color: #C4B5FD; border: 1px solid rgba(167,139,250,0.32); }
      .badge-neutral { background: #161C24; color: #CBD5E1; border: 1px solid #26303E; }

      .signal-hint { font-size: 10px; color: #9CA8B8; line-height: 1.38; padding: 0 2px; }
      .area-box {
        background: #121720; border: 1px solid #242E3B; border-left: 2.5px solid var(--pp-accent);
        border-radius: 8px; padding: 6.5px 9px; font-size: 10.5px; color: #E5E7EB; user-select: text;
      }
      .landmark-line { color: var(--pp-bright); font-weight: 600; font-size: 9.8px; margin-top: 3px; }

      .grid {
        display: grid; grid-template-columns: 56px 1fr; gap: 4.5px 8px;
        background: #11161D; border: 1px solid #222B37; border-radius: 9px; padding: 7.5px 9px;
      }
      .label { color: #8290A2; font-size: 10px; font-weight: 500; align-self: center; }
      .value { color: #E5EAF0; font-size: 10.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; user-select: text; }
      .row-actions { display: flex; align-items: center; justify-content: space-between; gap: 5px; min-width: 0; }
      .btn-group { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
      .mono-text {
        font-family: ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace;
        font-variant-numeric: tabular-nums; color: var(--pp-bright); font-size: 10.5px;
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap; user-select: text;
      }
      .mini-btn {
        background: #18202B; border: 1px solid #2B3646; color: #CBD5E1;
        font-size: 9.5px; font-weight: 600; padding: 2px 6px; border-radius: 5px;
        cursor: pointer; text-decoration: none; flex-shrink: 0;
      }
      .mini-btn:hover { background: #232D3D; color: #FFFFFF; }
      .mini-btn.disabled { opacity: 0.35; pointer-events: none; }

      .details-toggle {
        display: flex; align-items: center; justify-content: space-between;
        background: transparent; border: none; color: #94A3B8;
        font-size: 10px; font-weight: 600; padding: 1px 2px 0; cursor: pointer; width: 100%;
      }
      .details-toggle:hover { color: #FFFFFF; }
      .extra-grid {
        display: none; grid-template-columns: 64px 1fr; gap: 4px 8px;
        background: #0D1117; border: 1px solid #222B37; border-radius: 8px; padding: 7px 9px;
      }
      .extra-grid.open { display: grid; }

      .hud-credit {
        display: flex; align-items: center; justify-content: space-between;
        padding: 4px 14px 0 0; border-top: 1px solid rgba(255,255,255,0.05);
        font-size: 9.5px; color: #6B7789; font-family: ui-monospace, Consolas, monospace;
      }
      .hud-credit strong { color: #A1AEBF; font-weight: 600; }

      .resize-handle {
        position: absolute; right: 3px; bottom: 3px; width: 14px; height: 14px;
        cursor: nwse-resize; touch-action: none; opacity: 0.55; transition: opacity 0.15s;
      }
      .resize-handle:hover { opacity: 1; }
      .resize-handle::before {
        content: ""; position: absolute; right: 3px; bottom: 3px; width: 8px; height: 8px;
        border-right: 2px solid var(--pp-accent); border-bottom: 2px solid var(--pp-accent);
        border-bottom-right-radius: 2px;
      }
      .hud.collapsed .resize-handle { display: none; }
    `;

    const hud = document.createElement('div');
    hud.className = 'hud';
    hud.setAttribute('role', 'region');
    hud.setAttribute('aria-label', 'PeerPulse Location Telemetry HUD');
    hud.innerHTML = `
      <div class="compact-bar" id="compactBar" title="Drag to move • Click pill button to expand">
        <span class="dot" id="compactDot"></span>
        <span class="compact-text" id="compactText">PeerPulse • Ready</span>
        <span class="compact-chip" id="compactChip">-</span>
        <button class="icon-btn" id="expandPillBtn" title="Expand Full Card (Alt+Shift+C)">
          <svg viewBox="0 0 24 24"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
        </button>
      </div>
      <div class="header" id="dragHeader" title="Drag to move • Double-click to minimize">
        <div class="brand">
          <svg class="brand-mark" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="0.5" y="0.5" width="15" height="15" rx="3.5" fill="#0B0D11" stroke="#2D3748" stroke-width="1"/>
            <circle cx="8" cy="8" r="5" fill="none" stroke="var(--pp-accent)" stroke-width="1.6"/>
            <circle cx="8" cy="8" r="2.1" fill="#F59E0B"/>
          </svg>
          <span class="dot" id="statusDot"></span>
          <span class="status-text" id="statusTitle">PeerPulse</span>
          <span class="session-pill" id="sessionPill" style="display:none;">#0</span>
        </div>
        <div class="controls">
          <button class="icon-btn" id="starBtn" title="Save / Star Match">
            <svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5z"/></svg>
          </button>
          <button class="icon-btn" id="refreshBtn" title="Re-check all 14+ sources">
            <svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
          </button>
          <button class="icon-btn" id="compactBtn" title="Compact Pill Mode (Alt+Shift+C)">
            <svg viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="6" rx="3"/></svg>
          </button>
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
          <div class="empty-sub" id="emptySub">Match with someone on video chat. City, country, distance, ping physics, and OS clues appear automatically.</div>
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
          <div class="meter-row">
            <div class="meter-track"><div class="meter-fill" id="confBarFill"></div></div>
            <span class="meter-label" id="confBarLabel">--% conf</span>
            <svg class="rtt-spark" id="rttSparkSvg" viewBox="0 0 110 22" preserveAspectRatio="none"></svg>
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
              <div class="btn-group">
                <button class="mini-btn" id="copyIpBtn">Copy</button>
                <button class="mini-btn" id="copySummaryBtn" title="Copy full match summary">All</button>
              </div>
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
            <span>More forensics &amp; stream details</span>
            <span id="detailsArrow">▾</span>
          </button>
          <div class="extra-grid" id="extraGrid">
            <div class="label">State</div><div class="value" id="stateEl">-</div>
            <div class="label">Area</div><div class="value" id="districtEl">-</div>
            <div class="label">ZIP Code</div><div class="value" id="postalEl">-</div>
            <div class="label">Distance</div><div class="value" id="distanceEl">-</div>
            <div class="label">VPN Risk</div><div class="value" id="vpnRiskEl">-</div>
            <div class="label">Dial / Cur</div><div class="value" id="localeEl">-</div>
            <div class="label">Website</div><div class="value" id="ispDomainEl">-</div>
            <div class="label">Server</div><div class="value" id="rdnsEl">-</div>
            <div class="label">City Hub</div><div class="value" id="ptrPopEl">-</div>
            <div class="label">BGP/RPKI</div><div class="value" id="bgpEl">-</div>
            <div class="label">RIR/Abuse</div><div class="value" id="rirEl">-</div>
            <div class="label">ICE Path</div><div class="value" id="topoEl">-</div>
            <div class="label">Video</div><div class="value" id="videoEl">-</div>
            <div class="label">Audio</div><div class="value" id="audioEl">-</div>
            <div class="label">OS / App</div><div class="value" id="engineEl">-</div>
            <div class="label">RTT Stat</div><div class="value" id="webrtcEl">-</div>
            <div class="label">Source</div><div class="value" id="providerEl">-</div>
          </div>
          <div class="hud-credit">
            <span>PeerPulse v4.0</span>
            <span>by <strong>Ved Mangukiya</strong></span>
          </div>
        </div>
      </div>
      <div class="resize-handle" id="resizeHandle" title="Drag to resize HUD"></div>
    `;

    shadow.appendChild(style);
    shadow.appendChild(hud);
    target.appendChild(hostEl);

    const ids = [
      'compactBar', 'compactDot', 'compactText', 'compactChip', 'expandPillBtn',
      'dragHeader', 'statusDot', 'statusTitle', 'sessionPill', 'starBtn', 'refreshBtn',
      'compactBtn', 'hdrMapBtn', 'privacyBtn', 'collapseBtn', 'closeBtn',
      'emptyState', 'emptyTitle', 'emptySub', 'peerContent', 'flagEl', 'primaryLocEl',
      'secondaryLocEl', 'mapLink', 'confBarFill', 'confBarLabel', 'rttSparkSvg',
      'badgesEl', 'signalHintEl', 'areaTextEl', 'dbCitiesEl', 'connModeEl', 'ispEl',
      'timeEl', 'ipEl', 'copyIpBtn', 'copySummaryBtn', 'coordsEl', 'copyCoordsBtn',
      'satLink', 'detailsToggle', 'detailsArrow', 'extraGrid', 'stateEl', 'districtEl',
      'postalEl', 'distanceEl', 'vpnRiskEl', 'localeEl', 'ispDomainEl', 'rdnsEl',
      'ptrPopEl', 'bgpEl', 'rirEl', 'topoEl', 'videoEl', 'audioEl', 'engineEl',
      'webrtcEl', 'providerEl', 'resizeHandle'
    ];
    ui = { hud };
    for (const id of ids) ui[id] = shadow.getElementById(id);

    bindHudEvents();
    applySettingsToHud();
    renderHud();
    startDomGuard();
  }

  function startDomGuard() {
    if (domObserver || !document.documentElement) return;
    domObserver = new MutationObserver(() => {
      if (hostEl && !hostEl.isConnected) ensureHudMounted();
    });
    domObserver.observe(document.documentElement, { childList: true });
    document.addEventListener('fullscreenchange', ensureHudMounted);
  }

  function bindDragOn(handle) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a')) return;
      const rect = ui.hud.getBoundingClientRect();
      try { handle.setPointerCapture(e.pointerId); } catch (_) {}
      dragState = {
        pointerId: e.pointerId,
        handle,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top
      };
      e.preventDefault();
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragState || dragState.handle !== handle || e.pointerId !== dragState.pointerId || !ui.hud) return;
      const rect = ui.hud.getBoundingClientRect();
      const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
      const maxTop = Math.max(8, window.innerHeight - Math.min(rect.height, 64));
      let left = Math.min(Math.max(8, e.clientX - dragState.offsetX), maxLeft);
      let top = Math.min(Math.max(8, e.clientY - dragState.offsetY), maxTop);
      // Subtle magnetic edge snap within 18px
      if (left < 20) left = 12;
      else if (maxLeft - left < 18) left = maxLeft - 4;
      if (top < 20) top = 12;
      ui.hud.style.left = `${Math.round(left)}px`;
      ui.hud.style.top = `${Math.round(top)}px`;
      ui.hud.style.right = 'auto';
      ui.hud.style.transformOrigin = 'top left';
    });

    const endDrag = (e) => {
      if (!dragState || dragState.handle !== handle || e.pointerId !== dragState.pointerId || !ui.hud) return;
      try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
      dragState = null;
      const rect = ui.hud.getBoundingClientRect();
      settings.hudPosition = { left: Math.round(rect.left), top: Math.round(rect.top) };
      safeStorageSet({ hudPosition: settings.hudPosition });
    };
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
  }

  function bindHudEvents() {
    bindDragOn(ui.dragHeader);
    bindDragOn(ui.compactBar);

    ui.dragHeader.addEventListener('dblclick', (e) => {
      if (e.target.closest('button, a')) return;
      settings.hudCollapsed = !settings.hudCollapsed;
      safeStorageSet({ hudCollapsed: settings.hudCollapsed });
      applySettingsToHud();
    });

    ui.starBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!currentPeer) return;
      safeSendMessage({
        type: 'TOGGLE_STAR_PEER',
        lookupId: currentPeer.lookupId,
        ip: currentPeer.ip,
        timestamp: currentPeer.timestamp
      }, (res) => {
        if (res?.ok && currentPeer) {
          currentPeer.starred = res.starred;
          renderHud();
        }
      });
    });

    ui.refreshBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!currentPeer?.ip) return;
      openEnrichmentKeepAlive();
      safeSendMessage({
        type: 'LOOKUP_IP',
        ip: currentPeer.ip,
        candidateType: currentPeer.candidateType,
        protocol: currentPeer.protocol,
        port: currentPeer.port,
        nominated: currentPeer.nominated,
        rttMs: currentPeer.rttMs,
        rttSampleCount: currentPeer.rttSampleCount,
        rttStats: currentPeer.rttStats,
        pcId: currentPeer.pcId,
        pageUrl: currentHost || 'refresh',
        forceRefresh: true
      }, (res) => {
        if (res?.ok && res.data) {
          currentPeer = res.data;
          renderHud();
        }
      });
    });

    const toggleCompact = (e) => {
      e.stopPropagation();
      settings.hudCompact = !settings.hudCompact;
      safeStorageSet({ hudCompact: settings.hudCompact });
      applySettingsToHud();
      renderHud();
    };
    ui.compactBtn.addEventListener('click', toggleCompact);
    ui.expandPillBtn.addEventListener('click', toggleCompact);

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

    const flashCopy = async (btn, text) => {
      if (!text) return;
      const orig = btn.textContent;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = '✓';
        setTimeout(() => { if (btn) btn.textContent = orig; }, 1100);
      } catch (_) {}
    };

    ui.copyIpBtn.addEventListener('click', () => flashCopy(ui.copyIpBtn, currentPeer?.ip));
    ui.copyCoordsBtn.addEventListener('click', () => {
      if (typeof currentPeer?.lat !== 'number' || typeof currentPeer?.lon !== 'number') return;
      flashCopy(ui.copyCoordsBtn, `${currentPeer.lat.toFixed(6)}, ${currentPeer.lon.toFixed(6)}`);
    });
    ui.copySummaryBtn.addEventListener('click', () => {
      if (!currentPeer) return;
      const p = currentPeer;
      const text = [
        `PeerPulse v4.0: ${p.fullLocationText || p.city || p.country || '-'}`,
        `Consensus: ${p.consensusLabel || p.provider} (${p.accuracyScore ?? '-'}%)`,
        `Connection: ${p.connectionMode || '-'}${p.accessTech ? ` • ${p.accessTech}` : ''}`,
        `IP: ${settings.privacyMode ? maskIp(p.ip) : p.ip}`,
        `ISP: ${p.isp || '-'} (${p.asn || '-'})`,
        typeof p.rttMs === 'number' ? `Ping: ${p.rttMs} ms` : '',
        !settings.strictPrivacy && typeof p.lat === 'number' ? `Maps: https://www.google.com/maps?q=${p.lat},${p.lon}` : ''
      ].filter(Boolean).join('\n');
      flashCopy(ui.copySummaryBtn, text);
    });

    ui.resizeHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      try { ui.resizeHandle.setPointerCapture(e.pointerId); } catch (_) {}
      const rect = ui.hud.getBoundingClientRect();
      const cur = settings.hudSize || { width: 288, scale: 0.96 };
      ui.hud.style.left = `${Math.round(rect.left)}px`;
      ui.hud.style.top = `${Math.round(rect.top)}px`;
      ui.hud.style.right = 'auto';
      ui.hud.style.transformOrigin = 'top left';
      resizeState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startWidth: Number(cur.width) || 288,
        startScale: Number(cur.scale) || 0.96
      };
    });

    ui.resizeHandle.addEventListener('pointermove', (e) => {
      if (!resizeState || e.pointerId !== resizeState.pointerId || !ui.hud) return;
      const dx = (e.clientX - resizeState.startX) / resizeState.startScale;
      const dy = e.clientY - resizeState.startY;
      settings.hudSize = {
        width: Math.round(Math.min(Math.max(236, resizeState.startWidth + dx), 460)),
        scale: Number(Math.min(Math.max(0.75, resizeState.startScale + dy / 340), 1.25).toFixed(2))
      };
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

    window.addEventListener('resize', () => { if (ui.hud) applySettingsToHud(); });
  }

  function applySettingsToHud() {
    if (!ui.hud) return;
    const theme = ACCENT_THEMES[settings.themeAccent] || ACCENT_THEMES.emerald;
    hostEl.style.setProperty('--pp-accent', theme.main);
    hostEl.style.setProperty('--pp-bright', theme.bright);
    hostEl.style.setProperty('--pp-soft', theme.soft);
    hostEl.style.setProperty('--pp-border', theme.border);
    hostEl.style.setProperty('--pp-ink', theme.ink);

    const shouldShow = Boolean(settings.hudVisible) && universalActivated && !isSiteMuted();
    ui.hud.classList.toggle('hidden', !shouldShow);
    ui.hud.classList.toggle('collapsed', Boolean(settings.hudCollapsed) && !settings.hudCompact);
    ui.hud.classList.toggle('compact', Boolean(settings.hudCompact));

    ui.collapseBtn.replaceChildren();
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', settings.hudCollapsed ? 'M12 5v14M5 12h14' : 'M5 12h14');
    svg.appendChild(path);
    ui.collapseBtn.appendChild(svg);

    ui.privacyBtn.classList.toggle('active', Boolean(settings.privacyMode));
    ui.compactBtn.classList.toggle('active', Boolean(settings.hudCompact));

    if (ui.extraGrid && ui.detailsArrow) {
      const open = Boolean(settings.hudExpandedDetails);
      ui.extraGrid.classList.toggle('open', open);
      ui.detailsArrow.textContent = open ? '▴' : '▾';
    }

    const size = settings.hudSize || { width: 288, scale: 0.96 };
    const width = Math.min(Math.max(236, Number(size.width) || 288), 460);
    const scale = Math.min(Math.max(0.75, Number(size.scale) || 0.96), 1.25);
    ui.hud.style.width = `${width}px`;
    ui.hud.style.transform = scale === 1 || settings.hudCompact ? 'none' : `scale(${scale})`;

    if (settings.hudPosition && typeof settings.hudPosition.left === 'number') {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const maxLeft = Math.max(8, Math.floor(vw - (settings.hudCompact ? 240 : width * scale) - 8));
      const maxTop = Math.max(8, Math.floor(vh - 60));
      ui.hud.style.transformOrigin = 'top left';
      ui.hud.style.left = `${Math.min(Math.max(8, settings.hudPosition.left), maxLeft)}px`;
      ui.hud.style.top = `${Math.min(Math.max(8, settings.hudPosition.top), maxTop)}px`;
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
    ui.compactDot.className = `dot ${connectionState}`;
    const elapsed = formatMatchElapsed();
    const titleMap = {
      waiting: hookReady ? 'PeerPulse • Ready' : 'PeerPulse • Standby',
      connecting: 'PeerPulse • Finding…',
      connected: elapsed ? `Live • ${elapsed}` : 'PeerPulse • Found',
      disconnected: 'PeerPulse • Next Match'
    };
    ui.statusTitle.textContent = titleMap[connectionState] || 'PeerPulse';

    if (sessionMatchCount > 0) {
      ui.sessionPill.style.display = 'inline-block';
      ui.sessionPill.textContent = `#${sessionMatchCount}`;
    } else {
      ui.sessionPill.style.display = 'none';
    }

    if (!currentPeer) {
      ui.emptyState.style.display = 'block';
      ui.peerContent.style.display = 'none';
      ui.hdrMapBtn.href = '#';
      ui.hdrMapBtn.classList.add('disabled');
      ui.starBtn.classList.remove('starred');
      ui.compactText.textContent = diagnosticNote ? 'Hidden / Blocked' : (connectionState === 'connecting' ? 'Finding match…' : 'Ready to match');
      ui.compactChip.textContent = hookReady ? 'OK' : '…';

      if (diagnosticNote) {
        ui.emptyTitle.textContent = 'Location hidden on this match';
        ui.emptySub.textContent = diagnosticNote;
      } else if (connectionState === 'connecting') {
        ui.emptyTitle.textContent = 'Finding location…';
        ui.emptySub.textContent = 'Checking 14+ sources, BGP/RPKI, and fiber ping physics…';
      } else {
        ui.emptyTitle.textContent = hookReady ? 'Ready — match with someone' : 'Waiting for video match…';
        ui.emptySub.textContent = 'Match on video chat. City, country, distance, ping physics, and OS clues appear automatically.';
      }
      return;
    }

    ui.emptyState.style.display = 'none';
    ui.peerContent.style.display = 'flex';
    ui.starBtn.classList.toggle('starred', Boolean(currentPeer.starred));

    const stateName = currentPeer.state || currentPeer.region || '';
    const primaryParts = [currentPeer.city, stateName].filter((v, i, a) => v && a.indexOf(v) === i);
    const cc = (currentPeer.countryCode || '-').toUpperCase();
    ui.flagEl.textContent = cc;
    ui.primaryLocEl.textContent = primaryParts.join(', ') || currentPeer.country || 'Unknown Location';
    ui.secondaryLocEl.textContent = [
      currentPeer.country,
      currentPeer.callingCode ? `(${currentPeer.callingCode})` : '',
      currentPeer.continent
    ].filter(Boolean).join(' • ') || '-';

    // Update Compact Pill Bar
    const distCompact = formatDist(currentPeer.distanceKm, '', '');
    ui.compactText.textContent = `[${cc}] ${currentPeer.city || currentPeer.country || '-'}${distCompact ? ` • ${distCompact}` : ''}${typeof currentPeer.rttMs === 'number' ? ` • ${currentPeer.rttMs}ms` : ''}`;
    ui.compactChip.textContent = currentPeer.accuracyScore ? `${currentPeer.accuracyScore}%` : (currentPeer.connectionShort || 'LIVE');

    // Confidence meter bar & RTT sparkline
    const acc = typeof currentPeer.accuracyScore === 'number' ? currentPeer.accuracyScore : (currentPeer.enriched ? 50 : 25);
    ui.confBarFill.style.width = `${Math.max(8, Math.min(100, acc))}%`;
    ui.confBarFill.style.background = acc >= 78 ? 'var(--pp-accent)' : acc >= 52 ? '#60A5FA' : '#F59E0B';
    ui.confBarLabel.textContent = `${acc}% conf`;
    renderRttSparkline(ui.rttSparkSvg, currentPeer.rttStats?.sparkline || []);

    // Badges
    ui.badgesEl.replaceChildren();
    if (currentPeer.candidateType === 'relay') addBadge('Hidden by Server', 'badge-relay');
    else if (currentPeer.anycast) addBadge('Anycast Node', 'badge-warn');
    else if (currentPeer.proxy || (currentPeer.vpnRiskScore ?? 0) >= 75) addBadge(`VPN/Proxy ${currentPeer.vpnRiskScore ?? ''}%`.trim(), 'badge-danger');
    else if (currentPeer.hosting) addBadge('Cloud Server', 'badge-warn');
    else if (currentPeer.isSatellite) addBadge('Satellite', 'badge-mobile');
    else if (currentPeer.signalClass === 'mobile' || currentPeer.mobile) addBadge('Mobile 4G/5G', 'badge-mobile');
    else addBadge('Home Wi-Fi', 'badge-clean');

    if (currentPeer.consensusStatus === 'verified') addBadge(`High Match ${currentPeer.agreeCount || ''}/${currentPeer.totalDbCount || ''}`.trim(), 'badge-clean');
    else if (currentPeer.consensusStatus === 'majority') addBadge(`Likely ${currentPeer.agreeCount || ''}/${currentPeer.totalDbCount || ''}`.trim(), 'badge-relay');
    else if (currentPeer.consensusStatus === 'mixed') addBadge('Split Sources', 'badge-warn');

    const distBadge = formatDist(currentPeer.distanceKm, currentPeer.bearingFromUser, currentPeer.distanceText?.replace(' from you', ''));
    if (distBadge) addBadge(distBadge, 'badge-neutral');
    if (typeof currentPeer.rttMs === 'number') addBadge(`${currentPeer.rttMs} ms`, 'badge-neutral');
    if (currentPeer.physicsStatus === 'impossible') addBadge('Faster than c', 'badge-danger');
    else if (currentPeer.physicsStatus === 'unlikely') addBadge('Closer than pin', 'badge-warn');
    else if (currentPeer.physicsStatus === 'consistent') addBadge('Physics OK', 'badge-clean');
    if (currentPeer.ptrPopCode) addBadge(`PoP: ${currentPeer.ptrPopCode}`, 'badge-relay');
    if (currentPeer.dualStackCheck?.status === 'mismatch') addBadge('IPv4/v6 Split', 'badge-warn');
    const dev = currentPeer.media?.deviceVerdict;
    if (dev?.osEstimate?.label) addBadge(dev.osEstimate.label, 'badge-neutral');
    if (dev?.virtualCamSuspected) addBadge(`Virtual Cam ${dev.virtualCamScore}%`, 'badge-warn');

    const hintParts = [
      currentPeer.physicsStatus === 'impossible' || currentPeer.physicsStatus === 'unlikely' ? currentPeer.physicsNote : '',
      currentPeer.signalHint
    ].filter(Boolean);
    if (hintParts.length) {
      ui.signalHintEl.style.display = 'block';
      ui.signalHintEl.textContent = hintParts.join(' • ');
    } else {
      ui.signalHintEl.style.display = 'none';
    }

    ui.areaTextEl.textContent = currentPeer.consensusLabel || currentPeer.fullLocationText || 'Checking sources…';
    if (currentPeer.dbCitiesText) {
      ui.dbCitiesEl.style.display = 'block';
      ui.dbCitiesEl.textContent = `Checked: ${currentPeer.dbCitiesText}`;
    } else if (!currentPeer.enriched) {
      ui.dbCitiesEl.style.display = 'block';
      ui.dbCitiesEl.textContent = 'Cross-checking 14+ sources, Cymru BGP & RIPE Atlas…';
    } else {
      ui.dbCitiesEl.style.display = 'none';
    }

    const connLabel = [currentPeer.connectionMode, currentPeer.accessTech, currentPeer.ipAssignment].filter(Boolean).join(' • ');
    ui.connModeEl.textContent = connLabel || 'Unknown';
    ui.connModeEl.title = connLabel;

    const ispLabel = [currentPeer.isp || currentPeer.org, currentPeer.asn].filter(Boolean).join(' • ');
    ui.ispEl.textContent = ispLabel || 'Unknown ISP';
    ui.ispEl.title = ispLabel;

    ui.timeEl.textContent = formatLocalTime(currentPeer.timezone, currentPeer.utcOffset, currentPeer.tzAbbr);
    const ipDisp = settings.privacyMode ? maskIp(currentPeer.ip) : currentPeer.ip;
    ui.ipEl.textContent = currentPeer.ipVersion ? `${ipDisp} (${currentPeer.ipVersion})` : ipDisp;

    const hasCoords = typeof currentPeer.lat === 'number' && typeof currentPeer.lon === 'number';
    if (hasCoords && !settings.strictPrivacy) {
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
      ui.coordsEl.textContent = hasCoords ? 'Masked' : 'Unavailable';
      ui.mapLink.href = '#'; ui.hdrMapBtn.href = '#'; ui.satLink.href = '#';
      ui.mapLink.classList.add('disabled'); ui.hdrMapBtn.classList.add('disabled'); ui.satLink.classList.add('disabled');
      ui.copyCoordsBtn.style.display = 'none';
    }

    // Expanded forensic details
    ui.stateEl.textContent = stateName || 'Unavailable';
    ui.districtEl.textContent = [currentPeer.district, currentPeer.city].filter((v, i, a) => v && a.indexOf(v) === i).join(', ') || 'Unavailable';
    ui.postalEl.textContent = settings.strictPrivacy ? 'Masked' : (currentPeer.postal ? `${currentPeer.postal}${currentPeer.postalSource ? ` (${currentPeer.postalSource})` : ''}` : 'Unavailable');
    ui.distanceEl.textContent = distBadge || 'Unavailable';
    ui.vpnRiskEl.textContent = currentPeer.vpnRiskScore != null ? `${currentPeer.vpnRiskScore}/100 • ${currentPeer.vpnRiskLabel || ''}` : 'Analyzing…';
    ui.localeEl.textContent = [currentPeer.callingCode, currentPeer.currency ? `${currentPeer.currency}${currentPeer.currencySymbol ? ` (${currentPeer.currencySymbol})` : ''}` : '', currentPeer.capital ? `Cap: ${currentPeer.capital}` : ''].filter(Boolean).join(' • ') || 'Unavailable';
    ui.ispDomainEl.textContent = currentPeer.ispDomain || 'Unavailable';
    ui.rdnsEl.textContent = settings.privacyMode ? maskRdns(currentPeer.rdns) : (currentPeer.rdns || 'None');
    ui.rdnsEl.title = settings.privacyMode ? '' : (currentPeer.rdns || '');
    ui.ptrPopEl.textContent = currentPeer.ptrPopCode ? `${currentPeer.ptrPopCode} (${currentPeer.ptrPopCity}, ${currentPeer.ptrPopSource || 'PTR'})` : (currentPeer.ipmapIata ? `${currentPeer.ipmapIata} (RIPE)` : 'None');
    ui.bgpEl.textContent = settings.strictPrivacy ? 'Masked' : ([currentPeer.bgpPrefix, currentPeer.rpkiStatus ? `RPKI:${currentPeer.rpkiStatus.toUpperCase()}` : ''].filter(Boolean).join(' • ') || 'Unavailable');
    ui.rirEl.textContent = [currentPeer.rir?.toUpperCase(), currentPeer.abuseContacts?.[0] || ''].filter(Boolean).join(' • ') || 'Unavailable';
    const topo = currentPeer.iceTopology;
    ui.topoEl.textContent = topo && (topo.localType || topo.remoteType) ? `${topo.localType || '?'} ↔ ${topo.remoteType || '?'} (${(topo.remoteProto || currentPeer.protocol || '').toUpperCase()})` : 'Unavailable';

    const v = currentPeer.media?.video;
    ui.videoEl.textContent = v && v.width > 0
      ? [
          `${v.width}×${v.height}`,
          typeof v.fps === 'number' ? `${v.fps}fps` : '',
          v.codec || '',
          typeof v.bitrateKbps === 'number' ? `${v.bitrateKbps}kbps` : '',
          typeof v.bpp === 'number' ? `${v.bpp}bpp` : ''
        ].filter(Boolean).join(' • ')
      : 'Waiting…';

    const a = currentPeer.media?.audio;
    ui.audioEl.textContent = a
      ? [
          a.codec || 'Opus',
          typeof a.audioLevelPct === 'number' ? `${a.audioLevelPct}%${a.speaking ? ' ◉' : ''}` : '',
          typeof a.mosEstimate === 'number' ? `MOS ${a.mosEstimate}` : ''
        ].filter(Boolean).join(' • ')
      : 'Waiting…';

    const sdpFp = currentPeer.media?.sdpFingerprint;
    ui.engineEl.textContent = [dev?.osEstimate?.label, sdpFp?.browserEngineClue].filter(Boolean).join(' • ') || 'Unavailable';
    ui.engineEl.title = ui.engineEl.textContent;

    const rs = currentPeer.rttStats;
    ui.webrtcEl.textContent = rs
      ? `min ${rs.min} / med ${rs.median} / p95 ${rs.p95} ms (±${rs.stddev} • ${rs.count}s)`
      : (typeof currentPeer.rttMs === 'number' ? `${currentPeer.rttMs} ms` : 'Unavailable');
    ui.providerEl.textContent = currentPeer.provider || '-';
  }

  function pingFrame(targetWin, origin = '*') {
    try {
      targetWin.postMessage({ source: 'PEERPULSE_CONTENT', type: 'PING_HOOK', nonce: BRIDGE_NONCE }, origin);
    } catch (_) {}
  }

  function pingAllFrames() {
    pingFrame(window, '*');
    try {
      for (let i = 0; i < window.frames.length && i < 12; i++) {
        pingFrame(window.frames[i], '*');
      }
    } catch (_) {}
  }

  function handleMainWorldMessage(event) {
    if (!isDescendantWindow(event.source)) return;
    const data = event.data;
    if (!data || data.source !== 'PEERPULSE_MAIN') return;
    const { type, payload, nonce } = data;
    if (!payload || typeof payload !== 'object') return;

    const srcWin = event.source;
    if (typeof nonce === 'string' && nonce) {
      if (nonce !== BRIDGE_NONCE) return;
      if (srcWin) verifiedFrameWindows.add(srcWin);
    } else if (type !== 'HOOK_READY' && srcWin && verifiedFrameWindows.has(srcWin)) {
      return;
    } else if (type !== 'HOOK_READY' && nonce !== BRIDGE_NONCE) {
      // Child frame hasn't received nonce yet — ping it immediately, allow only HOOK_READY before verification
      if (srcWin) pingFrame(srcWin, event.origin && event.origin !== 'null' ? event.origin : '*');
      return;
    }

    if (type === 'HOOK_READY') {
      hookReady = true;
      if (nonce !== BRIDGE_NONCE && srcWin) {
        pingFrame(srcWin, event.origin && event.origin !== 'null' ? event.origin : '*');
      }
      publishLiveSession(connectionState);
      renderHud();
      return;
    }

    if (type === 'PEER_CONNECTING') {
      const isActiveConnected = Boolean(currentPeer && connectionState === 'connected' && currentPcId && payload.pcId !== currentPcId);
      if (isActiveConnected && !payload.reset && !payload.hasMedia) return;
      if (payload.pcId !== currentPcId || payload.reset) {
        currentPeer = null; pendingRtt = null; pendingMedia = null; diagnosticNote = ''; matchStartedAt = 0;
        lookupSeq += 1;
      }
      closedPcs.delete(payload.pcId);
      currentPcId = payload.pcId;
      connectionState = 'connecting';
      if (payload.relayPolicyOnly) {
        diagnosticNote = 'This site forces TURN relay mode (iceTransportPolicy: relay).';
      }
      if (universalActivated) { publishLiveSession('connecting'); renderHud(); }
      return;
    }

    if (type === 'PEER_STATE' && payload.phase === 'checking') {
      if (!closedPcs.has(payload.pcId) && payload.pcId !== currentPcId && !currentPeer && connectionState === 'waiting') {
        currentPcId = payload.pcId;
        connectionState = 'connecting';
        if (universalActivated) { publishLiveSession('connecting'); renderHud(); }
      }
      return;
    }

    if (type === 'PEER_CONNECTED') {
      if (payload.hasMedia) wakeUniversalHud();
      if (!closedPcs.has(payload.pcId) && (currentPcId === null || payload.pcId === currentPcId || connectionState !== 'connected')) {
        currentPcId = payload.pcId;
        connectionState = 'connected';
        if (!matchStartedAt) matchStartedAt = Date.now();
        if (universalActivated) { publishLiveSession('connected'); renderHud(); }
      }
      return;
    }

    if (type === 'PEER_DIAGNOSTIC') {
      if (currentPcId === payload.pcId && !currentPeer) {
        diagnosticNote = payload.reason === 'relay_policy_only'
          ? 'This video chat forces server relay (iceTransportPolicy: relay), hiding direct peer IPs.'
          : payload.reason === 'mdns_only'
            ? 'Their browser hid their private IP with mDNS (.local) privacy.'
            : 'This site blocked direct IP sharing for this match.';
        if (universalActivated) { publishLiveSession(connectionState, diagnosticNote); renderHud(); }
      }
      return;
    }

    if (type === 'PEER_DISCONNECTED') {
      closedPcs.add(payload.pcId);
      if (currentPcId === null || payload.pcId === currentPcId) {
        connectionState = 'disconnected';
        matchStartedAt = 0;
        if (universalActivated) { publishLiveSession('disconnected'); renderHud(); }
      }
      return;
    }

    if (type === 'PEER_MEDIA') {
      if (closedPcs.has(payload.pcId)) return;
      wakeUniversalHud();
      if (currentPcId && payload.pcId !== currentPcId && currentPeer) return;
      if (currentPeer) {
        currentPeer.media = payload;
        if (payload.iceTopology) currentPeer.iceTopology = payload.iceTopology;
        renderHud();
        const now = Date.now();
        if (now - lastMediaSyncAt > 1500) {
          lastMediaSyncAt = now;
          safeSendMessage({ type: 'UPDATE_PEER_MEDIA', pcId: payload.pcId, ip: currentPeer.ip, media: payload });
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
        if (payload.rttStats) currentPeer.rttStats = payload.rttStats;
        if (payload.iceTopology) currentPeer.iceTopology = payload.iceTopology;
        renderHud();
        safeSendMessage({
          type: 'UPDATE_PEER_RTT',
          ip: payload.ip,
          pcId: payload.pcId,
          lookupId: currentPeer.lookupId || null,
          rttMs: payload.rttMs,
          rttSampleCount: payload.rttSampleCount || 1,
          rttStats: payload.rttStats || null,
          stunMeanRttMs: payload.stunMeanRttMs ?? null,
          rtcpRttMs: payload.rtcpRttMs ?? null,
          iceTopology: payload.iceTopology || null
        });
      } else if (!currentPeer && (!currentPcId || payload.pcId === currentPcId)) {
        pendingRtt = { ...payload };
      }
      return;
    }

    if (type === 'PEER_IP' && typeof payload.ip === 'string' && payload.ip.length <= 64) {
      if (closedPcs.has(payload.pcId) || isSiteMuted()) return;
      wakeUniversalHud();
      const isSecondaryPc = Boolean(currentPcId && payload.pcId !== currentPcId);
      if (isSecondaryPc) {
        const shouldPromote = Boolean(payload.nominated) || Boolean(payload.hasMedia) || connectionState === 'disconnected' || !currentPeer;
        if (!shouldPromote) return;
        currentPeer = null; pendingRtt = null; pendingMedia = null; diagnosticNote = ''; matchStartedAt = 0;
        lookupSeq += 1;
      }
      if (!countedPcIds.has(payload.pcId)) {
        countedPcIds.add(payload.pcId);
        sessionMatchCount += 1;
      }
      currentPcId = payload.pcId;
      diagnosticNote = '';
      if (!matchStartedAt) matchStartedAt = Date.now();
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
          tcpType: payload.tcpType || '',
          tunnelScheme: payload.tunnelScheme || '',
          relayPolicyOnly: Boolean(payload.relayPolicyOnly),
          altIps: Array.isArray(payload.altIps) ? payload.altIps : [],
          relayIpsSeen: Array.isArray(payload.relayIpsSeen) ? payload.relayIpsSeen : [],
          iceTopology: payload.iceTopology || null,
          nominated: Boolean(payload.nominated),
          rttMs: typeof payload.rttMs === 'number' ? payload.rttMs : null,
          rttSampleCount: payload.rttSampleCount || 0,
          rttStats: payload.rttStats || null,
          pcId: payload.pcId,
          pageUrl: currentHost || 'webrtc-site'
        },
        (response) => {
          if (requestSeq !== lookupSeq || requestPcId !== currentPcId) return;
          if (!response || !response.ok) {
            closeEnrichmentKeepAlive();
            if (response?.error && !currentPeer) { diagnosticNote = `Lookup failed: ${response.error}`; renderHud(); }
            return;
          }
          currentPeer = response.data;
          if (pendingMedia && (!pendingMedia.pcId || pendingMedia.pcId === requestPcId)) {
            currentPeer.media = pendingMedia; pendingMedia = null;
            safeSendMessage({ type: 'UPDATE_PEER_MEDIA', pcId: requestPcId, ip: currentPeer.ip, media: currentPeer.media });
          }
          if (pendingRtt && pendingRtt.ip === currentPeer.ip && pendingRtt.pcId === requestPcId) {
            const br = pendingRtt; pendingRtt = null;
            currentPeer.rttMs = br.rttMs;
            currentPeer.rttSampleCount = br.rttSampleCount;
            if (br.rttStats) currentPeer.rttStats = br.rttStats;
            safeSendMessage({
              type: 'UPDATE_PEER_RTT',
              ip: currentPeer.ip, pcId: requestPcId, lookupId: currentPeer.lookupId || null,
              rttMs: br.rttMs, rttSampleCount: br.rttSampleCount || 1, rttStats: br.rttStats || null
            });
          }
          if (connectionState === 'waiting' || connectionState === 'connecting') connectionState = 'connected';
          publishLiveSession('connected');
          renderHud();
          if (currentPeer?.enriched) closeEnrichmentKeepAlive();
        }
      );
    }
  }

  window.addEventListener('message', handleMainWorldMessage);
  pingAllFrames();
  setTimeout(pingAllFrames, 650);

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
        if (!isExtensionContextValid()) return handleContextInvalidated();
        if (area !== 'local') return;
        let changed = false;
        for (const key of Object.keys(DEFAULT_SETTINGS)) {
          if (changes[key]) {
            settings[key] = changes[key].newValue;
            changed = true;
          }
        }
        // If user toggled HUD visible via shortcut on a non-chat page with a match, wake it!
        if (changes.hudVisible?.newValue === true && currentPeer && !hostEl && !isSiteMuted()) {
          universalActivated = true;
          createHud();
        }
        if (changes.latestPeer?.newValue && currentPeer) {
          const nextPeer = changes.latestPeer.newValue;
          const sameTarget =
            (nextPeer.lookupId && currentPeer.lookupId && nextPeer.lookupId === currentPeer.lookupId) ||
            (nextPeer.ip === currentPeer.ip &&
              ((nextPeer.pcId && currentPeer.pcId && nextPeer.pcId === currentPeer.pcId) || nextPeer.timestamp === currentPeer.timestamp));
          if (sameTarget) {
            currentPeer = nextPeer;
            changed = true;
            if (nextPeer.enriched) closeEnrichmentKeepAlive();
          }
        }
        if (changed && hostEl) {
          applySettingsToHud();
          renderHud();
        }
      });
    } catch (_) { handleContextInvalidated(); }
  }

  if (isCuratedChatSite) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { if (!isSiteMuted()) createHud(); });
    } else if (!isSiteMuted()) {
      createHud();
    }
  }

  timeTimer = setInterval(() => {
    if (!isExtensionContextValid()) return handleContextInvalidated();
    ensureHudMounted();
    if (currentPeer?.timezone && ui.timeEl) {
      ui.timeEl.textContent = formatLocalTime(currentPeer.timezone, currentPeer.utcOffset, currentPeer.tzAbbr);
    }
    if (connectionState === 'connected' && matchStartedAt && ui.statusTitle) {
      const elapsed = formatMatchElapsed();
      if (elapsed) ui.statusTitle.textContent = `Live • ${elapsed}`;
    }
  }, 1000);
})();
