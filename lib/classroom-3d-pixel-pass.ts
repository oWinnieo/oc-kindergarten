import * as THREE from 'three';

/**
 * Clean de-noised Pixel-Art 3D post-processing compositor (optional toggle):
 * - Renders at a sharper 640x360 pixel grid with NearestFilter.
 * - Intentionally omits internal voxel normal-crease darkening so stepped voxel faces
 *   stay bright, clean, and smudge-free; draws only soft slate-blue exterior silhouettes
 *   (#28364d) from linearized depth.
 */
export const PIXEL_RENDER_WIDTH = 640;
export const PIXEL_RENDER_HEIGHT = 360;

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
  uniform vec2 uResolution;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform float uExposure;

  varying vec2 vUv;

  float linearizeDepth(float depthSample) {
    float z = depthSample * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) / (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
  }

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

    bool centerIsSky = dRaw >= 0.9992;
    vec3 col = centerIsSky ? linearToSrgb(clamp(linearCol, 0.0, 1.0)) : linearToSrgb(filmicToneMap(linearCol));

    // Exterior-only 1px depth silhouette outline (zero internal voxel smudging)
    vec2 offsets[4];
    offsets[0] = vec2(texel.x, 0.0);
    offsets[1] = vec2(-texel.x, 0.0);
    offsets[2] = vec2(0.0, texel.y);
    offsets[3] = vec2(0.0, -texel.y);

    float maxDepthBehind = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 nuv = clamp(snappedUv + offsets[i], texel * 0.5, 1.0 - texel * 0.5);
      float nd = linearizeDepth(texture2D(tDepth, nuv).r);
      maxDepthBehind = max(maxDepthBehind, dCenter - nd);
    }

    // Soft slate-blue outline (#28364d) instead of harsh dead black
    vec3 outlineColor = vec3(0.157, 0.212, 0.302);
    float depthThreshold = max(0.32, dCenter * 0.09);
    float outlineFactor = smoothstep(depthThreshold, depthThreshold * 1.45, maxDepthBehind);
    if (outlineFactor > 0.01) {
      col = mix(col, outlineColor, outlineFactor * (centerIsSky ? 0.72 : 0.64));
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
      uResolution: { value: new THREE.Vector2(width, height) },
      uCameraNear: { value: 0.08 },
      uCameraFar: { value: 40.0 },
      uExposure: { value: 1.05 },
    },
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), compositeMat);
  quad.frustumCulled = false;
  postScene.add(quad);

  return {
    setPixelSize(nextW: number, nextH: number) {
      const w = Math.max(240, Math.round(nextW));
      const h = Math.max(135, Math.round(nextH));
      if (w === width && h === height) return;
      width = w;
      height = h;
      colorTarget.setSize(w, h);
      compositeMat.uniforms.uResolution.value.set(w, h);
    },
    render(renderer, scene, camera) {
      compositeMat.uniforms.uCameraNear.value = camera.near;
      compositeMat.uniforms.uCameraFar.value = camera.far;
      compositeMat.uniforms.uExposure.value = renderer.toneMappingExposure;

      renderer.setRenderTarget(colorTarget);
      renderer.clear();
      renderer.render(scene, camera);

      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
    },
    dispose() {
      colorTarget.depthTexture?.dispose();
      colorTarget.dispose();
      quad.geometry.dispose();
      compositeMat.dispose();
    },
  };
}
