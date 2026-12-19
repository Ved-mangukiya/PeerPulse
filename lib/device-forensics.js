/*!
 * PeerPulse - WebRTC SDP, Codec, OS, Browser & Virtual-Camera Forensic Analyzer
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

const H264_PROFILES = Object.freeze({
  '4200': 'Baseline (OpenH264 / Firefox)',
  '42e0': 'Constrained Baseline (WebRTC Std)',
  '4d00': 'Main Profile (HW / OBS)',
  '4d40': 'Main Profile (Encoder)',
  '58a0': 'Extended Profile',
  '6400': 'High Profile (HW / Desktop)',
  '640c': 'Constrained High (Apple VideoToolbox)',
  '6408': 'Progressive High'
});

export function decodeH264ProfileLevel(hex) {
  if (!hex || typeof hex !== 'string' || hex.length < 6) return '';
  const low = hex.toLowerCase();
  const profilePrefix = low.slice(0, 4);
  const levelDec = parseInt(low.slice(4, 6), 16);
  const levelStr = Number.isFinite(levelDec) && levelDec > 0 ? `L${(levelDec / 10).toFixed(1)}` : '';
  const name = H264_PROFILES[profilePrefix] || `Profile 0x${profilePrefix.toUpperCase()}`;
  return levelStr ? `${name} • ${levelStr}` : name;
}

export function extractSdpFingerprint(sdp) {
  if (!sdp || typeof sdp !== 'string') return null;

  const hasVideoOrientationExt = /urn:3gpp:video-orientation/i.test(sdp);
  const hasTransportCc = /transport-cc/i.test(sdp);
  const hasWmsSemantic = /a=msid-semantic:\s*WMS/i.test(sdp);
  const hasSdparta = /THIS_IS_SDPARTA/i.test(sdp);
  const sdpartaVerMatch = sdp.match(/THIS_IS_SDPARTA[- ]?(\d+(?:\.\d+)?)/i);
  const hasArdams = /a=msid:[^\r\n]*ARDAMS/i.test(sdp);
  const hasDependencyDescriptor = /dependency-descriptor/i.test(sdp);
  const hasPlayoutDelay = /playout-delay/i.test(sdp);
  const hasColorSpaceExt = /color-space/i.test(sdp);
  const hasAbsCaptureTime = /abs-capture-time/i.test(sdp);
  const hasAbsSendTime = /abs-send-time/i.test(sdp);
  const hasVideoTiming = /video-timing/i.test(sdp);
  const hasContentType = /video-content-type/i.test(sdp);
  const hasFrameMarking = /framemarking/i.test(sdp);
  const hasGoogOptions = /goog-|x-google-/i.test(sdp);
  const hasRenomination = /a=ice-options:[^\r\n]*renomination/i.test(sdp);
  const hasTrickle = /a=ice-options:[^\r\n]*trickle/i.test(sdp);

  const originMatch = sdp.match(/^o=([^\r\n]+)/m);
  const originLine = originMatch ? originMatch[1].trim() : '';
  const originIsLocalLoopback = /IN\s+IP4\s+127\.0\.0\.1/.test(originLine);
  const originIsZero = /IN\s+IP4\s+0\.0\.0\.0/.test(originLine);

  const ufragMatch = sdp.match(/^a=ice-ufrag:([^\r\n]+)/m);
  const pwdMatch = sdp.match(/^a=ice-pwd:([^\r\n]+)/m);
  const ufragLen = ufragMatch ? ufragMatch[1].trim().length : 0;
  const pwdLen = pwdMatch ? pwdMatch[1].trim().length : 0;

  const bundleMatch = sdp.match(/^a=group:BUNDLE\s+([^\r\n]+)/m);
  const bundleMids = bundleMatch ? bundleMatch[1].trim() : '';
  const isSdpartaMids = /sdparta_/i.test(bundleMids);
  const isNumericMids = /^\d+(?:\s+\d+)*$/.test(bundleMids);
  const isNamedMids = /\b(audio|video)\b/i.test(bundleMids);

  const hasAv1 = /a=rtpmap:\d+\s+AV1\//i.test(sdp);
  const hasHevc = /a=rtpmap:\d+\s+(H265|HEVC)\//i.test(sdp);
  const hasVp9 = /a=rtpmap:\d+\s+VP9\//i.test(sdp);
  const hasVp9Profile2 = /profile-id=2/i.test(sdp);
  const hasVp8 = /a=rtpmap:\d+\s+VP8\//i.test(sdp);
  const hasH264 = /a=rtpmap:\d+\s+H264\//i.test(sdp);
  const hasRed = /a=rtpmap:\d+\s+red\//i.test(sdp);
  const hasUlpfec = /a=rtpmap:\d+\s+ulpfec\//i.test(sdp);
  const hasFlexfec = /a=rtpmap:\d+\s+flexfec/i.test(sdp);

  const h264Profiles = [];
  const profileRegex = /profile-level-id=([0-9a-fA-F]{6})/g;
  let pm;
  while ((pm = profileRegex.exec(sdp)) !== null && h264Profiles.length < 6) {
    const up = pm[1].toUpperCase();
    if (!h264Profiles.includes(up)) h264Profiles.push(up);
  }
  const primaryH264 = h264Profiles[0] || '';
  const hasAppleHighProfile = h264Profiles.some((p) => p.startsWith('640C') || p.startsWith('6400'));
  const hasOpenH264Profile = h264Profiles.some((p) => p.startsWith('4200'));

  const extmapCount = (sdp.match(/^a=extmap:/gm) || []).length;
  const opusStereo = /stereo=1/i.test(sdp);
  const opusFec = /useinbandfec=1/i.test(sdp);
  const opusDtx = /usedtx=1/i.test(sdp);
  const hasBracedGuidMsid = /a=msid:\{[0-9a-f-]{36}\}/i.test(sdp);
  const setupMatch = sdp.match(/^a=setup:(\w+)/m);
  const dtlsSetup = setupMatch ? setupMatch[1].toLowerCase() : '';
  const hasFingerprint = /^a=fingerprint:sha-256\s+/im.test(sdp);

  const advertisedCodecs = [
    hasAv1 ? 'AV1' : '',
    hasHevc ? 'H265' : '',
    hasVp9 ? (hasVp9Profile2 ? 'VP9-P2' : 'VP9') : '',
    hasVp8 ? 'VP8' : '',
    hasH264 ? 'H264' : ''
  ].filter(Boolean);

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
    if (hasDependencyDescriptor || hasAbsCaptureTime || hasPlayoutDelay || originIsLocalLoopback) {
      browserEngineClue = hasVideoOrientationExt
        ? 'Chromium (Chrome / Edge / Brave)'
        : 'Chromium Desktop (Chrome / Edge)';
      browserFamily = 'chromium';
    } else {
      browserEngineClue = 'Chromium / Modern WebKit';
      browserFamily = 'chromium';
    }
  } else if (hasH264 && !hasVp9 && !hasAv1 && hasVideoOrientationExt) {
    browserEngineClue = 'iOS Safari / WebKit';
    browserFamily = 'safari';
  } else if (!hasTrickle && !hasTransportCc && (hasNamedMids || ufragLen > 12)) {
    browserEngineClue = 'Custom WebRTC Stack (Pion / aiortc / Bot)';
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
    hasColorSpaceExt,
    hasAbsCaptureTime,
    hasAbsSendTime,
    hasVideoTiming,
    hasContentType,
    hasFrameMarking,
    hasGoogOptions,
    hasRenomination,
    hasTrickle,
    hasHevc,
    hasAv1,
    hasVp9,
    hasRed,
    hasUlpfec,
    hasFlexfec,
    hasAppleHighProfile,
    hasOpenH264Profile,
    hasBracedGuidMsid,
    originIsLocalLoopback,
    originIsZero,
    ufragLen,
    pwdLen,
    bundleMids,
    isNumericMids,
    extmapCount,
    opusStereo,
    opusFec,
    opusDtx,
    dtlsSetup,
    hasFingerprint,
    h264Profile: primaryH264,
    h264ProfileDecoded: decodeH264ProfileLevel(primaryH264),
    h264Profiles,
    advertisedCodecs
  };
}

export function gcd(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function computeAspectRatioLabel(w, h) {
  if (!w || !h) return '';
  const ratio = w / h;
  const known = [
    [16 / 9, '16:9'],
    [9 / 16, '9:16'],
    [4 / 3, '4:3'],
    [3 / 4, '3:4'],
    [16 / 10, '16:10'],
    [10 / 16, '10:16'],
    [1, '1:1'],
    [19.5 / 9, '19.5:9'],
    [9 / 19.5, '9:19.5'],
    [20 / 9, '20:9'],
    [9 / 20, '9:20'],
    [21 / 9, '21:9']
  ];
  for (const [val, label] of known) {
    if (Math.abs(ratio - val) < 0.04) return label;
  }
  const d = gcd(w, h);
  return `${Math.round(w / d)}:${Math.round(h / d)}`;
}

/**
 * Computes normalized perceptual video quality (Bits-per-Pixel per frame) & audio MOS estimate.
 */
