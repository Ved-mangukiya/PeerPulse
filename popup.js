/*!
 * PeerPulse - WebRTC Peer Locator (Popup UI Controller)
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */
(() => {
  const els = {
    hudToggle: document.getElementById('hudToggle'),
    privacyToggle: document.getElementById('privacyToggle'),
    sessionDot: document.getElementById('sessionDot'),
    sessionText: document.getElementById('sessionText'),
    quickSelfTestBtn: document.getElementById('quickSelfTestBtn'),
    tabs: document.querySelectorAll('.tab'),
    panels: document.querySelectorAll('.panel'),
    historyCount: document.getElementById('historyCount'),
    snapshotBanner: document.getElementById('snapshotBanner'),
    returnLiveBtn: document.getElementById('returnLiveBtn'),
    liveEmpty: document.getElementById('liveEmpty'),
    emptyTestSelfBtn: document.getElementById('emptyTestSelfBtn'),
    liveCard: document.getElementById('liveCard'),
    liveFlag: document.getElementById('liveFlag'),
    livePrimaryLoc: document.getElementById('livePrimaryLoc'),
    liveSecondaryLoc: document.getElementById('liveSecondaryLoc'),
    liveBadges: document.getElementById('liveBadges'),
    liveSignalBanner: document.getElementById('liveSignalBanner'),
    liveSignalLabel: document.getElementById('liveSignalLabel'),
    liveSignalHint: document.getElementById('liveSignalHint'),
    liveMapLink: document.getElementById('liveMapLink'),
    liveSatLink: document.getElementById('liveSatLink'),
    liveCopyAll: document.getElementById('liveCopyAll'),
    liveRecheckBtn: document.getElementById('liveRecheckBtn'),
    liveApiBreakdownCard: document.getElementById('liveApiBreakdownCard'),
    liveApiList: document.getElementById('liveApiList'),
    liveFullLocText: document.getElementById('liveFullLocText'),
    liveDbCities: document.getElementById('liveDbCities'),
    mapPreviewWrap: document.getElementById('mapPreviewWrap'),
    mapPlaceholder: document.getElementById('mapPlaceholder'),
    liveMapFrame: document.getElementById('liveMapFrame'),
    mapOverlayLink: document.getElementById('mapOverlayLink'),
    liveConnMode: document.getElementById('liveConnMode'),
    liveIp: document.getElementById('liveIp'),
    liveCopyIp: document.getElementById('liveCopyIp'),
    liveIsp: document.getElementById('liveIsp'),
    liveIspDomain: document.getElementById('liveIspDomain'),
    liveAsn: document.getElementById('liveAsn'),
    liveRdns: document.getElementById('liveRdns'),
    livePtrPop: document.getElementById('livePtrPop'),
    liveBgpPrefix: document.getElementById('liveBgpPrefix'),
    liveRdap: document.getElementById('liveRdap'),
    liveShodan: document.getElementById('liveShodan'),
    liveWebrtc: document.getElementById('liveWebrtc'),
    liveMediaCard: document.getElementById('liveMediaCard'),
    liveDeviceVerdict: document.getElementById('liveDeviceVerdict'),
    liveVideoRes: document.getElementById('liveVideoRes'),
    liveVideoOrient: document.getElementById('liveVideoOrient'),
    liveVideoRate: document.getElementById('liveVideoRate'),
    liveVideoCodec: document.getElementById('liveVideoCodec'),
    liveVideoHealth: document.getElementById('liveVideoHealth'),
    liveAudio: document.getElementById('liveAudio'),
    liveSdpEngine: document.getElementById('liveSdpEngine'),
    liveConsensus: document.getElementById('liveConsensus'),
    liveCity: document.getElementById('liveCity'),
    liveDistrict: document.getElementById('liveDistrict'),
    liveState: document.getElementById('liveState'),
    livePostal: document.getElementById('livePostal'),
    liveCoords: document.getElementById('liveCoords'),
    liveCopyCoords: document.getElementById('liveCopyCoords'),
    liveDistance: document.getElementById('liveDistance'),
    livePhysics: document.getElementById('livePhysics'),
    liveCallingCode: document.getElementById('liveCallingCode'),
    liveCapital: document.getElementById('liveCapital'),
    liveCurrency: document.getElementById('liveCurrency'),
    liveTime: document.getElementById('liveTime'),
    liveMeta: document.getElementById('liveMeta'),
    manualLookupForm: document.getElementById('manualLookupForm'),
    manualIpInput: document.getElementById('manualIpInput'),
    manualLookupBtn: document.getElementById('manualLookupBtn'),
    manualStatus: document.getElementById('manualStatus'),
    historySearch: document.getElementById('historySearch'),
    historyList: document.getElementById('historyList'),
    exportBtn: document.getElementById('exportBtn'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    autoUniversalToggle: document.getElementById('autoUniversalToggle'),
    muteSiteInput: document.getElementById('muteSiteInput'),
    addMuteSiteBtn: document.getElementById('addMuteSiteBtn'),
    mutedSitesList: document.getElementById('mutedSitesList'),
    providerSelect: document.getElementById('providerSelect'),
    resetHudPosBtn: document.getElementById('resetHudPosBtn'),
    popupSizeVal: document.getElementById('popupSizeVal'),
    popupWidthRange: document.getElementById('popupWidthRange'),
    popupHeightRange: document.getElementById('popupHeightRange'),
    compactSizeBtn: document.getElementById('compactSizeBtn'),
    presetBtns: document.querySelectorAll('.preset-btn'),
    hudSizeVal: document.getElementById('hudSizeVal'),
    hudWidthRange: document.getElementById('hudWidthRange'),
    hudScaleRange: document.getElementById('hudScaleRange'),
    popupResizeHandle: document.getElementById('popupResizeHandle')
  };

  let state = {
    latestPeer: null,
    storedLatestPeer: null,
    viewingHistorySnapshot: false,
    peerHistory: [],
    liveSession: null,
    hudVisible: true,
    privacyMode: false,
    autoUniversalHud: true,
    mutedSites: [],
    preferredProvider: 'ipquery.io',
    popupSize: { width: 390, height: 480 },
    hudSize: { width: 276, scale: 0.94 }
  };

  let popupResizeState = null;
  let lastMapKey = '';
  let enrichPort = null;
  let enrichPortTimer = null;

  function openEnrichmentKeepAlive() {
    try {
      if (enrichPortTimer) clearTimeout(enrichPortTimer);
      if (!enrichPort) {
        enrichPort = chrome.runtime.connect({ name: 'peerpulse-enrichment' });
        enrichPort.onDisconnect.addListener(() => {
          enrichPort = null;
        });
      }
      enrichPortTimer = setTimeout(() => {
        if (enrichPort) {
          try { enrichPort.disconnect(); } catch (_) {}
          enrichPort = null;
        }
      }, 12000);
    } catch (_) {}
  }

  function switchTab(tabName) {
    els.tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === tabName));
    els.panels.forEach((p) => p.classList.toggle('active', p.id === `panel-${tabName}`));
  }

  function maskIp(ip) {
    if (!ip) return '-';
    if (ip.includes('.')) {
      const parts = ip.split('.');
      return `${parts[0]}.${parts[1]}.•••.•••`;
    }
    return `${ip.slice(0, 8)}••••`;
  }

  function formatLocalTime(timezone, utcOffset) {
    if (!timezone) return utcOffset || '-';
    try {
      const t = new Intl.DateTimeFormat(undefined, {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).format(new Date());
      return [timezone, utcOffset ? `(${utcOffset})` : '', '•', t].filter(Boolean).join(' ');
    } catch (_) {
      return utcOffset || timezone || '-';
    }
  }

  function formatTimestamp(ts) {
    if (!ts) return '';
    try {
      return new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date(ts));
    } catch (_) {
      return '';
    }
  }

  function addBadge(container, text, className) {
    const span = document.createElement('span');
    span.className = `badge ${className}`;
    span.textContent = text;
    container.appendChild(span);
  }

  function computeMapDelta(peer) {
    if (peer?.signalClass === 'mobile') return 1.2;
    if (peer?.signalClass === 'relay') return 0.5;
    const radiusKm = Number(peer?.clusterRadiusKm) || 15;
    return Math.min(2.0, Math.max(0.05, (radiusKm * 1.8) / 111));
  }

  function buildOsmEmbedUrl(lat, lon, peer) {
    const delta = computeMapDelta(peer);
    const minLon = (lon - delta).toFixed(5);
    const minLat = (lat - delta).toFixed(5);
    const maxLon = (lon + delta).toFixed(5);
    const maxLat = (lat + delta).toFixed(5);
    return `https://www.openstreetmap.org/export/embed.html?bbox=${minLon}%2C${minLat}%2C${maxLon}%2C${maxLat}&layer=mapnik&marker=${lat.toFixed(6)}%2C${lon.toFixed(6)}`;
  }

  function renderMutedSites() {
    if (!els.mutedSitesList) return;
    const list = Array.isArray(state.mutedSites) ? state.mutedSites : [];
    els.mutedSitesList.innerHTML = '';
    for (const domain of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'domain-chip-btn';
      btn.title = 'Click to unmute HUD on this domain';
      btn.textContent = `${domain} ×`;
      btn.addEventListener('click', () => {
        const next = (state.mutedSites || []).filter((d) => d !== domain);
        state.mutedSites = next;
        chrome.storage.local.set({ mutedSites: next });
        renderMutedSites();
      });
      els.mutedSitesList.appendChild(btn);
    }
  }

  function renderSessionStrip() {
    const s = state.liveSession;
    const isFresh = s && s.updatedAt && Date.now() - s.updatedAt < 5 * 60 * 1000;

    if (!s || !isFresh) {
      els.sessionDot.className = 'session-dot';
      els.sessionText.textContent = 'Open any video chat site, or test your own IP';
      return;
    }

    if (s.state === 'connected') {
      els.sessionDot.className = 'session-dot live';
      els.sessionText.textContent = `Connected on ${s.site || 'video chat'}`;
    } else if (s.state === 'connecting') {
      els.sessionDot.className = 'session-dot scanning';
      els.sessionText.textContent = `Finding location on ${s.site || 'video chat'}…`;
    } else if (s.hookReady) {
      els.sessionDot.className = 'session-dot ready';
      els.sessionText.textContent = s.note
        ? s.note
        : `Ready on ${s.site || 'video chat'} • Waiting for match`;
    } else {
      els.sessionDot.className = 'session-dot';
      els.sessionText.textContent = `Ready on ${s.site || 'video chat'}`;
    }
  }

  function renderLivePeer() {
    if (els.snapshotBanner) {
      els.snapshotBanner.style.display = state.viewingHistorySnapshot ? 'flex' : 'none';
    }

    const peer = state.latestPeer;
    if (!peer) {
      els.liveEmpty.style.display = 'block';
      els.liveCard.style.display = 'none';
      return;
    }

    els.liveEmpty.style.display = 'none';
    els.liveCard.style.display = 'flex';

    const stateName = peer.state || peer.region || '';
    const primaryParts = [peer.city, stateName].filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx);
    els.liveFlag.textContent = (peer.countryCode || '-').toUpperCase();
    els.livePrimaryLoc.textContent = primaryParts.join(', ') || peer.country || 'Unknown Location';
    els.liveSecondaryLoc.textContent = [
      peer.country,
      peer.callingCode ? `(${peer.callingCode})` : '',
      peer.continent
    ].filter(Boolean).join(' • ') || '-';

    els.liveBadges.innerHTML = '';
    if (peer.candidateType === 'relay') {
      addBadge(els.liveBadges, 'Hidden by Server', 'badge-warn');
    } else if (peer.anycast) {
      addBadge(els.liveBadges, 'Shared Server', 'badge-warn');
    } else if (peer.proxy) {
      addBadge(els.liveBadges, 'VPN / Proxy', 'badge-warn');
    } else if (peer.hosting) {
      addBadge(els.liveBadges, 'Cloud Server', 'badge-warn');
    } else if (peer.signalClass === 'mobile' || peer.mobile) {
      addBadge(els.liveBadges, 'Mobile Data 4G/5G', 'badge-mobile');
    } else {
      addBadge(els.liveBadges, 'Home Wi-Fi', 'badge-clean');
    }

    if (peer.consensusStatus === 'verified') {
      addBadge(els.liveBadges, `High Match${peer.accuracyScore ? ` (${peer.accuracyScore}%)` : ''}`, 'badge-clean');
    } else if (peer.consensusStatus === 'majority') {
      addBadge(els.liveBadges, `Likely${peer.accuracyScore ? ` (${peer.accuracyScore}%)` : ''}`, 'badge-relay');
    } else if (peer.consensusStatus === 'mixed') {
      addBadge(els.liveBadges, `Approx${peer.accuracyScore ? ` (${peer.accuracyScore}%)` : ''}`, 'badge-warn');
    }

    if (peer.distanceText) {
      addBadge(els.liveBadges, peer.distanceText.replace(' from you', ''), 'badge-neutral');
    }
    if (typeof peer.rttMs === 'number') {
      addBadge(els.liveBadges, `${peer.rttMs} ms ping`, 'badge-neutral');
    }
    if (peer.physicsStatus === 'impossible') {
      addBadge(els.liveBadges, 'Likely VPN', 'badge-warn');
    } else if (peer.physicsStatus === 'unlikely') {
      addBadge(els.liveBadges, 'Closer Than Shown', 'badge-warn');
    } else if (peer.physicsStatus === 'consistent') {
      addBadge(els.liveBadges, 'Speed Check OK', 'badge-clean');
    }
    if (peer.ptrPopCode) {
      addBadge(els.liveBadges, `Hub: ${peer.ptrPopCode}`, 'badge-relay');
    }
    const vidBadge = peer.media?.video;
    if (vidBadge && vidBadge.width > 0 && vidBadge.height > 0) {
      const fps = typeof vidBadge.fps === 'number' ? ` • ${vidBadge.fps}fps` : '';
      addBadge(els.liveBadges, `${vidBadge.width}×${vidBadge.height}${fps}`, 'badge-neutral');
    }
    if (peer.candidateType && peer.candidateType !== 'relay' && peer.candidateType !== 'manual') {
      addBadge(
        els.liveBadges,
        peer.nominated ? 'Direct Match' : 'Direct Link',
        'badge-neutral'
      );
    } else if (peer.candidateType === 'manual') {
      addBadge(els.liveBadges, 'Manual Search', 'badge-neutral');
    }

    const bannerHint = [
      peer.physicsStatus === 'impossible' || peer.physicsStatus === 'unlikely' ? peer.physicsNote : '',
      peer.signalHint
    ].filter(Boolean).join(' • ');

    if (peer.signalLabel || bannerHint) {
      els.liveSignalBanner.style.display = 'flex';
      const tone =
        peer.physicsStatus === 'impossible'
          ? 'warn'
          : peer.signalClass === 'mobile'
            ? 'mobile'
            : peer.signalClass === 'relay'
              ? 'relay'
              : peer.signalClass === 'proxy' || peer.signalClass === 'hosting'
                ? 'warn'
                : '';
      els.liveSignalBanner.className = `signal-banner ${tone}`.trim();
      els.liveSignalLabel.textContent = peer.signalLabel || 'IP Geolocation';
      els.liveSignalHint.textContent = bannerHint;
    } else {
      els.liveSignalBanner.style.display = 'none';
    }

    els.liveFullLocText.textContent =
      peer.fullLocationText ||
      [peer.district, peer.city, stateName, peer.postal, peer.country]
        .filter(Boolean)
        .join(' • ') ||
      'Location details unavailable';

    if (peer.dbCitiesText) {
      els.liveDbCities.style.display = 'block';
      els.liveDbCities.textContent = `Checked: ${peer.dbCitiesText}`;
    } else if (!peer.enriched) {
      els.liveDbCities.style.display = 'block';
      els.liveDbCities.textContent = 'Double-checking across 12+ location sources…';
    } else {
      els.liveDbCities.style.display = 'none';
      els.liveDbCities.textContent = '';
    }

    els.liveConsensus.textContent = peer.consensusLabel || peer.provider || '-';
    els.liveConsensus.title = peer.dbCitiesText || '';
    els.liveCity.textContent = peer.city || 'Unavailable';
    els.liveDistrict.textContent = peer.district || 'Unavailable';
    els.liveState.textContent = stateName || 'Unavailable';
    els.livePostal.textContent = peer.postal || 'Unavailable';

    const hasCoords = typeof peer.lat === 'number' && typeof peer.lon === 'number';
    if (hasCoords) {
      const latStr = peer.lat.toFixed(6);
      const lonStr = peer.lon.toFixed(6);
      els.liveCoords.textContent = `${latStr}, ${lonStr}`;
      els.liveCopyCoords.style.display = 'inline-block';

      const gMapsUrl = `https://www.google.com/maps?q=${peer.lat},${peer.lon}`;
      const satUrl = `https://www.google.com/maps/@?api=1&map_action=map&center=${peer.lat},${peer.lon}&zoom=16&basemap=satellite`;
      els.liveMapLink.href = gMapsUrl;
      els.mapOverlayLink.href = gMapsUrl;
      els.liveSatLink.href = satUrl;
      els.liveMapLink.classList.remove('disabled');
      els.liveSatLink.classList.remove('disabled');

      const delta = computeMapDelta(peer);
      const mapKey = `${latStr},${lonStr},${delta.toFixed(3)}`;
      els.mapPreviewWrap.style.display = 'block';
      if (lastMapKey !== mapKey) {
        lastMapKey = mapKey;
        els.liveMapFrame.classList.remove('loaded');
        if (els.mapPlaceholder) els.mapPlaceholder.textContent = 'Loading OpenStreetMap tile…';
        els.liveMapFrame.src = buildOsmEmbedUrl(peer.lat, peer.lon, peer);
      }
    } else {
      els.liveCoords.textContent = 'Unavailable';
      els.liveCopyCoords.style.display = 'none';
      els.mapPreviewWrap.style.display = 'none';
      els.liveMapLink.href = '#';
      els.liveSatLink.href = '#';
      els.liveMapLink.classList.add('disabled');
      els.liveSatLink.classList.add('disabled');
    }

    els.liveDistance.textContent = peer.distanceText || 'Unavailable';
    if (els.livePhysics) {
      const physParts = [
        peer.physicsNote ||
          (typeof peer.rttMs === 'number'
            ? `${peer.rttMs} ms RTT (distance unavailable)`
            : 'Waiting for WebRTC RTT sample'),
        peer.vpnDetourScore >= 45 && peer.vpnDetourLabel ? peer.vpnDetourLabel : ''
      ].filter(Boolean);
      els.livePhysics.textContent = physParts.join(' • ');
      els.livePhysics.title = els.livePhysics.textContent;
    }

    const connLabel = [
      peer.connectionMode || (peer.mobile ? 'SIM Card / Cellular (4G/5G)' : 'Wi-Fi / Broadband'),
      peer.accessTech,
      peer.ipAssignment
    ].filter(Boolean).join(' • ');
    els.liveConnMode.textContent = connLabel;
    els.liveConnMode.title = connLabel;

    const ipDisp = state.privacyMode ? maskIp(peer.ip) : (peer.ip || '-');
    els.liveIp.textContent = peer.ipVersion ? `${ipDisp} (${peer.ipVersion})` : ipDisp;
    els.liveIsp.textContent = peer.isp || peer.org || '-';
    els.liveIsp.title = peer.isp || peer.org || '';
    els.liveIspDomain.textContent = peer.ispDomain || 'Unavailable';
    els.liveAsn.textContent = [peer.asn, peer.asname].filter(Boolean).join(' • ') || '-';
    els.liveRdns.textContent = peer.rdns || 'None';
    els.liveRdns.title = peer.rdns || '';
    if (els.livePtrPop) {
      els.livePtrPop.textContent = peer.ptrPopCode
        ? `${peer.ptrPopCode} (${peer.ptrPopCity})`
        : (peer.ipmapIata ? `${peer.ipmapIata} (RIPE IPmap)` : 'None detected');
    }
    if (els.liveBgpPrefix) {
      const rpkiTag = peer.rpkiStatus ? ` (RPKI: ${peer.rpkiStatus.toUpperCase()})` : '';
      els.liveBgpPrefix.textContent = peer.bgpPrefix ? `${peer.bgpPrefix}${rpkiTag}` : 'Unavailable';
    }
    if (els.liveRdap) {
      const rdapStr = [peer.rdapNetname, peer.peeringType, peer.rdapRange].filter(Boolean).join(' • ');
      els.liveRdap.textContent = rdapStr || 'Unavailable';
      els.liveRdap.title = [peer.rdapOrg, peer.rdapGeofeedUrl].filter(Boolean).join(' • ');
    }
    if (els.liveShodan) {
      const ports = Array.isArray(peer.shodanPorts) && peer.shodanPorts.length ? `Ports: ${peer.shodanPorts.join(', ')}` : '';
      const tags = Array.isArray(peer.shodanTags) && peer.shodanTags.length ? `Tags: ${peer.shodanTags.join(', ')}` : '';
      const cpes = Array.isArray(peer.shodanCpes) && peer.shodanCpes.length ? peer.shodanCpes.join(', ') : '';
      const vulns = Array.isArray(peer.shodanVulns) && peer.shodanVulns.length ? `${peer.shodanVulns.length} CVE(s)` : '';
      const shodanStr = [ports, tags, vulns, cpes].filter(Boolean).join(' • ');
      els.liveShodan.textContent = shodanStr || 'No open ports / Clean';
      els.liveShodan.title = shodanStr;
    }

    const webrtcParts = [
      peer.candidateType ? peer.candidateType.toUpperCase() : '',
      peer.protocol ? peer.protocol.toUpperCase() : '',
      peer.port ? `Port ${peer.port}` : '',
      typeof peer.rttMs === 'number' ? `${peer.rttMs} ms ping` : ''
    ].filter(Boolean);
    els.liveWebrtc.textContent = webrtcParts.join(' • ') || '-';

    if (els.liveMediaCard) {
      const m = peer.media;
      const v = m?.video;
      const a = m?.audio;
      const sdp = m?.sdpFingerprint;
      if (v || a || sdp) {
        els.liveMediaCard.style.display = 'flex';
        if (els.liveDeviceVerdict) {
          const dv = m?.deviceVerdict;
          const ev = dv?.evidence?.length ? ` [${dv.evidence.join(' • ')}]` : '';
          els.liveDeviceVerdict.textContent = dv?.label ? `${dv.label}${ev}` : 'Analyzing stream…';
          els.liveDeviceVerdict.title = els.liveDeviceVerdict.textContent;
        }
        els.liveVideoRes.textContent = v && v.width > 0
          ? `${v.width} × ${v.height}`
          : 'Waiting for video frames…';
        els.liveVideoOrient.textContent = v?.orientation || (sdp?.hasVideoOrientationExt ? 'Mobile CVO header present' : 'Unavailable');
        els.liveVideoRate.textContent = [
          typeof v?.fps === 'number' ? `${v.fps} fps` : '',
          typeof v?.bitrateKbps === 'number' ? `${v.bitrateKbps} kbps` : ''
        ].filter(Boolean).join(' • ') || 'Measuring…';
        els.liveVideoCodec.textContent = [
          v?.codec || '',
          v?.decoderImpl || '',
          v?.powerEfficient === true ? 'HW Efficient' : ''
        ].filter(Boolean).join(' • ') || 'Unavailable';
        els.liveVideoHealth.textContent = v
          ? [
              typeof v.framesDecoded === 'number' ? `${v.framesDecoded} decoded` : '',
              `${v.framesDropped ?? 0} dropped`,
              `${v.freezeCount ?? 0} freezes`,
              typeof v.jitterMs === 'number' ? `${v.jitterMs}ms jitter` : ''
            ].filter(Boolean).join(' • ')
          : 'Unavailable';
        els.liveAudio.textContent = a
          ? [
              typeof a.audioLevelPct === 'number' ? `Mic Vol ${a.audioLevelPct}%` : '',
              typeof a.bitrateKbps === 'number' ? `${a.bitrateKbps} kbps` : '',
              a.codec || ''
            ].filter(Boolean).join(' • ') || 'Active'
          : 'Unavailable';
        els.liveSdpEngine.textContent = [
          sdp?.browserEngineClue || '',
          sdp?.advertisedCodecs?.length ? `[${sdp.advertisedCodecs.join('/')}]` : '',
          sdp?.h264Profile ? `H264:${sdp.h264Profile}` : ''
        ].filter(Boolean).join(' • ') || 'Unavailable';
      } else {
        els.liveMediaCard.style.display = 'none';
      }
    }

    els.liveCallingCode.textContent = [peer.callingCode, peer.countryCode].filter(Boolean).join(' • ') || 'Unavailable';
    els.liveCapital.textContent = [peer.capital, peer.isEu ? 'EU Member' : ''].filter(Boolean).join(' • ') || 'Unavailable';
    els.liveCurrency.textContent = peer.currency
      ? `${peer.currency}${peer.currencySymbol ? ` (${peer.currencySymbol})` : ''}`
      : 'Unavailable';

    const timeStr = formatLocalTime(peer.timezone, peer.utcOffset);
    const dstStr = peer.isDst === true ? ' • DST Active' : '';
    els.liveTime.textContent = `${peer.tzAbbr ? `[${peer.tzAbbr}] ` : ''}${timeStr}${dstStr}`;

    const metaParts = [peer.provider, formatTimestamp(peer.timestamp)].filter(Boolean);
    els.liveMeta.textContent = metaParts.join(' • ') || '-';

    if (Array.isArray(peer.providerBreakdown) && peer.providerBreakdown.length) {
      els.liveApiBreakdownCard.style.display = 'flex';
      els.liveApiList.innerHTML = '';
      for (const item of peer.providerBreakdown) {
        const row = document.createElement('div');
        row.className = `api-row${item.provider === peer.provider ? ' active' : ''}`;
        row.title = 'Click to pin this provider’s city and coordinates';

        const nameEl = document.createElement('span');
        nameEl.className = 'api-name';
        nameEl.textContent = item.provider;

        const cityEl = document.createElement('span');
        cityEl.className = 'api-city';
        cityEl.textContent = [item.city, item.state, item.postal].filter((v) => v && v !== '-').join(', ') || '-';

        const coordEl = document.createElement('span');
        coordEl.className = 'api-coords';
        coordEl.textContent =
          typeof item.lat === 'number' && typeof item.lon === 'number'
            ? `${item.lat.toFixed(3)}, ${item.lon.toFixed(3)}`
            : '-';

        row.appendChild(nameEl);
        row.appendChild(cityEl);
        row.appendChild(coordEl);

        row.addEventListener('click', () => {
          const updated = {
            ...peer,
            provider: item.provider,
            city: item.city && item.city !== '-' ? item.city : peer.city,
            state: item.state && item.state !== '-' ? item.state : peer.state,
            region: item.state && item.state !== '-' ? item.state : peer.region,
            postal: item.postal || peer.postal,
            lat: typeof item.lat === 'number' ? item.lat : peer.lat,
            lon: typeof item.lon === 'number' ? item.lon : peer.lon
          };
          updated.fullLocationText = [
            updated.district,
            updated.city,
            updated.state,
            updated.postal,
            updated.country
          ].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i).join(' • ');
          state.latestPeer = updated;
          lastMapKey = '';
          renderLivePeer();

          const updates = {};
          if (!state.viewingHistorySnapshot) {
            state.storedLatestPeer = updated;
            updates.latestPeer = updated;
          }
          if (Array.isArray(state.peerHistory) && state.peerHistory.length) {
            const idx = state.peerHistory.findIndex(
              (h) => (updated.lookupId && h.lookupId === updated.lookupId) || (h.ip === updated.ip && h.timestamp === updated.timestamp)
            );
            if (idx !== -1) {
              const nextHist = [...state.peerHistory];
              nextHist[idx] = updated;
              state.peerHistory = nextHist;
              updates.peerHistory = nextHist;
            }
          }
          if (Object.keys(updates).length) {
            chrome.storage.local.set(updates);
          }
        });

        els.liveApiList.appendChild(row);
      }
    } else {
      els.liveApiBreakdownCard.style.display = 'none';
      els.liveApiList.innerHTML = '';
    }
  }

  function renderHistory() {
    const query = (els.historySearch.value || '').trim().toLowerCase();
    const list = state.peerHistory || [];
    els.historyCount.textContent = String(list.length);

    const filtered = query
      ? list.filter((item) => {
          const hay = [
            item.country,
            item.state,
            item.region,
            item.district,
            item.city,
            item.postal,
            item.fullLocationText,
            item.ip,
            item.isp,
            item.org,
            item.asn,
            item.bgpPrefix,
            item.ptrPopCity,
            item.rdns
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return hay.includes(query);
        })
      : list;

    els.historyList.innerHTML = '';

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-card';
      const title = document.createElement('div');
      title.className = 'empty-title';
      title.textContent = list.length ? 'No saved matches found' : 'No saved matches yet';
      const desc = document.createElement('div');
      desc.className = 'empty-desc';
      desc.textContent = list.length
        ? 'Try searching a different city, country, provider, or IP.'
        : 'People you match with will be saved here automatically for later.';
      empty.appendChild(title);
      empty.appendChild(desc);
      els.historyList.appendChild(empty);
      return;
    }

    for (const item of filtered) {
      const row = document.createElement('div');
      row.className = 'history-item';
      row.title = 'Inspect full map and telemetry in Live tab';

      const left = document.createElement('div');
      left.className = 'history-left';

      const flag = document.createElement('div');
      flag.className = 'history-flag';
      flag.textContent = (item.countryCode || '-').toUpperCase();

      const info = document.createElement('div');
      info.className = 'history-info';

      const loc = document.createElement('div');
      loc.className = 'history-loc';
      const itemState = item.state || item.region || '';
      const locText = [
        item.district,
        item.city,
        itemState,
        item.country
      ]
        .filter((v, i, a) => Boolean(v) && a.indexOf(v) === i)
        .join(', ') || 'Unknown';
      const zipTag = item.postal ? ` [${item.postal}]` : '';
      const tag = item.proxy ? ' (VPN)' : item.mobile ? ' (SIM)' : '';
      loc.textContent = `${locText}${zipTag}${tag}`;

      const sub = document.createElement('div');
      sub.className = 'history-sub';
      const displayIp = state.privacyMode ? maskIp(item.ip) : item.ip;
      const modeTag = item.connectionShort ? ` • ${item.connectionShort}` : '';
      sub.textContent = `${displayIp}${modeTag} • ${item.isp || 'Unknown ISP'}`;

      info.appendChild(loc);
      info.appendChild(sub);
      left.appendChild(flag);
      left.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'history-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn-mini';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(item.ip);
          copyBtn.textContent = 'Copied';
          setTimeout(() => {
            copyBtn.textContent = 'Copy';
          }, 1000);
        } catch (_) {}
      });
      actions.appendChild(copyBtn);

      if (typeof item.lat === 'number' && typeof item.lon === 'number') {
        const mapBtn = document.createElement('a');
        mapBtn.className = 'btn-mini';
        mapBtn.style.textDecoration = 'none';
        mapBtn.textContent = 'Map';
        mapBtn.href = `https://www.google.com/maps?q=${item.lat},${item.lon}`;
        mapBtn.target = '_blank';
        mapBtn.rel = 'noopener noreferrer';
        mapBtn.addEventListener('click', (e) => e.stopPropagation());
        actions.appendChild(mapBtn);
      }

      row.addEventListener('click', () => {
        state.latestPeer = item;
        state.viewingHistorySnapshot = true;
        lastMapKey = '';
        renderLivePeer();
        switchTab('live');
      });

      row.appendChild(left);
      row.appendChild(actions);
      els.historyList.appendChild(row);
    }
  }

  function applyPopupSize(size) {
    const w = Math.min(Math.max(320, Number(size?.width) || 390), 620);
    const h = Math.min(Math.max(360, Number(size?.height) || 480), 580);
    if (window.innerWidth < 660) {
      document.documentElement.style.width = `${w}px`;
      document.documentElement.style.height = `${h}px`;
      document.body.style.width = `${w}px`;
      document.body.style.height = `${h}px`;
    }
    state.popupSize = { width: w, height: h };

    if (els.popupSizeVal) els.popupSizeVal.textContent = `${w} × ${h}`;
    if (els.popupWidthRange) els.popupWidthRange.value = String(w);
    if (els.popupHeightRange) els.popupHeightRange.value = String(h);
    els.presetBtns.forEach((btn) => {
      const bw = Number(btn.dataset.w);
      const bh = Number(btn.dataset.h);
      btn.classList.toggle('active', bw === w && bh === h);
    });
    if (els.compactSizeBtn) {
      els.compactSizeBtn.textContent = w === 390 && h === 480 ? 'Default ✓' : 'Default';
    }
  }

  function syncControls() {
    els.hudToggle.checked = Boolean(state.hudVisible);
    els.privacyToggle.checked = Boolean(state.privacyMode);
    if (els.autoUniversalToggle) {
      els.autoUniversalToggle.checked = state.autoUniversalHud !== false;
    }
    renderMutedSites();
    const validProviders = ['ipquery.io', 'ipwho.is', 'ipinfo.io', 'ipapi.is', 'freeipapi.com', 'ip.sb', 'geojs.io', 'ipapi.co'];
    els.providerSelect.value = validProviders.includes(state.preferredProvider)
      ? state.preferredProvider
      : 'ipquery.io';

    applyPopupSize(state.popupSize);

    const hudW = Math.min(Math.max(228, Number(state.hudSize?.width) || 276), 440);
    const hudS = Math.min(Math.max(0.75, Number(state.hudSize?.scale) || 0.94), 1.25);
    const hudPct = Math.round(hudS * 100);
    if (els.hudWidthRange) els.hudWidthRange.value = String(hudW);
    if (els.hudScaleRange) els.hudScaleRange.value = String(hudPct);
    if (els.hudSizeVal) els.hudSizeVal.textContent = `${hudW}px • ${hudPct}%`;
  }

  function runSelfTest() {
    els.manualStatus.className = 'status-msg';
    els.manualStatus.textContent = 'Detecting your public IP and resolving cluster…';
    els.quickSelfTestBtn.disabled = true;
    els.emptyTestSelfBtn.disabled = true;
    openEnrichmentKeepAlive();

    chrome.runtime.sendMessage({ type: 'LOOKUP_SELF_IP' }, (res) => {
      els.quickSelfTestBtn.disabled = false;
      els.emptyTestSelfBtn.disabled = false;

      if (chrome.runtime.lastError || !res || !res.ok) {
        els.manualStatus.className = 'status-msg error';
        els.manualStatus.textContent =
          res?.error || chrome.runtime.lastError?.message || 'Self-test failed';
        return;
      }

      state.viewingHistorySnapshot = false;
      state.storedLatestPeer = res.data;
      state.latestPeer = res.data;
      renderLivePeer();
      switchTab('live');
      els.manualStatus.textContent = `Resolved your IP (${res.data.ip}) via ${res.data.provider}`;
    });
  }

  function loadState() {
    chrome.storage.local.get(
      ['latestPeer', 'peerHistory', 'liveSession', 'hudVisible', 'privacyMode', 'autoUniversalHud', 'mutedSites', 'preferredProvider', 'popupSize', 'hudSize'],
      (stored) => {
        state = {
          latestPeer: stored.latestPeer || null,
          storedLatestPeer: stored.latestPeer || null,
          viewingHistorySnapshot: false,
          peerHistory: Array.isArray(stored.peerHistory) ? stored.peerHistory : [],
          liveSession: stored.liveSession || null,
          hudVisible: typeof stored.hudVisible === 'boolean' ? stored.hudVisible : true,
          privacyMode: typeof stored.privacyMode === 'boolean' ? stored.privacyMode : false,
          autoUniversalHud: typeof stored.autoUniversalHud === 'boolean' ? stored.autoUniversalHud : true,
          mutedSites: Array.isArray(stored.mutedSites) ? stored.mutedSites : [],
          preferredProvider: stored.preferredProvider || 'ipquery.io',
          popupSize: stored.popupSize || { width: 390, height: 480 },
          hudSize: stored.hudSize || { width: 276, scale: 0.94 }
        };
        syncControls();
        renderSessionStrip();
        renderLivePeer();
        renderHistory();
      }
    );
  }

  if (els.liveMapFrame) {
    els.liveMapFrame.addEventListener('load', () => {
      els.liveMapFrame.classList.add('loaded');
    });
  }

  if (els.returnLiveBtn) {
    els.returnLiveBtn.addEventListener('click', () => {
      state.viewingHistorySnapshot = false;
      state.latestPeer = state.storedLatestPeer;
      lastMapKey = '';
      renderLivePeer();
    });
  }

  if (els.autoUniversalToggle) {
    els.autoUniversalToggle.addEventListener('change', () => {
      chrome.storage.local.set({ autoUniversalHud: els.autoUniversalToggle.checked });
    });
  }

  if (els.addMuteSiteBtn && els.muteSiteInput) {
    els.addMuteSiteBtn.addEventListener('click', () => {
      let raw = (els.muteSiteInput.value || '').trim().toLowerCase();
      if (!raw) return;
      raw = raw.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
      if (!raw || !raw.includes('.')) return;
      const cur = Array.isArray(state.mutedSites) ? state.mutedSites : [];
      if (!cur.includes(raw)) {
        const next = [...cur, raw];
        state.mutedSites = next;
        chrome.storage.local.set({ mutedSites: next });
        renderMutedSites();
      }
      els.muteSiteInput.value = '';
    });
  }

  els.tabs.forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  els.quickSelfTestBtn.addEventListener('click', runSelfTest);
  els.emptyTestSelfBtn.addEventListener('click', runSelfTest);

  els.hudToggle.addEventListener('change', () => {
    chrome.storage.local.set({ hudVisible: els.hudToggle.checked });
  });

  els.privacyToggle.addEventListener('change', () => {
    chrome.storage.local.set({ privacyMode: els.privacyToggle.checked });
  });

  els.providerSelect.addEventListener('change', () => {
    chrome.storage.local.set({ preferredProvider: els.providerSelect.value });
  });

  els.resetHudPosBtn.addEventListener('click', () => {
    const defaultHudSize = { width: 276, scale: 0.94 };
    state.hudSize = defaultHudSize;
    chrome.storage.local.set({
      hudPosition: null,
      hudSize: defaultHudSize,
      hudVisible: true,
      hudCollapsed: false
    });
    syncControls();
    els.resetHudPosBtn.textContent = 'Box Reset Complete';
    setTimeout(() => {
      els.resetHudPosBtn.textContent = 'Reset Box Size & Position';
    }, 1500);
  });

  if (els.compactSizeBtn) {
    els.compactSizeBtn.addEventListener('click', () => {
      const def = { width: 390, height: 480 };
      applyPopupSize(def);
      chrome.storage.local.set({ popupSize: def });
    });
  }

  els.presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = { width: Number(btn.dataset.w), height: Number(btn.dataset.h) };
      applyPopupSize(size);
      chrome.storage.local.set({ popupSize: state.popupSize });
    });
  });

  els.popupWidthRange.addEventListener('input', () => {
    applyPopupSize({ width: Number(els.popupWidthRange.value), height: state.popupSize.height });
  });
  els.popupWidthRange.addEventListener('change', () => {
    chrome.storage.local.set({ popupSize: state.popupSize });
  });

  els.popupHeightRange.addEventListener('input', () => {
    applyPopupSize({ width: state.popupSize.width, height: Number(els.popupHeightRange.value) });
  });
  els.popupHeightRange.addEventListener('change', () => {
    chrome.storage.local.set({ popupSize: state.popupSize });
  });

  function updateHudSizeFromSliders(persist) {
    const width = Number(els.hudWidthRange.value) || 276;
    const scale = Number(((Number(els.hudScaleRange.value) || 94) / 100).toFixed(2));
    state.hudSize = { width, scale };
    if (els.hudSizeVal) {
      els.hudSizeVal.textContent = `${width}px • ${Math.round(scale * 100)}%`;
    }
    if (persist) {
      chrome.storage.local.set({ hudSize: state.hudSize });
    }
  }

  els.hudWidthRange.addEventListener('input', () => updateHudSizeFromSliders(true));
  els.hudScaleRange.addEventListener('input', () => updateHudSizeFromSliders(true));

  els.popupResizeHandle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    els.popupResizeHandle.setPointerCapture(e.pointerId);
    popupResizeState = {
      pointerId: e.pointerId,
      startX: e.screenX,
      startY: e.screenY,
      startW: state.popupSize.width,
      startH: state.popupSize.height
    };
  });

  els.popupResizeHandle.addEventListener('pointermove', (e) => {
    if (!popupResizeState || e.pointerId !== popupResizeState.pointerId) return;
    const w = Math.round(popupResizeState.startW + (popupResizeState.startX - e.screenX));
    const h = Math.round(popupResizeState.startH + (e.screenY - popupResizeState.startY));
    applyPopupSize({ width: w, height: h });
  });

  function finishPopupResize(e) {
    if (!popupResizeState || e.pointerId !== popupResizeState.pointerId) return;
    if (els.popupResizeHandle.hasPointerCapture(e.pointerId)) {
      els.popupResizeHandle.releasePointerCapture(e.pointerId);
    }
    popupResizeState = null;
    chrome.storage.local.set({ popupSize: state.popupSize });
  }

  els.popupResizeHandle.addEventListener('pointerup', finishPopupResize);
  els.popupResizeHandle.addEventListener('pointercancel', finishPopupResize);

  async function copyIpWithFeedback(btn) {
    if (!state.latestPeer?.ip) return;
    const orig = btn.textContent;
    try {
      await navigator.clipboard.writeText(state.latestPeer.ip);
      btn.textContent = 'Copied';
      setTimeout(() => {
        btn.textContent = orig;
      }, 1200);
    } catch (_) {}
  }

  els.liveCopyIp.addEventListener('click', () => copyIpWithFeedback(els.liveCopyIp));

  els.liveRecheckBtn.addEventListener('click', () => {
    const ip = state.latestPeer?.ip;
    if (!ip) return;
    els.liveRecheckBtn.disabled = true;
    els.liveRecheckBtn.textContent = 'Checking…';
    els.manualStatus.className = 'status-msg';
    els.manualStatus.textContent = `Refreshing location for ${ip}…`;
    openEnrichmentKeepAlive();

    chrome.runtime.sendMessage(
      { type: 'MANUAL_LOOKUP_IP', ip, pageUrl: state.latestPeer?.site || 'recheck', forceRefresh: true },
      (res) => {
        els.liveRecheckBtn.disabled = false;
        els.liveRecheckBtn.textContent = 'Refresh';
        if (chrome.runtime.lastError || !res || !res.ok) {
          els.manualStatus.className = 'status-msg error';
          els.manualStatus.textContent =
            res?.error || chrome.runtime.lastError?.message || 'Refresh failed';
          return;
        }
        state.viewingHistorySnapshot = false;
        state.storedLatestPeer = res.data;
        state.latestPeer = res.data;
        lastMapKey = '';
        renderLivePeer();
        els.manualStatus.textContent = `Updated from ${res.data.provider}`;
      }
    );
  });

  els.liveCopyCoords.addEventListener('click', async () => {
    if (typeof state.latestPeer?.lat !== 'number' || typeof state.latestPeer?.lon !== 'number') return;
    const coords = `${state.latestPeer.lat.toFixed(6)}, ${state.latestPeer.lon.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(coords);
      els.liveCopyCoords.textContent = 'Copied';
      setTimeout(() => {
        els.liveCopyCoords.textContent = 'Copy';
      }, 1200);
    } catch (_) {}
  });

  els.liveCopyAll.addEventListener('click', async () => {
    const p = state.latestPeer;
    if (!p) return;
    const summary = [
      `PeerPulse Report (by Ved Mangukiya)`,
      `Location Summary: ${p.fullLocationText || 'Unknown'}`,
      `Consensus: ${p.consensusLabel || p.provider || 'Unknown'}`,
      p.dbCitiesText ? `DB Variance: ${p.dbCitiesText}` : '',
      `Connection Type: ${p.connectionMode || (p.mobile ? 'SIM Card / Cellular (4G/5G)' : 'Wi-Fi / Broadband')}`,
      p.distanceText ? `Distance: ${p.distanceText}` : '',
      `Country: ${p.country || 'Unknown'} (${p.countryCode || '-'})${p.callingCode ? ` [${p.callingCode}]` : ''}`,
      `State: ${p.state || p.region || 'Unknown'}`,
      p.district ? `District: ${p.district}` : '',
      `City: ${p.city || 'Unknown'}`,
      `Postal / ZIP: ${p.postal || 'Unknown'}`,
      typeof p.lat === 'number' && typeof p.lon === 'number'
        ? `ISP Hub Coordinates: ${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`
        : '',
      `IP: ${p.ip}${p.ipVersion ? ` (${p.ipVersion})` : ''}${p.ipAssignment ? ` • ${p.ipAssignment}` : ''}`,
      `ISP: ${p.isp || p.org || 'Unknown'} (${[p.asn, p.asname].filter(Boolean).join(' ') || '-'})`,
      p.ispDomain ? `ISP Domain: ${p.ispDomain}` : '',
      p.bgpPrefix ? `BGP Prefix: ${p.bgpPrefix}` : '',
      p.rdns ? `rDNS: ${p.rdns}` : '',
      p.ptrPopCode ? `PTR PoP: ${p.ptrPopCode} (${p.ptrPopCity})` : '',
      typeof p.rttMs === 'number' ? `WebRTC Min Ping: ${p.rttMs} ms` : '',
      p.physicsNote ? `RTT Physics: ${p.physicsNote}` : '',
      p.currency ? `Currency: ${p.currency}${p.currencySymbol ? ` (${p.currencySymbol})` : ''}` : '',
      typeof p.lat === 'number' && typeof p.lon === 'number'
        ? `Maps: https://www.google.com/maps?q=${p.lat},${p.lon}`
        : ''
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      els.liveCopyAll.textContent = 'Copied';
      setTimeout(() => {
        els.liveCopyAll.textContent = 'Copy Info';
      }, 1200);
    } catch (_) {}
  });

  els.manualLookupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const ip = (els.manualIpInput.value || '').trim();
    if (!ip) return;

    els.manualStatus.className = 'status-msg';
    els.manualStatus.textContent = 'Checking city, provider, and map…';
    els.manualLookupBtn.disabled = true;
    openEnrichmentKeepAlive();

    chrome.runtime.sendMessage(
      { type: 'MANUAL_LOOKUP_IP', ip, pageUrl: 'manual-test', forceRefresh: true },
      (res) => {
        els.manualLookupBtn.disabled = false;
        if (chrome.runtime.lastError || !res || !res.ok) {
          els.manualStatus.className = 'status-msg error';
          els.manualStatus.textContent =
            res?.error || chrome.runtime.lastError?.message || 'Lookup failed';
          return;
        }
        state.viewingHistorySnapshot = false;
        state.storedLatestPeer = res.data;
        state.latestPeer = res.data;
        lastMapKey = '';
        renderLivePeer();
        els.manualStatus.textContent = `Resolved via ${res.data.provider}`;
      }
    );
  });

  els.historySearch.addEventListener('input', renderHistory);

  els.clearHistoryBtn.addEventListener('click', () => {
    state.viewingHistorySnapshot = false;
    chrome.storage.local.set({ peerHistory: [], latestPeer: null });
  });

  els.exportBtn.addEventListener('click', () => {
    const dataStr = JSON.stringify(state.peerHistory || [], null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `peerpulse-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Selective storage updates avoid flickering or resetting scroll position
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;

    let controlsChanged = false;
    if (changes.hudVisible) {
      state.hudVisible = changes.hudVisible.newValue;
      controlsChanged = true;
    }
    if (changes.privacyMode) {
      state.privacyMode = changes.privacyMode.newValue;
      controlsChanged = true;
    }
    if (changes.autoUniversalHud) {
      state.autoUniversalHud = changes.autoUniversalHud.newValue;
      controlsChanged = true;
    }
    if (changes.mutedSites) {
      state.mutedSites = Array.isArray(changes.mutedSites.newValue) ? changes.mutedSites.newValue : [];
      controlsChanged = true;
    }
    if (changes.preferredProvider) {
      state.preferredProvider = changes.preferredProvider.newValue;
      controlsChanged = true;
    }
    if (changes.popupSize) {
      state.popupSize = changes.popupSize.newValue || { width: 390, height: 480 };
      controlsChanged = true;
    }
    if (changes.hudSize) {
      state.hudSize = changes.hudSize.newValue || { width: 276, scale: 0.94 };
      controlsChanged = true;
    }
    if (controlsChanged) {
      syncControls();
    }

    if (changes.liveSession) {
      state.liveSession = changes.liveSession.newValue || null;
      renderSessionStrip();
    }

    if (changes.latestPeer) {
      state.storedLatestPeer = changes.latestPeer.newValue || null;
      if (!state.viewingHistorySnapshot) {
        state.latestPeer = state.storedLatestPeer;
        renderLivePeer();
      }
    } else if (changes.privacyMode && state.latestPeer) {
      renderLivePeer();
    }

    if (changes.peerHistory || changes.privacyMode) {
      if (changes.peerHistory) {
        state.peerHistory = changes.peerHistory.newValue || [];
      }
      renderHistory();
    }
  });

  loadState();
})();
