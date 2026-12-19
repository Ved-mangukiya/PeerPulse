/*!
 * PeerPulse - Multi-Stage Weighted Spatial Consensus & CBG Physics Pruning Engine
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

import {
  isValidCoord,
  isNullIsland,
  isCountryCentroid,
  vincentyInverse,
  weightedGeometricMedian,
  checkTimezoneLonConsistency,
  MAX_RTT_FIBER_KM_PER_MS
} from './geodesy.js';

export const PROVIDER_WEIGHTS = Object.freeze({
  'ripe-ipmap': 1.85,
  'ipquery.io': 1.55,
  'ip-info.com': 1.5,
  'ipapi.co': 1.45,
  'ipwho.is': 1.4,
  'ripe-maxmind': 1.35,
  'ipinfo.io': 1.35,
  'ip.guide': 1.25,
  'ipapi.is': 1.2,
  'geoiplookup.io': 1.1,
  'ip.sb': 0.95,
  'geojs.io': 0.95,
  'freeipapi.com': 0.9,
  'db-ip.com': 0.9
});

// Independent database lineage groups prevent resellers of the same DB from over-voting
export const PROVIDER_LINEAGE = Object.freeze({
  'ripe-ipmap': 'ripe-ipmap',
  'ripe-maxmind': 'maxmind',
  'ip.guide': 'maxmind',
  'geojs.io': 'maxmind',
  'ip.sb': 'maxmind',
  'ipquery.io': 'ipquery',
  'ip-info.com': 'ip-info',
  'ipapi.co': 'ipapi-co',
  'ipwho.is': 'ipwho',
  'ipinfo.io': 'ipinfo',
  'ipapi.is': 'ipapi-is',
  'freeipapi.com': 'ip2location',
  'db-ip.com': 'dbip',
  'geoiplookup.io': 'geoiplookup'
});

const CITY_ALIASES = Object.freeze({
  bangalore: 'bengaluru',
  bombay: 'mumbai',
  calcutta: 'kolkata',
  madras: 'chennai',
  'new delhi': 'delhi',
  gurgaon: 'gurugram',
  kiev: 'kyiv',
  'st petersburg': 'saint petersburg',
  'st. petersburg': 'saint petersburg',
  'sao paulo': 'sao paulo',
  cochin: 'kochi',
  poona: 'pune',
  baroda: 'vadodara',
  trivandrum: 'thiruvananthapuram',
  mangalore: 'mangaluru',
  mysore: 'mysuru',
  allahabad: 'prayagraj',
  benares: 'varanasi',
  cawnpore: 'kanpur',
  pondicherry: 'puducherry',
  simla: 'shimla',
  vizag: 'visakhapatnam',
  'new york city': 'new york',
  nyc: 'new york',
  la: 'los angeles',
  'l.a.': 'los angeles',
  sf: 'san francisco',
  'washington, d.c.': 'washington',
  'washington dc': 'washington',
  'd.c.': 'washington',
  'ho chi minh': 'ho chi minh city',
  saigon: 'ho chi minh city',
  peking: 'beijing',
  canton: 'guangzhou',
  munchen: 'munich',
  koln: 'cologne',
  wien: 'vienna',
  warszawa: 'warsaw',
  praha: 'prague',
  milano: 'milan',
  roma: 'rome',
  lisboa: 'lisbon',
  moskva: 'moscow',
  'frankfurt am main': 'frankfurt',
  'rio': 'rio de janeiro'
});

export function normalizeTextKey(str) {
  if (!str || typeof str !== 'string') return '';
  const cleaned = str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return CITY_ALIASES[cleaned] || cleaned;
}

export function buildFullLocationText(rec) {
  const parts = [
    rec.district || '',
    rec.city || '',
    rec.state || rec.region || '',
    rec.postal || '',
    rec.country || ''
  ].filter((val, idx, arr) => Boolean(val) && arr.indexOf(val) === idx);
  return parts.join(' • ') || 'Location details unavailable';
}

function getDistanceKm(lat1, lon1, lat2, lon2) {
  return vincentyInverse(lat1, lon1, lat2, lon2).meters / 1000;
}

/**
 * Multi-stage weighted spatial consensus with:
 *   - Null Island (0,0) & country-centroid fallback detection
 *   - RIPE IPmap active-anycast suppression (prevents single probe from hijacking 8.8.8.8/1.1.1.1!)
 *   - CBG RTT speed-of-light physics pruning (down-weights physically impossible provider pins)
 *   - Lineage deduplication across MaxMind mirrors
 *   - Antimeridian-safe 3D unit-sphere Weiszfeld weighted geometric median
 *   - PTR PoP hub boost + postal-code weighted voting + timezone-vs-longitude sanity check
 */
