# PeerPulse v4.0 - System Architecture

**Author:** Ved Mangukiya (`vedmangukiya05@gmail.com`)  
**Platform:** Chrome / Chromium Manifest V3 (Zero-Build Native ES Modules)  
**Version:** `4.0.0`

---

## 1. Three-Context Modular Architecture

```mermaid
flowchart LR
  subgraph Page["Active Browser Tab (HTTP/HTTPS)"]
    M["injected.js (MAIN world, all frames)\nRTCPeerConnection • 6to4/Teredo/NAT64 • RTT Dist\nICE/DTLS Topology • SDP & Media Forensics"]
    I["content.js (ISOLATED world, top frame)\nWeakSet Per-Frame Nonce • Dormant Mode\nClosed Shadow DOM HUD + Compact Pill"]
    M -- "window.postMessage\n(PEERPULSE_MAIN + nonce)" --> I
  end

  subgraph Ext["MV3 Service Worker & Command Center"]
    SW["background.js (ES Module Worker)\nStorage Mutex • Pure-Geo Cache • chrome.commands"]
    LIB["lib/\nip-math • geodesy • network-intel\ngeo-providers • consensus-engine\ndevice-forensics • world-atlas • formatters"]
    UI["popup.html / popup.css / popup.js\npopup-map.js (Canvas Radar + OSM)\npopup-charts.js (RTT / Physics / Risk / Bars)"]
    SESS[("chrome.storage.session\ngeo_v4_*, gftbl_*, self_coords,\nprovider_health_v4")]
    ST[("chrome.storage.local\nlatestPeer, peerHistory (250),\nliveSession, settings")]
    I -- "chrome.runtime + peerpulse-enrichment" --> SW
    UI -- "chrome.runtime + peerpulse-enrichment" --> SW
    SW --> LIB
    UI --> LIB
    SW <--> SESS
    SW --> ST
    ST -- "storage.onChanged" --> I
    ST -- "storage.onChanged" --> UI
  end

  subgraph APIs["Public Zero-Key HTTPS Sources"]
    GEO["14 GeoIP Sources\nipquery.io • ip-info.com • ipwho.is • ipinfo.io\nipapi.is • freeipapi.com • ip.sb • geojs.io\nipapi.co • db-ip.com • ip.guide • geoiplookup.io\nripe-ipmap (active anycast) • ripe-maxmind"]
    NET["Authoritative Routing & OSINT\nTeam Cymru DoH (v4/v6) • RIPEstat (netinfo,\nas-overview, abuse, rir-geo, rpki, whois)\nRDAP + RFC 8805/9632 LPM Geofeed\nPeeringDB • Shodan InternetDB • Nominatim • CF Trace"]
    SW --> GEO
    SW --> NET
  end
```

---

## 2. File Inventory

| File | Role |
|---|---|
| `manifest.json` | MV3 `v4.0.0`, `"type": "module"` SW, `commands` (`Alt+Shift+P/M/C`), `storage` + explicit HTTPS `host_permissions` |
| `injected.js` | Self-contained `MAIN` world hook: candidate ranking, tunnel decoding, `0.1 ms` RTT stats, ICE/DTLS topology, SDP & virtual-cam forensics |
| `content.js` | Self-contained `ISOLATED` world bridge & Closed Shadow DOM HUD: per-frame `WeakSet` nonce, Compact Pill, sparkline, magnetic snap, 5 themes |
| `background.js` | ES module service worker: serialized storage mutex, pure-geo cache, Phase 1/2 orchestration, dual-stack cross-check, DoH domain lookup |
| `lib/ip-math.js` | RFC IPv4/IPv6 validator, embedded IPv4 decoder, `BigInt` 128-bit CIDR & RFC 8805/9632 LPM geofeed parser, Cymru/ARPA builders |
| `lib/geodesy.js` | WGS-84 Vincenty inverse, SLERP arcs, geodesic rings, antimeridian-safe Weiszfeld median, centroid detector, CBG fiber physics |
| `lib/network-intel.js` | 280+ IATA/IXP PoPs, CLLI telecom prefixes, stopword-guarded PTR parser, ASN/satellite/VPN/Tor/iCloud relay classifier, 0–100 risk scorer |
| `lib/geo-providers.js` | 14 GeoIP + 11 routing/OSINT adapters + `ProviderHealthRegistry` EWMA latency & circuit-breaker cooldowns |
| `lib/consensus-engine.js` | Lineage-deduped spatial clustering, active-anycast guard, CBG RTT physics pruning, postal & timezone voting, accuracy decomposition |
| `lib/device-forensics.js` | Deep SDP/codec/OS/browser/virtual-cam forensic analyzer & G.107 MOS voice estimator |
| `lib/world-atlas.js` | Compact offline vector landmass polygons & reference hubs for instant dark-mode radar rendering |
| `lib/formatters.js` | Unit-aware formatters, strict privacy masking, safe URL validator, JSON/CSV/Markdown report exporters, history analytics |
| `popup.html`, `popup.css`, `popup.js` | 4-tab Command Center (`Live`, `Signals Lab`, `Saved`, `Settings`) + 2-column full-tab mode + 5 accent themes |
| `popup-map.js` | Offline HiDPI Canvas **Vector Radar** (arcs, c-bound circle, provider pins, hover/click) + aspect-corrected OSM Dark/Light embed |
| `popup-charts.js` | HiDPI Canvas RTT sparkline, CBG speed-of-light cone plot, VPN risk arc gauge, OS/Country/ISP horizontal bar breakdowns |
| `tests/peerpulse.test.mjs` | Node 24 built-in automated unit test suite (12 suites covering math, geodesy, physics, intel, forensics, consensus & exports) |

---

## 3. Running Automated Tests

```bash
node --test tests/peerpulse.test.mjs
```
