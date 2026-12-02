/**
 * js/app.js — Animate Your Shot Application Controller
 * Coordinates shared upload, style gallery, stage controls, keyboard shortcuts, and URL params.
 */
(() => {
  'use strict';

  window.AYS = window.AYS || {};

  const els = {
    homeScreen: document.getElementById('homeScreen'),
    stageScreen: document.getElementById('stageScreen'),
    stageCanvas: document.getElementById('stageCanvas'),
    dropZone: document.getElementById('dropZone'),
    fileInput: document.getElementById('fileInput'),
    uploadPrompt: document.getElementById('uploadPrompt'),
    previewContainer: document.getElementById('previewContainer'),
    previewImage: document.getElementById('previewImage'),
    previewFileName: document.getElementById('previewFileName'),
    previewDimensions: document.getElementById('previewDimensions'),
    changePhotoBtn: document.getElementById('changePhotoBtn'),
    removePhotoBtn: document.getElementById('removePhotoBtn'),
    nameInput: document.getElementById('nameInput'),
    launchFlagshipBtn: document.getElementById('launchFlagshipBtn'),
    errorMessage: document.getElementById('errorMessage'),
    galleryPrompt: document.getElementById('galleryPrompt'),
    styleGallery: document.getElementById('styleGallery'),
    upcomingGallery: document.getElementById('upcomingGallery'),
    stageSwitcher: document.getElementById('stageSwitcher'),
    btnCustomize: document.getElementById('btnCustomize'),
    customDrawer: document.getElementById('customDrawer'),
    drawerTitle: document.getElementById('drawerTitle'),
    drawerControls: document.getElementById('drawerControls'),
    btnResetConfig: document.getElementById('btnResetConfig'),
    controlBar: document.getElementById('controlBar'),
    btnGallery: document.getElementById('btnGallery'),
    btnChangePhoto: document.getElementById('btnChangePhoto'),
    btnName: document.getElementById('btnName'),
    btnReplay: document.getElementById('btnReplay'),
    btnSave: document.getElementById('btnSave'),
    btnSound: document.getElementById('btnSound'),
    soundLabel: document.getElementById('soundLabel'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingText: document.getElementById('loadingText'),
    nameModal: document.getElementById('nameModal'),
    modalNameInput: document.getElementById('modalNameInput'),
    cancelNameBtn: document.getElementById('cancelNameBtn'),
    applyNameBtn: document.getElementById('applyNameBtn'),
    toast: document.getElementById('toast'),
    globalDropOverlay: document.getElementById('globalDropOverlay')
  };

  let toastTimer = null;
  let fadeTimer = null;
  let resizeTimer = null;
  let pendingStyleId = null;

  function showToast(msg, duration = 2800) {
    if (!els.toast) return;
    if (!msg) {
      els.toast.classList.add('hidden');
      return;
    }
    els.toast.innerHTML = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    if (duration > 0) {
      toastTimer = setTimeout(() => {
        els.toast.classList.add('hidden');
      }, duration);
    }
  }

  function resetFadeTimer() {
    if (!els.controlBar) return;
    els.controlBar.classList.remove('faded');
    clearTimeout(fadeTimer);
    if (!els.stageScreen.classList.contains('hidden')) {
      fadeTimer = setTimeout(() => {
        els.controlBar.classList.add('faded');
      }, 3600);
    }
  }

  function exitToGallery() {
    clearTimeout(fadeTimer);
    window.AYS.StyleManager.unmount();
    if (els.customDrawer) els.customDrawer.classList.add('hidden');
    if (els.btnCustomize) els.btnCustomize.setAttribute('aria-expanded', 'false');
    if (els.nameModal) els.nameModal.classList.add('hidden');
    if (els.stageScreen) els.stageScreen.classList.add('hidden');
    if (els.homeScreen) els.homeScreen.classList.remove('hidden');
    document.body.classList.remove('stage-active');
    document.body.removeAttribute('data-theme');
  }

  function launchStyle(styleId) {
    const img = window.AYS.Upload.getImage();
    if (!img) {
      pendingStyleId = styleId;
      window.AYS.Upload.showError('Please upload a photo first to launch this animation.');
      window.AYS.Upload.openPicker((loadedImg) => {
        if (loadedImg && pendingStyleId) {
          const target = pendingStyleId;
          pendingStyleId = null;
          launchStyle(target);
        }
      });
      return;
    }

    const engines = window.AYS.StyleManager.getEngines();
    const targetEngine = engines.find((e) => e.id === styleId);
    if (!targetEngine) {
      showToast('This style engine is not available yet.');
      return;
    }

    if (els.loadingText) els.loadingText.textContent = `Preparing ${targetEngine.name}…`;
    if (els.loadingOverlay) els.loadingOverlay.classList.remove('hidden');

    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          if (els.homeScreen) els.homeScreen.classList.add('hidden');
          if (els.stageScreen) els.stageScreen.classList.remove('hidden');
          document.body.classList.add('stage-active');

          window.AYS.StyleManager.mount(styleId, img, {
            visitorName: els.nameInput ? els.nameInput.value.trim() : '',
            getCachedAnalysis: window.AYS.Upload.getCachedAnalysis,
            onSwitch: launchStyle
          });

          if (els.loadingOverlay) els.loadingOverlay.classList.add('hidden');
          resetFadeTimer();
        } catch (err) {
          if (els.loadingOverlay) els.loadingOverlay.classList.add('hidden');
          exitToGallery();
          if (err && err.name === 'SecurityError') {
            window.AYS.Upload.showError('This remote image blocks cross-origin pixel access (CORS). Please download it and upload the file directly.');
          } else {
            window.AYS.Upload.showError(`Could not process this image in ${targetEngine.name}. Please try another photo.`);
          }
        }
      }, 24);
    });
  }

  function updateSoundUI(enabled) {
    if (!els.btnSound) return;
    els.btnSound.classList.toggle('muted', !enabled);
    els.btnSound.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    if (els.soundLabel) els.soundLabel.textContent = enabled ? 'Sound On' : 'Sound';
  }

  function init() {
    const appBridge = {
      showToast,
      updateSoundUI,
      getVisitorName: () => (els.nameInput ? els.nameInput.value.trim() : ''),
      setVisitorName: (nm) => {
        if (els.nameInput) els.nameInput.value = nm;
      }
    };

    window.AYS.Upload.init(els, {
      onChange(img) {
        if (els.galleryPrompt) {
          els.galleryPrompt.textContent = img
            ? 'Photo ready — choose any style below to animate it instantly.'
            : 'Upload a photo above, then click any style to bring it to life.';
        }
        // If user changed photo while on stage, re-mount active style with new photo
        const activeId = window.AYS.StyleManager.getActiveId();
        if (img && activeId && !els.stageScreen.classList.contains('hidden')) {
          launchStyle(activeId);
        }
      }
    });

    window.AYS.Upload.setGlobalDropHandler((img) => {
      const activeId = window.AYS.StyleManager.getActiveId();
      if (img && activeId && !els.stageScreen.classList.contains('hidden')) {
        launchStyle(activeId);
      }
    });

    window.AYS.StyleManager.init(els, appBridge);
    window.AYS.StyleManager.renderGallery(launchStyle);

    if (els.launchFlagshipBtn) {
      els.launchFlagshipBtn.addEventListener('click', () => launchStyle('drone-show'));
    }

    if (els.btnGallery) els.btnGallery.addEventListener('click', exitToGallery);

    if (els.btnChangePhoto) {
      els.btnChangePhoto.addEventListener('click', () => {
        window.AYS.Upload.openPicker();
      });
    }

    if (els.btnCustomize) {
      els.btnCustomize.addEventListener('click', () => {
        const isHidden = els.customDrawer.classList.toggle('hidden');
        els.btnCustomize.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
      });
    }

    if (els.btnResetConfig) {
      els.btnResetConfig.addEventListener('click', () => {
        window.AYS.StyleManager.resetActiveConfig();
        showToast('Settings reset to defaults');
      });
    }

    if (els.btnReplay) {
      els.btnReplay.addEventListener('click', () => {
        const eng = window.AYS.StyleManager.getActiveEngine();
        if (eng && typeof eng.replay === 'function') eng.replay();
        resetFadeTimer();
      });
    }

    if (els.btnSave) {
      els.btnSave.addEventListener('click', () => {
        const eng = window.AYS.StyleManager.getActiveEngine();
        if (eng && typeof eng.exportPng === 'function') eng.exportPng();
        resetFadeTimer();
      });
    }

    if (els.btnSound) {
      els.btnSound.addEventListener('click', () => {
        const eng = window.AYS.StyleManager.getActiveEngine();
        if (eng && typeof eng.toggleSound === 'function') eng.toggleSound();
        resetFadeTimer();
      });
    }

    // Name Modal
    if (els.btnName) {
      els.btnName.addEventListener('click', () => {
        if (!els.nameModal) return;
        els.modalNameInput.value = els.nameInput.value.trim();
        els.nameModal.classList.remove('hidden');
        els.modalNameInput.focus();
      });
    }
    if (els.cancelNameBtn) {
      els.cancelNameBtn.addEventListener('click', () => {
        els.nameModal.classList.add('hidden');
      });
    }
    if (els.applyNameBtn) {
      els.applyNameBtn.addEventListener('click', () => {
        const nm = els.modalNameInput.value.trim();
        els.nameInput.value = nm;
        els.nameModal.classList.add('hidden');
        const eng = window.AYS.StyleManager.getActiveEngine();
        if (eng && typeof eng.setName === 'function') eng.setName(nm);
      });
    }
    if (els.modalNameInput) {
      els.modalNameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          els.applyNameBtn.click();
        }
      });
    }

    // Control bar activity wake
    ['pointermove', 'pointerdown', 'touchstart'].forEach((evt) => {
      window.addEventListener(evt, () => {
        if (!els.stageScreen.classList.contains('hidden')) {
          resetFadeTimer();
        }
      }, { passive: true });
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape' && !els.nameModal.classList.contains('hidden')) {
          els.nameModal.classList.add('hidden');
        }
        return;
      }

      if (els.stageScreen.classList.contains('hidden')) return;
      const k = e.key.toLowerCase();

      if (e.key === 'Escape') {
        if (!els.nameModal.classList.contains('hidden')) {
          els.nameModal.classList.add('hidden');
        } else if (!els.customDrawer.classList.contains('hidden')) {
          els.customDrawer.classList.add('hidden');
          els.btnCustomize.setAttribute('aria-expanded', 'false');
        } else {
          exitToGallery();
        }
      } else if (k === 'r') {
        els.btnReplay.click();
      } else if (k === 's') {
        els.btnSave.click();
      } else if (k === 'm' && !els.btnSound.classList.contains('hidden')) {
        els.btnSound.click();
      } else if (k === 'u') {
        els.btnChangePhoto.click();
      } else if (k === 'n' && !els.btnName.classList.contains('hidden')) {
        els.btnName.click();
      }
    });

    // Resize forwarding
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const eng = window.AYS.StyleManager.getActiveEngine();
        if (eng && typeof eng.resize === 'function' && !els.stageScreen.classList.contains('hidden')) {
          eng.resize();
        }
      }, 120);
    });

    // Page Visibility API: pause active engine when tab is hidden to save CPU/GPU/battery
    document.addEventListener('visibilitychange', () => {
      const eng = window.AYS.StyleManager.getActiveEngine();
      if (!eng || els.stageScreen.classList.contains('hidden')) return;
      if (document.hidden) {
        if (typeof eng.pause === 'function') eng.pause();
      } else {
        if (typeof eng.resume === 'function') eng.resume();
      }
    });

    // URL query params (?photo=&name=&style=)
    const params = new URLSearchParams(window.location.search);
    const qName = params.get('name');
    const qPhoto = params.get('photo');
    const qStyle = params.get('style') || 'drone-show';
    if (qName && els.nameInput) {
      els.nameInput.value = qName.slice(0, 24);
    }
    if (qPhoto) {
      window.AYS.Upload.loadAndValidateImage(qPhoto, 'Shared Photo', () => {
        launchStyle(qStyle);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
