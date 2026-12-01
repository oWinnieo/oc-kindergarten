import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Minimal FileReader polyfill so Three.js GLTFExporter binary mode runs in Node.js
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    constructor() {
      this.result = null;
      this.onloadend = null;
      this.onload = null;
      this.onerror = null;
    }
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          if (this.onload) this.onload({ target: this });
          if (this.onloadend) this.onloadend({ target: this });
        })
        .catch((err) => {
          if (this.onerror) this.onerror(err);
        });
    }
    readAsDataURL(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const base64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${base64}`;
          if (this.onload) this.onload({ target: this });
          if (this.onloadend) this.onloadend({ target: this });
        })
        .catch((err) => {
          if (this.onerror) this.onerror(err);
        });
    }
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const OUTPUT_DIR = path.join(REPO_ROOT, 'public/models/characters');

// 1 voxel = 1.6 cm -> ~36-42 voxels tall (0.58-0.67 m real-world height)
const VOXEL_SIZE = 0.016;

// 6 neighbor face definitions (CCW outward winding)
const FACES = [
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  },
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  },
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  },
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
];

class VoxelGrid {
  constructor() {
    this.cells = new Map();
  }

  static key(x, y, z) {
    return `${x},${y},${z}`;
  }

  set(x, y, z, matKey) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (!matKey) {
      this.cells.delete(VoxelGrid.key(ix, iy, iz));
    } else {
      this.cells.set(VoxelGrid.key(ix, iy, iz), matKey);
    }
  }

  has(x, y, z) {
    return this.cells.has(VoxelGrid.key(x, y, z));
  }

  fillBox(x0, x1, y0, y1, z0, z1, matKey) {
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let z = z0; z <= z1; z += 1) {
          this.set(x, y, z, matKey);
        }
      }
    }
  }

  fillRoundedBox(cx, cy, cz, rx, ry, rz, cornerCut, matKey) {
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    const z0 = Math.floor(cz - rz);
    const z1 = Math.ceil(cz + rz);
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let z = z0; z <= z1; z += 1) {
          const dx = Math.max(0, Math.abs(x - cx) - (rx - cornerCut));
          const dy = Math.max(0, Math.abs(y - cy) - (ry - cornerCut));
          const dz = Math.max(0, Math.abs(z - cz) - (rz - cornerCut));
          if (Math.hypot(dx, dy, dz) <= cornerCut + 0.25) {
            this.set(x, y, z, matKey);
          }
        }
      }
    }
  }

  fillEllipsoid(cx, cy, cz, rx, ry, rz, matKey, predicate = null) {
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    const z0 = Math.floor(cz - rz);
    const z1 = Math.ceil(cz + rz);
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let z = z0; z <= z1; z += 1) {
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          const nz = (z - cz) / rz;
          if (nx * nx + ny * ny + nz * nz <= 1.02) {
            if (!predicate || predicate(x, y, z)) {
              this.set(x, y, z, matKey);
            }
          }
        }
      }
    }
  }

  fillCylinderY(cx, cz, y0, y1, rBottom, rTop, matKey, xScale = 1, zScale = 1) {
    const span = Math.max(1, y1 - y0);
    for (let y = y0; y <= y1; y += 1) {
      const t = (y - y0) / span;
      const r = rBottom + (rTop - rBottom) * t;
      const rx = r * xScale;
      const rz = r * zScale;
      const xMin = Math.floor(cx - rx);
      const xMax = Math.ceil(cx + rx);
      const zMin = Math.floor(cz - rz);
      const zMax = Math.ceil(cz + rz);
      for (let x = xMin; x <= xMax; x += 1) {
        for (let z = zMin; z <= zMax; z += 1) {
          const nx = (x - cx) / Math.max(0.01, rx);
          const nz = (z - cz) / Math.max(0.01, rz);
          if (nx * nx + nz * nz <= 1.02) {
            this.set(x, y, z, matKey);
          }
        }
      }
    }
  }

  fillWheelX(x0, x1, cy, cz, radius, matKey) {
    const y0 = Math.floor(cy - radius);
    const y1 = Math.ceil(cy + radius);
    const z0 = Math.floor(cz - radius);
    const z1 = Math.ceil(cz + radius);
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let z = z0; z <= z1; z += 1) {
          if (Math.hypot(y - cy, z - cz) <= radius + 0.15) {
            this.set(x, y, z, matKey);
          }
        }
      }
    }
  }

  // Prune isolated stray single-voxel specks (26-connected)
  pruneStraySpecks() {
    const toDelete = [];
    for (const key of this.cells.keys()) {
      const [x, y, z] = key.split(',').map(Number);
      let neighbors = 0;
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dz = -1; dz <= 1; dz += 1) {
            if (dx === 0 && dy === 0 && dz === 0) continue;
            if (this.has(x + dx, y + dy, z + dz)) neighbors += 1;
          }
        }
      }
      if (neighbors === 0) toDelete.push(key);
    }
    for (const key of toDelete) this.cells.delete(key);
  }

  /**
   * Build surface-culled crisp voxel meshes grouped by material key.
   * Coordinates are centered so voxel (0, 0, 0) spans [-0.5, +0.5]*pitch around pivotOrigin.
   */
  toGroup(name, mats, pitch = VOXEL_SIZE, originVox = [0, 0, 0]) {
    this.pruneStraySpecks();
    const group = new THREE.Group();
    group.name = name;

    const buckets = new Map();
    for (const [key, matKey] of this.cells.entries()) {
      const [x, y, z] = key.split(',').map(Number);
      let bucket = buckets.get(matKey);
      if (!bucket) {
        bucket = { positions: [], normals: [], uvs: [], indices: [] };
        buckets.set(matKey, bucket);
      }

      for (const face of FACES) {
        const nx = x + face.dir[0];
        const ny = y + face.dir[1];
        const nz = z + face.dir[2];
        if (this.has(nx, ny, nz)) continue;

        const baseVertex = bucket.positions.length / 3;
        for (let c = 0; c < 4; c += 1) {
          const corner = face.corners[c];
          const vx = (x + corner[0] - 0.5 - originVox[0]) * pitch;
          const vy = (y + corner[1] - 0.5 - originVox[1]) * pitch;
          const vz = (z + corner[2] - 0.5 - originVox[2]) * pitch;
          bucket.positions.push(vx, vy, vz);
          bucket.normals.push(face.dir[0], face.dir[1], face.dir[2]);
          bucket.uvs.push(c === 1 || c === 2 ? 1 : 0, c >= 2 ? 1 : 0);
        }
        bucket.indices.push(
          baseVertex,
          baseVertex + 1,
          baseVertex + 2,
          baseVertex,
          baseVertex + 2,
          baseVertex + 3,
        );
      }
    }

    for (const [matKey, bucket] of buckets.entries()) {
      if (bucket.indices.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(bucket.positions, 3),
      );
      geo.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(bucket.normals, 3),
      );
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uvs, 2));
      geo.setIndex(bucket.indices);

      const mesh = new THREE.Mesh(geo, mats[matKey]);
      mesh.name = `${name}_${matKey}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    return group;
  }
}

