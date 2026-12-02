import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

import {
  CLASSROOM_3D_FURNITURE,
  CLASSROOM_3D_ROOM,
  pixelToWorld3D,
  world3DToPixel,
} from '../lib/classroom-3d-layout';
import {
  DEFAULT_SUNLIGHT_CONFIG,
  msUntilNextHour,
  resolveClassroomLighting,
  sanitizeSunlightConfig,
  SUNLIGHT_BOUNDS,
} from '../lib/classroom-3d-sunlight';
import {
  AG_SPRING_X,
  AG_WHEEL_ANGLE,
  AG_X,
  AG_Z,
  createClassroom3DSim,
  RM_GROUNDED,
  RM_PLATFORM_ID,
  RM_X,
  RM_Y,
  RM_Z,
  SIM_AGENT_STRIDE,
  SIM_FIXED_DT,
  SIM_MAX_AGENTS,
} from '../lib/classroom-3d-sim';

// 1. Verify 2D <-> 3D coordinate round-trip precision
for (const sample of [
  { x: 0, y: 0 },
  { x: 256, y: 144 },
  { x: 320, y: 72 },
  { x: 512, y: 288 },
]) {
  const world = pixelToWorld3D(sample.x, sample.y);
  const back = world3DToPixel(world.x, world.z);
  assert.ok(Math.abs(back.x - sample.x) < 1e-6, 'X round-trip drifted');
  assert.ok(Math.abs(back.y - sample.y) < 1e-6, 'Y round-trip drifted');
}

const sim = createClassroom3DSim();
assert.equal(sim.backend, 'ts-typed-array');
assert.ok(sim.arenaBytes > 0 && sim.arenaBytes < 8192);

// 2. Verify roamer wall clamping & jump landing on writing-table (topY = 0.45 m)
sim.resetRoamer(-0.1, -0.18, Math.PI);
sim.setRoamerActive(true);
// Move toward writing table (-Z) and jump onto it
sim.setRoamerInput({ moveX: 0, moveZ: 1, jumpPressed: true, cameraYaw: 0 });
let landedOnWritingTable = false;
const writingTableIndex = CLASSROOM_3D_FURNITURE.findIndex(
  (item) => item.id === 'writing-table',
);
assert.ok(writingTableIndex >= 0);

for (let i = 0; i < 90; i += 1) {
  if (i === 2) {
    sim.setRoamerInput({ moveX: 0, moveZ: 0.7, jumpPressed: false, cameraYaw: 0 });
  }
  if (i === 28) {
    sim.setRoamerInput({ moveX: 0, moveZ: 0, jumpPressed: false, cameraYaw: 0 });
  }
  sim.stepFixed(1);
  if (
    sim.roamer[RM_GROUNDED] > 0.5 &&
    sim.roamer[RM_PLATFORM_ID] === writingTableIndex &&
    Math.abs(sim.roamer[RM_Y] - 0.45) < 0.002
  ) {
    landedOnWritingTable = true;
  }
}
assert.ok(
  landedOnWritingTable,
  `Expected roamer to land on writing-table (y=0.45), ended at (${sim.roamer[RM_X].toFixed(3)}, ${sim.roamer[RM_Y].toFixed(3)}, ${sim.roamer[RM_Z].toFixed(3)}) platform=${sim.roamer[RM_PLATFORM_ID]}`,
);

// 3. Verify solid bookshelf blocks horizontal penetration
sim.resetRoamer(-2.85, -0.5, 0);
sim.setRoamerInput({ moveX: 0, moveZ: 1, jumpPressed: false, cameraYaw: 0 });
for (let i = 0; i < 60; i += 1) sim.stepFixed(1);
assert.ok(
  sim.roamer[RM_Z] >= -0.78 + CLASSROOM_3D_ROOM.roamerRadius - 0.01,
  `Roamer penetrated solid bookshelf: z=${sim.roamer[RM_Z]}`,
);

// 4. Verify 20-agent concurrent benchmark (Gate 3: 1,000 warmup + 10,000 timed steps)
sim.resetRoamer(0.2, 0.8, 0);
for (let i = 0; i < 20; i += 1) {
  const angle = (i / 20) * Math.PI * 2;
  sim.syncAgentSlot(i, true, Math.cos(angle) * 2.5, Math.sin(angle) * 1.1, 0, true);
}

for (let i = 0; i < 1000; i += 1) {
  sim.setRoamerInput({
    moveX: Math.sin(i * 0.03),
    moveZ: Math.cos(i * 0.02),
    jumpPressed: i % 95 === 0,
    cameraYaw: i * 0.005,
  });
  for (let a = 0; a < 20; a += 1) {
    const t = i * SIM_FIXED_DT + a * 0.3;
    sim.syncAgentSlot(a, true, Math.cos(t) * 2.8, 0.3 + Math.sin(t) * 0.9, 0, false);
  }
  sim.stepFixed(1);
}

const t0 = performance.now();
for (let i = 0; i < 10_000; i += 1) {
  sim.setRoamerInput({
    moveX: Math.cos(i * 0.017),
    moveZ: Math.sin(i * 0.013),
    jumpPressed: i % 120 === 0,
    cameraYaw: i * 0.003,
  });
  for (let a = 0; a < 20; a += 1) {
    const t = i * SIM_FIXED_DT + a * 0.25;
    sim.syncAgentSlot(a, true, Math.cos(t) * 2.6, 0.25 + Math.sin(t) * 0.85, 0, false);
  }
  sim.stepFixed(1);
}
const elapsedMs = performance.now() - t0;
const meanStepMs = elapsedMs / 10_000;

