import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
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

function createMaterialLibrary(variant) {
  const isBoy = variant === 'boy';
  const isGirl = variant === 'girl';

  return {
    shell: new THREE.MeshStandardMaterial({
      name: 'Mat_Shell',
      color: 0xf7f7f2,
      roughness: 0.3,
      metalness: 0.04,
    }),
    shellAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_ShellAccent',
      color: 0xdce6f0,
      roughness: 0.4,
      metalness: 0.06,
    }),
    screenFrame: new THREE.MeshStandardMaterial({
      name: 'Mat_ScreenFrame',
      color: 0x101720,
      roughness: 0.22,
      metalness: 0.12,
    }),
    screen: new THREE.MeshStandardMaterial({
      name: 'Mat_Screen',
      color: 0x071019,
      emissive: 0x092434,
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.05,
    }),
    outfitPrimary: new THREE.MeshStandardMaterial({
      name: 'Mat_OutfitPrimary',
      color: 0xf7c948,
      roughness: 0.72,
      metalness: 0.02,
    }),
    outfitAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_OutfitAccent',
      color: 0xde9a1f,
      roughness: 0.68,
      metalness: 0.04,
    }),
    shirt: new THREE.MeshStandardMaterial({
      name: 'Mat_Shirt',
      color: 0x7dc9f4,
      roughness: 0.75,
      metalness: 0.02,
    }),
    mitten: new THREE.MeshStandardMaterial({
      name: 'Mat_Mitten',
      color: 0xf8fafc,
      roughness: 0.55,
      metalness: 0.02,
    }),
    backpack: new THREE.MeshStandardMaterial({
      name: 'Mat_Backpack',
      color: 0xf5be35,
      roughness: 0.68,
      metalness: 0.02,
    }),
    backpackAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_BackpackAccent',
      color: isBoy ? 0x2f7ed8 : isGirl ? 0xe49f22 : 0x3682d6,
      roughness: 0.62,
      metalness: 0.04,
    }),
    accessoryPrimary: new THREE.MeshStandardMaterial({
      name: 'Mat_AccessoryPrimary',
      color: isBoy ? 0x2c79d6 : isGirl ? 0xf0574a : 0x47c8ff,
      roughness: isBoy ? 0.65 : isGirl ? 0.42 : 0.18,
      metalness: 0.04,
      emissive: variant === 'genderless' ? 0x1ba8f0 : 0x000000,
      emissiveIntensity: variant === 'genderless' ? 0.55 : 0,
    }),
    accessoryAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_AccessoryAccent',
      color: isBoy ? 0xf9c846 : isGirl ? 0xffd449 : 0xf2f6fb,
      roughness: 0.45,
      metalness: 0.04,
    }),
    chassis: new THREE.MeshStandardMaterial({
      name: 'Mat_Chassis',
      color: 0xf0f4f8,
      roughness: 0.34,
      metalness: 0.08,
    }),
    chassisAccent: new THREE.MeshStandardMaterial({
      name: 'Mat_ChassisAccent',
      color: 0x3984d4,
      roughness: 0.42,
      metalness: 0.08,
    }),
    tire: new THREE.MeshStandardMaterial({
      name: 'Mat_Tire',
      color: 0x28303a,
      roughness: 0.86,
      metalness: 0.04,
    }),
    wheelHub: new THREE.MeshStandardMaterial({
      name: 'Mat_WheelHub',
      color: variant === 'genderless' ? 0x83c7f5 : 0x3480d4,
      roughness: 0.38,
      metalness: 0.12,
    }),
    wheelCenter: new THREE.MeshStandardMaterial({
      name: 'Mat_WheelCenter',
      color: isBoy ? 0xf9c846 : isGirl ? 0xdbeeff : 0x2e6eb8,
      roughness: 0.35,
      metalness: 0.14,
    }),
    led: new THREE.MeshStandardMaterial({
      name: 'Mat_Led',
      color: 0x56f0ff,
      emissive: 0x2fe2ff,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.05,
    }),
    darkDetail: new THREE.MeshStandardMaterial({
      name: 'Mat_DarkDetail',
      color: 0x1c3148,
      roughness: 0.55,
      metalness: 0.05,
    }),
  };
}