function createMaterialLibrary(variant) {
  const isBoy = variant === 'boy';
  const isGirl = variant === 'girl';

  return {
    shell: new THREE.MeshStandardMaterial({
      name: 'Mat_Shell',
      color: 0xf7f7f2,
      roughness: 0.42,
      metalness: 0.02,
    }),
    shellAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_ShellAccent',
      color: 0xd5e3ef,
      roughness: 0.5,
      metalness: 0.04,
    }),
    screenFrame: new THREE.MeshStandardMaterial({
      name: 'Mat_ScreenFrame',
      color: 0x101720,
      roughness: 0.3,
      metalness: 0.08,
    }),
    screen: new THREE.MeshStandardMaterial({
      name: 'Mat_Screen',
      color: 0x071019,
      emissive: 0x0a2536,
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.04,
    }),
    outfitPrimary: new THREE.MeshStandardMaterial({
      name: 'Mat_OutfitPrimary',
      color: 0xf7c948,
      roughness: 0.76,
      metalness: 0.02,
    }),
    outfitAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_OutfitAccent',
      color: 0xde9a1f,
      roughness: 0.72,
      metalness: 0.03,
    }),
    shirt: new THREE.MeshStandardMaterial({
      name: 'Mat_Shirt',
      color: 0x7dc9f4,
      roughness: 0.76,
      metalness: 0.02,
    }),
    mitten: new THREE.MeshStandardMaterial({
      name: 'Mat_Mitten',
      color: 0xf8fafc,
      roughness: 0.62,
      metalness: 0.02,
    }),
    backpack: new THREE.MeshStandardMaterial({
      name: 'Mat_Backpack',
      color: 0xf5be35,
      roughness: 0.72,
      metalness: 0.02,
    }),
    backpackAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_BackpackAccent',
      color: isBoy ? 0x2f7ed8 : isGirl ? 0xe49f22 : 0x3682d6,
      roughness: 0.66,
      metalness: 0.03,
    }),
    accessoryPrimary: new THREE.MeshStandardMaterial({
      name: 'Mat_AccessoryPrimary',
      color: isBoy ? 0x2c79d6 : isGirl ? 0xf0574a : 0x47c8ff,
      roughness: isBoy ? 0.68 : isGirl ? 0.5 : 0.22,
      metalness: 0.03,
      emissive: variant === 'genderless' ? 0x1ba8f0 : 0x000000,
      emissiveIntensity: variant === 'genderless' ? 0.55 : 0,
    }),
    accessoryAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_AccessoryAccent',
      color: isBoy ? 0xf9c846 : isGirl ? 0xffd449 : 0xf2f6fb,
      roughness: 0.52,
      metalness: 0.03,
    }),
    chassis: new THREE.MeshStandardMaterial({
      name: 'Mat_Chassis',
      color: 0xf0f4f8,
      roughness: 0.42,
      metalness: 0.06,
    }),
    chassisAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_ChassisAccent',
      color: 0x3984d4,
      roughness: 0.48,
      metalness: 0.06,
    }),
    tire: new THREE.MeshStandardMaterial({
      name: 'Mat_Tire',
      color: 0x28303a,
      roughness: 0.88,
      metalness: 0.04,
    }),
    wheelHub: new THREE.MeshStandardMaterial({
      name: 'Mat_WheelHub',
      color: variant === 'genderless' ? 0x83c7f5 : 0x3480d4,
      roughness: 0.45,
      metalness: 0.08,
    }),
    wheelCenter: new THREE.MeshStandardMaterial({
      name: 'Mat_WheelCenter',
      color: isBoy ? 0xf9c846 : isGirl ? 0xdbeeff : 0x2e6eb8,
      roughness: 0.42,
      metalness: 0.1,
    }),
    led: new THREE.MeshStandardMaterial({
      name: 'Mat_Led',
      color: 0x56f0ff,
      emissive: 0x2fe2ff,
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.04,
    }),
    darkDetail: new THREE.MeshStandardMaterial({
      name: 'Mat_DarkDetail',
      color: 0x1c3148,
      roughness: 0.6,
      metalness: 0.04,
    }),
  };
}

// Exact steamed-bun ("馒头") dome profile helper used by head shell & snug cap fitting
function bunHalfExtentsAtY(y) {
  const rxMax = 9.5;
  const rzMax = 7.4;
  const yEquator = -1.4;
  if (y >= yEquator) {
    const u = (y - yEquator) / 10.6; // reaches apex smoothly around y = +9.2
    if (u >= 1) return { rx: 0, rz: 0 };
    const s = Math.pow(Math.max(0, 1 - Math.pow(u, 2.2)), 1 / 2.2);
    return { rx: rxMax * s, rz: rzMax * s };
  }
  const d = (yEquator - y) / 5.0; // soft full cheeks curving into chin at y = -6
  if (d >= 1) return { rx: 0, rz: 0 };
  const s = Math.pow(Math.max(0, 1 - Math.pow(d, 3.0)), 1 / 3.0);
  return { rx: rxMax * s, rz: rzMax * s };
}

