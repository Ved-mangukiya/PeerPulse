/*!
 * PeerPulse v4.0 - Dual-Mode Interactive Radar Map & Aspect-Corrected OSM Controller
 * Copyright (c) 2026 Ved Mangukiya <vedmangukiya05@gmail.com>
 * GitHub: https://github.com/Ved-mangukiya
 * License: All Rights Reserved. Unauthorized copying, rebranding, or redistribution prohibited.
 */

import { WORLD_POLYGONS, REFERENCE_CITIES } from './lib/world-atlas.js';
import {
  isValidCoord,
  greatCircleArc,
  geodesicCircle,
  MAX_RTT_FIBER_KM_PER_MS
} from './lib/geodesy.js';
import { formatDistanceValue } from './lib/formatters.js';

const MAX_MERC_LAT = 81;

function clampLat(lat) {
  return Math.max(-MAX_MERC_LAT, Math.min(MAX_MERC_LAT, lat));
}

function latToMercY(lat) {
  const rad = (clampLat(lat) * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function mercYToLat(y) {
  return (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * (180 / Math.PI);
}

function wrapLonDelta(lon, centerLon) {
  let d = lon - centerLon;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

export function computeAspectCorrectedOsmUrl(lat, lon, peer) {
  const baseDeltaLat = peer?.signalClass === 'mobile'
    ? 0.9
    : peer?.signalClass === 'relay'
      ? 0.45
      : Math.min(1.8, Math.max(0.05, ((Number(peer?.clusterRadiusKm) || 15) * 1.8) / 111));
  const cosLat = Math.max(0.22, Math.cos((lat * Math.PI) / 180));
  const deltaLon = Math.min(6, (baseDeltaLat * 1.7) / cosLat);
  const minLon = Math.max(-180, lon - deltaLon).toFixed(5);
  const maxLon = Math.min(180, lon + deltaLon).toFixed(5);
  const minLat = Math.max(-85, lat - baseDeltaLat).toFixed(5);
  const maxLat = Math.min(85, lat + baseDeltaLat).toFixed(5);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${minLon}%2C${minLat}%2C${maxLon}%2C${maxLat}&layer=mapnik&marker=${lat.toFixed(6)}%2C${lon.toFixed(6)}`;
}

export class TacticalRadarMap {
  constructor(canvas, tooltipEl, onSelectProvider) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.tooltipEl = tooltipEl;
    this.onSelectProvider = onSelectProvider;

    this.centerLat = 20;
    this.centerLon = 0;
    this.zoom = 1.0; // 1.0 = full world width
    this.peer = null;
    this.accent = '#10B981';
    this.accentBright = '#34D399';
    this.distanceUnit = 'km';
    this.strictPrivacy = false;

    this.hitTargets = [];
    this.dragging = false;
    this.dragMoved = false;
    this.lastX = 0;
    this.lastY = 0;

    if (this.canvas) this._bindEvents();
  }

  setTheme(accent, accentBright) {
    this.accent = accent || '#10B981';
    this.accentBright = accentBright || '#34D399';
    this.render();
  }

  setOptions({ distanceUnit, strictPrivacy }) {
    if (distanceUnit) this.distanceUnit = distanceUnit;
    if (typeof strictPrivacy === 'boolean') this.strictPrivacy = strictPrivacy;
    this.render();
  }

  setPeer(peer, autoFit = false) {
    const changedPeer = !this.peer || this.peer.ip !== peer?.ip || this.peer.lookupId !== peer?.lookupId;
    this.peer = peer || null;
    if ((autoFit || changedPeer) && peer && isValidCoord(peer.lat, peer.lon)) {
      this.fitBounds();
    } else {
      this.render();
    }
  }

  fitBounds() {
    const p = this.peer;
    if (!p || !isValidCoord(p.lat, p.lon)) {
      this.centerLat = 20;
      this.centerLon = 0;
      this.zoom = 1.0;
      this.render();
      return;
    }

    const pts = [{ lat: p.lat, lon: p.lon }];
    if (p.selfCoords && isValidCoord(p.selfCoords.lat, p.selfCoords.lon) && p.distanceKm !== 0) {
      pts.push({ lat: p.selfCoords.lat, lon: p.selfCoords.lon });
    }
    if (Array.isArray(p.providerBreakdown)) {
      for (const b of p.providerBreakdown) {
        if (!b.isAnycastProbe && !b.isCentroid && isValidCoord(b.lat, b.lon)) {
          pts.push({ lat: b.lat, lon: b.lon });
        }
      }
    }
    if (isValidCoord(p.ptrPopLat, p.ptrPopLon)) {
      pts.push({ lat: p.ptrPopLat, lon: p.ptrPopLon });
    }

    if (pts.length === 1) {
      this.centerLat = p.lat;
      this.centerLon = p.lon;
      this.zoom = 6.5;
      this.render();
      return;
    }

    // Circular mean longitude handles antimeridian wrap cleanly
    let sumSin = 0, sumCos = 0;
    for (const pt of pts) {
      const r = (pt.lon * Math.PI) / 180;
      sumSin += Math.sin(r);
      sumCos += Math.cos(r);
    }
    this.centerLon = (Math.atan2(sumSin, sumCos) * 180) / Math.PI;

    let minDx = Infinity, maxDx = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const pt of pts) {
      const dx = wrapLonDelta(pt.lon, this.centerLon);
      const my = latToMercY(pt.lat);
      if (dx < minDx) minDx = dx;
      if (dx > maxDx) maxDx = dx;
      if (my < minY) minY = my;
      if (my > maxY) maxY = my;
    }
    this.centerLon = ((((this.centerLon + (minDx + maxDx) / 2) + 540) % 360) - 180);
    this.centerLat = clampLat(mercYToLat((minY + maxY) / 2));

    const lonSpan = Math.max(4, (maxDx - minDx) * 1.45);
    const ySpan = Math.max(0.08, (maxY - minY) * 1.65);
    const zoomLon = 360 / lonSpan;
    const zoomLat = (Math.PI * 1.3) / ySpan;
    this.zoom = Math.max(1.0, Math.min(22, Math.min(zoomLon, zoomLat)));
    this.render();
  }

  zoomBy(factor) {
    this.zoom = Math.max(1.0, Math.min(36, this.zoom * factor));
    this.render();
  }

  _project(lat, lon, w, h) {
    const scaleX = (w / 360) * this.zoom;
    const dLon = wrapLonDelta(lon, this.centerLon);
    const x = w / 2 + dLon * scaleX;
    const scaleY = (w / (2 * Math.PI)) * this.zoom;
    const y = h / 2 - (latToMercY(lat) - latToMercY(this.centerLat)) * scaleY;
    return [x, y];
  }

  _unproject(dx, dy, w) {
    const scaleX = (w / 360) * this.zoom;
    const scaleY = (w / (2 * Math.PI)) * this.zoom;
    const dLon = dx / scaleX;
    const newY = latToMercY(this.centerLat) - dy / scaleY;
    return {
      lon: ((((this.centerLon - dLon) + 540) % 360) - 180),
      lat: clampLat(mercYToLat(newY))
    };
  }

  _drawPath(ctx, pts, w, h, closed = false, maxJumpPx = 0) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    let prevX = null;
    for (let i = 0; i < pts.length; i++) {
      const [lon, lat] = Array.isArray(pts[i]) ? pts[i] : [pts[i].lon, pts[i].lat];
      const [x, y] = this._project(lat, lon, w, h);
      if (i === 0 || (maxJumpPx > 0 && prevX !== null && Math.abs(x - prevX) > maxJumpPx)) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      prevX = x;
    }
    if (closed) ctx.closePath();
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (this.dragging) {
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) this.dragMoved = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        const next = this._unproject(dx, -dy, rect.width || 360);
        this.centerLon = next.lon;
        this.centerLat = next.lat;
        this.render();
        return;
      }

      // Hover hit-testing
      const hit = this._findHit(mx, my);
      if (hit && this.tooltipEl) {
        this.canvas.style.cursor = hit.provider ? 'pointer' : 'grab';
        this.tooltipEl.textContent = hit.label;
        this.tooltipEl.style.display = 'block';
        this.tooltipEl.style.left = `${Math.min(rect.width - 150, Math.max(6, mx + 10))}px`;
        this.tooltipEl.style.top = `${Math.max(6, my - 26)}px`;
      } else {
        this.canvas.style.cursor = 'grab';
        if (this.tooltipEl) this.tooltipEl.style.display = 'none';
      }
    });

    const endDrag = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      try { this.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      if (!this.dragMoved && this.onSelectProvider) {
        const rect = this.canvas.getBoundingClientRect();
        const hit = this._findHit(e.clientX - rect.left, e.clientY - rect.top);
        if (hit?.provider) this.onSelectProvider(hit.provider);
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
    this.canvas.addEventListener('pointerleave', () => {
      if (this.tooltipEl) this.tooltipEl.style.display = 'none';
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomBy(e.deltaY < 0 ? 1.25 : 0.8);
    }, { passive: false });
  }

  _findHit(mx, my) {
    let best = null;
    let bestD = 12;
    for (let i = this.hitTargets.length - 1; i >= 0; i--) {
      const t = this.hitTargets[i];
      const d = Math.hypot(mx - t.x, my - t.y);
      if (d < bestD) { best = t; bestD = d; }
    }
    return best;
  }

  render() {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width || 360));
    const h = Math.max(120, Math.round(rect.height || 170));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.hitTargets = [];

    // 1. Deep Obsidian Ocean Background
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#070B11');
    bg.addColorStop(1, '#0B111A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2. Latitude / Longitude Graticule
    const step = this.zoom >= 10 ? 5 : this.zoom >= 4 ? 10 : this.zoom >= 2 ? 20 : 30;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 0.75;
    for (let lon = -180; lon <= 180; lon += step) {
      const [x] = this._project(0, lon, w, h);
      if (x >= -2 && x <= w + 2) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
    }
    for (let lat = -60; lat <= 75; lat += step) {
      const [, y] = this._project(lat, this.centerLon, w, h);
      if (y >= -2 && y <= h + 2) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    }

    // Equator hairline
    const [, eqY] = this._project(0, this.centerLon, w, h);
    if (eqY >= 0 && eqY <= h) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(0, eqY); ctx.lineTo(w, eqY); ctx.stroke();
      ctx.setLineDash([]);
    }

    // 3. Offline Vector Landmass Polygons
    ctx.fillStyle = '#151E2A';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 0.85;
    for (const poly of WORLD_POLYGONS) {
      // Draw shifted copies only if wrapping around date line
      for (const offset of [-360, 0, 360]) {
        const shifted = offset === 0 ? poly : poly.map(([lo, la]) => [lo + offset, la]);
        const [x0] = this._project(shifted[0][1], shifted[0][0], w, h);
        const rawDelta = Math.abs(shifted[0][0] - this.centerLon);
        if (offset !== 0 && rawDelta > 210) continue;
        this._drawPath(ctx, shifted, w, h, true, w * 0.65);
        ctx.fill();
        ctx.stroke();
        void x0;
      }
    }

    // 4. Subtle reference city labels
    if (this.zoom < 8) {
      ctx.font = '500 8.5px ui-monospace, Consolas, monospace';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
      for (const [code, lat, lon] of REFERENCE_CITIES) {
        const [x, y] = this._project(lat, lon, w, h);
        if (x > 10 && x < w - 24 && y > 10 && y < h - 8) {
          ctx.fillText(code, x + 3, y + 2);
        }
      }
    }

    const p = this.peer;
    if (!p || !isValidCoord(p.lat, p.lon) || this.strictPrivacy) {
      ctx.font = '600 10.5px -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(148,163,184,0.75)';
      ctx.textAlign = 'center';
      ctx.fillText(this.strictPrivacy ? 'Map pin hidden (Strict Privacy)' : 'Waiting for coordinates…', w / 2, h / 2);
      ctx.textAlign = 'left';
      return;
    }

    const [px, py] = this._project(p.lat, p.lon, w, h);
    const hasSelf = p.selfCoords && isValidCoord(p.selfCoords.lat, p.selfCoords.lon) && p.distanceKm !== 0;

    // 5. CBG Speed-of-Light Constraint Circle around user (physical fiber reach!)
    if (hasSelf && typeof p.effectiveRttMs === 'number' && p.effectiveRttMs > 0) {
      const maxKm = p.maxPhysicsKm || p.effectiveRttMs * MAX_RTT_FIBER_KM_PER_MS;
      if (maxKm > 40 && maxKm < 19000) {
        const ring = geodesicCircle(p.selfCoords.lat, p.selfCoords.lon, maxKm, 72);
        this._drawPath(ctx, ring, w, h, false, w * 0.55);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 6. Consensus Cluster Radius Ring (±km)
    const clusterKm = Math.max(8, Number(p.clusterRadiusKm) || 25);
    const cRing = geodesicCircle(p.lat, p.lon, clusterKm, 48);
    this._drawPath(ctx, cRing, w, h, true, w * 0.5);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.strokeStyle = this.accent;
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();

    // 7. Great-Circle Geodesic Arc from You -> Peer
    if (hasSelf) {
      const arc = greatCircleArc(p.selfCoords.lat, p.selfCoords.lon, p.lat, p.lon, 52);
      this._drawPath(ctx, arc, w, h, false, w * 0.55);
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Midpoint distance tag
      const mid = arc[Math.floor(arc.length / 2)];
      const [mx, my] = this._project(mid.lat, mid.lon, w, h);
      const label = `${formatDistanceValue(p.distanceKm, this.distanceUnit)}${p.bearingFromUser ? ` ${p.bearingFromUser}` : ''}`;
      if (label && mx > 24 && mx < w - 24 && my > 12 && my < h - 12) {
        ctx.font = '700 9px ui-monospace, Consolas, monospace';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(9, 13, 20, 0.88)';
        ctx.strokeStyle = 'rgba(96, 165, 250, 0.55)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.roundRect(mx - tw / 2 - 4, my - 8, tw + 8, 15, 4);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#BFDBFE';
        ctx.textAlign = 'center';
        ctx.fillText(label, mx, my + 2.5);
        ctx.textAlign = 'left';
      }

      // Draw User Self Pin
      const [sx, sy] = this._project(p.selfCoords.lat, p.selfCoords.lon, w, h);
      ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(96, 165, 250, 0.2)'; ctx.fill();
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#60A5FA'; ctx.fill();
      ctx.strokeStyle = '#E0F2FE'; ctx.lineWidth = 1.3; ctx.stroke();
      this.hitTargets.push({ x: sx, y: sy, label: `YOU • ${p.selfCoords.city || p.selfCoords.countryCode || 'Local'}` });
    }

    // 8. PTR PoP / Router Gateway Hub Pin
    if (isValidCoord(p.ptrPopLat, p.ptrPopLon)) {
      const [hx, hy] = this._project(p.ptrPopLat, p.ptrPopLon, w, h);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(hx, hy);
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
      ctx.setLineDash([2, 3]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#A78BFA'; ctx.lineWidth = 1.8; ctx.stroke();
      this.hitTargets.push({ x: hx, y: hy, label: `PTR PoP: ${p.ptrPopCode} (${p.ptrPopCity})` });
    }

    // 9. Individual GeoIP Provider Pins (click to pin!)
    if (Array.isArray(p.providerBreakdown)) {
      for (const b of p.providerBreakdown) {
        if (!isValidCoord(b.lat, b.lon)) continue;
        const [bx, by] = this._project(b.lat, b.lon, w, h);
        const isWinner = b.provider === p.provider;
        if (!b.inCluster && !b.isAnycastProbe) {
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(bx, by);
          ctx.strokeStyle = b.isPhysicsOutlier ? 'rgba(239, 68, 68, 0.35)' : 'rgba(245, 158, 11, 0.32)';
          ctx.setLineDash([2, 3]); ctx.lineWidth = 0.8; ctx.stroke(); ctx.setLineDash([]);
        }

        if (b.provider === 'ripe-ipmap') {
          // Diamond marker for active RIPE IPmap measurement
          ctx.beginPath();
          ctx.moveTo(bx, by - 4.5); ctx.lineTo(bx + 4.5, by); ctx.lineTo(bx, by + 4.5); ctx.lineTo(bx - 4.5, by);
          ctx.closePath();
          ctx.fillStyle = b.isAnycastProbe ? 'rgba(148,163,184,0.45)' : '#22D3EE';
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(bx, by, isWinner ? 4.2 : 3.0, 0, Math.PI * 2);
          ctx.fillStyle = b.isPhysicsOutlier
            ? '#EF4444'
            : b.isCentroid
              ? '#64748B'
              : b.inCluster
                ? this.accentBright
                : '#F59E0B';
          ctx.fill();
        }

        this.hitTargets.push({
          x: bx,
          y: by,
          provider: b,
          label: `${b.provider}: ${b.city}${b.distToMedianKm != null ? ` (${b.distToMedianKm}km off)` : ''}${b.isPhysicsOutlier ? ' [>c]' : ''}`
        });
      }
    }

    // 10. Primary Consensus Pin (pulsing reticle)
    ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2);
    ctx.strokeStyle = this.accent; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.4; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(px, py, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = this.accentBright; ctx.fill();
    ctx.strokeStyle = '#051510'; ctx.lineWidth = 1.6; ctx.stroke();

    // Minimal legend stamp inside bottom-left corner
    ctx.font = '600 8.5px ui-monospace, Consolas, monospace';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
    const legend = hasSelf && p.effectiveRttMs ? `ARC: Route  •  DASH: ${Math.round(p.maxPhysicsKm || 0).toLocaleString()}km c-bound` : `RADAR ${this.zoom.toFixed(1)}×  •  Click pin to lock`;
    ctx.fillText(legend, 8, h - 7);
  }
}
