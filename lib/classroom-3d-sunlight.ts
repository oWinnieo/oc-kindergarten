export type ClassroomSunlightMode = 'auto' | 'custom';

export interface ClassroomSunlightConfig {
  mode: ClassroomSunlightMode;
  /** Key directional sunlight intensity (0.20..3.20) */
  intensity: number;
  /**
   * Horizontal sun azimuth in degrees (0..360):
   *   0°   = Right picture window (+X, East)
   *   90°  = Front (+Z, South)
   *   180° = Left reading wall (-X, West)
   *   270° = Back door wall (-Z, North)
   */
  azimuthDeg: number;
  /** Sun elevation angle above horizon in degrees (12..78) */
  elevationDeg: number;
}

export interface SunlightPreset {
  id: string;
  label: string;
  intensity: number;
  azimuthDeg: number;
  elevationDeg: number;
}

export interface ResolvedClassroomLighting {
  mode: ClassroomSunlightMode;
  hourBucket: number;
  periodLabel: string;
  directionLabel: string;
  effectiveIntensity: number;
  effectiveAzimuthDeg: number;
  effectiveElevationDeg: number;
  sunPosition: [number, number, number];
  sunDirection: [number, number, number];
  sunColorHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  fillColorHex: number;
  fillIntensity: number;
  envIntensity: number;
  indoorLampIntensity: number;
  windowBounceIntensity: number;
  pendantEmissiveIntensity: number;
  courtyardEmissiveIntensity: number;
  sunbeamOpacity: number;
  skyBgHex: number;
  fogHex: number;
  exposure: number;
}

export const SUNLIGHT_STORAGE_KEY = 'oc-kindergarten:3d-sunlight-v1';
export const SUNLIGHT_CHANGE_EVENT = 'oc-kindergarten:3d-sunlight-change';

export const SUNLIGHT_BOUNDS = {
  intensityMin: 0.2,
  intensityMax: 3.2,
  intensityStep: 0.05,
  azimuthMin: 0,
  azimuthMax: 360,
  azimuthStep: 5,
  elevationMin: 12,
  elevationMax: 78,
  elevationStep: 2,
} as const;

export const DEFAULT_SUNLIGHT_CONFIG: ClassroomSunlightConfig = {
  mode: 'auto',
  intensity: 2.18,
  azimuthDeg: 15,
  elevationDeg: 34,
};

export const SUNLIGHT_PRESETS: readonly SunlightPreset[] = [
  { id: 'morning', label: '清晨斜阳', intensity: 1.55, azimuthDeg: 350, elevationDeg: 22 },
  { id: 'afternoon', label: '午后暖阳', intensity: 2.18, azimuthDeg: 15, elevationDeg: 34 },
  { id: 'sunset', label: '黄昏金光', intensity: 1.25, azimuthDeg: 55, elevationDeg: 16 },
  { id: 'night', label: '夜间暖灯', intensity: 0.35, azimuthDeg: 25, elevationDeg: 46 },
] as const;

const SUN_ORBIT_RADIUS = 9.4;
const SUN_TARGET_X = -0.45;
const SUN_TARGET_Y = 0.22;
const SUN_TARGET_Z = 0.25;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function normalizeAzimuth(deg: number): number {
  if (!Number.isFinite(deg)) return DEFAULT_SUNLIGHT_CONFIG.azimuthDeg;
  const wrapped = ((deg % 360) + 360) % 360;
  return wrapped === 360 ? 0 : wrapped;
}

export function sanitizeSunlightConfig(
  raw: Partial<ClassroomSunlightConfig> | null | undefined,
): ClassroomSunlightConfig {
  const mode: ClassroomSunlightMode = raw?.mode === 'custom' ? 'custom' : 'auto';
  const intensity = Number.isFinite(raw?.intensity)
    ? Math.round(
        clamp(
          raw!.intensity as number,
          SUNLIGHT_BOUNDS.intensityMin,
          SUNLIGHT_BOUNDS.intensityMax,
        ) * 100,
      ) / 100
    : DEFAULT_SUNLIGHT_CONFIG.intensity;
  const azimuthDeg = Number.isFinite(raw?.azimuthDeg)
    ? Math.round(normalizeAzimuth(raw!.azimuthDeg as number))
    : DEFAULT_SUNLIGHT_CONFIG.azimuthDeg;
  const elevationDeg = Number.isFinite(raw?.elevationDeg)
    ? Math.round(
        clamp(
          raw!.elevationDeg as number,
          SUNLIGHT_BOUNDS.elevationMin,
          SUNLIGHT_BOUNDS.elevationMax,
        ),
      )
    : DEFAULT_SUNLIGHT_CONFIG.elevationDeg;

  return { mode, intensity, azimuthDeg, elevationDeg };
}

