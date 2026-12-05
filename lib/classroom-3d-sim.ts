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
/** Trailing collider slots reserved for festive skin decorations (inactive by default). */
export const SIM_DECOR_COLLIDER_SLOTS = 4;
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
const AGENT_FOLLOW_RATE = 11.5;
const AGENT_MAX_STEP_DISP = 0.12; // prevents tunneling through furniture in a single substep
const COLLISION_SOLVER_ITERATIONS = 8;
const PAIR_SEPARATION_MARGIN = 0.008; // keeps crisp non-overlapping clearance even in dense crowds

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
  /** Replace the solid decoration colliders (festive skins), max SIM_DECOR_COLLIDER_SLOTS */
  setDecorColliders(
    boxes: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number; topY: number }>,
  ): void;
  resetRoamer(x: number, z: number, yaw?: number): void;
  setRoamerActive(active: boolean): void;
  setRoamerInput(input: RoamerInputState): void;
  releaseRoamerToAgentSlot(
    slot: number,
    targetX?: number | null,
    targetZ?: number | null,
    desiredYaw?: number | null,
  ): { x: number; z: number; yaw: number };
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

  // Populate static classroom furniture colliders, then reserve inactive decoration slots
  const furnitureColliderCount = Math.min(
    SIM_MAX_COLLIDERS - SIM_DECOR_COLLIDER_SLOTS,
    CLASSROOM_3D_FURNITURE.length,
  );
  const colliderCount = furnitureColliderCount + SIM_DECOR_COLLIDER_SLOTS;
  for (let i = 0; i < furnitureColliderCount; i += 1) {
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

  // Zero-allocation internal solver scratch buffers
  const agentDesiredYaw = new Float32Array(SIM_MAX_AGENTS);
  const agentPrevX = new Float32Array(SIM_MAX_AGENTS);
  const agentPrevZ = new Float32Array(SIM_MAX_AGENTS);
  const activeAgentSlots = new Int32Array(SIM_MAX_AGENTS);
  const solidColliderIndices = new Int32Array(SIM_MAX_COLLIDERS);
  let solidColliderCount = 0;
  const rebuildSolidColliderList = () => {
    solidColliderCount = 0;
    for (let i = 0; i < colliderCount; i += 1) {
      const base = i * SIM_COLLIDER_STRIDE;
      if (colliders[base + COL_ACTIVE] >= 0.5 && colliders[base + COL_KIND] !== 2) {
        solidColliderIndices[solidColliderCount] = i;
        solidColliderCount += 1;
      }
    }
  };
  rebuildSolidColliderList();

  const setDecorColliders: Classroom3DSimKernel['setDecorColliders'] = (boxes) => {
    for (let s = 0; s < SIM_DECOR_COLLIDER_SLOTS; s += 1) {
      const base = (furnitureColliderCount + s) * SIM_COLLIDER_STRIDE;
      const box = boxes[s];
      if (!box) {
        colliders[base + COL_ACTIVE] = 0;
        continue;
      }
      colliders[base + COL_KIND] = KIND_TO_CODE.solid;
      colliders[base + COL_MIN_X] = box.minX;
      colliders[base + COL_MAX_X] = box.maxX;
      colliders[base + COL_MIN_Z] = box.minZ;
      colliders[base + COL_MAX_Z] = box.maxZ;
      colliders[base + COL_TOP_Y] = box.topY;
      colliders[base + COL_ACTIVE] = 1;
    }
    rebuildSolidColliderList();
  };

  // Roamer input registers (zero allocation)
  let inputMoveX = 0;
  let inputMoveZ = 0;
  let inputJumpQueued = 0;
  let inputCamYaw = 0;
  let roamerSpringVx = 0;
  let roamerSpringVz = 0;
  let roamerPrevX = 0;
  let roamerPrevZ = 0;
  let roamerPrevVx = 0;
  let roamerPrevVz = 0;
  let accumulator = 0;

  const roamerRadius = CLASSROOM_3D_ROOM.roamerRadius;
  const agentRadius = CLASSROOM_3D_ROOM.agentRadius;
  const charHeight = CLASSROOM_3D_ROOM.characterHeight;
  const minRoamerRoomX = CLASSROOM_3D_ROOM.floorMinX + roamerRadius;
  const maxRoamerRoomX = CLASSROOM_3D_ROOM.floorMaxX - roamerRadius;
  const minRoamerRoomZ = CLASSROOM_3D_ROOM.backWallZ + roamerRadius;
  const maxRoamerRoomZ = CLASSROOM_3D_ROOM.frontEdgeZ - roamerRadius;
  const minAgentRoomX = CLASSROOM_3D_ROOM.floorMinX + agentRadius;
  const maxAgentRoomX = CLASSROOM_3D_ROOM.floorMaxX - agentRadius;
  const minAgentRoomZ = CLASSROOM_3D_ROOM.backWallZ + agentRadius;
  const maxAgentRoomZ = CLASSROOM_3D_ROOM.frontEdgeZ - agentRadius;

  // Scratch output registers for wall- & slit-aware circle-vs-AABB push-out
  let pushOutX = 0;
  let pushOutZ = 0;
  let pushOutNx = 0;
  let pushOutNz = 0;
  let pushOutHit = false;

  const getFloorDetailY = (x: number, z: number): number => {
    let supportY = 0;
    for (let i = 0; i < colliderCount; i += 1) {
      const base = i * SIM_COLLIDER_STRIDE;
      if (colliders[base + COL_ACTIVE] < 0.5 || colliders[base + COL_KIND] !== 2) {
        continue;
      }
      if (
        x >= colliders[base + COL_MIN_X] &&
        x <= colliders[base + COL_MAX_X] &&
        z >= colliders[base + COL_MIN_Z] &&
        z <= colliders[base + COL_MAX_Z]
      ) {
        const topY = colliders[base + COL_TOP_Y];
        if (topY > supportY) supportY = topY;
      }
    }
    return supportY;
  };

  const overlapsOtherSolidCollider = (
    cx: number,
    cz: number,
    r: number,
    ignoreIndex: number,
    elevatedY: number,
  ): boolean => {
    const rTest = Math.max(0, r - 1e-3);
    const rTestSq = rTest * rTest;
    for (let j = 0; j < colliderCount; j += 1) {
      if (j === ignoreIndex) continue;
      const base = j * SIM_COLLIDER_STRIDE;
      if (colliders[base + COL_ACTIVE] < 0.5) continue;
      const kind = colliders[base + COL_KIND];
      if (kind === 2) continue;
      if (kind === 1 && elevatedY >= 0 && elevatedY >= colliders[base + COL_TOP_Y] - 0.04) {
        continue;
      }
      const qx = clamp(cx, colliders[base + COL_MIN_X], colliders[base + COL_MAX_X]);
      const qz = clamp(cz, colliders[base + COL_MIN_Z], colliders[base + COL_MAX_Z]);
      const dx = cx - qx;
      const dz = cz - qz;
      if (dx * dx + dz * dz < rTestSq) return true;
    }
    return false;
  };

  /**
   * Resolves a horizontal circle against one solid/jumpable AABB collider while
   * preventing wall-pinning and narrow furniture-slit traps.
   */
  const resolveCircleVsCollider = (
    x: number,
    z: number,
    r: number,
    colliderIndex: number,
    roomMinX: number,
    roomMaxX: number,
    roomMinZ: number,
    roomMaxZ: number,
    elevatedY: number,
  ): void => {
    const base = colliderIndex * SIM_COLLIDER_STRIDE;
    const minX = colliders[base + COL_MIN_X];
    const maxX = colliders[base + COL_MAX_X];
    const minZ = colliders[base + COL_MIN_Z];
    const maxZ = colliders[base + COL_MAX_Z];

    const closestX = clamp(x, minX, maxX);
    const closestZ = clamp(z, minZ, maxZ);
    const dx = x - closestX;
    const dz = z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= r * r) {
      pushOutX = x;
      pushOutZ = z;
      pushOutNx = 0;
      pushOutNz = 0;
      pushOutHit = false;
      return;
    }

    const eps = 1e-4;
    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const push = r - dist;
      const px = dx / dist;
      const pz = dz / dist;
      const candX = x + px * push;
      const candZ = z + pz * push;
      if (
        candX >= roomMinX - eps &&
        candX <= roomMaxX + eps &&
        candZ >= roomMinZ - eps &&
        candZ <= roomMaxZ + eps &&
        !overlapsOtherSolidCollider(candX, candZ, r, colliderIndex, elevatedY)
      ) {
        pushOutX = clamp(candX, roomMinX, roomMaxX);
        pushOutZ = clamp(candZ, roomMinZ, roomMaxZ);
        pushOutNx = px;
        pushOutNz = pz;
        pushOutHit = true;
        return;
      }
    }

    // Center is inside AABB, or radial push jammed into a wall/slit:
    // choose shortest valid in-bounds cardinal exit (preferring exits clear of other furniture).
    let bestClearCost = Number.POSITIVE_INFINITY;
    let bestClearX = x;
    let bestClearZ = z;
    let bestClearNx = 0;
    let bestClearNz = 1;

    let bestAnyCost = Number.POSITIVE_INFINITY;
    let bestAnyX = x;
    let bestAnyZ = z;
    let bestAnyNx = 0;
    let bestAnyNz = 1;

    // 4 cardinal exit candidates: left, right, back, front
    for (let face = 0; face < 4; face += 1) {
      let ex = x;
      let ez = z;
      let enx = 0;
      let enz = 0;
      if (face === 0) {
        ex = minX - r;
        enx = -1;
      } else if (face === 1) {
        ex = maxX + r;
        enx = 1;
      } else if (face === 2) {
        ez = minZ - r;
        enz = -1;
      } else {
        ez = maxZ + r;
        enz = 1;
      }

      if (
        ex < roomMinX - eps ||
        ex > roomMaxX + eps ||
        ez < roomMinZ - eps ||
        ez > roomMaxZ + eps
      ) {
        continue;
      }

      const cx = clamp(ex, roomMinX, roomMaxX);
      const cz = clamp(ez, roomMinZ, roomMaxZ);
      const cost = Math.hypot(cx - x, cz - z);
      if (cost < bestAnyCost) {
        bestAnyCost = cost;
        bestAnyX = cx;
        bestAnyZ = cz;
        bestAnyNx = enx;
        bestAnyNz = enz;
      }
      if (
        cost < bestClearCost &&
        !overlapsOtherSolidCollider(cx, cz, r, colliderIndex, elevatedY)
      ) {
        bestClearCost = cost;
        bestClearX = cx;
        bestClearZ = cz;
        bestClearNx = enx;
        bestClearNz = enz;
      }
    }

    if (bestClearCost < Number.POSITIVE_INFINITY) {
      pushOutX = bestClearX;
      pushOutZ = bestClearZ;
      pushOutNx = bestClearNx;
      pushOutNz = bestClearNz;
      pushOutHit = true;
      return;
    }

    pushOutX = bestAnyX;
    pushOutZ = bestAnyZ;
    pushOutNx = bestAnyNx;
    pushOutNz = bestAnyNz;
    pushOutHit = true;
  };

  const resolveSingleBodyPlacement = (
    xIn: number,
    zIn: number,
    bodyY: number,
    radius: number,
    roomMinX: number,
    roomMaxX: number,
    roomMinZ: number,
    roomMaxZ: number,
    ignoreAgentSlot: number,
    checkRoamer: boolean,
  ): void => {
    let x = clamp(xIn, roomMinX, roomMaxX);
    let z = clamp(zIn, roomMinZ, roomMaxZ);

    for (let iter = 0; iter < 5; iter += 1) {
      // Push out of active agents
      for (let i = 0; i < SIM_MAX_AGENTS; i += 1) {
        if (i === ignoreAgentSlot) continue;
        const base = i * SIM_AGENT_STRIDE;
        if (agents[base + AG_ACTIVE] < 0.5) continue;
        if (Math.abs(bodyY - agents[base + AG_Y]) >= charHeight) continue;
        const ox = agents[base + AG_X];
        const oz = agents[base + AG_Z];
        const dx = x - ox;
        const dz = z - oz;
        const minDist = radius + agentRadius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          let nx = 0;
          let nz = 1;
          let dist = 0;
          if (distSq > 1e-8) {
            dist = Math.sqrt(distSq);
            nx = dx / dist;
            nz = dz / dist;
          } else {
            const angle = ((ignoreAgentSlot + 1) * 1.6180339 + i * 2.3999632) % (Math.PI * 2);
            nx = Math.cos(angle);
            nz = Math.sin(angle);
          }
          const push = minDist - dist;
          x += nx * push;
          z += nz * push;
        }
      }

      // Push out of active roamer
      if (checkRoamer && roamer[RM_ACTIVE] > 0.5) {
        if (Math.abs(bodyY - roamer[RM_Y]) < charHeight) {
          const dx = x - roamer[RM_X];
          const dz = z - roamer[RM_Z];
          const minDist = radius + roamerRadius;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            let nx = 0;
            let nz = 1;
            let dist = 0;
            if (distSq > 1e-8) {
              dist = Math.sqrt(distSq);
              nx = dx / dist;
              nz = dz / dist;
            } else {
              const angle = ((ignoreAgentSlot + 1) * 2.3999632) % (Math.PI * 2);
              nx = Math.cos(angle);
              nz = Math.sin(angle);
            }
            const push = minDist - dist;
            x += nx * push;
            z += nz * push;
          }
        }
      }

      // Push out of furniture colliders and room walls
      x = clamp(x, roomMinX, roomMaxX);
      z = clamp(z, roomMinZ, roomMaxZ);
      for (let c = 0; c < colliderCount; c += 1) {
        const cBase = c * SIM_COLLIDER_STRIDE;
        if (colliders[cBase + COL_ACTIVE] < 0.5 || colliders[cBase + COL_KIND] === 2) {
          continue;
        }
        resolveCircleVsCollider(
          x,
          z,
          radius,
          c,
          roomMinX,
          roomMaxX,
          roomMinZ,
          roomMaxZ,
          -1,
        );
        if (pushOutHit) {
          x = pushOutX;
          z = pushOutZ;
        }
      }
      x = clamp(x, roomMinX, roomMaxX);
      z = clamp(z, roomMinZ, roomMaxZ);
    }

    pushOutX = x;
    pushOutZ = z;
  };

  const resetRoamer = (x: number, z: number, yaw = 0) => {
    roamer.fill(0);
    roamer[RM_ACTIVE] = 1;
    resolveSingleBodyPlacement(
      x,
      z,
      0,
      roamerRadius,
      minRoamerRoomX,
      maxRoamerRoomX,
      minRoamerRoomZ,
      maxRoamerRoomZ,
      -1,
      false,
    );
    const startY = getFloorDetailY(pushOutX, pushOutZ);
    roamer[RM_X] = pushOutX;
    roamer[RM_Y] = startY;
    roamer[RM_Z] = pushOutZ;
    roamer[RM_YAW] = yaw;
    roamer[RM_GROUNDED] = 1;
    roamer[RM_PLATFORM_ID] = -1;
    roamerSpringVx = 0;
    roamerSpringVz = 0;
    roamerPrevX = pushOutX;
    roamerPrevZ = pushOutZ;
    roamerPrevVx = 0;
    roamerPrevVz = 0;
    inputJumpQueued = 0;
  };

  resetRoamer(0, 0.45, 0);
  roamer[RM_ACTIVE] = 0;

  const integrateAgentsPhase1 = () => {
    const dt = SIM_FIXED_DT;

    for (let i = 0; i < SIM_MAX_AGENTS; i += 1) {
      const base = i * SIM_AGENT_STRIDE;
      if (agents[base + AG_ACTIVE] < 0.5) continue;

      const x = agents[base + AG_X];
      const z = agents[base + AG_Z];
      agentPrevX[i] = x;
      agentPrevZ[i] = z;

      const tx = agents[base + AG_TARGET_X];
      const tz = agents[base + AG_TARGET_Z];

      let stepDx = (tx - x) * AGENT_FOLLOW_RATE * dt;
      let stepDz = (tz - z) * AGENT_FOLLOW_RATE * dt;
      const stepDist = Math.hypot(stepDx, stepDz);
      if (stepDist > AGENT_MAX_STEP_DISP) {
        const scale = AGENT_MAX_STEP_DISP / stepDist;
        stepDx *= scale;
        stepDz *= scale;
      }

      agents[base + AG_X] = clamp(x + stepDx, minAgentRoomX, maxAgentRoomX);
      agents[base + AG_Z] = clamp(z + stepDz, minAgentRoomZ, maxAgentRoomZ);
    }
  };

  const integrateRoamerPhase1 = () => {
    if (roamer[RM_ACTIVE] < 0.5) return;

    const dt = SIM_FIXED_DT;
    let x = roamer[RM_X];
    let y = roamer[RM_Y];
    let z = roamer[RM_Z];
    let vx = roamer[RM_VX];
    let vy = roamer[RM_VY];
    let vz = roamer[RM_VZ];
    let yaw = roamer[RM_YAW];

    roamerPrevX = x;
    roamerPrevZ = z;
    roamerPrevVx = vx;
    roamerPrevVz = vz;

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
    if (x < minRoamerRoomX) {
      x = minRoamerRoomX;
      if (vx < 0) vx = 0;
    } else if (x > maxRoamerRoomX) {
      x = maxRoamerRoomX;
      if (vx > 0) vx = 0;
    }
    if (z < minRoamerRoomZ) {
      z = minRoamerRoomZ;
      if (vz < 0) vz = 0;
    } else if (z > maxRoamerRoomZ) {
      z = maxRoamerRoomZ;
      if (vz > 0) vz = 0;
    }

    // Resolve furniture colliders (SOLID_OBSTACLE, JUMPABLE_PLATFORM, FLOOR_DETAIL)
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

      if (kind === 2) {
        // FLOOR_DETAIL (rug): slight elevation only when center inside footprint
        if (x >= minX && x <= maxX && z >= minZ && z <= maxZ && topY > supportY) {
          supportY = topY;
          supportId = i;
        }
        continue;
      }

      const closestX = clamp(x, minX, maxX);
      const closestZ = clamp(z, minZ, maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= roamerRadius * roamerRadius) continue;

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
      resolveCircleVsCollider(
        x,
        z,
        roamerRadius,
        i,
        minRoamerRoomX,
        maxRoamerRoomX,
        minRoamerRoomZ,
        maxRoamerRoomZ,
        y,
      );
      if (pushOutHit) {
        x = pushOutX;
        z = pushOutZ;
        const vn = vx * pushOutNx + vz * pushOutNz;
        if (vn < 0) {
          vx -= vn * pushOutNx;
          vz -= vn * pushOutNz;
        }
      }
    }

    // Re-clamp inside room walls after push-out
    x = clamp(x, minRoamerRoomX, maxRoamerRoomX);
    z = clamp(z, minRoamerRoomZ, maxRoamerRoomZ);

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

    roamer[RM_X] = x;
    roamer[RM_Y] = y;
    roamer[RM_Z] = z;
    roamer[RM_VX] = vx;
    roamer[RM_VY] = vy;
    roamer[RM_VZ] = vz;
    roamer[RM_YAW] = yaw;
    roamer[RM_COYOTE] = coyote;
    roamer[RM_GROUNDED] = grounded;
    roamer[RM_PLATFORM_ID] = grounded ? supportId : -1;
  };

  /**
   * Joint Position-Based Dynamics solver separating:
   *  - Agent <-> Agent
   *  - Roamer <-> Agent
   *  - Agent <-> Furniture & Walls
   *  - Roamer <-> Furniture & Walls
   */
  const resolveAllCollisionsPhase2 = () => {
    let activeCount = 0;
    for (let i = 0; i < SIM_MAX_AGENTS; i += 1) {
      if (agents[i * SIM_AGENT_STRIDE + AG_ACTIVE] > 0.5) {
        activeAgentSlots[activeCount] = i;
        activeCount += 1;
      }
    }
    const roamerActive = roamer[RM_ACTIVE] > 0.5;
    if (activeCount === 0 && !roamerActive) return;

    const minAgentDist = agentRadius * 2 + PAIR_SEPARATION_MARGIN;
    const minAgentDistSq = minAgentDist * minAgentDist;
    const minRoamerAgentDist = roamerRadius + agentRadius + PAIR_SEPARATION_MARGIN;
    const minRoamerAgentDistSq = minRoamerAgentDist * minRoamerAgentDist;

    for (let iter = 0; iter < COLLISION_SOLVER_ITERATIONS; iter += 1) {
      let anyMoved = false;

      // 1. Pairwise Agent <-> Agent separation
      for (let aIdx = 0; aIdx < activeCount; aIdx += 1) {
        const slotA = activeAgentSlots[aIdx];
        const baseA = slotA * SIM_AGENT_STRIDE;
        let ax = agents[baseA + AG_X];
        let az = agents[baseA + AG_Z];

        for (let bIdx = aIdx + 1; bIdx < activeCount; bIdx += 1) {
          const slotB = activeAgentSlots[bIdx];
          const baseB = slotB * SIM_AGENT_STRIDE;
          const bx = agents[baseB + AG_X];
          const dx = bx - ax;
          if (dx >= minAgentDist || dx <= -minAgentDist) continue;
          const bz = agents[baseB + AG_Z];
          const dz = bz - az;
          if (dz >= minAgentDist || dz <= -minAgentDist) continue;

          const distSq = dx * dx + dz * dz;
          if (distSq >= minAgentDistSq) continue;

          anyMoved = true;
          let nx = 0;
          let nz = 0;
          let dist = 0;
          if (distSq > 1e-8) {
            dist = Math.sqrt(distSq);
            nx = dx / dist;
            nz = dz / dist;
            // Break exact collinear / corridor-pinch symmetry deterministically
            if (
              (Math.abs(dx) < 0.015 || Math.abs(dz) < 0.015) &&
              minAgentDist - dist > 0.005
            ) {
              const side = (slotA + slotB) & 1 ? 0.07 : -0.07;
              const tx = nx - nz * side;
              const tz = nz + nx * side;
              const tLen = Math.hypot(tx, tz) || 1;
              nx = tx / tLen;
              nz = tz / tLen;
            }
          } else {
            const angle = (slotA * 1.6180339 + slotB * 2.3999632) % (Math.PI * 2);
            nx = Math.cos(angle);
            nz = Math.sin(angle);
          }

          const halfOverlap = (minAgentDist - dist) * 0.5;
          ax -= nx * halfOverlap;
          az -= nz * halfOverlap;
          agents[baseB + AG_X] = bx + nx * halfOverlap;
          agents[baseB + AG_Z] = bz + nz * halfOverlap;
        }

        agents[baseA + AG_X] = ax;
        agents[baseA + AG_Z] = az;
      }

      // 2. Roamer <-> Agent separation (respects vertical jump clearance)
      if (roamerActive && activeCount > 0) {
        let rx = roamer[RM_X];
        const ry = roamer[RM_Y];
        let rz = roamer[RM_Z];
        let rvx = roamer[RM_VX];
        let rvz = roamer[RM_VZ];
        const roamerElevated = ry > 0.15;

        for (let aIdx = 0; aIdx < activeCount; aIdx += 1) {
          const slotA = activeAgentSlots[aIdx];
          const baseA = slotA * SIM_AGENT_STRIDE;
          if (Math.abs(ry - agents[baseA + AG_Y]) >= charHeight) continue;

          const ax = agents[baseA + AG_X];
          const dx = rx - ax;
          if (dx >= minRoamerAgentDist || dx <= -minRoamerAgentDist) continue;
          const az = agents[baseA + AG_Z];
          const dz = rz - az;
          if (dz >= minRoamerAgentDist || dz <= -minRoamerAgentDist) continue;

          const distSq = dx * dx + dz * dz;
          if (distSq >= minRoamerAgentDistSq) continue;

          anyMoved = true;
          let nx = 0;
          let nz = 1;
          let dist = 0;
          if (distSq > 1e-8) {
            dist = Math.sqrt(distSq);
            nx = dx / dist;
            nz = dz / dist;
          } else {
            const angle = ((slotA + 1) * 2.3999632) % (Math.PI * 2);
            nx = Math.cos(angle);
            nz = Math.sin(angle);
          }

          const overlap = minRoamerAgentDist - dist;
          if (roamerElevated) {
            // Keep elevated roamer stable on furniture; nudge floor agent aside
            agents[baseA + AG_X] = ax - nx * overlap;
            agents[baseA + AG_Z] = az - nz * overlap;
          } else {
            rx += nx * overlap * 0.65;
            rz += nz * overlap * 0.65;
            agents[baseA + AG_X] = ax - nx * overlap * 0.35;
            agents[baseA + AG_Z] = az - nz * overlap * 0.35;
            const vn = rvx * nx + rvz * nz;
            if (vn < 0) {
              rvx -= vn * nx;
              rvz -= vn * nz;
            }
          }
        }

        roamer[RM_X] = rx;
        roamer[RM_Z] = rz;
        roamer[RM_VX] = rvx;
        roamer[RM_VZ] = rvz;
      }

      // 3. Agent <-> Furniture & Room Walls
      for (let aIdx = 0; aIdx < activeCount; aIdx += 1) {
        const slotA = activeAgentSlots[aIdx];
        const baseA = slotA * SIM_AGENT_STRIDE;
        let ax = clamp(agents[baseA + AG_X], minAgentRoomX, maxAgentRoomX);
        let az = clamp(agents[baseA + AG_Z], minAgentRoomZ, maxAgentRoomZ);

        for (let s = 0; s < solidColliderCount; s += 1) {
          const c = solidColliderIndices[s];
          const cBase = c * SIM_COLLIDER_STRIDE;
          if (
            ax <= colliders[cBase + COL_MIN_X] - agentRadius ||
            ax >= colliders[cBase + COL_MAX_X] + agentRadius ||
            az <= colliders[cBase + COL_MIN_Z] - agentRadius ||
            az >= colliders[cBase + COL_MAX_Z] + agentRadius
          ) {
            continue;
          }
          resolveCircleVsCollider(
            ax,
            az,
            agentRadius,
            c,
            minAgentRoomX,
            maxAgentRoomX,
            minAgentRoomZ,
            maxAgentRoomZ,
            -1,
          );
          if (pushOutHit) {
            ax = pushOutX;
            az = pushOutZ;
            anyMoved = true;
          }
        }

        agents[baseA + AG_X] = clamp(ax, minAgentRoomX, maxAgentRoomX);
        agents[baseA + AG_Z] = clamp(az, minAgentRoomZ, maxAgentRoomZ);
      }

      // 4. Roamer <-> Furniture & Room Walls (so agent pushes never drive roamer into furniture)
      if (roamerActive) {
        let rx = clamp(roamer[RM_X], minRoamerRoomX, maxRoamerRoomX);
        const ry = roamer[RM_Y];
        let rz = clamp(roamer[RM_Z], minRoamerRoomZ, maxRoamerRoomZ);
        let rvx = roamer[RM_VX];
        let rvz = roamer[RM_VZ];

        for (let s = 0; s < solidColliderCount; s += 1) {
          const c = solidColliderIndices[s];
          const cBase = c * SIM_COLLIDER_STRIDE;
          if (
            rx <= colliders[cBase + COL_MIN_X] - roamerRadius ||
            rx >= colliders[cBase + COL_MAX_X] + roamerRadius ||
            rz <= colliders[cBase + COL_MIN_Z] - roamerRadius ||
            rz >= colliders[cBase + COL_MAX_Z] + roamerRadius
          ) {
            continue;
          }
          if (colliders[cBase + COL_KIND] === 1 && ry >= colliders[cBase + COL_TOP_Y] - 0.04) {
            continue;
          }
          resolveCircleVsCollider(
            rx,
            rz,
            roamerRadius,
            c,
            minRoamerRoomX,
            maxRoamerRoomX,
            minRoamerRoomZ,
            maxRoamerRoomZ,
            ry,
          );
          if (pushOutHit) {
            rx = pushOutX;
            rz = pushOutZ;
            anyMoved = true;
            const vn = rvx * pushOutNx + rvz * pushOutNz;
            if (vn < 0) {
              rvx -= vn * pushOutNx;
              rvz -= vn * pushOutNz;
            }
          }
        }

        roamer[RM_X] = clamp(rx, minRoamerRoomX, maxRoamerRoomX);
        roamer[RM_Z] = clamp(rz, minRoamerRoomZ, maxRoamerRoomZ);
        roamer[RM_VX] = rvx;
        roamer[RM_VZ] = rvz;
      }

      if (!anyMoved) break;
    }
  };

  const finalizeKinematicsPhase3 = () => {
    const dt = SIM_FIXED_DT;

    // Finalize AI agents using actual post-collision displacement (no wheel spin or jitter at rest)
    for (let i = 0; i < SIM_MAX_AGENTS; i += 1) {
      const base = i * SIM_AGENT_STRIDE;
      if (agents[base + AG_ACTIVE] < 0.5) continue;

      const nextX = agents[base + AG_X];
      const nextZ = agents[base + AG_Z];
      const prevVx = agents[base + AG_VX];
      const prevVz = agents[base + AG_VZ];

      const vx = (nextX - agentPrevX[i]) / dt;
      const vz = (nextZ - agentPrevZ[i]) / dt;
      const speed = Math.hypot(vx, vz);

      let yaw = agents[base + AG_YAW];
      if (speed > 0.06) {
        const moveYaw = Math.atan2(vx, vz);
        yaw += wrapAngleDelta(moveYaw - yaw) * Math.min(1, 12.0 * dt);
      } else {
        yaw += wrapAngleDelta(agentDesiredYaw[i] - yaw) * Math.min(1, 8.5 * dt);
      }

      const targetY = getFloorDetailY(nextX, nextZ);
      const nextY =
        agents[base + AG_Y] + (targetY - agents[base + AG_Y]) * Math.min(1, 15 * dt);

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

      agents[base + AG_Y] = nextY;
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

    // Finalize Roamer secondary motion & wheel rotation from actual post-collision motion
    if (roamer[RM_ACTIVE] > 0.5) {
      const actualVx = (roamer[RM_X] - roamerPrevX) / dt;
      const actualVz = (roamer[RM_Z] - roamerPrevZ) / dt;
      const actualSpeed = Math.hypot(actualVx, actualVz);
      const yaw = roamer[RM_YAW];

      // Decay landing squash/stretch spring
      roamer[RM_SQUASH] *= Math.exp(-12.0 * dt);

      const ax = (actualVx - roamerPrevVx) / dt;
      const az = (actualVz - roamerPrevVz) / dt;
      const forwardAccel = ax * Math.sin(yaw) + az * Math.cos(yaw);
      const targetPitch = clamp(-forwardAccel * 0.018, -0.16, 0.16);
      roamer[RM_PITCH_TILT] +=
        (targetPitch - roamer[RM_PITCH_TILT]) * Math.min(1, 10 * dt);

      let spX = roamer[RM_SPRING_X];
      let spZ = roamer[RM_SPRING_Z];
      roamerSpringVx +=
        (-AGENT_SPRING_K * spX - AGENT_SPRING_DAMP * roamerSpringVx - ax * 0.055) * dt;
      roamerSpringVz +=
        (-AGENT_SPRING_K * spZ - AGENT_SPRING_DAMP * roamerSpringVz - az * 0.055) * dt;
      spX = clamp(spX + roamerSpringVx * dt, -0.35, 0.35);
      spZ = clamp(spZ + roamerSpringVz * dt, -0.35, 0.35);

      roamer[RM_WHEEL_ANGLE] += (actualSpeed * dt) / WHEEL_RADIUS_AVG;
      roamer[RM_SPRING_X] = spX;
      roamer[RM_SPRING_Z] = spZ;
    }
  };

  const stepOne = () => {
    integrateAgentsPhase1();
    integrateRoamerPhase1();
    resolveAllCollisionsPhase2();
    finalizeKinematicsPhase3();
  };

  const stepFixed = (substeps: number) => {
    const count = Math.max(0, Math.min(16, substeps | 0));
    for (let s = 0; s < count; s += 1) {
      stepOne();
    }
  };

  const step = (deltaSeconds: number): number => {
    const clamped = clamp(Number.isFinite(deltaSeconds) ? deltaSeconds : 0, 0, 0.1);
    accumulator += clamped;
    let steps = 0;
    while (accumulator >= SIM_FIXED_DT && steps < 6) {
      stepOne();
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
    setDecorColliders,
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
    releaseRoamerToAgentSlot(
      slot: number,
      targetX?: number | null,
      targetZ?: number | null,
      desiredYaw?: number | null,
    ) {
      const rx = roamer[RM_X];
      const ry = roamer[RM_Y];
      const rz = roamer[RM_Z];
      const ryaw = roamer[RM_YAW];

      roamer[RM_ACTIVE] = 0;
      inputMoveX = 0;
      inputMoveZ = 0;
      inputJumpQueued = 0;

      resolveSingleBodyPlacement(
        rx,
        rz,
        0,
        agentRadius,
        minAgentRoomX,
        maxAgentRoomX,
        minAgentRoomZ,
        maxAgentRoomZ,
        slot,
        false,
      );
      const outX = pushOutX;
      const outZ = pushOutZ;
      const nextTargetX =
        typeof targetX === 'number' && Number.isFinite(targetX) ? targetX : outX;
      const nextTargetZ =
        typeof targetZ === 'number' && Number.isFinite(targetZ) ? targetZ : outZ;
      const nextDesiredYaw =
        typeof desiredYaw === 'number' && Number.isFinite(desiredYaw)
          ? desiredYaw
          : ryaw;

      if (slot >= 0 && slot < SIM_MAX_AGENTS) {
        const base = slot * SIM_AGENT_STRIDE;
        agents[base + AG_ACTIVE] = 1;
        agents[base + AG_X] = outX;
        agents[base + AG_Y] = Math.max(getFloorDetailY(outX, outZ), ry);
        agents[base + AG_Z] = outZ;
        agents[base + AG_VX] = 0;
        agents[base + AG_VZ] = 0;
        agents[base + AG_YAW] = ryaw;
        agents[base + AG_TARGET_X] = nextTargetX;
        agents[base + AG_TARGET_Z] = nextTargetZ;
        agents[base + AG_PITCH_TILT] = 0;
        agents[base + AG_ROLL_TILT] = 0;
        agents[base + AG_SPRING_X] = 0;
        agents[base + AG_SPRING_Z] = 0;
        agents[base + AG_SPRING_VX] = 0;
        agents[base + AG_SPRING_VZ] = 0;
        agentDesiredYaw[slot] = nextDesiredYaw;
        agentPrevX[slot] = outX;
        agentPrevZ[slot] = outZ;
      }

      return { x: outX, z: outZ, yaw: ryaw };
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
      agentDesiredYaw[slot] = desiredYaw;

      if (!wasActive || snapImmediately) {
        resolveSingleBodyPlacement(
          targetX,
          targetZ,
          0,
          agentRadius,
          minAgentRoomX,
          maxAgentRoomX,
          minAgentRoomZ,
          maxAgentRoomZ,
          slot,
          true,
        );
        agents[base + AG_X] = pushOutX;
        agents[base + AG_Y] = getFloorDetailY(pushOutX, pushOutZ);
        agents[base + AG_Z] = pushOutZ;
        agents[base + AG_VX] = 0;
        agents[base + AG_VZ] = 0;
        agents[base + AG_YAW] = desiredYaw;
        agents[base + AG_SPRING_X] = 0;
        agents[base + AG_SPRING_Z] = 0;
        agents[base + AG_SPRING_VX] = 0;
        agents[base + AG_SPRING_VZ] = 0;
      }
    },
    step,
    stepFixed,
  };
}
