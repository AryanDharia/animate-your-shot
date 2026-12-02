/**
 * js/engines/neon.js — STYLE 4: Neon Pulse Engine
 * Edge & contour-traced glowing neon outlines with smooth reveal,
 * animated electric pulses traveling along contours, and multiple neon palettes.
 */
(() => {
  'use strict';

  const PALETTES = {
    cyber: { primary: '#38bdf8', secondary: '#f472b6', core: '#e0f2fe', bgTop: '#050817', bgBot: '#02040a' },
    synthwave: { primary: '#fb7185', secondary: '#fbbf24', core: '#fff1f2', bgTop: '#120618', bgBot: '#040208' },
    matrix: { primary: '#34d399', secondary: '#22d3ee', core: '#ecfdf5', bgTop: '#03120e', bgBot: '#020605' },
    ultraviolet: { primary: '#a78bfa', secondary: '#60a5fa', core: '#f5f3ff', bgTop: '#0b071c', bgBot: '#03020a' }
  };

  let canvas = null;
  let ctx = null;
  let app = null;
  let cfg = {};
  let getCachedAnalysis = null;
  let reducedMotion = false;

  let viewW = 1280;
  let viewH = 800;
  let dpr = 1;
  let rafId = null;
  let isActive = false;
  let lastTime = 0;
  let elapsed = 0;

  let imgAspect = 1;
  let paths = [];         // Array of normalized [{ nx, ny }, ...] polylines
  let screenPaths = [];   // Mapped screen-space [{ x, y, cumLen }, ...] + totalLen
  let pulses = [];        // Traveling electric packets along paths
  let baseCanvas = null;  // Cached offscreen neon outline layer

  const pointer = { x: 0, y: 0, active: false };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function extractContours() {
    const analysis = getCachedAnalysis(300);
    if (!analysis) throw new Error('No image data');
    const { width: w, height: h, data } = analysis;

    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      const a = data[o + 3] / 255;
      lum[i] = ((0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255) * a;
    }

    // Mild 3x3 Gaussian blur to suppress sensor noise while preserving facial/object contours
    const smoothLum = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        smoothLum[idx] = (
          lum[idx - w - 1] + 2 * lum[idx - w] + lum[idx - w + 1] +
          2 * lum[idx - 1] + 4 * lum[idx] + 2 * lum[idx + 1] +
          lum[idx + w - 1] + 2 * lum[idx + w] + lum[idx + w + 1]
        ) / 16;
      }
    }

    // Sobel gradient magnitude
    const grad = new Float32Array(w * h);
    let gradSum = 0;
    let gradMax = 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const gx = -smoothLum[idx - w - 1] + smoothLum[idx - w + 1]
                   - 2 * smoothLum[idx - 1] + 2 * smoothLum[idx + 1]
                   - smoothLum[idx + w - 1] + smoothLum[idx + w + 1];
        const gy = -smoothLum[idx - w - 1] - 2 * smoothLum[idx - w] - smoothLum[idx - w + 1]
                   + smoothLum[idx + w - 1] + 2 * smoothLum[idx + w] + smoothLum[idx + w + 1];
        const g = Math.hypot(gx, gy);
        grad[idx] = g;
        gradSum += g;
        if (g > gradMax) gradMax = g;
      }
    }

    const density = clamp(cfg.density || 1.0, 0.5, 1.6);
    const meanGrad = gradSum / Math.max(1, w * h);
    const thresh = Math.max(0.08, Math.min(gradMax * 0.45, (meanGrad * 2.35) / density));

    const edgeMap = new Uint8Array(w * h);
    let minX = w, maxX = 0, minY = h, maxY = 0;
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const idx = y * w + x;
        if (grad[idx] >= thresh) {
          edgeMap[idx] = 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) {
      minX = 0; maxX = w - 1; minY = 0; maxY = h - 1;
    }
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    imgAspect = bw / bh;

    // Trace connected 8-neighbor contour polylines
    const visited = new Uint8Array(w * h);
    const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const traced = [];

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const startIdx = y * w + x;
        if (!edgeMap[startIdx] || visited[startIdx]) continue;

        const pts = [];
        let cx = x, cy = y;
        while (true) {
          const ci = cy * w + cx;
          visited[ci] = 1;
          pts.push({
            nx: ((cx - minX) / bw) * 2 - 1,
            ny: ((cy - minY) / bh) * 2 - 1
          });

          let nextX = -1, nextY = -1, bestG = -1;
          for (let d = 0; d < 8; d++) {
            const nx = cx + dirs[d][0];
            const ny = cy + dirs[d][1];
            if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
            const ni = ny * w + nx;
            if (edgeMap[ni] && !visited[ni] && grad[ni] > bestG) {
              bestG = grad[ni];
              nextX = nx;
              nextY = ny;
            }
          }
          if (nextX === -1 || pts.length > 260) break;
          cx = nextX;
          cy = nextY;
        }

        if (pts.length >= 5) {
          // Light 2-pixel subsampling for smooth curves
          const simp = [];
          for (let i = 0; i < pts.length; i += 2) simp.push(pts[i]);
          if (simp[simp.length - 1] !== pts[pts.length - 1]) simp.push(pts[pts.length - 1]);
          traced.push(simp);
        }
      }
    }

    traced.sort((a, b) => b.length - a.length);
    const maxPaths = clamp(Math.round(420 * density), 120, 750);
    paths = traced.slice(0, maxPaths);
    if (paths.length === 0) throw new Error('Insufficient contour detail');
  }

  function buildScreenPaths() {
    const maxW = viewW * 0.76;
    const maxH = viewH * 0.74;
    let drawW = maxH * imgAspect;
    let drawH = maxH;
    if (drawW > maxW) {
      drawW = maxW;
      drawH = drawW / Math.max(0.2, imgAspect);
    }
    const cx = viewW * 0.5;
    const cy = viewH * 0.48;

    screenPaths = paths.map((poly, idx) => {
      const pts = new Array(poly.length);
      let totalLen = 0;
      for (let i = 0; i < poly.length; i++) {
        const sx = cx + poly[i].nx * (drawW * 0.5);
        const sy = cy + poly[i].ny * (drawH * 0.5);
        if (i > 0) {
          totalLen += Math.hypot(sx - pts[i - 1].x, sy - pts[i - 1].y);
        }
        pts[i] = { x: sx, y: sy, cumLen: totalLen };
      }
      return { pts, totalLen, isSecondary: idx % 3 === 1 };
    });

    // Spawn traveling electric pulses along major contours
    const pulseCount = Math.min(75, Math.max(18, Math.floor(screenPaths.length * 0.35)));
    pulses = [];
    for (let i = 0; i < pulseCount; i++) {
      const pIdx = i % screenPaths.length;
      if (screenPaths[pIdx].totalLen < 12) continue;
      pulses.push({
        pathIdx: pIdx,
        offset: Math.random(),
        speed: 0.18 + Math.random() * 0.36,
        len: 0.08 + Math.random() * 0.14
      });
    }

    rebuildBaseLayer();
  }

  function rebuildBaseLayer() {
    if (!baseCanvas) baseCanvas = document.createElement('canvas');
    baseCanvas.width = Math.max(1, Math.floor(viewW * dpr));
    baseCanvas.height = Math.max(1, Math.floor(viewH * dpr));
    const bctx = baseCanvas.getContext('2d');
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.clearRect(0, 0, viewW, viewH);

    const pal = PALETTES[cfg.palette] || PALETTES.cyber;
    const glow = clamp(cfg.glow !== undefined ? cfg.glow : 1.0, 0.2, 1.8);

    bctx.lineCap = 'round';
    bctx.lineJoin = 'round';

    // Subtle outer glow pass (kept restrained so facial/object detail stays sharp)
    bctx.save();
    bctx.shadowBlur = 10 * glow;
    bctx.lineWidth = 1.8;
    for (let i = 0; i < screenPaths.length; i++) {
      const sp = screenPaths[i];
      const color = sp.isSecondary ? pal.secondary : pal.primary;
      bctx.strokeStyle = color;
      bctx.shadowColor = color;
      bctx.globalAlpha = 0.58;
      bctx.beginPath();
      for (let j = 0; j < sp.pts.length; j++) {
        const pt = sp.pts[j];
        if (j === 0) bctx.moveTo(pt.x, pt.y);
        else bctx.lineTo(pt.x, pt.y);
      }
      bctx.stroke();
    }
    bctx.restore();

    // Crisp inner neon core pass
    bctx.save();
    bctx.lineWidth = 1.05;
    bctx.strokeStyle = pal.core;
    bctx.globalAlpha = 0.52;
    for (let i = 0; i < screenPaths.length; i++) {
      const sp = screenPaths[i];
      bctx.beginPath();
      for (let j = 0; j < sp.pts.length; j++) {
        const pt = sp.pts[j];
        if (j === 0) bctx.moveTo(pt.x, pt.y);
        else bctx.lineTo(pt.x, pt.y);
      }
      bctx.stroke();
    }
    bctx.restore();
  }

  function samplePointAt(sp, u) {
    const targetDist = clamp(u, 0, 1) * sp.totalLen;
    const pts = sp.pts;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].cumLen >= targetDist) {
        const prev = pts[i - 1];
        const segLen = Math.max(0.001, pts[i].cumLen - prev.cumLen);
        const t = (targetDist - prev.cumLen) / segLen;
        return {
          x: prev.x + (pts[i].x - prev.x) * t,
          y: prev.y + (pts[i].y - prev.y) * t
        };
      }
    }
    return pts[pts.length - 1];
  }

  function resize() {
    if (!canvas || !ctx) return;
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    if (viewW <= 0 || viewH <= 0) return;
    dpr = window.AYS && window.AYS.getOptimalDPR
      ? window.AYS.getOptimalDPR()
      : Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.floor(viewW * dpr));
    canvas.height = Math.max(1, Math.floor(viewH * dpr));
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';
    if (paths.length) buildScreenPaths();
  }

  function frame(now) {
    if (!isActive) return;
    rafId = requestAnimationFrame(frame);

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const speedScale = reducedMotion ? 0.25 : (cfg.speed !== undefined ? cfg.speed : 1.0);
    elapsed += dt * speedScale;

    const pal = PALETTES[cfg.palette] || PALETTES.cyber;
    const glow = clamp(cfg.glow !== undefined ? cfg.glow : 1.0, 0.2, 1.8);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, pal.bgTop);
    bg.addColorStop(1, pal.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    // Smooth reveal progress (0 -> 1 over 2.2s)
    const reveal = clamp(elapsed / 2.2, 0, 1);
    const pulseBreath = 0.86 + 0.14 * Math.sin(elapsed * 2.1);

    if (baseCanvas) {
      ctx.save();
      ctx.globalAlpha = reveal * pulseBreath;
      ctx.drawImage(baseCanvas, 0, 0, viewW, viewH);
      ctx.restore();
    }

    // Animated electric pulses racing along contours
    if (reveal > 0.25) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      for (let i = 0; i < pulses.length; i++) {
        const pu = pulses[i];
        const sp = screenPaths[pu.pathIdx];
        if (!sp || sp.pts.length < 2) continue;

        const headU = (pu.offset + elapsed * pu.speed) % 1;
        const tailU = Math.max(0, headU - pu.len);
        const steps = 6;

        ctx.strokeStyle = sp.isSecondary ? pal.secondary : pal.primary;
        ctx.lineCap = 'round';

        // Fast 2-pass glow stroke (avoids expensive per-stroke shadowBlur)
        ctx.lineWidth = 4.6 * Math.min(1.4, Math.max(0.6, glow));
        ctx.globalAlpha = 0.24 * reveal;
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const u = tailU + ((headU - tailU) * s) / steps;
          const pt = samplePointAt(sp, u);
          if (s === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        ctx.lineWidth = 2.0;
        ctx.globalAlpha = 0.88 * reveal;
        ctx.stroke();

        // Bright electric spark head
        const head = samplePointAt(sp, headU);
        ctx.fillStyle = pal.core;
        ctx.globalAlpha = 0.95 * reveal;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle cursor electric highlight
      if (pointer.active) {
        const aura = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 90);
        aura.addColorStop(0, pal.primary + '33');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.fillRect(pointer.x - 90, pointer.y - 90, 180, 180);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  function onPointerMove(e) {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  }
  function onPointerLeave() { pointer.active = false; }
  function onBlur() { pointer.active = false; }

  function exportPng() {
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        if (app) app.showToast('Could not export neon snapshot');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.download = 'neon-pulse-portrait.png';
      a.href = url;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      if (app) app.showToast('Saved neon-pulse-portrait.png');
    }, 'image/png');
  }

  function cleanup() {
    isActive = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('blur', onBlur);
    paths = [];
    screenPaths = [];
    pulses = [];
    if (baseCanvas) {
      baseCanvas.width = 0;
      baseCanvas.height = 0;
      baseCanvas = null;
    }
  }

  window.AYS.StyleManager.registerEngine({
    id: 'neon',
    name: 'Neon Pulse',
    badge: 'Electric',
    description: 'Edge-traced neon contours with smooth reveal, glowing electric pulses racing along outlines & cyber palettes.',
    previewArt: '  ╔══✦══╗\n  ║ ◉ ◉ ║\n  ╚═⚡══╝',
    supportsAudio: false,
    supportsName: false,
    defaults: {
      palette: 'cyber',
      glow: 1.0,
      density: 1.0,
      speed: 1.0
    },
    controls: [
      {
        key: 'palette', label: 'Neon Palette', type: 'select',
        options: [
          { value: 'cyber', label: 'Cyber Cyan & Pink' },
          { value: 'synthwave', label: 'Synthwave Gold' },
          { value: 'matrix', label: 'Laser Emerald' },
          { value: 'ultraviolet', label: 'Ultraviolet' }
        ]
      },
      { key: 'glow', label: 'Glow Intensity', type: 'range', min: 0.3, max: 1.6, step: 0.1, format: (v) => Math.round(v * 100) + '%' },
      { key: 'density', label: 'Line Density', type: 'range', min: 0.6, max: 1.5, step: 0.1, format: (v) => Math.round(v * 100) + '%' },
      { key: 'speed', label: 'Pulse Speed', type: 'range', min: 0.4, max: 2.0, step: 0.1, format: (v) => v.toFixed(1) + '×' }
    ],
    mount(payload) {
      canvas = payload.canvas;
      ctx = canvas.getContext('2d', { alpha: false });
      app = payload.app;
      cfg = payload.config || {};
      getCachedAnalysis = payload.getCachedAnalysis;
      reducedMotion = Boolean(payload.reducedMotion);

      extractContours();
      isActive = true;
      elapsed = 0;
      lastTime = performance.now();
      pointer.active = false;

      resize();

      window.addEventListener('pointermove', onPointerMove);
      document.addEventListener('pointerleave', onPointerLeave);
      window.addEventListener('blur', onBlur);

      rafId = requestAnimationFrame(frame);
    },
    updateConfig(newCfg, key) {
      cfg = newCfg;
      if (key === 'density' || key === '__reset__') {
        extractContours();
        buildScreenPaths();
      } else if (key === 'palette' || key === 'glow') {
        rebuildBaseLayer();
      }
    },
    replay() {
      elapsed = 0;
    },
    pause() {
      isActive = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    resume() {
      if (!paths.length || isActive) return;
      isActive = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    exportPng,
    resize,
    cleanup
  });
})();
