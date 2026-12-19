/*!
 * PeerPulse - WGS-84 Geodesy, Weiszfeld Geometric Median & CBG Fiber Physics Engine
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

// WGS-84 Ellipsoid Constants
const WGS84_A = 6378137.0;                  // Semi-major axis (m)
const WGS84_F = 1 / 298.257223563;          // Flattening
const WGS84_B = WGS84_A * (1 - WGS84_F);    // Semi-minor axis (m)
const EARTH_MEAN_RADIUS_M = 6371008.8;      // IUGG mean radius (m)

// Speed-of-light constants (ITU-T G.652 single-mode optical fiber)
export const SPEED_OF_LIGHT_VACUUM_KM_MS = 299.792458;
export const FIBER_REFRACTIVE_INDEX_G652 = 1.4682;
export const SPEED_OF_LIGHT_FIBER_KM_MS = SPEED_OF_LIGHT_VACUUM_KM_MS / FIBER_REFRACTIVE_INDEX_G652; // ~204.1905 km/ms one-way
export const MAX_RTT_FIBER_KM_PER_MS = SPEED_OF_LIGHT_FIBER_KM_MS / 2;   // ~102.095 km per 1 ms RTT
export const MAX_RTT_VACUUM_KM_PER_MS = SPEED_OF_LIGHT_VACUUM_KM_MS / 2; // ~149.896 km per 1 ms RTT
export const TYPICAL_ROUTING_STRETCH = 1.38; // Typical terrestrial fiber tortuosity factor

// Access-technology realistic baseline RTT overhead (ms)
export const ACCESS_BASE_RTT_MS = Object.freeze({
  'FTTH / Fiber': { min: 2, typical: 6, max: 14, stretch: 1.35 },
  'DOCSIS Cable': { min: 8, typical: 14, max: 26, stretch: 1.42 },
  'PPPoE / xDSL': { min: 10, typical: 22, max: 40, stretch: 1.48 },
  '4G/5G Cellular': { min: 18, typical: 36, max: 75, stretch: 1.55 },
  'LEO Satellite (Starlink)': { min: 22, typical: 42, max: 85, stretch: 1.5 },
  'GEO Satellite': { min: 520, typical: 600, max: 780, stretch: 1.2 },
  default: { min: 4, typical: 12, max: 28, stretch: 1.42 }
});

const TO_RAD = Math.PI / 180;
const TO_DEG = 180 / Math.PI;

export const COMPASS_16 = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'
];

export function isValidCoord(lat, lon) {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * Detects Null Island (0, 0) or sentinel placeholder coordinates used by faulty GeoIP feeds.
 */
export function isNullIsland(lat, lon) {
  if (!isValidCoord(lat, lon)) return true;
  return Math.abs(lat) < 0.05 && Math.abs(lon) < 0.05;
}

