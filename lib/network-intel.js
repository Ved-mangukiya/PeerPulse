/*!
 * PeerPulse - Network Intelligence: PTR/CLLI PoP Parser, ASN Classifier & VPN Risk Scorer
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

// Verified global IATA / IXP / PoP hub coordinates: [city, countryCode, lat, lon]
export const PTR_POP_HUBS = Object.freeze({
  // India & South Asia
  bom: ['Mumbai', 'IN', 19.0896, 72.8656],
  del: ['Delhi', 'IN', 28.5562, 77.1],
  blr: ['Bengaluru', 'IN', 12.9716, 77.5946],
  maa: ['Chennai', 'IN', 13.0827, 80.2707],
  hyd: ['Hyderabad', 'IN', 17.385, 78.4867],
  ccu: ['Kolkata', 'IN', 22.5726, 88.3639],
  amd: ['Ahmedabad', 'IN', 23.0225, 72.5714],
  pnq: ['Pune', 'IN', 18.5204, 73.8567],
  cok: ['Kochi', 'IN', 9.9312, 76.2673],
  goi: ['Goa', 'IN', 15.3808, 73.8314],
  nag: ['Nagpur', 'IN', 21.1458, 79.0882],
  jai: ['Jaipur', 'IN', 26.9124, 75.7873],
  lko: ['Lucknow', 'IN', 26.8467, 80.9462],
  pat: ['Patna', 'IN', 25.5941, 85.1376],
  stv: ['Surat', 'IN', 21.1702, 72.8311],
  bdq: ['Vadodara', 'IN', 22.3072, 73.1812],
  raj: ['Rajkot', 'IN', 22.3039, 70.8022],
  idr: ['Indore', 'IN', 22.7196, 75.8577],
  bho: ['Bhopal', 'IN', 23.2599, 77.4126],
  ixc: ['Chandigarh', 'IN', 30.7333, 76.7794],
  atq: ['Amritsar', 'IN', 31.634, 74.8723],
  gau: ['Guwahati', 'IN', 26.1445, 91.7362],
  bbi: ['Bhubaneswar', 'IN', 20.2961, 85.8245],
  trv: ['Thiruvananthapuram', 'IN', 8.5241, 76.9366],
  cjb: ['Coimbatore', 'IN', 11.0168, 76.9558],
  vtz: ['Visakhapatnam', 'IN', 17.6868, 83.2185],
  knu: ['Kanpur', 'IN', 26.4499, 80.3319],
  ixr: ['Ranchi', 'IN', 23.3441, 85.3096],
  rpr: ['Raipur', 'IN', 21.2514, 81.6296],
  sxr: ['Srinagar', 'IN', 34.0837, 74.7973],
  ixj: ['Jammu', 'IN', 32.7266, 74.857],
  ded: ['Dehradun', 'IN', 30.3165, 78.0322],
  vns: ['Varanasi', 'IN', 25.3176, 82.9739],
  ixm: ['Madurai', 'IN', 9.9252, 78.1198],
  ixe: ['Mangaluru', 'IN', 12.9141, 74.856],
  ndls: ['New Delhi', 'IN', 28.6139, 77.209],
  khi: ['Karachi', 'PK', 24.8607, 67.0011],
  lhe: ['Lahore', 'PK', 31.5204, 74.3587],
  isb: ['Islamabad', 'PK', 33.6844, 73.0479],
  dac: ['Dhaka', 'BD', 23.8103, 90.4125],
  cmb: ['Colombo', 'LK', 6.9271, 79.8612],
  ktm: ['Kathmandu', 'NP', 27.7172, 85.324],

  // North America
  nyc: ['New York', 'US', 40.7128, -74.006],
  jfk: ['New York', 'US', 40.6413, -73.7781],
  lga: ['New York', 'US', 40.7769, -73.874],
  ewr: ['Newark', 'US', 40.6895, -74.1745],
  iad: ['Ashburn', 'US', 39.0438, -77.4874],
  dca: ['Washington DC', 'US', 38.9072, -77.0369],
  bwi: ['Baltimore', 'US', 39.1754, -76.6683],
  bos: ['Boston', 'US', 42.3601, -71.0589],
  phl: ['Philadelphia', 'US', 39.9526, -75.1652],
  pit: ['Pittsburgh', 'US', 40.4406, -79.9959],
  ord: ['Chicago', 'US', 41.8781, -87.6298],
  chi: ['Chicago', 'US', 41.8781, -87.6298],
  dtw: ['Detroit', 'US', 42.3314, -83.0458],
  msp: ['Minneapolis', 'US', 44.9778, -93.265],
  stl: ['St. Louis', 'US', 38.627, -90.1994],
  mci: ['Kansas City', 'US', 39.0997, -94.5786],
  cmh: ['Columbus', 'US', 39.9612, -82.9988],
  cle: ['Cleveland', 'US', 41.4993, -81.6944],
  ind: ['Indianapolis', 'US', 39.7684, -86.1581],
  bna: ['Nashville', 'US', 36.1627, -86.7816],
  atl: ['Atlanta', 'US', 33.749, -84.388],
  clt: ['Charlotte', 'US', 35.2271, -80.8431],
  rdu: ['Raleigh', 'US', 35.7796, -78.6382],
  mia: ['Miami', 'US', 25.7617, -80.1918],
  fll: ['Fort Lauderdale', 'US', 26.1224, -80.1373],
  tpa: ['Tampa', 'US', 27.9506, -82.4572],
  mco: ['Orlando', 'US', 28.5383, -81.3792],
  jax: ['Jacksonville', 'US', 30.3322, -81.6557],
  msy: ['New Orleans', 'US', 29.9511, -90.0715],
  dfw: ['Dallas', 'US', 32.7767, -96.797],
  dal: ['Dallas', 'US', 32.7767, -96.797],
  iah: ['Houston', 'US', 29.7604, -95.3698],
  hou: ['Houston', 'US', 29.7604, -95.3698],
  aus: ['Austin', 'US', 30.2672, -97.7431],
  sat: ['San Antonio', 'US', 29.4241, -98.4936],
  den: ['Denver', 'US', 39.7392, -104.9903],
  slc: ['Salt Lake City', 'US', 40.7608, -111.891],
  phx: ['Phoenix', 'US', 33.4484, -112.074],
  las: ['Las Vegas', 'US', 36.1699, -115.1398],
  lax: ['Los Angeles', 'US', 34.0522, -118.2437],
  san: ['San Diego', 'US', 32.7157, -117.1611],
  sjc: ['San Jose', 'US', 37.3382, -121.8863],
  sfo: ['San Francisco', 'US', 37.7749, -122.4194],
  smf: ['Sacramento', 'US', 38.5816, -121.4944],
  pdx: ['Portland', 'US', 45.5152, -122.6784],
  sea: ['Seattle', 'US', 47.6062, -122.3321],
  hnl: ['Honolulu', 'US', 21.3069, -157.8583],
  anc: ['Anchorage', 'US', 61.2181, -149.9003],
  buf: ['Buffalo', 'US', 42.8864, -78.8784],
  tor: ['Toronto', 'CA', 43.6532, -79.3832],
  yyz: ['Toronto', 'CA', 43.6777, -79.6248],
  yul: ['Montreal', 'CA', 45.5017, -73.5673],
  yvr: ['Vancouver', 'CA', 49.2827, -123.1207],
  yyc: ['Calgary', 'CA', 51.0447, -114.0719],
  yeg: ['Edmonton', 'CA', 53.5461, -113.4938],
  yow: ['Ottawa', 'CA', 45.4215, -75.6972],
  ywg: ['Winnipeg', 'CA', 49.8951, -97.1384],
  yhz: ['Halifax', 'CA', 44.6488, -63.5752],
  mex: ['Mexico City', 'MX', 19.4326, -99.1332],
  gdl: ['Guadalajara', 'MX', 20.6597, -103.3496],
  mty: ['Monterrey', 'MX', 25.6866, -100.3161],
  qro: ['Querétaro', 'MX', 20.5888, -100.3899],

  // Europe
  fra: ['Frankfurt', 'DE', 50.1109, 8.6821],
  muc: ['Munich', 'DE', 48.1351, 11.582],
  ber: ['Berlin', 'DE', 52.52, 13.405],
  txl: ['Berlin', 'DE', 52.52, 13.405],
  dus: ['Düsseldorf', 'DE', 51.2277, 6.7735],
  ham: ['Hamburg', 'DE', 53.5511, 9.9937],
  str: ['Stuttgart', 'DE', 48.7758, 9.1829],
  cgn: ['Cologne', 'DE', 50.9375, 6.9603],
  haj: ['Hanover', 'DE', 52.3759, 9.732],
  nue: ['Nuremberg', 'DE', 49.4521, 11.0767],
  ams: ['Amsterdam', 'NL', 52.3676, 4.9041],
  rtm: ['Rotterdam', 'NL', 51.9244, 4.4777],
  lon: ['London', 'GB', 51.5072, -0.1276],
  lhr: ['London', 'GB', 51.47, -0.4543],
  lgw: ['London', 'GB', 51.1537, -0.1821],
  man: ['Manchester', 'GB', 53.4808, -2.2426],
  bhx: ['Birmingham', 'GB', 52.4862, -1.8904],
  edi: ['Edinburgh', 'GB', 55.9533, -3.1883],
  gla: ['Glasgow', 'GB', 55.8642, -4.2518],
  par: ['Paris', 'FR', 48.8566, 2.3522],
  cdg: ['Paris', 'FR', 49.0097, 2.5479],
  mrs: ['Marseille', 'FR', 43.2965, 5.3698],
  lys: ['Lyon', 'FR', 45.764, 4.8357],
  tls: ['Toulouse', 'FR', 43.6047, 1.4442],
  bod: ['Bordeaux', 'FR', 44.8378, -0.5792],
  mad: ['Madrid', 'ES', 40.4168, -3.7038],
  bcn: ['Barcelona', 'ES', 41.3874, 2.1686],
  vlc: ['Valencia', 'ES', 39.4699, -0.3763],
  bil: ['Bilbao', 'ES', 43.263, -2.935],
  mil: ['Milan', 'IT', 45.4642, 9.19],
  mxp: ['Milan', 'IT', 45.6301, 8.7255],
  lin: ['Milan', 'IT', 45.4451, 9.2767],
  rom: ['Rome', 'IT', 41.9028, 12.4964],
  fco: ['Rome', 'IT', 41.8003, 12.2389],
  pmo: ['Palermo', 'IT', 38.1157, 13.3615],
  zrh: ['Zurich', 'CH', 47.3769, 8.5417],
  gva: ['Geneva', 'CH', 46.2044, 6.1432],
  vie: ['Vienna', 'AT', 48.2082, 16.3738],
  bru: ['Brussels', 'BE', 50.8503, 4.3517],
  waw: ['Warsaw', 'PL', 52.2297, 21.0122],
  krk: ['Krakow', 'PL', 50.0647, 19.945],
  gdn: ['Gdansk', 'PL', 54.352, 18.6466],
  poz: ['Poznan', 'PL', 52.4064, 16.9252],
  wro: ['Wroclaw', 'PL', 51.1079, 17.0385],
  prg: ['Prague', 'CZ', 50.0755, 14.4378],
  bud: ['Budapest', 'HU', 47.4979, 19.0402],
  otp: ['Bucharest', 'RO', 44.4268, 26.1025],
  sof: ['Sofia', 'BG', 42.6977, 23.3219],
  beg: ['Belgrade', 'RS', 44.7866, 20.4489],
  zag: ['Zagreb', 'HR', 45.815, 15.9819],
  bts: ['Bratislava', 'SK', 48.1486, 17.1077],
  lju: ['Ljubljana', 'SI', 46.0569, 14.5058],
  sto: ['Stockholm', 'SE', 59.3293, 18.0686],
  arn: ['Stockholm', 'SE', 59.6519, 17.9186],
  got: ['Gothenburg', 'SE', 57.7089, 11.9746],
  hel: ['Helsinki', 'FI', 60.1699, 24.9384],
  osl: ['Oslo', 'NO', 59.9139, 10.7522],
  cph: ['Copenhagen', 'DK', 55.6761, 12.5683],
  dub: ['Dublin', 'IE', 53.3498, -6.2603],
  lis: ['Lisbon', 'PT', 38.7223, -9.1393],
  opo: ['Porto', 'PT', 41.1579, -8.6291],
  ath: ['Athens', 'GR', 37.9838, 23.7275],
  skg: ['Thessaloniki', 'GR', 40.6401, 22.9444],
  ist: ['Istanbul', 'TR', 41.0082, 28.9784],
  esb: ['Ankara', 'TR', 39.9334, 32.8597],
  izm: ['Izmir', 'TR', 38.4237, 27.1428],
  rek: ['Reykjavik', 'IS', 64.1466, -21.9426],
  kef: ['Reykjavik', 'IS', 64.1466, -21.9426],
  lux: ['Luxembourg', 'LU', 49.6116, 6.1319],
  tll: ['Tallinn', 'EE', 59.437, 24.7536],
  rix: ['Riga', 'LV', 56.9496, 24.1052],
  vno: ['Vilnius', 'LT', 54.6872, 25.2797],
  mow: ['Moscow', 'RU', 55.7558, 37.6173],
  svo: ['Moscow', 'RU', 55.7558, 37.6173],
  led: ['St. Petersburg', 'RU', 59.9343, 30.3351],
  ovb: ['Novosibirsk', 'RU', 55.0084, 82.9357],
  kbp: ['Kyiv', 'UA', 50.4501, 30.5234],
  iev: ['Kyiv', 'UA', 50.4501, 30.5234],
  tia: ['Tirana', 'AL', 41.3275, 19.8187],
  kiv: ['Chisinau', 'MD', 47.0105, 28.8638],
  msq: ['Minsk', 'BY', 53.9006, 27.559],
  lca: ['Larnaca', 'CY', 34.9003, 33.6232],

  // Asia-Pacific
  sin: ['Singapore', 'SG', 1.3521, 103.8198],
  hkg: ['Hong Kong', 'HK', 22.3193, 114.1694],
  tyo: ['Tokyo', 'JP', 35.6762, 139.6503],
  nrt: ['Tokyo', 'JP', 35.772, 140.3929],
  hnd: ['Tokyo', 'JP', 35.5494, 139.7798],
  osa: ['Osaka', 'JP', 34.6937, 135.5023],
  kix: ['Osaka', 'JP', 34.432, 135.2304],
  fuk: ['Fukuoka', 'JP', 33.5902, 130.4017],
  icn: ['Seoul', 'KR', 37.5665, 126.978],
  sel: ['Seoul', 'KR', 37.5665, 126.978],
  tpe: ['Taipei', 'TW', 25.033, 121.5654],
  khh: ['Kaohsiung', 'TW', 22.6273, 120.3014],
  bkk: ['Bangkok', 'TH', 13.7563, 100.5018],
  kul: ['Kuala Lumpur', 'MY', 3.139, 101.6869],
  jhb: ['Johor Bahru', 'MY', 1.4927, 103.7414],
  cgk: ['Jakarta', 'ID', -6.2088, 106.8456],
  sub: ['Surabaya', 'ID', -7.2575, 112.7521],
  dps: ['Denpasar', 'ID', -8.6705, 115.2126],
  mnl: ['Manila', 'PH', 14.5995, 120.9842],
  ceb: ['Cebu', 'PH', 10.3157, 123.8854],
  sgn: ['Ho Chi Minh City', 'VN', 10.8231, 106.6297],
  han: ['Hanoi', 'VN', 21.0278, 105.8342],
  pnh: ['Phnom Penh', 'KH', 11.5564, 104.9282],
  rgn: ['Yangon', 'MM', 16.8661, 96.1951],
  pvg: ['Shanghai', 'CN', 31.2304, 121.4737],
  pek: ['Beijing', 'CN', 39.9042, 116.4074],
  can: ['Guangzhou', 'CN', 23.1291, 113.2644],
  szx: ['Shenzhen', 'CN', 22.5431, 114.0579],
  syd: ['Sydney', 'AU', -33.8688, 151.2093],
  mel: ['Melbourne', 'AU', -37.8136, 144.9631],
  bne: ['Brisbane', 'AU', -27.4698, 153.0251],
  per: ['Perth', 'AU', -31.9505, 115.8605],
  adl: ['Adelaide', 'AU', -34.9285, 138.6007],
  cbr: ['Canberra', 'AU', -35.2809, 149.13],
  akl: ['Auckland', 'NZ', -36.8485, 174.7633],
  wlg: ['Wellington', 'NZ', -41.2865, 174.7762],
  chc: ['Christchurch', 'NZ', -43.5321, 172.6362],

  // Middle East & Africa
  dxb: ['Dubai', 'AE', 25.2048, 55.2708],
  auh: ['Abu Dhabi', 'AE', 24.4539, 54.3773],
  doh: ['Doha', 'QA', 25.2854, 51.531],
  ruh: ['Riyadh', 'SA', 24.7136, 46.6753],
  jed: ['Jeddah', 'SA', 21.4858, 39.1925],
  dmm: ['Dammam', 'SA', 26.4207, 50.0888],
  kwi: ['Kuwait City', 'KW', 29.3759, 47.9774],
  bah: ['Manama', 'BH', 26.2285, 50.586],
  mct: ['Muscat', 'OM', 23.588, 58.3829],
  tlv: ['Tel Aviv', 'IL', 32.0853, 34.7818],
  amm: ['Amman', 'JO', 31.9454, 35.9284],
  bey: ['Beirut', 'LB', 33.8938, 35.5018],
  bgw: ['Baghdad', 'IQ', 33.3152, 44.3661],
  jnb: ['Johannesburg', 'ZA', -26.2041, 28.0473],
  cpt: ['Cape Town', 'ZA', -33.9249, 18.4241],
  dur: ['Durban', 'ZA', -29.8587, 31.0218],
  cai: ['Cairo', 'EG', 30.0444, 31.2357],
  nbo: ['Nairobi', 'KE', -1.2921, 36.8219],
  mba: ['Mombasa', 'KE', -4.0435, 39.6682],
  los: ['Lagos', 'NG', 6.5244, 3.3792],
  abv: ['Abuja', 'NG', 9.0765, 7.3986],
  acc: ['Accra', 'GH', 5.6037, -0.187],
  cmn: ['Casablanca', 'MA', 33.5731, -7.5898],
  alg: ['Algiers', 'DZ', 36.7538, 3.0588],
  tun: ['Tunis', 'TN', 36.8065, 10.1815],
  add: ['Addis Ababa', 'ET', 9.032, 38.7469],
  dar: ['Dar es Salaam', 'TZ', -6.7924, 39.2083],
  mru: ['Port Louis', 'MU', -20.1609, 57.5012],

  // South America
  gru: ['São Paulo', 'BR', -23.5505, -46.6333],
  sao: ['São Paulo', 'BR', -23.5505, -46.6333],
  gig: ['Rio de Janeiro', 'BR', -22.9068, -43.1729],
  rio: ['Rio de Janeiro', 'BR', -22.9068, -43.1729],
  bsb: ['Brasília', 'BR', -15.7975, -47.8919],
  for: ['Fortaleza', 'BR', -3.7319, -38.5267],
  cnf: ['Belo Horizonte', 'BR', -19.9167, -43.9345],
  poa: ['Porto Alegre', 'BR', -30.0346, -51.2177],
  cwb: ['Curitiba', 'BR', -25.4284, -49.2733],
  eze: ['Buenos Aires', 'AR', -34.6037, -58.3816],
  bue: ['Buenos Aires', 'AR', -34.6037, -58.3816],
  scl: ['Santiago', 'CL', -33.4489, -70.6693],
  bog: ['Bogotá', 'CO', 4.711, -74.0721],
  mde: ['Medellín', 'CO', 6.2442, -75.5812],
  lim: ['Lima', 'PE', -12.0464, -77.0428],
  uio: ['Quito', 'EC', -0.1807, -78.4678],
  mvd: ['Montevideo', 'UY', -34.9011, -56.1645],
  pty: ['Panama City', 'PA', 8.9824, -79.5199],
  sjo: ['San José', 'CR', 9.9281, -84.0907]
});

// Telecom CLLI 6-character location prefixes (NTT, Lumen/Level3, AT&T, Verizon, Zayo, Comcast)
export const CLLI_HUBS = Object.freeze({
  lsanca: ['Los Angeles', 'US', 34.0522, -118.2437],
  snjsca: ['San Jose', 'US', 37.3382, -121.8863],
  snfcca: ['San Francisco', 'US', 37.7749, -122.4194],
  plalca: ['Palo Alto', 'US', 37.4419, -122.143],
  sdgoca: ['San Diego', 'US', 32.7157, -117.1611],
  scrmca: ['Sacramento', 'US', 38.5816, -121.4944],
  asbnva: ['Ashburn', 'US', 39.0438, -77.4874],
  wshndc: ['Washington DC', 'US', 38.9072, -77.0369],
  nycmny: ['New York', 'US', 40.7128, -74.006],
  nwrkny: ['Newark', 'US', 40.6895, -74.1745],
  nwrknj: ['Newark', 'US', 40.6895, -74.1745],
  chcgil: ['Chicago', 'US', 41.8781, -87.6298],
  hstntx: ['Houston', 'US', 29.7604, -95.3698],
  dllstx: ['Dallas', 'US', 32.7767, -96.797],
  austtx: ['Austin', 'US', 30.2672, -97.7431],
  snantx: ['San Antonio', 'US', 29.4241, -98.4936],
  sttlwa: ['Seattle', 'US', 47.6062, -122.3321],
  ptldor: ['Portland', 'US', 45.5152, -122.6784],
  dnvrco: ['Denver', 'US', 39.7392, -104.9903],
  phnxaz: ['Phoenix', 'US', 33.4484, -112.074],
  slkcut: ['Salt Lake City', 'US', 40.7608, -111.891],
  lsvnv: ['Las Vegas', 'US', 36.1699, -115.1398],
  lsvsnv: ['Las Vegas', 'US', 36.1699, -115.1398],
  atlnga: ['Atlanta', 'US', 33.749, -84.388],
  miamfl: ['Miami', 'US', 25.7617, -80.1918],
  orldfl: ['Orlando', 'US', 28.5383, -81.3792],
  tampfl: ['Tampa', 'US', 27.9506, -82.4572],
  bstnma: ['Boston', 'US', 42.3601, -71.0589],
  phlapa: ['Philadelphia', 'US', 39.9526, -75.1652],
  ptsbpa: ['Pittsburgh', 'US', 40.4406, -79.9959],
  dttrmi: ['Detroit', 'US', 42.3314, -83.0458],
  mplsmn: ['Minneapolis', 'US', 44.9778, -93.265],
  clohoh: ['Columbus', 'US', 39.9612, -82.9988],
  chrlnc: ['Charlotte', 'US', 35.2271, -80.8431],
  trntca: ['Toronto', 'CA', 43.6532, -79.3832],
  toroon: ['Toronto', 'CA', 43.6532, -79.3832],
  mtrlpq: ['Montreal', 'CA', 45.5017, -73.5673],
  vancbc: ['Vancouver', 'CA', 49.2827, -123.1207],
  lndnuk: ['London', 'GB', 51.5072, -0.1276],
  frnkde: ['Frankfurt', 'DE', 50.1109, 8.6821],
  amstnl: ['Amsterdam', 'NL', 52.3676, 4.9041],
  parsfr: ['Paris', 'FR', 48.8566, 2.3522]
});

// Tokens that collide with normal English/networking words — require router context + digits!
const AMBIGUOUS_IATA = new Set([
  'man', 'sea', 'per', 'led', 'ham', 'del', 'sub', 'can', 'for', 'add', 'los', 'ind',
  'aus', 'sat', 'san', 'dal', 'hou', 'pat', 'raj', 'ded', 'lin', 'rom', 'got', 'mad',
  'bil', 'bio', 'par', 'str', 'han', 'bue', 'lim', 'rio', 'tun', 'acc', 'dur', 'las',
  'pit', 'cle', 'mia', 'sin', 'mel', 'cbr', 'bkk', 'kul', 'bom'
]);

// Explicit city tokens seen directly inside consumer ISP rDNS strings (especially India/EU/US)
const RDNS_CITY_PATTERNS = [
  ['mumbai', 'BOM', 'Mumbai', 'IN'],
  ['bombay', 'BOM', 'Mumbai', 'IN'],
  ['delhi', 'DEL', 'Delhi', 'IN'],
  ['newdelhi', 'DEL', 'Delhi', 'IN'],
  ['noida', 'DEL', 'Noida', 'IN'],
  ['gurgaon', 'DEL', 'Gurugram', 'IN'],
  ['gurugram', 'DEL', 'Gurugram', 'IN'],
  ['bangalore', 'BLR', 'Bengaluru', 'IN'],
  ['bengaluru', 'BLR', 'Bengaluru', 'IN'],
  ['hyderabad', 'HYD', 'Hyderabad', 'IN'],
  ['chennai', 'MAA', 'Chennai', 'IN'],
  ['kolkata', 'CCU', 'Kolkata', 'IN'],
  ['ahmedabad', 'AMD', 'Ahmedabad', 'IN'],
  ['surat', 'STV', 'Surat', 'IN'],
  ['vadodara', 'BDQ', 'Vadodara', 'IN'],
  ['baroda', 'BDQ', 'Vadodara', 'IN'],
  ['rajkot', 'RAJ', 'Rajkot', 'IN'],
  ['pune', 'PNQ', 'Pune', 'IN'],
  ['jaipur', 'JAI', 'Jaipur', 'IN'],
  ['lucknow', 'LKO', 'Lucknow', 'IN'],
  ['indore', 'IDR', 'Indore', 'IN'],
  ['bhopal', 'BHO', 'Bhopal', 'IN'],
  ['kochi', 'COK', 'Kochi', 'IN'],
  ['cochin', 'COK', 'Kochi', 'IN'],
  ['chandigarh', 'IXC', 'Chandigarh', 'IN'],
  ['nagpur', 'NAG', 'Nagpur', 'IN'],
  ['patna', 'PAT', 'Patna', 'IN'],
  ['coimbatore', 'CJB', 'Coimbatore', 'IN'],
  ['frankfurt', 'FRA', 'Frankfurt', 'DE'],
  ['munich', 'MUC', 'Munich', 'DE'],
  ['berlin', 'BER', 'Berlin', 'DE'],
  ['hamburg', 'HAM', 'Hamburg', 'DE'],
  ['london', 'LON', 'London', 'GB'],
  ['manchester', 'MAN', 'Manchester', 'GB'],
  ['amsterdam', 'AMS', 'Amsterdam', 'NL'],
  ['paris', 'PAR', 'Paris', 'FR'],
  ['marseille', 'MRS', 'Marseille', 'FR'],
  ['madrid', 'MAD', 'Madrid', 'ES'],
  ['barcelona', 'BCN', 'Barcelona', 'ES'],
  ['milan', 'MIL', 'Milan', 'IT'],
  ['milano', 'MIL', 'Milan', 'IT'],
  ['zurich', 'ZRH', 'Zurich', 'CH'],
  ['vienna', 'VIE', 'Vienna', 'AT'],
  ['warsaw', 'WAW', 'Warsaw', 'PL'],
  ['prague', 'PRG', 'Prague', 'CZ'],
  ['stockholm', 'STO', 'Stockholm', 'SE'],
  ['helsinki', 'HEL', 'Helsinki', 'FI'],
  ['dublin', 'DUB', 'Dublin', 'IE'],
  ['istanbul', 'IST', 'Istanbul', 'TR'],
  ['singapore', 'SIN', 'Singapore', 'SG'],
  ['tokyo', 'TYO', 'Tokyo', 'JP'],
  ['osaka', 'OSA', 'Osaka', 'JP'],
  ['seoul', 'ICN', 'Seoul', 'KR'],
  ['hongkong', 'HKG', 'Hong Kong', 'HK'],
  ['sydney', 'SYD', 'Sydney', 'AU'],
  ['melbourne', 'MEL', 'Melbourne', 'AU'],
  ['brisbane', 'BNE', 'Brisbane', 'AU'],
  ['toronto', 'TOR', 'Toronto', 'CA'],
  ['montreal', 'YUL', 'Montreal', 'CA'],
  ['vancouver', 'YVR', 'Vancouver', 'CA'],
  ['chicago', 'ORD', 'Chicago', 'US'],
  ['dallas', 'DFW', 'Dallas', 'US'],
  ['houston', 'IAH', 'Houston', 'US'],
  ['seattle', 'SEA', 'Seattle', 'US'],
  ['ashburn', 'IAD', 'Ashburn', 'US'],
  ['miami', 'MIA', 'Miami', 'US'],
  ['atlanta', 'ATL', 'Atlanta', 'US'],
  ['boston', 'BOS', 'Boston', 'US'],
  ['denver', 'DEN', 'Denver', 'US'],
  ['phoenix', 'PHX', 'Phoenix', 'US'],
  ['dubai', 'DXB', 'Dubai', 'AE'],
  ['saopaulo', 'GRU', 'São Paulo', 'BR'],
  ['johannesburg', 'JNB', 'Johannesburg', 'ZA'],
  ['bangkok', 'BKK', 'Bangkok', 'TH'],
  ['jakarta', 'CGK', 'Jakarta', 'ID'],
  ['manila', 'MNL', 'Manila', 'PH']
];

const ROUTER_CONTEXT_RE = /(?:^|[.-])(bb|core|edge|gw|cr|br|ar|pe|er|ae|xe|et|ge|bng|bras|dslam|agg|pop|ix|rtr|sw|node|cgnat|r\d+|ae\d+|xe\d+)(?:[.-]|\d|$)/i;

// Satellite ISP ASNs
export const SATELLITE_ASNS = Object.freeze({
  AS14593: { name: 'Starlink (SpaceX)', tech: 'LEO Satellite (Starlink)' },
  AS7155: { name: 'Viasat', tech: 'GEO Satellite' },
  AS29980: { name: 'Viasat / Ka-Sat', tech: 'GEO Satellite' },
  AS6621: { name: 'HughesNet', tech: 'GEO Satellite' },
  AS398924: { name: 'OneWeb', tech: 'LEO Satellite (Starlink)' },
  AS800: { name: 'OneWeb', tech: 'LEO Satellite (Starlink)' }
});

// Well-known VPN / Datacenter / Cloud / Privacy-Relay ASNs
export const HOSTING_OR_VPN_ASNS = new Set([
  // Major VPN infrastructure & transit hosters
  'AS9009', 'AS212238', 'AS60068', 'AS136787', 'AS206092', 'AS199524', 'AS46562',
  'AS39351', 'AS62240', 'AS49981', 'AS209854', 'AS202425', 'AS44477', 'AS51852',
  'AS62044', 'AS61317', 'AS200651', 'AS20473', 'AS31898', 'AS14061', 'AS24940',
  'AS16276', 'AS63949', 'AS12876', 'AS51167', 'AS60781', 'AS16509', 'AS14618',
  'AS396982', 'AS8075', 'AS45102', 'AS37963', 'AS132203', 'AS205100', 'AS398101',
  'AS197695', 'AS208323', 'AS43350', 'AS47583', 'AS57043', 'AS211298', 'AS209103'
]);

const VPN_PROVIDER_RE = /\b(mullvad|proton\s?vpn|proton\s?ag|nordvpn|nord\s?security|expressvpn|surfshark|private\s?internet\s?access|cyberghost|windscribe|ivpn|airvpn|hide\.me|vyprvpn|ipvanish|torguard|hotspot\s?shield|purevpn|zenmate|tunnelbear|astrill|perfect\s?privacy|adguard\s?vpn|mozilla\s?vpn|m247|packethub|datacamp|cdn77|tzulo|total\s?server|choopa|clouvider|g-core|gcore|frantech|buyvm|terraswitch)\b/i;

const PRIVACY_RELAY_RE = /(mask\.icloud\.com|mask-h2\.icloud\.com|icloud\.com\s*private\s*relay|private\s*relay|cloudflare\s*warp|warp\.cloudflare)/i;
const TOR_RE = /\b(tor-exit|tor\s?exit|exitnode|exit-relay|torproject)\b/i;
const CLOUD_HOSTING_RE = /\b(amazon\s?web\s?services|aws|ec2|google\s?cloud|microsoft\s?azure|digitalocean|linode|akamai\s?connected\s?cloud|vultr|hetzner|ovh|ovhcloud|contabo|leaseweb|scaleway|oracle\s?cloud|hostinger|godaddy|kamatera|ionos|alibaba\s?cloud|tencent\s?cloud|upcloud|rackspace|softlayer|ibm\s?cloud|vps|colocation|datacenter|data\s?center|dedicated\s?server|cloud\s?server|hosting)\b/i;

// Known mobile carrier ASNs (note: some are dual-use fiber + mobile, so used as soft hint only!)
const DUAL_USE_CARRIER_ASNS = new Set([
  'AS55836', // Reliance Jio (JioFiber + Jio 4G/5G)
  'AS24560', // Bharti Airtel (Xstream Fiber + 4G/5G)
  'AS45609', // Bharti Airtel Mobility
  'AS9829',  // BSNL
  'AS21928', // T-Mobile US
  'AS20057', // AT&T Mobility
  'AS22394', // Verizon Wireless
  'AS7018',  // AT&T dual-use
  'AS3320',  // Deutsche Telekom
  'AS3215',  // Orange
  'AS2856',  // BT
  'AS5089',  // Virgin Media
  'AS12322', // Free SAS
  'AS3352',  // Telefonica
  'AS4766',  // KT
  'AS17676', // SoftBank
  'AS9605',  // NTT Docomo
  'AS2516'   // KDDI
]);

const PURE_MOBILE_ASNS = new Set([
  'AS38266', // Vodafone Idea (Vi)
  'AS45271', // Vodafone Idea
  'AS25135', // Vodafone UK
  'AS1257',  // Tele2 Sweden
  'AS16086', // DNA / Finland mobile
  'AS20712', // Vodafone DE mobile
  'AS5378',  // Vodafone UK mobile
  'AS34997', // Hutchison 3G
  'AS34066', // Three UK
  'AS1221',  // Telstra mobile pools
  'AS23693', // Telkomsel
  'AS132199', // Globe Telecom PH
  'AS36947', // Telecom Egypt
  'AS37457'  // Telkom SA
]);

/**
 * Extracts PoP / router location hints from reverse DNS (PTR) using:
 *   1) CLLI 6-character telecom router prefixes (highest confidence)
 *   2) Full explicit city names inside ISP hostname labels
 *   3) IATA airport / IXP codes with stopword & router-context validation
 *   4) Optional country-code cross-verification to prevent bogus cross-continent hits
 */
