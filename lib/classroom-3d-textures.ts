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

/**
 * Clean mipmapped anisotropic filtering for floor & wall textures so oblique
 * perspective angles have zero moire / shimmering while keeping stylized warmth.
 */
function configureAntiAliasedRepeatTexture(
  texture: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
}

/**
 * Clean warm honey-oak wooden floor with soft seams (zero perspective moire).
 */
export function createWoodFloorPbr(): ProceduralPbrSet {
  const size = 256;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  const plankRows = 4;
  const rowH = size / plankRows; // 64px per plank row
  const tones = ['#f4cb88', '#edc078', '#f7d192', '#eab96f'];

  albedo.ctx.fillStyle = '#eab96f';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#bcbcbc';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#8e8e8e';
  bump.ctx.fillRect(0, 0, size, size);

  for (let r = 0; r < plankRows; r += 1) {
    const y = r * rowH;
    const stagger = (r % 2) * 64;
    const plankW = 128;

    for (let p = -1; p <= 2; p += 1) {
      const x = p * plankW + stagger;
      const tone = tones[(r * 3 + p + 8) % tones.length];
      albedo.ctx.fillStyle = tone;
      albedo.ctx.fillRect(x, y, plankW, rowH);

      // Gentle warm top highlight & lower shade per plank
      albedo.ctx.fillStyle = 'rgba(255, 248, 224, 0.34)';
      albedo.ctx.fillRect(x + 3, y + 3, plankW - 6, 4);
      albedo.ctx.fillStyle = 'rgba(196, 134, 62, 0.14)';
      albedo.ctx.fillRect(x + 3, y + rowH - 6, plankW - 6, 4);

      // Subtle wood grain dashes
      albedo.ctx.fillStyle = 'rgba(198, 136, 66, 0.16)';
      albedo.ctx.fillRect(x + 20 + ((r * 19 + p * 11 + 40) % 24), y + 20, 24, 3);
      albedo.ctx.fillRect(x + 56 + ((r * 13 + p * 17 + 40) % 24), y + 40, 28, 3);

      const rv = 166 + ((r * 17 + p * 23 + 100) % 28);
      rough.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rough.ctx.fillRect(x + 3, y + 3, plankW - 6, rowH - 6);

      // Soft warm caramel vertical seam (low contrast to eliminate shimmering)
      albedo.ctx.fillStyle = '#cf9756';
      albedo.ctx.fillRect(x, y, 2, rowH);
      bump.ctx.fillStyle = '#626262';
      bump.ctx.fillRect(x, y, 2, rowH);
      rough.ctx.fillStyle = '#dcdcdc';
      rough.ctx.fillRect(x, y, 2, rowH);
    }

    albedo.ctx.fillStyle = '#cc9452';
    albedo.ctx.fillRect(0, y, size, 2);
    bump.ctx.fillStyle = '#5c5c5c';
    bump.ctx.fillRect(0, y, size, 2);
    rough.ctx.fillStyle = '#dfdfdf';
    rough.ctx.fillRect(0, y, size, 2);
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configureAntiAliasedRepeatTexture(map, 5.0, 2.3, true);
  configureAntiAliasedRepeatTexture(roughnessMap, 5.0, 2.3, false);
  configureAntiAliasedRepeatTexture(bumpMap, 5.0, 2.3, false);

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
 * Clean sky-blue ceramic wall tiles matching the 2D classroom palette.
 */
export function createBlueTileWallPbr(): ProceduralPbrSet {
  const size = 256;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  const cells = 4;
  const cell = size / cells;

  albedo.ctx.fillStyle = '#edf9ff';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#cfcfcf';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#646464';
  bump.ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < cells; row += 1) {
    for (let col = 0; col < cells; col += 1) {
      const x = col * cell;
      const y = row * cell;
      albedo.ctx.fillStyle = (row + col) % 2 === 0 ? '#c9ecfe' : '#d6f2ff';
      albedo.ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);

      albedo.ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      albedo.ctx.fillRect(x + 3, y + 3, cell - 6, 3);
      albedo.ctx.fillRect(x + 3, y + 3, 3, cell - 6);
      albedo.ctx.fillStyle = 'rgba(130, 195, 236, 0.25)';
      albedo.ctx.fillRect(x + 3, y + cell - 6, cell - 6, 3);

      rough.ctx.fillStyle = '#848484';
      rough.ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
      bump.ctx.fillStyle = '#b4b4b4';
      bump.ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
    }
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configureAntiAliasedRepeatTexture(map, 4.0, 1.35, true);
  configureAntiAliasedRepeatTexture(roughnessMap, 4.0, 1.35, false);
  configureAntiAliasedRepeatTexture(bumpMap, 4.0, 1.35, false);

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
 * Clean coral-pink woven reading rug with decorative stitched border.
 */
export function createReadingRugTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose(): void;
} {
  const w = 256;
  const h = 160;
  const albedo = createOffscreenCanvas(w, h);
  const bump = createOffscreenCanvas(w, h);

  albedo.ctx.fillStyle = '#f49590';
  albedo.ctx.fillRect(0, 0, w, h);

  albedo.ctx.fillStyle = '#da6e6b';
  albedo.ctx.fillRect(0, 0, w, 6);
  albedo.ctx.fillRect(0, h - 6, w, 6);
  albedo.ctx.fillRect(0, 0, 6, h);
  albedo.ctx.fillRect(w - 6, 0, 6, h);

  albedo.ctx.fillStyle = '#fbc0a8';
  albedo.ctx.fillRect(12, 12, w - 24, 3);
  albedo.ctx.fillRect(12, h - 15, w - 24, 3);
  albedo.ctx.fillRect(12, 12, 3, h - 24);
  albedo.ctx.fillRect(w - 15, 12, 3, h - 24);

  albedo.ctx.fillStyle = '#da6e6b';
  for (const [cx, cy] of [
    [18, 18],
    [w - 26, 18],
    [18, h - 26],
    [w - 26, h - 26],
  ]) {
    albedo.ctx.fillRect(cx, cy, 8, 8);
  }

  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, w, h);
  for (let y = 6; y < h - 6; y += 4) {
    albedo.ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(155,55,55,0.03)';
    albedo.ctx.fillRect(6, y, w - 12, 2);
    bump.ctx.fillStyle = y % 8 === 0 ? '#909090' : '#727272';
    bump.ctx.fillRect(6, y, w - 12, 2);
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.minFilter = THREE.LinearMipmapLinearFilter;

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;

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
 * Crisp pixel-art terminal face texture library (NearestFilter preserved so pixel eyes stay razor-sharp).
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

    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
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