// Known GeoIP database country-centroid coordinates (MaxMind, IP2Location, DB-IP, Google/RIPE fallbacks)
export const COUNTRY_CENTROIDS = Object.freeze({
  US: [[37.751, -97.822], [37.0902, -95.7129], [39.8283, -98.5795], [38.0, -97.0], [39.76, -98.5]],
  CA: [[56.1304, -106.3468], [60.0, -95.0], [62.3823, -96.8147], [43.65, -79.38]],
  IN: [[20.5937, 78.9629], [21.9974, 79.0011], [20.0, 77.0], [22.0, 79.0], [21.0, 78.0]],
  GB: [[55.3781, -3.436], [51.4964, -0.1224], [54.0, -2.0], [52.48, -1.9]],
  DE: [[51.1657, 10.4515], [51.2993, 9.491], [51.0, 9.0]],
  FR: [[46.2276, 2.2137], [48.8582, 2.3387], [46.0, 2.0]],
  AU: [[-25.2744, 133.7751], [-33.494, 143.2104], [-27.0, 133.0]],
  BR: [[-14.235, -51.9253], [-10.0, -55.0], [-14.24, -53.19]],
  RU: [[61.524, 105.3188], [55.7386, 37.6068], [60.0, 100.0]],
  CN: [[35.8617, 104.1954], [34.7732, 113.722], [35.0, 105.0]],
  JP: [[36.2048, 138.2529], [35.69, 139.69], [36.0, 138.0]],
  IT: [[41.8719, 12.5674], [42.8333, 12.8333]],
  ES: [[40.4637, -3.7492], [40.0, -4.0]],
  NL: [[52.1326, 5.2913], [52.3824, 4.8995]],
  PL: [[51.9194, 19.1451], [52.0, 20.0]],
  SE: [[60.1282, 18.6435], [62.0, 15.0]],
  NO: [[60.472, 8.4689], [62.0, 10.0]],
  FI: [[61.9241, 25.7482], [64.0, 26.0]],
  DK: [[56.2639, 9.5018], [56.0, 10.0]],
  TR: [[38.9637, 35.2433], [39.0, 35.0]],
  UA: [[48.3794, 31.1656], [49.0, 32.0]],
  RO: [[45.9432, 24.9668], [46.0, 25.0]],
  GR: [[39.0742, 21.8243], [39.0, 22.0]],
  PT: [[39.3999, -8.2245], [39.5, -8.0]],
  CH: [[46.8182, 8.2275], [47.0, 8.0]],
  AT: [[47.5162, 14.5501], [47.3333, 13.3333]],
  BE: [[50.5039, 4.4699], [50.8333, 4.0]],
  IE: [[53.4129, -8.2439], [53.0, -8.0]],
  CZ: [[49.8175, 15.473], [49.75, 15.5]],
  HU: [[47.1625, 19.5033], [47.0, 20.0]],
  BG: [[42.7339, 25.4858], [43.0, 25.0]],
  RS: [[44.0165, 21.0059]],
  HR: [[45.1, 15.2]],
  MX: [[23.6345, -102.5528], [23.0, -102.0]],
  AR: [[-38.4161, -63.6167], [-34.0, -64.0]],
  CL: [[-35.6751, -71.543], [-30.0, -71.0]],
  CO: [[4.5709, -74.2973], [4.0, -72.0]],
  PE: [[-9.19, -75.0152], [-10.0, -76.0]],
  VE: [[6.4238, -66.5897]],
  EC: [[-1.8312, -78.1834]],
  ZA: [[-30.5595, 22.9375], [-29.0, 24.0]],
  EG: [[26.8206, 30.8025], [27.0, 30.0]],
  NG: [[9.082, 8.6753], [10.0, 8.0]],
  KE: [[-0.0236, 37.9062], [1.0, 38.0]],
  MA: [[31.7917, -7.0926], [32.0, -5.0]],
  DZ: [[28.0339, 1.6596]],
  SA: [[23.8859, 45.0792], [25.0, 45.0]],
  AE: [[23.4241, 53.8478], [24.0, 54.0]],
  IL: [[31.0461, 34.8516], [31.5, 34.75]],
  PK: [[30.3753, 69.3451], [30.0, 70.0]],
  BD: [[23.685, 90.3563], [24.0, 90.0]],
  LK: [[7.8731, 80.7718]],
  NP: [[28.3949, 84.124]],
  ID: [[-0.7893, 113.9213], [-5.0, 120.0], [-6.175, 106.827]],
  MY: [[4.2105, 101.9758], [2.5, 112.5]],
  TH: [[15.87, 100.9925], [15.0, 100.0]],
  VN: [[14.0583, 108.2772], [16.0, 108.0]],
  PH: [[12.8797, 121.774], [13.0, 122.0]],
  KR: [[35.9078, 127.7669], [37.0, 127.5]],
  TW: [[23.6978, 120.9605], [23.5, 121.0]],
  NZ: [[-40.9006, 174.886], [-41.0, 174.0]],
  IR: [[32.4279, 53.688]],
  IQ: [[33.2232, 43.6793]],
  KZ: [[48.0196, 66.9237]],
  SG: [[1.3521, 103.8198]],
  HK: [[22.3193, 114.1694]],
  SK: [[48.669, 19.699]],
  SI: [[46.1512, 14.9955]],
  LT: [[55.1694, 23.8813]],
  LV: [[56.8796, 24.6032]],
  EE: [[58.5953, 25.0136]],
  BY: [[53.7098, 27.9534]],
  MD: [[47.4116, 28.3699]],
  AL: [[41.1533, 20.1683]],
  BA: [[43.9159, 17.6791]],
  MK: [[41.6086, 21.7453]],
  GE: [[42.3154, 43.3569]],
  AM: [[40.0691, 45.0382]],
  AZ: [[40.1431, 47.5769]],
  UZ: [[41.3775, 64.5853]],
  GH: [[7.9465, -1.0232]],
  TN: [[33.8869, 9.5375]],
  ET: [[9.145, 40.4897]],
  TZ: [[-6.369, 34.8888]],
  UY: [[-32.5228, -55.7658]],
  PY: [[-23.4425, -58.4438]],
  BO: [[-16.2902, -63.5887]],
  CR: [[9.7489, -83.7534]],
  PA: [[8.538, -80.7821]],
  GT: [[15.7835, -90.2308]],
  DO: [[18.7357, -70.1627]],
  QA: [[25.3548, 51.1839]],
  KW: [[29.3117, 47.4818]],
  OM: [[21.4735, 55.9754]],
  JO: [[30.5852, 36.2384]],
  LB: [[33.8547, 35.8623]],
  MM: [[21.9162, 95.956]],
  KH: [[12.5657, 104.991]],
  IS: [[64.9631, -19.0208]],
  LU: [[49.8153, 6.1296]],
  CY: [[35.1264, 33.4299]]
});

