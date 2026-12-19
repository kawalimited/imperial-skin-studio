/* ==========================================================================
   IMPERIAL SKIN STUDIO — Lightweight 3D Minecraft Skin Viewer (0 Dependency)
   Supports 64x64 (Modern) & 64x32 (Legacy) + Classic (4px) & Slim (3px)
   ========================================================================== */

(function (global) {
  'use strict';

  const SCALE = 5; // 1 Minecraft pixel = 5 CSS px (character height = 32 * 5 = 160px)

  function extractFace(img, sx, sy, sw, sh, flipX) {
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (flipX) {
      ctx.translate(sw, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return canvas.toDataURL('image/png');
  }

  function createBox({ w, h, d, x, y, z, faces, isOverlay }) {
    const box = document.createElement('div');
    box.className = 'mc-part';

    const pw = w * SCALE;
    const ph = h * SCALE;
    const pd = d * SCALE;

    box.style.width = `${pw}px`;
    box.style.height = `${ph}px`;
    box.style.left = `${-pw / 2}px`;
    box.style.top = `${-ph / 2}px`;
    box.style.transform = `translate3d(${x * SCALE}px, ${y * SCALE}px, ${z * SCALE}px)`;

    const specs = [
      { key: 'front', w: pw, h: ph, t: `translateZ(${pd / 2}px)` },
      { key: 'back', w: pw, h: ph, t: `rotateY(180deg) translateZ(${pd / 2}px)` },
      { key: 'right', w: pd, h: ph, t: `rotateY(-90deg) translateZ(${pw / 2}px)` },
      { key: 'left', w: pd, h: ph, t: `rotateY(90deg) translateZ(${pw / 2}px)` },
      { key: 'top', w: pw, h: pd, t: `rotateX(90deg) translateZ(${ph / 2}px)` },
      { key: 'bottom', w: pw, h: pd, t: `rotateX(-90deg) translateZ(${ph / 2}px)` }
    ];

    specs.forEach((s) => {
      const url = faces[s.key];
      if (!url) return;
      const face = document.createElement('div');
      face.className = isOverlay ? 'mc-face mc-face--overlay' : 'mc-face';
      face.style.width = `${s.w}px`;
      face.style.height = `${s.h}px`;
      face.style.left = `${(pw - s.w) / 2}px`;
      face.style.top = `${(ph - s.h) / 2}px`;
      face.style.transform = s.t;
      face.style.backgroundImage = `url(${url})`;
      box.appendChild(face);
    });

    return box;
  }

  class ImperialSkinViewer {
    constructor(stageElement) {
      this.stage = stageElement;
      this.scene = null;
      this.img = null;
      this.model = 'classic';
      this.showOverlay = true;
      this.autoRotate = true;
      this.yaw = -24;
      this.pitch = -10;
      this.dragging = false;
      this.lastX = 0;
      this.lastY = 0;
      this.rafId = null;
      this.lastFrame = 0;

      this._bindEvents();
    }

    _bindEvents() {
      this.stage.addEventListener('pointerdown', (e) => {
        if (!this.scene) return;
        this.dragging = true;
        this.autoRotate = false;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.stage.setPointerCapture(e.pointerId);
        if (this.onAutoRotateChange) this.onAutoRotateChange(false);
      });

      this.stage.addEventListener('pointermove', (e) => {
        if (!this.dragging || !this.scene) return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.yaw += dx * 0.7;
        this.pitch = Math.max(-55, Math.min(45, this.pitch - dy * 0.5));
        this._applyTransform();
      });

      const endDrag = () => {
        this.dragging = false;
      };
      this.stage.addEventListener('pointerup', endDrag);
      this.stage.addEventListener('pointercancel', endDrag);
      this.stage.addEventListener('pointerleave', endDrag);
    }

    _applyTransform() {
      if (!this.scene) return;
      this.scene.style.transform = `rotateX(${this.pitch}deg) rotateY(${this.yaw}deg)`;
    }

    _startLoop() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.lastFrame = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
        this.lastFrame = now;
        if (this.scene && this.autoRotate && !this.dragging) {
          this.yaw += dt * 32;
          this._applyTransform();
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    stopLoop() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    loadImage(img, model) {
      this.img = img;
      if (model) this.model = model;
      this.render();
      this._startLoop();
    }

    setModel(model) {
      this.model = model === 'slim' ? 'slim' : 'classic';
      if (this.img) this.render();
    }

    setOverlay(show) {
      this.showOverlay = Boolean(show);
      if (this.img) this.render();
    }

    setAutoRotate(enabled) {
      this.autoRotate = Boolean(enabled);
    }

    resetView() {
      this.yaw = -24;
      this.pitch = -10;
      this._applyTransform();
    }

    clear() {
      this.img = null;
      this.stopLoop();
      if (this.scene && this.scene.parentNode) {
        this.scene.parentNode.removeChild(this.scene);
      }
      this.scene = null;
    }

    render() {
      if (!this.img) return;
      const img = this.img;
      const isLegacy = img.height === 32;
      const armW = this.model === 'slim' ? 3 : 4;
      const armOffset = this.model === 'slim' ? 5.5 : 6;

      if (this.scene && this.scene.parentNode) {
        this.scene.parentNode.removeChild(this.scene);
      }

      const scene = document.createElement('div');
      scene.className = 'mc-scene';

      // Helper for mapping standard 64x64 cube UVs
      const uv = (u, v, w, h, d, flip) => ({
        top: extractFace(img, u + d, v, w, d, flip),
        bottom: extractFace(img, u + d + w, v, w, d, flip),
        right: extractFace(img, u, v + d, d, h, flip),
        front: extractFace(img, u + d, v + d, w, h, flip),
        left: extractFace(img, u + d + w, v + d, d, h, flip),
        back: extractFace(img, u + d + w + d, v + d, w, h, flip)
      });

      // Head (center y = -12)
      scene.appendChild(createBox({ w: 8, h: 8, d: 8, x: 0, y: -12, z: 0, faces: uv(0, 0, 8, 8, 8, false) }));
      if (this.showOverlay) {
        scene.appendChild(
          createBox({ w: 8.6, h: 8.6, d: 8.6, x: 0, y: -12, z: 0, faces: uv(32, 0, 8, 8, 8, false), isOverlay: true })
        );
      }

      // Body (center y = -2)
      scene.appendChild(createBox({ w: 8, h: 12, d: 4, x: 0, y: -2, z: 0, faces: uv(16, 16, 8, 12, 4, false) }));
      if (this.showOverlay && !isLegacy) {
        scene.appendChild(
          createBox({ w: 8.4, h: 12.4, d: 4.4, x: 0, y: -2, z: 0, faces: uv(16, 32, 8, 12, 4, false), isOverlay: true })
        );
      }

      // Right Arm (viewer's left side, x = -armOffset)
      scene.appendChild(
        createBox({ w: armW, h: 12, d: 4, x: -armOffset, y: -2, z: 0, faces: uv(40, 16, armW, 12, 4, false) })
      );
      if (this.showOverlay && !isLegacy) {
        scene.appendChild(
          createBox({
            w: armW + 0.4,
            h: 12.4,
            d: 4.4,
            x: -armOffset,
            y: -2,
            z: 0,
            faces: uv(40, 32, armW, 12, 4, false),
            isOverlay: true
          })
        );
      }

      // Left Arm (viewer's right side, x = +armOffset)
      const leftArmFaces = isLegacy
        ? uv(40, 16, armW, 12, 4, true)
        : uv(32, 48, armW, 12, 4, false);
      scene.appendChild(createBox({ w: armW, h: 12, d: 4, x: armOffset, y: -2, z: 0, faces: leftArmFaces }));
      if (this.showOverlay && !isLegacy) {
        scene.appendChild(
          createBox({
            w: armW + 0.4,
            h: 12.4,
            d: 4.4,
            x: armOffset,
            y: -2,
            z: 0,
            faces: uv(48, 48, armW, 12, 4, false),
            isOverlay: true
          })
        );
      }

      // Right Leg (x = -2, y = 10)
      scene.appendChild(createBox({ w: 4, h: 12, d: 4, x: -2, y: 10, z: 0, faces: uv(0, 16, 4, 12, 4, false) }));
      if (this.showOverlay && !isLegacy) {
        scene.appendChild(
          createBox({ w: 4.4, h: 12.4, d: 4.4, x: -2, y: 10, z: 0, faces: uv(0, 32, 4, 12, 4, false), isOverlay: true })
        );
      }

      // Left Leg (x = +2, y = 10)
      const leftLegFaces = isLegacy ? uv(0, 16, 4, 12, 4, true) : uv(16, 48, 4, 12, 4, false);
      scene.appendChild(createBox({ w: 4, h: 12, d: 4, x: 2, y: 10, z: 0, faces: leftLegFaces }));
      if (this.showOverlay && !isLegacy) {
        scene.appendChild(
          createBox({ w: 4.4, h: 12.4, d: 4.4, x: 2, y: 10, z: 0, faces: uv(0, 48, 4, 12, 4, false), isOverlay: true })
        );
      }

      this.scene = scene;
      this.stage.appendChild(scene);
      this._applyTransform();
    }
  }

  // Procedural Imperial Hardcore Knight 64x64 sample skin (for instant preview testing)
  function createImperialSampleSkin() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    const r = (x, y, w, h, color) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    };

    // Head base (dark armored skin + glowing crimson visor)
    r(0, 0, 32, 16, '#231f24');
    r(8, 0, 8, 8, '#2d272e');
    r(8, 8, 8, 8, '#2b252c'); // face front
    r(8, 8, 8, 3, '#171318'); // helm brow
    r(9, 11, 2, 2, '#ef4444'); // left eye
    r(13, 11, 2, 2, '#ef4444'); // right eye
    r(10, 14, 4, 1, '#4a4147'); // chin guard

    // Outer helm / crimson crest
    r(40, 0, 8, 8, '#991b1b');
    r(42, 2, 4, 4, '#dc2626');
    r(40, 8, 8, 2, '#7f1d1d');
    r(43, 8, 2, 4, '#dc2626');

    // Torso (charcoal plate + crimson emblem)
    r(16, 16, 24, 16, '#1a171c');
    r(20, 20, 8, 12, '#241f26'); // front chest
    r(22, 22, 4, 4, '#dc2626'); // crimson core
    r(23, 23, 2, 2, '#fca5a5');
    r(20, 28, 8, 2, '#7f1d1d'); // belt
    r(23, 28, 2, 2, '#d4af37'); // gold buckle

    // Outer jacket cape trim
    r(20, 36, 8, 2, '#991b1b');
    r(32, 36, 8, 10, '#7f1d1d');

    // Right Arm & Left Arm
    r(40, 16, 16, 16, '#1c181e');
    r(44, 20, 4, 12, '#262028');
    r(44, 20, 4, 3, '#991b1b'); // shoulder guard
    r(44, 29, 4, 3, '#3b333c'); // gauntlet

    r(32, 48, 16, 16, '#1c181e');
    r(36, 52, 4, 12, '#262028');
    r(36, 52, 4, 3, '#991b1b');
    r(36, 61, 4, 3, '#3b333c');

    // Legs
    r(0, 16, 16, 16, '#161318');
    r(4, 20, 4, 12, '#1f1b22');
    r(4, 29, 4, 3, '#7f1d1d'); // crimson boot trim

    r(16, 48, 16, 16, '#161318');
    r(20, 52, 4, 12, '#1f1b22');
    r(20, 61, 4, 3, '#7f1d1d');

    return c;
  }

  global.ImperialSkinViewer = ImperialSkinViewer;
  global.createImperialSampleSkin = createImperialSampleSkin;
})(window);
