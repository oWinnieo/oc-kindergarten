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
  sunPhysicalIntensity: number;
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
  intensityMax: 5.0,
  intensityStep: 0.1,
  azimuthMin: 0,
  azimuthMax: 360,
  azimuthStep: 5,
  elevationMin: 12,
  elevationMax: 78,
  elevationStep: 2,
} as const;

export const DEFAULT_SUNLIGHT_CONFIG: ClassroomSunlightConfig = {
  mode: 'auto',
  intensity: 3.4,
  azimuthDeg: 15,
  elevationDeg: 32,
};

export const SUNLIGHT_PRESETS: readonly SunlightPreset[] = [
  { id: 'morning', label: '清晨斜阳', intensity: 2.6, azimuthDeg: 350, elevationDeg: 22 },
  { id: 'afternoon', label: '午后暖阳', intensity: 3.4, azimuthDeg: 15, elevationDeg: 32 },
  { id: 'sunset', label: '黄昏金光', intensity: 2.4, azimuthDeg: 45, elevationDeg: 16 },
  { id: 'night', label: '夜间暖灯', intensity: 0.45, azimuthDeg: 25, elevationDeg: 46 },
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
function computePhysicalSunPower(sliderIntensity: number, elevationDeg: number): number {
  const elRad = (clamp(elevationDeg, SUNLIGHT_BOUNDS.elevationMin, SUNLIGHT_BOUNDS.elevationMax) * Math.PI) / 180;
  // Compensate gently for low-elevation grazing angle so sunrise/sunset rays still blaze vividly
  const grazingBoost = clamp(0.62 / Math.max(0.28, Math.sin(elRad)), 1.0, 1.48);
  const basePower = Math.pow(Math.max(0.2, sliderIntensity), 1.22) * 1.85;
  return Math.round(clamp(basePower * grazingBoost, 0.45, 16.5) * 100) / 100;
}

/**
 * Hourly lighting lookup table keyed by computer local hour (0..23).
 * Calibrated for Three.js physically-based 1/PI diffuse + AgX tone mapping
 * so daytime sunlight pools blaze warmly and brightly across the classroom.
 */
function getHourlySolarProfile(hour: number): HourlySolarProfile {
  const h = ((Math.floor(hour) % 24) + 24) % 24;

  // 00:00 - 04:00: Cozy night (moonlight + warm classroom lamps)
  if (h <= 4) {
    return {
      periodLabel: '深夜暖灯',
      intensity: 0.45,
      azimuthDeg: 18 + h * 4,
      elevationDeg: 44,
      sunColorHex: 0xaad0ff,
      hemiSkyHex: 0x6c8db8,
      hemiGroundHex: 0xe3ba84,
      hemiIntensity: 0.66,
      fillColorHex: 0x94bae6,
      fillIntensity: 0.28,
      envIntensity: 0.34,
      indoorLampIntensity: 1.72,
      windowBounceIntensity: 0.35,
      pendantEmissiveIntensity: 1.95,
      courtyardEmissiveIntensity: 0.16,
      skyBgHex: 0x2a405e,
      fogHex: 0x2f4666,
      exposure: 1.08,
    };
  }

  // 05:00: Pre-dawn blue hour
  if (h === 5) {
    return {
      periodLabel: '黎明微光',
      intensity: 1.0,
      azimuthDeg: 344,
      elevationDeg: 15,
      sunColorHex: 0xffd29e,
      hemiSkyHex: 0xa7cdf2,
      hemiGroundHex: 0xebc28c,
      hemiIntensity: 0.72,
      fillColorHex: 0xb0d4f7,
      fillIntensity: 0.28,
      envIntensity: 0.38,
      indoorLampIntensity: 1.25,
      windowBounceIntensity: 0.75,
      pendantEmissiveIntensity: 1.6,
      courtyardEmissiveIntensity: 0.3,
      skyBgHex: 0x89b1d8,
      fogHex: 0x96bce0,
      exposure: 1.12,
    };
  }

  // 06:00 - 07:00: Luminous warm sunrise streaming through right window
  if (h === 6 || h === 7) {
    const t = h - 6;
    return {
      periodLabel: '清晨日出',
      intensity: 1.85 + t * 0.65,
      azimuthDeg: 348 + t * 8,
      elevationDeg: 18 + t * 6,
      sunColorHex: t === 0 ? 0xffd394 : 0xffe2ad,
      hemiSkyHex: 0xc2e2fc,
      hemiGroundHex: 0xf1c78c,
      hemiIntensity: 0.76 + t * 0.04,
      fillColorHex: 0xc0dffb,
      fillIntensity: 0.24,
      envIntensity: 0.4,
      indoorLampIntensity: 0.92 - t * 0.18,
      windowBounceIntensity: 1.25 + t * 0.35,
      pendantEmissiveIntensity: 1.35 - t * 0.15,
      courtyardEmissiveIntensity: 0.48 + t * 0.08,
      skyBgHex: t === 0 ? 0xcde4f7 : 0xd9eefc,
      fogHex: t === 0 ? 0xd6e9f9 : 0xe0f2fd,
      exposure: 1.15 + t * 0.03,
    };
  }

  // 08:00 - 10:00: Bright crisp morning sunshine
  if (h >= 8 && h <= 10) {
    const t = (h - 8) / 2;
    return {
      periodLabel: '上午晴光',
      intensity: 2.8 + t * 0.75,
      azimuthDeg: Math.round(4 + t * 18),
      elevationDeg: Math.round(25 + t * 13),
      sunColorHex: 0xffe8b8,
      hemiSkyHex: 0xc2e3fc,
      hemiGroundHex: 0xeec58a,
      hemiIntensity: 0.8 + t * 0.06,
      fillColorHex: 0xc2e2fc,
      fillIntensity: 0.22,
      envIntensity: 0.42,
      indoorLampIntensity: 0.68 - t * 0.12,
      windowBounceIntensity: 1.75 + t * 0.35,
      pendantEmissiveIntensity: 1.1,
      courtyardEmissiveIntensity: 0.6,
      skyBgHex: 0xd9eefc,
      fogHex: 0xe3f3fe,
      exposure: 1.19 + t * 0.04,
    };
  }

  // 11:00 - 13:00: Radiant high midday sunshine
  if (h >= 11 && h <= 13) {
    const t = (h - 11) / 2;
    return {
      periodLabel: '正午明光',
      intensity: 3.75 + (h === 12 ? 0.25 : 0.1),
      azimuthDeg: Math.round(22 + t * 18),
      elevationDeg: h === 12 ? 44 : 40,
      sunColorHex: 0xfff3d4,
      hemiSkyHex: 0xcbe8ff,
      hemiGroundHex: 0xf2cb90,
      hemiIntensity: 0.88,
      fillColorHex: 0xc8e6ff,
      fillIntensity: 0.24,
      envIntensity: 0.46,
      indoorLampIntensity: 0.52,
      windowBounceIntensity: 2.25,
      pendantEmissiveIntensity: 0.95,
      courtyardEmissiveIntensity: 0.68,
      skyBgHex: 0xd6effe,
      fogHex: 0xe2f5ff,
      exposure: 1.24,
    };
  }

  // 14:00 - 16:00: Bright warm golden afternoon sunshine
  if (h >= 14 && h <= 16) {
    const t = (h - 14) / 2;
    return {
      periodLabel: '午后暖阳',
      intensity: 3.55 - t * 0.65,
      azimuthDeg: Math.round(12 + t * 24),
      elevationDeg: Math.round(33 - t * 11),
      sunColorHex: t > 0.6 ? 0xffd18a : 0xffe2a4,
      hemiSkyHex: 0xc0e1fa,
      hemiGroundHex: 0xedc286,
      hemiIntensity: 0.82 - t * 0.06,
      fillColorHex: 0xbedffa,
      fillIntensity: 0.22,
      envIntensity: 0.42 - t * 0.02,
      indoorLampIntensity: 0.68 + t * 0.22,
      windowBounceIntensity: 2.05 - t * 0.35,
      pendantEmissiveIntensity: 1.2 + t * 0.2,
      courtyardEmissiveIntensity: 0.62 - t * 0.08,
      skyBgHex: t > 0.6 ? 0xebe2d6 : 0xd8eefc,
      fogHex: t > 0.6 ? 0xf0e7dc : 0xe3f3fe,
      exposure: 1.22 - t * 0.03,
    };
  }

  // 17:00 - 18:00: Glowing amber sunset
  if (h === 17 || h === 18) {
    const t = h - 17;
    return {
      periodLabel: '傍晚夕阳',
      intensity: 2.45 - t * 0.85,
      azimuthDeg: 44 + t * 14,
      elevationDeg: 19 - t * 5,
      sunColorHex: t === 0 ? 0xffc780 : 0xffaa68,
      hemiSkyHex: t === 0 ? 0xc2d6f0 : 0x99b3d8,
      hemiGroundHex: 0xebb97d,
      hemiIntensity: 0.74 - t * 0.08,
      fillColorHex: 0xb6cfee,
      fillIntensity: 0.24,
      envIntensity: 0.38 - t * 0.04,
      indoorLampIntensity: 1.05 + t * 0.32,
      windowBounceIntensity: 1.35 - t * 0.45,
      pendantEmissiveIntensity: 1.55 + t * 0.22,
      courtyardEmissiveIntensity: 0.42 - t * 0.14,
      skyBgHex: t === 0 ? 0xe5d3be : 0x9594b0,
      fogHex: t === 0 ? 0xebd9c6 : 0x9998b4,
      exposure: 1.16 - t * 0.04,
    };
  }

  // 19:00 - 23:00: Evening moonlight + warm cozy kindergarten lamps
  const late = h >= 21 ? 1 : 0;
  return {
    periodLabel: late ? '夜间暖灯' : '初夜微光',
    intensity: late ? 0.45 : 0.65,
    azimuthDeg: 24 + (h - 19) * 5,
    elevationDeg: 42 + late * 6,
    sunColorHex: 0xadd2fc,
    hemiSkyHex: late ? 0x6c8db8 : 0x7e9fc8,
    hemiGroundHex: 0xe3ba84,
    hemiIntensity: late ? 0.66 : 0.7,
    fillColorHex: 0x94bae6,
    fillIntensity: 0.28,
    envIntensity: 0.34,
    indoorLampIntensity: late ? 1.72 : 1.55,
    windowBounceIntensity: 0.38,
    pendantEmissiveIntensity: 1.92,
    courtyardEmissiveIntensity: late ? 0.16 : 0.24,
    skyBgHex: late ? 0x2a405e : 0x415a7e,
    fogHex: late ? 0x2f4666 : 0x476186,
    exposure: 1.08,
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
  const elevFactor = 1 - Math.abs(elevationDeg - 30) / 64;
  const intensityFactor = clamp((intensity - 0.5) / 3.2, 0, 1.25);
  return Math.round(clamp(windowAlign * Math.max(0.3, elevFactor) * intensityFactor * 0.36, 0, 0.4) * 1000) / 1000;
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

    const sunPhysicalIntensity = computePhysicalSunPower(profile.intensity, profile.elevationDeg);
    return {
      mode: 'auto',
      hourBucket,
      periodLabel: profile.periodLabel,
      directionLabel: describeAzimuthDirection(profile.azimuthDeg),
      effectiveIntensity: Math.round(profile.intensity * 100) / 100,
      effectiveAzimuthDeg: profile.azimuthDeg,
      effectiveElevationDeg: profile.elevationDeg,
      sunPhysicalIntensity,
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

  const isLowSun = elevationDeg <= 24;
  const isDim = intensity <= 0.75;
  const normStrength = clamp((intensity - 0.2) / 4.8, 0, 1);
  // Physically calibrated directional sun power (up to ~15-16.5 at max slider) so
  // sunlit floorboards, window pools, and character highlights genuinely glow under AgX
  const sunPhysicalIntensity = computePhysicalSunPower(intensity, elevationDeg);
  const sunColorHex = isDim
    ? 0xb0d3fa
    : isLowSun
      ? 0xffcb82
      : elevationDeg >= 52
        ? 0xfff5d8
        : 0xffe4a8;
  const hemiSkyHex = isDim ? 0x6f90bc : isLowSun ? 0xc0daf5 : 0xc4e4fc;
  const hemiGroundHex = 0xeec488;
  // Bright airy daylight room ambient (0.68..0.88) while directional sun reaches 7..16 for strong contrast
  const hemiIntensity = clamp(0.66 + normStrength * 0.22, 0.64, 0.9);
  const fillColorHex = isDim ? 0x94bae6 : 0xc0e1fb;
  const fillIntensity = clamp(0.24 - normStrength * 0.04, 0.18, 0.28);
  const envIntensity = clamp(0.34 + normStrength * 0.14, 0.32, 0.5);
  // Warm indoor lamps brighten when sunlight is dimmed and ease back in bright sunlight
  const indoorLampIntensity = clamp(1.75 - normStrength * 1.25, 0.45, 1.75);
  const windowBounceIntensity = clamp(
    0.35 + Math.max(0.15, Math.cos((azimuthDeg * Math.PI) / 180)) * normStrength * 2.55,
    0.3,
    2.9,
  );
  const pendantEmissiveIntensity = clamp(1.92 - normStrength * 0.95, 0.92, 1.95);
  const courtyardEmissiveIntensity = clamp(0.18 + normStrength * 0.62, 0.18, 0.82);
  const sunbeamOpacity = computeSunbeamOpacity(intensity, azimuthDeg, elevationDeg);
  const skyBgHex = isDim ? 0x2e4666 : isLowSun ? 0xe9d9c4 : 0xd8effd;
  const fogHex = isDim ? 0x344e70 : isLowSun ? 0xeee0cd : 0xe3f4fe;
  const exposure = clamp(1.08 + normStrength * 0.2, 1.08, 1.28);

  return {
    mode: 'custom',
    hourBucket,
    periodLabel: isDim
      ? '自定义微光'
      : isLowSun
        ? '自定义低角暖阳'
        : intensity >= 3.8
          ? '自定义炽烈强光'
          : '自定义明朗日光',
    directionLabel: describeAzimuthDirection(azimuthDeg),
    effectiveIntensity: intensity,
    effectiveAzimuthDeg: azimuthDeg,
    effectiveElevationDeg: elevationDeg,
    sunPhysicalIntensity,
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
