/*!
 * PeerPulse - WebRTC Peer Locator (MAIN World Hook)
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
  const CANDIDATE_RANK = {
    srflx: 5,
    prflx: 4,
    host: 3,
    unknown: 2,
    sdp: 1,
    relay: 0
  };

  let bridgeNonce = '';

  function postToExtension(type, payload) {
    const message = {
      source: 'PEERPULSE_MAIN',
      type,
      payload,
      nonce: bridgeNonce || undefined,
      timestamp: Date.now()
    };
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

  function normalizeIP(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let ip = raw.trim().replace(/^\[|\]$/g, '');
    if (ip.includes('%')) {
      ip = ip.split('%')[0];
    }
    if (ip.toLowerCase().startsWith('::ffff:')) {
      ip = ip.slice(7);
    }
    return ip;
  }

  function isValidIPv4(ip) {
    const parts = ip.split('.');
    if (parts.length !== 4) return false;
    return parts.every((p) => {
      if (!/^\d{1,3}$/.test(p)) return false;
      const n = Number(p);
      return n >= 0 && n <= 255;
    });
  }

  function isValidIPv6(ip) {
    if (!ip || ip.length < 2 || ip.length > 45 || !ip.includes(':')) return false;
    if ((ip.match(/::/g) || []).length > 1) return false;
    const [left, right] = ip.split('::');
    const leftParts = left ? left.split(':') : [];
    const rightParts = right ? right.split(':') : [];
    const total = leftParts.length + rightParts.length;
    if (ip.includes('::') ? total >= 8 : total !== 8) return false;
    return [...leftParts, ...rightParts].every((p) => /^[0-9a-f]{1,4}$/i.test(p));
  }

  function isSpecialIPv6(ip) {
    const low = ip.toLowerCase();
    return (
      low === '::' ||
      low === '::1' ||
      /^fe[89ab][0-9a-f]:/.test(low) ||
      /^f[cd][0-9a-f]{2}:/.test(low) ||
      /^ff[0-9a-f]{2}:/.test(low) ||
      low.startsWith('2001:db8:') ||
      low.startsWith('64:ff9b:') ||
      low.startsWith('100::') ||
      low.startsWith('2001:0:') ||
      low.startsWith('2001::')
    );
  }

  function isPrivateOrReservedIP(raw) {
    const ip = normalizeIP(raw);
    if (!ip || ip.endsWith('.local')) return true;

    if (isValidIPv4(ip)) {
      const [a, b, c] = ip.split('.').map(Number);
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
      if (a === 198 && (b === 18 || b === 19)) return true;
      if (a === 198 && b === 51 && c === 100) return true;
      if (a === 203 && b === 0 && c === 113) return true;
      if (a >= 224) return true;
      return false;
    }

    if (isValidIPv6(ip)) {
      return isSpecialIPv6(ip);
    }

    return true;
  }

  // Direct/reflexive candidates always outrank TURN relay nodes even when nominated
  function computeRank(candidateType, ip, nominated) {
    const v4Bonus = isValidIPv4(ip) ? 1 : 0;
    if (candidateType === 'relay') {
      return nominated ? 2 : v4Bonus;
    }
    const base = nominated ? 7 : (CANDIDATE_RANK[candidateType] ?? CANDIDATE_RANK.unknown);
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
        sawMdns: false,
        sawMediaTrack: false,
        lastUfrag: null,
        closedNotified: false,
        listenersAttached: false,
        transportHooked: false,
        rttSamples: [],
        minRttMs: null,
        lastEmittedRttMs: null,
        sdpFingerprint: null,
        lastVideoBytes: null,
        lastVideoTs: null,
        lastFramesDecoded: null,
        lastAudioBytes: null,
        lastAudioTs: null,
        mediaTimer: null,
        timers: [],
        relayTimer: null,
        pendingRelay: null,
        subnetHint: ''
      };
      pcStateMap.set(pc, state);
    }
    return state;
  }

  function clearPcTimers(state) {
    while (state.timers.length) {
      clearTimeout(state.timers.pop());
    }
    if (state.relayTimer) {
      clearTimeout(state.relayTimer);
      state.relayTimer = null;
    }
    state.pendingRelay = null;
  }

  function stopMediaMonitor(state) {
    if (state.mediaTimer) {
      clearInterval(state.mediaTimer);
      state.mediaTimer = null;
    }
  }

  function scheduleInspect(pc, delayMs) {
    const state = ensurePcState(pc);
    if (state.closedNotified) return;
    const id = setTimeout(() => inspectStats(pc), delayMs);
    state.timers.push(id);
  }

  function recordRttSample(state, rawRttMs) {
    if (typeof rawRttMs !== 'number' || !Number.isFinite(rawRttMs) || rawRttMs <= 0) {
      return null;
    }
    const sample = Math.max(1, Math.round(rawRttMs));
    state.rttSamples.push(sample);
    state.minRttMs = state.minRttMs === null ? sample : Math.min(state.minRttMs, sample);
    return state.minRttMs;
  }

  function recordPrivateSubnetHint(state, ip) {
    if (!ip || typeof ip !== 'string') return;
    if (ip.startsWith('172.20.10.')) state.subnetHint = 'iOS Personal Hotspot (172.20.10.x)';
    else if (ip.startsWith('192.168.43.')) state.subnetHint = 'Android Hotspot (192.168.43.x)';
    else if (ip.startsWith('10.0.2.')) state.subnetHint = 'Android Emulator (10.0.2.x)';
    else if (ip.startsWith('192.168.56.')) state.subnetHint = 'VirtualBox VM (192.168.56.x)';
  }

  function hookIceTransportEvents(pc, state) {
    if (state.transportHooked) return;
    try {
      const transports = new Set();
      if (pc.sctp?.transport?.iceTransport) transports.add(pc.sctp.transport.iceTransport);
      if (typeof pc.getTransceivers === 'function') {
        for (const tr of pc.getTransceivers()) {
          if (tr?.sender?.transport?.iceTransport) transports.add(tr.sender.transport.iceTransport);
          if (tr?.receiver?.transport?.iceTransport) transports.add(tr.receiver.transport.iceTransport);
        }
      }
      if (!transports.size) return;
      state.transportHooked = true;
      for (const iceTr of transports) {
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

  function emitCandidate(pc, rawIp, candidateType = 'unknown', protocol = null, port = null, nominated = false, rttMs = null) {
    const normalized = normalizeIP(rawIp);
    const state = ensurePcState(pc);
    if (normalized && normalized.endsWith('.local')) {
      state.sawMdns = true;
      return;
    }
    if (!normalized) return;
    if (isPrivateOrReservedIP(normalized)) {
      recordPrivateSubnetHint(state, normalized);
      return;
    }

    const ip = normalized;
    const rank = computeRank(candidateType, ip, nominated);
    const key = `${ip}|${candidateType}|${nominated ? 1 : 0}`;
    const minRtt = recordRttSample(state, rttMs);

    // Wait briefly before emitting non-nominated TURN relay so direct candidates win first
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
              hasMedia: hasActiveMediaTracks(pc, state),
              rttOnly: false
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
    if (isSameWinner && !improvedMinRtt) return;

    state.bestRank = rank;
    state.bestIp = ip;
    state.seenIps.add(key);

    const effectiveRtt = minRtt !== null ? minRtt : state.minRttMs;
    if (effectiveRtt !== null) {
      state.lastEmittedRttMs = effectiveRtt;
    }

    if (nominated && candidateType !== 'relay' && state.rttSamples.length >= 3) {
      clearPcTimers(state);
    }

    if (isSameWinner && improvedMinRtt) {
      postToExtension('PEER_RTT', {
        pcId: state.pcId,
        ip,
        rttMs: effectiveRtt,
        rttSampleCount: state.rttSamples.length
      });
      return;
    }

    postToExtension('PEER_IP', {
      pcId: state.pcId,
      ip,
      candidateType,
      protocol: protocol ? String(protocol).toLowerCase() : null,
      port: port ? Number(port) : null,
      nominated: Boolean(nominated),
      rttMs: effectiveRtt,
      rttSampleCount: state.rttSamples.length,
      hasMedia: hasActiveMediaTracks(pc, state),
      rttOnly: false
    });
  }

  function parseCandidateLine(pc, line) {
    if (!line || typeof line !== 'string') return;
    const match = line.match(
      /candidate:\S+\s+\d+\s+(udp|tcp)\s+\d+\s+([^\s]+)\s+(\d+)\s+typ\s+(\w+)/i
    );
    if (!match) return;
    const [, protocol, ip, port, typ] = match;
    emitCandidate(pc, ip, typ.toLowerCase(), protocol, port, false);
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
        if (parts.length >= 3) {
          cLineIps.push(parts[2].split('/')[0]);
        }
      }
    }

    if (!hasCandidateLines) {
      for (const ip of cLineIps) {
        emitCandidate(pc, ip, 'sdp', 'sdp', null, false);
      }
    }
  }

  function extractSdpFingerprint(sdp) {
    if (!sdp || typeof sdp !== 'string') return null;
    const hasVideoOrientationExt = /urn:3gpp:video-orientation/i.test(sdp);
    const hasTransportCc = /transport-cc/i.test(sdp);
    const hasWmsSemantic = /a=msid-semantic:\s*WMS/i.test(sdp);
    const hasSdparta = /THIS_IS_SDPARTA/i.test(sdp);
    const hasArdams = /a=msid:[^\r\n]*ARDAMS/i.test(sdp);
    const hasDependencyDescriptor = /dependency-descriptor/i.test(sdp);
    const hasAv1 = /a=rtpmap:\d+\s+AV1\//i.test(sdp);
    const hasVp9 = /a=rtpmap:\d+\s+VP9\//i.test(sdp);
    const hasVp8 = /a=rtpmap:\d+\s+VP8\//i.test(sdp);
    const hasH264 = /a=rtpmap:\d+\s+H264\//i.test(sdp);
    const h264ProfileMatch = sdp.match(/profile-level-id=([0-9a-fA-F]{6})/);
    const opusStereo = /stereo=1/i.test(sdp);

    let browserEngineClue = 'WebRTC Standard';
    if (hasArdams) {
      browserEngineClue = 'Native Mobile App (libwebrtc ARDAMS)';
    } else if (hasSdparta || (!hasTransportCc && (hasVp8 || hasH264))) {
      browserEngineClue = 'Firefox / Gecko (SDPARTA)';
    } else if (hasH264 && !hasVp9 && !hasAv1 && hasVideoOrientationExt) {
      browserEngineClue = 'iOS Safari / WebKit (Mobile)';
    } else if ((hasAv1 || hasVp9) && hasTransportCc && hasWmsSemantic) {
      browserEngineClue = hasVideoOrientationExt
        ? 'Chromium (Mobile or Desktop)'
        : 'Chromium (Desktop)';
    }

    return {
      hasVideoOrientationExt,
      hasArdams,
      hasSdparta,
      hasDependencyDescriptor,
      opusStereo,
      h264Profile: h264ProfileMatch ? h264ProfileMatch[1].toUpperCase() : '',
      advertisedCodecs: [
        hasAv1 ? 'AV1' : '',
        hasVp9 ? 'VP9' : '',
        hasVp8 ? 'VP8' : '',
        hasH264 ? 'H264' : ''
      ].filter(Boolean),
      browserEngineClue
    };
  }

  function computeDeviceVerdict(state, media) {
    const sdp = media?.sdpFingerprint || {};
    const vid = media?.video || null;
    const evidence = [];
    let mobileScore = 0;
    let desktopScore = 0;

    if (sdp.hasArdams) {
      mobileScore += 45;
      evidence.push('ARDAMS msid');
    }
    if (sdp.hasSdparta) {
      desktopScore += 20;
      evidence.push('SDPARTA');
    }
    if (sdp.hasVideoOrientationExt) {
      mobileScore += 20;
      evidence.push('3GPP Orientation');
    }
    if (vid && vid.height > vid.width && vid.width > 0) {
      mobileScore += 40;
      evidence.push(`Portrait ${vid.width}×${vid.height}`);
    } else if (vid && vid.width >= 1280 && vid.height >= 720 && vid.width > vid.height) {
      desktopScore += 25;
      evidence.push(`Landscape ${vid.width}×${vid.height}`);
    }
    if (sdp.browserEngineClue?.includes('iOS Safari')) {
      mobileScore += 35;
      evidence.push('WebKit H.264');
    } else if (sdp.advertisedCodecs?.includes('AV1')) {
      desktopScore += 15;
      evidence.push('AV1 Codec');
    }
    if (state.subnetHint) {
      evidence.push(state.subnetHint);
      if (/iOS|Android/i.test(state.subnetHint)) mobileScore += 25;
    }

    const virtualCamSuspected = Boolean(
      vid &&
      vid.width >= 1920 &&
      vid.height >= 1080 &&
      typeof vid.fps === 'number' &&
      vid.fps >= 29 &&
      (vid.jitterMs === null || vid.jitterMs <= 5) &&
      !sdp.hasArdams
    );
    if (virtualCamSuspected) {
      desktopScore += 20;
      evidence.push('Virtual Cam Pattern');
    }

    const isMobile = mobileScore > desktopScore;
    const rawDiff = Math.abs(mobileScore - desktopScore);
    const confidence = Math.max(45, Math.min(96, 52 + rawDiff));
    let platform = isMobile ? 'Phone / Mobile' : 'Laptop / PC';
    if (sdp.hasArdams) platform = 'Phone • Mobile App';
    else if (sdp.browserEngineClue?.includes('iOS Safari')) platform = 'iPhone • Safari';
    else if (sdp.hasSdparta) platform = isMobile ? 'Phone • Firefox' : 'Laptop / PC • Firefox';
    else if (sdp.advertisedCodecs?.includes('AV1') || sdp.advertisedCodecs?.includes('VP9')) {
      platform = isMobile ? 'Phone • Chrome' : 'Laptop / PC • Chrome';
    }

    return {
      label: `${platform} (${confidence}%)`,
      platform,
      category: isMobile ? 'mobile' : 'desktop',
      confidence,
      virtualCamSuspected,
      subnetHint: state.subnetHint || '',
      evidence: evidence.slice(0, 5)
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
      let remoteRtpRttMs = null;

      stats.forEach((report) => {
        if (report.type === 'inbound-rtp') {
          if (report.kind === 'video') {
            if (!videoRtp || (report.bytesReceived || 0) > (videoRtp.bytesReceived || 0)) {
              videoRtp = report;
            }
          } else if (report.kind === 'audio') {
            if (!audioRtp || (report.bytesReceived || 0) > (audioRtp.bytesReceived || 0)) {
              audioRtp = report;
            }
          }
        } else if (
          report.type === 'remote-inbound-rtp' &&
          typeof report.roundTripTime === 'number' &&
          report.roundTripTime > 0
        ) {
          const ms = Math.round(report.roundTripTime * 1000);
          remoteRtpRttMs = remoteRtpRttMs === null ? ms : Math.min(remoteRtpRttMs, ms);
        }
      });

      if (remoteRtpRttMs !== null && state.bestIp) {
        const minRtt = recordRttSample(state, remoteRtpRttMs);
        if (minRtt !== null && (state.lastEmittedRttMs === null || minRtt < state.lastEmittedRttMs)) {
          state.lastEmittedRttMs = minRtt;
          postToExtension('PEER_RTT', {
            pcId: state.pcId,
            ip: state.bestIp,
            rttMs: minRtt,
            rttSampleCount: state.rttSamples.length
          });
        }
      }

      if (!videoRtp && !audioRtp) return;
      state.sawMediaTrack = true;

      const media = {
        pcId: state.pcId,
        ip: state.bestIp || null,
        sdpFingerprint: state.sdpFingerprint || null
      };

      if (videoRtp) {
        const w = Number(videoRtp.frameWidth) || 0;
        const h = Number(videoRtp.frameHeight) || 0;
        const codecReport = videoRtp.codecId ? stats.get(videoRtp.codecId) : null;
        const codecMime = codecReport?.mimeType ? codecReport.mimeType.replace(/^video\//i, '') : '';

        let videoBitrateKbps = null;
        let calculatedFps = null;
        if (typeof videoRtp.bytesReceived === 'number' && typeof videoRtp.timestamp === 'number') {
          if (state.lastVideoBytes !== null && state.lastVideoTs !== null && videoRtp.timestamp > state.lastVideoTs) {
            const dtSec = (videoRtp.timestamp - state.lastVideoTs) / 1000;
            const dBytes = videoRtp.bytesReceived - state.lastVideoBytes;
            if (dtSec > 0.2 && dBytes >= 0) {
              videoBitrateKbps = Math.round((dBytes * 8) / dtSec / 1000);
            }
            if (
              typeof videoRtp.framesDecoded === 'number' &&
              state.lastFramesDecoded !== null &&
              dtSec > 0.2 &&
              videoRtp.framesDecoded >= state.lastFramesDecoded
            ) {
              calculatedFps = Math.round((videoRtp.framesDecoded - state.lastFramesDecoded) / dtSec);
            }
          }
          state.lastVideoBytes = videoRtp.bytesReceived;
          state.lastVideoTs = videoRtp.timestamp;
          if (typeof videoRtp.framesDecoded === 'number') {
            state.lastFramesDecoded = videoRtp.framesDecoded;
          }
        }

        let orientation = '';
        if (w > 0 && h > 0) {
          orientation = h > w ? 'Portrait (Mobile / Phone Cam)' : w > h ? 'Landscape (Webcam / Desktop)' : 'Square';
        }

        const reportedFps =
          typeof videoRtp.framesPerSecond === 'number' && videoRtp.framesPerSecond > 0
            ? Math.round(videoRtp.framesPerSecond)
            : calculatedFps;

        media.video = {
          width: w,
          height: h,
          streamMegapixels: w > 0 && h > 0 ? Number(((w * h) / 1000000).toFixed(2)) : null,
          orientation,
          fps: reportedFps,
          bitrateKbps: videoBitrateKbps,
          codec: codecMime,
          decoderImpl: videoRtp.decoderImplementation || '',
          powerEfficient: typeof videoRtp.powerEfficientDecoder === 'boolean' ? videoRtp.powerEfficientDecoder : null,
          framesDecoded: videoRtp.framesDecoded ?? null,
          framesDropped: videoRtp.framesDropped ?? 0,
          freezeCount: videoRtp.freezeCount ?? 0,
          packetsLost: videoRtp.packetsLost ?? 0,
          jitterMs: typeof videoRtp.jitter === 'number' ? Math.round(videoRtp.jitter * 1000) : null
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
            if (dtSec > 0.2 && dBytes >= 0) {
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

        media.audio = {
          codec: codecMime ? `${codecMime}${codecReport?.clockRate ? ` ${Math.round(codecReport.clockRate / 1000)}kHz` : ''}` : '',
          channels: codecReport?.channels || null,
          bitrateKbps: audioBitrateKbps,
          audioLevelPct,
          packetsLost: audioRtp.packetsLost ?? 0,
          jitterMs: typeof audioRtp.jitter === 'number' ? Math.round(audioRtp.jitter * 1000) : null
        };
      }

      media.deviceVerdict = computeDeviceVerdict(state, media);
      postToExtension('PEER_MEDIA', media);
    } catch (_) {}
  }

  function startMediaMonitor(pc) {
    const state = ensurePcState(pc);
    if (state.closedNotified || state.mediaTimer) return;
    setTimeout(() => inspectMediaStats(pc), 900);
    state.mediaTimer = setInterval(() => inspectMediaStats(pc), 1800);
  }

  async function inspectStats(pc) {
    const state = ensurePcState(pc);
    if (state.closedNotified || pc.signalingState === 'closed') return;
    hookIceTransportEvents(pc, state);
    try {
      const stats = await pc.getStats();
      let selectedPairId = null;

      stats.forEach((report) => {
        if (report.type === 'transport' && report.selectedCandidatePairId) {
          selectedPairId = report.selectedCandidatePairId;
        }
      });

      let activePair = selectedPairId ? stats.get(selectedPairId) : null;
      if (!activePair) {
        stats.forEach((report) => {
          if (
            report.type === 'candidate-pair' &&
            (report.nominated || report.state === 'succeeded' || report.state === 'in-progress') &&
            report.remoteCandidateId
          ) {
            if (!activePair || report.nominated || (report.state === 'succeeded' && activePair.state !== 'succeeded')) {
              activePair = report;
            }
          }
        });
      }

      if (activePair && activePair.remoteCandidateId) {
        const remote = stats.get(activePair.remoteCandidateId);
        if (remote) {
          const ip = remote.address || remote.ip;
          const typ = (remote.candidateType || 'unknown').toLowerCase();
          const isNominated = Boolean(activePair.nominated || activePair.state === 'succeeded') && typ !== 'relay';
          const rttMs =
            typeof activePair.currentRoundTripTime === 'number' && activePair.currentRoundTripTime > 0
              ? Math.round(activePair.currentRoundTripTime * 1000)
              : null;
          emitCandidate(pc, ip, typ, remote.protocol, remote.port, isNominated, rttMs);
        }
      }

      stats.forEach((report) => {
        if (report.type === 'remote-candidate') {
          const ip = report.address || report.ip;
          const typ = (report.candidateType || 'unknown').toLowerCase();
          emitCandidate(pc, ip, typ, report.protocol, report.port, false);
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
        postToExtension('PEER_STATE', {
          pcId: state.pcId,
          phase: 'checking',
          hasMedia: hasActiveMediaTracks(pc, state)
        });
        inspectStats(pc);
        scheduleInspect(pc, 250);
        scheduleInspect(pc, 750);
        scheduleInspect(pc, 1500);
      } else if (ice === 'connected' || ice === 'completed' || conn === 'connected') {
        inspectStats(pc);
        scheduleInspect(pc, 500);
        scheduleInspect(pc, 1300);
        scheduleInspect(pc, 2400);
        startMediaMonitor(pc);
        const diagTimer = setTimeout(() => {
          if (!state.closedNotified && state.bestRank < 0 && !state.pendingRelay) {
            postToExtension('PEER_DIAGNOSTIC', {
              pcId: state.pcId,
              reason: state.sawMdns ? 'mdns_only' : 'no_public_candidate'
            });
          }
        }, 1600);
        state.timers.push(diagTimer);
        postToExtension('PEER_CONNECTED', {
          pcId: state.pcId,
          hasMedia: hasActiveMediaTracks(pc, state)
        });
      } else if (
        !state.closedNotified &&
        (ice === 'closed' || ice === 'failed' || conn === 'closed' || conn === 'failed')
      ) {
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
      inspectStats(pc);
      scheduleInspect(pc, 400);
      scheduleInspect(pc, 1100);
      startMediaMonitor(pc);
    });
  }

  const proto = OriginalRTCPeerConnection.prototype;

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
            emitCandidate(
              this,
              candidate.address || candidate.ip,
              candidate.type || 'unknown',
              candidate.protocol,
              candidate.port,
              false
            );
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
            state.sawMdns = false;
            state.rttSamples = [];
            state.minRttMs = null;
            state.lastEmittedRttMs = null;
            state.lastVideoBytes = null;
            state.lastVideoTs = null;
            state.lastFramesDecoded = null;
            state.lastAudioBytes = null;
            state.lastAudioTs = null;
            postToExtension('PEER_CONNECTING', {
              pcId: state.pcId,
              reset: true,
              hasMedia: hasActiveMediaTracks(this, state)
            });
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
    attachPcListeners(pc);
    postToExtension('PEER_CONNECTING', {
      pcId: state.pcId,
      reset: false,
      hasMedia: false
    });
    return pc;
  }

  WrappedRTCPeerConnection.prototype = OriginalRTCPeerConnection.prototype;
  Object.setPrototypeOf(WrappedRTCPeerConnection, OriginalRTCPeerConnection);
  try {
    Object.defineProperty(WrappedRTCPeerConnection, 'name', {
      value: 'RTCPeerConnection',
      configurable: true
    });
  } catch (_) {}

  window.RTCPeerConnection = WrappedRTCPeerConnection;
  if (window.webkitRTCPeerConnection) {
    window.webkitRTCPeerConnection = WrappedRTCPeerConnection;
  }

  function emitHookReady() {
    postToExtension('HOOK_READY', {
      frameId: FRAME_ID,
      isTop: window === window.top,
      host: window.location?.hostname || ''
    });
  }

  window.addEventListener('message', (event) => {
    if (event.data?.source === 'PEERPULSE_CONTENT' && event.data?.type === 'PING_HOOK') {
      if (typeof event.data.nonce === 'string' && event.data.nonce) {
        bridgeNonce = event.data.nonce;
      }
      emitHookReady();
    }
  });

  // Only top frame eagerly announces readiness; child frames announce on RTCPeerConnection or PING_HOOK
  if (window === window.top) {
    window.addEventListener('pageshow', emitHookReady);
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', emitHookReady, { once: true });
    }
    emitHookReady();
  }
})();