/**
 * Checks if coordinates match a known country centroid placeholder (e.g., MaxMind's 37.751, -97.822).
 * City-states (SG, HK) are excluded because the country IS the city.
 */
export function isCountryCentroid(lat, lon, countryCode, hasCity = false) {
  if (!isValidCoord(lat, lon)) return false;
  const cc = String(countryCode || '').toUpperCase();
  if (cc === 'SG' || cc === 'HK' || cc === 'MC' || cc === 'VA' || cc === 'MO' || cc === 'LU') {
    return false;
  }
  const refs = cc && COUNTRY_CENTROIDS[cc] ? COUNTRY_CENTROIDS[cc] : null;
  if (refs) {
    for (const [cLat, cLon] of refs) {
      if (Math.abs(lat - cLat) < 0.08 && Math.abs(lon - cLon) < 0.08) {
        return true;
      }
      // Also catch exact integer/half-degree fallbacks when no city is provided
      if (!hasCity && Math.abs(lat - cLat) < 0.35 && Math.abs(lon - cLon) < 0.35) {
        return true;
      }
    }
  }
  // Global MaxMind US/India/UK/DE default centroids even if countryCode is missing
  if (!hasCity) {
    if (Math.abs(lat - 37.751) < 0.02 && Math.abs(lon + 97.822) < 0.02) return true;
    if (Math.abs(lat - 21.9974) < 0.02 && Math.abs(lon - 79.0011) < 0.02) return true;
  } else {
    // Even if provider claims a city name, exact 37.751,-97.822 (Wichita/Kansas farm) is famous fake centroid!
    if (Math.abs(lat - 37.751) < 0.005 && Math.abs(lon + 97.822) < 0.005) return true;
  }
  return false;
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * TO_RAD;
  const dLon = (lon2 - lon1) * TO_RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * TO_RAD) * Math.cos(lat2 * TO_RAD) * Math.sin(dLon / 2) ** 2;
  return EARTH_MEAN_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

/**
 * WGS-84 Vincenty inverse formula for sub-millimeter ellipsoidal distance & azimuth bearings.
 * Falls back cleanly to Haversine for near-antipodal pairs where Vincenty may oscillate.
 */
