import * as THREE from 'three';
import { LOCAL_REFLECTION_GLSL } from './LocalReflections';

// ---------------------------------------------------------------------------
// 1. Procedural Periodic Tangent-Space Water Normal Fallback (cached singleton)
// ---------------------------------------------------------------------------

let fallbackNormalA: THREE.DataTexture | null = null;
let fallbackNormalB: THREE.DataTexture | null = null;

/**
 * Generates a tileable multi-wave periodic OpenGL tangent-space normal map.
 * Because every wave uses integer harmonic counts `(kx, ky)`, the texture wraps
 * seamlessly across UV `[0, 1]` with zero border seams and zero sine-stripe artifacts.
 */
function buildPeriodicWaterNormalTexture(size: number, seedPhase: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  // Irrational-feeling amplitudes across varied integer harmonic vectors
  const waves: ReadonlyArray<[number, number, number, number]> = [
    [1, 2, 0.34, 0.4 + seedPhase],
    [-2, 1, 0.28, 1.7 + seedPhase * 1.3],
    [3, -2, 0.20, 2.9 + seedPhase * 0.7],
    [2, 4, 0.16, 0.9 + seedPhase * 1.9],
    [-4, -3, 0.13, 3.8 + seedPhase * 1.1],
    [5, 2, 0.10, 5.1 + seedPhase * 0.5],
    [-3, 6, 0.085, 2.2 + seedPhase * 2.3],
    [7, -4, 0.068, 4.4 + seedPhase * 1.7],
    [-6, -7, 0.052, 1.1 + seedPhase * 2.9],
    [9, 5, 0.038, 3.3 + seedPhase * 0.9],
    [-8, 9, 0.030, 5.7 + seedPhase * 1.5],
  ];

  const twoPi = Math.PI * 2;
  const strength = 0.72;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let dhdu = 0;
      let dhdv = 0;
      for (let i = 0; i < waves.length; i++) {
        const [kx, ky, amp, ph] = waves[i];
        const angle = twoPi * (kx * u + ky * v) + ph;
        const c = Math.cos(angle);
        dhdu += c * amp * kx;
        dhdv += c * amp * ky;
      }
      // OpenGL tangent-space normal (+X right, +Y up, +Z out)
      let nx = -dhdu * strength;
      let ny = -dhdv * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getFallbackWaterNormals(): [THREE.DataTexture, THREE.DataTexture] {
  if (!fallbackNormalA) {
    fallbackNormalA = buildPeriodicWaterNormalTexture(256, 0.0);
  }
  if (!fallbackNormalB) {
    fallbackNormalB = buildPeriodicWaterNormalTexture(256, 1.93);
  }
  return [fallbackNormalA, fallbackNormalB];
}

// ---------------------------------------------------------------------------
// 2. Realistic Water Shader Material (Dual-Normal + Beer-Lambert + Gerstner)
// ---------------------------------------------------------------------------

export interface RealisticWaterOptions {
  /** Primary OpenGL tangent-space normal map (e.g. `pbr.waterNormalA`). Falls back to procedural periodic ripples. */
  normalMapA?: THREE.Texture | null;
  /** Secondary counter-scrolling OpenGL normal map (e.g. `pbr.waterNormalB`). Falls back to procedural periodic ripples. */
  normalMapB?: THREE.Texture | null;
  /** Normal perturbation strength (default `0.45`). */
  normalScale?: number;
  /** World-space UV cycles per meter (default `0.18`). */
  normalTiling?: number;
  /** Directional river/current flow vector in XZ (default `[0.8, 0.35]`). */
  flowDir?: [number, number];
  /** Flow scrolling speed multiplier (default `0.28`). */
  flowSpeed?: number;

  /** Translucent shallow shelf/bank water color (hex string). */
  shallowColor?: string;
  /** Deep interior water color (hex string). */
  deepColor?: string;
  /** Optional Beer-Lambert extinction color bias (auto-blends cleanly from shallow->deep when omitted). */
  absorptionColor?: string;
  /** Depth absorption start distance from shoreline (meters, default `0.0`). */
  depthStart?: number;
  /** Depth absorption distance where water approaches deep color (meters, default `12.0`). */
  depthEnd?: number;
  /** Shoreline reference radius in world XZ (meters, `<= 0` disables radial shoreline). */
  shoreRadius?: number;
  /** World XZ center offset for radial shoreline/depth calculation (default `[0, 0]`). */
  shoreCenter?: [number, number];
  /**
   * - `'outward'`: ponds/lakes — center is deep, outer rim near `shoreRadius` is shallow.
   * - `'inward'`: oceans/seas around an island/cliff — near `shoreRadius` is shallow, farther out is deep.
   * - `'uniform'`: rivers/open channels — gentle organic depth variation without a circular shoreline.
   */
  shoreMode?: 'outward' | 'inward' | 'uniform';
  /** Outer radius where water gently feathers out to alpha 0 (enables transparency when `> 0`). */
  edgeFadeRadius?: number;
  /** Feather width for `edgeFadeRadius` (meters, default `4.5`). */
  edgeFadeWidth?: number;
  /** Opacity in deep water (default `1.0`). */
  opacity?: number;
  /** Optional alpha at the very shoreline edge so sculpted beds show through (default `1.0`). */
  shallowAlpha?: number;

  /** Analytic multi-directional Gerstner swell height (meters, `0` = flat calm pond). */
  waveHeight?: number;
  /** Base wave frequency (radians per meter, default `0.24`). */
  waveFreq?: number;
  /** Wave phase speed multiplier (default `1.0`). */
  waveSpeed?: number;
  /** Gerstner crest steepness/choppiness (`0..0.55`, default `0.22`). */
  waveChop?: number;

  /** Foam color (hex string, default `'#EAF4FA'`). */
  foamColor?: string;
  /** Shoreline contact foam intensity (`0..1`, default `0.0`). */
  foamAmount?: number;
  /** Width of shoreline contact foam band (meters, default `2.2`). */
  foamWidth?: number;
  /** Wave-crest breaking whitecap foam intensity (`0..1`, default `0.0`). */
  whitecapAmount?: number;

  /** Sky horizon color for analytic Fresnel reflection fallback. */
  skyHorizon?: string;
  /** Sky zenith color for analytic Fresnel reflection fallback. */
  skyZenith?: string;
  /** Optional dappled foliage/bank reflection bounce tint (great for 7F Giverny). */
  foliageBounce?: string;
  /** Foliage bounce strength (`0..1`, default `0.0`). */
  foliageStrength?: number;
  /** Tint multiplied onto sampled local reflection probe. */
  reflectTint?: string;
  /** Overall Fresnel reflection mix strength (default `0.78`). */
  envIntensity?: number;
  /** Schlick Fresnel exponent (default `3.2`). */
  fresnelPower?: number;
  /** Base reflectance F0 bias (default `0.06`). */
  fresnelBias?: number;

  /** Primary sun/moon light direction (normalized internally). */
  sunDir?: [number, number, number];
  /** Sun/moon glint color. */
  sunColor?: string;
  /** Crisp sun-path sparkle intensity (default `0.42`). */
  sparkleIntensity?: number;
  /** Specular sharpness exponent (default `64.0`). */
  sparkleSharpness?: number;

  /** Optional lighthouse / harbor beacon world-space position. */
  beaconPos?: [number, number, number];
  /** Optional beacon glint color. */
  beaconColor?: string;
  /** Optional beacon reflection intensity (default `0.0`). */
  beaconIntensity?: number;

  /** Atmospheric horizon distance fog color. */
  fogColor?: string;
  /** Fog fade start radius in world XZ (meters). */
  fogStart?: number;
  /** Fog fade end radius in world XZ (meters). */
  fogEnd?: number;

  /** Render both sides (useful for shallow translucent water). Default `false`. */
  doubleSided?: boolean;
}

/**
 * Production 60 FPS water shader combining:
 * - Dual-layer counter-scrolling OpenGL tangent-space normal maps (CC0 or procedural periodic fallback)
 * - 4-wave non-collinear analytic Gerstner micro-swells (no sine-stripe grid!)
 * - Beer-Lambert shoreline-to-deep optical absorption
 * - Directional river flow + broken lace shoreline foam & crest whitecaps
 * - Soft NaN-safe local cube-probe Fresnel reflections (`LocalReflections.ts`)
 *
 * Update `material.uniforms.uTime.value` in `useFrame`. Pair seamlessly with `useLocalReflectionProbe`.
 */
export function createRealisticWaterMaterial(
  options: RealisticWaterOptions = {}
): THREE.ShaderMaterial {
  const {
    normalMapA,
    normalMapB,
    normalScale = 0.45,
    normalTiling = 0.18,
    flowDir = [0.8, 0.35],
    flowSpeed = 0.28,

    shallowColor = '#3A8C8E',
    deepColor = '#0B2840',
    absorptionColor,
    depthStart = 0.0,
    depthEnd = 12.0,
    shoreRadius = 0.0,
    shoreCenter = [0.0, 0.0],
    shoreMode = 'inward',
    edgeFadeRadius = 0.0,
    edgeFadeWidth = 4.5,
    opacity = 1.0,
    shallowAlpha = 1.0,

    waveHeight = 0.0,
    waveFreq = 0.24,
    waveSpeed = 1.0,
    waveChop = 0.22,

    foamColor = '#EAF4FA',
    foamAmount = 0.0,
    foamWidth = 2.2,
    whitecapAmount = 0.0,

    skyHorizon = '#D9E2EC',
    skyZenith = '#6A94BD',
    foliageBounce = '#6B8B59',
    foliageStrength = 0.0,
    reflectTint = '#FFFFFF',
    envIntensity = 0.78,
    fresnelPower = 3.2,
    fresnelBias = 0.06,

    sunDir = [-0.42, 0.56, 0.71],
    sunColor = '#FFF3D6',
    sparkleIntensity = 0.42,
    sparkleSharpness = 64.0,

    beaconPos = [0, 12, 0],
    beaconColor = '#70FFB0',
    beaconIntensity = 0.0,

    fogColor = '#C9D3DC',
    fogStart = 42.0,
    fogEnd = 86.0,

    doubleSided = false,
  } = options;

  const [fbA, fbB] = !normalMapA || !normalMapB ? getFallbackWaterNormals() : [null, null];
  const texA = normalMapA ?? fbA!;
  const texB = normalMapB ?? fbB!;

  // Ensure repeat wrapping on caller-supplied maps
  if (texA.wrapS !== THREE.RepeatWrapping || texA.wrapT !== THREE.RepeatWrapping) {
    texA.wrapS = THREE.RepeatWrapping;
    texA.wrapT = THREE.RepeatWrapping;
    texA.needsUpdate = true;
  }
  if (texB.wrapS !== THREE.RepeatWrapping || texB.wrapT !== THREE.RepeatWrapping) {
    texB.wrapS = THREE.RepeatWrapping;
    texB.wrapT = THREE.RepeatWrapping;
    texB.needsUpdate = true;
  }

  const flowLen = Math.hypot(flowDir[0], flowDir[1]);
  const fx = flowLen > 1e-4 ? flowDir[0] / flowLen : 1.0;
  const fz = flowLen > 1e-4 ? flowDir[1] / flowLen : 0.0;

  const shoreModeCode = shoreMode === 'outward' ? 1.0 : shoreMode === 'uniform' ? 2.0 : 0.0;
  const isTransparent = opacity < 0.999 || shallowAlpha < 0.999 || edgeFadeRadius > 0.001;

  const absCol = absorptionColor
    ? new THREE.Color(absorptionColor)
    : new THREE.Color(deepColor).lerp(new THREE.Color(shallowColor), 0.16);

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uEnvCube: { value: null },
      uHasEnv: { value: 0.0 },
      uEnvIntensity: { value: envIntensity },

      uNormalMapA: { value: texA },
      uNormalMapB: { value: texB },
      uNormalScale: { value: normalScale },
      uNormalTiling: { value: normalTiling },
      uFlowDir: { value: new THREE.Vector2(fx, fz) },
      uFlowSpeed: { value: flowSpeed },

      uShallowColor: { value: new THREE.Color(shallowColor) },
      uDeepColor: { value: new THREE.Color(deepColor) },
      uAbsorptionColor: { value: absCol },
      uDepthStart: { value: depthStart },
      uDepthEnd: { value: Math.max(depthEnd, depthStart + 0.01) },
      uShoreRadius: { value: shoreRadius },
      uShoreCenter: { value: new THREE.Vector2(shoreCenter[0], shoreCenter[1]) },
      uShoreMode: { value: shoreModeCode },
      uEdgeFadeRadius: { value: edgeFadeRadius },
      uEdgeFadeWidth: { value: Math.max(edgeFadeWidth, 0.05) },
      uOpacity: { value: opacity },
      uShallowAlpha: { value: shallowAlpha },

      uWaveHeight: { value: waveHeight },
      uWaveFreq: { value: waveFreq },
      uWaveSpeed: { value: waveSpeed },
      uWaveChop: { value: Math.min(0.55, Math.max(0.0, waveChop)) },

      uFoamColor: { value: new THREE.Color(foamColor) },
      uFoamAmount: { value: foamAmount },
      uFoamWidth: { value: Math.max(foamWidth, 0.15) },
      uWhitecapAmount: { value: whitecapAmount },

      uSkyHorizon: { value: new THREE.Color(skyHorizon) },
      uSkyZenith: { value: new THREE.Color(skyZenith) },
      uFoliageBounce: { value: new THREE.Color(foliageBounce) },
      uFoliageStrength: { value: foliageStrength },
      uReflectTint: { value: new THREE.Color(reflectTint) },
      uFresnelPower: { value: fresnelPower },
      uFresnelBias: { value: fresnelBias },

      uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
      uSunColor: { value: new THREE.Color(sunColor) },
      uSparkleIntensity: { value: sparkleIntensity },
      uSparkleSharpness: { value: sparkleSharpness },

      uBeaconPos: { value: new THREE.Vector3(...beaconPos) },
      uBeaconColor: { value: new THREE.Color(beaconColor) },
      uBeaconIntensity: { value: beaconIntensity },

      uFogColor: { value: new THREE.Color(fogColor) },
      uFogStart: { value: fogStart },
      uFogEnd: { value: fogEnd },
    },
    transparent: isTransparent,
    depthWrite: !isTransparent,
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveHeight;
      uniform float uWaveFreq;
      uniform float uWaveSpeed;
      uniform float uWaveChop;
      uniform vec2 uFlowDir;

      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vWaveH;
      varying float vCrest;

      void addGerstner(
        vec2 dir,
        float freq,
        float amp,
        float steep,
        float speed,
        vec2 xz,
        float t,
        inout vec3 disp,
        inout vec3 tangent,
        inout vec3 binormal,
        inout float crestAcc
      ) {
        vec2 d = normalize(dir);
        float phase = dot(d, xz) * freq + t * speed;
        float s = sin(phase);
        float c = cos(phase);
        float q = steep;
        disp.x += d.x * (q * amp * c);
        disp.z += d.y * (q * amp * c);
        disp.y += amp * s;

        tangent += vec3(
          -d.x * d.x * (q * freq * amp * s),
          d.x * (freq * amp * c),
          -d.x * d.y * (q * freq * amp * s)
        );
        binormal += vec3(
          -d.x * d.y * (q * freq * amp * s),
          d.y * (freq * amp * c),
          -d.y * d.y * (q * freq * amp * s)
        );
        crestAcc += max(0.0, s) * amp;
      }

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);

        vec3 disp = vec3(0.0);
        vec3 nW = vec3(0.0, 1.0, 0.0);
        float crest = 0.0;

        if (uWaveHeight > 0.0001) {
          vec3 tVec = vec3(1.0, 0.0, 0.0);
          vec3 bVec = vec3(0.0, 0.0, 1.0);
          vec2 fd = normalize(uFlowDir + vec2(1e-4, 0.0));
          // Non-collinear directions rotated around flowDir prevent striped sine artifacts
          vec2 d1 = fd;
          vec2 d2 = vec2(fd.x * 0.64 - fd.y * 0.77, fd.x * 0.77 + fd.y * 0.64);
          vec2 d3 = vec2(fd.x * 0.36 + fd.y * 0.93, -fd.x * 0.93 + fd.y * 0.36);
          vec2 d4 = vec2(-fd.x * 0.55 - fd.y * 0.83, fd.x * 0.83 - fd.y * 0.55);

          float t = uTime * uWaveSpeed;
          addGerstner(d1, uWaveFreq * 1.00, uWaveHeight * 0.44, uWaveChop * 1.15, 1.05, wp.xz, t, disp, tVec, bVec, crest);
          addGerstner(d2, uWaveFreq * 1.47, uWaveHeight * 0.28, uWaveChop * 0.95, 1.38, wp.xz, t, disp, tVec, bVec, crest);
          addGerstner(d3, uWaveFreq * 2.13, uWaveHeight * 0.17, uWaveChop * 0.75, 1.82, wp.xz, t, disp, tVec, bVec, crest);
          addGerstner(d4, uWaveFreq * 3.09, uWaveHeight * 0.11, uWaveChop * 0.55, 2.27, wp.xz, t, disp, tVec, bVec, crest);

          nW = normalize(cross(bVec, tVec));
          if (nW.y < 0.0) nW = -nW;
          crest = clamp(crest / max(uWaveHeight * 0.62, 0.01), 0.0, 1.0);
        }

        wp.xyz += disp;
        vWorldPos = wp.xyz;
        vNormalW = nW;
        vWaveH = disp.y;
        vCrest = crest;

        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform samplerCube uEnvCube;
      uniform float uHasEnv;
      uniform float uEnvIntensity;

      uniform sampler2D uNormalMapA;
      uniform sampler2D uNormalMapB;
      uniform float uNormalScale;
      uniform float uNormalTiling;
      uniform vec2 uFlowDir;
      uniform float uFlowSpeed;

      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uAbsorptionColor;
      uniform float uDepthStart;
      uniform float uDepthEnd;
      uniform float uShoreRadius;
      uniform vec2 uShoreCenter;
      uniform float uShoreMode;
      uniform float uEdgeFadeRadius;
      uniform float uEdgeFadeWidth;
      uniform float uOpacity;
      uniform float uShallowAlpha;

      uniform float uWaveHeight;

      uniform vec3 uFoamColor;
      uniform float uFoamAmount;
      uniform float uFoamWidth;
      uniform float uWhitecapAmount;

      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uFoliageBounce;
      uniform float uFoliageStrength;
      uniform vec3 uReflectTint;
      uniform float uFresnelPower;
      uniform float uFresnelBias;

      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSparkleIntensity;
      uniform float uSparkleSharpness;

      uniform vec3 uBeaconPos;
      uniform vec3 uBeaconColor;
      uniform float uBeaconIntensity;

      uniform vec3 uFogColor;
      uniform float uFogStart;
      uniform float uFogEnd;

      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vWaveH;
      varying float vCrest;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm2(vec2 p) {
        return vnoise(p) * 0.62 + vnoise(p * 2.17 + vec2(17.1, -9.4)) * 0.28 + vnoise(p * 4.63 + vec2(-5.2, 23.7)) * 0.10;
      }

      ${LOCAL_REFLECTION_GLSL}

      void main() {
        vec2 wpXZ = vWorldPos.xz;
        vec2 flow = normalize(uFlowDir + vec2(1e-4, 0.0));
        vec2 flowOrtho = vec2(-flow.y, flow.x);
        float t = uTime * uFlowSpeed;

        // Dual-layer counter-scrolling tangent-space normal maps (different scales & rotated axis!)
        vec2 uvA = wpXZ * uNormalTiling - flow * (t * 0.32) + flowOrtho * (t * 0.07);
        vec2 uvB = vec2(
          wpXZ.x * 0.78 - wpXZ.y * 0.62,
          wpXZ.x * 0.62 + wpXZ.y * 0.78
        ) * (uNormalTiling * 1.43) + flow * (t * 0.21) - flowOrtho * (t * 0.14);

        vec3 nA = texture2D(uNormalMapA, uvA).rgb * 2.0 - 1.0;
        vec3 nB = texture2D(uNormalMapB, uvB).rgb * 2.0 - 1.0;
        // Blend a fine micro-glint third octave from normalMapA rotated differently
        vec2 uvC = wpXZ * (uNormalTiling * 2.75) - flow * (t * 0.48) - flowOrtho * (t * 0.19);
        vec3 nC = texture2D(uNormalMapA, uvC).rgb * 2.0 - 1.0;

        vec2 combinedTS = (nA.xy * 0.50 + nB.xy * 0.36 + nC.xy * 0.18) * uNormalScale;
        vec3 n = normalize(vNormalW + vec3(combinedTS.x, 0.0, combinedTS.y));

        vec3 v = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(n, v), 0.0, 0.9999);
        float fresnel = clamp(
          uFresnelBias + (1.0 - uFresnelBias) * pow(max(1.0 - ndotv, 1e-4), uFresnelPower),
          0.0,
          0.95
        );

        // Organic Beer-Lambert optical depth factor (uses world XZ so rotated Ring/Plane meshes work identically)
        vec2 rel = wpXZ - uShoreCenter;
        float rad = length(rel);
        float shoreNoise = (fbm2(wpXZ * 0.18 + vec2(t * 0.05, -t * 0.04)) - 0.5) * 1.35;
        float depthNorm = 0.65;
        float shoreDist = 999.0;
        float signedShoreDist = 999.0;

        if (uShoreMode > 1.5) {
          // Uniform river / open channel with organic depth streaks
          float channelVar = fbm2(wpXZ * 0.09 - flow * t * 0.06);
          depthNorm = clamp(0.32 + channelVar * 0.68, 0.0, 1.0);
        } else if (uShoreRadius > 0.001) {
          if (uShoreMode > 0.5) {
            // Outward pond / lake: deep at center, shallow at outer bank
            signedShoreDist = (uShoreRadius - rad) + shoreNoise * 0.65;
            shoreDist = max(0.0, signedShoreDist);
            depthNorm = clamp(
              (shoreDist - uDepthStart) / max(uDepthEnd - uDepthStart, 0.05),
              0.0,
              1.0
            );
          } else {
            // Inward sea around headland / reef / pier: shallow band hugs shoreRadius,
            // deepening BOTH seaward and well inside open water so the viewing channel
            // under the spiral stairs never locks to a flat shallow sheet.
            signedShoreDist = (rad - uShoreRadius) + shoreNoise * 0.65;
            shoreDist = abs(signedShoreDist);
            float seawardDepth = max(0.0, signedShoreDist);
            float innerDeepen = max(0.0, -signedShoreDist - 1.6) * 0.95;
            depthNorm = clamp(
              (max(seawardDepth, innerDeepen) - uDepthStart) / max(uDepthEnd - uDepthStart, 0.05),
              0.0,
              1.0
            );
          }
        } else {
          float freeVar = fbm2(wpXZ * 0.07 + flow * t * 0.03);
          depthNorm = clamp(0.35 + freeVar * 0.60, 0.0, 1.0);
        }

        // Exponential Beer-Lambert absorption curve + subtle subsurface swell glow
        float opticalDepth = depthNorm * 3.8;
        float transmittance = exp(-opticalDepth);
        float swellGlow = (uWaveHeight > 0.0001)
          ? smoothstep(-uWaveHeight * 0.65, uWaveHeight * 0.78, vWaveH) * 0.18
          : clamp(fbm2(wpXZ * 0.25 + combinedTS * 1.4) - 0.35, 0.0, 1.0) * 0.11;

        vec3 bodyCol = mix(uDeepColor, uShallowColor, clamp(transmittance + swellGlow * (1.0 - depthNorm * 0.55), 0.0, 1.0));
        // Subtle wavelength-dependent absorption tint mid-shelf
        float midShelf = sin(depthNorm * 3.14159265) * 0.16;
        bodyCol = mix(bodyCol, uAbsorptionColor, midShelf);

        // NaN-safe local cube reflection probe + analytic sky fallback
        vec3 reflDir = reflect(-v, n);
        vec3 reflCol = sampleLocalReflection(uEnvCube, uHasEnv, reflDir, uSkyHorizon, uSkyZenith, uReflectTint);

        if (uFoliageStrength > 0.001) {
          float folNoise = fbm2(wpXZ * 0.26 + n.xz * 1.8);
          float folMask = smoothstep(0.26, 0.76, folNoise) * (0.45 + 0.55 * transmittance);
          reflCol = mix(reflCol, uFoliageBounce, folMask * uFoliageStrength);
        }

        vec3 col = mix(bodyCol, reflCol, clamp(fresnel * uEnvIntensity, 0.0, 0.92));

        // Crisp organic sun / moon path sparkles (perturbed normal prevents flat grid dots)
        vec3 lSun = normalize(uSunDir);
        vec3 hSun = normalize(lSun + v);
        float ndhSun = max(dot(n, hSun), 1e-4);
        float microGlint = pow(ndhSun, uSparkleSharpness) * uSparkleIntensity;
        float glitterNoise = smoothstep(0.48, 0.86, fbm2(wpXZ * 1.65 + n.xz * 4.5 + vec2(t * 0.42, -t * 0.31)));
        float sunSpark = pow(ndhSun, uSparkleSharpness * 2.2) * glitterNoise * uSparkleIntensity * 1.35;
        float sunPath = pow(ndhSun, 10.0) * uSparkleIntensity * 0.12;
        col += uSunColor * (microGlint + sunSpark + sunPath);

        // Optional lighthouse / harbor beacon shimmer across waves
        if (uBeaconIntensity > 0.001) {
          vec3 lBeacon = normalize(uBeaconPos - vWorldPos);
          vec3 hBeacon = normalize(lBeacon + v);
          float ndhB = max(dot(n, hBeacon), 1e-4);
          float bSpec = pow(ndhB, 32.0);
          float bStrip = pow(ndhB, 7.0) * 0.30;
          col += uBeaconColor * (bSpec + bStrip) * uBeaconIntensity;
        }

        // Shoreline contact foam (strictly hugs the actual coastline band; never floods open water!)
        float foamMask = 0.0;
        if (uFoamAmount > 0.001 && uShoreRadius > 0.001 && uShoreMode < 1.5) {
          float foamBandDist = (uShoreMode > 0.5)
            ? max(0.0, signedShoreDist)
            : abs(signedShoreDist);
          float shoreWave = sin(foamBandDist * 2.6 - uTime * 1.7 + shoreNoise * 3.1) * 0.5 + 0.5;
          float band = 1.0 - smoothstep(0.0, uFoamWidth * 0.85, foamBandDist);
          // Fade out strictly inland/away on inward coastlines so interior sea stays deep & dark
          float inwardFade = (uShoreMode > 0.5) ? 1.0 : smoothstep(-uFoamWidth * 0.55, 0.15, signedShoreDist);
          float lace = fbm2(wpXZ * 1.05 - flow * t * 0.22 + combinedTS * 2.2);
          float laceCut = smoothstep(0.46, 0.84, lace + band * 0.14 + shoreWave * 0.08);
          foamMask = max(foamMask, band * inwardFade * laceCut * uFoamAmount * 0.68);
        }

        // Breaking wave-crest whitecaps (delicate broken wind-crest lace, zero solid white sheets)
        if (uWhitecapAmount > 0.001 && uWaveHeight > 0.0001) {
          float capLace = fbm2(wpXZ * 0.96 + combinedTS * 1.8 - flow * t * 0.35);
          float cap = smoothstep(0.56, 0.95, vCrest) * smoothstep(0.46, 0.82, capLace);
          float streak = smoothstep(0.82, 0.98, capLace) * smoothstep(0.32, 0.72, vCrest) * 0.22;
          foamMask = max(foamMask, (cap * 0.56 + streak) * uWhitecapAmount);
        }

        // Attenuate foam luminance gently under dark/storm skies so night surf never blows out white
        float skyLum = dot(uSkyHorizon, vec3(0.2126, 0.7152, 0.0722));
        vec3 ambientFoamCol = mix(uFoamColor * 0.34, uFoamColor, smoothstep(0.03, 0.34, skyLum));
        col = mix(col, ambientFoamCol, clamp(foamMask, 0.0, 0.56));

        // Atmospheric horizon distance fog
        if (uFogEnd > uFogStart) {
          float distXZ = length(wpXZ);
          float fogT = smoothstep(uFogStart, uFogEnd, distXZ);
          col = mix(col, uFogColor, fogT);
        }

        // Alpha: deep/shallow optical transition + optional soft outer feather
        float alpha = mix(uShallowAlpha, uOpacity, clamp(depthNorm * 1.4, 0.0, 1.0));
        if (foamMask > 0.02) {
          alpha = max(alpha, clamp(foamMask * 0.95, 0.0, 1.0));
        }
        if (uEdgeFadeRadius > 0.001) {
          float distEdge = length(wpXZ - uShoreCenter);
          float fadeT = 1.0 - smoothstep(uEdgeFadeRadius - uEdgeFadeWidth, uEdgeFadeRadius, distEdge);
          alpha *= fadeT;
        }

        col = _lrSafe(col, uDeepColor);
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.8)), clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// 3. Sculpted Multi-Octave FBM / Ridged / Crater Terrain Geometry Builder
// ---------------------------------------------------------------------------

