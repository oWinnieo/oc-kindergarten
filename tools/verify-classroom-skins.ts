import assert from 'node:assert/strict';

import {
  autoSkyPhaseForHour,
  customSkyPhase,
  DEFAULT_SUNLIGHT_CONFIG,
  resolveClassroomLighting,
  SUNLIGHT_PRESETS,
} from '../lib/classroom-3d-sunlight';
import { CLASSROOM_2D_WINDOW } from '../lib/classroom-2d-scene';
import {
  CLASSROOM_SKINS,
  getClassroomSkin,
  resolveClassroomSkin,
  sanitizeSkinPreference,
} from '../lib/classroom-skins';

function at(month: number, day: number, hour = 12): Date {
  return new Date(2026, month - 1, day, hour, 0, 0, 0);
}

// --- Skin registry & calendar resolution
assert.ok(CLASSROOM_SKINS.some((s) => s.id === 'default'), 'default skin exists');
const christmas = getClassroomSkin('christmas');
assert.equal(christmas.layers.indoor2D, true, 'christmas has 2D indoor decor');
assert.equal(christmas.layers.indoor3D, true, 'christmas has 3D indoor decor');
assert.equal(christmas.layers.outdoor3D?.snowfall, true, 'christmas 3D outdoor snowfall');
assert.equal(christmas.layers.outdoor3D?.sillSnow, true, 'christmas 3D sill snow');
assert.equal(getClassroomSkin('default').layers.outdoor3D, null, 'default skin has no weather');

assert.equal(resolveClassroomSkin('auto', at(12, 4)), 'christmas');
assert.equal(resolveClassroomSkin('auto', at(12, 1)), 'christmas');
assert.equal(resolveClassroomSkin('auto', at(12, 31)), 'christmas');
assert.equal(resolveClassroomSkin('auto', at(11, 30)), 'default');
assert.equal(resolveClassroomSkin('auto', at(1, 1)), 'default');
assert.equal(resolveClassroomSkin('auto', at(7, 15)), 'default');
assert.equal(resolveClassroomSkin('christmas', at(7, 15)), 'christmas', 'manual skin ignores season');
assert.equal(resolveClassroomSkin('default', at(12, 24)), 'default', 'manual default beats season');
assert.equal(sanitizeSkinPreference('bogus'), 'auto');
assert.equal(sanitizeSkinPreference(null), 'auto');
assert.equal(sanitizeSkinPreference('christmas'), 'christmas');

// --- Night theme drives the window scenery in both auto and custom mode
for (const h of [19, 20, 21, 22, 23, 0, 1, 2, 3, 4]) {
  assert.equal(autoSkyPhaseForHour(h), 'night', `auto ${h}:00 is night`);
}
for (const h of [5, 17, 18]) assert.equal(autoSkyPhaseForHour(h), 'dusk', `auto ${h}:00 is dusk`);
for (const h of [8, 12, 15]) assert.equal(autoSkyPhaseForHour(h), 'day', `auto ${h}:00 is day`);

const autoNight = resolveClassroomLighting({ ...DEFAULT_SUNLIGHT_CONFIG, mode: 'auto' }, at(12, 4, 22));
assert.equal(autoNight.skyPhase, 'night');
const autoNoon = resolveClassroomLighting({ ...DEFAULT_SUNLIGHT_CONFIG, mode: 'auto' }, at(12, 4, 12));
assert.equal(autoNoon.skyPhase, 'day');

const nightPreset = SUNLIGHT_PRESETS.find((p) => p.id === 'night');
assert.ok(nightPreset, 'night preset exists');
const customNight = resolveClassroomLighting(
  { ...DEFAULT_SUNLIGHT_CONFIG, mode: 'custom', ...nightPreset },
  at(12, 4, 12),
);
assert.equal(customNight.skyPhase, 'night', 'custom night preset shows night scenery even at noon');
assert.match(customNight.periodLabel, /夜|月光/);
assert.equal(customSkyPhase(0.85, 40), 'night');
assert.equal(customSkyPhase(3.2, 22), 'dusk');
assert.equal(customSkyPhase(4.0, 32), 'day');
const customDayAtMidnight = resolveClassroomLighting(
  { ...DEFAULT_SUNLIGHT_CONFIG, mode: 'custom', intensity: 4.0, elevationDeg: 40 },
  at(12, 4, 0),
);
assert.equal(customDayAtMidnight.skyPhase, 'day', 'custom bright sun stays day regardless of clock');

// --- 2D window sits on the top wall, right of the door (x 296..360), inside the canvas
assert.ok(CLASSROOM_2D_WINDOW.x > 360 + 8, '2D window clears the door');
assert.ok(CLASSROOM_2D_WINDOW.x + CLASSROOM_2D_WINDOW.w + 8 <= 512, '2D window fits the canvas');
assert.ok(CLASSROOM_2D_WINDOW.y + CLASSROOM_2D_WINDOW.h <= 60, '2D window stays on the wall band');

console.log('verify-classroom-skins: ok');
