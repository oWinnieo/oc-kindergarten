import * as THREE from 'three';

import type { AgentTaskState } from './classroom-runtime';

export type TerminalFaceExpression =
  | AgentTaskState
  | 'moving'
  | 'blink'
  | 'roamer';

function createOffscreenCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to create 2D canvas for procedural PBR texture');
  return { canvas, ctx };
}

export interface ProceduralPbrSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose(): void;
}

function configureRepeatTexture(
  texture: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
}

/**
 * Warm golden honey-oak wooden floor matching the 2D classroom palette.
 */
export function createWoodFloorPbr(): ProceduralPbrSet {
  const size = 512;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  const plankRows = 8;
  const rowH = size / plankRows;
  const tones = ['#f2c57e', '#eab86d', '#f5cb86', '#e6b264'];

  albedo.ctx.fillStyle = '#e6b264';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#b8b8b8';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#909090';
  bump.ctx.fillRect(0, 0, size, size);

  for (let r = 0; r < plankRows; r += 1) {
    const y = r * rowH;
    const stagger = (r % 2) * 128 + ((r * 37) % 48);
    const plankW = 256;

    for (let p = -1; p <= 2; p += 1) {
      const x = p * plankW + stagger;
      const tone = tones[(r * 3 + p + 8) % tones.length];
      albedo.ctx.fillStyle = tone;
      albedo.ctx.fillRect(x, y, plankW, rowH);

      // Subtle warm top highlight & bottom shade per plank
      const grad = albedo.ctx.createLinearGradient(0, y, 0, y + rowH);
      grad.addColorStop(0, 'rgba(255, 246, 214, 0.28)');
      grad.addColorStop(0.82, 'rgba(255, 246, 214, 0)');
      grad.addColorStop(1, 'rgba(155, 92, 34, 0.16)');
      albedo.ctx.fillStyle = grad;
      albedo.ctx.fillRect(x, y, plankW, rowH);

      // Subtle wood grain lines
      albedo.ctx.strokeStyle = 'rgba(173, 108, 42, 0.12)';
      albedo.ctx.lineWidth = 1;
      for (let g = 0; g < 4; g += 1) {
        const gy = y + 10 + g * 14 + ((r * 7 + g * 5) % 5);
        albedo.ctx.beginPath();
        albedo.ctx.moveTo(x + 4, gy);
        albedo.ctx.lineTo(x + plankW - 4, gy + ((g % 2) - 0.5) * 2);
        albedo.ctx.stroke();
      }

      // Variation in roughness per plank
      const rv = 152 + ((r * 19 + p * 23 + 100) % 42);
      rough.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rough.ctx.fillRect(x + 2, y + 2, plankW - 4, rowH - 4);

      // Vertical seam
      albedo.ctx.fillStyle = '#c48540';
      albedo.ctx.fillRect(x, y, 3, rowH);
      bump.ctx.fillStyle = '#383838';
      bump.ctx.fillRect(x, y, 3, rowH);
      rough.ctx.fillStyle = '#ececec';
      rough.ctx.fillRect(x, y, 3, rowH);
    }

    // Horizontal seam
    albedo.ctx.fillStyle = '#be7f3a';
    albedo.ctx.fillRect(0, y, size, 3);
    bump.ctx.fillStyle = '#303030';
    bump.ctx.fillRect(0, y, size, 3);
    rough.ctx.fillStyle = '#f0f0f0';
    rough.ctx.fillRect(0, y, size, 3);
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configureRepeatTexture(map, 4.5, 2.2, true);
  configureRepeatTexture(roughnessMap, 4.5, 2.2, false);
  configureRepeatTexture(bumpMap, 4.5, 2.2, false);

  return {
    map,
    roughnessMap,
    bumpMap,
    dispose() {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Sky-blue ceramic wall tiles matching the 2D classroom back wall.
 */
export function createBlueTileWallPbr(): ProceduralPbrSet {
  const size = 512;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  const cells = 4;
  const cell = size / cells;

  albedo.ctx.fillStyle = '#eaf7ff';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#d4d4d4';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#404040';
  bump.ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < cells; row += 1) {
    for (let col = 0; col < cells; col += 1) {
      const x = col * cell;
      const y = row * cell;
      const shade = (row + col) % 2 === 0 ? '#c8ebfd' : '#d4f0fe';
      albedo.ctx.fillStyle = shade;
      albedo.ctx.fillRect(x + 4, y + 4, cell - 8, cell - 8);

      const grad = albedo.ctx.createLinearGradient(x, y, x, y + cell);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      grad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(1, 'rgba(84, 158, 212, 0.18)');
      albedo.ctx.fillStyle = grad;
      albedo.ctx.fillRect(x + 4, y + 4, cell - 8, cell - 8);

      rough.ctx.fillStyle = '#6c6c6c';
      rough.ctx.fillRect(x + 4, y + 4, cell - 8, cell - 8);

      bump.ctx.fillStyle = '#c8c8c8';
      bump.ctx.fillRect(x + 5, y + 5, cell - 10, cell - 10);
    }
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configureRepeatTexture(map, 4.0, 1.35, true);
  configureRepeatTexture(roughnessMap, 4.0, 1.35, false);
  configureRepeatTexture(bumpMap, 4.0, 1.35, false);

  return {
    map,
    roughnessMap,
    bumpMap,
    dispose() {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Coral-pink woven reading rug with decorative stitched border.
 */
export function createReadingRugTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose(): void;
} {
  const w = 512;
  const h = 320;
  const albedo = createOffscreenCanvas(w, h);
  const bump = createOffscreenCanvas(w, h);

  albedo.ctx.fillStyle = '#f38e89';
  albedo.ctx.fillRect(0, 0, w, h);

  // Outer woven frame
  albedo.ctx.strokeStyle = '#d96966';
  albedo.ctx.lineWidth = 14;
  albedo.ctx.strokeRect(7, 7, w - 14, h - 14);

  // Inner decorative gold-peach stitch frame
  albedo.ctx.strokeStyle = '#f9b79e';
  albedo.ctx.lineWidth = 4;
  albedo.ctx.strokeRect(24, 24, w - 48, h - 48);

  // Corner motifs
  for (const [cx, cy] of [
    [32, 32],
    [w - 32, 32],
    [32, h - 32],
    [w - 32, h - 32],
  ]) {
    albedo.ctx.strokeStyle = '#d96966';
    albedo.ctx.lineWidth = 3;
    albedo.ctx.strokeRect(cx - 8, cy - 8, 16, 16);
  }

  // Subtle fabric weave noise
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) {
    albedo.ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(160,60,60,0.04)';
    albedo.ctx.fillRect(0, y, w, 2);
    bump.ctx.fillStyle = y % 8 === 0 ? '#969696' : '#6c6c6c';
    bump.ctx.fillRect(0, y, w, 2);
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.colorSpace = THREE.NoColorSpace;

  return {
    map,
    bumpMap,
    dispose() {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Crisp pixel-art terminal face texture library (cached per expression).
 */
export function createTerminalFaceTextureSet(): {
  get(expression: TerminalFaceExpression): THREE.CanvasTexture;
  dispose(): void;
} {
  const cache = new Map<TerminalFaceExpression, THREE.CanvasTexture>();

  const build = (expression: TerminalFaceExpression): THREE.CanvasTexture => {
    const { canvas, ctx } = createOffscreenCanvas(128, 96);

    // Glossy deep terminal CRT backdrop
    const bg = ctx.createRadialGradient(64, 42, 8, 64, 48, 76);
    bg.addColorStop(0, '#0f2233');
    bg.addColorStop(1, '#060e16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 96);

    // Subtle scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < 96; y += 4) {
      ctx.fillRect(0, y, 128, 1);
    }

    const cyan = '#42f2ff';
    const cyanGlow = '#96fbff';
    const amber = '#ffbe4d';

    const drawPixelEye = (cx: number, cy: number, w: number, h: number, color = cyan) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 4);
      ctx.fill();
      ctx.fillStyle = cyanGlow;
      ctx.fillRect(cx - w / 2 + 2, cy - h / 2 + 2, Math.max(3, w - 4), 4);
    };

    const drawSmile = (cy: number, width = 20, happy = true, color = cyan) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (happy) {
        ctx.arc(64, cy - 4, width / 2, 0.2 * Math.PI, 0.8 * Math.PI);
      } else {
        ctx.arc(64, cy + 8, width / 2, 1.2 * Math.PI, 1.8 * Math.PI);
      }
      ctx.stroke();
    };

    switch (expression) {
      case 'blink': {
        ctx.fillStyle = cyan;
        ctx.fillRect(32, 42, 18, 5);
        ctx.fillRect(78, 42, 18, 5);
        drawSmile(66, 18, true);
        break;
      }
      case 'writing': {
        drawPixelEye(42, 44, 14, 22);
        drawPixelEye(86, 44, 14, 22);
        // Focused little flat-smile + tiny stylus spark
        ctx.fillStyle = cyan;
        ctx.fillRect(56, 67, 16, 5);
        break;
      }
      case 'researching': {
        // Curious scanning eyes shifted slightly left
        drawPixelEye(38, 40, 15, 25);
        drawPixelEye(82, 40, 15, 25);
        drawSmile(67, 16, true);
        break;
      }
      case 'executing': {
        // Energetic happy ^ ^ eyes
        ctx.strokeStyle = cyan;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const cx of [41, 87]) {
          ctx.beginPath();
          ctx.moveTo(cx - 10, 48);
          ctx.lineTo(cx, 35);
          ctx.lineTo(cx + 10, 48);
          ctx.stroke();
        }
        drawSmile(66, 24, true);
        break;
      }
      case 'syncing': {
        drawPixelEye(41, 42, 14, 24);
        drawPixelEye(87, 42, 14, 24);
        // Little wireless arcs at top center
        ctx.strokeStyle = cyanGlow;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(64, 26, 8, 1.2 * Math.PI, 1.8 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(64, 26, 14, 1.22 * Math.PI, 1.78 * Math.PI);
        ctx.stroke();
        drawSmile(68, 18, true);
        break;
      }
      case 'error': {
        // Amber-cyan alert X X eyes & worried mouth
        ctx.strokeStyle = amber;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        for (const cx of [41, 87]) {
          ctx.beginPath();
          ctx.moveTo(cx - 8, 34);
          ctx.lineTo(cx + 8, 50);
          ctx.moveTo(cx + 8, 34);
          ctx.lineTo(cx - 8, 50);
          ctx.stroke();
        }
        drawSmile(70, 20, false, amber);
        break;
      }
      case 'roamer': {
        // Sparkly explorer face
        drawPixelEye(41, 40, 16, 26, '#5cf7ff');
        drawPixelEye(87, 40, 16, 26, '#5cf7ff');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(37, 32, 5, 5);
        ctx.fillRect(83, 32, 5, 5);
        drawSmile(66, 26, true, '#5cf7ff');
        break;
      }
      case 'moving': {
        drawPixelEye(41, 40, 15, 26);
        drawPixelEye(87, 40, 15, 26);
        drawSmile(66, 22, true);
        break;
      }
      case 'idle':
      default: {
        drawPixelEye(41, 41, 14, 24);
        drawPixelEye(87, 41, 14, 24);
        drawSmile(67, 19, true);
        break;
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  };

  return {
    get(expression: TerminalFaceExpression) {
      let existing = cache.get(expression);
      if (!existing) {
        existing = build(expression);
        cache.set(expression, existing);
      }
      return existing;
    },
    dispose() {
      cache.forEach((tex) => tex.dispose());
      cache.clear();
    },
  };
}