export function extractPtrPopHint(rdns, expectedCountryCode = '') {
  const empty = {
    ptrPopCode: '',
    ptrPopCity: '',
    ptrPopCountry: '',
    ptrPopLat: null,
    ptrPopLon: null,
    ptrPopSource: '',
    ptrPopConfidence: 'none'
  };
  if (!rdns || typeof rdns !== 'string') return empty;
  const lower = rdns.toLowerCase().trim();
  if (!lower || lower === 'localhost') return empty;

  const expectedCc = String(expectedCountryCode || '').toUpperCase();
  const labels = lower.split('.');
  // Exclude registrable domain + TLD (last 2 labels, or last 3 for .co.uk/.com.au style)
  const isMultiTld = /\.(co|com|net|org|gov|edu|ac)\.[a-z]{2}$/.test(lower);
  const hostLabels = labels.slice(0, Math.max(1, labels.length - (isMultiTld ? 3 : 2)));
  const hostStr = hostLabels.join('.');
  const hasRouterContext = ROUTER_CONTEXT_RE.test(hostStr);

  // 1) CLLI codes (e.g. ae-5.r21.lsanca07.us.bb.gin.ntt.net)
  const tokens = hostStr.split(/[^a-z0-9]+/).filter(Boolean);
  for (const tok of tokens) {
    const clliBase = tok.slice(0, 6);
    if (CLLI_HUBS[clliBase] && (tok.length === 6 || /^[a-z]{6}\d{2}[a-z0-9]{0,3}$/.test(tok))) {
      const [city, cc, lat, lon] = CLLI_HUBS[clliBase];
      if (!expectedCc || cc === expectedCc) {
        return {
          ptrPopCode: clliBase.toUpperCase(),
          ptrPopCity: city,
          ptrPopCountry: cc,
          ptrPopLat: lat,
          ptrPopLon: lon,
          ptrPopSource: 'clli',
          ptrPopConfidence: 'high'
        };
      }
    }
  }

  // 2) Full city-name substrings in hostname labels (very common on Indian/EU residential broadband!)
  const compactHost = hostLabels.join('');
  for (const [needle, code, city, cc] of RDNS_CITY_PATTERNS) {
    const wordRe = new RegExp(`(?:^|[.-])${needle}\\d{0,4}(?:[.-]|$)`, 'i');
    const matched = wordRe.test(hostStr) || (needle.length >= 6 && compactHost.includes(needle));
    if (!matched) continue;
    if (expectedCc && cc !== expectedCc) continue;
    const hub = PTR_POP_HUBS[code.toLowerCase()];
    return {
      ptrPopCode: code,
      ptrPopCity: city,
      ptrPopCountry: cc,
      ptrPopLat: hub ? hub[2] : null,
      ptrPopLon: hub ? hub[3] : null,
      ptrPopSource: 'city-name',
      ptrPopConfidence: 'high'
    };
  }

  // 3) IATA / IXP 3-letter router codes (strictly validated against stopwords & country)
  const candidates = [];
  for (const tok of tokens) {
    const m = tok.match(/^([a-z]{3,4})(\d{0,3})$/);
    if (!m) continue;
    const code = m[1];
    const hasDigits = m[2].length > 0;
    const hub = PTR_POP_HUBS[code];
    if (!hub) continue;
    const [city, cc, lat, lon] = hub;
    const isAmbig = AMBIGUOUS_IATA.has(code);
    if (isAmbig && !hasDigits && !hasRouterContext) continue;
    if (expectedCc && cc !== expectedCc) continue;
    const score =
      (hasRouterContext ? 3 : 0) +
      (hasDigits ? 2 : 0) +
      (!isAmbig ? 2 : 0) +
      (expectedCc && cc === expectedCc ? 2 : 0);
    candidates.push({ code, city, cc, lat, lon, score });
  }

  if (candidates.length) {
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (best.score >= 3) {
      return {
        ptrPopCode: best.code.toUpperCase(),
        ptrPopCity: best.city,
        ptrPopCountry: best.cc,
        ptrPopLat: best.lat,
        ptrPopLon: best.lon,
        ptrPopSource: 'iata',
        ptrPopConfidence: best.score >= 6 ? 'high' : 'medium'
      };
    }
  }

  return empty;
}

