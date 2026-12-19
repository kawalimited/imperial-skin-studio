/* ==========================================================================
   IMPERIAL SKIN STUDIO — Frontend Controller (Production / Vercel API)
   ========================================================================== */

(function () {
  'use strict';

  const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const MAX_FILE_BYTES = 512 * 1024; // 512 KB

  const state = {
    file: null,
    width: 0,
    height: 0,
    model: 'classic',
    showOverlay: true,
    autoRotate: true,
    uploadedUrl: '',
    cmdMode: 'set',
    isUploading: false
  };

  // DOM References
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('skinFileInput');
  const selectSkinBtn = document.getElementById('selectSkinBtn');
  const trySampleBtn = document.getElementById('trySampleBtn');
  const modelClassicBtn = document.getElementById('modelClassicBtn');
  const modelSlimBtn = document.getElementById('modelSlimBtn');
  const errorBox = document.getElementById('errorBox');
  const errorText = document.getElementById('errorText');
  const loadingBox = document.getElementById('loadingBox');
  const loadingText = document.getElementById('loadingText');
  const uploadSubmitBtn = document.getElementById('uploadSubmitBtn');

  const previewStage = document.getElementById('previewStage');
  const previewEmpty = document.getElementById('previewEmpty');
  const previewHint = document.getElementById('previewHint');
  const toggleRotateBtn = document.getElementById('toggleRotateBtn');
  const toggleLayerBtn = document.getElementById('toggleLayerBtn');
  const resetViewBtn = document.getElementById('resetViewBtn');
  const fileMeta = document.getElementById('fileMeta');
  const metaDim = document.getElementById('metaDim');
  const metaSize = document.getElementById('metaSize');
  const metaModel = document.getElementById('metaModel');
  const previewActions = document.getElementById('previewActions');
  const replaceSkinBtn = document.getElementById('replaceSkinBtn');
  const removeSkinBtn = document.getElementById('removeSkinBtn');

  const resultCard = document.getElementById('resultCard');
  const resultUrlInput = document.getElementById('resultUrlInput');
  const resultCmdInput = document.getElementById('resultCmdInput');
  const copyUrlBtn = document.getElementById('copyUrlBtn');
  const copyCmdBtn = document.getElementById('copyCmdBtn');
  const cmdTabSet = document.getElementById('cmdTabSet');
  const cmdTabUrl = document.getElementById('cmdTabUrl');
  const openImageBtn = document.getElementById('openImageBtn');
  const uploadAnotherBtn = document.getElementById('uploadAnotherBtn');
  const toastContainer = document.getElementById('toastContainer');

  const viewer = new window.ImperialSkinViewer(previewStage);
  viewer.onAutoRotateChange = (enabled) => {
    state.autoRotate = enabled;
    toggleRotateBtn.textContent = `Auto Rotate: ${enabled ? 'ON' : 'OFF'}`;
  };

  function showToast(message, type) {
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'toast--error' : type === 'success' ? 'toast--success' : ''}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('is-visible'));
    setTimeout(() => {
      toast.classList.remove('is-visible');
      setTimeout(() => toast.remove(), 220);
    }, 2600);
  }

  function showError(message) {
    errorText.textContent = message;
    errorBox.classList.remove('hidden');
  }

  function clearError() {
    errorBox.classList.add('hidden');
    errorText.textContent = '';
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  function hasPngSignature(arrayBuffer) {
    if (arrayBuffer.byteLength < 8) return false;
    const view = new Uint8Array(arrayBuffer, 0, 8);
    return PNG_SIGNATURE.every((byte, idx) => view[idx] === byte);
  }

  function readImageFromBlob(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Gambar PNG rusak atau tidak dapat dibaca.'));
      };
      img.src = url;
    });
  }

  function updateCommandOutput() {
    if (!state.uploadedUrl) return;
    if (state.cmdMode === 'url') {
      resultCmdInput.value = `/skin url "${state.uploadedUrl}" ${state.model}`;
    } else {
      resultCmdInput.value = `/skin set "${state.uploadedUrl}"`;
    }
  }

  function setModel(model) {
    state.model = model === 'slim' ? 'slim' : 'classic';
    modelClassicBtn.classList.toggle('is-active', state.model === 'classic');
    modelSlimBtn.classList.toggle('is-active', state.model === 'slim');
    metaModel.textContent = state.model === 'slim' ? 'Slim' : 'Classic';
    viewer.setModel(state.model);
    updateCommandOutput();
  }

  function setLoading(active, text) {
    state.isUploading = active;
    loadingBox.classList.toggle('hidden', !active);
    if (text) loadingText.textContent = text;
    uploadSubmitBtn.disabled = active || !state.file;
    selectSkinBtn.disabled = active;
    removeSkinBtn.disabled = active;
    replaceSkinBtn.disabled = active;
  }

  async function handleSelectedFile(file) {
    clearError();
    if (!file) return;

    const lowerName = (file.name || '').toLowerCase();
    if (file.type !== 'image/png' && !lowerName.endsWith('.png')) {
      showError('Format file tidak didukung. Gunakan file skin Minecraft berformat .PNG.');
      showToast('Hanya file PNG yang diizinkan.', 'error');
      return;
    }

    if (file.size === 0) {
      showError('File kosong. Pilih file PNG skin yang valid.');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      showError(`Ukuran file terlalu besar (${formatBytes(file.size)}). Batas maksimal adalah 512 KB.`);
      showToast('Ukuran file melebihi 512 KB.', 'error');
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      if (!hasPngSignature(buf)) {
        showError('Signature file tidak valid. Pastikan file benar-benar gambar PNG asli (bukan hasil rename).');
        return;
      }

      const img = await readImageFromBlob(file);
      const validDim =
        (img.width === 64 && img.height === 64) || (img.width === 64 && img.height === 32);

      if (!validDim) {
        showError(
          `Dimensi gambar tidak sesuai (${img.width}×${img.height}px). Gunakan skin Minecraft Java Edition 64×64 atau 64×32.`
        );
        showToast('Dimensi harus 64×64 atau 64×32.', 'error');
        return;
      }

      state.file = file;
      state.width = img.width;
      state.height = img.height;
      state.uploadedUrl = '';

      resultCard.classList.add('hidden');
      previewEmpty.classList.add('hidden');
      previewHint.classList.remove('hidden');
      fileMeta.classList.remove('hidden');
      previewActions.classList.remove('hidden');

      metaDim.textContent = `${img.width}×${img.height}`;
      metaSize.textContent = formatBytes(file.size);
      metaModel.textContent = state.model === 'slim' ? 'Slim' : 'Classic';

      toggleRotateBtn.disabled = false;
      toggleLayerBtn.disabled = false;
      resetViewBtn.disabled = false;
      uploadSubmitBtn.disabled = false;

      viewer.loadImage(img, state.model);
      showToast('Skin valid & siap diunggah!', 'success');
    } catch (err) {
      showError(err.message || 'Gagal membaca file skin PNG.');
    }
  }

  function clearSkin() {
    state.file = null;
    state.width = 0;
    state.height = 0;
    state.uploadedUrl = '';
    fileInput.value = '';
    clearError();
    viewer.clear();

    previewEmpty.classList.remove('hidden');
    previewHint.classList.add('hidden');
    fileMeta.classList.add('hidden');
    previewActions.classList.add('hidden');
    resultCard.classList.add('hidden');

    toggleRotateBtn.disabled = true;
    toggleLayerBtn.disabled = true;
    resetViewBtn.disabled = true;
    uploadSubmitBtn.disabled = true;
  }

  async function uploadSkin() {
    if (!state.file || state.isUploading) return;
    clearError();
    setLoading(true, 'Mengunggah & memverifikasi skin ke server...');

    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'image/png',
          'X-Skin-Model': state.model
        },
        body: state.file
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.ok || !data.url) {
        const msg = data?.error || `Upload gagal (HTTP ${response.status}). Silakan coba lagi.`;
        showError(msg);
        showToast('Upload gagal.', 'error');
        return;
      }

      state.uploadedUrl = data.url;
      resultUrlInput.value = data.url;
      openImageBtn.href = data.url;
      updateCommandOutput();

      resultCard.classList.remove('hidden');
      resultCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast('Skin berhasil diunggah!', 'success');
    } catch (_err) {
      showError('Tidak dapat terhubung ke server upload. Pastikan koneksi internet aktif dan backend Vercel sudah terpasang.');
      showToast('Koneksi upload gagal.', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function copyText(text, successMsg) {
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      showToast(successMsg, 'success');
    } catch (_err) {
      const tmp = document.createElement('textarea');
      tmp.value = text;
      tmp.setAttribute('readonly', '');
      tmp.style.position = 'fixed';
      tmp.style.opacity = '0';
      document.body.appendChild(tmp);
      tmp.select();
      try {
        document.execCommand('copy');
        showToast(successMsg, 'success');
      } catch (_e) {
        showToast('Gagal menyalin otomatis. Salin manual dari kolom.', 'error');
      }
      tmp.remove();
    }
  }

  // Event Bindings
  selectSkinBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  dropzone.addEventListener('click', () => {
    if (!state.isUploading) fileInput.click();
  });

  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!state.isUploading) fileInput.click();
    }
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleSelectedFile(file);
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove('is-dragover');
    });
  });

  dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleSelectedFile(file);
  });

  modelClassicBtn.addEventListener('click', () => setModel('classic'));
  modelSlimBtn.addEventListener('click', () => setModel('slim'));

  toggleRotateBtn.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    viewer.setAutoRotate(state.autoRotate);
    toggleRotateBtn.textContent = `Auto Rotate: ${state.autoRotate ? 'ON' : 'OFF'}`;
  });

  toggleLayerBtn.addEventListener('click', () => {
    state.showOverlay = !state.showOverlay;
    viewer.setOverlay(state.showOverlay);
    toggleLayerBtn.textContent = `Outer Layer: ${state.showOverlay ? 'ON' : 'OFF'}`;
  });

  resetViewBtn.addEventListener('click', () => viewer.resetView());

  replaceSkinBtn.addEventListener('click', () => fileInput.click());
  removeSkinBtn.addEventListener('click', clearSkin);
  uploadSubmitBtn.addEventListener('click', uploadSkin);

  copyUrlBtn.addEventListener('click', () => copyText(resultUrlInput.value, 'URL skin berhasil disalin!'));
  copyCmdBtn.addEventListener('click', () => copyText(resultCmdInput.value, 'Perintah Minecraft berhasil disalin!'));

  cmdTabSet.addEventListener('click', () => {
    state.cmdMode = 'set';
    cmdTabSet.classList.add('is-active');
    cmdTabUrl.classList.remove('is-active');
    updateCommandOutput();
  });

  cmdTabUrl.addEventListener('click', () => {
    state.cmdMode = 'url';
    cmdTabUrl.classList.add('is-active');
    cmdTabSet.classList.remove('is-active');
    updateCommandOutput();
  });

  uploadAnotherBtn.addEventListener('click', () => {
    clearSkin();
    document.getElementById('upload').scrollIntoView({ behavior: 'smooth' });
  });

  trySampleBtn.addEventListener('click', () => {
    const sampleCanvas = window.createImperialSampleSkin();
    sampleCanvas.toBlob((blob) => {
      if (!blob) return;
      const sampleFile = new File([blob], 'imperial-knight-sample.png', { type: 'image/png' });
      handleSelectedFile(sampleFile);
      document.getElementById('upload').scrollIntoView({ behavior: 'smooth' });
    }, 'image/png');
  });
})();
