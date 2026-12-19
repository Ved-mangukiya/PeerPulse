/*!
 * PeerPulse - IPv4/IPv6 Math, Embedded Address Decoding & RFC 8805 Geofeed Engine
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

const REGION_DISPLAY = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' });
  } catch (_) {
    return null;
  }
})();

export function countryNameFromCode(code) {
  if (!code || typeof code !== 'string') return '';
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return upper;
  try {
    return REGION_DISPLAY ? (REGION_DISPLAY.of(upper) || upper) : upper;
  } catch (_) {
    return upper;
  }
}

export function isValidIPv4(ip) {
  if (!ip || typeof ip !== 'string') return false;
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    const p = parts[i];
    if (!/^\d{1,3}$/.test(p)) return false;
    if (p.length > 1 && p.startsWith('0')) return false;
    const n = Number(p);
    if (n < 0 || n > 255) return false;
  }
  return true;
}

export function ip4ToUint32(ip) {
  if (!isValidIPv4(ip)) return null;
  const parts = ip.split('.');
  return (
    ((Number(parts[0]) << 24) >>> 0) +
    ((Number(parts[1]) << 16) >>> 0) +
    ((Number(parts[2]) << 8) >>> 0) +
    Number(parts[3])
  ) >>> 0;
}

export function uint32ToIp4(num) {
  const n = num >>> 0;
  return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

function expandIpv4Tail(ip) {
  const lastColon = ip.lastIndexOf(':');
  if (lastColon === -1) return ip;
  const tail = ip.slice(lastColon + 1);
  if (!tail.includes('.')) return ip;
  if (!isValidIPv4(tail)) return ip;
  const [a, b, c, d] = tail.split('.').map(Number);
  const g1 = ((a << 8) | b).toString(16);
  const g2 = ((c << 8) | d).toString(16);
  return `${ip.slice(0, lastColon + 1)}${g1}:${g2}`;
}

export function expandIPv6Groups(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let ip = raw.trim().replace(/^\[|\]$/g, '');
  if (ip.includes('%')) ip = ip.split('%')[0];
  if (!ip.includes(':') || ip.length < 2 || ip.length > 64) return null;
  ip = expandIpv4Tail(ip);
  if ((ip.match(/::/g) || []).length > 1) return null;

  let parts;
  if (ip.includes('::')) {
    const [leftRaw, rightRaw] = ip.split('::');
    const left = leftRaw ? leftRaw.split(':') : [];
    const right = rightRaw ? rightRaw.split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    parts = [...left, ...Array(missing).fill('0'), ...right];
  } else {
    parts = ip.split(':');
    if (parts.length !== 8) return null;
  }

  const groups = [];
  for (const p of parts) {
    if (!/^[0-9a-f]{1,4}$/i.test(p)) return null;
    groups.push(parseInt(p, 16));
  }
  return groups;
}

export function isValidIPv6(raw) {
  return expandIPv6Groups(raw) !== null;
}

export function compressIPv6Groups(groups) {
  if (!Array.isArray(groups) || groups.length !== 8) return '';
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (groups[i] === 0) {
      if (curStart === -1) {
        curStart = i;
        curLen = 1;
      } else {
        curLen++;
      }
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  const hex = groups.map((g) => g.toString(16));
  if (bestLen < 2) return hex.join(':');
  const left = hex.slice(0, bestStart).join(':');
  const right = hex.slice(bestStart + bestLen).join(':');
  return `${left}::${right}`;
}

export function ip6ToBigInt(raw) {
  const groups = expandIPv6Groups(raw);
  if (!groups) return null;
  let val = 0n;
  for (const g of groups) {
    val = (val << 16n) | BigInt(g);
  }
  return val;
}

export function bigIntToIp6(val) {
  const groups = [];
  let v = val;
  for (let i = 7; i >= 0; i--) {
    groups[i] = Number(v & 0xffffn);
    v >>= 16n;
  }
  return compressIPv6Groups(groups);
}

/**
 * Extracts embedded IPv4 addresses from IPv4-mapped (::ffff:0:0/96),
 * NAT64 well-known (64:ff9b::/96), 6to4 (2002::/16), and Teredo (2001:0000::/32).
 */
