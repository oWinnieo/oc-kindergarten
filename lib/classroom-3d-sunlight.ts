export type ClassroomSunlightMode = 'auto' | 'custom';

export interface ClassroomSunlightConfig {
  mode: ClassroomSunlightMode;
  /** Key directional sunlight intensity (0.20..6.00) */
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
  /** Custom mode indoor classroom lamp switch (defaults to true) */
  indoorLightsOn: boolean;
}

export interface SunlightPreset {
  id: string;
  label: string;
  intensity: number;
  azimuthDeg: number;
  elevationDeg: number;
}

/**
 * Outdoor scenery phase shown through the classroom windows.
 * "night" is used whenever the lighting theme is a night theme, in both auto and
 * custom mode, so the windows always show a night landscape at night.
 */
export type ClassroomSkyPhase = 'day' | 'dusk' | 'night';

export interface ResolvedClassroomLighting {
  mode: ClassroomSunlightMode;
  hourBucket: number;
  periodLabel: string;
  skyPhase: ClassroomSkyPhase;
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
  indoorLightsActive: boolean;
  indoorLampIntensity: number;
  indoorCenterLampIntensity: number;
  indoorRightLampIntensity: number;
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
  intensityMax: 6.0,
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
  intensity: 4.0,
  azimuthDeg: 15,
  elevationDeg: 32,
  indoorLightsOn: true,
};

export const SUNLIGHT_PRESETS: readonly SunlightPreset[] = [
  { id: 'morning', label: '清晨斜阳', intensity: 3.2, azimuthDeg: 350, elevationDeg: 22 },
  { id: 'afternoon', label: '午后暖阳', intensity: 4.0, azimuthDeg: 15, elevationDeg: 32 },
  { id: 'sunset', label: '黄昏金光', intensity: 2.8, azimuthDeg: 45, elevationDeg: 16 },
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

  const indoorLightsOn =
    typeof raw?.indoorLightsOn === 'boolean'
      ? raw.indoorLightsOn
      : DEFAULT_SUNLIGHT_CONFIG.indoorLightsOn;

  return { mode, intensity, azimuthDeg, elevationDeg, indoorLightsOn };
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
export function isAutoIndoorLightsHour(hour: number): boolean {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  // Auto-on from sunset/evening through night and early morning (17:00..07:59)
  return h >= 17 || h <= 7;
}

/** Auto mode: 19:00..04:59 are night themes, 05:00 / 17:00 / 18:00 are dusk-dawn. */
export function autoSkyPhaseForHour(hour: number): ClassroomSkyPhase {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 19 || h <= 4) return 'night';
  if (h === 5 || h === 17 || h === 18) return 'dusk';
  return 'day';
}

/** Custom mode: dim sunlight is the night theme; low sun angle is dusk. */
export function customSkyPhase(intensity: number, elevationDeg: number): ClassroomSkyPhase {
  if (intensity <= 0.85) return 'night';
  if (elevationDeg <= 24) return 'dusk';
  return 'day';
}

function computePhysicalSunPower(sliderIntensity: number, elevationDeg: number): number {
  const elRad = (clamp(elevationDeg, SUNLIGHT_BOUNDS.elevationMin, SUNLIGHT_BOUNDS.elevationMax) * Math.PI) / 180;
  // Compensate for grazing incidence so low-angle sunrise/sunset rays blaze vividly
  const grazingBoost = clamp(0.68 / Math.max(0.28, Math.sin(elRad)), 1.0, 1.55);
  const basePower = Math.pow(Math.max(0.2, sliderIntensity), 1.24) * 2.45;
  return Math.round(clamp(basePower * grazingBoost, 0.5, 22.5) * 100) / 100;
}

/**
 * Hourly lighting lookup table keyed by computer local hour (0..23).
 * Daytime hours deliver bright, luminous sunshine; 17:00..07:59 automatically
 * switch on the warm classroom indoor lamp fixtures.
 */
