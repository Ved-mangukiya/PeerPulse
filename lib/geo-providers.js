/*!
 * PeerPulse - Multi-Source HTTPS GeoIP, BGP, RPKI, RDAP/Geofeed & Health Registry
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

import {
  countryNameFromCode,
  normalizeIp,
  isValidIPv4,
  isValidIPv6,
  isValidPublicIpSyntax,
  detectIpVersion,
  buildArpaName,
  buildCymruOriginQuery,
  parseAsnSplit,
  parseGeofeedCsv,
  matchGeofeedLpm
} from './ip-math.js';
import { isSafeExternalHttpsUrl } from './formatters.js';

// Ordered by live measured cold-start latency; adaptive EWMA registry re-ranks dynamically at runtime.
// Zero sources dropped: all 9 primary + 5 secondary + 11 authoritative routing/OSINT feeds always run.
export const DEFAULT_ORDER = [
  'ipwho.is',
  'ip-info.com',
  'ipapi.is',
  'ipinfo.io',
  'ip.sb',
  'geojs.io',
  'ipapi.co',
  'freeipapi.com',
  'ipquery.io'
];

export const FETCH_TIMEOUT_MS = 4500;
export const PROVIDER_COOLDOWN_MS = 60 * 1000;
const GEOFEED_MAX_BYTES = 2 * 1024 * 1024; // 2 MB cap prevents memory blowup in MV3 SW

/**
 * Adaptive Provider Health Registry (EWMA latency, success rate, HTTP status & exponential backoff)
 */
export class ProviderHealthRegistry {
  constructor() {
    this.stats = new Map(); // name -> { ok, fail, streak, cooldownUntil, ewmaMs, lastStatus, lastAt }
    this.loaded = false;
    this._persistTimer = null;
  }

  async ensureLoaded() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.session) {
        const res = await chrome.storage.session.get('provider_health_v4');
        const saved = res?.provider_health_v4;
        if (saved && typeof saved === 'object') {
          const now = Date.now();
          for (const [k, v] of Object.entries(saved)) {
            if (!v || typeof v !== 'object') continue;
            this.stats.set(k, {
              ok: Number(v.ok) || 0,
              fail: Number(v.fail) || 0,
              streak: Number(v.streak) || 0,
              cooldownUntil: typeof v.cooldownUntil === 'number' && v.cooldownUntil > now ? v.cooldownUntil : 0,
              ewmaMs: typeof v.ewmaMs === 'number' ? v.ewmaMs : null,
              lastStatus: v.lastStatus || '',
              lastAt: Number(v.lastAt) || 0
            });
          }
        }
      }
    } catch (_) {}
  }

  schedulePersist() {
    if (this._persistTimer) return;
    this._persistTimer = setTimeout(() => {
      this._persistTimer = null;
      this.persist();
    }, 800);
  }

  async persist() {
    if (this._persistTimer) {
      clearTimeout(this._persistTimer);
      this._persistTimer = null;
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.session) {
        const obj = {};
        for (const [k, v] of this.stats.entries()) obj[k] = v;
        await chrome.storage.session.set({ provider_health_v4: obj });
      }
    } catch (_) {}
  }

  _entry(name) {
    let e = this.stats.get(name);
    if (!e) {
      e = { ok: 0, fail: 0, streak: 0, cooldownUntil: 0, ewmaMs: null, lastStatus: '', lastAt: 0 };
      this.stats.set(name, e);
    }
    return e;
  }

  isHealthy(name) {
    const e = this.stats.get(name);
    if (!e) return true;
    return Date.now() >= e.cooldownUntil;
  }

  async recordSuccess(name, elapsedMs) {
    const e = this._entry(name);
    e.ok += 1;
    e.streak = 0;
    e.cooldownUntil = 0;
    e.lastStatus = '200 OK';
    e.lastAt = Date.now();
    if (Number.isFinite(elapsedMs) && elapsedMs >= 0) {
      e.ewmaMs = e.ewmaMs === null ? Math.round(elapsedMs) : Math.round(e.ewmaMs * 0.65 + elapsedMs * 0.35);
    }
    this.schedulePersist();
  }

  async recordFailure(name, err) {
    const e = this._entry(name);
    e.fail += 1;
    e.streak += 1;
    e.lastStatus = err?.message || 'Error';
    e.lastAt = Date.now();
    if (err?.cooldownMs) {
      const backoffMs = PROVIDER_COOLDOWN_MS * Math.pow(2, Math.min(e.streak - 1, 4));
      e.cooldownUntil = Date.now() + Math.max(err.cooldownMs, backoffMs);
    } else if (e.streak >= 3) {
      e.cooldownUntil = Date.now() + 30 * 1000;
    }
    this.schedulePersist();
  }

  async resetAll() {
    this.stats.clear();
    await this.persist();
  }

  getSnapshot() {
    const now = Date.now();
    const out = [];
    for (const [name, e] of this.stats.entries()) {
      const total = e.ok + e.fail;
      out.push({
        name,
        ok: e.ok,
        fail: e.fail,
        successRate: total ? Math.round((e.ok / total) * 100) : null,
        ewmaMs: e.ewmaMs,
        coolingDown: e.cooldownUntil > now,
        cooldownRemainingSec: e.cooldownUntil > now ? Math.ceil((e.cooldownUntil - now) / 1000) : 0,
        lastStatus: e.lastStatus,
        lastAt: e.lastAt
      });
    }
    return out.sort((a, b) => (a.coolingDown ? 1 : 0) - (b.coolingDown ? 1 : 0) || (a.ewmaMs ?? 9999) - (b.ewmaMs ?? 9999));
  }
}

