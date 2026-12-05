import * as THREE from 'three';

import type {
  Classroom3DOutdoorRegion,
  Classroom3DSkinAnchors,
} from './classroom-3d-furniture';
import { CLASSROOM_3D_DOOR, CLASSROOM_3D_ROOM } from './classroom-3d-layout';
import type { ResolvedClassroomLighting } from './classroom-3d-sunlight';
import {
  CHRISTMAS_TREE_OBSTACLE,
  type ClassroomSkinId,
  getClassroomSkin,
} from './classroom-skins';

/**
 * 3D festive skin layers. A layer owns every object it adds and removes them on dispose,
 * so switching skins never leaves decorations behind.
 */
export interface Classroom3DSkinLayer {
  skinId: ClassroomSkinId;
  update(dt: number, elapsedSec: number): void;
  updateLighting(lighting: ResolvedClassroomLighting): void;
  dispose(): void;
}

export interface Classroom3DSkinHost {
  root: THREE.Group;
  anchors: Classroom3DSkinAnchors;
  setSnowyScenery(snowy: boolean): void;
}

/** Snow on exterior ledges grows to this height (metres) and then stops. */
export const SILL_SNOW_MAX_HEIGHT = 0.07;
/** Seconds of snowfall until the ledge snow reaches its maximum height. */
export const SILL_SNOW_ACCUMULATION_SECONDS = 180;

/** Ease-out accumulation curve, capped at SILL_SNOW_MAX_HEIGHT. */
export function sillSnowHeightAt(elapsedSec: number): number {
  const t = Math.min(1, Math.max(0, elapsedSec / SILL_SNOW_ACCUMULATION_SECONDS));
  const eased = 1 - Math.pow(1 - t, 2);
  return Math.max(0.004, SILL_SNOW_MAX_HEIGHT * eased);
}

interface LayerScope {
  added: Array<{ parent: THREE.Object3D; obj: THREE.Object3D }>;
  disposables: Array<{ dispose(): void }>;
  add(parent: THREE.Object3D, obj: THREE.Object3D): void;
}

function createScope(): LayerScope {
  const scope: LayerScope = {
    added: [],
    disposables: [],
    add(parent, obj) {
      parent.add(obj);
      scope.added.push({ parent, obj });
    },
  };
  return scope;
}

function disposeScope(scope: LayerScope) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  for (const { parent, obj } of scope.added) {
    parent.remove(obj);
    obj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.geometry) geos.add(mesh.geometry);
      if (mesh.material) {
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) mats.add(m);
      }
    });
  }
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  scope.disposables.forEach((d) => d.dispose());
}

function canvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to create 2D canvas for skin texture');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowflakeDotTexture() {
  return canvasTexture(32, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
}

function createSnowflakeStickerTexture() {
  return canvasTexture(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.translate(s / 2, s / 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 6; arm += 1) {
      ctx.save();
      ctx.rotate((arm * Math.PI) / 3);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -54);
      ctx.stroke();
      ctx.lineWidth = 5;
      for (const [y, len] of [[-22, 16], [-38, 12]] as const) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(-len, y - len);
        ctx.moveTo(0, y);
        ctx.lineTo(len, y - len);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
  });
}

interface Snowfall {
  points: THREE.Points;
  material: THREE.PointsMaterial;
  step(dt: number, elapsedSec: number): void;
}

function createSnowfall(
  scope: LayerScope,
  parent: THREE.Object3D,
  region: Classroom3DOutdoorRegion,
  count: number,
  dotTex: THREE.Texture,
): Snowfall {
  const maxY = Math.min(region.maxY, 2.6);
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);
  const rand = (min: number, max: number) => min + Math.random() * (max - min);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = rand(region.minX, region.maxX);
    positions[i * 3 + 1] = rand(region.minY, maxY);
    positions[i * 3 + 2] = rand(region.minZ, region.maxZ);
    speeds[i] = rand(0.22, 0.48);
    phases[i] = rand(0, Math.PI * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    map: dotTex,
    color: 0xffffff,
    size: 0.065,
    sizeAttenuation: true,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.02,
  });
  const points = new THREE.Points(geo, material);
  points.name = 'SkinSnowfall';
  points.frustumCulled = false;
  points.renderOrder = 3;
  scope.add(parent, points);

  const attr = geo.attributes.position as THREE.BufferAttribute;
  return {
    points,
    material,
    step(dt, elapsedSec) {
      if (dt <= 0) return;
      for (let i = 0; i < count; i += 1) {
        const ix = i * 3;
        const ph = phases[i];
        positions[ix + 1] -= speeds[i] * dt;
        positions[ix] += Math.sin(elapsedSec * 0.9 + ph) * 0.09 * dt;
        positions[ix + 2] += Math.cos(elapsedSec * 0.7 + ph) * 0.06 * dt;
        if (positions[ix + 1] < region.minY) {
          positions[ix] = rand(region.minX, region.maxX);
          positions[ix + 1] = maxY;
          positions[ix + 2] = rand(region.minZ, region.maxZ);
        }
      }
      attr.needsUpdate = true;
    },
  };
}