function addMesh(parent, geometry, material, name, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildRetroHead(mats, variant) {
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.395, 0);

  // Main CRT white monitor shell
  addMesh(head, new RoundedBoxGeometry(0.305, 0.235, 0.215, 3, 0.052), mats.shell, 'HeadShell');
  // Subtle CRT rear taper housing
  addMesh(
    head,
    new RoundedBoxGeometry(0.225, 0.168, 0.075, 2, 0.032),
    mats.shell,
    'HeadRearBulge',
    [0, 0.002, -0.095],
  );
  // Subtle rear vent slots
  for (let i = -2; i <= 2; i += 1) {
    addMesh(
      head,
      new THREE.BoxGeometry(0.011, 0.034, 0.012),
      mats.shellAccent,
      `HeadVent_${i + 2}`,
      [i * 0.028, 0.068, -0.128],
    );
  }

  // Left & Right rounded ear-caps
  for (const side of [-1, 1]) {
    const label = side < 0 ? 'R' : 'L';
    addMesh(
      head,
      new THREE.CylinderGeometry(0.044, 0.044, 0.034, 14),
      mats.shell,
      `EarCapBase_${label}`,
      [side * 0.158, -0.004, 0.002],
      [0, 0, Math.PI / 2],
    );
    addMesh(
      head,
      new THREE.CylinderGeometry(0.028, 0.028, 0.038, 12),
      mats.shellAccent,
      `EarCapInner_${label}`,
      [side * 0.16, -0.004, 0.002],
      [0, 0, Math.PI / 2],
    );
  }

  // Recessed dark bezel & dedicated UV-mapped Terminal FaceScreen
  addMesh(
    head,
    new RoundedBoxGeometry(0.232, 0.17, 0.028, 2, 0.026),
    mats.screenFrame,
    'ScreenBezel',
    [0, -0.002, 0.098],
  );
  const screenGeo = new THREE.PlaneGeometry(0.214, 0.152);
  addMesh(head, screenGeo, mats.screen, 'FaceScreen', [0, -0.002, 0.1135]);

  // Head Accessory
  const accessory = new THREE.Group();
  accessory.name = 'HeadAccessory';
  head.add(accessory);

  if (variant === 'boy') {
    const cap = new THREE.Group();
    cap.name = 'Cap';
    cap.position.set(0, 0.106, 0.004);
    accessory.add(cap);

    // Blue back & side crown dome
    addMesh(
      cap,
      new THREE.SphereGeometry(0.118, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      mats.accessoryPrimary,
      'CapCrown',
      [0, -0.006, -0.006],
      [0, 0, 0],
      [1.08, 0.88, 1.06],
    );
    // Yellow front panel shell slightly proud on the front
    addMesh(
      cap,
      new THREE.SphereGeometry(0.119, 18, 12, Math.PI * 0.22, Math.PI * 0.56, 0.08, Math.PI * 0.47),
      mats.accessoryAccent,
      'CapFrontPanel',
      [0, -0.005, -0.003],
      [0, 0, 0],
      [1.09, 0.89, 1.08],
    );
    // Two cute dark-blue front cap dots
    for (const side of [-1, 1]) {
      addMesh(
        cap,
        new THREE.SphereGeometry(0.012, 12, 10),
        mats.darkDetail,
        `CapDot_${side < 0 ? 'R' : 'L'}`,
        [side * 0.036, 0.048, 0.106],
        [0, 0, 0],
        [1, 1, 0.55],
      );
    }
    // Curved yellow visor brim
    addMesh(
      cap,
      new THREE.CylinderGeometry(0.116, 0.124, 0.018, 22, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      mats.accessoryAccent,
      'CapBrim',
      [0, 0.006, 0.072],
      [0.14, 0, 0],
      [1.02, 1, 0.92],
    );
    // Top cap button
    addMesh(
      cap,
      new THREE.SphereGeometry(0.017, 12, 10),
      mats.accessoryPrimary,
      'CapTopButton',
      [0, 0.098, -0.006],
      [0, 0, 0],
      [1, 0.65, 1],
    );
  } else if (variant === 'girl') {
    const flower = new THREE.Group();
    flower.name = 'Flower';
    flower.position.set(0.112, 0.106, 0.056);
    flower.rotation.set(0.24, 0.28, -0.28);
    accessory.add(flower);

    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
      addMesh(
        flower,
        new THREE.SphereGeometry(0.028, 14, 12),
        mats.accessoryPrimary,
        `FlowerPetal_${i}`,
        [Math.cos(a) * 0.034, Math.sin(a) * 0.034, 0],
        [0, 0, a],
        [1.15, 0.95, 0.52],
      );
    }
    addMesh(
      flower,
      new THREE.SphereGeometry(0.022, 14, 12),
      mats.accessoryAccent,
      'FlowerCenter',
      [0, 0, 0.01],
      [0, 0, 0],
      [1, 1, 0.62],
    );
  } else {
    const antennaPivot = new THREE.Group();
    antennaPivot.name = 'AntennaPivot';
    antennaPivot.position.set(0, 0.114, 0);
    accessory.add(antennaPivot);

    addMesh(
      antennaPivot,
      new THREE.CylinderGeometry(0.022, 0.03, 0.018, 14),
      mats.shellAccent,
      'AntennaBase',
      [0, 0.009, 0],
    );
    addMesh(
      antennaPivot,
      new THREE.CylinderGeometry(0.0085, 0.01, 0.068, 12),
      mats.accessoryAccent,
      'AntennaStem',
      [0, 0.048, 0],
    );
    const orb = addMesh(
      antennaPivot,
      new THREE.SphereGeometry(0.036, 18, 14),
      mats.accessoryPrimary,
      'AntennaTip',
      [0, 0.096, 0],
    );
    orb.castShadow = false;
  }

  return head;
}

function buildArmsAndBackpack(torso, mats) {
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.name = side < 0 ? 'Arm_R' : 'Arm_L';
    arm.position.set(side * 0.118, 0.088, 0.005);
    arm.rotation.z = side * 0.42;
    torso.add(arm);

    addMesh(
      arm,
      new THREE.CapsuleGeometry(0.028, 0.045, 6, 12),
      mats.shirt,
      `Sleeve_${side < 0 ? 'R' : 'L'}`,
      [0, -0.028, 0],
    );
    addMesh(
      arm,
      new THREE.SphereGeometry(0.033, 14, 12),
      mats.mitten,
      `Mitten_${side < 0 ? 'R' : 'L'}`,
      [0, -0.068, 0.004],
      [0, 0, 0],
      [0.95, 1.05, 0.95],
    );
  }

  const backpack = new THREE.Group();
  backpack.name = 'Backpack';
  backpack.position.set(0, 0.045, -0.106);
  torso.add(backpack);

  addMesh(
    backpack,
    new RoundedBoxGeometry(0.142, 0.135, 0.072, 4, 0.024),
    mats.backpack,
    'BackpackBody',
  );
  addMesh(
    backpack,
    new RoundedBoxGeometry(0.136, 0.052, 0.076, 3, 0.018),
    mats.backpack,
    'BackpackFlap',
    [0, 0.042, -0.003],
  );
  addMesh(
    backpack,
    new RoundedBoxGeometry(0.084, 0.048, 0.026, 3, 0.01),
    mats.backpackAccent,
    'BackpackPocket',
    [0, -0.022, -0.036],
  );
  addMesh(
    backpack,
    new THREE.TorusGeometry(0.018, 0.0055, 8, 16, Math.PI),
    mats.outfitAccent,
    'BackpackLoop',
    [0, 0.068, 0],
  );
}

