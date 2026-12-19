# Changelog

## v4.0.0 - PeerPulse Precision Radar, Signals Lab & Forensic Suite
**Developer:** Ved Mangukiya (`vedmangukiya05@gmail.com`)

### Precision Geolocation & Physics Engine
- **Modular Zero-Build Architecture:** Refactored core engines into native ES modules (`lib/`) shared across the MV3 Service Worker (`"type": "module"`), Popup (`<script type="module">`), and automated Node 24 unit test suite (`tests/peerpulse.test.mjs`).
- **WGS-84 Vincenty Geodesy:** Replaced spherical Haversine distance/bearing with WGS-84 ellipsoidal Vincenty inverse math (exact 15 km accuracy improvement on London ↔ New York!).
- **Antimeridian-Safe Weiszfeld Geometric Median:** Unit-sphere 3D Cartesian median eliminates ±180° International Date Line distortion and outlier pull.
- **Null-Island & Country-Centroid Filter:** Detects `(0, 0)` and ~120 country-centroid fallbacks (e.g. MaxMind `37.751, -97.822`) so lazy database fallbacks never poison city pins.
- **RIPE IPmap Active-Anycast Engine Guard:** Reads `metadata.service.contributions[ip].engines` to detect global Anycast IPs directly from RIPE Atlas measurements (`8.8.8.8`, `1.1.1.1`, CDNs) and stops single-probe locations (e.g. Guernsey) from hijacking consensus.
- **Constraint-Based Geolocation (CBG) Fiber Physics:** Uses ITU-T G.652 silica refractive index (`n = 1.4682`, `102.095 km/ms` RTT bound) + access-technology baseline delays (FTTH, DOCSIS, xDSL, 4G/5G Cellular, Starlink LEO, GEO Satellite) + **automatic RTT Physics Pruning** of physically impossible GeoIP outliers.
- **New Verified Sources:** Added **`ip-info.com`** (district, connection type, user type, anycast flag), **Team Cymru DoH (`origin`/`origin6.asn.cymru.com`)**, **RIPEstat `as-overview`**, **RIPEstat `abuse-contact-finder`**, **RIPEstat `rir-geo`**, **Cloudflare `cdn-cgi/trace`** self-IP fallback, and upgraded **RFC 8805/9632 Geofeed** to **stream-bounded IPv4 + IPv6 Longest-Prefix Match (LPM)**.
- **Pure-Geo Cache & Storage Mutex:** Fixed v3.0.0 cache bleed where previous sessions' `rttMs`/`media` leaked across lookups, and added serialized `withStorageLock` eliminating concurrent `peerHistory` race conditions.
- **Adaptive Provider Health Registry:** Tracks EWMA latency, success rate, HTTP status, and exponential backoff across *all* primary and secondary sources (fixing v3.0.0 secondary cooldown bypass).

### WebRTC Engine & Cross-OS/Browser Forensics
- **Tunnel Decoding:** Extracts embedded public IPv4 addresses from IPv4-mapped, NAT64 (`64:ff9b::`), 6to4 (`2002::`), and Teredo (`2001:0000::`) IPv6 candidates.
- **Per-Frame Nonce Handshake Fix:** Replaced global `nonceVerified` flag with a per-window `WeakSet` + proactive iframe pinging so child-iframe `PEER_IP` events are never silently dropped.
- **0.1 ms RTT Distribution & ICE Topology:** Tracks min/p10/median/p95/max/stddev/stability across STUN consent checks and RTCP `remote-inbound-rtp`, plus `iceTransportPolicy: 'relay'` detection, NAT path (`local ↔ remote`), DTLS/SRTP ciphers, and dual-stack IPv4/IPv6 cross-validation.
- **Deep OS / Browser / Virtual-Cam Forensics:** Analyzes `SDPARTA` version, `o=`, `ufrag`/`pwd` lengths, `BUNDLE` mids, H.264/HEVC/VP9/AV1 profiles, `extmap` signatures, FPS variance, BPP, QP, packet loss %, and ITU-T G.107 Opus MOS voice score.
- **Carrier-Aware PTR/CLLI PoP Parser:** 280+ global IATA/IXP hubs, CLLI 6-char telecom codes, explicit city-name patterns, stopword guards, and country cross-checks.
- **Multi-Signal VPN / Proxy Risk Score (0–100):** Combines GeoIP risk flags, ASN/VPN/Tor/iCloud Private Relay/WARP signatures, PeeringDB, Shodan ports/tags, RTT physics anomalies, and timezone-longitude mismatch.

### UI, Interactive Map & Signals Lab
- **Dual-Mode Interactive Map (`popup-map.js`):** Instant offline HiDPI **Tactical Vector Radar** (SLERP great-circle route arc, dashed CBG speed-of-light circle, ±cluster ring, color-coded provider pins with hover tooltips & click-to-pin, PTR PoP pin, drag/pan/wheel-zoom/fit) + aspect-corrected **Dark Street** and **Light Street** OSM modes.
- **4-Tab Pro Command Center:** **Live** | **Signals Lab** (RTT sparkline chart, CBG physics cone plot, VPN risk gauge, OS probability bars, API health benchmarks) | **Saved** (250-match analytics, country/ISP bars, filter chips, sort dropdown, star/notes/delete, JSON/CSV/Markdown exports with formula-injection neutralization) | **Settings** (5 accent themes, km/mi, 12h/24h, strict privacy, compact pill HUD, full-tab 2-column mode).
- **Upgraded Floating HUD:** Compact 1-line Telemetry Pill mode (`Alt+Shift+C`), magnetic edge snapping, live SVG RTT sparkline, confidence bar, star/refresh/copy-summary controls, session match counter, and native `chrome.commands` cross-OS shortcuts.

---

## v3.0.0 - PeerPulse Universal Flagship Release
- Enabled universal `https://*/*` and `http://*/*` `RTCPeerConnection` interception with smart dormant non-chat mode, Obsidian UI redesign, and Chrome Web Store submission kit.
