import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { evaluateWorldBlend, pilgrimTelemetry } from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';

/**
 * Large BackSide atmospheric sky dome centered on camera, interpolating a 3-stop
 * vertical sky gradient (uNadir / uHorizon / uZenith) smoothly across all 20 literary realms.
 */
export const AtmosphericSkyDome: React.FC = () => {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const cNadirA = useMemo(() => new THREE.Color(), []);
  const cNadirB = useMemo(() => new THREE.Color(), []);
  const cHorizA = useMemo(() => new THREE.Color(), []);
  const cHorizB = useMemo(() => new THREE.Color(), []);
  const cZenA = useMemo(() => new THREE.Color(), []);
  const cZenB = useMemo(() => new THREE.Color(), []);

  const shaderArgs = useMemo(() => {
    const f0 = useWorldStore.getState().worldPack.floors[0].atmosphere;
    return {
      uniforms: {
        uNadir: { value: new THREE.Color(f0.skyNadir) },
        uHorizon: { value: new THREE.Color(f0.skyHorizon) },
        uZenith: { value: new THREE.Color(f0.skyZenith) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uNadir;
        uniform vec3 uHorizon;
        uniform vec3 uZenith;
        varying vec3 vLocalDir;
        float skyHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float skyNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x),
            mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        void main() {
          float y = vLocalDir.y;
          vec3 col = y >= 0.0
            ? mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.36))
            : mix(uHorizon, uNadir, pow(clamp(-y, 0.0, 1.0), 0.65));
          float band = exp(-abs(y) * 5.2) * 0.055;
          float lumSky = dot(uHorizon, vec3(0.299, 0.587, 0.114));
          col += band * mix(uHorizon, uHorizon * 1.16 + vec3(0.02, 0.015, 0.01), smoothstep(0.18, 0.65, lumSky));
          float daylightSky = smoothstep(0.14, 0.44, uZenith.b - uZenith.r * 0.7) * smoothstep(0.03, 0.25, y);
          float warmDuskSky = smoothstep(0.16, 0.58, lumSky) * smoothstep(0.06, 0.45, uHorizon.r - uHorizon.b) * smoothstep(0.02, 0.28, y);
          float cloudVis = max(daylightSky, warmDuskSky * 0.75);
          if (cloudVis > 0.01) {
            vec2 warpUv = vLocalDir.xz / (max(y, 0.08) + 0.32);
            float wOff = (skyNoise(warpUv * 2.2) - 0.5) * 0.35;
            vec2 cloudUv = (warpUv + vec2(wOff, -wOff * 0.6)) * vec2(4.2, 11.5);
            float c = smoothstep(0.58, 0.88, (0.65 * skyNoise(cloudUv) + 0.35 * skyNoise(cloudUv * 2.15 + vec2(3.7, 1.9))));
            vec3 cloudCol = mix(vec3(0.97, 0.96, 0.93), uHorizon * 1.18 + vec3(0.12, 0.07, 0.04), warmDuskSky * 0.65);
            col = mix(col, cloudCol, c * 0.16 * cloudVis);
          }
          // Subtle ±0.5/255 dithering removes 8-bit gradient banding on dark cosmic/abyssal skies
          float dither = (skyHash(gl_FragCoord.xy) - 0.5) / 255.0;
          gl_FragColor = vec4(col + dither, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    };
  }, []);

  useFrame(({ camera }) => {
    if (meshRef.current) {
      meshRef.current.position.set(camera.position.x, camera.position.y, camera.position.z);
    }
    const mat = matRef.current;
    if (!mat) return;
    const floors = useWorldStore.getState().worldPack.floors;
    const { lowIdx, highIdx, alpha } = evaluateWorldBlend(pilgrimTelemetry.altitudeY);
    const fA = floors[lowIdx].atmosphere;
    const fB = floors[highIdx].atmosphere;

    cNadirA.set(fA.skyNadir);
    cNadirB.set(fB.skyNadir);
    mat.uniforms.uNadir.value.copy(cNadirA).lerp(cNadirB, alpha);

    cHorizA.set(fA.skyHorizon);
    cHorizB.set(fB.skyHorizon);
    mat.uniforms.uHorizon.value.copy(cHorizA).lerp(cHorizB, alpha);

    cZenA.set(fA.skyZenith);
    cZenB.set(fB.skyZenith);
    mat.uniforms.uZenith.value.copy(cZenA).lerp(cZenB, alpha);
  });

  return (
    <mesh ref={meshRef} renderOrder={-10}>
      <sphereGeometry args={[340, 32, 20]} />
      <shaderMaterial ref={matRef} attach="material" args={[shaderArgs]} />
    </mesh>
  );
};

/** 1F Chromatic Dispersion Underwater Caustic Light Network */
export function createUnderwaterCausticsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#A8F2F7') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;

      float rippleLayer(vec2 p, float t) {
        vec2 warp = vec2(
          sin(p.y * 0.72 + t * 0.55) * 0.42 + cos(p.x * 0.48 - t * 0.41) * 0.28,
          cos(p.x * 0.68 - t * 0.50) * 0.42 + sin(p.y * 0.52 + t * 0.37) * 0.28
        );
        vec2 q = p + warp;
        float a = sin(q.x * 1.15 + q.y * 0.85 + t * 0.65);
        float b = cos(q.x * 0.82 - q.y * 1.24 - t * 0.58);
        float ridge = 1.0 - abs(a + b) * 0.5;
        return pow(clamp(ridge, 0.0, 1.0), 6.8);
      }

      float causticPattern(vec2 uv, float t) {
        vec2 p1 = (uv - 0.5) * 92.0;
        vec2 p2 = mat2(0.8, -0.6, 0.6, 0.8) * ((uv - 0.5) * 130.0);
        float c1 = rippleLayer(p1, t * 0.85);
        float c2 = rippleLayer(p2, -t * 0.72);
        return c1 * 0.66 + c2 * 0.50 + (c1 * c2) * 0.42;
      }

      void main() {
        float rC = causticPattern(vUv + vec2(0.0011, 0.0006), uTime);
        float gC = causticPattern(vUv, uTime);
        float bC = causticPattern(vUv - vec2(0.0011, 0.0006), uTime);
        vec3 dispersed = vec3(rC * 0.90, gC * 1.02, bC * 1.14) * uColor;
        float dist = length(vUv - 0.5) * 2.0;
        float radialFade = 1.0 - smoothstep(0.45, 0.96, dist);
        float stairShadow = 1.0 - 0.28 * exp(-pow((dist - 0.16) / 0.14, 2.0));
        float shimmer = 0.90 + 0.12 * sin(uTime * 1.45 + vUv.x * 24.0 - vUv.y * 18.0);
        float alpha = ((rC + gC + bC) * 0.333) * radialFade * stairShadow * shimmer * 0.34;
        gl_FragColor = vec4(dispersed, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/** 1F Ocean Surface Canopy with Snell's Window Bright Center */
export function createOceanSurfaceMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color('#09374B') },
      uBright: { value: new THREE.Color('#6CE2EC') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 0.6 + uTime * 1.1) * 0.08 + cos(p.y * 0.7 - uTime * 0.9) * 0.07;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uBright;
      varying vec2 vUv;
      void main() {
        vec2 c = vUv - 0.5;
        float d = length(c) * 2.0;
        float ripple = 0.5 + 0.5 * sin(d * 28.0 - uTime * 1.3 + sin(c.x * 15.0) * 1.6);
        float snell = exp(-d * d * 7.8) * 0.85;
        float midGlow = exp(-d * d * 2.6) * 0.22;
        float ring = exp(-pow((d - 0.22) * 10.0, 2.0)) * 0.16;
        vec3 col = mix(uDeep, uBright, clamp(snell + midGlow + ring + ripple * 0.12, 0.0, 1.0));
        float alpha = (0.86 + snell * 0.1) * (1.0 - smoothstep(0.45, 0.92, d));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

/** 3F Tang-Song Shanshui Translucent Ink-Wash Mountain Ridge Shader */
export function createInkWashMountainMaterial(
  inkHex: string,
  mistHex: string,
  opacity: number,
  seed: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uInkColor: { value: new THREE.Color(inkHex) },
      uMistColor: { value: new THREE.Color(mistHex) },
      uOpacity: { value: opacity },
      uSeed: { value: seed },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uInkColor;
      uniform vec3 uMistColor;
      uniform float uOpacity;
      uniform float uSeed;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      void main() {
        float x = vUv.x * 6.2831853 + uSeed;
        float ridge = 0.44
          + 0.28 * pow(0.5 + 0.5 * sin(x * 3.0 + uSeed), 1.2)
          + 0.14 * sin(x * 6.0 - uSeed * 1.4)
          + 0.08 * cos(x * 11.0 + uSeed * 0.6)
          + 0.04 * (noise(vec2(cos(x) * 5.0, sin(x) * 5.0)) - 0.5);
        float distFromCrest = ridge - vUv.y;
        if (distFromCrest < -0.015) discard;
        float crestEdge = smoothstep(-0.015, 0.025, distFromCrest);
        float darkCrest = exp(-max(0.0, distFromCrest) * 6.0);
        float lowerWash = smoothstep(0.04, 0.58, vUv.y);
        float cunfa = 0.80 + 0.20 * noise(vec2(cos(x) * 18.0 + vUv.y * 6.0, vUv.y * 14.0));
        vec3 col = mix(uMistColor, uInkColor, clamp((lowerWash * 0.78 + darkCrest * 0.52) * cunfa, 0.0, 1.0));
        float mistBand = exp(-pow((vUv.y - 0.22) / 0.11, 2.0)) * 0.28;
        col = mix(col, uMistColor, mistBand);
        float alpha = crestEdge * smoothstep(0.0, 0.12, vUv.y) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** 5F Edo Ukiyo-e Hokusai Woodblock Wave Shader (pure matte pigment wash, zero chrome sheen) */
export function createHokusaiWaveMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIndigo: { value: new THREE.Color('#132C4A') },
      uPrussian: { value: new THREE.Color('#235478') },
      uFoam: { value: new THREE.Color('#EFE5CF') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float x = uv.x * 6.2831853;
        p.y += sin(x * 4.0 + uTime * 0.55) * 0.35 + cos(x * 9.0 - uTime * 0.35) * 0.14;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uIndigo;
      uniform vec3 uPrussian;
      uniform vec3 uFoam;
      varying vec2 vUv;

      void main() {
        float x = vUv.x * 6.2831853;
        // Organic scalloped woodblock wave silhouette (no flat chrome top rim!)
        float swell = 0.56 + 0.20 * sin(x * 4.0 + uTime * 0.25) + 0.08 * sin(x * 11.0 - 0.5);
        float d = swell - vUv.y;
        if (d < 0.0) discard;

        // Broad matte Prussian-to-indigo pigment wash matching Hiroshige / Hokusai prints
        vec3 body = mix(uPrussian, uIndigo, smoothstep(0.05, 0.65, d));
        float curlScallop = 0.5 + 0.5 * sin(x * 14.0 + d * 6.0);
        float foam = smoothstep(0.11, 0.01, d) * (0.45 + 0.55 * curlScallop);
        vec3 col = mix(body, uFoam, clamp(foam, 0.0, 0.88));
        float alpha = smoothstep(0.0, 0.04, d) * smoothstep(0.0, 0.18, vUv.y);
        gl_FragColor = vec4(col, alpha * 0.94);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** 7F World-Space Painterly Brushstroke Foliage Card Material (zero shower-door effect!) */
export function createPainterlyFoliageMaterial(
  baseHex: string,
  highlightHex: string
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseHex) },
      uHighlightColor: { value: new THREE.Color(highlightHex) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vShade;
      varying float vSeed;
      void main() {
        vUv = uv;
        vec4 instPos = instanceMatrix * vec4(position, 1.0);
        float seed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
        vSeed = seed;
        float sway = sin(uTime * 1.15 + seed * 6.283 + instPos.y * 0.55) * 0.055 * uv.y;
        instPos.x += sway;
        instPos.z += sway * 0.35;
        vShade = clamp(0.28 + 0.72 * (uv.y * 0.65 + seed * 0.35), 0.0, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * instPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uHighlightColor;
      varying vec2 vUv;
      varying float vShade;
      varying float vSeed;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float ang = (vSeed - 0.5) * 1.3;
        mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
        vec2 q = rot * p;
        // Organic tufted leaf/petal impasto cluster silhouette
        float cluster = min(
          length(vec2(q.x * 1.05, q.y * 0.92)),
          min(length(q - vec2(0.32, 0.24)) * 1.25, length(q + vec2(0.32, -0.22)) * 1.28)
        );
        float bristle = 0.1 * sin(q.x * 16.0 + vSeed * 12.0);
        if (cluster + bristle > 0.90) discard;
        vec3 col = mix(uBaseColor, uHighlightColor, clamp(vShade + q.y * 0.18, 0.0, 1.0));
        col *= 0.80 + 0.20 * (1.0 - smoothstep(0.35, 0.90, cluster));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
}

/** 11F Golden Paper Butterfly Flutter Material */
export function createPaperButterflyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#F2B84B') },
      uColorB: { value: new THREE.Color('#E37C41') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vWing;
      void main() {
        vUv = uv;
        float seed = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        vec3 p = position;
        float flap = sin(uTime * 11.5 + seed * 18.0) * 0.85;
        p.y += abs(p.x) * sin(flap) * 1.35;
        vWing = abs(p.x);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      varying float vWing;
      void main() {
        vec2 p = vUv - 0.5;
        float wingDist = length(vec2(abs(p.x) - 0.22, p.y * 1.2));
        if (wingDist > 0.28) discard;
        vec3 col = mix(uColorB, uColorA, smoothstep(0.0, 0.35, vWing * 3.2));
        gl_FragColor = vec4(col, 0.95);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}

/** Soft Atmospheric Mist Shelf */
export function createMistDeckMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#DCE4EC') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      float mistHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float mistNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mistHash(i), mistHash(i + vec2(1.0, 0.0)), u.x),
          mix(mistHash(i + vec2(0.0, 1.0)), mistHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float r = length(c);
        float innerCut = smoothstep(0.28, 0.48, r);
        float outerFade = 1.0 - smoothstep(0.62, 1.0, r);
        float n = 0.65 * mistNoise(c * 4.2 + vec2(1.7, 0.9)) + 0.35 * mistNoise(c * 8.6 - vec2(2.3, 1.1));
        float wisp = 0.58 + 0.42 * smoothstep(0.20, 0.85, n);
        float dither = (mistHash(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(uColor + dither, innerCut * outerFade * wisp * 0.38);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** Fresnel + Vertical Attenuation Volumetric Light Shafts */
export function createVolumetricBeamMaterial(
  colorHex: string,
  opacity: number,
  fresnelPower = 2.6
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uFresnelPower: { value: fresnelPower },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uFresnelPower;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(abs(dot(vNormalView, viewDir)), uFresnelPower);
        float verticalFade = smoothstep(0.06, 0.44, vUv.y) * (1.0 - smoothstep(0.46, 0.88, vUv.y));
        float alpha = fresnel * verticalFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/** Glowing Circular Stardust Particle Shader for Milky Way */
export function createGalaxyPointsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      varying vec3 vColor;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(11.0, aSize * uPixelRatio * (30.0 / max(1.0, -mvPosition.z)));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float strength = exp(-d * d * 20.0);
        gl_FragColor = vec4(vColor * 1.18, strength * 0.88);
      }
    `,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
  });
}

/** Optical Gravitational Lensing / Einstein Ring Shader (champagne-amber-indigo plasma halo) */
export function createSingularityLensMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLight: { value: new THREE.Color('#F2D49B') },
      uChampagne: { value: new THREE.Color('#C4894A') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uLight;
      uniform vec3 uChampagne;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float theta = atan(p.y, p.x);
        float swirl = 0.65 + 0.35 * sin(theta * 3.0 - r * 16.0 + uTime * 0.9);
        float fine = 0.72 + 0.28 * cos(theta * 7.0 + r * 28.0 - uTime * 1.2);
        float photon = exp(-pow((r - 0.31) * 20.0, 2.0)) * 0.82;
        float disk = exp(-pow((r - 0.43) * 5.2, 2.0)) * swirl * fine * 0.62;
        float outerFade = (1.0 - smoothstep(0.56, 0.94, r));
        float shadowCore = smoothstep(0.24, 0.295, r);
        vec3 deepIndigo = vec3(0.22, 0.36, 0.64);
        vec3 plasmaCol = mix(uChampagne, deepIndigo, smoothstep(0.36, 0.72, r));
        vec3 col = mix(plasmaCol, uLight, clamp(photon * 0.95, 0.0, 1.0));
        float alpha = (photon + disk) * outerFade * shadowCore;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.78));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Animated Solar Photosphere Shader */
export function createSolarPhotosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCore: { value: new THREE.Color('#FFF0BD') },
      uMid: { value: new THREE.Color('#F59624') },
      uLimb: { value: new THREE.Color('#A83D0E') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vObjPos;
      void main() {
        vObjPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCore;
      uniform vec3 uMid;
      uniform vec3 uLimb;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vObjPos;

      float sHash(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
      }
      float sNoise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = sHash(i);
        float n100 = sHash(i + vec3(1, 0, 0));
        float n010 = sHash(i + vec3(0, 1, 0));
        float n110 = sHash(i + vec3(1, 1, 0));
        float n001 = sHash(i + vec3(0, 0, 1));
        float n101 = sHash(i + vec3(1, 0, 1));
        float n011 = sHash(i + vec3(0, 1, 1));
        float n111 = sHash(i + vec3(1, 1, 1));
        return mix(
          mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
          mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
          f.z
        );
      }
      float granFbm(vec3 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 4; i++) {
          v += a * sNoise(p);
          p *= 2.12;
          a *= 0.48;
        }
        return v;
      }

      void main() {
        float ndv = clamp(dot(normalize(vNormalView), normalize(vViewPos)), 0.0, 1.0);
        float g = granFbm(vObjPos * 6.8 + vec3(uTime * 0.06, -uTime * 0.04, 0.0));
        float cells = smoothstep(0.24, 0.82, g);
        vec3 col = mix(uLimb, uMid, pow(ndv, 0.62));
        col = mix(col, uCore, clamp(pow(ndv, 1.65) * 0.78 + cells * 0.42 * pow(ndv, 0.6), 0.0, 1.0));
        float spots = smoothstep(0.20, 0.48, granFbm(vObjPos * 3.8 - vec3(0.0, uTime * 0.02, 1.4)));
        col *= mix(0.62, 1.18, spots);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    toneMapped: true,
  });
}

/** Soft White-Gold Solar Corona Halo */
export function createSolarCoronaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#FFEAC2') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float core = exp(-d * d * 11.0) * 0.64;
        float corona = exp(-d * d * 3.4) * (1.0 - smoothstep(0.50, 1.0, d)) * 0.46;
        vec3 col = mix(vec3(0.96, 0.54, 0.16), vec3(1.0, 0.88, 0.58), smoothstep(0.62, 0.0, d));
        gl_FragColor = vec4(col, clamp(core + corona, 0.0, 0.76));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Soft Sunlit Subsurface Cumulus Cloud Shader */
export function createCumulusCloudMaterial(
  sunHex = '#FFFDF7',
  shadowHex = '#C4D6E7'
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunColor: { value: new THREE.Color(sunHex) },
      uShadowColor: { value: new THREE.Color(shadowHex) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor;
      uniform vec3 uShadowColor;
      uniform vec3 uSunDir;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        float wrap = clamp(dot(vNormalWorld, uSunDir) * 0.55 + 0.45, 0.0, 1.0);
        float topBias = clamp(vNormalWorld.y * 0.5 + 0.5, 0.0, 1.0);
        float ndv = abs(dot(normalize(vNormalWorld), normalize(vViewDir)));
        float edgeFade = smoothstep(0.02, 0.70, ndv);
        vec3 col = mix(uShadowColor, uSunColor, smoothstep(0.12, 0.88, wrap * 0.58 + topBias * 0.42));
        col += vec3(0.06, 0.055, 0.045) * pow(1.0 - ndv, 2.2) * wrap;
        gl_FragColor = vec4(col, edgeFade * 0.78);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

/** Milky Way Dark Cosmic Dust Lanes */
export function createGalacticDustLaneMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDustColor: { value: new THREE.Color('#020306') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDustColor;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float r = length(c);
        float theta = atan(c.y, c.x);
        float arm = cos(2.0 * (theta - r * 3.8 + 0.55));
        float f = fbm(c * 5.8);
        float lane = smoothstep(0.05, 0.82, arm * 0.5 + 0.5) * smoothstep(0.22, 0.72, f);
        float radialMask = smoothstep(0.06, 0.24, r) * (1.0 - smoothstep(0.66, 0.98, r));
        gl_FragColor = vec4(uDustColor, lane * radialMask * 0.96);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** Milky Way Painterly Champagne-Gold Spiral Nebula Ribbon */
export function createMilkyWayNebulaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCoreColor: { value: new THREE.Color('#FFF6E0') },
      uArmColor: { value: new THREE.Color('#F2CF9A') },
      uOuterColor: { value: new THREE.Color('#04060B') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCoreColor;
      uniform vec3 uArmColor;
      uniform vec3 uOuterColor;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.08;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float r = length(c);
        float theta = atan(c.y, c.x);

        float spiral = 0.5 + 0.5 * cos(2.0 * (theta - r * 4.2));
        float armMask = pow(spiral, 6.0);
        float fil = pow(smoothstep(0.46, 0.90, fbm(c * 6.5 + vec2(cos(theta), sin(theta)) * 0.4)), 1.8);
        float coreGlow = exp(-r * r * 28.0);

        float outerFade = 1.0 - smoothstep(0.20, 0.66, r);
        float intensity = (coreGlow * 0.28 + armMask * (0.10 + fil * 0.90) * exp(-r * 2.8)) * outerFade;

        vec3 col = mix(uArmColor, uOuterColor, smoothstep(0.20, 0.62, r));
        col = mix(col, uCoreColor, clamp(coreGlow * 1.15, 0.0, 1.0));

        gl_FragColor = vec4(col, clamp(intensity * 0.18, 0.0, 0.20));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export type VolumetricCloudPreset =
  | '7f_morning'
  | '8f_storm'
  | '3f_cloud_sea'
  | '10f_twilight';

export interface VolumetricCloudOptions {
  skyTop?: string;
  skyHorizon?: string;
  cloudLit?: string;
  cloudShadow?: string;
  sunColor?: string;
  sunDir?: [number, number, number];
  coverage?: number;
  density?: number;
  speed?: number;
  opacity?: number;
  softness?: number;
}

const VOLUMETRIC_CLOUD_PRESETS: Record<VolumetricCloudPreset, Required<VolumetricCloudOptions>> = {
  '7f_morning': {
    skyTop: '#7EAAD6',
    skyHorizon: '#F9E6CB',
    cloudLit: '#FFF5E1',
    cloudShadow: '#C7A9B0',
    sunColor: '#FFD69A',
    sunDir: [0.58, 0.34, 0.74],
    coverage: 0.44,
    density: 0.78,
    speed: 0.014,
    opacity: 0.78,
    softness: 0.28,
  },
  '8f_storm': {
    skyTop: '#182434',
    skyHorizon: '#42566D',
    cloudLit: '#9FB4CC',
    cloudShadow: '#161F2B',
    sunColor: '#D6E6F7',
    sunDir: [-0.45, 0.42, 0.78],
    coverage: 0.66,
    density: 1.05,
    speed: 0.028,
    opacity: 0.90,
    softness: 0.22,
  },
  '3f_cloud_sea': {
    skyTop: '#D4DCC8',
    skyHorizon: '#F6EFE2',
    cloudLit: '#FBF7EE',
    cloudShadow: '#B9C1BC',
    sunColor: '#FFF3DC',
    sunDir: [0.42, 0.48, 0.76],
    coverage: 0.56,
    density: 0.68,
    speed: 0.009,
    opacity: 0.72,
    softness: 0.34,
  },
  '10f_twilight': {
    skyTop: '#0C1626',
    skyHorizon: '#2D4362',
    cloudLit: '#7E9DC4',
    cloudShadow: '#101A2B',
    sunColor: '#E5B47C',
    sunDir: [0.64, 0.14, 0.75],
    coverage: 0.38,
    density: 0.72,
    speed: 0.011,
    opacity: 0.68,
    softness: 0.30,
  },
};

/**
 * Pre-integrated stylized/volumetric sky cloud dome shader (BackSide sphere or canopy).
 * Uses 2-tap Beer-Lambert optical self-shadowing + Henyey-Greenstein forward scattering
 * silver lining for crisp layered clouds at >= 60 FPS with ±0.5/255 anti-banding dither.
 */
export function createVolumetricCloudDomeMaterial(
  presetOrOptions: VolumetricCloudPreset | VolumetricCloudOptions = '7f_morning'
): THREE.ShaderMaterial {
  const base =
    typeof presetOrOptions === 'string'
      ? VOLUMETRIC_CLOUD_PRESETS[presetOrOptions]
      : { ...VOLUMETRIC_CLOUD_PRESETS['7f_morning'], ...presetOrOptions };

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSkyTop: { value: new THREE.Color(base.skyTop) },
      uSkyHorizon: { value: new THREE.Color(base.skyHorizon) },
      uCloudLit: { value: new THREE.Color(base.cloudLit) },
      uCloudShadow: { value: new THREE.Color(base.cloudShadow) },
      uSunColor: { value: new THREE.Color(base.sunColor) },
      uSunDir: { value: new THREE.Vector3(...base.sunDir).normalize() },
      uCoverage: { value: base.coverage },
      uDensity: { value: base.density },
      uSpeed: { value: base.speed },
      uOpacity: { value: base.opacity },
      uSoftness: { value: base.softness },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShadow;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uCoverage;
      uniform float uDensity;
      uniform float uSpeed;
      uniform float uOpacity;
      uniform float uSoftness;
      varying vec3 vDir;

      float vcHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vcNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(vcHash(i), vcHash(i + vec2(1.0, 0.0)), u.x),
          mix(vcHash(i + vec2(0.0, 1.0)), vcHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float vcFbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * vcNoise(p);
          p = rot * p * 2.04 + vec2(1.7, 9.2);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float elev = d.y;
        // Blend gracefully with lower horizon/cloud sea decks
        float horizMask = smoothstep(-0.08, 0.16, elev);
        vec3 sky = mix(uSkyHorizon, uSkyTop, pow(clamp(elev, 0.0, 1.0), 0.48));

        vec2 domeUv = d.xz / (abs(elev) + 0.24);
        vec2 drift = vec2(uTime * uSpeed, uTime * uSpeed * 0.42);
        vec2 p = domeUv * 1.18 + drift;

        // Main billowing layer + secondary light-direction optical thickness tap
        float shape = vcFbm(p);
        float threshold = 1.0 - clamp(uCoverage, 0.05, 0.95);
        float cloudAlpha = smoothstep(threshold - uSoftness * 0.5, threshold + uSoftness, shape);
        float beer = 1.0 - exp(-cloudAlpha * uDensity * 2.2);

        vec2 sunStep = normalize(uSunDir.xz + vec2(0.0001)) * 0.14;
        float shapeLit = vcFbm(p + sunStep);
        float shadowDepth = clamp((shapeLit - shape) * 2.4 + 0.46, 0.0, 1.0);
        float litMix = clamp(1.0 - shadowDepth * 0.82 + smoothstep(0.0, 0.35, elev) * 0.18, 0.0, 1.0);

        // Henyey-Greenstein forward scattering silver lining
        float cosTheta = clamp(dot(d, normalize(uSunDir)), -1.0, 1.0);
        float g = 0.62;
        float phase = (1.0 - g * g) / (4.0 * 3.14159265 * pow(max(0.05, 1.0 + g * g - 2.0 * g * cosTheta), 1.5));
        float silverLining = clamp(phase * 0.42, 0.0, 0.85) * (1.0 - cloudAlpha * 0.55);

        vec3 cloudCol = mix(uCloudShadow, uCloudLit, litMix);
        cloudCol += uSunColor * silverLining * (0.45 + 0.55 * litMix);

        float alpha = beer * horizMask * uOpacity;
        vec3 col = mix(sky, cloudCol, clamp(alpha, 0.0, 1.0));
        // Anti-banding dither (±0.5/255)
        float dither = (vcHash(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(col + dither, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    fog: false,
  });
}
