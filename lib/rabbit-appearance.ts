import type { AgentAppearancePreset } from './agent-registry-contract';

export interface RabbitColorwayPalette {
  id: 'classic';
  label: string;
  description: string;
  furMain: string;
  furCream: string;
  pawPad: string;
  outlineTint: string;
}

/**
 * Single source of truth for the rabbit plush character's colorway.
 * Editing hex values here automatically updates BOTH 2D canvas sprites
 * (one-time cached offscreen recolor) AND 3D WebGL combed fur shader uniforms.
 *
 * Currently only the `classic` colorway (gentle warm fleshy blush-pink) is
 * enabled; `meadow` and `berry` rabbit palettes are intentionally deferred.
 */
export const RABBIT_SUPPORTED_PRESETS = ['classic'] as const;

export const RABBIT_COLORWAYS: Record<'classic', RabbitColorwayPalette> = {
  classic: {
    id: 'classic',
    label: '经典肉粉',
    description: '温和肉粉红毛绒 + 奶白粉绒肚皮与圆尾（2D/3D 实时同步毛色）。',
    furMain: '#F3D2CC',
    furCream: '#FDF5F1',
    pawPad: '#D88E94',
    outlineTint: '#6B4E4A',
  },
};

export function isRabbitPresetSupported(preset: AgentAppearancePreset): boolean {
  return preset === 'classic';
}

export function getRabbitColorway(
  _preset?: AgentAppearancePreset,
): RabbitColorwayPalette {
  // Meadow/berry rabbit fur colorways will be added later; fall back safely to classic.
  return RABBIT_COLORWAYS.classic;
}

interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

interface HslTuple {
  h: number;
  s: number;
  l: number;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function hexToRgb(hex: string): RgbTuple {
  const clean = hex.replace('#', '').trim();
  const num = Number.parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHsl(r255: number, g255: number, b255: number): HslTuple {
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) * 0.5;
  if (mx === mn) return { h: 0, s: 0, l };
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h: number;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60) % 360, s, l };
}

function hslToRgb(h: number, s: number, l: number): RgbTuple {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c * 0.5;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return {
    r: Math.max(0, Math.min(255, Math.round((r + m) * 255))),
    g: Math.max(0, Math.min(255, Math.round((g + m) * 255))),
    b: Math.max(0, Math.min(255, Math.round((b + m) * 255))),
  };
}

/**
 * Pure pixel-preserving recolor from neutral oatmeal-grey rabbit master sprites
 * to any target RabbitColorwayPalette. Preserves red heart nose, dark glossy eyes,
 * white catchlights, rosy paw pads, and all 5 colorful task props 100% intact.
 */