function buildVoxelHead(mats, variant) {
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.382, 0);

  const g = new VoxelGrid();

  // 1. Plump steamed-bun ("馒头") domed white shell: wider soft cheeks below, smooth arched dome on top
  for (let y = -6; y <= 9; y += 1) {
    const { rx, rz } = bunHalfExtentsAtY(y);
    if (rx < 0.5 || rz < 0.5) continue;
    const xMax = Math.ceil(rx);
    const zMax = Math.ceil(rz);
    for (let x = -xMax; x <= xMax; x += 1) {
      for (let z = -zMax; z <= zMax; z += 1) {
        const nx = Math.abs(x) / rx;
        const nz = Math.abs(z) / rz;
        // Soft rounded superellipse (p = 2.4) -> plump steamed-bun silhouette with zero boxy corners
        if (Math.pow(nx, 2.4) + Math.pow(nz, 2.4) <= 1.02) {
          g.set(x, y, z, 'shell');
        }
      }
    }
  }

  // 2. Signature cute rounded white/silver forehead pill detail above screen center (from 2D concept art)
  for (let x = -1; x <= 1; x += 1) {
    for (let y = 3; y <= 4; y += 1) {
      const { rx, rz } = bunHalfExtentsAtY(y);
      const nx = Math.abs(x) / Math.max(0.5, rx);
      const zFront = Math.round(rz * Math.pow(Math.max(0, 1 - Math.pow(nx, 2.4)), 1 / 2.4));
      g.set(x, y, zFront, 'shellAccent');
    }
  }

  // 3. Left & right plump pill-shaped ear cushions sitting at cheek level
  for (const side of [-1, 1]) {
    g.fillRoundedBox(side * 10.0, -1.6, -0.2, 1.3, 2.5, 2.2, 1.1, 'shell');
    g.fillRoundedBox(side * 10.7, -1.6, -0.2, 0.5, 1.5, 1.4, 0.5, 'shellAccent');
  }

  // 4. Lower-centered rounded black terminal screen bezel nestled into the bun front
  const screenCenterY = -1.6;
  const screenFrontZ = 7;
  for (let y = -5; y <= 2; y += 1) {
    for (let x = -6; x <= 6; x += 1) {
      const isOuterCorner = Math.abs(x) === 6 && (y === -5 || y === 2);
      if (isOuterCorner) continue;
      // Carve 1-voxel recessed dark bezel frame on the bun's front face
      g.set(x, y, screenFrontZ - 1, 'screenFrame');
      g.set(x, y, screenFrontZ, 'screenFrame');
      g.set(x, y, screenFrontZ + 1, null);
    }
  }
  // Smooth chin rim below screen so white lower lip wraps cleanly around the dark screen
  for (let x = -6; x <= 6; x += 1) {
    if (Math.abs(x) <= 5) {
      g.set(x, -6, screenFrontZ - 1, 'shell');
    }
  }

  head.add(g.toGroup('HeadVoxels', mats));

  // Dedicated UV-mapped flat terminal FaceScreen facing +Z inside the rounded bun bezel
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(11.6 * VOXEL_SIZE, 7.2 * VOXEL_SIZE),
    mats.screen,
  );
  screenMesh.name = 'FaceScreen';
  screenMesh.position.set(0, screenCenterY * VOXEL_SIZE, (screenFrontZ + 0.56) * VOXEL_SIZE);
  head.add(screenMesh);

  // 5. Head Accessory snugly fitted to the steamed-bun dome
  const accessory = new THREE.Group();
  accessory.name = 'HeadAccessory';
  head.add(accessory);

  if (variant === 'boy') {
    const cg = new VoxelGrid();
    // Hug the upper steamed-bun dome (y = 3..10) with a snug 1.5-voxel cap shell
    for (let y = 3; y <= 10; y += 1) {
      const { rx, rz } = bunHalfExtentsAtY(Math.min(8.8, y - 0.6));
      const capRx = rx + 1.3;
      const capRz = rz + 1.3;
      const xMax = Math.ceil(capRx);
      const zMax = Math.ceil(capRz);
      for (let x = -xMax; x <= xMax; x += 1) {
        for (let z = -zMax; z <= zMax; z += 1) {
          const nx = Math.abs(x) / capRx;
          const nz = Math.abs(z) / capRz;
          const outer = Math.pow(nx, 2.3) + Math.pow(nz, 2.3);
          if (outer > 1.04) continue;

          // Keep interior hollow where it overlaps the head shell (except crown cap y >= 9)
          const innerExt = bunHalfExtentsAtY(y);
          if (y <= 8 && innerExt.rx > 0.5 && innerExt.rz > 0.5) {
            const inx = Math.abs(x) / Math.max(0.5, innerExt.rx - 0.2);
            const inz = Math.abs(z) / Math.max(0.5, innerExt.rz - 0.2);
            if (Math.pow(inx, 2.4) + Math.pow(inz, 2.4) < 0.92) continue;
          }

          const isFrontPanel = z >= 1 && Math.abs(x) <= 4 && y <= 9;
          cg.set(x, y, z, isFrontPanel ? 'accessoryAccent' : 'accessoryPrimary');
        }
      }
    }
    // Two cute dark-blue cap dots on the yellow front panel
    for (const dx of [-3, 2]) {
      for (let y = 6; y <= 7; y += 1) {
        const { rz } = bunHalfExtentsAtY(y - 0.6);
        const zDot = Math.round(rz + 1.1);
        cg.set(dx, y, zDot, 'darkDetail');
        cg.set(dx + 1, y, zDot, 'darkDetail');
      }
    }
    // Curved stepped yellow visor brim sweeping right above the screen (y = 3..4)
    for (let x = -7; x <= 7; x += 1) {
      const zMax = Math.round(11.4 - x * x * 0.09);
      for (let z = 6; z <= zMax; z += 1) {
        cg.set(x, 3, z, 'accessoryAccent');
        if (z <= zMax - 1 && Math.abs(x) <= 5) cg.set(x, 4, z, 'accessoryAccent');
      }
    }
    // Cute blue top button right at the bun apex
    cg.fillBox(-1, 1, 11, 11, -1, 1, 'accessoryPrimary');
    const cap = cg.toGroup('Cap', mats);
    accessory.add(cap);
  } else if (variant === 'girl') {
    const fg = new VoxelGrid();
    // 5 clearly separated coral-red petals around a sunny-yellow center (finer voxel pitch for crisp flower)
    const flowerPitch = VOXEL_SIZE * 0.72;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
      const cx = Math.cos(a) * 2.9;
      const cy = Math.sin(a) * 2.9;
      fg.fillEllipsoid(cx, cy, 0, 1.45, 1.45, 0.9, 'accessoryPrimary');
    }
    fg.fillEllipsoid(0, 0, 0.8, 1.35, 1.35, 0.9, 'accessoryAccent');
    const flower = fg.toGroup('Flower', mats, flowerPitch);
    flower.position.set(6.0 * VOXEL_SIZE, 6.2 * VOXEL_SIZE, 4.7 * VOXEL_SIZE);
    flower.rotation.set(-0.28, 0.42, -0.25);
    accessory.add(flower);
  } else {
    const antennaPivot = new THREE.Group();
    antennaPivot.name = 'AntennaPivot';
    antennaPivot.position.set(0, 9.2 * VOXEL_SIZE, 0);
    accessory.add(antennaPivot);

    const ag = new VoxelGrid();
    ag.fillBox(-1, 1, 0, 0, -1, 1, 'shellAccent');
    ag.fillBox(0, 0, 1, 4, 0, 0, 'accessoryAccent');
    ag.fillEllipsoid(0, 6.3, 0, 2.2, 2.2, 2.2, 'accessoryPrimary');
    const antGroup = ag.toGroup('AntennaTip', mats);
    antennaPivot.add(antGroup);
  }

  return head;
}