export function loadSunlightConfig(): ClassroomSunlightConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_SUNLIGHT_CONFIG };
  try {
    const raw = window.localStorage.getItem(SUNLIGHT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SUNLIGHT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ClassroomSunlightConfig>;
    return sanitizeSunlightConfig(parsed);
  } catch {
    return { ...DEFAULT_SUNLIGHT_CONFIG };
  }
}

export function saveSunlightConfig(
  config: Partial<ClassroomSunlightConfig>,
): ClassroomSunlightConfig {
  const clean = sanitizeSunlightConfig(config);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SUNLIGHT_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore private-mode storage errors
    }
    window.dispatchEvent(
      new CustomEvent<ClassroomSunlightConfig>(SUNLIGHT_CHANGE_EVENT, {
        detail: clean,
      }),
    );
  }
  return clean;
}

export function describeAzimuthDirection(azimuthDeg: number): string {
  const a = normalizeAzimuth(azimuthDeg);
  if (a < 23 || a >= 338) return '右侧大窗（正东）';
  if (a < 68) return '右前侧（东南）';
  if (a < 113) return '前侧方向（正南）';
  if (a < 158) return '左前侧（西南）';
  if (a < 203) return '左侧阅读墙（正西）';
  if (a < 248) return '左后侧（西北）';
  if (a < 293) return '后门墙（正北）';
  return '右后窗（东北）';
}

interface HourlySolarProfile {
  periodLabel: string;
  intensity: number;
  azimuthDeg: number;
  elevationDeg: number;
  sunColorHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  fillColorHex: number;
  fillIntensity: number;
  envIntensity: number;
  indoorLampIntensity: number;
  windowBounceIntensity: number;
  pendantEmissiveIntensity: number;
  courtyardEmissiveIntensity: number;
  skyBgHex: number;
  fogHex: number;
  exposure: number;
}

/**
 * Hourly lighting lookup table keyed by computer local hour (0..23).
 * Smoothly transitions from sunrise through bright midday, warm golden afternoon,
 * amber sunset, and cozy night-lamp moonlight so the classroom stays vivid 24/7.
 */