export function inspectEmbeddedIPv4(raw) {
  const groups = expandIPv6Groups(raw);
  if (!groups) return null;

  const isAllZero = (start, end) => {
    for (let i = start; i <= end; i++) {
      if (groups[i] !== 0) return false;
    }
    return true;
  };

  // IPv4-mapped: ::ffff:a.b.c.d
  if (isAllZero(0, 4) && groups[5] === 0xffff) {
    const num = (((groups[6] << 16) | groups[7]) >>> 0);
    return { scheme: 'ipv4-mapped', ipv4: uint32ToIp4(num) };
  }

  // Deprecated IPv4-compatible: ::a.b.c.d (excluding :: and ::1)
  if (isAllZero(0, 5) && !(groups[6] === 0 && groups[7] <= 1)) {
    const num = (((groups[6] << 16) | groups[7]) >>> 0);
    return { scheme: 'ipv4-compatible', ipv4: uint32ToIp4(num) };
  }

  // NAT64 well-known prefix: 64:ff9b::/96
  if (groups[0] === 0x0064 && groups[1] === 0xff9b && isAllZero(2, 5)) {
    const num = (((groups[6] << 16) | groups[7]) >>> 0);
    return { scheme: 'nat64', ipv4: uint32ToIp4(num) };
  }

  // 6to4: 2002:WWXX:YYZZ::/48 -> IPv4 is WW.XX.YY.ZZ
  if (groups[0] === 0x2002) {
    const num = (((groups[1] << 16) | groups[2]) >>> 0);
    return { scheme: '6to4', ipv4: uint32ToIp4(num) };
  }

  // Teredo: 2001:0000:SSSS:SSSS:FFFF:PPPP:CCCC:CCCC -> client IPv4 is XOR 0xffffffff
  if (groups[0] === 0x2001 && groups[1] === 0x0000) {
    const serverNum = (((groups[2] << 16) | groups[3]) >>> 0);
    const obfClient = (((groups[6] << 16) | groups[7]) >>> 0);
    const clientNum = (obfClient ^ 0xffffffff) >>> 0;
    const obfPort = groups[5] ^ 0xffff;
    return {
      scheme: 'teredo',
      ipv4: uint32ToIp4(clientNum),
      teredoServer: uint32ToIp4(serverNum),
      teredoClientPort: obfPort
    };
  }

  return null;
}

export function normalizeIp(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let ip = raw.trim().replace(/^\[|\]$/g, '');
  if (ip.includes('%')) ip = ip.split('%')[0];
  if (ip.toLowerCase().startsWith('::ffff:')) {
    const tail = ip.slice(7);
    if (isValidIPv4(tail)) return tail;
  }
  const groups = expandIPv6Groups(ip);
  if (groups) {
    const isMapped =
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      groups[5] === 0xffff;
    if (isMapped) {
      return uint32ToIp4((((groups[6] << 16) | groups[7]) >>> 0));
    }
    return compressIPv6Groups(groups);
  }
  return ip;
}

/**
 * Normalizes messy manual lookup inputs such as:
 *   "8.8.8.8:53", "[2001:4860:4860::8888]:443", "https://example.com/path", "dns.google"
 */
export function parseManualInput(raw) {
  if (!raw || typeof raw !== 'string') return { kind: 'empty', value: '' };
  let s = raw.trim();
  if (!s) return { kind: 'empty', value: '' };

  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      s = u.hostname;
    } catch (_) {}
  }

  // Bracketed IPv6 with optional port
  const bracketV6 = s.match(/^\[([^\]]+)\](?::\d{1,5})?$/);
  if (bracketV6) s = bracketV6[1];

  // IPv4:port
  const v4Port = s.match(/^(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/);
  if (v4Port && isValidIPv4(v4Port[1])) s = v4Port[1];

  // Strip trailing slash/path for bare hostnames
  if (!s.includes(':') && s.includes('/')) {
    s = s.split('/')[0];
  }

  const normalized = normalizeIp(s);
  if (isValidIPv4(normalized) || isValidIPv6(normalized)) {
    return {
      kind: 'ip',
      value: normalized,
      isPublic: !isSpecialOrPrivateIp(normalized)
    };
  }

  // Domain hostname:strip port if present
  const hostCandidate = s.replace(/:\d{1,5}$/, '').toLowerCase().replace(/\.$/, '');
  if (
    hostCandidate.length >= 3 &&
    hostCandidate.length <= 253 &&
    !hostCandidate.endsWith('.local') &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(hostCandidate)
  ) {
    return { kind: 'domain', value: hostCandidate };
  }

  return { kind: 'invalid', value: s };
}

