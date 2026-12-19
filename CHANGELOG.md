# Changelog

## v3.0.0 - PeerPulse Universal Flagship Release
**Developer:** Ved Mangukiya (`vedmangukiya05@gmail.com`)

### Universal All-Sites Coverage & Chrome Web Store Readiness
- Enabled universal `https://*/*` and `http://*/*` `RTCPeerConnection` interception so **OmeTV, OpenTalk, MonkeyTalk, Uhmegle, Uhmingle, Omegle**, and any WebRTC video-chat site or mirror works automatically with zero setup.
- Implemented smart dormant activation in `content.js`: regular browsing pages receive zero DOM injections; non-chat sites automatically wake the HUD only when a real remote peer IP or WebRTC media stream connects.
- Simplified `manifest.json` permissions to `storage` + explicit HTTPS intelligence endpoints and added `docs/chrome-web-store.md` submission kit.
- Added **Auto-show HUD on any new WebRTC site** toggle and **Mute HUD on domain** list under **Settings & About**.

### Brand & Visual Overhaul
- Rebranded to **PeerPulse - WebRTC Peer Locator** with custom vector-rendered `16x16`, `48x48`, and `128x128` icons and GitHub hero banner.
- Redesigned Popup and Closed Shadow DOM HUD with an obsidian, emerald, and amber telemetry palette, tabular monospace figures, and crisp inline SVG iconography.
- Added responsive breakpoints across `320px` (Mini), `390px` (Default), `460px` (Studio), `580px` (Wide), and full-tab layouts.

### WebRTC Engine, API & Bug Fixes
- Upgraded `injected.js` with `RTCIceTransport` `selectedcandidatepairchange` monitoring, `remote-inbound-rtp` backup RTT sampling, `framesDecoded`-delta FPS fallback, SDP `rollback` protection, and multi-PC DataChannel noise filtering.
- Reordered `DEFAULT_ORDER` to move rate-limit-heavy `ipapi.co` out of Phase 1 fast batch, added `ipapi.is` flat ASN/country fixes, `freeipapi.com` multi-timezone guard, `ipinfo.io` Anycast flagging, `geoiplookup.io` `asn_number` parsing, and `stat.ripe.net/data/whois` fallback when `rdap.org` returns HTTP 403.
- Parallelized secondary Phase 2 lookups (`RPKI`, `RDAP Geofeed`, `Nominatim`, `PeeringDB`) and fixed `fullLocationText` rebuild after enrichment.
- Fixed `popup.js` default provider mismatch (`ipinfo.io` -> `ipquery.io`), selective `storage.onChanged` updates, non-destructive History Snapshot inspection mode, and `content.js` 15s clock refresh preserving `[tzAbbr]`.
