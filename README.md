<div align="center">
  <img src="assets/banner.png" alt="PeerPulse - Live Chat Location, Radar Map & Signal Lab" width="100%" />

  <p>
    <strong>PeerPulse v4.0 — Precision country, city, WGS-84 distance, offline tactical radar map, fiber speed-of-light physics, VPN risk scoring, and OS/device clues across OmeTV, OpenTalk, Monkey, Uhmegle, and every video chat website.</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Version-4.0.0-10B981?style=flat-square&labelColor=0B0D11" alt="Version 4.0.0" />
    <img src="https://img.shields.io/badge/Sources-14%2B%20GeoIP%20%2B%20BGP%20%2B%20RIPE-06B6D4?style=flat-square&labelColor=0B0D11" alt="14+ Sources" />
    <img src="https://img.shields.io/badge/Browsers-Chrome%20%7C%20Edge%20%7C%20Brave%20%7C%20Opera-262E3A?style=flat-square&labelColor=0B0D11" alt="Chromium Browsers" />
    <img src="https://img.shields.io/badge/Zero%20Build-No%20API%20Keys%20%7C%20100%25%20Local-F59E0B?style=flat-square&labelColor=0B0D11" alt="Zero Build" />
    <img src="https://img.shields.io/badge/License-All%20Rights%20Reserved-EF4444?style=flat-square&labelColor=0B0D11" alt="All Rights Reserved" />
  </p>

  <p>
    Engineered by <strong>Ved Mangukiya</strong> &bull;
    <a href="mailto:vedmangukiya05@gmail.com">vedmangukiya05@gmail.com</a> &bull;
    <a href="https://github.com/Ved-mangukiya">github.com/Ved-mangukiya</a>
  </p>
</div>

---

## What Makes v4.0 Stand Out

- **14+ GeoIP + Authoritative Routing Consensus:** Cross-checks `ipquery.io`, `ip-info.com`, `ipwho.is`, `ipinfo.io`, `ipapi.is`, `freeipapi.com`, `ip.sb`, `geojs.io`, `ipapi.co`, `db-ip.com`, `ip.guide`, `geoiplookup.io`, **RIPE Atlas IPmap** (with active Anycast detection!), **RIPEstat**, **Team Cymru DoH (`origin`/`origin6`)**, **RDAP / RFC 8805 & 9632 IPv4+IPv6 LPM Geofeeds**, **PeeringDB**, **Shodan InternetDB**, and **Nominatim**.
- **Real Physics & Geodesy:** Uses **WGS-84 Vincenty ellipsoidal distance**, an **antimeridian-safe Weiszfeld geometric median**, **Null-Island & country-centroid filtering**, and **ITU-T G.652 silica-fiber CBG physics (`102.095 km/ms` RTT bound)** to automatically prune physically impossible GeoIP pins!
- **Interactive Dual-Mode Map:** Instant offline HiDPI **Vector Radar** (great-circle route arc, dashed speed-of-light constraint circle, ±cluster ring, color-coded provider pins with hover & click-to-lock, PTR PoP hub pin, drag/pan/wheel-zoom) + aspect-corrected **Dark Street** & **Light Street** OpenStreetMap views.
- **Signals Lab & Full-Tab Command Center:** Dedicated **Signals Lab** tab with live RTT sparkline/distribution chart, distance-vs-RTT speed-of-light cone plot, VPN/Proxy 0–100 risk gauge, OS/Browser probability bars, virtual-cam/OBS detector, ICE/DTLS/SRTP topology, and API health latency benchmarks — plus a spacious 2-column **Tab ↗** view.
- **Streamer-Safe & Zero Clutter:** Ultra-slim **Compact Pill HUD** (`Alt+Shift+C`), **Hide IP** (`Alt+Shift+M`), **Strict Privacy** mode (also hides coords/ZIP/BGP), **5 accent themes**, **km/mi**, **12h/24h**, and completely dormant zero-DOM operation on normal websites.
- **Saved Match Analytics & Exports:** Stores up to 250 matches locally with stars, personal notes, country/ISP breakdown bars, search/filter/sort, single delete, and formula-safe **JSON / CSV / Markdown** exports.

---

## Install in 60 Seconds (Zero Build, No Coding Needed)

Works on **Windows, macOS, Linux, and ChromeOS** in **Google Chrome, Edge, Brave, Opera, Vivaldi, and Arc**.

1. Download or extract this folder so **`manifest.json`** is directly inside it.
2. Open **`chrome://extensions`** (or `edge://extensions` / `brave://extensions`).
3. Toggle **Developer mode** ON (top-right).
4. Click **Load unpacked** and select this folder.
5. Pin **PeerPulse**, click **Check My IP**, and open any video chat site!

*(To verify the math, physics, consensus, and security logic locally: run `node --test tests/peerpulse.test.mjs`.)*

---

## Keyboard Shortcuts (Cross-OS via `chrome.commands`)

- **`Alt + Shift + P`** — Show / hide floating HUD
- **`Alt + Shift + M`** — Toggle streamer IP/rDNS mask (`Hide IP`)
- **`Alt + Shift + C`** — Toggle ultra-slim 1-line **Compact Pill** HUD
- Customize anytime at `chrome://extensions/shortcuts`

---

## Privacy, Security & Architecture

- **100% Client-Side • Zero API Keys • Zero Telemetry:** Everything runs directly in your browser.
- Docs: [Privacy Policy](PRIVACY.md) • [Security Policy](SECURITY.md) • [Architecture](docs/architecture.md) • [Changelog](CHANGELOG.md)

---

## Developer & Copyright

Copyright &copy; 2026 **Ved Mangukiya** (`vedmangukiya05@gmail.com`, [github.com/Ved-mangukiya](https://github.com/Ved-mangukiya)). **All Rights Reserved.** See [LICENSE](LICENSE).
