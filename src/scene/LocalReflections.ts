import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { SPIRAL_CONFIG, pilgrimTelemetry } from '../world/contracts';

export interface LocalReflectionProbeOptions {
  /** 0-based floor index (e.g. 6 for 7F, 7 for 8F, 11 for 12F, 17 for 18F). */
  floorIdx: number;
  /** Local probe position relative to floor origin [0, floorIdx * FH, 0]. Defaults to [0, 2.2, 0]. */
  localPosition?: [number, number, number];
  /** Explicit world-space position override (takes precedence over localPosition). */
  worldPosition?: [number, number, number];
  /** Cube render target resolution (power of 2). Defaults to 64. */
  resolution?: number;
  /** Near / far clip planes for the one-shot CubeCamera. */
  near?: number;
  far?: number;
  /** Floor-distance activation gate matching CulledFloor. Defaults to 0.85. */
  activationRange?: number;
  /** Frames to wait after entering the floor before firing the single capture (lets sky/GLBs settle). */
  settleFrames?: number;
  /** Optional ref to objects (e.g. water mesh itself) hidden strictly during capture to prevent self-reflection. */
  hideDuringCaptureRef?: React.RefObject<THREE.Object3D | THREE.Object3D[] | null>;
  /** Optional Fresnel water ShaderMaterial to auto-bind uEnvCube & uHasEnv uniforms with zero setState. */
  targetMaterial?: THREE.ShaderMaterial | null;
  /** Optional extra key to trigger a single recapture (e.g. when switching scene mood). */
  recaptureKey?: number | string;
}

export interface LocalReflectionProbeHandle {
  /** Half-float cube reflection texture (safe to bind immediately as samplerCube). */
  envCube: THREE.CubeTexture;
  /** Ref that flips to true once the one-shot capture completes. */
  hasCapturedRef: React.MutableRefObject<boolean>;
  /** Imperatively request a single re-capture on a future frame (never loops). */
  recapture: () => void;
}

/** Shared global frame guard so at most ONE probe bakes per frame during fast floor jumps. */
let lastGlobalCaptureTime = -1;

/**
 * Lightweight GAFA-style local reflection probe.
 * Uses `WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType })` and captures
 * **lazily / one-shot** on floor enter after a short settle delay — NEVER every frame.
 * Mutates `targetMaterial.uniforms` directly (zero React `setState` in `useFrame`).
 */
