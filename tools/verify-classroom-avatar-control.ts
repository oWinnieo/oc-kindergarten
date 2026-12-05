import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CONTROL_TARGET_NONE,
  canTakeOverAgent,
  defaultMovementGaitForVariant,
  resolveAgentMovementGait,
  toggleMovementGait,
  createLocalAvatarPresenceTransport,
  cycleOwnedAgentId,
  pickDefaultSelectedAgentId,
  resolveKeyboardControlAction,
  shouldAutoReleaseOnEvent,
} from '../lib/classroom-avatar-control';
import {
  JOYSTICK_DEADZONE,
  JOYSTICK_RADIUS_PX,
  clampJoystickOrigin,
  joystickVector,
} from '../lib/virtual-joystick';

const owned = new Set(['baby-1', 'baby-2', 'baby-3']);

// 1. Ownership permission enforcement
assert.equal(canTakeOverAgent('baby-1', true, owned), true);
assert.equal(canTakeOverAgent('baby-1', false, owned), false);
assert.equal(canTakeOverAgent('other-baby', true, owned), false);
assert.equal(canTakeOverAgent(null, true, owned), false);

// 2. Default selection prioritizes owned babies & explicit preference
assert.equal(
  pickDefaultSelectedAgentId(['other-1', 'baby-2', 'baby-3'], owned, ''),
  'baby-2',
);
assert.equal(
  pickDefaultSelectedAgentId(['other-1', 'baby-2', 'baby-3'], owned, 'other-1'),
  'other-1',
);
assert.equal(
  pickDefaultSelectedAgentId(['other-1', 'baby-2', 'baby-3'], owned, 'missing', 'baby-3'),
  'baby-3',
);
assert.equal(
  pickDefaultSelectedAgentId(['other-1', 'other-2'], new Set(), ''),
  'other-1',
);

// 3. Cycling through 3 owned babies wraps smoothly
assert.equal(cycleOwnedAgentId(['baby-1', 'baby-2', 'baby-3'], 'baby-1'), 'baby-2');
assert.equal(cycleOwnedAgentId(['baby-1', 'baby-2', 'baby-3'], 'baby-3'), 'baby-1');
assert.equal(cycleOwnedAgentId(['baby-1', 'baby-2', 'baby-3'], 'other-baby'), 'baby-1');
assert.equal(cycleOwnedAgentId([], 'baby-1'), null);

// 4. Keyboard rules: idle WASD triggers seamless takeover, Space & Arrows are NOT hijacked
const idleW = resolveKeyboardControlAction({
  code: 'KeyW',
  controlTarget: CONTROL_TARGET_NONE,
  selectedOwnedAgentId: 'baby-2',
  allowJump: true,
  allowRecenter: false,
  isEditableTarget: false,
});
assert.deepEqual(idleW, {
  type: 'move',
  key: 'w',
  autoTakeOverAgentId: 'baby-2',
});

const idleSpace = resolveKeyboardControlAction({
  code: 'Space',
  controlTarget: CONTROL_TARGET_NONE,
  selectedOwnedAgentId: 'baby-2',
  allowJump: true,
  allowRecenter: false,
  isEditableTarget: false,
});
assert.deepEqual(idleSpace, { type: 'ignore' });

const idleArrow = resolveKeyboardControlAction({
  code: 'ArrowDown',
  controlTarget: CONTROL_TARGET_NONE,
  selectedOwnedAgentId: 'baby-2',
  allowJump: true,
  allowRecenter: false,
  isEditableTarget: false,
});
assert.deepEqual(idleArrow, { type: 'ignore' });

// Idle WASD on another user's baby (selectedOwnedAgentId === null) must NOT take over
const idleOther = resolveKeyboardControlAction({
  code: 'KeyW',
  controlTarget: CONTROL_TARGET_NONE,
  selectedOwnedAgentId: null,
  allowJump: true,
  allowRecenter: false,
  isEditableTarget: false,
});
assert.deepEqual(idleOther, { type: 'ignore' });

// Editable inputs are always ignored even while piloting
const editableInput = resolveKeyboardControlAction({
  code: 'KeyW',
  controlTarget: { kind: 'owned-agent', agentId: 'baby-2' },
  selectedOwnedAgentId: 'baby-2',
  allowJump: true,
  allowRecenter: true,
  isEditableTarget: true,
});
assert.deepEqual(editableInput, { type: 'ignore' });