function buildTorso(mats, variant) {
  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.set(0, 0.155, 0);

  // Sky-blue neck & upper undershirt collar
  addMesh(
    torso,
    new THREE.CylinderGeometry(0.072, 0.095, 0.048, 18),
    mats.shirt,
    'NeckShirt',
    [0, 0.106, 0],
  );

  if (variant === 'boy') {
    // Plump yellow overalls body
    const points = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.092, 0.004),
      new THREE.Vector2(0.114, 0.036),
      new THREE.Vector2(0.112, 0.088),
      new THREE.Vector2(0.096, 0.112),
      new THREE.Vector2(0.001, 0.115),
    ];
    addMesh(torso, new THREE.LatheGeometry(points, 22), mats.outfitPrimary, 'OverallsBody', [0, -0.015, 0]);
    // Front pocket
    addMesh(
      torso,
      new RoundedBoxGeometry(0.096, 0.058, 0.022, 3, 0.01),
      mats.outfitAccent,
      'OverallsPocket',
      [0, 0.038, 0.105],
    );
    // Two shoulder buttons
    for (const side of [-1, 1]) {
      addMesh(
        torso,
        new THREE.CylinderGeometry(0.015, 0.015, 0.014, 14),
        mats.outfitAccent,
        `OverallsButton_${side < 0 ? 'R' : 'L'}`,
        [side * 0.055, 0.092, 0.092],
        [Math.PI / 2, 0, 0],
      );
      addMesh(
        torso,
        new RoundedBoxGeometry(0.024, 0.056, 0.145, 2, 0.008),
        mats.outfitPrimary,
        `OverallsStrap_${side < 0 ? 'R' : 'L'}`,
        [side * 0.056, 0.102, 0],
      );
    }
  } else if (variant === 'girl') {
    // Flared A-line pinafore dress
    const dressPts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.145, 0.005),
      new THREE.Vector2(0.132, 0.032),
      new THREE.Vector2(0.108, 0.082),
      new THREE.Vector2(0.092, 0.112),
      new THREE.Vector2(0.001, 0.116),
    ];
    addMesh(torso, new THREE.LatheGeometry(dressPts, 24), mats.outfitPrimary, 'DressSkirt', [0, -0.02, 0]);

    // White Peter-Pan collar lobes
    for (const side of [-1, 1]) {
      addMesh(
        torso,
        new THREE.SphereGeometry(0.034, 14, 10),
        mats.shell,
        `CollarLobe_${side < 0 ? 'R' : 'L'}`,
        [side * 0.036, 0.108, 0.072],
        [0.2, side * 0.25, 0],
        [1.15, 0.45, 0.9],
      );
    }
    // Two cute front buttons
    for (const side of [-1, 1]) {
      addMesh(
        torso,
        new THREE.CylinderGeometry(0.014, 0.014, 0.014, 14),
        mats.outfitAccent,
        `DressButton_${side < 0 ? 'R' : 'L'}`,
        [side * 0.045, 0.078, 0.095],
        [Math.PI / 2 - 0.18, 0, 0],
      );
    }
  } else {
    // Genderless yellow vest with 2 blue buttons & pockets
    const vestPts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.094, 0.004),
      new THREE.Vector2(0.112, 0.044),
      new THREE.Vector2(0.108, 0.092),
      new THREE.Vector2(0.092, 0.114),
      new THREE.Vector2(0.001, 0.116),
    ];
    addMesh(torso, new THREE.LatheGeometry(vestPts, 22), mats.outfitPrimary, 'VestBody', [0, -0.014, 0]);
    for (let i = 0; i < 2; i += 1) {
      addMesh(
        torso,
        new THREE.SphereGeometry(0.014, 12, 10),
        mats.chassisAccent,
        `VestButton_${i}`,
        [0, 0.068 - i * 0.036, 0.108],
        [0, 0, 0],
        [1, 1, 0.55],
      );
    }
    for (const side of [-1, 1]) {
      addMesh(
        torso,
        new RoundedBoxGeometry(0.042, 0.036, 0.018, 2, 0.008),
        mats.outfitAccent,
        `VestPocket_${side < 0 ? 'R' : 'L'}`,
        [side * 0.056, 0.02, 0.098],
        [0, side * 0.35, 0],
      );
    }
  }

  buildArmsAndBackpack(torso, mats);
  return torso;
}

