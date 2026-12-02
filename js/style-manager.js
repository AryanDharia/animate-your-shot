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

  function renderGallery(onSelect) {
    if (els.styleGallery) {
      els.styleGallery.innerHTML = '';
      for (const eng of registry.values()) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'style-card';
        card.dataset.styleId = eng.id;
        card.innerHTML = `
          <div class="style-card-preview" data-style="${eng.id}">
            <div class="preview-art">${eng.previewArt || '✦ ✦ ✦'}</div>
            ${eng.badge ? `<span class="style-badge">${eng.badge}</span>` : ''}
          </div>
          <div class="style-card-body">
            <h3 class="style-card-title">${eng.name}</h3>
            <p class="style-card-desc">${eng.description}</p>
            <div class="style-card-footer">
              <span>Launch ${eng.name}</span>
              <span aria-hidden="true">→</span>
            </div>
          </div>
        `;
        card.addEventListener('click', () => onSelect(eng.id));
        els.styleGallery.appendChild(card);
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
