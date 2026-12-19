# PeerPulse - System Architecture

**Author:** Ved Mangukiya (`vedmangukiya05@gmail.com`)  
**Platform:** Chrome / Chromium Manifest V3  
**Version:** `3.0.0`

---

## 1. Three-Context Execution Pipeline

PeerPulse operates across three isolated Chromium execution contexts so WebRTC interception works reliably at `document_start` across every website while UI isolation and cross-origin intelligence lookups remain protected.

```mermaid
flowchart LR
  subgraph Page["Active Browser Tab (Universal HTTP/HTTPS Coverage)"]
    M["injected.js (MAIN world, all frames)\nRTCPeerConnection Hook • Min-RTT • Inbound Stats"]
    I["content.js (ISOLATED world, top frame)\nDormant by Default on Non-Chat Sites • Closed Shadow DOM HUD"]
    M -- "window.postMessage\n(PEERPULSE_MAIN + nonce)" --> I
  end

  subgraph Ext["Extension Service Worker & Popup"]
    SW["background.js (MV3 Service Worker)"]
    SESS[("chrome.storage.session\ngeo_v3_*, self_coords, provider_cooldowns")]
    ST[("chrome.storage.local\nlatestPeer, peerHistory, liveSession, settings")]
    POP["popup.html / popup.css / popup.js"]
    I -- "chrome.runtime + peerpulse-enrichment port" --> SW
    POP -- "chrome.runtime + peerpulse-enrichment port" --> SW
    SW <--> SESS
    SW --> ST
    ST -- "storage.onChanged" --> I
    ST -- "storage.onChanged" --> POP
  end

  subgraph APIs["Public HTTPS Intelligence Sources"]
    GEO["GeoIP Providers\nipquery.io • ipwho.is • ipinfo.io • ipapi.is\nfreeipapi.com • ip.sb • geojs.io • ipapi.co\ndb-ip.com • ip.guide • geoiplookup.io"]
    NET["Routing & Verification\nstat.ripe.net • ipmap-api.ripe.net • rdap.org\npeeringdb.com • dns.google • internetdb.shodan.io • nominatim"]
    SW --> GEO
    SW --> NET
  end
```

---

## 2. File Inventory

| File | Context | Responsibility |
|---|---|---|
| `manifest.json` | Config | MV3 configuration (`v3.0.0`), universal `https://*/*` & `http://*/*` `content_scripts`, `storage` permission, HTTPS-only `host_permissions` |
| `injected.js` | `MAIN` World | Wraps `RTCPeerConnection` & `webkitRTCPeerConnection`, ranks candidates, collects min-RTT samples, parses SDP & media stats |
| `content.js` | `ISOLATED` World | Nonce-verified bridge, dormant zero-DOM mode on regular browsing tabs, Closed Shadow DOM HUD, pointer drag/resize, fullscreen tracking |
| `background.js` | Service Worker | IPv4/IPv6 validation, Phase 1 parallel GeoIP race, Phase 2 spatial clustering, parallel BGP/WHOIS/PeeringDB/PTR/Nominatim enrichment |
| `popup.html`, `popup.css`, `popup.js` | Toolbar UI | Responsive dashboard (`320px`–`620px+`), OSM map embed, provider pinning, non-destructive history snapshot mode, domain mute list |
| `LICENSE`, `PRIVACY.md`, `SECURITY.md` | Legal & Trust | Strict All Rights Reserved terms, client-side privacy guarantees, and security policy |

---

## 3. Zero-Clutter Universal Activation

1. `injected.js` wraps `RTCPeerConnection` passively at `document_start` across all frames without touching page DOM.
2. `content.js` checks whether the hostname matches a known video-chat platform (`CURATED_CHAT_SUFFIXES`) and is not in `mutedSites`:
   - **Curated chat sites:** mounts the Closed Shadow DOM HUD in Ready state immediately.
   - **All other websites:** injects **zero DOM elements** until `injected.js` observes an actual public peer IP (`PEER_IP`) or inbound WebRTC media stream (`PEER_MEDIA`), ignoring 0-candidate STUN browser probes.

---

## 4. Spatial Consensus & Speed-of-Light RTT Verification

1. **Candidate Ranking:** `srflx` → `prflx` → `host` → `sdp` always outrank `relay`. Non-nominated TURN relays wait `450 ms` so direct peers win cleanly.
2. **Phase 1 (Fast Race):** Races top 3 healthy providers in `DEFAULT_ORDER` within a `1400 ms` fast window.
3. **Phase 2 (Multi-Source Clustering):** Cross-checks remaining GeoIP APIs, **RIPE NCC IPmap**, **RIPEstat MaxMind/Network-Info**, **RDAP / RIPEstat WHOIS**, **Google DoH PTR**, and **Shodan InternetDB**, clustering coordinates (`25 km` broadband / `180 km` cellular) with **provider-lineage weighting** and country-centroid down-weighting (`!r.city`).
4. **RTT Fiber Physics:** Checks Haversine distance against minimum WebRTC RTT (`c_fiber ≈ 200 km/ms` one-way) to catch VPN detours, Anycast edges, and stale GeoIP coordinates.
