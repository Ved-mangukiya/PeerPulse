/*!
 * PeerPulse - Unit-Aware Formatters, Privacy Masking & Forensic Exporters
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

import { isValidIPv4, isValidIPv6, isSpecialOrPrivateIp } from './ip-math.js';

export function isSafeExternalHttpsUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local')) return false;
    if ((isValidIPv4(host) || isValidIPv6(host)) && isSpecialOrPrivateIp(host)) return false;
    return true;
  } catch (_) {
    return false;
  }
}

export function formatDistanceValue(km, unit = 'km') {
  if (typeof km !== 'number' || !Number.isFinite(km)) return '';
  if (unit === 'mi') {
    const mi = km * 0.621371;
    if (mi < 0.2) return `${Math.max(1, Math.round(km * 3280.84))} ft`;
    if (mi < 100) return `${mi.toFixed(1)} mi`;
    return `${Math.round(mi).toLocaleString()} mi`;
  }
  if (km < 1) return `${Math.max(1, Math.round(km * 1000))} m`;
  if (km < 100) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString()} km`;
}

export function formatDistanceWithBearing(km, bearing = '', unit = 'km', isSelf = false) {
  if (isSelf || km === 0) return 'Your current IP';
  const dist = formatDistanceValue(km, unit);
  if (!dist) return '';
  return `~${dist}${bearing ? ` ${bearing}` : ''} from you`;
}

export function maskIp(ip) {
  if (!ip) return '-';
  if (ip.includes('.')) {
    const parts = ip.split('.');
    return `${parts[0]}.${parts[1]}.•••.•••`;
  }
  return `${ip.slice(0, 9)}••••`;
}

export function maskCoords(lat, lon) {
  if (typeof lat !== 'number' || typeof lon !== 'number') return 'Unavailable';
  return `${lat.toFixed(1)}°, ${lon.toFixed(1)}° (masked)`;
}

export function maskRdns(rdns) {
  if (!rdns) return 'None';
  return rdns.replace(/\d{1,3}([.-])\d{1,3}([.-])\d{1,3}([.-])\d{1,3}/g, '•••$1•••$2•••$3•••')
    .replace(/\b\d{4,}\b/g, '••••');
}

export function formatLocalTime(timezone, utcOffset, tzAbbr, hour12 = true) {
  if (!timezone) return utcOffset || '-';
  try {
    const t = new Intl.DateTimeFormat(undefined, {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12
    }).format(new Date());
    const base = utcOffset ? `${t} (${utcOffset})` : t;
    return tzAbbr ? `${base} [${tzAbbr}]` : base;
  } catch (_) {
    return utcOffset || timezone || '-';
  }
}

export function formatLocalTimeShort(timezone, utcOffset, tzAbbr, hour12 = true) {
  if (!timezone) return utcOffset || '-';
  try {
    const t = new Intl.DateTimeFormat(undefined, {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12
    }).format(new Date());
    const base = utcOffset ? `${t} (${utcOffset})` : t;
    return tzAbbr ? `${base} [${tzAbbr}]` : base;
  } catch (_) {
    return utcOffset || timezone || '-';
  }
}

export function formatTimestamp(ts, hour12 = true) {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12
    }).format(new Date(ts));
  } catch (_) {
    return '';
  }
}

export function formatRelativeAge(ts) {
  if (!ts) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatBitrate(kbps) {
  if (typeof kbps !== 'number' || !Number.isFinite(kbps) || kbps < 0) return '';
  if (kbps >= 1000) return `${(kbps / 1000).toFixed(2)} Mbps`;
  return `${Math.round(kbps)} kbps`;
}

export function buildPeerTextReport(p, options = {}) {
  if (!p) return '';
  const unit = options.distanceUnit || 'km';
  const privacy = Boolean(options.privacyMode);
  const strict = Boolean(options.strictPrivacy);
  const distStr = typeof p.distanceKm === 'number'
    ? formatDistanceWithBearing(p.distanceKm, p.bearingFromUser, unit, p.distanceKm === 0)
    : (p.distanceText || '');

  return [
    'PeerPulse v4.0 Forensic Report (by Ved Mangukiya)',
    '------------------------------------------------',
    `Location: ${p.fullLocationText || 'Unknown'}`,
    `Consensus: ${p.consensusLabel || p.provider || 'Unknown'} (${p.accuracyScore ?? '-'}% confidence)`,
    p.dbCitiesText ? `Source Variance: ${p.dbCitiesText}` : '',
    `Connection: ${p.connectionMode || 'Unknown'}${p.accessTech ? ` • ${p.accessTech}` : ''}${p.ipAssignment ? ` • ${p.ipAssignment}` : ''}`,
    p.vpnRiskScore !== undefined && p.vpnRiskScore !== null ? `VPN/Proxy Risk: ${p.vpnRiskScore}/100 (${p.vpnRiskLabel || 'Assessed'})` : '',
    distStr ? `Distance: ${distStr}` : '',
    `Country: ${p.country || 'Unknown'} (${p.countryCode || '-'})${p.callingCode ? ` [${p.callingCode}]` : ''}`,
    `State / Region: ${p.state || p.region || 'Unknown'}`,
    p.district ? `District / Area: ${p.district}` : '',
    `City: ${p.city || 'Unknown'}`,
    strict ? '' : `Postal / ZIP: ${p.postal || 'Unknown'}${p.postalSource ? ` (${p.postalSource})` : ''}`,
    !strict && typeof p.lat === 'number' && typeof p.lon === 'number'
      ? `Coordinates: ${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`
      : '',
    `IP: ${privacy ? maskIp(p.ip) : p.ip}${p.ipVersion ? ` (${p.ipVersion})` : ''}`,
    `ISP / Org: ${p.isp || p.org || 'Unknown'} (${[p.asn, p.asname].filter(Boolean).join(' ') || '-'})`,
    p.ispDomain ? `ISP Domain: ${p.ispDomain}` : '',
    p.rir ? `Registry (RIR): ${p.rir.toUpperCase()}${p.allocationDate ? ` • Allocated ${p.allocationDate}` : ''}` : '',
    strict ? '' : (p.bgpPrefix ? `BGP Prefix: ${p.bgpPrefix}${p.rpkiStatus ? ` (RPKI: ${p.rpkiStatus.toUpperCase()})` : ''}` : ''),
    p.rdns ? `rDNS: ${privacy ? maskRdns(p.rdns) : p.rdns}` : '',
    p.ptrPopCode ? `PoP Hub: ${p.ptrPopCode} (${p.ptrPopCity})` : '',
    p.abuseContacts?.length ? `Abuse Contact: ${p.abuseContacts.join(', ')}` : '',
    typeof p.rttMs === 'number' ? `WebRTC RTT: ${p.rttMs} ms${p.rttStats?.median ? ` (median ${p.rttStats.median} ms • ±${p.rttStats.stddev} ms)` : ''}` : '',
    p.physicsNote ? `CBG Fiber Physics: ${p.physicsNote}` : '',
    p.media?.deviceVerdict?.label ? `Device Estimate: ${p.media.deviceVerdict.label}` : '',
    p.media?.osEstimate?.label ? `OS Estimate: ${p.media.osEstimate.label}` : '',
    p.media?.video?.width ? `Video: ${p.media.video.width}×${p.media.video.height} ${p.media.video.fps ?? '?'}fps ${p.media.video.codec || ''}` : '',
    p.note ? `User Note: ${p.note}` : '',
    !strict && typeof p.lat === 'number' && typeof p.lon === 'number'
      ? `Google Maps: https://www.google.com/maps?q=${p.lat},${p.lon}`
      : ''
  ].filter(Boolean).join('\n');
}

function escapeCsvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  // Neutralize spreadsheet formula injection (=, +, -, @)
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportHistoryToCsv(history) {
  const headers = [
    'Timestamp', 'Starred', 'Site', 'IP', 'IP Version', 'Country Code', 'Country',
    'State', 'District', 'City', 'Postal', 'Latitude', 'Longitude', 'Distance (km)',
    'Bearing', 'Connection Mode', 'Access Tech', 'ISP', 'ASN', 'BGP Prefix', 'RPKI',
    'RIR', 'VPN Risk', 'Proxy', 'Mobile', 'Hosting', 'Anycast', 'Accuracy Score',
    'Cluster Radius (km)', 'Agree Sources', 'Total Sources', 'Provider', 'rDNS',
    'PoP Hub', 'RTT Min (ms)', 'RTT Median (ms)', 'Physics Status', 'Candidate Type',
    'Device Guess', 'OS Guess', 'Note'
  ];

  const rows = [headers.map(escapeCsvCell).join(',')];
  for (const p of history || []) {
    const row = [
      p.timestamp ? new Date(p.timestamp).toISOString() : '',
      p.starred ? 'Yes' : 'No',
      p.site || '',
      p.ip || '',
      p.ipVersion || '',
      p.countryCode || '',
      p.country || '',
      p.state || p.region || '',
      p.district || '',
      p.city || '',
      p.postal || '',
      typeof p.lat === 'number' ? p.lat : '',
      typeof p.lon === 'number' ? p.lon : '',
      typeof p.distanceKm === 'number' ? p.distanceKm : '',
      p.bearingFromUser || '',
      p.connectionMode || '',
      p.accessTech || '',
      p.isp || p.org || '',
      p.asn || '',
      p.bgpPrefix || '',
      p.rpkiStatus || '',
      p.rir || '',
      p.vpnRiskScore ?? '',
      p.proxy ? 'Yes' : 'No',
      p.mobile ? 'Yes' : 'No',
      p.hosting ? 'Yes' : 'No',
      p.anycast ? 'Yes' : 'No',
      p.accuracyScore ?? '',
      p.clusterRadiusKm ?? '',
      p.agreeCount ?? '',
      p.totalDbCount ?? '',
      p.provider || '',
      p.rdns || '',
      p.ptrPopCode ? `${p.ptrPopCode} (${p.ptrPopCity})` : '',
      p.rttMs ?? '',
      p.rttStats?.median ?? '',
      p.physicsStatus || '',
      p.candidateType || '',
      p.media?.deviceVerdict?.platform || '',
      p.media?.osEstimate?.label || '',
      p.note || ''
    ];
    rows.push(row.map(escapeCsvCell).join(','));
  }
  return rows.join('\r\n');
}

export function buildPeerMarkdownReport(p) {
  if (!p) return '';
  const rows = [
    ['Location', p.fullLocationText || 'Unknown'],
    ['IP', `${p.ip || '-'} (${p.ipVersion || '-'})`],
    ['Connection', [p.connectionMode, p.accessTech, p.ipAssignment].filter(Boolean).join(' • ') || '-'],
    ['ISP / ASN', [p.isp || p.org, p.asn, p.asname].filter(Boolean).join(' • ') || '-'],
    ['Consensus', p.consensusLabel || p.provider || '-'],
    ['VPN Risk', p.vpnRiskScore != null ? `${p.vpnRiskScore}/100 (${p.vpnRiskLabel || ''})` : '-'],
    ['Distance', p.distanceText || '-'],
    ['WebRTC RTT', p.rttMs != null ? `${p.rttMs} ms` : '-'],
    ['Physics', p.physicsNote || p.physicsStatus || '-'],
    ['Device / OS', [p.media?.deviceVerdict?.label, p.media?.osEstimate?.label].filter(Boolean).join(' • ') || '-'],
    ['Coordinates', typeof p.lat === 'number' ? `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}` : '-']
  ];
  return [
    `### PeerPulse Report — ${p.city || p.country || p.ip}`,
    '',
    '| Field | Value |',
    '| --- | --- |',
    ...rows.map(([k, v]) => `| ${k} | ${String(v).replace(/\|/g, '\\|')} |`)
  ].join('\n');
}

export function computeHistoryAnalytics(history) {
  const list = Array.isArray(history) ? history : [];
  const total = list.length;
  if (!total) {
    return {
      total: 0,
      uniqueCountries: 0,
      uniqueCities: 0,
      mobilePct: 0,
      vpnPct: 0,
      relayPct: 0,
      starredCount: 0,
      avgRttMs: null,
      avgAccuracy: null,
      maxDistanceKm: null,
      topCountries: [],
      topIsps: []
    };
  }

  const countries = new Map();
  const cities = new Set();
  const isps = new Map();
  let mobileCount = 0;
  let vpnCount = 0;
  let relayCount = 0;
  let starredCount = 0;
  let rttSum = 0;
  let rttCount = 0;
  let accSum = 0;
  let accCount = 0;
  let maxDist = -1;

  for (const p of list) {
    const cc = (p.countryCode || '').toUpperCase();
    if (cc) countries.set(cc, (countries.get(cc) || 0) + 1);
    if (p.city) cities.add(`${cc}:${String(p.city).toLowerCase()}`);
    const isp = p.isp || p.org || '';
    if (isp) isps.set(isp, (isps.get(isp) || 0) + 1);
    if (p.signalClass === 'mobile' || p.mobile) mobileCount++;
    if (p.proxy || (typeof p.vpnRiskScore === 'number' && p.vpnRiskScore >= 65)) vpnCount++;
    if (p.candidateType === 'relay') relayCount++;
    if (p.starred) starredCount++;
    if (typeof p.rttMs === 'number' && p.rttMs > 0) {
      rttSum += p.rttMs;
      rttCount++;
    }
    if (typeof p.accuracyScore === 'number') {
      accSum += p.accuracyScore;
      accCount++;
    }
    if (typeof p.distanceKm === 'number' && p.distanceKm > maxDist) {
      maxDist = p.distanceKm;
    }
  }

  const topCountries = [...countries.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([code, count]) => ({ code, count, pct: Math.round((count / total) * 100) }));

  const topIsps = [...isps.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => ({ name, count, pct: Math.round((count / total) * 100) }));

  return {
    total,
    uniqueCountries: countries.size,
    uniqueCities: cities.size,
    mobilePct: Math.round((mobileCount / total) * 100),
    vpnPct: Math.round((vpnCount / total) * 100),
    relayPct: Math.round((relayCount / total) * 100),
    starredCount,
    avgRttMs: rttCount ? Math.round((rttSum / rttCount) * 10) / 10 : null,
    avgAccuracy: accCount ? Math.round(accSum / accCount) : null,
    maxDistanceKm: maxDist >= 0 ? Math.round(maxDist) : null,
    topCountries,
    topIsps
  };
}
