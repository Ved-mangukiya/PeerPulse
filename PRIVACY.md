# Privacy Policy - PeerPulse

**Developer:** Ved Mangukiya (`vedmangukiya05@gmail.com`)  
**GitHub:** <https://github.com/Ved-mangukiya>

PeerPulse is engineered as a **100% client-side** browser extension. There is no developer-operated backend, analytics server, telemetry collector, or tracking database.

## 1. Zero Private Secrets or Accounts
- PeerPulse contains **zero API keys, tokens, passwords, or personal credentials**.
- No login, account creation, or external authentication is required.

## 2. What Data Stays on Your Device
All extension preferences and peer lookup logs are stored strictly inside your local browser profile via Chrome Storage APIs:
- `chrome.storage.local`: `latestPeer`, `peerHistory` (capped at 100 entries), `liveSession`, `hudVisible`, `hudCollapsed`, `hudExpandedDetails`, `privacyMode`, `preferredProvider`, `hudPosition`, `hudSize`, `popupSize`.
- `chrome.storage.session`: Ephemeral 30-minute GeoIP cache (`geo_v3_*`), self-coordinate cache (`self_coords`), and API rate-limit cooldown state (`provider_cooldowns`). Cleared automatically when your browser session ends.

You can export or permanently delete your local peer history at any time from the **History** tab (`Export` / `Clear`).

## 3. External Network Requests
When a WebRTC peer IP is detected or when you run a manual lookup / `Test My IP`, the background service worker sends standard HTTPS GET requests directly from your browser to public network-intelligence endpoints listed in `manifest.json` (`host_permissions`), plus OpenStreetMap (`openstreetmap.org`) when rendering the optional map tile preview in the popup.

## 4. Universal WebRTC Detection & Minimal Footprint
- PeerPulse attaches its passive `RTCPeerConnection` diagnostic hook on HTTP/HTTPS pages so it works automatically across **OmeTV, OpenTalk, MonkeyTalk, Uhmegle, Uhmingle, Omegle**, and any WebRTC site or mirror domain.
- **Zero browsing-history collection:** PeerPulse never reads page text, form inputs, cookies, passwords, or browsing history. On non-chat websites, the HUD remains completely unmounted/invisible unless an active peer WebRTC connection exchanges a public IP or media stream, and you can mute any domain in **Settings & About**.
