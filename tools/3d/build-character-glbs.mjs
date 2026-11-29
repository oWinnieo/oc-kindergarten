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

function buildVoxelHead(mats, variant) {
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.395, 0);

  const g = new VoxelGrid();
  // Main retro CRT monitor voxel housing: width 19 (-9..9), height 15 (-7..7), depth 13 (-6..6)
  g.fillRoundedBox(0, 0, 0, 9.2, 7.2, 6.2, 2.4, 'shell');
  // Retro CRT rear cathode bulge
  g.fillRoundedBox(0, 0, -6.4, 6.6, 4.8, 2.2, 1.5, 'shell');
  // Subtle rear cooling vents
  for (let x = -4; x <= 4; x += 2) {
    g.set(x, 3, -8, 'shellAccent');
    g.set(x, 4, -8, 'shellAccent');
  }
  // Left & right chunky voxel ear-caps
  for (const side of [-1, 1]) {
    g.fillRoundedBox(side * 10, 0, 0, 1.2, 2.6, 2.6, 1.0, 'shell');
    g.fillRoundedBox(side * 10.6, 0, 0, 0.6, 1.6, 1.6, 0.6, 'shellAccent');
  }
  // Recessed dark screen bezel around front face
  g.fillRoundedBox(0, 0, 6, 7.2, 5.2, 0.8, 1.3, 'screenFrame');
  // Carve inner cavity 1 voxel deep so FaceScreen sits crisp inside the voxel frame
  for (let x = -6; x <= 6; x += 1) {
    for (let y = -4; y <= 4; y += 1) {
      if (Math.abs(x) === 6 && Math.abs(y) === 4) continue;
      g.set(x, y, 6, 'screenFrame');
      g.set(x, y, 7, null);
    }
  }

  head.add(g.toGroup('HeadVoxels', mats));

  // Dedicated UV-mapped flat terminal FaceScreen facing +Z inside the voxel bezel
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(13 * VOXEL_SIZE, 9 * VOXEL_SIZE),
    mats.screen,
  );
  screenMesh.name = 'FaceScreen';
  screenMesh.position.set(0, 0, 6.62 * VOXEL_SIZE);
  head.add(screenMesh);

  // Head Accessory (Voxel!)
  const accessory = new THREE.Group();
  accessory.name = 'HeadAccessory';
  head.add(accessory);

  if (variant === 'boy') {
    const cg = new VoxelGrid();
    // Blue rear/side cap crown
    cg.fillEllipsoid(0, 0, 0, 7.6, 5.6, 7.4, 'accessoryPrimary', (_x, y) => y >= 0);
    // Yellow front panel
    cg.fillEllipsoid(
      0,
      0,
      0.4,
      7.7,
      5.6,
      7.4,
      'accessoryAccent',
      (x, y, z) => y >= 0 && z >= 2 && Math.abs(x) <= 4,
    );
    // Two dark-blue playful dots on front panel
    cg.fillBox(-3, -2, 2, 3, 7, 7, 'darkDetail');
    cg.fillBox(2, 3, 2, 3, 7, 7, 'darkDetail');
    // Stepped curved yellow visor brim extending forward (+Z)
    for (let x = -7; x <= 7; x += 1) {
      const zMax = Math.round(10.8 - (x * x) * 0.085);
      for (let z = 5; z <= zMax; z += 1) {
        cg.set(x, 0, z, 'accessoryAccent');
        if (z <= zMax - 1 && Math.abs(x) <= 5) cg.set(x, 1, z, 'accessoryAccent');
      }
    }
    // Top blue button
    cg.fillBox(-1, 1, 6, 6, -1, 1, 'accessoryPrimary');
    const cap = cg.toGroup('Cap', mats);
    cap.position.set(0, 7.2 * VOXEL_SIZE, 0);
    accessory.add(cap);
  } else if (variant === 'girl') {
    const fg = new VoxelGrid();
    // 5-petal voxel coral flower + yellow center
    const petals = [
      [0, 2],
      [2, 1],
      [1, -2],
      [-1, -2],
      [-2, 1],
    ];
    for (const [px, py] of petals) {
      fg.fillBox(px - 1, px + 1, py - 1, py + 1, 0, 1, 'accessoryPrimary');
    }
    fg.fillBox(-1, 1, -1, 1, 1, 2, 'accessoryAccent');
    const flower = fg.toGroup('Flower', mats);
    flower.position.set(7.2 * VOXEL_SIZE, 6.8 * VOXEL_SIZE, 3.8 * VOXEL_SIZE);
    flower.rotation.set(0.22, 0.25, -0.25);
    accessory.add(flower);
  } else {
    const antennaPivot = new THREE.Group();
    antennaPivot.name = 'AntennaPivot';
    antennaPivot.position.set(0, 7.4 * VOXEL_SIZE, 0);
    accessory.add(antennaPivot);

    const ag = new VoxelGrid();
    // Base collar
    ag.fillBox(-1, 1, 0, 0, -1, 1, 'shellAccent');
    // Slender white voxel stem
    ag.fillBox(0, 0, 1, 4, 0, 0, 'accessoryAccent');
    // Glowing voxel sky-blue sphere orb on top
    ag.fillEllipsoid(0, 6.5, 0, 2.3, 2.3, 2.3, 'accessoryPrimary');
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
  console.log('BUILD_OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
