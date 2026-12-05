import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  AGENT_APPEARANCE_PRESETS,
  AGENT_CHARACTER_VARIANTS,
  DEFAULT_AGENT_APPEARANCE_PRESET,
} from '../lib/agent-registry-contract';
import {
  getRabbitColorway,
  isRabbitPresetSupported,
  recolorRabbitRgbaPixels,
} from '../lib/rabbit-appearance';

const root = process.cwd();
const colorwayRoot = resolve(
  root,
  'assets/design/sprites/characters/v2/colorways/v1/meadow',
);
const berryColorwayRoot = resolve(
  root,
  'assets/design/sprites/characters/v2/colorways/v1/berry',
);
const approvalLockRelative =
  'assets/design/sprites/characters/v2/colorways/v1/approved/meadow-runtime-lock-v1.json';
const berryApprovalLockRelative =
  'assets/design/sprites/characters/v2/colorways/v1/approved/berry-runtime-lock-v1.json';
const characters = [
  ['ai-agent-child-boy', 'boy-child'],
  ['ai-agent-child-girl', 'girl-child'],
  ['ai-agent-child-genderless', 'genderless-child'],
] as const;
const actions = [
  'researching',
  'writing',
  'executing',
  'syncing',
  'error',
] as const;

function pngSize(path: string): readonly [number, number] {
  const bytes = readFileSync(path);
  assert.equal(bytes.subarray(1, 4).toString('ascii'), 'PNG');
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

function metadata(path: string) {
  return JSON.parse(readFileSync(path, 'utf8')) as {
    status: string;
    approval_lock: string;
    approved_on: string;
    qc:
      | Array<Record<string, unknown>>
      | Record<string, Array<Record<string, unknown>>>;
  };
}

function sha256(path: string) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function assertQc(qc: Record<string, unknown>) {
  assert.equal(qc.anchor_matches_reference, true);
  assert.equal(qc.visible_magenta_pixels, 0);
  assert.equal(qc.chroma_fringe_pixels, 0);
  assert.equal(qc.touches_edge, false);
  assert(Number(qc.meadow_pixels) >= 12);
}

function assertBerryQc(qc: Record<string, unknown>, boy: boolean) {
  assert.equal(qc.alpha_exact_match, true);
  assert.equal(qc.bbox_exact_match, true);
  assert.equal(qc.changed_pixels_outside_target_masks, 0);
  assert.equal(qc.unchanged_target_pixels, 0);
  assert.equal(qc.touches_edge, false);
  assert(Number(qc.clothing_pixels_recolored) >= 12);
  if (boy) {
    assert(Number(qc.cap_pixels_recolored) >= 6);
  } else {
    assert.equal(qc.cap_pixels_recolored, 0);
  }
}

assert.deepEqual(AGENT_APPEARANCE_PRESETS, ['classic', 'meadow', 'berry']);
assert.equal(DEFAULT_AGENT_APPEARANCE_PRESET, 'classic');

let runtimeSheetCount = 0;
for (const [directory, prefix] of characters) {
  const characterRoot = resolve(colorwayRoot, directory);
  const idleRoot = resolve(characterRoot, 'idle');
  const idleRuntime = resolve(
    idleRoot,
    `${prefix}-idle-meadow-v1-strip-48x64.png`,
  );
  assert.deepEqual(pngSize(idleRuntime), [192, 64]);
  const idleMetadata = metadata(
    resolve(idleRoot, `${prefix}-idle-meadow-v1-meta.json`),
  );
  assert.equal(idleMetadata.status, 'approved');
  assert.equal(idleMetadata.approval_lock, approvalLockRelative);
  assert.equal(idleMetadata.approved_on, '2026-07-22');
  assert(Array.isArray(idleMetadata.qc));
  idleMetadata.qc.forEach(assertQc);
  if (directory === 'ai-agent-child-boy') {
    idleMetadata.qc.forEach((qc) =>
      assert(Number(qc.purple_palette_pixels) >= 6),
    );
  }
  runtimeSheetCount += 1;

  for (const action of actions) {
    const actionRoot = resolve(characterRoot, 'actions/v1', action);
    assert.deepEqual(
      pngSize(
        resolve(
          actionRoot,
          `${prefix}-${action}-meadow-v1-strip-48x64.png`,
        ),
      ),
      [192, 64],
    );
    const actionMetadata = metadata(
      resolve(actionRoot, `${prefix}-${action}-meadow-v1-meta.json`),
    );
    assert.equal(actionMetadata.status, 'approved');
    assert.equal(actionMetadata.approval_lock, approvalLockRelative);
    assert.equal(actionMetadata.approved_on, '2026-07-22');
    assert(Array.isArray(actionMetadata.qc));
    actionMetadata.qc.forEach(assertQc);
    if (directory === 'ai-agent-child-boy') {
      actionMetadata.qc.forEach((qc) =>
        assert(Number(qc.purple_palette_pixels) >= 6),
      );
      if (action === 'executing' || action === 'error') {
        actionMetadata.qc.forEach((qc) =>
          assert(
            Number(qc.reference_alpha_iou) >= 0.95,
            `${action} 必须保持经典批准帧的造型，仅允许换色`,
          ),
        );
      }
    }
    runtimeSheetCount += 1;
  }

  const movementRoot = resolve(characterRoot, 'moving/v1');
  assert.deepEqual(
    pngSize(
      resolve(
        movementRoot,
        `${prefix}-move-8dir-4frame-meadow-v1-48x64.png`,
      ),
    ),
    [192, 512],
  );
  const movementMetadata = metadata(
    resolve(
      movementRoot,
      `${prefix}-move-8dir-4frame-meadow-v1-meta.json`,
    ),
  );
  assert.equal(movementMetadata.status, 'approved');
  assert.equal(movementMetadata.approval_lock, approvalLockRelative);
  assert.equal(movementMetadata.approved_on, '2026-07-22');
  assert(!Array.isArray(movementMetadata.qc));
  const directions = Object.values(movementMetadata.qc);
  assert.equal(directions.length, 8);
  directions.flat().forEach(assertQc);
  if (directory === 'ai-agent-child-boy') {
    directions
      .flat()
      .forEach((qc) => assert(Number(qc.purple_palette_pixels) >= 6));
  }
  runtimeSheetCount += 1;
}

assert.equal(runtimeSheetCount, 21);

const approvalLock = JSON.parse(
  readFileSync(resolve(root, approvalLockRelative), 'utf8'),
) as {
  lock_id: string;
  status: string;
  preset: string;
  locked_file_count: number;
  files: Array<{ path: string; sha256: string }>;
};
assert.equal(approvalLock.lock_id, 'meadow-runtime-lock-v1');
assert.equal(approvalLock.status, 'approved');
assert.equal(approvalLock.preset, 'meadow');
assert.equal(approvalLock.locked_file_count, 231);
assert.equal(approvalLock.files.length, 231);
for (const file of approvalLock.files) {
  assert.equal(sha256(resolve(root, file.path)), file.sha256, file.path);
}

let berryRuntimeSheetCount = 0;
for (const [directory, prefix] of characters) {
  const characterRoot = resolve(berryColorwayRoot, directory);
  const idleRoot = resolve(characterRoot, 'idle');
  assert.deepEqual(
    pngSize(resolve(idleRoot, `${prefix}-idle-berry-v1-strip-48x64.png`)),
    [192, 64],
  );
  const idleMetadata = metadata(
    resolve(idleRoot, `${prefix}-idle-berry-v1-meta.json`),
  );
  assert.equal(idleMetadata.status, 'approved');
  assert.equal(idleMetadata.approval_lock, berryApprovalLockRelative);
  assert.equal(idleMetadata.approved_on, '2026-07-22');
  assert(Array.isArray(idleMetadata.qc));
  idleMetadata.qc.forEach((qc) =>
    assertBerryQc(qc, directory === 'ai-agent-child-boy'),
  );
  berryRuntimeSheetCount += 1;

  for (const action of actions) {
    const actionRoot = resolve(characterRoot, 'actions/v1', action);
    assert.deepEqual(
      pngSize(
        resolve(actionRoot, `${prefix}-${action}-berry-v1-strip-48x64.png`),
      ),
      [192, 64],
    );
    const actionMetadata = metadata(
      resolve(actionRoot, `${prefix}-${action}-berry-v1-meta.json`),
    );
    assert.equal(actionMetadata.status, 'approved');
    assert.equal(actionMetadata.approval_lock, berryApprovalLockRelative);
    assert.equal(actionMetadata.approved_on, '2026-07-22');
    assert(Array.isArray(actionMetadata.qc));
    actionMetadata.qc.forEach((qc) =>
      assertBerryQc(qc, directory === 'ai-agent-child-boy'),
    );
    berryRuntimeSheetCount += 1;
  }

  const movementRoot = resolve(characterRoot, 'moving/v1');
  assert.deepEqual(
    pngSize(
      resolve(
        movementRoot,
        `${prefix}-move-8dir-4frame-berry-v1-48x64.png`,
      ),
    ),
    [192, 512],
  );
  const movementMetadata = metadata(
    resolve(
      movementRoot,
      `${prefix}-move-8dir-4frame-berry-v1-meta.json`,
    ),
  );
  assert.equal(movementMetadata.status, 'approved');
  assert.equal(movementMetadata.approval_lock, berryApprovalLockRelative);
  assert.equal(movementMetadata.approved_on, '2026-07-22');
  assert(!Array.isArray(movementMetadata.qc));
  const directions = Object.values(movementMetadata.qc);
  assert.equal(directions.length, 8);
  directions
    .flat()
    .forEach((qc) =>
      assertBerryQc(qc, directory === 'ai-agent-child-boy'),
    );
  berryRuntimeSheetCount += 1;
}
assert.equal(berryRuntimeSheetCount, 21);

const berryApprovalLock = JSON.parse(
  readFileSync(resolve(root, berryApprovalLockRelative), 'utf8'),
) as {
  lock_id: string;
  status: string;
  preset: string;
  locked_file_count: number;
  files: Array<{ path: string; sha256: string }>;
};
assert.equal(berryApprovalLock.lock_id, 'berry-runtime-lock-v1');
assert.equal(berryApprovalLock.status, 'approved');
assert.equal(berryApprovalLock.preset, 'berry');
assert.equal(berryApprovalLock.locked_file_count, 231);
assert.equal(berryApprovalLock.files.length, 231);
for (const file of berryApprovalLock.files) {
  assert.equal(sha256(resolve(root, file.path)), file.sha256, file.path);
}

// Rabbit plush character (classic fleshy-pink unified 2D/3D colorway + 56-frame 2D + 3D GLB)
assert.deepEqual(AGENT_CHARACTER_VARIANTS, [
  'boy',
  'girl',
  'genderless',
  'rabbit',
]);
assert.equal(isRabbitPresetSupported('classic'), true);
assert.equal(isRabbitPresetSupported('meadow'), false);
assert.equal(isRabbitPresetSupported('berry'), false);

const rabbitRoot = resolve(
  root,
  'assets/design/sprites/characters/v2/ai-agent-child-rabbit',
);
assert.deepEqual(
  pngSize(resolve(rabbitRoot, 'static/rabbit-child-static-plush-v1-48x64.png')),
  [48, 64],
);
assert.deepEqual(
  pngSize(resolve(rabbitRoot, 'idle/rabbit-child-idle-plush-v1-strip-48x64.png')),
  [192, 64],
);
assert.deepEqual(
  pngSize(
    resolve(
      rabbitRoot,
      'moving/v1/rabbit-child-move-8dir-4frame-plush-v1-48x64.png',
    ),
  ),
  [192, 512],
);
for (const action of actions) {
  assert.deepEqual(
    pngSize(
      resolve(
        rabbitRoot,
        'actions/v1',
        action,
        `rabbit-child-${action}-4frame-plush-v1-strip-48x64.png`,
      ),
    ),
    [192, 64],
  );
}

const rabbitGlbBytes = readFileSync(
  resolve(root, 'public/models/characters/rabbit.glb'),
);
assert.equal(rabbitGlbBytes.subarray(0, 4).toString('ascii'), 'glTF');
assert(rabbitGlbBytes.byteLength > 20_000 && rabbitGlbBytes.byteLength < 512_000);

// Unit-verify unified rabbit 2D pixel recolor preserves heart nose, eyes, and blue book
const rabbitClassic = getRabbitColorway('classic');
assert.equal(rabbitClassic.furMain, '#F3D2CC');
assert.equal(rabbitClassic.furCream, '#FDF5F1');
const samplePixels = new Uint8ClampedArray([
  201, 185, 169, 255, // master oatmeal fur -> must recolor to gentle fleshy-pink
  237, 223, 197, 255, // master cream belly -> must recolor to blush-cream
  224, 52, 46, 255,   // red heart nose -> must stay exact
  80, 145, 211, 255,  // blue book prop -> must stay exact
  34, 20, 14, 255,    // dark glossy eye -> must stay exact
]);
recolorRabbitRgbaPixels(samplePixels, rabbitClassic);
assert(
  samplePixels[0] > 230 && samplePixels[0] > samplePixels[1] && samplePixels[1] > samplePixels[2],
  `Expected fleshy-pink main fur, got rgb(${samplePixels[0]},${samplePixels[1]},${samplePixels[2]})`,
);
assert(
  samplePixels[4] >= 245 && samplePixels[5] >= 235 && samplePixels[6] >= 224,
  `Expected blush-cream belly, got rgb(${samplePixels[4]},${samplePixels[5]},${samplePixels[6]})`,
);
assert.deepEqual(Array.from(samplePixels.slice(8, 12)), [224, 52, 46, 255]);
assert.deepEqual(Array.from(samplePixels.slice(12, 16)), [80, 145, 211, 255]);
assert.deepEqual(Array.from(samplePixels.slice(16, 20)), [34, 20, 14, 255]);

console.log(
  'Agent appearance regression passed: classic fallback, exposed Meadow/Berry presets, two 21-sheet sets, two 231-file approval locks, and rabbit 56-frame + 3D GLB + unified recolor',
);