function getHourlySolarProfile(hour: number): HourlySolarProfile {
  const h = ((Math.floor(hour) % 24) + 24) % 24;

  // 00:00 - 04:00: Deep cozy night (moonlight + warm classroom lamps)
  if (h <= 4) {
    return {
      periodLabel: '深夜暖灯',
      intensity: 0.36,
      azimuthDeg: 18 + h * 4,
      elevationDeg: 44,
      sunColorHex: 0xa4c8f6,
      hemiSkyHex: 0x5c7ca8,
      hemiGroundHex: 0xdcb482,
      hemiIntensity: 0.56,
      fillColorHex: 0x89aed8,
      fillIntensity: 0.24,
      envIntensity: 0.3,
      indoorLampIntensity: 1.52,
      windowBounceIntensity: 0.22,
      pendantEmissiveIntensity: 1.85,
      courtyardEmissiveIntensity: 0.14,
      skyBgHex: 0x263a56,
      fogHex: 0x2a405d,
      exposure: 1.0,
    };
  }

  // 05:00: Pre-dawn blue hour
  if (h === 5) {
    return {
      periodLabel: '黎明微光',
      intensity: 0.62,
      azimuthDeg: 344,
      elevationDeg: 14,
      sunColorHex: 0xffcfa0,
      hemiSkyHex: 0x99bfe8,
      hemiGroundHex: 0xe6be8a,
      hemiIntensity: 0.66,
      fillColorHex: 0xa7ccf2,
      fillIntensity: 0.28,
      envIntensity: 0.35,
      indoorLampIntensity: 1.15,
      windowBounceIntensity: 0.32,
      pendantEmissiveIntensity: 1.55,
      courtyardEmissiveIntensity: 0.24,
      skyBgHex: 0x7da4cc,
      fogHex: 0x8cb1d6,
      exposure: 1.03,
    };
  }

  // 06:00 - 07:00: Warm sunrise streaming low through right window
  if (h === 6 || h === 7) {
    const t = h - 6; // 0 or 1
    return {
      periodLabel: '清晨日出',
      intensity: 1.08 + t * 0.38,
      azimuthDeg: 348 + t * 8,
      elevationDeg: 16 + t * 7,
      sunColorHex: t === 0 ? 0xffd5a2 : 0xffe4bc,
      hemiSkyHex: 0xc2e0fb,
      hemiGroundHex: 0xf1c78f,
      hemiIntensity: 0.74 + t * 0.06,
      fillColorHex: 0xc2e0fc,
      fillIntensity: 0.3,
      envIntensity: 0.39,
      indoorLampIntensity: 0.9 - t * 0.18,
      windowBounceIntensity: 0.44 + t * 0.1,
      pendantEmissiveIntensity: 1.35 - t * 0.15,
      courtyardEmissiveIntensity: 0.34 + t * 0.06,
      skyBgHex: t === 0 ? 0xc8e0f5 : 0xd6eaf9,
      fogHex: t === 0 ? 0xd2e5f7 : 0xdcedfa,
      exposure: 1.05,
    };
  }

  // 08:00 - 10:00: Fresh bright morning sunlight
  if (h >= 8 && h <= 10) {
    const t = (h - 8) / 2; // 0..1
    return {
      periodLabel: '上午晴光',
      intensity: 1.82 + t * 0.42,
      azimuthDeg: Math.round(4 + t * 22),
      elevationDeg: Math.round(30 + t * 18),
      sunColorHex: 0xfff3dc,
      hemiSkyHex: 0xd4ecff,
      hemiGroundHex: 0xf4ce96,
      hemiIntensity: 0.84 + t * 0.06,
      fillColorHex: 0xd2eaff,
      fillIntensity: 0.34,
      envIntensity: 0.44,
      indoorLampIntensity: 0.65 - t * 0.12,
      windowBounceIntensity: 0.56 + t * 0.08,
      pendantEmissiveIntensity: 1.1,
      courtyardEmissiveIntensity: 0.44,
      skyBgHex: 0xdfeffa,
      fogHex: 0xe6f3fc,
      exposure: 1.07,
    };
  }

  // 11:00 - 13:00: High luminous midday sun
  if (h >= 11 && h <= 13) {
    const t = (h - 11) / 2; // 0..1
    return {
      periodLabel: '正午明光',
      intensity: 2.38 + (h === 12 ? 0.16 : 0.06),
      azimuthDeg: Math.round(36 + t * 28),
      elevationDeg: h === 12 ? 64 : 58,
      sunColorHex: 0xfff8ec,
      hemiSkyHex: 0xdaf0ff,
      hemiGroundHex: 0xf5d49e,
      hemiIntensity: 0.92,
      fillColorHex: 0xd7eeff,
      fillIntensity: 0.38,
      envIntensity: 0.48,
      indoorLampIntensity: 0.48,
      windowBounceIntensity: 0.64,
      pendantEmissiveIntensity: 0.95,
      courtyardEmissiveIntensity: 0.5,
      skyBgHex: 0xdaf0fd,
      fogHex: 0xe4f4fe,
      exposure: 1.09,
    };
  }

  // 14:00 - 16:00: Warm golden afternoon sun
  if (h >= 14 && h <= 16) {
    const t = (h - 14) / 2; // 0..1
    return {
      periodLabel: '午后暖阳',
      intensity: 2.28 - t * 0.36,
      azimuthDeg: Math.round(14 + t * 32),
      elevationDeg: Math.round(42 - t * 14),
      sunColorHex: t > 0.6 ? 0xffe4be : 0xfff0d4,
      hemiSkyHex: 0xd0e9ff,
      hemiGroundHex: 0xf3ca90,
      hemiIntensity: 0.86 - t * 0.06,
      fillColorHex: 0xcde6ff,
      fillIntensity: 0.34,
      envIntensity: 0.44 - t * 0.03,
      indoorLampIntensity: 0.66 + t * 0.18,
      windowBounceIntensity: 0.6 - t * 0.08,
      pendantEmissiveIntensity: 1.25 + t * 0.15,
      courtyardEmissiveIntensity: 0.44 - t * 0.06,
      skyBgHex: t > 0.6 ? 0xe8ebf2 : 0xdfeffa,
      fogHex: t > 0.6 ? 0xedeef4 : 0xe6f3fc,
      exposure: 1.08,
    };
  }

  // 17:00 - 18:00: Amber sunset glow
  if (h === 17 || h === 18) {
    const t = h - 17; // 0 or 1
    return {
      periodLabel: '傍晚夕阳',
      intensity: 1.48 - t * 0.56,
      azimuthDeg: 52 + t * 14,
      elevationDeg: 20 - t * 6,
      sunColorHex: t === 0 ? 0xffcb94 : 0xffae74,
      hemiSkyHex: t === 0 ? 0xbdd2ec : 0x8ea9cf,
      hemiGroundHex: 0xebbb82,
      hemiIntensity: 0.74 - t * 0.1,
      fillColorHex: 0xb0c9ea,
      fillIntensity: 0.28,
      envIntensity: 0.38 - t * 0.05,
      indoorLampIntensity: 1.02 + t * 0.28,
      windowBounceIntensity: 0.44 - t * 0.14,
      pendantEmissiveIntensity: 1.52 + t * 0.2,
      courtyardEmissiveIntensity: 0.3 - t * 0.1,
      skyBgHex: t === 0 ? 0xdfcdb8 : 0x8a89a6,
      fogHex: t === 0 ? 0xe5d4c2 : 0x8d8ea8,
      exposure: 1.05 - t * 0.03,
    };
  }

  // 19:00 - 23:00: Evening moonlight + warm cozy kindergarten lamps
  const late = h >= 21 ? 1 : 0;
  return {
    periodLabel: late ? '夜间暖灯' : '初夜微光',
    intensity: late ? 0.38 : 0.5,
    azimuthDeg: 24 + (h - 19) * 5,
    elevationDeg: 42 + late * 6,
    sunColorHex: 0xa6caf5,
    hemiSkyHex: late ? 0x5c7ca8 : 0x6f90bc,
    hemiGroundHex: 0xdfb785,
    hemiIntensity: late ? 0.56 : 0.62,
    fillColorHex: 0x8bb0da,
    fillIntensity: 0.25,
    envIntensity: 0.31,
    indoorLampIntensity: late ? 1.52 : 1.38,
    windowBounceIntensity: 0.24,
    pendantEmissiveIntensity: 1.82,
    courtyardEmissiveIntensity: late ? 0.15 : 0.2,
    skyBgHex: late ? 0x263a56 : 0x3a5172,
    fogHex: late ? 0x2a405d : 0x40587a,
    exposure: 1.01,
  };
}