// Active piloting: Space jumps in 3D, ignored in 2D; Arrows & Esc work
assert.deepEqual(
  resolveKeyboardControlAction({
    code: 'Space',
    controlTarget: { kind: 'owned-agent', agentId: 'baby-2' },
    selectedOwnedAgentId: 'baby-2',
    allowJump: true,
    allowRecenter: false,
    isEditableTarget: false,
  }),
  { type: 'move', key: 'space', autoTakeOverAgentId: null },
);
assert.deepEqual(
  resolveKeyboardControlAction({
    code: 'Space',
    controlTarget: { kind: 'owned-agent', agentId: 'baby-2' },
    selectedOwnedAgentId: 'baby-2',
    allowJump: false,
    allowRecenter: false,
    isEditableTarget: false,
  }),
  { type: 'ignore' },
);
assert.deepEqual(
  resolveKeyboardControlAction({
    code: 'Escape',
    controlTarget: { kind: 'owned-agent', agentId: 'baby-2' },
    selectedOwnedAgentId: 'baby-2',
    allowJump: true,
    allowRecenter: false,
    isEditableTarget: false,
  }),
  { type: 'release' },
);

// 5. Auto-release on live AI state / leave events, NOT on snapshots, messages, or other babies
const piloting = { kind: 'owned-agent', agentId: 'baby-2' } as const;
assert.equal(
  shouldAutoReleaseOnEvent(piloting, { type: 'agent.state', agentId: 'baby-2' }, false),
  true,
);
assert.equal(
  shouldAutoReleaseOnEvent(piloting, { type: 'agent.state', agentId: 'baby-2' }, true),
  false,
);
assert.equal(
  shouldAutoReleaseOnEvent(piloting, { type: 'agent.state', agentId: 'baby-1' }, false),
  false,
);
assert.equal(
  shouldAutoReleaseOnEvent(piloting, { type: 'agent.message', agentId: 'baby-2' }, false),
  false,
);
assert.equal(
  shouldAutoReleaseOnEvent(
    piloting,
    { type: 'agent.presence', agentId: 'baby-2', action: 'leave' },
    false,
  ),
  true,
);
assert.equal(
  shouldAutoReleaseOnEvent(
    piloting,
    { type: 'agent.presence', agentId: 'baby-2', action: 'enter' },
    false,
  ),
  false,
);

// 6. Local AvatarPresenceTransport seam (ready for future Social Mode)
const transport = createLocalAvatarPresenceTransport();
assert.equal(transport.mode, 'local');
assert.equal(transport.supportsSocialBroadcast, false);
transport.publishLocalPose({
  agentId: 'baby-2',
  mode: 'local',
  x: 0.5,
  y: 0.45,
  z: -0.6,
  yaw: 1.2,
  vx: 0.3,
  vz: -0.2,
  grounded: true,
  moving: true,
  direction: 'up_right',
  action: 'idle',
  updatedAt: Date.now(),
});
assert.equal(transport.getLocalPose('baby-2')?.y, 0.45);
assert.equal(transport.getRemotePoses().size, 0);
transport.clearLocalPose('baby-2');
assert.equal(transport.getLocalPose('baby-2'), null);
transport.dispose();

// 7. Movement gait defaults, per-agent override & Shift shortcut
assert.equal(defaultMovementGaitForVariant('rabbit'), 'hop');
assert.equal(defaultMovementGaitForVariant('boy'), 'walk');
assert.equal(defaultMovementGaitForVariant('girl'), 'walk');
assert.equal(defaultMovementGaitForVariant('genderless'), 'walk');
assert.equal(resolveAgentMovementGait('baby-1', 'rabbit', {}), 'hop');
assert.equal(resolveAgentMovementGait('baby-1', 'rabbit', { 'baby-1': 'walk' }), 'walk');
assert.equal(resolveAgentMovementGait('baby-2', 'boy', { 'baby-2': 'hop' }), 'hop');
assert.equal(toggleMovementGait('hop'), 'walk');
assert.equal(toggleMovementGait('walk'), 'hop');