export interface TerrainCrater {
  x: number;
  z: number;
  /** Outer rim radius (meters). */
  radius: number;
  /** Bowl depth beneath local terrain height (meters, positive cuts downward). */
  depth: number;
  /** Optional raised ejecta rim height (meters, defaults to `depth * 0.34`). */
  rimHeight?: number;
}

export interface TerrainShoreSlope {
  /** Center XZ for radial shore slope (default `[0, 0]`). */
  center?: [number, number];
  /** Radius where terrain crosses the shoreline level (meters). */
  shoreRadius: number;
  /** Half-width of transition ramp across `shoreRadius` (meters, default `4.0`). */
  width?: number;
  /** Elevation inside `shoreRadius` (meters). */
  innerY: number;
  /** Elevation outside `shoreRadius` (meters). */
  outerY: number;
  /** Optional damp shoreline vertex-color tint hex string. */
  shoreTintColor?: string;
}

export interface SculptedTerrainOptions {
  /** `'plane'` creates a subdivided XZ rectangle; `'ring'` creates an annular XZ ring. */
  shape?: 'plane' | 'ring';
  /** Plane width in X (and Z when `sizeZ` omitted). Default `80`. */
  size?: number;
  /** Optional plane depth in Z. */
  sizeZ?: number;
  /** Inner radius for `'ring'` shape (default `10`). */
  innerRadius?: number;
  /** Outer radius for `'ring'` shape (default `65`). */
  outerRadius?: number;
  /** Grid subdivisions (`'plane'`) or radial ring steps (`'ring'`). Default `96` (`'plane'`) / `36` (`'ring'`). */
  segments?: number;
  /** Angular divisions for `'ring'` shape (default `96`). */
  radialSegments?: number;