function buildWheelMesh(mats, radius, width, name) {
  const wheel = new THREE.Group();
  wheel.name = name;

  addMesh(
    wheel,
    new THREE.CylinderGeometry(radius, radius, width, 22),
    mats.tire,
    `${name}_Tire`,
    [0, 0, 0],
    [0, 0, Math.PI / 2],
  );
  addMesh(
    wheel,
    new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width + 0.006, 18),
    mats.wheelHub,
    `${name}_Hub`,
    [0, 0, 0],
    [0, 0, Math.PI / 2],
  );
  addMesh(
    wheel,
    new THREE.CylinderGeometry(radius * 0.34, radius * 0.34, width + 0.012, 16),
    mats.wheelCenter,
    `${name}_Center`,
    [0, 0, 0],
    [0, 0, Math.PI / 2],
  );
  // Subtle lug spoke so rotation reads clearly when moving
  addMesh(
    wheel,
    new RoundedBoxGeometry(width + 0.014, radius * 0.42, 0.012, 2, 0.004),
    mats.shellAccent,
    `${name}_Spoke`,
    [0, radius * 0.25, 0],
  );

  return wheel;
}

function buildChassis(mats, variant) {
  const chassis = new THREE.Group();
  chassis.name = 'Chassis';

  if (variant === 'boy') {
    // Sleek pill-shaped white/blue wheelbase
    addMesh(
      chassis,
      new RoundedBoxGeometry(0.215, 0.095, 0.165, 4, 0.036),
      mats.chassis,
      'ChassisHull',
      [0, 0.088, 0],
    );
    addMesh(
      chassis,
      new RoundedBoxGeometry(0.18, 0.022, 0.145, 3, 0.01),
      mats.chassisAccent,
      'ChassisTopTrim',
      [0, 0.134, 0],
    );
    // Glowing cyan front LED bar
    addMesh(
      chassis,
      new RoundedBoxGeometry(0.068, 0.018, 0.016, 2, 0.007),
      mats.led,
      'ChassisLedBar',
      [0, 0.096, 0.082],
    );

    const wheelRadius = 0.072;
    const leftWheel = buildWheelMesh(mats, wheelRadius, 0.052, 'Wheel_L');
    leftWheel.position.set(0.136, wheelRadius, 0);
    chassis.add(leftWheel);

    const rightWheel = buildWheelMesh(mats, wheelRadius, 0.052, 'Wheel_R');
    rightWheel.position.set(-0.136, wheelRadius, 0);
    chassis.add(rightWheel);

    const caster = buildWheelMesh(mats, 0.028, 0.024, 'Caster');
    caster.position.set(0, 0.028, 0.072);
    chassis.add(caster);
  } else if (variant === 'girl') {
    // Rounded skirt wheel-guard dome chassis
    addMesh(
      chassis,
      new THREE.CylinderGeometry(0.122, 0.134, 0.09, 24),
      mats.chassis,
      'ChassisSkirtHull',
      [0, 0.082, 0],
    );
    addMesh(
      chassis,
      new THREE.CylinderGeometry(0.126, 0.136, 0.036, 24),
      mats.chassisAccent,
      'ChassisBumper',
      [0, 0.052, 0],
    );
    // Glowing cyan LED dot on front bumper
    addMesh(
      chassis,
      new THREE.SphereGeometry(0.014, 12, 10),
      mats.led,
      'ChassisLedDot',
      [0, 0.06, 0.128],
      [0, 0, 0],
      [1.3, 0.85, 0.6],
    );

    const wheelRadius = 0.052;
    const leftWheel = buildWheelMesh(mats, wheelRadius, 0.044, 'Wheel_L');
    leftWheel.position.set(0.118, wheelRadius, 0);
    chassis.add(leftWheel);

    const rightWheel = buildWheelMesh(mats, wheelRadius, 0.044, 'Wheel_R');
    rightWheel.position.set(-0.118, wheelRadius, 0);
    chassis.add(rightWheel);

    const caster = buildWheelMesh(mats, 0.026, 0.022, 'Caster');
    caster.position.set(0, 0.026, 0.084);
    chassis.add(caster);
  } else {
    // Genderless triangular 3-wheel sleek chassis
    addMesh(
      chassis,
      new THREE.CylinderGeometry(0.116, 0.128, 0.086, 20),
      mats.chassis,
      'ChassisCore',
      [0, 0.084, 0],
    );
    addMesh(
      chassis,
      new THREE.CylinderGeometry(0.12, 0.134, 0.034, 20),
      mats.chassisAccent,
      'ChassisAccentBand',
      [0, 0.054, 0],
    );
    // Glowing circular core badge on front
    addMesh(
      chassis,
      new THREE.CylinderGeometry(0.024, 0.024, 0.014, 16),
      mats.chassisAccent,
      'ChassisBadgeRing',
      [0, 0.084, 0.116],
      [Math.PI / 2, 0, 0],
    );
    addMesh(
      chassis,
      new THREE.CylinderGeometry(0.016, 0.016, 0.018, 16),
      mats.led,
      'ChassisBadgeLed',
      [0, 0.084, 0.119],
      [Math.PI / 2, 0, 0],
    );

    const wheelRadius = 0.058;
    const leftWheel = buildWheelMesh(mats, wheelRadius, 0.044, 'Wheel_L');
    leftWheel.position.set(0.128, wheelRadius, -0.024);
    chassis.add(leftWheel);

    const rightWheel = buildWheelMesh(mats, wheelRadius, 0.044, 'Wheel_R');
    rightWheel.position.set(-0.128, wheelRadius, -0.024);
    chassis.add(rightWheel);

    const caster = buildWheelMesh(mats, 0.03, 0.024, 'Caster');
    caster.position.set(0, 0.03, 0.094);
    chassis.add(caster);
  }

  return chassis;
}