export function analyzeRdnsAndIsp(record) {
  const rdns = String(record.rdns || '').toLowerCase();
  const isp = String(record.isp || '').toLowerCase();
  const org = String(record.org || '').toLowerCase();
  const asname = String(record.asname || '').toLowerCase();
  const asn = String(record.asn || '').toUpperCase();
  const combined = `${rdns} ${isp} ${org} ${asname}`;

  let ipAssignment = '';
  if (rdns) {
    if (/(?:^|[.-])(dyn|dynamic|dhcp|pool|pppoe|dialup|nat|cgnat|subscriber|cust|cpe|res|home)(?:[.-]|\d|$)/i.test(rdns)) {
      ipAssignment = 'Dynamic IP';
    } else if (/(?:^|[.-])(static|fixed|leased|corp|biz|dedicated|ent)(?:[.-]|\d|$)/i.test(rdns)) {
      ipAssignment = 'Static IP';
    }
  }

  const satMatch = SATELLITE_ASNS[asn] || (/\b(starlink|spacex|viasat|hughesnet|oneweb)\b/i.test(combined) ? { name: 'Satellite ISP', tech: /\b(viasat|hughesnet)\b/i.test(combined) ? 'GEO Satellite' : 'LEO Satellite (Starlink)' } : null);
  const isPrivacyRelay = PRIVACY_RELAY_RE.test(combined);
  const isTor = TOR_RE.test(combined);
  const isKnownVpn = VPN_PROVIDER_RE.test(combined);
  const isCloud = CLOUD_HOSTING_RE.test(combined) || HOSTING_OR_VPN_ASNS.has(asn);

  const rdnsCellular = /\b(mobile|cellular|lte|4g|5g|3g|gprs|umts|hsdpa|wap|wireless|mbb|cdma|gsm|wcdma)\b/i.test(rdns);
  const rdnsBroadband = /\b(broadband|fiber|fibernet|jiofiber|xstream|ftth|fttp|adsl|vdsl|dsl|cable|gpon|docsis|fios|gigabit|optic|home|residential)\b/i.test(combined);
  const ispCellularOnly = /\b(mobility|cellular|wireless)\b/i.test(combined) && !rdnsBroadband;
  const isPureMobileAsn = PURE_MOBILE_ASNS.has(asn);
  const isDualUseCarrier = DUAL_USE_CARRIER_ASNS.has(asn);

  let accessTech = '';
  if (satMatch) {
    accessTech = satMatch.tech;
  } else if (/\b(ftth|fttp|gpon|fiber|fibernet|jiofiber|xstream|fios|optic)\b/i.test(combined)) {
    accessTech = 'FTTH / Fiber';
  } else if (/\b(docsis|cable)\b/i.test(combined)) {
    accessTech = 'DOCSIS Cable';
  } else if (/\b(pppoe|adsl|vdsl|dsl|dialup)\b/i.test(combined)) {
    accessTech = 'PPPoE / xDSL';
  } else if (rdnsCellular || isPureMobileAsn || (isDualUseCarrier && !rdnsBroadband && record.mobile)) {
    accessTech = '4G/5G Cellular';
  }

  return {
    ipAssignment,
    accessTech,
    isSatellite: Boolean(satMatch),
    satelliteName: satMatch?.name || '',
    isPrivacyRelay,
    isTor,
    isKnownVpn,
    isCloudAsn: isCloud,
    isPureMobileAsn,
    isDualUseCarrier,
    inferredMobile: rdnsCellular || ispCellularOnly || (isPureMobileAsn && !rdnsBroadband),
    inferredBroadband: rdnsBroadband,
    ...extractPtrPopHint(record.rdns, record.countryCode || '')
  };
}

