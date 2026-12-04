/**
 * 2D pixel classroom scene extras drawn on top of the foundation art:
 *   - the door-wall window (outdoor view follows the day / dusk / night phase)
 *   - festive skin indoor decorations (2D skins never draw weather)
 *
 * Everything is drawn procedurally with integer fillRect calls to match the pixel art.
 */
import type { ClassroomSkyPhase } from './classroom-3d-sunlight';
import { type ClassroomSkinId, getClassroomSkin } from './classroom-skins';

/** Window on the top (door) wall, right of the entrance door (door spans x 296..360). */
export const CLASSROOM_2D_WINDOW = { x: 398, y: 9, w: 88, h: 45 } as const;

type Ctx = CanvasRenderingContext2D;

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

const SKY: Record<ClassroomSkyPhase, [string, string, string]> = {
  day: ['#7cc4f2', '#a9daf7', '#d8f0fd'],
  dusk: ['#6f7fc2', '#d99aa8', '#f8c79a'],
  night: ['#101c40', '#1b2d5a', '#2c4277'],
};

const STARS: ReadonlyArray<[number, number]> = [
  [6, 4], [15, 9], [24, 3], [33, 12], [44, 6], [52, 2], [61, 10], [70, 5], [78, 13], [10, 15], [57, 16],
];

export function drawClassroom2DWindow(ctx: Ctx, phase: ClassroomSkyPhase): void {
  const { x, y, w, h } = CLASSROOM_2D_WINDOW;
  const gx = x + 4;
  const gy = y + 4;
  const gw = w - 8;
  const gh = h - 8;

  // Drop shadow + outer casing
  rect(ctx, x + 1, y + 2, w, h, 'rgba(40, 80, 120, 0.22)');
  rect(ctx, x - 1, y - 1, w + 2, h + 2, '#8fb3cc');
  rect(ctx, x, y, w, h, '#fbfbf7');

  // Sky bands (pixel-art banding instead of smooth gradient)
  const [top, mid, low] = SKY[phase];
  const band = Math.ceil(gh / 3);
  rect(ctx, gx, gy, gw, band, top);
  rect(ctx, gx, gy + band, gw, band, mid);
  rect(ctx, gx, gy + band * 2, gw, gh - band * 2, low);

  if (phase === 'night') {
    for (const [sx, sy] of STARS) rect(ctx, gx + sx, gy + sy, 1, 1, '#fff6d6');
    // Crescent moon
    rect(ctx, gx + gw - 18, gy + 4, 6, 6, '#fff3c8');
    rect(ctx, gx + gw - 17, gy + 3, 4, 8, '#fff3c8');
    rect(ctx, gx + gw - 16, gy + 4, 5, 5, top);
  } else {
    const sunY = phase === 'dusk' ? gy + gh - 18 : gy + 5;
    rect(ctx, gx + gw - 18, sunY, 7, 7, phase === 'dusk' ? '#ffc07a' : '#fff1a8');
    rect(ctx, gx + gw - 19, sunY + 2, 9, 3, phase === 'dusk' ? '#ffc07a' : '#fff1a8');
    // Cloud
    rect(ctx, gx + 10, gy + 7, 14, 3, 'rgba(255,255,255,0.85)');
    rect(ctx, gx + 13, gy + 5, 7, 2, 'rgba(255,255,255,0.85)');
  }

  // Hills, trees and garden wall
  const farHill = phase === 'night' ? '#1e344c' : phase === 'dusk' ? '#8c9c88' : '#9fcdb2';
  const nearHill = phase === 'night' ? '#21403b' : phase === 'dusk' ? '#78a070' : '#82bf84';
  const tree = phase === 'night' ? '#173228' : '#5fa168';
  for (let i = 0; i < gw; i += 1) {
    const hFar = Math.round(9 + Math.sin(i / 9) * 3);
    rect(ctx, gx + i, gy + gh - hFar, 1, hFar, farHill);
  }
  for (let i = 0; i < gw; i += 1) {
    const hNear = Math.round(5 + Math.sin(i / 6 + 1.3) * 2);
    rect(ctx, gx + i, gy + gh - hNear, 1, hNear, nearHill);
  }
  for (const tx of [8, 20, 58, 70]) {
    rect(ctx, gx + tx - 3, gy + gh - 13, 7, 6, tree);
    rect(ctx, gx + tx - 2, gy + gh - 15, 5, 2, tree);
  }
  if (phase === 'night') {
    // Lit cottage windows
    rect(ctx, gx + 36, gy + gh - 12, 9, 6, '#2f3e58');
    rect(ctx, gx + 38, gy + gh - 10, 2, 2, '#ffd27a');
    rect(ctx, gx + 41, gy + gh - 10, 2, 2, '#ffd27a');
  }
  rect(ctx, gx, gy + gh - 3, gw, 3, phase === 'night' ? '#56607a' : '#efe3cc');

  // Glass sheen + cross mullions
  rect(ctx, gx + 3, gy + 2, 2, 8, 'rgba(255,255,255,0.35)');
  rect(ctx, gx + 6, gy + 2, 1, 5, 'rgba(255,255,255,0.3)');
  rect(ctx, x + w / 2 - 1, gy, 3, gh, '#fbfbf7');
  rect(ctx, gx, gy + Math.round(gh * 0.58), gw, 2, '#fbfbf7');

  // Birch sill
  rect(ctx, x - 4, y + h, w + 8, 3, '#e3b779');
  rect(ctx, x - 4, y + h + 3, w + 8, 1, '#b98a52');

  // Coral curtains tied back on both sides
  for (const side of [-1, 1] as const) {
    const cx = side < 0 ? x - 7 : x + w + 1;
    rect(ctx, cx, y - 3, 6, 18, '#f3a597');
    rect(ctx, cx + 1, y + 15, 4, 6, '#f3a597');
    rect(ctx, cx, y + 21, 6, 20, '#f3a597');
    rect(ctx, cx + (side < 0 ? 4 : 0), y - 3, 2, 44, '#e08a7c');
    rect(ctx, cx, y + 16, 6, 2, '#f6c343');
  }
  // Curtain rod
  rect(ctx, x - 9, y - 5, w + 18, 2, '#b98a52');
}

