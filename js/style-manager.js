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
    if (id === 'drone-show') {
      return `
        <svg class="card-svg-art" viewBox="0 0 240 130" aria-hidden="true">
          <defs>
            <linearGradient id="skyGrad01" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0B1120"/>
              <stop offset="100%" stop-color="#141E33"/>
            </linearGradient>
          </defs>
          <rect width="240" height="130" fill="url(#skyGrad01)"/>
          <!-- Horizon & subtle skyline silhouette -->
          <path d="M0 112 L18 112 L18 102 L34 102 L34 112 L52 112 L52 96 L64 96 L64 112 L176 112 L176 98 L192 98 L192 112 L212 112 L212 104 L228 104 L228 112 L240 112 L240 130 L0 130 Z" fill="#060A14"/>
          <!-- Airborne drone formation dots -->
          <g fill="#F8FAFC">
            <circle cx="120" cy="30" r="1.5"/><circle cx="112" cy="33" r="1.3"/><circle cx="128" cy="33" r="1.3"/>
            <circle cx="105" cy="40" r="1.4"/><circle cx="135" cy="40" r="1.4"/><circle cx="120" cy="39" r="1.1" opacity="0.7"/>
            <circle cx="102" cy="49" r="1.4"/><circle cx="111" cy="47" r="1.3"/><circle cx="129" cy="47" r="1.3"/><circle cx="138" cy="49" r="1.4"/>
            <circle cx="106" cy="58" r="1.3"/><circle cx="120" cy="57" r="1.2" opacity="0.8"/><circle cx="134" cy="58" r="1.3"/>
            <circle cx="114" cy="65" r="1.4"/><circle cx="126" cy="65" r="1.4"/>
            <circle cx="96" cy="76" r="1.4" fill="#93C5FD"/><circle cx="106" cy="73" r="1.3" fill="#93C5FD"/><circle cx="120" cy="72" r="1.3" fill="#93C5FD"/>
            <circle cx="134" cy="73" r="1.3" fill="#93C5FD"/><circle cx="144" cy="76" r="1.4" fill="#93C5FD"/>
            <circle cx="88" cy="85" r="1.3" fill="#60A5FA"/><circle cx="100" cy="84" r="1.2" fill="#93C5FD"/><circle cx="120" cy="83" r="1.2" fill="#93C5FD"/><circle cx="140" cy="84" r="1.2" fill="#93C5FD"/><circle cx="152" cy="85" r="1.3" fill="#60A5FA"/>
          </g>
          <!-- Warm golden firework accent -->
          <g stroke="#FBBF24" stroke-width="1" stroke-linecap="round" opacity="0.75">
            <line x1="186" y1="36" x2="192" y2="28"/><line x1="186" y1="36" x2="195" y2="38"/>
            <line x1="186" y1="36" x2="184" y2="46"/><line x1="186" y1="36" x2="177" y2="33"/>
            <line x1="186" y1="36" x2="179" y2="43"/>
          </g>
          <!-- Single-stroke caption dots -->
          <g fill="#FDE68A" opacity="0.85">
            <circle cx="102" cy="98" r="1"/><circle cx="108" cy="98" r="1"/><circle cx="114" cy="98" r="1"/>
            <circle cx="120" cy="98" r="1"/><circle cx="126" cy="98" r="1"/><circle cx="132" cy="98" r="1"/><circle cx="138" cy="98" r="1"/>
          </g>
        </svg>`;
    }
    if (id === 'ascii') {
      return `
        <div class="ascii-art-preview" aria-hidden="true">
          <span>. : : * + % # @ @ # % + * : : .</span>
          <span>: * + # @ @ M W M @ @ # + * :</span>
          <span>* # @ W M # % * * % # M W @ # *</span>
          <span>+ @ M % * : . &nbsp; &nbsp; . : * % M @ +</span>
          <span>: # @ # + : . : : . : + # @ # :</span>
          <span>. : * + # % @ @ @ @ % # + * : .</span>
        </div>`;
    }
    if (id === 'particles') {
      return `
        <svg class="card-svg-art" viewBox="0 0 240 130" aria-hidden="true">
          <rect width="240" height="130" fill="#12131A"/>
          <g fill="#E2E8F0">
            <circle cx="120" cy="64" r="2.2" fill="#F8FAFC"/>
            <circle cx="104" cy="54" r="1.7" fill="#CBD5E1"/><circle cx="136" cy="52" r="1.8" fill="#CBD5E1"/>
            <circle cx="92" cy="68" r="1.5" fill="#94A3B8"/><circle cx="148" cy="69" r="1.5" fill="#94A3B8"/>
            <circle cx="110" cy="79" r="1.6" fill="#CBD5E1"/><circle cx="131" cy="78" r="1.6" fill="#CBD5E1"/>
            <circle cx="78" cy="48" r="1.2" opacity="0.7"/><circle cx="162" cy="46" r="1.2" opacity="0.7"/>
            <circle cx="68" cy="82" r="1.1" opacity="0.55"/><circle cx="174" cy="84" r="1.1" opacity="0.55"/>
            <circle cx="118" cy="36" r="1.4" fill="#A5B4FC"/><circle cx="122" cy="92" r="1.4" fill="#A5B4FC"/>
            <circle cx="54" cy="58" r="0.9" opacity="0.4"/><circle cx="188" cy="62" r="0.9" opacity="0.4"/>
            <circle cx="84" cy="32" r="0.9" opacity="0.45"/><circle cx="156" cy="96" r="1" opacity="0.45"/>
            <circle cx="42" cy="98" r="0.8" opacity="0.3"/><circle cx="198" cy="30" r="0.8" opacity="0.3"/>
          </g>
          <circle cx="120" cy="64" r="28" fill="none" stroke="rgba(165,180,252,0.22)" stroke-dasharray="2 4"/>
          <circle cx="120" cy="64" r="46" fill="none" stroke="rgba(148,163,184,0.12)" stroke-dasharray="1 5"/>
        </svg>`;
    }
    return `
      <svg class="card-svg-art" viewBox="0 0 240 130" aria-hidden="true">
        <rect width="240" height="130" fill="#111015"/>
        <path d="M90 96 C90 66, 150 66, 150 96" fill="none" stroke="#38BDF8" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/>
        <circle cx="120" cy="48" r="19" fill="none" stroke="#FB7185" stroke-width="1.8" opacity="0.9"/>
        <path d="M111 45 L116 45 M124 45 L129 45 M114 55 Q120 60 126 55" fill="none" stroke="#FDA4AF" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M74 102 C74 58, 166 58, 166 102" fill="none" stroke="#38BDF8" stroke-width="0.9" opacity="0.3"/>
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
