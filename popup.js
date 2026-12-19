/*!
 * PeerPulse v4.0 - Pro Popup & Full-Tab Command Center Controller (ES Module)
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

import { TacticalRadarMap, computeAspectCorrectedOsmUrl } from './popup-map.js';
import {
  drawRttSparklineChart,
  drawPhysicsConeChart,
  drawRiskGauge,
  drawHorizontalBars
} from './popup-charts.js';
import {
  formatDistanceValue,
  formatDistanceWithBearing,
  maskIp,
  maskCoords,
  maskRdns,
  formatLocalTime,
  formatTimestamp,
  formatBitrate,
  buildPeerTextReport,
  buildPeerMarkdownReport,
  exportHistoryToCsv,
  computeHistoryAnalytics
} from './lib/formatters.js';

const THEMES = {
  emerald: { accent: '#10b981', bright: '#34d399' },
  cyan: { accent: '#06b6d4', bright: '#22d3ee' },
  amber: { accent: '#f59e0b', bright: '#fbbf24' },
  violet: { accent: '#8b5cf6', bright: '#a78bfa' },
  crimson: { accent: '#f43f5e', bright: '#fb7185' }
};

const VALID_PROVIDERS = [
  'ipquery.io', 'ip-info.com', 'ipwho.is', 'ipinfo.io', 'ipapi.is',
  'freeipapi.com', 'ip.sb', 'geojs.io', 'ipapi.co'
];

const $ = (id) => document.getElementById(id);

const els = {
  hudToggle: $('hudToggle'),
  privacyToggle: $('privacyToggle'),
  openFullTabBtn: $('openFullTabBtn'),
  sessionDot: $('sessionDot'),
  sessionText: $('sessionText'),
  sessionCounter: $('sessionCounter'),
  quickSelfTestBtn: $('quickSelfTestBtn'),
  tabs: document.querySelectorAll('.tab'),
  panels: document.querySelectorAll('.panel'),
  historyCount: $('historyCount'),
  snapshotBanner: $('snapshotBanner'),
  returnLiveBtn: $('returnLiveBtn'),
  liveEmpty: $('liveEmpty'),
  emptyTestSelfBtn: $('emptyTestSelfBtn'),
  liveCard: $('liveCard'),
  liveFlag: $('liveFlag'),
  livePrimaryLoc: $('livePrimaryLoc'),
  liveSecondaryLoc: $('liveSecondaryLoc'),
  liveStarBtn: $('liveStarBtn'),
  kpiAccuracy: $('kpiAccuracy'),
  kpiRisk: $('kpiRisk'),
  kpiRtt: $('kpiRtt'),
  kpiDist: $('kpiDist'),
  liveBadges: $('liveBadges'),
  liveSignalBanner: $('liveSignalBanner'),
  liveSignalLabel: $('liveSignalLabel'),
  liveSignalHint: $('liveSignalHint'),
  liveMapLink: $('liveMapLink'),
  liveSatLink: $('liveSatLink'),
  liveCopyAll: $('liveCopyAll'),
  liveRecheckBtn: $('liveRecheckBtn'),
  liveFullLocText: $('liveFullLocText'),
  liveDbCities: $('liveDbCities'),
  mapModeBtns: document.querySelectorAll('[data-mapmode]'),
  radarControls: $('radarControls'),
  mapZoomInBtn: $('mapZoomInBtn'),
  mapZoomOutBtn: $('mapZoomOutBtn'),
  mapFitBtn: $('mapFitBtn'),
  radarCanvas: $('radarCanvas'),
  radarTooltip: $('radarTooltip'),
  mapPlaceholder: $('mapPlaceholder'),
  liveMapFrame: $('liveMapFrame'),
  mapOverlayLink: $('mapOverlayLink'),
  liveNoteInput: $('liveNoteInput'),
  liveApiBreakdownCard: $('liveApiBreakdownCard'),
  liveApiList: $('liveApiList'),
  liveConnMode: $('liveConnMode'),
  liveIp: $('liveIp'),
  liveCopyIp: $('liveCopyIp'),
  liveIsp: $('liveIsp'),
  liveIspDomain: $('liveIspDomain'),
  liveAsn: $('liveAsn'),
  liveRdns: $('liveRdns'),
  livePtrPop: $('livePtrPop'),
  liveBgpPrefix: $('liveBgpPrefix'),
  liveRirAbuse: $('liveRirAbuse'),
  liveWebrtc: $('liveWebrtc'),
  liveConsensus: $('liveConsensus'),
  liveCity: $('liveCity'),
  liveDistrict: $('liveDistrict'),
  liveState: $('liveState'),
  livePostal: $('livePostal'),
  liveCoords: $('liveCoords'),
  liveCopyCoords: $('liveCopyCoords'),
  liveDistance: $('liveDistance'),
  livePhysics: $('livePhysics'),
  liveTime: $('liveTime'),
  liveLocale: $('liveLocale'),
  liveMeta: $('liveMeta'),
  manualLookupForm: $('manualLookupForm'),
  manualIpInput: $('manualIpInput'),
  manualLookupBtn: $('manualLookupBtn'),
  manualStatus: $('manualStatus'),
  // Signals Lab
  signalsEmpty: $('signalsEmpty'),
  signalsContent: $('signalsContent'),
  riskGaugeCanvas: $('riskGaugeCanvas'),
  labRiskLabel: $('labRiskLabel'),
  labRiskFactors: $('labRiskFactors'),
  labAccuracyBreakdown: $('labAccuracyBreakdown'),
  rttChartCanvas: $('rttChartCanvas'),
  rttMin: $('rttMin'), rttP10: $('rttP10'), rttMed: $('rttMed'), rttP95: $('rttP95'), rttStd: $('rttStd'),
  labRttStability: $('labRttStability'),
  labRttSources: $('labRttSources'),
  physicsCanvas: $('physicsCanvas'),
  labPhysicsBounds: $('labPhysicsBounds'),
  labPhysicsExpected: $('labPhysicsExpected'),
  labFiberUtil: $('labFiberUtil'),
  osBarsWrap: $('osBarsWrap'),
  labDeviceVerdict: $('labDeviceVerdict'),
  labVcamScore: $('labVcamScore'),
  labSdpEngine: $('labSdpEngine'),
  labCodecs: $('labCodecs'),
  labVideoDetail: $('labVideoDetail'),
  labAudioDetail: $('labAudioDetail'),
  labLocalDecoder: $('labLocalDecoder'),
  labIceTopo: $('labIceTopo'),
  labCrypto: $('labCrypto'),
  labDualStack: $('labDualStack'),
  labAsHolder: $('labAsHolder'),
  labRdap: $('labRdap'),
  labGeofeed: $('labGeofeed'),
  labPeering: $('labPeering'),
  labShodan: $('labShodan'),
  labIpv6Info: $('labIpv6Info'),
  providerHealthList: $('providerHealthList'),
  resetHealthBtn: $('resetHealthBtn'),
  // History
  statTotal: $('statTotal'), statCountries: $('statCountries'), statMobile: $('statMobile'),
  statVpn: $('statVpn'), statAvgRtt: $('statAvgRtt'),
  historyBarsWrap: $('historyBarsWrap'),
  topCountriesBars: $('topCountriesBars'),
  topIspsBars: $('topIspsBars'),
  historySearch: $('historySearch'),
  historySort: $('historySort'),
  historyFilterBtns: document.querySelectorAll('[data-filter]'),
  exportJsonBtn: $('exportJsonBtn'),
  exportCsvBtn: $('exportCsvBtn'),
  exportMdBtn: $('exportMdBtn'),
  clearHistoryBtn: $('clearHistoryBtn'),
  historyList: $('historyList'),
  // Settings
  autoUniversalToggle: $('autoUniversalToggle'),
  muteSiteInput: $('muteSiteInput'),
  addMuteSiteBtn: $('addMuteSiteBtn'),
  mutedSitesList: $('mutedSitesList'),
  themeSwatches: document.querySelectorAll('[data-theme]'),
  compactHudToggle: $('compactHudToggle'),
  time24Toggle: $('time24Toggle'),
  strictPrivacyToggle: $('strictPrivacyToggle'),
  unitBtns: document.querySelectorAll('[data-unit]'),
  providerSelect: $('providerSelect'),
  popupSizeVal: $('popupSizeVal'),
  presetBtns: document.querySelectorAll('.preset-btn'),
  popupWidthRange: $('popupWidthRange'),
  popupHeightRange: $('popupHeightRange'),
  hudSizeVal: $('hudSizeVal'),
  hudWidthRange: $('hudWidthRange'),
  hudScaleRange: $('hudScaleRange'),
  resetHudPosBtn: $('resetHudPosBtn'),
  popupResizeHandle: $('popupResizeHandle')
};

const isFullTab = new URLSearchParams(window.location.search).get('fulltab') === '1' || window.innerWidth >= 820;
if (isFullTab) {
  document.documentElement.classList.add('fulltab-root');
  document.body.classList.add('fulltab');
  if (els.openFullTabBtn) els.openFullTabBtn.style.display = 'none';
}

let state = {
  latestPeer: null,
  storedLatestPeer: null,
  viewingHistorySnapshot: false,
  peerHistory: [],
  liveSession: null,
  hudVisible: true,
  hudCompact: false,
  privacyMode: false,
  strictPrivacy: false,
  autoUniversalHud: true,
  mutedSites: [],
  preferredProvider: 'ipquery.io',
  themeAccent: 'emerald',
  distanceUnit: 'km',
  timeFormat24: false,
  mapMode: 'radar',
  popupSize: { width: 410, height: 520 },
  hudSize: { width: 288, scale: 0.96 }
};

let activeFilter = 'all';
let lastMapKey = '';
let popupResizeState = null;
let enrichPort = null;
let enrichPortTimer = null;
let noteSaveTimer = null;

function pinProviderOnPeer(item) {
  const peer = state.latestPeer;
  if (!peer || !item) return;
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
  updated.fullLocationText = [updated.district, updated.city, updated.state, updated.postal, updated.country]
    .filter((v, i, a) => Boolean(v) && a.indexOf(v) === i).join(' • ');
  state.latestPeer = updated;
  lastMapKey = '';
  renderLivePeer();

  const updates = {};
  if (!state.viewingHistorySnapshot) {
    state.storedLatestPeer = updated;
    updates.latestPeer = updated;
  }
  const idx = (state.peerHistory || []).findIndex(
    (h) => (updated.lookupId && h.lookupId === updated.lookupId) || (h.ip === updated.ip && h.timestamp === updated.timestamp)
  );
  if (idx !== -1) {
    const nextHist = [...state.peerHistory];
    nextHist[idx] = updated;
    state.peerHistory = nextHist;
    updates.peerHistory = nextHist;
  }
  if (Object.keys(updates).length) chrome.storage.local.set(updates);
}

const radarMap = new TacticalRadarMap(els.radarCanvas, els.radarTooltip, pinProviderOnPeer);

function openEnrichmentKeepAlive() {
  try {
    if (enrichPortTimer) clearTimeout(enrichPortTimer);
    if (!enrichPort) {
      enrichPort = chrome.runtime.connect({ name: 'peerpulse-enrichment' });
      enrichPort.onDisconnect.addListener(() => { enrichPort = null; });
    }
    enrichPortTimer = setTimeout(() => {
      if (enrichPort) { try { enrichPort.disconnect(); } catch (_) {} enrichPort = null; }
    }, 14000);
  } catch (_) {}
}

function getTheme() {
  return THEMES[state.themeAccent] || THEMES.emerald;
}

function applyTheme() {
  const key = THEMES[state.themeAccent] ? state.themeAccent : 'emerald';
  document.documentElement.setAttribute('data-theme', key);
  const t = THEMES[key];
  radarMap.setTheme(t.accent, t.bright);
  els.themeSwatches.forEach((b) => b.classList.toggle('active', b.dataset.theme === key));
}

function switchTab(tabName) {
  els.tabs.forEach((t) => {
    const active = t.dataset.tab === tabName;
    t.classList.toggle('active', active);
    t.setAttribute('aria-selected', String(active));
  });
  els.panels.forEach((p) => p.classList.toggle('active', p.id === `panel-${tabName}`));
  if (tabName === 'signals') {
    renderSignalsLab();
    refreshProviderHealth();
  } else if (tabName === 'live') {
    radarMap.render();
  }
}

function addBadge(container, text, className) {
  const span = document.createElement('span');
  span.className = `badge ${className}`;
  span.textContent = text;
  container.appendChild(span);
}

function renderSessionStrip() {
  const s = state.liveSession;
  const isFresh = s && s.updatedAt && Date.now() - s.updatedAt < 5 * 60 * 1000;
  if (!s || !isFresh) {
    els.sessionDot.className = 'session-dot';
    els.sessionText.textContent = 'Open any video chat site, or test your own IP';
    els.sessionCounter.style.display = 'none';
    return;
  }
  if (s.matchCount > 0) {
    els.sessionCounter.style.display = 'inline-block';
    els.sessionCounter.textContent = `${s.matchCount} match${s.matchCount === 1 ? '' : 'es'}`;
  } else {
    els.sessionCounter.style.display = 'none';
  }
  if (s.state === 'connected') {
    els.sessionDot.className = 'session-dot live';
    els.sessionText.textContent = `Live on ${s.site || 'video chat'}`;
  } else if (s.state === 'connecting') {
    els.sessionDot.className = 'session-dot scanning';
    els.sessionText.textContent = `Finding location on ${s.site || 'video chat'}…`;
  } else if (s.hookReady) {
    els.sessionDot.className = 'session-dot ready';
    els.sessionText.textContent = s.note || `Ready on ${s.site || 'video chat'} • Waiting`;
  } else {
    els.sessionDot.className = 'session-dot';
    els.sessionText.textContent = `Ready on ${s.site || 'video chat'}`;
  }
}

function updateMapView(peer) {
  const hasCoords = typeof peer?.lat === 'number' && typeof peer?.lon === 'number';
  const mode = state.mapMode || 'radar';
  els.mapModeBtns.forEach((b) => b.classList.toggle('active', b.dataset.mapmode === mode));
  els.radarControls.style.display = mode === 'radar' ? 'inline-flex' : 'none';
  radarMap.setOptions({ distanceUnit: state.distanceUnit, strictPrivacy: state.strictPrivacy });

  if (mode === 'radar' || !hasCoords || state.strictPrivacy) {
    els.radarCanvas.style.display = 'block';
    els.liveMapFrame.style.display = 'none';
    els.mapPlaceholder.style.display = 'none';
    radarMap.setPeer(peer, false);
    return;
  }

  els.radarCanvas.style.display = 'none';
  els.liveMapFrame.style.display = 'block';
  els.liveMapFrame.classList.toggle('dark-tiles', mode === 'osm-dark');
  const mapUrl = computeAspectCorrectedOsmUrl(peer.lat, peer.lon, peer);
  // Quantize to ~110m (0.001°) so minor Wave A->B centroid tweaks don't flash/reload the OSM iframe
  const key = `${(Math.round(peer.lat * 1000) / 1000).toFixed(3)},${(Math.round(peer.lon * 1000) / 1000).toFixed(3)},${mode},${Math.round((peer.clusterRadiusKm || 15) / 10)}`;
  if (lastMapKey !== key) {
    lastMapKey = key;
    els.liveMapFrame.classList.remove('loaded');
    els.mapPlaceholder.style.display = 'flex';
    els.liveMapFrame.src = mapUrl;
  }
}

function renderLivePeer() {
  els.snapshotBanner.style.display = state.viewingHistorySnapshot ? 'flex' : 'none';
  const peer = state.latestPeer;
  if (!peer) {
    els.liveEmpty.style.display = 'block';
    els.liveCard.style.display = 'none';
    renderSignalsLab();
    return;
  }

  els.liveEmpty.style.display = 'none';
  els.liveCard.style.display = '';

  const stateName = peer.state || peer.region || '';
  const primaryParts = [peer.city, stateName].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i);
  els.liveFlag.textContent = (peer.countryCode || '-').toUpperCase();
  els.livePrimaryLoc.textContent = primaryParts.join(', ') || peer.country || 'Unknown Location';
  els.liveSecondaryLoc.textContent = [
    peer.country,
    peer.callingCode ? `(${peer.callingCode})` : '',
    peer.continent
  ].filter(Boolean).join(' • ') || '-';
  els.liveStarBtn.classList.toggle('starred', Boolean(peer.starred));

  // KPI Strip
  const acc = typeof peer.accuracyScore === 'number' ? peer.accuracyScore : null;
  els.kpiAccuracy.textContent = acc !== null ? `${acc}%` : '--%';
  els.kpiAccuracy.className = `kpi-val${acc !== null && acc < 52 ? ' warn' : ''}`;

  const risk = typeof peer.vpnRiskScore === 'number' ? peer.vpnRiskScore : null;
  els.kpiRisk.textContent = risk !== null ? `${risk}/100` : '--';
  els.kpiRisk.className = `kpi-val${risk !== null && risk >= 75 ? ' danger' : risk !== null && risk >= 45 ? ' warn' : ''}`;

  els.kpiRtt.textContent = typeof peer.rttMs === 'number' ? `${peer.rttMs} ms` : '--';
  els.kpiRtt.className = `kpi-val${peer.physicsStatus === 'impossible' ? ' danger' : ''}`;

  els.kpiDist.textContent = peer.distanceKm === 0 ? 'Self' : (typeof peer.distanceKm === 'number' ? formatDistanceValue(peer.distanceKm, state.distanceUnit) : '--');
  els.kpiDist.className = 'kpi-val';

  // Badges
  els.liveBadges.replaceChildren();
  if (peer.candidateType === 'relay') addBadge(els.liveBadges, 'Hidden by Server', 'badge-relay');
  else if (peer.anycast) addBadge(els.liveBadges, 'Anycast Network', 'badge-warn');
  else if (peer.proxy || (peer.vpnRiskScore ?? 0) >= 75) addBadge(els.liveBadges, 'VPN / Proxy', 'badge-danger');
  else if (peer.hosting) addBadge(els.liveBadges, 'Cloud Server', 'badge-warn');
  else if (peer.isSatellite) addBadge(els.liveBadges, 'Satellite', 'badge-mobile');
  else if (peer.signalClass === 'mobile' || peer.mobile) addBadge(els.liveBadges, 'Mobile 4G/5G', 'badge-mobile');
  else addBadge(els.liveBadges, 'Home Wi-Fi', 'badge-clean');

  if (peer.consensusStatus === 'verified') addBadge(els.liveBadges, `High Match ${peer.agreeCount || ''}/${peer.totalDbCount || ''}`.trim(), 'badge-clean');
  else if (peer.consensusStatus === 'majority') addBadge(els.liveBadges, `Likely ${peer.agreeCount || ''}/${peer.totalDbCount || ''}`.trim(), 'badge-relay');
  else if (peer.consensusStatus === 'mixed') addBadge(els.liveBadges, 'Split Sources', 'badge-warn');

  if (peer.physicsStatus === 'impossible') addBadge(els.liveBadges, 'Breaks Fiber c', 'badge-danger');
  else if (peer.physicsStatus === 'unlikely') addBadge(els.liveBadges, 'Closer Than Pin', 'badge-warn');
  else if (peer.physicsStatus === 'consistent') addBadge(els.liveBadges, 'Physics OK', 'badge-clean');

  if (peer.ptrPopCode) addBadge(els.liveBadges, `PoP: ${peer.ptrPopCode}`, 'badge-relay');
  if (peer.dualStackCheck?.status === 'match-city') addBadge(els.liveBadges, 'v4/v6 Match', 'badge-clean');
  else if (peer.dualStackCheck?.status === 'mismatch') addBadge(els.liveBadges, 'v4/v6 Split', 'badge-warn');
  if (peer.rpkiStatus === 'valid') addBadge(els.liveBadges, 'RPKI Valid', 'badge-clean');
  else if (peer.rpkiStatus === 'invalid') addBadge(els.liveBadges, 'RPKI Invalid', 'badge-danger');
  if (peer.media?.deviceVerdict?.osEstimate?.label) addBadge(els.liveBadges, peer.media.deviceVerdict.osEstimate.label, 'badge-neutral');
  if (peer.media?.deviceVerdict?.virtualCamSuspected) addBadge(els.liveBadges, `OBS/VCam ${peer.media.deviceVerdict.virtualCamScore}%`, 'badge-warn');
  if (peer.tunnelScheme) addBadge(els.liveBadges, `${peer.tunnelScheme.toUpperCase()} Decoded`, 'badge-relay');

  // Banner
  const bannerHint = [
    peer.physicsStatus === 'impossible' || peer.physicsStatus === 'unlikely' ? peer.physicsNote : '',
    peer.signalHint
  ].filter(Boolean).join(' • ');
  if (peer.signalLabel || bannerHint) {
    els.liveSignalBanner.style.display = 'flex';
    const tone =
      peer.physicsStatus === 'impossible' || (peer.vpnRiskScore ?? 0) >= 75
        ? 'danger'
        : peer.signalClass === 'mobile' ? 'mobile'
        : peer.signalClass === 'relay' ? 'relay'
        : (peer.signalClass === 'proxy' || peer.signalClass === 'hosting') ? 'warn' : '';
    els.liveSignalBanner.className = `signal-banner ${tone}`.trim();
    els.liveSignalLabel.textContent = peer.signalLabel || 'IP Geolocation';
    els.liveSignalHint.textContent = bannerHint;
  } else {
    els.liveSignalBanner.style.display = 'none';
  }

  els.liveFullLocText.textContent = peer.fullLocationText || [peer.district, peer.city, stateName, peer.postal, peer.country].filter(Boolean).join(' • ') || '-';
  if (peer.dbCitiesText) {
    els.liveDbCities.style.display = 'block';
    els.liveDbCities.textContent = `Checked: ${peer.dbCitiesText}`;
  } else if (!peer.enriched) {
    els.liveDbCities.style.display = 'block';
    els.liveDbCities.textContent = 'Verifying 14+ GeoIP, Team Cymru BGP, RIPE Atlas & Geofeed…';
  } else {
    els.liveDbCities.style.display = 'none';
  }

  const hasCoords = typeof peer.lat === 'number' && typeof peer.lon === 'number';
  if (hasCoords && !state.strictPrivacy) {
    const gMapsUrl = `https://www.google.com/maps?q=${peer.lat},${peer.lon}`;
    const satUrl = `https://www.google.com/maps/@?api=1&map_action=map&center=${peer.lat},${peer.lon}&zoom=16&basemap=satellite`;
    els.liveMapLink.href = gMapsUrl;
    els.mapOverlayLink.href = gMapsUrl;
    els.liveSatLink.href = satUrl;
    els.liveMapLink.classList.remove('disabled');
    els.liveSatLink.classList.remove('disabled');
    els.liveCoords.textContent = `${peer.lat.toFixed(6)}, ${peer.lon.toFixed(6)}`;
    els.liveCopyCoords.style.display = 'inline-block';
  } else {
    els.liveMapLink.href = '#'; els.liveSatLink.href = '#'; els.mapOverlayLink.href = '#';
    els.liveMapLink.classList.add('disabled'); els.liveSatLink.classList.add('disabled');
    els.liveCoords.textContent = hasCoords ? maskCoords(peer.lat, peer.lon) : 'Unavailable';
    els.liveCopyCoords.style.display = 'none';
  }

  updateMapView(peer);

  if (document.activeElement !== els.liveNoteInput) {
    els.liveNoteInput.value = peer.note || '';
  }

  // Details Grid
  const connLabel = [peer.connectionMode, peer.accessTech, peer.ipAssignment].filter(Boolean).join(' • ');
  els.liveConnMode.textContent = connLabel || '-';
  els.liveConnMode.title = connLabel;
  const ipDisp = state.privacyMode ? maskIp(peer.ip) : (peer.ip || '-');
  els.liveIp.textContent = peer.ipVersion ? `${ipDisp} (${peer.ipVersion})` : ipDisp;
  els.liveIsp.textContent = peer.isp || peer.org || '-';
  els.liveIsp.title = els.liveIsp.textContent;
  els.liveIspDomain.textContent = peer.ispDomain || 'Unavailable';
  els.liveAsn.textContent = [peer.asn, peer.asname || peer.asHolder].filter(Boolean).join(' • ') || '-';
  els.liveRdns.textContent = state.privacyMode ? maskRdns(peer.rdns) : (peer.rdns || 'None');
  els.liveRdns.title = state.privacyMode ? '' : (peer.rdns || '');
  els.livePtrPop.textContent = peer.ptrPopCode ? `${peer.ptrPopCode} (${peer.ptrPopCity}, ${peer.ptrPopSource || 'PTR'})` : (peer.ipmapIata ? `${peer.ipmapIata} (RIPE${peer.ipmapAnycast ? ' Anycast' : ''})` : 'None detected');
  els.liveBgpPrefix.textContent = state.strictPrivacy ? 'Masked' : ([peer.bgpPrefix, peer.rpkiStatus ? `RPKI: ${peer.rpkiStatus.toUpperCase()}` : ''].filter(Boolean).join(' • ') || 'Unavailable');
  els.liveRirAbuse.textContent = [peer.rir?.toUpperCase(), peer.allocationDate, peer.abuseContacts?.[0]].filter(Boolean).join(' • ') || 'Unavailable';
  els.liveRirAbuse.title = els.liveRirAbuse.textContent;
  els.liveWebrtc.textContent = [peer.candidateType?.toUpperCase(), peer.protocol?.toUpperCase(), peer.port ? `:${peer.port}` : '', typeof peer.rttMs === 'number' ? `${peer.rttMs} ms` : ''].filter(Boolean).join(' • ') || '-';

  els.liveConsensus.textContent = peer.consensusLabel || peer.provider || '-';
  els.liveConsensus.title = peer.dbCitiesText || '';
  els.liveCity.textContent = peer.city || 'Unavailable';
  els.liveDistrict.textContent = peer.district || 'Unavailable';
  els.liveState.textContent = stateName || 'Unavailable';
  els.livePostal.textContent = state.strictPrivacy ? 'Masked' : (peer.postal ? `${peer.postal}${peer.postalSource ? ` (${peer.postalSource})` : ''}` : 'Unavailable');
  els.liveDistance.textContent = typeof peer.distanceKm === 'number' ? formatDistanceWithBearing(peer.distanceKm, peer.bearingFromUser, state.distanceUnit, peer.distanceKm === 0) : (peer.distanceText || 'Unavailable');
  els.livePhysics.textContent = peer.physicsNote || (typeof peer.rttMs === 'number' ? `${peer.rttMs} ms RTT` : 'Waiting for RTT…');
  els.livePhysics.title = els.livePhysics.textContent;
  els.liveTime.textContent = formatLocalTime(peer.timezone, peer.utcOffset, peer.tzAbbr, !state.timeFormat24) + (peer.isDst === true ? ' • DST' : '');
  els.liveLocale.textContent = [peer.callingCode, peer.currency ? `${peer.currency}${peer.currencySymbol ? ` (${peer.currencySymbol})` : ''}` : '', peer.capital ? `Cap: ${peer.capital}` : ''].filter(Boolean).join(' • ') || 'Unavailable';
  els.liveMeta.textContent = [peer.provider, formatTimestamp(peer.timestamp, !state.timeFormat24)].filter(Boolean).join(' • ') || '-';

  // Provider comparison list
  if (Array.isArray(peer.providerBreakdown) && peer.providerBreakdown.length) {
    els.liveApiBreakdownCard.style.display = 'flex';
    els.liveApiList.replaceChildren();
    for (const item of peer.providerBreakdown) {
      const row = document.createElement('div');
      const cls = ['api-row'];
      if (item.provider === peer.provider) cls.push('active');
      if (item.isPhysicsOutlier) cls.push('pruned');
      else if (!item.inCluster && !item.isAnycastProbe) cls.push('outlier');
      row.className = cls.join(' ');
      row.title = `Weight ${item.weight} • Lineage: ${item.lineage}${item.isPhysicsOutlier ? ' • Pruned (>fiber c)' : ''}${item.isCentroid ? ' • Country centroid' : ''}`;

      const nameEl = document.createElement('span');
      nameEl.className = 'api-name';
      nameEl.textContent = item.provider;

      const cityEl = document.createElement('span');
      cityEl.className = 'api-city';
      const flags = [item.isPhysicsOutlier ? '⚠ >c' : '', item.isCentroid ? 'CTR' : '', item.isAnycastProbe ? 'ANY' : ''].filter(Boolean).join(' ');
      cityEl.textContent = `${[item.city, item.state].filter((v) => v && v !== '-').join(', ') || '-'}${flags ? ` [${flags}]` : ''}`;

      const coordEl = document.createElement('span');
      coordEl.className = 'api-coords';
      coordEl.textContent = typeof item.lat === 'number' && !state.strictPrivacy
        ? `${item.lat.toFixed(2)}, ${item.lon.toFixed(2)}${item.distToMedianKm != null ? ` (${item.distToMedianKm}k)` : ''}`
        : (item.distToMedianKm != null ? `±${item.distToMedianKm}km` : '-');

      row.appendChild(nameEl);
      row.appendChild(cityEl);
      row.appendChild(coordEl);
      row.addEventListener('click', () => pinProviderOnPeer(item));
      els.liveApiList.appendChild(row);
    }
  } else {
    els.liveApiBreakdownCard.style.display = 'none';
  }

  // Only redraw heavy HiDPI Signals Lab canvases when Signals Lab tab is actually visible
  if (document.getElementById('panel-signals')?.classList.contains('active')) {
    renderSignalsLab();
  }
}

function renderSignalsLab() {
  const peer = state.latestPeer;
  if (!peer) {
    els.signalsEmpty.style.display = 'block';
    els.signalsContent.style.display = 'none';
    return;
  }
  els.signalsEmpty.style.display = 'none';
  els.signalsContent.style.display = 'flex';
  const theme = getTheme();

  // Risk & Confidence
  drawRiskGauge(els.riskGaugeCanvas, peer.vpnRiskScore ?? 0);
  els.labRiskLabel.textContent = `${peer.vpnRiskLabel || 'Assessed'} (${peer.vpnRiskScore ?? 0}/100)`;
  els.labRiskFactors.replaceChildren();
  const factors = Array.isArray(peer.vpnRiskFactors) && peer.vpnRiskFactors.length ? peer.vpnRiskFactors : ['No anonymizer signals detected'];
  for (const f of factors) {
    addBadge(els.labRiskFactors, f, peer.vpnRiskScore >= 45 ? 'badge-warn' : 'badge-clean');
  }
  const ab = peer.accuracyBreakdown;
  els.labAccuracyBreakdown.textContent = ab
    ? `Score: agree +${ab.agreement} • lineages +${ab.lineages} (${ab.uniqueLineages} indep.) • tightness +${ab.tightness}${ab.ptrBonus ? ` • PoP +${ab.ptrBonus}` : ''}${ab.ipmapBonus ? ` • IPmap +${ab.ipmapBonus}` : ''}${ab.anycastPenalty ? ` • anycast -${ab.anycastPenalty}` : ''}${ab.physicsPenalty ? ` • physics -${ab.physicsPenalty}` : ''}${ab.centroidFilteredCount ? ` • ${ab.centroidFilteredCount} centroid(s) filtered` : ''}`
    : `Accuracy: ${peer.accuracyScore ?? '-'}% (${peer.accuracyConfidence || '-'})`;

  // RTT Distribution
  const rs = peer.rttStats;
  drawRttSparklineChart(els.rttChartCanvas, rs, theme.accent, theme.bright);
  els.rttMin.textContent = rs ? `${rs.min}` : (peer.rttMs ?? '-');
  els.rttP10.textContent = rs ? `${rs.p10}` : '-';
  els.rttMed.textContent = rs ? `${rs.median}` : '-';
  els.rttP95.textContent = rs ? `${rs.p95}` : '-';
  els.rttStd.textContent = rs ? `${rs.stddev}` : '-';
  els.labRttStability.textContent = rs ? `${rs.stability} (${rs.count} samples • baseline ${rs.baselineMs} ms)` : 'Waiting for ≥2 samples';
  els.labRttSources.textContent = [
    peer.stunMeanRttMs ? `STUN avg ${peer.stunMeanRttMs} ms` : '',
    peer.rtcpRttMs ? `RTCP min ${peer.rtcpRttMs} ms` : ''
  ].filter(Boolean).join(' • ') || 'Single source / waiting';

  // CBG Fiber Physics
  drawPhysicsConeChart(els.physicsCanvas, peer, theme.bright);
  els.labPhysicsBounds.textContent = peer.maxPhysicsKm
    ? `Real ≤${formatDistanceValue(peer.realisticMaxKm, state.distanceUnit)} • Fiber ≤${formatDistanceValue(peer.maxPhysicsKm, state.distanceUnit)} • Vac ≤${formatDistanceValue(peer.vacuumMaxKm, state.distanceUnit)}`
    : 'Awaiting RTT sample';
  els.labPhysicsExpected.textContent = peer.expectedRttLowMs != null ? `${peer.expectedRttLowMs}–${peer.expectedRttHighMs} ms (detour ${peer.detourRatio ?? '-'}×)` : '-';
  els.labFiberUtil.textContent = peer.fiberUtilizationPct != null ? `${peer.fiberUtilizationPct}% of single-mode fiber c (n=1.4682)` : '-';

  // OS / Browser / Media Forensics
  const m = peer.media || {};
  const dv = m.deviceVerdict || {};
  drawHorizontalBars(els.osBarsWrap, (dv.osEstimate?.breakdown || []).map((o) => ({ label: o.name, pct: o.pct })), theme.accent);
  els.labDeviceVerdict.textContent = dv.label ? `${dv.label}${dv.evidence?.length ? ` [${dv.evidence.join(', ')}]` : ''}` : 'Waiting for media stream';
  els.labVcamScore.textContent = typeof dv.virtualCamScore === 'number'
    ? `${dv.virtualCamScore}/100${dv.virtualCamSuspected ? ' (Suspected OBS/Virtual Cam)' : ''}${dv.virtualCamReasons?.length ? ` • ${dv.virtualCamReasons.join(', ')}` : ''}`
    : '-';
  const sdp = m.sdpFingerprint || {};
  els.labSdpEngine.textContent = [sdp.browserEngineClue, sdp.ufragLen ? `ufrag:${sdp.ufragLen}` : '', sdp.pwdLen ? `pwd:${sdp.pwdLen}` : '', sdp.extmapCount ? `${sdp.extmapCount} ext` : ''].filter(Boolean).join(' • ') || '-';
  els.labCodecs.textContent = [sdp.advertisedCodecs?.join('/'), sdp.h264ProfileDecoded].filter(Boolean).join(' • ') || '-';
  const v = m.video;
  els.labVideoDetail.textContent = v && v.width > 0
    ? [`${v.width}×${v.height} (${v.aspectRatio || ''})`, v.fps ? `${v.fps}fps` : '', formatBitrate(v.bitrateKbps), v.bpp ? `${v.bpp}bpp` : '', v.avgQp ? `QP ${v.avgQp}` : '', `${v.lossPct ?? 0}% loss`, `${v.freezeCount ?? 0} frz`].filter(Boolean).join(' • ')
    : 'No video frames';
  const a = m.audio;
  els.labAudioDetail.textContent = a
    ? [a.codec, formatBitrate(a.bitrateKbps), a.audioLevelPct != null ? `Vol ${a.audioLevelPct}%${a.speaking ? ' (Speaking)' : ''}` : '', a.mosEstimate ? `MOS ${a.mosEstimate}/4.5` : '', `${a.lossPct ?? 0}% loss`].filter(Boolean).join(' • ')
    : 'No audio';
  els.labLocalDecoder.textContent = v ? [v.localDecoderImpl || 'Standard', v.powerEfficient === true ? 'HW Efficient' : v.powerEfficient === false ? 'SW Decode' : '', v.jitterBufferMs ? `JB ${v.jitterBufferMs}ms` : ''].filter(Boolean).join(' • ') : '-';

  // Network / BGP / RDAP / Shodan
  const topo = peer.iceTopology || {};
  els.labIceTopo.textContent = topo.localType || topo.remoteType
    ? `${topo.localType || '?'} ↔ ${topo.remoteType || '?'} (${(topo.remoteProto || peer.protocol || '').toUpperCase()}${topo.relayProto ? ` via ${topo.relayProto.toUpperCase()}` : ''})${topo.iceRole ? ` • ${topo.iceRole}` : ''}`
    : (peer.relayPolicyOnly ? 'Forced TURN relay policy' : 'Unavailable');
  els.labCrypto.textContent = [topo.tlsVersion, topo.dtlsCipher, topo.srtpCipher].filter(Boolean).join(' • ') || 'Unavailable';
  els.labDualStack.textContent = peer.dualStackCheck
    ? `${peer.dualStackCheck.status.toUpperCase()} (${state.privacyMode ? maskIp(peer.dualStackCheck.altIp) : peer.dualStackCheck.altIp} → ${peer.dualStackCheck.altCity || peer.dualStackCheck.altCountryCode})`
    : 'Single address family';
  els.labAsHolder.textContent = [peer.asHolder, peer.asAnnounced === false ? '(Unannounced)' : ''].filter(Boolean).join(' ') || peer.asname || '-';
  els.labRdap.textContent = [peer.rdapNetname, peer.rdapRange, peer.rdapOrg].filter(Boolean).join(' • ') || '-';
  els.labGeofeed.textContent = peer.geofeedMatch ? `${peer.geofeedMatch.prefix} → ${peer.geofeedMatch.city || peer.geofeedMatch.countryCode}` : (peer.rdapGeofeedUrl ? 'Declared (no match)' : 'None');
  els.labPeering.textContent = [peer.peeringType, peer.peeringScope].filter(Boolean).join(' • ') || '-';
  els.labShodan.textContent = [
    peer.shodanPorts?.length ? `Ports: ${peer.shodanPorts.join(',')}` : '',
    peer.shodanTags?.length ? `Tags: ${peer.shodanTags.join(',')}` : '',
    peer.shodanVulns?.length ? `${peer.shodanVulns.length} CVE(s)` : ''
  ].filter(Boolean).join(' • ') || 'Clean / none observed';
  els.labIpv6Info.textContent = peer.ipv6Info ? `${peer.ipv6Info.type} • ${peer.ipv6Info.slash64Prefix}` : 'N/A (IPv4)';
}

function refreshProviderHealth() {
  chrome.runtime.sendMessage({ type: 'GET_PROVIDER_HEALTH' }, (res) => {
    if (!res?.ok || !els.providerHealthList) return;
    els.providerHealthList.replaceChildren();
    const list = res.providers || [];
    if (!list.length) {
      const d = document.createElement('div');
      d.className = 'bar-empty';
      d.textContent = 'Run Check My IP or match once to benchmark all providers.';
      els.providerHealthList.appendChild(d);
      return;
    }
    for (const p of list) {
      const row = document.createElement('div');
      row.className = 'health-row';
      const n = document.createElement('span'); n.className = 'health-name'; n.textContent = p.name;
      const s = document.createElement('span');
      s.className = `health-status${p.coolingDown ? ' cool' : p.fail > p.ok ? ' err' : ''}`;
      s.textContent = p.coolingDown ? `Cooldown ${p.cooldownRemainingSec}s` : (p.lastStatus || 'OK');
      const r = document.createElement('span'); r.className = 'health-num'; r.textContent = p.successRate != null ? `${p.successRate}%` : '-';
      const l = document.createElement('span'); l.className = 'health-num'; l.textContent = p.ewmaMs != null ? `${p.ewmaMs}ms` : '-';
      row.append(n, s, r, l);
      els.providerHealthList.appendChild(row);
    }
  });
}

function renderHistory() {
  const list = state.peerHistory || [];
  els.historyCount.textContent = String(list.length);
  const analytics = computeHistoryAnalytics(list);
  els.statTotal.textContent = String(analytics.total);
  els.statCountries.textContent = String(analytics.uniqueCountries);
  els.statMobile.textContent = `${analytics.mobilePct}%`;
  els.statVpn.textContent = `${analytics.vpnPct}%`;
  els.statAvgRtt.textContent = analytics.avgRttMs != null ? `${analytics.avgRttMs}` : '-';

  const theme = getTheme();
  if (analytics.topCountries.length || analytics.topIsps.length) {
    els.historyBarsWrap.style.display = 'grid';
    drawHorizontalBars(els.topCountriesBars, analytics.topCountries.map((c) => ({ label: c.code, pct: c.pct, valueText: `${c.count}` })), theme.accent);
    drawHorizontalBars(els.topIspsBars, analytics.topIsps.map((i) => ({ label: i.name, pct: i.pct, valueText: `${i.count}` })), '#60a5fa');
  } else {
    els.historyBarsWrap.style.display = 'none';
  }

  const query = (els.historySearch.value || '').trim().toLowerCase();
  let filtered = list.filter((item) => {
    if (activeFilter === 'starred' && !item.starred) return false;
    if (activeFilter === 'fixed' && (item.signalClass !== 'fixed' && item.mobile)) return false;
    if (activeFilter === 'mobile' && item.signalClass !== 'mobile' && !item.mobile) return false;
    if (activeFilter === 'vpn' && !item.proxy && (item.vpnRiskScore ?? 0) < 45) return false;
    if (activeFilter === 'verified' && item.consensusStatus !== 'verified') return false;
    if (!query) return true;
    const hay = [item.country, item.state, item.district, item.city, item.postal, item.ip, item.isp, item.org, item.asn, item.bgpPrefix, item.ptrPopCity, item.rdns, item.note]
      .filter(Boolean).join(' ').toLowerCase();
    return hay.includes(query);
  });

  const sortMode = els.historySort.value || 'newest';
  filtered = [...filtered].sort((a, b) => {
    if (sortMode === 'furthest') return (b.distanceKm ?? -1) - (a.distanceKm ?? -1);
    if (sortMode === 'closest') return (a.distanceKm ?? 999999) - (b.distanceKm ?? 999999);
    if (sortMode === 'fastest') return (a.rttMs ?? 999999) - (b.rttMs ?? 999999);
    if (sortMode === 'accuracy') return (b.accuracyScore ?? -1) - (a.accuracyScore ?? -1);
    if (sortMode === 'risk') return (b.vpnRiskScore ?? -1) - (a.vpnRiskScore ?? -1);
    return (b.timestamp || 0) - (a.timestamp || 0);
  });

  els.historyList.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-card';
    const title = document.createElement('div'); title.className = 'empty-title';
    title.textContent = list.length ? 'No matches for this filter' : 'No saved matches yet';
    const desc = document.createElement('div'); desc.className = 'empty-desc';
    desc.textContent = list.length ? 'Clear the search or switch filter chips.' : 'Video chat matches save automatically here with notes, stars & CSV/JSON export.';
    empty.append(title, desc);
    els.historyList.appendChild(empty);
    return;
  }

  for (const item of filtered) {
    const row = document.createElement('div');
    row.className = 'history-item';

    const left = document.createElement('div'); left.className = 'history-left';
    const flag = document.createElement('div'); flag.className = 'history-flag';
    flag.textContent = (item.countryCode || '-').toUpperCase();
    const info = document.createElement('div'); info.className = 'history-info';
    const loc = document.createElement('div'); loc.className = 'history-loc';
    const locText = [item.city, item.state || item.region, item.country].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i).join(', ') || 'Unknown';
    loc.textContent = `${item.starred ? '★ ' : ''}${locText}${item.proxy ? ' (VPN)' : item.mobile ? ' (SIM)' : ''}`;
    const sub = document.createElement('div'); sub.className = 'history-sub';
    const distTag = typeof item.distanceKm === 'number' ? ` • ${formatDistanceValue(item.distanceKm, state.distanceUnit)}` : '';
    const rttTag = typeof item.rttMs === 'number' ? ` • ${item.rttMs}ms` : '';
    sub.textContent = `${state.privacyMode ? maskIp(item.ip) : item.ip}${distTag}${rttTag} • ${item.isp || 'Unknown'}`;
    info.append(loc, sub);
    if (item.note) {
      const noteEl = document.createElement('div');
      noteEl.className = 'history-note';
      noteEl.textContent = `📝 ${item.note}`;
      info.appendChild(noteEl);
    }
    left.append(flag, info);

    const actions = document.createElement('div'); actions.className = 'history-actions';
    const starBtn = document.createElement('button');
    starBtn.type = 'button'; starBtn.className = 'btn-mini'; starBtn.textContent = item.starred ? '★' : '☆';
    starBtn.title = 'Star / Unstar';
    starBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      chrome.runtime.sendMessage({ type: 'TOGGLE_STAR_PEER', lookupId: item.lookupId, ip: item.ip, timestamp: item.timestamp });
    });
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button'; copyBtn.className = 'btn-mini'; copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try { await navigator.clipboard.writeText(item.ip); copyBtn.textContent = '✓'; setTimeout(() => { copyBtn.textContent = 'Copy'; }, 900); } catch (_) {}
    });
    const delBtn = document.createElement('button');
    delBtn.type = 'button'; delBtn.className = 'btn-mini'; delBtn.textContent = '×'; delBtn.title = 'Delete entry';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      chrome.runtime.sendMessage({ type: 'DELETE_HISTORY_ITEM', lookupId: item.lookupId, ip: item.ip, timestamp: item.timestamp });
    });
    actions.append(starBtn, copyBtn, delBtn);

    row.addEventListener('click', () => {
      state.latestPeer = item;
      state.viewingHistorySnapshot = true;
      lastMapKey = '';
      renderLivePeer();
      radarMap.fitBounds();
      switchTab('live');
    });

    row.append(left, actions);
    els.historyList.appendChild(row);
  }
}

function renderMutedSites() {
  els.mutedSitesList.replaceChildren();
  for (const domain of state.mutedSites || []) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'domain-chip-btn';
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

function applyPopupSize(size) {
  const w = Math.min(Math.max(320, Number(size?.width) || 410), 780);
  const h = Math.min(Math.max(360, Number(size?.height) || 520), 595);
  if (!isFullTab && window.innerWidth < 820) {
    document.documentElement.style.width = `${w}px`;
    document.documentElement.style.height = `${h}px`;
    document.body.style.width = `${w}px`;
    document.body.style.height = `${h}px`;
  }
  state.popupSize = { width: w, height: h };
  els.popupSizeVal.textContent = `${w} × ${h}`;
  els.popupWidthRange.value = String(w);
  els.popupHeightRange.value = String(h);
  els.presetBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.w) === w && Number(b.dataset.h) === h));
  radarMap.render();
}

function syncControls() {
  els.hudToggle.checked = Boolean(state.hudVisible);
  els.privacyToggle.checked = Boolean(state.privacyMode);
  els.autoUniversalToggle.checked = state.autoUniversalHud !== false;
  els.compactHudToggle.checked = Boolean(state.hudCompact);
  els.time24Toggle.checked = Boolean(state.timeFormat24);
  els.strictPrivacyToggle.checked = Boolean(state.strictPrivacy);
  els.unitBtns.forEach((b) => b.classList.toggle('active', b.dataset.unit === state.distanceUnit));
  els.providerSelect.value = VALID_PROVIDERS.includes(state.preferredProvider) ? state.preferredProvider : 'ipquery.io';
  applyTheme();
  renderMutedSites();
  applyPopupSize(state.popupSize);
  const hudW = Math.min(Math.max(236, Number(state.hudSize?.width) || 288), 460);
  const hudS = Math.min(Math.max(0.75, Number(state.hudSize?.scale) || 0.96), 1.25);
  els.hudWidthRange.value = String(hudW);
  els.hudScaleRange.value = String(Math.round(hudS * 100));
  els.hudSizeVal.textContent = `${hudW}px • ${Math.round(hudS * 100)}%`;
}

function runSelfTest() {
  els.manualStatus.className = 'status-msg';
  els.manualStatus.textContent = 'Detecting your public IP and benchmarking 14+ sources…';
  els.quickSelfTestBtn.disabled = true;
  els.emptyTestSelfBtn.disabled = true;
  openEnrichmentKeepAlive();
  chrome.runtime.sendMessage({ type: 'LOOKUP_SELF_IP' }, (res) => {
    els.quickSelfTestBtn.disabled = false;
    els.emptyTestSelfBtn.disabled = false;
    if (chrome.runtime.lastError || !res?.ok) {
      els.manualStatus.className = 'status-msg error';
      els.manualStatus.textContent = res?.error || chrome.runtime.lastError?.message || 'Self-test failed';
      return;
    }
    state.viewingHistorySnapshot = false;
    state.storedLatestPeer = res.data;
    state.latestPeer = res.data;
    lastMapKey = '';
    renderLivePeer();
    radarMap.fitBounds();
    switchTab('live');
    els.manualStatus.textContent = `Resolved your IP (${res.data.ip}) via ${res.data.provider}`;
  });
}

function downloadFile(name, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

// ---- Event Bindings ----

els.tabs.forEach((t) => t.addEventListener('click', () => switchTab(t.dataset.tab)));
els.quickSelfTestBtn.addEventListener('click', runSelfTest);
els.emptyTestSelfBtn.addEventListener('click', runSelfTest);
if (els.openFullTabBtn) {
  els.openFullTabBtn.addEventListener('click', () => {
    chrome.tabs?.create?.({ url: chrome.runtime.getURL('popup.html?fulltab=1') });
  });
}
els.returnLiveBtn.addEventListener('click', () => {
  state.viewingHistorySnapshot = false;
  state.latestPeer = state.storedLatestPeer;
  lastMapKey = '';
  renderLivePeer();
  radarMap.fitBounds();
});
els.liveMapFrame.addEventListener('load', () => {
  els.liveMapFrame.classList.add('loaded');
  els.mapPlaceholder.style.display = 'none';
});
els.liveStarBtn.addEventListener('click', () => {
  if (!state.latestPeer) return;
  chrome.runtime.sendMessage({
    type: 'TOGGLE_STAR_PEER',
    lookupId: state.latestPeer.lookupId,
    ip: state.latestPeer.ip,
    timestamp: state.latestPeer.timestamp
  });
});
els.liveNoteInput.addEventListener('input', () => {
  if (!state.latestPeer) return;
  clearTimeout(noteSaveTimer);
  const note = els.liveNoteInput.value;
  state.latestPeer.note = note;
  noteSaveTimer = setTimeout(() => {
    chrome.runtime.sendMessage({
      type: 'UPDATE_PEER_NOTE',
      lookupId: state.latestPeer.lookupId,
      ip: state.latestPeer.ip,
      timestamp: state.latestPeer.timestamp,
      note
    });
  }, 400);
});

els.mapModeBtns.forEach((b) => b.addEventListener('click', () => {
  state.mapMode = b.dataset.mapmode;
  lastMapKey = '';
  chrome.storage.local.set({ mapMode: state.mapMode });
  if (state.latestPeer) updateMapView(state.latestPeer);
}));
els.mapZoomInBtn.addEventListener('click', () => radarMap.zoomBy(1.35));
els.mapZoomOutBtn.addEventListener('click', () => radarMap.zoomBy(0.74));
els.mapFitBtn.addEventListener('click', () => radarMap.fitBounds());

els.hudToggle.addEventListener('change', () => chrome.storage.local.set({ hudVisible: els.hudToggle.checked }));
els.privacyToggle.addEventListener('change', () => chrome.storage.local.set({ privacyMode: els.privacyToggle.checked }));
els.autoUniversalToggle.addEventListener('change', () => chrome.storage.local.set({ autoUniversalHud: els.autoUniversalToggle.checked }));
els.compactHudToggle.addEventListener('change', () => chrome.storage.local.set({ hudCompact: els.compactHudToggle.checked }));
els.time24Toggle.addEventListener('change', () => chrome.storage.local.set({ timeFormat24: els.time24Toggle.checked }));
els.strictPrivacyToggle.addEventListener('change', () => chrome.storage.local.set({ strictPrivacy: els.strictPrivacyToggle.checked }));
els.providerSelect.addEventListener('change', () => chrome.storage.local.set({ preferredProvider: els.providerSelect.value }));

els.themeSwatches.forEach((b) => b.addEventListener('click', () => {
  state.themeAccent = b.dataset.theme;
  applyTheme();
  chrome.storage.local.set({ themeAccent: state.themeAccent });
  renderSignalsLab();
  renderHistory();
}));

els.unitBtns.forEach((b) => b.addEventListener('click', () => {
  state.distanceUnit = b.dataset.unit;
  chrome.storage.local.set({ distanceUnit: state.distanceUnit });
  syncControls();
  renderLivePeer();
  renderHistory();
}));

els.addMuteSiteBtn.addEventListener('click', () => {
  let raw = (els.muteSiteInput.value || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  if (!raw || !raw.includes('.')) return;
  if (!(state.mutedSites || []).includes(raw)) {
    const next = [...(state.mutedSites || []), raw];
    state.mutedSites = next;
    chrome.storage.local.set({ mutedSites: next });
    renderMutedSites();
  }
  els.muteSiteInput.value = '';
});

els.resetHealthBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'RESET_PROVIDER_HEALTH' }, refreshProviderHealth);
});

els.presetBtns.forEach((btn) => btn.addEventListener('click', () => {
  applyPopupSize({ width: Number(btn.dataset.w), height: Number(btn.dataset.h) });
  chrome.storage.local.set({ popupSize: state.popupSize });
}));
els.popupWidthRange.addEventListener('input', () => applyPopupSize({ width: Number(els.popupWidthRange.value), height: state.popupSize.height }));
els.popupWidthRange.addEventListener('change', () => chrome.storage.local.set({ popupSize: state.popupSize }));
els.popupHeightRange.addEventListener('input', () => applyPopupSize({ width: state.popupSize.width, height: Number(els.popupHeightRange.value) }));
els.popupHeightRange.addEventListener('change', () => chrome.storage.local.set({ popupSize: state.popupSize }));

const updateHudSlider = () => {
  const width = Number(els.hudWidthRange.value) || 288;
  const scale = Number(((Number(els.hudScaleRange.value) || 96) / 100).toFixed(2));
  state.hudSize = { width, scale };
  els.hudSizeVal.textContent = `${width}px • ${Math.round(scale * 100)}%`;
  chrome.storage.local.set({ hudSize: state.hudSize });
};
els.hudWidthRange.addEventListener('input', updateHudSlider);
els.hudScaleRange.addEventListener('input', updateHudSlider);

els.resetHudPosBtn.addEventListener('click', () => {
  const def = { width: 288, scale: 0.96 };
  state.hudSize = def;
  chrome.storage.local.set({ hudPosition: null, hudSize: def, hudVisible: true, hudCollapsed: false, hudCompact: false });
  syncControls();
  els.resetHudPosBtn.textContent = 'HUD Reset Complete';
  setTimeout(() => { els.resetHudPosBtn.textContent = 'Reset HUD Size & Position'; }, 1400);
});

els.popupResizeHandle.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  els.popupResizeHandle.setPointerCapture(e.pointerId);
  popupResizeState = { pointerId: e.pointerId, startX: e.screenX, startY: e.screenY, startW: state.popupSize.width, startH: state.popupSize.height };
});
els.popupResizeHandle.addEventListener('pointermove', (e) => {
  if (!popupResizeState || e.pointerId !== popupResizeState.pointerId) return;
  applyPopupSize({ width: popupResizeState.startW + (popupResizeState.startX - e.screenX), height: popupResizeState.startH + (e.screenY - popupResizeState.startY) });
});
const finishResize = (e) => {
  if (!popupResizeState || e.pointerId !== popupResizeState.pointerId) return;
  if (els.popupResizeHandle.hasPointerCapture(e.pointerId)) els.popupResizeHandle.releasePointerCapture(e.pointerId);
  popupResizeState = null;
  chrome.storage.local.set({ popupSize: state.popupSize });
};
els.popupResizeHandle.addEventListener('pointerup', finishResize);
els.popupResizeHandle.addEventListener('pointercancel', finishResize);

els.liveCopyIp.addEventListener('click', async () => {
  if (!state.latestPeer?.ip) return;
  try { await navigator.clipboard.writeText(state.latestPeer.ip); els.liveCopyIp.textContent = '✓'; setTimeout(() => { els.liveCopyIp.textContent = 'Copy'; }, 1000); } catch (_) {}
});
els.liveCopyCoords.addEventListener('click', async () => {
  if (typeof state.latestPeer?.lat !== 'number') return;
  try { await navigator.clipboard.writeText(`${state.latestPeer.lat.toFixed(6)}, ${state.latestPeer.lon.toFixed(6)}`); els.liveCopyCoords.textContent = '✓'; setTimeout(() => { els.liveCopyCoords.textContent = 'Copy'; }, 1000); } catch (_) {}
});
els.liveCopyAll.addEventListener('click', async () => {
  if (!state.latestPeer) return;
  try {
    await navigator.clipboard.writeText(buildPeerTextReport(state.latestPeer, {
      distanceUnit: state.distanceUnit, privacyMode: state.privacyMode, strictPrivacy: state.strictPrivacy
    }));
    els.liveCopyAll.textContent = 'Copied ✓';
    setTimeout(() => { els.liveCopyAll.textContent = 'Copy Info'; }, 1100);
  } catch (_) {}
});
els.liveRecheckBtn.addEventListener('click', () => {
  const ip = state.latestPeer?.ip;
  if (!ip) return;
  els.liveRecheckBtn.disabled = true; els.liveRecheckBtn.textContent = '…';
  openEnrichmentKeepAlive();
  chrome.runtime.sendMessage({ type: 'MANUAL_LOOKUP_IP', ip, pageUrl: state.latestPeer?.site || 'recheck', forceRefresh: true }, (res) => {
    els.liveRecheckBtn.disabled = false; els.liveRecheckBtn.textContent = 'Refresh';
    if (!res?.ok) {
      els.manualStatus.className = 'status-msg error';
      els.manualStatus.textContent = res?.error || 'Refresh failed';
      return;
    }
    state.viewingHistorySnapshot = false;
    state.storedLatestPeer = res.data;
    state.latestPeer = res.data;
    lastMapKey = '';
    renderLivePeer();
    els.manualStatus.textContent = `Refreshed via ${res.data.provider}`;
  });
});

els.manualLookupForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const query = (els.manualIpInput.value || '').trim();
  if (!query) return;
  els.manualStatus.className = 'status-msg';
  els.manualStatus.textContent = 'Resolving address, BGP, RIPE Atlas & physics…';
  els.manualLookupBtn.disabled = true;
  openEnrichmentKeepAlive();
  chrome.runtime.sendMessage({ type: 'MANUAL_LOOKUP_IP', ip: query, pageUrl: 'manual-test', forceRefresh: true }, (res) => {
    els.manualLookupBtn.disabled = false;
    if (chrome.runtime.lastError || !res?.ok) {
      els.manualStatus.className = 'status-msg error';
      els.manualStatus.textContent = res?.error || chrome.runtime.lastError?.message || 'Lookup failed';
      return;
    }
    state.viewingHistorySnapshot = false;
    state.storedLatestPeer = res.data;
    state.latestPeer = res.data;
    lastMapKey = '';
    renderLivePeer();
    radarMap.fitBounds();
    els.manualStatus.textContent = res.resolvedDomain
      ? `Resolved ${res.resolvedDomain} → ${res.data.ip} via ${res.data.provider}`
      : `Resolved via ${res.data.provider}`;
  });
});

els.historySearch.addEventListener('input', renderHistory);
els.historySort.addEventListener('change', renderHistory);
els.historyFilterBtns.forEach((b) => b.addEventListener('click', () => {
  activeFilter = b.dataset.filter;
  els.historyFilterBtns.forEach((x) => x.classList.toggle('active', x === b));
  renderHistory();
}));
els.exportJsonBtn.addEventListener('click', () => {
  downloadFile(`peerpulse-history-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state.peerHistory || [], null, 2), 'application/json');
});
els.exportCsvBtn.addEventListener('click', () => {
  downloadFile(`peerpulse-history-${new Date().toISOString().slice(0, 10)}.csv`, exportHistoryToCsv(state.peerHistory || []), 'text/csv;charset=utf-8');
});
els.exportMdBtn.addEventListener('click', async () => {
  if (!state.latestPeer) return;
  try {
    await navigator.clipboard.writeText(buildPeerMarkdownReport(state.latestPeer));
    els.exportMdBtn.textContent = '✓';
    setTimeout(() => { els.exportMdBtn.textContent = 'MD'; }, 1000);
  } catch (_) {}
});
els.clearHistoryBtn.addEventListener('click', () => {
  state.viewingHistorySnapshot = false;
  chrome.storage.local.set({ peerHistory: [], latestPeer: null });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  let controlsChanged = false;
  const controlKeys = [
    'hudVisible', 'hudCompact', 'privacyMode', 'strictPrivacy', 'autoUniversalHud',
    'mutedSites', 'preferredProvider', 'popupSize', 'hudSize', 'themeAccent',
    'distanceUnit', 'timeFormat24', 'mapMode'
  ];
  for (const k of controlKeys) {
    if (changes[k]) {
      state[k] = changes[k].newValue;
      controlsChanged = true;
    }
  }
  if (controlsChanged) syncControls();
  if (changes.liveSession) { state.liveSession = changes.liveSession.newValue || null; renderSessionStrip(); }
  if (changes.latestPeer) {
    state.storedLatestPeer = changes.latestPeer.newValue || null;
    if (!state.viewingHistorySnapshot) {
      state.latestPeer = state.storedLatestPeer;
      renderLivePeer();
    }
  } else if (changes.privacyMode || changes.strictPrivacy || changes.distanceUnit || changes.timeFormat24 || changes.mapMode) {
    if (state.latestPeer) renderLivePeer();
  }
  if (changes.peerHistory || changes.privacyMode || changes.distanceUnit) {
    if (changes.peerHistory) state.peerHistory = changes.peerHistory.newValue || [];
    renderHistory();
  }
});

// Live ticking peer local clock every second
setInterval(() => {
  const peer = state.latestPeer;
  if (peer?.timezone && els.liveTime) {
    els.liveTime.textContent = formatLocalTime(peer.timezone, peer.utcOffset, peer.tzAbbr, !state.timeFormat24) + (peer.isDst === true ? ' • DST' : '');
  }
}, 1000);

window.addEventListener('resize', () => {
  if (state.latestPeer && state.mapMode === 'radar') radarMap.render();
  if (document.getElementById('panel-signals')?.classList.contains('active')) renderSignalsLab();
});

// Initial load
chrome.storage.local.get(
  [
    'latestPeer', 'peerHistory', 'liveSession', 'hudVisible', 'hudCompact',
    'privacyMode', 'strictPrivacy', 'autoUniversalHud', 'mutedSites',
    'preferredProvider', 'popupSize', 'hudSize', 'themeAccent', 'distanceUnit',
    'timeFormat24', 'mapMode'
  ],
  (stored) => {
    state = {
      ...state,
      latestPeer: stored.latestPeer || null,
      storedLatestPeer: stored.latestPeer || null,
      peerHistory: Array.isArray(stored.peerHistory) ? stored.peerHistory : [],
      liveSession: stored.liveSession || null,
      hudVisible: typeof stored.hudVisible === 'boolean' ? stored.hudVisible : true,
      hudCompact: Boolean(stored.hudCompact),
      privacyMode: Boolean(stored.privacyMode),
      strictPrivacy: Boolean(stored.strictPrivacy),
      autoUniversalHud: stored.autoUniversalHud !== false,
      mutedSites: Array.isArray(stored.mutedSites) ? stored.mutedSites : [],
      preferredProvider: stored.preferredProvider || 'ipquery.io',
      themeAccent: stored.themeAccent || 'emerald',
      distanceUnit: stored.distanceUnit === 'mi' ? 'mi' : 'km',
      timeFormat24: Boolean(stored.timeFormat24),
      mapMode: stored.mapMode || 'radar',
      popupSize: stored.popupSize || { width: 410, height: 520 },
      hudSize: stored.hudSize || { width: 288, scale: 0.96 }
    };
    syncControls();
    renderSessionStrip();
    renderLivePeer();
    if (state.latestPeer) radarMap.fitBounds();
    renderHistory();
  }
);
