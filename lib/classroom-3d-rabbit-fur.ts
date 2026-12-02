import * as THREE from 'three';

import type { ResolvedClassroomLighting } from './classroom-3d-sunlight';
import type { RabbitColorwayPalette } from './rabbit-appearance';

const FUR_LAYERS = 12;
const BASE_FUR_LENGTH = 0.0175;

// Default afternoon window sun direction (updated live via updateRabbitFurLighting)
const CLASSROOM_SUN_DIR = new THREE.Vector3(7.6, 5.2, 1.8).normalize();
const DEFAULT_SUN_COLOR = new THREE.Color(0xffe6aa);
const DEFAULT_HEMI_SKY = new THREE.Color(0xcde9ff);
const DEFAULT_HEMI_GROUND = new THREE.Color(0xf2c98c);

export interface RabbitFurRigHandle {
  coreMaterial: THREE.ShaderMaterial;
  shellMaterials: THREE.ShaderMaterial[];
  shellMeshes: THREE.Mesh[];
  pawPadMaterials: THREE.MeshStandardMaterial[];
}

function createCoreFurBaseMaterial(
  mainColor: THREE.Color,
  creamColor: THREE.Color,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFurMainColor: { value: mainColor.clone() },
      uFurCreamColor: { value: creamColor.clone() },
      uLightDir: { value: CLASSROOM_SUN_DIR.clone() },
      uSunColor: { value: DEFAULT_SUN_COLOR.clone() },
      uSunStrength: { value: 1.55 },
      uHemiSkyColor: { value: DEFAULT_HEMI_SKY.clone() },
      uHemiGroundColor: { value: DEFAULT_HEMI_GROUND.clone() },
      uAmbientStrength: { value: 0.56 },
      uIndoorLampStrength: { value: 0.0 },
    },
    vertexShader: `
      varying float vCreamMask;
      varying vec3 vWorldNormal;
      void main() {
        vCreamMask = clamp(uv.y, 0.0, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normalize(normal));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uFurMainColor;
      uniform vec3 uFurCreamColor;
      uniform vec3 uLightDir;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      uniform vec3 uHemiSkyColor;
      uniform vec3 uHemiGroundColor;
      uniform float uAmbientStrength;
      uniform float uIndoorLampStrength;

      varying float vCreamMask;
      varying vec3 vWorldNormal;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 baseCol = mix(uFurMainColor, uFurCreamColor, vCreamMask);

        float upFrac = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 hemiAmbient = mix(uHemiGroundColor, uHemiSkyColor, upFrac) * uAmbientStrength;

        float ndlRaw = dot(N, uLightDir);
        float directSun = max(ndlRaw, 0.0);
        float velvetWrap = clamp((ndlRaw + 0.18) / 1.18, 0.0, 1.0);
        vec3 directLight = uSunColor * uSunStrength * (directSun * 0.8 + velvetWrap * 0.2) * 0.72;

        float lampWrap = clamp(N.y * 0.35 + 0.65, 0.0, 1.0);
        vec3 indoorLight = vec3(1.0, 0.77, 0.46) * uIndoorLampStrength * lampWrap * 0.78;

        vec3 warmRoot = baseCol * vec3(0.78, 0.71, 0.72);
        gl_FragColor = vec4(warmRoot * (hemiAmbient + directLight + indoorLight), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createOpaqueCombedShellMaterial(
  shellIndex: number,
  totalLayers: number,
  eyeClearance: boolean,
  mainColor: THREE.Color,
  creamColor: THREE.Color,
): THREE.ShaderMaterial {
  const h = (shellIndex + 1) / totalLayers;
  return new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uShellH: { value: h },
      uFurLength: { value: BASE_FUR_LENGTH },
      uEyeClearance: { value: eyeClearance ? 1.0 : 0.0 },
      uFurMainColor: { value: mainColor.clone() },
      uFurCreamColor: { value: creamColor.clone() },
      uLightDir: { value: CLASSROOM_SUN_DIR.clone() },
      uSunColor: { value: DEFAULT_SUN_COLOR.clone() },
      uSunStrength: { value: 1.55 },
      uHemiSkyColor: { value: DEFAULT_HEMI_SKY.clone() },
      uHemiGroundColor: { value: DEFAULT_HEMI_GROUND.clone() },
      uAmbientStrength: { value: 0.56 },
      uIndoorLampStrength: { value: 0.0 },
    },
    vertexShader: `
      uniform float uShellH;
      uniform float uFurLength;
      uniform float uEyeClearance;

      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vCreamMask;
      varying float vEyeTrim;

      void main() {
        vLocalPos = position;
        float lenMul = max(0.35, uv.x);
        vCreamMask = clamp(uv.y, 0.0, 1.0);

        float trim = 1.0;
        if (uEyeClearance > 0.5) {
          float dEyeL = length(position - vec3(0.068, 0.006, 0.122));
          float dEyeR = length(position - vec3(-0.068, 0.006, 0.122));
          float dNose = length(position - vec3(0.0, -0.022, 0.148));
          trim *= smoothstep(0.019, 0.036, dEyeL);
          trim *= smoothstep(0.019, 0.036, dEyeR);
          trim *= smoothstep(0.014, 0.028, dNose);
        }
        vEyeTrim = trim;

        vec3 n = normalize(normal);
        vec3 gravity = vec3(0.0, -1.0, -0.08);
        vec3 tangGravity = gravity - n * dot(gravity, n);
        float tangLen = length(tangGravity);
        vec3 combDir = tangLen > 0.001 ? tangGravity / tangLen : vec3(0.0, -1.0, 0.0);

        float actualLen = uFurLength * lenMul * trim;
        vec3 disp = position + n * (uShellH * actualLen) + combDir * (uShellH * uShellH * actualLen * 0.52);

        vec4 wp = modelMatrix * vec4(disp, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normalize(n + combDir * (0.28 * uShellH)));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uShellH;
      uniform vec3 uFurMainColor;
      uniform vec3 uFurCreamColor;
      uniform vec3 uLightDir;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      uniform vec3 uHemiSkyColor;
      uniform vec3 uHemiGroundColor;
      uniform float uAmbientStrength;
      uniform float uIndoorLampStrength;

      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vCreamMask;
      varying float vEyeTrim;

      vec3 hash33(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yxz + 19.19);
        return fract((p.xxy + p.yxx) * p.zyx);
      }

      float vnoise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash33(i + vec3(0.0, 0.0, 0.0)).x;
        float n100 = hash33(i + vec3(1.0, 0.0, 0.0)).x;
        float n010 = hash33(i + vec3(0.0, 1.0, 0.0)).x;
        float n110 = hash33(i + vec3(1.0, 1.0, 0.0)).x;
        float n001 = hash33(i + vec3(0.0, 0.0, 1.0)).x;
        float n101 = hash33(i + vec3(1.0, 0.0, 1.0)).x;
        float n011 = hash33(i + vec3(0.0, 1.0, 1.0)).x;
        float n111 = hash33(i + vec3(1.0, 1.0, 1.0)).x;
        return mix(
          mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
          mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
          f.z
        );
      }

      float sampleClumpedStrand(vec3 p, vec3 clumpPull, float clumpH, float h) {
        vec3 q = p + clumpPull * (h * 0.55);
        vec3 cell = floor(q);
        vec3 f = fract(q);
        vec3 rnd = hash33(cell);
        vec3 center = 0.16 + 0.68 * rnd;
        float d = length(f - center);

        float maxH = mix(0.28, 1.06, clumpH * 0.55 + rnd.y * 0.45);
        float taper = mix(0.86, 0.10, pow(h / max(maxH, 0.01), 0.90));
        return (h <= maxH && d <= taper) ? (1.0 - d / max(taper, 0.001)) : 0.0;
      }

      void main() {
        if (vEyeTrim < 0.12) discard;

        vec3 clumpCoord = vLocalPos * 28.0;
        float clumpH = vnoise(clumpCoord);
        vec3 clumpPull = vec3(
          vnoise(clumpCoord + vec3(4.1, 0.0, 0.0)) - 0.5,
          vnoise(clumpCoord + vec3(0.0, 7.3, 0.0)) - 0.5 - 0.25,
          vnoise(clumpCoord + vec3(0.0, 0.0, 11.7)) - 0.5
        );

        vec3 anisoPos = vLocalPos * vec3(1.0, 0.72, 1.0);
        float sA = sampleClumpedStrand(anisoPos * 155.0, clumpPull, clumpH, uShellH);
        const mat3 rotB = mat3(
           0.80, -0.60,  0.00,
           0.48,  0.64, -0.60,
           0.36,  0.48,  0.80
        );
        float sB = sampleClumpedStrand(
          (rotB * anisoPos) * 225.0 + vec3(9.3, -5.7, 3.1),
          clumpPull * 0.8,
          clumpH,
          uShellH
        );

        float hit = max(sA, sB);
        if (hit <= 0.0) discard;

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 baseCol = mix(uFurMainColor, uFurCreamColor, vCreamMask);

        // 1. Shaded interior hemisphere ambient (cool sky top to warm oak floor bounce)
        float upFrac = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 hemiAmbient = mix(uHemiGroundColor, uHemiSkyColor, upFrac) * uAmbientStrength;

        // 2. Direct directional sunlight ONLY on the sun-facing hemisphere so the sunlit side
        //    visibly brightens & glows while the shaded side keeps soft plush depth
        float ndlRaw = dot(N, uLightDir);
        float directSun = max(ndlRaw, 0.0);
        float velvetWrap = clamp((ndlRaw + 0.2) / 1.2, 0.0, 1.0);
        float tipFactor = pow(uShellH, 0.82);
        vec3 directLight =
          uSunColor * uSunStrength * (directSun * 0.8 + velvetWrap * 0.2) * mix(0.62, 1.38, tipFactor);

        // 3. Plush fur sunlit rim & velvet tip sheen (bright golden-cream halo on sunlit fur edges)
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.35);
        float sunFacingEdge = clamp(ndlRaw * 0.7 + 0.52, 0.0, 1.0);
        float backlitSun = clamp(dot(-V, uLightDir) * 0.5 + 0.5, 0.0, 1.0);
        vec3 sunRim =
          uSunColor * uSunStrength * fresnel * tipFactor * (sunFacingEdge * 0.56 + backlitSun * 0.24);

        // 4. Warm indoor classroom tungsten lamps (clearly toggles ON/OFF with indoor lamp control)
        float lampWrap = clamp(N.y * 0.35 + 0.65, 0.0, 1.0);
        vec3 indoorLight =
          vec3(1.0, 0.77, 0.46) * uIndoorLampStrength * lampWrap * mix(0.75, 1.18, tipFactor);
        vec3 indoorRim =
          vec3(1.0, 0.82, 0.52) * uIndoorLampStrength * fresnel * tipFactor * 0.28;

        // Fur root-to-tip ambient occlusion + subtle clump lock variation
        vec3 rootAO = mix(vec3(0.66, 0.60, 0.62), vec3(1.08, 1.06, 1.04), pow(uShellH, 0.62));
        float lockVar = mix(0.93, 1.07, clumpH);

        vec3 col =
          baseCol * lockVar * rootAO * (hemiAmbient + directLight + indoorLight) +
          mix(baseCol, vec3(1.0), 0.4) * (sunRim + indoorRim);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Attaches opaque depth-writing combed kitten-style Multi-Shell Fur to a cloned
 * rabbit.glb rig, driven dynamically by RabbitColorwayPalette & live classroom lighting uniforms.
 */