  /** Base Y elevation offset (default `0`). */
  baseY?: number;
  /** Overall displacement amplitude (meters, default `2.4`). */
  amplitude?: number;
  /** Blend ratio of ridged multifractal noise (`0` = rolling hills, `1` = sharp alpine ridges). Default `0.35`. */
  ridgeAmount?: number;
  /** World-space base noise frequency (default `0.06`). */
  freq?: number;
  /** FBM octaves (`1..6`, default `4`). */
  octaves?: number;
  /** Deterministic PRNG seed (default `1.0`). */
  seed?: number;

  /** Optional flat radius around origin so hero props/tracks sit cleanly. */
  flatCenterRadius?: number;
  /** Smooth ramp width outside `flatCenterRadius` (default `4.5`). */
  flatCenterFade?: number;

  /** Optional lunar/impact craters carved smoothly into terrain. */
  craters?: TerrainCrater[];
  /** Optional gentle shoreline bank or seafloor slope. */
  shoreSlope?: TerrainShoreSlope;
  /** Optional directional sand/snowdrift ripple amplitude (meters, default `0`). */
  rippleAmount?: number;
  /** Ripple travel direction in XZ (default `[0.85, 0.52]`). */
  rippleDir?: [number, number];
  /** Ripple frequency (radians/meter, default `0.75`). */
  rippleFreq?: number;
  /** Optional custom deterministic height override / grading hook (e.g. railway corridor clearance). */
  heightFn?: (x: number, z: number, computedY: number) => number;