export function vincentyInverse(lat1, lon1, lat2, lon2) {
  if (!isValidCoord(lat1, lon1) || !isValidCoord(lat2, lon2)) {
    return { meters: NaN, bearingDeg: NaN, reverseBearingDeg: NaN, method: 'invalid' };
  }
  if (Math.abs(lat1 - lat2) < 1e-10 && Math.abs(lon1 - lon2) < 1e-10) {
    return { meters: 0, bearingDeg: 0, reverseBearingDeg: 180, method: 'exact-zero' };
  }

  const phi1 = lat1 * TO_RAD;
  const phi2 = lat2 * TO_RAD;
  const L = (lon2 - lon1) * TO_RAD;
  const U1 = Math.atan((1 - WGS84_F) * Math.tan(phi1));
  const U2 = Math.atan((1 - WGS84_F) * Math.tan(phi2));
  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);

  let lambda = L;
  let iterLimit = 100;
  let sinSigma = 0;
  let cosSigma = 0;
  let sigma = 0;
  let sinAlpha = 0;
  let cosSqAlpha = 0;
  let cos2SigmaM = 0;
  let sinLambda = 0;
  let cosLambda = 0;

  do {
    sinLambda = Math.sin(lambda);
    cosLambda = Math.cos(lambda);
    sinSigma = Math.sqrt(
      (cosU2 * sinLambda) ** 2 +
      (cosU1 * sinU2 - sinU1 * cosU2 * cosLambda) ** 2
    );
    if (sinSigma === 0) {
      return { meters: 0, bearingDeg: 0, reverseBearingDeg: 180, method: 'coincident' };
    }
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);
    sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cosSqAlpha = 1 - sinAlpha ** 2;
    cos2SigmaM = cosSqAlpha !== 0 ? cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha : 0;
    const C = (WGS84_F / 16) * cosSqAlpha * (4 + WGS84_F * (4 - 3 * cosSqAlpha));
    const prevLambda = lambda;
    lambda = L + (1 - C) * WGS84_F * sinAlpha * (
      sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2))
    );
    if (Math.abs(lambda - prevLambda) < 1e-12) break;
  } while (--iterLimit > 0);

  if (iterLimit === 0) {
    const meters = haversineMeters(lat1, lon1, lat2, lon2);
    const deg = compassBearingDeg(lat1, lon1, lat2, lon2);
    return { meters, bearingDeg: deg, reverseBearingDeg: (deg + 180) % 360, method: 'haversine-fallback' };
  }

  const uSq = cosSqAlpha * ((WGS84_A ** 2 - WGS84_B ** 2) / WGS84_B ** 2);
  const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma = B * sinSigma * (
    cos2SigmaM + (B / 4) * (
      cosSigma * (-1 + 2 * cos2SigmaM ** 2) -
      (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)
    )
  );
  const meters = WGS84_B * A * (sigma - deltaSigma);
  const fwdAz = Math.atan2(cosU2 * sinLambda, cosU1 * sinU2 - sinU1 * cosU2 * cosLambda);
  const revAz = Math.atan2(cosU1 * sinLambda, -sinU1 * cosU2 + cosU1 * sinU2 * cosLambda);

  return {
    meters,
    bearingDeg: ((fwdAz * TO_DEG) + 360) % 360,
    reverseBearingDeg: ((revAz * TO_DEG) + 360) % 360,
    method: 'vincenty-wgs84'
  };
}

export function compassBearingDeg(lat1, lon1, lat2, lon2) {
  const dLon = (lon2 - lon1) * TO_RAD;
  const y = Math.sin(dLon) * Math.cos(lat2 * TO_RAD);
  const x =
    Math.cos(lat1 * TO_RAD) * Math.sin(lat2 * TO_RAD) -
    Math.sin(lat1 * TO_RAD) * Math.cos(lat2 * TO_RAD) * Math.cos(dLon);
  return (Math.atan2(y, x) * TO_DEG + 360) % 360;
}