export function isSpecialIPv4(ip) {
  if (!isValidIPv4(ip)) return true;
  const [a, b, c] = ip.split('.').map(Number);
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;      // RFC 6598 CGNAT
  if (a === 169 && b === 254) return true;                 // RFC 3927 Link-local
  if (a === 172 && b >= 16 && b <= 31) return true;        // RFC 1918
  if (a === 192 && b === 0 && c === 0) return true;        // IETF Protocol Assignments
  if (a === 192 && b === 0 && c === 2) return true;        // TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return true;      // Deprecated 6to4 relay
  if (a === 192 && b === 168) return true;                 // RFC 1918
  if (a === 198 && (b === 18 || b === 19)) return true;    // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true;     // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true;      // TEST-NET-3
  if (a >= 224) return true;                               // Multicast & Reserved (240.0.0.0/4)
  return false;
}

export function isSpecialIPv6(raw) {
  const groups = expandIPv6Groups(raw);
  if (!groups) return true;
  const [g0, g1] = groups;
  const isAllZero = groups.every((g) => g === 0);
  if (isAllZero) return true;                                    // ::
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true; // ::1
  if (g0 === 0x0100 && g1 === 0 && groups[2] === 0 && groups[3] === 0) return true; // Discard 100::/64
  if (g0 === 0x0064 && g1 === 0xff9b) return true;               // NAT64 64:ff9b::/96 & 64:ff9b:1::/48
  if (g0 === 0x2001 && g1 === 0x0db8) return true;               // Documentation 2001:db8::/32
  if (g0 === 0x2001 && g1 === 0x0002 && groups[2] === 0) return true; // Benchmarking 2001:2::/48
  if (g0 === 0x2001 && g1 >= 0x0010 && g1 <= 0x002f) return true;     // ORCHID / ORCHIDv2
  if (g0 === 0x2001 && g1 === 0x0000) return true;               // Teredo tunnel (use embedded IPv4 instead!)
  if (g0 === 0x2002) return true;                                // 6to4 tunnel (use embedded IPv4 instead!)
  if (g0 >= 0x3fff && g0 <= 0x3fff && g1 < 0x1000) return true;  // RFC 9637 Documentation 3fff::/20
  if (g0 === 0x5f00) return true;                                // RFC 9602 SRv6 SIDs
  if ((g0 & 0xffc0) === 0xfe80) return true;                     // Link-local fe80::/10
  if ((g0 & 0xffc0) === 0xfec0) return true;                     // Deprecated site-local fec0::/10
  if ((g0 & 0xfe00) === 0xfc00) return true;                     // ULA fc00::/7
  if ((g0 & 0xff00) === 0xff00) return true;                     // Multicast ff00::/8
  // Check IPv4-mapped / IPv4-compatible inner address
  const embedded = inspectEmbeddedIPv4(raw);
  if (embedded && (embedded.scheme === 'ipv4-mapped' || embedded.scheme === 'ipv4-compatible')) {
    return isSpecialIPv4(embedded.ipv4);
  }
  return false;
}

export function isSpecialOrPrivateIp(raw) {
  const ip = normalizeIp(raw);
  if (!ip || ip.toLowerCase().endsWith('.local')) return true;
  if (isValidIPv4(ip)) return isSpecialIPv4(ip);
  if (isValidIPv6(ip)) return isSpecialIPv6(ip);
  return true;
}

export function isValidPublicIpSyntax(raw) {
  const ip = normalizeIp(raw);
  if (!ip) return false;
  if (!isValidIPv4(ip) && !isValidIPv6(ip)) return false;
  return !isSpecialOrPrivateIp(ip);
}

/**
 * Classifies non-routable IPv4/IPv6 ranges with human-readable labels for diagnostics.
 */