export function useLocalReflectionProbe(
  options: LocalReflectionProbeOptions
): LocalReflectionProbeHandle {
  const {
    floorIdx,
    localPosition,
    worldPosition,
    resolution = 64,
    near = 0.4,
    far = 180,
    activationRange = 0.85,
    settleFrames = 2,
    hideDuringCaptureRef,
    targetMaterial,
    recaptureKey,
  } = options;

  const { gl, scene } = useThree();

  const { cubeRT, cubeCamera } = useMemo(() => {
    const rt = new THREE.WebGLCubeRenderTarget(resolution, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    const cam = new THREE.CubeCamera(near, far, rt);
    cam.layers.enable(0);
    return { cubeRT: rt, cubeCamera: cam };
  }, [resolution, near, far]);

  const hasCapturedRef = useRef(false);
  const settleCountRef = useRef(0);
  const prevRecaptureKeyRef = useRef(recaptureKey);

  // Immediately bind the valid CubeTexture handle (uHasEnv stays 0 until baked)
  useEffect(() => {
    if (targetMaterial?.uniforms?.uEnvCube) {
      targetMaterial.uniforms.uEnvCube.value = cubeRT.texture;
    }
    if (targetMaterial?.uniforms?.uHasEnv) {
      targetMaterial.uniforms.uHasEnv.value = hasCapturedRef.current ? 1.0 : 0.0;
    }
  }, [cubeRT, targetMaterial]);

  // Reset one-shot flag only when recaptureKey explicitly changes
  useEffect(() => {
    if (prevRecaptureKeyRef.current !== recaptureKey) {
      prevRecaptureKeyRef.current = recaptureKey;
      hasCapturedRef.current = false;
      settleCountRef.current = 0;
    }
  }, [recaptureKey]);

  useEffect(() => {
    return () => {
      cubeRT.dispose();
    };
  }, [cubeRT]);

  useFrame((state) => {
    if (hasCapturedRef.current) return;

    const dist = Math.abs(pilgrimTelemetry.progressFloors - floorIdx);
    if (dist > activationRange) {
      settleCountRef.current = 0;
      return;
    }

    if (settleCountRef.current < settleFrames) {
      settleCountRef.current += 1;
      return;
    }

    // state.clock.elapsedTime is identical for every subscriber within the same R3F frame
    // and unaffected by CubeCamera's 6 internal face renders.
    const frameTime = state.clock.elapsedTime;
    if (lastGlobalCaptureTime === frameTime) return;
    lastGlobalCaptureTime = frameTime;

    // Position probe in exact world coordinates
    if (worldPosition) {
      cubeCamera.position.set(worldPosition[0], worldPosition[1], worldPosition[2]);
    } else {
      const lx = localPosition ? localPosition[0] : 0;
      const ly = localPosition ? localPosition[1] : 2.2;
      const lz = localPosition ? localPosition[2] : 0;
      cubeCamera.position.set(lx, floorIdx * SPIRAL_CONFIG.floorHeight + ly, lz);
    }

    // Temporarily hide self-reflecting water meshes so the cube capture sees clean sky/architecture
    const hideVal = hideDuringCaptureRef?.current;
    const hiddenList: THREE.Object3D[] = Array.isArray(hideVal)
      ? hideVal
      : hideVal
        ? [hideVal]
        : [];
    const prevVis = hiddenList.map((o) => o.visible);
    for (let i = 0; i < hiddenList.length; i++) hiddenList[i].visible = false;

    const prevXR = gl.xr.enabled;
    const prevShadowAuto = gl.shadowMap.autoUpdate;
    const prevShadowEnabled = gl.shadowMap.enabled;
    const prevToneMapping = gl.toneMapping;
    const prevRenderTarget = gl.getRenderTarget();

    try {
      gl.xr.enabled = false;
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.enabled = false;
      gl.toneMapping = THREE.NoToneMapping;

      scene.add(cubeCamera);
      cubeCamera.update(gl, scene);
      scene.remove(cubeCamera);
    } finally {
      gl.setRenderTarget(prevRenderTarget);
      gl.toneMapping = prevToneMapping;
      gl.shadowMap.enabled = prevShadowEnabled;
      gl.shadowMap.autoUpdate = prevShadowAuto;
      gl.xr.enabled = prevXR;
      for (let i = 0; i < hiddenList.length; i++) hiddenList[i].visible = prevVis[i];
    }

    hasCapturedRef.current = true;
    if (targetMaterial?.uniforms?.uEnvCube) {
      targetMaterial.uniforms.uEnvCube.value = cubeRT.texture;
    }
    if (targetMaterial?.uniforms?.uHasEnv) {
      targetMaterial.uniforms.uHasEnv.value = 1.0;
    }
  });

  const recapture = useMemo(
    () => () => {
      hasCapturedRef.current = false;
      settleCountRef.current = 0;
    },
    []
  );

  return {
    envCube: cubeRT.texture,
    hasCapturedRef,
    recapture,
  };
}

/**
 * Reusable GLSL helper snippet for custom water shaders wishing to mix a local
 * cube-map reflection probe with an analytic sky/foliage fallback.
 */
export const LOCAL_REFLECTION_GLSL = /* glsl */ `
  vec3 _lrSafe(vec3 c, vec3 fallback) {
    float ok = step(0.0, c.r) * step(c.r, 64.0)
             * step(0.0, c.g) * step(c.g, 64.0)
             * step(0.0, c.b) * step(c.b, 64.0);
    // Reject NaN/Inf safely in GLSL ES without requiring isnan()/isinf()
    bool fin = (c.r == c.r) && (c.g == c.g) && (c.b == c.b) && (ok > 0.5);
    return fin ? clamp(c, vec3(0.0), vec3(1.6)) : fallback;
  }

  vec3 sampleLocalReflection(
    samplerCube envCube,
    float hasEnv,
    vec3 reflDir,
    vec3 fallbackHorizon,
    vec3 fallbackZenith,
    vec3 tint
  ) {
    // Bias upward gently so grazing water samples sky/canopy instead of dark floor void
    vec3 d = normalize(vec3(reflDir.x, max(reflDir.y, 0.08) * 0.8 + 0.14, reflDir.z));
    vec3 analytic = mix(fallbackHorizon, fallbackZenith, pow(max(d.y, 1e-4), 0.55));
    if (hasEnv < 0.5) {
      return analytic;
    }
    // 4-tap wide cross-filter softens probe silhouettes so Sobel/Kuwahara styles NEVER trace dark oil-slick islands
    float s = 0.22;
    vec3 p0 = _lrSafe(textureCube(envCube, normalize(d + vec3( s, 0.04,  0.0))).rgb, analytic);
    vec3 p1 = _lrSafe(textureCube(envCube, normalize(d + vec3(-s, 0.04,  0.0))).rgb, analytic);
    vec3 p2 = _lrSafe(textureCube(envCube, normalize(d + vec3(0.0, 0.06,  s))).rgb, analytic);
    vec3 p3 = _lrSafe(textureCube(envCube, normalize(d + vec3(0.0, 0.06, -s))).rgb, analytic);
    vec3 probe = (p0 + p1 + p2 + p3) * 0.25;
    // Soft luminous mix with NO hard luminance cutoff threshold
    float lum = dot(probe, vec3(0.2126, 0.7152, 0.0722));
    float softBlend = 0.36 * clamp(lum * 1.4 + 0.12, 0.0, 1.0);
    return mix(analytic, mix(analytic, probe * tint, 0.85), softBlend);
  }
`;

export interface FresnelWaterOptions {
  deepColor?: string;
  shallowColor?: string;
  skyHorizon?: string;
  skyZenith?: string;
  foliageBounce?: string;
  foliageStrength?: number;
  reflectTint?: string;
  envIntensity?: number;
  fresnelPower?: number;
  fresnelBias?: number;
  rippleScale?: number;
  rippleStrength?: number;
  rippleSpeed?: number;
  waveHeight?: number;
  waveFreq?: number;
  waveSpeed?: number;
  waveChop?: number;
  sunDir?: [number, number, number];
  sunColor?: string;
  sparkleIntensity?: number;
  sparkleSharpness?: number;
  foamColor?: string;
  foamAmount?: number;
  edgeDarkenStart?: number;
  edgeDarkenEnd?: number;
  fogColor?: string;
  fogStart?: number;
  fogEnd?: number;
  /** Optional beacon / lighthouse / green-light glint across water waves. */
  beaconPos?: [number, number, number];
  beaconColor?: string;
  beaconIntensity?: number;
  /** Optional water transparency (default 1.0 opaque). */
  opacity?: number;
}

/**
 * Reusable Fresnel water-reflection shader pairing smoothly with `useLocalReflectionProbe`.
 * Suitable for calm lily ponds (`7F`), choppy storm seas (`8F`), harbor bays (`12F`),
 * and sparkling noon Mediterranean oceans (`18F`).
 */
export function createFresnelWaterMaterial(options: FresnelWaterOptions = {}): THREE.ShaderMaterial {
  const {
    deepColor = '#183C42',
    shallowColor = '#2F6268',
    skyHorizon = '#E8DFCF',
    skyZenith = '#A9C2D8',
    foliageBounce = '#7E9D6B',
    foliageStrength = 0.25,
    reflectTint = '#FFFFFF',
    envIntensity = 0.72,
    fresnelPower = 2.6,
    fresnelBias = 0.14,
    rippleScale = 1.05,
    rippleStrength = 0.16,
    rippleSpeed = 0.16,
    waveHeight = 0.0,
    waveFreq = 0.22,
    waveSpeed = 1.15,
    waveChop = 0.0,
    sunDir = [-0.45, 0.58, 0.65],
    sunColor = '#FFF2D6',
    sparkleIntensity = 0.35,
    sparkleSharpness = 36.0,
    foamColor = '#E6F0F8',
    foamAmount = 0.0,
    edgeDarkenStart = 14.0,
    edgeDarkenEnd = 10.5,
    fogColor = '#D6D8DC',
    fogStart = 42.0,
    fogEnd = 82.0,
    beaconPos = [0, 20, 0],
    beaconColor = '#70FFB0',
    beaconIntensity = 0.0,
    opacity = 1.0,
  } = options;

  const isTransparent = opacity < 0.999;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uEnvCube: { value: null },
      uHasEnv: { value: 0.0 },
      uEnvIntensity: { value: envIntensity },
      uDeepColor: { value: new THREE.Color(deepColor) },
      uShallowColor: { value: new THREE.Color(shallowColor) },
      uSkyHorizon: { value: new THREE.Color(skyHorizon) },
      uSkyZenith: { value: new THREE.Color(skyZenith) },
      uFoliageBounce: { value: new THREE.Color(foliageBounce) },
      uFoliageStrength: { value: foliageStrength },
      uReflectTint: { value: new THREE.Color(reflectTint) },
      uFresnelPower: { value: fresnelPower },
      uFresnelBias: { value: fresnelBias },
      uRippleScale: { value: rippleScale },
      uRippleStrength: { value: rippleStrength },
      uRippleSpeed: { value: rippleSpeed },
      uWaveHeight: { value: waveHeight },
      uWaveFreq: { value: waveFreq },
      uWaveSpeed: { value: waveSpeed },
      uWaveChop: { value: waveChop },
      uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
      uSunColor: { value: new THREE.Color(sunColor) },
      uSparkleIntensity: { value: sparkleIntensity },
      uSparkleSharpness: { value: sparkleSharpness },
      uFoamColor: { value: new THREE.Color(foamColor) },
      uFoamAmount: { value: foamAmount },
      uEdgeDarkenStart: { value: edgeDarkenStart },
      uEdgeDarkenEnd: { value: edgeDarkenEnd },
      uFogColor: { value: new THREE.Color(fogColor) },
      uFogStart: { value: fogStart },
      uFogEnd: { value: fogEnd },
      uBeaconPos: { value: new THREE.Vector3(...beaconPos) },
      uBeaconColor: { value: new THREE.Color(beaconColor) },
      uBeaconIntensity: { value: beaconIntensity },
      uOpacity: { value: opacity },
    },
    transparent: isTransparent,
    depthWrite: !isTransparent,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveHeight;
      uniform float uWaveFreq;
      uniform float uWaveSpeed;
      uniform float uWaveChop;
      varying vec3 vWorldPos;
      varying float vWaveH;
      varying vec3 vNormalW;

      float waveFn(vec2 p, float t) {
        if (uWaveHeight <= 0.0001) return 0.0;
        float w1 = sin(p.x * uWaveFreq + p.y * uWaveFreq * 0.36 + t * uWaveSpeed)
                 * cos(p.y * uWaveFreq * 0.86 - p.x * uWaveFreq * 0.32 + t * uWaveSpeed * 0.72) * 0.58;
        float w2 = sin((p.x * uWaveFreq * 2.18 - p.y * uWaveFreq * 1.62) + t * uWaveSpeed * 1.48) * 0.28;
        float w3 = cos((p.x * uWaveFreq * 0.78 + p.y * uWaveFreq * 2.42) - t * uWaveSpeed * 0.92) * 0.18;
        float chop = abs(sin((p.x * uWaveFreq * 1.54 + p.y * uWaveFreq * 1.32) + t * uWaveSpeed * 1.24)) * uWaveChop;
        return (w1 + w2 + w3 - chop) * uWaveHeight;
      }

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float h = waveFn(wp.xz, uTime);
        vec3 nW = vec3(0.0, 1.0, 0.0);
        if (uWaveHeight > 0.0001) {
          float eps = 0.42;
          float hx = waveFn(wp.xz + vec2(eps, 0.0), uTime);
          float hz = waveFn(wp.xz + vec2(0.0, eps), uTime);
          nW = normalize(vec3(h - hx, eps * 0.92, h - hz));
        }
        wp.y += h;
        vWorldPos = wp.xyz;
        vWaveH = h;
        vNormalW = nW;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform samplerCube uEnvCube;
      uniform float uHasEnv;
      uniform float uEnvIntensity;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uFoliageBounce;
      uniform float uFoliageStrength;
      uniform vec3 uReflectTint;
      uniform float uFresnelPower;
      uniform float uFresnelBias;
      uniform float uRippleScale;
      uniform float uRippleStrength;
      uniform float uRippleSpeed;
      uniform float uWaveHeight;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSparkleIntensity;
      uniform float uSparkleSharpness;
      uniform vec3 uFoamColor;
      uniform float uFoamAmount;
      uniform float uEdgeDarkenStart;
      uniform float uEdgeDarkenEnd;
      uniform vec3 uFogColor;
      uniform float uFogStart;
      uniform float uFogEnd;
      uniform vec3 uBeaconPos;
      uniform vec3 uBeaconColor;
      uniform float uBeaconIntensity;
      uniform float uOpacity;

      varying vec3 vWorldPos;
      varying float vWaveH;
      varying vec3 vNormalW;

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

      ${LOCAL_REFLECTION_GLSL}

      void main() {
        vec2 p = vWorldPos.xz;
        float t = uTime * uRippleSpeed;
        float r1 = vnoise(p * uRippleScale + vec2(t * 0.65, -t * 0.42));
        float r2 = vnoise(p * uRippleScale * 2.15 - vec2(t * 0.92, t * 0.58));
        float r3 = vnoise(p * uRippleScale * 4.10 + vec2(t * 0.35, t * 0.77));
        float rip = r1 * 0.52 + r2 * 0.32 + r3 * 0.16;

        // Analytic ripple gradient (gentle horizontal Monet wavelets + multi-octave wind chop)
        vec2 grad = vec2(
          (r1 - 0.5) * 0.65 + (r2 - 0.5) * 0.55,
          (r2 - 0.5) * 0.68 + (r3 - 0.5) * 0.48 + sin(p.x * 2.3 + uTime * 0.65) * 0.12
        ) * uRippleStrength;

        vec3 n = normalize(vNormalW + vec3(grad.x, 0.0, grad.y));
        vec3 v = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(n, v), 0.0, 0.9999);
        float fresnel = clamp(uFresnelBias + (1.0 - uFresnelBias) * pow(max(1.0 - ndotv, 1e-4), uFresnelPower), 0.0, 0.96);

        float rad = length(p);
        float edgeAO = smoothstep(uEdgeDarkenStart, uEdgeDarkenEnd, rad);
        float swell = (uWaveHeight > 0.0001)
          ? smoothstep(-uWaveHeight * 0.75, uWaveHeight * 0.85, vWaveH + (rip - 0.5) * uWaveHeight * 0.35)
          : clamp(0.32 + rip * 0.58, 0.0, 1.0);

        vec3 waterCol = mix(uDeepColor, uShallowColor, swell * mix(0.65, 1.0, edgeAO));

        // Sample local reflection probe with soft analytic sky/foliage fallback
        vec3 reflDir = reflect(-v, n);
        vec3 reflCol = sampleLocalReflection(uEnvCube, uHasEnv, reflDir, uSkyHorizon, uSkyZenith, uReflectTint);

        // Impressionist foliage / shoreline dapple bounce blended subtly into calm reflections
        if (uFoliageStrength > 0.001) {
          float folNoise = vnoise(p * 0.34 + n.xz * 2.2);
          float folMask = smoothstep(0.28, 0.78, folNoise) * (1.0 - edgeAO * 0.45);
          reflCol = mix(reflCol, uFoliageBounce, folMask * uFoliageStrength);
        }

        vec3 col = mix(waterCol, reflCol, clamp(fresnel * uEnvIntensity, 0.0, 0.9));

        // Organic wave-aligned sun specular glint (no polka-dot grid; NaN-safe pow!)
        vec3 lSun = normalize(uSunDir);
        vec3 hSun = normalize(lSun + v);
        float ndhSun = max(dot(n, hSun), 1e-4);
        float sunSpec = pow(ndhSun, uSparkleSharpness) * uSparkleIntensity;
        float sunPath = pow(ndhSun, 9.0) * uSparkleIntensity * 0.22;
        col += uSunColor * (sunSpec + sunPath);

        // Optional harbor beacon / lighthouse specular streak across water ripples
        if (uBeaconIntensity > 0.001) {
          vec3 lBeacon = normalize(uBeaconPos - vWorldPos);
          vec3 hBeacon = normalize(lBeacon + v);
          float ndhB = max(dot(n, hBeacon), 1e-4);
          float bSpec = pow(ndhB, 26.0);
          float bStrip = pow(ndhB, 6.0) * 0.32;
          col += uBeaconColor * (bSpec + bStrip) * uBeaconIntensity;
        }

        // Optional breaking storm whitecap crest foam
        if (uFoamAmount > 0.001 && uWaveHeight > 0.0001) {
          float lace = smoothstep(0.36, 0.80, r2) * 0.72 + smoothstep(0.45, 0.88, r1) * 0.32;
          float hNorm = (vWaveH / max(uWaveHeight, 0.01)) + (rip - 0.5) * 0.38;
          float crestFoam = smoothstep(0.24, 0.70, hNorm) * lace;
          float streakFoam = smoothstep(0.76, 0.95, rip) * smoothstep(-0.08, 0.45, hNorm) * 0.30;
          col = mix(col, uFoamColor, clamp((crestFoam * 0.62 + streakFoam) * uFoamAmount, 0.0, 0.76));
        }

        // Gentle atmospheric distance horizon fade
        if (uFogEnd > uFogStart) {
          float dist = length(p);
          float fogT = smoothstep(uFogStart, uFogEnd, dist);
          col = mix(col, uFogColor, fogT);
        }

        // Strict finite clamp prevents any stray NaN/Inf from poisoning Bloom or Kuwahara
        col = _lrSafe(col, uDeepColor);
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(3.0)), uOpacity);
      }
    `,
  });
}
