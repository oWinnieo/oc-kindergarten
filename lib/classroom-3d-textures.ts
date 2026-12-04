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

export interface CharacterMaterialTextures {
  fabricRoughness: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  shellRoughness: THREE.CanvasTexture;
  shellBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose(): void;
}

/**
 * Deterministic fast hash for repeatable procedural grain without Math.random().
 */
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Clean mipmapped anisotropic filtering for floor, wall, and furniture textures
 * so oblique perspective angles have zero moire / shimmering while keeping tactile detail.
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
 * Warm sunlit honey-oak wooden floor with subtle plank sheen & grain variation.
 * Roughness contrast lets angled afternoon window sunlight glide softly across floorboards.
 */
export function createWoodFloorPbr(): ProceduralPbrSet {
  const size = 512;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  const plankRows = 4;
  const rowH = size / plankRows; // 128px per plank row
  const tones = ['#efc37d', '#e8b66c', '#f3ca87', '#e5b166', '#f0c580'];

  albedo.ctx.fillStyle = '#e5b166';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#9e9e9e';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#888888';
  bump.ctx.fillRect(0, 0, size, size);

  for (let r = 0; r < plankRows; r += 1) {
    const y = r * rowH;
    const stagger = (r % 2) * 128;
    const plankW = 256;

    for (let p = -1; p <= 2; p += 1) {
      const x = p * plankW + stagger;
      const seed = r * 17 + p * 31 + 40;
      const tone = tones[Math.abs(seed) % tones.length];
      albedo.ctx.fillStyle = tone;
      albedo.ctx.fillRect(x, y, plankW, rowH);

      // Subtle satin varnish roughness per plank (0.44..0.64 range for crisp sunlit bounce)
      const baseRough = 112 + Math.floor(hash2(r, p) * 44);
      rough.ctx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
      rough.ctx.fillRect(x + 3, y + 3, plankW - 6, rowH - 6);

      // Soft plank bevel highlight & bottom shadow
      albedo.ctx.fillStyle = 'rgba(255, 249, 232, 0.28)';
      albedo.ctx.fillRect(x + 4, y + 4, plankW - 8, 5);
      albedo.ctx.fillStyle = 'rgba(176, 114, 48, 0.14)';
      albedo.ctx.fillRect(x + 4, y + rowH - 8, plankW - 8, 5);

      // Layered organic wood grain streaks
      for (let g = 0; g < 9; g += 1) {
        const gy = y + 12 + g * 12 + Math.floor(hash2(seed, g) * 4);
        const gx = x + 10 + Math.floor(hash2(g, seed) * 70);
        const gw = 64 + Math.floor(hash2(seed + 3, g) * 120);
        const gh = 2 + (g % 2);
        albedo.ctx.fillStyle =
          g % 2 === 0 ? 'rgba(182, 118, 52, 0.13)' : 'rgba(255, 240, 204, 0.14)';
        albedo.ctx.fillRect(gx, gy, Math.min(gw, plankW - (gx - x) - 8), gh);

        const grv = Math.min(220, baseRough + (g % 2 === 0 ? 18 : -14));
        rough.ctx.fillStyle = `rgb(${grv},${grv},${grv})`;
        rough.ctx.fillRect(gx, gy, Math.min(gw, plankW - (gx - x) - 8), gh);

        bump.ctx.fillStyle = g % 2 === 0 ? '#787878' : '#969696';
        bump.ctx.fillRect(gx, gy, Math.min(gw, plankW - (gx - x) - 8), gh);
      }

      // Soft caramel vertical seam (low contrast to avoid moire)
      albedo.ctx.fillStyle = '#c58b4b';
      albedo.ctx.fillRect(x, y, 3, rowH);
      bump.ctx.fillStyle = '#525252';
      bump.ctx.fillRect(x, y, 3, rowH);
      rough.ctx.fillStyle = '#dcdcdc';
      rough.ctx.fillRect(x, y, 3, rowH);
    }

    albedo.ctx.fillStyle = '#c18746';
    albedo.ctx.fillRect(0, y, size, 3);
    bump.ctx.fillStyle = '#4c4c4c';
    bump.ctx.fillRect(0, y, size, 3);
    rough.ctx.fillStyle = '#e0e0e0';
    rough.ctx.fillRect(0, y, size, 3);
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configureAntiAliasedRepeatTexture(map, 4.2, 2.0, true);
  configureAntiAliasedRepeatTexture(roughnessMap, 4.2, 2.0, false);
  configureAntiAliasedRepeatTexture(bumpMap, 4.2, 2.0, false);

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
 * Sky-blue ceramic wall tiles matching the 2D kindergarten palette (used on wainscot & back accents)
 * with realistic glazed tile specular vs matte grout roughness separation.
 */
export function createBlueTileWallPbr(): ProceduralPbrSet {
  const size = 256;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  const cells = 4;
  const cell = size / cells;

  // Matte grout background
  albedo.ctx.fillStyle = '#e9f6fc';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#e0e0e0';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#565656';
  bump.ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < cells; row += 1) {
    for (let col = 0; col < cells; col += 1) {
      const x = col * cell;
      const y = row * cell;
      const toneIdx = (row * 3 + col) % 3;
      albedo.ctx.fillStyle =
        toneIdx === 0 ? '#c3e7fc' : toneIdx === 1 ? '#cfeefe' : '#bce2fa';
      albedo.ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);

      // Subtle ceramic bevel
      albedo.ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      albedo.ctx.fillRect(x + 3, y + 3, cell - 6, 3);
      albedo.ctx.fillRect(x + 3, y + 3, 3, cell - 6);
      albedo.ctx.fillStyle = 'rgba(116, 178, 224, 0.24)';
      albedo.ctx.fillRect(x + 3, y + cell - 6, cell - 6, 3);
      albedo.ctx.fillRect(x + cell - 6, y + 3, 3, cell - 6);

      // Glazed low-roughness ceramic face
      const rv = 78 + Math.floor(hash2(row, col) * 18);
      rough.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rough.ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
      bump.ctx.fillStyle = '#bcbcbc';
      bump.ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
    }
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configureAntiAliasedRepeatTexture(map, 4.5, 0.85, true);
  configureAntiAliasedRepeatTexture(roughnessMap, 4.5, 0.85, false);
  configureAntiAliasedRepeatTexture(bumpMap, 4.5, 0.85, false);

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
 * Warm cream-ivory matte plaster interior wall (inspired by sunlit architectural rooms)
 * with subtle trowel variation so window sunlight & shadows read vividly on upper walls.
 */
export function createWarmPlasterWallPbr(): ProceduralPbrSet {
  const size = 256;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  albedo.ctx.fillStyle = '#faf3e6';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#d6d6d6';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, size, size);

  const step = 8;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const n = hash2(x * 0.13, y * 0.13);
      const warmDelta = Math.round((n - 0.5) * 8);
      albedo.ctx.fillStyle = `rgb(${250 + warmDelta},${243 + warmDelta},${230 + Math.round(warmDelta * 0.8)})`;
      albedo.ctx.fillRect(x, y, step, step);

      const rv = 208 + Math.round((n - 0.5) * 26);
      rough.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rough.ctx.fillRect(x, y, step, step);

      const bv = 128 + Math.round((n - 0.5) * 24);
      bump.ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bump.ctx.fillRect(x, y, step, step);
    }
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configureAntiAliasedRepeatTexture(map, 2.5, 1.2, true);
  configureAntiAliasedRepeatTexture(roughnessMap, 2.5, 1.2, false);
  configureAntiAliasedRepeatTexture(bumpMap, 2.5, 1.2, false);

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
 * Natural satin birch/maple wood grain for tables, shelves, window sills, chair rails, and ceiling beams.
 */
export function createBirchWoodPbr(): ProceduralPbrSet {
  const size = 256;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  albedo.ctx.fillStyle = '#f2cc8f';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#9c9c9c';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#828282';
  bump.ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.085) * 0.5 + 0.5;
    const jitter = hash2(y, 19);
    const tone = wave * 0.65 + jitter * 0.35;
    const r = Math.round(234 + tone * 16);
    const g = Math.round(191 + tone * 20);
    const b = Math.round(126 + tone * 20);
    albedo.ctx.fillStyle = `rgb(${r},${g},${b})`;
    albedo.ctx.fillRect(0, y, size, 2);

    const rv = Math.round(118 + (1 - tone) * 44);
    rough.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rough.ctx.fillRect(0, y, size, 2);

    const bv = Math.round(116 + tone * 24);
    bump.ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bump.ctx.fillRect(0, y, size, 2);
  }

  // Subtle horizontal pore dashes
  for (let i = 0; i < 42; i += 1) {
    const px = Math.floor(hash2(i, 3) * (size - 48));
    const py = Math.floor(hash2(i, 7) * (size - 4));
    const pw = 24 + Math.floor(hash2(i, 11) * 46);
    albedo.ctx.fillStyle = 'rgba(176, 118, 56, 0.16)';
    albedo.ctx.fillRect(px, py, pw, 2);
    bump.ctx.fillStyle = '#686868';
    bump.ctx.fillRect(px, py, pw, 2);
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configureAntiAliasedRepeatTexture(map, 1.5, 1.0, true);
  configureAntiAliasedRepeatTexture(roughnessMap, 1.5, 1.0, false);
  configureAntiAliasedRepeatTexture(bumpMap, 1.5, 1.0, false);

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
 * Vertical birch wood slat accent texture for the cozy reading wall.
 */
export function createWoodSlatPbr(): ProceduralPbrSet {
  const size = 256;
  const albedo = createOffscreenCanvas(size, size);
  const rough = createOffscreenCanvas(size, size);
  const bump = createOffscreenCanvas(size, size);

  // Dark acoustic felt backing between slats
  albedo.ctx.fillStyle = '#5c4b3c';
  albedo.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#f0f0f0';
  rough.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#242424';
  bump.ctx.fillRect(0, 0, size, size);

  const slats = 8;
  const stride = size / slats; // 32px
  const slatW = 22;
  const tones = ['#e4b472', '#dca864', '#eac080', '#d7a25e'];

  for (let i = 0; i < slats; i += 1) {
    const x = i * stride + 5;
    albedo.ctx.fillStyle = tones[i % tones.length];
    albedo.ctx.fillRect(x, 0, slatW, size);
    // Warm sunlit left edge highlight
    albedo.ctx.fillStyle = 'rgba(255, 245, 220, 0.25)';
    albedo.ctx.fillRect(x, 0, 3, size);
    albedo.ctx.fillStyle = 'rgba(130, 82, 34, 0.22)';
    albedo.ctx.fillRect(x + slatW - 3, 0, 3, size);

    rough.ctx.fillStyle = '#9e9e9e';
    rough.ctx.fillRect(x, 0, slatW, size);
    bump.ctx.fillStyle = '#d4d4d4';
    bump.ctx.fillRect(x, 0, slatW, size);
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  const bumpMap = new THREE.CanvasTexture(bump.canvas);

  configureAntiAliasedRepeatTexture(map, 2.0, 1.0, true);
  configureAntiAliasedRepeatTexture(roughnessMap, 2.0, 1.0, false);
  configureAntiAliasedRepeatTexture(bumpMap, 2.0, 1.0, false);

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
 * Coral-pink woven reading rug with tactile fiber weave, roughness map, and stitched border.
 */
export function createReadingRugTexture(): ProceduralPbrSet {
  const w = 256;
  const h = 160;
  const albedo = createOffscreenCanvas(w, h);
  const rough = createOffscreenCanvas(w, h);
  const bump = createOffscreenCanvas(w, h);

  albedo.ctx.fillStyle = '#f28f88';
  albedo.ctx.fillRect(0, 0, w, h);
  rough.ctx.fillStyle = '#e8e8e8';
  rough.ctx.fillRect(0, 0, w, h);
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, w, h);

  // Outer woven trim
  albedo.ctx.fillStyle = '#d66662';
  albedo.ctx.fillRect(0, 0, w, 7);
  albedo.ctx.fillRect(0, h - 7, w, 7);
  albedo.ctx.fillRect(0, 0, 7, h);
  albedo.ctx.fillRect(w - 7, 0, 7, h);

  // Cream stitched inner border
  albedo.ctx.fillStyle = '#fde0c8';
  albedo.ctx.fillRect(13, 13, w - 26, 3);
  albedo.ctx.fillRect(13, h - 16, w - 26, 3);
  albedo.ctx.fillRect(13, 13, 3, h - 26);
  albedo.ctx.fillRect(w - 16, 13, 3, h - 26);

  // Corner motifs
  albedo.ctx.fillStyle = '#d66662';
  for (const [cx, cy] of [
    [19, 19],
    [w - 27, 19],
    [19, h - 27],
    [w - 27, h - 27],
  ]) {
    albedo.ctx.fillRect(cx, cy, 8, 8);
  }

  // Woven fiber cross-hatch micro-texture
  for (let y = 8; y < h - 8; y += 3) {
    for (let x = 8; x < w - 8; x += 6) {
      const odd = ((x / 6 + y / 3) | 0) % 2 === 0;
      albedo.ctx.fillStyle = odd
        ? 'rgba(255, 245, 236, 0.08)'
        : 'rgba(148, 48, 48, 0.06)';
      albedo.ctx.fillRect(x, y, 4, 2);
      bump.ctx.fillStyle = odd ? '#9e9e9e' : '#646464';
      bump.ctx.fillRect(x, y, 4, 2);
      rough.ctx.fillStyle = odd ? '#ededed' : '#dcdcdc';
      rough.ctx.fillRect(x, y, 4, 2);
    }
  }

  const map = new THREE.CanvasTexture(albedo.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.minFilter = THREE.LinearMipmapLinearFilter;

  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;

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
 * Playful kindergarten chalkboard with soft chalk dust, sun/star doodles, and matte slate roughness.
 */
export function createChalkboardTexture(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose(): void;
} {
  const w = 512;
  const h = 192;
  const albedo = createOffscreenCanvas(w, h);
  const rough = createOffscreenCanvas(w, h);
  albedo.ctx.imageSmoothingEnabled = true;

  albedo.ctx.fillStyle = '#2f6d5c';
  albedo.ctx.fillRect(0, 0, w, h);
  rough.ctx.fillStyle = '#dcdcdc';
  rough.ctx.fillRect(0, 0, w, h);

  // Soft erased chalk cloudiness
  for (let i = 0; i < 28; i += 1) {
    const cx = 30 + hash2(i, 2) * (w - 60);
    const cy = 24 + hash2(i, 5) * (h - 48);
    const rad = 18 + hash2(i, 9) * 34;
    const grad = albedo.ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    grad.addColorStop(0, 'rgba(235, 250, 244, 0.09)');
    grad.addColorStop(1, 'rgba(235, 250, 244, 0)');
    albedo.ctx.fillStyle = grad;
    albedo.ctx.beginPath();
    albedo.ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    albedo.ctx.fill();
  }

  // Cute chalk sun on left
  albedo.ctx.strokeStyle = 'rgba(255, 232, 148, 0.85)';
  albedo.ctx.lineWidth = 4;
  albedo.ctx.beginPath();
  albedo.ctx.arc(68, 72, 20, 0, Math.PI * 2);
  albedo.ctx.stroke();
  for (let a = 0; a < 8; a += 1) {
    const ang = (a / 8) * Math.PI * 2;
    albedo.ctx.beginPath();
    albedo.ctx.moveTo(68 + Math.cos(ang) * 26, 72 + Math.sin(ang) * 26);
    albedo.ctx.lineTo(68 + Math.cos(ang) * 35, 72 + Math.sin(ang) * 35);
    albedo.ctx.stroke();
  }

  // Chalk headline & playful doodle line
  albedo.ctx.fillStyle = 'rgba(250, 252, 248, 0.88)';
  albedo.ctx.font = 'bold 30px "Trebuchet MS", "Nunito", sans-serif';
  albedo.ctx.textAlign = 'center';
  albedo.ctx.fillText('OC KINDERGARTEN', w * 0.53, 86);

  albedo.ctx.strokeStyle = 'rgba(255, 198, 178, 0.72)';
  albedo.ctx.lineWidth = 3;
  albedo.ctx.beginPath();
  albedo.ctx.moveTo(140, 114);
  albedo.ctx.quadraticCurveTo(270, 104, 405, 115);
  albedo.ctx.stroke();

  // Small pastel chalk stars on right
  albedo.ctx.fillStyle = 'rgba(182, 236, 255, 0.85)';
  albedo.ctx.font = 'bold 26px sans-serif';
  albedo.ctx.fillText('★  ✦  ✿', w * 0.53, 154);

  const map = new THREE.CanvasTexture(albedo.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return {
    map,
    roughnessMap,
    dispose() {
      map.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Sunny outdoor courtyard backdrop visible through the classroom's right picture window.
 */
export interface OutdoorCourtyardTextureOptions {
  /** Outdoor scenery phase; night paints a moonlit landscape */
  phase?: 'day' | 'dusk' | 'night';
  /** Snowy winter landscape (snow-covered hills, trees and garden wall) */
  snowy?: boolean;
}

export function createOutdoorCourtyardTexture(options: OutdoorCourtyardTextureOptions = {}): {
  map: THREE.CanvasTexture;
  dispose(): void;
} {
  const phase = options.phase ?? 'day';
  const snowy = options.snowy === true;
  const night = phase === 'night';
  const dusk = phase === 'dusk';
  const w = 512;
  const h = 320;
  const { canvas, ctx } = createOffscreenCanvas(w, h);
  ctx.imageSmoothingEnabled = true;

  // Sky gradient: bright blue day, warm peach dusk, deep indigo night
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.74);
  if (night) {
    skyGrad.addColorStop(0, '#0b1633');
    skyGrad.addColorStop(0.55, '#1c2f5a');
    skyGrad.addColorStop(1, '#3a4f7e');
  } else if (dusk) {
    skyGrad.addColorStop(0, '#5f78b8');
    skyGrad.addColorStop(0.5, '#e7a6a0');
    skyGrad.addColorStop(1, '#ffd29a');
  } else if (snowy) {
    skyGrad.addColorStop(0, '#6fa8dc');
    skyGrad.addColorStop(0.55, '#a9cdee');
    skyGrad.addColorStop(1, '#dbe9f6');
  } else {
    skyGrad.addColorStop(0, '#72b8ef');
    skyGrad.addColorStop(0.55, '#bde3fb');
    skyGrad.addColorStop(1, '#fff1cf');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  if (night) {
    // Twinkling star field (deterministic pseudo-random so the texture is stable)
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 90; i += 1) {
      const sx = rand() * w;
      const sy = rand() * h * 0.55;
      const r = rand() < 0.15 ? 1.6 : 0.9;
      ctx.fillStyle = `rgba(255, 250, 225, ${0.45 + rand() * 0.5})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft moon halo + crescent moon
    const moonX = w * 0.74;
    const moonY = h * 0.22;
    const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 90);
    halo.addColorStop(0, 'rgba(255, 246, 214, 0.55)');
    halo.addColorStop(1, 'rgba(255, 246, 214, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff6d6';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2f5a';
    ctx.beginPath();
    ctx.arc(moonX + 11, moonY - 7, 21, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Soft sun halo (low and warm at dusk)
    const sunX = w * 0.72;
    const sunY = dusk ? h * 0.56 : h * 0.28;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, dusk ? 150 : 130);
    sunGrad.addColorStop(0, dusk ? 'rgba(255, 214, 150, 0.95)' : 'rgba(255, 252, 230, 0.96)');
    sunGrad.addColorStop(0.35, dusk ? 'rgba(255, 170, 120, 0.45)' : 'rgba(255, 238, 186, 0.45)');
    sunGrad.addColorStop(1, 'rgba(255, 238, 186, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    // Soft painterly clouds
    ctx.fillStyle = dusk ? 'rgba(255, 214, 200, 0.7)' : 'rgba(255, 253, 248, 0.78)';
    for (const [cx, cy, rx, ry] of [
      [110, 68, 52, 18],
      [146, 62, 34, 16],
      [310, 86, 46, 15],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Palette per phase (snowy swaps greens for snow whites)
  const farHill = snowy
    ? night ? '#8fa2c4' : dusk ? '#e9d6dc' : '#dfeaf6'
    : night ? '#1f3550' : dusk ? '#8f9f8c' : '#9ec7b0';
  const nearHill = snowy
    ? night ? '#a9b9d6' : dusk ? '#f4e4e4' : '#f7fbff'
    : night ? '#24423f' : dusk ? '#7a9e72' : '#7db982';
  const treeCols = night
    ? ['#173329', '#1d3b30', '#183429', '#21402f']
    : ['#66a86e', '#80be7c', '#6ca96f', '#8cc57e'];
  const wallTop = night ? '#56607a' : '#f3e7d2';
  const wallEdge = night ? '#454e66' : '#e4d3b6';

  // Distant soft hills
  ctx.fillStyle = farHill;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.68);
  ctx.quadraticCurveTo(w * 0.28, h * 0.5, w * 0.58, h * 0.65);
  ctx.quadraticCurveTo(w * 0.82, h * 0.54, w, h * 0.64);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  if (night) {
    // Cozy lit cottage windows on the distant hills
    for (const [hx, hy] of [
      [190, h * 0.6],
      [236, h * 0.62],
      [330, h * 0.6],
    ] as const) {
      ctx.fillStyle = snowy ? '#6b7896' : '#2f3e58';
      ctx.fillRect(hx - 12, hy - 10, 24, 16);
      ctx.fillStyle = snowy ? '#f4f7ff' : '#3a2f45';
      ctx.beginPath();
      ctx.moveTo(hx - 15, hy - 9);
      ctx.lineTo(hx, hy - 20);
      ctx.lineTo(hx + 15, hy - 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(hx - 6, hy - 5, 5, 5);
      ctx.fillRect(hx + 2, hy - 5, 5, 5);
    }
  }

  // Midground lawn (or snowfield)
  ctx.fillStyle = nearHill;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.74);
  ctx.quadraticCurveTo(w * 0.35, h * 0.66, w * 0.72, h * 0.74);
  ctx.quadraticCurveTo(w * 0.9, h * 0.7, w, h * 0.73);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Stylized tree crowns (round broadleaf in summer, pines with snow caps when snowy)
  const trees = [
    [68, h * 0.66, 38],
    [116, h * 0.7, 30],
    [418, h * 0.64, 42],
    [468, h * 0.69, 32],
  ] as const;
  trees.forEach(([tx, ty, tr], i) => {
    if (snowy) {
      ctx.fillStyle = night ? '#1c3a33' : '#3f7d5a';
      ctx.beginPath();
      ctx.moveTo(tx, ty - tr * 1.3);
      ctx.lineTo(tx - tr * 0.85, ty + tr * 0.55);
      ctx.lineTo(tx + tr * 0.85, ty + tr * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = night ? '#c9d5ec' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(tx, ty - tr * 1.3);
      ctx.lineTo(tx - tr * 0.42, ty - tr * 0.45);
      ctx.quadraticCurveTo(tx, ty - tr * 0.62, tx + tr * 0.42, ty - tr * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(tx - tr * 0.8, ty + tr * 0.45, tr * 1.6, 4);
    } else {
      ctx.fillStyle = treeCols[i % treeCols.length];
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Low courtyard garden wall (snow-capped when snowy)
  ctx.fillStyle = wallTop;
  ctx.fillRect(0, h * 0.84, w, h * 0.16);
  ctx.fillStyle = wallEdge;
  ctx.fillRect(0, h * 0.84, w, 6);
  if (snowy) {
    ctx.fillStyle = night ? '#dfe7f7' : '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.84 + 2);
    for (let x = 0; x <= w; x += 16) {
      ctx.quadraticCurveTo(x + 8, h * 0.84 - 7, x + 16, h * 0.84 + 2);
    }
    ctx.lineTo(w, h * 0.84 + 6);
    ctx.lineTo(0, h * 0.84 + 6);
    ctx.closePath();
    ctx.fill();
  }

  if (night) {
    // Warm garden lamp posts along the wall
    for (const lx of [150, 380]) {
      const glow = ctx.createRadialGradient(lx, h * 0.72, 2, lx, h * 0.72, 34);
      glow.addColorStop(0, 'rgba(255, 220, 140, 0.85)');
      glow.addColorStop(1, 'rgba(255, 220, 140, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(lx - 40, h * 0.6, 80, 60);
      ctx.fillStyle = '#2b3347';
      ctx.fillRect(lx - 2, h * 0.73, 4, h * 0.11);
      ctx.fillStyle = '#ffe2a0';
      ctx.fillRect(lx - 5, h * 0.705, 10, 9);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  return {
    map,
    dispose() {
      map.dispose();
    },
  };
}

/**
 * Tactile micro-textures for 3D characters + soft radial ground contact shadow decal:
 * - Woven cotton fabric bump/roughness for outfits & backpacks
 * - Subtle satin voxel micro-bevel for CRT shells & chassis
 * - Smooth grounded contact shadow under characters so they never look floating
 */
export function createCharacterMaterialTextures(): CharacterMaterialTextures {
  // 1. Woven fabric micro-texture (64x64) mapped per voxel face
  const fabSize = 64;
  const fabRough = createOffscreenCanvas(fabSize, fabSize);
  const fabBump = createOffscreenCanvas(fabSize, fabSize);
  fabRough.ctx.fillStyle = '#d6d6d6';
  fabRough.ctx.fillRect(0, 0, fabSize, fabSize);
  fabBump.ctx.fillStyle = '#808080';
  fabBump.ctx.fillRect(0, 0, fabSize, fabSize);

  for (let y = 0; y < fabSize; y += 4) {
    for (let x = 0; x < fabSize; x += 4) {
      const check = ((x / 4 + y / 4) | 0) % 2 === 0;
      const jitter = Math.round((hash2(x, y) - 0.5) * 14);
      const bVal = (check ? 148 : 110) + jitter;
      const rVal = (check ? 220 : 204) + Math.round(jitter * 0.6);
      fabBump.ctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      fabBump.ctx.fillRect(x, y, 4, 4);
      fabRough.ctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      fabRough.ctx.fillRect(x, y, 4, 4);
    }
  }
  // Subtle voxel stitch seam along face border
  fabBump.ctx.strokeStyle = '#686868';
  fabBump.ctx.lineWidth = 2;
  fabBump.ctx.strokeRect(1, 1, fabSize - 2, fabSize - 2);

  const fabricRoughness = new THREE.CanvasTexture(fabRough.canvas);
  fabricRoughness.colorSpace = THREE.NoColorSpace;
  fabricRoughness.wrapS = THREE.RepeatWrapping;
  fabricRoughness.wrapT = THREE.RepeatWrapping;
  fabricRoughness.minFilter = THREE.LinearMipmapLinearFilter;

  const fabricBump = new THREE.CanvasTexture(fabBump.canvas);
  fabricBump.colorSpace = THREE.NoColorSpace;
  fabricBump.wrapS = THREE.RepeatWrapping;
  fabricBump.wrapT = THREE.RepeatWrapping;
  fabricBump.minFilter = THREE.LinearMipmapLinearFilter;

  // 2. Satin ABS/ceramic voxel bevel micro-texture (64x64) for CRT shells & trim
  const shSize = 64;
  const shRough = createOffscreenCanvas(shSize, shSize);
  const shBump = createOffscreenCanvas(shSize, shSize);
  shRough.ctx.fillStyle = '#5c5c5c';
  shRough.ctx.fillRect(0, 0, shSize, shSize);
  shBump.ctx.fillStyle = '#929292';
  shBump.ctx.fillRect(0, 0, shSize, shSize);

  // Micro-bevel border gives every voxel face subtle crisp specular edge catches
  shBump.ctx.strokeStyle = '#626262';
  shBump.ctx.lineWidth = 4;
  shBump.ctx.strokeRect(2, 2, shSize - 4, shSize - 4);
  shRough.ctx.strokeStyle = '#787878';
  shRough.ctx.lineWidth = 4;
  shRough.ctx.strokeRect(2, 2, shSize - 4, shSize - 4);

  for (let y = 4; y < shSize - 4; y += 4) {
    for (let x = 4; x < shSize - 4; x += 4) {
      const n = Math.round((hash2(x + 9, y + 3) - 0.5) * 10);
      const rv = 90 + n;
      shRough.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      shRough.ctx.fillRect(x, y, 4, 4);
    }
  }

  const shellRoughness = new THREE.CanvasTexture(shRough.canvas);
  shellRoughness.colorSpace = THREE.NoColorSpace;
  shellRoughness.minFilter = THREE.LinearMipmapLinearFilter;

  const shellBump = new THREE.CanvasTexture(shBump.canvas);
  shellBump.colorSpace = THREE.NoColorSpace;
  shellBump.minFilter = THREE.LinearMipmapLinearFilter;

  // 3. Soft warm-neutral ground contact shadow decal (128x128)
  const csSize = 128;
  const cs = createOffscreenCanvas(csSize, csSize);
  cs.ctx.imageSmoothingEnabled = true;
  const half = csSize / 2;
  const grad = cs.ctx.createRadialGradient(half, half, 6, half, half, half - 4);
  grad.addColorStop(0, 'rgba(54, 42, 34, 0.42)');
  grad.addColorStop(0.52, 'rgba(58, 44, 34, 0.20)');
  grad.addColorStop(0.82, 'rgba(58, 44, 34, 0.05)');
  grad.addColorStop(1, 'rgba(58, 44, 34, 0.0)');
  cs.ctx.fillStyle = grad;
  cs.ctx.fillRect(0, 0, csSize, csSize);

  const contactShadow = new THREE.CanvasTexture(cs.canvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    fabricRoughness,
    fabricBump,
    shellRoughness,
    shellBump,
    contactShadow,
    dispose() {
      fabricRoughness.dispose();
      fabricBump.dispose();
      shellRoughness.dispose();
      shellBump.dispose();
      contactShadow.dispose();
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
