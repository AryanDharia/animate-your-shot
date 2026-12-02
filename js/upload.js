/**
 * js/upload.js — Unified Client-Side Photo Upload & Analysis Cache
 * Local-only processing: no backend, no external APIs, no persistence.
 */
(() => {
  'use strict';

  window.AYS = window.AYS || {};

  const VALID_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  const VALID_EXT = /\.(jpe?g|png|webp)$/i;
  const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

  const state = {
    image: null,
    dataUrl: null,
    fileName: '',
    analysisCache: new Map() // maxDim -> { width, height, data }
  };

  let els = {};
  let onChangeCb = null;
  let onErrorCb = null;
  let dragDepth = 0;

  function clearError() {
    if (!els.errorMessage) return;
    els.errorMessage.textContent = '';
    els.errorMessage.classList.add('hidden');
  }

  function showError(msg) {
    if (!els.errorMessage) return;
    els.errorMessage.textContent = msg;
    els.errorMessage.classList.remove('hidden');
    if (onErrorCb) onErrorCb(msg);
  }

  function disposeCurrent() {
    state.image = null;
    state.dataUrl = null;
    state.fileName = '';
    state.analysisCache.clear();
  }

  function removePhoto() {
    disposeCurrent();
    if (els.fileInput) els.fileInput.value = '';
    if (els.previewImage) els.previewImage.removeAttribute('src');
    if (els.previewFileName) els.previewFileName.textContent = '';
    if (els.previewDimensions) els.previewDimensions.textContent = '';
    if (els.uploadPrompt) els.uploadPrompt.classList.remove('hidden');
    if (els.previewContainer) els.previewContainer.classList.add('hidden');
    if (els.launchFlagshipBtn) els.launchFlagshipBtn.disabled = true;
    clearError();
    if (onChangeCb) onChangeCb(null);
  }

  function loadAndValidateImage(src, displayName, onReady) {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      if (img.naturalWidth < 32 || img.naturalHeight < 32) {
        showError('Image is too small. Please upload a photo at least 32×32 pixels.');
        return;
      }

      disposeCurrent();
      state.image = img;
      state.dataUrl = src;
      state.fileName = displayName || 'Uploaded Photo';

      if (els.previewImage) els.previewImage.src = src;
      if (els.previewFileName) els.previewFileName.textContent = state.fileName;
      if (els.previewDimensions) {
        els.previewDimensions.textContent = `${img.naturalWidth} × ${img.naturalHeight} px`;
      }
      if (els.uploadPrompt) els.uploadPrompt.classList.add('hidden');
      if (els.previewContainer) els.previewContainer.classList.remove('hidden');
      if (els.launchFlagshipBtn) els.launchFlagshipBtn.disabled = false;
      clearError();

      if (onChangeCb) onChangeCb(state.image);
      if (typeof onReady === 'function') onReady(state.image);
    };

    img.onerror = () => {
      showError('Failed to load this image. Please try a different JPG, PNG, or WebP file.');
    };

    img.src = src;
  }

  function handleFile(file, onReady) {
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
      loadAndValidateImage(e.target.result, file.name || 'Uploaded Photo', onReady);
    };
    reader.onerror = () => {
      showError('Could not read the selected file. Please try another photo.');
    };
    reader.readAsDataURL(file);
  }

  /**
   * Returns a cached downsampled RGBA ImageData copy for engines that share
   * pixel analysis at a given max dimension. Released automatically on photo change.
   */
  function getCachedAnalysis(maxDim = 320) {
    if (!state.image) return null;
    if (state.analysisCache.has(maxDim)) {
      return state.analysisCache.get(maxDim);
    }

    const iw = state.image.naturalWidth || state.image.width;
    const ih = state.image.naturalHeight || state.image.height;
    const scale = Math.min(1, maxDim / Math.max(iw, ih));
    const w = Math.max(16, Math.round(iw * scale));
    const h = Math.max(16, Math.round(ih * scale));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(state.image, 0, 0, w, h);

    const data = ctx.getImageData(0, 0, w, h).data; // May throw SecurityError if CORS-tainted
    off.width = 0;
    off.height = 0;

    const entry = { width: w, height: h, data };
    state.analysisCache.set(maxDim, entry);
    return entry;
  }

  function init(domEls, { onChange, onError } = {}) {
    els = domEls;
    onChangeCb = onChange || null;
    onErrorCb = onError || null;

    if (els.dropZone) {
      els.dropZone.addEventListener('click', (e) => {
        if (e.target.closest('#changePhotoBtn') || e.target.closest('#removePhotoBtn')) return;
        if (els.fileInput) els.fileInput.click();
      });
      els.dropZone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (els.fileInput) els.fileInput.click();
        }
      });
      els.dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        els.dropZone.classList.add('drag-over');
      });
      els.dropZone.addEventListener('dragleave', () => {
        els.dropZone.classList.remove('drag-over');
      });
      els.dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        els.dropZone.classList.remove('drag-over');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleFile(e.dataTransfer.files[0]);
        }
      });
    }

    if (els.changePhotoBtn) {
      els.changePhotoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (els.fileInput) els.fileInput.click();
      });
    }

    if (els.removePhotoBtn) {
      els.removePhotoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removePhoto();
      });
    }

    if (els.fileInput) {
      els.fileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          const onReady = els.onFileReadyOnce || null;
          els.onFileReadyOnce = null;
          handleFile(e.target.files[0], onReady);
        }
      });
    }

    // Global drag-and-drop overlay
    window.addEventListener('dragenter', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        dragDepth++;
        if (els.globalDropOverlay) els.globalDropOverlay.classList.remove('hidden');
      }
    });
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    window.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0 && els.globalDropOverlay) {
        els.globalDropOverlay.classList.add('hidden');
      }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      if (els.globalDropOverlay) els.globalDropOverlay.classList.add('hidden');
      if (e.target && e.target.closest && e.target.closest('#dropZone')) return;
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFile(e.dataTransfer.files[0], els.onGlobalDropReady || null);
      }
    });
  }

  window.AYS.Upload = {
    init,
    handleFile,
    loadAndValidateImage,
    removePhoto,
    clearError,
    showError,
    getImage: () => state.image,
    getFileName: () => state.fileName,
    getCachedAnalysis,
    openPicker(onReady) {
      els.onFileReadyOnce = onReady || null;
      if (els.fileInput) els.fileInput.click();
    },
    setGlobalDropHandler(fn) {
      els.onGlobalDropReady = fn || null;
    }
  };
})();