export function applyRabbitCombedFur(
  root: THREE.Object3D,
  palette: RabbitColorwayPalette,
  agentId: string,
): RabbitFurRigHandle {
  const mainColor = new THREE.Color(palette.furMain);
  const creamColor = new THREE.Color(palette.furCream);
  const coreMaterial = createCoreFurBaseMaterial(mainColor, creamColor);

  const normalShellMats: THREE.ShaderMaterial[] = [];
  const eyeClearShellMats: THREE.ShaderMaterial[] = [];
  for (let l = 0; l < FUR_LAYERS; l += 1) {
    normalShellMats.push(
      createOpaqueCombedShellMaterial(l, FUR_LAYERS, false, mainColor, creamColor),
    );
    eyeClearShellMats.push(
      createOpaqueCombedShellMaterial(l, FUR_LAYERS, true, mainColor, creamColor),
    );
  }

  const targets: THREE.Mesh[] = [];
  const pawPadMaterials: THREE.MeshStandardMaterial[] = [];
  const seenPawMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
    if (mat && mat.name === 'Mat_RabbitPawPad' && !seenPawMats.has(mat)) {
      seenPawMats.add(mat);
      mat.color.set(palette.pawPad);
      pawPadMaterials.push(mat);
    }
    if (mesh.userData && mesh.userData.furShell) {
      targets.push(mesh);
    }
  });

  const shellMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < targets.length; i += 1) {
    const mesh = targets[i];
    const eyeClear = Boolean(mesh.userData.eyeClearance);
    const mats = eyeClear ? eyeClearShellMats : normalShellMats;
    mesh.material = coreMaterial;

    for (let l = 0; l < FUR_LAYERS; l += 1) {
      const shell = new THREE.Mesh(mesh.geometry, mats[l]);
      shell.name = `${mesh.name}_FurShell_${l + 1}`;
      shell.castShadow = false;
      shell.receiveShadow = false;
      shell.userData.agentId = agentId;
      shell.userData.isFurShellLayer = true;
      mesh.add(shell);
      shellMeshes.push(shell);
    }
  }

  return {
    coreMaterial,
    shellMaterials: [...normalShellMats, ...eyeClearShellMats],
    shellMeshes,
    pawPadMaterials,
  };
}