function buildVoxelTorso(mats, variant) {
  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.set(0, 0.155, 0);

  const tg = new VoxelGrid();
  // Sky-blue undershirt collar/neck base
  tg.fillCylinderY(0, 0, 6, 8, 5.2, 4.4, 'shirt');

  if (variant === 'boy') {
    // Plump voxel yellow overalls body
    tg.fillCylinderY(0, 0, -1, 6, 6.6, 6.4, 'outfitPrimary', 1.05, 0.92);
    // Front pocket
    tg.fillBox(-3, 3, 1, 3, 6, 6, 'outfitAccent');
    // Shoulder straps & buttons
    for (const side of [-1, 1]) {
      tg.fillBox(side * 3, side * 4, 5, 7, -4, 5, 'outfitPrimary');
      tg.set(side * 3, 6, 6, 'outfitAccent');
    }
  } else if (variant === 'girl') {
    // Flared A-line voxel pinafore dress
    tg.fillCylinderY(0, 0, -2, 6, 8.8, 5.8, 'outfitPrimary', 1.04, 0.96);
    // Crisp white Peter-Pan collar lobes
    tg.fillBox(-4, -1, 7, 7, 3, 5, 'shell');
    tg.fillBox(1, 4, 7, 7, 3, 5, 'shell');
    // Two cute front buttons
    tg.set(-2, 4, 6, 'outfitAccent');
    tg.set(2, 4, 6, 'outfitAccent');
  } else {
    // Genderless yellow vest with 2 blue buttons & lower pockets
    tg.fillCylinderY(0, 0, -1, 6, 6.4, 6.0, 'outfitPrimary', 1.05, 0.94);
    tg.set(0, 4, 6, 'chassisAccent');
    tg.set(0, 2, 6, 'chassisAccent');
    tg.fillBox(-4, -2, 0, 1, 6, 6, 'outfitAccent');
    tg.fillBox(2, 4, 0, 1, 6, 6, 'outfitAccent');
  }

  torso.add(tg.toGroup('TorsoVoxels', mats));

  // Voxel stubby arms (Arm_L & Arm_R)
  for (const side of [-1, 1]) {
    const ag = new VoxelGrid();
    // Sky-blue sleeve
    ag.fillBox(-1, 1, -3, 0, -1, 1, 'shirt');
    // White rounded voxel mitten
    ag.fillRoundedBox(0, -4.5, 0, 1.5, 1.5, 1.5, 0.7, 'mitten');
    const arm = ag.toGroup(side < 0 ? 'Arm_R' : 'Arm_L', mats);
    arm.position.set(side * 0.122, 0.088, 0.005);
    arm.rotation.z = side * 0.42;
    torso.add(arm);
  }

  // Voxel Kindergarten Backpack
  const bg = new VoxelGrid();
  bg.fillRoundedBox(0, 0, 0, 4.4, 4.2, 2.2, 1.0, 'backpack');
  // Top flap
  bg.fillBox(-4, 4, 2, 4, -2, 2, 'backpack');
  // Front accent pocket
  bg.fillBox(-2, 2, -2, 0, -3, -2, 'backpackAccent');
  // Top carry loop
  bg.set(-1, 5, 0, 'outfitAccent');
  bg.set(0, 5, 0, 'outfitAccent');
  bg.set(1, 5, 0, 'outfitAccent');
  const backpack = bg.toGroup('Backpack', mats);
  backpack.position.set(0, 0.048, -0.112);
  torso.add(backpack);

  return torso;
}

function buildVoxelWheel(mats, radiusVox, widthVox, name) {
  const wg = new VoxelGrid();
  const halfW = Math.floor(widthVox / 2);
  wg.fillWheelX(-halfW, halfW, 0, 0, radiusVox, 'tire');
  const hubR = Math.max(1.2, radiusVox * 0.62);
  wg.fillWheelX(-halfW, halfW, 0, 0, hubR, 'wheelHub');
  // Center hubcap + visible lug notch so wheel spin reads unmistakably in pixel art
  wg.fillWheelX(-halfW, halfW, 0, 0, Math.max(0.8, radiusVox * 0.3), 'wheelCenter');
  const outerX = halfW;
  wg.set(outerX, Math.round(radiusVox * 0.5), 0, 'shellAccent');
  wg.set(-outerX, Math.round(radiusVox * 0.5), 0, 'shellAccent');
  return wg.toGroup(name, mats);
}

function buildVoxelChassis(mats, variant) {
  const chassis = new THREE.Group();
  chassis.name = 'Chassis';

  const cg = new VoxelGrid();

  if (variant === 'boy') {
    cg.fillRoundedBox(0, 5.5, 0, 6.2, 2.6, 5.0, 1.3, 'chassis');
    cg.fillBox(-5, 5, 8, 8, -4, 4, 'chassisAccent');
    // Glowing cyan LED bar
    cg.fillBox(-2, 2, 6, 6, 5, 5, 'led');
    chassis.add(cg.toGroup('ChassisHull', mats));

    const rVox = 4.2;
    const wheelY = (rVox + 0.5) * VOXEL_SIZE;
    const wheelL = buildVoxelWheel(mats, rVox, 3, 'Wheel_L');
    wheelL.position.set(0.136, wheelY, 0);
    chassis.add(wheelL);

    const wheelR = buildVoxelWheel(mats, rVox, 3, 'Wheel_R');
    wheelR.position.set(-0.136, wheelY, 0);
    chassis.add(wheelR);

    const caster = buildVoxelWheel(mats, 1.4, 2, 'Caster');
    caster.position.set(0, 1.9 * VOXEL_SIZE, 0.078);
    chassis.add(caster);
  } else if (variant === 'girl') {
    cg.fillCylinderY(0, 0, 3, 7, 7.6, 7.0, 'chassis');
    cg.fillCylinderY(0, 0, 2, 4, 7.8, 7.6, 'chassisAccent');
    cg.fillBox(-1, 1, 3, 4, 8, 8, 'led');
    chassis.add(cg.toGroup('ChassisHull', mats));

    const rVox = 3.1;
    const wheelY = (rVox + 0.5) * VOXEL_SIZE;
    const wheelL = buildVoxelWheel(mats, rVox, 3, 'Wheel_L');
    wheelL.position.set(0.122, wheelY, 0);
    chassis.add(wheelL);

    const wheelR = buildVoxelWheel(mats, rVox, 3, 'Wheel_R');
    wheelR.position.set(-0.122, wheelY, 0);
    chassis.add(wheelR);

    const caster = buildVoxelWheel(mats, 1.2, 2, 'Caster');
    caster.position.set(0, 1.7 * VOXEL_SIZE, 0.09);
    chassis.add(caster);
  } else {
    cg.fillCylinderY(0, 0, 3, 7, 7.4, 6.8, 'chassis');
    cg.fillCylinderY(0, 0, 2, 4, 7.6, 7.4, 'chassisAccent');
    // Circular cyan core badge
    cg.fillBox(-1, 1, 4, 6, 7, 7, 'chassisAccent');
    cg.set(0, 5, 8, 'led');
    chassis.add(cg.toGroup('ChassisHull', mats));

    const rVox = 3.5;
    const wheelY = (rVox + 0.5) * VOXEL_SIZE;
    const wheelL = buildVoxelWheel(mats, rVox, 3, 'Wheel_L');
    wheelL.position.set(0.13, wheelY, -0.025);
    chassis.add(wheelL);

    const wheelR = buildVoxelWheel(mats, rVox, 3, 'Wheel_R');
    wheelR.position.set(-0.13, wheelY, -0.025);
    chassis.add(wheelR);

    const caster = buildVoxelWheel(mats, 1.5, 2, 'Caster');
    caster.position.set(0, 2.0 * VOXEL_SIZE, 0.096);
    chassis.add(caster);
  }

  return chassis;
}

