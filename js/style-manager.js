/**
 * js/style-manager.js — Engine Registry, Lifecycle & Customization Manager
 * Isolates engines, guarantees deterministic cleanup, and prevents duplicate RAF loops.
 */
(() => {
  'use strict';

  window.AYS = window.AYS || {};

  /**
   * Adaptive DPR cap to prevent 4K/Retina fill-rate bottlenecks on large or low-core screens.
   */
  window.AYS.getOptimalDPR = function getOptimalDPR() {
    const raw = window.devicePixelRatio || 1;
    const cores = navigator.hardwareConcurrency || 4;
    const isLarge = window.innerWidth >= 1280 || window.innerHeight >= 900;
    const isMobile = window.innerWidth < 640;
    if (cores <= 4 || isLarge || isMobile) {
      return Math.min(raw, 1.5);
    }
    return Math.min(raw, 1.75);
  };

  const registry = new Map();
  const configs = new Map();

  const FUTURE_STYLES = [
    { id: 'halftone', name: 'Halftone Motion', desc: 'Kinetic dot-matrix print waves' },
    { id: 'glitch', name: 'Glitch Reality', desc: 'RGB split & scanline displacement' },
    { id: 'constellation', name: 'Constellation', desc: 'Starlight nodes & celestial lines' },
    { id: 'hologram', name: 'Hologram', desc: 'Volumetric cyan projection grid' },
    { id: 'pixel-universe', name: 'Pixel Universe', desc: 'Retro voxel mosaic & depth' },
    { id: 'living-sketch', name: 'Living Sketch', desc: 'Animated graphite cross-hatching' }
  ];

  let activeId = null;
  let activeEngine = null;
  let els = {};
  let appBridge = null;

  function registerEngine(engineDef) {
    if (!engineDef || !engineDef.id) return;
    registry.set(engineDef.id, engineDef);
    if (!configs.has(engineDef.id)) {
      configs.set(engineDef.id, Object.assign({}, engineDef.defaults || {}));
    }
  }

  function getEngines() {
    return Array.from(registry.values());
  }

  function getConfig(id) {
    const eng = registry.get(id);
    if (!eng) return {};
    if (!configs.has(id)) {
      configs.set(id, Object.assign({}, eng.defaults || {}));
    }
    return configs.get(id);
  }

  function getPreviewArtwork(id) {
    if (id === 'cupid-stitch') {
      return `
        <svg class="card-svg-art" viewBox="0 0 260 144" aria-hidden="true">
          <defs>
            <linearGradient id="csSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#05030b"/>
              <stop offset="100%" stop-color="#1c0b2e"/>
            </linearGradient>
          </defs>
          <rect width="260" height="144" fill="url(#csSky)"/>
          <circle cx="48" cy="30" r="1" fill="#f5f0ff" opacity="0.8"/>
          <circle cx="212" cy="24" r="1.2" fill="#fde68a" opacity="0.85"/>
          <circle cx="192" cy="52" r="0.9" fill="#f472b6" opacity="0.75"/>
          <g stroke-linecap="round" fill="none" opacity="0.88">
            <path d="M112 36 C126 24, 144 26, 152 40" stroke="#f472b6" stroke-width="2"/>
            <path d="M108 50 C118 66, 144 66, 156 50" stroke="#fde68a" stroke-width="1.6"/>
            <path d="M100 84 C118 72, 144 72, 162 84" stroke="#c084fc" stroke-width="2.2"/>
          </g>
          <circle cx="88" cy="46" r="6" fill="#fbcfe8"/>
          <circle cx="174" cy="42" r="6" fill="#fbcfe8"/>
          <path d="M108 112 Q130 104 154 112" stroke="#f472b6" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        </svg>`;
    }
    if (id === 'drone-show') {
      return `
        <svg class="card-svg-art" viewBox="0 0 260 144" aria-hidden="true">
          <defs>
            <linearGradient id="dsSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#05070D"/>
              <stop offset="100%" stop-color="#0C1426"/>
            </linearGradient>
          </defs>
          <rect width="260" height="144" fill="url(#dsSky)"/>
          <!-- Mini source photo inset on left -->
          <g transform="translate(14, 34)">
            <rect width="46" height="58" rx="6" fill="#171C26" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>
            <circle cx="23" cy="22" r="10" fill="#CBD5E1" opacity="0.78"/>
            <path d="M9 52 C9 37, 37 37, 37 52" fill="#64748B" opacity="0.8"/>
            <text x="23" y="70" text-anchor="middle" fill="#64748B" font-size="7" font-family="monospace">PHOTO</text>
          </g>
          <!-- Transform arrow -->
          <path d="M66 63 L82 63 M78 59 L82 63 L78 67" fill="none" stroke="rgba(148,163,184,0.45)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- City skyline -->
          <path d="M0 128 L16 128 L16 118 L30 118 L30 128 L76 128 L76 112 L90 112 L90 128 L192 128 L192 114 L208 114 L208 128 L226 128 L226 120 L244 120 L244 128 L260 128 L260 144 L0 144 Z" fill="#04060B"/>
          <!-- Drone formation portrait -->
          <g fill="#F8FAFC">
            <circle cx="152" cy="26" r="1.4"/><circle cx="144" cy="29" r="1.3"/><circle cx="160" cy="29" r="1.3"/>
            <circle cx="137" cy="36" r="1.3"/><circle cx="167" cy="36" r="1.3"/><circle cx="152" cy="35" r="1.1" opacity="0.7"/>
            <circle cx="134" cy="45" r="1.3"/><circle cx="144" cy="43" r="1.2"/><circle cx="160" cy="43" r="1.2"/><circle cx="170" cy="45" r="1.3"/>
            <circle cx="138" cy="54" r="1.2"/><circle cx="152" cy="53" r="1.1" opacity="0.75"/><circle cx="166" cy="54" r="1.2"/>
            <circle cx="146" cy="61" r="1.3"/><circle cx="158" cy="61" r="1.3"/>
            <circle cx="128" cy="72" r="1.3" fill="#93C5FD"/><circle cx="139" cy="69" r="1.3" fill="#93C5FD"/><circle cx="152" cy="68" r="1.3" fill="#93C5FD"/>
            <circle cx="165" cy="69" r="1.3" fill="#93C5FD"/><circle cx="176" cy="72" r="1.3" fill="#93C5FD"/>
            <circle cx="120" cy="82" r="1.3" fill="#60A5FA"/><circle cx="133" cy="81" r="1.2" fill="#93C5FD"/><circle cx="152" cy="80" r="1.2" fill="#93C5FD"/><circle cx="171" cy="81" r="1.2" fill="#93C5FD"/><circle cx="184" cy="82" r="1.3" fill="#60A5FA"/>
          </g>
          <!-- Warm gold firework burst -->
          <g stroke="#FBBF24" stroke-width="1" stroke-linecap="round" opacity="0.72">
            <line x1="218" y1="38" x2="225" y2="29"/><line x1="218" y1="38" x2="229" y2="41"/>
            <line x1="218" y1="38" x2="216" y2="49"/><line x1="218" y1="38" x2="208" y2="33"/>
            <line x1="218" y1="38" x2="210" y2="46"/>
          </g>
          <!-- Drone lettering -->
          <g fill="#FDE68A" opacity="0.88">
            <circle cx="134" cy="100" r="1"/><circle cx="140" cy="100" r="1"/><circle cx="146" cy="100" r="1"/>
            <circle cx="152" cy="100" r="1"/><circle cx="158" cy="100" r="1"/><circle cx="164" cy="100" r="1"/><circle cx="170" cy="100" r="1"/>
          </g>
        </svg>`;
    }
    if (id === 'ascii') {
      return `
        <div class="ascii-art-preview" aria-hidden="true">
          <span>. : : * + # @ @ @ # + * : : .</span>
          <span>: * + # @ W M M M W @ # + * :</span>
          <span>* # @ M O * : : : * O M @ # *</span>
          <span>+ @ W # + : . - . : + # W @ +</span>
          <span>: # @ # + : . : : . : + # @ # :</span>
          <span>* + # @ M # * + * # M @ # + *</span>
          <span>. : * + # % @ @ @ @ % # + * : .</span>
        </div>`;
    }
    if (id === 'particles') {
      return `
        <svg class="card-svg-art" viewBox="0 0 260 144" aria-hidden="true">
          <rect width="260" height="144" fill="#0B0E16"/>
          <!-- Left: solid portrait silhouette fragmenting into 3D particles -->
          <circle cx="76" cy="52" r="15" fill="#94A3B8" opacity="0.28"/>
          <path d="M52 104 C52 78, 100 78, 100 104" fill="#64748B" opacity="0.28"/>
          <!-- Dispersing kinetic particles -->
          <g fill="#E2E8F0">
            <circle cx="96" cy="48" r="2.2"/><circle cx="110" cy="42" r="1.9"/><circle cx="126" cy="52" r="2.3"/>
            <circle cx="104" cy="64" r="1.8"/><circle cx="122" cy="70" r="2.0" fill="#93C5FD"/>
            <circle cx="142" cy="46" r="1.7" fill="#93C5FD"/><circle cx="148" cy="66" r="2.1"/>
            <circle cx="164" cy="54" r="1.6" opacity="0.8"/><circle cx="176" cy="74" r="1.8" fill="#A5B4FC"/>
            <circle cx="134" cy="86" r="1.6" opacity="0.85"/><circle cx="158" cy="92" r="1.5" opacity="0.7"/>
            <circle cx="188" cy="44" r="1.3" opacity="0.65"/><circle cx="204" cy="64" r="1.4" opacity="0.55"/>
            <circle cx="196" cy="94" r="1.2" opacity="0.5"/><circle cx="222" cy="52" r="1.1" opacity="0.4"/>
            <circle cx="118" cy="28" r="1.2" opacity="0.55"/><circle cx="216" cy="84" r="1.0" opacity="0.35"/>
          </g>
        </svg>`;
    }
    return `
      <svg class="card-svg-art" viewBox="0 0 260 144" aria-hidden="true">
        <rect width="260" height="144" fill="#0B0B11"/>
        <!-- Restrained contour-traced portrait -->
        <path d="M84 114 C84 82, 176 82, 176 114" fill="none" stroke="#38BDF8" stroke-width="1.8" stroke-linecap="round" opacity="0.88"/>
        <circle cx="130" cy="56" r="22" fill="none" stroke="#FB7185" stroke-width="1.8" opacity="0.92"/>
        <path d="M120 52 L126 52 M134 52 L140 52 M123 64 Q130 69 137 64" fill="none" stroke="#FDA4AF" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M68 120 C68 72, 192 72, 192 120" fill="none" stroke="#38BDF8" stroke-width="0.9" opacity="0.28"/>
        <circle cx="130" cy="56" r="30" fill="none" stroke="#FB7185" stroke-width="0.7" stroke-dasharray="3 5" opacity="0.35"/>
      </svg>`;
  }

  function renderGallery(onSelect) {
    if (els.styleGallery) {
      els.styleGallery.innerHTML = '';
      let idx = 0;
      for (const eng of registry.values()) {
        const num = String(idx + 1).padStart(2, '0');
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'style-card';
        card.dataset.styleId = eng.id;
        card.style.setProperty('--i', String(idx));
        card.innerHTML = `
          <div class="style-card-preview" data-style="${eng.id}">
            ${getPreviewArtwork(eng.id)}
            <span class="card-index">${num}</span>
          </div>
          <div class="style-card-body">
            <h3 class="style-card-title">${eng.name}</h3>
            <p class="style-card-desc">${eng.description}</p>
            <div class="style-card-footer">
              <span>Explore ${eng.name}</span>
              <span class="card-arrow" aria-hidden="true">→</span>
            </div>
          </div>
        `;
        card.addEventListener('click', () => onSelect(eng.id));
        els.styleGallery.appendChild(card);
        idx++;
      }
    }

    if (els.upcomingGallery) {
      els.upcomingGallery.innerHTML = '';
      for (const item of FUTURE_STYLES) {
        const pill = document.createElement('div');
        pill.className = 'upcoming-pill';
        pill.title = item.desc;
        pill.innerHTML = `<strong>${item.name}</strong> <span>Soon</span>`;
        els.upcomingGallery.appendChild(pill);
      }
    }
  }

  function renderSwitcher(onSelect) {
    if (!els.stageSwitcher) return;
    els.stageSwitcher.innerHTML = '';
    for (const eng of registry.values()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'switcher-pill' + (eng.id === activeId ? ' active' : '');
      btn.dataset.styleId = eng.id;
      btn.textContent = eng.name;
      btn.addEventListener('click', () => {
        if (eng.id !== activeId) onSelect(eng.id);
      });
      els.stageSwitcher.appendChild(btn);
    }
  }

  function renderDrawer(engine) {
    if (!els.drawerControls || !els.drawerTitle) return;
    els.drawerTitle.textContent = `${engine.name} Settings`;
    els.drawerControls.innerHTML = '';

    const cfg = getConfig(engine.id);
    const schema = engine.controls || [];

    if (!schema.length) {
      const empty = document.createElement('p');
      empty.style.cssText = 'font-size:12px;color:var(--text-muted);';
      empty.textContent = 'No customizable parameters for this style.';
      els.drawerControls.appendChild(empty);
      return;
    }

    for (const ctrl of schema) {
      const row = document.createElement('div');
      row.className = 'control-row';

      if (ctrl.type === 'range') {
        const val = cfg[ctrl.key] !== undefined ? cfg[ctrl.key] : ctrl.default;
        const head = document.createElement('div');
        head.className = 'control-row-head';
        head.innerHTML = `<span>${ctrl.label}</span><span class="control-row-val">${ctrl.format ? ctrl.format(val) : val}</span>`;
        const input = document.createElement('input');
        input.type = 'range';
        input.min = ctrl.min;
        input.max = ctrl.max;
        input.step = ctrl.step;
        input.value = val;
        input.addEventListener('input', () => {
          const num = parseFloat(input.value);
          cfg[ctrl.key] = num;
          head.querySelector('.control-row-val').textContent = ctrl.format ? ctrl.format(num) : num;
          if (activeEngine && typeof activeEngine.updateConfig === 'function') {
            activeEngine.updateConfig(cfg, ctrl.key);
          }
        });
        row.appendChild(head);
        row.appendChild(input);
      } else if (ctrl.type === 'select') {
        const head = document.createElement('div');
        head.className = 'control-row-head';
        head.innerHTML = `<span>${ctrl.label}</span>`;
        const select = document.createElement('select');
        for (const opt of ctrl.options || []) {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.label;
          if (String(cfg[ctrl.key]) === String(opt.value)) o.selected = true;
          select.appendChild(o);
        }
        select.addEventListener('change', () => {
          cfg[ctrl.key] = select.value;
          if (activeEngine && typeof activeEngine.updateConfig === 'function') {
            activeEngine.updateConfig(cfg, ctrl.key);
          }
        });
        row.appendChild(head);
        row.appendChild(select);
      } else if (ctrl.type === 'toggle') {
        const label = document.createElement('label');
        label.className = 'control-toggle';
        const span = document.createElement('span');
        span.textContent = ctrl.label;
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = Boolean(cfg[ctrl.key]);
        input.addEventListener('change', () => {
          cfg[ctrl.key] = input.checked;
          if (activeEngine && typeof activeEngine.updateConfig === 'function') {
            activeEngine.updateConfig(cfg, ctrl.key);
          }
        });
        label.appendChild(span);
        label.appendChild(input);
        row.appendChild(label);
      }

      els.drawerControls.appendChild(row);
    }
  }

  function unmount() {
    if (activeEngine) {
      try {
        if (typeof activeEngine.cleanup === 'function') {
          activeEngine.cleanup();
        }
      } catch (err) {
        // Ensure unmount always completes cleanly
      }
    }
    activeEngine = null;
    activeId = null;
    if (els.stageCanvas) {
      const ctx = els.stageCanvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, els.stageCanvas.width, els.stageCanvas.height);
      }
    }
  }

  function mount(styleId, image, extraContext = {}) {
    const engine = registry.get(styleId);
    if (!engine) {
      throw new Error(`Unknown style engine: ${styleId}`);
    }

    unmount();
    activeId = styleId;
    activeEngine = engine;

    const cfg = getConfig(styleId);
    renderSwitcher(extraContext.onSwitch || (() => {}));
    renderDrawer(engine);

    if (els.btnSound) {
      els.btnSound.classList.toggle('hidden', !engine.supportsAudio);
    }
    if (els.btnName) {
      els.btnName.classList.toggle('hidden', !engine.supportsName);
    }

    engine.mount({
      canvas: els.stageCanvas,
      image,
      config: cfg,
      app: appBridge,
      visitorName: extraContext.visitorName || '',
      getCachedAnalysis: extraContext.getCachedAnalysis,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches
    });
  }

  function resetActiveConfig() {
    if (!activeEngine) return;
    const fresh = Object.assign({}, activeEngine.defaults || {});
    configs.set(activeEngine.id, fresh);
    renderDrawer(activeEngine);
    if (typeof activeEngine.updateConfig === 'function') {
      activeEngine.updateConfig(fresh, '__reset__');
    }
  }

  function init(domEls, bridge) {
    els = domEls;
    appBridge = bridge;
  }

  window.AYS.StyleManager = {
    init,
    registerEngine,
    getEngines,
    getFutureStyles: () => FUTURE_STYLES.slice(),
    getActiveId: () => activeId,
    getActiveEngine: () => activeEngine,
    getConfig,
    renderGallery,
    mount,
    unmount,
    resetActiveConfig
  };
})();
