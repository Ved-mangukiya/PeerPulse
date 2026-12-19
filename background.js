/*!
 * PeerPulse v4.0.1 - MV3 Service Worker Reactive DAG Orchestrator (ES Module)
 * Zero sources dropped, zero duplicate fetches, instant first paint + progressive Wave A/B commits.
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

import {
  normalizeIp,
  isValidPublicIpSyntax,
  parseManualInput,
  analyzeIpv6Characteristics
} from './lib/ip-math.js';
import {
  isValidCoord,
  vincentyInverse,
  bearingToCardinal,
  computeRttStats,
  verifyDistanceWithRtt
} from './lib/geodesy.js';
import { formatDistanceWithBearing } from './lib/formatters.js';
import { classifySignal, analyzeRdnsAndIsp } from './lib/network-intel.js';
import {
  computeSpatialConsensus,
  buildFullLocationText,
  normalizeTextKey
} from './lib/consensus-engine.js';
import {
  DEFAULT_ORDER,
  PROVIDERS,
  healthRegistry,
  queryProviderSafe,
  queryDbIp,
  queryIpGuide,
  queryGeoIpLookupIo,
  queryRipeMaxMind,
  queryRipeIpmap,
  queryTeamCymruDoh,
  queryRipeNetworkInfo,
  queryRipeAsOverview,
  queryRipeAbuseContact,
  queryRipeRirGeo,
  queryRdap,
  queryRdapGeofeed,
  queryPeeringDb,
  queryDohPtr,
  resolveDomainToIp,
  queryRipeRpki,
  queryShodanInternetDb,
  queryNominatimReverse,
  querySelfIpAnyProvider
} from './lib/geo-providers.js';

const AUTHOR_META = Object.freeze({
  brand: 'PeerPulse',
  version: '4.0.1',
  author: 'Ved Mangukiya',
  email: 'vedmangukiya05@gmail.com',
  github: 'https://github.com/Ved-mangukiya',
  license: 'All Rights Reserved (c) 2026 Ved Mangukiya'
});

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_HISTORY_ITEMS = 250;
const MAX_SESSION_CACHE_ITEMS = 180;
const MAX_MEM_CACHE_ITEMS = 220;
const EVICT_EVERY_N_WRITES = 15;
const WAVE_A_SOFT_WAIT_MS = 1050;
const WAVE_A_TARGET_GEO_COUNT = 5;

const memCache = new Map();
const inflightDags = new Map();
let cacheWritesSinceEvict = 0;

// Serializes read-modify-write updates on chrome.storage.local to eliminate race conditions
let storageLockChain = Promise.resolve();
function withStorageLock(task) {
  const next = storageLockChain.then(task, task);
  storageLockChain = next.catch(() => {});
  return next;
}

async function getSessionCached(key) {
  const mem = memCache.get(key);
  if (mem && Date.now() - mem.savedAt < CACHE_TTL_MS) {
    memCache.delete(key);
    memCache.set(key, mem);
    return mem.data;
  }
  try {
    if (chrome.storage?.session) {
      const res = await chrome.storage.session.get(key);
      const entry = res?.[key];
      if (entry && Date.now() - entry.savedAt < CACHE_TTL_MS) {
        memCache.set(key, entry);
        return entry.data;
      }
    }
  } catch (_) {}
  return null;
}

async function setSessionCached(key, data) {
  const now = Date.now();
  const entry = { savedAt: now, data };
  if (memCache.has(key)) memCache.delete(key);
  memCache.set(key, entry);
  while (memCache.size > MAX_MEM_CACHE_ITEMS) {
    memCache.delete(memCache.keys().next().value);
  }
  try {
    if (chrome.storage?.session) {
      await chrome.storage.session.set({ [key]: entry });
      cacheWritesSinceEvict += 1;
      // Only run full-table eviction every N writes instead of every cache write!
      if (cacheWritesSinceEvict >= EVICT_EVERY_N_WRITES) {
        cacheWritesSinceEvict = 0;
        const all = await chrome.storage.session.get(null);
        const geoEntries = Object.entries(all).filter(([k]) => /^(geo_v[34]_|gftbl_|shodan_|nom_|pdb_|rpki_|asov_|abuse_)/.test(k));
        const toRemove = [];
        const active = [];
        for (const [k, val] of geoEntries) {
          if (!val || typeof val.savedAt !== 'number' || now - val.savedAt >= CACHE_TTL_MS) {
            toRemove.push(k);
          } else {
            active.push([k, val.savedAt]);
          }
        }
        if (active.length > MAX_SESSION_CACHE_ITEMS) {
          active.sort((a, b) => a[1] - b[1]);
          for (let i = 0; i < active.length - MAX_SESSION_CACHE_ITEMS; i++) {
            toRemove.push(active[i][0]);
          }
        }
        if (toRemove.length) await chrome.storage.session.remove(toRemove);
      }
    }
  } catch (_) {}
}

async function getSelfCoords(force = false) {
  if (!force) {
    const cached = await getSessionCached('self_coords');
    if (cached && isValidCoord(cached.lat, cached.lon)) return cached;
  }
  try {
    const d = await querySelfIpAnyProvider();
    if (d && isValidCoord(d.lat, d.lon)) {
      const coords = {
        ip: d.ip,
        lat: d.lat,
        lon: d.lon,
        city: d.city || '',
        countryCode: d.countryCode || '',
        isp: d.isp || ''
      };
      await setSessionCached('self_coords', coords);
      return coords;
    }
  } catch (_) {}
  return null;
}

async function getSettingsSnapshot() {
  const res = await chrome.storage.local.get(['preferredProvider', 'distanceUnit']);
  return {
    preferredProvider: res.preferredProvider && PROVIDERS[res.preferredProvider] ? res.preferredProvider : DEFAULT_ORDER[0],
    distanceUnit: res.distanceUnit === 'mi' ? 'mi' : 'km'
  };
}

async function getProviderOrder() {
  const { preferredProvider } = await getSettingsSnapshot();
  await healthRegistry.ensureLoaded();
  const rest = DEFAULT_ORDER.filter((name) => name !== preferredProvider);
  const healthy = rest
    .filter((n) => healthRegistry.isHealthy(n))
    .sort((a, b) => (healthRegistry.stats.get(a)?.ewmaMs ?? 9999) - (healthRegistry.stats.get(b)?.ewmaMs ?? 9999));
  const cooled = rest.filter((n) => !healthRegistry.isHealthy(n));
  return [preferredProvider, ...healthy, ...cooled];
}

function attachDistanceAndPhysics(record, selfCoords, distanceUnit = 'km') {
  const updated = { ...record };

  if (selfCoords && isValidCoord(updated.lat, updated.lon) && isValidCoord(selfCoords.lat, selfCoords.lon)) {
    updated.selfCoords = {
      lat: selfCoords.lat,
      lon: selfCoords.lon,
      city: selfCoords.city || '',
      countryCode: selfCoords.countryCode || ''
    };
    if (updated.ip && selfCoords.ip && updated.ip === selfCoords.ip) {
      updated.distanceKm = 0;
      updated.bearingDeg = 0;
      updated.bearingFromUser = '';
      updated.distanceMethod = 'exact-self';
      updated.distanceText = 'Your current IP';
    } else {
      const geo = vincentyInverse(selfCoords.lat, selfCoords.lon, updated.lat, updated.lon);
      if (Number.isFinite(geo.meters)) {
        const km = Math.round((geo.meters / 1000) * 10) / 10;
        const bearing = bearingToCardinal(geo.bearingDeg);
        updated.distanceKm = km;
        updated.bearingDeg = Math.round(geo.bearingDeg * 10) / 10;
        updated.bearingFromUser = bearing;
        updated.distanceMethod = geo.method;
        updated.distanceText = formatDistanceWithBearing(km, bearing, distanceUnit, false);
      }
    }
  }

  const rttStats = updated.rttStats || (Array.isArray(updated.rttSamples) ? computeRttStats(updated.rttSamples) : null);
  if (rttStats) updated.rttStats = rttStats;

  const hints = analyzeRdnsAndIsp(updated);
  const physics = verifyDistanceWithRtt(updated.distanceKm, updated.rttMs, hints.accessTech, rttStats);
  updated.physicsStatus = physics.physicsStatus;
  updated.effectiveRttMs = physics.effectiveRttMs;
  updated.maxPhysicsKm = physics.maxPhysicsKm;
  updated.realisticMaxKm = physics.realisticMaxKm;
  updated.vacuumMaxKm = physics.vacuumMaxKm;
  updated.expectedRttLowMs = physics.expectedRttLowMs;
  updated.expectedRttHighMs = physics.expectedRttHighMs;
  updated.fiberUtilizationPct = physics.fiberUtilizationPct;
  updated.detourRatio = physics.detourRatio;
  updated.physicsNote = physics.physicsNote;
  updated.vpnDetourScore = physics.vpnDetourScore ?? null;
  updated.vpnDetourLabel = physics.vpnDetourLabel || '';
  return updated;
}

function applySignalAndMeta(base, messageMeta) {
  const rec = {
    ...base,
    lookupId: messageMeta.lookupId || base.lookupId,
    pcId: messageMeta.pcId ?? base.pcId ?? null,
    candidateType: messageMeta.candidateType ?? base.candidateType,
    protocol: messageMeta.protocol ?? base.protocol,
    port: messageMeta.port ?? base.port,
    tcpType: messageMeta.tcpType ?? base.tcpType ?? '',
    tunnelScheme: messageMeta.tunnelScheme ?? base.tunnelScheme ?? '',
    relayPolicyOnly: Boolean(messageMeta.relayPolicyOnly ?? base.relayPolicyOnly),
    altIps: Array.isArray(messageMeta.altIps) ? messageMeta.altIps : (base.altIps || []),
    relayIpsSeen: Array.isArray(messageMeta.relayIpsSeen) ? messageMeta.relayIpsSeen : (base.relayIpsSeen || []),
    iceTopology: messageMeta.iceTopology || base.iceTopology || null,
    nominated: typeof messageMeta.nominated === 'boolean' ? messageMeta.nominated : Boolean(base.nominated),
    rttMs: typeof messageMeta.rttMs === 'number' && messageMeta.rttMs > 0 ? Math.round(messageMeta.rttMs * 10) / 10 : (base.rttMs ?? null),
    rttSampleCount: messageMeta.rttSampleCount ?? base.rttSampleCount ?? 0,
    rttStats: messageMeta.rttStats || base.rttStats || null,
    stunMeanRttMs: messageMeta.stunMeanRttMs ?? base.stunMeanRttMs ?? null,
    rtcpRttMs: messageMeta.rtcpRttMs ?? base.rtcpRttMs ?? null,
    site: messageMeta.site || base.site,
    timestamp: messageMeta.timestamp || base.timestamp
  };
  if (rec.ipVersion === 'IPv6' && !rec.ipv6Info) {
    rec.ipv6Info = analyzeIpv6Characteristics(rec.ip);
  }
  const signal = classifySignal(rec);
  rec.signalClass = signal.signalClass;
  rec.connectionMode = signal.connectionMode;
  rec.connectionShort = signal.connectionShort;
  rec.ipAssignment = signal.ipAssignment;
  rec.accessTech = signal.accessTech || '';
  rec.isSatellite = signal.isSatellite;
  rec.signalLabel = signal.signalLabel;
  rec.signalHint = signal.signalHint;
  rec.ptrPopCode = signal.ptrPopCode;
  rec.ptrPopCity = signal.ptrPopCity;
  rec.ptrPopCountry = signal.ptrPopCountry;
  rec.ptrPopLat = signal.ptrPopLat;
  rec.ptrPopLon = signal.ptrPopLon;
  rec.ptrPopSource = signal.ptrPopSource;
  rec.ptrPopConfidence = signal.ptrPopConfidence;
  rec.vpnRiskScore = signal.vpnRiskScore;
  rec.vpnRiskLabel = signal.vpnRiskLabel;
  rec.vpnRiskTier = signal.vpnRiskTier;
  rec.vpnRiskFactors = signal.vpnRiskFactors;
  return rec;
}

function matchesPeerTarget(candidate, target) {
  if (!candidate || !target) return false;
  if (candidate.lookupId && target.lookupId && candidate.lookupId === target.lookupId) return true;
  if (candidate.ip !== target.ip) return false;
  if (candidate.pcId && target.pcId && candidate.pcId === target.pcId) return true;
  return candidate.timestamp === target.timestamp;
}

function stripSessionFields(geoObj) {
  const copy = { ...geoObj };
  delete copy.media;
  delete copy.rttMs;
  delete copy.rttSampleCount;
  delete copy.rttStats;
  delete copy.stunMeanRttMs;
  delete copy.rtcpRttMs;
  delete copy.iceTopology;
  delete copy.candidateType;
  delete copy.protocol;
  delete copy.port;
  delete copy.nominated;
  delete copy.pcId;
  delete copy.lookupId;
  delete copy.distanceKm;
  delete copy.distanceText;
  delete copy.bearingDeg;
  delete copy.bearingFromUser;
  delete copy.selfCoords;
  delete copy.physicsStatus;
  delete copy.physicsNote;
  delete copy.effectiveRttMs;
  delete copy.maxPhysicsKm;
  delete copy.realisticMaxKm;
  delete copy.vacuumMaxKm;
  delete copy.expectedRttLowMs;
  delete copy.expectedRttHighMs;
  delete copy.fiberUtilizationPct;
  delete copy.detourRatio;
  delete copy.vpnDetourScore;
  delete copy.vpnDetourLabel;
  delete copy.starred;
  delete copy.note;
  return copy;
}

async function savePeerRecord(record, saveHistory = true) {
  return withStorageLock(async () => {
    const { peerHistory = [] } = await chrome.storage.local.get(['peerHistory']);
    const updates = { latestPeer: record };

    if (saveHistory) {
      const updated = [...peerHistory];
      const newest = updated[0];
      const isRecentSameIp =
        newest &&
        newest.ip === record.ip &&
        Math.abs(record.timestamp - newest.timestamp) < 60 * 1000;
      if (isRecentSameIp) {
        updated[0] = {
          ...newest,
          ...record,
          starred: Boolean(newest.starred),
          note: newest.note || ''
        };
      } else {
        updated.unshift({ ...record, starred: false, note: '' });
      }
      updates.peerHistory = updated.slice(0, MAX_HISTORY_ITEMS);
    }

    await chrome.storage.local.set(updates);
    return record;
  });
}

async function commitPeerUpdate(targetRecord, consensusGeo, selfCoords, saveHistory, enrichedFlag) {
  const { distanceUnit } = await getSettingsSnapshot();
  return withStorageLock(async () => {
    const { latestPeer, peerHistory = [] } = await chrome.storage.local.get(['latestPeer', 'peerHistory']);
    const isLatestMatch = matchesPeerTarget(latestPeer, targetRecord);

    const latestRtt = isLatestMatch && typeof latestPeer?.rttMs === 'number' ? latestPeer.rttMs : targetRecord.rttMs;
    const latestSamples = isLatestMatch && latestPeer?.rttSampleCount ? latestPeer.rttSampleCount : targetRecord.rttSampleCount;
    const latestRttStats = isLatestMatch && latestPeer?.rttStats ? latestPeer.rttStats : targetRecord.rttStats;
    const latestMedia = isLatestMatch && latestPeer?.media ? latestPeer.media : (targetRecord.media || null);
    const latestTopo = isLatestMatch && latestPeer?.iceTopology ? latestPeer.iceTopology : targetRecord.iceTopology;

    const withSession = attachDistanceAndPhysics(
      {
        ...consensusGeo,
        enriched: enrichedFlag,
        rttMs: latestRtt,
        rttSampleCount: latestSamples,
        rttStats: latestRttStats,
        media: latestMedia,
        iceTopology: latestTopo
      },
      selfCoords,
      distanceUnit
    );

    const finalRecord = applySignalAndMeta(withSession, {
      ...targetRecord,
      rttMs: latestRtt,
      rttSampleCount: latestSamples,
      rttStats: latestRttStats,
      iceTopology: latestTopo
    });
    if (latestMedia) finalRecord.media = latestMedia;

    const updates = {};
    if (isLatestMatch) {
      updates.latestPeer = {
        ...finalRecord,
        starred: Boolean(latestPeer?.starred),
        note: latestPeer?.note || ''
      };
    }

    if (saveHistory && peerHistory.length) {
      const idx = peerHistory.findIndex((item) => matchesPeerTarget(item, targetRecord));
      if (idx !== -1) {
        const prev = peerHistory[idx];
        const nextHist = [...peerHistory];
        nextHist[idx] = {
          ...finalRecord,
          starred: Boolean(prev?.starred),
          note: prev?.note || ''
        };
        updates.peerHistory = nextHist;
      }
    }

    if (Object.keys(updates).length) await chrome.storage.local.set(updates);
    return finalRecord;
  });
}

/**
 * Zero-Duplicate Reactive DAG Lookup:
 *   - Fires ALL 14 GeoIP + 11 authoritative BGP/RIPE/RDAP/OSINT fetches simultaneously at t = 0 ms!
 *   - Returns Beat 0 (first paint) on the VERY FIRST GeoIP responder (~450-600ms cold, <10ms cached).
 *   - Commits Beat 1 (Wave A multi-source consensus + Cymru BGP + PTR) as soon as >=5 GeoIP settle OR 1050ms.
 *   - Commits Beat 2 (Wave B 100% complete with RIPE IPmap, RDAP/WHOIS, Geofeed LPM, PeeringDB, Abuse, Nominatim, Shodan).
 */