function buildCharacterScene(variant) {
  const scene = new THREE.Scene();
  scene.name = `VoxelCharacter_${variant}`;

  const root = new THREE.Group();
  root.name = 'Root';
  scene.add(root);

  const mats = createMaterialLibrary(variant);
  root.add(buildVoxelChassis(mats, variant));
  root.add(buildVoxelTorso(mats, variant));
  root.add(buildVoxelHead(mats, variant));

  // Align wheel bottom flush to y = 0.000 m
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (Math.abs(box.min.y) > 1e-4) {
    root.position.y -= box.min.y;
    scene.updateMatrixWorld(true);
  }

  return { scene, root };
}

function verifyCharacterGate2(variant, root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  assert.ok(
    Math.abs(box.min.y) <= 0.002,
    `${variant}: wheel bottom must sit at y=0, got ${box.min.y.toFixed(4)}`,
  );
  assert.ok(
    size.y >= 0.5 && size.y <= 0.74,
    `${variant}: expected metric height 0.50..0.74 m, got ${size.y.toFixed(3)} m`,
  );

  let meshCount = 0;
  let triCount = 0;
  root.traverse((obj) => {
    const det = obj.matrixWorld.determinant();
    assert.ok(det > 0, `${variant}: invalid determinant (${det}) on ${obj.name}`);
    if (obj.isMesh) {
      meshCount += 1;
      const pos = obj.geometry.attributes.position;
      assert.ok(pos && pos.count > 0, `${variant}: empty geometry on ${obj.name}`);
      for (let i = 0; i < pos.array.length; i += 1) {
        assert.ok(Number.isFinite(pos.array[i]), `${variant}: NaN vertex in ${obj.name}`);
      }
      triCount += obj.geometry.index ? obj.geometry.index.count / 3 : pos.count / 3;
    }
  });

  for (const required of [
    'Chassis',
    'Torso',
    'Head',
    'FaceScreen',
    'Arm_L',
    'Arm_R',
    'Backpack',
    'Wheel_L',
    'Wheel_R',
    'Caster',
  ]) {
    assert.ok(root.getObjectByName(required), `${variant}: missing required node ${required}`);
  }

  const faceScreen = root.getObjectByName('FaceScreen');
  const facePos = new THREE.Vector3();
  faceScreen.getWorldPosition(facePos);
  assert.ok(facePos.z > 0.08, `${variant}: FaceScreen must face +Z, got ${facePos.z}`);

  // Arm-to-head clearance check across task poses
  const headBox = new THREE.Box3().setFromObject(root.getObjectByName('Head'));
  const armL = root.getObjectByName('Arm_L');
  const origRotX = armL.rotation.x;
  for (const pitch of [-0.55, -0.35, 0, 0.25]) {
    armL.rotation.x = pitch;
    root.updateMatrixWorld(true);
    const armBox = new THREE.Box3().setFromObject(armL);
    const overlap =
      Math.min(armBox.max.y, headBox.max.y) - Math.max(armBox.min.y, headBox.min.y);
    assert.ok(
      overlap < 0.03,
      `${variant}: Arm_L intruded into Head at pitch=${pitch} (overlap=${overlap.toFixed(3)} m)`,
    );
  }
  armL.rotation.x = origRotX;
  root.updateMatrixWorld(true);

  return {
    meshCount,
    triCount: Math.round(triCount),
    heightM: Number(size.y.toFixed(3)),
    widthM: Number(size.x.toFixed(3)),
    depthM: Number(size.z.toFixed(3)),
  };
}

async function exportGlb(scene) {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      scene,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(Buffer.from(result));
        else reject(new Error('GLTFExporter did not return binary ArrayBuffer'));
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true, embedImages: false },
    );
  });
}

function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise3(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const lerp = (a, b, t) => a + (b - a) * t;
  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);
  return lerp(
    lerp(lerp(n000, n100, ux), lerp(n010, n110, ux), uy),
    lerp(lerp(n001, n101, ux), lerp(n011, n111, ux), uy),
    uz,
  );
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Welds seam normals across SphereGeometry longitude seams so opaque combed shell extrusion has zero cracks
function fluffifyGeometry(geom, amp = 0.0025, freq = 16.0) {
  const pos = geom.attributes.position;
  geom.computeVertexNormals();
  const norm = geom.attributes.normal;
  const weldMap = new Map();
  for (let i = 0; i < pos.count; i += 1) {
    const key = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    let acc = weldMap.get(key);
    if (!acc) {
      acc = [0, 0, 0, []];
      weldMap.set(key, acc);
    }
    acc[0] += norm.getX(i);
    acc[1] += norm.getY(i);
    acc[2] += norm.getZ(i);
    acc[3].push(i);
  }
  for (const acc of weldMap.values()) {
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    const nx = acc[0] / len;
    const ny = acc[1] / len;
    const nz = acc[2] / len;
    for (const idx of acc[3]) {
      const x = pos.getX(idx);
      const y = pos.getY(idx);
      const z = pos.getZ(idx);
      const n = (smoothNoise3(x * freq, y * freq, z * freq) - 0.5) * 2.0;
      const d = n * amp;
      pos.setXYZ(idx, x + nx * d, y + ny * d, z + nz * d);
    }
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  const norm2 = geom.attributes.normal;
  for (const acc of weldMap.values()) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const idx of acc[3]) {
      sx += norm2.getX(idx);
      sy += norm2.getY(idx);
      sz += norm2.getZ(idx);
    }
    const len = Math.hypot(sx, sy, sz) || 1;
    for (const idx of acc[3]) norm2.setXYZ(idx, sx / len, sy / len, sz / len);
  }
  norm2.needsUpdate = true;
  return geom;
}

