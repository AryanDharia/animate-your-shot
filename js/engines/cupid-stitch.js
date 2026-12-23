/**
 * js/engines/cupid-stitch.js — STYLE 5: Cupid Stitch Engine
 * Transforms the uploaded photograph into a luminous silk-thread portrait
 * stitched by tiny animated cupids beneath a dreamy night sky, followed by
 * a glowing script name-writing finale and Web Audio lullaby.
 */
(() => {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // ==========================================================================
  // SIMPLIFIED CENTERLINE GLYPH STROKES (0..1 normalized box)
  // ==========================================================================
  const GLYPHS = {
    A: [[[0.1,1],[0.5,0.05],[0.9,1]], [[0.25,0.65],[0.75,0.65]]],
    B: [[[0.15,1],[0.15,0.05],[0.65,0.05],[0.8,0.22],[0.65,0.48],[0.15,0.48]], [[0.65,0.48],[0.85,0.72],[0.68,1],[0.15,1]]],
    C: [[[0.85,0.2],[0.55,0.05],[0.22,0.22],[0.15,0.52],[0.24,0.82],[0.55,0.98],[0.85,0.82]]],
    D: [[[0.18,0.05],[0.18,1]], [[0.18,0.05],[0.65,0.1],[0.85,0.35],[0.85,0.68],[0.65,0.95],[0.18,1]]],
    E: [[[0.8,0.05],[0.2,0.05],[0.2,1],[0.82,1]], [[0.2,0.5],[0.68,0.5]]],
    F: [[[0.8,0.05],[0.2,0.05],[0.2,1]], [[0.2,0.5],[0.68,0.5]]],
    G: [[[0.82,0.2],[0.52,0.05],[0.2,0.22],[0.15,0.55],[0.25,0.86],[0.58,0.98],[0.85,0.8],[0.85,0.55],[0.55,0.55]]],
    H: [[[0.18,0.05],[0.18,1]], [[0.82,0.05],[0.82,1]], [[0.18,0.5],[0.82,0.5]]],
    I: [[[0.3,0.05],[0.7,0.05]], [[0.5,0.05],[0.5,1]], [[0.3,1],[0.7,1]]],
    J: [[[0.75,0.05],[0.75,0.72],[0.55,0.98],[0.28,0.92],[0.18,0.72]]],
    K: [[[0.2,0.05],[0.2,1]], [[0.82,0.05],[0.22,0.55],[0.85,1]]],
    L: [[[0.22,0.05],[0.22,1],[0.82,1]]],
    M: [[[0.12,1],[0.22,0.05],[0.5,0.58],[0.78,0.05],[0.88,1]]],
    N: [[[0.18,1],[0.18,0.05],[0.82,1],[0.82,0.05]]],
    O: [[[0.5,0.05],[0.82,0.25],[0.85,0.55],[0.72,0.88],[0.5,0.98],[0.22,0.85],[0.15,0.52],[0.25,0.2],[0.5,0.05]]],
    P: [[[0.2,1],[0.2,0.05],[0.68,0.05],[0.84,0.25],[0.7,0.5],[0.2,0.5]]],
    Q: [[[0.5,0.05],[0.82,0.25],[0.85,0.55],[0.7,0.88],[0.48,0.98],[0.2,0.84],[0.15,0.5],[0.26,0.2],[0.5,0.05]], [[0.58,0.72],[0.88,1.02]]],
    R: [[[0.2,1],[0.2,0.05],[0.68,0.05],[0.82,0.24],[0.68,0.48],[0.2,0.48]], [[0.52,0.48],[0.84,1]]],
    S: [[[0.8,0.18],[0.52,0.05],[0.24,0.16],[0.24,0.38],[0.76,0.58],[0.78,0.84],[0.5,0.98],[0.2,0.84]]],
    T: [[[0.12,0.05],[0.88,0.05]], [[0.5,0.05],[0.5,1]]],
    U: [[[0.18,0.05],[0.18,0.72],[0.38,0.98],[0.64,0.98],[0.82,0.72],[0.82,0.05]]],
    V: [[[0.15,0.05],[0.5,0.98],[0.85,0.05]]],
    W: [[[0.1,0.05],[0.3,0.98],[0.5,0.42],[0.7,0.98],[0.9,0.05]]],
    X: [[[0.15,0.05],[0.85,1]], [[0.85,0.05],[0.15,1]]],
    Y: [[[0.15,0.05],[0.5,0.52],[0.85,0.05]], [[0.5,0.52],[0.5,1]]],
    Z: [[[0.16,0.05],[0.84,0.05],[0.16,1],[0.84,1]]],
    ' ': []
  };

  function buildNameStrokes(name, centerX, baseY, fontSize) {
    const clean = (name || '').trim().toUpperCase().slice(0, 22);
    if (!clean) return [];
    const charW = fontSize * 0.68;
    const gap = fontSize * 0.16;
    const totalW = clean.length * charW + Math.max(0, clean.length - 1) * gap;
    let curX = centerX - totalW * 0.5;
    const strokes = [];

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const glyph = GLYPHS[ch] || GLYPHS[' '];
      if (glyph && glyph.length) {
        for (let s = 0; s < glyph.length; s++) {
          const pts = glyph[s].map(([gx, gy]) => ({
            x: curX + gx * charW,
            y: baseY - fontSize + gy * fontSize
          }));
          if (pts.length >= 2) strokes.push(pts);
        }
      } else if (ch !== ' ') {
        // Fallback small decorative wave for unsupported punctuation/digits
        strokes.push([
          { x: curX + charW * 0.2, y: baseY - fontSize * 0.35 },
          { x: curX + charW * 0.5, y: baseY - fontSize * 0.55 },
          { x: curX + charW * 0.8, y: baseY - fontSize * 0.35 }
        ]);
      }
      curX += charW + gap;
    }
    return strokes;
  }

  // ==========================================================================
  // HILBERT CURVE ORDERING FOR COHERENT CUPID REGIONS
  // ==========================================================================
  function hilbertIndex(n, x, y) {
    let d = 0;
    for (let s = n >> 1; s > 0; s >>= 1) {
      const rx = (x & s) > 0 ? 1 : 0;
      const ry = (y & s) > 0 ? 1 : 0;
      d += s * s * ((3 * rx) ^ ry);
      if (ry === 0) {
        if (rx === 1) {
          x = s - 1 - x;
          y = s - 1 - y;
        }
        const t = x; x = y; y = t;
      }
    }
    return d;
  }

  // ==========================================================================
  // ENGINE STATE
  // ==========================================================================
  let canvas = null;
  let ctx = null;
  let app = null;
  let cfg = {};
  let getCachedAnalysis = null;
  let sourceImage = null;
  let visitorName = '';
  let reducedMotion = false;

  let viewW = 1280;
  let viewH = 800;
  let dpr = 1;
  let rafId = null;
  let isActive = false;
  let lastTime = 0;
  let elapsed = 0;
  let animTime = 0; // Unscaled clock for continuous wing flapping, bobbing & steering
  let speedBoost = 1.0;

  // Offscreen portrait & glow canvases
  let portraitCanvas = null;
  let portraitCtx = null;
  let revealCanvas = null;
  let revealCtx = null;
  let glowCanvas = null;
  let glowCtx = null;
  let lastGlowRefresh = -10;

  let portraitW = 460;
  let portraitH = 560;
  let drawRect = { x: 0, y: 0, w: 400, h: 500 };

  // Thread geometry & spatial strips
  let threadPaths = []; // { pts, color, width, alpha, isHighlight, region }
  let revealedCount = 0;
  let stitchDuration = 15.0;

  // Sky & atmosphere
  let stars = [];
  let clouds = [];
  let glitter = [];
  let hearts = [];

  // Cupids (strict single-team lifecycle: ENTERING -> STITCHING -> TRANSITIONING -> EXITING -> GONE)
  let cupids = [];
  let cupidConfigCount = 28;
  let wingFrames = []; // Pre-rendered wing flap canvases
  let nameStrokes = [];
  let nameProgress = 0;
  let nameDone = false;
  let finaleTriggered = false;
  let exitTriggered = false;
  let writerExitTriggered = false;
  let idleAfterFinish = 0;

  // Web Audio
  let audioCtx = null;
  let masterGain = null;
  let soundEnabled = true;
  let audioStarted = false;
  let nextBeatTime = 0;
  let barStep = 0;
  let lastPluckSection = -1;
  let lastNameNoteIdx = -1;

  // ==========================================================================
  // WEB AUDIO LULLABY (68 BPM, D-MAJOR 8-BAR PROGRESSION, NO EXTERNAL FILES)
  // ==========================================================================
  const D_MAJ_CHORDS = [
    [146.83, 220.00, 293.66, 369.99], // Dmaj
    [123.47, 185.00, 246.94, 329.63], // Bm7
    [98.00,  196.00, 246.94, 293.66], // Gmaj
    [110.00, 220.00, 277.18, 329.63], // A
    [146.83, 220.00, 293.66, 369.99], // Dmaj
    [185.00, 277.18, 369.99, 440.00], // F#m
    [196.00, 246.94, 293.66, 369.99], // Gmaj7
    [110.00, 220.00, 277.18, 329.63]  // A
  ];
  const ARP_SCALE = [587.33, 659.25, 739.99, 880.00, 987.77, 1174.66];

  function loadSessionSoundPref() {
    try {
      const saved = sessionStorage.getItem('ays_cupid_sound');
      if (saved !== null) soundEnabled = saved === '1';
    } catch {}
  }

  function saveSessionSoundPref() {
    try {
      sessionStorage.setItem('ays_cupid_sound', soundEnabled ? '1' : '0');
    } catch {}
  }

  function ensureAudio() {
    if (!soundEnabled || !isActive) return null;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.18;
        masterGain.connect(audioCtx.destination);
        nextBeatTime = audioCtx.currentTime + 0.05;
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTone(freq, dur, type, gainVal, detune = 0, when = 0) {
    if (!audioCtx || !masterGain || !soundEnabled || audioCtx.state !== 'running') return;
    const t = when || audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (detune) osc.detune.setValueAtTime(detune, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + Math.min(0.08, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function scheduleLullaby() {
    if (!audioCtx || !soundEnabled || audioCtx.state !== 'running') return;
    const beatDur = 60 / 68; // ~0.882s per beat
    while (nextBeatTime < audioCtx.currentTime + 0.25) {
      const bar = Math.floor(barStep / 4) % 8;
      const beatInBar = barStep % 4;
      const chord = D_MAJ_CHORDS[bar];

      if (beatInBar === 0) {
        // Soft sine bass + warm detuned pad
        playTone(chord[0] * 0.5, beatDur * 3.8, 'sine', 0.22, 0, nextBeatTime);
        playTone(chord[1], beatDur * 3.6, 'triangle', 0.08, -6, nextBeatTime);
        playTone(chord[2], beatDur * 3.6, 'triangle', 0.08, 6, nextBeatTime);
      }
      // Music-box arpeggio
      const arpFreq = chord[beatInBar % chord.length] * 2;
      playTone(arpFreq, beatDur * 1.1, 'sine', 0.06, 0, nextBeatTime);
      if (beatInBar === 2) {
        playTone(ARP_SCALE[(bar * 2) % ARP_SCALE.length], beatDur * 1.6, 'sine', 0.045, 0, nextBeatTime + beatDur * 0.5);
      }
      nextBeatTime += beatDur;
      barStep++;
    }
  }

  function stopAudio() {
    audioStarted = false;
    if (audioCtx) {
      try { audioCtx.close(); } catch {}
      audioCtx = null;
      masterGain = null;
    }
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    saveSessionSoundPref();
    if (soundEnabled) {
      audioStarted = true;
      ensureAudio();
    } else {
      stopAudio();
    }
    if (app && app.updateSoundUI) app.updateSoundUI(soundEnabled);
    if (app && app.showToast) app.showToast(soundEnabled ? 'Cupid Stitch lullaby on' : 'Sound muted', 1800);
  }

  // ==========================================================================
  // PRE-RENDERED CUPID WING FRAMES
  // ==========================================================================
  function buildWingFrames() {
    wingFrames = [];
    for (let f = 0; f < 10; f++) {
      const c = document.createElement('canvas');
      c.width = 48;
      c.height = 38;
      const wctx = c.getContext('2d');
      const angle = Math.sin((f / 10) * Math.PI * 2) * 0.48;
      const lift = Math.cos((f / 10) * Math.PI * 2) * 1.8;
      wctx.save();
      wctx.translate(24, 21 + lift);
      wctx.rotate(angle);
      wctx.fillStyle = 'rgba(255, 242, 252, 0.90)';
      wctx.beginPath();
      wctx.ellipse(-10, -4, 12, 5.8, -0.42, 0, Math.PI * 2);
      wctx.fill();
      wctx.fillStyle = 'rgba(244, 180, 232, 0.58)';
      wctx.beginPath();
      wctx.ellipse(-8, 2.5, 8.5, 4.2, -0.18, 0, Math.PI * 2);
      wctx.fill();
      wctx.restore();
      wingFrames.push(c);
    }
  }

  function drawCupid(c) {
    if (c.state === 'GONE') return;

    // Visual silk thread extending from golden needle tip to active stitch point
    if (c.showThread && c.threadTipX !== null && c.threadTipY !== null) {
      const nx = c.x + Math.cos(c.bank) * 13 * c.scale;
      const ny = c.y + Math.sin(c.bank) * 13 * c.scale + 7 * c.scale;
      ctx.save();
      ctx.strokeStyle = c.threadColor || 'rgba(249, 168, 212, 0.72)';
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      const midX = (nx + c.threadTipX) * 0.5 + Math.sin(c.wingPhase * 0.6) * 4;
      const midY = (ny + c.threadTipY) * 0.5 + 6;
      ctx.quadraticCurveTo(midX, midY, c.threadTipX, c.threadTipY);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.bank);
    const sc = c.scale || 1;
    // Gentle facing flip based on horizontal direction without snapping size
    ctx.scale(sc * c.facing, sc);

    // Soft pink glow
    ctx.fillStyle = 'rgba(244, 114, 182, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    // Independent per-cupid wing flap frame
    const frameIdx = ((Math.floor(c.wingPhase) % wingFrames.length) + wingFrames.length) % wingFrames.length;
    const wf = wingFrames[frameIdx];
    if (wf) {
      ctx.drawImage(wf, -28, -19, 30, 24);
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(wf, -28, -19, 30, 24);
      ctx.restore();
    }

    // Chubby pink body + lilac sash
    ctx.fillStyle = '#fbcfe8';
    ctx.beginPath();
    ctx.ellipse(0, 5, 6.2, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-4.5, 1);
    ctx.lineTo(4.5, 9);
    ctx.stroke();

    // Round baby face
    ctx.fillStyle = '#fde2e4';
    ctx.beginPath();
    ctx.arc(0, -4.5, 6.2, 0, Math.PI * 2);
    ctx.fill();

    // Golden curls
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(-4.2, -8.5, 2.8, 0, Math.PI * 2);
    ctx.arc(0, -10, 3.1, 0, Math.PI * 2);
    ctx.arc(4.2, -8.5, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Rosy cheeks & sparkly eyes
    ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
    ctx.beginPath();
    ctx.arc(-3.5, -3.2, 1.5, 0, Math.PI * 2);
    ctx.arc(3.5, -3.2, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3b0764';
    ctx.beginPath();
    ctx.arc(-2.1, -4.8, 0.9, 0, Math.PI * 2);
    ctx.arc(2.1, -4.8, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Small smile
    ctx.strokeStyle = '#9d174d';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(0, -3.2, 1.8, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // Tiny golden needle + pink heart tip
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(4, 3);
    ctx.lineTo(13, 8);
    ctx.stroke();

    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(13.5, 8.2, 1.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ==========================================================================
  // PORTRAIT SEGMENTATION & SILK THREAD GENERATION
  // ==========================================================================
  function enrichThreadColor(r, g, b, lum) {
    // Keep dark hair/clothing close to real brown-black tones with restrained plum/wine/copper/chestnut
    if (lum < 0.22) {
      return [
        clamp(Math.round(r * 0.95 + 16), 12, 85),
        clamp(Math.round(g * 0.88 + 8), 10, 68),
        clamp(Math.round(b * 0.92 + 12), 14, 78)
      ];
    }
    const avg = (r + g + b) / 3;
    const satBoost = 1.18;
    return [
      clamp(Math.round(avg + (r - avg) * satBoost + 6), 0, 255),
      clamp(Math.round(avg + (g - avg) * satBoost + 2), 0, 255),
      clamp(Math.round(avg + (b - avg) * satBoost + 5), 0, 255)
    ];
  }

  function buildPortraitThreads() {
    let w = 460;
    let h = 560;
    let data = null;

    try {
      const analysis = getCachedAnalysis ? getCachedAnalysis(460) : null;
      if (analysis && analysis.data && analysis.width > 0 && analysis.height > 0) {
        w = analysis.width;
        h = analysis.height;
        data = analysis.data;
      } else if (sourceImage) {
        const iw = sourceImage.naturalWidth || sourceImage.width || 460;
        const ih = sourceImage.naturalHeight || sourceImage.height || 560;
        const scale = Math.min(1, 460 / Math.max(iw, ih));
        w = Math.max(64, Math.round(iw * scale));
        h = Math.max(64, Math.round(ih * scale));
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const octx = off.getContext('2d');
        octx.drawImage(sourceImage, 0, 0, w, h);
        data = octx.getImageData(0, 0, w, h).data;
        off.width = 0; off.height = 0;
      }
    } catch {
      data = null;
    }

    if (!data) {
      threadPaths = [];
      return;
    }

    portraitW = w;
    portraitH = h;
    const total = w * h;
    const lum = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const o = i * 4;
      lum[i] = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
    }

    // 1. Estimate background colour from top + side edges & flood-fill soft matte
    let br = 0, bg = 0, bb = 0, bCount = 0;
    for (let x = 0; x < w; x++) {
      const o = x * 4;
      if (data[o + 3] > 80) { br += data[o]; bg += data[o + 1]; bb += data[o + 2]; bCount++; }
    }
    for (let y = 1; y < Math.floor(h * 0.75); y++) {
      for (const x of [0, w - 1]) {
        const o = (y * w + x) * 4;
        if (data[o + 3] > 80) { br += data[o]; bg += data[o + 1]; bb += data[o + 2]; bCount++; }
      }
    }
    if (bCount > 0) { br /= bCount; bg /= bCount; bb /= bCount; }

    const bgMask = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qh = 0, qt = 0;
    const trySeed = (idx) => {
      if (bgMask[idx]) return;
      const o = idx * 4;
      if (data[o + 3] < 80 || Math.hypot(data[o] - br, data[o + 1] - bg, data[o + 2] - bb) < 42) {
        bgMask[idx] = 1;
        queue[qt++] = idx;
      }
    };
    for (let x = 0; x < w; x++) trySeed(x);
    for (let y = 1; y < Math.floor(h * 0.85); y++) { trySeed(y * w); trySeed(y * w + w - 1); }

    while (qh < qt) {
      const idx = queue[qh++];
      const x = idx % w, y = (idx / w) | 0;
      const nbs = [x > 0 ? idx - 1 : -1, x < w - 1 ? idx + 1 : -1, y > 0 ? idx - w : -1, y < h - 1 ? idx + w : -1];
      for (let k = 0; k < 4; k++) {
        const ni = nbs[k];
        if (ni < 0 || bgMask[ni]) continue;
        const no = ni * 4;
        if (data[no + 3] < 80 || Math.hypot(data[no] - br, data[no + 1] - bg, data[no + 2] - bb) < 44) {
          bgMask[ni] = 1;
          queue[qt++] = ni;
        }
      }
    }

    let fgCount = 0;
    for (let i = 0; i < total; i++) if (!bgMask[i]) fgCount++;
    if (fgCount < total * 0.08) bgMask.fill(0); // Fallback when background & subject match

    // Soft matte with bottom 11% & outer 15% side fade
    const matte = new Float32Array(total);
    for (let y = 0; y < h; y++) {
      const ny = y / h;
      const botFade = ny > 0.89 ? 1 - smoothstep(0.89, 1.0, ny) : 1;
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const sideFade = nx < 0.15 ? smoothstep(0, 0.15, nx) : (nx > 0.85 ? 1 - smoothstep(0.85, 1.0, nx) : 1);
        const idx = y * w + x;
        matte[idx] = (bgMask[idx] ? 0.04 : 1.0) * botFade * sideFade;
      }
    }

    // 2. Gradients & local orientation (structure tensor approximation)
    const gxArr = new Float32Array(total);
    const gyArr = new Float32Array(total);
    const edgeArr = new Float32Array(total);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const gx = lum[idx + 1] - lum[idx - 1];
        const gy = lum[idx + w] - lum[idx - w];
        gxArr[idx] = gx;
        gyArr[idx] = gy;
        edgeArr[idx] = Math.hypot(gx, gy);
      }
    }

    // 3. Generate curved thread paths in 3 passes
    const densityScale = cfg.threadDensity || 1.0;
    const rawPaths = [];

    const tracePass = (spacing, lineWidth, baseAlpha, edgeMin, maxSteps) => {
      const step = Math.max(2, Math.round(spacing / densityScale));
      for (let sy = 4; sy < h - 4; sy += step) {
        for (let sx = 4; sx < w - 4; sx += step) {
          const sIdx = sy * w + sx;
          if (matte[sIdx] < 0.14) continue;
          if (edgeMin > 0 && edgeArr[sIdx] < edgeMin) continue;

          const o0 = sIdx * 4;
          const r0 = data[o0], g0 = data[o0 + 1], b0 = data[o0 + 2];
          const [er, eg, eb] = enrichThreadColor(r0, g0, b0, lum[sIdx]);
          const pts = [{ x: sx, y: sy }];
          let cx = sx, cy = sy;

          for (let st = 0; st < maxSteps; st++) {
            const ix = clamp(Math.round(cx), 1, w - 2);
            const iy = clamp(Math.round(cy), 1, h - 2);
            const idx = iy * w + ix;
            const gx = gxArr[idx], gy = gyArr[idx];
            // Tangent perpendicular to gradient
            let tx = -gy, ty = gx;
            const mag = Math.hypot(tx, ty);
            if (mag < 0.01) {
              tx = 0.85;
              ty = 0.52;
            } else {
              tx /= mag;
              ty /= mag;
            }
            cx += tx * 3.2;
            cy += ty * 3.2;
            if (cx < 2 || cx >= w - 2 || cy < 2 || cy >= h - 2) break;
            const nIdx = Math.round(cy) * w + Math.round(cx);
            if (matte[nIdx] < 0.12) break;
            const no = nIdx * 4;
            if (Math.hypot(data[no] - r0, data[no + 1] - g0, data[no + 2] - b0) > 62) break;
            pts.push({ x: cx, y: cy });
          }

          if (pts.length >= 2) {
            const isHi = lum[sIdx] > 0.72 && Math.random() < 0.22;
            rawPaths.push({
              pts,
              color: isHi ? `rgb(${Math.min(255, er + 32)},${Math.min(255, eg + 26)},${Math.min(255, eb + 28)})` : `rgb(${er},${eg},${eb})`,
              width: lineWidth,
              alpha: clamp(baseAlpha * matte[sIdx], 0.15, 0.96),
              hilbert: hilbertIndex(64, clamp(Math.floor((sx / w) * 63), 0, 63), clamp(Math.floor((sy / h) * 63), 0, 63))
            });
          }
        }
      }
    };

    // Pass 1: Underlay (~5.5px spacing, 6.5px width, alpha ~0.9)
    tracePass(5.5, 6.5, 0.88, 0, 5);
    // Pass 2: Main weave (~3.6px spacing, 1.5px width)
    tracePass(3.6, 1.5, 0.84, 0, 7);
    // Pass 3: Fine detail on strong edges (eyes, brows, lips, hair)
    tracePass(2.8, 1.15, 0.92, 0.14, 8);

    rawPaths.sort((a, b) => a.hilbert - b.hilbert);
    threadPaths = rawPaths;

    // Bake complete portrait offscreen canvas + clean progressive reveal canvas
    if (!portraitCanvas) portraitCanvas = document.createElement('canvas');
    portraitCanvas.width = w;
    portraitCanvas.height = h;
    portraitCtx = portraitCanvas.getContext('2d');
    portraitCtx.clearRect(0, 0, w, h);

    if (!revealCanvas) revealCanvas = document.createElement('canvas');
    revealCanvas.width = w;
    revealCanvas.height = h;
    revealCtx = revealCanvas.getContext('2d');
    revealCtx.clearRect(0, 0, w, h);

    if (!glowCanvas) glowCanvas = document.createElement('canvas');
    glowCanvas.width = Math.max(64, Math.round(w * 0.5));
    glowCanvas.height = Math.max(64, Math.round(h * 0.5));
    glowCtx = glowCanvas.getContext('2d');
    glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);

    // Pre-bake full portrait for instant reduced-motion / fast-forward support
    portraitCtx.lineCap = 'round';
    portraitCtx.lineJoin = 'round';
    for (let i = 0; i < threadPaths.length; i++) {
      const tp = threadPaths[i];
      portraitCtx.globalAlpha = tp.alpha;
      portraitCtx.strokeStyle = tp.color;
      portraitCtx.lineWidth = tp.width;
      portraitCtx.beginPath();
      portraitCtx.moveTo(tp.pts[0].x, tp.pts[0].y);
      for (let p = 1; p < tp.pts.length; p++) {
        portraitCtx.lineTo(tp.pts[p].x, tp.pts[p].y);
      }
      portraitCtx.stroke();
    }
    portraitCtx.globalAlpha = 1;
  }

  // ==========================================================================
  // SCENE SETUP (SKY, STARS, CLOUDS, CUPIDS)
  // ==========================================================================
  function initAtmosphere() {
    stars = Array.from({ length: 220 }, () => ({
      x: Math.random() * viewW,
      y: Math.random() * viewH * 0.86,
      r: 0.5 + Math.random() * 1.3,
      a: 0.25 + Math.random() * 0.65,
      sp: 0.8 + Math.random() * 2.2,
      ph: Math.random() * 6.28,
      sparkle: Math.random() < 0.08
    }));

    clouds = Array.from({ length: 7 }, (_, i) => ({
      x: (i / 7) * viewW,
      y: viewH * (0.14 + Math.random() * 0.55),
      rx: 120 + Math.random() * 140,
      ry: 28 + Math.random() * 26,
      vx: 3 + Math.random() * 4,
      a: 0.035 + Math.random() * 0.04
    }));

    glitter = Array.from({ length: 34 }, () => ({
      x: Math.random() * viewW,
      y: viewH * (0.55 + Math.random() * 0.45),
      vy: 12 + Math.random() * 18,
      r: 1.0 + Math.random() * 1.5,
      gold: Math.random() < 0.5,
      ph: Math.random() * 6.28
    }));
  }

  function layoutDrawRect() {
    const isMobile = viewW < 640;
    const aspect = portraitW / Math.max(1, portraitH);
    const maxW = viewW * (isMobile ? 0.84 : 0.64);
    const maxH = viewH * (visitorName ? (isMobile ? 0.56 : 0.64) : 0.72);
    let w = maxH * aspect;
    let h = maxH;
    if (w > maxW) {
      w = maxW;
      h = w / Math.max(0.2, aspect);
    }
    drawRect = {
      x: (viewW - w) * 0.5,
      y: (viewH - h) * (visitorName ? 0.38 : 0.44),
      w,
      h
    };
    const fontSize = Math.min(viewH * 0.12, isMobile ? viewW * 0.10 : 76);
    nameStrokes = buildNameStrokes(visitorName, viewW * 0.5, drawRect.y + drawRect.h + fontSize * 1.15, fontSize);
  }

  function getThreadPathPoint(idx, progress, swayOffset = 0) {
    if (!threadPaths.length) {
      return {
        x: drawRect.x + drawRect.w * 0.5,
        y: drawRect.y + drawRect.h * 0.5,
        color: '#f9a8d4'
      };
    }
    const tp = threadPaths[clamp(idx, 0, threadPaths.length - 1)];
    const pts = (tp && tp.pts && tp.pts.length) ? tp.pts : [{ x: portraitW * 0.5, y: portraitH * 0.5 }];
    const maxSeg = Math.max(0, pts.length - 1);
    const f = clamp(progress, 0, 1) * maxSeg;
    const i0 = Math.floor(f);
    const i1 = Math.min(maxSeg, i0 + 1);
    const t = f - i0;
    const px = lerp(pts[i0].x, pts[i1].x, t);
    const py = lerp(pts[i0].y, pts[i1].y, t);
    const sx = drawRect.w / Math.max(1, portraitW);
    const sy = drawRect.h / Math.max(1, portraitH);
    return {
      x: drawRect.x + swayOffset + px * sx,
      y: drawRect.y + py * sy,
      color: (tp && tp.color) ? tp.color : '#f9a8d4'
    };
  }

  function pickRegionTarget(c, swayOffset = 0) {
    if (c.workDone || !threadPaths.length) {
      c.showThread = false;
      return;
    }
    const idx = clamp(c.currentThreadIdx, c.regionStart, Math.max(c.regionStart, c.regionEnd - 1));
    const pt = getThreadPathPoint(idx, c.threadProgress, swayOffset);
    c.stitchAnchorX = pt.x;
    c.stitchAnchorY = pt.y;
    c.threadTipX = pt.x;
    c.threadTipY = pt.y;
    c.threadColor = pt.color;
    c.tx = pt.x;
    c.ty = pt.y;
  }

  function commitThreadPath(idx) {
    if (!revealCtx || idx < 0 || idx >= threadPaths.length) return;
    const tp = threadPaths[idx];
    if (!tp || !tp.pts || tp.pts.length < 2) return;
    revealCtx.lineCap = 'round';
    revealCtx.lineJoin = 'round';
    revealCtx.globalAlpha = tp.alpha;
    revealCtx.strokeStyle = tp.color;
    revealCtx.lineWidth = tp.width;
    revealCtx.beginPath();
    revealCtx.moveTo(tp.pts[0].x, tp.pts[0].y);
    for (let p = 1; p < tp.pts.length; p++) {
      revealCtx.lineTo(tp.pts[p].x, tp.pts[p].y);
    }
    revealCtx.stroke();
    revealCtx.globalAlpha = 1;
  }

  function drawPartialActivePath(idx, progress, swayOffset) {
    if (!ctx || idx < 0 || idx >= threadPaths.length || progress <= 0.01) return;
    const tp = threadPaths[idx];
    if (!tp || !tp.pts || tp.pts.length < 2) return;
    const sx = drawRect.w / Math.max(1, portraitW);
    const sy = drawRect.h / Math.max(1, portraitH);
    const pts = tp.pts;
    const maxSeg = pts.length - 1;
    const f = clamp(progress, 0, 1) * maxSeg;
    const lastFull = Math.floor(f);
    const frac = f - lastFull;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = tp.alpha;
    ctx.strokeStyle = tp.color;
    ctx.lineWidth = Math.max(0.9, tp.width * ((sx + sy) * 0.5));
    ctx.beginPath();
    ctx.moveTo(drawRect.x + swayOffset + pts[0].x * sx, drawRect.y + pts[0].y * sy);
    for (let p = 1; p <= lastFull; p++) {
      ctx.lineTo(drawRect.x + swayOffset + pts[p].x * sx, drawRect.y + pts[p].y * sy);
    }
    if (lastFull < maxSeg && frac > 0) {
      const ex = lerp(pts[lastFull].x, pts[lastFull + 1].x, frac);
      const ey = lerp(pts[lastFull].y, pts[lastFull + 1].y, frac);
      ctx.lineTo(drawRect.x + swayOffset + ex * sx, drawRect.y + ey * sy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function beginCupidExit(c, staggerDelay) {
    if (c.state === 'EXITING' || c.state === 'GONE' || c.exitStarted) return;
    c.exitStarted = true;
    c.exitDelay = staggerDelay;
    c.showThread = false;
    c.state = 'EXITING';
    // Choose a unique outward/upward exit arc away from the portrait center
    const cx = drawRect.x + drawRect.w * 0.5;
    const cy = drawRect.y + drawRect.h * 0.45;
    let dx = c.x - cx;
    let dy = c.y - cy;
    if (Math.hypot(dx, dy) < 20) {
      const ang = (c.id / Math.max(1, cupidConfigCount)) * Math.PI * 2;
      dx = Math.cos(ang);
      dy = Math.sin(ang) - 0.5;
    }
    const len = Math.max(1, Math.hypot(dx, dy));
    dx /= len;
    dy = (dy / len) - 0.35; // Gentle upward drift
    const norm = Math.max(1, Math.hypot(dx, dy));
    dx /= norm;
    dy /= norm;
    // Guarantee exit target lies far outside the viewport so every cupid reaches GONE cleanly
    const dist = Math.max(viewW, viewH) * 1.25 + 260;
    c.exitX = c.x + dx * dist;
    c.exitY = c.y + dy * dist;
    c.exitCurveSign = (c.id % 2 === 0 ? 1 : -1) * (0.45 + Math.random() * 0.65);
  }

  function steerCupid(c, targetX, targetY, maxSpeed, accel, dt, curveBias = 0) {
    const dx = targetX - c.x;
    const dy = targetY - c.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return dist;

    // Smooth arrival deceleration + gentle curved lateral steering
    const desiredSpeed = Math.min(maxSpeed, dist * 2.8 + 18);
    let dvx = (dx / dist) * desiredSpeed;
    let dvy = (dy / dist) * desiredSpeed;

    if (curveBias !== 0 && dist > 35) {
      const px = -dy / dist;
      const py = dx / dist;
      const lateral = Math.min(1, dist / 240) * maxSpeed * 0.38 * curveBias;
      dvx += px * lateral;
      dvy += py * lateral;
    }

    const blend = clamp(accel * dt, 0, 1);
    c.vx = lerp(c.vx, dvx, blend);
    c.vy = lerp(c.vy, dvy, blend);

    const speed = Math.hypot(c.vx, c.vy);
    if (speed > maxSpeed) {
      const s = maxSpeed / speed;
      c.vx *= s;
      c.vy *= s;
    }

    c.x += c.vx * dt;
    c.y += c.vy * dt;

    // Smooth banking & facing without snapping
    const targetBank = clamp(c.vx * 0.0020, -0.32, 0.32);
    c.bank = lerp(c.bank, targetBank, clamp(dt * 6, 0, 1));
    if (Math.abs(c.vx) > 22) {
      const targetFacing = c.vx >= 0 ? 1 : -1;
      c.facing = lerp(c.facing, targetFacing, clamp(dt * 4.5, 0, 1));
      if (Math.abs(c.facing) < 0.25) c.facing = targetFacing * 0.25;
    }
    return dist;
  }

  function initCupids() {
    const isMobile = viewW < 640;
    cupidConfigCount = isMobile ? 16 : 28;
    const totalThreads = Math.max(1, threadPaths.length);
    const regionSize = Math.max(1, Math.floor(totalThreads / cupidConfigCount));

    cupids = new Array(cupidConfigCount);
    for (let i = 0; i < cupidConfigCount; i++) {
      // Spread spawn points cleanly around left, right, and upper sky perimeter
      const side = i % 3;
      const startX = side === 0
        ? -45 - Math.random() * 60
        : (side === 1 ? viewW + 45 + Math.random() * 60 : viewW * (0.12 + Math.random() * 0.76));
      const startY = side === 2
        ? -45 - Math.random() * 50
        : viewH * (0.08 + Math.random() * 0.68);

      const regionStart = i * regionSize;
      const regionEnd = i === cupidConfigCount - 1
        ? totalThreads
        : Math.min(totalThreads, (i + 1) * regionSize);
      const ownedCount = Math.max(0, regionEnd - regionStart);
      const emptyQueue = threadPaths.length === 0 || ownedCount === 0;

      const c = {
        id: i,
        state: 'ENTERING',
        x: startX,
        y: startY,
        vx: 0,
        vy: 0,
        bank: 0,
        facing: startX < viewW * 0.5 ? 1 : -1,
        tx: drawRect.x + drawRect.w * 0.5,
        ty: drawRect.y + drawRect.h * 0.5,
        stitchAnchorX: drawRect.x + drawRect.w * 0.5,
        stitchAnchorY: drawRect.y + drawRect.h * 0.5,
        regionStart,
        regionEnd,
        currentThreadIdx: regionStart,
        threadProgress: 0,
        // Per-cupid stitching speed calibrated for ~15s coordinated completion
        pathsPerSec: Math.max(0.5, ownedCount / (stitchDuration * (0.88 + Math.random() * 0.24))),
        workDone: emptyQueue,
        enterDelay: (i / cupidConfigCount) * 0.55 + Math.random() * 0.25,
        stitchTimer: 0.7 + Math.random() * 1.1,
        transitionTimer: 0,
        exitDelay: 0,
        exitStarted: false,
        exitX: startX,
        exitY: -120,
        exitCurveSign: i % 2 === 0 ? 1 : -1,
        maxSpeed: (isMobile ? 165 : 210) * (0.85 + Math.random() * 0.34),
        accel: 3.8 + Math.random() * 2.2,
        bobAmp: 3.5 + Math.random() * 4.0,
        bobFreq: 1.9 + Math.random() * 1.4,
        bobPhase: Math.random() * Math.PI * 2,
        wingPhase: Math.random() * 10,
        wingSpeed: 13 + Math.random() * 7,
        hoverRadius: 6 + Math.random() * 6,
        hoverAngle: Math.random() * Math.PI * 2,
        hoverDir: i % 2 === 0 ? 1 : -1,
        scale: (isMobile ? 0.80 : 0.94) * (0.9 + Math.random() * 0.2),
        writer: i === 0,
        showThread: false,
        threadTipX: null,
        threadTipY: null,
        threadColor: '#f9a8d4'
      };
      pickRegionTarget(c, 0);
      cupids[i] = c;
    }
  }

  function resetAnimation() {
    elapsed = 0;
    animTime = 0;
    speedBoost = 1.0;
    revealedCount = 0;
    nameProgress = 0;
    nameDone = false;
    finaleTriggered = false;
    exitTriggered = false;
    writerExitTriggered = false;
    idleAfterFinish = 0;
    lastGlowRefresh = -10;
    lastPluckSection = -1;
    lastNameNoteIdx = -1;
    hearts = [];
    if (revealCtx && revealCanvas) {
      revealCtx.clearRect(0, 0, revealCanvas.width, revealCanvas.height);
    }
    if (glowCtx && glowCanvas) {
      glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    }
    initCupids();
  }

  // ==========================================================================
  // RENDER LOOP
  // ==========================================================================
  function drawSkyAndAtmosphere(dt) {
    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, '#05030b');
    grad.addColorStop(0.55, '#120822');
    grad.addColorStop(1, '#1c0b2e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Faint blue & magenta atmospheric haze + portrait violet aura
    const aura = ctx.createRadialGradient(
      drawRect.x + drawRect.w * 0.5,
      drawRect.y + drawRect.h * 0.48,
      20,
      drawRect.x + drawRect.w * 0.5,
      drawRect.y + drawRect.h * 0.5,
      Math.max(drawRect.w, drawRect.h) * 0.85
    );
    aura.addColorStop(0, 'rgba(139, 92, 246, 0.16)');
    aura.addColorStop(0.55, 'rgba(217, 70, 239, 0.06)');
    aura.addColorStop(1, 'rgba(5, 3, 11, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, viewW, viewH);

    // Stars & 4-point sparkles
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = s.a * (0.65 + 0.35 * Math.sin(elapsed * s.sp + s.ph));
      ctx.fillStyle = `rgba(245, 240, 255, ${tw.toFixed(3)})`;
      if (s.sparkle && tw > 0.55) {
        const sr = s.r * 2.4;
        ctx.fillRect(s.x - sr, s.y - 0.5, sr * 2, 1);
        ctx.fillRect(s.x - 0.5, s.y - sr, 1, sr * 2);
      } else {
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
    }

    // Slow moonlit clouds
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      cl.x += cl.vx * dt;
      if (cl.x - cl.rx > viewW) cl.x = -cl.rx;
      ctx.fillStyle = `rgba(196, 181, 253, ${cl.a})`;
      ctx.beginPath();
      ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft violet-grey bottom cloud bank
    const bankGrad = ctx.createLinearGradient(0, viewH * 0.78, 0, viewH);
    bankGrad.addColorStop(0, 'rgba(46, 32, 68, 0)');
    bankGrad.addColorStop(1, 'rgba(58, 44, 82, 0.72)');
    ctx.fillStyle = bankGrad;
    ctx.fillRect(0, viewH * 0.78, viewW, viewH * 0.22);

    // Rising gold & pink glitter
    for (let i = 0; i < glitter.length; i++) {
      const g = glitter[i];
      g.y -= g.vy * dt;
      if (g.y < viewH * 0.1) {
        g.y = viewH + 10;
        g.x = Math.random() * viewW;
      }
      const a = 0.3 + 0.35 * Math.sin(elapsed * 3 + g.ph);
      ctx.fillStyle = g.gold ? `rgba(253, 224, 71, ${a.toFixed(2)})` : `rgba(244, 114, 182, ${a.toFixed(2)})`;
      ctx.fillRect(g.x, g.y, g.r, g.r);
    }
  }

  function refreshGlowIfNeeded() {
    if (!glowCtx || !revealCanvas) return;
    if (animTime - lastGlowRefresh > 0.35) {
      lastGlowRefresh = animTime;
      glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
      glowCtx.save();
      glowCtx.filter = 'blur(4px)';
      glowCtx.drawImage(revealCanvas, 0, 0, glowCanvas.width, glowCanvas.height);
      glowCtx.restore();
    }
  }

  function updateCupids(dt, stitchSpeed, swayOffset, stitchingDone, nameActive, tipX, tipY) {
    // Trigger non-writer exits EXACTLY ONCE when ALL cupid work queues complete
    if (stitchingDone && !exitTriggered) {
      exitTriggered = true;
      for (let i = 0; i < cupids.length; i++) {
        const c = cupids[i];
        if (nameStrokes.length > 0 && c.writer) {
          c.showThread = false;
          c.state = 'TRANSITIONING';
        } else {
          beginCupidExit(c, 0.05 + (i / Math.max(1, cupids.length)) * 0.95);
        }
      }
    }

    // Trigger writer exit EXACTLY ONCE after name-writing completes
    if (nameDone && !writerExitTriggered) {
      writerExitTriggered = true;
      for (let i = 0; i < cupids.length; i++) {
        if (cupids[i].writer) beginCupidExit(cupids[i], 0.25);
      }
    }

    // Update every cupid independently (strictly zero spawning)
    const minSpacing = viewW < 640 ? 24 : 30;
    for (let i = 0; i < cupids.length; i++) {
      const c = cupids[i];
      if (c.state === 'GONE') continue;

      // Wings ALWAYS flap independently regardless of state
      c.wingPhase += dt * c.wingSpeed;
      const bobY = Math.sin(animTime * c.bobFreq + c.bobPhase) * c.bobAmp;

      // Writer cupid handling during name-writing finale (only while name is actively drawing)
      if (stitchingDone && nameActive && !nameDone && c.writer && c.state !== 'EXITING') {
        c.showThread = false;
        c.state = 'STITCHING';
        steerCupid(c, tipX - 11, tipY - 15 + bobY * 0.4, c.maxSpeed * 1.25, 7.5, dt, 0);
        drawCupid(c);
        continue;
      }

      if (c.state === 'ENTERING') {
        if (c.enterDelay > 0) {
          c.enterDelay -= dt;
          continue;
        }
        c.showThread = false;
        pickRegionTarget(c, swayOffset);
        const d = steerCupid(c, c.stitchAnchorX, c.stitchAnchorY + bobY * 0.5, c.maxSpeed * 1.35, c.accel * 1.3, dt, c.exitCurveSign * 0.45);
        if (d < 34) {
          c.state = 'STITCHING';
        }
      } else if (c.state === 'STITCHING') {
        if (c.workDone) {
          c.showThread = false;
          // Gentle waiting hover near last stitch while peers finish remaining regions
          c.hoverAngle += dt * c.hoverDir * 1.5;
          const hx = c.stitchAnchorX + Math.cos(c.hoverAngle) * (c.hoverRadius + 8);
          const hy = c.stitchAnchorY + Math.sin(c.hoverAngle * 1.2) * (c.hoverRadius + 4) + bobY;
          steerCupid(c, hx, hy, c.maxSpeed * 0.55, c.accel * 0.8, dt, 0);
        } else {
          // Advance progress on THIS cupid's actual owned thread paths (cupid drives the reveal!)
          const progressBudget = c.pathsPerSec * stitchSpeed * dt;
          let remaining = progressBudget;
          let committedAny = false;
          const maxCommitsPerFrame = 80;
          let commits = 0;

          while (remaining > 0 && !c.workDone && commits < maxCommitsPerFrame) {
            const need = 1 - c.threadProgress;
            if (remaining >= need) {
              commitThreadPath(c.currentThreadIdx);
              revealedCount++;
              commits++;
              committedAny = true;
              remaining -= need;
              c.threadProgress = 0;
              c.currentThreadIdx++;
              if (c.currentThreadIdx >= c.regionEnd) {
                c.workDone = true;
              }
            } else {
              c.threadProgress += remaining;
              remaining = 0;
            }
          }

          if (!c.workDone) {
            // Render partially revealed active thread right behind this cupid's needle tip
            drawPartialActivePath(c.currentThreadIdx, c.threadProgress, swayOffset);
            pickRegionTarget(c, swayOffset);
            c.showThread = true;
            // Position cupid so its golden needle tip aligns cleanly with the active stitch point
            steerCupid(c, c.threadTipX - 11 * c.scale, c.threadTipY - 7 * c.scale + bobY * 0.25, c.maxSpeed * 1.25, 8.5, dt, 0);
          } else {
            c.showThread = false;
            if (committedAny) {
              // Subtle sparkle/heart when a cupid finishes its assigned region
              hearts.push({
                x: c.x,
                y: c.y,
                vx: (Math.random() - 0.5) * 35,
                vy: -20 - Math.random() * 25,
                life: 0.75
              });
            }
          }
        }
      } else if (c.state === 'TRANSITIONING') {
        c.showThread = false;
        c.transitionTimer -= dt;
        const d = steerCupid(c, c.stitchAnchorX, c.stitchAnchorY + bobY, c.maxSpeed * 0.95, c.accel, dt, c.hoverDir * 0.45);
        if (d < 24 || c.transitionTimer <= 0) {
          c.state = 'STITCHING';
        }
      } else if (c.state === 'EXITING') {
        c.showThread = false;
        if (c.exitDelay > 0) {
          c.exitDelay -= dt;
          // Gentle hover while waiting for its staggered exit turn
          steerCupid(c, c.stitchAnchorX, c.stitchAnchorY + bobY, c.maxSpeed * 0.45, c.accel * 0.7, dt, 0);
        } else {
          // Fly continuously offscreen along a gentle arc with no arrival stall
          const dx = c.exitX - c.x;
          const dy = c.exitY - c.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const exitSpeed = c.maxSpeed * 1.48;
          const curve = c.exitCurveSign * 0.30;
          const px = -dy / dist;
          const py = dx / dist;
          const dvx = (dx / dist + px * curve) * exitSpeed;
          const dvy = (dy / dist + py * curve) * exitSpeed;
          const blend = clamp(c.accel * 1.3 * dt, 0, 1);
          c.vx = lerp(c.vx, dvx, blend);
          c.vy = lerp(c.vy, dvy, blend);
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          const targetBank = clamp(c.vx * 0.0020, -0.34, 0.34);
          c.bank = lerp(c.bank, targetBank, clamp(dt * 6, 0, 1));
          if (Math.abs(c.vx) > 18) {
            const tf = c.vx >= 0 ? 1 : -1;
            c.facing = lerp(c.facing, tf, clamp(dt * 4.5, 0, 1));
            if (Math.abs(c.facing) < 0.25) c.facing = tf * 0.25;
          }
          if (c.x < -70 || c.x > viewW + 70 || c.y < -70 || c.y > viewH + 70) {
            c.state = 'GONE';
            continue;
          }
        }
      }

      // Subtle spacing repulsion so cupids never pile up into one blob
      if (c.state === 'STITCHING' || c.state === 'TRANSITIONING') {
        for (let j = i + 1; j < cupids.length; j++) {
          const o = cupids[j];
          if (o.state !== 'STITCHING' && o.state !== 'TRANSITIONING') continue;
          const dx = c.x - o.x;
          const dy = c.y - o.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.1 && d2 < minSpacing * minSpacing) {
            const d = Math.sqrt(d2);
            const push = (minSpacing - d) * 0.35 * dt * 10;
            const nx = dx / d;
            const ny = dy / d;
            c.x += nx * push;
            c.y += ny * push;
            o.x -= nx * push;
            o.y -= ny * push;
          }
        }
      }

      drawCupid(c);
    }
  }

  function drawNameGradientStroke(activeStrokeIdx, subT) {
    const grad = ctx.createLinearGradient(viewW * 0.3, 0, viewW * 0.7, 0);
    grad.addColorStop(0, '#f472b6');
    grad.addColorStop(0.5, '#fde68a');
    grad.addColorStop(1, '#c084fc');

    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(2.4, viewH * 0.005);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(244, 114, 182, 0.60)';
    ctx.shadowBlur = 10;

    let tipX = viewW * 0.5;
    let tipY = drawRect.y + drawRect.h + 40;
    const lastIdx = activeStrokeIdx < 0 ? nameStrokes.length - 1 : activeStrokeIdx;
    for (let s = 0; s <= lastIdx; s++) {
      const pts = nameStrokes[s];
      const lim = activeStrokeIdx < 0 || s < activeStrokeIdx ? 1 : subT;
      const maxSeg = Math.max(1, Math.floor(lim * (pts.length - 1)));
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let p = 1; p <= maxSeg; p++) {
        ctx.lineTo(pts[p].x, pts[p].y);
        tipX = pts[p].x;
        tipY = pts[p].y;
      }
      ctx.stroke();
    }
    ctx.restore();
    return { tipX, tipY };
  }

  function frame(now) {
    if (!isActive) return;
    rafId = requestAnimationFrame(frame);

    const dt = clamp((now - lastTime) / 1000, 0.001, 0.045);
    lastTime = now;
    animTime += dt;
    const speed = (reducedMotion ? 1.8 : (cfg.speed || 1.0)) * speedBoost;
    elapsed += dt * speed;

    if (soundEnabled && audioStarted) scheduleLullaby();

    drawSkyAndAtmosphere(dt);

    const totalThreads = threadPaths.length;
    const sway = reducedMotion ? 0 : Math.sin(animTime * 1.3) * 1.4;

    // Periodic glow refresh derived strictly from revealed threads (never hidden full portrait)
    refreshGlowIfNeeded();

    // Draw portrait glow + committed stitched threads
    if (glowCanvas && (cfg.glowIntensity ?? 1.0) > 0.05) {
      ctx.save();
      ctx.globalAlpha = 0.32 * (cfg.glowIntensity ?? 1.0);
      ctx.drawImage(glowCanvas, drawRect.x, drawRect.y, drawRect.w, drawRect.h);
      ctx.restore();
    }
    if (revealCanvas) {
      ctx.drawImage(revealCanvas, drawRect.x + sway, drawRect.y, drawRect.w, drawRect.h);
    }

    // Portrait completion is derived strictly from actual cupid work queues (no global timer!)
    const stitchingDone = totalThreads === 0 || revealedCount >= totalThreads;
    if (totalThreads > 0) {
      const progressFrac = clamp(revealedCount / totalThreads, 0, 1);
      const sec = Math.floor(progressFrac * 8);
      if (sec > lastPluckSection && sec > 0 && soundEnabled && audioStarted) {
        lastPluckSection = sec;
        playTone(ARP_SCALE[sec % ARP_SCALE.length], 0.45, 'triangle', 0.07);
      }
    }

    if (stitchingDone && !finaleTriggered) {
      finaleTriggered = true;
      for (let i = 0; i < 18; i++) {
        hearts.push({
          x: drawRect.x + drawRect.w * (0.2 + Math.random() * 0.6),
          y: drawRect.y + drawRect.h * (0.2 + Math.random() * 0.5),
          vx: (Math.random() - 0.5) * 45,
          vy: -25 - Math.random() * 40,
          life: 1.0
        });
      }
    }

    // Name-writing finale or final illuminated state (only AFTER all cupid work queues complete)
    let tipX = viewW * 0.5;
    let tipY = drawRect.y + drawRect.h + 40;
    const nameActive = stitchingDone && nameStrokes.length > 0 && !nameDone;

    if (nameActive) {
      nameProgress = clamp(nameProgress + dt * (reducedMotion ? 1.5 : 0.32), 0, 1);
      const totalStrokes = nameStrokes.length;
      const activeFloat = nameProgress * totalStrokes;
      const activeStrokeIdx = Math.min(totalStrokes - 1, Math.floor(activeFloat));
      const subT = activeFloat - activeStrokeIdx;

      if (activeStrokeIdx > lastNameNoteIdx && soundEnabled && audioStarted) {
        lastNameNoteIdx = activeStrokeIdx;
        playTone(ARP_SCALE[activeStrokeIdx % ARP_SCALE.length] * 1.12, 0.35, 'sine', 0.06);
      }

      const tip = drawNameGradientStroke(activeStrokeIdx, subT);
      tipX = tip.tipX;
      tipY = tip.tipY;
      if (nameProgress >= 1) nameDone = true;
    } else if (stitchingDone && nameStrokes.length > 0) {
      drawNameGradientStroke(-1, 1);
    }

    // Cupids stitch their own assigned paths, draw partial strokes, and exit after completion
    updateCupids(dt, speed, sway, stitchingDone, nameActive, tipX, tipY);

    if (stitchingDone && (!nameStrokes.length || nameDone)) {
      idleAfterFinish += dt;
      if (idleAfterFinish > 18) {
        resetAnimation();
      }
    }

    // Heart burst particles
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.life -= dt * 0.55;
      if (h.life <= 0) {
        hearts.splice(i, 1);
        continue;
      }
      ctx.fillStyle = `rgba(244, 114, 182, ${h.life.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function onPointerDown(e) {
    if (!isActive) return;
    if (soundEnabled && !audioStarted) {
      audioStarted = true;
      ensureAudio();
    }
    if (revealedCount < threadPaths.length) {
      speedBoost = 4.0;
    } else {
      const x = e.clientX || viewW * 0.5;
      const y = e.clientY || viewH * 0.5;
      for (let i = 0; i < 14; i++) {
        hearts.push({
          x, y,
          vx: (Math.random() - 0.5) * 90,
          vy: -30 - Math.random() * 60,
          life: 1.0
        });
      }
    }
  }

  function resize() {
    if (!canvas || !ctx) return;
    const prevW = viewW || 1;
    const prevH = viewH || 1;
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    if (viewW <= 0 || viewH <= 0) return;
    dpr = window.AYS && window.AYS.getOptimalDPR
      ? window.AYS.getOptimalDPR()
      : Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.floor(viewW * dpr));
    canvas.height = Math.max(1, Math.floor(viewH * dpr));
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initAtmosphere();
    layoutDrawRect();

    // Smoothly remap active cupids without recreating or duplicating them
    const sx = viewW / prevW;
    const sy = viewH / prevH;
    for (let i = 0; i < cupids.length; i++) {
      const c = cupids[i];
      if (c.state === 'GONE') continue;
      c.x *= sx;
      c.y *= sy;
      c.exitX *= sx;
      c.exitY *= sy;
      if (c.state !== 'EXITING') pickRegionTarget(c);
    }
  }

  function exportPng() {
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        if (app) app.showToast('Could not export Cupid Stitch snapshot');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.download = 'cupid-stitch-portrait.png';
      a.href = url;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      if (app) app.showToast('Saved cupid-stitch-portrait.png');
    }, 'image/png');
  }

  function cleanup() {
    isActive = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('pointerdown', onPointerDown);
    stopAudio();
    threadPaths = [];
    cupids = [];
    stars = [];
    clouds = [];
    glitter = [];
    hearts = [];
    wingFrames = [];
    if (portraitCanvas) { portraitCanvas.width = 0; portraitCanvas.height = 0; portraitCanvas = null; portraitCtx = null; }
    if (revealCanvas) { revealCanvas.width = 0; revealCanvas.height = 0; revealCanvas = null; revealCtx = null; }
    if (glowCanvas) { glowCanvas.width = 0; glowCanvas.height = 0; glowCanvas = null; glowCtx = null; }
  }

  // ==========================================================================
  // ENGINE REGISTRATION
  // ==========================================================================
  window.AYS.StyleManager.registerEngine({
    id: 'cupid-stitch',
    name: 'Cupid Stitch',
    badge: 'Artisan',
    description: 'Fine colourful silk threads woven by tiny animated cupids beneath a dreamy night sky, with a glowing script name finale.',
    supportsAudio: true,
    supportsName: true,
    defaults: {
      speed: 1.0,
      threadDensity: 1.0,
      glowIntensity: 1.0
    },
    controls: [
      { key: 'speed', label: 'Stitch Speed', type: 'range', min: 0.5, max: 2.0, step: 0.1, format: (v) => v.toFixed(1) + '×' },
      { key: 'threadDensity', label: 'Thread Density', type: 'range', min: 0.7, max: 1.3, step: 0.1, format: (v) => Math.round(v * 100) + '%' },
      { key: 'glowIntensity', label: 'Silk Glow', type: 'range', min: 0.2, max: 1.6, step: 0.1, format: (v) => Math.round(v * 100) + '%' }
    ],
    mount(payload) {
      canvas = payload.canvas;
      ctx = canvas.getContext('2d', { alpha: false });
      app = payload.app;
      cfg = payload.config || {};
      getCachedAnalysis = payload.getCachedAnalysis;
      sourceImage = payload.image;
      visitorName = (payload.visitorName || '').trim();
      reducedMotion = Boolean(payload.reducedMotion);

      loadSessionSoundPref();
      if (app && app.updateSoundUI) app.updateSoundUI(soundEnabled);

      isActive = true;
      buildWingFrames();
      buildPortraitThreads();
      resize();
      resetAnimation();

      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerdown', onPointerDown);
      lastTime = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    updateConfig(newCfg, key) {
      cfg = newCfg;
      if (key === 'threadDensity' || key === '__reset__') {
        buildPortraitThreads();
        resetAnimation();
      }
    },
    setName(name) {
      visitorName = (name || '').trim();
      layoutDrawRect();
      nameProgress = 0;
      nameDone = false;
      lastNameNoteIdx = -1;
    },
    toggleSound,
    pause() {
      isActive = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
      }
    },
    resume() {
      if (!isActive && canvas) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        isActive = true;
        lastTime = performance.now();
        if (audioCtx && soundEnabled && audioStarted && audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }
        rafId = requestAnimationFrame(frame);
      }
    },
    replay() {
      resetAnimation();
    },
    exportPng,
    resize,
    getStats() {
      const states = { ENTERING: 0, STITCHING: 0, TRANSITIONING: 0, EXITING: 0, GONE: 0 };
      for (let i = 0; i < cupids.length; i++) {
        states[cupids[i].state] = (states[cupids[i].state] || 0) + 1;
      }
      return {
        count: threadPaths.length,
        rafActive: isActive,
        detail: `done:${revealedCount}/${threadPaths.length} cupids:${cupids.length} E:${states.ENTERING} S:${states.STITCHING} T:${states.TRANSITIONING} X:${states.EXITING} G:${states.GONE}`
      };
    },
    cleanup
  });
})();