export function bearingToCardinal(deg) {
  if (!Number.isFinite(deg)) return '';
  return COMPASS_16[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

export function compassBearing(lat1, lon1, lat2, lon2) {
  return bearingToCardinal(vincentyInverse(lat1, lon1, lat2, lon2).bearingDeg);
}

/**
 * Computes destination point given start lat/lon, bearing (deg), and distance (km).
 */
export function destinationPoint(lat, lon, bearingDeg, distanceKm) {
  const delta = (distanceKm * 1000) / EARTH_MEAN_RADIUS_M;
  const theta = bearingDeg * TO_RAD;
  const phi1 = lat * TO_RAD;
  const lam1 = lon * TO_RAD;

  const sinPhi2 = Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta);
  const phi2 = Math.asin(Math.max(-1, Math.min(1, sinPhi2)));
  const y = Math.sin(theta) * Math.sin(delta) * Math.cos(phi1);
  const x = Math.cos(delta) - Math.sin(phi1) * sinPhi2;
  const lam2 = lam1 + Math.atan2(y, x);

  return {
    lat: phi2 * TO_DEG,
    lon: ((((lam2 * TO_DEG) + 540) % 360) - 180)
  };
}

/**
 * Generates points along the great-circle arc (SLERP on unit sphere) between two coordinates.
 */
export function greatCircleArc(lat1, lon1, lat2, lon2, segments = 48) {
  const toVec = (la, lo) => {
    const phi = la * TO_RAD;
    const lam = lo * TO_RAD;
    return [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)];
  };
  const v1 = toVec(lat1, lon1);
  const v2 = toVec(lat2, lon2);
  const dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-6) return [{ lat: lat1, lon: lon1 }, { lat: lat2, lon: lon2 }];
  const sinO = Math.sin(omega);
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = Math.sin((1 - t) * omega) / sinO;
    const b = Math.sin(t * omega) / sinO;
    const x = a * v1[0] + b * v2[0];
    const y = a * v1[1] + b * v2[1];
    const z = a * v1[2] + b * v2[2];
    const lat = Math.atan2(z, Math.sqrt(x * x + y * y)) * TO_DEG;
    const lon = Math.atan2(y, x) * TO_DEG;
    pts.push({ lat, lon });
  }
  return pts;
}

/**
 * Computes a geodesic ring around (lat, lon) with radius radiusKm.
 */
export function geodesicCircle(lat, lon, radiusKm, segments = 64) {
  const clampedKm = Math.max(0.5, Math.min(19500, radiusKm));
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    pts.push(destinationPoint(lat, lon, (i / segments) * 360, clampedKm));
  }
  return pts;
}

/**
 * Antimeridian-safe Weighted Geometric Median on the 3D Unit Sphere (Weiszfeld algorithm).
 * Minimizes weighted sum of Euclidean chord distances on S^2, robust to outliers & ±180° wrap.
 */
export function weightedGeometricMedian(points) {
  const valid = (points || []).filter(
    (p) => isValidCoord(p.lat, p.lon) && (typeof p.weight !== 'number' || p.weight > 0)
  );
  if (!valid.length) return null;
  if (valid.length === 1) return { lat: valid[0].lat, lon: valid[0].lon };

  const vecs = valid.map((p) => {
    const phi = p.lat * TO_RAD;
    const lam = p.lon * TO_RAD;
    return {
      x: Math.cos(phi) * Math.cos(lam),
      y: Math.cos(phi) * Math.sin(lam),
      z: Math.sin(phi),
      w: typeof p.weight === 'number' && Number.isFinite(p.weight) ? p.weight : 1
    };
  });

  // Initialize with weighted mean vector projected onto S^2
  let cx = 0, cy = 0, cz = 0;
  for (const v of vecs) {
    cx += v.x * v.w;
    cy += v.y * v.w;
    cz += v.z * v.w;
  }
  let norm = Math.hypot(cx, cy, cz);
  if (norm < 1e-12) {
    cx = vecs[0].x;
    cy = vecs[0].y;
    cz = vecs[0].z;
  } else {
    cx /= norm; cy /= norm; cz /= norm;
  }

  for (let iter = 0; iter < 40; iter++) {
    let numX = 0, numY = 0, numZ = 0, den = 0;
    let exactMatch = null;
    for (const v of vecs) {
      const d = Math.hypot(cx - v.x, cy - v.y, cz - v.z);
      if (d < 1e-9) {
        exactMatch = v;
        continue;
      }
      const coeff = v.w / d;
      numX += v.x * coeff;
      numY += v.y * coeff;
      numZ += v.z * coeff;
      den += coeff;
    }
    if (den === 0) break;
    let nx = numX / den;
    let ny = numY / den;
    let nz = numZ / den;
    if (exactMatch) {
      const rNorm = Math.hypot(numX, numY, numZ);
      if (rNorm <= exactMatch.w) {
        cx = exactMatch.x; cy = exactMatch.y; cz = exactMatch.z;
        break;
      }
    }
    const nNorm = Math.hypot(nx, ny, nz);
    if (nNorm < 1e-12) break;
    nx /= nNorm; ny /= nNorm; nz /= nNorm;
    const step = Math.hypot(nx - cx, ny - cy, nz - cz);
    cx = nx; cy = ny; cz = nz;
    if (step < 1e-8) break;
  }

  const lat = Math.atan2(cz, Math.hypot(cx, cy)) * TO_DEG;
  const lon = Math.atan2(cy, cx) * TO_DEG;
  return { lat, lon };
}