export function computeMediaQualityMetrics(media) {
  const v = media?.video;
  const a = media?.audio;
  let videoBpp = null;
  let videoQualityLabel = '';
  let videoLossPct = null;
  let audioLossPct = null;
  let audioMosEstimate = null;

  if (v && v.width > 0 && v.height > 0 && typeof v.fps === 'number' && v.fps > 0 && typeof v.bitrateKbps === 'number' && v.bitrateKbps > 0) {
    videoBpp = Math.round(((v.bitrateKbps * 1000) / (v.width * v.height * v.fps)) * 1000) / 1000;
    if (videoBpp >= 0.14) videoQualityLabel = 'Crisp / High';
    else if (videoBpp >= 0.08) videoQualityLabel = 'Good';
    else if (videoBpp >= 0.045) videoQualityLabel = 'Fair';
    else videoQualityLabel = 'Heavily Compressed';
  }

  if (v && typeof v.packetsLost === 'number' && typeof v.packetsReceived === 'number' && (v.packetsReceived + v.packetsLost) > 0) {
    videoLossPct = Math.round((Math.max(0, v.packetsLost) / (v.packetsReceived + Math.max(0, v.packetsLost))) * 1000) / 10;
  }
  if (a && typeof a.packetsLost === 'number' && typeof a.packetsReceived === 'number' && (a.packetsReceived + a.packetsLost) > 0) {
    audioLossPct = Math.round((Math.max(0, a.packetsLost) / (a.packetsReceived + Math.max(0, a.packetsLost))) * 1000) / 10;
  }

  // Simplified ITU-T G.107 E-model approximation for Opus voice MOS (1.0 to 4.5)
  const rtt = typeof media?.rttMs === 'number' ? media.rttMs : 40;
  const jit = typeof a?.jitterMs === 'number' ? a.jitterMs : 5;
  const loss = audioLossPct ?? 0;
  if (a) {
    const r = Math.max(0, Math.min(93.2, 93.2 - rtt * 0.04 - jit * 0.35 - loss * 4.2));
    const mos = 1 + 0.035 * r + r * (r - 60) * (100 - r) * 7e-6;
    audioMosEstimate = Math.max(1, Math.min(4.5, Math.round(mos * 10) / 10));
  }

  return { videoBpp, videoQualityLabel, videoLossPct, audioLossPct, audioMosEstimate };
}

