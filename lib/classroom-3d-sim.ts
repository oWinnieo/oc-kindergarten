import {
  CLASSROOM_3D_FURNITURE,
  CLASSROOM_3D_ROOM,
  type ColliderKind,
} from './classroom-3d-layout';

/**
 * Stage 3 deterministic 60 Hz zero-allocation physics & spring kernel.
 *
 * Uses a single static pre-allocated Float32Array arena matching the WASM ABI
 * documented in docs/3d-pipeline/zig-wasm-migration-memo.md so a future Zig
 * wasm32-freestanding + simd128 module can drop in without changing callers.
 */
export const SIM_FIXED_DT = 1 / 60;
export const SIM_MAX_AGENTS = 24;
export const SIM_AGENT_STRIDE = 16;
export const SIM_ROAMER_STRIDE = 16;
export const SIM_MAX_COLLIDERS = 16;
export const SIM_COLLIDER_STRIDE = 8;

// Agent slot offsets
export const AG_ACTIVE = 0;
export const AG_X = 1;
export const AG_Y = 2;
export const AG_Z = 3;
export const AG_VX = 4;
export const AG_VZ = 5;
export const AG_YAW = 6;
export const AG_TARGET_X = 7;
export const AG_TARGET_Z = 8;
export const AG_WHEEL_ANGLE = 9;
export const AG_PITCH_TILT = 10;
export const AG_ROLL_TILT = 11;
export const AG_SPRING_X = 12;
export const AG_SPRING_Z = 13;
export const AG_SPRING_VX = 14;
export const AG_SPRING_VZ = 15;

// Roamer slot offsets
export const RM_ACTIVE = 0;
export const RM_X = 1;
export const RM_Y = 2;
export const RM_Z = 3;
export const RM_VX = 4;
export const RM_VY = 5;
export const RM_VZ = 6;
export const RM_YAW = 7;
export const RM_WHEEL_ANGLE = 8;
export const RM_SQUASH = 9;
export const RM_COYOTE = 10;
export const RM_GROUNDED = 11;
export const RM_PLATFORM_ID = 12;
export const RM_PITCH_TILT = 13;
export const RM_SPRING_X = 14;
export const RM_SPRING_Z = 15;

// Collider slot offsets
export const COL_KIND = 0; // 0 = solid, 1 = jumpable, 2 = floor_detail
export const COL_MIN_X = 1;
export const COL_MAX_X = 2;
export const COL_MIN_Z = 3;
export const COL_MAX_Z = 4;
export const COL_TOP_Y = 5;
export const COL_ACTIVE = 6;

const KIND_TO_CODE: Record<ColliderKind, number> = {
  solid: 0,
  jumpable: 1,
  floor_detail: 2,
};

const ROAMER_SPEED = 2.05;
const ROAMER_ACCEL = 15.0;
const ROAMER_GRAVITY = 12.6;
const ROAMER_JUMP_VEL = 4.65; // max jump apex ~ 0.85 m, clears all 0.48 m tables
const ROAMER_COYOTE_TIME = 0.11;
const WHEEL_RADIUS_AVG = 0.062;
const AGENT_SPRING_K = 48.0;
const AGENT_SPRING_DAMP = 6.2;

export interface RoamerInputState {
  moveX: number; // -1..1 (A/D)
  moveZ: number; // -1..1 (W/S, forward = +1)
  jumpPressed: boolean;
  cameraYaw: number;
}

export interface Classroom3DSimKernel {
  readonly backend: 'ts-typed-array' | 'zig-wasm';
  readonly arenaBytes: number;
  readonly agents: Float32Array;
  readonly roamer: Float32Array;
  readonly colliders: Float32Array;
  readonly colliderCount: number;
  resetRoamer(x: number, z: number, yaw?: number): void;
  setRoamerActive(active: boolean): void;
  setRoamerInput(input: RoamerInputState): void;
  syncAgentSlot(
    slot: number,
    active: boolean,
    targetX: number,
    targetZ: number,
    desiredYaw: number,
    snapImmediately: boolean,
  ): void;
  step(deltaSeconds: number): number;
  stepFixed(substeps: number): void;
}

function wrapAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function createClassroom3DSim(): Classroom3DSimKernel {
  const totalFloats =
    SIM_MAX_AGENTS * SIM_AGENT_STRIDE +
    SIM_ROAMER_STRIDE +
    SIM_MAX_COLLIDERS * SIM_COLLIDER_STRIDE;
  const buffer = new ArrayBuffer(totalFloats * Float32Array.BYTES_PER_ELEMENT);

  let byteOffset = 0;
  const agents = new Float32Array(
    buffer,
    byteOffset,
    SIM_MAX_AGENTS * SIM_AGENT_STRIDE,
  );
  byteOffset += agents.byteLength;

  const roamer = new Float32Array(buffer, byteOffset, SIM_ROAMER_STRIDE);
  byteOffset += roamer.byteLength;

  const colliders = new Float32Array(
    buffer,
    byteOffset,
    SIM_MAX_COLLIDERS * SIM_COLLIDER_STRIDE,
  );

  // Populate static classroom furniture colliders
  const colliderCount = Math.min(
    SIM_MAX_COLLIDERS,
    CLASSROOM_3D_FURNITURE.length,
  );
  for (let i = 0; i < colliderCount; i += 1) {
    const item = CLASSROOM_3D_FURNITURE[i];
    const base = i * SIM_COLLIDER_STRIDE;
    colliders[base + COL_KIND] = KIND_TO_CODE[item.colliderKind];
    colliders[base + COL_MIN_X] = item.minX;
    colliders[base + COL_MAX_X] = item.maxX;
    colliders[base + COL_MIN_Z] = item.minZ;
    colliders[base + COL_MAX_Z] = item.maxZ;
    colliders[base + COL_TOP_Y] = item.topY;
    colliders[base + COL_ACTIVE] = 1;
  }

  // Roamer input registers (zero allocation)
  let inputMoveX = 0;
  let inputMoveZ = 0;
  let inputJumpQueued = 0;
  let inputCamYaw = 0;
  let roamerSpringVx = 0;
  let roamerSpringVz = 0;
  let accumulator = 0;

  const minRoomX = CLASSROOM_3D_ROOM.floorMinX + CLASSROOM_3D_ROOM.roamerRadius;
  const maxRoomX = CLASSROOM_3D_ROOM.floorMaxX - CLASSROOM_3D_ROOM.roamerRadius;
  const minRoomZ = CLASSROOM_3D_ROOM.backWallZ + CLASSROOM_3D_ROOM.roamerRadius;
  const maxRoomZ = CLASSROOM_3D_ROOM.frontEdgeZ - CLASSROOM_3D_ROOM.roamerRadius;

  const resetRoamer = (x: number, z: number, yaw = 0) => {
    roamer.fill(0);
    roamer[RM_ACTIVE] = 1;
    roamer[RM_X] = clamp(x, minRoomX, maxRoomX);
    roamer[RM_Y] = 0;
    roamer[RM_Z] = clamp(z, minRoomZ, maxRoomZ);
    roamer[RM_YAW] = yaw;
    roamer[RM_GROUNDED] = 1;
    roamer[RM_PLATFORM_ID] = -1;
    roamerSpringVx = 0;
    roamerSpringVz = 0;
    inputJumpQueued = 0;
  };

  resetRoamer(0, 0.45, 0);
  roamer[RM_ACTIVE] = 0;

  const stepRoamerOne = () => {
    if (roamer[RM_ACTIVE] < 0.5) return;

    const dt = SIM_FIXED_DT;
    let x = roamer[RM_X];
    let y = roamer[RM_Y];
    let z = roamer[RM_Z];
    let vx = roamer[RM_VX];
    let vy = roamer[RM_VY];
    let vz = roamer[RM_VZ];
    let yaw = roamer[RM_YAW];
    const prevVx = vx;
    const prevVz = vz;

    // Camera-relative steering in XZ plane
    const len = Math.hypot(inputMoveX, inputMoveZ);
    const nx = len > 1e-4 ? inputMoveX / Math.max(1, len) : 0;
    const nz = len > 1e-4 ? inputMoveZ / Math.max(1, len) : 0;

    // Forward vector from cameraYaw: (-sin(camYaw), -cos(camYaw)), right: (cos(camYaw), -sin(camYaw))
    const sinY = Math.sin(inputCamYaw);
    const cosY = Math.cos(inputCamYaw);
    const wishX = nx * cosY - nz * sinY;
    const wishZ = -nx * sinY - nz * cosY;

    const targetVx = wishX * ROAMER_SPEED;
    const targetVz = wishZ * ROAMER_SPEED;
    const blend = Math.min(1, ROAMER_ACCEL * dt);
    vx += (targetVx - vx) * blend;
    vz += (targetVz - vz) * blend;

    const horizSpeed = Math.hypot(vx, vz);
    if (horizSpeed > 0.06) {
      const targetYaw = Math.atan2(vx, vz);
      yaw += wrapAngleDelta(targetYaw - yaw) * Math.min(1, 14.0 * dt);
    }

    // Coyote timer & jump trigger
    let coyote = roamer[RM_COYOTE];
    if (roamer[RM_GROUNDED] > 0.5) {
      coyote = ROAMER_COYOTE_TIME;
    } else if (coyote > 0) {
      coyote = Math.max(0, coyote - dt);
    }

    if (inputJumpQueued > 0 && coyote > 0) {
      vy = ROAMER_JUMP_VEL;
      roamer[RM_GROUNDED] = 0;
      coyote = 0;
      roamer[RM_SQUASH] = -0.22; // upward stretch
      inputJumpQueued = 0;
    } else if (inputJumpQueued > 0) {
      inputJumpQueued = Math.max(0, inputJumpQueued - 1);
    }

    const prevY = y;
    vy -= ROAMER_GRAVITY * dt;
    x += vx * dt;
    z += vz * dt;
    y += vy * dt;

    // Room bounds clamping
    if (x < minRoomX) {
      x = minRoomX;
      if (vx < 0) vx = 0;
    } else if (x > maxRoomX) {
      x = maxRoomX;
      if (vx > 0) vx = 0;
    }
    if (z < minRoomZ) {
      z = minRoomZ;
      if (vz < 0) vz = 0;
    } else if (z > maxRoomZ) {
      z = maxRoomZ;
      if (vz > 0) vz = 0;
    }

    // Resolve furniture colliders (SOLID_OBSTACLE, JUMPABLE_PLATFORM, FLOOR_DETAIL)
    const r = CLASSROOM_3D_ROOM.roamerRadius;
    let supportY = 0;
    let supportId = -1;

    for (let i = 0; i < colliderCount; i += 1) {
      const base = i * SIM_COLLIDER_STRIDE;
      if (colliders[base + COL_ACTIVE] < 0.5) continue;

      const kind = colliders[base + COL_KIND];
      const minX = colliders[base + COL_MIN_X];
      const maxX = colliders[base + COL_MAX_X];
      const minZ = colliders[base + COL_MIN_Z];
      const maxZ = colliders[base + COL_MAX_Z];
      const topY = colliders[base + COL_TOP_Y];

      const closestX = clamp(x, minX, maxX);
      const closestZ = clamp(z, minZ, maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (kind === 2) {
        // FLOOR_DETAIL (rug): slight elevation only when center inside footprint
        if (x >= minX && x <= maxX && z >= minZ && z <= maxZ && topY > supportY) {
          supportY = topY;
          supportId = i;
        }
        continue;
      }

      if (distSq >= r * r) continue;

      if (kind === 1) {
        // JUMPABLE_PLATFORM: land on top if falling onto/above surface, else push horizontally
        const landingTolerance = 0.08;
        if (prevY >= topY - landingTolerance && vy <= 0.15) {
          if (topY > supportY) {
            supportY = topY;
            supportId = i;
          }
          continue;
        }
        if (y >= topY - 0.04) {
          if (topY > supportY) {
            supportY = topY;
            supportId = i;
          }
          continue;
        }
      }

      // Horizontal push-out for solid obstacle or side of jumpable furniture
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = r - dist;
        const px = dx / dist;
        const pz = dz / dist;
        x += px * push;
        z += pz * push;
        const vn = vx * px + vz * pz;
        if (vn < 0) {
          vx -= vn * px;
          vz -= vn * pz;
        }
      } else {
        // Center is strictly inside AABB; push out along shortest axis
        const penLeft = Math.abs(x - minX);
        const penRight = Math.abs(maxX - x);
        const penBack = Math.abs(z - minZ);
        const penFront = Math.abs(maxZ - z);
        const minPen = Math.min(penLeft, penRight, penBack, penFront);
        if (minPen === penLeft) {
          x = minX - r;
          vx = Math.min(0, vx);
        } else if (minPen === penRight) {
          x = maxX + r;
          vx = Math.max(0, vx);
        } else if (minPen === penBack) {
          z = minZ - r;
          vz = Math.min(0, vz);
        } else {
          z = maxZ + r;
          vz = Math.max(0, vz);
        }
      }
    }

    // Re-clamp inside room walls after push-out
    x = clamp(x, minRoomX, maxRoomX);
    z = clamp(z, minRoomZ, maxRoomZ);

    // Ground/platform landing
    let grounded = 0;
    if (y <= supportY) {
      if (roamer[RM_GROUNDED] < 0.5 && vy < -1.0) {
        roamer[RM_SQUASH] = clamp(-vy * 0.055, 0.08, 0.28);
      }
      y = supportY;
      vy = 0;
      grounded = 1;
    }

    // Decay landing squash/stretch spring
    roamer[RM_SQUASH] *= Math.exp(-12.0 * dt);

    // Wheel rotation & pitch tilt from longitudinal acceleration
    const ax = (vx - prevVx) / dt;
    const az = (vz - prevVz) / dt;
    const forwardAccel = ax * Math.sin(yaw) + az * Math.cos(yaw);
    const targetPitch = clamp(-forwardAccel * 0.018, -0.16, 0.16);
    roamer[RM_PITCH_TILT] += (targetPitch - roamer[RM_PITCH_TILT]) * Math.min(1, 10 * dt);

    // Secondary spring (antenna/cap wobble)
    let spX = roamer[RM_SPRING_X];
    let spZ = roamer[RM_SPRING_Z];
    roamerSpringVx += (-AGENT_SPRING_K * spX - AGENT_SPRING_DAMP * roamerSpringVx - ax * 0.055) * dt;
    roamerSpringVz += (-AGENT_SPRING_K * spZ - AGENT_SPRING_DAMP * roamerSpringVz - az * 0.055) * dt;
    spX = clamp(spX + roamerSpringVx * dt, -0.35, 0.35);
    spZ = clamp(spZ + roamerSpringVz * dt, -0.35, 0.35);

    roamer[RM_X] = x;
    roamer[RM_Y] = y;
    roamer[RM_Z] = z;
    roamer[RM_VX] = vx;
    roamer[RM_VY] = vy;
    roamer[RM_VZ] = vz;
    roamer[RM_YAW] = yaw;
    roamer[RM_WHEEL_ANGLE] += (horizSpeed * dt) / WHEEL_RADIUS_AVG;
    roamer[RM_COYOTE] = coyote;
    roamer[RM_GROUNDED] = grounded;
    roamer[RM_PLATFORM_ID] = grounded ? supportId : -1;
    roamer[RM_SPRING_X] = spX;
    roamer[RM_SPRING_Z] = spZ;
  };

  const stepAgentsOne = () => {
    const dt = SIM_FIXED_DT;
    const followRate = 11.5;

    for (let i = 0; i < SIM_MAX_AGENTS; i += 1) {
      const base = i * SIM_AGENT_STRIDE;
      if (agents[base + AG_ACTIVE] < 0.5) continue;

      const x = agents[base + AG_X];
      const z = agents[base + AG_Z];
      const tx = agents[base + AG_TARGET_X];
      const tz = agents[base + AG_TARGET_Z];
      const prevVx = agents[base + AG_VX];
      const prevVz = agents[base + AG_VZ];

      const dx = tx - x;
      const dz = tz - z;
      const vx = dx * followRate;
      const vz = dz * followRate;
      const nextX = x + vx * dt;
      const nextZ = z + vz * dt;

      const speed = Math.hypot(vx, vz);
      let yaw = agents[base + AG_YAW];
      if (speed > 0.05) {
        const moveYaw = Math.atan2(vx, vz);
        yaw += wrapAngleDelta(moveYaw - yaw) * Math.min(1, 12.0 * dt);
      }

      // Rug elevation if standing on reading rug
      const onRug =
        nextX >= -3.52 && nextX <= -1.02 && nextZ >= -0.26 && nextZ <= 1.24;
      const targetY = onRug ? 0.018 : 0;
      const nextY = agents[base + AG_Y] + (targetY - agents[base + AG_Y]) * Math.min(1, 15 * dt);

      const ax = (vx - prevVx) / dt;
      const az = (vz - prevVz) / dt;
      const forwardAccel = ax * Math.sin(yaw) + az * Math.cos(yaw);
      const lateralAccel = ax * Math.cos(yaw) - az * Math.sin(yaw);

      const targetPitch = clamp(-forwardAccel * 0.012, -0.14, 0.14);
      const targetRoll = clamp(lateralAccel * 0.01, -0.12, 0.12);

      let spX = agents[base + AG_SPRING_X];
      let spZ = agents[base + AG_SPRING_Z];
      let spVx = agents[base + AG_SPRING_VX];
      let spVz = agents[base + AG_SPRING_VZ];

      spVx += (-AGENT_SPRING_K * spX - AGENT_SPRING_DAMP * spVx - ax * 0.045) * dt;
      spVz += (-AGENT_SPRING_K * spZ - AGENT_SPRING_DAMP * spVz - az * 0.045) * dt;
      spX = clamp(spX + spVx * dt, -0.32, 0.32);
      spZ = clamp(spZ + spVz * dt, -0.32, 0.32);

      agents[base + AG_X] = nextX;
      agents[base + AG_Y] = nextY;
      agents[base + AG_Z] = nextZ;
      agents[base + AG_VX] = vx;
      agents[base + AG_VZ] = vz;
      agents[base + AG_YAW] = yaw;
      agents[base + AG_WHEEL_ANGLE] += (speed * dt) / WHEEL_RADIUS_AVG;
      agents[base + AG_PITCH_TILT] +=
        (targetPitch - agents[base + AG_PITCH_TILT]) * Math.min(1, 10 * dt);
      agents[base + AG_ROLL_TILT] +=
        (targetRoll - agents[base + AG_ROLL_TILT]) * Math.min(1, 10 * dt);
      agents[base + AG_SPRING_X] = spX;
      agents[base + AG_SPRING_Z] = spZ;
      agents[base + AG_SPRING_VX] = spVx;
      agents[base + AG_SPRING_VZ] = spVz;
    }
  };

  const stepFixed = (substeps: number) => {
    const count = Math.max(0, Math.min(16, substeps | 0));
    for (let s = 0; s < count; s += 1) {
      stepAgentsOne();
      stepRoamerOne();
    }
  };

  const step = (deltaSeconds: number): number => {
    const clamped = clamp(Number.isFinite(deltaSeconds) ? deltaSeconds : 0, 0, 0.1);
    accumulator += clamped;
    let steps = 0;
    while (accumulator >= SIM_FIXED_DT && steps < 6) {
      stepAgentsOne();
      stepRoamerOne();
      accumulator -= SIM_FIXED_DT;
      steps += 1;
    }
    return steps;
  };

  return {
    backend: 'ts-typed-array',
    arenaBytes: buffer.byteLength,
    agents,
    roamer,
    colliders,
    colliderCount,
    resetRoamer,
    setRoamerActive(active: boolean) {
      roamer[RM_ACTIVE] = active ? 1 : 0;
      if (!active) {
        inputMoveX = 0;
        inputMoveZ = 0;
        inputJumpQueued = 0;
      }
    },
    setRoamerInput(input: RoamerInputState) {
      inputMoveX = clamp(input.moveX, -1, 1);
      inputMoveZ = clamp(input.moveZ, -1, 1);
      if (input.jumpPressed) inputJumpQueued = 6; // ~100 ms jump buffer
      inputCamYaw = Number.isFinite(input.cameraYaw) ? input.cameraYaw : 0;
    },
    syncAgentSlot(
      slot: number,
      active: boolean,
      targetX: number,
      targetZ: number,
      desiredYaw: number,
      snapImmediately: boolean,
    ) {
      if (slot < 0 || slot >= SIM_MAX_AGENTS) return;
      const base = slot * SIM_AGENT_STRIDE;
      const wasActive = agents[base + AG_ACTIVE] > 0.5;
      agents[base + AG_ACTIVE] = active ? 1 : 0;
      if (!active) return;

      agents[base + AG_TARGET_X] = targetX;
      agents[base + AG_TARGET_Z] = targetZ;

      if (!wasActive || snapImmediately) {
        agents[base + AG_X] = targetX;
        agents[base + AG_Y] = 0;
        agents[base + AG_Z] = targetZ;
        agents[base + AG_VX] = 0;
        agents[base + AG_VZ] = 0;
        agents[base + AG_YAW] = desiredYaw;
        agents[base + AG_SPRING_X] = 0;
        agents[base + AG_SPRING_Z] = 0;
        agents[base + AG_SPRING_VX] = 0;
        agents[base + AG_SPRING_VZ] = 0;
      } else if (
        Math.hypot(targetX - agents[base + AG_X], targetZ - agents[base + AG_Z]) <
        0.02
      ) {
        agents[base + AG_YAW] +=
          wrapAngleDelta(desiredYaw - agents[base + AG_YAW]) * 0.14;
      }
    },
    step,
    stepFixed,
  };
}