// Packs uv.x = furLengthMultiplier, uv.y = creamMask (0=main fur, 1=cream belly/muzzle/inner-ear/tail),
// plus fallback classic fleshy-pink vertex colors for generic GLB viewers.
function paintRabbitFurAttributes(geom, cMain, cCream, fn) {
  const pos = geom.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const uvs = new Float32Array(pos.count * 2);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const { lenMul, creamMask } = fn(pos.getX(i), pos.getY(i), pos.getZ(i));
    const clampedMask = Math.max(0, Math.min(1, creamMask));
    c.copy(cMain).lerp(cCream, clampedMask);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    uvs[i * 2] = lenMul;
    uvs[i * 2 + 1] = clampedMask;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geom;
}

function createRabbitMaterials() {
  return {
    furVertex: new THREE.MeshStandardMaterial({
      name: 'Mat_RabbitFurVertex',
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
    }),
    eye: new THREE.MeshStandardMaterial({
      name: 'Mat_RabbitEye',
      color: 0x22140e,
      roughness: 0.06,
      metalness: 0.04,
    }),
    eyeCatchlight: new THREE.MeshStandardMaterial({
      name: 'Mat_RabbitEyeCatchlight',
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.65,
      roughness: 0.08,
    }),
    heartNose: new THREE.MeshStandardMaterial({
      name: 'Mat_RabbitHeartNose',
      color: 0xe0342e,
      roughness: 0.22,
      metalness: 0.02,
    }),
    pawPad: new THREE.MeshStandardMaterial({
      name: 'Mat_RabbitPawPad',
      color: 0xd88e94,
      roughness: 0.76,
      metalness: 0.0,
    }),
  };
}

function createRabbitHeartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.013);
  s.bezierCurveTo(0.017, -0.002, 0.021, 0.014, 0.0105, 0.018);
  s.bezierCurveTo(0.004, 0.02, 0.0, 0.0135, 0.0, 0.0105);
  s.bezierCurveTo(0.0, 0.0135, -0.004, 0.02, -0.0105, 0.018);
  s.bezierCurveTo(-0.021, 0.014, -0.017, -0.002, 0, -0.013);
  const geom = new THREE.ExtrudeGeometry(s, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.0045,
    bevelSize: 0.0035,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geom.center();
  return geom;
}

function buildRabbitFoldedEar(mats, side, cMain, cCream) {
  const pivot = new THREE.Group();
  pivot.name = side > 0 ? 'Ear_L' : 'Ear_R';

  const pts = [
    new THREE.Vector3(0, 0.0, 0.0),
    new THREE.Vector3(side * 0.022, 0.056, -0.004),
    new THREE.Vector3(side * 0.038, 0.112, 0.014),
    new THREE.Vector3(side * 0.042, 0.126, 0.058),
    new THREE.Vector3(side * 0.034, 0.1, 0.088),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 12;
  const radSegs = 10;
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const cTmp = new THREE.Color();

  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const upRef = new THREE.Vector3(side * 0.25, 0, 1).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, upRef);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    const binorm = new THREE.Vector3().crossVectors(right, tangent).normalize();

    const tipClose =
      t > 0.8
        ? Math.sqrt(Math.max(0.0001, 1.0 - Math.pow((t - 0.8) / 0.2, 2)))
        : 1.0;
    const midPaddle = 0.56 + 0.54 * Math.sin(Math.pow(t, 0.72) * Math.PI);
    const rx = 0.038 * midPaddle * tipClose;
    const rz = 0.022 * (0.76 + 0.34 * Math.sin(t * Math.PI)) * tipClose;

    for (let j = 0; j <= radSegs; j += 1) {
      const a = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      positions.push(
        p.x + right.x * ca * rx + binorm.x * sa * rz,
        p.y + right.y * ca * rx + binorm.y * sa * rz,
        p.z + right.z * ca * rx + binorm.z * sa * rz,
      );
      const frontFacing = Math.max(0, sa);
      const innerMask =
        smoothstep(0.18, 0.72, frontFacing) *
        smoothstep(0.08, 0.28, t) *
        (1.0 - smoothstep(0.72, 0.9, t));
      const creamMask = innerMask * 0.88;
      cTmp.copy(cMain).lerp(cCream, creamMask);
      colors.push(cTmp.r, cTmp.g, cTmp.b);
      uvs.push(0.95 - innerMask * 0.5, creamMask);
    }
  }

  const stride = radSegs + 1;
  for (let i = 0; i < segs; i += 1) {
    for (let j = 0; j < radSegs; j += 1) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const earGeom = new THREE.BufferGeometry();
  earGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  earGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  earGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  earGeom.setIndex(indices);
  fluffifyGeometry(earGeom, 0.002, 20);

  const earMesh = new THREE.Mesh(earGeom, mats.furVertex);
  earMesh.name = side > 0 ? 'EarMesh_L' : 'EarMesh_R';
  earMesh.userData.furShell = true;
  pivot.add(earMesh);
  return pivot;
}

function buildRabbitPawPads(mats, group, isHand = false) {
  if (isHand) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), mats.pawPad);
    pad.scale.set(0.95, 1.0, 0.55);
    pad.position.set(0, -0.056, 0.025);
    group.add(pad);
    return;
  }
  const sole = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 5), mats.pawPad);
  sole.scale.set(1.0, 0.3, 0.96);
  sole.position.set(0, -0.064, 0.008);
  group.add(sole);

  for (const tx of [-0.016, 0, 0.016]) {
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 6, 5), mats.pawPad);
    toe.scale.set(0.88, 0.62, 0.9);
    toe.position.set(tx, -0.056, 0.048);
    group.add(toe);
  }
}