function sphericalSunVectors(
  azimuthDeg: number,
  elevationDeg: number,
): {
  sunPosition: [number, number, number];
  sunDirection: [number, number, number];
} {
  const azRad = (normalizeAzimuth(azimuthDeg) * Math.PI) / 180;
  const elRad = (clamp(elevationDeg, SUNLIGHT_BOUNDS.elevationMin, SUNLIGHT_BOUNDS.elevationMax) * Math.PI) / 180;
  const cosEl = Math.cos(elRad);
  const dx = Math.cos(azRad) * cosEl;
  const dy = Math.sin(elRad);
  const dz = Math.sin(azRad) * cosEl;

  return {
    sunPosition: [
      SUN_TARGET_X + dx * SUN_ORBIT_RADIUS,
      SUN_TARGET_Y + dy * SUN_ORBIT_RADIUS,
      SUN_TARGET_Z + dz * SUN_ORBIT_RADIUS,
    ],
    sunDirection: [dx, dy, dz],
  };
}

/**
 * Computes sunbeam visibility based on how strongly the sun shines through the
 * right picture window (+X) and overall sunlight intensity.
 */
function computeSunbeamOpacity(
  intensity: number,
  azimuthDeg: number,
  elevationDeg: number,
): number {
  const azRad = (normalizeAzimuth(azimuthDeg) * Math.PI) / 180;
  // cos(azRad) is 1.0 when sun is straight outside the right picture window (+X)
  const windowAlign = Math.max(0, Math.cos(azRad));
  const elevFactor = 1 - Math.abs(elevationDeg - 32) / 60;
  const intensityFactor = clamp((intensity - 0.55) / 2.2, 0, 1);
  return Math.round(clamp(windowAlign * Math.max(0.25, elevFactor) * intensityFactor * 0.2, 0, 0.22) * 1000) / 1000;
}