// ----------------------------------------------------------- festive skins

export interface Classroom2DSkinRenderable {
  sortY: number;
  stableOrder: number;
  draw: (ctx: Ctx, timeMs: number) => void;
}

const BULB_COLORS = ['#ff4d4d', '#ffd34d', '#4dd88a', '#5ab4ff', '#ff8ad8'];

function bulbColor(i: number, timeMs: number): string {
  const tick = Math.floor(timeMs / 450);
  const on = (i + tick) % 3 !== 0;
  return on ? BULB_COLORS[i % BULB_COLORS.length] : '#6b5a4a';
}

function drawGarland(ctx: Ctx, fromX: number, toX: number, topY: number, timeMs: number) {
  const swagW = 32;
  let bulb = 0;
  for (let x = fromX; x < toX; x += 1) {
    const local = ((x - fromX) % swagW) / swagW;
    const sag = Math.round(Math.sin(local * Math.PI) * 4);
    rect(ctx, x, topY + sag, 1, 3, '#2e7a46');
    if ((x - fromX) % 4 === 0) rect(ctx, x, topY + sag - 1, 1, 1, '#3f9a5a');
    if ((x - fromX) % 8 === 4) {
      rect(ctx, x, topY + sag + 3, 2, 2, bulbColor(bulb, timeMs));
      bulb += 1;
    }
    if ((x - fromX) % swagW === 0) {
      rect(ctx, x - 2, topY - 1, 5, 3, '#d63a3a');
      rect(ctx, x - 1, topY + 2, 1, 2, '#d63a3a');
      rect(ctx, x + 1, topY + 2, 1, 2, '#d63a3a');
    }
  }
}

function drawWreath(ctx: Ctx, cx: number, cy: number) {
  for (let a = 0; a < 16; a += 1) {
    const ang = (a / 16) * Math.PI * 2;
    const px = cx + Math.round(Math.cos(ang) * 6);
    const py = cy + Math.round(Math.sin(ang) * 6);
    rect(ctx, px - 1, py - 1, 3, 3, a % 2 === 0 ? '#2e7a46' : '#256a3d');
  }
  for (const [bx, by] of [[-5, -2], [3, -5], [5, 2], [-2, 5]] as const) rect(ctx, cx + bx, cy + by, 1, 1, '#ff4d4d');
  rect(ctx, cx - 3, cy + 5, 3, 2, '#d63a3a');
  rect(ctx, cx + 1, cy + 5, 3, 2, '#d63a3a');
  rect(ctx, cx - 1, cy + 7, 1, 3, '#d63a3a');
  rect(ctx, cx + 1, cy + 7, 1, 3, '#d63a3a');
}