  /** Vertex color for flat low-to-mid elevation surfaces (default `'#8BA078'`). */
  slopeColorLow?: string;
  /** Vertex color for high ridges & elevated crests (default `'#D4D8D2'`). */
  slopeColorHigh?: string;
  /** Vertex color for hollows, valleys & snow/moss drifts (default `'#586B4E'`). */
  hollowColor?: string;
  /** Vertex color for steep rock slopes where `normal.y` drops (default `'#4A4D52'`). */
  steepColor?: string;

  /** World-space UV repeats per meter (default `0.12`). Written to both `uv` and `uv1` for `aoMap`. */
  uvScale?: number;
}

// Fast deterministic 2D value noise (zero allocations, identical between geometry & height sampler)
function hash2(ix: number, iz: number, seed: number): number {
  let n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123;
  n -= Math.floor(n);
  return n;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-6) return x < edge0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (x - edge0) / denom));
  return t * t * (3 - 2 * t);
}

function noise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function sampleRawTerrain(
  x: number,
  z: number,
  opts: {
    baseY: number;
    amplitude: number;
    ridgeAmount: number;
    freq: number;
    octaves: number;
    seed: number;
    flatCenterRadius: number;
    flatCenterFade: number;
    craters?: TerrainCrater[];
    shoreSlope?: TerrainShoreSlope;
    rippleAmount: number;
    rx: number;
    rz: number;
    rippleFreq: number;
    heightFn?: (x: number, z: number, computedY: number) => number;
  }
): { y: number; ridgeFactor: number; shoreProximity: number } {
  let fbmSum = 0;
  let ridgeSum = 0;
  let ampSum = 0;
  let amp = 0.5;
  let f = opts.freq;

  for (let o = 0; o < opts.octaves; o++) {
    const n = noise2D(x * f, z * f, opts.seed + o * 13.37);
    fbmSum += (n * 2 - 1) * amp;
    const r = 1.0 - Math.abs(n * 2 - 1);
    ridgeSum += r * r * amp;
    ampSum += amp;
    f *= 2.07;
    amp *= 0.48;
  }

  const fbmNorm = ampSum > 0 ? fbmSum / ampSum : 0;
  const ridgeNorm = ampSum > 0 ? ridgeSum / ampSum : 0;
  const combined = fbmNorm * (1 - opts.ridgeAmount) + (ridgeNorm * 1.4 - 0.45) * opts.ridgeAmount;

  let centerMask = 1.0;
  if (opts.flatCenterRadius > 0) {
    const r = Math.hypot(x, z);
    centerMask = smoothstep(opts.flatCenterRadius, opts.flatCenterRadius + opts.flatCenterFade, r);
  }

  let y = opts.baseY + combined * opts.amplitude * centerMask;

  // Optional sand/seafloor/snowdrift ripples (gentle phase warp eliminates straight lines)
  if (opts.rippleAmount > 0.0001) {
    const warp = noise2D(x * 0.14, z * 0.14, opts.seed + 41.2) * 2.2;
    const phase = (x * opts.rx + z * opts.rz) * opts.rippleFreq + warp;
    y += Math.sin(phase) * opts.rippleAmount * centerMask;
  }

  // Optional shoreline bank / seafloor slope
  let shoreProximity = 0;
  if (opts.shoreSlope) {
    const cx = opts.shoreSlope.center ? opts.shoreSlope.center[0] : 0;
    const cz = opts.shoreSlope.center ? opts.shoreSlope.center[1] : 0;
    const w = opts.shoreSlope.width ?? 4.0;
    const rad = Math.hypot(x - cx, z - cz);
    const t = smoothstep(opts.shoreSlope.shoreRadius - w, opts.shoreSlope.shoreRadius + w, rad);
    y += opts.shoreSlope.innerY * (1 - t) + opts.shoreSlope.outerY * t;
    const distShore = Math.abs(rad - opts.shoreSlope.shoreRadius);
    shoreProximity = 1.0 - smoothstep(0, Math.max(w * 0.9, 1.0), distShore);
  }

  // Optional impact craters (smooth parabolic bowl + raised ejecta rim)
  if (opts.craters && opts.craters.length > 0) {
    for (let i = 0; i < opts.craters.length; i++) {
      const c = opts.craters[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const d = Math.hypot(dx, dz);
      const r = Math.max(c.radius, 0.01);
      const rn = d / r;
      if (rn < 1.85) {
        const rimH = c.rimHeight ?? c.depth * 0.34;
        if (rn < 1.0) {
          // Smooth floor + bowl wall curving cleanly up to rim peak at rn = 1.0
          const bowl = 1.0 - rn * rn;
          const rimPeak = Math.exp(-Math.pow((rn - 0.96) / 0.16, 2));
          y += -c.depth * bowl * bowl + rimH * rimPeak;
        } else {
          // Outer ejecta slope decaying gently back to ambient regolith
          const outer = Math.exp(-Math.pow((rn - 0.96) / 0.36, 2));
          y += rimH * outer;
        }
      }
    }
  }

  if (opts.heightFn) {
    y = opts.heightFn(x, z, y);
  }

  return { y, ridgeFactor: ridgeNorm, shoreProximity };
}

function resolveTerrainParams(options: SculptedTerrainOptions) {
  const rippleDir = options.rippleDir ?? [0.85, 0.52];
  const rl = Math.hypot(rippleDir[0], rippleDir[1]);
  return {
    baseY: options.baseY ?? 0,
    amplitude: options.amplitude ?? 2.4,
    ridgeAmount: Math.max(0, Math.min(1, options.ridgeAmount ?? 0.35)),
    freq: options.freq ?? 0.06,
    octaves: Math.max(1, Math.min(6, Math.round(options.octaves ?? 4))),
    seed: options.seed ?? 1.0,
    flatCenterRadius: options.flatCenterRadius ?? 0,
    flatCenterFade: Math.max(0.1, options.flatCenterFade ?? 4.5),
    craters: options.craters,
    shoreSlope: options.shoreSlope,
    rippleAmount: options.rippleAmount ?? 0,
    rx: rl > 1e-4 ? rippleDir[0] / rl : 1,
    rz: rl > 1e-4 ? rippleDir[1] / rl : 0,
    rippleFreq: options.rippleFreq ?? 0.75,
    heightFn: options.heightFn,
  };
}

/**
 * Deterministic height sampler matching `buildSculptedTerrainGeometry` exactly.
 * Use this when scattering CC0 trees, boulders, cottages, or moon rocks so zero assets float.
 */
export function sampleSculptedTerrainHeight(
  options: SculptedTerrainOptions,
  x: number,
  z: number
): number {
  return sampleRawTerrain(x, z, resolveTerrainParams(options)).y;
}

/**
 * Builds an organic displaced terrain `BufferGeometry` (`'plane'` or `'ring'`) with:
 * - Multi-octave FBM + ridged multifractal hills/peaks
 * - Optional impact craters, shoreline bank/seafloor slopes, and wind/sand ripples
 * - Smooth vertex normals
 * - Slope + elevation linear vertex colors (`vertexColors: true` ready)
 * - Clean world-scale `uv` AND `uv1` for Three `0.169` `aoMap` + ambientCG PBR textures
 */
export function buildSculptedTerrainGeometry(
  options: SculptedTerrainOptions = {}
): THREE.BufferGeometry {
  const shape = options.shape ?? 'plane';
  const uvScale = options.uvScale ?? 0.12;
  const params = resolveTerrainParams(options);

  let geo: THREE.BufferGeometry;
  if (shape === 'ring') {
    const innerR = Math.max(0.05, options.innerRadius ?? 10);
    const outerR = Math.max(innerR + 0.5, options.outerRadius ?? 65);
    const radialSegs = Math.max(8, Math.round(options.radialSegments ?? 96));
    const phiSegs = Math.max(4, Math.round(options.segments ?? 36));
    geo = new THREE.RingGeometry(innerR, outerR, radialSegs, phiSegs);
    geo.rotateX(-Math.PI / 2);
  } else {
    const sizeX = options.size ?? 80;
    const sizeZ = options.sizeZ ?? sizeX;
    const segs = Math.max(4, Math.round(options.segments ?? 96));
    geo = new THREE.PlaneGeometry(sizeX, sizeZ, segs, segs);
    geo.rotateX(-Math.PI / 2);
  }

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const uvs = new Float32Array(count * 2);
  const ridges = new Float32Array(count);
  const shores = new Float32Array(count);

  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const s = sampleRawTerrain(x, z, params);
    const y = Number.isFinite(s.y) ? s.y : params.baseY;
    pos.setY(i, y);

    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    ridges[i] = s.ridgeFactor;
    shores[i] = s.shoreProximity;

    uvs[i * 2] = x * uvScale;
    uvs[i * 2 + 1] = z * uvScale;
  }

  pos.needsUpdate = true;
  const uvAttr = new THREE.BufferAttribute(uvs, 2);
  geo.setAttribute('uv', uvAttr);
  // Three.js 0.169 uses uv1 for aoMap
  geo.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(uvs), 2));

  geo.computeVertexNormals();
  const nrm = geo.attributes.normal as THREE.BufferAttribute;

  // Slope + elevation vertex colors (linear RGB)
  const colLow = new THREE.Color(options.slopeColorLow ?? '#8BA078');
  const colHigh = new THREE.Color(options.slopeColorHigh ?? '#D4D8D2');
  const colHollow = new THREE.Color(options.hollowColor ?? '#586B4E');
  const colSteep = new THREE.Color(options.steepColor ?? '#4A4D52');
  const colShore = options.shoreSlope?.shoreTintColor
    ? new THREE.Color(options.shoreSlope.shoreTintColor)
    : null;
  const tmp = new THREE.Color();

  const colors = new Float32Array(count * 3);
  const ySpan = Math.max(maxY - minY, 0.001);
  const hasRelief = maxY - minY > 0.05;

  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    const ny = Math.max(0, Math.min(1, nrm.getY(i)));
    const elevT = hasRelief ? Math.max(0, Math.min(1, (y - minY) / ySpan)) : 0.5;
    const steepT = Math.max(0, Math.min(1, smoothstep(0.14, 0.52, 1.0 - ny)));
    const hollowT = hasRelief
      ? (1.0 - smoothstep(0.05, 0.42, elevT)) * (1.0 - steepT * 0.5)
      : 0.0;
    const highT = hasRelief
      ? smoothstep(0.42, 0.94, elevT * 0.72 + ridges[i] * 0.36)
      : 0.0;

    tmp.copy(colLow);
    tmp.lerp(colHollow, hollowT * 0.75);
    tmp.lerp(colHigh, highT * 0.85);
    tmp.lerp(colSteep, steepT);

    if (colShore && shores[i] > 0.001) {
      tmp.lerp(colShore, shores[i] * 0.78);
    }

    colors[i * 3] = Math.max(0, Math.min(1, tmp.r));
    colors[i * 3 + 1] = Math.max(0, Math.min(1, tmp.g));
    colors[i * 3 + 2] = Math.max(0, Math.min(1, tmp.b));
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
