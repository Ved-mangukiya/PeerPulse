# Privacy Policy - PeerPulse

**Developer:** Ved Mangukiya (`vedmangukiya05@gmail.com`)  
**GitHub:** <https://github.com/Ved-mangukiya>

PeerPulse is engineered as a **100% client-side** browser extension. There is no developer-operated backend, analytics server, telemetry collector, or tracking database.

## 1. Zero Private Secrets or Accounts
- PeerPulse contains **zero API keys, tokens, passwords, or personal credentials**.
- No login, account creation, or external authentication is required.

## 2. What Data Stays on Your Device
All extension preferences, notes, bookmarks, and peer lookup logs stay strictly inside your local browser profile via Chrome Storage APIs:
- `chrome.storage.local`: `latestPeer`, `peerHistory` (capped at 250 entries, including optional user stars and notes), `liveSession`, `hudVisible`, `hudCollapsed`, `hudCompact`, `hudExpandedDetails`, `privacyMode`, `strictPrivacy`, `autoUniversalHud`, `mutedSites`, `preferredProvider`, `themeAccent`, `distanceUnit`, `timeFormat24`, `mapMode`, `hudPosition`, `hudSize`, `popupSize`.
- `chrome.storage.session`: Ephemeral 30-minute pure-IP cache (`geo_v4_*`, `gftbl_*`, `shodan_*`, `nom_*`, `pdb_*`, `rpki_*`, `asov_*`, `abuse_*`), self-coordinate cache (`self_coords`), and API health/rate-limit cooldown stats (`provider_health_v4`). Cleared automatically when your browser session ends.

You can export (`JSON`, `CSV`, `Markdown`) or permanently delete individual or all saved entries at any time from the **Saved** tab.

## 3. External Network Requests
When a WebRTC peer IP is detected, when you run a manual lookup (IP or domain via Google DoH), or when you click **Check My IP**, the background service worker sends standard HTTPS GET requests directly from your browser to the public intelligence endpoints declared in `manifest.json` (`host_permissions`). The optional **Dark Street** / **Light Street** map view embeds OpenStreetMap (`openstreetmap.org`); the default **Vector Radar** map renders 100% offline inside the extension with zero external tile requests.

## 4. Universal WebRTC Detection & Minimal Footprint
- PeerPulse attaches its passive `RTCPeerConnection` diagnostic hook on HTTP/HTTPS pages so it works automatically across **OmeTV, OpenTalk, Monkey, MonkeyTalk, Uhmegle, Uhmingle, Omegle**, and any WebRTC site or mirror domain.
- **Zero browsing-history collection:** PeerPulse never reads page text, form inputs, cookies, passwords, or browsing history. On non-chat websites, the HUD remains completely unmounted/invisible unless an active peer WebRTC connection exchanges a public IP or media stream, and you can mute any domain in **Settings**.