/**
 * Full multi-factor OS, Browser, Device & Virtual-Cam scoring engine.
 */
export function computeDeviceVerdict(state = {}, media = {}) {
  const sdp = media?.sdpFingerprint || {};
  const vid = media?.video || null;
  const subnetHint = state?.subnetHint || '';
  const evidence = [];

  let mobileScore = 0;
  let desktopScore = 0;
  const osScores = {
    'iOS / iPadOS': 0,
    Android: 0,
    Windows: 0,
    macOS: 0,
    'Linux / ChromeOS': 0
  };

  if (sdp.hasArdams) {
    mobileScore += 48;
    osScores.Android += 24;
    osScores['iOS / iPadOS'] += 24;
    evidence.push('ARDAMS native msid');
  }
  if (sdp.hasSdparta) {
    desktopScore += 22;
    osScores.Windows += 16;
    osScores['Linux / ChromeOS'] += 14;
    osScores.macOS += 10;
    evidence.push(sdp.sdpartaVersion ? `SDPARTA v${sdp.sdpartaVersion}` : 'Firefox SDPARTA');
  }
  if (sdp.hasVideoOrientationExt) {
    mobileScore += 22;
    osScores.Android += 14;
    osScores['iOS / iPadOS'] += 14;
    evidence.push('3GPP CVO rotation ext');
  }
  if (sdp.hasHevc) {
    osScores['iOS / iPadOS'] += 28;
    osScores.macOS += 24;
    evidence.push('HEVC/H.265 codec');
  }
  if (sdp.hasAppleHighProfile && sdp.browserFamily === 'safari') {
    osScores['iOS / iPadOS'] += 22;
    osScores.macOS += 18;
    evidence.push('Apple VideoToolbox H.264');
  }
  if (sdp.browserFamily === 'safari') {
    if (sdp.hasVideoOrientationExt || (vid && vid.height > vid.width)) {
      mobileScore += 38;
      osScores['iOS / iPadOS'] += 38;
    } else {
      desktopScore += 18;
      osScores.macOS += 34;
    }
    evidence.push('WebKit SDP signature');
  } else if (sdp.browserFamily === 'chromium') {
    if (sdp.hasAv1) {
      desktopScore += 18;
      osScores.Windows += 14;
      osScores['Linux / ChromeOS'] += 10;
      evidence.push('AV1 codec advertised');
    }
    if (!sdp.hasVideoOrientationExt && !sdp.hasArdams) {
      desktopScore += 16;
      osScores.Windows += 12;
      osScores.macOS += 6;
    }
  } else if (sdp.browserFamily === 'custom') {
    desktopScore += 30;
    osScores['Linux / ChromeOS'] += 25;
    evidence.push('Custom WebRTC stack');
  }

  if (vid && vid.width > 0 && vid.height > 0) {
    const ar = computeAspectRatioLabel(vid.width, vid.height);
    if (vid.height > vid.width) {
      mobileScore += 42;
      osScores.Android += 16;
      osScores['iOS / iPadOS'] += 16;
      evidence.push(`Portrait ${vid.width}×${vid.height} (${ar})`);
    } else if (ar === '16:10' && sdp.browserFamily === 'safari') {
      desktopScore += 28;
      osScores.macOS += 26;
      evidence.push(`MacBook 16:10 (${vid.width}×${vid.height})`);
    } else if (vid.width >= 1280 && vid.height >= 720 && vid.width > vid.height) {
      desktopScore += 26;
      osScores.Windows += 12;
      osScores.macOS += 10;
      evidence.push(`Landscape ${vid.width}×${vid.height}`);
    }
  }

  if (subnetHint) {
    evidence.push(subnetHint);
    if (/iOS/i.test(subnetHint)) { mobileScore += 30; osScores['iOS / iPadOS'] += 45; }
    else if (/Android/i.test(subnetHint)) { mobileScore += 30; osScores.Android += 45; }
    else if (/macOS/i.test(subnetHint)) { desktopScore += 25; osScores.macOS += 40; }
    else if (/VirtualBox|Docker/i.test(subnetHint)) { desktopScore += 30; osScores['Linux / ChromeOS'] += 25; }
  }

  // Virtual camera / OBS / capture card forensic scoring (0-100)
  let virtualCamScore = 0;
  const vcamReasons = [];
  if (vid && vid.width > 0 && vid.height > 0) {
    if (vid.width >= 1920 && vid.height >= 1080) {
      virtualCamScore += 28;
      vcamReasons.push('Full HD 1080p+ feed');
    }
    if (typeof vid.fps === 'number' && vid.fps >= 55) {
      virtualCamScore += 38;
      vcamReasons.push('High 60fps stream (rare on raw webcam)');
    } else if (typeof vid.fps === 'number' && vid.fps >= 29 && vid.fps <= 31 && vid.width >= 1920) {
      virtualCamScore += 18;
      vcamReasons.push('Locked 30fps @ 1080p');
    }
    if (vid.jitterMs !== null && vid.jitterMs <= 4 && vid.width >= 1280) {
      virtualCamScore += 18;
      vcamReasons.push('Ultra-low jitter (buffered encoder)');
    }
    if (typeof vid.bitrateKbps === 'number' && vid.bitrateKbps >= 2200) {
      virtualCamScore += 16;
      vcamReasons.push(`High bitrate (${vid.bitrateKbps} kbps)`);
    }
    if (typeof vid.fpsVariance === 'number' && vid.fpsVariance < 0.8 && (vid.sampleCount || 0) >= 4) {
      virtualCamScore += 15;
      vcamReasons.push('Flat constant frame cadence');
    }
    if (sdp.hasArdams) virtualCamScore = Math.max(0, virtualCamScore - 35);
    if (vid.height > vid.width) virtualCamScore = Math.max(0, virtualCamScore - 20);
  }
  virtualCamScore = Math.max(0, Math.min(100, virtualCamScore));
  const virtualCamSuspected = virtualCamScore >= 60;
  if (virtualCamSuspected) {
    desktopScore += 20;
    evidence.push(`Virtual Cam / OBS (${virtualCamScore}%)`);
  }

  const isMobile = mobileScore > desktopScore;
  const rawDiff = Math.abs(mobileScore - desktopScore);
  const confidence = Math.max(45, Math.min(97, 52 + rawDiff));

  let platform = isMobile ? 'Phone / Mobile' : 'Laptop / PC';
  if (sdp.hasArdams) platform = 'Phone • Native App';
  else if (sdp.browserFamily === 'custom') platform = 'Custom / Bot Client';
  else if (sdp.browserFamily === 'safari') platform = isMobile ? 'iPhone • Safari' : 'Mac • Safari';
  else if (sdp.browserFamily === 'firefox') platform = isMobile ? 'Phone • Firefox' : 'PC • Firefox';
  else if (sdp.browserFamily === 'chromium') platform = isMobile ? 'Phone • Chrome' : 'PC • Chrome';

  // Pick top OS estimate with normalized shares
  const osEntries = Object.entries(osScores).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]);
  const osTotal = osEntries.reduce((acc, [, s]) => acc + s, 0);
  let osEstimate = { label: isMobile ? 'Mobile OS (Indeterminate)' : 'Desktop OS (Indeterminate)', confidence: 40, breakdown: [] };
  if (osEntries.length && osTotal > 0) {
    const top = osEntries[0];
    const conf = Math.min(88, Math.max(35, Math.round((top[1] / osTotal) * 100)));
    osEstimate = {
      label: top[0],
      confidence: conf,
      breakdown: osEntries.map(([name, val]) => ({
        name,
        pct: Math.round((val / osTotal) * 100)
      }))
    };
  }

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
    subnetHint,
    osEstimate,
    evidence: evidence.slice(0, 6)
  };
}