export function updateRabbitFurPalette(
  handle: RabbitFurRigHandle,
  palette: RabbitColorwayPalette,
): void {
  const mainColor = new THREE.Color(palette.furMain);
  const creamColor = new THREE.Color(palette.furCream);
  handle.coreMaterial.uniforms.uFurMainColor.value.copy(mainColor);
  handle.coreMaterial.uniforms.uFurCreamColor.value.copy(creamColor);
  for (let i = 0; i < handle.shellMaterials.length; i += 1) {
    const mat = handle.shellMaterials[i];
    mat.uniforms.uFurMainColor.value.copy(mainColor);
    mat.uniforms.uFurCreamColor.value.copy(creamColor);
  }
  for (let i = 0; i < handle.pawPadMaterials.length; i += 1) {
    handle.pawPadMaterials[i].color.set(palette.pawPad);
  }
}

export function updateRabbitFurLighting(
  handle: RabbitFurRigHandle,
  lighting: ResolvedClassroomLighting,
): void {
  // Separate directional sun power, shaded interior ambient, and warm indoor lamp response
  const sunStrength = Math.max(
    0.08,
    Math.min(2.45, lighting.sunPhysicalIntensity / 7.8),
  );
  const ambientStrength = Math.max(
    0.26,
    Math.min(0.64, lighting.hemiIntensity * 0.56),
  );
  const indoorLampStrength = lighting.indoorLightsActive
    ? Math.max(0.28, Math.min(1.05, lighting.indoorLampIntensity / 9.2))
    : 0.0;

  const applyToUniforms = (u: Record<string, THREE.IUniform>) => {
    (u.uLightDir.value as THREE.Vector3)
      .set(lighting.sunDirection[0], lighting.sunDirection[1], lighting.sunDirection[2])
      .normalize();
    (u.uSunColor.value as THREE.Color).setHex(lighting.sunColorHex);
    u.uSunStrength.value = sunStrength;
    (u.uHemiSkyColor.value as THREE.Color).setHex(lighting.hemiSkyHex);
    (u.uHemiGroundColor.value as THREE.Color).setHex(lighting.hemiGroundHex);
    u.uAmbientStrength.value = ambientStrength;
    u.uIndoorLampStrength.value = indoorLampStrength;
  };

  applyToUniforms(handle.coreMaterial.uniforms);
  for (let i = 0; i < handle.shellMaterials.length; i += 1) {
    applyToUniforms(handle.shellMaterials[i].uniforms);
  }
}

export function disposeRabbitFur(handle: RabbitFurRigHandle): void {
  handle.coreMaterial.dispose();
  for (let i = 0; i < handle.shellMaterials.length; i += 1) {
    handle.shellMaterials[i].dispose();
  }
  for (let i = 0; i < handle.shellMeshes.length; i += 1) {
    const mesh = handle.shellMeshes[i];
    if (mesh.parent) mesh.parent.remove(mesh);
  }
}
