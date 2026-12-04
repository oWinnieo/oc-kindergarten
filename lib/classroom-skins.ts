/**
 * Classroom festive skin registry.
 *
 * A skin is a self-contained decoration package that can be swapped without touching
 * the base classroom. Each skin declares which layers it provides:
 *   - outdoor3D: weather / scenery effects that only exist outside the 3D windows
 *   - indoor3D:  festive decorations inside the 3D classroom
 *   - indoor2D:  festive decorations drawn on the 2D pixel classroom (no weather)
 *
 * Renderers look the layers up by skin id (see lib/classroom-3d-skins.ts and
 * lib/classroom-2d-scene.ts), so adding a future holiday only needs a new entry here
 * plus its layer builders.
 */

export type ClassroomSkinId = 'default' | 'christmas';
export type ClassroomSkinPreference = 'auto' | ClassroomSkinId;

export interface ClassroomSkinSeason {
  /** Inclusive start, month 1..12 */
  startMonth: number;
  startDay: number;
  /** Inclusive end, month 1..12 (may wrap past new year) */
  endMonth: number;
  endDay: number;
}

/**
 * A decoration that characters cannot walk through. The same obstacle is expressed
 * in 3D world metres (physics collider) and in 2D walkability tiles [column, row].
 */
export interface ClassroomSkinObstacle {
  id: string;
  world3D: { minX: number; maxX: number; minZ: number; maxZ: number; topY: number };
  tiles2D: ReadonlyArray<readonly [number, number]>;
}

/** Christmas tree in the front-right corner (3D) / bottom-right corner (2D). */
export const CHRISTMAS_TREE_OBSTACLE: ClassroomSkinObstacle = {
  id: 'christmas-tree',
  world3D: { minX: 3.16, maxX: 3.96, minZ: 1.42, maxZ: 2.2, topY: 1.32 },
  tiles2D: [
    [15, 7],
    [15, 8],
  ],
};

export interface ClassroomSkinDefinition {
  id: ClassroomSkinId;
  label: string;
  emoji: string;
  description: string;
  /** Season in which "auto" picks this skin; null = never auto-selected */
  season: ClassroomSkinSeason | null;
  layers: {
    outdoor3D: {
      snowfall: boolean;
      sillSnow: boolean;
      snowyScenery: boolean;
    } | null;
    indoor3D: boolean;
    indoor2D: boolean;
  };
  /** Solid decorations (blocking both 3D physics and 2D walking) */
  obstacles: readonly ClassroomSkinObstacle[];
}

export const CLASSROOM_SKINS: readonly ClassroomSkinDefinition[] = [
  {
    id: 'default',
    label: '平常',
    emoji: '🏫',
    description: '日常教室，没有节日装饰。',
    season: null,
    layers: { outdoor3D: null, indoor3D: false, indoor2D: false },
    obstacles: [],
  },
  {
    id: 'christmas',
    label: '圣诞节',
    emoji: '🎄',
    description: '3D：窗外飘雪、窗台积雪与室内圣诞装饰；2D：室内圣诞装饰。',
    season: { startMonth: 12, startDay: 1, endMonth: 12, endDay: 31 },
    layers: {
      outdoor3D: { snowfall: true, sillSnow: true, snowyScenery: true },
      indoor3D: true,
      indoor2D: true,
    },
    obstacles: [CHRISTMAS_TREE_OBSTACLE],
  },
] as const;

export const SKIN_STORAGE_KEY = 'oc-kindergarten:classroom-skin-v1';
export const SKIN_CHANGE_EVENT = 'oc-kindergarten:classroom-skin-change';
export const DEFAULT_SKIN_PREFERENCE: ClassroomSkinPreference = 'auto';

export function getClassroomSkin(id: ClassroomSkinId): ClassroomSkinDefinition {
  return CLASSROOM_SKINS.find((skin) => skin.id === id) ?? CLASSROOM_SKINS[0];
}

export function sanitizeSkinPreference(raw: unknown): ClassroomSkinPreference {
  if (raw === 'auto') return 'auto';
  if (typeof raw === 'string' && CLASSROOM_SKINS.some((skin) => skin.id === raw)) {
    return raw as ClassroomSkinId;
  }
  return DEFAULT_SKIN_PREFERENCE;
}

function dayKey(month: number, day: number): number {
  return month * 100 + day;
}

export function isDateInSkinSeason(season: ClassroomSkinSeason, now: Date): boolean {
  const today = dayKey(now.getMonth() + 1, now.getDate());
  const start = dayKey(season.startMonth, season.startDay);
  const end = dayKey(season.endMonth, season.endDay);
  return start <= end ? today >= start && today <= end : today >= start || today <= end;
}

/** Resolves the preference ("auto" follows the calendar) to a concrete skin id. */
export function resolveClassroomSkin(
  preference: ClassroomSkinPreference,
  now: Date = new Date(),
): ClassroomSkinId {
  const pref = sanitizeSkinPreference(preference);
  if (pref !== 'auto') return pref;
  for (const skin of CLASSROOM_SKINS) {
    if (skin.season && isDateInSkinSeason(skin.season, now)) return skin.id;
  }
  return 'default';
}

export function loadSkinPreference(): ClassroomSkinPreference {
  if (typeof window === 'undefined') return DEFAULT_SKIN_PREFERENCE;
  try {
    return sanitizeSkinPreference(window.localStorage.getItem(SKIN_STORAGE_KEY));
  } catch {
    return DEFAULT_SKIN_PREFERENCE;
  }
}

export function saveSkinPreference(preference: ClassroomSkinPreference): ClassroomSkinPreference {
  const clean = sanitizeSkinPreference(preference);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SKIN_STORAGE_KEY, clean);
    } catch {
      // Ignore private-mode storage errors
    }
    window.dispatchEvent(
      new CustomEvent<ClassroomSkinPreference>(SKIN_CHANGE_EVENT, { detail: clean }),
    );
  }
  return clean;
}

/**
 * Subscribes to skin preference changes (same tab + other tabs).
 * Returns an unsubscribe function.
 */
export function subscribeSkinPreference(
  listener: (preference: ClassroomSkinPreference) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (event: Event) => {
    listener(sanitizeSkinPreference((event as CustomEvent<unknown>).detail));
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === SKIN_STORAGE_KEY) listener(loadSkinPreference());
  };
  window.addEventListener(SKIN_CHANGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SKIN_CHANGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