export function recolorRabbitRgbaPixels(
  data: Uint8ClampedArray,
  palette: RabbitColorwayPalette,
): void {
  const mainRgb = hexToRgb(palette.furMain);
  const creamRgb = hexToRgb(palette.furCream);
  const outlineRgb = hexToRgb(palette.outlineTint);

  const mainHsl = rgbToHsl(mainRgb.r, mainRgb.g, mainRgb.b);
  const creamHsl = rgbToHsl(creamRgb.r, creamRgb.g, creamRgb.b);
  const outlineHsl = rgbToHsl(outlineRgb.r, outlineRgb.g, outlineRgb.b);

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const { h: H, s: S, l: L } = rgbToHsl(r, g, b);

    // Protect dark eyes, white catchlights, red heart nose, rosy paw pads, and colorful task props.
    if (L < 0.17) continue;
    if (L > 0.94 && S < 0.14) continue;
    if ((H < 17.5 || H > 315) && S > 0.24) continue;
    if (H > 52 && H <= 315) continue;
    if (S > 0.62 && L < 0.81) continue;
    if (H > 43 && S > 0.42 && L < 0.82) continue;

    const hueWeight = smoothstep(15, 21, H) * (1 - smoothstep(42, 49, H));
    if (hueWeight <= 0.01) continue;

    const creamW = smoothstep(0.775, 0.825, L) * (1 - smoothstep(0.64, 0.76, S));
    const outlineW = (1 - smoothstep(0.36, 0.48, L)) * (1 - smoothstep(0.42, 0.56, S));
    const mainW =
      (1 - creamW) * (1 - outlineW) * (1 - smoothstep(0.34, 0.46, S));

    const totalW = clamp01((creamW + mainW + outlineW) * hueWeight);
    if (totalW <= 0.02) continue;

    const wSum = Math.max(1e-5, creamW + mainW + outlineW);
    const wc = creamW / wSum;
    const wm = mainW / wSum;
    const wo = outlineW / wSum;

    const lMain = clamp01(L + (mainHsl.l - 0.72) * 0.78);
    const sMain = clamp01(mainHsl.s * (0.72 + 0.28 * (S / 0.23)));
    const targetMain = hslToRgb(mainHsl.h, sMain, lMain);

    const lCream = clamp01(L + (creamHsl.l - 0.85) * 0.72);
    const sCream = clamp01(creamHsl.s * 0.85);
    const targetCream = hslToRgb(creamHsl.h, sCream, lCream);

    const sOutline = clamp01(Math.min(S, outlineHsl.s * 1.05));
    const targetOutline = hslToRgb(outlineHsl.h, sOutline, L);

    const tr = targetMain.r * wm + targetCream.r * wc + targetOutline.r * wo;
    const tg = targetMain.g * wm + targetCream.g * wc + targetOutline.g * wo;
    const tb = targetMain.b * wm + targetCream.b * wc + targetOutline.b * wo;

    data[i] = Math.max(0, Math.min(255, Math.round(r * (1 - totalW) + tr * totalW)));
    data[i + 1] = Math.max(0, Math.min(255, Math.round(g * (1 - totalW) + tg * totalW)));
    data[i + 2] = Math.max(0, Math.min(255, Math.round(b * (1 - totalW) + tb * totalW)));
  }
}

const sheetCache = new Map<string, HTMLCanvasElement>();
const previewDataUrlCache = new Map<string, Promise<string>>();

function paletteCacheKey(palette: RabbitColorwayPalette): string {
  return `${palette.furMain}|${palette.furCream}|${palette.outlineTint}`;
}

/**
 * Recolors a loaded rabbit master sprite sheet once into an offscreen HTMLCanvasElement
 * and caches it for zero-overhead 60 FPS Canvas2D drawImage calls.
 */
export function recolorRabbitSpriteSheet(
  source: HTMLImageElement,
  preset?: AgentAppearancePreset,
): HTMLImageElement | HTMLCanvasElement {
  if (typeof document === 'undefined') return source;
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  if (width <= 0 || height <= 0) return source;

  const palette = getRabbitColorway(preset);
  const key = `${source.src}::${paletteCacheKey(palette)}`;
  const cached = sheetCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source;

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    recolorRabbitRgbaPixels(imgData.data, palette);
    ctx.putImageData(imgData, 0, 0);
    sheetCache.set(key, canvas);
    return canvas;
  } catch {
    return source;
  }
}

/**
 * Produces a cached data URL preview of a rabbit sprite tinted with the active
 * RabbitColorwayPalette, used in appearance picker cards.
 */
export function recolorRabbitPreviewToDataUrl(
  src: string,
  preset?: AgentAppearancePreset,
): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(src);
  }
  const palette = getRabbitColorway(preset);
  const key = `${src}::${paletteCacheKey(palette)}`;
  const existing = previewDataUrlCache.get(key);
  if (existing) return existing;

  const promise = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const result = recolorRabbitSpriteSheet(img, preset);
      if (result instanceof HTMLCanvasElement) {
        try {
          resolve(result.toDataURL('image/png'));
          return;
        } catch {
          resolve(src);
          return;
        }
      }
      resolve(src);
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

  previewDataUrlCache.set(key, promise);
  return promise;
}
