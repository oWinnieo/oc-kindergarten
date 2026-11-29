import * as THREE from 'three';

/**
 * Pixel-art 3D post-processing compositor (Direction A):
 * - Renders the Three.js scene into a native low-resolution pixel grid (448x252, NearestFilter)
 *   with a HalfFloat color buffer + DepthTexture + companion flat-shaded Normal buffer.
 * - Applies Filmic/AgX-like tone mapping into perceptual sRGB, quantizes luminance steps with
 *   bridged cool-blue shadow / warm-cream highlight shifts (protecting emissive cyan screens),
 *   and composites crisp 1px dark exterior silhouette outlines (#151220) + 1px inner voxel/edge
 *   creases before nearest-neighbor presentation.
 */
export const PIXEL_RENDER_WIDTH = 448;
export const PIXEL_RENDER_HEIGHT = 252;

export interface PixelArtPostPipeline {
  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
  ): void;
  setPixelSize(width: number, height: number): void;
  dispose(): void;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform vec2 uResolution;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform float uExposure;

  varying vec2 vUv;

  float linearizeDepth(float depthSample) {
    float z = depthSample * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) / (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
  }

  vec3 unpackNormal(vec3 enc) {
    return normalize(enc * 2.0 - 1.0);
  }

  // Smooth filmic tone curve (matches AgX warmth while preserving saturated yellows/cyans)
  vec3 filmicToneMap(vec3 x) {
    x *= uExposure;
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSrgb(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  void main() {
    vec2 texel = 1.0 / uResolution;
    vec2 snappedUv = (floor(vUv * uResolution) + 0.5) * texel;

    vec3 linearCol = texture2D(tDiffuse, snappedUv).rgb;
    float dRaw = texture2D(tDepth, snappedUv).r;
    float dCenter = linearizeDepth(dRaw);
    vec3 nCenter = unpackNormal(texture2D(tNormal, snappedUv).rgb);

    bool centerIsSky = dRaw >= 0.9992;
    vec3 col = centerIsSky ? linearToSrgb(clamp(linearCol, 0.0, 1.0)) : linearToSrgb(filmicToneMap(linearCol));

    // 4-neighbor depth & normal sampling for crisp 1px pixel-art silhouette & crease lines
    vec2 offsets[4];
    offsets[0] = vec2(texel.x, 0.0);
    offsets[1] = vec2(-texel.x, 0.0);
    offsets[2] = vec2(0.0, texel.y);
    offsets[3] = vec2(0.0, -texel.y);

    float maxDepthBehind = 0.0;
    float normalBreak = 0.0;

    for (int i = 0; i < 4; i++) {
      vec2 nuv = clamp(snappedUv + offsets[i], texel * 0.5, 1.0 - texel * 0.5);
      float ndRaw = texture2D(tDepth, nuv).r;
      float nd = linearizeDepth(ndRaw);

      // Exterior silhouette: darken the pixel behind a closer foreground silhouette
      float closerDiff = dCenter - nd;
      if (closerDiff > maxDepthBehind) {
        maxDepthBehind = closerDiff;
      }

      if (!centerIsSky && ndRaw < 0.9992 && abs(dCenter - nd) < 0.32) {
        vec3 nn = unpackNormal(texture2D(tNormal, nuv).rgb);
        float diff = 1.0 - max(0.0, dot(nCenter, nn));
        // Darken only one side of each convex/stepped edge so crease lines stay 1px sharp
        if (diff > 0.34 && (nd >= dCenter - 0.015)) {
          normalBreak = max(normalBreak, diff);
        }
      }
    }

    // Pixel-art stepped ramp quantization with cool-indigo shadows & warm-cream highlights
    if (!centerIsSky) {
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float sat = maxC > 0.001 ? (maxC - minC) / maxC : 0.0;
      bool isEmissiveCyan = col.b > 0.55 && col.g > 0.52 && col.r < 0.48 && sat > 0.42;

      if (!isEmissiveCyan) {
        float luma = dot(col, vec3(0.299, 0.587, 0.114));
        float steps = 8.0;
        float qLuma = floor(luma * steps + 0.5) / steps;
        float scale = luma > 0.001 ? mix(1.0, qLuma / luma, 0.62) : 1.0;
        col = clamp(col * scale, 0.0, 1.0);

        vec3 coolShadow = vec3(0.90, 0.94, 1.08);
        vec3 warmHighlight = vec3(1.04, 1.01, 0.95);
        col = clamp(col * mix(coolShadow, warmHighlight, smoothstep(0.18, 0.82, qLuma)), 0.0, 1.0);
      }
    }

    // 1px exterior silhouette outline (#151220) + 1px inner voxel/furniture crease
    vec3 outlineColor = vec3(0.082, 0.071, 0.125);
    float depthThreshold = max(0.22, dCenter * 0.068);
    if (maxDepthBehind > depthThreshold) {
      col = mix(col, outlineColor, centerIsSky ? 0.94 : 0.88);
    } else if (normalBreak > 0.45) {
      col = mix(col, col * vec3(0.54, 0.56, 0.68), 0.54);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createPixelArtPostPipeline(
  initialWidth = PIXEL_RENDER_WIDTH,
  initialHeight = PIXEL_RENDER_HEIGHT,
): PixelArtPostPipeline {
  let width = initialWidth;
  let height = initialHeight;

  const colorTarget = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: true,
  });
  colorTarget.texture.generateMipmaps = false;
  const depthTex = new THREE.DepthTexture(width, height);
  depthTex.type = THREE.UnsignedIntType;
  depthTex.minFilter = THREE.NearestFilter;
  depthTex.magFilter = THREE.NearestFilter;
  colorTarget.depthTexture = depthTex;

  const normalTarget = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
  });
  normalTarget.texture.generateMipmaps = false;

  const normalOverrideMat = new THREE.MeshNormalMaterial({ flatShading: true });
  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const compositeMat = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tDiffuse: { value: colorTarget.texture },
      tDepth: { value: colorTarget.depthTexture },
      tNormal: { value: normalTarget.texture },
      uResolution: { value: new THREE.Vector2(width, height) },
      uCameraNear: { value: 0.08 },
      uCameraFar: { value: 40.0 },
      uExposure: { value: 1.04 },
    },
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), compositeMat);
  quad.frustumCulled = false;
  postScene.add(quad);

  const savedClearColor = new THREE.Color();

  return {
    setPixelSize(nextW: number, nextH: number) {
      const w = Math.max(160, Math.round(nextW));
      const h = Math.max(90, Math.round(nextH));
      if (w === width && h === height) return;
      width = w;
      height = h;
      colorTarget.setSize(w, h);
      normalTarget.setSize(w, h);
      compositeMat.uniforms.uResolution.value.set(w, h);
    },
    render(renderer, scene, camera) {
      compositeMat.uniforms.uCameraNear.value = camera.near;
      compositeMat.uniforms.uCameraFar.value = camera.far;
      compositeMat.uniforms.uExposure.value = renderer.toneMappingExposure;

      // Pass 1: Scene linear HDR color + depth into low-res NearestFilter buffer
      renderer.setRenderTarget(colorTarget);
      renderer.clear();
      renderer.render(scene, camera);

      // Pass 2: Flat-shaded normals for crisp 1px voxel & furniture crease lines
      const prevOverride = scene.overrideMaterial;
      const prevBg = scene.background;
      const prevClearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(savedClearColor);

      scene.overrideMaterial = normalOverrideMat;
      scene.background = null;
      renderer.setClearColor(0x8080ff, 1);
      renderer.setRenderTarget(normalTarget);
      renderer.clear();
      renderer.render(scene, camera);

      scene.overrideMaterial = prevOverride;
      scene.background = prevBg;
      renderer.setClearColor(savedClearColor, prevClearAlpha);

      // Pass 3: Fullscreen pixel-art composite
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
    },
    dispose() {
      colorTarget.depthTexture?.dispose();
      colorTarget.dispose();
      normalTarget.dispose();
      normalOverrideMat.dispose();
      quad.geometry.dispose();
      compositeMat.dispose();
    },
  };
}