async function runReactiveLookup(ip, messageMeta, options = {}) {
  const { saveHistory = true, forceRefresh = false, seedProvider = null } = options;
  await healthRegistry.ensureLoaded();
  const preferredOrder = await getProviderOrder();
  const preferredPrimary = preferredOrder[0];
  const cacheKey = `geo_v4_ip_${ip}`;
  const cachedSelf = await getSessionCached('self_coords');

  // Instant <10ms path when pure IP intelligence is already cached
  if (!forceRefresh) {
    const cached = await getSessionCached(cacheKey);
    if (cached && cached.enriched) {
      const { distanceUnit } = await getSettingsSnapshot();
      const withDist = attachDistanceAndPhysics({ ...cached, rttMs: messageMeta.rttMs, rttStats: messageMeta.rttStats }, cachedSelf, distanceUnit);
      const rec = applySignalAndMeta(withDist, messageMeta);
      const saved = await savePeerRecord(rec, saveHistory);
      return saved;
    }
  }

  // Deduplicate simultaneous identical lookups
  const existingDag = !forceRefresh ? inflightDags.get(ip) : null;
  if (existingDag) {
    const firstGeo = await existingDag.firstPaint;
    const { distanceUnit } = await getSettingsSnapshot();
    const withDist = attachDistanceAndPhysics({ ...firstGeo, rttMs: messageMeta.rttMs, rttStats: messageMeta.rttStats }, cachedSelf, distanceUnit);
    const rec = applySignalAndMeta(withDist, messageMeta);
    return await savePeerRecord(rec, saveHistory);
  }

  const altIp = (messageMeta.altIps || []).find((a) => a && a !== ip && isValidPublicIpSyntax(a)) || '';

  // Shared mutable collector for reactive sub-chains (ZERO duplicate HTTP calls!)
  const geoResults = [];
  const geoByName = new Map();
  if (seedProvider && seedProvider.provider && seedProvider.ip === ip) {
    geoResults.push(seedProvider);
    geoByName.set(seedProvider.provider, seedProvider);
  }

  let cymruRes = null;
  let ripeNetInfo = null;
  let rdapInfo = null;
  let abuseRes = null;
  let rirGeoRes = null;
  let dohPtr = '';
  let shodanRes = null;
  let selfCoordsRes = cachedSelf;
  let altGeoRes = null;
  let asovRes = null;
  let pdbRes = null;
  let rpkiStatus = '';
  let geofeedMatch = null;
  let nomRes = null;

  let asnTriggered = false;
  let rpkiTriggered = false;
  let geofeedTriggered = false;
  let nomTriggered = false;
  let asovPromise = null;
  let pdbPromise = null;
  let rpkiPromise = null;
  let geofeedPromise = null;
  let nomPromise = null;

  const maybeStartAsnJobs = (asnStr) => {
    if (!asnStr || asnTriggered) return;
    asnTriggered = true;
    asovPromise = queryRipeAsOverview(asnStr, getSessionCached, setSessionCached).then((r) => { asovRes = r; return r; });
    pdbPromise = queryPeeringDb(asnStr, getSessionCached, setSessionCached).then((r) => { pdbRes = r; return r; });
    maybeStartRpki(asnStr, cymruRes?.bgpPrefix || ripeNetInfo?.bgpPrefix || '');
  };

  const maybeStartRpki = (asnStr, prefix) => {
    if (!asnStr || !prefix || rpkiTriggered) return;
    rpkiTriggered = true;
    rpkiPromise = queryRipeRpki(asnStr, prefix, getSessionCached, setSessionCached).then((r) => { rpkiStatus = r; return r; });
  };

  const maybeStartGeofeed = (url) => {
    if (!url || geofeedTriggered) return;
    geofeedTriggered = true;
    geofeedPromise = queryRdapGeofeed(url, ip, getSessionCached, setSessionCached).then((r) => { geofeedMatch = r; return r; });
  };

  const maybeStartNominatim = (lat, lon, isAnycast) => {
    if (nomTriggered || isAnycast || !isValidCoord(lat, lon)) return;
    nomTriggered = true;
    nomPromise = queryNominatimReverse(lat, lon, getSessionCached, setSessionCached).then((r) => { nomRes = r; return r; });
  };

  // Beat 0 resolver (resolves on the VERY FIRST GeoIP hit!)
  let resolveFirstPaint;
  let rejectFirstPaint;
  let firstPainted = Boolean(seedProvider && seedProvider.ip === ip);
  const firstPaintPromise = firstPainted
    ? Promise.resolve(seedProvider)
    : new Promise((res, rej) => { resolveFirstPaint = res; rejectFirstPaint = rej; });

  // Wave A resolver (resolves when >=5 GeoIP finish OR soft timer after first paint)
  let resolveWaveA;
  let waveAResolved = false;
  let waveATimer = null;
  const waveAPromise = new Promise((res) => { resolveWaveA = res; });
  const triggerWaveA = () => {
    if (waveAResolved) return;
    waveAResolved = true;
    if (waveATimer) { clearTimeout(waveATimer); waveATimer = null; }
    resolveWaveA();
  };
  const armWaveATimer = () => {
    if (waveATimer || waveAResolved) return;
    waveATimer = setTimeout(triggerWaveA, WAVE_A_SOFT_WAIT_MS);
  };
  if (firstPainted) armWaveATimer();

  const recordGeo = (r) => {
    if (!r || !r.provider || geoByName.has(r.provider)) return;
    geoByName.set(r.provider, r);
    geoResults.push(r);
    if (r.asn) maybeStartAsnJobs(r.asn);
    if (r.bgpPrefix && (r.asn || cymruRes?.asn)) maybeStartRpki(r.asn || cymruRes?.asn, r.bgpPrefix);
    if (!firstPainted) {
      firstPainted = true;
      resolveFirstPaint(r);
      armWaveATimer();
    }
    if (geoResults.length >= WAVE_A_TARGET_GEO_COUNT) triggerWaveA();
  };

  // ---- t = 0 ms: Launch ALL 14 GeoIP + ALL IP-keyed authoritative sources simultaneously ----
  const primaryPromises = preferredOrder
    .filter((name) => !geoByName.has(name))
    .map((name) => queryProviderSafe(name, ip).then((r) => { if (r) recordGeo(r); return r; }));

  const secondaryGeoPromises = [
    queryDbIp(ip).then((r) => { if (r) recordGeo(r); return r; }),
    queryIpGuide(ip).then((r) => { if (r) recordGeo(r); return r; }),
    queryGeoIpLookupIo(ip).then((r) => { if (r) recordGeo(r); return r; }),
    queryRipeMaxMind(ip).then((r) => { if (r) recordGeo(r); return r; }),
    queryRipeIpmap(ip).then((r) => { if (r) recordGeo(r); return r; })
  ];

  const cymruPromise = queryTeamCymruDoh(ip).then((r) => {
    cymruRes = r;
    if (r?.asn) maybeStartAsnJobs(r.asn);
    if (r?.asn && r?.bgpPrefix) maybeStartRpki(r.asn, r.bgpPrefix);
    return r;
  });

  const netinfoPromise = queryRipeNetworkInfo(ip).then((r) => {
    ripeNetInfo = r;
    const asn = r?.bgpAsns?.[0] || cymruRes?.asn || '';
    if (asn) maybeStartAsnJobs(asn);
    if (asn && r?.bgpPrefix) maybeStartRpki(asn, r.bgpPrefix);
    return r;
  });

  const rdapPromise = queryRdap(ip).then((r) => {
    rdapInfo = r;
    if (r?.rdapGeofeedUrl) maybeStartGeofeed(r.rdapGeofeedUrl);
    return r;
  });

  const abusePromise = queryRipeAbuseContact(ip, getSessionCached, setSessionCached).then((r) => { abuseRes = r; return r; });
  const rirGeoPromise = queryRipeRirGeo(ip).then((r) => { rirGeoRes = r; return r; });
  const ptrPromise = queryDohPtr(ip).then((r) => { dohPtr = r || ''; return dohPtr; });
  const shodanPromise = queryShodanInternetDb(ip, getSessionCached, setSessionCached).then((r) => { shodanRes = r; return r; });
  const selfPromise = cachedSelf ? Promise.resolve(cachedSelf) : getSelfCoords(false).then((r) => { selfCoordsRes = r; return r; });
  const altPromise = altIp ? queryProviderSafe('ipwho.is', altIp).then((r) => { altGeoRes = r; return r; }) : Promise.resolve(null);

  const allGeoSettled = Promise.allSettled([...primaryPromises, ...secondaryGeoPromises]).then(() => {
    triggerWaveA();
    if (!firstPainted) {
      rejectFirstPaint(new Error('All 14 geolocation sources failed or timed out'));
    }
  });

  inflightDags.set(ip, { firstPaint: firstPaintPromise });

  const buildConsensusSnapshot = (isFinal, liveRttForPruning) => {
    const primaryObj = geoByName.get(preferredPrimary) || geoResults[0];
    const resolvedRdns = geoResults.find((r) => r.rdns)?.rdns || dohPtr || '';
    const hintedCountry = cymruRes?.rirCountry || rirGeoRes?.rirCountry || primaryObj?.countryCode || '';
    const ptrHint = analyzeRdnsAndIsp({ rdns: resolvedRdns, countryCode: hintedCountry });
    const isCellular = geoResults.some((r) => r.mobile === true) || ptrHint.inferredMobile;
    const isAnycast = geoResults.some((r) => r.anycast === true || r.ipmapAnycast === true);
    const dynamicClusterKm = isCellular ? 180 : 28;

    const geo = computeSpatialConsensus(
      primaryObj,
      geoResults,
      {
        ptrPopCity: ptrHint.ptrPopCity,
        selfCoords: selfCoordsRes,
        rttMs: liveRttForPruning,
        isAnycast
      },
      dynamicClusterKm
    );

    if (!geo.rdns && resolvedRdns) geo.rdns = resolvedRdns;
    if (cymruRes) {
      geo.bgpPrefix = cymruRes.bgpPrefix || geo.bgpPrefix || '';
      if (cymruRes.asn) geo.asn = geo.asn || cymruRes.asn;
      geo.rir = cymruRes.rir || geo.rir || '';
      geo.allocationDate = cymruRes.allocationDate || '';
      geo.rirCountry = cymruRes.rirCountry || '';
    }
    if (ripeNetInfo) {
      geo.bgpPrefix = geo.bgpPrefix || ripeNetInfo.bgpPrefix || '';
      if (!geo.asn && ripeNetInfo.bgpAsns?.length) geo.asn = ripeNetInfo.bgpAsns[0];
    }
    if (rirGeoRes?.rirCountry && !geo.rirCountry) geo.rirCountry = rirGeoRes.rirCountry;
    if (abuseRes) {
      geo.abuseContacts = abuseRes.abuseContacts || [];
      if (!geo.rir && abuseRes.authoritativeRir) geo.rir = abuseRes.authoritativeRir;
    }
    if (altGeoRes && altIp) {
      const sameCountry = altGeoRes.countryCode && geo.countryCode && altGeoRes.countryCode === geo.countryCode;
      const sameCity = altGeoRes.city && geo.city && normalizeTextKey(altGeoRes.city) === normalizeTextKey(geo.city);
      geo.dualStackCheck = {
        altIp,
        altCity: altGeoRes.city || '',
        altCountryCode: altGeoRes.countryCode || '',
        status: sameCity ? 'match-city' : sameCountry ? 'match-country' : 'mismatch'
      };
    }
    if (rpkiStatus) geo.rpkiStatus = rpkiStatus;
    if (asovRes) {
      geo.asHolder = asovRes.holder || '';
      geo.asAnnounced = asovRes.announced;
      if (!geo.asname && asovRes.holder) geo.asname = asovRes.holder;
    }
    if (rdapInfo) {
      geo.rdapNetname = rdapInfo.rdapNetname || '';
      geo.rdapRange = rdapInfo.rdapRange || '';
      geo.rdapOrg = rdapInfo.rdapOrg || '';
      geo.rdapGeofeedUrl = rdapInfo.rdapGeofeedUrl || '';
    }
    if (geofeedMatch) {
      geo.geofeedMatch = geofeedMatch;
      if (geofeedMatch.city) geo.city = geofeedMatch.city;
      if (geofeedMatch.region) geo.state = geofeedMatch.region;
      if (geofeedMatch.postal) { geo.postal = geofeedMatch.postal; geo.postalSource = 'isp-geofeed'; }
      if (geofeedMatch.countryCode) geo.countryCode = geofeedMatch.countryCode;
    }
    if (shodanRes) {
      geo.shodanPorts = shodanRes.shodanPorts;
      geo.shodanCpes = shodanRes.shodanCpes;
      geo.shodanTags = shodanRes.shodanTags;
      geo.shodanVulns = shodanRes.shodanVulns;
      if (shodanRes.shodanTags.some((t) => /^(vpn|tor|proxy)$/i.test(t))) geo.proxy = true;
      if (shodanRes.shodanTags.some((t) => /^(cloud|cdn|hosting)$/i.test(t))) geo.hosting = true;
    }
    if (nomRes) {
      if (!geo.postal && nomRes.postal) { geo.postal = nomRes.postal; geo.postalSource = 'nominatim-median'; }
      if ((!geo.district || geo.clusterRadiusKm <= 16) && nomRes.district) geo.district = nomRes.district;
    }
    if (pdbRes) {
      geo.peeringType = pdbRes.peeringType || '';
      geo.peeringScope = pdbRes.peeringScope || '';
      geo.peeringWebsite = pdbRes.peeringWebsite || '';
      if (/content/i.test(pdbRes.peeringType) && !geo.hosting && !geo.proxy) geo.hosting = true;
    }

    if (!isFinal && geo.consensusLabel) {
      geo.consensusLabel = `${geo.consensusLabel} • finishing checks…`;
    }
    geo.enriched = isFinal;
    geo.fullLocationText = buildFullLocationText(geo);
    return geo;
  };

  // Wait for Beat 0 (first paint) — returns immediately (~450-600ms!)
  let firstResult;
  try {
    firstResult = await firstPaintPromise;
  } catch (err) {
    inflightDags.delete(ip);
    throw err;
  }

  const { distanceUnit } = await getSettingsSnapshot();
  const initialBase = {
    ...firstResult,
    consensusStatus: 'checking',
    consensusLabel: `First result (${firstResult.provider}) — verifying 14+ sources…`,
    clusterRadiusKm: 25,
    dbCitiesText: `${firstResult.provider}: ${firstResult.city || '-'}`,
    enriched: false
  };
  initialBase.fullLocationText = buildFullLocationText(initialBase);
  const initialWithDist = attachDistanceAndPhysics(
    { ...initialBase, rttMs: messageMeta.rttMs, rttStats: messageMeta.rttStats },
    selfCoordsRes,
    distanceUnit
  );
  const initialRecord = applySignalAndMeta(initialWithDist, messageMeta);
  const savedInitial = await savePeerRecord(initialRecord, saveHistory);

  // Run Wave A and Wave B asynchronously (never blocks Beat 0 response!)
  (async () => {
    try {
      await waveAPromise;
      if (geoResults.length >= 2) {
        const waveASnap = buildConsensusSnapshot(false, savedInitial.rttStats?.baselineMs ?? savedInitial.rttMs);
        maybeStartNominatim(waveASnap.lat, waveASnap.lon, waveASnap.anycast);
        await commitPeerUpdate(savedInitial, waveASnap, selfCoordsRes, saveHistory, false);
      }

      // Await ALL remaining Wave B sources (0 dropped!)
      await Promise.allSettled([
        allGeoSettled,
        cymruPromise,
        netinfoPromise,
        rdapPromise,
        abusePromise,
        rirGeoPromise,
        ptrPromise,
        shodanPromise,
        selfPromise,
        altPromise
      ]);

      // Catch any late-discovered ASN / geofeed / Nominatim jobs
      const lateAsn = cymruRes?.asn || ripeNetInfo?.bgpAsns?.[0] || geoResults.find((r) => r.asn)?.asn || '';
      const latePrefix = cymruRes?.bgpPrefix || ripeNetInfo?.bgpPrefix || geoResults.find((r) => r.bgpPrefix)?.bgpPrefix || '';
      if (lateAsn) maybeStartAsnJobs(lateAsn);
      if (lateAsn && latePrefix) maybeStartRpki(lateAsn, latePrefix);
      if (rdapInfo?.rdapGeofeedUrl) maybeStartGeofeed(rdapInfo.rdapGeofeedUrl);

      const provisional = buildConsensusSnapshot(false, savedInitial.rttStats?.baselineMs ?? savedInitial.rttMs);
      maybeStartNominatim(provisional.lat, provisional.lon, provisional.anycast);

      await Promise.allSettled([asovPromise, pdbPromise, rpkiPromise, geofeedPromise, nomPromise].filter(Boolean));

      const preRead = await chrome.storage.local.get(['latestPeer']);
      const liveRtt = matchesPeerTarget(preRead.latestPeer, savedInitial) && typeof preRead.latestPeer?.rttMs === 'number'
        ? (preRead.latestPeer.rttStats?.baselineMs ?? preRead.latestPeer.rttMs)
        : (savedInitial.rttStats?.baselineMs ?? savedInitial.rttMs);

      const finalSnap = buildConsensusSnapshot(true, liveRtt);
      await setSessionCached(cacheKey, stripSessionFields(finalSnap));
      await commitPeerUpdate(savedInitial, finalSnap, selfCoordsRes, saveHistory, true);
    } catch (_) {
    } finally {
      inflightDags.delete(ip);
    }
  })();

  return savedInitial;
}