export function resolveClassroomLighting(
  rawConfig: ClassroomSunlightConfig,
  now: Date = new Date(),
): ResolvedClassroomLighting {
  const config = sanitizeSunlightConfig(rawConfig);
  const hourBucket = now.getHours();

  if (config.mode === 'auto') {
    const profile = getHourlySolarProfile(hourBucket);
    const { sunPosition, sunDirection } = sphericalSunVectors(
      profile.azimuthDeg,
      profile.elevationDeg,
    );
    const sunbeamOpacity = computeSunbeamOpacity(
      profile.intensity,
      profile.azimuthDeg,
      profile.elevationDeg,
    );

    return {
      mode: 'auto',
      hourBucket,
      periodLabel: profile.periodLabel,
      directionLabel: describeAzimuthDirection(profile.azimuthDeg),
      effectiveIntensity: Math.round(profile.intensity * 100) / 100,
      effectiveAzimuthDeg: profile.azimuthDeg,
      effectiveElevationDeg: profile.elevationDeg,
      sunPosition,
      sunDirection,
      sunColorHex: profile.sunColorHex,
      hemiSkyHex: profile.hemiSkyHex,
      hemiGroundHex: profile.hemiGroundHex,
      hemiIntensity: profile.hemiIntensity,
      fillColorHex: profile.fillColorHex,
      fillIntensity: profile.fillIntensity,
      envIntensity: profile.envIntensity,
      indoorLampIntensity: profile.indoorLampIntensity,
      windowBounceIntensity: profile.windowBounceIntensity,
      pendantEmissiveIntensity: profile.pendantEmissiveIntensity,
      courtyardEmissiveIntensity: profile.courtyardEmissiveIntensity,
      sunbeamOpacity,
      skyBgHex: profile.skyBgHex,
      fogHex: profile.fogHex,
      exposure: profile.exposure,
    };
  }

  // Custom mode: smoothly derive color warmth, ambient fill, and indoor lamp balance
  // from the user's chosen intensity & elevation angle
  const intensity = config.intensity;
  const azimuthDeg = config.azimuthDeg;
  const elevationDeg = config.elevationDeg;
  const { sunPosition, sunDirection } = sphericalSunVectors(azimuthDeg, elevationDeg);

  const isLowSun = elevationDeg <= 22;
  const isDim = intensity <= 0.65;
  const sunColorHex = isDim
    ? 0xb4d2f6
    : isLowSun
      ? 0xffd29e
      : elevationDeg >= 52
        ? 0xfff8ec
        : 0xfff0d4;
  const hemiSkyHex = isDim ? 0x6f8eb8 : isLowSun ? 0xc7def5 : 0xd2ebff;
  const hemiGroundHex = 0xf2ca92;
  const hemiIntensity = clamp(0.54 + (intensity / 3.2) * 0.42, 0.52, 0.98);
  const fillColorHex = isDim ? 0x94b7de : 0xcfe8ff;
  const fillIntensity = clamp(0.22 + (intensity / 3.2) * 0.18, 0.22, 0.42);
  const envIntensity = clamp(0.3 + (intensity / 3.2) * 0.2, 0.3, 0.52);
  // Automatically warm up indoor lamps when custom sunlight is dimmed
  const indoorLampIntensity = clamp(1.5 - intensity * 0.38, 0.45, 1.55);
  const windowBounceIntensity = clamp(
    0.22 + Math.max(0, Math.cos((azimuthDeg * Math.PI) / 180)) * intensity * 0.24,
    0.2,
    0.8,
  );
  const pendantEmissiveIntensity = clamp(1.85 - intensity * 0.28, 0.95, 1.85);
  const courtyardEmissiveIntensity = clamp(0.16 + (intensity / 3.2) * 0.38, 0.16, 0.54);
  const sunbeamOpacity = computeSunbeamOpacity(intensity, azimuthDeg, elevationDeg);
  const skyBgHex = isDim ? 0x354d6e : isLowSun ? 0xe8d9c8 : 0xdfeffa;
  const fogHex = isDim ? 0x3b5476 : isLowSun ? 0xecdfd0 : 0xe6f3fc;
  const exposure = clamp(1.0 + (intensity / 3.2) * 0.1, 1.0, 1.12);

  return {
    mode: 'custom',
    hourBucket,
    periodLabel: isDim
      ? '自定义微光'
      : isLowSun
        ? '自定义低角暖阳'
        : intensity >= 2.5
          ? '自定义强光'
          : '自定义日光',
    directionLabel: describeAzimuthDirection(azimuthDeg),
    effectiveIntensity: intensity,
    effectiveAzimuthDeg: azimuthDeg,
    effectiveElevationDeg: elevationDeg,
    sunPosition,
    sunDirection,
    sunColorHex,
    hemiSkyHex,
    hemiGroundHex,
    hemiIntensity,
    fillColorHex,
    fillIntensity,
    envIntensity,
    indoorLampIntensity,
    windowBounceIntensity,
    pendantEmissiveIntensity,
    courtyardEmissiveIntensity,
    sunbeamOpacity,
    skyBgHex,
    fogHex,
    exposure,
  };
}

/**
 * Returns milliseconds remaining until the next local clock hour boundary (for 1-hour auto updates).
 */
export function msUntilNextHour(now: Date = new Date()): number {
  const next = new Date(now.getTime());
  next.setMinutes(0, 0, 0);
  next.setHours(next.getHours() + 1);
  const diff = next.getTime() - now.getTime();
  return diff > 500 ? diff : 3_600_000;
}

export function formatHourLabel(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return `${String(h).padStart(2, '0')}:00`;
}
