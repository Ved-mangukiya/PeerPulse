/*!
 * PeerPulse v4.0 - HiDPI Canvas Telemetry Charts & Gauges
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

import { MAX_RTT_FIBER_KM_PER_MS, ACCESS_BASE_RTT_MS } from './lib/geodesy.js';

function prepCanvas(canvas, fallbackW = 340, fallbackH = 110) {
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(120, Math.round(rect.width || fallbackW));
  const h = Math.max(48, Math.round(rect.height || fallbackH));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

export function drawRttSparklineChart(canvas, rttStats, accent = '#10B981', accentBright = '#34D399') {
  const env = prepCanvas(canvas, 340, 88);
  if (!env) return;
  const { ctx, w, h } = env;
  const samples = Array.isArray(rttStats?.sparkline) ? rttStats.sparkline.filter((v) => v > 0) : [];

  ctx.fillStyle = '#090D13';
  ctx.fillRect(0, 0, w, h);

  if (samples.length < 2) {
    ctx.font = '500 10.5px -apple-system, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'center';
    ctx.fillText('Collecting WebRTC RTT samples…', w / 2, h / 2 + 4);
    ctx.textAlign = 'left';
    return;
  }

  const padL = 34, padR = 10, padT = 12, padB = 18;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const yMin = Math.max(0, Math.floor(min * 0.85));
  const yMax = Math.max(yMin + 8, Math.ceil(max * 1.1));
  const xOf = (i) => padL + (i / (samples.length - 1)) * pw;
  const yOf = (v) => padT + ph - ((v - yMin) / (yMax - yMin)) * ph;

  // Gridlines
  ctx.strokeStyle = 'rgba(148,163,184,0.12)';
  ctx.lineWidth = 0.8;
  ctx.font = '500 9px ui-monospace, Consolas, monospace';
  ctx.fillStyle = '#64748B';
  for (const val of [yMin, (yMin + yMax) / 2, yMax]) {
    const y = yOf(val);
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.fillText(`${Math.round(val)}ms`, 3, y + 3);
  }

  // Median dashed line
  if (typeof rttStats.median === 'number') {
    const ym = yOf(rttStats.median);
    ctx.strokeStyle = 'rgba(245,158,11,0.5)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(padL, ym); ctx.lineTo(w - padR, ym); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Filled area
  const grad = ctx.createLinearGradient(0, padT, 0, padT + ph);
  grad.addColorStop(0, `${accent}44`);
  grad.addColorStop(1, `${accent}00`);
  ctx.beginPath();
  ctx.moveTo(xOf(0), padT + ph);
  samples.forEach((v, i) => ctx.lineTo(xOf(i), yOf(v)));
  ctx.lineTo(xOf(samples.length - 1), padT + ph);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  samples.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
  ctx.strokeStyle = accentBright;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Dots
  const minIdx = samples.indexOf(min);
  const maxIdx = samples.indexOf(max);
  ctx.fillStyle = '#34D399';
  ctx.beginPath(); ctx.arc(xOf(minIdx), yOf(min), 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath(); ctx.arc(xOf(maxIdx), yOf(max), 3, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 9px ui-monospace, Consolas, monospace';
  ctx.fillText(`min ${min}ms`, padL, h - 4);
  ctx.textAlign = 'right';
  ctx.fillText(`${samples.length} samples • max ${max}ms`, w - padR, h - 4);
  ctx.textAlign = 'left';
}

export function drawPhysicsConeChart(canvas, peer, accentBright = '#34D399') {
  const env = prepCanvas(canvas, 340, 108);
  if (!env) return;
  const { ctx, w, h } = env;

  ctx.fillStyle = '#090D13';
  ctx.fillRect(0, 0, w, h);

  const rtt = Number(peer?.effectiveRttMs ?? peer?.rttMs);
  const dist = Number(peer?.distanceKm);
  if (!Number.isFinite(rtt) || rtt <= 0) {
    ctx.font = '500 10.5px -apple-system, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'center';
    ctx.fillText('Speed-of-light cone activates once WebRTC RTT arrives', w / 2, h / 2 + 4);
    ctx.textAlign = 'left';
    return;
  }

  const maxRttAxis = Math.max(120, Math.ceil(rtt * 1.45 / 20) * 20);
  const maxDistAxis = Math.max(
    6000,
    Math.ceil(Math.max(dist || 0, maxRttAxis * MAX_RTT_FIBER_KM_PER_MS * 0.7) * 1.15 / 1000) * 1000
  );
  const padL = 42, padR = 12, padT = 10, padB = 20;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  const xOf = (r) => padL + (r / maxRttAxis) * pw;
  const yOf = (d) => padT + ph - (d / maxDistAxis) * ph;

  // Shaded IMPOSSIBLE region (above silica-fiber c line!)
  ctx.beginPath();
  ctx.moveTo(xOf(0), yOf(0));
  ctx.lineTo(xOf(maxRttAxis), yOf(Math.min(maxDistAxis, maxRttAxis * MAX_RTT_FIBER_KM_PER_MS)));
  ctx.lineTo(xOf(maxRttAxis), yOf(maxDistAxis));
  ctx.lineTo(xOf(0), yOf(maxDistAxis));
  ctx.closePath();
  ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
  ctx.fill();

  // Fiber limit line
  ctx.beginPath();
  ctx.moveTo(xOf(0), yOf(0));
  const fiberEndRtt = Math.min(maxRttAxis, maxDistAxis / MAX_RTT_FIBER_KM_PER_MS);
  ctx.lineTo(xOf(fiberEndRtt), yOf(fiberEndRtt * MAX_RTT_FIBER_KM_PER_MS));
  ctx.strokeStyle = '#EF4444';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.setLineDash([]);

  // Realistic routing line
  const profile = ACCESS_BASE_RTT_MS[peer?.accessTech] || ACCESS_BASE_RTT_MS.default;
  ctx.beginPath();
  ctx.moveTo(xOf(profile.min * 0.6), yOf(0));
  const realEndRtt = maxRttAxis;
  const realEndDist = Math.min(maxDistAxis, (Math.max(0, realEndRtt - profile.min * 0.6) * MAX_RTT_FIBER_KM_PER_MS) / profile.stretch);
  ctx.lineTo(xOf(realEndRtt), yOf(realEndDist));
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Axes
  ctx.strokeStyle = 'rgba(148,163,184,0.28)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ph); ctx.lineTo(w - padR, padT + ph);
  ctx.stroke();

  ctx.font = '500 8.5px ui-monospace, Consolas, monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(`${Math.round(maxDistAxis / 1000)}k km`, 4, padT + 7);
  ctx.fillText('0', 28, padT + ph);
  ctx.fillText('0 ms', padL, h - 5);
  ctx.textAlign = 'right';
  ctx.fillText(`${maxRttAxis} ms RTT`, w - padR, h - 5);
  ctx.fillStyle = '#FCA5A5';
  ctx.fillText('IMPOSSIBLE (> fiber c)', padL + 106, padT + 10);
  ctx.textAlign = 'left';

  // Peer point
  if (Number.isFinite(dist) && dist >= 0) {
    const px = xOf(Math.min(maxRttAxis, rtt));
    const py = yOf(Math.min(maxDistAxis, dist));
    const color = peer.physicsStatus === 'impossible' ? '#EF4444' : peer.physicsStatus === 'unlikely' ? '#F59E0B' : accentBright;
    ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fillStyle = `${color}33`; ctx.fill();
    ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = '#090D13'; ctx.lineWidth = 1.3; ctx.stroke();
  }
}

export function drawRiskGauge(canvas, score = 0) {
  const env = prepCanvas(canvas, 108, 64);
  if (!env) return;
  const { ctx, w, h } = env;
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const cx = w / 2, cy = h - 8, r = Math.min(w * 0.4, h - 18);

  // Track
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1E293B';
  ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, Math.PI * 2); ctx.stroke();

  // Fill
  const color = clamped >= 75 ? '#EF4444' : clamped >= 45 ? '#F59E0B' : clamped >= 20 ? '#60A5FA' : '#10B981';
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, Math.PI + (clamped / 100) * Math.PI);
  ctx.stroke();

  ctx.font = '800 15px ui-monospace, Consolas, monospace';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(clamped)}`, cx, cy - 10);
  ctx.font = '600 8px -apple-system, sans-serif';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('RISK / 100', cx, cy + 2);
  ctx.textAlign = 'left';
}

export function drawHorizontalBars(container, items, accent = '#10B981') {
  if (!container) return;
  container.replaceChildren();
  const list = Array.isArray(items) ? items : [];
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'bar-empty';
    empty.textContent = 'No data yet';
    container.appendChild(empty);
    return;
  }
  const maxPct = Math.max(10, ...list.map((it) => Number(it.pct) || 0));
  for (const it of list) {
    const row = document.createElement('div');
    row.className = 'bar-row';
    const lbl = document.createElement('span');
    lbl.className = 'bar-label';
    lbl.textContent = it.label || it.name || it.code || '-';
    lbl.title = lbl.textContent;
    const track = document.createElement('div');
    track.className = 'bar-track';
    const fill = document.createElement('div');
    fill.className = 'bar-fill';
    fill.style.width = `${Math.max(4, Math.min(100, ((Number(it.pct) || 0) / maxPct) * 100))}%`;
    if (accent) fill.style.background = it.color || accent;
    track.appendChild(fill);
    const val = document.createElement('span');
    val.className = 'bar-val';
    val.textContent = it.valueText ?? `${it.pct}%`;
    row.appendChild(lbl);
    row.appendChild(track);
    row.appendChild(val);
    container.appendChild(row);
  }
}