// ---- Synchronous Top-Level MV3 Event Listeners ----

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'peerpulse-enrichment' && port.name !== 'ometv-enrichment') return;
  port.onMessage.addListener(() => {});
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(
    [
      'hudVisible', 'hudCollapsed', 'hudCompact', 'hudExpandedDetails',
      'privacyMode', 'strictPrivacy', 'autoUniversalHud', 'mutedSites',
      'preferredProvider', 'hudSize', 'popupSize', 'themeAccent',
      'distanceUnit', 'timeFormat24', 'mapMode'
    ],
    (existing) => {
      const defaults = {};
      if (typeof existing.hudVisible !== 'boolean') defaults.hudVisible = true;
      if (typeof existing.hudCollapsed !== 'boolean') defaults.hudCollapsed = false;
      if (typeof existing.hudCompact !== 'boolean') defaults.hudCompact = false;
      if (typeof existing.hudExpandedDetails !== 'boolean') defaults.hudExpandedDetails = false;
      if (typeof existing.privacyMode !== 'boolean') defaults.privacyMode = false;
      if (typeof existing.strictPrivacy !== 'boolean') defaults.strictPrivacy = false;
      if (typeof existing.autoUniversalHud !== 'boolean') defaults.autoUniversalHud = true;
      if (!Array.isArray(existing.mutedSites)) defaults.mutedSites = [];
      if (!existing.preferredProvider || !PROVIDERS[existing.preferredProvider]) defaults.preferredProvider = DEFAULT_ORDER[0];
      if (!existing.hudSize) defaults.hudSize = { width: 288, scale: 0.96 };
      if (!existing.popupSize) defaults.popupSize = { width: 410, height: 520 };
      if (!existing.themeAccent) defaults.themeAccent = 'emerald';
      if (!existing.distanceUnit) defaults.distanceUnit = 'km';
      if (typeof existing.timeFormat24 !== 'boolean') defaults.timeFormat24 = false;
      if (!existing.mapMode) defaults.mapMode = 'radar';
      if (Object.keys(defaults).length) chrome.storage.local.set(defaults);
    }
  );
});

