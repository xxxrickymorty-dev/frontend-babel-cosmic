import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { evaluateBiomeBlend, FLOORS } from '../data/floors';
import { cameraTelemetry } from '../store/useLibraryStore';

/**
 * Large BackSide atmospheric sky dome centered on camera Y, interpolating a 3-stop
 * vertical sky gradient (uNadir / uHorizon / uZenith) cleanly across all 10 biomes.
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

  const shaderArgs = useMemo(
    () => ({
      uniforms: {
        uNadir: { value: new THREE.Color(FLOORS[0].skyNadir) },
        uHorizon: { value: new THREE.Color(FLOORS[0].skyHorizon) },
        uZenith: { value: new THREE.Color(FLOORS[0].skyZenith) },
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
        float cirrusFbm(vec2 p) {
          float v = 0.0;
          v += 0.55 * skyNoise(p);
          v += 0.30 * skyNoise(p * 2.15 + vec2(3.7, 1.9));
          v += 0.15 * skyNoise(p * 4.4 - vec2(1.2, 4.3));
          return v;
        }
        void main() {
          float y = vLocalDir.y;
          vec3 col = y >= 0.0
            ? mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.34))
            : mix(uHorizon, uNadir, pow(clamp(-y, 0.0, 1.0), 0.65));
          // Subtle horizon atmospheric scattering band
          float band = exp(-abs(y) * 7.0) * 0.03;
          col += band * uHorizon;
          // Wispy crisp high-altitude filament clouds strictly on bright daytime azure skies (skipped on 1F & nocturnal floors)
          float daylightSky = smoothstep(0.15, 0.45, uZenith.b - uZenith.r * 0.85) * smoothstep(0.03, 0.25, y);
          if (daylightSky > 0.01) {
            vec2 warpUv = vLocalDir.xz / (max(y, 0.08) + 0.32);
            float wOff = (skyNoise(warpUv * 2.2) - 0.5) * 0.35;
            vec2 cloudUv = (warpUv + vec2(wOff, -wOff * 0.6)) * vec2(4.2, 11.5);
            float c = smoothstep(0.60, 0.88, (0.65 * skyNoise(cloudUv) + 0.35 * skyNoise(cloudUv * 2.15 + vec2(3.7, 1.9))));
            col = mix(col, vec3(0.97, 0.96, 0.93), c * 0.15 * daylightSky);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
    []
  );

  useFrame(({ camera }) => {
    if (meshRef.current) {
      meshRef.current.position.set(camera.position.x, camera.position.y, camera.position.z);
    }
    const mat = matRef.current;
    if (!mat) return;
    const { lowIdx, highIdx, alpha } = evaluateBiomeBlend(cameraTelemetry.altitudeY);
    const fA = FLOORS[lowIdx];
    const fB = FLOORS[highIdx];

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
      <sphereGeometry args={[340, 20, 14]} />
      <shaderMaterial ref={matRef} attach="material" args={[shaderArgs]} />
    </mesh>
  );
};

/** 1F Chromatic Dispersion Underwater Caustic Light Network (Delicate Multi-Scale Water Ripples) */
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
        // Subtle RGB chromatic dispersion offsets simulating water prism refraction
        float rC = causticPattern(vUv + vec2(0.0011, 0.0006), uTime);
        float gC = causticPattern(vUv, uTime);
        float bC = causticPattern(vUv - vec2(0.0011, 0.0006), uTime);
        vec3 dispersed = vec3(rC * 0.90, gC * 1.02, bC * 1.14) * uColor;
        float dist = length(vUv - 0.5) * 2.0;
        float radialFade = 1.0 - smoothstep(0.45, 0.96, dist);
        // Attenuate caustics gently inside staircase cast-shadow zones without flat dark cutouts
        float stairShadow = 1.0 - 0.28 * exp(-pow((dist - 0.16) / 0.14, 2.0));
        float shimmer = 0.90 + 0.12 * sin(uTime * 1.45 + vUv.x * 24.0 - vUv.y * 18.0);
        float alpha = ((rC + gC + bC) * 0.333) * radialFade * stairShadow * shimmer * 0.33;
        gl_FragColor = vec4(dispersed, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/** 1F Ocean Surface Canopy with Snell's Window Bright Center (FrontSide facing -Y into 1F) */
export function createOceanSurfaceMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color('#02121A') },
      uBright: { value: new THREE.Color('#2DA4BC') },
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
        float ripple = 0.5 + 0.5 * sin(d * 24.0 - uTime * 1.25 + sin(c.x * 11.0));
        float snell = exp(-d * d * 14.0) * 0.86;
        float midGlow = exp(-d * d * 3.8) * 0.16;
        float ring = exp(-pow((d - 0.18) * 11.5, 2.0)) * 0.12;
        vec3 col = mix(uDeep, uBright, clamp(snell + midGlow + ring + ripple * 0.03, 0.0, 1.0));
        float alpha = (0.96 + snell * 0.03) * (1.0 - smoothstep(0.76, 1.0, d));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