export function computeSpatialConsensus(primary, allResults, extraSignals = {}, clusterThresholdKm = 35) {
  const dedupedMap = new Map();
  for (const r of allResults || []) {
    if (!r || (!r.city && !r.state && !isValidCoord(r.lat, r.lon))) continue;
    if (!dedupedMap.has(r.provider)) dedupedMap.set(r.provider, r);
  }
  const valid = [...dedupedMap.values()];
  if (!valid.length) return { ...primary, enriched: true };

  const ptrPopCityKey = normalizeTextKey(extraSignals.ptrPopCity || '');
  const selfCoords = extraSignals.selfCoords || null;
  const rttMs = typeof extraSignals.rttMs === 'number' && extraSignals.rttMs > 0 ? extraSignals.rttMs : null;
  const isAnycast =
    Boolean(extraSignals.isAnycast) ||
    valid.some((r) => r.anycast === true || r.ipmapAnycast === true);
  const isIpv6 = (primary.ipVersion || (String(primary.ip || '').includes(':') ? 'IPv6' : 'IPv4')) === 'IPv6';
  const physicsMaxKm = rttMs ? rttMs * MAX_RTT_FIBER_KM_PER_MS * 1.18 : null;

  // Classify coordinate validity and physics feasibility per provider
  const annotated = valid.map((r) => {
    const hasCoords = isValidCoord(r.lat, r.lon) && !isNullIsland(r.lat, r.lon);
    const centroid = hasCoords ? isCountryCentroid(r.lat, r.lon, r.countryCode, Boolean(r.city)) : false;
    const isIpmapOnAnycast = r.provider === 'ripe-ipmap' && isAnycast;

    let distFromUserKm = null;
    let physicsOutlier = false;
    if (hasCoords && selfCoords && isValidCoord(selfCoords.lat, selfCoords.lon)) {
      distFromUserKm = getDistanceKm(selfCoords.lat, selfCoords.lon, r.lat, r.lon);
      if (physicsMaxKm !== null && distFromUserKm > physicsMaxKm && distFromUserKm > 120) {
        physicsOutlier = true;
      }
    }

    let weight = PROVIDER_WEIGHTS[r.provider] ?? 1.0;
    if (r.provider === 'ripe-ipmap') {
      if (isIpmapOnAnycast) {
        // Active anycast IP: RIPE IPmap picks one arbitrary Atlas probe city; do NOT dominate consensus!
        weight = 0.25;
      } else if ((r.ipmapScore >= 12 || r.ipmapGeofeed || r.ipmapConfirmations >= 3) && !centroid) {
        weight = 2.25;
      }
    }
    if (!r.city) weight *= 0.35;
    if (centroid) weight *= 0.3;
    if (isIpv6 && r.provider !== 'ripe-ipmap') weight *= 0.6;
    if (physicsOutlier) weight *= 0.35;

    return {
      ...r,
      _hasCoords: hasCoords,
      _isCentroid: centroid,
      _isIpmapOnAnycast: isIpmapOnAnycast,
      _physicsOutlier: physicsOutlier,
      _distFromUserKm: distFromUserKm !== null ? Math.round(distFromUserKm) : null,
      _weight: weight
    };
  });

  // Check if at least one non-centroid, non-anycast-ipmap provider has coords; if so, exclude pure garbage from clustering
  const coordCandidates = annotated.filter((r) => r._hasCoords && !r._isIpmapOnAnycast);
  const nonCentroidCoords = coordCandidates.filter((r) => !r._isCentroid);
  const withCoords = nonCentroidCoords.length ? nonCentroidCoords : coordCandidates;
  const cityOnlyResults = annotated.filter((r) => !r._hasCoords && r.city);

  const scoreClusterByLineage = (items) => {
    const lineageSeen = new Map();
    let total = 0;
    const sorted = [...items].sort((a, b) => b._weight - a._weight);
    for (const item of sorted) {
      const lineage = PROVIDER_LINEAGE[item.provider] || item.provider;
      const count = lineageSeen.get(lineage) || 0;
      const factor = count === 0 ? 1 : count === 1 ? 0.5 : 0.25;
      total += item._weight * factor;
      lineageSeen.set(lineage, count + 1);
    }
    return { total, uniqueLineages: lineageSeen.size };
  };

  let bestCluster = [];
  let bestScore = -1;
  let bestUniqueLineages = 0;

  for (const anchor of withCoords) {
    const cluster = withCoords.filter(
      (p) => getDistanceKm(anchor.lat, anchor.lon, p.lat, p.lon) <= clusterThresholdKm
    );
    let { total: score, uniqueLineages } = scoreClusterByLineage(cluster);

    const clusterCityKeys = new Set(cluster.map((c) => normalizeTextKey(c.city)).filter(Boolean));
    for (const cOnly of cityOnlyResults) {
      if (clusterCityKeys.has(normalizeTextKey(cOnly.city))) {
        score += cOnly._weight * 0.75;
      }
    }
    if (ptrPopCityKey && clusterCityKeys.has(ptrPopCityKey)) {
      score += 1.65;
    }

    if (
      score > bestScore ||
      (score === bestScore && uniqueLineages > bestUniqueLineages) ||
      (score === bestScore && uniqueLineages === bestUniqueLineages && cluster.length > bestCluster.length) ||
      (score === bestScore && uniqueLineages === bestUniqueLineages && cluster.length === bestCluster.length && cluster.some((c) => c.provider === primary.provider))
    ) {
      bestScore = score;
      bestCluster = cluster;
      bestUniqueLineages = uniqueLineages;
    }
  }

  let medianLat = isValidCoord(primary.lat, primary.lon) && !isNullIsland(primary.lat, primary.lon) ? primary.lat : null;
  let medianLon = isValidCoord(primary.lat, primary.lon) && !isNullIsland(primary.lat, primary.lon) ? primary.lon : null;
  let clusterRadiusKm = 18;
  let totalDispersionKm = 0;

  if (bestCluster.length) {
    const med = weightedGeometricMedian(
      bestCluster.map((p) => ({ lat: p.lat, lon: p.lon, weight: p._weight }))
    );
    if (med) {
      medianLat = med.lat;
      medianLon = med.lon;
    }
    const maxClusterDist = Math.max(
      ...bestCluster.map((p) => getDistanceKm(medianLat, medianLon, p.lat, p.lon))
    );
    const maxTotalDist = Math.max(
      ...withCoords.map((p) => getDistanceKm(medianLat, medianLon, p.lat, p.lon))
    );
    clusterRadiusKm = bestCluster.length === 1 ? Math.max(25, Math.round(maxClusterDist || 25)) : Math.max(3, Math.round(maxClusterDist));
    totalDispersionKm = Math.round(maxTotalDist);
  }

  // Pick representative metadata winner from cluster
  let winner =
    bestCluster.find((x) => x.provider === primary.provider && x.city) ||
    bestCluster.find((x) => x.provider === 'ripe-ipmap' && !x._isIpmapOnAnycast && x.city) ||
    bestCluster.find((x) => x.provider === 'ipquery.io' && x.city) ||
    bestCluster.find((x) => x.provider === 'ip-info.com' && x.city) ||
    bestCluster.find((x) => x.provider === 'ipwho.is' && x.city) ||
    bestCluster.find((x) => x.provider === 'ipinfo.io' && x.city) ||
    bestCluster.find((x) => x.provider === 'ipapi.is' && x.city) ||
    bestCluster.find((x) => x.city) ||
    annotated.find((x) => x.city && !x._isIpmapOnAnycast) ||
    primary;

  const clusterProviders = new Set(bestCluster.map((c) => c.provider));
  const clusterCityKeys = new Set(bestCluster.map((c) => normalizeTextKey(c.city)).filter(Boolean));
  const cityOnlyMatches = cityOnlyResults.filter((c) => clusterCityKeys.has(normalizeTextKey(c.city)));
  const totalAgreeCount = bestCluster.length + cityOnlyMatches.length;
  const totalSources = withCoords.length + cityOnlyResults.length;
  const ptrConfirmed = Boolean(ptrPopCityKey && clusterCityKeys.has(ptrPopCityKey));
  const anyPhysicsPruned = annotated.some((r) => r._physicsOutlier);
  const clusterPhysicsValid = bestCluster.length ? bestCluster.every((r) => !r._physicsOutlier) : true;
  const centroidFilteredCount = annotated.filter((r) => r._isCentroid).length;

  let consensusStatus = 'single';
  let consensusLabel = `1 Source (${primary.provider})`;

  if (isAnycast) {
    consensusStatus = 'mixed';
    consensusLabel = `Anycast Global IP (${totalSources} sources • Multiple active PoPs)`;
  } else if (totalSources >= 2) {
    const ratio = bestCluster.length / Math.max(1, withCoords.length);
    if (ratio === 1) {
      consensusStatus = 'verified';
      consensusLabel = `High Match (${totalAgreeCount}/${totalSources} agree • ±${clusterRadiusKm} km${ptrConfirmed ? ' • PoP ✓' : ''})`;
    } else if (bestCluster.length >= 2) {
      consensusStatus = 'majority';
      consensusLabel = `Likely Area (${totalAgreeCount}/${totalSources} agree • ±${clusterRadiusKm} km${ptrConfirmed ? ' • PoP ✓' : ''})`;
    } else {
      consensusStatus = 'mixed';
      consensusLabel = `Approximate Area (${totalSources} sources • ${totalDispersionKm} km spread)`;
    }
  }

  // Transparent 0-100 Accuracy Score decomposition
  const ratioComponent = totalSources ? Math.round((totalAgreeCount / totalSources) * 48) : 18;
  const lineageComponent = Math.min(20, bestUniqueLineages * 4);
  const tightnessComponent = Math.max(0, 18 - Math.round(clusterRadiusKm / 5));
  const ptrBonus = ptrConfirmed ? 10 : 0;
  const ipmapBonus = bestCluster.some((r) => r.provider === 'ripe-ipmap' && !r._isIpmapOnAnycast) ? 8 : 0;
  const anycastPenalty = isAnycast ? 28 : 0;
  const ipv6Penalty = isIpv6 && !ptrConfirmed ? 8 : 0;
  const physicsPenalty = !clusterPhysicsValid && physicsMaxKm !== null ? 20 : 0;
  const accuracyScore = Math.max(
    12,
    Math.min(99, ratioComponent + lineageComponent + tightnessComponent + ptrBonus + ipmapBonus - anycastPenalty - ipv6Penalty - physicsPenalty)
  );
  const accuracyConfidence =
    accuracyScore >= 78 ? 'High' : accuracyScore >= 52 ? 'Medium' : 'Low (Split / Anycast / Roaming)';

  const accuracyBreakdown = {
    agreement: ratioComponent,
    lineages: lineageComponent,
    uniqueLineages: bestUniqueLineages,
    tightness: tightnessComponent,
    ptrBonus,
    ipmapBonus,
    anycastPenalty,
    ipv6Penalty,
    physicsPenalty,
    centroidFilteredCount,
    physicsPrunedCount: annotated.filter((r) => r._physicsOutlier).length
  };

  // Breakdown list for interactive Map & Provider comparison UI
  const breakdown = annotated.map((r) => {
    const distToMedianKm =
      r._hasCoords && medianLat !== null && medianLon !== null
        ? Math.round(getDistanceKm(medianLat, medianLon, r.lat, r.lon))
        : null;
    const inCluster = clusterProviders.has(r.provider) || (
      !r._hasCoords && r.city && clusterCityKeys.has(normalizeTextKey(r.city))
    );
    return {
      provider: r.provider,
      lineage: PROVIDER_LINEAGE[r.provider] || r.provider,
      city: r.city || '-',
      state: r.state || r.region || '-',
      countryCode: r.countryCode || '',
      postal: r.postal || '',
      lat: r._hasCoords ? r.lat : null,
      lon: r._hasCoords ? r.lon : null,
      weight: Math.round(r._weight * 100) / 100,
      inCluster,
      isCentroid: r._isCentroid,
      isPhysicsOutlier: r._physicsOutlier,
      isAnycastProbe: r._isIpmapOnAnycast,
      distToMedianKm
    };
  });

  const dbCitiesText = breakdown
    .filter((b) => !b.isAnycastProbe)
    .map((b) => `${b.provider.replace('.io', '').replace('.is', '').replace('.com', '')}: ${b.city}`)
    .join(' • ');

  const firstProp = (getter) => {
    const searchOrder = bestCluster.length
      ? [winner, ...bestCluster, ...annotated]
      : [winner, primary, ...annotated];
    for (const r of searchOrder) {
      const v = getter(r);
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return '';
  };

  const clusterFirstProp = (getter) => {
    const searchOrder = bestCluster.length ? [winner, ...bestCluster] : [winner, primary];
    for (const r of searchOrder) {
      const v = getter(r);
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return firstProp(getter);
  };

  // Weighted postal voting across cluster members
  const postalVotes = new Map();
  const winnerCityKey = normalizeTextKey(clusterFirstProp((r) => r.city));
  for (const r of (bestCluster.length ? bestCluster : annotated)) {
    const p = String(r.postal || '').trim();
    if (!p) continue;
    const cityMatch = winnerCityKey && normalizeTextKey(r.city) === winnerCityKey ? 1.5 : 1.0;
    postalVotes.set(p, (postalVotes.get(p) || 0) + r._weight * cityMatch);
  }
  let votedPostal = '';
  let bestPostalScore = -1;
  for (const [p, s] of postalVotes.entries()) {
    if (s > bestPostalScore) {
      bestPostalScore = s;
      votedPostal = p;
    }
  }

  // Timezone majority vote (prevents ip.sb returning America/Chicago for California!)
  const tzVotes = new Map();
  for (const r of (bestCluster.length ? bestCluster : annotated)) {
    const tz = String(r.timezone || '').trim();
    if (!tz) continue;
    const tzCheck = medianLon !== null ? checkTimezoneLonConsistency(tz, medianLon) : { consistent: true };
    const bonus = tzCheck.consistent ? 1.25 : 0.35;
    tzVotes.set(tz, (tzVotes.get(tz) || 0) + r._weight * bonus);
  }
  let votedTz = '';
  let bestTzScore = -1;
  for (const [tz, s] of tzVotes.entries()) {
    if (s > bestTzScore) {
      bestTzScore = s;
      votedTz = tz;
    }
  }

  const ipmapItem = annotated.find((r) => r.provider === 'ripe-ipmap');
  const resolvedTz = votedTz || firstProp((r) => r.timezone);
  const tzConsistency = medianLon !== null && resolvedTz
    ? checkTimezoneLonConsistency(resolvedTz, medianLon)
    : { consistent: true, offsetHours: null, expectedLon: null, deltaDeg: null };

  const cleanWinner = { ...winner };
  for (const k of Object.keys(cleanWinner)) {
    if (k.startsWith('_')) delete cleanWinner[k];
  }

  const merged = {
    ...cleanWinner,
    ip: firstProp((r) => r.ip),
    ipVersion: firstProp((r) => r.ipVersion),
    continent: firstProp((r) => r.continent),
    country: clusterFirstProp((r) => r.country),
    countryCode: clusterFirstProp((r) => r.countryCode),
    callingCode: firstProp((r) => r.callingCode),
    capital: firstProp((r) => r.capital),
    isEu: annotated.some((r) => r.isEu),
    state: clusterFirstProp((r) => r.state),
    region: clusterFirstProp((r) => r.region),
    city: clusterFirstProp((r) => r.city),
    district: clusterFirstProp((r) => r.district),
    postal: votedPostal || clusterFirstProp((r) => r.postal),
    postalSource: votedPostal ? 'cluster-vote' : '',
    lat: medianLat !== null ? Number(medianLat.toFixed(5)) : null,
    lon: medianLon !== null ? Number(medianLon.toFixed(5)) : null,
    timezone: resolvedTz,
    tzAbbr: firstProp((r) => r.tzAbbr),
    isDst: annotated.find((r) => typeof r.isDst === 'boolean')?.isDst ?? null,
    utcOffset: firstProp((r) => r.utcOffset),
    tzConsistency,
    currency: firstProp((r) => r.currency),
    currencySymbol: firstProp((r) => r.currencySymbol),
    isp: firstProp((r) => r.isp),
    org: firstProp((r) => r.org),
    asn: firstProp((r) => r.asn),
    asname: firstProp((r) => r.asname),
    ispDomain: firstProp((r) => r.ispDomain),
    bgpPrefix: firstProp((r) => r.bgpPrefix),
    rdns: firstProp((r) => r.rdns),
    anycast: isAnycast,
    mobile: annotated.some((r) => r.mobile === true),
    proxy: annotated.some((r) => r.proxy === true),
    hosting: annotated.some((r) => r.hosting === true),
    provider: winner.provider,
    consensusStatus,
    consensusLabel,
    clusterRadiusKm,
    totalDispersionKm,
    agreeCount: totalAgreeCount,
    totalDbCount: totalSources || annotated.length,
    uniqueLineages: bestUniqueLineages,
    accuracyScore,
    accuracyConfidence,
    accuracyBreakdown,
    ptrConfirmed,
    physicsPruned: anyPhysicsPruned,
    dbCitiesText,
    providerBreakdown: breakdown,
    ipmapIata: ipmapItem?.ipmapIata || '',
    ipmapScore: ipmapItem?.ipmapScore ?? null,
    ipmapAnycast: Boolean(ipmapItem?.ipmapAnycast),
    ipmapAltCount: ipmapItem?.ipmapAltCount ?? 0,
    ipmapMinRttMs: ipmapItem?.ipmapMinRttMs ?? null,
    ipmapConfirmations: ipmapItem?.ipmapConfirmations ?? null,
    enriched: true
  };

  merged.fullLocationText = buildFullLocationText(merged);
  return merged;
}
