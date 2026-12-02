(() => {
  'use strict';

  // ============================================================================
  // DOM ELEMENTS
  // ============================================================================
  const canvas = document.getElementById('showCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  const welcomeScreen = document.getElementById('welcomeScreen');
  const dropZone = document.getElementById('dropZone');
  const globalDropOverlay = document.getElementById('globalDropOverlay');
  const fileInput = document.getElementById('fileInput');
  const choosePhotoBtn = document.getElementById('choosePhotoBtn');
  const changePhotoBtn = document.getElementById('changePhotoBtn');
  const uploadPrompt = document.getElementById('uploadPrompt');
  const previewContainer = document.getElementById('previewContainer');
  const previewImage = document.getElementById('previewImage');
  const previewFileName = document.getElementById('previewFileName');
  const previewNameDisplay = document.getElementById('previewNameDisplay');
  const errorMessage = document.getElementById('errorMessage');
  const nameInput = document.getElementById('nameInput');
  const generateBtn = document.getElementById('generateBtn');

  const loadingOverlay = document.getElementById('loadingOverlay');
  const loadingText = document.getElementById('loadingText');

  const controlBar = document.getElementById('controlBar');
  const btnExit = document.getElementById('btnExit');
  const btnPhoto = document.getElementById('btnPhoto');
  const btnName = document.getElementById('btnName');
  const btnReplay = document.getElementById('btnReplay');
  const btnSave = document.getElementById('btnSave');
  const btnSound = document.getElementById('btnSound');
  const iconSoundOn = document.getElementById('iconSoundOn');
  const iconSoundOff = document.getElementById('iconSoundOff');

  const nameModal = document.getElementById('nameModal');
  const modalNameInput = document.getElementById('modalNameInput');
  const cancelNameBtn = document.getElementById('cancelNameBtn');
  const applyNameBtn = document.getElementById('applyNameBtn');
  const toastEl = document.getElementById('toast');

  // ============================================================================
  // APPLICATION STATE
  // ============================================================================
  const state = {
    viewWidth: window.innerWidth,
    viewHeight: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),

    // Uploaded photo state
    selectedDataUrl: null,
    selectedFileName: '',
    loadedImage: null,
    visitorName: '',

    // Show state
    isPlaying: false,
    showStartTime: 0,
    elapsed: 0,
    rafId: null,
    lastFrameTime: 0,

    // Drone data
    drones: [], // { sx, sy, sz, tx, ty, r, g, b, phase, delay, isEye, isName, size }
    portraitNormalized: [], // Normalized [-1..1] points from photo processing
    portraitAspect: 0.85,   // Preserved width/height aspect ratio of the subject
    nameNormalized: [],     // Normalized points from single-stroke name lettering
    portraitBox: { cx: 0, cy: 0, w: 0, h: 0 }, // Screen-space bounding box of portrait

    // Scene caches
    skylineCanvas: null,
    stars: [],
    glowSprites: new Map(),

    // Fireworks
    rockets: [],
    sparks: [],
    nextFireworkTime: 8.2,

    // Audio (OFF by default; persisted in localStorage)
    soundEnabled: (() => {
      try {
        return localStorage.getItem('droneShowSound') === 'on';
      } catch {
        return false;
      }
    })(),
    audioCtx: null,
    masterCompressor: null,
    masterGain: null,
    noiseBuffer: null,

    // Adaptive performance profile
    perfTier: (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || window.innerWidth < 600 ? 'mobile' : 'desktop',

    // Controls fade timer
    fadeTimer: null,
    toastTimer: null,
    dragCounter: 0
  };

  // ============================================================================
  // UTILITY FUNCTIONS
  // ============================================================================
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function showError(msg) {
    errorMessage.textContent = msg;
    errorMessage.classList.remove('hidden');
  }

  function clearError() {
    errorMessage.textContent = '';
    errorMessage.classList.add('hidden');
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2600);
  }

  function sanitizeFilename(name) {
    const cleaned = (name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\-_]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned ? `${cleaned}-drone-show.png` : 'drone-show.png';
  }

  // ============================================================================
  // AUDIO SYNTHESIS (MASTER COMPRESSOR + STEREO PANNING + LOCALSTORAGE)
  // ============================================================================
  function ensureAudioContext() {
    if (!state.soundEnabled) return null;
    try {
      if (!state.audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        state.audioCtx = new AudioCtx();

        // Master DynamicsCompressor + Gain to prevent clipping during multi-bursts
        const comp = state.audioCtx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.005;
        comp.release.value = 0.22;

        const mGain = state.audioCtx.createGain();
        mGain.gain.value = 0.85;

        comp.connect(mGain);
        mGain.connect(state.audioCtx.destination);
        state.masterCompressor = comp;
        state.masterGain = mGain;
      }
      if (state.audioCtx.state === 'suspended') {
        state.audioCtx.resume().catch(() => {});
      }
      if (!state.noiseBuffer && state.audioCtx) {
        const sr = state.audioCtx.sampleRate;
        const len = sr * 1.5;
        const buf = state.audioCtx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        state.noiseBuffer = buf;
      }
      return state.audioCtx;
    } catch {
      return null;
    }
  }

  function createStereoOutput(ac, screenX) {
    const dest = state.masterCompressor || ac.destination;
    if (typeof ac.createStereoPanner === 'function' && typeof screenX === 'number') {
      const panner = ac.createStereoPanner();
      panner.pan.value = clamp((screenX / Math.max(1, state.viewWidth)) * 2 - 1, -0.85, 0.85);
      panner.connect(dest);
      return panner;
    }
    return dest;
  }

  function playLaunchSound(screenX = state.viewWidth * 0.5) {
    if (!state.soundEnabled) return;
    const ac = ensureAudioContext();
    if (!ac || !state.noiseBuffer || ac.state !== 'running') return;

    const now = ac.currentTime;
    const out = createStereoOutput(ac, screenX);
    const src = ac.createBufferSource();
    src.buffer = state.noiseBuffer;

    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(450, now);
    filter.frequency.exponentialRampToValueAtTime(1900, now + 0.45);
    filter.Q.value = 3.2;

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 0.52);
  }

  function playFireworkBurstSound(intensity = 1, screenX = state.viewWidth * 0.5) {
    if (!state.soundEnabled) return;
    const ac = ensureAudioContext();
    if (!ac || !state.noiseBuffer || ac.state !== 'running') return;

    const now = ac.currentTime;
    const out = createStereoOutput(ac, screenX);

    // 1. Deep shell thump
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);

    const thumpGain = ac.createGain();
    thumpGain.gain.setValueAtTime(0.24 * intensity, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(thumpGain);
    thumpGain.connect(out);
    osc.start(now);
    osc.stop(now + 0.34);

    // 2. Main burst roar
    const noise = ac.createBufferSource();
    noise.buffer = state.noiseBuffer;

    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(280, now + 0.75);

    const burstGain = ac.createGain();
    burstGain.gain.setValueAtTime(0.22 * intensity, now);
    burstGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

    noise.connect(lp);
    lp.connect(burstGain);
    burstGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.82);

    // 3. Firecracker crackles
    const crackleCount = 5 + Math.floor(Math.random() * 5);
    for (let i = 0; i < crackleCount; i++) {
      const delay = 0.08 + Math.random() * 0.45;
      const cSrc = ac.createBufferSource();
      cSrc.buffer = state.noiseBuffer;

      const hp = ac.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1800 + Math.random() * 2600;
      hp.Q.value = 2.0;

      const cGain = ac.createGain();
      const t = now + delay;
      cGain.gain.setValueAtTime(0.09 * intensity, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

      cSrc.connect(hp);
      hp.connect(cGain);
      cGain.connect(out);
      cSrc.start(t);
      cSrc.stop(t + 0.05);
    }
  }

  function updateSoundUI() {
    btnSound.setAttribute('aria-pressed', String(state.soundEnabled));
    btnSound.classList.toggle('muted', !state.soundEnabled);
    iconSoundOn.classList.toggle('hidden', !state.soundEnabled);
    iconSoundOff.classList.toggle('hidden', state.soundEnabled);
  }

  // ============================================================================
  // CANVAS & SCENE INITIALIZATION (NIGHT SKY + STARS + CITY SKYLINE)
  // ============================================================================
  function buildStars() {
    // Extremely subtle distant stars in the upper sky, fading toward the horizon
    const count = Math.min(68, Math.floor((state.viewWidth * state.viewHeight) / 21000));
    state.stars = [];
    for (let i = 0; i < count; i++) {
      const yFrac = Math.pow(Math.random(), 1.35) * 0.65;
      state.stars.push({
        x: Math.random() * state.viewWidth,
        y: yFrac * state.viewHeight,
        r: 0.4 + Math.random() * 0.75,
        baseAlpha: (0.14 + Math.random() * 0.34) * (1 - yFrac * 0.9),
        speed: 0.5 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function buildCitySkyline() {
    const w = state.viewWidth;
    const h = state.viewHeight;
    const dpr = state.dpr;

    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.floor(w * dpr));
    off.height = Math.max(1, Math.floor(h * dpr));
    const octx = off.getContext('2d');
    octx.scale(dpr, dpr);

    const maxH = Math.min(h * 0.21, 195);
    const minH = Math.min(h * 0.045, 38);

    // 1. Subtle distant night cloud wisps (ultra-restrained, natural)
    for (let c = 0; c < 5; c++) {
      const cx = (0.12 + c * 0.2 + (Math.random() - 0.5) * 0.08) * w;
      const cy = (0.28 + Math.random() * 0.35) * h;
      const rx = w * (0.18 + Math.random() * 0.16);
      const ry = h * (0.04 + Math.random() * 0.04);
      octx.save();
      octx.translate(cx, cy);
      octx.scale(1, ry / rx);
      const cg = octx.createRadialGradient(0, 0, 0, 0, 0, rx);
      cg.addColorStop(0, 'rgba(30, 44, 74, 0.065)');
      cg.addColorStop(0.6, 'rgba(20, 30, 54, 0.025)');
      cg.addColorStop(1, 'rgba(10, 16, 32, 0)');
      octx.fillStyle = cg;
      octx.beginPath();
      octx.arc(0, 0, rx, 0, Math.PI * 2);
      octx.fill();
      octx.restore();
    }

    // 2. Natural city light-pollution dome near the horizon
    const domeGrad = octx.createLinearGradient(0, h - maxH * 1.75, 0, h);
    domeGrad.addColorStop(0, 'rgba(18, 28, 52, 0)');
    domeGrad.addColorStop(0.55, 'rgba(26, 38, 66, 0.22)');
    domeGrad.addColorStop(0.85, 'rgba(42, 46, 68, 0.34)');
    domeGrad.addColorStop(1, 'rgba(54, 48, 56, 0.40)');
    octx.fillStyle = domeGrad;
    octx.fillRect(0, h - maxH * 1.75, w, maxH * 1.75);

    // Helper to draw varied architectural roof profiles
    function drawArchitecturalTower(x, bw, bh, fillStyle, hasSpire, slantDir) {
      const topY = h - bh;
      octx.fillStyle = fillStyle;
      octx.beginPath();
      if (slantDir !== 0 && bw > 22) {
        // Slanted modern roof
        const drop = Math.min(18, bw * 0.32);
        octx.moveTo(x, h);
        octx.lineTo(x, topY + (slantDir > 0 ? 0 : drop));
        octx.lineTo(x + bw, topY + (slantDir > 0 ? drop : 0));
        octx.lineTo(x + bw, h);
      } else if (bw > 28 && Math.random() > 0.45) {
        // Stepped Art Deco / setback skyscraper
        const stepH = bh * 0.14;
        const inset = bw * 0.18;
        octx.moveTo(x, h);
        octx.lineTo(x, topY + stepH);
        octx.lineTo(x + inset, topY + stepH);
        octx.lineTo(x + inset, topY);
        octx.lineTo(x + bw - inset, topY);
        octx.lineTo(x + bw - inset, topY + stepH);
        octx.lineTo(x + bw, topY + stepH);
        octx.lineTo(x + bw, h);
      } else {
        octx.rect(x, topY, bw, bh);
      }
      octx.closePath();
      octx.fill();

      if (hasSpire) {
        const sx = x + bw * 0.5;
        const sh = 10 + Math.random() * 22;
        octx.fillRect(sx - 0.8, topY - sh, 1.6, sh);
        if (Math.random() > 0.35) {
          octx.fillStyle = 'rgba(239, 68, 68, 0.72)';
          octx.beginPath();
          octx.arc(sx, topY - sh, 1.2, 0, Math.PI * 2);
          octx.fill();
        }
      }
    }

    // 3. Far skyline layer (hazy slate-blue atmospheric perspective)
    let x = -12;
    while (x < w + 20) {
      const bw = 18 + Math.random() * 38;
      const bh = minH * 1.1 + Math.random() * (maxH * 0.88);
      const slant = Math.random() > 0.8 ? (Math.random() > 0.5 ? 1 : -1) : 0;
      drawArchitecturalTower(x, bw + 1, bh, '#0b1222', bh > maxH * 0.7 && Math.random() > 0.6, slant);
      x += bw * (0.68 + Math.random() * 0.48);
    }

    // Atmospheric haze between far and mid layers
    const midHaze = octx.createLinearGradient(0, h - maxH * 1.05, 0, h);
    midHaze.addColorStop(0, 'rgba(16, 24, 44, 0)');
    midHaze.addColorStop(1, 'rgba(18, 28, 48, 0.32)');
    octx.fillStyle = midHaze;
    octx.fillRect(0, h - maxH * 1.05, w, maxH * 1.05);

    // 4. Midground architectural towers with subtle clustered window lighting
    x = -6;
    while (x < w + 10) {
      const bw = 20 + Math.random() * 44;
      const bh = minH + Math.random() * (maxH * 0.76);
      const by = h - bh;
      const slant = Math.random() > 0.84 ? (Math.random() > 0.5 ? 1 : -1) : 0;
      drawArchitecturalTower(x, bw + 1, bh, '#060a14', bh > maxH * 0.62 && Math.random() > 0.58, slant);

      // Subtle clustered interior office windows (realistic, never cartoon bright)
      const cols = Math.max(2, Math.floor((bw - 8) / 5.5));
      const rows = Math.max(3, Math.floor((bh - 14) / 6.5));
      const startCol = Math.floor(bw * 0.14);
      const colStep = (bw - startCol * 2) / cols;

      for (let r = 0; r < rows; r++) {
        // Cluster occupancy by floor
        const floorActive = Math.random() < 0.34;
        if (!floorActive) continue;
        const wy = by + 10 + r * 6.5;
        const isWarmFloor = Math.random() > 0.38;
        for (let c = 0; c < cols; c++) {
          if (Math.random() > 0.45) continue;
          const wx = x + startCol + c * colStep;
          const alpha = 0.08 + Math.random() * 0.24;
          octx.fillStyle = isWarmFloor
            ? `rgba(255, 218, 150, ${alpha.toFixed(3)})`
            : `rgba(176, 208, 255, ${(alpha * 0.82).toFixed(3)})`;
          octx.fillRect(wx, wy, 2.0, 2.8);
        }
      }

      x += bw * (0.78 + Math.random() * 0.32);
    }

    // 5. Foreground near-black silhouette structures + subtle ground mist
    x = 0;
    while (x < w + 10) {
      const bw = 24 + Math.random() * 52;
      const bh = minH * 0.55 + Math.random() * (maxH * 0.36);
      const by = h - bh;
      octx.fillStyle = '#020409';
      octx.fillRect(x, by, bw + 1, bh);

      // Occasional rooftop mechanical box
      if (Math.random() > 0.55) {
        octx.fillRect(x + bw * 0.25, by - 4, bw * 0.3, 4);
      }
      x += bw * (0.82 + Math.random() * 0.35);
    }

    const groundMist = octx.createLinearGradient(0, h - minH * 0.9, 0, h);
    groundMist.addColorStop(0, 'rgba(6, 10, 20, 0)');
    groundMist.addColorStop(1, 'rgba(4, 8, 16, 0.55)');
    octx.fillStyle = groundMist;
    octx.fillRect(0, h - minH * 0.9, w, minH * 0.9);

    state.skylineCanvas = off;
  }

  function resizeCanvas() {
    state.viewWidth = window.innerWidth;
    state.viewHeight = window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.max(1, Math.floor(state.viewWidth * state.dpr));
    canvas.height = Math.max(1, Math.floor(state.viewHeight * state.dpr));
    canvas.style.width = `${state.viewWidth}px`;
    canvas.style.height = `${state.viewHeight}px`;

    buildStars();
    buildCitySkyline();
    if (state.portraitNormalized.length > 0) {
      layoutDronesForViewport();
    }
  }

  // ============================================================================
  // PHOTO PROCESSING PIPELINE (360px WIDTH, BG REMOVAL, FACE DETECTION,
  // SMALL-PERSON CROPPING, EXPOSURE CORRECTION, SKIN MAPPING, BUST SHAPE)
  // ============================================================================
  function rgbToHsv(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === rn) h = ((gn - bn) / d) % 6;
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    const s = max === 0 ? 0 : d / max;
    return { h, s, v: max };
  }

  function isSkinPixel(r, g, b) {
    // Broad YCbCr + RGB skin tone classifier covering light to deep skin tones
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    return (
      y > 35 &&
      cb >= 77 && cb <= 129 &&
      cr >= 132 && cr <= 178 &&
      r >= g * 0.95 &&
      r >= b * 0.98
    );
  }

  function processUploadedImage(img) {
    // 1. Adaptive higher-resolution processing copy, preserving aspect ratio
    const isMobilePerf = state.perfTier === 'mobile';
    const maxProcW = isMobilePerf ? 400 : 540;
    const minProcW = isMobilePerf ? 360 : 440;
    const procW = clamp(Math.round(img.naturalWidth || img.width), minProcW, maxProcW);
    const procH = Math.max(60, Math.round((img.height / img.width) * procW));

    const procCanvas = document.createElement('canvas');
    procCanvas.width = procW;
    procCanvas.height = procH;
    const pctx = procCanvas.getContext('2d', { willReadFrequently: true });
    pctx.clearRect(0, 0, procW, procH);
    pctx.drawImage(img, 0, 0, procW, procH);

    const imgData = pctx.getImageData(0, 0, procW, procH);
    const data = imgData.data;
    const totalPx = procW * procH;

    // 2. Analyze luminance, saturation, transparency, flat-color ratio, and edges
    const lum = new Float32Array(totalPx);
    let satSum = 0;
    let transparentCount = 0;
    let flatNeighbors = 0;
    let skinPixelsTotal = 0;
    let brightPaperCount = 0;
    let darkPaperCount = 0;

    for (let i = 0; i < totalPx; i++) {
      const idx = i * 4;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2], a = data[idx + 3];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[i] = l;
      if (a < 200) transparentCount++;
      if (l > 180) brightPaperCount++;
      else if (l < 48) darkPaperCount++;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      satSum += maxC > 0 ? (maxC - minC) / maxC : 0;
      if (a > 128 && isSkinPixel(r, g, b)) skinPixelsTotal++;

      if (i > 0 && (i % procW) > 0) {
        const pIdx = (i - 1) * 4;
        const diff = Math.abs(r - data[pIdx]) + Math.abs(g - data[pIdx + 1]) + Math.abs(b - data[pIdx + 2]);
        if (diff <= 6) flatNeighbors++;
      }
    }

    // Sobel edge magnitude
    const edge = new Float32Array(totalPx);
    let strongEdgeCount = 0;
    for (let y = 1; y < procH - 1; y++) {
      for (let x = 1; x < procW - 1; x++) {
        const i = y * procW + x;
        const gx =
          -lum[i - procW - 1] + lum[i - procW + 1] -
          2 * lum[i - 1] + 2 * lum[i + 1] -
          lum[i + procW - 1] + lum[i + procW + 1];
        const gy =
          -lum[i - procW - 1] - 2 * lum[i - procW] - lum[i - procW + 1] +
          lum[i + procW - 1] + 2 * lum[i + procW] + lum[i + procW + 1];
        const e = Math.min(255, Math.sqrt(gx * gx + gy * gy) * 0.25);
        edge[i] = e;
        if (e > 20) strongEdgeCount++;
      }
    }

    const isGrayscale = (satSum / totalPx) < 0.09;
    const hasAlphaMask = (transparentCount / totalPx) > 0.05;
    const flatRatio = flatNeighbors / totalPx;
    const skinRatio = skinPixelsTotal / totalPx;
    const brightPaperRatio = brightPaperCount / totalPx;
    const darkPaperRatio = darkPaperCount / totalPx;
    const strokeEdgeRatio = strongEdgeCount / totalPx;

    // Automatic image-type classification: 'sketch' | 'logo' | 'human' | 'object'
    let imageMode = 'object';
    if (
      !hasAlphaMask &&
      (
        (isGrayscale && strokeEdgeRatio > 0.025 && (brightPaperRatio > 0.12 || darkPaperRatio > 0.12 || flatRatio < 0.72)) ||
        (!isGrayscale && brightPaperRatio > 0.45 && strokeEdgeRatio > 0.04 && skinRatio < 0.04)
      )
    ) {
      imageMode = 'sketch';
    } else if (hasAlphaMask || flatRatio > 0.68) {
      imageMode = 'logo';
    } else if (skinRatio > 0.045 && flatRatio < 0.62) {
      imageMode = 'human';
    } else {
      imageMode = 'object';
    }

    // 3. Mode-Specific Background Removal & Line-Art Map
    const bgMask = new Uint8Array(totalPx); // 1 = background, 0 = foreground
    const strokeMap = new Float32Array(totalPx); // 0..255 adaptive line-art strength

    if (imageMode === 'sketch') {
      // A. Compute 15x15 local mean luminance via integral image
      const lumInt = new Float64Array((procW + 1) * (procH + 1));
      const iw = procW + 1;
      for (let y = 1; y <= procH; y++) {
        let rowSum = 0;
        for (let x = 1; x <= procW; x++) {
          rowSum += lum[(y - 1) * procW + (x - 1)];
          lumInt[y * iw + x] = lumInt[(y - 1) * iw + x] + rowSum;
        }
      }

      // Sample border luminance to determine light paper vs inverted dark paper
      let borderSum = 0;
      let borderCnt = 0;
      for (let x = 0; x < procW; x += 2) {
        borderSum += lum[x] + lum[(procH - 1) * procW + x];
        borderCnt += 2;
      }
      const borderMeanLum = borderSum / Math.max(1, borderCnt);
      const isInvertedSketch = borderMeanLum < 110;

      // B. Build continuous Line-Art Map (strokeMap) preserving fine pencil strokes & shading
      const rad = 7;
      for (let y = 1; y < procH - 1; y++) {
        const y0 = Math.max(0, y - rad);
        const y1 = Math.min(procH, y + rad + 1);
        for (let x = 1; x < procW - 1; x++) {
          const x0 = Math.max(0, x - rad);
          const x1 = Math.min(procW, x + rad + 1);
          const area = (x1 - x0) * (y1 - y0);
          const localMean = (lumInt[y1 * iw + x1] - lumInt[y0 * iw + x1] - lumInt[y1 * iw + x0] + lumInt[y0 * iw + x0]) / area;
          const p = y * procW + x;
          const diff = isInvertedSketch ? (lum[p] - localMean) : (localMean - lum[p]);
          const toneDiff = isInvertedSketch ? (lum[p] - borderMeanLum) : (borderMeanLum - lum[p]);
          strokeMap[p] = clamp(Math.max(diff * 2.8, toneDiff * 0.85, edge[p] * 0.9), 0, 255);
        }
      }

      // C. Subject Silhouette: flood-fill ONLY blank exterior paper from borders
      // Never cut into shaded interiors, helmet, hand, or suit!
      const visited = new Uint8Array(totalPx);
      const queue = new Int32Array(totalPx);
      let qHead = 0;
      let qTail = 0;

      function pushPaperSeed(pIdx) {
        if (!visited[pIdx] && strokeMap[pIdx] < 24 && edge[pIdx] < 16) {
          visited[pIdx] = 1;
          bgMask[pIdx] = 1;
          queue[qTail++] = pIdx;
        }
      }

      for (let x = 0; x < procW; x++) {
        pushPaperSeed(x);
        pushPaperSeed((procH - 1) * procW + x);
      }
      for (let y = 1; y < procH - 1; y++) {
        pushPaperSeed(y * procW);
        pushPaperSeed(y * procW + procW - 1);
      }

      while (qHead < qTail) {
        const curr = queue[qHead++];
        const cx = curr % procW;
        const cy = (curr / procW) | 0;
        const neighbors = [
          cx > 0 ? curr - 1 : -1,
          cx < procW - 1 ? curr + 1 : -1,
          cy > 0 ? curr - procW : -1,
          cy < procH - 1 ? curr + procW : -1
        ];
        for (let n = 0; n < 4; n++) {
          const nb = neighbors[n];
          if (nb < 0 || visited[nb]) continue;
          if (strokeMap[nb] >= 22 || edge[nb] >= 16) continue;
          if (Math.abs(lum[nb] - borderMeanLum) > 28) continue;
          visited[nb] = 1;
          bgMask[nb] = 1;
          queue[qTail++] = nb;
        }
      }

      // Also mark bright unshaded paper inside negative spaces (e.g. between arm & torso)
      for (let i = 0; i < totalPx; i++) {
        if (!bgMask[i] && strokeMap[i] < 16 && edge[i] < 14 && Math.abs(lum[i] - borderMeanLum) < 18) {
          bgMask[i] = 1;
        }
      }
    } else if (imageMode === 'logo' && hasAlphaMask) {
      // Transparent PNG/WebP logo: alpha channel IS the exact geometry & negative space
      for (let i = 0; i < totalPx; i++) {
        if (data[i * 4 + 3] < 100) bgMask[i] = 1;
      }
    } else {
      const visited = new Uint8Array(totalPx);
      const queue = new Int32Array(totalPx);
      let qHead = 0;
      let qTail = 0;

      const protectSkin = imageMode === 'human';
      const seedR = new Uint8Array(totalPx);
      const seedG = new Uint8Array(totalPx);
      const seedB = new Uint8Array(totalPx);

      function pushSeed(pIdx) {
        if (!visited[pIdx]) {
          const idx = pIdx * 4;
          if (protectSkin && isSkinPixel(data[idx], data[idx + 1], data[idx + 2])) return;
          visited[pIdx] = 1;
          bgMask[pIdx] = 1;
          seedR[pIdx] = data[idx];
          seedG[pIdx] = data[idx + 1];
          seedB[pIdx] = data[idx + 2];
          queue[qTail++] = pIdx;
        }
      }

      // Seed top, left, right (and bottom too for logos/objects)
      const sideLimit = imageMode === 'human' ? Math.floor(procH * 0.88) : procH;
      for (let x = 0; x < procW; x++) {
        pushSeed(x);
        if (imageMode !== 'human') pushSeed((procH - 1) * procW + x);
      }
      for (let y = 1; y < sideLimit; y++) {
        pushSeed(y * procW);
        pushSeed(y * procW + procW - 1);
      }

      const colorThresh = imageMode === 'logo' ? 28 : 22;
      const seedThresh = imageMode === 'logo' ? 52 : 44;
      const edgeStop = imageMode === 'logo' ? 24 : 18;

      while (qHead < qTail) {
        const curr = queue[qHead++];
        const cx = curr % procW;
        const cy = (curr / procW) | 0;
        const cIdx = curr * 4;
        const cr = data[cIdx], cg = data[cIdx + 1], cb = data[cIdx + 2];
        const sr = seedR[curr], sg = seedG[curr], sb = seedB[curr];

        const neighbors = [
          cx > 0 ? curr - 1 : -1,
          cx < procW - 1 ? curr + 1 : -1,
          cy > 0 ? curr - procW : -1,
          cy < procH - 1 ? curr + procW : -1
        ];

        for (let n = 0; n < 4; n++) {
          const nb = neighbors[n];
          if (nb < 0 || visited[nb]) continue;
          if (edge[nb] > edgeStop) continue;

          const nIdx = nb * 4;
          const nr = data[nIdx], ng = data[nIdx + 1], nbCol = data[nIdx + 2];
          if (protectSkin && isSkinPixel(nr, ng, nbCol)) continue;

          const dr = nr - cr, dg = ng - cg, db = nbCol - cb;
          const localDist = Math.sqrt(dr * dr + dg * dg + db * db);
          const sdr = nr - sr, sdg = ng - sg, sdb = nbCol - sb;
          const seedDist = Math.sqrt(sdr * sdr + sdg * sdg + sdb * sdb);

          if (localDist < colorThresh && seedDist < seedThresh) {
            visited[nb] = 1;
            bgMask[nb] = 1;
            seedR[nb] = sr;
            seedG[nb] = sg;
            seedB[nb] = sb;
            queue[qTail++] = nb;
          }
        }
      }

      // In LOGO mode, also remove enclosed background pockets matching the border background
      // (e.g., the hole inside an 'O' or ring) without touching dark logo strokes.
      if (imageMode === 'logo') {
        const bgRefR = data[0], bgRefG = data[1], bgRefB = data[2];
        for (let i = 0; i < totalPx; i++) {
          if (bgMask[i]) continue;
          const idx = i * 4;
          const d = Math.hypot(data[idx] - bgRefR, data[idx + 1] - bgRefG, data[idx + 2] - bgRefB);
          if (d < 24 && edge[i] < 12) bgMask[i] = 1;
        }
      } else {
        // HUMAN / OBJECT: keep largest connected component + 2px morphological closing
        const compId = new Int32Array(totalPx);
        let currentComp = 0, bestComp = 0, bestCompSize = 0;
        for (let i = 0; i < totalPx; i++) {
          if (bgMask[i] || compId[i] !== 0) continue;
          currentComp++;
          let size = 0, ch = 0, ct = 0;
          compId[i] = currentComp;
          queue[ct++] = i;
          while (ch < ct) {
            const p = queue[ch++];
            size++;
            const px = p % procW, py = (p / procW) | 0;
            if (px > 0 && !bgMask[p - 1] && compId[p - 1] === 0) { compId[p - 1] = currentComp; queue[ct++] = p - 1; }
            if (px < procW - 1 && !bgMask[p + 1] && compId[p + 1] === 0) { compId[p + 1] = currentComp; queue[ct++] = p + 1; }
            if (py > 0 && !bgMask[p - procW] && compId[p - procW] === 0) { compId[p - procW] = currentComp; queue[ct++] = p - procW; }
            if (py < procH - 1 && !bgMask[p + procW] && compId[p + procW] === 0) { compId[p + procW] = currentComp; queue[ct++] = p + procW; }
          }
          if (size > bestCompSize) { bestCompSize = size; bestComp = currentComp; }
        }
        if (bestCompSize > totalPx * 0.10) {
          for (let i = 0; i < totalPx; i++) {
            if (!bgMask[i] && compId[i] !== bestComp) bgMask[i] = 1;
          }
        }
        const dilatedFg = new Uint8Array(totalPx);
        for (let y = 2; y < procH - 2; y++) {
          for (let x = 2; x < procW - 2; x++) {
            const i = y * procW + x;
            if (!bgMask[i]) {
              dilatedFg[i] = dilatedFg[i - 1] = dilatedFg[i + 1] = 1;
              dilatedFg[i - procW] = dilatedFg[i + procW] = 1;
            }
          }
        }
        for (let i = 0; i < totalPx; i++) {
          if (dilatedFg[i]) bgMask[i] = 0;
        }
      }
    }

    // Conservative fallback if foreground is too sparse
    let fgCount = 0;
    for (let i = 0; i < totalPx; i++) {
      if (!bgMask[i]) fgCount++;
    }
    if (fgCount / totalPx < 0.05) {
      bgMask.fill(0);
    }

    // 4. Face Detection — ONLY in HUMAN mode (never on logos or general objects)
    let faceBox = null;
    if (imageMode === 'human') {
      const skinMap = new Uint8Array(totalPx);
      for (let i = 0; i < totalPx; i++) {
        if (bgMask[i]) continue;
        const idx = i * 4;
        skinMap[i] = isGrayscale
          ? (lum[i] > 30 && lum[i] < 245 ? 1 : 0)
          : (isSkinPixel(data[idx], data[idx + 1], data[idx + 2]) ? 1 : 0);
      }

      const fgInt = new Int32Array((procW + 1) * (procH + 1));
      const skinInt = new Int32Array((procW + 1) * (procH + 1));
      const edgeInt = new Float32Array((procW + 1) * (procH + 1));
      const iw = procW + 1;

      for (let y = 1; y <= procH; y++) {
        let rowFg = 0, rowSkin = 0, rowEdge = 0;
        for (let x = 1; x <= procW; x++) {
          const p = (y - 1) * procW + (x - 1);
          rowFg += bgMask[p] ? 0 : 1;
          rowSkin += skinMap[p];
          rowEdge += edge[p];
          const ii = y * iw + x;
          fgInt[ii] = fgInt[ii - iw] + rowFg;
          skinInt[ii] = skinInt[ii - iw] + rowSkin;
          edgeInt[ii] = edgeInt[ii - iw] + rowEdge;
        }
      }

      const rectSum = (arr, x0, y0, x1, y1) => {
        x0 = clamp(x0 | 0, 0, procW); y0 = clamp(y0 | 0, 0, procH);
        x1 = clamp(x1 | 0, 0, procW); y1 = clamp(y1 | 0, 0, procH);
        return arr[y1 * iw + x1] - arr[y0 * iw + x1] - arr[y1 * iw + x0] + arr[y0 * iw + x0];
      };

      let bestScore = -1;
      const scales = [0.16, 0.22, 0.30, 0.40, 0.50];
      for (const s of scales) {
        const fw = Math.round(procW * s);
        const fh = Math.round(fw * 1.22);
        if (fh >= procH * 0.92) continue;
        const step = Math.max(4, Math.round(fw * 0.14));
        for (let fy = 4; fy + fh < procH * 0.82; fy += step) {
          for (let fx = 8; fx + fw < procW - 8; fx += step) {
            const area = fw * fh;
            const fgFrac = rectSum(fgInt, fx, fy, fx + fw, fy + fh) / area;
            if (fgFrac < 0.45) continue;
            const skinFrac = rectSum(skinInt, fx + fw * 0.15, fy + fh * 0.15, fx + fw * 0.85, fy + fh * 0.85) / (area * 0.49);
            const eyeBandEdge = rectSum(edgeInt, fx + fw * 0.15, fy + fh * 0.25, fx + fw * 0.85, fy + fh * 0.48) / (area * 0.16);
            const centerDist = Math.abs((fx + fw * 0.5) / procW - 0.5);
            const upperBias = 1.0 - (fy / procH) * 0.45;
            const score = fgFrac * 1.1 + skinFrac * 1.7 + Math.min(1.2, eyeBandEdge / 28) * 0.85 + upperBias * 0.4 - centerDist * 0.5;
            if (score > bestScore) {
              bestScore = score;
              faceBox = { x: fx, y: fy, w: fw, h: fh };
            }
          }
        }
      }
    }

    // 5. Complete-Subject Bounding Box (preserves full person, logo, or object)
    let minX = procW, minY = procH, maxX = 0, maxY = 0;
    for (let y = 0; y < procH; y++) {
      for (let x = 0; x < procW; x++) {
        if (!bgMask[y * procW + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (faceBox) {
      minX = Math.min(minX, faceBox.x);
      minY = Math.min(minY, faceBox.y);
      maxX = Math.max(maxX, faceBox.x + faceBox.w);
      maxY = Math.max(maxY, faceBox.y + faceBox.h);
    }

    const subjW = Math.max(40, maxX - minX);
    const subjH = Math.max(40, maxY - minY);
    const padX = Math.round(subjW * 0.06);
    const padY = Math.round(subjH * 0.06);

    let cropX = clamp(minX - padX, 0, procW - 1);
    let cropY = clamp(minY - padY, 0, procH - 1);
    let cropR = clamp(maxX + padX, cropX + 40, procW);
    let cropB = clamp(maxY + padY, cropY + 40, procH);
    let cropW = cropR - cropX;
    let cropH = cropB - cropY;

    if (cropW > procW * 0.75 && cropH > procH * 0.75) {
      cropX = 0; cropY = 0; cropW = procW; cropH = procH;
    }

    state.portraitAspect = cropW / Math.max(1, cropH);

    // 6. Exposure & Contrast Mapping (preserve true colors for logos, natural exposure for photos)
    const cropLum = [];
    for (let y = Math.floor(cropY); y < Math.floor(cropY + cropH); y += 2) {
      for (let x = Math.floor(cropX); x < Math.floor(cropX + cropW); x += 2) {
        const p = y * procW + x;
        if (!bgMask[p]) cropLum.push(lum[p]);
      }
    }
    cropLum.sort((a, b) => a - b);
    const p5 = cropLum.length ? cropLum[Math.floor(cropLum.length * 0.05)] : 20;
    const p50 = cropLum.length ? cropLum[Math.floor(cropLum.length * 0.50)] : 120;
    const p95 = cropLum.length ? cropLum[Math.floor(cropLum.length * 0.95)] : 235;
    const lumSpan = Math.max(40, p95 - p5);
    const normMed = clamp((p50 - p5) / lumSpan, 0.15, 0.85);
    const gamma = clamp(Math.log(0.52) / Math.log(normMed), 0.65, 1.55);

    const eyeYNorm = faceBox ? ((faceBox.y + faceBox.h * 0.38 - cropY) / cropH) * 2 - 1 : 0;
    const leftEyeXNorm = faceBox ? ((faceBox.x + faceBox.w * 0.34 - cropX) / cropW) * 2 - 1 : 0;
    const rightEyeXNorm = faceBox ? ((faceBox.x + faceBox.w * 0.66 - cropX) / cropW) * 2 - 1 : 0;
    const eyeRadiusNorm = faceBox ? (faceBox.w * 0.11) / cropW : 0;

    // 7. Spatial-Hash Airborne Drone Distribution (Adaptive Density by Mode & Device)
    const minDist = (imageMode === 'sketch' || imageMode === 'logo')
      ? (isMobilePerf ? 0.023 : 0.019)
      : (isMobilePerf ? 0.028 : 0.024);
    const cellSize = minDist;
    const gridCols = Math.ceil(2.1 / cellSize);
    const spatialHash = new Map();

    function canPlaceDrone(nx, ny, distReq) {
      const gx = Math.floor((nx + 1.05) / cellSize);
      const gy = Math.floor((ny + 1.05) / cellSize);
      const d2 = distReq * distReq;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const key = (gy + dy) * gridCols + (gx + dx);
          const bucket = spatialHash.get(key);
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const pt = bucket[k];
            const ex = pt.nx - nx;
            const ey = pt.ny - ny;
            if (ex * ex + ey * ey < d2) return false;
          }
        }
      }
      return true;
    }

    function insertDrone(pt) {
      const gx = Math.floor((pt.nx + 1.05) / cellSize);
      const gy = Math.floor((pt.ny + 1.05) / cellSize);
      const key = gy * gridCols + gx;
      let bucket = spatialHash.get(key);
      if (!bucket) {
        bucket = [];
        spatialHash.set(key, bucket);
      }
      bucket.push(pt);
    }

    const outerContourCandidates = [];
    const edgeCandidates = [];
    const interiorCandidates = [];
    const sketchCandidates = [];
    const sampleStep = imageMode === 'sketch'
      ? 1.5
      : Math.max(1.5, Math.sqrt((cropW * cropH) / 5200));

    for (let sy = cropY; sy < cropY + cropH; sy += sampleStep) {
      for (let sx = cropX; sx < cropX + cropW; sx += sampleStep) {
        const px = clamp(Math.round(sx), 0, procW - 1);
        const py = clamp(Math.round(sy), 0, procH - 1);
        const p = py * procW + px;
        if (bgMask[p]) continue;

        const isEdge = edge[p] > 26;
        // Preserve natural negative spaces & dark shadow contrast unless on an edge
        if (!isEdge && lum[p] < 16 && imageMode !== 'logo' && imageMode !== 'sketch') continue;

        const nx = ((sx - cropX) / cropW) * 2 - 1;
        const ny = ((sy - cropY) / cropH) * 2 - 1;

        const idx = p * 4;
        let r = data[idx], g = data[idx + 1], b = data[idx + 2];

        if (imageMode === 'sketch') {
          const stVal = strokeMap[p];
          const edVal = edge[p];
          const importance = edVal * 1.45 + stVal * 1.65;

          if (isGrayscale) {
            // Multi-level pencil shading: dark outlines = bright white, medium = warm-white, light = subtle
            if (importance > 110 || lum[p] < 85) {
              r = 255; g = 252; b = 242;
            } else if (importance > 52 || lum[p] < 155) {
              const v = Math.round(lerp(188, 232, clamp(importance / 110, 0, 1)));
              r = v; g = Math.round(v * 0.98); b = Math.round(v * 0.92);
            } else {
              const v = Math.round(lerp(132, 178, clamp(importance / 52, 0, 1)));
              r = v; g = Math.round(v * 0.98); b = Math.round(v * 0.94);
            }
          } else {
            // Colored sketch: vivid, bright stroke colors
            const maxC = Math.max(r, g, b, 1);
            const boost = Math.max(1.0, 235 / maxC);
            r = clamp(Math.round(r * boost), 90, 255);
            g = clamp(Math.round(g * boost), 90, 255);
            b = clamp(Math.round(b * boost), 90, 255);
          }

          const jx = nx + (Math.random() - 0.5) * minDist * 0.10;
          const jy = ny + (Math.random() - 0.5) * minDist * 0.10;
          const tier = importance > 110 ? 0 : (importance > 52 ? 1 : 2);
          sketchCandidates.push({ nx: jx, ny: jy, r, g, b, isEye: false, isEdge, tier, importance });
          continue;
        } else if (imageMode === 'logo') {
          // Preserve exact logo colors with clean night-sky readability
          const l = lum[p];
          if (l < 42) {
            const lift = 48 / Math.max(1, l);
            r = clamp(Math.round(r * lift), 42, 255);
            g = clamp(Math.round(g * lift), 42, 255);
            b = clamp(Math.round(b * lift), 42, 255);
          }
        } else {
          const origLum = Math.max(1, lum[p]);
          const stretched = clamp((origLum - p5) / lumSpan, 0, 1);
          const correctedLum = Math.pow(stretched, gamma) * 255;
          const finalLum = lerp(correctedLum, 56 + correctedLum * 0.78, 0.36);
          const scale = finalLum / origLum;

          if (isGrayscale) {
            const v = clamp(finalLum, 52, 255);
            r = Math.round(v * 0.94);
            g = Math.round(v * 0.97);
            b = Math.round(Math.min(255, v * 1.05));
          } else {
            r = clamp(Math.round(r * scale), 0, 255);
            g = clamp(Math.round(g * scale), 0, 255);
            b = clamp(Math.round(b * scale), 0, 255);
            const hsv = rgbToHsv(r, g, b);
            const avg = (r + g + b) / 3;
            const satBoost = hsv.s > 0.08 ? 1.15 : 1.0;
            r = clamp(Math.round(avg + (r - avg) * satBoost), 46, 255);
            g = clamp(Math.round(avg + (g - avg) * satBoost), 46, 255);
            b = clamp(Math.round(avg + (b - avg) * satBoost), 46, 255);
          }
        }

        const isEye = faceBox
          ? (Math.hypot(nx - leftEyeXNorm, ny - eyeYNorm) < eyeRadiusNorm ||
             Math.hypot(nx - rightEyeXNorm, ny - eyeYNorm) < eyeRadiusNorm)
          : false;

        // Check if on outer boundary of the subject (for staged reveal)
        const isOuter =
          px > 2 && px < procW - 3 && py > 2 && py < procH - 3 &&
          (bgMask[p - 3] || bgMask[p + 3] || bgMask[p - procW * 3] || bgMask[p + procW * 3]);

        // Controlled 7% natural positional variation (no rigid square grid)
        const jx = nx + (Math.random() - 0.5) * minDist * 0.14;
        const jy = ny + (Math.random() - 0.5) * minDist * 0.14;

        const tier = isOuter ? 0 : (isEdge || isEye ? 1 : 2);
        const pt = { nx: jx, ny: jy, r, g, b, isEye, isEdge, tier };
        if (tier === 0) outerContourCandidates.push(pt);
        else if (tier === 1) edgeCandidates.push(pt);
        else interiorCandidates.push(pt);
      }
    }

    // Place drones via spatial hash
    const selected = [];
    const maxDrones = (imageMode === 'sketch' || imageMode === 'logo')
      ? (isMobilePerf ? 2200 : 3200)
      : (isMobilePerf ? 1900 : 2800);

    if (imageMode === 'sketch') {
      // Importance-weighted placement: outlines/visor/fingers/logos first, shading second
      for (let i = 0; i < sketchCandidates.length; i++) {
        sketchCandidates[i].sortKey = sketchCandidates[i].importance + Math.random() * 8;
      }
      sketchCandidates.sort((a, b) => b.sortKey - a.sortKey);
      for (let i = 0; i < sketchCandidates.length && selected.length < maxDrones; i++) {
        const pt = sketchCandidates[i];
        const reqDist = pt.tier === 0 ? minDist * 0.88 : (pt.tier === 1 ? minDist * 1.24 : minDist * 1.65);
        if (canPlaceDrone(pt.nx, pt.ny, reqDist)) {
          insertDrone(pt);
          selected.push(pt);
        }
      }
    } else {
      for (let i = 0; i < outerContourCandidates.length && selected.length < maxDrones; i++) {
        const pt = outerContourCandidates[i];
        if (canPlaceDrone(pt.nx, pt.ny, minDist * 1.04)) {
          insertDrone(pt);
          selected.push(pt);
        }
      }

      for (let i = 0; i < edgeCandidates.length && selected.length < maxDrones; i++) {
        const pt = edgeCandidates[i];
        if (canPlaceDrone(pt.nx, pt.ny, minDist)) {
          insertDrone(pt);
          selected.push(pt);
        }
      }

      for (let i = interiorCandidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = interiorCandidates[i];
        interiorCandidates[i] = interiorCandidates[j];
        interiorCandidates[j] = tmp;
      }

      for (let i = 0; i < interiorCandidates.length && selected.length < maxDrones; i++) {
        const pt = interiorCandidates[i];
        if (canPlaceDrone(pt.nx, pt.ny, minDist)) {
          insertDrone(pt);
          selected.push(pt);
        }
      }
    }

    // Optional ?debug=1 intermediate maps preview strip (hidden for normal visitors)
    if (new URLSearchParams(window.location.search).get('debug') === '1') {
      renderDebugPreviewStrip(procW, procH, data, bgMask, lum, edge, strokeMap, selected, imageMode);
    }

    return selected;
  }

  function renderDebugPreviewStrip(w, h, data, bgMask, lum, edge, strokeMap, selected, mode) {
    let strip = document.getElementById('debugStrip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'debugStrip';
      strip.style.cssText = 'position:fixed;top:12px;left:12px;max-width:calc(100vw - 72px);box-sizing:border-box;z-index:90;display:flex;flex-wrap:wrap;gap:6px;padding:6px;background:rgba(4,8,18,0.85);border:1px solid rgba(255,255,255,0.2);border-radius:10px;pointer-events:none;';
      document.body.appendChild(strip);
    }
    strip.innerHTML = '';
    const labels = ['Original', `BG(${mode})`, 'Gray', 'Edge', 'LineArt', 'Drones'];
    const tw = 72;
    const th = Math.max(40, Math.round((h / w) * tw));

    for (let m = 0; m < 6; m++) {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'text-align:center;color:#cbd5e1;font-size:10px;';
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.style.cssText = `width:${tw}px;height:${th}px;display:block;border-radius:4px;background:#02040a;`;
      const cx = c.getContext('2d');
      if (m < 5) {
        const out = cx.createImageData(w, h);
        for (let i = 0; i < w * h; i++) {
          const o = i * 4;
          if (m === 0) {
            out.data[o] = data[o]; out.data[o + 1] = data[o + 1]; out.data[o + 2] = data[o + 2]; out.data[o + 3] = 255;
          } else if (m === 1) {
            const fg = bgMask[i] ? 0 : 1;
            out.data[o] = data[o] * fg; out.data[o + 1] = data[o + 1] * fg; out.data[o + 2] = data[o + 2] * fg; out.data[o + 3] = 255;
          } else if (m === 2) {
            out.data[o] = out.data[o + 1] = out.data[o + 2] = lum[i]; out.data[o + 3] = 255;
          } else if (m === 3) {
            out.data[o] = out.data[o + 1] = out.data[o + 2] = edge[i]; out.data[o + 3] = 255;
          } else {
            out.data[o] = out.data[o + 1] = out.data[o + 2] = strokeMap[i]; out.data[o + 3] = 255;
          }
        }
        cx.putImageData(out, 0, 0);
      } else {
        cx.fillStyle = '#02040a';
        cx.fillRect(0, 0, w, h);
        for (let k = 0; k < selected.length; k++) {
          const pt = selected[k];
          cx.fillStyle = `rgb(${pt.r},${pt.g},${pt.b})`;
          cx.fillRect(((pt.nx + 1) * 0.5) * w, ((pt.ny + 1) * 0.5) * h, 2, 2);
        }
      }
      const lbl = document.createElement('div');
      lbl.textContent = labels[m];
      wrap.appendChild(c);
      wrap.appendChild(lbl);
      strip.appendChild(wrap);
    }
  }

  // ============================================================================
  // SINGLE-STROKE DRONE FONT LETTERING GENERATOR
  // ============================================================================
  const STROKE_FONT = {
    A: [[0,1, 0.5,0], [0.5,0, 1,1], [0.18,0.64, 0.82,0.64]],
    B: [[0,0, 0,1], [0,0, 0.72,0], [0.72,0, 0.92,0.14], [0.92,0.14, 0.92,0.34], [0.92,0.34, 0.72,0.48], [0,0.48, 0.76,0.48], [0.76,0.48, 0.96,0.62], [0.96,0.62, 0.96,0.86], [0.96,0.86, 0.74,1], [0.74,1, 0,1]],
    C: [[0.95,0.18, 0.72,0], [0.72,0, 0.28,0], [0.28,0, 0.05,0.2], [0.05,0.2, 0.05,0.8], [0.05,0.8, 0.28,1], [0.28,1, 0.72,1], [0.72,1, 0.95,0.82]],
    D: [[0,0, 0,1], [0,0, 0.65,0], [0.65,0, 0.95,0.24], [0.95,0.24, 0.95,0.76], [0.95,0.76, 0.65,1], [0.65,1, 0,1]],
    E: [[0.9,0, 0,0], [0,0, 0,1], [0,1, 0.9,1], [0,0.48, 0.72,0.48]],
    F: [[0.9,0, 0,0], [0,0, 0,1], [0,0.48, 0.72,0.48]],
    G: [[0.95,0.18, 0.72,0], [0.72,0, 0.28,0], [0.28,0, 0.05,0.2], [0.05,0.2, 0.05,0.8], [0.05,0.8, 0.28,1], [0.28,1, 0.76,1], [0.76,1, 0.95,0.82], [0.95,0.82, 0.95,0.54], [0.95,0.54, 0.54,0.54]],
    H: [[0,0, 0,1], [1,0, 1,1], [0,0.48, 1,0.48]],
    I: [[0.18,0, 0.82,0], [0.5,0, 0.5,1], [0.18,1, 0.82,1]],
    J: [[0.24,0, 0.88,0], [0.88,0, 0.88,0.78], [0.88,0.78, 0.64,1], [0.64,1, 0.26,1], [0.26,1, 0.08,0.8]],
    K: [[0,0, 0,1], [0.95,0, 0,0.52], [0.28,0.38, 0.98,1]],
    L: [[0,0, 0,1], [0,1, 0.88,1]],
    M: [[0,1, 0,0], [0,0, 0.5,0.58], [0.5,0.58, 1,0], [1,0, 1,1]],
    N: [[0,1, 0,0], [0,0, 1,1], [1,1, 1,0]],
    O: [[0.28,0, 0.72,0], [0.72,0, 0.96,0.22], [0.96,0.22, 0.96,0.78], [0.96,0.78, 0.72,1], [0.72,1, 0.28,1], [0.28,1, 0.04,0.78], [0.04,0.78, 0.04,0.22], [0.04,0.22, 0.28,0]],
    P: [[0,1, 0,0], [0,0, 0.72,0], [0.72,0, 0.95,0.15], [0.95,0.15, 0.95,0.38], [0.95,0.38, 0.72,0.52], [0.72,0.52, 0,0.52]],
    Q: [[0.28,0, 0.72,0], [0.72,0, 0.96,0.22], [0.96,0.22, 0.96,0.78], [0.96,0.78, 0.72,1], [0.72,1, 0.28,1], [0.28,1, 0.04,0.78], [0.04,0.78, 0.04,0.22], [0.04,0.22, 0.28,0], [0.62,0.68, 1.02,1.06]],
    R: [[0,1, 0,0], [0,0, 0.72,0], [0.72,0, 0.95,0.15], [0.95,0.15, 0.95,0.38], [0.95,0.38, 0.72,0.52], [0.72,0.52, 0,0.52], [0.5,0.52, 0.96,1]],
    S: [[0.92,0.16, 0.7,0], [0.7,0, 0.28,0], [0.28,0, 0.06,0.16], [0.06,0.16, 0.06,0.36], [0.06,0.36, 0.26,0.48], [0.26,0.48, 0.74,0.54], [0.74,0.54, 0.94,0.68], [0.94,0.68, 0.94,0.86], [0.94,0.86, 0.7,1], [0.7,1, 0.28,1], [0.28,1, 0.06,0.84]],
    T: [[0,0, 1,0], [0.5,0, 0.5,1]],
    U: [[0,0, 0,0.76], [0,0.76, 0.24,1], [0.24,1, 0.76,1], [0.76,1, 1,0.76], [1,0.76, 1,0]],
    V: [[0,0, 0.5,1], [0.5,1, 1,0]],
    W: [[0,0, 0.22,1], [0.22,1, 0.5,0.44], [0.5,0.44, 0.78,1], [0.78,1, 1,0]],
    X: [[0,0, 1,1], [1,0, 0,1]],
    Y: [[0,0, 0.5,0.52], [1,0, 0.5,0.52], [0.5,0.52, 0.5,1]],
    Z: [[0,0, 1,0], [1,0, 0,1], [0,1, 1,1]],
    '0': [[0.28,0, 0.72,0], [0.72,0, 0.95,0.22], [0.95,0.22, 0.95,0.78], [0.95,0.78, 0.72,1], [0.72,1, 0.28,1], [0.28,1, 0.05,0.78], [0.05,0.78, 0.05,0.22], [0.05,0.22, 0.28,0], [0.16,0.84, 0.84,0.16]],
    '1': [[0.26,0.18, 0.54,0], [0.54,0, 0.54,1], [0.22,1, 0.86,1]],
    '2': [[0.08,0.2, 0.28,0], [0.28,0, 0.74,0], [0.74,0, 0.94,0.2], [0.94,0.2, 0.94,0.4], [0.94,0.4, 0.06,1], [0.06,1, 0.96,1]],
    '3': [[0.08,0.14, 0.3,0], [0.3,0, 0.74,0], [0.74,0, 0.94,0.18], [0.94,0.18, 0.94,0.36], [0.94,0.36, 0.72,0.48], [0.42,0.48, 0.72,0.48], [0.72,0.48, 0.96,0.64], [0.96,0.64, 0.96,0.84], [0.96,0.84, 0.72,1], [0.72,1, 0.28,1], [0.28,1, 0.06,0.84]],
    '4': [[0.76,1, 0.76,0], [0.76,0, 0.06,0.68], [0.06,0.68, 0.98,0.68]],
    '5': [[0.92,0, 0.1,0], [0.1,0, 0.08,0.46], [0.08,0.46, 0.72,0.46], [0.72,0.46, 0.94,0.62], [0.94,0.62, 0.94,0.84], [0.94,0.84, 0.72,1], [0.72,1, 0.24,1], [0.24,1, 0.06,0.86]],
    '6': [[0.88,0.12, 0.66,0], [0.66,0, 0.28,0], [0.28,0, 0.06,0.22], [0.06,0.22, 0.06,0.8], [0.06,0.8, 0.28,1], [0.28,1, 0.74,1], [0.74,1, 0.94,0.82], [0.94,0.82, 0.94,0.62], [0.94,0.62, 0.74,0.48], [0.74,0.48, 0.06,0.48]],
    '7': [[0.06,0, 0.96,0], [0.96,0, 0.36,1]],
    '8': [[0.28,0, 0.72,0], [0.72,0, 0.92,0.16], [0.92,0.16, 0.92,0.34], [0.92,0.34, 0.72,0.48], [0.72,0.48, 0.28,0.48], [0.28,0.48, 0.08,0.34], [0.08,0.34, 0.08,0.16], [0.08,0.16, 0.28,0], [0.28,0.48, 0.06,0.64], [0.06,0.64, 0.06,0.84], [0.06,0.84, 0.28,1], [0.28,1, 0.72,1], [0.72,1, 0.94,0.84], [0.94,0.84, 0.94,0.64], [0.94,0.64, 0.72,0.48]],
    '9': [[0.94,0.52, 0.26,0.52], [0.26,0.52, 0.06,0.38], [0.06,0.38, 0.06,0.18], [0.06,0.18, 0.26,0], [0.26,0, 0.72,0], [0.72,0, 0.94,0.2], [0.94,0.2, 0.94,0.8], [0.94,0.8, 0.72,1], [0.72,1, 0.26,1], [0.26,1, 0.1,0.88]],
    '-': [[0.18,0.5, 0.82,0.5]],
    '.': [[0.44,0.92, 0.56,0.92], [0.5,0.86, 0.5,0.98]],
    "'": [[0.5,0, 0.44,0.26]],
    '&': [[0.84,0.22, 0.64,0], [0.64,0, 0.34,0], [0.34,0, 0.18,0.18], [0.18,0.18, 0.94,1], [0.94,0.56, 0.62,1], [0.62,1, 0.22,1], [0.22,1, 0.06,0.8], [0.06,0.8, 0.48,0.46]]
  };

  function generateNamePoints(nameText) {
    const clean = (nameText || '').trim().toUpperCase();
    if (!clean) return [];

    const charW = 1.0;
    const gap = 0.48;
    const spaceW = 0.72;

    // Measure total width in stroke-font units
    let totalUnits = 0;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      totalUnits += ch === ' ' ? spaceW : charW;
      if (i < clean.length - 1) totalUnits += gap;
    }
    if (totalUnits <= 0) return [];

    const pts = [];
    const step = 0.17; // Evenly spaced drone points along each stroke
    let cursor = -totalUnits * 0.5;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === ' ') {
        cursor += spaceW + gap;
        continue;
      }

      const strokes = STROKE_FONT[ch] || STROKE_FONT['-'];
      for (let s = 0; s < strokes.length; s++) {
        const [x1, y1, x2, y2] = strokes[s];
        const segLen = Math.hypot(x2 - x1, y2 - y1);
        const count = Math.max(2, Math.ceil(segLen / step));
        for (let k = 0; k <= count; k++) {
          const t = k / count;
          const lx = lerp(x1, x2, t);
          const ly = lerp(y1, y2, t);
          const nx = ((cursor + lx) / (totalUnits * 0.5));
          const ny = ly * 2 - 1;
          pts.push({
            nx,
            ny,
            // Warm golden-white drone lettering
            r: 255,
            g: 234 + Math.round(Math.random() * 18),
            b: 178 + Math.round(Math.random() * 42)
          });
        }
      }
      cursor += charW + gap;
    }

    return pts;
  }

  // ============================================================================
  // DRONE FORMATION & 3D GLOBE LAYOUT
  // ============================================================================
  function buildShowDrones() {
    state.glowSprites.clear();
    const portraitPts = state.portraitNormalized;
    const namePts = state.nameNormalized;
    const total = portraitPts.length + namePts.length;
    const drones = new Array(total);

    // Fibonacci sphere distribution for the 3D rotating globe
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < total; i++) {
      const isName = i >= portraitPts.length;
      const src = isName ? namePts[i - portraitPts.length] : portraitPts[i];

      const y = 1 - (i / Math.max(1, total - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;

      const sx = Math.cos(theta) * radiusAtY;
      const sy = y;
      const sz = Math.sin(theta) * radiusAtY;

      // Globe color (continental cyan/emerald/gold bands)
      const band = Math.sin(sx * 3.1 + sy * 2.4) + Math.cos(sz * 2.8);
      let gr = 56, gg = 189, gb = 248;
      if (band > 0.55) {
        gr = 52; gg = 211; gb = 153;
      } else if (band < -0.65) {
        gr = 129; gg = 140; gb = 248;
      }

      drones[i] = {
        sx, sy, sz,
        gr, gg, gb,
        nx: src.nx,
        ny: src.ny,
        lx: 0,
        ly: 0,
        tx: 0,
        ty: 0,
        arcX: (Math.random() - 0.5) * 90,
        arcY: -35 - Math.random() * 85,
        depthZ: (Math.random() - 0.5) * 0.14,
        brightVar: 0.84 + Math.random() * 0.24,
        r: src.r,
        g: src.g,
        b: src.b,
        isEye: Boolean(src.isEye),
        isName,
        tier: src.tier !== undefined ? src.tier : (isName ? 1 : 2),
        phase: Math.random() * Math.PI * 2,
        // Staged reveal: outer contours (tier 0) -> internal outlines (tier 1) -> fine details (tier 2)
        delay: (src.tier === 0 ? 0.0 : src.tier === 1 ? 0.42 : 0.78) + Math.random() * 0.35,
        size: isName ? 1.12 : (0.90 + Math.random() * 0.32)
      };
    }

    state.drones = drones;
    layoutDronesForViewport();
  }

  function layoutDronesForViewport() {
    const w = state.viewWidth;
    const h = state.viewHeight;
    const isPortraitScreen = h > w;
    const aspect = clamp(state.portraitAspect || 0.85, 0.35, 2.2);

    // Portrait Framing Check:
    // Reserve top margin, space for name underneath, and bottom city skyline/controls
    const hasName = state.nameNormalized.length > 0;
    const topMargin = h * 0.05;
    const bottomReserved = h * (hasName ? 0.25 : 0.19);
    const availH = Math.max(120, h - topMargin - bottomReserved);
    const availW = w * (isPortraitScreen ? 0.86 : 0.62);

    let boxW = availH * aspect;
    let boxH = availH;
    if (boxW > availW) {
      boxW = availW;
      boxH = boxW / aspect;
    }

    const cx = w * 0.5;
    const cy = topMargin + availH * 0.5;

    state.portraitBox = { cx, cy, w: boxW, h: boxH };

    // Auto-scale single-stroke name lettering to fit comfortably below the portrait
    const cleanLen = Math.max(1, (state.visitorName || '').trim().length);
    const maxNameW = Math.min(w * 0.86, Math.max(boxW * 1.15, 320));
    const idealNameH = clamp(Math.min(h * 0.055, maxNameW / (cleanLen * 1.15)), 22, 46);
    const nameW = Math.min(maxNameW, cleanLen * idealNameH * 0.95);
    const nameCy = cy + boxH * 0.5 + idealNameH * 0.92;

    for (let i = 0; i < state.drones.length; i++) {
      const d = state.drones[i];
      // Launch pad behind the city skyline
      d.lx = w * 0.12 + ((i * 73) % 1000) / 1000 * (w * 0.76);
      d.ly = h * 0.91 + (d.phase / (Math.PI * 2)) * (h * 0.06);

      if (d.isName) {
        d.tx = cx + d.nx * (nameW * 0.5);
        d.ty = nameCy + d.ny * (idealNameH * 0.5);
      } else {
        d.tx = cx + d.nx * (boxW * 0.5);
        d.ty = cy + d.ny * (boxH * 0.5);
      }
    }
  }

  // ============================================================================
  // REALISTIC FIREWORKS SYSTEM (WARM GOLD + SKY ILLUMINATION + VARIED BURSTS)
  // ============================================================================
  const FIREWORK_COLORS = [
    [255, 214, 128], // Warm champagne gold (primary)
    [255, 194, 96],  // Deep amber gold
    [255, 228, 168], // Soft ivory gold
    [130, 198, 255], // Subtle ice blue
    [248, 152, 186], // Subtle rose
    [156, 232, 198]  // Subtle seafoam
  ];

  state.skyFlashes = [];

  function pickFireworkTarget() {
    const w = state.viewWidth;
    const h = state.viewHeight;
    const box = state.portraitBox;

    // Place bursts in left, right, or upper-corner sky zones outside the portrait
    const leftEdge = Math.max(40, box.cx - box.w * 0.65);
    const rightEdge = Math.min(w - 40, box.cx + box.w * 0.65);
    const useLeft = Math.random() < 0.5;

    let tx;
    if (useLeft && leftEdge > 60) {
      tx = 45 + Math.random() * (leftEdge - 55);
    } else if (!useLeft && w - rightEdge > 60) {
      tx = rightEdge + 10 + Math.random() * (w - rightEdge - 55);
    } else {
      tx = useLeft ? w * (0.14 + Math.random() * 0.18) : w * (0.68 + Math.random() * 0.18);
    }

    const ty = h * (0.14 + Math.random() * 0.30);
    return { tx, ty };
  }

  function createBurst(x, y, silent = false) {
    // 60% warm golden bursts, 40% subtle colored bursts
    const colorIdx = Math.random() < 0.6
      ? Math.floor(Math.random() * 3)
      : 3 + Math.floor(Math.random() * 3);
    const color = FIREWORK_COLORS[colorIdx];
    const burstType = Math.random(); // <0.55 peony, <0.82 ring, else willow
    const sparkCount = 44 + Math.floor(Math.random() * 24);

    for (let i = 0; i < sparkCount; i++) {
      const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.12;
      let speed;
      if (burstType < 0.55) {
        speed = 1.4 + Math.random() * 3.5; // Peony
      } else if (burstType < 0.82) {
        speed = 2.6 + Math.random() * 0.8; // Crisp ring
      } else {
        speed = 1.1 + Math.random() * 2.6; // Willow droop
      }

      const isLargeSpark = Math.random() < 0.28;
      state.sparks.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: color[0],
        g: color[1],
        b: color[2],
        alpha: 0.95,
        decay: burstType >= 0.82 ? (0.010 + Math.random() * 0.008) : (0.014 + Math.random() * 0.011),
        size: isLargeSpark ? (1.25 + Math.random() * 0.65) : (0.65 + Math.random() * 0.45)
      });
    }

    // Soft environmental sky illumination around the burst
    state.skyFlashes.push({
      x,
      y,
      r: color[0],
      g: color[1],
      b: color[2],
      radius: Math.min(state.viewWidth, state.viewHeight) * 0.22,
      alpha: 0.12
    });

    if (!silent) {
      playFireworkBurstSound(0.85, x);
    }
  }

  function launchRocket() {
    const { tx, ty } = pickFireworkTarget();
    const startX = tx + (Math.random() - 0.5) * 45;
    const startY = state.viewHeight * 0.91;
    const color = FIREWORK_COLORS[Math.floor(Math.random() * 3)];

    state.rockets.push({
      x: startX,
      y: startY,
      px: startX,
      py: startY,
      tx,
      ty,
      vx: (tx - startX) / 40,
      vy: (ty - startY) / 40,
      r: color[0],
      g: color[1],
      b: color[2],
      life: 0,
      maxLife: 40
    });

    playLaunchSound(startX);
  }

  function updateFireworks(dt, elapsed) {
    const showT = elapsed % 27.5;
    if (showT >= 9.0 && showT <= 21.5 && elapsed >= state.nextFireworkTime && state.sparks.length < 360) {
      launchRocket();
      state.nextFireworkTime = elapsed + 1.15 + Math.random() * 1.4;
    }

    const dtNorm = dt * 60;

    for (let i = state.rockets.length - 1; i >= 0; i--) {
      const rk = state.rockets[i];
      rk.px = rk.x;
      rk.py = rk.y;
      rk.x += rk.vx * dtNorm;
      rk.y += rk.vy * dtNorm;
      rk.life += dtNorm;
      if (rk.life >= rk.maxLife) {
        createBurst(rk.x, rk.y, false);
        state.rockets.splice(i, 1);
      }
    }

    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const sp = state.sparks[i];
      sp.px = sp.x;
      sp.py = sp.y;
      sp.x += sp.vx * dtNorm;
      sp.y += sp.vy * dtNorm;
      sp.vx *= Math.pow(0.972, dtNorm);
      sp.vy = sp.vy * Math.pow(0.972, dtNorm) + 0.055 * dtNorm;
      sp.alpha -= sp.decay * dtNorm;
      if (sp.alpha <= 0.02) {
        state.sparks.splice(i, 1);
      }
    }

    for (let i = state.skyFlashes.length - 1; i >= 0; i--) {
      state.skyFlashes[i].alpha -= 0.004 * dtNorm;
      if (state.skyFlashes[i].alpha <= 0.003) {
        state.skyFlashes.splice(i, 1);
      }
    }
  }

  // ============================================================================
  // RENDERING (CINEMATIC NIGHT SKY, SKYLINE, 7-PHASE DRONES, FIREWORKS)
  // ============================================================================
  const DRONE_SPRITE_SIZE = 32;
  const DRONE_SPRITE_HALF = DRONE_SPRITE_SIZE * 0.5;
  const DRONE_SPRITE_CORE_R = 9.5;
  const DRONE_SPRITE_SCALE = DRONE_SPRITE_HALF / DRONE_SPRITE_CORE_R;
  const DRONE_SPRITE_CAP = 1024;

  /**
   * Returns a cached 32x32 offscreen sprite (soft halo + crisp core) for quantized RGB.
   */
  function getDroneSprite(r, g, b) {
    const qr = r & 0xFC;
    const qg = g & 0xFC;
    const qb = b & 0xFC;
    const key = (qr << 16) | (qg << 8) | qb;
    let sprite = state.glowSprites.get(key);
    if (sprite) return sprite;
    if (state.glowSprites.size >= DRONE_SPRITE_CAP) return null;

    sprite = document.createElement('canvas');
    sprite.width = DRONE_SPRITE_SIZE;
    sprite.height = DRONE_SPRITE_SIZE;
    const sctx = sprite.getContext('2d');
    if (!sctx) return null;

    sctx.fillStyle = `rgba(${qr}, ${qg}, ${qb}, 0.12)`;
    sctx.beginPath();
    sctx.arc(DRONE_SPRITE_HALF, DRONE_SPRITE_HALF, DRONE_SPRITE_CORE_R * 1.48, 0, Math.PI * 2);
    sctx.fill();

    sctx.fillStyle = `rgb(${qr}, ${qg}, ${qb})`;
    sctx.beginPath();
    sctx.arc(DRONE_SPRITE_HALF, DRONE_SPRITE_HALF, DRONE_SPRITE_CORE_R, 0, Math.PI * 2);
    sctx.fill();

    state.glowSprites.set(key, sprite);
    return sprite;
  }

  function renderScene(targetCtx, w, h, elapsed, customSparks = null) {
    // Subtle cinematic camera drift & gentle zoom during live playback (steady for Save PNG)
    const isLive = !customSparks && elapsed > 0;
    const camZoom = isLive ? (1.0 + 0.016 * Math.sin((elapsed % 27.5) / 27.5 * Math.PI)) : 1.0;
    const camDx = isLive ? Math.sin(elapsed * 0.14) * 3.0 : 0;
    const camDy = isLive ? Math.cos(elapsed * 0.11) * 2.0 : 0;

    targetCtx.save();
    if (isLive) {
      targetCtx.translate(w * 0.5 + camDx, h * 0.5 + camDy);
      targetCtx.scale(camZoom, camZoom);
      targetCtx.translate(-w * 0.5, -h * 0.5);
    }

    // 1. Deep Midnight-Blue / Near-Black Night Sky Gradient
    const skyGrad = targetCtx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, '#010206');
    skyGrad.addColorStop(0.50, '#030712');
    skyGrad.addColorStop(0.82, '#081022');
    skyGrad.addColorStop(1, '#101a30');
    targetCtx.fillStyle = skyGrad;
    targetCtx.fillRect(-20, -20, w + 40, h + 40);

    // 2. Sparse Distant Stars
    for (let i = 0; i < state.stars.length; i++) {
      const st = state.stars[i];
      const twinkle = 0.75 + 0.25 * Math.sin(elapsed * st.speed + st.phase);
      targetCtx.fillStyle = `rgba(215, 228, 250, ${(st.baseAlpha * twinkle).toFixed(3)})`;
      targetCtx.fillRect(st.x, st.y, st.r, st.r);
    }

    // 3. Soft Fireworks Environmental Sky Illumination (behind skyline & drones)
    if (!customSparks) {
      for (let i = 0; i < state.skyFlashes.length; i++) {
        const fl = state.skyFlashes[i];
        const fg = targetCtx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.radius);
        fg.addColorStop(0, `rgba(${fl.r}, ${fl.g}, ${fl.b}, ${fl.alpha.toFixed(3)})`);
        fg.addColorStop(1, `rgba(${fl.r}, ${fl.g}, ${fl.b}, 0)`);
        targetCtx.fillStyle = fg;
        targetCtx.beginPath();
        targetCtx.arc(fl.x, fl.y, fl.radius, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }

    // 4. Photorealistic Multi-Layer City Skyline
    if (state.skylineCanvas) {
      targetCtx.drawImage(state.skylineCanvas, 0, 0, w, h);
    }

    // 4. Fireworks Rockets & Sparks (with velocity trails, no floating blobs)
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'screen';

    if (!customSparks) {
      for (let i = 0; i < state.rockets.length; i++) {
        const rk = state.rockets[i];
        targetCtx.strokeStyle = `rgba(${rk.r}, ${rk.g}, ${rk.b}, 0.75)`;
        targetCtx.lineWidth = 1.6;
        targetCtx.beginPath();
        targetCtx.moveTo(rk.px - rk.vx * 3, rk.py - rk.vy * 3);
        targetCtx.lineTo(rk.x, rk.y);
        targetCtx.stroke();
      }
    }

    const sparksList = customSparks || state.sparks;
    for (let i = 0; i < sparksList.length; i++) {
      const sp = sparksList[i];
      const a = clamp(sp.alpha, 0, 1);
      if (sp.px !== undefined) {
        targetCtx.strokeStyle = `rgba(${sp.r}, ${sp.g}, ${sp.b}, ${(a * 0.78).toFixed(3)})`;
        targetCtx.lineWidth = sp.size;
        targetCtx.beginPath();
        targetCtx.moveTo(sp.px, sp.py);
        targetCtx.lineTo(sp.x, sp.y);
        targetCtx.stroke();
      }
      targetCtx.fillStyle = `rgba(${sp.r}, ${sp.g}, ${sp.b}, ${(a * 0.92).toFixed(3)})`;
      targetCtx.beginPath();
      targetCtx.arc(sp.x, sp.y, sp.size * 0.75, 0, Math.PI * 2);
      targetCtx.fill();
    }
    targetCtx.restore();

    // 5. 7-Phase 27-Second Drone Choreography
    const showT = customSparks ? 14.0 : (elapsed % 27.5);
    const globeR = Math.min(w, h) * 0.23;
    const globeCx = w * 0.5;
    const globeCy = h * 0.42;
    const rotY = showT * 0.72;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const tiltX = 0.24;
    const cosX = Math.cos(tiltX);
    const sinX = Math.sin(tiltX);

    // Subtle natural eye blink during Hold (always open at t = 14s for Save)
    const blinkCycle = showT % 4.6;
    const isBlinking = showT > 12.0 && showT < 21.0 && Math.abs(showT - 14.0) > 0.4 && blinkCycle > 4.35 && blinkCycle < 4.52;

    const drones = state.drones;
    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];

      // 3D Globe position
      const rx = d.sx * cosY - d.sz * sinY;
      const rz = d.sx * sinY + d.sz * cosY;
      const ry = d.sy * cosX - rz * sinX;
      const depth = d.sy * sinX + rz * cosX;
      const persp = 1 / (1 - depth * 0.26);
      const gx = globeCx + rx * globeR * persp;
      const gy = globeCy + ry * globeR * persp;

      let px, py, r, g, b, alpha, radius;

      if (showT < 3.0) {
        // PHASE 1 — LAUNCH: Drones ignite behind skyline & ascend to globe
        const t = easeInOutCubic(clamp((showT - d.delay * 0.6) / 2.3, 0, 1));
        const arc = Math.sin(t * Math.PI);
        px = lerp(d.lx, gx, t) + d.arcX * 0.35 * arc;
        py = lerp(d.ly, gy, t);
        r = d.gr; g = d.gg; b = d.gb;
        alpha = clamp(t * 1.15, 0, 1) * (0.45 + (depth + 1) * 0.25);
        radius = d.size * (0.8 + persp * 0.2);
      } else if (showT < 6.5) {
        // PHASE 2 — GLOBE: 3D rotating globe
        px = gx;
        py = gy;
        r = d.gr; g = d.gg; b = d.gb;
        alpha = 0.45 + (depth + 1) * 0.26;
        radius = d.size * (0.8 + persp * 0.2);
      } else if (showT < 10.5) {
        // PHASE 3 — TRANSFORMATION: Smooth curved 3D flight paths from globe to formation
        const rawT = clamp((showT - (6.5 + d.delay * 0.65)) / 3.15, 0, 1);
        const t = easeInOutCubic(rawT);
        const omt = 1 - t;
        // Quadratic Bezier control point with subtle helical swirl
        const swirl = Math.sin(rawT * Math.PI) * 28;
        const ctrlX = (gx + d.tx) * 0.5 + d.arcX + Math.cos(d.phase) * swirl;
        const ctrlY = (gy + d.ty) * 0.5 + d.arcY + Math.sin(d.phase) * swirl * 0.5;
        px = omt * omt * gx + 2 * omt * t * ctrlX + t * t * d.tx;
        py = omt * omt * gy + 2 * omt * t * ctrlY + t * t * d.ty;
        r = Math.round(lerp(d.gr, d.r, t));
        g = Math.round(lerp(d.gg, d.g, t));
        b = Math.round(lerp(d.gb, d.b, t));
        alpha = lerp(0.5 + (depth + 1) * 0.24, 0.90, t);
        radius = d.size * lerp(0.85 + persp * 0.18, 1.0 + d.depthZ, t);
      } else if (showT < 21.0) {
        // PHASE 4 & 5 — REVEAL & HOLD: Crisp formation with tiny natural hover
        const revealT = clamp((showT - 10.5) / 1.5, 0, 1);
        const hoverAmp = 0.42;
        px = d.tx + Math.sin(showT * 1.7 + d.phase) * hoverAmp;
        py = d.ty + Math.cos(showT * 1.4 + d.phase * 1.3) * hoverAmp;
        r = d.r; g = d.g; b = d.b;
        alpha = lerp(0.86, 0.94, revealT) * (1 + d.depthZ * 0.6);
        if (isBlinking && d.isEye) alpha *= 0.22;
        radius = d.size * (1.0 + d.depthZ);
      } else if (showT < 24.5) {
        // PHASE 6 — TRANSFORMATION BACK: Disassemble into flying drones
        const t = easeInOutCubic(clamp((showT - (21.0 + d.delay * 0.6)) / 2.8, 0, 1));
        const arc = Math.sin(t * Math.PI);
        px = lerp(d.tx, gx, t) - d.arcX * 0.8 * arc;
        py = lerp(d.ty, gy, t) + d.arcY * 0.6 * arc;
        r = Math.round(lerp(d.r, d.gr, t));
        g = Math.round(lerp(d.g, d.gg, t));
        b = Math.round(lerp(d.b, d.gb, t));
        alpha = lerp(0.90, 0.65, t);
        radius = d.size;
      } else {
        // PHASE 7 — RETURN: Descend gracefully back behind skyline & fade
        const t = easeInOutCubic(clamp((showT - (24.5 + d.delay * 0.4)) / 2.2, 0, 1));
        px = lerp(gx, d.lx, t);
        py = lerp(gy, d.ly, t);
        r = d.gr; g = d.gg; b = d.gb;
        alpha = (1 - t) * 0.72;
        radius = d.size * 0.85;
      }

      alpha = clamp(alpha * d.brightVar, 0, 1);
      if (alpha <= 0.02) continue;

      const sprite = getDroneSprite(r, g, b);
      if (sprite) {
        const drawSize = radius * 2 * DRONE_SPRITE_SCALE;
        const half = drawSize * 0.5;
        targetCtx.globalAlpha = alpha;
        targetCtx.drawImage(sprite, px - half, py - half, drawSize, drawSize);
      } else {
        targetCtx.globalAlpha = 1;
        // Restrained atmospheric halo (no candle blow-out)
        targetCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * 0.12).toFixed(3)})`;
        targetCtx.beginPath();
        targetCtx.arc(px, py, radius * 1.48, 0, Math.PI * 2);
        targetCtx.fill();

        // Crisp individual airborne drone LED point
        targetCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        targetCtx.beginPath();
        targetCtx.arc(px, py, radius, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }

    targetCtx.restore();
  }

  // ============================================================================
  // ANIMATION LOOP (SINGLE RAF, ZERO DUPLICATION)
  // ============================================================================
  function frame(now) {
    if (!state.isPlaying) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastFrameTime) / 1000));
    state.lastFrameTime = now;
    state.elapsed = (now - state.showStartTime) / 1000;

    updateFireworks(dt, state.elapsed);

    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    renderScene(ctx, state.viewWidth, state.viewHeight, state.elapsed);
    ctx.restore();

    state.rafId = requestAnimationFrame(frame);
  }

  function startShowAnimation() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }

    state.rockets = [];
    state.sparks = [];
    state.skyFlashes = [];
    state.nextFireworkTime = 9.2;
    state.showStartTime = performance.now();
    state.lastFrameTime = state.showStartTime;
    state.elapsed = 0;
    state.isPlaying = true;

    welcomeScreen.classList.add('hidden');
    controlBar.classList.remove('hidden');
    btnExit.classList.remove('hidden');
    resetControlsFadeTimer();

    state.rafId = requestAnimationFrame(frame);
  }

  function exitDroneShow() {
    state.isPlaying = false;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    state.rockets = [];
    state.sparks = [];
    state.skyFlashes = [];
    clearTimeout(state.fadeTimer);

    nameModal.classList.add('hidden');
    controlBar.classList.add('hidden');
    btnExit.classList.add('hidden');
    welcomeScreen.classList.remove('hidden');

    drawIdleSky();
  }

  // ============================================================================
  // SAVE / DOWNLOAD PNG AT t = 14s (SILENT, NON-DISRUPTIVE)
  // ============================================================================
  function saveShowSnapshot() {
    if (state.drones.length === 0) return;

    const w = state.viewWidth;
    const h = state.viewHeight;
    const dpr = state.dpr;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = Math.max(1, Math.floor(w * dpr));
    exportCanvas.height = Math.max(1, Math.floor(h * dpr));
    const ectx = exportCanvas.getContext('2d', { alpha: false });
    ectx.scale(dpr, dpr);

    // Generate 6 newly generated silent fireworks bursts around the portrait
    const snapshotSparks = [];
    for (let b = 0; b < 6; b++) {
      const { tx, ty } = pickFireworkTarget();
      const color = FIREWORK_COLORS[b % FIREWORK_COLORS.length];
      const count = 56;
      const age = 10 + Math.random() * 14;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = 1.6 + Math.random() * 3.6;
        const x = tx + Math.cos(angle) * speed * age * 0.85;
        const y = ty + Math.sin(angle) * speed * age * 0.85 + 0.03 * age * age;
        snapshotSparks.push({
          x,
          y,
          px: x - Math.cos(angle) * speed * 1.8,
          py: y - Math.sin(angle) * speed * 1.8,
          r: color[0],
          g: color[1],
          b: color[2],
          alpha: 0.72 + Math.random() * 0.25,
          size: 0.9 + Math.random() * 0.85
        });
      }
    }

    // Render finished portrait at t = 14s (eyes open, name visible, skyline visible)
    renderScene(ectx, w, h, 14.0, snapshotSparks);

    const filename = sanitizeFilename(state.visitorName);
    exportCanvas.toBlob((blob) => {
      if (!blob) {
        showToast('Could not export snapshot image');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`Saved ${filename}`);
    }, 'image/png');
  }

  // ============================================================================
  // FILE UPLOAD & VALIDATION WORKFLOW
  // ============================================================================
  const VALID_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  const VALID_EXT = /\.(jpe?g|png|webp)$/i;
  const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB safeguard

  function handleSelectedFile(file) {
    clearError();
    if (!file) return;

    if (!VALID_MIME.has(file.type) && !VALID_EXT.test(file.name || '')) {
      showError('Please choose a valid JPG, JPEG, PNG, or WebP image.');
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      showError('Image is larger than 20 MB. Please choose a smaller photo for smooth browser processing.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      loadAndValidateImage(dataUrl, file.name || 'Uploaded Portrait');
    };
    reader.onerror = () => {
      showError('Could not read the selected file. Please try another photo.');
    };
    reader.readAsDataURL(file);
  }

  function loadAndValidateImage(src, displayName, autoStart = false) {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      if (img.naturalWidth < 32 || img.naturalHeight < 32) {
        showError('Image is too small. Please upload a portrait at least 32x32 pixels.');
        return;
      }

      // Dispose previous portrait state cleanly
      state.selectedDataUrl = src;
      state.selectedFileName = displayName;
      state.loadedImage = img;

      previewImage.src = src;
      previewFileName.textContent = displayName;
      updatePreviewName();

      uploadPrompt.classList.add('hidden');
      previewContainer.classList.remove('hidden');
      generateBtn.disabled = false;

      if (autoStart || state.isPlaying) {
        generateAndLaunchShow();
      }
    };

    img.onerror = () => {
      showError('Failed to load this image. Please try a different JPG, PNG, or WebP file.');
    };

    img.src = src;
  }

  function updatePreviewName() {
    const nm = nameInput.value.trim();
    if (nm) {
      previewNameDisplay.textContent = `Name: ${nm}`;
      previewNameDisplay.classList.remove('hidden');
    } else {
      previewNameDisplay.classList.add('hidden');
    }
  }

  function generateAndLaunchShow() {
    if (!state.loadedImage) return;
    ensureAudioContext();

    state.visitorName = nameInput.value.trim();
    loadingText.textContent = 'Analyzing portrait & calibrating drones…';
    loadingOverlay.classList.remove('hidden');

    // Yield one frame so the loading indicator paints smoothly
    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          state.portraitNormalized = processUploadedImage(state.loadedImage);
          if (!state.portraitNormalized || state.portraitNormalized.length < 40) {
            throw new Error('Insufficient foreground detail');
          }
          state.nameNormalized = generateNamePoints(state.visitorName);
          buildShowDrones();
          loadingOverlay.classList.add('hidden');
          startShowAnimation();
        } catch (err) {
          loadingOverlay.classList.add('hidden');
          welcomeScreen.classList.remove('hidden');
          controlBar.classList.add('hidden');
          if (err && err.name === 'SecurityError') {
            showError('This remote image blocks cross-origin pixel access (CORS). Please download it and upload the file directly.');
          } else {
            showError('Could not extract a clear portrait from this image. Please try another photo.');
          }
        }
      }, 30);
    });
  }

  // ============================================================================
  // CONTROLS FADE & MODAL INTERACTIONS
  // ============================================================================
  function resetControlsFadeTimer() {
    controlBar.classList.remove('faded');
    clearTimeout(state.fadeTimer);
    if (!state.isPlaying || !nameModal.classList.contains('hidden')) return;
    state.fadeTimer = setTimeout(() => {
      controlBar.classList.add('faded');
    }, 3500);
  }

  function openNameModal() {
    modalNameInput.value = state.visitorName;
    nameModal.classList.remove('hidden');
    controlBar.classList.remove('faded');
    clearTimeout(state.fadeTimer);
    modalNameInput.focus();
    modalNameInput.select();
  }

  function closeNameModal() {
    nameModal.classList.add('hidden');
    resetControlsFadeTimer();
  }

  function applyUpdatedName() {
    const updated = modalNameInput.value.trim();
    state.visitorName = updated;
    nameInput.value = updated;
    updatePreviewName();
    state.nameNormalized = generateNamePoints(updated);
    buildShowDrones();
    closeNameModal();
    showToast(updated ? `Name updated to "${updated}"` : 'Name cleared');
  }

  // ============================================================================
  // EVENT LISTENERS
  // ============================================================================
  window.addEventListener('resize', resizeCanvas);

  // Welcome screen & file upload
  choosePhotoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.value = '';
    fileInput.click();
  });

  changePhotoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.value = '';
    fileInput.click();
  });

  dropZone.addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
  });

  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.value = '';
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectedFile(e.target.files[0]);
    }
  });

  nameInput.addEventListener('input', updatePreviewName);

  generateBtn.addEventListener('click', generateAndLaunchShow);

  // Drop zone local highlight
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-active');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-active');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-active');
    globalDropOverlay.classList.add('hidden');
    state.dragCounter = 0;
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectedFile(e.dataTransfer.files[0]);
    }
  });

  // Global drag-and-drop anywhere on page
  window.addEventListener('dragenter', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
      state.dragCounter++;
      globalDropOverlay.classList.remove('hidden');
    }
  });

  window.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  window.addEventListener('dragleave', () => {
    state.dragCounter = Math.max(0, state.dragCounter - 1);
    if (state.dragCounter === 0) {
      globalDropOverlay.classList.add('hidden');
    }
  });

  window.addEventListener('drop', (e) => {
    e.preventDefault();
    state.dragCounter = 0;
    globalDropOverlay.classList.add('hidden');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectedFile(e.dataTransfer.files[0]);
    }
  });

  // Control Bar & Exit Actions
  btnExit.addEventListener('click', exitDroneShow);

  btnPhoto.addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
  });

  btnName.addEventListener('click', openNameModal);
  cancelNameBtn.addEventListener('click', closeNameModal);
  applyNameBtn.addEventListener('click', applyUpdatedName);

  modalNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyUpdatedName();
    } else if (e.key === 'Escape') {
      closeNameModal();
    }
  });

  btnReplay.addEventListener('click', () => {
    if (state.drones.length > 0) {
      ensureAudioContext();
      startShowAnimation();
    }
  });

  btnSave.addEventListener('click', saveShowSnapshot);

  btnSound.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    try {
      localStorage.setItem('droneShowSound', state.soundEnabled ? 'on' : 'off');
    } catch {}
    if (state.soundEnabled) {
      ensureAudioContext();
    }
    updateSoundUI();
    showToast(state.soundEnabled ? 'Sound enabled' : 'Sound muted');
  });

  // Wake control bar on pointer/touch activity
  ['mousemove', 'touchstart', 'pointerdown'].forEach((evt) => {
    window.addEventListener(evt, resetControlsFadeTimer, { passive: true });
  });

  // Keyboard shortcuts (Escape, U, N, R, S, M)
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (!state.isPlaying) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      if (!nameModal.classList.contains('hidden')) {
        closeNameModal();
      } else {
        exitDroneShow();
      }
      return;
    }

    const key = e.key.toLowerCase();
    if (key === 'u') {
      e.preventDefault();
      btnPhoto.click();
    } else if (key === 'n') {
      e.preventDefault();
      openNameModal();
    } else if (key === 'r') {
      e.preventDefault();
      btnReplay.click();
    } else if (key === 's') {
      e.preventDefault();
      saveShowSnapshot();
    } else if (key === 'm') {
      e.preventDefault();
      btnSound.click();
    }
  });

  // ============================================================================
  // INITIALIZATION & URL PARAMETERS (?photo=<url>&name=<text>)
  // ============================================================================
  function drawIdleSky() {
    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    renderScene(ctx, state.viewWidth, state.viewHeight, 0);
    ctx.restore();
  }

  function init() {
    resizeCanvas();
    updateSoundUI();
    drawIdleSky();

    const params = new URLSearchParams(window.location.search);
    const paramName = params.get('name');
    const paramPhoto = params.get('photo');

    if (paramName) {
      nameInput.value = paramName.slice(0, 24);
      state.visitorName = nameInput.value.trim();
    }

    if (paramPhoto) {
      loadAndValidateImage(paramPhoto, 'URL Portrait', true);
    }
  }

  init();
})();
