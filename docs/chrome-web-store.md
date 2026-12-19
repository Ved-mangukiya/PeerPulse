# Chrome Web Store Submission Guide - PeerPulse

Use this reference when submitting **PeerPulse** to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).

---

## 1. Upload Package

Upload `dist/PeerPulse-WebStore-v3.0.0.zip` and the `1280×800` screenshot (`dist/cws-screenshot-1280x800.png`) alongside the `128×128` icon (`icons/icon128.png`).

---

## 2. Store Listing Copy

- **Extension Name:** `PeerPulse - Chat Location & Map Finder`
- **Short Summary (132 chars max):**
  > `See the city, country, distance, internet provider, and live map of video-chat matches on OmeTV, OpenTalk, Monkey & more.` *(121 chars)*
- **Category:** `Social & Communication` or `Productivity`
- **Language:** `English`
- **Official Website:** `https://github.com/Ved-mangukiya/PeerPulse`
- **Support Email:** `vedmangukiya05@gmail.com`

### Store Description (Friendly + Policy-Compliant)
> PeerPulse shows you the country, city, approximate distance, internet provider, and live map area of people you match with on OmeTV, OpenTalk, Monkey, Uhmegle, Omegle, and any video-chat website - 100% locally inside your browser with zero setup.
>
> **Why PeerPulse?**
> - **Works Automatically on Every Video Chat Site:** Zero configuration needed. Stays completely hidden on everyday sites like YouTube or Google and opens only during video chats.
> - **Cross-Checks 12+ Public Location Sources:** Compares multiple databases automatically instead of relying on a single inaccurate guess.
> - **Clear Plain-English Labels:** Instantly tells you whether someone is on Home Wi-Fi, Mobile Data (4G/5G), a VPN, or Hidden by Chat Server.
> - **Ping Speed Check:** Compares connection speed against map distance to help spot VPNs or outdated location pins.
> - **YouTuber & Streamer Safe:** Press `Alt+Shift+M` or toggle "Hide IP" anytime to blur IP numbers on screen while keeping city, country, and map visible.
> - **100% Local & Private:** No account, no developer server, no tracking, and no API keys required.
>
> **Important Note on Accuracy**
> IP location resolves the user's city or internet carrier hub - never an exact street address or GPS coordinates. Mobile 4G/5G users connect through regional carrier towers that may be 50–200 km from their town.

---

## 3. Privacy Practices Tab (Required Disclosures)

- **Single Purpose Description:**
  > Inspects active WebRTC peer connection candidates locally in the browser to display city/country location, internet provider, connection speed, and an area map during video chats.
- **Permission Justifications:**
  - **`storage`:** Saves the user's window/box size, Hide IP preference, muted website list, temporary 30-minute lookup cache, and local match history (which users can export or clear anytime).
  - **Host Permissions (`ipinfo.io`, `api.ipquery.io`, `ipwho.is`, `stat.ripe.net`, etc.):** Used by the service worker to query public HTTPS IP-location and network-routing lookups directly from the user's browser with no third-party proxy.
  - **Content Scripts (`https://*/*`, `http://*/*`):** Required so the passive WebRTC listener works automatically across all video-chat platforms and new mirror domains (`ome.tv`, `opentalk`, `monkey`, `uhmegle`, `omegle`, etc.) as well as embedded video iframes. On non-chat websites, no UI or box is added to the page unless a real remote WebRTC call begins.
- **Data Usage Checkboxes:**
  - Do **NOT** sell or transfer user data.
  - Do **NOT** collect browsing history, page contents, keystrokes, or personal data.
- **Privacy Policy URL:**
  `https://github.com/Ved-mangukiya/PeerPulse/blob/main/PRIVACY.md`
