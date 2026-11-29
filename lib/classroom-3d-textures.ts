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
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

export interface ProceduralPbrSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose(): void;
}

function configurePixelRepeatTexture(
  texture: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
}

/**
 * Crisp pixel-art honey-oak wooden floor matching the 2D classroom sprite floor.
 */
export function createWoodFloorPbr(): ProceduralPbrSet {
  const size = 64;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  const plankRows = 4;
  const rowH = size / plankRows; // 16px per plank row
  const tones = ['#f2c67f', '#eab96e', '#f6cd89', '#e5b162'];

  albedo.ctx.fillStyle = '#e5b162';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#b4b4b4';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#909090';
  bump.ctx.fillRect(0, 0, size, size);

  for (let r = 0; r < plankRows; r += 1) {
    const y = r * rowH;
    const stagger = (r % 2) * 16;
    const plankW = 32;

    for (let p = -1; p <= 2; p += 1) {
      const x = p * plankW + stagger;
      const tone = tones[(r * 3 + p + 8) % tones.length];
      albedo.ctx.fillStyle = tone;
      albedo.ctx.fillRect(x, y, plankW, rowH);

      // 1px bright top highlight & 1px warm lower shade per pixel plank
      albedo.ctx.fillStyle = '#fae0a8';
      albedo.ctx.fillRect(x + 1, y + 1, plankW - 2, 1);
      albedo.ctx.fillStyle = '#d89b4f';
      albedo.ctx.fillRect(x + 1, y + rowH - 2, plankW - 2, 1);

      // Crisp 1px pixel wood grain dashes
      albedo.ctx.fillStyle = '#d39549';
      albedo.ctx.fillRect(x + 5 + ((r * 7 + p * 3 + 12) % 8), y + 5, 6, 1);
      albedo.ctx.fillRect(x + 14 + ((r * 5 + p * 5 + 12) % 8), y + 10, 7, 1);

      const rv = 158 + ((r * 17 + p * 23 + 100) % 36);
      rough.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rough.ctx.fillRect(x + 1, y + 1, plankW - 2, rowH - 2);

      // 1px dark plank seam
      albedo.ctx.fillStyle = '#b77735';
      albedo.ctx.fillRect(x, y, 1, rowH);
      bump.ctx.fillStyle = '#383838';
      bump.ctx.fillRect(x, y, 1, rowH);
      rough.ctx.fillStyle = '#ededed';
      rough.ctx.fillRect(x, y, 1, rowH);
    }

    albedo.ctx.fillStyle = '#b47432';
    albedo.ctx.fillRect(0, y, size, 1);
    bump.ctx.fillStyle = '#303030';
    bump.ctx.fillRect(0, y, size, 1);
    rough.ctx.fillStyle = '#f0f0f0';
    rough.ctx.fillRect(0, y, size, 1);
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configurePixelRepeatTexture(map, 5.5, 2.5, true);
  configurePixelRepeatTexture(roughnessMap, 5.5, 2.5, false);
  configurePixelRepeatTexture(bumpMap, 5.5, 2.5, false);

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
 * Crisp pixel-art sky-blue ceramic tile wall matching the 2D classroom wall.
 */
export function createBlueTileWallPbr(): ProceduralPbrSet {
  const size = 64;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  const cells = 4;
  const cell = size / cells; // 16px tile

  albedo.ctx.fillStyle = '#ecf8ff';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#d4d4d4';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#404040';
  bump.ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < cells; row += 1) {
    for (let col = 0; col < cells; col += 1) {
      const x = col * cell;
      const y = row * cell;
      albedo.ctx.fillStyle = (row + col) % 2 === 0 ? '#c4e9fd' : '#d2effe';
      albedo.ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

      // 1px pixel bevel highlight & shade inside each ceramic tile
      albedo.ctx.fillStyle = '#eef9ff';
      albedo.ctx.fillRect(x + 1, y + 1, cell - 2, 1);
      albedo.ctx.fillRect(x + 1, y + 1, 1, cell - 2);
      albedo.ctx.fillStyle = '#9fd5f5';
      albedo.ctx.fillRect(x + 1, y + cell - 2, cell - 2, 1);

      rough.ctx.fillStyle = '#787878';
      rough.ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      bump.ctx.fillStyle = '#c8c8c8';
      bump.ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configurePixelRepeatTexture(map, 4.0, 1.35, true);
  configurePixelRepeatTexture(roughnessMap, 4.0, 1.35, false);
  configurePixelRepeatTexture(bumpMap, 4.0, 1.35, false);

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
 * Crisp pixel-art coral-pink woven reading rug with pixel border & corner motifs.
 */
export function createReadingRugTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose(): void;
} {
  const w = 96;
  const h = 60;
  const albedo = createOffscreenCanvas(w, h);
  const bump = createOffscreenCanvas(w, h);

  albedo.ctx.fillStyle = '#f38e89';
  albedo.ctx.fillRect(0, 0, w, h);

  // 2px darker outer border
  albedo.ctx.fillStyle = '#d46260';
  albedo.ctx.fillRect(0, 0, w, 2);
  albedo.ctx.fillRect(0, h - 2, w, 2);
  albedo.ctx.fillRect(0, 0, 2, h);
  albedo.ctx.fillRect(w - 2, 0, 2, h);

  // 1px warm stitched inner frame
  albedo.ctx.fillStyle = '#f9b89f';
  albedo.ctx.fillRect(4, 4, w - 8, 1);
  albedo.ctx.fillRect(4, h - 5, w - 8, 1);
  albedo.ctx.fillRect(4, 4, 1, h - 8);
  albedo.ctx.fillRect(w - 5, 4, 1, h - 8);

  // Corner pixel squares
  albedo.ctx.fillStyle = '#d46260';
  for (const [cx, cy] of [
    [6, 6],
    [w - 9, 6],
    [6, h - 9],
    [w - 9, h - 9],
  ]) {
    albedo.ctx.fillRect(cx, cy, 3, 3);
  }

  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, w, h);
  for (let y = 2; y < h - 2; y += 2) {
    albedo.ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(155,55,55,0.05)';
    albedo.ctx.fillRect(2, y, w - 4, 1);
    bump.ctx.fillStyle = y % 4 === 0 ? '#969696' : '#6c6c6c';
    bump.ctx.fillRect(2, y, w - 4, 1);
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.NearestFilter;
  map.generateMipmaps = false;

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.magFilter = THREE.NearestFilter;
  bumpMap.minFilter = THREE.NearestFilter;
  bumpMap.generateMipmaps = false;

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
    const { canvas, ctx } = createOffscreenCanvas(64, 48);

    ctx.fillStyle = '#081520';
    ctx.fillRect(0, 0, 64, 48);
    ctx.fillStyle = '#0d2030';
    ctx.fillRect(3, 3, 58, 42);

    // Subtle pixel scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < 48; y += 2) {
      ctx.fillRect(0, y, 64, 1);
    }

    const cyan = '#42f2ff';
    const cyanGlow = '#aafdff';
    const amber = '#ffbe4d';

    const drawPixelEye = (cx: number, cy: number, w: number, h: number, color = cyan) => {
      const x = Math.round(cx - w / 2);
      const y = Math.round(cy - h / 2);
      ctx.fillStyle = color;
      ctx.fillRect(x, y + 1, w, h - 2);
      ctx.fillRect(x + 1, y, w - 2, h);
      ctx.fillStyle = cyanGlow;
      ctx.fillRect(x + 1, y + 1, Math.max(2, w - 2), 2);
    };

    const drawPixelSmile = (cy: number, happy = true, color = cyan) => {
      ctx.fillStyle = color;
      if (happy) {
        ctx.fillRect(26, cy - 2, 2, 2);
        ctx.fillRect(28, cy, 8, 2);
        ctx.fillRect(36, cy - 2, 2, 2);
      } else {
        ctx.fillRect(26, cy, 2, 2);
        ctx.fillRect(28, cy - 2, 8, 2);
        ctx.fillRect(36, cy, 2, 2);
      }
    };

    switch (expression) {
      case 'blink': {
        ctx.fillStyle = cyan;
        ctx.fillRect(16, 21, 9, 3);
        ctx.fillRect(39, 21, 9, 3);
        drawPixelSmile(34, true);
        break;
      }
      case 'writing': {
        drawPixelEye(21, 22, 7, 11);
        drawPixelEye(43, 22, 7, 11);
        ctx.fillStyle = cyan;
        ctx.fillRect(28, 34, 8, 2);
        break;
      }
      case 'researching': {
        drawPixelEye(19, 20, 7, 12);
        drawPixelEye(41, 20, 7, 12);
        drawPixelSmile(34, true);
        break;
      }
      case 'executing': {
        ctx.fillStyle = cyan;
        for (const cx of [20, 44]) {
          ctx.fillRect(cx - 4, 23, 2, 2);
          ctx.fillRect(cx - 2, 21, 2, 2);
          ctx.fillRect(cx, 19, 2, 2);
          ctx.fillRect(cx + 2, 21, 2, 2);
          ctx.fillRect(cx + 4, 23, 2, 2);
        }
        drawPixelSmile(34, true);
        break;
      }
      case 'syncing': {
        drawPixelEye(20, 21, 7, 12);
        drawPixelEye(44, 21, 7, 12);
        ctx.fillStyle = cyanGlow;
        ctx.fillRect(29, 9, 6, 2);
        ctx.fillRect(27, 11, 2, 2);
        ctx.fillRect(35, 11, 2, 2);
        ctx.fillRect(31, 13, 2, 2);
        drawPixelSmile(35, true);
        break;
      }
      case 'error': {
        ctx.fillStyle = amber;
        for (const cx of [20, 44]) {
          for (let d = -3; d <= 3; d += 1) {
            ctx.fillRect(cx + d, 21 + d, 2, 2);
            ctx.fillRect(cx + d, 21 - d, 2, 2);
          }
        }
        drawPixelSmile(35, false, amber);
        break;
      }
      case 'roamer': {
        drawPixelEye(20, 20, 8, 13, '#5cf7ff');
        drawPixelEye(44, 20, 8, 13, '#5cf7ff');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(18, 16, 2, 2);
        ctx.fillRect(42, 16, 2, 2);
        drawPixelSmile(34, true, '#5cf7ff');
        break;
      }
      case 'moving': {
        drawPixelEye(20, 20, 7, 13);
        drawPixelEye(44, 20, 7, 13);
        drawPixelSmile(34, true);
        break;
      }
      case 'idle':
      default: {
        drawPixelEye(20, 20, 7, 12);
        drawPixelEye(44, 20, 7, 12);
        drawPixelSmile(34, true);
        break;
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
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