/**
 * Checks whether a geographic longitude plausibly matches an IANA timezone's standard UTC offset.
 * Note: intentionally generous (±28°) because DST and political borders (China, India, Spain, Argentina) shift zones.
 */
export function checkTimezoneLonConsistency(timezone, lon) {
  if (!timezone || !Number.isFinite(lon)) return { consistent: true, offsetHours: null, expectedLon: null, deltaDeg: null };
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'shortOffset'
    }).formatToParts(now);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    const m = tzPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/i);
    let offsetHours = 0;
    if (m) {
      const sign = m[1] === '-' ? -1 : 1;
      offsetHours = sign * (Number(m[2]) + (Number(m[3] || 0) / 60));
    } else if (!/UTC|GMT/i.test(tzPart)) {
      return { consistent: true, offsetHours: null, expectedLon: null, deltaDeg: null };
    }
    const expectedLon = offsetHours * 15;
    let deltaDeg = Math.abs(lon - expectedLon);
    if (deltaDeg > 180) deltaDeg = 360 - deltaDeg;
    return {
      consistent: deltaDeg <= 40,
      offsetHours,
      expectedLon,
      deltaDeg: Math.round(deltaDeg)
    };
  } catch (_) {
    return { consistent: true, offsetHours: null, expectedLon: null, deltaDeg: null };
  }
}

/**
 * Computes statistical distribution over an array of RTT samples (ms).
 */
export function computeRttStats(samples) {
  const clean = (samples || [])
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v) && v > 0 && v < 15000);
  if (!clean.length) return null;

  const sorted = [...clean].sort((a, b) => a - b);
  const n = sorted.length;
  const quantile = (q) => {
    if (n === 1) return sorted[0];
    const pos = q * (n - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    const frac = pos - lo;
    return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
  };

  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const stddev = Math.sqrt(variance);

  // 10% trimmed mean removes bufferbloat spikes
  const trim = n >= 10 ? Math.floor(n * 0.1) : 0;
  const trimmedSlice = sorted.slice(trim, n - trim);
  const trimmedMean = trimmedSlice.reduce((a, v) => a + v, 0) / trimmedSlice.length;

  const min = sorted[0];
  const p10 = quantile(0.1);
  const p25 = quantile(0.25);
  const median = quantile(0.5);
  const p75 = quantile(0.75);
  const p95 = quantile(0.95);
  const max = sorted[n - 1];
  const cv = mean > 0 ? stddev / mean : 0; // Coefficient of variation

  let stability = 'Excellent';
  if (cv > 0.45 || stddev > 45) stability = 'Volatile (Jittery)';
  else if (cv > 0.25 || stddev > 20) stability = 'Moderate';
  else if (cv > 0.12 || stddev > 8) stability = 'Good';

  const r1 = (v) => Math.round(v * 10) / 10;
  return {
    count: n,
    min: r1(min),
    p10: r1(p10),
    p25: r1(p25),
    median: r1(median),
    p75: r1(p75),
    p95: r1(p95),
    max: r1(max),
    mean: r1(mean),
    trimmedMean: r1(trimmedMean),
    stddev: r1(stddev),
    jitterCv: Math.round(cv * 100) / 100,
    stability,
    // Baseline RTT used for CBG physics (minimum or p10 when enough samples exist to reject outliers)
    baselineMs: r1(n >= 12 ? p10 : min)
  };
}