if (chrome.commands?.onCommand) {
  chrome.commands.onCommand.addListener(async (command) => {
    const cur = await chrome.storage.local.get(['hudVisible', 'privacyMode', 'hudCompact']);
    if (command === 'toggle-hud') await chrome.storage.local.set({ hudVisible: cur.hudVisible === false });
    else if (command === 'toggle-privacy') await chrome.storage.local.set({ privacyMode: !cur.privacyMode });
    else if (command === 'toggle-compact') await chrome.storage.local.set({ hudCompact: !cur.hudCompact });
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message) return false;

  if (message.type === 'PING_BG') {
    sendResponse({ ok: true, time: Date.now(), author: AUTHOR_META });
    return false;
  }

  if (message.type === 'GET_PROVIDER_HEALTH') {
    healthRegistry.ensureLoaded().then(() => {
      sendResponse({ ok: true, providers: healthRegistry.getSnapshot(), defaultOrder: DEFAULT_ORDER });
    });
    return true;
  }

  if (message.type === 'RESET_PROVIDER_HEALTH') {
    healthRegistry.resetAll().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'TOGGLE_STAR_PEER') {
    withStorageLock(async () => {
      const target = { lookupId: message.lookupId || null, ip: message.ip || '', timestamp: message.timestamp };
      const { latestPeer, peerHistory = [] } = await chrome.storage.local.get(['latestPeer', 'peerHistory']);
      const updates = {};
      let newState = false;
      if (matchesPeerTarget(latestPeer, target)) {
        newState = !latestPeer.starred;
        updates.latestPeer = { ...latestPeer, starred: newState };
      }
      const idx = peerHistory.findIndex((item) => matchesPeerTarget(item, target));
      if (idx !== -1) {
        newState = updates.latestPeer ? updates.latestPeer.starred : !peerHistory[idx].starred;
        const nextHist = [...peerHistory];
        nextHist[idx] = { ...nextHist[idx], starred: newState };
        updates.peerHistory = nextHist;
      }
      if (Object.keys(updates).length) await chrome.storage.local.set(updates);
      sendResponse({ ok: true, starred: newState });
    });
    return true;
  }

  if (message.type === 'UPDATE_PEER_NOTE') {
    withStorageLock(async () => {
      const note = String(message.note || '').slice(0, 280);
      const target = { lookupId: message.lookupId || null, ip: message.ip || '', timestamp: message.timestamp };
      const { latestPeer, peerHistory = [] } = await chrome.storage.local.get(['latestPeer', 'peerHistory']);
      const updates = {};
      if (matchesPeerTarget(latestPeer, target)) updates.latestPeer = { ...latestPeer, note };
      const idx = peerHistory.findIndex((item) => matchesPeerTarget(item, target));
      if (idx !== -1) {
        const nextHist = [...peerHistory];
        nextHist[idx] = { ...nextHist[idx], note };
        updates.peerHistory = nextHist;
      }
      if (Object.keys(updates).length) await chrome.storage.local.set(updates);
      sendResponse({ ok: true, note });
    });
    return true;
  }

  if (message.type === 'DELETE_HISTORY_ITEM') {
    withStorageLock(async () => {
      const target = { lookupId: message.lookupId || null, ip: message.ip || '', timestamp: message.timestamp };
      const { peerHistory = [] } = await chrome.storage.local.get(['peerHistory']);
      const nextHist = peerHistory.filter((item) => !matchesPeerTarget(item, target));
      await chrome.storage.local.set({ peerHistory: nextHist });
      sendResponse({ ok: true, count: nextHist.length });
    });
    return true;
  }

  if (message.type === 'UPDATE_PEER_RTT') {
    const ip = normalizeIp(message.ip || '');
    const rttMs = typeof message.rttMs === 'number' && message.rttMs > 0 ? Math.round(message.rttMs * 10) / 10 : null;
    if (!ip || rttMs === null) { sendResponse({ ok: false }); return false; }
    withStorageLock(async () => {
      const { latestPeer, peerHistory = [], distanceUnit } = await chrome.storage.local.get(['latestPeer', 'peerHistory', 'distanceUnit']);
      const target = { ip, pcId: message.pcId || null, lookupId: message.lookupId || null };
      const updates = {};
      const applyRtt = (item) => {
        const merged = {
          ...item,
          rttMs,
          rttSampleCount: message.rttSampleCount ?? item.rttSampleCount ?? 1,
          rttStats: message.rttStats || item.rttStats || null,
          stunMeanRttMs: message.stunMeanRttMs ?? item.stunMeanRttMs ?? null,
          rtcpRttMs: message.rtcpRttMs ?? item.rtcpRttMs ?? null,
          iceTopology: message.iceTopology || item.iceTopology || null
        };
        const withPhys = attachDistanceAndPhysics(merged, item.selfCoords || null, distanceUnit === 'mi' ? 'mi' : 'km');
        const sig = classifySignal(withPhys);
        return {
          ...withPhys,
          vpnRiskScore: sig.vpnRiskScore,
          vpnRiskLabel: sig.vpnRiskLabel,
          vpnRiskTier: sig.vpnRiskTier,
          vpnRiskFactors: sig.vpnRiskFactors
        };
      };
      if (matchesPeerTarget(latestPeer, target)) updates.latestPeer = applyRtt(latestPeer);
      if (peerHistory.length) {
        const idx = peerHistory.findIndex((item) => matchesPeerTarget(item, target));
        if (idx !== -1) {
          const nextHist = [...peerHistory];
          nextHist[idx] = applyRtt(peerHistory[idx]);
          updates.peerHistory = nextHist;
        }
      }
      if (Object.keys(updates).length) await chrome.storage.local.set(updates);
      sendResponse({ ok: true, data: updates.latestPeer || null });
    });
    return true;
  }

  if (message.type === 'UPDATE_PEER_MEDIA' && message.media) {
    withStorageLock(async () => {
      const { latestPeer, peerHistory = [] } = await chrome.storage.local.get(['latestPeer', 'peerHistory']);
      if (!latestPeer) { sendResponse({ ok: false }); return; }
      const samePc = message.pcId && latestPeer.pcId && message.pcId === latestPeer.pcId;
      const sameIp = message.ip && latestPeer.ip === message.ip;
      if (!samePc && !sameIp) { sendResponse({ ok: false }); return; }
      const nextLatest = { ...latestPeer, media: message.media, iceTopology: message.media.iceTopology || latestPeer.iceTopology || null };
      const updates = { latestPeer: nextLatest };
      const idx = peerHistory.findIndex((item) => matchesPeerTarget(item, latestPeer));
      if (idx !== -1) {
        const nextHist = [...peerHistory];
        nextHist[idx] = { ...nextHist[idx], media: message.media, iceTopology: message.media.iceTopology || nextHist[idx].iceTopology || null };
        updates.peerHistory = nextHist;
      }
      await chrome.storage.local.set(updates);
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'LOOKUP_SELF_IP') {
    querySelfIpAnyProvider()
      .then(async (selfGeo) => {
        const ip = normalizeIp(selfGeo?.ip || '');
        if (!ip || !isValidPublicIpSyntax(ip)) throw new Error('Could not detect your public IP');
        if (isValidCoord(selfGeo.lat, selfGeo.lon)) {
          await setSessionCached('self_coords', {
            ip,
            lat: selfGeo.lat,
            lon: selfGeo.lon,
            city: selfGeo.city || '',
            countryCode: selfGeo.countryCode || ''
          });
        }
        const ts = Date.now();
        const seed = isValidCoord(selfGeo.lat, selfGeo.lon) && PROVIDERS[selfGeo.provider] ? selfGeo : null;
        const data = await runReactiveLookup(
          ip,
          {
            lookupId: `self_${ip}_${ts}`,
            pcId: null,
            candidateType: 'manual',
            protocol: null,
            port: null,
            nominated: false,
            rttMs: null,
            site: 'self-check',
            timestamp: ts
          },
          { saveHistory: false, forceRefresh: true, seedProvider: seed }
        );
        sendResponse({ ok: true, data });
      })
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Self IP lookup failed' }));
    return true;
  }

  if (message.type !== 'LOOKUP_IP' && message.type !== 'MANUAL_LOOKUP_IP') return false;

  const handleLookup = async () => {
    let rawIp = normalizeIp(typeof message.ip === 'string' ? message.ip : '');
    let resolvedDomain = '';
    if (message.type === 'MANUAL_LOOKUP_IP') {
      const parsed = parseManualInput(message.ip || '');
      if (parsed.kind === 'domain') {
        resolvedDomain = parsed.value;
        const ipFromDns = await resolveDomainToIp(parsed.value);
        if (!ipFromDns) throw new Error(`Could not resolve DNS A/AAAA record for ${parsed.value}`);
        rawIp = ipFromDns;
      } else if (parsed.kind === 'ip') {
        if (!parsed.isPublic) throw new Error('Private, reserved, or loopback IP address');
        rawIp = parsed.value;
      } else {
        throw new Error('Enter a valid public IPv4/IPv6 address or domain');
      }
    } else if (!isValidPublicIpSyntax(rawIp)) {
      throw new Error('Invalid or private IP address');
    }

    const saveHistory = message.type === 'LOOKUP_IP';
    const forceRefresh = Boolean(message.forceRefresh);
    const ts = Date.now();
    const rttMs = typeof message.rttMs === 'number' && message.rttMs > 0 ? Math.round(message.rttMs * 10) / 10 : null;
    const data = await runReactiveLookup(
      rawIp,
      {
        lookupId: `${message.pcId || 'manual'}_${rawIp}_${ts}`,
        pcId: message.pcId || null,
        candidateType: message.candidateType || (saveHistory ? 'unknown' : 'manual'),
        protocol: message.protocol || null,
        port: message.port || null,
        tcpType: message.tcpType || '',
        tunnelScheme: message.tunnelScheme || '',
        relayPolicyOnly: Boolean(message.relayPolicyOnly),
        altIps: Array.isArray(message.altIps) ? message.altIps : [],
        relayIpsSeen: Array.isArray(message.relayIpsSeen) ? message.relayIpsSeen : [],
        iceTopology: message.iceTopology || null,
        nominated: Boolean(message.nominated),
        rttMs,
        rttSampleCount: message.rttSampleCount || (rttMs ? 1 : 0),
        rttStats: message.rttStats || null,
        site: resolvedDomain || message.pageUrl || 'webrtc-site',
        timestamp: ts
      },
      { saveHistory, forceRefresh }
    );
    sendResponse({ ok: true, data, resolvedDomain });
  };

  handleLookup().catch((err) => sendResponse({ ok: false, error: err?.message || 'Lookup failed' }));
  return true;
});
