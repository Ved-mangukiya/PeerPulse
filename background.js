/*!
 * PeerPulse v4.0 - MV3 Service Worker Orchestrator (ES Module)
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
  version: '4.0.0',
  author: 'Ved Mangukiya',
  email: 'vedmangukiya05@gmail.com',
  github: 'https://github.com/Ved-mangukiya',
  license: 'All Rights Reserved (c) 2026 Ved Mangukiya'
});

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_HISTORY_ITEMS = 250;
const MAX_SESSION_CACHE_ITEMS = 180;
const MAX_MEM_CACHE_ITEMS = 220;

const memCache = new Map();
const inflightRequests = new Map();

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
  // Healthy providers sorted by EWMA latency so fast responders win Phase 1
  const healthy = rest
    .filter((n) => healthRegistry.isHealthy(n))
    .sort((a, b) => {
      const ea = healthRegistry.stats.get(a)?.ewmaMs ?? 9999;
      const eb = healthRegistry.stats.get(b)?.ewmaMs ?? 9999;
      return ea - eb;
    });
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
  delete copy._fastResults;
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

async function resolveFastIpGeo(ip, forceRefresh = false) {
  await healthRegistry.ensureLoaded();
  const order = await getProviderOrder();
  const cacheKey = `geo_v4_${order[0]}_${ip}`;
  if (!forceRefresh) {
    const cached = await getSessionCached(cacheKey);
    if (cached) return cached;
  }

  const inflightKey = `${order[0]}_${ip}`;
  if (!forceRefresh && inflightRequests.has(inflightKey)) {
    return inflightRequests.get(inflightKey);
  }

  const promise = (async () => {
    const fastBatch = order.slice(0, 3);
    const fastResults = [];
    let settledCount = 0;

    await new Promise((resolve) => {
      if (!fastBatch.length) return resolve();
      const windowTimer = setTimeout(() => {
        if (fastResults.length) resolve();
      }, 1350);

      fastBatch.forEach(async (providerName) => {
        const t0 = Date.now();
        try {
          const r = await PROVIDERS[providerName](ip);
          fastResults.push(r);
          await healthRegistry.recordSuccess(providerName, Date.now() - t0);
        } catch (err) {
          await healthRegistry.recordFailure(providerName, err);
        } finally {
          settledCount += 1;
          if (settledCount >= fastBatch.length) {
            clearTimeout(windowTimer);
            resolve();
          }
        }
      });
    });

    if (fastResults.length) {
      const fastConsensus = fastResults.length >= 2
        ? computeSpatialConsensus(fastResults[0], fastResults)
        : {
            ...fastResults[0],
            consensusStatus: 'checking',
            consensusLabel: `First result (${fastResults[0].provider}) — verifying 14+ sources…`,
            clusterRadiusKm: 25,
            dbCitiesText: `${fastResults[0].provider}: ${fastResults[0].city || '-'}`
          };
      const fastGeo = {
        ...fastConsensus,
        enriched: false,
        _fastResults: fastResults
      };
      if (fastResults.length >= 2) {
        fastGeo.consensusLabel = `${fastConsensus.consensusLabel} • checking more…`;
      }
      fastGeo.fullLocationText = buildFullLocationText(fastGeo);
      return fastGeo;
    }

    const errors = [];
    for (const providerName of order.slice(3)) {
      const t0 = Date.now();
      try {
        const result = await PROVIDERS[providerName](ip);
        await healthRegistry.recordSuccess(providerName, Date.now() - t0);
        const fastGeo = {
          ...result,
          consensusStatus: 'checking',
          consensusLabel: `First result (${providerName}) — verifying 14+ sources…`,
          clusterRadiusKm: 25,
          dbCitiesText: `${providerName}: ${result.city || '-'}`,
          enriched: false,
          _fastResults: [result]
        };
        fastGeo.fullLocationText = buildFullLocationText(fastGeo);
        return fastGeo;
      } catch (err) {
        await healthRegistry.recordFailure(providerName, err);
        errors.push(`${providerName}: ${err?.message || 'error'}`);
      }
    }

    throw new Error(`All geolocation providers failed (${errors.join('; ') || 'rate-limited/offline'})`);
  })();

  inflightRequests.set(inflightKey, promise);
  try {
    return await promise;
  } finally {
    inflightRequests.delete(inflightKey);
  }
}

async function savePeerRecord(record, saveHistory = true) {
  return withStorageLock(async () => {
    const { _fastResults, ...cleanRecord } = record;
    const { peerHistory = [] } = await chrome.storage.local.get(['peerHistory']);
    const updates = { latestPeer: cleanRecord };

    if (saveHistory) {
      const updated = [...peerHistory];
      const newest = updated[0];
      const isRecentSameIp =
        newest &&
        newest.ip === cleanRecord.ip &&
        Math.abs(cleanRecord.timestamp - newest.timestamp) < 60 * 1000;
      if (isRecentSameIp) {
        updated[0] = {
          ...newest,
          ...cleanRecord,
          starred: Boolean(newest.starred),
          note: newest.note || ''
        };
      } else {
        updated.unshift({ ...cleanRecord, starred: false, note: '' });
      }
      updates.peerHistory = updated.slice(0, MAX_HISTORY_ITEMS);
    }

    await chrome.storage.local.set(updates);
    return cleanRecord;
  });
}

async function enrichInBackground(fastRecord, saveHistory, preferredKey) {
  try {
    const existingFast = Array.isArray(fastRecord._fastResults) && fastRecord._fastResults.length
      ? fastRecord._fastResults
      : [fastRecord];
    const alreadyQueried = new Set(existingFast.map((r) => r.provider));
    const crossProviders = DEFAULT_ORDER.filter((p) => !alreadyQueried.has(p));

    const altIp = (fastRecord.altIps || []).find((a) => a && a !== fastRecord.ip && isValidPublicIpSyntax(a)) || '';

    // Phase 2A: Parallel GeoIP + authoritative routing + OSINT + self-location + dual-stack check
    const [
      crossSettled,
      dbIpRes,
      ipGuideRes,
      ripeMaxMind,
      ripeIpmap,
      geoIpLookupRes,
      cymruRes,
      ripeNetInfo,
      rdapInfo,
      abuseRes,
      rirGeoRes,
      dohPtr,
      shodanRes,
      selfCoordsRes,
      altGeoRes
    ] = await Promise.all([
      Promise.allSettled(crossProviders.map((p) => queryProviderSafe(p, fastRecord.ip))),
      queryDbIp(fastRecord.ip),
      queryIpGuide(fastRecord.ip),
      queryRipeMaxMind(fastRecord.ip),
      queryRipeIpmap(fastRecord.ip),
      queryGeoIpLookupIo(fastRecord.ip),
      queryTeamCymruDoh(fastRecord.ip),
      queryRipeNetworkInfo(fastRecord.ip),
      queryRdap(fastRecord.ip),
      queryRipeAbuseContact(fastRecord.ip, getSessionCached, setSessionCached),
      queryRipeRirGeo(fastRecord.ip),
      fastRecord.rdns ? Promise.resolve(fastRecord.rdns) : queryDohPtr(fastRecord.ip),
      queryShodanInternetDb(fastRecord.ip, getSessionCached, setSessionCached),
      getSelfCoords(false),
      altIp ? queryProviderSafe('ipquery.io', altIp) : Promise.resolve(null)
    ]);

    const otherResults = crossSettled
      .filter((r) => r.status === 'fulfilled' && r.value)
      .map((r) => r.value);
    if (dbIpRes) otherResults.push(dbIpRes);
    if (ipGuideRes) otherResults.push(ipGuideRes);
    if (ripeMaxMind) otherResults.push(ripeMaxMind);
    if (ripeIpmap) otherResults.push(ripeIpmap);
    if (geoIpLookupRes) otherResults.push(geoIpLookupRes);

    const allResults = [...existingFast, ...otherResults];
    const resolvedRdns = fastRecord.rdns || allResults.find((r) => r.rdns)?.rdns || dohPtr || '';
    const hintedCountry =
      cymruRes?.rirCountry ||
      rirGeoRes?.rirCountry ||
      existingFast[0]?.countryCode ||
      '';
    const ptrHint = analyzeRdnsAndIsp({ ...fastRecord, rdns: resolvedRdns, countryCode: hintedCountry });
    const isCellular =
      fastRecord.signalClass === 'mobile' ||
      allResults.some((r) => r.mobile === true);
    const dynamicClusterKm = isCellular ? 180 : 28;
    const isAnycast =
      Boolean(ripeIpmap?.ipmapAnycast) ||
      allResults.some((r) => r.anycast === true);

    // Fetch current best live RTT before consensus so CBG Physics Pruning can run!
    const preRead = await chrome.storage.local.get(['latestPeer']);
    const preLatest = preRead.latestPeer;
    const liveRttForPruning =
      matchesPeerTarget(preLatest, fastRecord) && typeof preLatest?.rttMs === 'number'
        ? (preLatest.rttStats?.baselineMs ?? preLatest.rttMs)
        : (fastRecord.rttStats?.baselineMs ?? fastRecord.rttMs);

    let consensusGeo = computeSpatialConsensus(
      existingFast[0],
      allResults,
      {
        ptrPopCity: ptrHint.ptrPopCity,
        selfCoords: selfCoordsRes,
        rttMs: liveRttForPruning,
        isAnycast
      },
      dynamicClusterKm
    );

    if (!consensusGeo.rdns && resolvedRdns) consensusGeo.rdns = resolvedRdns;

    // Authoritative BGP / ASN / RIR enrichment (Team Cymru + RIPEstat)
    if (cymruRes) {
      consensusGeo.bgpPrefix = cymruRes.bgpPrefix || consensusGeo.bgpPrefix || '';
      if (cymruRes.asn) consensusGeo.asn = consensusGeo.asn || cymruRes.asn;
      consensusGeo.rir = cymruRes.rir || consensusGeo.rir || '';
      consensusGeo.allocationDate = cymruRes.allocationDate || '';
      consensusGeo.rirCountry = cymruRes.rirCountry || '';
    }
    if (ripeNetInfo) {
      consensusGeo.bgpPrefix = consensusGeo.bgpPrefix || ripeNetInfo.bgpPrefix || '';
      if (!consensusGeo.asn && ripeNetInfo.bgpAsns?.length) consensusGeo.asn = ripeNetInfo.bgpAsns[0];
    }
    if (rirGeoRes?.rirCountry && !consensusGeo.rirCountry) {
      consensusGeo.rirCountry = rirGeoRes.rirCountry;
    }
    if (abuseRes) {
      consensusGeo.abuseContacts = abuseRes.abuseContacts || [];
      if (!consensusGeo.rir && abuseRes.authoritativeRir) consensusGeo.rir = abuseRes.authoritativeRir;
    }

    // Dual-stack IPv4/IPv6 cross-check summary
    if (altGeoRes && altIp) {
      const sameCountry = altGeoRes.countryCode && consensusGeo.countryCode &&
        altGeoRes.countryCode === consensusGeo.countryCode;
      const sameCity = altGeoRes.city && consensusGeo.city &&
        normalizeTextKey(altGeoRes.city) === normalizeTextKey(consensusGeo.city);
      consensusGeo.dualStackCheck = {
        altIp,
        altCity: altGeoRes.city || '',
        altCountryCode: altGeoRes.countryCode || '',
        status: sameCity ? 'match-city' : sameCountry ? 'match-country' : 'mismatch'
      };
    }

    // Phase 2B: Parallel secondary intelligence (RPKI, AS-Overview, RFC 8805/9632 Geofeed LPM, Nominatim, PeeringDB)
    const [rpkiSettled, asovSettled, geofeedSettled, nomSettled, pdbSettled] = await Promise.allSettled([
      consensusGeo.asn && consensusGeo.bgpPrefix
        ? queryRipeRpki(consensusGeo.asn, consensusGeo.bgpPrefix, getSessionCached, setSessionCached)
        : Promise.resolve(''),
      consensusGeo.asn
        ? queryRipeAsOverview(consensusGeo.asn, getSessionCached, setSessionCached)
        : Promise.resolve(null),
      rdapInfo?.rdapGeofeedUrl
        ? queryRdapGeofeed(rdapInfo.rdapGeofeedUrl, fastRecord.ip, getSessionCached, setSessionCached)
        : Promise.resolve(null),
      isValidCoord(consensusGeo.lat, consensusGeo.lon) && !isAnycast
        ? queryNominatimReverse(consensusGeo.lat, consensusGeo.lon, getSessionCached, setSessionCached)
        : Promise.resolve(null),
      consensusGeo.asn
        ? queryPeeringDb(consensusGeo.asn, getSessionCached, setSessionCached)
        : Promise.resolve(null)
    ]);

    const rpki = rpkiSettled.status === 'fulfilled' ? rpkiSettled.value : '';
    if (rpki) consensusGeo.rpkiStatus = rpki;

    const asov = asovSettled.status === 'fulfilled' ? asovSettled.value : null;
    if (asov) {
      consensusGeo.asHolder = asov.holder || '';
      consensusGeo.asAnnounced = asov.announced;
      if (!consensusGeo.asname && asov.holder) consensusGeo.asname = asov.holder;
    }

    if (rdapInfo) {
      consensusGeo.rdapNetname = rdapInfo.rdapNetname || '';
      consensusGeo.rdapRange = rdapInfo.rdapRange || '';
      consensusGeo.rdapOrg = rdapInfo.rdapOrg || '';
      consensusGeo.rdapGeofeedUrl = rdapInfo.rdapGeofeedUrl || '';
      const gf = geofeedSettled.status === 'fulfilled' ? geofeedSettled.value : null;
      if (gf) {
        consensusGeo.geofeedMatch = gf;
        if (gf.city) consensusGeo.city = gf.city;
        if (gf.region) consensusGeo.state = gf.region;
        if (gf.postal) {
          consensusGeo.postal = gf.postal;
          consensusGeo.postalSource = 'isp-geofeed';
        }
        if (gf.countryCode) consensusGeo.countryCode = gf.countryCode;
      }
    }

    if (shodanRes) {
      consensusGeo.shodanPorts = shodanRes.shodanPorts;
      consensusGeo.shodanCpes = shodanRes.shodanCpes;
      consensusGeo.shodanTags = shodanRes.shodanTags;
      consensusGeo.shodanVulns = shodanRes.shodanVulns;
      if (shodanRes.shodanTags.some((t) => /^(vpn|tor|proxy)$/i.test(t))) consensusGeo.proxy = true;
      if (shodanRes.shodanTags.some((t) => /^(cloud|cdn|hosting)$/i.test(t))) consensusGeo.hosting = true;
    }

    const nom = nomSettled.status === 'fulfilled' ? nomSettled.value : null;
    if (nom) {
      if (!consensusGeo.postal && nom.postal) {
        consensusGeo.postal = nom.postal;
        consensusGeo.postalSource = 'nominatim-median';
      }
      if ((!consensusGeo.district || consensusGeo.clusterRadiusKm <= 16) && nom.district) {
        consensusGeo.district = nom.district;
      }
    }

    const pdbInfo = pdbSettled.status === 'fulfilled' ? pdbSettled.value : null;
    if (pdbInfo) {
      consensusGeo.peeringType = pdbInfo.peeringType || '';
      consensusGeo.peeringScope = pdbInfo.peeringScope || '';
      consensusGeo.peeringWebsite = pdbInfo.peeringWebsite || '';
      if (/content/i.test(pdbInfo.peeringType) && !consensusGeo.hosting && !consensusGeo.proxy) {
        consensusGeo.hosting = true;
      }
    }

    consensusGeo.fullLocationText = buildFullLocationText(consensusGeo);

    // Store PURE IP intelligence in cache (never bleed RTT, media, or distance across sessions!)
    const cacheKey = `geo_v4_${preferredKey || fastRecord.provider}_${fastRecord.ip}`;
    await setSessionCached(cacheKey, stripSessionFields(consensusGeo));

    // Commit enriched record under mutex while preserving live RTT, media, star & notes!
    const { distanceUnit } = await getSettingsSnapshot();
    await withStorageLock(async () => {
      const { latestPeer, peerHistory = [] } = await chrome.storage.local.get(['latestPeer', 'peerHistory']);
      const isLatestMatch = matchesPeerTarget(latestPeer, fastRecord);

      const latestRtt = isLatestMatch && typeof latestPeer?.rttMs === 'number' ? latestPeer.rttMs : fastRecord.rttMs;
      const latestSamples = isLatestMatch && latestPeer?.rttSampleCount ? latestPeer.rttSampleCount : fastRecord.rttSampleCount;
      const latestRttStats = isLatestMatch && latestPeer?.rttStats ? latestPeer.rttStats : fastRecord.rttStats;
      const latestMedia = isLatestMatch && latestPeer?.media ? latestPeer.media : (fastRecord.media || null);
      const latestTopo = isLatestMatch && latestPeer?.iceTopology ? latestPeer.iceTopology : fastRecord.iceTopology;

      const withSession = attachDistanceAndPhysics(
        {
          ...consensusGeo,
          rttMs: latestRtt,
          rttSampleCount: latestSamples,
          rttStats: latestRttStats,
          media: latestMedia,
          iceTopology: latestTopo
        },
        selfCoordsRes,
        distanceUnit
      );

      const finalRecord = applySignalAndMeta(withSession, {
        ...fastRecord,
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
        const idx = peerHistory.findIndex((item) => matchesPeerTarget(item, fastRecord));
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

      if (Object.keys(updates).length) {
        await chrome.storage.local.set(updates);
      }
    });
  } catch (_) {}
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

// Native cross-OS keyboard shortcuts (works inside cross-origin iframes & inputs!)
if (chrome.commands?.onCommand) {
  chrome.commands.onCommand.addListener(async (command) => {
    const keys = ['hudVisible', 'privacyMode', 'hudCompact'];
    const cur = await chrome.storage.local.get(keys);
    if (command === 'toggle-hud') {
      await chrome.storage.local.set({ hudVisible: cur.hudVisible === false });
    } else if (command === 'toggle-privacy') {
      await chrome.storage.local.set({ privacyMode: !cur.privacyMode });
    } else if (command === 'toggle-compact') {
      await chrome.storage.local.set({ hudCompact: !cur.hudCompact });
    }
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
    healthRegistry.resetAll().then(() => {
      sendResponse({ ok: true });
    });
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
      if (matchesPeerTarget(latestPeer, target)) {
        updates.latestPeer = { ...latestPeer, note };
      }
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
    if (!ip || rttMs === null) {
      sendResponse({ ok: false });
      return false;
    }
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

      if (matchesPeerTarget(latestPeer, target)) {
        updates.latestPeer = applyRtt(latestPeer);
      }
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
      if (!latestPeer) {
        sendResponse({ ok: false });
        return;
      }
      const samePc = message.pcId && latestPeer.pcId && message.pcId === latestPeer.pcId;
      const sameIp = message.ip && latestPeer.ip === message.ip;
      if (!samePc && !sameIp) {
        sendResponse({ ok: false });
        return;
      }
      const nextLatest = {
        ...latestPeer,
        media: message.media,
        iceTopology: message.media.iceTopology || latestPeer.iceTopology || null
      };
      const updates = { latestPeer: nextLatest };
      const idx = peerHistory.findIndex((item) => matchesPeerTarget(item, latestPeer));
      if (idx !== -1) {
        const nextHist = [...peerHistory];
        nextHist[idx] = {
          ...nextHist[idx],
          media: message.media,
          iceTopology: message.media.iceTopology || nextHist[idx].iceTopology || null
        };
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
        const order = await getProviderOrder();
        const geo = await resolveFastIpGeo(ip, true);
        const ts = Date.now();
        const lookupId = `self_${ip}_${ts}`;
        const fastRecord = applySignalAndMeta(
          {
            ...geo,
            distanceKm: 0,
            distanceText: 'Your current IP',
            physicsStatus: 'consistent',
            physicsNote: ''
          },
          {
            lookupId,
            pcId: null,
            candidateType: 'manual',
            protocol: null,
            port: null,
            nominated: false,
            rttMs: null,
            site: 'self-check',
            timestamp: ts
          }
        );
        const cleanRecord = await savePeerRecord(fastRecord, false);
        sendResponse({ ok: true, data: cleanRecord });
        if (!geo.enriched) enrichInBackground(fastRecord, false, order[0]);
      })
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Self IP lookup failed' }));
    return true;
  }

  if (message.type !== 'LOOKUP_IP' && message.type !== 'MANUAL_LOOKUP_IP') {
    return false;
  }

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
    const { preferredProvider, distanceUnit } = await getSettingsSnapshot();
    const geo = await resolveFastIpGeo(rawIp, forceRefresh);
    const cachedSelf = await getSessionCached('self_coords');
    const ts = Date.now();
    const lookupId = `${message.pcId || 'manual'}_${rawIp}_${ts}`;
    const rttMs = typeof message.rttMs === 'number' && message.rttMs > 0 ? Math.round(message.rttMs * 10) / 10 : null;
    const withDist = attachDistanceAndPhysics(
      { ...geo, rttMs, rttStats: message.rttStats || null },
      cachedSelf,
      distanceUnit
    );
    const fastRecord = applySignalAndMeta(withDist, {
      lookupId,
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
    });

    const cleanRecord = await savePeerRecord(fastRecord, saveHistory);
    sendResponse({ ok: true, data: cleanRecord, resolvedDomain });
    if (!geo.enriched || forceRefresh) enrichInBackground(fastRecord, saveHistory, preferredProvider);
  };

  handleLookup().catch((err) => {
    sendResponse({ ok: false, error: err?.message || 'Lookup failed' });
  });

  return true;
});
