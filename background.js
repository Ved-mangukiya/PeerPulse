/*!
 * PeerPulse - WebRTC Peer Locator (Service Worker)
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

const AUTHOR_META = Object.freeze({
  brand: 'PeerPulse',
  author: 'Ved Mangukiya',
  email: 'vedmangukiya05@gmail.com',
  github: 'https://github.com/Ved-mangukiya',
  license: 'All Rights Reserved (c) 2026 Ved Mangukiya'
});

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_HISTORY_ITEMS = 100;
const MAX_SESSION_CACHE_ITEMS = 150;
const MAX_MEM_CACHE_ITEMS = 200;
const FETCH_TIMEOUT_MS = 3500;
const PROVIDER_COOLDOWN_MS = 60 * 1000;
const CLUSTER_THRESHOLD_KM = 35;

const DEFAULT_ORDER = [
  'ipquery.io',
  'ipwho.is',
  'ipinfo.io',
  'ipapi.is',
  'freeipapi.com',
  'ip.sb',
  'geojs.io',
  'ipapi.co'
];

const PROVIDER_WEIGHTS = {
  'ripe-ipmap': 1.8,
  'ipquery.io': 1.5,
  'ipapi.co': 1.45,
  'ipwho.is': 1.4,
  'ripe-maxmind': 1.4,
  'ipinfo.io': 1.35,
  'ip.guide': 1.2,
  'ipapi.is': 1.2,
  'ip.sb': 1.0,
  'geojs.io': 1.0,
  'freeipapi.com': 0.9,
  'db-ip.com': 0.9,
  'geoiplookup.io': 1.1
};

const PROVIDER_LINEAGE = {
  'ripe-ipmap': 'ripe-ipmap',
  'ripe-maxmind': 'maxmind',
  'ip.guide': 'maxmind',
  'geojs.io': 'maxmind',
  'ip.sb': 'maxmind',
  'ipquery.io': 'ipquery',
  'ipapi.co': 'ipapi-co',
  'ipwho.is': 'ipwho',
  'ipinfo.io': 'ipinfo',
  'ipapi.is': 'ipapi-is',
  'freeipapi.com': 'ip2location',
  'db-ip.com': 'dbip',
  'geoiplookup.io': 'geoiplookup'
};

const CITY_ALIASES = {
  bangalore: 'bengaluru',
  bombay: 'mumbai',
  calcutta: 'kolkata',
  madras: 'chennai',
  'new delhi': 'delhi',
  kiev: 'kyiv',
  'st petersburg': 'saint petersburg',
  'sao paulo': 'sao paulo',
  cochin: 'kochi',
  poona: 'pune',
  baroda: 'vadodara',
  trivandrum: 'thiruvananthapuram',
  mangalore: 'mangaluru',
  mysore: 'mysuru'
};

const memCache = new Map();
const inflightRequests = new Map();
const providerCooldowns = new Map();
const providerFailureStreaks = new Map();
let cooldownsLoaded = false;

let regionNames = null;
try {
  regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
} catch (_) {}

// PTR PoP / IATA router-code dictionary for carrier gateway hints
const PTR_POP_CODES = {
  bom: 'Mumbai', del: 'Delhi', blr: 'Bengaluru', maa: 'Chennai', hyd: 'Hyderabad',
  ccu: 'Kolkata', amd: 'Ahmedabad', pnq: 'Pune', cok: 'Kochi', goi: 'Goa',
  nag: 'Nagpur', jai: 'Jaipur', lko: 'Lucknow', pat: 'Patna', stv: 'Surat',
  fra: 'Frankfurt', ams: 'Amsterdam', lon: 'London', lhr: 'London', lgw: 'London',
  man: 'Manchester', par: 'Paris', cdg: 'Paris', mrs: 'Marseille',
  mad: 'Madrid', bcn: 'Barcelona', mil: 'Milan', mxp: 'Milan', rom: 'Rome', fco: 'Rome',
  muc: 'Munich', ber: 'Berlin', dus: 'Düsseldorf', ham: 'Hamburg',
  zrh: 'Zurich', gva: 'Geneva', vie: 'Vienna', bru: 'Brussels',
  waw: 'Warsaw', prg: 'Prague', bud: 'Budapest', otp: 'Bucharest', sof: 'Sofia',
  sto: 'Stockholm', arn: 'Stockholm', hel: 'Helsinki', osl: 'Oslo', cph: 'Copenhagen',
  dub: 'Dublin', lis: 'Lisbon', ath: 'Athens', ist: 'Istanbul',
  nyc: 'New York', jfk: 'New York', ewr: 'Newark', lga: 'New York',
  iad: 'Ashburn', dca: 'Washington DC', bos: 'Boston', phl: 'Philadelphia',
  ord: 'Chicago', dtw: 'Detroit', atl: 'Atlanta', mia: 'Miami',
  dfw: 'Dallas', iah: 'Houston', den: 'Denver', phx: 'Phoenix',
  lax: 'Los Angeles', sjc: 'San Jose', sfo: 'San Francisco', sea: 'Seattle',
  tor: 'Toronto', yyz: 'Toronto', yul: 'Montreal', yvr: 'Vancouver',
  sin: 'Singapore', hkg: 'Hong Kong', tyo: 'Tokyo', nrt: 'Tokyo', hnd: 'Tokyo',
  osa: 'Osaka', kix: 'Osaka', icn: 'Seoul', sel: 'Seoul', tpe: 'Taipei',
  bkk: 'Bangkok', kul: 'Kuala Lumpur', cgk: 'Jakarta', mnl: 'Manila', sgn: 'Ho Chi Minh City',
  han: 'Hanoi', syd: 'Sydney', mel: 'Melbourne', bne: 'Brisbane', per: 'Perth', akl: 'Auckland',
  dxb: 'Dubai', auh: 'Abu Dhabi', doh: 'Doha', ruh: 'Riyadh', jed: 'Jeddah', tlv: 'Tel Aviv',
  gru: 'São Paulo', gig: 'Rio de Janeiro', eze: 'Buenos Aires', scl: 'Santiago', bog: 'Bogotá',
  mex: 'Mexico City', jnb: 'Johannesburg', cpt: 'Cape Town', cai: 'Cairo', nbo: 'Nairobi',
  mow: 'Moscow', svo: 'Moscow', led: 'St. Petersburg', kbp: 'Kyiv'
};

function countryNameFromCode(code) {
  if (!code || typeof code !== 'string') return '';
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return upper;
  try {
    return regionNames ? (regionNames.of(upper) || upper) : upper;
  } catch (_) {
    return upper;
  }
}

function normalizeIp(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let ip = raw.trim().replace(/^\[|\]$/g, '');
  if (ip.includes('%')) {
    ip = ip.split('%')[0];
  }
  if (ip.toLowerCase().startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return ip;
}

function isValidIPv4(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => {
    if (!/^\d{1,3}$/.test(p)) return false;
    const n = Number(p);
    return n >= 0 && n <= 255;
  });
}

function isValidIPv6(ip) {
  if (!ip || ip.length < 2 || ip.length > 45 || !ip.includes(':')) return false;
  if ((ip.match(/::/g) || []).length > 1) return false;
  const [left, right] = ip.split('::');
  const leftParts = left ? left.split(':') : [];
  const rightParts = right ? right.split(':') : [];
  const total = leftParts.length + rightParts.length;
  if (ip.includes('::') ? total >= 8 : total !== 8) return false;
  return [...leftParts, ...rightParts].every((p) => /^[0-9a-f]{1,4}$/i.test(p));
}

function isSpecialOrPrivateIp(raw) {
  const ip = normalizeIp(raw);
  if (!ip || ip.endsWith('.local')) return true;

  if (isValidIPv4(ip)) {
    const [a, b, c] = ip.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true;
    return false;
  }

  if (isValidIPv6(ip)) {
    const low = ip.toLowerCase();
    return (
      low === '::' ||
      low === '::1' ||
      /^fe[89ab][0-9a-f]:/.test(low) ||
      /^f[cd][0-9a-f]{2}:/.test(low) ||
      /^ff[0-9a-f]{2}:/.test(low) ||
      low.startsWith('2001:db8:') ||
      low.startsWith('64:ff9b:') ||
      low.startsWith('100::') ||
      low.startsWith('2001:0:') ||
      low.startsWith('2001::')
    );
  }

  return true;
}

function isValidPublicIpSyntax(raw) {
  const ip = normalizeIp(raw);
  if (!ip) return false;
  if (!isValidIPv4(ip) && !isValidIPv6(ip)) return false;
  return !isSpecialOrPrivateIp(ip);
}

function isSafeExternalHttpsUrl(raw) {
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

function detectIpVersion(ip) {
  if (!ip) return '';
  return ip.includes(':') ? 'IPv6' : 'IPv4';
}

function normalizeTextKey(str) {
  if (!str || typeof str !== 'string') return '';
  const cleaned = str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  return CITY_ALIASES[cleaned] || cleaned;
}

function parseAsnSplit(rawAsn) {
  const str = String(rawAsn || '').trim();
  if (!str) return { asn: '', asname: '' };
  const m = str.match(/^(AS\d+|\d+)\s*(.*)$/i);
  if (!m) return { asn: str, asname: '' };
  const num = m[1].toUpperCase().startsWith('AS') ? m[1].toUpperCase() : `AS${m[1]}`;
  return { asn: num, asname: (m[2] || '').trim() };
}

async function ensureCooldownsLoaded() {
  if (cooldownsLoaded) return;
  cooldownsLoaded = true;
  try {
    if (chrome.storage?.session) {
      const res = await chrome.storage.session.get('provider_cooldowns');
      const saved = res?.provider_cooldowns;
      if (saved && typeof saved === 'object') {
        const now = Date.now();
        for (const [k, until] of Object.entries(saved)) {
          if (typeof until === 'number' && until > now) {
            providerCooldowns.set(k, until);
          }
        }
      }
    }
  } catch (_) {}
}

async function persistCooldowns() {
  try {
    if (chrome.storage?.session) {
      const now = Date.now();
      const obj = {};
      for (const [k, until] of providerCooldowns.entries()) {
        if (until > now) obj[k] = until;
      }
      await chrome.storage.session.set({ provider_cooldowns: obj });
    }
  } catch (_) {}
}

async function setProviderCooldown(name, durationMs) {
  const streak = (providerFailureStreaks.get(name) || 0) + 1;
  providerFailureStreaks.set(name, streak);
  const backoffMs = PROVIDER_COOLDOWN_MS * Math.pow(2, Math.min(streak - 1, 4));
  const finalMs = Math.max(durationMs || PROVIDER_COOLDOWN_MS, backoffMs);
  providerCooldowns.set(name, Date.now() + finalMs);
  await persistCooldowns();
}

async function clearProviderCooldown(name) {
  providerFailureStreaks.delete(name);
  if (providerCooldowns.delete(name)) {
    await persistCooldowns();
  }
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
      const entry = res[key];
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
    const oldestKey = memCache.keys().next().value;
    memCache.delete(oldestKey);
  }
  try {
    if (chrome.storage?.session) {
      await chrome.storage.session.set({ [key]: entry });
      const all = await chrome.storage.session.get(null);
      const geoEntries = Object.entries(all).filter(
        ([k]) => k.startsWith('geo_v3_') || k.startsWith('geo_v2_')
      );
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
        const excess = active.length - MAX_SESSION_CACHE_ITEMS;
        for (let i = 0; i < excess; i++) {
          toRemove.push(active[i][0]);
        }
      }
      if (toRemove.length) {
        await chrome.storage.session.remove(toRemove);
      }
    }
  } catch (_) {}
}

function parseRetryAfterMs(res) {
  const retryAfter = res.headers.get('Retry-After');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return seconds * 1000;
    }
    const parsedDate = Date.parse(retryAfter);
    if (Number.isFinite(parsedDate)) {
      return Math.max(0, parsedDate - Date.now());
    }
  }
  const xTtl = Number(res.headers.get('X-Ttl'));
  return Number.isFinite(xTtl) && xTtl > 0 ? xTtl * 1000 : 0;
}

async function fetchWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
        ...extraHeaders
      }
    });
    if (res.status === 429 || res.status === 403 || res.status >= 500) {
      const retryMs = parseRetryAfterMs(res);
      const err = new Error(`HTTP ${res.status}`);
      err.cooldownMs = Math.max(retryMs, PROVIDER_COOLDOWN_MS);
      throw err;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (_) {
      const err = new Error('Invalid JSON payload');
      err.cooldownMs = PROVIDER_COOLDOWN_MS;
      throw err;
    }
  } finally {
    clearTimeout(timer);
  }
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function compassBearing(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  const deg = (toDeg(Math.atan2(y, x)) + 360) % 360;
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}

function formatDistance(meters) {
  if (typeof meters !== 'number' || Number.isNaN(meters)) return '';
  if (meters < 1000) return `${Math.max(1, Math.round(meters))} m`;
  if (meters < 100000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters / 1000).toLocaleString()} km`;
}

// Speed-of-light fiber verification: c_fiber ~ 200 km/ms one-way -> ~100 km per 1ms RTT
function verifyDistanceWithRtt(distanceKm, rttMs) {
  if (!Number.isFinite(distanceKm) || !Number.isFinite(rttMs) || rttMs <= 0) {
    return { physicsStatus: 'unknown', maxPhysicsKm: null, physicsNote: '', vpnDetourScore: null, vpnDetourLabel: '' };
  }
  const theoreticalMaxKm = Math.round(rttMs * 100);
  const realisticMaxKm = Math.round(rttMs * 65);
  const expectedFiberRtt = distanceKm / 65 + 10;
  const detourRatio = rttMs / Math.max(10, expectedFiberRtt);

  let vpnDetourScore = Math.max(0, Math.min(100, Math.round((detourRatio - 1.2) * 35)));
  let vpnDetourLabel = '';
  if (detourRatio >= 2.5 && rttMs >= 65) {
    vpnDetourLabel = `Possible VPN or Proxy (Ping is ${detourRatio.toFixed(1)}x slower than normal)`;
  } else if (detourRatio >= 1.8 && rttMs >= 50) {
    vpnDetourLabel = `Slightly Slower Route (${detourRatio.toFixed(1)}x normal ping)`;
  }

  if (distanceKm > theoreticalMaxKm * 1.15) {
    return {
      physicsStatus: 'impossible',
      maxPhysicsKm: theoreticalMaxKm,
      vpnDetourScore: Math.max(vpnDetourScore, 75),
      vpnDetourLabel: 'Likely VPN / Wrong Map Pin',
      physicsNote: `Ping is ${rttMs}ms, which is too fast to be ${Math.round(distanceKm)} km away. They may be using a VPN or the map database is outdated.`
    };
  }
  if (distanceKm > realisticMaxKm * 1.25) {
    return {
      physicsStatus: 'unlikely',
      maxPhysicsKm: realisticMaxKm,
      vpnDetourScore: Math.max(vpnDetourScore, 45),
      vpnDetourLabel: 'Closer Than Map Shows',
      physicsNote: `Ping (${rttMs}ms) is faster than usual for ${Math.round(distanceKm)} km - they are probably closer than shown.`
    };
  }
  return {
    physicsStatus: 'consistent',
    maxPhysicsKm: realisticMaxKm,
    vpnDetourScore,
    vpnDetourLabel: vpnDetourLabel || 'Speed Check Passed',
    physicsNote: `Connection speed (${rttMs}ms ping) matches ~${Math.round(distanceKm)} km distance.`
  };
}

function extractPtrPopHint(rdns) {
  if (!rdns || typeof rdns !== 'string') return { ptrPopCode: '', ptrPopCity: '' };
  const lower = rdns.toLowerCase();
  const labels = lower.split('.');
  const hostTokens = labels
    .slice(0, Math.max(1, labels.length - 2))
    .join('.')
    .split(/[^a-z]+/)
    .filter((t) => t.length === 3);

  for (const tok of hostTokens) {
    if (PTR_POP_CODES[tok]) {
      return { ptrPopCode: tok.toUpperCase(), ptrPopCity: PTR_POP_CODES[tok] };
    }
  }
  const m = lower.match(/(?:^|[.-])([a-z]{3})\d{0,3}(?:[.-]|$)/g);
  if (m) {
    for (const part of m) {
      const code = part.replace(/[^a-z]/g, '').slice(0, 3);
      if (PTR_POP_CODES[code]) {
        return { ptrPopCode: code.toUpperCase(), ptrPopCity: PTR_POP_CODES[code] };
      }
    }
  }
  return { ptrPopCode: '', ptrPopCity: '' };
}

function analyzeRdnsAndIsp(record) {
  const rdns = (record.rdns || '').toLowerCase();
  const isp = (record.isp || '').toLowerCase();
  const org = (record.org || '').toLowerCase();
  const combined = `${rdns} ${isp} ${org}`;

  let ipAssignment = '';
  if (rdns) {
    if (/\b(dyn|dynamic|dhcp|pool|pppoe|dialup|nat|cgnat|subscriber|res)\b|[-.]dyn[-.]/i.test(rdns)) {
      ipAssignment = 'Dynamic IP';
    } else if (/\b(static|fixed|leased|corp|biz|dedicated)\b/i.test(rdns)) {
      ipAssignment = 'Static IP';
    }
  }

  const rdnsCellular = /\b(mobile|cellular|lte|4g|5g|3g|gprs|umts|hsdpa|wap|wireless)\b/i.test(rdns);
  const ispCellularOnly = /\b(wireless|mobility|cellular|mobile)\b/i.test(combined);
  const rdnsBroadband = /\b(broadband|fiber|fibernet|ftth|adsl|vdsl|dsl|cable|fttp|gpon|docsis)\b/i.test(combined);

  let accessTech = '';
  if (/\b(ftth|fttp|gpon|fiber|fibernet)\b/i.test(combined)) accessTech = 'FTTH / Fiber';
  else if (/\b(docsis|cable)\b/i.test(combined)) accessTech = 'DOCSIS Cable';
  else if (/\b(pppoe|adsl|vdsl|dsl|dialup)\b/i.test(combined)) accessTech = 'PPPoE / xDSL';
  else if (/\b(5g|lte|4g|cgnat|mobile|cellular)\b/i.test(combined)) accessTech = '4G/5G Cellular';

  return {
    ipAssignment,
    accessTech,
    inferredMobile: rdnsCellular || ispCellularOnly,
    inferredBroadband: rdnsBroadband,
    ...extractPtrPopHint(record.rdns)
  };
}

function classifySignal(record) {
  const hints = analyzeRdnsAndIsp(record);
  const isMobile = Boolean(record.mobile || (hints.inferredMobile && !hints.inferredBroadband));

  let base;
  if (record.candidateType === 'relay') {
    base = {
      signalClass: 'relay',
      connectionMode: 'Hidden by Chat Server',
      connectionShort: 'Server Relay',
      ipAssignment: hints.ipAssignment,
      signalLabel: 'Location Hidden by Chat Server',
      signalHint: 'The video chat routed this match through its own server, so the map shows the server city instead of the person.'
    };
  } else if (record.anycast) {
    base = {
      signalClass: 'hosting',
      connectionMode: 'Shared Server Network',
      connectionShort: 'Server Node',
      ipAssignment: hints.ipAssignment || 'Shared',
      signalLabel: 'Shared Server Network',
      signalHint: 'This IP belongs to a global server network, so it shows the nearest server hub.'
    };
  } else if (record.proxy) {
    base = {
      signalClass: 'proxy',
      connectionMode: 'VPN or Proxy',
      connectionShort: 'VPN / Proxy',
      ipAssignment: hints.ipAssignment,
      signalLabel: 'VPN or Proxy Detected',
      signalHint: 'This person is using a VPN or proxy, so the map shows their VPN server location, not their real city.'
    };
  } else if (record.hosting) {
    base = {
      signalClass: 'hosting',
      connectionMode: 'Cloud / Server IP',
      connectionShort: 'Server',
      ipAssignment: hints.ipAssignment,
      signalLabel: 'Cloud / Hosting Server',
      signalHint: 'This IP belongs to a server or data center rather than a regular home or mobile connection.'
    };
  } else if (isMobile) {
    base = {
      signalClass: 'mobile',
      connectionMode: 'Mobile Data (4G / 5G)',
      connectionShort: 'Mobile Data',
      ipAssignment: hints.ipAssignment || 'Carrier Network',
      signalLabel: 'Phone Mobile Data (4G / 5G)',
      signalHint: 'Mobile data routes through a regional carrier hub (can be 50–200 km from their exact town). Exact GPS is never shown.'
    };
  } else {
    base = {
      signalClass: 'fixed',
      connectionMode: 'Home Wi-Fi / Broadband',
      connectionShort: 'Home Wi-Fi',
      ipAssignment: hints.ipAssignment,
      signalLabel: 'Home Wi-Fi / Broadband',
      signalHint: 'Usually accurate to the person’s city or nearby area (within ~3–16 km of their internet provider hub).'
    };
  }

  if (record.consensusStatus === 'mixed' && record.totalDispersionKm) {
    base.signalHint = `Location sources disagree by ~${record.totalDispersionKm} km - the Country and State are reliable, while the exact city may vary.`;
  }

  return {
    ...base,
    ptrPopCode: hints.ptrPopCode,
    ptrPopCity: hints.ptrPopCity
  };
}

const PROVIDERS = {
  'ipinfo.io': async (ip) => {
    const url = ip
      ? `https://ipinfo.io/${encodeURIComponent(ip)}/json`
      : 'https://ipinfo.io/json';
    const d = await fetchWithTimeout(url);
    if (!d || d.error || d.bogon) {
      throw new Error(d?.error?.message || 'ipinfo.io failed');
    }
    const [latStr, lonStr] = typeof d.loc === 'string' ? d.loc.split(',') : [];
    const lat = latStr !== undefined && latStr !== '' ? Number(latStr) : null;
    const lon = lonStr !== undefined && lonStr !== '' ? Number(lonStr) : null;
    const orgRaw = d.org || '';
    const { asn, asname } = parseAsnSplit(orgRaw);
    const ispName = asname || orgRaw;
    const countryCode = (d.country || '').toUpperCase();
    const resolvedIp = d.ip || ip;

    return {
      ip: resolvedIp,
      ipVersion: detectIpVersion(resolvedIp),
      continent: '',
      country: countryNameFromCode(countryCode),
      countryCode,
      callingCode: '',
      capital: '',
      isEu: false,
      state: d.region || '',
      region: d.region || '',
      regionCode: '',
      city: d.city || '',
      district: '',
      postal: d.postal || '',
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
      timezone: d.timezone || '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: '',
      currencySymbol: '',
      isp: ispName,
      org: ispName,
      asn,
      asname,
      ispDomain: '',
      rdns: d.hostname || '',
      anycast: Boolean(d.anycast),
      mobile: false,
      proxy: false,
      hosting: false,
      provider: 'ipinfo.io'
    };
  },

  'ipquery.io': async (ip) => {
    if (!ip) {
      throw new Error('ipquery.io requires target IP');
    }
    const url = `https://api.ipquery.io/${encodeURIComponent(ip)}`;
    const d = await fetchWithTimeout(url);
    const loc = d?.location || {};
    if (!d || typeof d !== 'object' || !loc.country) {
      throw new Error('ipquery.io failed');
    }
    const ispObj = d.isp || {};
    const risk = d.risk || {};
    const resolvedIp = d.ip || ip;
    const { asn } = parseAsnSplit(ispObj.asn || '');

    return {
      ip: resolvedIp,
      ipVersion: detectIpVersion(resolvedIp),
      continent: '',
      country: loc.country || '',
      countryCode: (loc.country_code || '').toUpperCase(),
      callingCode: '',
      capital: '',
      isEu: false,
      state: loc.state || '',
      region: loc.state || '',
      regionCode: '',
      city: loc.city || '',
      district: '',
      postal: loc.zipcode || '',
      lat: typeof loc.latitude === 'number' ? loc.latitude : null,
      lon: typeof loc.longitude === 'number' ? loc.longitude : null,
      timezone: loc.timezone || '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: '',
      currencySymbol: '',
      isp: ispObj.isp || ispObj.org || '',
      org: ispObj.org || ispObj.isp || '',
      asn,
      asname: '',
      ispDomain: '',
      rdns: '',
      anycast: false,
      mobile: Boolean(risk.is_mobile),
      proxy: Boolean(risk.is_vpn || risk.is_proxy || risk.is_tor),
      hosting: Boolean(risk.is_datacenter),
      provider: 'ipquery.io'
    };
  },

  'ipwho.is': async (ip) => {
    const url = ip ? `https://ipwho.is/${encodeURIComponent(ip)}` : 'https://ipwho.is/';
    const d = await fetchWithTimeout(url);
    if (!d || d.success === false) {
      throw new Error(d?.message || 'ipwho.is failed');
    }
    const conn = d.connection || {};
    const tz = d.timezone || {};
    const curr = d.currency || {};
    const callingCode = d.calling_code
      ? (String(d.calling_code).startsWith('+') ? String(d.calling_code) : `+${d.calling_code}`)
      : '';
    return {
      ip: d.ip || ip,
      ipVersion: d.type || detectIpVersion(d.ip || ip),
      continent: d.continent || '',
      country: d.country || '',
      countryCode: (d.country_code || '').toUpperCase(),
      callingCode,
      capital: d.capital || '',
      isEu: Boolean(d.is_eu),
      state: d.region || '',
      region: d.region || '',
      regionCode: d.region_code || '',
      city: d.city || '',
      district: '',
      postal: d.postal || '',
      lat: typeof d.latitude === 'number' ? d.latitude : null,
      lon: typeof d.longitude === 'number' ? d.longitude : null,
      timezone: tz.id || '',
      tzAbbr: tz.abbr || '',
      isDst: typeof tz.is_dst === 'boolean' ? tz.is_dst : null,
      utcOffset: tz.utc ? `UTC${tz.utc}` : '',
      currency: curr.code || '',
      currencySymbol: curr.symbol || '',
      isp: conn.isp || conn.org || '',
      org: conn.org || '',
      asn: conn.asn ? `AS${conn.asn}` : '',
      asname: '',
      ispDomain: conn.domain || '',
      rdns: '',
      anycast: false,
      mobile: false,
      proxy: false,
      hosting: false,
      provider: 'ipwho.is'
    };
  },

  'freeipapi.com': async (ip) => {
    const url = ip
      ? `https://free.freeipapi.com/api/v1/json/${encodeURIComponent(ip)}`
      : 'https://free.freeipapi.com/api/v1/json/';
    const d = await fetchWithTimeout(url);
    if (!d || !d.countryName) {
      throw new Error('freeipapi.com failed');
    }
    const resolvedIp = d.ipAddress || ip;
    const phone = Array.isArray(d.phoneCodes) && d.phoneCodes.length ? `+${d.phoneCodes[0]}` : '';
    // Only use freeipapi timezone for single-timezone countries so US/RU/CA don't get America/Adak
    const tz = Array.isArray(d.timeZones) && d.timeZones.length === 1 ? d.timeZones[0] : '';
    const curr = Array.isArray(d.currencies) && d.currencies.length ? d.currencies[0] : '';
    const { asn } = parseAsnSplit(d.asn || '');

    return {
      ip: resolvedIp,
      ipVersion: d.ipVersion === 6 ? 'IPv6' : d.ipVersion === 4 ? 'IPv4' : detectIpVersion(resolvedIp),
      continent: d.continent || '',
      country: d.countryName || '',
      countryCode: (d.countryCode || '').toUpperCase(),
      callingCode: phone,
      capital: d.capital || '',
      isEu: false,
      state: d.regionName || '',
      region: d.regionName || '',
      regionCode: d.regionCode || '',
      city: d.cityName || '',
      district: '',
      postal: d.zipCode || '',
      lat: typeof d.latitude === 'number' ? d.latitude : null,
      lon: typeof d.longitude === 'number' ? d.longitude : null,
      timezone: tz,
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: curr,
      currencySymbol: '',
      isp: d.asnOrganization || '',
      org: d.asnOrganization || '',
      asn,
      asname: '',
      ispDomain: '',
      rdns: '',
      anycast: false,
      mobile: false,
      proxy: Boolean(d.isProxy),
      hosting: false,
      provider: 'freeipapi.com'
    };
  },

  'ipapi.is': async (ip) => {
    const url = ip
      ? `https://api.ipapi.is/?q=${encodeURIComponent(ip)}`
      : 'https://api.ipapi.is/';
    const d = await fetchWithTimeout(url);
    const loc = d?.location || {};
    const country = loc.country || d?.country || '';
    if (!d || d.error || !country) {
      throw new Error(d?.error || 'ipapi.is failed');
    }
    const compObj = typeof d.company === 'object' && d.company !== null ? d.company : {};
    const asnObj = typeof d.asn === 'object' && d.asn !== null ? d.asn : {};
    const companyName = typeof d.company === 'string' ? d.company : compObj.name || '';
    const parsedAsn =
      typeof d.asn === 'string'
        ? parseAsnSplit(d.asn)
        : asnObj.asn
          ? { asn: `AS${asnObj.asn}`, asname: asnObj.org || '' }
          : { asn: '', asname: '' };
    const lat = typeof loc.latitude === 'number' ? loc.latitude : d.lat;
    const lon = typeof loc.longitude === 'number' ? loc.longitude : d.lon;
    const resolvedIp = d.ip || ip;

    return {
      ip: resolvedIp,
      ipVersion: detectIpVersion(resolvedIp),
      continent: loc.continent || '',
      country,
      countryCode: (loc.country_code || d.country_code || '').toUpperCase(),
      callingCode: '',
      capital: '',
      isEu: Boolean(loc.is_eu_member),
      state: loc.state || d.region || '',
      region: loc.state || d.region || '',
      regionCode: '',
      city: loc.city || d.city || '',
      district: '',
      postal: loc.zip || d.zip || '',
      lat: typeof lat === 'number' ? lat : null,
      lon: typeof lon === 'number' ? lon : null,
      timezone: loc.timezone || d.timezone || '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: loc.currency_code || '',
      currencySymbol: '',
      isp: companyName || parsedAsn.asname || asnObj.org || parsedAsn.asn || '',
      org: asnObj.org || parsedAsn.asname || companyName || '',
      asn: parsedAsn.asn,
      asname: parsedAsn.asname,
      ispDomain: compObj.domain || asnObj.domain || '',
      rdns: d.hostname || '',
      anycast: Boolean(d.is_anycast),
      mobile: Boolean(d.is_mobile),
      proxy: Boolean(d.is_proxy || d.is_vpn || d.is_tor),
      hosting: Boolean(d.is_datacenter),
      provider: 'ipapi.is'
    };
  },

  'geojs.io': async (ip) => {
    const url = ip
      ? `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`
      : 'https://get.geojs.io/v1/ip/geo.json';
    const d = await fetchWithTimeout(url);
    if (!d || !d.country) {
      throw new Error('geojs.io failed');
    }
    const lat = d.latitude !== undefined && d.latitude !== 'nil' ? Number(d.latitude) : null;
    const lon = d.longitude !== undefined && d.longitude !== 'nil' ? Number(d.longitude) : null;
    const resolvedIp = d.ip || ip;
    return {
      ip: resolvedIp,
      ipVersion: detectIpVersion(resolvedIp),
      continent: d.continent_code || '',
      country: d.country || '',
      countryCode: (d.country_code || '').toUpperCase(),
      callingCode: '',
      capital: '',
      isEu: false,
      state: d.region || '',
      region: d.region || '',
      regionCode: '',
      city: d.city || '',
      district: '',
      postal: '',
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
      timezone: d.timezone || '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: '',
      currencySymbol: '',
      isp: d.organization_name || d.organization || '',
      org: d.organization_name || '',
      asn: d.asn ? `AS${d.asn}` : '',
      asname: '',
      ispDomain: '',
      rdns: '',
      anycast: false,
      mobile: false,
      proxy: false,
      hosting: false,
      provider: 'geojs.io'
    };
  },

  'ipapi.co': async (ip) => {
    const url = ip
      ? `https://ipapi.co/${encodeURIComponent(ip)}/json/`
      : 'https://ipapi.co/json/';
    const d = await fetchWithTimeout(url);
    if (!d || d.error || !d.country_name) {
      throw new Error(d?.reason || 'ipapi.co failed');
    }
    const resolvedIp = d.ip || ip;
    return {
      ip: resolvedIp,
      ipVersion: d.version || detectIpVersion(resolvedIp),
      continent: d.continent_code || '',
      country: d.country_name || '',
      countryCode: (d.country_code || '').toUpperCase(),
      callingCode: d.country_calling_code || '',
      capital: d.country_capital || '',
      isEu: Boolean(d.in_eu),
      state: d.region || '',
      region: d.region || '',
      regionCode: d.region_code || '',
      city: d.city || '',
      district: '',
      postal: d.postal || '',
      lat: typeof d.latitude === 'number' ? d.latitude : null,
      lon: typeof d.longitude === 'number' ? d.longitude : null,
      timezone: d.timezone || '',
      tzAbbr: '',
      isDst: null,
      utcOffset: d.utc_offset ? `UTC${d.utc_offset.slice(0, 3)}:${d.utc_offset.slice(3)}` : '',
      currency: d.currency || '',
      currencySymbol: '',
      isp: d.org || '',
      org: d.org || '',
      asn: d.asn || '',
      asname: '',
      ispDomain: '',
      rdns: '',
      anycast: false,
      mobile: false,
      proxy: false,
      hosting: false,
      provider: 'ipapi.co'
    };
  },

  'ip.sb': async (ip) => {
    const url = ip
      ? `https://api.ip.sb/geoip/${encodeURIComponent(ip)}`
      : 'https://api.ip.sb/geoip';
    const d = await fetchWithTimeout(url);
    if (!d || !d.country) {
      throw new Error('ip.sb failed');
    }
    const resolvedIp = d.ip || ip;
    return {
      ip: resolvedIp,
      ipVersion: detectIpVersion(resolvedIp),
      continent: d.continent_code || '',
      country: d.country || '',
      countryCode: (d.country_code || '').toUpperCase(),
      callingCode: '',
      capital: '',
      isEu: false,
      state: d.region || '',
      region: d.region || '',
      regionCode: d.region_code || '',
      city: d.city || '',
      district: '',
      postal: d.postal_code || '',
      lat: typeof d.latitude === 'number' ? d.latitude : null,
      lon: typeof d.longitude === 'number' ? d.longitude : null,
      timezone: d.timezone || '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: '',
      currencySymbol: '',
      isp: d.isp || d.asn_organization || d.organization || '',
      org: d.asn_organization || d.organization || '',
      asn: d.asn ? `AS${d.asn}` : '',
      asname: '',
      ispDomain: '',
      rdns: '',
      anycast: false,
      mobile: false,
      proxy: false,
      hosting: false,
      provider: 'ip.sb'
    };
  }
};

async function queryDbIp(ip) {
  try {
    const d = await fetchWithTimeout(`https://api.db-ip.com/v2/free/${encodeURIComponent(ip)}`, 2800);
    if (!d || d.errorCode || (!d.city && !d.countryName)) return null;
    return {
      ip: d.ipAddress || ip,
      ipVersion: detectIpVersion(ip),
      continent: d.continentName || '',
      country: d.countryName || '',
      countryCode: (d.countryCode || '').toUpperCase(),
      callingCode: '',
      capital: '',
      isEu: false,
      state: d.stateProv || '',
      region: d.stateProv || '',
      regionCode: d.stateProvCode || '',
      city: d.city || '',
      district: '',
      postal: '',
      lat: null,
      lon: null,
      timezone: '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: '',
      currencySymbol: '',
      isp: '',
      org: '',
      asn: '',
      asname: '',
      ispDomain: '',
      rdns: '',
      anycast: false,
      mobile: false,
      proxy: false,
      hosting: false,
      provider: 'db-ip.com'
    };
  } catch (_) {
    return null;
  }
}

async function queryIpGuide(ip) {
  try {
    const d = await fetchWithTimeout(`https://ip.guide/${encodeURIComponent(ip)}`, 2500);
    const loc = d?.location;
    const as = d?.network?.autonomous_system;
    if (!loc || (!loc.city && typeof loc.latitude !== 'number')) return null;
    return {
      ip: d.ip || ip,
      ipVersion: detectIpVersion(ip),
      continent: '',
      country: loc.country || '',
      countryCode: (as?.country || '').toUpperCase(),
      callingCode: '',
      capital: '',
      isEu: false,
      state: '',
      region: '',
      regionCode: '',
      city: loc.city || '',
      district: '',
      postal: '',
      lat: typeof loc.latitude === 'number' ? loc.latitude : null,
      lon: typeof loc.longitude === 'number' ? loc.longitude : null,
      timezone: loc.timezone || '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: '',
      currencySymbol: '',
      isp: as?.organization || as?.name || '',
      org: as?.organization || '',
      asn: as?.asn ? `AS${as.asn}` : '',
      asname: as?.name || '',
      ispDomain: '',
      rdns: '',
      bgpPrefix: d?.network?.cidr || '',
      anycast: false,
      mobile: false,
      proxy: false,
      hosting: false,
      provider: 'ip.guide'
    };
  } catch (_) {
    return null;
  }
}

async function queryRipeWhois(ip) {
  try {
    const d = await fetchWithTimeout(
      `https://stat.ripe.net/data/whois/data.json?resource=${encodeURIComponent(ip)}`,
      3600
    );
    const records = Array.isArray(d?.data?.records) ? d.data.records : [];
    if (!records.length) return null;

    let netname = '';
    let range = '';
    let org = '';
    let geofeedUrl = '';

    for (const block of records) {
      if (!Array.isArray(block)) continue;
      for (const entry of block) {
        const k = String(entry?.key || '').toLowerCase();
        const v = String(entry?.value || '').trim();
        if (!v) continue;
        if (!netname && (k === 'netname' || k === 'net-name')) netname = v;
        if (!range && (k === 'netrange' || k === 'inetnum' || k === 'inet6num' || k === 'cidr')) range = v;
        if (!org && (k === 'organization' || k === 'org-name' || k === 'descr' || k === 'owner')) org = v;
        if (!geofeedUrl && (k === 'geofeed' || k === 'remarks' || k === 'comment')) {
          const m = v.match(/(https:\/\/[^\s,;]+)/i);
          if (m && (/geofeed/i.test(k) || /geofeed/i.test(v))) {
            geofeedUrl = m[1];
          }
        }
      }
    }

    if (!netname && !range && !org && !geofeedUrl) return null;
    return {
      rdapNetname: netname,
      rdapRange: range,
      rdapOrg: org,
      rdapGeofeedUrl: isSafeExternalHttpsUrl(geofeedUrl) ? geofeedUrl : ''
    };
  } catch (_) {
    return null;
  }
}

async function queryRdap(ip) {
  try {
    const d = await fetchWithTimeout(`https://rdap.org/ip/${encodeURIComponent(ip)}`, 3200);
    if (!d) return await queryRipeWhois(ip);
    const links = Array.isArray(d.links) ? d.links : [];
    const geofeedLink = links.find((l) => String(l.rel || '').toLowerCase() === 'geofeed')?.href || '';
    const remarksText = Array.isArray(d.remarks)
      ? d.remarks.map((r) => (Array.isArray(r.description) ? r.description.join(' ') : '')).join(' ')
      : '';
    const remarkGeofeed = remarksText.match(/geofeed[:\s]+(https:\/\/[^\s,;]+)/i)?.[1] || '';

    let rdapOrg = '';
    if (Array.isArray(d.entities)) {
      for (const ent of d.entities) {
        const vcard = ent?.vcardArray?.[1];
        if (Array.isArray(vcard)) {
          const fn = vcard.find((row) => row[0] === 'fn');
          if (fn && fn[3] && !/abuse|irt|mnt/i.test(String(fn[3]))) {
            rdapOrg = String(fn[3]);
            break;
          }
        }
      }
    }

    const candidateGeofeed = geofeedLink || remarkGeofeed || '';
    return {
      rdapNetname: d.name || '',
      rdapRange: d.handle || '',
      rdapOrg,
      rdapGeofeedUrl: isSafeExternalHttpsUrl(candidateGeofeed) ? candidateGeofeed : ''
    };
  } catch (_) {
    return await queryRipeWhois(ip);
  }
}

function ip4ToUint32(ip) {
  const parts = String(ip || '').split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    num = ((num << 8) | n) >>> 0;
  }
  return num;
}

function ip4InCidr(ip, cidr) {
  const [net, prefixStr] = String(cidr || '').split('/');
  const prefix = Number(prefixStr);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
  const ipNum = ip4ToUint32(ip);
  const netNum = ip4ToUint32(net);
  if (ipNum === null || netNum === null) return false;
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipNum & mask) === (netNum & mask);
}

async function queryRdapGeofeed(geofeedUrl, ip) {
  if (!isSafeExternalHttpsUrl(geofeedUrl) || !isValidIPv4(ip)) return null;
  const cacheKey = `geofeed_${ip}`;
  const cached = await getSessionCached(cacheKey);
  if (cached) return cached;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(geofeedUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const text = await res.text();
    const lines = text.split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      if (cols.length >= 4 && ip4InCidr(ip, cols[0])) {
        const out = {
          countryCode: (cols[1] || '').toUpperCase(),
          region: cols[2] || '',
          city: cols[3] || '',
          postal: cols[4] || ''
        };
        await setSessionCached(cacheKey, out);
        return out;
      }
    }
  } catch (_) {}
  return null;
}

async function queryPeeringDb(asnStr) {
  const numMatch = String(asnStr || '').match(/(\d+)/);
  if (!numMatch) return null;
  const asnNum = numMatch[1];
  const cacheKey = `pdb_as${asnNum}`;
  const cached = await getSessionCached(cacheKey);
  if (cached) return cached;

  try {
    const d = await fetchWithTimeout(`https://www.peeringdb.com/api/net?asn=${asnNum}`, 2600);
    const net = Array.isArray(d?.data) ? d.data[0] : null;
    if (!net) return null;
    const info = {
      peeringType: net.info_type || '',
      peeringScope: net.info_scope || '',
      peeringName: net.name || ''
    };
    await setSessionCached(cacheKey, info);
    return info;
  } catch (_) {
    return null;
  }
}

async function queryRipeMaxMind(ip) {
  try {
    const d = await fetchWithTimeout(
      `https://stat.ripe.net/data/maxmind-geo-lite/data.json?resource=${encodeURIComponent(ip)}`,
      3200
    );
    const loc = d?.data?.located_resources?.[0]?.locations?.[0];
    if (!loc || typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number') return null;
    const cc = (loc.country || '').toUpperCase();
    return {
      ip,
      ipVersion: detectIpVersion(ip),
      continent: '',
      country: countryNameFromCode(cc),
      countryCode: cc,
      callingCode: '',
      capital: '',
      isEu: false,
      state: '',
      region: '',
      regionCode: '',
      city: loc.city || '',
      district: '',
      postal: '',
      lat: loc.latitude,
      lon: loc.longitude,
      timezone: '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: '',
      currencySymbol: '',
      isp: '',
      org: '',
      asn: '',
      asname: '',
      ispDomain: '',
      rdns: '',
      anycast: false,
      mobile: false,
      proxy: false,
      hosting: false,
      provider: 'ripe-maxmind'
    };
  } catch (_) {
    return null;
  }
}

async function queryRipeIpmap(ip) {
  try {
    const d = await fetchWithTimeout(
      `https://ipmap-api.ripe.net/v1/locate/${encodeURIComponent(ip)}/best?client=peerpulse-extension`,
      3200
    );
    const loc = d?.location;
    if (!loc || typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number') return null;
    const cc = (loc.countryCodeAlpha2 || '').toUpperCase();
    return {
      ip,
      ipVersion: detectIpVersion(ip),
      continent: '',
      country: loc.countryName || countryNameFromCode(cc),
      countryCode: cc,
      callingCode: '',
      capital: '',
      isEu: false,
      state: loc.stateName || '',
      region: loc.stateName || '',
      regionCode: loc.stateIsoCode || '',
      city: loc.cityName || loc.cityNameAscii || '',
      district: '',
      postal: '',
      lat: loc.latitude,
      lon: loc.longitude,
      timezone: '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: '',
      currencySymbol: '',
      isp: '',
      org: '',
      asn: '',
      asname: '',
      ispDomain: '',
      rdns: '',
      anycast: false,
      mobile: false,
      proxy: false,
      hosting: false,
      ipmapScore: typeof loc.score === 'number' ? loc.score : null,
      ipmapIata: loc.iataCode || '',
      provider: 'ripe-ipmap'
    };
  } catch (_) {
    return null;
  }
}

async function queryRipeNetworkInfo(ip) {
  try {
    const d = await fetchWithTimeout(
      `https://stat.ripe.net/data/network-info/data.json?resource=${encodeURIComponent(ip)}`,
      2800
    );
    const info = d?.data;
    if (!info) return null;
    return {
      bgpPrefix: info.prefix || '',
      bgpAsns: Array.isArray(info.asns) ? info.asns.map((a) => `AS${a}`) : []
    };
  } catch (_) {
    return null;
  }
}

function buildArpaName(ip) {
  if (isValidIPv4(ip)) {
    return `${ip.split('.').reverse().join('.')}.in-addr.arpa`;
  }
  if (isValidIPv6(ip)) {
    const [left, right] = ip.toLowerCase().split('::');
    const l = left ? left.split(':') : [];
    const r = right ? right.split(':') : [];
    const missing = 8 - (l.length + r.length);
    const full = [
      ...l,
      ...Array(Math.max(0, missing)).fill('0'),
      ...r
    ].map((g) => g.padStart(4, '0'));
    return `${full.join('').split('').reverse().join('.')}.ip6.arpa`;
  }
  return '';
}

async function queryDohPtr(ip) {
  const arpa = buildArpaName(ip);
  if (!arpa) return '';
  try {
    const d = await fetchWithTimeout(
      `https://dns.google/resolve?name=${encodeURIComponent(arpa)}&type=PTR`,
      2200
    );
    if (d?.Status === 0 && Array.isArray(d.Answer) && d.Answer.length) {
      const ptr = d.Answer.find((a) => a.type === 12 && a.data)?.data || '';
      return ptr.replace(/\.$/, '');
    }
  } catch (_) {}
  return '';
}

async function queryGeoIpLookupIo(ip) {
  try {
    const d = await fetchWithTimeout(
      `https://json.geoiplookup.io/${encodeURIComponent(ip)}`,
      2800
    );
    if (!d || d.error || d.success === false) return null;
    const cc = String(d.country_code || '').toUpperCase();
    const asnParsed = d.asn_number
      ? { asn: `AS${d.asn_number}`, asname: d.asn_org || '' }
      : parseAsnSplit(d.asn || '');
    return {
      provider: 'geoiplookup.io',
      ip: d.ip || ip,
      ipVersion: detectIpVersion(d.ip || ip),
      continent: d.continent_name || '',
      country: d.country_name || countryNameFromCode(cc),
      countryCode: cc,
      state: d.region || '',
      region: d.region || '',
      city: d.city || '',
      district: d.district || '',
      postal: d.postal_code || '',
      lat: typeof d.latitude === 'number' ? d.latitude : null,
      lon: typeof d.longitude === 'number' ? d.longitude : null,
      timezone: d.timezone_name || '',
      currency: d.currency_code || '',
      isp: d.isp || d.asn_org || '',
      org: d.org || d.asn_org || '',
      asn: asnParsed.asn,
      asname: asnParsed.asname,
      rdns: d.hostname && d.hostname !== (d.ip || ip) ? d.hostname : '',
      anycast: false,
      proxy: false,
      hosting: /hosting|datacenter|cloud/i.test(String(d.connection_type || '')),
      mobile: /cellular|mobile/i.test(String(d.connection_type || ''))
    };
  } catch (_) {
    return null;
  }
}

async function queryRipeRpki(asnStr, prefix) {
  const numMatch = String(asnStr || '').match(/(\d+)/);
  if (!numMatch || !prefix || !prefix.includes('/')) return '';
  const asn = numMatch[1];
  const cacheKey = `rpki_${asn}_${prefix}`;
  const cached = await getSessionCached(cacheKey);
  if (cached) return cached;
  try {
    const d = await fetchWithTimeout(
      `https://stat.ripe.net/data/rpki-validation/data.json?resource=${asn}&prefix=${encodeURIComponent(prefix)}`,
      2400
    );
    const status = String(d?.data?.status || '').toLowerCase();
    if (status) {
      await setSessionCached(cacheKey, status);
      return status;
    }
  } catch (_) {}
  return '';
}

async function queryShodanInternetDb(ip) {
  const cacheKey = `shodan_${ip}`;
  const cached = await getSessionCached(cacheKey);
  if (cached) return cached;
  try {
    const d = await fetchWithTimeout(
      `https://internetdb.shodan.io/${encodeURIComponent(ip)}`,
      2800
    );
    const out = {
      shodanPorts: Array.isArray(d?.ports) ? d.ports.slice(0, 12) : [],
      shodanCpes: Array.isArray(d?.cpes) ? d.cpes.slice(0, 6) : [],
      shodanTags: Array.isArray(d?.tags) ? d.tags : [],
      shodanHostnames: Array.isArray(d?.hostnames) ? d.hostnames.slice(0, 4) : [],
      shodanVulns: Array.isArray(d?.vulns) ? d.vulns : []
    };
    await setSessionCached(cacheKey, out);
    return out;
  } catch (_) {
    return null;
  }
}

async function queryNominatimReverse(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const key = `nom_${lat.toFixed(2)}_${lon.toFixed(2)}`;
  const cached = await getSessionCached(key);
  if (cached) return cached;
  try {
    const d = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=16&addressdetails=1`,
      3000,
      { 'User-Agent': 'PeerPulse/3.0 (WebRTC Network Diagnostics)' }
    );
    const addr = d?.address || {};
    const out = {
      postal: addr.postcode || '',
      district: addr.city_district || addr.suburb || addr.county || '',
      city: addr.city || addr.town || addr.village || addr.state_district || '',
      state: addr.state || ''
    };
    await setSessionCached(key, out);
    return out;
  } catch (_) {
    return null;
  }
}

async function queryProviderSafe(name, ip) {
  await ensureCooldownsLoaded();
  const blockedUntil = providerCooldowns.get(name) || 0;
  if (Date.now() < blockedUntil) return null;
  try {
    const res = await PROVIDERS[name](ip);
    await clearProviderCooldown(name);
    return res;
  } catch (err) {
    if (err?.cooldownMs) {
      await setProviderCooldown(name, err.cooldownMs);
    }
    return null;
  }
}

async function querySelfIpAnyProvider() {
  const candidates = ['ipinfo.io', 'ipwho.is', 'ipapi.is', 'freeipapi.com', 'ip.sb', 'geojs.io', 'ipapi.co'];
  let lastErr = null;
  for (const name of candidates) {
    try {
      const res = await PROVIDERS[name]('');
      if (res && isValidPublicIpSyntax(res.ip)) {
        return res;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Could not detect your public IP');
}

async function getSelfCoords() {
  const cached = await getSessionCached('self_coords');
  if (cached) return cached;
  try {
    const d = await querySelfIpAnyProvider();
    if (typeof d?.lat === 'number' && typeof d?.lon === 'number') {
      const coords = { ip: d.ip, lat: d.lat, lon: d.lon };
      await setSessionCached('self_coords', coords);
      return coords;
    }
  } catch (_) {}
  return null;
}

function attachDistanceAndPhysics(record, selfCoords) {
  let updated = { ...record };

  if (
    selfCoords &&
    typeof updated.lat === 'number' &&
    typeof updated.lon === 'number' &&
    typeof selfCoords.lat === 'number' &&
    typeof selfCoords.lon === 'number'
  ) {
    if (updated.ip && selfCoords.ip && updated.ip === selfCoords.ip) {
      updated.distanceKm = 0;
      updated.bearingFromUser = '';
      updated.distanceText = 'Your current IP';
    } else {
      const meters = haversineMeters(selfCoords.lat, selfCoords.lon, updated.lat, updated.lon);
      const bearing = compassBearing(selfCoords.lat, selfCoords.lon, updated.lat, updated.lon);
      updated.distanceKm = Math.round((meters / 1000) * 10) / 10;
      updated.bearingFromUser = bearing;
      updated.distanceText = `~${formatDistance(meters)} ${bearing} from you`;
    }
  }

  const physics = verifyDistanceWithRtt(updated.distanceKm, updated.rttMs);
  updated.physicsStatus = physics.physicsStatus;
  updated.maxPhysicsKm = physics.maxPhysicsKm;
  updated.physicsNote = physics.physicsNote;
  updated.vpnDetourScore = physics.vpnDetourScore ?? null;
  updated.vpnDetourLabel = physics.vpnDetourLabel || '';
  return updated;
}

function buildFullLocationText(rec) {
  const parts = [
    rec.district || '',
    rec.city || '',
    rec.state || rec.region || '',
    rec.postal || '',
    rec.country || ''
  ].filter((val, idx, arr) => Boolean(val) && arr.indexOf(val) === idx);
  return parts.join(' • ') || 'Location details unavailable';
}

// Weighted Spatial Haversine clustering (groups providers within threshold + city alias + PTR PoP boost)
function computeSpatialConsensus(primary, allResults, extraSignals = {}, clusterThresholdKm = CLUSTER_THRESHOLD_KM) {
  const dedupedMap = new Map();
  for (const r of allResults) {
    if (!r || (!r.city && !r.state && !Number.isFinite(r.lat))) continue;
    if (!dedupedMap.has(r.provider)) dedupedMap.set(r.provider, r);
  }
  const valid = [...dedupedMap.values()];
  if (!valid.length) return { ...primary, enriched: true };

  const ptrPopCityKey = normalizeTextKey(extraSignals.ptrPopCity || '');
  const isIpv6 = (primary.ipVersion || detectIpVersion(primary.ip || '')) === 'IPv6';
  const getWeight = (r) => {
    let base = PROVIDER_WEIGHTS[r.provider] ?? 1.0;
    if (r.provider === 'ripe-ipmap' && (r.ipmapScore >= 5 || r.ipmapGeofeed)) {
      base = 2.2;
    }
    if (!r.city) {
      // Country-centroid responses (no city field) should not distort city clusters
      base *= 0.35;
    }
    if (isIpv6 && r.provider !== 'ripe-ipmap') {
      base *= 0.55;
    }
    return base;
  };

  const scoreClusterByLineage = (items) => {
    const lineageSeen = new Map();
    let total = 0;
    const sorted = [...items].sort((a, b) => getWeight(b) - getWeight(a));
    for (const item of sorted) {
      const lineage = PROVIDER_LINEAGE[item.provider] || item.provider;
      const count = lineageSeen.get(lineage) || 0;
      const factor = count === 0 ? 1 : count === 1 ? 0.5 : 0.25;
      total += getWeight(item) * factor;
      lineageSeen.set(lineage, count + 1);
    }
    return { total, uniqueLineages: lineageSeen.size };
  };

  const withCoords = valid.filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon));
  const cityOnlyResults = valid.filter((r) => !Number.isFinite(r.lat) && r.city);

  let bestCluster = [];
  let bestScore = -1;

  for (const anchor of withCoords) {
    const cluster = withCoords.filter(
      (p) => haversineMeters(anchor.lat, anchor.lon, p.lat, p.lon) / 1000 <= clusterThresholdKm
    );
    let { total: score } = scoreClusterByLineage(cluster);

    const clusterCityKeys = new Set(cluster.map((c) => normalizeTextKey(c.city)).filter(Boolean));
    for (const cOnly of cityOnlyResults) {
      if (clusterCityKeys.has(normalizeTextKey(cOnly.city))) {
        score += getWeight(cOnly) * 0.75;
      }
    }
    if (ptrPopCityKey && clusterCityKeys.has(ptrPopCityKey)) {
      score += 1.5;
    }

    if (
      score > bestScore ||
      (score === bestScore && cluster.length > bestCluster.length) ||
      (score === bestScore && cluster.length === bestCluster.length && cluster.some((c) => c.provider === primary.provider))
    ) {
      bestScore = score;
      bestCluster = cluster;
    }
  }

  let medianLat = typeof primary.lat === 'number' ? primary.lat : null;
  let medianLon = typeof primary.lon === 'number' ? primary.lon : null;
  let clusterRadiusKm = 15;
  let totalDispersionKm = 0;

  if (bestCluster.length) {
    const sortedLat = bestCluster.map((p) => p.lat).sort((a, b) => a - b);
    const sortedLon = bestCluster.map((p) => p.lon).sort((a, b) => a - b);
    const mid = Math.floor(bestCluster.length / 2);
    medianLat = bestCluster.length % 2
      ? sortedLat[mid]
      : (sortedLat[mid - 1] + sortedLat[mid]) / 2;
    medianLon = bestCluster.length % 2
      ? sortedLon[mid]
      : (sortedLon[mid - 1] + sortedLon[mid]) / 2;

    const maxClusterDist = Math.max(
      ...bestCluster.map((p) => haversineMeters(medianLat, medianLon, p.lat, p.lon) / 1000)
    );
    const maxTotalDist = Math.max(
      ...withCoords.map((p) => haversineMeters(medianLat, medianLon, p.lat, p.lon) / 1000)
    );
    clusterRadiusKm = bestCluster.length === 1 ? 35 : Math.max(5, Math.round(maxClusterDist));
    totalDispersionKm = Math.round(maxTotalDist);
  }

  let winner =
    bestCluster.find((x) => x.provider === primary.provider && x.city) ||
    bestCluster.find((x) => x.provider === 'ripe-ipmap' && x.city) ||
    bestCluster.find((x) => x.provider === 'ipquery.io' && x.city) ||
    bestCluster.find((x) => x.provider === 'ipwho.is' && x.city) ||
    bestCluster.find((x) => x.provider === 'ipinfo.io' && x.city) ||
    bestCluster.find((x) => x.provider === 'ipapi.is' && x.city) ||
    bestCluster.find((x) => x.city) ||
    primary;

  const clusterCityKeys = new Set(bestCluster.map((c) => normalizeTextKey(c.city)).filter(Boolean));
  const cityOnlyMatches = cityOnlyResults.filter((c) => clusterCityKeys.has(normalizeTextKey(c.city)));
  const totalAgreeCount = bestCluster.length + cityOnlyMatches.length;
  const totalSources = withCoords.length + cityOnlyResults.length;
  const ptrConfirmed = Boolean(ptrPopCityKey && clusterCityKeys.has(ptrPopCityKey));

  let consensusStatus = 'single';
  let consensusLabel = `1 Source (${primary.provider})`;

  if (totalSources >= 2) {
    const ratio = bestCluster.length / Math.max(1, withCoords.length);
    if (ratio === 1) {
      consensusStatus = 'verified';
      consensusLabel = `High Match (${totalAgreeCount}/${totalSources} sources agree • ±${clusterRadiusKm} km${ptrConfirmed ? ' • Verified' : ''})`;
    } else if (bestCluster.length >= 2) {
      consensusStatus = 'majority';
      consensusLabel = `Likely Area (${totalAgreeCount}/${totalSources} sources agree • ±${clusterRadiusKm} km${ptrConfirmed ? ' • Verified' : ''})`;
    } else {
      consensusStatus = 'mixed';
      consensusLabel = `Approximate Area (${totalSources} sources • ${totalDispersionKm} km spread)`;
    }
  } else {
    const cityCounts = new Map();
    for (const r of valid) {
      const k = normalizeTextKey(r.city);
      if (!k) continue;
      if (!cityCounts.has(k)) cityCounts.set(k, []);
      cityCounts.get(k).push(r);
    }
    if (cityCounts.size === 1 && valid.length >= 2) {
      consensusStatus = 'verified';
      consensusLabel = `High Match (${valid.length}/${valid.length} sources agree)`;
    }
  }

  const ratioScore = totalSources ? (totalAgreeCount / totalSources) * 65 : 25;
  const radiusPenalty = Math.min(20, Math.round(clusterRadiusKm / 4));
  const ptrBonus = ptrConfirmed ? 15 : 0;
  const ipmapBonus = bestCluster.some((r) => r.provider === 'ripe-ipmap') ? 10 : 0;
  const accuracyScore = Math.max(15, Math.min(99, Math.round(ratioScore + (25 - radiusPenalty) + ptrBonus + ipmapBonus)));
  const accuracyConfidence = accuracyScore >= 75 ? 'High' : accuracyScore >= 50 ? 'Medium' : 'Low (Roaming / Split)';

  const breakdown = valid.map((r) => ({
    provider: r.provider,
    city: r.city || '-',
    state: r.state || r.region || '-',
    postal: r.postal || '',
    lat: typeof r.lat === 'number' ? r.lat : null,
    lon: typeof r.lon === 'number' ? r.lon : null
  }));

  const dbCitiesText = breakdown
    .map((b) => `${b.provider.replace('.io', '').replace('.is', '').replace('.com', '')}: ${b.city}`)
    .join(' • ');

  const firstProp = (getter) => {
    const searchOrder = bestCluster.length
      ? [winner, ...bestCluster, ...valid]
      : [winner, primary, ...valid];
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

  const ipmapItem = valid.find((r) => r.provider === 'ripe-ipmap');

  const postalVotes = new Map();
  const winnerCityKey = normalizeTextKey(clusterFirstProp((r) => r.city));
  for (const r of (bestCluster.length ? bestCluster : valid)) {
    const p = String(r.postal || '').trim();
    if (!p) continue;
    const cityMatch = winnerCityKey && normalizeTextKey(r.city) === winnerCityKey ? 1.5 : 1.0;
    postalVotes.set(p, (postalVotes.get(p) || 0) + getWeight(r) * cityMatch);
  }
  let votedPostal = '';
  let bestPostalScore = -1;
  for (const [p, s] of postalVotes.entries()) {
    if (s > bestPostalScore) {
      bestPostalScore = s;
      votedPostal = p;
    }
  }

  const merged = {
    ...winner,
    ip: firstProp((r) => r.ip),
    ipVersion: firstProp((r) => r.ipVersion),
    continent: firstProp((r) => r.continent),
    country: clusterFirstProp((r) => r.country),
    countryCode: clusterFirstProp((r) => r.countryCode),
    callingCode: firstProp((r) => r.callingCode),
    capital: firstProp((r) => r.capital),
    isEu: valid.some((r) => r.isEu),
    state: clusterFirstProp((r) => r.state),
    region: clusterFirstProp((r) => r.region),
    city: clusterFirstProp((r) => r.city),
    district: clusterFirstProp((r) => r.district),
    postal: votedPostal || clusterFirstProp((r) => r.postal),
    postalSource: votedPostal ? 'cluster-vote' : '',
    lat: medianLat !== null ? Number(medianLat.toFixed(5)) : null,
    lon: medianLon !== null ? Number(medianLon.toFixed(5)) : null,
    timezone: firstProp((r) => r.timezone),
    tzAbbr: firstProp((r) => r.tzAbbr),
    isDst: valid.find((r) => typeof r.isDst === 'boolean')?.isDst ?? null,
    utcOffset: firstProp((r) => r.utcOffset),
    currency: firstProp((r) => r.currency),
    currencySymbol: firstProp((r) => r.currencySymbol),
    isp: firstProp((r) => r.isp),
    org: firstProp((r) => r.org),
    asn: firstProp((r) => r.asn),
    asname: firstProp((r) => r.asname),
    ispDomain: firstProp((r) => r.ispDomain),
    bgpPrefix: firstProp((r) => r.bgpPrefix),
    rdns: firstProp((r) => r.rdns),
    anycast: valid.some((r) => r.anycast === true),
    mobile: valid.some((r) => r.mobile === true),
    proxy: valid.some((r) => r.proxy === true),
    hosting: valid.some((r) => r.hosting === true),
    provider: winner.provider,
    consensusStatus,
    consensusLabel,
    clusterRadiusKm,
    totalDispersionKm,
    agreeCount: totalAgreeCount,
    totalDbCount: totalSources || valid.length,
    accuracyScore,
    accuracyConfidence,
    ptrConfirmed,
    dbCitiesText,
    providerBreakdown: breakdown,
    ipmapIata: ipmapItem?.ipmapIata || '',
    ipmapScore: ipmapItem?.ipmapScore ?? null,
    enriched: true
  };

  merged.fullLocationText = buildFullLocationText(merged);
  return merged;
}

async function getProviderOrder() {
  const { preferredProvider } = await chrome.storage.local.get(['preferredProvider']);
  if (preferredProvider && PROVIDERS[preferredProvider]) {
    return [
      preferredProvider,
      ...DEFAULT_ORDER.filter((name) => name !== preferredProvider)
    ];
  }
  return DEFAULT_ORDER;
}

async function resolveFastIpGeo(ip, forceRefresh = false) {
  await ensureCooldownsLoaded();
  const order = await getProviderOrder();
  const cacheKey = `geo_v3_${order[0]}_${ip}`;
  if (!forceRefresh) {
    const cached = await getSessionCached(cacheKey);
    if (cached) return cached;
  }

  const inflightKey = `${order[0]}_${ip}`;
  if (!forceRefresh && inflightRequests.has(inflightKey)) {
    return inflightRequests.get(inflightKey);
  }

  const promise = (async () => {
    const now = Date.now();
    const healthy = order.filter((name) => now >= (providerCooldowns.get(name) || 0));
    const candidates = healthy.length ? healthy : order;
    const fastBatch = candidates.slice(0, 3);

    const fastResults = [];
    let settledCount = 0;

    await new Promise((resolve) => {
      if (!fastBatch.length) return resolve();
      const windowTimer = setTimeout(() => {
        if (fastResults.length) resolve();
      }, 1400);

      fastBatch.forEach(async (providerName) => {
        try {
          const r = await PROVIDERS[providerName](ip);
          fastResults.push(r);
          await clearProviderCooldown(providerName);
        } catch (err) {
          if (err?.cooldownMs) {
            await setProviderCooldown(providerName, err.cooldownMs);
          }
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
      const fastConsensus =
        fastResults.length >= 2
          ? computeSpatialConsensus(fastResults[0], fastResults)
          : {
              ...fastResults[0],
              consensusStatus: 'checking',
              consensusLabel: `First result (${fastResults[0].provider}) - double-checking 12+ sources…`,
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
      await setSessionCached(cacheKey, fastGeo);
      return fastGeo;
    }

    const errors = [];
    for (const providerName of order.slice(3)) {
      try {
        const result = await PROVIDERS[providerName](ip);
        await clearProviderCooldown(providerName);
        const fastGeo = {
          ...result,
          consensusStatus: 'checking',
          consensusLabel: `First result (${providerName}) - double-checking 12+ sources…`,
          clusterRadiusKm: 25,
          dbCitiesText: `${providerName}: ${result.city || '-'}`,
          enriched: false,
          _fastResults: [result]
        };
        fastGeo.fullLocationText = buildFullLocationText(fastGeo);
        await setSessionCached(cacheKey, fastGeo);
        return fastGeo;
      } catch (err) {
        if (err?.cooldownMs) {
          await setProviderCooldown(providerName, err.cooldownMs);
        }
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
      updated[0] = { ...newest, ...cleanRecord };
    } else {
      updated.unshift(cleanRecord);
    }

    updates.peerHistory = updated.slice(0, MAX_HISTORY_ITEMS);
  }

  await chrome.storage.local.set(updates);
  return cleanRecord;
}

function applySignalAndMeta(base, messageMeta) {
  const rec = {
    ...base,
    lookupId: messageMeta.lookupId || base.lookupId,
    pcId: messageMeta.pcId ?? base.pcId ?? null,
    candidateType: messageMeta.candidateType ?? base.candidateType,
    protocol: messageMeta.protocol ?? base.protocol,
    port: messageMeta.port ?? base.port,
    nominated: typeof messageMeta.nominated === 'boolean' ? messageMeta.nominated : Boolean(base.nominated),
    rttMs: typeof messageMeta.rttMs === 'number' && messageMeta.rttMs > 0 ? messageMeta.rttMs : (base.rttMs ?? null),
    rttSampleCount: messageMeta.rttSampleCount ?? base.rttSampleCount ?? 0,
    site: messageMeta.site || base.site,
    timestamp: messageMeta.timestamp || base.timestamp
  };
  const signal = classifySignal(rec);
  const rdnsMeta = analyzeRdnsAndIsp(rec);
  rec.signalClass = signal.signalClass;
  rec.connectionMode = signal.connectionMode;
  rec.connectionShort = signal.connectionShort;
  rec.ipAssignment = signal.ipAssignment;
  rec.accessTech = rdnsMeta.accessTech || '';
  rec.signalLabel = signal.signalLabel;
  rec.signalHint = signal.signalHint;
  rec.ptrPopCode = signal.ptrPopCode;
  rec.ptrPopCity = signal.ptrPopCity;
  return rec;
}

function matchesPeerTarget(candidate, target) {
  if (!candidate || !target) return false;
  if (candidate.lookupId && target.lookupId && candidate.lookupId === target.lookupId) return true;
  if (candidate.ip !== target.ip) return false;
  if (candidate.pcId && target.pcId && candidate.pcId === target.pcId) return true;
  return candidate.timestamp === target.timestamp;
}

async function enrichInBackground(fastRecord, saveHistory, preferredKey) {
  try {
    const existingFast = Array.isArray(fastRecord._fastResults) && fastRecord._fastResults.length
      ? fastRecord._fastResults
      : [fastRecord];
    const alreadyQueried = new Set(existingFast.map((r) => r.provider));
    const crossProviders = DEFAULT_ORDER.filter((p) => !alreadyQueried.has(p));

    const [
      crossSettled,
      dbIpRes,
      ipGuideRes,
      ripeMaxMind,
      ripeIpmap,
      geoIpLookupRes,
      ripeNetInfo,
      rdapInfo,
      dohPtr,
      shodanRes,
      selfCoordsRes
    ] = await Promise.all([
      Promise.allSettled(crossProviders.map((p) => queryProviderSafe(p, fastRecord.ip))),
      queryDbIp(fastRecord.ip),
      queryIpGuide(fastRecord.ip),
      queryRipeMaxMind(fastRecord.ip),
      queryRipeIpmap(fastRecord.ip),
      queryGeoIpLookupIo(fastRecord.ip),
      queryRipeNetworkInfo(fastRecord.ip),
      queryRdap(fastRecord.ip),
      fastRecord.rdns ? Promise.resolve(fastRecord.rdns) : queryDohPtr(fastRecord.ip),
      queryShodanInternetDb(fastRecord.ip),
      getSelfCoords()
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
    const ptrHint = extractPtrPopHint(resolvedRdns);
    const isCellular =
      fastRecord.signalClass === 'mobile' ||
      allResults.some((r) => r.mobile === true);
    const dynamicClusterKm = isCellular ? 180 : 25;

    let consensusGeo = computeSpatialConsensus(
      existingFast[0],
      allResults,
      { ptrPopCity: ptrHint.ptrPopCity },
      dynamicClusterKm
    );

    if (!consensusGeo.rdns && resolvedRdns) {
      consensusGeo.rdns = resolvedRdns;
    }
    if (ripeNetInfo) {
      consensusGeo.bgpPrefix = consensusGeo.bgpPrefix || ripeNetInfo.bgpPrefix || '';
      if (!consensusGeo.asn && ripeNetInfo.bgpAsns?.length) {
        consensusGeo.asn = ripeNetInfo.bgpAsns[0];
      }
    }

    // Run secondary route/reverse/peering intelligence in parallel
    const [rpkiSettled, geofeedSettled, nomSettled, pdbSettled] = await Promise.allSettled([
      consensusGeo.asn && consensusGeo.bgpPrefix
        ? queryRipeRpki(consensusGeo.asn, consensusGeo.bgpPrefix)
        : Promise.resolve(''),
      rdapInfo?.rdapGeofeedUrl
        ? queryRdapGeofeed(rdapInfo.rdapGeofeedUrl, fastRecord.ip)
        : Promise.resolve(null),
      typeof consensusGeo.lat === 'number' && typeof consensusGeo.lon === 'number'
        ? queryNominatimReverse(consensusGeo.lat, consensusGeo.lon)
        : Promise.resolve(null),
      consensusGeo.asn ? queryPeeringDb(consensusGeo.asn) : Promise.resolve(null)
    ]);

    const rpki = rpkiSettled.status === 'fulfilled' ? rpkiSettled.value : '';
    if (rpki) consensusGeo.rpkiStatus = rpki;

    if (rdapInfo) {
      consensusGeo.rdapNetname = rdapInfo.rdapNetname || '';
      consensusGeo.rdapRange = rdapInfo.rdapRange || '';
      consensusGeo.rdapOrg = rdapInfo.rdapOrg || '';
      consensusGeo.rdapGeofeedUrl = rdapInfo.rdapGeofeedUrl || '';
      const gf = geofeedSettled.status === 'fulfilled' ? geofeedSettled.value : null;
      if (gf) {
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
      if (shodanRes.shodanTags.some((t) => /^(vpn|tor|proxy)$/i.test(t))) {
        consensusGeo.proxy = true;
      }
      if (shodanRes.shodanTags.some((t) => /^(cloud|cdn|hosting)$/i.test(t))) {
        consensusGeo.hosting = true;
      }
    }

    const nom = nomSettled.status === 'fulfilled' ? nomSettled.value : null;
    if (nom) {
      if (!consensusGeo.postal && nom.postal) {
        consensusGeo.postal = nom.postal;
        consensusGeo.postalSource = 'nominatim-median';
      }
      if ((!consensusGeo.district || consensusGeo.clusterRadiusKm <= 15) && nom.district) {
        consensusGeo.district = nom.district;
      }
    }

    const pdbInfo = pdbSettled.status === 'fulfilled' ? pdbSettled.value : null;
    if (pdbInfo) {
      consensusGeo.peeringType = pdbInfo.peeringType || '';
      consensusGeo.peeringScope = pdbInfo.peeringScope || '';
      if (/content/i.test(pdbInfo.peeringType) && !consensusGeo.hosting && !consensusGeo.proxy) {
        consensusGeo.hosting = true;
      }
    }

    // Rebuild summary string after RDAP Geofeed and Nominatim fields settle
    consensusGeo.fullLocationText = buildFullLocationText(consensusGeo);

    const { latestPeer, peerHistory = [] } = await chrome.storage.local.get([
      'latestPeer',
      'peerHistory'
    ]);

    const latestRtt =
      matchesPeerTarget(latestPeer, fastRecord) && typeof latestPeer?.rttMs === 'number'
        ? latestPeer.rttMs
        : fastRecord.rttMs;
    const latestSamples =
      matchesPeerTarget(latestPeer, fastRecord) && latestPeer?.rttSampleCount
        ? latestPeer.rttSampleCount
        : fastRecord.rttSampleCount;
    const latestMedia =
      matchesPeerTarget(latestPeer, fastRecord) && latestPeer?.media
        ? latestPeer.media
        : fastRecord.media || null;

    consensusGeo.rttMs = latestRtt;
    consensusGeo.rttSampleCount = latestSamples;
    if (latestMedia) consensusGeo.media = latestMedia;
    consensusGeo = attachDistanceAndPhysics(consensusGeo, selfCoordsRes);

    const cacheKey = `geo_v3_${preferredKey || fastRecord.provider}_${fastRecord.ip}`;
    await setSessionCached(cacheKey, consensusGeo);

    const finalRecord = applySignalAndMeta(consensusGeo, {
      ...fastRecord,
      rttMs: latestRtt,
      rttSampleCount: latestSamples
    });

    const updates = {};
    if (matchesPeerTarget(latestPeer, fastRecord)) {
      updates.latestPeer = finalRecord;
    }

    if (saveHistory && peerHistory.length) {
      const idx = peerHistory.findIndex((item) => matchesPeerTarget(item, fastRecord));
      if (idx !== -1) {
        const nextHist = [...peerHistory];
        nextHist[idx] = finalRecord;
        updates.peerHistory = nextHist;
      }
    }

    if (Object.keys(updates).length) {
      await chrome.storage.local.set(updates);
    }
  } catch (_) {}
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'peerpulse-enrichment' && port.name !== 'ometv-enrichment') return;
  port.onMessage.addListener(() => {});
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(
    ['hudVisible', 'hudCollapsed', 'privacyMode', 'autoUniversalHud', 'mutedSites', 'preferredProvider', 'hudSize', 'popupSize'],
    (existing) => {
      const defaults = {};
      if (typeof existing.hudVisible !== 'boolean') defaults.hudVisible = true;
      if (typeof existing.hudCollapsed !== 'boolean') defaults.hudCollapsed = false;
      if (typeof existing.privacyMode !== 'boolean') defaults.privacyMode = false;
      if (typeof existing.autoUniversalHud !== 'boolean') defaults.autoUniversalHud = true;
      if (!Array.isArray(existing.mutedSites)) defaults.mutedSites = [];
      if (!existing.preferredProvider || !PROVIDERS[existing.preferredProvider]) {
        defaults.preferredProvider = DEFAULT_ORDER[0];
      }
      if (!existing.hudSize) defaults.hudSize = { width: 276, scale: 0.94 };
      if (!existing.popupSize) defaults.popupSize = { width: 390, height: 480 };
      if (Object.keys(defaults).length) {
        chrome.storage.local.set(defaults);
      }
    }
  );
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message) return false;

  if (message.type === 'PING_BG') {
    sendResponse({ ok: true, time: Date.now(), author: AUTHOR_META });
    return false;
  }

  if (message.type === 'UPDATE_PEER_RTT') {
    const ip = normalizeIp(message.ip || '');
    const rttMs = typeof message.rttMs === 'number' && message.rttMs > 0 ? Math.round(message.rttMs) : null;
    if (!ip || rttMs === null) {
      sendResponse({ ok: false });
      return false;
    }

    chrome.storage.local.get(['latestPeer', 'peerHistory'], async (res) => {
      const latest = res.latestPeer;
      const history = Array.isArray(res.peerHistory) ? res.peerHistory : [];
      const target = { ip, pcId: message.pcId || null, lookupId: message.lookupId || null };
      const updates = {};

      if (matchesPeerTarget(latest, target)) {
        const physics = verifyDistanceWithRtt(latest.distanceKm, rttMs);
        updates.latestPeer = {
          ...latest,
          rttMs,
          rttSampleCount: message.rttSampleCount ?? latest.rttSampleCount ?? 1,
          physicsStatus: physics.physicsStatus,
          maxPhysicsKm: physics.maxPhysicsKm,
          physicsNote: physics.physicsNote,
          vpnDetourScore: physics.vpnDetourScore ?? null,
          vpnDetourLabel: physics.vpnDetourLabel || ''
        };
      }

      if (history.length) {
        const idx = history.findIndex((item) => matchesPeerTarget(item, target));
        if (idx !== -1) {
          const item = history[idx];
          const physics = verifyDistanceWithRtt(item.distanceKm, rttMs);
          const nextHist = [...history];
          nextHist[idx] = {
            ...item,
            rttMs,
            rttSampleCount: message.rttSampleCount ?? item.rttSampleCount ?? 1,
            physicsStatus: physics.physicsStatus,
            maxPhysicsKm: physics.maxPhysicsKm,
            physicsNote: physics.physicsNote,
            vpnDetourScore: physics.vpnDetourScore ?? null,
            vpnDetourLabel: physics.vpnDetourLabel || ''
          };
          updates.peerHistory = nextHist;
        }
      }

      if (Object.keys(updates).length) {
        await chrome.storage.local.set(updates);
      }
      sendResponse({ ok: true, data: updates.latestPeer || null });
    });
    return true;
  }

  if (message.type === 'UPDATE_PEER_MEDIA' && message.media) {
    chrome.storage.local.get(['latestPeer', 'peerHistory'], async (res) => {
      const latest = res.latestPeer;
      const history = Array.isArray(res.peerHistory) ? res.peerHistory : [];
      if (!latest) {
        sendResponse({ ok: false });
        return;
      }
      const samePc = message.pcId && latest.pcId && message.pcId === latest.pcId;
      const sameIp = message.ip && latest.ip === message.ip;
      if (!samePc && !sameIp) {
        sendResponse({ ok: false });
        return;
      }
      const updated = { ...latest, media: message.media };
      const updates = { latestPeer: updated };
      const idx = history.findIndex((item) => matchesPeerTarget(item, latest));
      if (idx !== -1) {
        const nextHist = [...history];
        nextHist[idx] = { ...nextHist[idx], media: message.media };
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
        if (!ip || !isValidPublicIpSyntax(ip)) {
          throw new Error('Could not detect your public IP');
        }
        if (typeof selfGeo.lat === 'number' && typeof selfGeo.lon === 'number') {
          await setSessionCached('self_coords', { ip, lat: selfGeo.lat, lon: selfGeo.lon });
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
        if (!geo.enriched) {
          enrichInBackground(fastRecord, false, order[0]);
        }
      })
      .catch((err) => {
        sendResponse({ ok: false, error: err?.message || 'Self IP lookup failed' });
      });
    return true;
  }

  if (message.type !== 'LOOKUP_IP' && message.type !== 'MANUAL_LOOKUP_IP') {
    return false;
  }

  const rawIp = normalizeIp(typeof message.ip === 'string' ? message.ip : '');
  if (!isValidPublicIpSyntax(rawIp)) {
    sendResponse({ ok: false, error: 'Invalid or private IP address' });
    return false;
  }

  const saveHistory = message.type === 'LOOKUP_IP';
  const forceRefresh = Boolean(message.forceRefresh);

  getProviderOrder()
    .then(async (order) => {
      const geo = await resolveFastIpGeo(rawIp, forceRefresh);
      const cachedSelf = await getSessionCached('self_coords');
      const ts = Date.now();
      const lookupId = `${message.pcId || 'manual'}_${rawIp}_${ts}`;
      const rttMs = typeof message.rttMs === 'number' && message.rttMs > 0 ? Math.round(message.rttMs) : null;
      const withDist = attachDistanceAndPhysics({ ...geo, rttMs }, cachedSelf);
      const fastRecord = applySignalAndMeta(withDist, {
        lookupId,
        pcId: message.pcId || null,
        candidateType: message.candidateType || (saveHistory ? 'unknown' : 'manual'),
        protocol: message.protocol || null,
        port: message.port || null,
        nominated: Boolean(message.nominated),
        rttMs,
        rttSampleCount: message.rttSampleCount || (rttMs ? 1 : 0),
        site: message.pageUrl || 'ome.tv',
        timestamp: ts
      });

      const cleanRecord = await savePeerRecord(fastRecord, saveHistory);
      sendResponse({ ok: true, data: cleanRecord });

      if (!geo.enriched || forceRefresh) {
        enrichInBackground(fastRecord, saveHistory, order[0]);
      }
    })
    .catch((err) => {
      sendResponse({ ok: false, error: err?.message || 'Lookup failed' });
    });

  return true;
});