// Assert zero NaNs across the entire arena
for (let i = 0; i < sim.agents.length; i += 1) {
  assert.ok(Number.isFinite(sim.agents[i]), `NaN/Inf in agents[${i}]`);
}
for (let i = 0; i < sim.roamer.length; i += 1) {
  assert.ok(Number.isFinite(sim.roamer[i]), `NaN/Inf in roamer[${i}]`);
}

// Assert room bounds respected & wheels spun & springs bounded
assert.ok(sim.roamer[RM_X] >= CLASSROOM_3D_ROOM.floorMinX && sim.roamer[RM_X] <= CLASSROOM_3D_ROOM.floorMaxX);
assert.ok(sim.roamer[RM_Z] >= CLASSROOM_3D_ROOM.backWallZ && sim.roamer[RM_Z] <= CLASSROOM_3D_ROOM.frontEdgeZ);
assert.ok(sim.agents[0 * SIM_AGENT_STRIDE + AG_WHEEL_ANGLE] > 10, 'Expected agent wheels to rotate');
assert.ok(Math.abs(sim.agents[0 * SIM_AGENT_STRIDE + AG_SPRING_X]) <= 0.33, 'Spring exceeded bound');
assert.ok(Number.isFinite(sim.agents[(SIM_MAX_AGENTS - 1) * SIM_AGENT_STRIDE + AG_X]));
assert.ok(Number.isFinite(sim.agents[(SIM_MAX_AGENTS - 1) * SIM_AGENT_STRIDE + AG_Z]));
assert.ok(meanStepMs < 0.05, `Expected mean step < 0.05 ms, got ${meanStepMs.toFixed(4)} ms`);

// 5. Verify 3D sunlight model (auto 24h cycle, custom bounds & 1-hour timer)
const clampedLow = sanitizeSunlightConfig({
  mode: 'custom',
  intensity: -5,
  azimuthDeg: -30,
  elevationDeg: 1,
});
assert.equal(clampedLow.mode, 'custom');
assert.equal(clampedLow.intensity, SUNLIGHT_BOUNDS.intensityMin);
assert.equal(clampedLow.azimuthDeg, 330);
assert.equal(clampedLow.elevationDeg, SUNLIGHT_BOUNDS.elevationMin);

const clampedHigh = sanitizeSunlightConfig({
  mode: 'custom',
  intensity: 99,
  azimuthDeg: 405,
  elevationDeg: 95,
});
assert.equal(clampedHigh.intensity, SUNLIGHT_BOUNDS.intensityMax);
assert.equal(clampedHigh.azimuthDeg, 45);
assert.equal(clampedHigh.elevationDeg, SUNLIGHT_BOUNDS.elevationMax);

for (let h = 0; h < 24; h += 1) {
  const sampleDate = new Date(2026, 11, 2, h, 30, 0);
  const lit = resolveClassroomLighting(DEFAULT_SUNLIGHT_CONFIG, sampleDate);
  assert.equal(lit.hourBucket, h);
  assert.ok(lit.effectiveIntensity >= SUNLIGHT_BOUNDS.intensityMin);
  assert.ok(lit.effectiveIntensity <= SUNLIGHT_BOUNDS.intensityMax);
  for (const coord of [...lit.sunPosition, ...lit.sunDirection]) {
    assert.ok(Number.isFinite(coord), `Non-finite solar coordinate at hour ${h}`);
  }
}
const middayLit = resolveClassroomLighting(
  DEFAULT_SUNLIGHT_CONFIG,
  new Date(2026, 11, 2, 12, 0, 0),
);
const nightLit = resolveClassroomLighting(
  DEFAULT_SUNLIGHT_CONFIG,
  new Date(2026, 11, 2, 23, 0, 0),
);
assert.ok(middayLit.effectiveIntensity > nightLit.effectiveIntensity * 4);
assert.equal(middayLit.indoorLightsActive, false, "Auto indoor lights should be OFF at midday");
assert.equal(middayLit.indoorLampIntensity, 0, "Auto indoor lamp intensity should be 0 at midday");
assert.equal(nightLit.indoorLightsActive, true, "Auto indoor lights should be ON at night");
assert.ok(nightLit.indoorLampIntensity >= 6, "Night indoor lamp should be brightly visible");

const customOff = resolveClassroomLighting({
  ...DEFAULT_SUNLIGHT_CONFIG,
  mode: 'custom',
  intensity: 0.45,
  indoorLightsOn: false,
});
assert.equal(customOff.indoorLightsActive, false);
assert.equal(customOff.indoorLampIntensity, 0);
assert.equal(customOff.indoorCenterLampIntensity, 0);

const customOn = resolveClassroomLighting({
  ...DEFAULT_SUNLIGHT_CONFIG,
  mode: 'custom',
  intensity: 0.45,
  indoorLightsOn: true,
});
assert.equal(customOn.indoorLightsActive, true);
assert.ok(customOn.indoorLampIntensity >= 6);

const nextHourDelay = msUntilNextHour(new Date(2026, 11, 2, 13, 45, 0));
assert.ok(nextHourDelay > 0 && nextHourDelay <= 3_600_000);

console.log(
  `Classroom 3D sim Gate 3 passed (10,000 steps, 20 agents + roamer + 24h sunlight): mean=${meanStepMs.toFixed(4)} ms/step, arena=${sim.arenaBytes} bytes`,
);
