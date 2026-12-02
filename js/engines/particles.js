/**
 * js/engines/particles.js — STYLE 3: Particle Universe Engine
 * Interactive cosmic particle portrait with cursor attraction/repulsion,
 * click-to-explode, smooth spring reassembly, quantized sprite caching, and palettes.
 */
(() => {
  'use strict';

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

  let samples = [];    // { nx, ny, r, g, b, lum, isEdge }
  let particles = [];  // { x, y, vx, vy, tx, ty, r, g, b, size, phaseIdx, lum }
  let stars = [];
  let bgCanvas = null;
  let imgAspect = 1;
  const spriteCache = new Map();
  const SPRITE_CAP = 512;

  // Precomputed 128-step sin/cos LUT to eliminate thousands of trig calls per frame
  const LUT_SIZE = 128;
  const SIN_LUT = new Float32Array(LUT_SIZE);
  const COS_LUT = new Float32Array(LUT_SIZE);
  for (let i = 0; i < LUT_SIZE; i++) {
    const a = (i / LUT_SIZE) * Math.PI * 2;
    SIN_LUT[i] = Math.sin(a);
    COS_LUT[i] = Math.cos(a);
  }

  const pointer = { x: 0, y: 0, active: false };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function getSprite(r, g, b) {
    const qr = r & 0xF8;
    const qg = g & 0xF8;
    const qb = b & 0xF8;
    const key = (qr << 16) | (qg << 8) | qb;
    let sp = spriteCache.get(key);
    if (sp) return sp;
    if (spriteCache.size >= SPRITE_CAP) return null;

    sp = document.createElement('canvas');
    sp.width = 24;
    sp.height = 24;
    const sctx = sp.getContext('2d');
    const grad = sctx.createRadialGradient(12, 12, 1, 12, 12, 12);
    grad.addColorStop(0, `rgba(255,255,255,0.95)`);
    grad.addColorStop(0.28, `rgba(${qr},${qg},${qb},0.92)`);
    grad.addColorStop(0.65, `rgba(${qr},${qg},${qb},0.22)`);
    grad.addColorStop(1, `rgba(${qr},${qg},${qb},0)`);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 24, 24);
    spriteCache.set(key, sp);
    return sp;
  }

  function mapPaletteColor(r, g, b, lum) {
    const pal = cfg.palette || 'original';
    if (pal === 'original') return [r, g, b];
    if (pal === 'nebula') {
      return [
        Math.round(85 + lum * 155),
        Math.round(45 + lum * 135),
        Math.round(165 + lum * 90)
      ];
    }
    if (pal === 'solar') {
      return [
        Math.round(150 + lum * 105),
        Math.round(65 + lum * 155),
        Math.round(25 + lum * 80)
      ];
    }
    if (pal === 'emerald') {
      return [
        Math.round(20 + lum * 90),
        Math.round(110 + lum * 145),
        Math.round(95 + lum * 135)
      ];
    }
    return [r, g, b];
  }

  function analyzeSubject() {
    const analysis = getCachedAnalysis(320);
    if (!analysis) throw new Error('No image data');
    const { width: w, height: h, data } = analysis;
    imgAspect = w / h;

    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      lum[i] = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
    }

    // Sample border pixels using a 4-bit quantized color histogram to find the dominant backdrop mode
    // (robust even when subject shoulders/torso touch the bottom border)
    const borderIndices = [];
    for (let x = 0; x < w; x++) { borderIndices.push(x, (h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { borderIndices.push(y * w, y * w + (w - 1)); }

    const hist = new Map();
    let opaqueBorder = 0;
    let bestBin = null;
    for (let k = 0; k < borderIndices.length; k++) {
      const o = borderIndices[k] * 4;
      if (data[o + 3] < 80) continue;
      opaqueBorder++;
      const key = ((data[o] >> 4) << 8) | ((data[o + 1] >> 4) << 4) | (data[o + 2] >> 4);
      let entry = hist.get(key);
      if (!entry) {
        entry = { count: 0, r: 0, g: 0, b: 0 };
        hist.set(key, entry);
      }
      entry.count++;
      entry.r += data[o];
      entry.g += data[o + 1];
      entry.b += data[o + 2];
      if (!bestBin || entry.count > bestBin.count) bestBin = entry;
    }

    const bgR = bestBin ? bestBin.r / bestBin.count : 0;
    const bgG = bestBin ? bestBin.g / bestBin.count : 0;
    const bgB = bestBin ? bestBin.b / bestBin.count : 0;
    const modeCoverage = opaqueBorder ? (bestBin ? bestBin.count / opaqueBorder : 0) : 1;

    // Adaptive border-seeded BFS flood fill (handles transparent, white, black, grey, and solid/gradient colors)
    const bgMask = new Uint8Array(w * h);
    const seedQueue = new Int32Array(w * h);
    const seedRef = new Int32Array(w * h);
    let qHead = 0, qTail = 0;

    const globalThresh = modeCoverage > 0.45 ? 58 : 34;
    const stepThresh = 24;

    const enqueueSeed = (idx) => {
      if (bgMask[idx]) return;
      const o = idx * 4;
      const transparent = data[o + 3] < 80;
      const distMode = Math.hypot(data[o] - bgR, data[o + 1] - bgG, data[o + 2] - bgB);
      if (transparent || distMode < 44) {
        bgMask[idx] = 1;
        seedRef[idx] = idx;
        seedQueue[qTail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) { enqueueSeed(x); enqueueSeed((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { enqueueSeed(y * w); enqueueSeed(y * w + (w - 1)); }

    while (qHead < qTail) {
      const idx = seedQueue[qHead++];
      const x = idx % w;
      const y = (idx / w) | 0;
      const refIdx = seedRef[idx];
      const ro = refIdx * 4;
      const co = idx * 4;

      const neighbors = [
        x > 0 ? idx - 1 : -1,
        x < w - 1 ? idx + 1 : -1,
        y > 0 ? idx - w : -1,
        y < h - 1 ? idx + w : -1
      ];

      for (let n = 0; n < 4; n++) {
        const ni = neighbors[n];
        if (ni < 0 || bgMask[ni]) continue;
        const no = ni * 4;
        if (data[no + 3] < 80) {
          bgMask[ni] = 1;
          seedRef[ni] = ni;
          seedQueue[qTail++] = ni;
          continue;
        }
        const seedDist = Math.hypot(data[no] - data[ro], data[no + 1] - data[ro + 1], data[no + 2] - data[ro + 2]);
        const stepDist = Math.hypot(data[no] - data[co], data[no + 1] - data[co + 1], data[no + 2] - data[co + 2]);
        if (seedDist < globalThresh && stepDist < stepThresh) {
          bgMask[ni] = 1;
          seedRef[ni] = refIdx;
          seedQueue[qTail++] = ni;
        }
      }
    }

    // Connected-component pruning to drop isolated background speckles
    const compId = new Int32Array(w * h);
    const compSizes = [0];
    const bfsQ = new Int32Array(w * h);
    let nextComp = 1;
    let largestCompSize = 0;
    for (let i = 0; i < w * h; i++) {
      if (bgMask[i] || compId[i]) continue;
      let head = 0, tail = 0;
      compId[i] = nextComp;
      bfsQ[tail++] = i;
      while (head < tail) {
        const ci = bfsQ[head++];
        const cx = ci % w, cy = (ci / w) | 0;
        const nbs = [cx > 0 ? ci - 1 : -1, cx < w - 1 ? ci + 1 : -1, cy > 0 ? ci - w : -1, cy < h - 1 ? ci + w : -1];
        for (let k = 0; k < 4; k++) {
          const ni = nbs[k];
          if (ni >= 0 && !bgMask[ni] && !compId[ni]) {
            compId[ni] = nextComp;
            bfsQ[tail++] = ni;
          }
        }
      }
      compSizes[nextComp] = tail;
      if (tail > largestCompSize) largestCompSize = tail;
      nextComp++;
    }
    if (largestCompSize > 0) {
      const minKeep = Math.min(largestCompSize * 0.05, w * h * 0.008);
      for (let i = 0; i < w * h; i++) {
        if (!bgMask[i] && compSizes[compId[i]] < minKeep) {
          bgMask[i] = 1;
        }
      }
    }

    let fgCount = 0;
    for (let i = 0; i < bgMask.length; i++) if (!bgMask[i]) fgCount++;
    const bgRemovedRatio = 1 - fgCount / (w * h);
    if (fgCount < w * h * 0.04) bgMask.fill(0);
    // If backdrop is busy/cluttered and flood-fill removed very little, retain full image
    if (modeCoverage < 0.35 && bgRemovedRatio < 0.08) {
      bgMask.fill(0);
    }

    // Sobel edge magnitude & bounding box
    let minX = w, maxX = 0, minY = h, maxY = 0;
    const edge = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (bgMask[idx]) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const gx = -lum[(y - 1) * w + x - 1] + lum[(y - 1) * w + x + 1]
                   - 2 * lum[y * w + x - 1] + 2 * lum[y * w + x + 1]
                   - lum[(y + 1) * w + x - 1] + lum[(y + 1) * w + x + 1];
        const gy = -lum[(y - 1) * w + x - 1] - 2 * lum[(y - 1) * w + x] - lum[(y - 1) * w + x + 1]
                   + lum[(y + 1) * w + x - 1] + 2 * lum[(y + 1) * w + x] + lum[(y + 1) * w + x + 1];
        edge[idx] = Math.min(1, Math.hypot(gx, gy) * 1.4);
      }
    }

    if (maxX <= minX || maxY <= minY) {
      minX = 0; maxX = w - 1; minY = 0; maxY = h - 1;
    }
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    imgAspect = bw / bh;

    const edgePts = [];
    const fillPts = [];
    const step = 2;
    for (let y = minY; y <= maxY; y += step) {
      for (let x = minX; x <= maxX; x += step) {
        const idx = y * w + x;
        if (bgMask[idx]) continue;
        const o = idx * 4;
        const l = lum[idx];
        const e = edge[idx];
        const nx = ((x - minX) / bw) * 2 - 1;
        const ny = ((y - minY) / bh) * 2 - 1;
        const pt = {
          nx, ny,
          r: data[o], g: data[o + 1], b: data[o + 2],
          lum: l,
          isEdge: e > 0.28
        };
        if (pt.isEdge) edgePts.push(pt);
        else fillPts.push(pt);
      }
    }

    // Shuffle BOTH edgePts and fillPts so sampling covers top, bottom, left, right, and center uniformly
    for (let i = edgePts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = edgePts[i]; edgePts[i] = edgePts[j]; edgePts[j] = tmp;
    }
    for (let i = fillPts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = fillPts[i]; fillPts[i] = fillPts[j]; fillPts[j] = tmp;
    }

    // Interleave balanced edge (~45%) and fill (~55%) pools across the entire subject
    samples = [];
    let ei = 0, fi = 0;
    while (ei < edgePts.length || fi < fillPts.length) {
      if (ei < edgePts.length) samples.push(edgePts[ei++]);
      if (fi < fillPts.length) samples.push(fillPts[fi++]);
      if (fi < fillPts.length && ei < edgePts.length && samples.length % 9 === 0) {
        samples.push(fillPts[fi++]);
      }
    }
    if (samples.length < 40) throw new Error('Insufficient subject detail');
  }

  function buildParticles(scatter = false, clearSprites = false) {
    const isMobile = viewW < 640 || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    const baseCount = isMobile ? 1600 : 2600;
    const targetCount = clamp(Math.round(baseCount * (cfg.density || 1.0)), 600, 3600);
    const chosen = samples.slice(0, Math.min(targetCount, samples.length));

    const maxW = viewW * 0.78;
    const maxH = viewH * 0.72;
    let drawW = maxH * imgAspect;
    let drawH = maxH;
    if (drawW > maxW) {
      drawW = maxW;
      drawH = drawW / Math.max(0.2, imgAspect);
    }
    const cx = viewW * 0.5;
    const cy = viewH * 0.48;

    if (clearSprites) spriteCache.clear();
    const prev = particles;
    particles = new Array(chosen.length);

    for (let i = 0; i < chosen.length; i++) {
      const s = chosen[i];
      const tx = cx + s.nx * (drawW * 0.5);
      const ty = cy + s.ny * (drawH * 0.5);
      const [r, g, b] = mapPaletteColor(s.r, s.g, s.b, s.lum);

      let x, y, vx = 0, vy = 0;
      if (!scatter && prev[i]) {
        x = prev[i].x;
        y = prev[i].y;
        vx = prev[i].vx;
        vy = prev[i].vy;
      } else {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.max(viewW, viewH) * (0.25 + Math.random() * 0.45);
        x = cx + Math.cos(ang) * rad;
        y = cy + Math.sin(ang) * rad;
      }

      particles[i] = {
        x, y, vx, vy, tx, ty,
        r, g, b,
        size: (s.isEdge ? 2.2 : 1.85) + s.lum * 0.9,
        phaseIdx: Math.floor(Math.random() * LUT_SIZE),
        lum: s.lum
      };
    }
  }

  function buildBackground() {
    if (!bgCanvas) bgCanvas = document.createElement('canvas');
    bgCanvas.width = Math.max(1, Math.floor(viewW * dpr));
    bgCanvas.height = Math.max(1, Math.floor(viewH * dpr));
    const bctx = bgCanvas.getContext('2d', { alpha: false });
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = bctx.createRadialGradient(viewW * 0.5, viewH * 0.45, 20, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.75);
    bg.addColorStop(0, '#090f24');
    bg.addColorStop(0.6, '#040712');
    bg.addColorStop(1, '#02040a');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, viewW, viewH);
  }

  function buildStars() {
    const count = Math.min(120, Math.round((viewW * viewH) / 14000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * viewW,
      y: Math.random() * viewH,
      r: 0.5 + Math.random() * 1.1,
      a: 0.15 + Math.random() * 0.45,
      sp: 0.6 + Math.random() * 1.6,
      ph: Math.random() * 6.28
    }));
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
    buildBackground();
    buildStars();
    if (samples.length) buildParticles(false, false);
  }

  function frame(now) {
    if (!isActive) return;
    rafId = requestAnimationFrame(frame);

    const dt = Math.min(0.04, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Blit cached cosmic background
    if (bgCanvas) {
      ctx.drawImage(bgCanvas, 0, 0, viewW, viewH);
    } else {
      ctx.fillStyle = '#040712';
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // Subtle twinkling stars (zero string allocations)
    ctx.fillStyle = '#d2e4ff';
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      ctx.globalAlpha = st.a * (0.65 + 0.35 * Math.sin(elapsed * st.sp + st.ph));
      ctx.fillRect(st.x, st.y, st.r * 1.5, st.r * 1.5);
    }

    const moveAmp = reducedMotion ? 0.15 : (cfg.movement !== undefined ? cfg.movement : 1.0);
    const interactStrength = cfg.interaction !== undefined ? cfg.interaction : 1.0;
    const pSizeScale = cfg.size !== undefined ? cfg.size : 1.0;
    const attract = cfg.cursorMode === 'attract';
    const radius = Math.min(viewW, viewH) * 0.22;
    const radiusSq = radius * radius;
    const invRadius = 1 / Math.max(1, radius);
    const springK = 14.0 * dt;
    const damping = Math.pow(0.86, dt * 60);
    const stepScale = dt * 60 * 0.16;
    const timeStep = Math.floor(elapsed * 22);
    const driftAmp = 2.6 * moveAmp;
    const hasPointer = pointer.active && interactStrength > 0.01;
    const pxPtr = pointer.x;
    const pyPtr = pointer.y;
    const forceBase = 950 * interactStrength * dt;

    ctx.globalAlpha = 0.86;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      // Gentle orbital drift via precomputed LUT
      const lutIdx = (p.phaseIdx + timeStep) & 127;
      const hx = p.tx + SIN_LUT[lutIdx] * driftAmp;
      const hy = p.ty + COS_LUT[lutIdx] * driftAmp;

      // Spring pull back to home
      p.vx += (hx - p.x) * springK;
      p.vy += (hy - p.y) * springK;

      // Cursor attraction / repulsion
      if (hasPointer) {
        const dx = p.x - pxPtr;
        const dy = p.y - pyPtr;
        const d2 = dx * dx + dy * dy;
        if (d2 < radiusSq && d2 > 1) {
          const d = Math.sqrt(d2);
          const falloff = 1 - d * invRadius;
          const force = (falloff * falloff * forceBase) / d;
          if (attract) {
            p.vx -= dx * force * 0.8 + dy * force * 0.35;
            p.vy -= dy * force * 0.8 - dx * force * 0.35;
          } else {
            p.vx += dx * force;
            p.vy += dy * force;
          }
        }
      }

      p.vx *= damping;
      p.vy *= damping;
      p.x += p.vx * stepScale;
      p.y += p.vy * stepScale;

      const sp = getSprite(p.r, p.g, p.b);
      const drawSize = p.size * pSizeScale * 3.4;
      const half = drawSize * 0.5;
      if (sp) {
        ctx.drawImage(sp, p.x - half, p.y - half, drawSize, drawSize);
      } else {
        ctx.fillStyle = `rgb(${p.r},${p.g},${p.b})`;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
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

  function onPointerDown(e) {
    if (e.target && e.target.closest && e.target.closest('.stage-switcher, .stage-top-right, .custom-drawer, .control-bar, .modal-card')) return;
    const cx = e.clientX;
    const cy = e.clientY;
    pointer.x = cx;
    pointer.y = cy;
    pointer.active = true;

    // Click-to-explode radial impulse
    const blastR = Math.min(viewW, viewH) * 0.36;
    const blastRSq = blastR * blastR;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < blastRSq) {
        const d = Math.sqrt(d2) || 1;
        const k = (1 - d / blastR) * (18 + Math.random() * 14);
        p.vx += (dx / d) * k;
        p.vy += (dy / d) * k;
      }
    }
  }

  function exportPng() {
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        if (app) app.showToast('Could not export particle snapshot');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.download = 'particle-universe-portrait.png';
      a.href = url;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      if (app) app.showToast('Saved particle-universe-portrait.png');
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
    window.removeEventListener('pointerdown', onPointerDown);
    particles = [];
    samples = [];
    stars = [];
    spriteCache.clear();
    if (bgCanvas) {
      bgCanvas.width = 0;
      bgCanvas.height = 0;
      bgCanvas = null;
    }
  }

  window.AYS.StyleManager.registerEngine({
    id: 'particles',
    name: 'Particle Universe',
    badge: 'Interactive',
    description: 'Thousands of luminous particles form your subject with cursor gravity, click-to-explode bursts & smooth reassembly.',
    previewArt: '  · ✦ * · ✦\n* · ✦ · * ·\n  ✦ · * ✦ ·',
    supportsAudio: false,
    supportsName: false,
    defaults: {
      density: 1.0,
      size: 1.0,
      palette: 'original',
      movement: 1.0,
      interaction: 1.0,
      cursorMode: 'repel'
    },
    controls: [
      { key: 'density', label: 'Particle Density', type: 'range', min: 0.5, max: 1.4, step: 0.1, format: (v) => Math.round(v * 100) + '%' },
      { key: 'size', label: 'Particle Size', type: 'range', min: 0.7, max: 1.8, step: 0.1, format: (v) => v.toFixed(1) + '×' },
      {
        key: 'palette', label: 'Color Palette', type: 'select',
        options: [
          { value: 'original', label: 'Original Photo' },
          { value: 'nebula', label: 'Cosmic Nebula' },
          { value: 'solar', label: 'Solar Flare' },
          { value: 'emerald', label: 'Emerald Aurora' }
        ]
      },
      { key: 'movement', label: 'Movement Intensity', type: 'range', min: 0.2, max: 1.8, step: 0.1, format: (v) => Math.round(v * 100) + '%' },
      { key: 'interaction', label: 'Mouse Force', type: 'range', min: 0, max: 2.0, step: 0.2, format: (v) => Math.round(v * 100) + '%' },
      {
        key: 'cursorMode', label: 'Cursor Mode', type: 'select',
        options: [
          { value: 'repel', label: 'Repel Particles' },
          { value: 'attract', label: 'Attract Vortex' }
        ]
      }
    ],
    mount(payload) {
      canvas = payload.canvas;
      ctx = canvas.getContext('2d', { alpha: false });
      app = payload.app;
      cfg = payload.config || {};
      getCachedAnalysis = payload.getCachedAnalysis;
      reducedMotion = Boolean(payload.reducedMotion);

      analyzeSubject();
      isActive = true;
      elapsed = 0;
      lastTime = performance.now();
      pointer.active = false;

      resize();
      buildParticles(true);

      window.addEventListener('pointermove', onPointerMove);
      document.addEventListener('pointerleave', onPointerLeave);
      window.addEventListener('blur', onBlur);
      window.addEventListener('pointerdown', onPointerDown);

      if (app) app.showToast('Move cursor to interact · Click anywhere to explode particles', 3400);
      rafId = requestAnimationFrame(frame);
    },
    updateConfig(newCfg, key) {
      cfg = newCfg;
      if (key === 'density' || key === 'palette' || key === '__reset__') {
        buildParticles(false, key === 'palette' || key === '__reset__');
      }
    },
    pause() {
      isActive = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    resume() {
      if (!particles.length || isActive) return;
      isActive = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    replay() {
      elapsed = 0;
      buildParticles(true, false);
    },
    exportPng,
    resize,
    cleanup
  });
})();