function drawSnowflakeSticker(ctx: Ctx, cx: number, cy: number) {
  const c = 'rgba(255,255,255,0.92)';
  rect(ctx, cx - 3, cy, 7, 1, c);
  rect(ctx, cx, cy - 3, 1, 7, c);
  rect(ctx, cx - 2, cy - 2, 1, 1, c);
  rect(ctx, cx + 2, cy - 2, 1, 1, c);
  rect(ctx, cx - 2, cy + 2, 1, 1, c);
  rect(ctx, cx + 2, cy + 2, 1, 1, c);
}

function drawChristmasTree(ctx: Ctx, baseX: number, baseY: number, timeMs: number) {
  // Gifts
  rect(ctx, baseX - 20, baseY - 9, 11, 9, '#e0483f');
  rect(ctx, baseX - 15, baseY - 9, 2, 9, '#ffe27a');
  rect(ctx, baseX - 20, baseY - 6, 11, 2, '#ffe27a');
  rect(ctx, baseX + 9, baseY - 7, 12, 7, '#3a8fd6');
  rect(ctx, baseX + 14, baseY - 7, 2, 7, '#ffffff');
  rect(ctx, baseX - 6, baseY - 6, 9, 6, '#f2c440');
  rect(ctx, baseX - 2, baseY - 6, 2, 6, '#d63a3a');
  // Trunk
  rect(ctx, baseX - 3, baseY - 12, 6, 6, '#8a5a36');
  // Tiers (stepped triangles)
  const tiers = [
    { y: baseY - 12, half: 17, h: 14 },
    { y: baseY - 24, half: 13, h: 12 },
    { y: baseY - 34, half: 9, h: 11 },
  ];
  let bulb = 0;
  tiers.forEach((tier, ti) => {
    for (let r = 0; r < tier.h; r += 1) {
      const half = Math.round(tier.half * ((r + 1) / tier.h));
      const yy = tier.y - tier.h + r;
      rect(ctx, baseX - half, yy, half * 2 + 1, 1, ti % 2 === 0 ? '#2f7d4a' : '#2a7344');
      if (r === tier.h - 1) rect(ctx, baseX - half, yy, half * 2 + 1, 1, '#256a3d');
    }
    // Ornaments & lights
    for (let k = -2; k <= 2; k += 1) {
      const ox = baseX + k * Math.round(tier.half / 2.6);
      const oy = tier.y - 3 - Math.abs(k);
      if (k % 2 === 0) rect(ctx, ox, oy, 2, 2, ['#d63a3a', '#f2b630', '#3a7fd6'][(ti + k + 3) % 3]);
      else {
        rect(ctx, ox, oy - 2, 1, 1, bulbColor(bulb, timeMs));
        bulb += 1;
      }
    }
  });
  // Star
  const sy = baseY - 47;
  const starOn = Math.floor(timeMs / 600) % 2 === 0;
  rect(ctx, baseX - 1, sy - 2, 3, 7, starOn ? '#ffd45a' : '#ffe48a');
  rect(ctx, baseX - 3, sy, 7, 3, starOn ? '#ffd45a' : '#ffe48a');
}

/** Wall-mounted decorations (drawn right after the foundation, door and window). */
export function drawClassroom2DSkinWallDecor(ctx: Ctx, skinId: ClassroomSkinId, timeMs: number): void {
  if (!getClassroomSkin(skinId).layers.indoor2D) return;
  if (skinId !== 'christmas') return;
  const win = CLASSROOM_2D_WINDOW;
  drawGarland(ctx, 2, 292, 1, timeMs);
  drawGarland(ctx, 364, 394, 1, timeMs);
  drawGarland(ctx, 490, 511, 1, timeMs);
  // Wreath on the entrance door
  drawWreath(ctx, 328, 22);
  // Fairy lights along the window top and snowflake stickers on the glass
  for (let i = 0; i < 12; i += 1) {
    rect(ctx, win.x + 2 + i * 7, win.y - 2, 2, 2, bulbColor(i + 3, timeMs));
  }
  drawSnowflakeSticker(ctx, win.x + 14, win.y + 12);
  drawSnowflakeSticker(ctx, win.x + win.w - 14, win.y + 28);
  drawSnowflakeSticker(ctx, win.x + 30, win.y + 32);
}

/** Floor decorations that depth-sort with characters and props. */
export function getClassroom2DSkinFloorDecor(skinId: ClassroomSkinId): Classroom2DSkinRenderable[] {
  if (!getClassroomSkin(skinId).layers.indoor2D) return [];
  if (skinId !== 'christmas') return [];
  const baseX = 486;
  const baseY = 278;
  return [
    {
      sortY: baseY,
      stableOrder: 90,
      draw: (ctx, timeMs) => drawChristmasTree(ctx, baseX, baseY, timeMs),
    },
  ];
}