interface TwinkleSet {
  materials: THREE.MeshStandardMaterial[];
  base: number;
}

function buildChristmasLayer(host: Classroom3DSkinHost): Classroom3DSkinLayer {
  const skin = getClassroomSkin('christmas');
  const scope = createScope();
  const { anchors, root } = host;
  const outdoor = skin.layers.outdoor3D;

  // ---------------------------------------------------------------- outdoor
  const dotTex = createSnowflakeDotTexture();
  scope.disposables.push(dotTex);
  const snowfalls: Snowfall[] = [];
  if (outdoor?.snowfall) {
    snowfalls.push(createSnowfall(scope, anchors.backWallGroup, anchors.outdoorRegions.back, 280, dotTex));
    snowfalls.push(createSnowfall(scope, anchors.rightWallGroup, anchors.outdoorRegions.right, 320, dotTex));
  }
  if (outdoor?.snowyScenery) host.setSnowyScenery(true);

  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdfe9ff,
    emissiveIntensity: 0.18,
    roughness: 0.92,
    metalness: 0.0,
  });
  const ledgeSnow: Array<{ group: THREE.Group }> = [];
  if (outdoor?.sillSnow) {
    for (const ledge of anchors.exteriorLedges) {
      const group = new THREE.Group();
      group.name = 'SkinLedgeSnow';
      group.position.set(ledge.x, ledge.topY, ledge.z);
      if (ledge.axis === 'z') group.rotation.y = Math.PI / 2;
      // Main snow slab (unit height, scaled in update) + soft rounded mounds on top
      const slab = new THREE.Mesh(new THREE.BoxGeometry(ledge.length, 1, ledge.depth * 0.94), snowMat);
      slab.position.y = 0.5;
      group.add(slab);
      const moundCount = Math.max(3, Math.round(ledge.length / 0.28));
      for (let m = 0; m < moundCount; m += 1) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), snowMat);
        const u = (m + 0.5) / moundCount - 0.5;
        mound.position.set(u * ledge.length * 0.96, 1, ((m % 3) - 1) * ledge.depth * 0.12);
        mound.scale.set((ledge.length / moundCount) * 1.5, 0.7, ledge.depth * 0.9);
        group.add(mound);
      }
      group.scale.y = sillSnowHeightAt(0);
      scope.add(ledge.parent, group);
      ledgeSnow.push({ group });
    }
  }

  // Snow caps on the outdoor bushes (half-domes that thicken with the same accumulation)
  if (outdoor?.sillSnow) {
    const capGeo = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const cap of anchors.exteriorSnowCaps) {
      const group = new THREE.Group();
      group.name = 'SkinBushSnowCap';
      group.position.set(cap.x, cap.topY, cap.z);
      const dome = new THREE.Mesh(capGeo, snowMat);
      dome.scale.set(cap.radiusX, 1, cap.radiusZ);
      group.add(dome);
      group.scale.y = sillSnowHeightAt(0);
      scope.add(cap.parent, group);
      ledgeSnow.push({ group });
    }
  }

  // ----------------------------------------------------------------- indoor
  const twinkles: TwinkleSet[] = [];
  const bulbColors = [0xff4d4d, 0xffd34d, 0x4dd88a, 0x5ab4ff, 0xff8ad8];
  const bulbMats = bulbColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 1.2,
        roughness: 0.3,
      }),
  );
  twinkles.push({ materials: bulbMats, base: 1.2 });
  const bulbGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const addBulb = (parent: THREE.Object3D, x: number, y: number, z: number, i: number) => {
    const bulb = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
    bulb.position.set(x, y, z);
    parent.add(bulb);
  };

  const pineMat = new THREE.MeshStandardMaterial({ color: 0x2f7d4a, roughness: 0.8 });
  const darkPineMat = new THREE.MeshStandardMaterial({ color: 0x256a3d, roughness: 0.82 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd45a,
    emissive: 0xffc23a,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.3,
  });
  twinkles.push({ materials: [goldMat], base: 0.9 });
  const ornamentMats = [0xd63a3a, 0xf2b630, 0x3a7fd6, 0xe9e2ff].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.28, metalness: 0.35 }),
  );

  // 1. Christmas tree in the front-right corner (beside the picture window)
  const tree = new THREE.Group();
  tree.name = 'SkinChristmasTree';
  // Placed at the centre of its physics collider so what you see is what blocks you
  const treeBox = CHRISTMAS_TREE_OBSTACLE.world3D;
  tree.position.set(
    (treeBox.minX + treeBox.maxX) / 2 + 0.03,
    0,
    (treeBox.minZ + treeBox.maxZ) / 2 - 0.02,
  );
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.18, 10), trunkMat);
  trunk.position.y = 0.09;
  trunk.castShadow = true;
  tree.add(trunk);
  const tiers = [
    { r: 0.4, h: 0.5, y: 0.18 },
    { r: 0.32, h: 0.44, y: 0.48 },
    { r: 0.23, h: 0.38, y: 0.76 },
  ];
  tiers.forEach((tier, ti) => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r, tier.h, 16),
      ti % 2 === 0 ? pineMat : darkPineMat,
    );
    cone.position.y = tier.y + tier.h / 2;
    cone.castShadow = true;
    tree.add(cone);
    // Ornaments & light bulbs on the cone surface
    const n = 7 - ti;
    for (let k = 0; k < n; k += 1) {
      const a = (k / n) * Math.PI * 2 + ti * 0.5;
      const f = 0.25;
      const rr = tier.r * (1 - f) * 0.98;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), ornamentMats[(k + ti) % ornamentMats.length]);
      ball.position.set(Math.cos(a) * rr, tier.y + tier.h * f, Math.sin(a) * rr);
      tree.add(ball);
      const b = a + Math.PI / n;
      const rb = tier.r * 0.55;
      addBulb(tree, Math.cos(b) * rb, tier.y + tier.h * 0.5, Math.sin(b) * rb, k + ti);
    }
  });
  // Star topper
  const starShape = new THREE.Shape();
  for (let p = 0; p < 10; p += 1) {
    const r = p % 2 === 0 ? 0.1 : 0.045;
    const a = (p / 10) * Math.PI * 2 + Math.PI / 2;
    if (p === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const star = new THREE.Mesh(
    new THREE.ExtrudeGeometry(starShape, { depth: 0.025, bevelEnabled: false }),
    goldMat,
  );
  star.position.set(0, 1.22, -0.012);
  tree.add(star);
  // Gift boxes under the tree
  const gifts = [
    { w: 0.18, h: 0.14, d: 0.16, x: -0.28, z: 0.12, c: 0xe0483f, rib: 0xffe27a },
    { w: 0.14, h: 0.18, d: 0.14, x: -0.05, z: 0.3, c: 0x3a8fd6, rib: 0xffffff },
    { w: 0.2, h: 0.1, d: 0.14, x: 0.22, z: 0.26, c: 0xf2c440, rib: 0xd63a3a },
  ];
  for (const g of gifts) {
    const giftGroup = new THREE.Group();
    giftGroup.position.set(g.x, 0, g.z);
    giftGroup.rotation.y = g.x * 1.6;
    const boxMat = new THREE.MeshStandardMaterial({ color: g.c, roughness: 0.6 });
    const ribMat = new THREE.MeshStandardMaterial({ color: g.rib, roughness: 0.5 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(g.w, g.h, g.d), boxMat);
    box.position.y = g.h / 2;
    box.castShadow = true;
    giftGroup.add(box);
    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.004, g.h + 0.004, 0.025), ribMat);
    rib1.position.y = g.h / 2;
    giftGroup.add(rib1);
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.025, g.h + 0.004, g.d + 0.004), ribMat);
    rib2.position.y = g.h / 2;
    giftGroup.add(rib2);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.009, 6, 12), ribMat);
    bow.position.y = g.h + 0.02;
    giftGroup.add(bow);
    tree.add(giftGroup);
  }
  scope.add(root, tree);

  // 2. Garland swags with fairy lights along the back wall (left of the window) & left wall
  const garlandMat = new THREE.MeshStandardMaterial({ color: 0x2e7a46, roughness: 0.85 });
  const buildGarland = (
    parent: THREE.Object3D,
    from: THREE.Vector3,
    to: THREE.Vector3,
    swags: number,
    sag: number,
  ) => {
    const pts: THREE.Vector3[] = [];
    const steps = swags * 10;
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const local = (t * swags) % 1;
      const p = from.clone().lerp(to, t);
      p.y -= Math.sin(local * Math.PI) * sag;
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, steps * 2, 0.026, 6, false), garlandMat);
    const group = new THREE.Group();
    group.add(tube);
    const bulbs = swags * 5;
    for (let b = 0; b <= bulbs; b += 1) {
      const p = curve.getPoint(b / bulbs);
      addBulb(group, p.x, p.y - 0.03, p.z, b);
    }
    // Red bows at swag joints
    const bowMat = new THREE.MeshStandardMaterial({ color: 0xd63a3a, roughness: 0.5 });
    for (let j = 0; j <= swags; j += 1) {
      const p = from.clone().lerp(to, j / swags);
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), bowMat);
      bow.scale.set(1.4, 0.8, 0.6);
      bow.position.copy(p);
      group.add(bow);
    }
    scope.add(parent, group);
  };
  const backInnerZ = CLASSROOM_3D_ROOM.backWallZ + 0.05;
  buildGarland(
    anchors.backWallGroup,
    new THREE.Vector3(CLASSROOM_3D_ROOM.floorMinX + 0.12, 2.47, backInnerZ),
    new THREE.Vector3(0.2, 2.47, backInnerZ),
    5,
    0.1,
  );
  buildGarland(
    anchors.leftWallGroup,
    new THREE.Vector3(CLASSROOM_3D_ROOM.floorMinX + 0.05, 2.47, CLASSROOM_3D_ROOM.backWallZ + 0.1),
    new THREE.Vector3(CLASSROOM_3D_ROOM.floorMinX + 0.05, 2.47, CLASSROOM_3D_ROOM.frontEdgeZ - 0.1),
    4,
    0.1,
  );

  // 3. Wreath above the entrance door
  {
    const wreath = new THREE.Group();
    wreath.position.set(CLASSROOM_3D_DOOR.centerX, CLASSROOM_3D_DOOR.height + 0.4, CLASSROOM_3D_ROOM.backWallZ + 0.04);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 10, 28), pineMat);
    wreath.add(ring);
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), ornamentMats[0]);
      berry.position.set(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.04);
      wreath.add(berry);
    }
    const bowMat = new THREE.MeshStandardMaterial({ color: 0xd63a3a, roughness: 0.5 });
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), bowMat);
      loop.scale.set(1.3, 0.75, 0.5);
      loop.position.set(side * 0.05, -0.15, 0.05);
      wreath.add(loop);
    }
    scope.add(anchors.backWallGroup, wreath);
  }

  // 4. Stockings hanging under the chalkboard ledge
  {
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const sockColors = [0xd63a3a, 0x2e8a52, 0xd63a3a];
    [-2.0, -1.35, -0.7].forEach((sx, i) => {
      const sock = new THREE.Group();
      sock.position.set(sx, 1.3, CLASSROOM_3D_ROOM.backWallZ + 0.04);
      sock.rotation.z = (i - 1) * 0.08;
      const sockMat = new THREE.MeshStandardMaterial({ color: sockColors[i], roughness: 0.85 });
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.17, 0.03), sockMat);
      leg.position.y = -0.1;
      sock.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.03), sockMat);
      foot.position.set(0.025, -0.19, 0);
      sock.add(foot);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.036), cuffMat);
      cuff.position.y = -0.01;
      sock.add(cuff);
      scope.add(anchors.backWallGroup, sock);
    });
  }

  // 5. Fairy lights framing both windows + snowflake stickers on the glass
  {
    const bw = anchors.backWindow;
    const z = bw.innerZ + 0.045;
    const perimeter: Array<[number, number]> = [];
    const stepsX = 14;
    const stepsY = 8;
    for (let s = 0; s <= stepsX; s += 1) perimeter.push([bw.minX - 0.1 + (s / stepsX) * (bw.maxX - bw.minX + 0.2), bw.maxY + 0.11]);
    for (let s = 1; s <= stepsY; s += 1) perimeter.push([bw.minX - 0.1, bw.maxY + 0.11 - (s / stepsY) * (bw.maxY - bw.minY) * 0.85]);
    for (let s = 1; s <= stepsY; s += 1) perimeter.push([bw.maxX + 0.1, bw.maxY + 0.11 - (s / stepsY) * (bw.maxY - bw.minY) * 0.85]);
    const lightsGroup = new THREE.Group();
    perimeter.forEach(([x, y], i) => addBulb(lightsGroup, x, y, z, i));
    scope.add(anchors.backWallGroup, lightsGroup);

    const rw = anchors.rightWindow;
    const rightLights = new THREE.Group();
    const rx = rw.innerX - 0.06;
    for (let s = 0; s <= 18; s += 1) {
      const t = s / 18;
      const zPos = rw.minZ + t * (rw.maxZ - rw.minZ);
      addBulb(rightLights, rx, rw.maxY + 0.05 - Math.sin(((t * 3) % 1) * Math.PI) * 0.08, zPos, s);
    }
    scope.add(anchors.rightWallGroup, rightLights);

    const stickerTex = createSnowflakeStickerTexture();
    scope.disposables.push(stickerTex);
    const stickerMat = new THREE.MeshBasicMaterial({
      map: stickerTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const stickerGeo = new THREE.PlaneGeometry(1, 1);
    const backStickers: Array<[number, number, number]> = [
      [bw.minX + 0.3, bw.maxY - 0.22, 0.16],
      [bw.maxX - 0.34, bw.maxY - 0.3, 0.2],
      [bw.minX + 0.55, bw.minY + 0.3, 0.12],
      [bw.maxX - 0.6, bw.minY + 0.22, 0.14],
    ];
    for (const [x, y, s] of backStickers) {
      const st = new THREE.Mesh(stickerGeo, stickerMat);
      st.position.set(x, y, bw.innerZ - 0.07);
      st.scale.setScalar(s);
      st.rotation.z = x * 2.1;
      scope.add(anchors.backWallGroup, st);
    }
    const rightStickers: Array<[number, number, number]> = [
      [rw.minZ + 0.35, rw.maxY - 0.3, 0.2],
      [rw.minZ + 1.15, rw.maxY - 0.45, 0.14],
      [rw.maxZ - 0.4, rw.maxY - 0.25, 0.18],
      [rw.minZ + 0.7, rw.minY + 0.45, 0.13],
      [rw.maxZ - 0.75, rw.minY + 0.55, 0.16],
    ];
    for (const [zPos, y, s] of rightStickers) {
      const st = new THREE.Mesh(stickerGeo, stickerMat);
      st.position.set(rw.innerX + 0.075, y, zPos);
      st.rotation.y = -Math.PI / 2;
      st.scale.setScalar(s);
      scope.add(anchors.rightWallGroup, st);
    }
  }

  // ----------------------------------------------------------------- runtime
  let accumulatedSec = 0;
  let nightBoost = 1;
  return {
    skinId: 'christmas',
    update(dt, elapsedSec) {
      accumulatedSec += dt;
      for (const s of snowfalls) s.step(dt, elapsedSec);
      const h = sillSnowHeightAt(accumulatedSec);
      for (const ls of ledgeSnow) ls.group.scale.y = h;
      twinkles.forEach((set, si) => {
        set.materials.forEach((m, mi) => {
          const wave = 0.55 + 0.45 * Math.sin(elapsedSec * (2.2 + mi * 0.37) + mi * 1.7 + si);
          m.emissiveIntensity = set.base * nightBoost * (0.45 + wave * 0.75);
        });
      });
    },
    updateLighting(lighting) {
      const night = lighting.skyPhase === 'night';
      nightBoost = night ? 1.7 : lighting.skyPhase === 'dusk' ? 1.3 : 1;
      // Pure white on a bright day sky, cool silver at night
      const flakeColor = night ? 0xd6def0 : 0xfdfdff;
      for (const s of snowfalls) s.material.color.setHex(flakeColor);
      snowMat.emissiveIntensity = night ? 0.32 : 0.18;
      snowMat.emissive.setHex(night ? 0x9fb4e0 : 0xdfe9ff);
    },
    dispose() {
      if (outdoor?.snowyScenery) host.setSnowyScenery(false);
      bulbGeo.dispose();
      snowMat.dispose();
      disposeScope(scope);
    },
  };
}

/** Builds the 3D layer for a skin, or null when the skin has no 3D decorations. */
export function buildClassroom3DSkinLayer(
  skinId: ClassroomSkinId,
  host: Classroom3DSkinHost,
): Classroom3DSkinLayer | null {
  const skin = getClassroomSkin(skinId);
  if (!skin.layers.indoor3D && !skin.layers.outdoor3D) return null;
  switch (skinId) {
    case 'christmas':
      return buildChristmasLayer(host);
    default:
      return null;
  }
}