function buildRabbitScene() {
  const scene = new THREE.Scene();
  scene.name = 'PlushPolygonCharacter_rabbit';

  const root = new THREE.Group();
  root.name = 'Root';
  scene.add(root);

  const mats = createRabbitMaterials();
  const cMain = new THREE.Color(0xf3d2cc);
  const cCream = new THREE.Color(0xfdf5f1);

  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.set(0, 0.195, 0);
  root.add(torso);

  const torsoGeom = new THREE.SphereGeometry(0.118, 16, 12);
  const tPos = torsoGeom.attributes.position;
  for (let i = 0; i < tPos.count; i += 1) {
    const x = tPos.getX(i);
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    const ny = y / 0.118;
    const pear = 1.0 + Math.max(0, -ny) * 0.24 - Math.max(0, ny) * 0.06;
    const chestFluff = z > 0 ? Math.exp(-Math.pow((ny - 0.58) * 2.5, 2)) * 0.018 : 0;
    const bellyBulge =
      z > 0 ? 1.0 + Math.max(0, 1 - Math.abs(ny + 0.16)) * 0.15 : 1.0;
    tPos.setXYZ(
      i,
      x * 1.12 * pear,
      y * 1.14,
      z * 0.98 * pear * bellyBulge + chestFluff,
    );
  }
  tPos.needsUpdate = true;
  fluffifyGeometry(torsoGeom, 0.0028, 16);

  paintRabbitFurAttributes(torsoGeom, cMain, cCream, (x, y, z) => {
    const distBelly = Math.hypot(x / 0.095, (y + 0.005) / 0.118);
    const frontMask = smoothstep(-0.01, 0.072, z);
    const chestMask = smoothstep(0.03, 0.105, y) * smoothstep(-0.03, 0.06, z);
    const creamMask = Math.min(
      1,
      Math.max((1.0 - smoothstep(0.62, 1.08, distBelly)) * frontMask, chestMask * 0.92),
    );
    const sideFluff = smoothstep(0.04, 0.12, Math.abs(x)) * 0.25;
    const chestExtra = chestMask * 0.35;
    return { lenMul: 1.05 + sideFluff + chestExtra, creamMask };
  });

  const torsoMesh = new THREE.Mesh(torsoGeom, mats.furVertex);
  torsoMesh.name = 'TorsoCore';
  torsoMesh.userData.furShell = true;
  torso.add(torsoMesh);

  for (const side of [-1, 1]) {
    const armPivot = new THREE.Group();
    armPivot.name = side > 0 ? 'Arm_L' : 'Arm_R';
    armPivot.position.set(side * 0.122, 0.056, 0.014);
    armPivot.rotation.z = side * 0.38;
    torso.add(armPivot);

    const armGeom = new THREE.CapsuleGeometry(0.034, 0.052, 6, 10);
    fluffifyGeometry(armGeom, 0.0022, 20);
    paintRabbitFurAttributes(armGeom, cMain, cCream, (_x, y) => ({
      lenMul: 1.05,
      creamMask: smoothstep(-0.02, -0.055, y) * 0.65,
    }));
    const armMesh = new THREE.Mesh(armGeom, mats.furVertex);
    armMesh.name = side > 0 ? 'ArmMesh_L' : 'ArmMesh_R';
    armMesh.position.set(0, -0.042, 0);
    armMesh.userData.furShell = true;
    armPivot.add(armMesh);

    buildRabbitPawPads(mats, armPivot, true);
  }

  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.name = side > 0 ? 'Leg_L' : 'Leg_R';
    legPivot.position.set(side * 0.062, -0.106, 0.006);
    torso.add(legPivot);

    const legGeom = new THREE.CapsuleGeometry(0.044, 0.044, 6, 10);
    legGeom.scale(1.0, 1.0, 1.14);
    fluffifyGeometry(legGeom, 0.0022, 20);
    paintRabbitFurAttributes(legGeom, cMain, cCream, (_x, y) => ({
      lenMul: 1.0,
      creamMask: smoothstep(-0.015, -0.055, y) * 0.45,
    }));
    const legMesh = new THREE.Mesh(legGeom, mats.furVertex);
    legMesh.name = side > 0 ? 'LegMesh_L' : 'LegMesh_R';
    legMesh.position.set(0, -0.028, 0.004);
    legMesh.userData.furShell = true;
    legPivot.add(legMesh);

    buildRabbitPawPads(mats, legPivot, false);
  }

  const tailPivot = new THREE.Group();
  tailPivot.name = 'Tail';
  tailPivot.position.set(0, -0.066, -0.122);
  torso.add(tailPivot);

  const tailGeom = fluffifyGeometry(new THREE.SphereGeometry(0.048, 12, 9), 0.004, 18);
  paintRabbitFurAttributes(tailGeom, cMain, cCream, () => ({
    lenMul: 1.45,
    creamMask: 1.0,
  }));
  const tailMesh = new THREE.Mesh(tailGeom, mats.furVertex);
  tailMesh.name = 'TailCore';
  tailMesh.position.set(0, 0, -0.022);
  tailMesh.userData.furShell = true;
  tailPivot.add(tailMesh);

  const socketNeck = new THREE.Group();
  socketNeck.name = 'Socket_Neck';
  socketNeck.position.set(0, 0.105, 0.075);
  torso.add(socketNeck);

  const socketBack = new THREE.Group();
  socketBack.name = 'Socket_Back';
  socketBack.position.set(0, 0.02, -0.115);
  torso.add(socketBack);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.39, 0.005);
  root.add(head);

  const headGeom = new THREE.SphereGeometry(0.132, 18, 14);
  const hPos = headGeom.attributes.position;
  for (let i = 0; i < hPos.count; i += 1) {
    const x = hPos.getX(i);
    const y = hPos.getY(i);
    const z = hPos.getZ(i);
    const ny = y / 0.132;
    const cheekFull = 1.0 + Math.exp(-Math.pow((ny + 0.24) * 2.1, 2)) * 0.17;
    const muzzleDist = Math.hypot(x / 0.06, (y + 0.032) / 0.046);
    const muzzleBulge = z > 0.05 ? Math.max(0, 1.0 - muzzleDist) * 0.024 : 0;
    hPos.setXYZ(
      i,
      x * 1.12 * cheekFull,
      y * 0.95,
      z * 0.98 * cheekFull + muzzleBulge,
    );
  }
  hPos.needsUpdate = true;
  fluffifyGeometry(headGeom, 0.0028, 16);

  paintRabbitFurAttributes(headGeom, cMain, cCream, (x, y, z) => {
    const mDist = Math.hypot(x / 0.068, (y + 0.034) / 0.052);
    const front = smoothstep(0.06, 0.105, z);
    const muzzleMask = (1.0 - smoothstep(0.62, 1.05, mDist)) * front;

    const faceDist = Math.hypot(x / 0.095, (y + 0.012) / 0.075);
    const isFace = (1.0 - smoothstep(0.55, 1.05, faceDist)) * smoothstep(0.05, 0.11, z);
    const cheekBoost = smoothstep(0.075, 0.145, Math.abs(x)) * 0.45;
    const crownBoost = smoothstep(0.065, 0.125, y) * 0.35;
    return {
      lenMul: Math.max(0.38, 1.0 - isFace * 0.56 + cheekBoost + crownBoost),
      creamMask: muzzleMask,
    };
  });

  const headMesh = new THREE.Mesh(headGeom, mats.furVertex);
  headMesh.name = 'HeadCore';
  headMesh.userData.furShell = true;
  headMesh.userData.eyeClearance = true;
  head.add(headMesh);

  const heartNose = new THREE.Mesh(createRabbitHeartGeometry(), mats.heartNose);
  heartNose.name = 'HeartNose';
  heartNose.position.set(0, -0.022, 0.161);
  head.add(heartNose);

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.name = side > 0 ? 'Eye_L' : 'Eye_R';
    eyeGroup.position.set(side * 0.068, 0.006, 0.132);
    head.add(eyeGroup);

    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), mats.eye);
    eyeball.scale.set(1.0, 1.06, 0.85);
    eyeGroup.add(eyeball);

    const catchlight = new THREE.Mesh(
      new THREE.SphereGeometry(0.0065, 8, 6),
      mats.eyeCatchlight,
    );
    catchlight.position.set(-0.0058, 0.0072, 0.0155);
    eyeGroup.add(catchlight);

    const catchlight2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.003, 6, 5),
      mats.eyeCatchlight,
    );
    catchlight2.position.set(0.0055, -0.0055, 0.0155);
    eyeGroup.add(catchlight2);
  }

  const earL = buildRabbitFoldedEar(mats, 1, cMain, cCream);
  earL.position.set(0.044, 0.104, -0.004);
  head.add(earL);

  const earR = buildRabbitFoldedEar(mats, -1, cMain, cCream);
  earR.position.set(-0.044, 0.104, -0.004);
  head.add(earR);

  const socketEar = new THREE.Group();
  socketEar.name = 'Socket_Ear';
  socketEar.position.set(0.065, 0.125, 0.022);
  head.add(socketEar);

  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (Math.abs(box.min.y) > 1e-4) {
    root.position.y -= box.min.y;
    scene.updateMatrixWorld(true);
  }

  return { scene, root };
}

