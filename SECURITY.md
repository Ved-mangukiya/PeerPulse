# Security Policy - PeerPulse

**Maintainer:** Ved Mangukiya  
**Contact:** `vedmangukiya05@gmail.com`  
**Copyright:** © 2026 Ved Mangukiya - All Rights Reserved

## Built-In Security Architecture

1. **Cryptographic `MAIN` ↔ `ISOLATED` Nonce Handshake**
   - `content.js` generates a per-page-load UUID (`crypto.randomUUID()`) in the isolated extension context.
   - `window.postMessage` events from `injected.js` are accepted only when `event.source` resolves to `window` or a verified descendant frame and the handshake nonce matches.
   - Incoming candidate IPs and payloads are validated for strict syntax and bounded length before forwarding.

2. **Closed Shadow DOM Isolation**
   - The floating HUD renders inside a `mode: 'closed'` ShadowRoot (`#peerpulse-hud-host`) so host page scripts cannot read or alter PeerPulse UI nodes or styles.

3. **XSS-Safe Rendering & URL Validation**
   - All dynamic peer strings (`city`, `isp`, `rdns`, `asn`, `bgpPrefix`) are rendered strictly through `.textContent`, never `innerHTML`.
   - Dynamic RDAP geofeed URLs and external links are checked against strict `https://` public-host validation (`isSafeExternalHttpsUrl`), blocking `http:`, `javascript:`, `file:`, and private/loopback targets.

4. **Strict Public-IP Filtering**
   - Private, loopback, link-local (`169.254.0.0/16`), CGNAT (`100.64.0.0/10`), multicast, documentation ranges, and `.local` mDNS hostnames are filtered out before external lookups occur.

5. **Minimal Default Permissions**
   - Default installation requests only `storage`, `scripting`, `activeTab`, and explicit HTTPS intelligence endpoints. Broad `https://*/*` access is strictly opt-in via `optional_host_permissions`.

## Reporting a Vulnerability
If you discover a security bug or bypass, email **vedmangukiya05@gmail.com** with reproduction details rather than opening a public exploit thread.