export function classifyPrivateRange(raw) {
  const ip = normalizeIp(raw);
  if (!ip) return '';
  if (ip.toLowerCase().endsWith('.local')) return 'mDNS Privacy Alias (.local)';
  if (isValidIPv4(ip)) {
    if (ip.startsWith('172.20.10.')) return 'iOS Personal Hotspot (172.20.10.0/28)';
    if (ip.startsWith('192.168.43.')) return 'Android Mobile Hotspot (192.168.43.0/24)';
    if (ip.startsWith('192.168.42.')) return 'Android USB Tethering (192.168.42.0/24)';
    if (ip.startsWith('10.0.2.')) return 'Android Emulator / QEMU (10.0.2.0/24)';
    if (ip.startsWith('192.168.56.')) return 'VirtualBox Host-Only VM (192.168.56.0/24)';
    if (ip.startsWith('192.168.64.')) return 'macOS VM / UTM / OrbStack (192.168.64.0/24)';
    if (ip.startsWith('172.17.')) return 'Docker Bridge (172.17.0.0/16)';
    if (ip.startsWith('100.')) {
      const b = Number(ip.split('.')[1]);
      if (b >= 64 && b <= 127) return 'Carrier-Grade NAT / Tailscale (100.64.0.0/10)';
    }
    if (ip.startsWith('169.254.')) return 'Link-Local APIPA (169.254.0.0/16)';
    if (ip.startsWith('10.')) return 'RFC 1918 Private LAN (10.0.0.0/8)';
    if (ip.startsWith('192.168.')) return 'RFC 1918 Private LAN (192.168.0.0/16)';
    if (ip.startsWith('172.')) {
      const b = Number(ip.split('.')[1]);
      if (b >= 16 && b <= 31) return 'RFC 1918 Private LAN (172.16.0.0/12)';
    }
    if (ip.startsWith('127.')) return 'Loopback (127.0.0.0/8)';
  } else if (isValidIPv6(ip)) {
    const embedded = inspectEmbeddedIPv4(ip);
    if (embedded?.scheme === 'teredo') return `Teredo IPv6 Tunnel (${embedded.ipv4})`;
    if (embedded?.scheme === '6to4') return `6to4 IPv6 Tunnel (${embedded.ipv4})`;
    if (embedded?.scheme === 'nat64') return `NAT64 Translated (${embedded.ipv4})`;
    const low = ip.toLowerCase();
    if (low.startsWith('fe80:')) return 'IPv6 Link-Local (fe80::/10)';
    if (low.startsWith('fc') || low.startsWith('fd')) return 'IPv6 Unique Local (fc00::/7)';
  }
  return '';
}

export function detectIpVersion(raw) {
  const ip = normalizeIp(raw);
  if (!ip) return '';
  if (isValidIPv6(ip)) return 'IPv6';
  if (isValidIPv4(ip)) return 'IPv4';
  return '';
}

/**
 * Checks if IPv6 looks like EUI-64 (embedded MAC), privacy-extension temporary address, or ISP static.
 */
export function analyzeIpv6Characteristics(raw) {
  const groups = expandIPv6Groups(raw);
  if (!groups) return null;
  const isEui64 = (groups[5] & 0x00ff) === 0x00ff && (groups[6] & 0xff00) === 0xfe00;
  const isLowSequential = groups[4] === 0 && groups[5] === 0 && groups[6] === 0 && groups[7] < 65536;
  let embeddedOui = '';
  if (isEui64) {
    const b0 = ((groups[4] >>> 8) ^ 0x02).toString(16).padStart(2, '0');
    const b1 = (groups[4] & 0xff).toString(16).padStart(2, '0');
    const b2 = (groups[5] >>> 8).toString(16).padStart(2, '0');
    embeddedOui = `${b0}:${b1}:${b2}`.toUpperCase();
  }
  return {
    type: isEui64 ? 'EUI-64 (Hardware MAC-derived)' : isLowSequential ? 'Static / Sequential' : 'RFC 8981 Privacy Temporary',
    isEui64,
    embeddedOui,
    slash64Prefix: `${groups.slice(0, 4).map((g) => g.toString(16)).join(':')}::/64`
  };
}

export function ipInCidr(rawIp, rawCidr) {
  const ip = normalizeIp(rawIp);
  const cidr = String(rawCidr || '').trim();
  const slashIdx = cidr.indexOf('/');
  const netStr = slashIdx === -1 ? cidr : cidr.slice(0, slashIdx);
  const prefixStr = slashIdx === -1 ? null : cidr.slice(slashIdx + 1);

  if (isValidIPv4(ip) && isValidIPv4(netStr)) {
    const prefix = prefixStr === null ? 32 : Number(prefixStr);
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return { match: false, prefixLen: -1 };
    const ipNum = ip4ToUint32(ip);
    const netNum = ip4ToUint32(netStr);
    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    return {
      match: ((ipNum & mask) >>> 0) === ((netNum & mask) >>> 0),
      prefixLen: prefix
    };
  }

  if (isValidIPv6(ip) && isValidIPv6(netStr)) {
    const prefix = prefixStr === null ? 128 : Number(prefixStr);
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) return { match: false, prefixLen: -1 };
    const ipBig = ip6ToBigInt(ip);
    const netBig = ip6ToBigInt(netStr);
    if (ipBig === null || netBig === null) return { match: false, prefixLen: -1 };
    const shift = BigInt(128 - prefix);
    const match = prefix === 0 ? true : (ipBig >> shift) === (netBig >> shift);
    return { match, prefixLen: prefix };
  }

  return { match: false, prefixLen: -1 };
}