/** 3F Soft Atmospheric Morning Mist Shelf (seated beneath High-Rise Skyline) */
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
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float r = length(c);
        float innerCut = smoothstep(0.28, 0.48, r);
        float outerFade = 1.0 - smoothstep(0.62, 1.0, r);
        float wisp = 0.84 + 0.16 * sin(c.x * 8.0 + c.y * 6.5);
        gl_FragColor = vec4(uColor, innerCut * outerFade * wisp * 0.38);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** Fresnel + Vertical Attenuation Volumetric Light Shafts (1F & 10F) */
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
        // Strong dual-end fade guarantees zero horizontal hard-cutoff edge at top/bottom of shaft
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

/** 5F Flowing Multi-Octave Glacial Mint Aurora Curtain */
export function createAuroraCurtainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#76D7C4') },
      uColorB: { value: new THREE.Color('#5E9AD4') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.x += sin(uv.x * 12.566 + uTime * 0.45) * 0.85;
        p.z += cos(uv.x * 18.849 - uTime * 0.35) * 0.75;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      void main() {
        // Exact integer multiples of 2*PI around the cylinder -> 100% seamless 360 deg aurora (no vertical seam)
        float theta = vUv.x * 6.2831853;
        float curtain = 0.5 + 0.5 * sin(theta * 6.0 + uTime * 0.65) * cos(theta * 3.0 - uTime * 0.42);
        float streaks = pow(0.5 + 0.5 * sin(theta * 15.0 + sin(theta * 4.0) * 1.1 + uTime * 0.25), 1.85);
        float fineRays = pow(0.5 + 0.5 * sin(theta * 27.0 - uTime * 0.35), 2.2) * 0.45;
        float lowerRim = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.16, 0.42, vUv.y)) * 0.42;
        float vert = smoothstep(0.0, 0.22, vUv.y) * pow(1.0 - vUv.y, 1.45);
        vec3 col = mix(uColorA, uColorB, smoothstep(0.12, 0.88, vUv.y));
        float alpha = (vert * (0.42 * curtain + 0.42 * streaks + 0.16 * fineRays) + lowerRim * streaks) * 0.62;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/** 5F Rayleigh Blue Fresnel Atmospheric Limb Glow around Earth */
export function createEarthAtmosphereHaloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#73B9F5') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 v = normalize(vViewPos);
        float ndv = max(0.0, dot(normalize(vNormalView), v));
        float rim = pow(1.0 - ndv, 2.8);
        // Smooth outer edge taper eliminates the razor-sharp blue horizon ring cut
        float outerTaper = smoothstep(0.0, 0.32, ndv);
        float glow = rim * outerTaper * 0.72;
        gl_FragColor = vec4(uColor, glow);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/** 8F Custom Glowing Circular Stardust Particle Shader for Milky Way */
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

/** 9F Optical Gravitational Lensing / Einstein Ring Shader (Pure Alabaster & Champagne) */
export function createSingularityLensMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLight: { value: new THREE.Color('#FAF6EE') },
      uChampagne: { value: new THREE.Color('#E8D5B5') },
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
        // Razor-sharp Einstein ring at r = 0.34 + subtle wave ripples outward
        // Smooth seamless Einstein lensing halo blended gracefully into deep space (no hard edge)
        float einstein = exp(-pow((r - 0.34) * 16.0, 2.0)) * 0.72;
        float radialDeflect = exp(-pow((r - 0.37) * 4.2, 2.0)) * 0.30;
        float innerGlow = exp(-pow((r - 0.32) * 9.5, 2.0)) * 0.30;
        float outerArc = smoothstep(0.84, 1.0, sin(r * 28.0 - uTime * 1.0)) * smoothstep(0.36, 0.50, r) * (1.0 - smoothstep(0.65, 0.96, r));
        float shadowCore = smoothstep(0.285, 0.34, r);
        vec3 iceRim = vec3(0.80, 0.89, 0.99);
        vec3 col = mix(mix(uChampagne, iceRim, smoothstep(0.34, 0.62, r)), uLight, clamp(einstein * 0.85, 0.0, 1.0));
        float alpha = (einstein + innerGlow + radialDeflect + outerArc * 0.20) * shadowCore;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** 7F Animated Solar Photosphere Shader (eliminates flat white blown-out sun disk) */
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
        // Deeper solar granulation & subtle sunspot darkening
        float spots = smoothstep(0.20, 0.48, granFbm(vObjPos * 3.8 - vec3(0.0, uTime * 0.02, 1.4)));
        col *= mix(0.62, 1.18, spots);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    toneMapped: true,
  });
}

/** 7F Soft White-Gold Solar Corona Halo */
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

/** 4F Soft Sunlit Subsurface Cumulus Cloud Shader (eliminates hard faceted polygon edges) */
export function createCumulusCloudMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunColor: { value: new THREE.Color('#FFFDF7') },
      uShadowColor: { value: new THREE.Color('#C4D6E7') },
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
        // Soft sunlit silver-lining scatter
        col += vec3(0.06, 0.055, 0.045) * pow(1.0 - ndv, 2.2) * wrap;
        gl_FragColor = vec4(col, edgeFade * 0.72);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

/** 8F Milky Way Dark Cosmic Dust Lanes (adds deep Interstellar contrast inside spiral arms) */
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
        // Distinct dark interstellar dust filaments carving crisp contrast against star arms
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

/** 8F Milky Way Painterly Champagne-Gold Spiral Nebula Ribbon */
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
