import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import {
  CLASSROOM_3D_DOOR,
  CLASSROOM_3D_FURNITURE,
  CLASSROOM_3D_ROOM,
  type Classroom3DFurnitureSpec,
} from './classroom-3d-layout';
import {
  createBlueTileWallPbr,
  createReadingRugTexture,
  createWoodFloorPbr,
} from './classroom-3d-textures';

export interface Classroom3DEnvironmentRig {
  root: THREE.Group;
  doorLeafPivot: THREE.Group;
  syncOrbMesh: THREE.Mesh;
  repairLampMesh: THREE.Mesh;
  interactiveMeshes: THREE.Object3D[];
  dispose(): void;
}

function tagInteractive(
  group: THREE.Object3D,
  spec: Classroom3DFurnitureSpec,
  bucket: THREE.Object3D[],
) {
  if (!spec.actionState) return;
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData.propId = spec.id;
      child.userData.actionState = spec.actionState;
      bucket.push(child);
    }
  });
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  radius = 0.015,
): THREE.Mesh {
  const geo =
    radius > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, Math.min(w, h, d) * 0.4))
      : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildClassroom3DEnvironment(): Classroom3DEnvironmentRig {
  const root = new THREE.Group();
  root.name = 'ClassroomEnvironment';
  const interactiveMeshes: THREE.Object3D[] = [];
  const disposables: Array<{ dispose(): void }> = [];

  const woodPbr = createWoodFloorPbr();
  const wallPbr = createBlueTileWallPbr();
  const rugTex = createReadingRugTexture();
  disposables.push(woodPbr, wallPbr, rugTex);

  const floorMat = new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    roughnessMap: woodPbr.roughnessMap,
    bumpMap: woodPbr.bumpMap,
    bumpScale: 0.008,
    roughness: 0.72,
    metalness: 0.02,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    roughnessMap: wallPbr.roughnessMap,
    bumpMap: wallPbr.bumpMap,
    bumpScale: 0.006,
    roughness: 0.45,
    metalness: 0.02,
  });
  const baseboardMat = new THREE.MeshStandardMaterial({
    color: 0x529fd6,
    roughness: 0.48,
    metalness: 0.05,
  });
  const wallCapMat = new THREE.MeshStandardMaterial({
    color: 0xf4f9fd,
    roughness: 0.42,
  });
  const tableTopMat = new THREE.MeshStandardMaterial({
    color: 0xf9bf56,
    roughness: 0.56,
    metalness: 0.02,
  });
  const tableEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xe9724e,
    roughness: 0.58,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf6f8fb,
    roughness: 0.36,
  });
  const blueTrimMat = new THREE.MeshStandardMaterial({
    color: 0x2c78c8,
    roughness: 0.42,
  });
  const skyBlueMat = new THREE.MeshStandardMaterial({
    color: 0x6ec3f2,
    roughness: 0.44,
  });
  const coralMat = new THREE.MeshStandardMaterial({
    color: 0xeb645c,
    roughness: 0.52,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xf8c847,
    roughness: 0.48,
  });
  const mintMat = new THREE.MeshStandardMaterial({
    color: 0x5ec695,
    roughness: 0.5,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xc2d0de,
    roughness: 0.3,
    metalness: 0.55,
  });
  const darkHallMat = new THREE.MeshStandardMaterial({
    color: 0x213b54,
    roughness: 0.9,
  });
  const syncOrbMat = new THREE.MeshStandardMaterial({
    color: 0x4fd2ff,
    emissive: 0x20b8ff,
    emissiveIntensity: 0.95,
    roughness: 0.16,
    metalness: 0.05,
  });
  const repairLampMat = new THREE.MeshStandardMaterial({
    color: 0xffb338,
    emissive: 0xff8a1f,
    emissiveIntensity: 0.85,
    roughness: 0.24,
  });
  const rugMat = new THREE.MeshStandardMaterial({
    map: rugTex.map,
    bumpMap: rugTex.bumpMap,
    bumpScale: 0.012,
    roughness: 0.92,
    metalness: 0.0,
  });

  // 1. Floor slab & diorama studio plinth
  const floorDepth = CLASSROOM_3D_ROOM.frontEdgeZ - CLASSROOM_3D_ROOM.backWallZ;
  const floorCenterZ = (CLASSROOM_3D_ROOM.frontEdgeZ + CLASSROOM_3D_ROOM.backWallZ) / 2;
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(CLASSROOM_3D_ROOM.width, 0.16, floorDepth),
    floorMat,
  );
  floorMesh.position.set(0, -0.08, floorCenterZ);
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  // Subtle rounded warm wood skirt frame around the floor edge
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xdfbe8c,
    roughness: 0.72,
  });
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(CLASSROOM_3D_ROOM.width + 0.28, 0.14, floorDepth + 0.28),
    plinthMat,
  );
  plinth.position.set(0, -0.15, floorCenterZ);
  plinth.receiveShadow = true;
  root.add(plinth);

  // 2. Back tiled wall with real doorway cutout for entrance-door
  const wallH = CLASSROOM_3D_ROOM.wallHeight;
  const wallThick = 0.16;
  const doorLeftX = CLASSROOM_3D_DOOR.centerX - CLASSROOM_3D_DOOR.width / 2;
  const doorRightX = CLASSROOM_3D_DOOR.centerX + CLASSROOM_3D_DOOR.width / 2;
  const wallZ = CLASSROOM_3D_ROOM.backWallZ - wallThick / 2;

  const leftSegW = doorLeftX - CLASSROOM_3D_ROOM.floorMinX;
  const rightSegW = CLASSROOM_3D_ROOM.floorMaxX - doorRightX;
  const headerH = wallH - CLASSROOM_3D_DOOR.height;

  addBox(root, leftSegW, wallH, wallThick, wallMat, CLASSROOM_3D_ROOM.floorMinX + leftSegW / 2, wallH / 2, wallZ, 0);
  addBox(root, rightSegW, wallH, wallThick, wallMat, doorRightX + rightSegW / 2, wallH / 2, wallZ, 0);
  addBox(
    root,
    CLASSROOM_3D_DOOR.width,
    headerH,
    wallThick,
    wallMat,
    CLASSROOM_3D_DOOR.centerX,
    CLASSROOM_3D_DOOR.height + headerH / 2,
    wallZ,
    0,
  );

  // Baseboards along back wall (split by door)
  addBox(root, leftSegW, 0.14, 0.04, baseboardMat, CLASSROOM_3D_ROOM.floorMinX + leftSegW / 2, 0.07, CLASSROOM_3D_ROOM.backWallZ + 0.01, 0.005);
  addBox(root, rightSegW, 0.14, 0.04, baseboardMat, doorRightX + rightSegW / 2, 0.07, CLASSROOM_3D_ROOM.backWallZ + 0.01, 0.005);

  // Top crown cap on back wall
  addBox(root, CLASSROOM_3D_ROOM.width + 0.24, 0.08, wallThick + 0.06, wallCapMat, 0, wallH + 0.04, wallZ, 0.015);

  // Low cutaway side walls so room feels cozy without obstructing orbit views
  const sideWallH = 1.15;
  addBox(root, 0.14, sideWallH, floorDepth + wallThick, wallMat, CLASSROOM_3D_ROOM.floorMinX - 0.07, sideWallH / 2, floorCenterZ - wallThick / 2, 0);
  addBox(root, 0.14, sideWallH, floorDepth + wallThick, wallMat, CLASSROOM_3D_ROOM.floorMaxX + 0.07, sideWallH / 2, floorCenterZ - wallThick / 2, 0);
  addBox(root, 0.04, 0.14, floorDepth, baseboardMat, CLASSROOM_3D_ROOM.floorMinX + 0.01, 0.07, floorCenterZ, 0.005);
  addBox(root, 0.04, 0.14, floorDepth, baseboardMat, CLASSROOM_3D_ROOM.floorMaxX - 0.01, 0.07, floorCenterZ, 0.005);
  addBox(root, 0.2, 0.06, floorDepth + wallThick + 0.04, wallCapMat, CLASSROOM_3D_ROOM.floorMinX - 0.07, sideWallH + 0.03, floorCenterZ - wallThick / 2, 0.012);
  addBox(root, 0.2, 0.06, floorDepth + wallThick + 0.04, wallCapMat, CLASSROOM_3D_ROOM.floorMaxX + 0.07, sideWallH + 0.03, floorCenterZ - wallThick / 2, 0.012);

  // Cheerful kindergarten classroom banner / chalkboard accent high on back wall
  const boardGroup = new THREE.Group();
  boardGroup.position.set(-1.3, 1.72, CLASSROOM_3D_ROOM.backWallZ + 0.025);
  root.add(boardGroup);
  addBox(boardGroup, 1.72, 0.68, 0.04, tableTopMat, 0, 0, 0, 0.02);
  addBox(boardGroup, 1.56, 0.54, 0.048, mintMat, 0, 0, 0.006, 0.01);

  // Sunny window frame on back-right wall
  const winGroup = new THREE.Group();
  winGroup.position.set(2.75, 1.66, CLASSROOM_3D_ROOM.backWallZ + 0.02);
  root.add(winGroup);
  addBox(winGroup, 1.38, 0.78, 0.05, whiteTrimMat, 0, 0, 0, 0.02);
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xe6f8ff,
    emissive: 0xfff5d6,
    emissiveIntensity: 0.42,
    roughness: 0.15,
  });
  addBox(winGroup, 1.22, 0.62, 0.055, windowGlassMat, 0, 0, 0.004, 0.005);
  addBox(winGroup, 0.05, 0.66, 0.07, whiteTrimMat, 0, 0, 0.01, 0.005);
  addBox(winGroup, 1.26, 0.05, 0.07, whiteTrimMat, 0, 0, 0.01, 0.005);

  // 3. Entrance door with real hinge pivot & cozy dark hallway backing
  const doorGroup = new THREE.Group();
  doorGroup.name = 'entrance-door';
  doorGroup.position.set(CLASSROOM_3D_DOOR.centerX, 0, CLASSROOM_3D_ROOM.backWallZ);
  root.add(doorGroup);

  // Hallway alcove box behind the door
  addBox(doorGroup, CLASSROOM_3D_DOOR.width + 0.08, CLASSROOM_3D_DOOR.height + 0.06, 0.42, darkHallMat, 0, (CLASSROOM_3D_DOOR.height + 0.06) / 2, -0.34, 0);
  // Door jambs & top lintel
  addBox(doorGroup, 0.08, CLASSROOM_3D_DOOR.height + 0.06, 0.22, whiteTrimMat, -CLASSROOM_3D_DOOR.width / 2 - 0.02, (CLASSROOM_3D_DOOR.height + 0.06) / 2, -0.04, 0.012);
  addBox(doorGroup, 0.08, CLASSROOM_3D_DOOR.height + 0.06, 0.22, whiteTrimMat, CLASSROOM_3D_DOOR.width / 2 + 0.02, (CLASSROOM_3D_DOOR.height + 0.06) / 2, -0.04, 0.012);
  addBox(doorGroup, CLASSROOM_3D_DOOR.width + 0.18, 0.09, 0.24, whiteTrimMat, 0, CLASSROOM_3D_DOOR.height + 0.045, -0.04, 0.016);

  const doorLeafPivot = new THREE.Group();
  doorLeafPivot.name = 'EntranceDoorLeafPivot';
  doorLeafPivot.position.set(-CLASSROOM_3D_DOOR.width / 2 + 0.02, 0, -0.04);
  doorGroup.add(doorLeafPivot);

  const leafW = CLASSROOM_3D_DOOR.width - 0.04;
  const leafH = CLASSROOM_3D_DOOR.height - 0.02;
  addBox(doorLeafPivot, leafW, leafH, 0.06, skyBlueMat, leafW / 2, leafH / 2, 0, 0.015);
  addBox(doorLeafPivot, leafW - 0.14, leafH * 0.36, 0.072, whiteTrimMat, leafW / 2, leafH * 0.72, 0, 0.014);
  // Cute round porthole window
  const porthole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.085, 18),
    windowGlassMat,
  );
  porthole.rotation.x = Math.PI / 2;
  porthole.position.set(leafW / 2, leafH * 0.72, 0);
  doorLeafPivot.add(porthole);
  // Brass doorknob
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), yellowMat);
  knob.position.set(leafW - 0.11, leafH * 0.45, 0.05);
  doorLeafPivot.add(knob);

  // 4. Build the 8 classroom furniture specs matching exact collider coordinates
  const specById = new Map(CLASSROOM_3D_FURNITURE.map((s) => [s.id, s]));

  // 4.1 Reading Bookshelf
  const shelfSpec = specById.get('reading-bookshelf')!;
  {
    const g = new THREE.Group();
    g.name = shelfSpec.id;
    const cx = (shelfSpec.minX + shelfSpec.maxX) / 2;
    const cz = (shelfSpec.minZ + shelfSpec.maxZ) / 2;
    const w = shelfSpec.maxX - shelfSpec.minX;
    const d = shelfSpec.maxZ - shelfSpec.minZ;
    const h = shelfSpec.topY;
    g.position.set(cx, 0, cz);
    root.add(g);

    addBox(g, w, 0.14, d, blueTrimMat, 0, 0.07, 0, 0.02);
    addBox(g, w, h - 0.14, 0.08, whiteTrimMat, 0, 0.14 + (h - 0.14) / 2, -d / 2 + 0.04, 0.02);
    addBox(g, 0.09, h - 0.14, d, whiteTrimMat, -w / 2 + 0.045, 0.14 + (h - 0.14) / 2, 0, 0.02);
    addBox(g, 0.09, h - 0.14, d, whiteTrimMat, w / 2 - 0.045, 0.14 + (h - 0.14) / 2, 0, 0.02);
    addBox(g, w, 0.09, d, whiteTrimMat, 0, h - 0.045, 0, 0.025);
    addBox(g, w - 0.14, 0.05, d - 0.06, skyBlueMat, 0, 0.44, 0.01, 0.01);

    const bookMats = [blueTrimMat, skyBlueMat, coralMat, yellowMat, mintMat];
    for (let i = 0; i < 10; i += 1) {
      const bx = -w / 2 + 0.17 + i * 0.125;
      const bh = 0.24 + (i % 3) * 0.03;
      const book = addBox(
        g,
        0.085,
        bh,
        d * 0.62,
        bookMats[i % bookMats.length],
        bx,
        0.47 + bh / 2,
        0.02,
        0.01,
      );
      if (i === 7) book.rotation.z = -0.18;
    }
    tagInteractive(g, shelfSpec, interactiveMeshes);
  }

  // 4.2 Reading Book Bin
  const bookBinSpec = specById.get('reading-book-bin')!;
  {
    const g = new THREE.Group();
    g.name = bookBinSpec.id;
    const cx = (bookBinSpec.minX + bookBinSpec.maxX) / 2;
    const cz = (bookBinSpec.minZ + bookBinSpec.maxZ) / 2;
    const w = bookBinSpec.maxX - bookBinSpec.minX;
    const d = bookBinSpec.maxZ - bookBinSpec.minZ;
    const h = bookBinSpec.topY;
    g.position.set(cx, 0, cz);
    root.add(g);

    addBox(g, w, h, d, coralMat, 0, h / 2, 0, 0.03);
    addBox(g, w * 0.65, h * 0.45, 0.03, yellowMat, 0, h * 0.36, d / 2 + 0.005, 0.01);
    addBox(g, 0.14, 0.16, 0.24, blueTrimMat, -0.16, h + 0.04, -0.02, 0.012);
    addBox(g, 0.14, 0.19, 0.24, yellowMat, 0.04, h + 0.05, -0.02, 0.012);
    addBox(g, 0.13, 0.15, 0.22, skyBlueMat, 0.2, h + 0.035, 0.01, 0.012);
    tagInteractive(g, bookBinSpec, interactiveMeshes);
  }

  // 4.3 Reading Rug
  const rugSpec = specById.get('reading-rug')!;
  {
    const cx = (rugSpec.minX + rugSpec.maxX) / 2;
    const cz = (rugSpec.minZ + rugSpec.maxZ) / 2;
    const w = rugSpec.maxX - rugSpec.minX;
    const d = rugSpec.maxZ - rugSpec.minZ;
    const rug = addBox(root, w, rugSpec.topY, d, rugMat, cx, rugSpec.topY / 2, cz, 0.008);
    rug.castShadow = false;
    tagInteractive(rug, rugSpec, interactiveMeshes);
  }

  // Helper for Writing & Block tables
  const buildKindergartenTable = (spec: Classroom3DFurnitureSpec) => {
    const g = new THREE.Group();
    g.name = spec.id;
    const cx = (spec.minX + spec.maxX) / 2;
    const cz = (spec.minZ + spec.maxZ) / 2;
    const w = spec.maxX - spec.minX;
    const d = spec.maxZ - spec.minZ;
    const h = spec.topY;
    g.position.set(cx, 0, cz);
    root.add(g);

    // Rounded tabletop flush at y = topY
    addBox(g, w, 0.075, d, tableTopMat, 0, h - 0.0375, 0, 0.025);
    addBox(g, w - 0.06, 0.045, d - 0.06, tableEdgeMat, 0, h - 0.088, 0, 0.015);
    // 4 chunky round legs
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.042, 0.038, h - 0.08, 12),
          tableEdgeMat,
        );
        leg.position.set(sx * (w / 2 - 0.12), (h - 0.08) / 2, sz * (d / 2 - 0.1));
        leg.castShadow = true;
        leg.receiveShadow = true;
        g.add(leg);
      }
    }
    return { g, h };
  };

  // 4.4 Writing Table + drawing paper + 3 crayons
  const writingSpec = specById.get('writing-table')!;
  {
    const { g, h } = buildKindergartenTable(writingSpec);
    addBox(g, 0.48, 0.01, 0.34, whiteTrimMat, -0.1, h + 0.005, 0, 0.003);
    const crayonMats = [mintMat, yellowMat, coralMat];
    crayonMats.forEach((mat, idx) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 10), mat);
      c.rotation.x = Math.PI / 2;
      c.position.set(0.32 + idx * 0.075, h + 0.016, 0.01);
      c.castShadow = true;
      g.add(c);
    });
    tagInteractive(g, writingSpec, interactiveMeshes);
  }

  // 4.5 Block Table + colorful geometric blocks
  const blockSpec = specById.get('block-table')!;
  {
    const { g, h } = buildKindergartenTable(blockSpec);
    const pyr = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.14, 4), coralMat);
    pyr.position.set(-0.42, h + 0.07, 0);
    pyr.rotation.y = Math.PI / 4;
    pyr.castShadow = true;
    g.add(pyr);

    addBox(g, 0.14, 0.14, 0.14, blueTrimMat, -0.12, h + 0.07, -0.02, 0.018);

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 14), skyBlueMat);
    cyl.position.set(0.18, h + 0.07, 0.02);
    cyl.castShadow = true;
    g.add(cyl);

    const smallCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.11, 14), yellowMat);
    smallCyl.position.set(0.42, h + 0.055, -0.01);
    smallCyl.castShadow = true;
    g.add(smallCyl);

    tagInteractive(g, blockSpec, interactiveMeshes);
  }

  // 4.6 Toy Bin
  const toyBinSpec = specById.get('toy-bin')!;
  {
    const g = new THREE.Group();
    g.name = toyBinSpec.id;
    const cx = (toyBinSpec.minX + toyBinSpec.maxX) / 2;
    const cz = (toyBinSpec.minZ + toyBinSpec.maxZ) / 2;
    const w = toyBinSpec.maxX - toyBinSpec.minX;
    const d = toyBinSpec.maxZ - toyBinSpec.minZ;
    const h = toyBinSpec.topY;
    g.position.set(cx, 0, cz);
    root.add(g);

    addBox(g, w, h - 0.05, d, blueTrimMat, 0, (h - 0.05) / 2, 0, 0.03);
    addBox(g, w + 0.04, 0.07, d + 0.04, yellowMat, 0, h - 0.035, 0, 0.02);
    addBox(g, 0.14, 0.14, 0.14, coralMat, -0.1, h + 0.04, -0.04, 0.015);
    addBox(g, 0.12, 0.16, 0.12, yellowMat, 0.1, h + 0.05, 0.04, 0.015);
    tagInteractive(g, toyBinSpec, interactiveMeshes);
  }

  // 4.7 Diagnostic Repair Station
  let repairLampMesh!: THREE.Mesh;
  const repairSpec = specById.get('diagnostic-repair-station')!;
  {
    const g = new THREE.Group();
    g.name = repairSpec.id;
    const cx = (repairSpec.minX + repairSpec.maxX) / 2;
    const cz = (repairSpec.minZ + repairSpec.maxZ) / 2;
    const w = repairSpec.maxX - repairSpec.minX;
    const d = repairSpec.maxZ - repairSpec.minZ;
    const h = repairSpec.topY;
    g.position.set(cx, 0, cz);
    root.add(g);

    addBox(g, w - 0.06, h - 0.12, d - 0.04, skyBlueMat, 0, (h - 0.12) / 2 + 0.04, 0, 0.03);
    addBox(g, w, 0.08, d, coralMat, 0, h - 0.04, 0, 0.024);
    // Front diagnostic dials & center drawer
    addBox(g, 0.28, 0.18, 0.04, blueTrimMat, 0, 0.18, d / 2 - 0.005, 0.015);
    for (const sx of [-0.42, 0.42]) {
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 14), blueTrimMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(sx, 0.2, d / 2 - 0.005);
      g.add(dial);
    }
    // Wrench & screwdriver props on top
    addBox(g, 0.34, 0.035, 0.06, metalMat, -0.34, h + 0.018, 0.02, 0.01);
    addBox(g, 0.26, 0.03, 0.04, metalMat, 0.34, h + 0.015, -0.02, 0.01);
    addBox(g, 0.12, 0.048, 0.056, yellowMat, 0.46, h + 0.024, -0.02, 0.016);
    // Amber indicator lamp
    repairLampMesh = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), repairLampMat);
    repairLampMesh.position.set(0, h + 0.04, 0);
    g.add(repairLampMesh);

    tagInteractive(g, repairSpec, interactiveMeshes);
  }

  // 4.8 Sync Mail Station
  let syncOrbMesh!: THREE.Mesh;
  const syncSpec = specById.get('sync-mail-station')!;
  {
    const g = new THREE.Group();
    g.name = syncSpec.id;
    const cx = (syncSpec.minX + syncSpec.maxX) / 2;
    const cz = (syncSpec.minZ + syncSpec.maxZ) / 2;
    const w = syncSpec.maxX - syncSpec.minX;
    const d = syncSpec.maxZ - syncSpec.minZ;
    const h = syncSpec.topY;
    g.position.set(cx, 0, cz);
    root.add(g);

    addBox(g, w - 0.04, h - 0.1, d - 0.04, yellowMat, 0, (h - 0.1) / 2 + 0.04, 0, 0.03);
    addBox(g, w, 0.08, d, tableTopMat, 0, h - 0.04, 0, 0.024);
    addBox(g, w, 0.035, d, coralMat, 0, h - 0.085, 0, 0.012);
    // 3 blue mail slots on front & back
    for (const sx of [-0.38, 0, 0.38]) {
      addBox(g, 0.28, 0.18, 0.04, blueTrimMat, sx, 0.19, d / 2 - 0.005, 0.016);
      addBox(g, 0.28, 0.18, 0.04, blueTrimMat, sx, 0.19, -d / 2 + 0.005, 0.016);
    }
    // Glowing cyan sync dome on top
    syncOrbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 14), syncOrbMat);
    syncOrbMesh.position.set(0, h + 0.055, 0);
    g.add(syncOrbMesh);

    tagInteractive(g, syncSpec, interactiveMeshes);
  }

  return {
    root,
    doorLeafPivot,
    syncOrbMesh,
    repairLampMesh,
    interactiveMeshes,
    dispose() {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) m.dispose();
        }
      });
      for (const item of disposables) item.dispose();
    },
  };
}