export function ip4InCidr(ip, cidr) {
  return ipInCidr(ip, cidr).match;
}

/**
 * Parses RFC 8805 CSV Geofeed text and performs Longest-Prefix Match (LPM) for both IPv4 & IPv6.
 * RFC 8805 columns: prefix,alpha2country,region(ISO 3166-2),city,postal(deprecated)
 */
export function parseGeofeedCsv(csvText) {
  const entries = [];
  if (!csvText || typeof csvText !== 'string') return entries;
  const lines = csvText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    const cols = [];
    let cur = '';
    let inQuotes = false;
    for (let j = 0; j < line.length; j++) {
      const ch = line[j];
      if (ch === '"') {
        if (inQuotes && line[j + 1] === '"') {
          cur += '"';
          j++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cols.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    if (cols.length < 2 || !cols[0]) continue;
    const prefix = cols[0];
    const isV6 = prefix.includes(':');
    const [netPart, lenPart] = prefix.split('/');
    const validNet = isV6 ? isValidIPv6(netPart) : isValidIPv4(netPart);
    if (!validNet) continue;
    const maxLen = isV6 ? 128 : 32;
    const prefixLen = lenPart !== undefined ? Number(lenPart) : maxLen;
    if (!Number.isInteger(prefixLen) || prefixLen < 0 || prefixLen > maxLen) continue;

    entries.push({
      prefix: `${netPart}/${prefixLen}`,
      isV6,
      prefixLen,
      countryCode: (cols[1] || '').toUpperCase().slice(0, 2),
      regionCode: (cols[2] || '').trim(),
      city: (cols[3] || '').trim(),
      postal: (cols[4] || '').trim()
    });
  }
  return entries;
}

export function matchGeofeedLpm(rawIp, entries) {
  const ip = normalizeIp(rawIp);
  if (!ip || !Array.isArray(entries) || !entries.length) return null;
  const isV6 = isValidIPv6(ip);
  const isV4 = isValidIPv4(ip);
  if (!isV4 && !isV6) return null;

  let best = null;
  let bestPrefixLen = -1;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.isV6 !== isV6) continue;
    if (entry.prefixLen <= bestPrefixLen) continue;
    const res = ipInCidr(ip, entry.prefix);
    if (res.match && res.prefixLen > bestPrefixLen) {
      best = entry;
      bestPrefixLen = res.prefixLen;
    }
  }
  if (!best) return null;

  const regionShort = best.regionCode && best.regionCode.includes('-')
    ? best.regionCode.split('-').slice(1).join('-')
    : best.regionCode;

  return {
    prefix: best.prefix,
    prefixLen: best.prefixLen,
    countryCode: best.countryCode,
    country: countryNameFromCode(best.countryCode),
    regionCode: best.regionCode,
    region: regionShort,
    city: best.city,
    postal: best.postal
  };
}

export function buildArpaName(rawIp) {
  const ip = normalizeIp(rawIp);
  if (isValidIPv4(ip)) {
    return `${ip.split('.').reverse().join('.')}.in-addr.arpa`;
  }
  const groups = expandIPv6Groups(ip);
  if (groups) {
    const hex = groups.map((g) => g.toString(16).padStart(4, '0')).join('');
    return `${hex.split('').reverse().join('.')}.ip6.arpa`;
  }
  return '';
}

export function buildCymruOriginQuery(rawIp) {
  const ip = normalizeIp(rawIp);
  if (isValidIPv4(ip)) {
    return `${ip.split('.').reverse().join('.')}.origin.asn.cymru.com`;
  }
  const groups = expandIPv6Groups(ip);
  if (groups) {
    const hex = groups.map((g) => g.toString(16).padStart(4, '0')).join('');
    return `${hex.split('').reverse().join('.')}.origin6.asn.cymru.com`;
  }
  return '';
}

export function parseAsnSplit(rawAsn) {
  const str = String(rawAsn || '').trim();
  if (!str) return { asn: '', asnNum: null, asname: '' };
  const m = str.match(/^(?:AS)?(\d+)\s*[-–—:,]?\s*(.*)$/i);
  if (!m) return { asn: str, asnNum: null, asname: '' };
  const asnNum = Number(m[1]);
  return {
    asn: `AS${asnNum}`,
    asnNum: Number.isFinite(asnNum) ? asnNum : null,
    asname: (m[2] || '').trim()
  };
}
