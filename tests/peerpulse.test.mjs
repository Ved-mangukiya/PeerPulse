/*!
 * PeerPulse v4.0 - Automated Verification Suite (Node 24 built-in test runner)
 * Run: node --test tests/peerpulse.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isValidIPv4,
  isValidIPv6,
  normalizeIp,
  isSpecialOrPrivateIp,
  isValidPublicIpSyntax,
  inspectEmbeddedIPv4,
  parseManualInput,
  ipInCidr,
  parseGeofeedCsv,
  matchGeofeedLpm,
  buildArpaName,
  buildCymruOriginQuery,
  analyzeIpv6Characteristics,
  classifyPrivateRange,
  parseAsnSplit
} from '../lib/ip-math.js';

import {
  isNullIsland,
  isCountryCentroid,
  vincentyInverse,
  haversineMeters,
  weightedGeometricMedian,
  greatCircleArc,
  geodesicCircle,
  computeRttStats,
  verifyDistanceWithRtt,
  checkTimezoneLonConsistency
} from '../lib/geodesy.js';

import {
  extractPtrPopHint,
  analyzeRdnsAndIsp,
  computeVpnRisk,
  classifySignal
} from '../lib/network-intel.js';

import {
  extractSdpFingerprint,
  computeDeviceVerdict,
  decodeH264ProfileLevel,
  computeAspectRatioLabel
} from '../lib/device-forensics.js';

import { computeSpatialConsensus, normalizeTextKey } from '../lib/consensus-engine.js';
import {
  isSafeExternalHttpsUrl,
  formatDistanceValue,
  maskIp,
  maskRdns,
  exportHistoryToCsv,
  computeHistoryAnalytics,
  buildPeerTextReport,
  buildPeerMarkdownReport
} from '../lib/formatters.js';

// ---- IP Math & RFC 8805 Geofeed Tests ----

test('IPv4/IPv6 validation, normalization, and special-range guards', () => {
  assert.equal(isValidIPv4('8.8.8.8'), true);
  assert.equal(isValidIPv4('08.8.8.8'), false);
  assert.equal(isValidIPv4('256.1.1.1'), false);
  assert.equal(isValidIPv6('2001:4860:4860::8888'), true);
  assert.equal(isValidIPv6('2001::4860::8888'), false);
  assert.equal(normalizeIp('::ffff:8.8.8.8'), '8.8.8.8');
  assert.equal(normalizeIp('0:0:0:0:0:ffff:1.1.1.1'), '1.1.1.1');
  assert.equal(normalizeIp('[2001:4860:4860:0000:0000:0000:0000:8888]'), '2001:4860:4860::8888');
  assert.equal(isSpecialOrPrivateIp('100.64.0.1'), true);
  assert.equal(isSpecialOrPrivateIp('192.0.2.1'), true);
  assert.equal(isSpecialOrPrivateIp('3fff::1'), true); // RFC 9637 docs range
  assert.equal(isSpecialOrPrivateIp('fe80::1'), true);
  assert.equal(isValidPublicIpSyntax('8.8.8.8'), true);
  assert.equal(isValidPublicIpSyntax('2001:4860:4860::8888'), true);
  assert.equal(isValidPublicIpSyntax('172.20.10.2'), false);
  assert.match(classifyPrivateRange('172.20.10.2'), /iOS Personal Hotspot/);
});

test('Embedded IPv4 tunnel decoding (6to4, Teredo, NAT64, IPv4-mapped)', () => {
  assert.deepEqual(inspectEmbeddedIPv4('2002:0808:0808::1'), { scheme: '6to4', ipv4: '8.8.8.8' });
  assert.deepEqual(inspectEmbeddedIPv4('64:ff9b::8.8.8.8'), { scheme: 'nat64', ipv4: '8.8.8.8' });
  const teredo = inspectEmbeddedIPv4('2001:0000:4136:e378:8000:63bf:f7f7:f7f7');
  assert.equal(teredo.scheme, 'teredo');
  assert.equal(teredo.ipv4, '8.8.8.8');
});

test('Manual input parsing & reverse DNS / Cymru query builders', () => {
  assert.deepEqual(parseManualInput('8.8.8.8:53'), { kind: 'ip', value: '8.8.8.8', isPublic: true });
  assert.deepEqual(parseManualInput('[2001:4860:4860::8888]:443'), { kind: 'ip', value: '2001:4860:4860::8888', isPublic: true });
  assert.deepEqual(parseManualInput('https://dns.google/resolve?x=1'), { kind: 'domain', value: 'dns.google' });
  assert.equal(parseManualInput('192.168.1.5').isPublic, false);
  assert.equal(buildArpaName('8.8.8.8'), '8.8.8.8.in-addr.arpa');
  assert.equal(buildCymruOriginQuery('8.8.8.8'), '8.8.8.8.origin.asn.cymru.com');
  assert.match(buildCymruOriginQuery('2001:4860:4860::8888'), /\.origin6\.asn\.cymru\.com$/);
  assert.equal(parseAsnSplit('AS15169 Google LLC').asn, 'AS15169');
  assert.equal(analyzeIpv6Characteristics('2001:db8::211:22ff:fe33:4455').isEui64, true);
});

test('RFC 8805 Geofeed CSV parsing & IPv4/IPv6 Longest-Prefix Match (LPM)', () => {
  const csv = [
    '# Comment line',
    '198.51.100.0/24,US,US-CA,San Francisco,94105',
    '198.51.100.128/25,US,US-CA,"Mountain View",94043',
    '2001:db8::/32,DE,DE-HE,Frankfurt,',
    '2001:db8:cafe::/48,DE,DE-BY,Munich,'
  ].join('\n');
  const entries = parseGeofeedCsv(csv);
  assert.equal(entries.length, 4);
  const v4 = matchGeofeedLpm('198.51.100.150', entries);
  assert.equal(v4.city, 'Mountain View'); // Must pick /25 over /24!
  assert.equal(v4.prefixLen, 25);
  const v6 = matchGeofeedLpm('2001:db8:cafe::1', entries);
  assert.equal(v6.city, 'Munich'); // Must pick /48 over /32!
  assert.equal(ipInCidr('198.51.100.150', '198.51.100.128/25').match, true);
});

// ---- Geodesy, Antimeridian Median & CBG Physics Tests ----

test('WGS-84 Vincenty accuracy, Null Island, and Country Centroid detection', () => {
  // Exact WGS-84 reference constants
  const eqDeg = vincentyInverse(0, 0, 0, 1).meters;
  assert.ok(Math.abs(eqDeg - 111319.49) < 0.5, `Expected 111319.49 m, got ${eqDeg}`);
  const quadrant = vincentyInverse(0, 0, 90, 0).meters;
  assert.ok(Math.abs(quadrant - 10001965.73) < 1.0, `Expected 10001965.73 m, got ${quadrant}`);

  // London (51.5074, -0.1278) -> New York (40.7128, -74.0060) = 5585.23 km on WGS-84 ellipsoid
  // (Spherical Haversine yields ~5570.23 km — 15 km lower!)
  const res = vincentyInverse(51.5074, -0.1278, 40.7128, -74.006);
  const km = res.meters / 1000;
  assert.ok(Math.abs(km - 5585.23) < 0.5, `Expected ~5585.23 km, got ${km}`);
  assert.equal(res.method, 'vincenty-wgs84');
  const havKm = haversineMeters(51.5074, -0.1278, 40.7128, -74.006) / 1000;
  assert.ok(Math.abs(km - havKm) / km < 0.006);

  assert.equal(isNullIsland(0, 0), true);
  assert.equal(isNullIsland(21.17, 72.83), false);
  assert.equal(isCountryCentroid(37.751, -97.822, 'US', true), true);
  assert.equal(isCountryCentroid(1.3521, 103.8198, 'SG', true), false); // City-state exempt
});

test('Weiszfeld geometric median handles antimeridian wraparound & outliers', () => {
  // Two points straddling the ±180° date line near Fiji
  const med = weightedGeometricMedian([
    { lat: -17.5, lon: 179.0, weight: 1 },
    { lat: -17.5, lon: -179.0, weight: 1 },
    { lat: -17.5, lon: 179.5, weight: 1 }
  ]);
  assert.ok(Math.abs(med.lon) > 178, `Expected near ±180°, got ${med.lon}`);
  assert.equal(greatCircleArc(19.07, 72.87, 51.5, -0.12, 24).length, 25);
  assert.equal(geodesicCircle(21.17, 72.83, 100, 32).length, 33);
});

test('RTT distribution statistics & CBG silica-fiber physics engine', () => {
  const stats = computeRttStats([18, 20, 19, 22, 18.5, 19.5, 140, 21, 19, 20, 18.2, 19.1]);
  assert.equal(stats.min, 18);
  assert.ok(stats.median < 22);
  assert.ok(stats.baselineMs < 20); // P10 rejects bufferbloat 140ms spike

  const impossible = verifyDistanceWithRtt(10000, 15, 'FTTH / Fiber');
  assert.equal(impossible.physicsStatus, 'impossible');
  assert.ok(impossible.vpnDetourScore >= 80);

  const ok = verifyDistanceWithRtt(300, 22, 'FTTH / Fiber');
  assert.equal(ok.physicsStatus, 'consistent');

  // Cellular 45ms at 50km MUST NOT falsely scream VPN!
  const cellOk = verifyDistanceWithRtt(50, 45, '4G/5G Cellular');
  assert.equal(cellOk.physicsStatus, 'consistent');
  assert.ok(cellOk.vpnDetourScore < 20);

  // GEO Satellite 600ms normal
  const satOk = verifyDistanceWithRtt(500, 600, 'GEO Satellite');
  assert.equal(satOk.physicsStatus, 'consistent');

  assert.equal(checkTimezoneLonConsistency('America/Los_Angeles', -122.08).consistent, true);
  assert.equal(checkTimezoneLonConsistency('America/Chicago', -122.08).consistent, true); // within 40°
  assert.equal(checkTimezoneLonConsistency('Asia/Tokyo', -122.08).consistent, false);
});

// ---- Network Intel Tests ----

test('Carrier-aware PTR/CLLI PoP extraction avoids stopword false positives', () => {
  const clli = extractPtrPopHint('ae-5.r21.lsanca07.us.bb.gin.ntt.net', 'US');
  assert.equal(clli.ptrPopCity, 'Los Angeles');
  assert.equal(clli.ptrPopSource, 'clli');

  const cityIn = extractPtrPopHint('broadband-surat-102.gtpl.net.in', 'IN');
  assert.equal(cityIn.ptrPopCity, 'Surat');
  assert.equal(cityIn.ptrPopSource, 'city-name');

  // Generic English word "man" with NO router digits/context must NOT trigger Manchester!
  const fp = extractPtrPopHint('user-man.example.com', 'US');
  assert.equal(fp.ptrPopCity, '');
});

test('ASN classifier & multi-signal VPN risk scoring', () => {
  const starlink = classifySignal({ asn: 'AS14593', isp: 'SpaceX Services', ip: '198.51.100.10' });
  assert.equal(starlink.isSatellite, true);
  assert.equal(starlink.accessTech, 'LEO Satellite (Starlink)');

  const vpn = classifySignal({
    ip: '198.51.100.99', isp: 'M247 Europe SRL', asn: 'AS9009',
    proxy: true, hosting: true, shodanPorts: [1194, 51820], shodanTags: ['vpn'],
    physicsStatus: 'impossible'
  });
  assert.ok(vpn.vpnRiskScore >= 85);
  assert.equal(vpn.vpnRiskTier, 'high');

  const tor = analyzeRdnsAndIsp({ rdns: 'tor-exit-01.example.org' });
  assert.equal(tor.isTor, true);

  const icloud = analyzeRdnsAndIsp({ rdns: 'mask.icloud.com' });
  assert.equal(icloud.isPrivacyRelay, true);
});

// ---- Device & SDP Forensics Tests ----

test('SDP fingerprint & OS/Browser/Virtual-Cam scoring', () => {
  const ffSdp = 'o=mozilla...THIS_IS_SDPARTA-131.0 123 2 IN IP4 0.0.0.0\na=group:BUNDLE sdparta_0 sdparta_1\na=ice-ufrag:12345678\na=ice-pwd:12345678901234567890123456789012\na=rtpmap:120 VP8/90000\na=fmtp:126 profile-level-id=42001f\na=msid:{12345678-1234-1234-1234-123456789012} track';
  const ffFp = extractSdpFingerprint(ffSdp);
  assert.equal(ffFp.browserFamily, 'firefox');
  assert.equal(ffFp.sdpartaVersion, '131.0');
  assert.match(decodeH264ProfileLevel('640C1F'), /Apple VideoToolbox/);

  const iosVerdict = computeDeviceVerdict({}, {
    sdpFingerprint: { browserFamily: 'safari', hasVideoOrientationExt: true, hasHevc: true, hasAppleHighProfile: true },
    video: { width: 720, height: 1280, fps: 30, jitterMs: 12 }
  });
  assert.equal(iosVerdict.category, 'mobile');
  assert.equal(iosVerdict.osEstimate.label, 'iOS / iPadOS');

  const vcamVerdict = computeDeviceVerdict({}, {
    sdpFingerprint: { browserFamily: 'chromium', hasAv1: true },
    video: { width: 1920, height: 1080, fps: 60, bitrateKbps: 3200, jitterMs: 2, fpsVariance: 0.2, sampleCount: 6 }
  });
  assert.equal(vcamVerdict.virtualCamSuspected, true);
  assert.equal(computeAspectRatioLabel(1280, 720), '16:9');
});

// ---- Spatial Consensus Engine Tests ----

test('Consensus engine suppresses RIPE IPmap on Anycast IPs & prunes physics outliers', () => {
  const anycastProviders = [
    { provider: 'ipquery.io', ip: '8.8.8.8', city: 'Mountain View', state: 'California', countryCode: 'US', country: 'United States', lat: 37.419, lon: -122.086, anycast: true },
    { provider: 'ipinfo.io', ip: '8.8.8.8', city: 'Mountain View', state: 'California', countryCode: 'US', country: 'United States', lat: 37.405, lon: -122.078, anycast: true },
    { provider: 'ripe-ipmap', ip: '8.8.8.8', city: 'Saint Peter Port', state: 'Sark', countryCode: 'GG', country: 'Guernsey', lat: 49.459, lon: -2.535, anycast: true, ipmapAnycast: true, ipmapScore: 43 }
  ];
  const anyRes = computeSpatialConsensus(anycastProviders[0], anycastProviders, { isAnycast: true });
  assert.equal(anyRes.city, 'Mountain View'); // Must NOT let Guernsey hijack 8.8.8.8!
  assert.equal(anyRes.anycast, true);
  assert.ok(anyRes.accuracyScore < 75);

  // CBG Physics Pruning: User in Mumbai (19.07, 72.87), RTT=12ms (max ~1,225km).
  // 2 stale providers say New York (12,500km away), 1 says Surat (250km away).
  const prunedProviders = [
    { provider: 'geojs.io', ip: '198.51.100.5', city: 'New York', countryCode: 'US', country: 'United States', lat: 40.71, lon: -74.01 },
    { provider: 'ipquery.io', ip: '198.51.100.5', city: 'Surat', countryCode: 'IN', country: 'India', lat: 21.17, lon: 72.83 }
  ];
  const pRes = computeSpatialConsensus(prunedProviders[0], prunedProviders, {
    selfCoords: { lat: 19.07, lon: 72.87 },
    rttMs: 12,
    ptrPopCity: 'Surat'
  });
  assert.equal(pRes.city, 'Surat');
  assert.equal(pRes.physicsPruned, true);
  assert.equal(normalizeTextKey('Bangalore'), 'bengaluru');
  assert.equal(normalizeTextKey('Baroda'), 'vadodara');
});

// ---- Formatters & CSV Injection Guard Tests ----

test('Formatters, CSV injection neutralization, and history analytics', () => {
  assert.equal(isSafeExternalHttpsUrl('https://example.com/geofeed.csv'), true);
  assert.equal(isSafeExternalHttpsUrl('http://example.com/geofeed.csv'), false);
  assert.equal(isSafeExternalHttpsUrl('https://127.0.0.1/feed'), false);
  assert.equal(isSafeExternalHttpsUrl('javascript:alert(1)'), false);
  assert.equal(formatDistanceValue(100, 'mi'), '62.1 mi');
  assert.equal(maskIp('198.51.100.42'), '198.51.•••.•••');
  assert.match(maskRdns('198-51-100-42.dynamic.isp.net'), /•••/);

  const csv = exportHistoryToCsv([
    { timestamp: 1700000000000, ip: '198.51.100.1', note: '=cmd|calc', countryCode: 'IN', city: 'Surat', rttMs: 20 }
  ]);
  assert.match(csv, /'=cmd\|calc/); // Spreadsheet formula neutralized!

  const sample = [
    { countryCode: 'IN', city: 'Surat', isp: 'Jio', mobile: true, rttMs: 30, accuracyScore: 88, distanceKm: 10, starred: true },
    { countryCode: 'US', city: 'NYC', isp: 'Comcast', proxy: true, rttMs: 200, accuracyScore: 60, distanceKm: 12500 }
  ];
  const stats = computeHistoryAnalytics(sample);
  assert.equal(stats.total, 2);
  assert.equal(stats.uniqueCountries, 2);
  assert.equal(stats.mobilePct, 50);
  assert.equal(stats.vpnPct, 50);
  assert.equal(stats.starredCount, 1);
  assert.equal(stats.avgRttMs, 115);

  assert.match(buildPeerTextReport(sample[0]), /PeerPulse v4.0/);
  assert.match(buildPeerMarkdownReport(sample[0]), /\| Location \|/);
});
