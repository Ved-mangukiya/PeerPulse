# Security Policy - PeerPulse

**Maintainer:** Ved Mangukiya  
**Contact:** `vedmangukiya05@gmail.com`  
**Copyright:** © 2026 Ved Mangukiya - All Rights Reserved

## Built-In Security Architecture

1. **Per-Frame Cryptographic `MAIN` ↔ `ISOLATED` Nonce Handshake**
   - `content.js` generates a per-page-load UUID (`crypto.randomUUID()`) in the isolated extension context.
   - Verified child frame `Window` references are tracked in a `WeakSet`; `window.postMessage` events are accepted only when `event.source` is `window` or a verified descendant frame and the handshake nonce matches.
   - Incoming candidate IPs and payloads are strictly validated and bounded before forwarding to the service worker.

2. **Closed Shadow DOM Isolation**
   - The floating HUD renders inside a `mode: 'closed'` ShadowRoot (`#peerpulse-hud-host`) so host page scripts cannot inspect or tamper with PeerPulse UI nodes or styles.

3. **XSS-Safe Rendering, CSV Injection Guard & URL Validation**
   - All dynamic peer strings (`city`, `isp`, `rdns`, `asn`, `bgpPrefix`, user notes, abuse contacts) are rendered strictly through `.textContent`, never `innerHTML`.
   - Dynamic RFC 8805/9632 RDAP geofeed URLs are validated with `isSafeExternalHttpsUrl` (strict `https://`, blocks `http:`, `javascript:`, `file:`, `localhost`, `.local`, private/reserved IPs) and read through a 2 MB streaming byte cap.
   - CSV exports neutralize spreadsheet formula injection prefixes (`=`, `+`, `-`, `@`).

4. **Strict Public-IP Filtering**
   - Private (RFC 1918), loopback, link-local (`169.254.0.0/16`), CGNAT (`100.64.0.0/10`), multicast, documentation ranges (including RFC 9637 `3fff::/20`), and `.local` mDNS aliases are filtered before external lookups occur.

5. **Minimal MV3 API Permissions & Zero Remote Code**
   - `manifest.json` requests only the `storage` API permission plus explicit HTTPS `host_permissions` for public network-intelligence endpoints.
   - Universal `content_scripts` match `https://*/*` and `http://*/*` so WebRTC peer detection works automatically on any video-chat mirror without `tabs`, `history`, `cookies`, or `webRequest` access.
   - Zero build-time secrets, zero remote JS/CDNs, zero `eval`.

## Reporting a Vulnerability
If you discover a security bug or bypass, email **vedmangukiya05@gmail.com** with reproduction details rather than opening a public exploit thread.