function getHourlySolarProfile(hour: number): HourlySolarProfile {
  const h = ((Math.floor(hour) % 24) + 24) % 24;

  // 00:00 - 04:00: Cozy night (silvery moonlight + strong warm indoor classroom lamps)
  if (h <= 4) {
    return {
      periodLabel: '深夜暖灯',
      intensity: 0.45,
      azimuthDeg: 18 + h * 4,
      elevationDeg: 44,
      sunColorHex: 0xaad0ff,
      hemiSkyHex: 0x6f90bc,
      hemiGroundHex: 0xebb978,
      hemiIntensity: 0.68,
      fillColorHex: 0x94bae6,
      fillIntensity: 0.28,
      envIntensity: 0.36,
      indoorLampIntensity: 8.6,
      windowBounceIntensity: 0.35,
      pendantEmissiveIntensity: 2.8,
      courtyardEmissiveIntensity: 0.16,
      skyBgHex: 0x263b58,
      fogHex: 0x2b4261,
      exposure: 1.15,
    };
  }

  // 05:00: Pre-dawn blue hour with warm classroom lamps still on
  if (h === 5) {
    return {
      periodLabel: '黎明微光',
      intensity: 1.2,
      azimuthDeg: 344,
      elevationDeg: 15,
      sunColorHex: 0xffd29a,
      hemiSkyHex: 0xaed2f5,
      hemiGroundHex: 0xf0c486,
      hemiIntensity: 0.78,
      fillColorHex: 0xb6d8fa,
      fillIntensity: 0.3,
      envIntensity: 0.42,
      indoorLampIntensity: 6.4,
      windowBounceIntensity: 1.0,
      pendantEmissiveIntensity: 2.4,
      courtyardEmissiveIntensity: 0.34,
      skyBgHex: 0x8bb4db,
      fogHex: 0x98bfe2,
      exposure: 1.2,
    };
  }

  // 06:00 - 07:00: Warm sunrise + cozy early-morning indoor lamps
  if (h === 6 || h === 7) {
    const t = h - 6;
    return {
      periodLabel: '清晨日出',
      intensity: 2.3 + t * 0.85,
      azimuthDeg: 348 + t * 8,
      elevationDeg: 18 + t * 6,
      sunColorHex: t === 0 ? 0xffd494 : 0xffe4ae,
      hemiSkyHex: 0xcbe7ff,
      hemiGroundHex: 0xf4cb8e,
      hemiIntensity: 0.88 + t * 0.06,
      fillColorHex: 0xc8e4ff,
      fillIntensity: 0.28,
      envIntensity: 0.46,
      indoorLampIntensity: 5.2 - t * 1.4,
      windowBounceIntensity: 1.85 + t * 0.55,
      pendantEmissiveIntensity: 2.2 - t * 0.3,
      courtyardEmissiveIntensity: 0.56 + t * 0.1,
      skyBgHex: t === 0 ? 0xd2e7f9 : 0xddf1fd,
      fogHex: t === 0 ? 0xdaecfb : 0xe4f4fe,
      exposure: 1.24 + t * 0.04,
    };
  }

  // 08:00 - 10:00: Bright crisp morning sunshine (indoor lamps auto OFF)
  if (h >= 8 && h <= 10) {
    const t = (h - 8) / 2;
    return {
      periodLabel: '上午晴光',
      intensity: 3.4 + t * 0.85,
      azimuthDeg: Math.round(4 + t * 18),
      elevationDeg: Math.round(25 + t * 13),
      sunColorHex: 0xffebb8,
      hemiSkyHex: 0xd0ecff,
      hemiGroundHex: 0xf4cd90,
      hemiIntensity: 0.94 + t * 0.08,
      fillColorHex: 0xcce9ff,
      fillIntensity: 0.26,
      envIntensity: 0.48,
      indoorLampIntensity: 0,
      windowBounceIntensity: 2.6 + t * 0.55,
      pendantEmissiveIntensity: 0.0,
      courtyardEmissiveIntensity: 0.72,
      skyBgHex: 0xdcf1fd,
      fogHex: 0xe6f5ff,
      exposure: 1.28 + t * 0.05,
    };
  }

  // 11:00 - 13:00: Radiant high midday sunshine (indoor lamps auto OFF)
  if (h >= 11 && h <= 13) {
    const t = (h - 11) / 2;
    return {
      periodLabel: '正午明光',
      intensity: 4.5 + (h === 12 ? 0.35 : 0.15),
      azimuthDeg: Math.round(22 + t * 18),
      elevationDeg: h === 12 ? 44 : 40,
      sunColorHex: 0xfff5d8,
      hemiSkyHex: 0xd8f0ff,
      hemiGroundHex: 0xf6d396,
      hemiIntensity: 1.06,
      fillColorHex: 0xd4eeff,
      fillIntensity: 0.3,
      envIntensity: 0.52,
      indoorLampIntensity: 0,
      windowBounceIntensity: 3.4,
      pendantEmissiveIntensity: 0.0,
      courtyardEmissiveIntensity: 0.82,
      skyBgHex: 0xdaf2ff,
      fogHex: 0xe6f7ff,
      exposure: 1.35,
    };
  }

  // 14:00 - 16:00: Bright warm golden afternoon sunshine (indoor lamps auto OFF)
  if (h >= 14 && h <= 16) {
    const t = (h - 14) / 2;
    return {
      periodLabel: '午后暖阳',
      intensity: 4.25 - t * 0.75,
      azimuthDeg: Math.round(12 + t * 24),
      elevationDeg: Math.round(33 - t * 11),
      sunColorHex: t > 0.6 ? 0xffd48c : 0xffe6a8,
      hemiSkyHex: 0xcde9ff,
      hemiGroundHex: 0xf2c98c,
      hemiIntensity: 0.98 - t * 0.08,
      fillColorHex: 0xc8e7ff,
      fillIntensity: 0.26,
      envIntensity: 0.48 - t * 0.03,
      indoorLampIntensity: 0,
      windowBounceIntensity: 3.0 - t * 0.55,
      pendantEmissiveIntensity: 0.0,
      courtyardEmissiveIntensity: 0.74 - t * 0.1,
      skyBgHex: t > 0.6 ? 0xefe5d8 : 0xdcf1fd,
      fogHex: t > 0.6 ? 0xf3eae0 : 0xe6f5ff,
      exposure: 1.32 - t * 0.04,
    };
  }

  // 17:00 - 18:00: Glowing amber sunset + indoor lamps auto turn ON!
  if (h === 17 || h === 18) {
    const t = h - 17;
    return {
      periodLabel: '傍晚夕阳',
      intensity: 2.85 - t * 0.95,
      azimuthDeg: 44 + t * 14,
      elevationDeg: 19 - t * 5,
      sunColorHex: t === 0 ? 0xffc982 : 0xffac68,
      hemiSkyHex: t === 0 ? 0xc6daf2 : 0x9cb6db,
      hemiGroundHex: 0xefbd80,
      hemiIntensity: 0.84 - t * 0.08,
      fillColorHex: 0xbad2f0,
      fillIntensity: 0.28,
      envIntensity: 0.42 - t * 0.04,
      indoorLampIntensity: 5.4 + t * 2.0,
      windowBounceIntensity: 1.8 - t * 0.65,
      pendantEmissiveIntensity: 2.3 + t * 0.35,
      courtyardEmissiveIntensity: 0.48 - t * 0.16,
      skyBgHex: t === 0 ? 0xe8d6c0 : 0x9695b2,
      fogHex: t === 0 ? 0xeee0cc : 0x9b9ab6,
      exposure: 1.24 - t * 0.05,
    };
  }

  // 19:00 - 23:00: Evening moonlight + warm cozy indoor classroom lamps auto ON
  const late = h >= 21 ? 1 : 0;
  return {
    periodLabel: late ? '夜间暖灯' : '初夜微光',
    intensity: late ? 0.45 : 0.7,
    azimuthDeg: 24 + (h - 19) * 5,
    elevationDeg: 42 + late * 6,
    sunColorHex: 0xadd2fc,
    hemiSkyHex: late ? 0x6f90bc : 0x82a3cc,
    hemiGroundHex: 0xebb978,
    hemiIntensity: late ? 0.68 : 0.74,
    fillColorHex: 0x94bae6,
    fillIntensity: 0.28,
    envIntensity: 0.36,
    indoorLampIntensity: late ? 8.6 : 7.4,
    windowBounceIntensity: 0.4,
    pendantEmissiveIntensity: 2.8,
    courtyardEmissiveIntensity: late ? 0.16 : 0.25,
    skyBgHex: late ? 0x263b58 : 0x415a7e,
    fogHex: late ? 0x2b4261 : 0x476186,
    exposure: 1.15,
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
  const intensityFactor = clamp((intensity - 0.5) / 3.6, 0, 1.35);
  return Math.round(clamp(windowAlign * Math.max(0.32, elevFactor) * intensityFactor * 0.42, 0, 0.48) * 1000) / 1000;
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
      skyPhase: autoSkyPhaseForHour(hourBucket),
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
      indoorLightsActive: isAutoIndoorLightsHour(hourBucket),
      indoorLampIntensity: profile.indoorLampIntensity,
      indoorCenterLampIntensity: Math.round(profile.indoorLampIntensity * 1.18 * 100) / 100,
      indoorRightLampIntensity: Math.round(profile.indoorLampIntensity * 0.85 * 100) / 100,
      windowBounceIntensity: profile.windowBounceIntensity,
      pendantEmissiveIntensity: profile.pendantEmissiveIntensity,
      courtyardEmissiveIntensity: profile.courtyardEmissiveIntensity,
      sunbeamOpacity,
      skyBgHex: profile.skyBgHex,
      fogHex: profile.fogHex,
      exposure: profile.exposure,
    };
  }

  // Custom mode: brighter physical sun curve (0.20..6.00) + explicit indoor lamp switch
  const intensity = config.intensity;
  const azimuthDeg = config.azimuthDeg;
  const elevationDeg = config.elevationDeg;
  const indoorLightsActive = config.indoorLightsOn;
  const { sunPosition, sunDirection } = sphericalSunVectors(azimuthDeg, elevationDeg);

  const isLowSun = elevationDeg <= 24;
  const isDim = intensity <= 0.85;
  const normStrength = clamp((intensity - 0.2) / 5.8, 0, 1);
  const sunPhysicalIntensity = computePhysicalSunPower(intensity, elevationDeg);
  const sunColorHex = isDim
    ? 0xb0d3fa
    : isLowSun
      ? 0xffcb82
      : elevationDeg >= 52
        ? 0xfff6dc
        : 0xffe6aa;
  const hemiSkyHex = isDim ? 0x6f90bc : isLowSun ? 0xc8e0f8 : 0xd0ecff;
  const hemiGroundHex = indoorLightsActive && isDim ? 0xf0be7a : 0xf4cc8e;
  const hemiIntensity = clamp(
    (indoorLightsActive && isDim ? 0.68 : 0.42) + normStrength * 0.7,
    indoorLightsActive ? 0.64 : 0.42,
    1.14,
  );
  const fillColorHex = isDim ? 0x94bae6 : 0xcce9ff;
  const fillIntensity = clamp(0.24 + normStrength * 0.08, 0.22, 0.34);
  const envIntensity = clamp(0.36 + normStrength * 0.18, 0.34, 0.56);

  // Indoor lamps: strong cozy tungsten glow when switched ON (especially vivid at night!), 0 when OFF
  const baseLamp = indoorLightsActive
    ? clamp(8.8 - normStrength * 4.4, 4.2, 8.8)
    : 0;
  const indoorLampIntensity = Math.round(baseLamp * 100) / 100;
  const indoorCenterLampIntensity = Math.round(baseLamp * 1.18 * 100) / 100;
  const indoorRightLampIntensity = Math.round(baseLamp * 0.85 * 100) / 100;

  const windowBounceIntensity = clamp(
    0.4 + Math.max(0.18, Math.cos((azimuthDeg * Math.PI) / 180)) * normStrength * 3.8,
    0.35,
    4.2,
  );
  const pendantEmissiveIntensity = indoorLightsActive
    ? clamp(2.85 - normStrength * 0.85, 2.0, 2.85)
    : 0.0;
  const courtyardEmissiveIntensity = clamp(0.16 + normStrength * 0.72, 0.16, 0.9);
  const sunbeamOpacity = computeSunbeamOpacity(intensity, azimuthDeg, elevationDeg);
  const skyBgHex = isDim ? 0x263b58 : isLowSun ? 0xecdcC6 : 0xdcf1fe;
  const fogHex = isDim ? 0x2b4261 : isLowSun ? 0xf1e3cf : 0xe6f6ff;
  const exposure = clamp(
    (isDim && !indoorLightsActive ? 1.0 : 1.16) + normStrength * 0.26,
    1.0,
    1.42,
  );

  return {
    mode: 'custom',
    hourBucket,
    skyPhase: customSkyPhase(intensity, elevationDeg),
    periodLabel: isDim
      ? indoorLightsActive
        ? '自定义夜间暖灯'
        : '自定义月光微暗'
      : isLowSun
        ? '自定义低角暖阳'
        : intensity >= 4.5
          ? '自定义炽烈晴光'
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
    indoorLightsActive,
    indoorLampIntensity,
    indoorCenterLampIntensity,
    indoorRightLampIntensity,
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