/**
 * Constraint-Based Geolocation (CBG) Fiber Physics verification.
 * Accounts for ITU-T G.652 silica refractive index (n=1.4682), access-tech base latency, and routing stretch.
 */
export function verifyDistanceWithRtt(distanceKm, rttMs, accessTech = '', rttStats = null) {
  const effectiveRtt =
    rttStats && typeof rttStats.baselineMs === 'number' && rttStats.baselineMs > 0
      ? rttStats.baselineMs
      : rttMs;

  if (!Number.isFinite(effectiveRtt) || effectiveRtt <= 0) {
    return {
      physicsStatus: 'unknown',
      effectiveRttMs: null,
      maxPhysicsKm: null,
      realisticMaxKm: null,
      vacuumMaxKm: null,
      expectedRttLowMs: null,
      expectedRttHighMs: null,
      fiberUtilizationPct: null,
      detourRatio: null,
      vpnDetourScore: null,
      vpnDetourLabel: '',
      physicsNote: ''
    };
  }

  const profile = ACCESS_BASE_RTT_MS[accessTech] || ACCESS_BASE_RTT_MS.default;
  const isGeoSat = accessTech === 'GEO Satellite';

  // Subtract minimal physical last-mile floor for realistic estimate (never below 0.5ms)
  const netPropagationBudgetMs = Math.max(0.5, effectiveRtt - profile.min * 0.6);
  const vacuumMaxKm = Math.round(effectiveRtt * MAX_RTT_VACUUM_KM_PER_MS);
  const theoreticalMaxKm = Math.round(effectiveRtt * MAX_RTT_FIBER_KM_PER_MS);
  const realisticMaxKm = isGeoSat
    ? Math.round(Math.max(100, effectiveRtt - 480) * (MAX_RTT_FIBER_KM_PER_MS / profile.stretch))
    : Math.round((netPropagationBudgetMs * MAX_RTT_FIBER_KM_PER_MS) / profile.stretch);

  if (!Number.isFinite(distanceKm)) {
    return {
      physicsStatus: 'unknown',
      effectiveRttMs: Math.round(effectiveRtt * 10) / 10,
      maxPhysicsKm: theoreticalMaxKm,
      realisticMaxKm,
      vacuumMaxKm,
      expectedRttLowMs: null,
      expectedRttHighMs: null,
      fiberUtilizationPct: null,
      detourRatio: null,
      vpnDetourScore: null,
      vpnDetourLabel: '',
      physicsNote: `Speed bound: max ~${realisticMaxKm.toLocaleString()} km realistic (~${theoreticalMaxKm.toLocaleString()} km silica-fiber limit) at ${effectiveRtt} ms RTT.`
    };
  }

  // Exact physics: minimum round-trip propagation time over great-circle distance in G.652 silica fiber
  const minFiberRttMs = distanceKm / MAX_RTT_FIBER_KM_PER_MS;
  const expectedRttLowMs = Math.round((minFiberRttMs * 1.15 + profile.min) * 10) / 10;
  const expectedRttHighMs = Math.round((minFiberRttMs * profile.stretch * 1.45 + profile.max) * 10) / 10;
  const expectedTypicalMs = Math.max(profile.typical, minFiberRttMs * profile.stretch + profile.typical);

  const fiberUtilizationPct = distanceKm > 0
    ? Math.round((minFiberRttMs / effectiveRtt) * 100)
    : 0;

  const detourRatio = effectiveRtt / Math.max(8, expectedTypicalMs);

  let vpnDetourScore = Math.max(0, Math.min(100, Math.round((detourRatio - 1.35) * 32)));
  let vpnDetourLabel = '';

  if (isGeoSat) {
    return {
      physicsStatus: 'consistent',
      effectiveRttMs: Math.round(effectiveRtt * 10) / 10,
      maxPhysicsKm: theoreticalMaxKm,
      realisticMaxKm,
      vacuumMaxKm,
      expectedRttLowMs,
      expectedRttHighMs,
      fiberUtilizationPct,
      detourRatio: Math.round(detourRatio * 100) / 100,
      vpnDetourScore: 10,
      vpnDetourLabel: 'GEO Satellite Latency (Normal)',
      physicsNote: `Geostationary satellite link adds ~550ms orbit delay; ${effectiveRtt} ms matches.`
    };
  }

  // Physically impossible: faster than light in single-mode silica fiber (with 12% measurement tolerance)
  if (distanceKm > theoreticalMaxKm * 1.12 && distanceKm > 80) {
    const exceedsVacuum = distanceKm > vacuumMaxKm * 1.05;
    return {
      physicsStatus: 'impossible',
      effectiveRttMs: Math.round(effectiveRtt * 10) / 10,
      maxPhysicsKm: theoreticalMaxKm,
      realisticMaxKm,
      vacuumMaxKm,
      expectedRttLowMs,
      expectedRttHighMs,
      fiberUtilizationPct,
      detourRatio: Math.round(detourRatio * 100) / 100,
      vpnDetourScore: Math.max(vpnDetourScore, exceedsVacuum ? 92 : 80),
      vpnDetourLabel: exceedsVacuum ? 'Breaks Vacuum c (Stale DB / Proxy)' : 'Faster Than Fiber c (Likely VPN / Wrong Pin)',
      physicsNote: `Ping ${effectiveRtt} ms cannot physically reach ${Math.round(distanceKm).toLocaleString()} km (fiber limit ~${theoreticalMaxKm.toLocaleString()} km). Likely VPN exit, Anycast, or stale GeoIP pin.`
    };
  }

  // Unlikely: beats realistic terrestrial routing stretch significantly
  if (distanceKm > realisticMaxKm * 1.3 && distanceKm > 120) {
    return {
      physicsStatus: 'unlikely',
      effectiveRttMs: Math.round(effectiveRtt * 10) / 10,
      maxPhysicsKm: theoreticalMaxKm,
      realisticMaxKm,
      vacuumMaxKm,
      expectedRttLowMs,
      expectedRttHighMs,
      fiberUtilizationPct,
      detourRatio: Math.round(detourRatio * 100) / 100,
      vpnDetourScore: Math.max(vpnDetourScore, 50),
      vpnDetourLabel: 'Closer Than Map Shows',
      physicsNote: `Ping ${effectiveRtt} ms is faster than typical routing for ${Math.round(distanceKm).toLocaleString()} km (expected ${expectedRttLowMs}–${expectedRttHighMs} ms). Likely closer than pin.`
    };
  }

  // Much slower than direct fiber suggests a VPN tunnel detour, hairpinning, or bufferbloat
  if (detourRatio >= 2.8 && effectiveRtt >= 75) {
    vpnDetourLabel = `Possible VPN Detour (${detourRatio.toFixed(1)}× expected RTT)`;
  } else if (detourRatio >= 2.0 && effectiveRtt >= 55) {
    vpnDetourLabel = `Elevated Route Delay (${detourRatio.toFixed(1)}× expected RTT)`;
  } else {
    vpnDetourLabel = 'Speed Check Passed';
  }

  return {
    physicsStatus: 'consistent',
    effectiveRttMs: Math.round(effectiveRtt * 10) / 10,
    maxPhysicsKm: theoreticalMaxKm,
    realisticMaxKm,
    vacuumMaxKm,
    expectedRttLowMs,
    expectedRttHighMs,
    fiberUtilizationPct,
    detourRatio: Math.round(detourRatio * 100) / 100,
    vpnDetourScore,
    vpnDetourLabel,
    physicsNote: `Ping ${effectiveRtt} ms matches ~${Math.round(distanceKm).toLocaleString()} km (expected ${expectedRttLowMs}–${expectedRttHighMs} ms • ${fiberUtilizationPct}% of fiber c).`
  };
}