function verifyRabbitGate2(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  assert.ok(
    Math.abs(box.min.y) <= 0.002,
    `rabbit: feet bottom must sit at y=0, got ${box.min.y.toFixed(4)}`,
  );
  assert.ok(
    size.y >= 0.54 && size.y <= 0.72,
    `rabbit: expected metric height 0.54..0.72 m, got ${size.y.toFixed(3)} m`,
  );

  let meshCount = 0;
  let triCount = 0;
  root.traverse((obj) => {
    const det = obj.matrixWorld.determinant();
    assert.ok(det > 0, `rabbit: invalid determinant (${det}) on ${obj.name}`);
    if (obj.isMesh) {
      meshCount += 1;
      const pos = obj.geometry.attributes.position;
      assert.ok(pos && pos.count > 0, `rabbit: empty geometry on ${obj.name}`);
      for (let i = 0; i < pos.array.length; i += 1) {
        assert.ok(Number.isFinite(pos.array[i]), `rabbit: NaN vertex in ${obj.name}`);
      }
      triCount += obj.geometry.index ? obj.geometry.index.count / 3 : pos.count / 3;
    }
  });

  for (const required of [
    'Torso',
    'Head',
    'HeartNose',
    'Eye_L',
    'Eye_R',
    'Ear_L',
    'Ear_R',
    'Arm_L',
    'Arm_R',
    'Leg_L',
    'Leg_R',
    'Tail',
    'Socket_Neck',
    'Socket_Back',
    'Socket_Ear',
  ]) {
    assert.ok(root.getObjectByName(required), `rabbit: missing required node ${required}`);
  }

  const nose = root.getObjectByName('HeartNose');
  const nosePos = new THREE.Vector3();
  nose.getWorldPosition(nosePos);
  assert.ok(nosePos.z > 0.12, `rabbit: HeartNose must face +Z, got ${nosePos.z}`);

  return {
    meshCount,
    triCount: Math.round(triCount),
    heightM: Number(size.y.toFixed(3)),
    widthM: Number(size.x.toFixed(3)),
    depthM: Number(size.z.toFixed(3)),
  };
}

async function main() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const variants = ['boy', 'girl', 'genderless'];
  for (const variant of variants) {
    const { scene, root } = buildCharacterScene(variant);
    const stats = verifyCharacterGate2(variant, root);
    const glbBuffer = await exportGlb(scene);
    assert.ok(
      glbBuffer.byteLength < 2 * 1024 * 1024,
      `${variant}.glb exceeds 2 MB (${glbBuffer.byteLength} bytes)`,
    );
    const outPath = path.join(OUTPUT_DIR, `${variant}.glb`);
    await fs.writeFile(outPath, glbBuffer);
    console.log(
      `[VOXEL GLB] ${variant}: ${(glbBuffer.byteLength / 1024).toFixed(1)} KB | ${stats.widthM}x${stats.heightM}x${stats.depthM} m | ${stats.meshCount} meshes, ${stats.triCount} tris -> ${path.relative(REPO_ROOT, outPath)}`,
    );
  }

  const { scene: rabbitScene, root: rabbitRoot } = buildRabbitScene();
  const rabbitStats = verifyRabbitGate2(rabbitRoot);
  const rabbitGlb = await exportGlb(rabbitScene);
  assert.ok(
    rabbitGlb.byteLength < 512 * 1024,
    `rabbit.glb exceeds 512 KB (${rabbitGlb.byteLength} bytes)`,
  );
  const rabbitOutPath = path.join(OUTPUT_DIR, 'rabbit.glb');
  await fs.writeFile(rabbitOutPath, rabbitGlb);
  console.log(
    `[PLUSH GLB] rabbit: ${(rabbitGlb.byteLength / 1024).toFixed(1)} KB | ${rabbitStats.widthM}x${rabbitStats.heightM}x${rabbitStats.depthM} m | ${rabbitStats.meshCount} meshes, ${rabbitStats.triCount} tris -> ${path.relative(REPO_ROOT, rabbitOutPath)}`,
  );
  console.log('BUILD_OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
