/*!
 * PeerPulse v4.0 - WebRTC Peer Locator (MAIN World Telemetry & Forensic Hook)
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */
(() => {
  if (window.__PEERPULSE_INJECTED__ || window.__OMETV_LOC_INJECTED__) return;
  window.__PEERPULSE_INJECTED__ = true;
  window.__OMETV_LOC_INJECTED__ = true;

  const OriginalRTCPeerConnection =
    window.RTCPeerConnection || window.webkitRTCPeerConnection;
  if (!OriginalRTCPeerConnection) return;

  const FRAME_ID = Math.random().toString(36).slice(2, 8);
  let pcSeq = 0;

  const pcStateMap = new WeakMap();
  const hookedTransports = new WeakSet();
  const MAX_RTT_SAMPLES = 48;
  const MAX_FPS_HISTORY = 10;

  const CANDIDATE_RANK = {
    srflx: 5,
    prflx: 4,
    host: 3,
    unknown: 2,
    sdp: 1,
    relay: 0
  };

  const H264_PROFILES = {
    '4200': 'Baseline (OpenH264 / Firefox)',
    '42e0': 'Constrained Baseline (WebRTC Std)',
    '4d00': 'Main Profile (HW / OBS)',
    '4d40': 'Main Profile (Encoder)',
    '58a0': 'Extended Profile',
    '6400': 'High Profile (HW / Desktop)',
    '640c': 'Constrained High (Apple VideoToolbox)',
    '6408': 'Progressive High'
  };

  let bridgeNonce = '';
  const pendingOutbox = [];

  function rawPost(message) {
    try {
      (window.top || window).postMessage(message, '*');
    } catch (_) {
      try {
        window.parent.postMessage(message, '*');
      } catch (__) {
        window.postMessage(message, '*');
      }
    }
  }

  function postToExtension(type, payload) {
    const message = {
      source: 'PEERPULSE_MAIN',
      type,
      payload,
      nonce: bridgeNonce || undefined,
      frameId: FRAME_ID,
      timestamp: Date.now()
    };
    if (!bridgeNonce && type !== 'HOOK_READY' && window !== window.top) {
      if (pendingOutbox.length < 24) pendingOutbox.push({ type, payload });
      emitHookReady();
      return;
    }
    rawPost(message);
  }

  function flushOutbox() {
    if (!bridgeNonce || !pendingOutbox.length) return;
    while (pendingOutbox.length) {
      const item = pendingOutbox.shift();
      rawPost({
        source: 'PEERPULSE_MAIN',
        type: item.type,
        payload: item.payload,
        nonce: bridgeNonce,
        frameId: FRAME_ID,
        timestamp: Date.now()
      });
    }
  }

  // ---- IP Validation & Embedded IPv4 Tunnel Decoding (IPv4-mapped / NAT64 / 6to4 / Teredo) ----

  function isValidIPv4(ip) {
    const parts = String(ip || '').split('.');
    if (parts.length !== 4) return false;
    for (let i = 0; i < 4; i++) {
      const p = parts[i];
      if (!/^\d{1,3}$/.test(p)) return false;
      if (p.length > 1 && p.startsWith('0')) return false;
      const n = Number(p);
      if (n < 0 || n > 255) return false;
    }
    return true;
  }

  function uint32ToIp4(num) {
    const n = num >>> 0;
    return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
  }

  function expandIpv4Tail(ip) {
    const lastColon = ip.lastIndexOf(':');
    if (lastColon === -1) return ip;
    const tail = ip.slice(lastColon + 1);
    if (!tail.includes('.') || !isValidIPv4(tail)) return ip;
    const [a, b, c, d] = tail.split('.').map(Number);
    return `${ip.slice(0, lastColon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }

  function expandIPv6Groups(raw) {
    if (!raw || typeof raw !== 'string') return null;
    let ip = raw.trim().replace(/^\[|\]$/g, '');
    if (ip.includes('%')) ip = ip.split('%')[0];
    if (!ip.includes(':') || ip.length < 2 || ip.length > 64) return null;
    ip = expandIpv4Tail(ip);
    if ((ip.match(/::/g) || []).length > 1) return null;
    let parts;
    if (ip.includes('::')) {
      const [lRaw, rRaw] = ip.split('::');
      const l = lRaw ? lRaw.split(':') : [];
      const r = rRaw ? rRaw.split(':') : [];
      const miss = 8 - (l.length + r.length);
      if (miss < 1) return null;
      parts = [...l, ...Array(miss).fill('0'), ...r];
    } else {
      parts = ip.split(':');
      if (parts.length !== 8) return null;
    }
    const groups = [];
    for (const p of parts) {
      if (!/^[0-9a-f]{1,4}$/i.test(p)) return null;
      groups.push(parseInt(p, 16));
    }
    return groups;
  }

  function compressIPv6Groups(groups) {
    let bestStart = -1, bestLen = 0, curStart = -1, curLen = 0;
    for (let i = 0; i < 8; i++) {
      if (groups[i] === 0) {
        if (curStart === -1) { curStart = i; curLen = 1; } else curLen++;
        if (curLen > bestLen) { bestStart = curStart; bestLen = curLen; }
      } else { curStart = -1; curLen = 0; }
    }
    const hex = groups.map((g) => g.toString(16));
    if (bestLen < 2) return hex.join(':');
    return `${hex.slice(0, bestStart).join(':')}::${hex.slice(bestStart + bestLen).join(':')}`;
  }

  function inspectEmbeddedIPv4(raw) {
    const groups = expandIPv6Groups(raw);
    if (!groups) return null;
    const isZero = (s, e) => { for (let i = s; i <= e; i++) if (groups[i] !== 0) return false; return true; };
    if (isZero(0, 4) && groups[5] === 0xffff) {
      return { scheme: 'ipv4-mapped', ipv4: uint32ToIp4(((groups[6] << 16) | groups[7]) >>> 0) };
    }
    if (isZero(0, 5) && !(groups[6] === 0 && groups[7] <= 1)) {
      return { scheme: 'ipv4-compatible', ipv4: uint32ToIp4(((groups[6] << 16) | groups[7]) >>> 0) };
    }
    if (groups[0] === 0x0064 && groups[1] === 0xff9b && isZero(2, 5)) {
      return { scheme: 'nat64', ipv4: uint32ToIp4(((groups[6] << 16) | groups[7]) >>> 0) };
    }
    if (groups[0] === 0x2002) {
      return { scheme: '6to4', ipv4: uint32ToIp4(((groups[1] << 16) | groups[2]) >>> 0) };
    }
    if (groups[0] === 0x2001 && groups[1] === 0x0000) {
      const obfClient = ((groups[6] << 16) | groups[7]) >>> 0;
      return { scheme: 'teredo', ipv4: uint32ToIp4((obfClient ^ 0xffffffff) >>> 0) };
    }
    return null;
  }

  function normalizeIP(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let ip = raw.trim().replace(/^\[|\]$/g, '');
    if (ip.includes('%')) ip = ip.split('%')[0];
    if (ip.toLowerCase().startsWith('::ffff:')) {
      const tail = ip.slice(7);
      if (isValidIPv4(tail)) return tail;
    }
    const groups = expandIPv6Groups(ip);
    if (groups) {
      if (groups[0] === 0 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0xffff) {
        return uint32ToIp4(((groups[6] << 16) | groups[7]) >>> 0);
      }
      return compressIPv6Groups(groups);
    }
    return ip;
  }

  function isSpecialIPv4(ip) {
    const [a, b, c] = ip.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 192 && b === 88 && c === 99) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true;
    return false;
  }

  function isSpecialIPv6(ip) {
    const groups = expandIPv6Groups(ip);
    if (!groups) return true;
    const [g0, g1] = groups;
    if (groups.every((g) => g === 0)) return true;
    if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true;
    if (g0 === 0x0100 && g1 === 0 && groups[2] === 0 && groups[3] === 0) return true;
    if (g0 === 0x0064 && g1 === 0xff9b) return true;
    if (g0 === 0x2001 && (g1 === 0x0db8 || g1 === 0x0000 || (g1 >= 0x0010 && g1 <= 0x002f) || (g1 === 0x0002 && groups[2] === 0))) return true;
    if (g0 === 0x2002) return true;
    if (g0 === 0x3fff && g1 < 0x1000) return true;
    if (g0 === 0x5f00) return true;
    if ((g0 & 0xffc0) === 0xfe80 || (g0 & 0xffc0) === 0xfec0) return true;
    if ((g0 & 0xfe00) === 0xfc00 || (g0 & 0xff00) === 0xff00) return true;
    return false;
  }

  function isPrivateOrReservedIP(raw) {
    const ip = normalizeIP(raw);
    if (!ip || ip.toLowerCase().endsWith('.local')) return true;
    if (isValidIPv4(ip)) return isSpecialIPv4(ip);
    if (expandIPv6Groups(ip)) return isSpecialIPv6(ip);
    return true;
  }

  function computeRank(candidateType, ip, nominated) {
    const v4Bonus = isValidIPv4(ip) ? 1 : 0;
    if (candidateType === 'relay') return nominated ? 2 : v4Bonus;
    const typeRank = CANDIDATE_RANK[candidateType] ?? CANDIDATE_RANK.unknown;
    // Nominated direct candidate gets boost, never letting 'unknown'/'sdp' leapfrog srflx!
    const base = nominated && typeRank >= 3 ? 7 : nominated ? Math.max(typeRank, 4) : typeRank;
    return base * 2 + v4Bonus;
  }

  function hasActiveMediaTracks(pc, state) {
    if (state?.sawMediaTrack) return true;
    try {
      const receivers = typeof pc.getReceivers === 'function' ? pc.getReceivers() : [];
      if (receivers.some((r) => r?.track)) return true;
      const senders = typeof pc.getSenders === 'function' ? pc.getSenders() : [];
      if (senders.some((s) => s?.track)) return true;
    } catch (_) {}
    return false;
  }

  function ensurePcState(pc) {
    let state = pcStateMap.get(pc);
    if (!state) {
      state = {
        pcId: `${FRAME_ID}-${++pcSeq}`,
        bestRank: -1,
        bestIp: '',
        seenIps: new Set(),
        publicAltIps: new Set(),
        seenRelayIps: new Set(),
        sawMdns: false,
        sawMediaTrack: false,
        relayPolicyOnly: false,
        iceServerCount: 0,
        lastUfrag: null,
        closedNotified: false,
        listenersAttached: false,
        rttSamples: [],
        stunMeanRttMs: null,
        rtcpRttMs: null,
        minRttMs: null,
        lastEmittedRttMs: null,
        lastRttSummarySentAt: 0,
        lastIceTopology: null,
        sdpFingerprint: null,
        lastVideoBytes: null,
        lastVideoTs: null,
        lastFramesDecoded: null,
        lastQpSum: null,
        fpsHistory: [],
        lastAudioBytes: null,
        lastAudioTs: null,
        mediaTimer: null,
        mediaInitTimer: null,
        timers: [],
        relayTimer: null,
        pendingRelay: null,
        subnetHint: '',
        tunnelScheme: ''
      };
      pcStateMap.set(pc, state);
    }
    return state;
  }

  function clearPcTimers(state) {
    while (state.timers.length) clearTimeout(state.timers.pop());
    if (state.relayTimer) {
      clearTimeout(state.relayTimer);
      state.relayTimer = null;
    }
    if (state.mediaInitTimer) {
      clearTimeout(state.mediaInitTimer);
      state.mediaInitTimer = null;
    }
    state.pendingRelay = null;
  }

  function stopMediaMonitor(state) {
    if (state.mediaTimer) {
      clearInterval(state.mediaTimer);
      state.mediaTimer = null;
    }
    if (state.mediaInitTimer) {
      clearTimeout(state.mediaInitTimer);
      state.mediaInitTimer = null;
    }
  }

  function scheduleInspect(pc, delayMs) {
    const state = ensurePcState(pc);
    if (state.closedNotified) return;
    const id = setTimeout(() => inspectStats(pc), delayMs);
    state.timers.push(id);
  }

  function computeRttSnapshot(samples) {
    if (!samples.length) return null;
    const sorted = [...samples].sort((a, b) => a - b);
    const n = sorted.length;
    const q = (p) => {
      if (n === 1) return sorted[0];
      const pos = p * (n - 1);
      const lo = Math.floor(pos);
      const hi = Math.ceil(pos);
      return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
    };
    const mean = sorted.reduce((a, b) => a + b, 0) / n;
    const stddev = Math.sqrt(sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
    const r1 = (v) => Math.round(v * 10) / 10;
    const cv = mean > 0 ? stddev / mean : 0;
    let stability = 'Excellent';
    if (cv > 0.45 || stddev > 45) stability = 'Volatile';
    else if (cv > 0.25 || stddev > 20) stability = 'Moderate';
    else if (cv > 0.12 || stddev > 8) stability = 'Good';
    return {
      count: n,
      min: r1(sorted[0]),
      p10: r1(q(0.1)),
      p25: r1(q(0.25)),
      median: r1(q(0.5)),
      p75: r1(q(0.75)),
      p95: r1(q(0.95)),
      max: r1(sorted[n - 1]),
      mean: r1(mean),
      stddev: r1(stddev),
      stability,
      baselineMs: r1(n >= 12 ? q(0.1) : sorted[0]),
      sparkline: samples.slice(-28)
    };
  }

  function recordRttSample(state, rawRttMs, source = 'stun') {
    if (typeof rawRttMs !== 'number' || !Number.isFinite(rawRttMs) || rawRttMs <= 0 || rawRttMs > 15000) {
      return null;
    }
    const sample = Math.max(0.1, Math.round(rawRttMs * 10) / 10);
    if (source === 'rtcp') {
      state.rtcpRttMs = state.rtcpRttMs === null ? sample : Math.min(state.rtcpRttMs, sample);
    }
    state.rttSamples.push(sample);
    if (state.rttSamples.length > MAX_RTT_SAMPLES) {
      // Preserve global minimum sample when sliding window trims
      const minVal = state.minRttMs;
      state.rttSamples.shift();
      if (minVal !== null && !state.rttSamples.includes(minVal)) {
        state.rttSamples[0] = minVal;
      }
    }
    state.minRttMs = state.minRttMs === null ? sample : Math.min(state.minRttMs, sample);
    return state.minRttMs;
  }

  function recordPrivateSubnetHint(state, ip) {
    if (!ip || typeof ip !== 'string') return;
    if (ip.startsWith('172.20.10.')) state.subnetHint = 'iOS Personal Hotspot (172.20.10.x)';
    else if (ip.startsWith('192.168.43.')) state.subnetHint = 'Android Hotspot (192.168.43.x)';
    else if (ip.startsWith('192.168.42.')) state.subnetHint = 'Android USB Tethering (192.168.42.x)';
    else if (ip.startsWith('10.0.2.')) state.subnetHint = 'Android Emulator (10.0.2.x)';
    else if (ip.startsWith('192.168.56.')) state.subnetHint = 'VirtualBox VM (192.168.56.x)';
    else if (ip.startsWith('192.168.64.')) state.subnetHint = 'macOS VM / UTM (192.168.64.x)';
    else if (ip.startsWith('172.17.')) state.subnetHint = 'Docker Bridge (172.17.x.x)';
  }

  function readIceConfig(pc, state, configArg) {
    try {
      const cfg = configArg || (typeof pc.getConfiguration === 'function' ? pc.getConfiguration() : null);
      if (!cfg) return;
      state.relayPolicyOnly = cfg.iceTransportPolicy === 'relay';
      state.iceServerCount = Array.isArray(cfg.iceServers) ? cfg.iceServers.length : 0;
    } catch (_) {}
  }

  function hookIceTransportEvents(pc, state) {
    try {
      const transports = new Set();
      if (pc.sctp?.transport?.iceTransport) transports.add(pc.sctp.transport.iceTransport);
      if (typeof pc.getTransceivers === 'function') {
        for (const tr of pc.getTransceivers()) {
          if (tr?.sender?.transport?.iceTransport) transports.add(tr.sender.transport.iceTransport);
          if (tr?.receiver?.transport?.iceTransport) transports.add(tr.receiver.transport.iceTransport);
        }
      }
      for (const iceTr of transports) {
        if (hookedTransports.has(iceTr)) continue;
        hookedTransports.add(iceTr);
        if (typeof iceTr.addEventListener === 'function') {
          iceTr.addEventListener('selectedcandidatepairchange', () => {
            if (!state.closedNotified) {
              inspectStats(pc);
              scheduleInspect(pc, 400);
            }
          });
        }
      }
    } catch (_) {}
  }

  function emitRttUpdate(state, force = false) {
    if (!state.bestIp || state.minRttMs === null) return;
    const now = Date.now();
    const improved = state.lastEmittedRttMs === null || state.minRttMs < state.lastEmittedRttMs;
    if (!force && !improved && now - state.lastRttSummarySentAt < 3200) return;
    state.lastEmittedRttMs = state.minRttMs;
    state.lastRttSummarySentAt = now;
    postToExtension('PEER_RTT', {
      pcId: state.pcId,
      ip: state.bestIp,
      rttMs: state.minRttMs,
      rttSampleCount: state.rttSamples.length,
      rttStats: computeRttSnapshot(state.rttSamples),
      stunMeanRttMs: state.stunMeanRttMs,
      rtcpRttMs: state.rtcpRttMs,
      iceTopology: state.lastIceTopology
    });
  }

  function emitCandidate(pc, rawIp, candidateType = 'unknown', protocol = null, port = null, nominated = false, rttMs = null, extra = {}) {
    const rawNorm = normalizeIP(rawIp);
    const state = ensurePcState(pc);
    if (rawNorm && rawNorm.toLowerCase().endsWith('.local')) {
      state.sawMdns = true;
      return;
    }
    if (!rawNorm) return;

    // Decode embedded IPv4 from 6to4 / Teredo / NAT64 tunnels so real peer IPv4 isn't lost
    let effectiveIp = rawNorm;
    let tunnelScheme = '';
    if (expandIPv6Groups(rawNorm)) {
      const emb = inspectEmbeddedIPv4(rawNorm);
      if (emb && (emb.scheme === '6to4' || emb.scheme === 'teredo' || emb.scheme === 'nat64')) {
        if (!isSpecialIPv4(emb.ipv4)) {
          effectiveIp = emb.ipv4;
          tunnelScheme = emb.scheme;
          state.tunnelScheme = emb.scheme;
        }
      }
    }

    if (isPrivateOrReservedIP(effectiveIp)) {
      recordPrivateSubnetHint(state, effectiveIp);
      return;
    }

    if (candidateType === 'relay') {
      state.seenRelayIps.add(effectiveIp);
    } else {
      state.publicAltIps.add(effectiveIp);
    }

    const ip = effectiveIp;
    const rank = computeRank(candidateType, ip, nominated);
    const key = `${ip}|${candidateType}|${nominated ? 1 : 0}`;
    const minRtt = recordRttSample(state, rttMs, 'stun');

    // Brief 450ms wait for direct candidates before emitting non-nominated TURN relay
    if (candidateType === 'relay' && !nominated) {
      if (state.bestRank >= 4) return;
      if (!state.pendingRelay || rank > state.pendingRelay.rank) {
        state.pendingRelay = { ip, candidateType, protocol, port, nominated, rank, rttMs: minRtt };
      }
      if (!state.relayTimer) {
        state.relayTimer = setTimeout(() => {
          state.relayTimer = null;
          if (!state.closedNotified && state.pendingRelay && state.bestRank < 4) {
            const r = state.pendingRelay;
            state.bestRank = Math.max(state.bestRank, r.rank);
            state.bestIp = r.ip;
            state.seenIps.add(`${r.ip}|relay|0`);
            if (typeof r.rttMs === 'number') state.lastEmittedRttMs = r.rttMs;
            postToExtension('PEER_IP', {
              pcId: state.pcId,
              ip: r.ip,
              candidateType: 'relay',
              protocol: r.protocol ? String(r.protocol).toLowerCase() : null,
              port: r.port ? Number(r.port) : null,
              nominated: false,
              rttMs: typeof r.rttMs === 'number' ? r.rttMs : state.minRttMs,
              rttSampleCount: state.rttSamples.length,
              rttStats: computeRttSnapshot(state.rttSamples),
              altIps: [...state.publicAltIps].filter((a) => a !== r.ip).slice(0, 4),
              relayIpsSeen: [...state.seenRelayIps].slice(0, 3),
              relayPolicyOnly: state.relayPolicyOnly,
              iceTopology: state.lastIceTopology,
              hasMedia: hasActiveMediaTracks(pc, state),
              tunnelScheme: state.tunnelScheme || '',
              tcpType: extra.tcpType || ''
            });
          }
        }, 450);
      }
      return;
    }

    if (state.relayTimer) {
      clearTimeout(state.relayTimer);
      state.relayTimer = null;
      state.pendingRelay = null;
    }

    if (rank < state.bestRank) return;

    const improvedMinRtt =
      minRtt !== null &&
      (state.lastEmittedRttMs === null || minRtt < state.lastEmittedRttMs);

    const isSameWinner = rank === state.bestRank && state.seenIps.has(key);
    if (isSameWinner) {
      if (improvedMinRtt) emitRttUpdate(state, true);
      return;
    }

    state.bestRank = rank;
    state.bestIp = ip;
    state.seenIps.add(key);

    const effectiveRtt = minRtt !== null ? minRtt : state.minRttMs;
    if (effectiveRtt !== null) state.lastEmittedRttMs = effectiveRtt;

    postToExtension('PEER_IP', {
      pcId: state.pcId,
      ip,
      candidateType,
      protocol: protocol ? String(protocol).toLowerCase() : null,
      port: port ? Number(port) : null,
      nominated: Boolean(nominated),
      rttMs: effectiveRtt,
      rttSampleCount: state.rttSamples.length,
      rttStats: computeRttSnapshot(state.rttSamples),
      altIps: [...state.publicAltIps].filter((a) => a !== ip).slice(0, 4),
      relayIpsSeen: [...state.seenRelayIps].slice(0, 3),
      relayPolicyOnly: state.relayPolicyOnly,
      iceTopology: state.lastIceTopology,
      hasMedia: hasActiveMediaTracks(pc, state),
      tunnelScheme: tunnelScheme || state.tunnelScheme || '',
      tcpType: extra.tcpType || ''
    });
  }

  function parseCandidateLine(pc, line) {
    if (!line || typeof line !== 'string') return;
    const match = line.match(
      /candidate:\S+\s+\d+\s+(udp|tcp)\s+\d+\s+([^\s]+)\s+(\d+)\s+typ\s+(\w+)(?:[^\r\n]*?tcptype\s+(\w+))?/i
    );
    if (!match) return;
    const [, protocol, ip, port, typ, tcpType] = match;
    emitCandidate(pc, ip, typ.toLowerCase(), protocol, port, false, null, { tcpType: tcpType || '' });
  }

  function extractIceUfrag(sdp) {
    const m = sdp.match(/^a=ice-ufrag:([^\r\n]+)/m);
    return m ? m[1].trim() : null;
  }

  function parseSdp(pc, sdp) {
    if (!sdp || typeof sdp !== 'string') return;
    const lines = sdp.split(/\r?\n/);
    let hasCandidateLines = false;
    const cLineIps = [];
    for (const line of lines) {
      if (line.startsWith('a=candidate:') || line.startsWith('candidate:')) {
        hasCandidateLines = true;
        parseCandidateLine(pc, line);
      } else if (line.startsWith('c=IN IP')) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 3) cLineIps.push(parts[2].split('/')[0]);
      }
    }
    if (!hasCandidateLines) {
      for (const ip of cLineIps) emitCandidate(pc, ip, 'sdp', 'sdp', null, false);
    }
  }

  function decodeH264ProfileLevel(hex) {
    if (!hex || hex.length < 6) return '';
    const low = hex.toLowerCase();
    const prefix = low.slice(0, 4);
    const lvl = parseInt(low.slice(4, 6), 16);
    const name = H264_PROFILES[prefix] || `Profile 0x${prefix.toUpperCase()}`;
    return Number.isFinite(lvl) && lvl > 0 ? `${name} • L${(lvl / 10).toFixed(1)}` : name;
  }

  function extractSdpFingerprint(sdp) {
    if (!sdp || typeof sdp !== 'string') return null;
    const hasVideoOrientationExt = /urn:3gpp:video-orientation/i.test(sdp);
    const hasTransportCc = /transport-cc/i.test(sdp);
    const hasWmsSemantic = /a=msid-semantic:\s*WMS/i.test(sdp);
    const hasSdparta = /THIS_IS_SDPARTA/i.test(sdp);
    const sdpartaVerMatch = sdp.match(/THIS_IS_SDPARTA[- ]?(\d+(?:\.\d+)?)/i);
    const hasArdams = /a=msid:[^\r\n]*ARDAMS/i.test(sdp);
    const hasDependencyDescriptor = /dependency-descriptor/i.test(sdp);
    const hasPlayoutDelay = /playout-delay/i.test(sdp);
    const hasAbsCaptureTime = /abs-capture-time/i.test(sdp);
    const hasTrickle = /a=ice-options:[^\r\n]*trickle/i.test(sdp);
    const originMatch = sdp.match(/^o=([^\r\n]+)/m);
    const originIsLocalLoopback = originMatch ? /IN\s+IP4\s+127\.0\.0\.1/.test(originMatch[1]) : false;
    const ufragMatch = sdp.match(/^a=ice-ufrag:([^\r\n]+)/m);
    const pwdMatch = sdp.match(/^a=ice-pwd:([^\r\n]+)/m);
    const ufragLen = ufragMatch ? ufragMatch[1].trim().length : 0;
    const pwdLen = pwdMatch ? pwdMatch[1].trim().length : 0;
    const bundleMatch = sdp.match(/^a=group:BUNDLE\s+([^\r\n]+)/m);
    const bundleMids = bundleMatch ? bundleMatch[1].trim() : '';
    const isSdpartaMids = /sdparta_/i.test(bundleMids);
    const isNamedMids = /\b(audio|video)\b/i.test(bundleMids);
    const hasBracedGuidMsid = /a=msid:\{[0-9a-f-]{36}\}/i.test(sdp);

    const hasAv1 = /a=rtpmap:\d+\s+AV1\//i.test(sdp);
    const hasHevc = /a=rtpmap:\d+\s+(H265|HEVC)\//i.test(sdp);
    const hasVp9 = /a=rtpmap:\d+\s+VP9\//i.test(sdp);
    const hasVp9P2 = /profile-id=2/i.test(sdp);
    const hasVp8 = /a=rtpmap:\d+\s+VP8\//i.test(sdp);
    const hasH264 = /a=rtpmap:\d+\s+H264\//i.test(sdp);
    const hasFlexfec = /a=rtpmap:\d+\s+flexfec/i.test(sdp);

    const h264Profiles = [];
    const re = /profile-level-id=([0-9a-fA-F]{6})/g;
    let pm;
    while ((pm = re.exec(sdp)) !== null && h264Profiles.length < 6) {
      const up = pm[1].toUpperCase();
      if (!h264Profiles.includes(up)) h264Profiles.push(up);
    }
    const primaryH264 = h264Profiles[0] || '';
    const hasAppleHighProfile = h264Profiles.some((p) => p.startsWith('640C') || p.startsWith('6400'));
    const opusStereo = /stereo=1/i.test(sdp);
    const opusFec = /useinbandfec=1/i.test(sdp);
    const extmapCount = (sdp.match(/^a=extmap:/gm) || []).length;

    let browserEngineClue = 'WebRTC Standard';
    let browserFamily = 'unknown';
    if (hasArdams) {
      browserEngineClue = 'Native App (libwebrtc ARDAMS)';
      browserFamily = 'native-app';
    } else if (hasSdparta || isSdpartaMids || hasBracedGuidMsid || (ufragLen === 8 && pwdLen === 32)) {
      browserEngineClue = sdpartaVerMatch
        ? `Firefox / Gecko (SDPARTA v${sdpartaVerMatch[1]})`
        : 'Firefox / Gecko (SDPARTA)';
      browserFamily = 'firefox';
    } else if (hasHevc || (hasAppleHighProfile && !hasAv1 && hasVideoOrientationExt && !hasPlayoutDelay)) {
      browserEngineClue = hasVideoOrientationExt
        ? 'Apple WebKit / Safari (iOS / iPadOS)'
        : 'Apple WebKit / Safari (macOS)';
      browserFamily = 'safari';
    } else if ((hasAv1 || hasVp9) && hasTransportCc && hasWmsSemantic) {
      browserEngineClue = hasVideoOrientationExt
        ? 'Chromium (Chrome / Edge / Brave)'
        : 'Chromium Desktop (Chrome / Edge)';
      browserFamily = 'chromium';
    } else if (hasH264 && !hasVp9 && !hasAv1 && hasVideoOrientationExt) {
      browserEngineClue = 'iOS Safari / WebKit';
      browserFamily = 'safari';
    } else if (!hasTrickle && !hasTransportCc && (isNamedMids || ufragLen > 12)) {
      browserEngineClue = 'Custom WebRTC Stack (Pion / aiortc)';
      browserFamily = 'custom';
    }

    return {
      browserEngineClue,
      browserFamily,
      sdpartaVersion: sdpartaVerMatch ? sdpartaVerMatch[1] : '',
      hasVideoOrientationExt,
      hasArdams,
      hasSdparta,
      hasDependencyDescriptor,
      hasPlayoutDelay,
      hasAbsCaptureTime,
      hasTrickle,
      hasHevc,
      hasAv1,
      hasVp9,
      hasFlexfec,
      hasAppleHighProfile,
      hasBracedGuidMsid,
      originIsLocalLoopback,
      ufragLen,
      pwdLen,
      extmapCount,
      opusStereo,
      opusFec,
      h264Profile: primaryH264,
      h264ProfileDecoded: decodeH264ProfileLevel(primaryH264),
      h264Profiles,
      advertisedCodecs: [
        hasAv1 ? 'AV1' : '',
        hasHevc ? 'H265' : '',
        hasVp9 ? (hasVp9P2 ? 'VP9-P2' : 'VP9') : '',
        hasVp8 ? 'VP8' : '',
        hasH264 ? 'H264' : ''
      ].filter(Boolean)
    };
  }

  function gcd(a, b) {
    let x = Math.abs(Math.round(a)), y = Math.abs(Math.round(b));
    while (y) { const t = y; y = x % y; x = t; }
    return x || 1;
  }

  function aspectLabel(w, h) {
    if (!w || !h) return '';
    const r = w / h;
    const known = [
      [16 / 9, '16:9'], [9 / 16, '9:16'], [4 / 3, '4:3'], [3 / 4, '3:4'],
      [16 / 10, '16:10'], [10 / 16, '10:16'], [1, '1:1'],
      [19.5 / 9, '19.5:9'], [9 / 19.5, '9:19.5'], [20 / 9, '20:9'], [9 / 20, '9:20']
    ];
    for (const [val, lbl] of known) if (Math.abs(r - val) < 0.04) return lbl;
    const d = gcd(w, h);
    return `${Math.round(w / d)}:${Math.round(h / d)}`;
  }

  function computeDeviceVerdict(state, media) {
    const sdp = media?.sdpFingerprint || {};
    const vid = media?.video || null;
    const evidence = [];
    let mobileScore = 0;
    let desktopScore = 0;
    const osScores = { 'iOS / iPadOS': 0, Android: 0, Windows: 0, macOS: 0, 'Linux / ChromeOS': 0 };

    if (sdp.hasArdams) { mobileScore += 48; osScores.Android += 24; osScores['iOS / iPadOS'] += 24; evidence.push('ARDAMS native'); }
    if (sdp.hasSdparta) { desktopScore += 22; osScores.Windows += 16; osScores['Linux / ChromeOS'] += 14; osScores.macOS += 10; evidence.push(sdp.sdpartaVersion ? `SDPARTA v${sdp.sdpartaVersion}` : 'Firefox SDPARTA'); }
    if (sdp.hasVideoOrientationExt) { mobileScore += 22; osScores.Android += 14; osScores['iOS / iPadOS'] += 14; evidence.push('3GPP CVO'); }
    if (sdp.hasHevc) { osScores['iOS / iPadOS'] += 28; osScores.macOS += 24; evidence.push('HEVC/H.265'); }
    if (sdp.hasAppleHighProfile && sdp.browserFamily === 'safari') { osScores['iOS / iPadOS'] += 22; osScores.macOS += 18; evidence.push('VideoToolbox'); }
    if (sdp.browserFamily === 'safari') {
      if (sdp.hasVideoOrientationExt || (vid && vid.height > vid.width)) { mobileScore += 38; osScores['iOS / iPadOS'] += 38; }
      else { desktopScore += 18; osScores.macOS += 34; }
      evidence.push('WebKit SDP');
    } else if (sdp.browserFamily === 'chromium') {
      if (sdp.hasAv1) { desktopScore += 18; osScores.Windows += 14; osScores['Linux / ChromeOS'] += 10; evidence.push('AV1 Codec'); }
      if (!sdp.hasVideoOrientationExt && !sdp.hasArdams) { desktopScore += 16; osScores.Windows += 12; osScores.macOS += 6; }
    } else if (sdp.browserFamily === 'custom') {
      desktopScore += 30; osScores['Linux / ChromeOS'] += 25; evidence.push('Custom stack');
    }

    if (vid && vid.width > 0 && vid.height > 0) {
      const ar = aspectLabel(vid.width, vid.height);
      if (vid.height > vid.width) { mobileScore += 42; osScores.Android += 16; osScores['iOS / iPadOS'] += 16; evidence.push(`Portrait ${ar}`); }
      else if (ar === '16:10' && sdp.browserFamily === 'safari') { desktopScore += 28; osScores.macOS += 26; evidence.push('MacBook 16:10'); }
      else if (vid.width >= 1280 && vid.height >= 720 && vid.width > vid.height) { desktopScore += 26; osScores.Windows += 12; osScores.macOS += 10; evidence.push(`Landscape ${ar}`); }
    }
    if (state.subnetHint) {
      evidence.push(state.subnetHint);
      if (/iOS/i.test(state.subnetHint)) { mobileScore += 30; osScores['iOS / iPadOS'] += 45; }
      else if (/Android/i.test(state.subnetHint)) { mobileScore += 30; osScores.Android += 45; }
      else if (/macOS/i.test(state.subnetHint)) { desktopScore += 25; osScores.macOS += 40; }
      else if (/VirtualBox|Docker/i.test(state.subnetHint)) { desktopScore += 30; osScores['Linux / ChromeOS'] += 25; }
    }

    let virtualCamScore = 0;
    const vcamReasons = [];
    if (vid && vid.width > 0 && vid.height > 0) {
      if (vid.width >= 1920 && vid.height >= 1080) { virtualCamScore += 28; vcamReasons.push('Full HD 1080p+'); }
      if (typeof vid.fps === 'number' && vid.fps >= 55) { virtualCamScore += 38; vcamReasons.push('60fps feed'); }
      else if (typeof vid.fps === 'number' && vid.fps >= 29 && vid.fps <= 31 && vid.width >= 1920) { virtualCamScore += 18; vcamReasons.push('Locked 30fps@1080p'); }
      if (vid.jitterMs !== null && vid.jitterMs <= 4 && vid.width >= 1280) { virtualCamScore += 18; vcamReasons.push('Ultra-low jitter'); }
      if (typeof vid.bitrateKbps === 'number' && vid.bitrateKbps >= 2200) { virtualCamScore += 16; vcamReasons.push(`${vid.bitrateKbps} kbps`); }
      if (typeof vid.fpsVariance === 'number' && vid.fpsVariance < 0.8 && (vid.sampleCount || 0) >= 4) { virtualCamScore += 15; vcamReasons.push('Constant cadence'); }
      if (sdp.hasArdams) virtualCamScore = Math.max(0, virtualCamScore - 35);
      if (vid.height > vid.width) virtualCamScore = Math.max(0, virtualCamScore - 20);
    }
    virtualCamScore = Math.max(0, Math.min(100, virtualCamScore));
    const virtualCamSuspected = virtualCamScore >= 60;
    if (virtualCamSuspected) { desktopScore += 20; evidence.push(`Virtual Cam (${virtualCamScore}%)`); }

    const isMobile = mobileScore > desktopScore;
    const confidence = Math.max(45, Math.min(97, 52 + Math.abs(mobileScore - desktopScore)));
    let platform = isMobile ? 'Phone / Mobile' : 'Laptop / PC';
    if (sdp.hasArdams) platform = 'Phone • Native App';
    else if (sdp.browserFamily === 'custom') platform = 'Custom / Bot Client';
    else if (sdp.browserFamily === 'safari') platform = isMobile ? 'iPhone • Safari' : 'Mac • Safari';
    else if (sdp.browserFamily === 'firefox') platform = isMobile ? 'Phone • Firefox' : 'PC • Firefox';
    else if (sdp.browserFamily === 'chromium') platform = isMobile ? 'Phone • Chrome' : 'PC • Chrome';

    const osEntries = Object.entries(osScores).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]);
    const osTotal = osEntries.reduce((acc, [, s]) => acc + s, 0);
    const osEstimate = osEntries.length && osTotal > 0
      ? {
          label: osEntries[0][0],
          confidence: Math.min(88, Math.max(35, Math.round((osEntries[0][1] / osTotal) * 100))),
          breakdown: osEntries.map(([name, val]) => ({ name, pct: Math.round((val / osTotal) * 100) }))
        }
      : { label: isMobile ? 'Mobile OS' : 'Desktop OS', confidence: 40, breakdown: [] };

    return {
      label: `${platform} (${confidence}%)`,
      platform,
      category: isMobile ? 'mobile' : 'desktop',
      confidence,
      mobileScore,
      desktopScore,
      virtualCamScore,
      virtualCamSuspected,
      virtualCamReasons: vcamReasons,
      subnetHint: state.subnetHint || '',
      osEstimate,
      evidence: evidence.slice(0, 6)
    };
  }

  async function inspectMediaStats(pc) {
    const state = ensurePcState(pc);
    if (state.closedNotified || pc.signalingState === 'closed') {
      stopMediaMonitor(state);
      return;
    }
    try {
      const stats = await pc.getStats();
      let videoRtp = null;
      let audioRtp = null;
      let selectedPairId = null;
      let transportReport = null;

      stats.forEach((report) => {
        if (report.type === 'transport') {
          if (report.selectedCandidatePairId) selectedPairId = report.selectedCandidatePairId;
          transportReport = report;
        } else if (report.type === 'inbound-rtp') {
          if (report.kind === 'video') {
            if (!videoRtp || (report.bytesReceived || 0) > (videoRtp.bytesReceived || 0)) videoRtp = report;
          } else if (report.kind === 'audio') {
            if (!audioRtp || (report.bytesReceived || 0) > (audioRtp.bytesReceived || 0)) audioRtp = report;
          }
        } else if (report.type === 'remote-inbound-rtp' && typeof report.roundTripTime === 'number' && report.roundTripTime > 0) {
          recordRttSample(state, report.roundTripTime * 1000, 'rtcp');
        }
      });

      // Continuously harvest STUN consent RTT + cumulative mean + ICE topology
      const activePair = selectedPairId ? stats.get(selectedPairId) : null;
      if (activePair) {
        if (typeof activePair.currentRoundTripTime === 'number' && activePair.currentRoundTripTime > 0) {
          recordRttSample(state, activePair.currentRoundTripTime * 1000, 'stun');
        }
        if (typeof activePair.totalRoundTripTime === 'number' && activePair.responsesReceived > 0) {
          state.stunMeanRttMs = Math.round(((activePair.totalRoundTripTime / activePair.responsesReceived) * 1000) * 10) / 10;
        }
        const locCand = activePair.localCandidateId ? stats.get(activePair.localCandidateId) : null;
        const remCand = activePair.remoteCandidateId ? stats.get(activePair.remoteCandidateId) : null;
        state.lastIceTopology = {
          localType: locCand?.candidateType || '',
          remoteType: remCand?.candidateType || '',
          localProto: locCand?.protocol || '',
          remoteProto: remCand?.protocol || '',
          relayProto: locCand?.relayProtocol || '',
          networkType: locCand?.networkType || '',
          iceRole: transportReport?.iceRole || '',
          dtlsCipher: transportReport?.dtlsCipher || '',
          srtpCipher: transportReport?.srtpCipher || '',
          tlsVersion: transportReport?.tlsVersion || '',
          availOutKbps: typeof activePair.availableOutgoingBitrate === 'number' ? Math.round(activePair.availableOutgoingBitrate / 1000) : null,
          availInKbps: typeof activePair.availableIncomingBitrate === 'number' ? Math.round(activePair.availableIncomingBitrate / 1000) : null,
          responsesReceived: activePair.responsesReceived ?? null
        };
      }

      if (state.bestIp && state.minRttMs !== null) {
        emitRttUpdate(state, false);
      }

      if (!videoRtp && !audioRtp) return;
      state.sawMediaTrack = true;

      const media = {
        pcId: state.pcId,
        ip: state.bestIp || null,
        rttMs: state.minRttMs,
        sdpFingerprint: state.sdpFingerprint || null,
        iceTopology: state.lastIceTopology || null
      };

      if (videoRtp) {
        const w = Number(videoRtp.frameWidth) || 0;
        const h = Number(videoRtp.frameHeight) || 0;
        const codecReport = videoRtp.codecId ? stats.get(videoRtp.codecId) : null;
        const codecMime = codecReport?.mimeType ? codecReport.mimeType.replace(/^video\//i, '') : '';

        let videoBitrateKbps = null;
        let calculatedFps = null;
        let avgQp = null;
        if (typeof videoRtp.bytesReceived === 'number' && typeof videoRtp.timestamp === 'number') {
          if (state.lastVideoBytes !== null && state.lastVideoTs !== null && videoRtp.timestamp > state.lastVideoTs) {
            const dtSec = (videoRtp.timestamp - state.lastVideoTs) / 1000;
            const dBytes = videoRtp.bytesReceived - state.lastVideoBytes;
            if (dtSec > 0.25 && dtSec < 30 && dBytes >= 0) {
              videoBitrateKbps = Math.round((dBytes * 8) / dtSec / 1000);
            }
            if (typeof videoRtp.framesDecoded === 'number' && state.lastFramesDecoded !== null && dtSec > 0.25 && dtSec < 30 && videoRtp.framesDecoded >= state.lastFramesDecoded) {
              const df = videoRtp.framesDecoded - state.lastFramesDecoded;
              calculatedFps = Math.round(df / dtSec);
              if (typeof videoRtp.qpSum === 'number' && state.lastQpSum !== null && df > 0 && videoRtp.qpSum >= state.lastQpSum) {
                avgQp = Math.round(((videoRtp.qpSum - state.lastQpSum) / df) * 10) / 10;
              }
            }
          }
          state.lastVideoBytes = videoRtp.bytesReceived;
          state.lastVideoTs = videoRtp.timestamp;
          if (typeof videoRtp.framesDecoded === 'number') state.lastFramesDecoded = videoRtp.framesDecoded;
          if (typeof videoRtp.qpSum === 'number') state.lastQpSum = videoRtp.qpSum;
        }

        const reportedFps = typeof videoRtp.framesPerSecond === 'number' && videoRtp.framesPerSecond > 0
          ? Math.round(videoRtp.framesPerSecond)
          : calculatedFps;

        if (typeof reportedFps === 'number' && reportedFps > 0 && reportedFps <= 144) {
          state.fpsHistory.push(reportedFps);
          if (state.fpsHistory.length > MAX_FPS_HISTORY) state.fpsHistory.shift();
        }
        let fpsVariance = null;
        if (state.fpsHistory.length >= 3) {
          const fm = state.fpsHistory.reduce((a, b) => a + b, 0) / state.fpsHistory.length;
          fpsVariance = Math.round((state.fpsHistory.reduce((a, b) => a + (b - fm) ** 2, 0) / state.fpsHistory.length) * 100) / 100;
        }

        const ar = aspectLabel(w, h);
        const orientation = w > 0 && h > 0
          ? (h > w ? `Portrait (${ar})` : w > h ? `Landscape (${ar})` : 'Square (1:1)')
          : '';
        const bpp = w > 0 && h > 0 && reportedFps > 0 && videoBitrateKbps > 0
          ? Math.round(((videoBitrateKbps * 1000) / (w * h * reportedFps)) * 1000) / 1000
          : null;
        const pRecv = videoRtp.packetsReceived ?? 0;
        const pLost = Math.max(0, videoRtp.packetsLost ?? 0);
        const lossPct = pRecv + pLost > 0 ? Math.round((pLost / (pRecv + pLost)) * 1000) / 10 : 0;

        media.video = {
          width: w,
          height: h,
          aspectRatio: ar,
          streamMegapixels: w > 0 && h > 0 ? Number(((w * h) / 1000000).toFixed(2)) : null,
          orientation,
          fps: reportedFps,
          fpsVariance,
          sampleCount: state.fpsHistory.length,
          bitrateKbps: videoBitrateKbps,
          bpp,
          avgQp,
          codec: codecMime,
          localDecoderImpl: videoRtp.decoderImplementation || '',
          powerEfficient: typeof videoRtp.powerEfficientDecoder === 'boolean' ? videoRtp.powerEfficientDecoder : null,
          framesDecoded: videoRtp.framesDecoded ?? null,
          keyFramesDecoded: videoRtp.keyFramesDecoded ?? null,
          framesDropped: videoRtp.framesDropped ?? 0,
          freezeCount: videoRtp.freezeCount ?? 0,
          freezeDurationMs: typeof videoRtp.totalFreezesDuration === 'number' ? Math.round(videoRtp.totalFreezesDuration * 1000) : 0,
          packetsReceived: pRecv,
          packetsLost: pLost,
          lossPct,
          nackCount: videoRtp.nackCount ?? 0,
          pliCount: videoRtp.pliCount ?? 0,
          firCount: videoRtp.firCount ?? 0,
          jitterMs: typeof videoRtp.jitter === 'number' ? Math.round(videoRtp.jitter * 1000) : null,
          jitterBufferMs:
            typeof videoRtp.jitterBufferDelay === 'number' && videoRtp.jitterBufferEmittedCount > 0
              ? Math.round((videoRtp.jitterBufferDelay / videoRtp.jitterBufferEmittedCount) * 1000)
              : null
        };
      }

      if (audioRtp) {
        const codecReport = audioRtp.codecId ? stats.get(audioRtp.codecId) : null;
        const codecMime = codecReport?.mimeType ? codecReport.mimeType.replace(/^audio\//i, '') : '';
        let audioBitrateKbps = null;
        if (typeof audioRtp.bytesReceived === 'number' && typeof audioRtp.timestamp === 'number') {
          if (state.lastAudioBytes !== null && state.lastAudioTs !== null && audioRtp.timestamp > state.lastAudioTs) {
            const dtSec = (audioRtp.timestamp - state.lastAudioTs) / 1000;
            const dBytes = audioRtp.bytesReceived - state.lastAudioBytes;
            if (dtSec > 0.25 && dtSec < 30 && dBytes >= 0) {
              audioBitrateKbps = Math.round((dBytes * 8) / dtSec / 1000);
            }
          }
          state.lastAudioBytes = audioRtp.bytesReceived;
          state.lastAudioTs = audioRtp.timestamp;
        }

        let audioLevelPct = null;
        try {
          if (typeof pc.getReceivers === 'function') {
            for (const r of pc.getReceivers()) {
              if (r.track?.kind === 'audio' && typeof r.getSynchronizationSources === 'function') {
                const srcs = r.getSynchronizationSources();
                if (srcs?.length && typeof srcs[0].audioLevel === 'number') {
                  audioLevelPct = Math.round(srcs[0].audioLevel * 100);
                }
              }
            }
          }
        } catch (_) {}

        const pRecv = audioRtp.packetsReceived ?? 0;
        const pLost = Math.max(0, audioRtp.packetsLost ?? 0);
        const lossPct = pRecv + pLost > 0 ? Math.round((pLost / (pRecv + pLost)) * 1000) / 10 : 0;
        const jitMs = typeof audioRtp.jitter === 'number' ? Math.round(audioRtp.jitter * 1000) : null;
        const rttBase = state.minRttMs ?? 40;
        const rVal = Math.max(0, Math.min(93.2, 93.2 - rttBase * 0.04 - (jitMs ?? 4) * 0.35 - lossPct * 4.2));
        const mos = Math.max(1, Math.min(4.5, Math.round((1 + 0.035 * rVal + rVal * (rVal - 60) * (100 - rVal) * 7e-6) * 10) / 10));

        media.audio = {
          codec: codecMime ? `${codecMime}${codecReport?.clockRate ? ` ${Math.round(codecReport.clockRate / 1000)}kHz` : ''}` : '',
          channels: codecReport?.channels || null,
          bitrateKbps: audioBitrateKbps,
          audioLevelPct,
          speaking: typeof audioLevelPct === 'number' && audioLevelPct >= 8,
          packetsReceived: pRecv,
          packetsLost: pLost,
          lossPct,
          concealedSamples: audioRtp.concealedSamples ?? 0,
          concealmentEvents: audioRtp.concealmentEvents ?? 0,
          jitterMs: jitMs,
          mosEstimate: mos
        };
      }

      media.deviceVerdict = computeDeviceVerdict(state, media);
      postToExtension('PEER_MEDIA', media);
    } catch (_) {}
  }

  function startMediaMonitor(pc) {
    const state = ensurePcState(pc);
    if (state.closedNotified || state.mediaTimer) return;
    state.mediaInitTimer = setTimeout(() => {
      state.mediaInitTimer = null;
      inspectMediaStats(pc);
    }, 850);
    state.mediaTimer = setInterval(() => inspectMediaStats(pc), 1800);
  }

  async function inspectStats(pc) {
    const state = ensurePcState(pc);
    if (state.closedNotified || pc.signalingState === 'closed') return;
    hookIceTransportEvents(pc, state);
    readIceConfig(pc, state);
    try {
      const stats = await pc.getStats();
      let selectedPairId = null;
      let transportReport = null;

      stats.forEach((report) => {
        if (report.type === 'transport') {
          if (report.selectedCandidatePairId) selectedPairId = report.selectedCandidatePairId;
          transportReport = report;
        }
      });

      let activePair = selectedPairId ? stats.get(selectedPairId) : null;
      if (!activePair) {
        stats.forEach((report) => {
          if (report.type === 'candidate-pair' && (report.nominated || report.state === 'succeeded' || report.state === 'in-progress') && report.remoteCandidateId) {
            if (!activePair || report.nominated || (report.state === 'succeeded' && activePair.state !== 'succeeded')) {
              activePair = report;
            }
          }
        });
      }

      if (activePair && activePair.remoteCandidateId) {
        const local = activePair.localCandidateId ? stats.get(activePair.localCandidateId) : null;
        const remote = stats.get(activePair.remoteCandidateId);
        state.lastIceTopology = {
          localType: local?.candidateType || '',
          remoteType: remote?.candidateType || '',
          localProto: local?.protocol || '',
          remoteProto: remote?.protocol || '',
          relayProto: local?.relayProtocol || '',
          networkType: local?.networkType || '',
          iceRole: transportReport?.iceRole || '',
          dtlsCipher: transportReport?.dtlsCipher || '',
          srtpCipher: transportReport?.srtpCipher || '',
          tlsVersion: transportReport?.tlsVersion || '',
          availOutKbps: typeof activePair.availableOutgoingBitrate === 'number' ? Math.round(activePair.availableOutgoingBitrate / 1000) : null,
          availInKbps: typeof activePair.availableIncomingBitrate === 'number' ? Math.round(activePair.availableIncomingBitrate / 1000) : null,
          responsesReceived: activePair.responsesReceived ?? null
        };
        if (typeof activePair.totalRoundTripTime === 'number' && activePair.responsesReceived > 0) {
          state.stunMeanRttMs = Math.round(((activePair.totalRoundTripTime / activePair.responsesReceived) * 1000) * 10) / 10;
        }
        if (remote) {
          const ip = remote.address || remote.ip;
          const typ = (remote.candidateType || 'unknown').toLowerCase();
          const isNominated = Boolean(activePair.nominated || activePair.state === 'succeeded') && typ !== 'relay';
          const rttMs = typeof activePair.currentRoundTripTime === 'number' && activePair.currentRoundTripTime > 0
            ? activePair.currentRoundTripTime * 1000
            : null;
          emitCandidate(pc, ip, typ, remote.protocol, remote.port, isNominated, rttMs, { tcpType: remote.tcpType || '' });
        }
      }

      stats.forEach((report) => {
        if (report.type === 'remote-candidate') {
          const ip = report.address || report.ip;
          const typ = (report.candidateType || 'unknown').toLowerCase();
          emitCandidate(pc, ip, typ, report.protocol, report.port, false, null, { tcpType: report.tcpType || '' });
        }
      });
    } catch (_) {}
  }

  function attachPcListeners(pc) {
    const state = ensurePcState(pc);
    if (state.listenersAttached) return;
    state.listenersAttached = true;

    const handleState = () => {
      const ice = pc.iceConnectionState;
      const conn = pc.connectionState;
      if (ice === 'checking' || conn === 'connecting') {
        postToExtension('PEER_STATE', { pcId: state.pcId, phase: 'checking', hasMedia: hasActiveMediaTracks(pc, state) });
        inspectStats(pc);
        scheduleInspect(pc, 250);
        scheduleInspect(pc, 750);
        scheduleInspect(pc, 1500);
      } else if (ice === 'connected' || ice === 'completed' || conn === 'connected') {
        inspectStats(pc);
        scheduleInspect(pc, 450);
        scheduleInspect(pc, 1200);
        scheduleInspect(pc, 2400);
        startMediaMonitor(pc);
        const diagTimer = setTimeout(() => {
          if (!state.closedNotified && state.bestRank < 0 && !state.pendingRelay) {
            postToExtension('PEER_DIAGNOSTIC', {
              pcId: state.pcId,
              reason: state.relayPolicyOnly ? 'relay_policy_only' : state.sawMdns ? 'mdns_only' : 'no_public_candidate'
            });
          }
        }, 1600);
        state.timers.push(diagTimer);
        postToExtension('PEER_CONNECTED', { pcId: state.pcId, hasMedia: hasActiveMediaTracks(pc, state), relayPolicyOnly: state.relayPolicyOnly });
      } else if (!state.closedNotified && (ice === 'closed' || ice === 'failed' || conn === 'closed' || conn === 'failed')) {
        state.closedNotified = true;
        clearPcTimers(state);
        stopMediaMonitor(state);
        postToExtension('PEER_DISCONNECTED', { pcId: state.pcId, reason: conn || ice });
      }
    };

    pc.addEventListener('iceconnectionstatechange', handleState);
    pc.addEventListener('connectionstatechange', handleState);
    pc.addEventListener('track', () => {
      state.sawMediaTrack = true;
      hookIceTransportEvents(pc, state);
      inspectStats(pc);
      scheduleInspect(pc, 400);
      scheduleInspect(pc, 1100);
      startMediaMonitor(pc);
    });
  }

  const proto = OriginalRTCPeerConnection.prototype;

  if (typeof proto.setConfiguration === 'function') {
    const origSetCfg = proto.setConfiguration;
    proto.setConfiguration = function (cfg, ...rest) {
      try {
        readIceConfig(this, ensurePcState(this), cfg);
      } catch (_) {}
      return origSetCfg.apply(this, [cfg, ...rest]);
    };
  }

  if (typeof proto.addIceCandidate === 'function') {
    const origProtoAddIce = proto.addIceCandidate;
    proto.addIceCandidate = function (candidate, ...rest) {
      try {
        attachPcListeners(this);
        if (typeof candidate === 'string') {
          parseCandidateLine(this, candidate);
        } else if (candidate && typeof candidate === 'object') {
          if (candidate.candidate) {
            parseCandidateLine(this, candidate.candidate);
          } else if (candidate.address || candidate.ip) {
            emitCandidate(this, candidate.address || candidate.ip, candidate.type || 'unknown', candidate.protocol, candidate.port, false, null, { tcpType: candidate.tcpType || '' });
          }
        }
      } catch (_) {}
      return origProtoAddIce.apply(this, [candidate, ...rest]);
    };
  }

  if (typeof proto.setRemoteDescription === 'function') {
    const origProtoSetRemote = proto.setRemoteDescription;
    proto.setRemoteDescription = function (desc, ...rest) {
      try {
        attachPcListeners(this);
        if (desc && typeof desc.sdp === 'string' && desc.type !== 'rollback') {
          const state = ensurePcState(this);
          const ufrag = extractIceUfrag(desc.sdp);
          if (ufrag && state.lastUfrag && ufrag !== state.lastUfrag) {
            clearPcTimers(state);
            stopMediaMonitor(state);
            state.bestRank = -1;
            state.bestIp = '';
            state.seenIps.clear();
            state.publicAltIps.clear();
            state.seenRelayIps.clear();
            state.sawMdns = false;
            state.rttSamples = [];
            state.stunMeanRttMs = null;
            state.rtcpRttMs = null;
            state.minRttMs = null;
            state.lastEmittedRttMs = null;
            state.lastRttSummarySentAt = 0;
            state.lastVideoBytes = null;
            state.lastVideoTs = null;
            state.lastFramesDecoded = null;
            state.lastQpSum = null;
            state.fpsHistory = [];
            state.lastAudioBytes = null;
            state.lastAudioTs = null;
            state.tunnelScheme = '';
            postToExtension('PEER_CONNECTING', { pcId: state.pcId, reset: true, hasMedia: hasActiveMediaTracks(this, state) });
          }
          if (ufrag) state.lastUfrag = ufrag;
          state.sdpFingerprint = extractSdpFingerprint(desc.sdp);
          parseSdp(this, desc.sdp);
          scheduleInspect(this, 350);
          scheduleInspect(this, 1000);
          scheduleInspect(this, 2200);
        }
      } catch (_) {}
      return origProtoSetRemote.apply(this, [desc, ...rest]);
    };
  }

  if (typeof proto.close === 'function') {
    const origProtoClose = proto.close;
    proto.close = function (...args) {
      const state = pcStateMap.get(this);
      if (state && !state.closedNotified) {
        state.closedNotified = true;
        clearPcTimers(state);
        stopMediaMonitor(state);
        postToExtension('PEER_DISCONNECTED', { pcId: state.pcId, reason: 'closed' });
      }
      return origProtoClose.apply(this, args);
    };
  }

  function WrappedRTCPeerConnection(...args) {
    const pc = new OriginalRTCPeerConnection(...args);
    const state = ensurePcState(pc);
    readIceConfig(pc, state, args[0]);
    attachPcListeners(pc);
    postToExtension('PEER_CONNECTING', { pcId: state.pcId, reset: false, hasMedia: false, relayPolicyOnly: state.relayPolicyOnly });
    return pc;
  }

  WrappedRTCPeerConnection.prototype = OriginalRTCPeerConnection.prototype;
  Object.setPrototypeOf(WrappedRTCPeerConnection, OriginalRTCPeerConnection);
  try {
    Object.defineProperty(WrappedRTCPeerConnection, 'name', { value: 'RTCPeerConnection', configurable: true });
    Object.defineProperty(WrappedRTCPeerConnection, 'toString', {
      value: () => Function.prototype.toString.call(OriginalRTCPeerConnection),
      configurable: true
    });
  } catch (_) {}

  window.RTCPeerConnection = WrappedRTCPeerConnection;
  if (window.webkitRTCPeerConnection) window.webkitRTCPeerConnection = WrappedRTCPeerConnection;

  function emitHookReady() {
    rawPost({
      source: 'PEERPULSE_MAIN',
      type: 'HOOK_READY',
      payload: {
        frameId: FRAME_ID,
        isTop: window === window.top,
        host: window.location?.hostname || ''
      },
      nonce: bridgeNonce || undefined,
      timestamp: Date.now()
    });
  }

  window.addEventListener('message', (event) => {
    if (event.data?.source === 'PEERPULSE_CONTENT' && event.data?.type === 'PING_HOOK') {
      if (typeof event.data.nonce === 'string' && event.data.nonce) {
        bridgeNonce = event.data.nonce;
        flushOutbox();
      }
      emitHookReady();
    }
  });

  if (window === window.top) {
    window.addEventListener('pageshow', emitHookReady);
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', emitHookReady, { once: true });
    }
    emitHookReady();
  }
})();