/**
 * Computes a transparent 0-100 multi-signal VPN / Proxy / Anonymity Risk Score.
 */
export function computeVpnRisk(record, hints = null) {
  const h = hints || analyzeRdnsAndIsp(record);
  let score = 0;
  const factors = [];

  if (h.isTor) {
    score += 75;
    factors.push('Tor exit signature');
  }
  if (h.isPrivacyRelay) {
    score += 55;
    factors.push('iCloud / WARP privacy relay');
  }
  if (record.proxy === true) {
    score += 48;
    factors.push('Flagged proxy/VPN by GeoIP');
  }
  if (h.isKnownVpn) {
    score += 42;
    factors.push('Known VPN provider / transit');
  }
  if (record.hosting === true) {
    score += 32;
    factors.push('Datacenter / hosting IP');
  } else if (h.isCloudAsn && !record.anycast) {
    score += 24;
    factors.push('Cloud / VPS ASN');
  }
  if (/content/i.test(record.peeringType || '') && !record.anycast) {
    score += 18;
    factors.push('PeeringDB: Content/CDN network');
  }
  if (Array.isArray(record.shodanTags)) {
    if (record.shodanTags.some((t) => /^(vpn|tor|proxy)$/i.test(t))) {
      score += 40;
      factors.push('Shodan VPN/proxy tag');
    } else if (record.shodanTags.some((t) => /^(cloud|cdn|hosting)$/i.test(t))) {
      score += 16;
      factors.push('Shodan cloud/hosting tag');
    }
  }
  if (Array.isArray(record.shodanPorts)) {
    const vpnPorts = record.shodanPorts.filter((p) => [1194, 51820, 4500, 500, 1701, 1723, 1080, 3128, 8080, 9001, 9030].includes(Number(p)));
    if (vpnPorts.length) {
      score += Math.min(30, 14 + vpnPorts.length * 6);
      factors.push(`Proxy/VPN port(s): ${vpnPorts.join(',')}`);
    }
  }
  if (record.physicsStatus === 'impossible') {
    score += 35;
    factors.push('RTT faster than fiber physics');
  } else if (record.physicsStatus === 'unlikely') {
    score += 16;
    factors.push('RTT faster than expected route');
  } else if (typeof record.detourRatio === 'number' && record.detourRatio >= 2.8 && (record.rttMs || 0) >= 75 && !h.isSatellite) {
    score += 18;
    factors.push(`High route detour (${record.detourRatio.toFixed(1)}× RTT)`);
  }
  if (record.tzConsistency && record.tzConsistency.consistent === false) {
    score += 12;
    factors.push(`Timezone / longitude mismatch (${record.tzConsistency.deltaDeg}°)`);
  }
  if (record.consensusStatus === 'mixed' && (record.totalDispersionKm || 0) > 600) {
    score += 10;
    factors.push(`Providers disagree (${record.totalDispersionKm} km)`);
  }

  // Genuine residential dynamic rDNS slightly reduces false-positive VPN scores
  if (h.ipAssignment === 'Dynamic IP' && h.inferredBroadband && !record.proxy && !h.isKnownVpn) {
    score -= 12;
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  let label = 'Low (Direct)';
  let tier = 'low';
  if (finalScore >= 75) {
    label = 'High (Likely VPN / Proxy)';
    tier = 'high';
  } else if (finalScore >= 45) {
    label = 'Elevated (Check Route)';
    tier = 'medium';
  } else if (finalScore >= 20) {
    label = 'Mild (Minor Signal)';
    tier = 'mild';
  }

  return {
    vpnRiskScore: finalScore,
    vpnRiskLabel: label,
    vpnRiskTier: tier,
    vpnRiskFactors: factors.slice(0, 6)
  };
}

export function classifySignal(record) {
  const hints = analyzeRdnsAndIsp(record);
  const risk = computeVpnRisk(record, hints);
  const isMobile = Boolean(record.mobile || (hints.inferredMobile && !hints.inferredBroadband));

  let base;
  if (record.candidateType === 'relay') {
    base = {
      signalClass: 'relay',
      connectionMode: 'Hidden by Chat Server',
      connectionShort: 'Server Relay',
      ipAssignment: hints.ipAssignment,
      signalLabel: 'Location Hidden by Chat Server',
      signalHint: 'The video chat routed this match through its own TURN relay server, so the map shows the server city instead of the person.'
    };
  } else if (record.anycast) {
    base = {
      signalClass: 'hosting',
      connectionMode: 'Anycast Global Network',
      connectionShort: 'Anycast',
      ipAssignment: hints.ipAssignment || 'Shared',
      signalLabel: 'Global Anycast Network',
      signalHint: 'This IP is announced simultaneously from many data centers worldwide — coordinates represent a single hub, not one street.'
    };
  } else if (hints.isTor) {
    base = {
      signalClass: 'proxy',
      connectionMode: 'Tor Exit Node',
      connectionShort: 'Tor',
      ipAssignment: 'Anonymizer',
      signalLabel: 'Tor Exit Relay Detected',
      signalHint: 'Traffic exits via the Tor anonymity network; the map shows the exit relay city, not the real location.'
    };
  } else if (hints.isPrivacyRelay) {
    base = {
      signalClass: 'proxy',
      connectionMode: 'Privacy Relay (iCloud / WARP)',
      connectionShort: 'Privacy Relay',
      ipAssignment: 'Relay Pool',
      signalLabel: 'Apple iCloud / Cloudflare Privacy Relay',
      signalHint: 'Uses a regional privacy relay (common on iPhones/Macs); usually accurate to the same country/region, not exact city.'
    };
  } else if (record.proxy || hints.isKnownVpn) {
    base = {
      signalClass: 'proxy',
      connectionMode: 'VPN or Proxy',
      connectionShort: 'VPN / Proxy',
      ipAssignment: hints.ipAssignment,
      signalLabel: 'VPN or Proxy Detected',
      signalHint: 'This person appears to use a VPN or proxy; the map shows their exit server city rather than their real city.'
    };
  } else if (record.hosting || hints.isCloudAsn) {
    base = {
      signalClass: 'hosting',
      connectionMode: 'Cloud / Server IP',
      connectionShort: 'Server',
      ipAssignment: hints.ipAssignment,
      signalLabel: 'Cloud / Hosting Server',
      signalHint: 'This IP belongs to a data center or VPS provider rather than a residential home or mobile connection.'
    };
  } else if (hints.isSatellite) {
    base = {
      signalClass: 'mobile',
      connectionMode: hints.satelliteName || 'Satellite Internet',
      connectionShort: 'Satellite',
      ipAssignment: 'Carrier CGNAT',
      signalLabel: `Satellite Broadband (${hints.satelliteName})`,
      signalHint: 'Satellite traffic exits via a regional ground station PoP (often 100–500 km from the dish).'
    };
  } else if (isMobile) {
    base = {
      signalClass: 'mobile',
      connectionMode: 'Mobile Data (4G / 5G)',
      connectionShort: 'Mobile Data',
      ipAssignment: hints.ipAssignment || 'Carrier CGNAT',
      signalLabel: 'Phone Mobile Data (4G / 5G)',
      signalHint: 'Cellular traffic exits via a regional carrier PGW/UPF gateway (often 50–200 km from their town).'
    };
  } else {
    base = {
      signalClass: 'fixed',
      connectionMode: 'Home Wi-Fi / Broadband',
      connectionShort: 'Home Wi-Fi',
      ipAssignment: hints.ipAssignment,
      signalLabel: 'Home Wi-Fi / Broadband',
      signalHint: 'Typically accurate to the person’s city or metro area (~3–16 km around the ISP PoP hub).'
    };
  }

  if (record.consensusStatus === 'mixed' && record.totalDispersionKm) {
    base.signalHint = `Sources disagree by ~${record.totalDispersionKm} km — Country and State are usually reliable, while exact city varies.`;
  }

  return {
    ...base,
    accessTech: hints.accessTech || '',
    isSatellite: hints.isSatellite,
    ptrPopCode: hints.ptrPopCode,
    ptrPopCity: hints.ptrPopCity,
    ptrPopCountry: hints.ptrPopCountry,
    ptrPopLat: hints.ptrPopLat,
    ptrPopLon: hints.ptrPopLon,
    ptrPopSource: hints.ptrPopSource,
    ptrPopConfidence: hints.ptrPopConfidence,
    ...risk
  };
}