assert.deepEqual(
  resolveKeyboardControlAction({
    code: 'ShiftLeft',
    controlTarget: { kind: 'owned-agent', agentId: 'baby-1' },
    selectedOwnedAgentId: 'baby-1',
    allowJump: true,
    allowRecenter: false,
    allowGaitToggle: true,
    isEditableTarget: false,
  }),
  { type: 'toggle-gait' },
);
assert.deepEqual(
  resolveKeyboardControlAction({
    code: 'ShiftLeft',
    controlTarget: CONTROL_TARGET_NONE,
    selectedOwnedAgentId: 'baby-1',
    allowJump: true,
    allowRecenter: false,
    allowGaitToggle: true,
    isEditableTarget: false,
  }),
  { type: 'ignore' },
);

// Ownership must refresh after page load: babies enrolled while the classroom is open are still the parent's own.
{
  const root = process.cwd();
  const sim = readFileSync(join(root, 'components', 'ClassroomSimulation.tsx'), 'utf8');
  assert.ok(sim.includes("fetch('/api/me/owned-agents'"), 'classroom refreshes owned agent ids');
  assert.ok(sim.includes('ownedAgentIds={ownedAgentIds}'), '3D canvas receives refreshed owned ids');
  assert.ok(!sim.includes('ownedAgentIds={initialOwnedAgentIds}'), '3D canvas must not use stale initial ids');
  const route = readFileSync(join(root, 'app', 'api', 'me', 'owned-agents', 'route.ts'), 'utf8');
  assert.ok(route.includes('authenticatedParentUserId') && route.includes('listOwnedActiveAgentIds'));
  assert.ok(route.includes("'no-store'"));
  // Help tips: tell parents to refresh or contact the teacher where stale ownership can surface.
  assert.ok(sim.includes('CLASSROOM_NOT_MINE_TIP') && sim.includes('if (!clickedOwned) void refreshOwnedAgentIds();'));
  const panel = readFileSync(join(root, 'components', 'AgentEnrollmentPanel.tsx'), 'utf8');
  assert.ok(panel.includes('{STUCK_REFRESH_TIP}') && panel.includes('{OWNERSHIP_REFRESH_TIP}'));
  const guide = readFileSync(join(root, 'app', 'beta-guide', 'page.tsx'), 'utf8');
  assert.ok(guide.includes('{OWNERSHIP_REFRESH_TIP}'));
}

// Virtual joystick math (mobile)
{
  const idle = joystickVector(0, 0);
  assert.deepEqual([idle.x, idle.y, idle.knobX, idle.knobY], [0, 0, 0, 0]);
  const tiny = joystickVector(JOYSTICK_RADIUS_PX * JOYSTICK_DEADZONE * 0.5, 0);
  assert.equal(tiny.x, 0, 'inside deadzone outputs no movement');
  const full = joystickVector(JOYSTICK_RADIUS_PX * 3, 0);
  assert.ok(Math.abs(full.x - 1) < 1e-9 && full.y === 0, 'beyond radius clamps to full speed');
  assert.equal(full.knobX, JOYSTICK_RADIUS_PX, 'knob stays on the rim');
  const diag = joystickVector(JOYSTICK_RADIUS_PX, JOYSTICK_RADIUS_PX);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.y) - 1) < 1e-9, 'diagonal is normalized');
  assert.ok(diag.x > 0 && diag.y > 0, 'screen-down is positive y');
  const half = joystickVector(0, -JOYSTICK_RADIUS_PX * 0.56);
  assert.ok(half.y < 0 && Math.abs(half.y) > 0.4 && Math.abs(half.y) < 0.6, 'partial push gives partial speed');
  const bad = joystickVector(Number.NaN, 4);
  assert.deepEqual([bad.x, bad.y], [0, 0]);
  assert.equal(clampJoystickOrigin(0, 0, 400), JOYSTICK_RADIUS_PX + 8);
  assert.equal(clampJoystickOrigin(400, 0, 400), 400 - JOYSTICK_RADIUS_PX - 8);
  assert.equal(clampJoystickOrigin(200, 0, 400), 200);
  assert.equal(clampJoystickOrigin(50, 0, 60), 30, 'too-small zone centers the stick');
}

console.log(
  'Classroom avatar control regression passed: ownership, WASD takeover, non-hijacking scroll keys, gait toggle, AI auto-release, local/social presence seam, and virtual joystick math',
);