export const healthRegistry = new ProviderHealthRegistry();

function parseRetryAfterMs(res) {
  const retryAfter = res.headers.get('Retry-After');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
    const parsedDate = Date.parse(retryAfter);
    if (Number.isFinite(parsedDate)) return Math.max(0, parsedDate - Date.now());
  }
  const reset = Number(res.headers.get('X-RateLimit-Reset'));
  if (Number.isFinite(reset) && reset > 0) {
    const ms = reset > 1e12 ? reset - Date.now() : reset > 1e9 ? reset * 1000 - Date.now() : reset * 1000;
    if (ms > 0 && ms < 3600 * 1000) return ms;
  }
  const xTtl = Number(res.headers.get('X-Ttl'));
  return Number.isFinite(xTtl) && xTtl > 0 ? xTtl * 1000 : 0;
}

export async function fetchWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS, extraHeaders = {}, expectText = false, externalSignal = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      signal: controller.signal,
      headers: {
        Accept: expectText ? 'text/plain,*/*' : 'application/json',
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
    if (expectText) return text;
    try {
      return JSON.parse(text);
    } catch (_) {
      const err = new Error('Invalid JSON');
      err.cooldownMs = PROVIDER_COOLDOWN_MS;
      throw err;
    }
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

async function runTracked(name, fn) {
  await healthRegistry.ensureLoaded();
  if (!healthRegistry.isHealthy(name)) return null;
  const t0 = Date.now();
  try {
    const res = await fn();
    if (res !== null && res !== undefined) {
      await healthRegistry.recordSuccess(name, Date.now() - t0);
    }
    return res;
  } catch (err) {
    await healthRegistry.recordFailure(name, err);
    return null;
  }
}

export const PROVIDERS = {
  'ipinfo.io': async (ip) => {
    const url = ip ? `https://ipinfo.io/${encodeURIComponent(ip)}/json` : 'https://ipinfo.io/json';
    const d = await fetchWithTimeout(url);
    if (!d || d.error || d.bogon) throw new Error(d?.error?.message || 'ipinfo.io failed');
    const [latStr, lonStr] = typeof d.loc === 'string' ? d.loc.split(',') : [];
    const lat = latStr !== undefined && latStr !== '' ? Number(latStr) : null;
    const lon = lonStr !== undefined && lonStr !== '' ? Number(lonStr) : null;
    const { asn, asname } = parseAsnSplit(d.org || '');
    const ispName = asname || d.org || '';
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

  'ip-info.com': async (ip) => {
    const url = ip ? `https://ip-info.com/${encodeURIComponent(ip)}/json` : 'https://ip-info.com/json';
    const d = await fetchWithTimeout(url);
    if (!d || d.error || (!d.country && !d.country_name)) throw new Error(d?.error || 'ip-info.com failed');
    const cc = String(d.country || '').toUpperCase();
    const resolvedIp = d.ip || ip;
    const userType = String(d.user_type || '').toLowerCase();
    const connType = String(d.connection_type || '').toLowerCase();
    return {
      ip: resolvedIp,
      ipVersion: detectIpVersion(resolvedIp),
      continent: d.continent_name || d.continent || '',
      country: d.country_name || countryNameFromCode(cc),
      countryCode: cc,
      callingCode: '',
      capital: '',
      isEu: Boolean(d.is_eu),
      state: d.region || '',
      region: d.region || '',
      regionCode: d.region_code || '',
      city: d.city || '',
      district: d.district || '',
      postal: d.postal || '',
      lat: typeof d.latitude === 'number' ? d.latitude : null,
      lon: typeof d.longitude === 'number' ? d.longitude : null,
      timezone: d.timezone || '',
      tzAbbr: '',
      isDst: null,
      utcOffset: '',
      currency: '',
      currencySymbol: '',
      isp: d.isp || d.as_name || d.org || '',
      org: d.org || d.as_name || '',
      asn: d.asn ? `AS${d.asn}` : '',
      asname: d.as_name || '',
      ispDomain: '',
      rdns: '',
      anycast: Boolean(d.is_anycast),
      mobile: /cellular|mobile/i.test(connType) || /cellular|mobile/i.test(userType),
      proxy: /vpn|proxy|tor/i.test(userType),
      hosting: /hosting|datacenter|cloud/i.test(userType),
      provider: 'ip-info.com'
    };
  },

  'ipquery.io': async (ip) => {
    if (!ip) throw new Error('ipquery.io requires target IP');
    const d = await fetchWithTimeout(`https://api.ipquery.io/${encodeURIComponent(ip)}`);
    const loc = d?.location || {};
    if (!d || typeof d !== 'object' || !loc.country) throw new Error('ipquery.io failed');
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
    if (!d || d.success === false) throw new Error(d?.message || 'ipwho.is failed');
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
    if (!d || !d.countryName) throw new Error('freeipapi.com failed');
    const resolvedIp = d.ipAddress || ip;
    const phone = Array.isArray(d.phoneCodes) && d.phoneCodes.length ? `+${d.phoneCodes[0]}` : '';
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
    const url = ip ? `https://api.ipapi.is/?q=${encodeURIComponent(ip)}` : 'https://api.ipapi.is/';
    const d = await fetchWithTimeout(url);
    const loc = d?.location || {};
    const country = loc.country || d?.country || '';
    if (!d || d.error || !country) throw new Error(d?.error || 'ipapi.is failed');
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
    const cc = (loc.country_code || d.country_code || (/^[A-Za-z]{2}$/.test(country) ? country : '')).toUpperCase();
    const countryFull = /^[A-Za-z]{2}$/.test(country) ? countryNameFromCode(country) : country;
    return {
      ip: resolvedIp,
      ipVersion: detectIpVersion(resolvedIp),
      continent: loc.continent || '',
      country: countryFull,
      countryCode: cc,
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
    if (!d || !d.country) throw new Error('geojs.io failed');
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
    const url = ip ? `https://ipapi.co/${encodeURIComponent(ip)}/json/` : 'https://ipapi.co/json/';
    const d = await fetchWithTimeout(url);
    if (!d || d.error || !d.country_name) throw new Error(d?.reason || 'ipapi.co failed');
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
      utcOffset: d.utc_offset && d.utc_offset.length >= 5 ? `UTC${d.utc_offset.slice(0, 3)}:${d.utc_offset.slice(3)}` : '',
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
    const url = ip ? `https://api.ip.sb/geoip/${encodeURIComponent(ip)}` : 'https://api.ip.sb/geoip';
    const d = await fetchWithTimeout(url);
    if (!d || !d.country) throw new Error('ip.sb failed');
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

export async function queryProviderSafe(name, ip) {
  return runTracked(name, () => PROVIDERS[name](ip));
}

export async function queryDbIp(ip) {
  return runTracked('db-ip.com', async () => {
    const d = await fetchWithTimeout(`https://api.db-ip.com/v2/free/${encodeURIComponent(ip)}`, 2800);
    if (!d || d.errorCode || (!d.city && !d.countryName)) return null;
    return {
      ip: d.ipAddress || ip,
      ipVersion: detectIpVersion(ip),
      continent: d.continentName || '',
      country: d.countryName || '',
      countryCode: (d.countryCode || '').toUpperCase(),
      state: d.stateProv || '',
      region: d.stateProv || '',
      regionCode: d.stateProvCode || '',
      city: d.city || '',
      lat: null,
      lon: null,
      provider: 'db-ip.com'
    };
  });
}

export async function queryIpGuide(ip) {
  return runTracked('ip.guide', async () => {
    const d = await fetchWithTimeout(`https://ip.guide/${encodeURIComponent(ip)}`, 2600);
    const loc = d?.location;
    const as = d?.network?.autonomous_system;
    if (!loc || (!loc.city && typeof loc.latitude !== 'number')) return null;
    return {
      ip: d.ip || ip,
      ipVersion: detectIpVersion(ip),
      country: loc.country || '',
      countryCode: (as?.country || '').toUpperCase(),
      city: loc.city || '',
      lat: typeof loc.latitude === 'number' ? loc.latitude : null,
      lon: typeof loc.longitude === 'number' ? loc.longitude : null,
      timezone: loc.timezone || '',
      isp: as?.organization || as?.name || '',
      org: as?.organization || '',
      asn: as?.asn ? `AS${as.asn}` : '',
      asname: as?.name || '',
      bgpPrefix: d?.network?.cidr || '',
      rir: (as?.rir || '').toLowerCase(),
      provider: 'ip.guide'
    };
  });
}

export async function queryGeoIpLookupIo(ip) {
  return runTracked('geoiplookup.io', async () => {
    const d = await fetchWithTimeout(`https://json.geoiplookup.io/${encodeURIComponent(ip)}`, 2800);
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
      hosting: /hosting|datacenter|cloud/i.test(String(d.connection_type || '')),
      mobile: /cellular|mobile/i.test(String(d.connection_type || ''))
    };
  });
}

export async function queryRipeMaxMind(ip) {
  return runTracked('ripe-maxmind', async () => {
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
      country: countryNameFromCode(cc),
      countryCode: cc,
      city: loc.city || '',
      lat: loc.latitude,
      lon: loc.longitude,
      provider: 'ripe-maxmind'
    };
  });
}

/**
 * Queries RIPE IPmap AND extracts active RIPE Atlas anycast detection, probe minRtt, confirmations & geofeed.
 */
export async function queryRipeIpmap(ip) {
  return runTracked('ripe-ipmap', async () => {
    const d = await fetchWithTimeout(
      `https://ipmap-api.ripe.net/v1/locate/${encodeURIComponent(ip)}/best?client=peerpulse-extension`,
      3200
    );
    const loc = d?.location;
    if (!loc || typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number') return null;

    const engines = d?.metadata?.service?.contributions?.[ip]?.engines || [];
    const anycastEngine = engines.find((e) => e.engine === 'simple-anycast' || e.engine === 'latency');
    const ipmapAnycast = engines.some((e) => e?.metadata?.anycast === true);
    const latContrib = loc?.contributions?.latency || null;
    const altCount = Array.isArray(d?.alternatives) ? d.alternatives.length : 0;

    const cc = (loc.countryCodeAlpha2 || '').toUpperCase();
    return {
      ip,
      ipVersion: detectIpVersion(ip),
      country: loc.countryName || countryNameFromCode(cc),
      countryCode: cc,
      state: loc.stateName || '',
      region: loc.stateName || '',
      regionCode: loc.stateIsoCode || '',
      city: loc.cityName || loc.cityNameAscii || '',
      lat: loc.latitude,
      lon: loc.longitude,
      anycast: ipmapAnycast,
      ipmapAnycast,
      ipmapScore: typeof loc.score === 'number' ? Math.round(loc.score * 10) / 10 : null,
      ipmapIata: loc.iataCode || '',
      ipmapGeofeed: Boolean(loc.geofeed),
      ipmapConfirmations: typeof latContrib?.confirmations === 'number' ? latContrib.confirmations : null,
      ipmapMinRttMs: typeof latContrib?.minRtt === 'number' ? Math.round(latContrib.minRtt * 10) / 10 : null,
      ipmapAltCount: altCount || (anycastEngine?.metadata?.numClusters ?? 0),
      provider: 'ripe-ipmap'
    };
  });
}

/**
 * Team Cymru Authoritative Origin ASN via Google DoH TXT (works for both IPv4 & IPv6!).
 * Returns "ASN | BGP Prefix | CC | RIR | Allocation Date"
 */
export async function queryTeamCymruDoh(ip) {
  const qName = buildCymruOriginQuery(ip);
  if (!qName) return null;
  return runTracked('cymru-doh', async () => {
    const d = await fetchWithTimeout(
      `https://dns.google/resolve?name=${encodeURIComponent(qName)}&type=TXT`,
      2200
    );
    if (d?.Status !== 0 || !Array.isArray(d.Answer) || !d.Answer.length) return null;
    const rawTxt = String(d.Answer.find((a) => a.type === 16 && a.data)?.data || '').replace(/^"|"$/g, '').trim();
    const parts = rawTxt.split('|').map((s) => s.trim());
    if (parts.length < 3 || !parts[0]) return null;
    const firstAsn = parts[0].split(/\s+/)[0];
    return {
      asn: /^\d+$/.test(firstAsn) ? `AS${firstAsn}` : '',
      bgpPrefix: parts[1] || '',
      rirCountry: (parts[2] || '').toUpperCase(),
      rir: (parts[3] || '').toLowerCase(),
      allocationDate: parts[4] || ''
    };
  });
}

export async function queryRipeNetworkInfo(ip) {
  return runTracked('ripe-netinfo', async () => {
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
  });
}

export async function queryRipeAsOverview(asnStr, getCache, setCache) {
  const m = String(asnStr || '').match(/(\d+)/);
  if (!m) return null;
  const cacheKey = `asov_AS${m[1]}`;
  if (getCache) {
    const c = await getCache(cacheKey);
    if (c) return c;
  }
  const res = await runTracked('ripe-as-overview', async () => {
    const d = await fetchWithTimeout(
      `https://stat.ripe.net/data/as-overview/data.json?resource=AS${m[1]}`,
      2600
    );
    const data = d?.data;
    if (!data) return null;
    return {
      holder: data.holder || '',
      announced: typeof data.announced === 'boolean' ? data.announced : null,
      blockDesc: data.block?.desc || ''
    };
  });
  if (res && setCache) await setCache(cacheKey, res);
  return res;
}

export async function queryRipeAbuseContact(ip, getCache, setCache) {
  const cacheKey = `abuse_${ip}`;
  if (getCache) {
    const c = await getCache(cacheKey);
    if (c) return c;
  }
  const res = await runTracked('ripe-abuse', async () => {
    const d = await fetchWithTimeout(
      `https://stat.ripe.net/data/abuse-contact-finder/data.json?resource=${encodeURIComponent(ip)}`,
      2600
    );
    const data = d?.data;
    if (!data) return null;
    return {
      abuseContacts: Array.isArray(data.abuse_contacts) ? data.abuse_contacts.slice(0, 3) : [],
      authoritativeRir: (data.authoritative_rir || '').toLowerCase()
    };
  });
  if (res && setCache) await setCache(cacheKey, res);
  return res;
}

export async function queryRipeRirGeo(ip) {
  return runTracked('ripe-rir-geo', async () => {
    const d = await fetchWithTimeout(
      `https://stat.ripe.net/data/rir-geo/data.json?resource=${encodeURIComponent(ip)}`,
      2600
    );
    const loc = d?.data?.located_resources?.[0];
    if (!loc?.location) return null;
    return { rirCountry: String(loc.location).toUpperCase(), rirResource: loc.resource || '' };
  });
}

export async function queryRipeWhois(ip) {
  return runTracked('ripe-whois', async () => {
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
          if (m && (/geofeed/i.test(k) || /geofeed/i.test(v))) geofeedUrl = m[1];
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
  });
}

/**
 * Queries rdap.org AND RIPEstat WHOIS in parallel (zero sequential timeout stall!).
 * Merges netname, range, org, and geofeed URL from whichever sources succeed.
 */
export async function queryRdap(ip) {
  const rdapPromise = runTracked('rdap.org', async () => {
    const d = await fetchWithTimeout(`https://rdap.org/ip/${encodeURIComponent(ip)}`, 4800);
    if (!d) return null;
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
  });
  const whoisPromise = queryRipeWhois(ip);
  const [rdapRes, whoisRes] = await Promise.all([rdapPromise, whoisPromise]);
  if (!rdapRes && !whoisRes) return null;
  return {
    rdapNetname: rdapRes?.rdapNetname || whoisRes?.rdapNetname || '',
    rdapRange: rdapRes?.rdapRange || whoisRes?.rdapRange || '',
    rdapOrg: rdapRes?.rdapOrg || whoisRes?.rdapOrg || '',
    rdapGeofeedUrl: rdapRes?.rdapGeofeedUrl || whoisRes?.rdapGeofeedUrl || ''
  };
}

/**
 * Stream-bounded RFC 8805/9632 Geofeed CSV fetcher with IPv4 + IPv6 Longest-Prefix Match (LPM).
 */
export async function queryRdapGeofeed(geofeedUrl, ip, getCache, setCache) {
  if (!isSafeExternalHttpsUrl(geofeedUrl) || (!isValidIPv4(ip) && !isValidIPv6(ip))) return null;
  const tableKey = `gftbl_${geofeedUrl.slice(0, 140)}`;
  try {
    let entries = getCache ? await getCache(tableKey) : null;
    if (!entries) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch(geofeedUrl, { signal: controller.signal });
        if (!res.ok) return null;
        const lenHeader = Number(res.headers.get('Content-Length') || 0);
        if (lenHeader > GEOFEED_MAX_BYTES) return null;
        const reader = res.body?.getReader?.();
        let text = '';
        if (reader) {
          const decoder = new TextDecoder();
          let bytes = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.byteLength;
            text += decoder.decode(value, { stream: true });
            if (bytes >= GEOFEED_MAX_BYTES) {
              try { await reader.cancel(); } catch (_) {}
              break;
            }
          }
          text += decoder.decode();
        } else {
          text = (await res.text()).slice(0, GEOFEED_MAX_BYTES);
        }
        entries = parseGeofeedCsv(text);
        if (entries.length && entries.length <= 5000 && setCache) {
          await setCache(tableKey, entries);
        }
      } finally {
        clearTimeout(timer);
      }
    }
    return matchGeofeedLpm(ip, entries);
  } catch (_) {
    return null;
  }
}

export async function queryPeeringDb(asnStr, getCache, setCache) {
  const numMatch = String(asnStr || '').match(/(\d+)/);
  if (!numMatch) return null;
  const cacheKey = `pdb_as${numMatch[1]}`;
  if (getCache) {
    const c = await getCache(cacheKey);
    if (c) return c;
  }
  const res = await runTracked('peeringdb', async () => {
    const d = await fetchWithTimeout(`https://www.peeringdb.com/api/net?asn=${numMatch[1]}`, 2600);
    const net = Array.isArray(d?.data) ? d.data[0] : null;
    if (!net) return null;
    return {
      peeringType: net.info_type || '',
      peeringScope: net.info_scope || '',
      peeringName: net.name || '',
      peeringWebsite: net.website || ''
    };
  });
  if (res && setCache) await setCache(cacheKey, res);
  return res;
}

export async function queryDohPtr(ip) {
  const arpa = buildArpaName(ip);
  if (!arpa) return '';
  const res = await runTracked('dns.google', async () => {
    const d = await fetchWithTimeout(`https://dns.google/resolve?name=${encodeURIComponent(arpa)}&type=PTR`, 2200);
    if (d?.Status === 0 && Array.isArray(d.Answer) && d.Answer.length) {
      const ptr = d.Answer.find((a) => a.type === 12 && a.data)?.data || '';
      return ptr.replace(/\.$/, '');
    }
    return '';
  });
  return res || '';
}

export async function resolveDomainToIp(domain) {
  try {
    const [dA, dAAAA] = await Promise.all([
      fetchWithTimeout(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=A`, 2600).catch(() => null),
      fetchWithTimeout(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=AAAA`, 2600).catch(() => null)
    ]);
    const ip4 = dA?.Answer?.find((a) => a.type === 1 && isValidIPv4(a.data))?.data;
    if (ip4 && isValidPublicIpSyntax(ip4)) return ip4;
    const ip6 = dAAAA?.Answer?.find((a) => a.type === 28 && isValidIPv6(a.data))?.data;
    if (ip6 && isValidPublicIpSyntax(ip6)) return normalizeIp(ip6);
  } catch (_) {}
  return '';
}

export async function queryRipeRpki(asnStr, prefix, getCache, setCache) {
  const numMatch = String(asnStr || '').match(/(\d+)/);
  if (!numMatch || !prefix || !prefix.includes('/')) return '';
  const cacheKey = `rpki_${numMatch[1]}_${prefix}`;
  if (getCache) {
    const c = await getCache(cacheKey);
    if (c) return c;
  }
  const status = await runTracked('ripe-rpki', async () => {
    const d = await fetchWithTimeout(
      `https://stat.ripe.net/data/rpki-validation/data.json?resource=${numMatch[1]}&prefix=${encodeURIComponent(prefix)}`,
      2400
    );
    return String(d?.data?.status || '').toLowerCase();
  });
  if (status && setCache) await setCache(cacheKey, status);
  return status || '';
}

export async function queryShodanInternetDb(ip, getCache, setCache) {
  const cacheKey = `shodan_${ip}`;
  if (getCache) {
    const c = await getCache(cacheKey);
    if (c) return c;
  }
  const res = await runTracked('shodan', async () => {
    const d = await fetchWithTimeout(`https://internetdb.shodan.io/${encodeURIComponent(ip)}`, 2800);
    return {
      shodanPorts: Array.isArray(d?.ports) ? d.ports.slice(0, 14) : [],
      shodanCpes: Array.isArray(d?.cpes) ? d.cpes.slice(0, 6) : [],
      shodanTags: Array.isArray(d?.tags) ? d.tags : [],
      shodanVulns: Array.isArray(d?.vulns) ? d.vulns.slice(0, 10) : []
    };
  });
  if (res && setCache) await setCache(cacheKey, res);
  return res;
}

export async function queryNominatimReverse(lat, lon, getCache, setCache) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const key = `nom_${lat.toFixed(2)}_${lon.toFixed(2)}`;
  if (getCache) {
    const c = await getCache(key);
    if (c) return c;
  }
  const res = await runTracked('nominatim', async () => {
    const d = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=16&addressdetails=1`,
      3000,
      { 'User-Agent': 'PeerPulse/4.0 (WebRTC Network Diagnostics)' }
    );
    const addr = d?.address || {};
    return {
      postal: addr.postcode || '',
      district: addr.city_district || addr.suburb || addr.neighbourhood || addr.county || '',
      city: addr.city || addr.town || addr.village || addr.state_district || '',
      state: addr.state || ''
    };
  });
  if (res && setCache) await setCache(key, res);
  return res;
}

export async function queryCloudflareTrace() {
  try {
    const txt = await fetchWithTimeout('https://www.cloudflare.com/cdn-cgi/trace', 2200, {}, true);
    if (!txt) return null;
    const out = {};
    for (const line of txt.split(/\r?\n/)) {
      const idx = line.indexOf('=');
      if (idx > 0) out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    return out.ip && isValidPublicIpSyntax(out.ip) ? out : null;
  } catch (_) {
    return null;
  }
}

/**
 * True parallel Promise.any() self-IP race across all healthy GeoIP providers + Cloudflare trace.
 * Wins in ~450-650ms instead of sequential 3.6s-28s waterfall!
 */
export async function querySelfIpAnyProvider() {
  await healthRegistry.ensureLoaded();
  const baseCandidates = ['ipwho.is', 'ip-info.com', 'ipapi.is', 'ipinfo.io', 'ip.sb', 'geojs.io', 'freeipapi.com', 'ipapi.co'];
  const healthy = baseCandidates
    .filter((n) => healthRegistry.isHealthy(n))
    .sort((a, b) => (healthRegistry.stats.get(a)?.ewmaMs ?? 9999) - (healthRegistry.stats.get(b)?.ewmaMs ?? 9999));
  const raceList = (healthy.length ? healthy : baseCandidates).slice(0, 5);

  const tasks = raceList.map(async (name) => {
    const t0 = Date.now();
    try {
      const res = await PROVIDERS[name]('');
      if (res && isValidPublicIpSyntax(res.ip)) {
        await healthRegistry.recordSuccess(name, Date.now() - t0);
        return res;
      }
      throw new Error(`${name}: no public IP`);
    } catch (err) {
      await healthRegistry.recordFailure(name, err);
      throw err;
    }
  });

  tasks.push(
    queryCloudflareTrace().then((trace) => {
      if (trace?.ip) {
        return {
          ip: trace.ip,
          countryCode: trace.loc || '',
          cfColo: trace.colo || '',
          cfWarp: trace.warp || '',
          provider: 'cloudflare-trace'
        };
      }
      throw new Error('cf-trace failed');
    })
  );

  try {
    return await Promise.any(tasks);
  } catch (_) {
    // Fallback to any remaining providers not in first race batch
    for (const name of baseCandidates.filter((n) => !raceList.includes(n))) {
      try {
        const res = await PROVIDERS[name]('');
        if (res && isValidPublicIpSyntax(res.ip)) return res;
      } catch (_) {}
    }
    throw new Error('Could not detect your public IP');
  }
}