function buildCharacterScene(variant) {
  const scene = new THREE.Scene();
  scene.name = `Character_${variant}`;

  const root = new THREE.Group();
  root.name = 'Root';
  scene.add(root);

  const mats = createMaterialLibrary(variant);
  const chassis = buildChassis(mats, variant);
  const torso = buildTorso(mats, variant);
  const head = buildRetroHead(mats, variant);

  root.add(chassis);
  root.add(torso);
  root.add(head);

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

  // 1. Floor alignment & metric height checks
  assert.ok(
    Math.abs(box.min.y) <= 0.002,
    `${variant}: wheel bottom must sit at y=0, got ${box.min.y.toFixed(4)}`,
  );
  assert.ok(
    size.y >= 0.50 && size.y <= 0.72,
    `${variant}: expected real-world height 0.50..0.72 m, got ${size.y.toFixed(3)} m`,
  );

  // 2. NaN & positive determinant parity (+Y up, +Z front, zero mirror flip)
  let meshCount = 0;
  let triCount = 0;
  root.traverse((obj) => {
    const det = obj.matrixWorld.determinant();
    assert.ok(
      det > 0,
      `${variant}: negative or zero determinant (${det}) on node ${obj.name}`,
    );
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

  // 3. Required named pivots & FaceScreen +Z normal check
  for (const required of ['Chassis', 'Torso', 'Head', 'FaceScreen', 'Arm_L', 'Arm_R', 'Backpack', 'Wheel_L', 'Wheel_R', 'Caster']) {
    assert.ok(root.getObjectByName(required), `${variant}: missing required pivot/mesh ${required}`);
  }
  const faceScreen = root.getObjectByName('FaceScreen');
  const faceWorldPos = new THREE.Vector3();
  faceScreen.getWorldPosition(faceWorldPos);
  assert.ok(faceWorldPos.z > 0.08, `${variant}: FaceScreen must face +Z, got z=${faceWorldPos.z.toFixed(3)}`);

  // 4. Pose clearance sweep (ensure arms clear head across writing/executing/syncing)
  const headObj = root.getObjectByName('Head');
  const armL = root.getObjectByName('Arm_L');
  const headBox = new THREE.Box3().setFromObject(headObj);
  const origRotX = armL.rotation.x;
  for (const pitch of [-0.55, -0.35, 0, 0.25]) {
    armL.rotation.x = pitch;
    root.updateMatrixWorld(true);
    const armBox = new THREE.Box3().setFromObject(armL);
    const verticalOverlap = Math.min(armBox.max.y, headBox.max.y) - Math.max(armBox.min.y, headBox.min.y);
    assert.ok(
      verticalOverlap < 0.03,
      `${variant}: Arm_L intruded into Head at pitch=${pitch} (overlap=${verticalOverlap.toFixed(3)} m)`,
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
        if (result instanceof ArrayBuffer) {
          resolve(Buffer.from(result));
        } else {
          reject(new Error('GLTFExporter did not return binary ArrayBuffer'));
        }
      },
      (error) => reject(error),
      { binary: true, onlyVisible: true, embedImages: false },
    );
  });
}

async function main() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const variants = ['boy', 'girl', 'genderless'];
  const summary = [];

  for (const variant of variants) {
    const { scene, root } = buildCharacterScene(variant);
    const stats = verifyCharacterGate2(variant, root);
    const glbBuffer = await exportGlb(scene);
    assert.ok(
      glbBuffer.byteLength < 2 * 1024 * 1024,
      `${variant}.glb exceeds 2 MB budget (${glbBuffer.byteLength} bytes)`,
    );
    const outPath = path.join(OUTPUT_DIR, `${variant}.glb`);
    await fs.writeFile(outPath, glbBuffer);
    summary.push({
      variant,
      file: path.relative(REPO_ROOT, outPath),
      kb: Number((glbBuffer.byteLength / 1024).toFixed(1)),
      ...stats,
    });
  }

  for (const row of summary) {
    console.log(
      `[GLB] ${row.variant}: ${row.kb} KB | ${row.widthM}x${row.heightM}x${row.depthM} m | ${row.meshCount} meshes, ${row.triCount} tris -> ${row.file}`,
    );
  }
  console.log('BUILD_OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
