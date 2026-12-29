import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { getProceduralPBRSuite } from '../pbrTextures';
import { InstancedNatureGLB, NATURE_MODEL_PATHS, type NatureInstanceTransform } from '../NatureAssets';
import { ParallaxHorizonBand } from '../ParallaxBackdrop';
import {
  createHokusaiWaveMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  InstancedFormaPavilions,
  PavilionTransform,
  SOFT_CURB_NORMAL_SCALE,
  STONE_NORMAL_SCALE,
  buildCleanRingSlabGeometry,
  buildFeatheredMistBandMaterial,
  createGlareNodeTexture,
  createLanternFlameTexture,
  createPetalAlphaTexture,
  createSeaFoamRingTexture,
  createSoftGlowTexture,
  createTudorTimberPlasterTexture,
  createWaterRippleNormalTexture,
  isFloorNear,
  useDispose,
} from './shared';

/** Smooth soft-edged lighthouse Fresnel volumetric beam (zero harsh triangle edges) */
function createSoftLighthouseBeamMaterial(colorHex = '#FFE6A8', opacity = 0.24): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalV);
        vec3 v = normalize(vViewPos);
        // Edge-softening grazing falloff eliminates hard cylinder silhouette edges
        float edge = pow(abs(dot(n, v)), 1.75);
        // Smooth radial fade from lantern lens (vUv.y = 1) outward to open sea (vUv.y = 0)
        float distFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
        float nearBoost = mix(0.22, 1.0, pow(vUv.y, 1.5));
        float alpha = edge * distFade * nearBoost * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/** Animated dark stormy sea ocean shader with rolling swell & moonlit crests */
function createStormOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color('#0C1A28') },
        uCrest: { value: new THREE.Color('#486C8B') },
        uMoon: { value: new THREE.Color('#DCEBFA') },
      },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vHeight;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.24 + uTime * 1.15) * cos(wp.z * 0.21 + uTime * 0.85) * 0.42;
        float w2 = sin((wp.x * 0.45 - wp.z * 0.35) + uTime * 1.65) * 0.22;
        float w3 = cos((wp.x * 0.14 + wp.z * 0.52) - uTime * 0.95) * 0.16;
        float h = w1 + w2 + w3;
        wp.y += h;
        vWorldPos = wp.xyz;
        vHeight = h;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uDeep;
      uniform vec3 uCrest;
      uniform vec3 uMoon;
      varying vec3 vWorldPos;
      varying float vHeight;
      void main() {
        float crestMask = smoothstep(-0.25, 0.58, vHeight);
        vec3 col = mix(uDeep, uCrest, crestMask * 0.85);
        // Crisp storm-lit foam whitecaps on breaking swells
        float foam = smoothstep(0.32, 0.62, vHeight) * 0.68;
        col = mix(col, uMoon, foam);
        // Soft distance horizon fade
        float dist = length(vWorldPos.xz);
        col = mix(col, vec3(0.09, 0.14, 0.20), smoothstep(42.0, 74.0, dist));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** Weathered coastal granite masonry texture for 8F Eddystone lighthouse shaft */
function createLighthouseMasonryTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#CFC7B6';
  ctx.fillRect(0, 0, S, S);
  const rows = 10;
  const rh = S / rows;
  // Subtle weathered coastal stucco-over-granite masonry (NO harsh checkerboard!)
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 24;
    for (let x = -24; x < S + 24; x += 48) {
      const shade = 204 + ((r * 13 + x * 7) % 14) - 7;
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
      ctx.fillRect(x + off + 1, r * rh + 1, 46, rh - 2);
      ctx.fillStyle = 'rgba(110, 102, 92, 0.14)';
      ctx.fillRect(x + off, r * rh, 48, 1.5);
    }
  }
  // Soft salt/lime wash over courses so it reads as aged coastal stone tower
  ctx.fillStyle = 'rgba(216, 210, 198, 0.36)';
  ctx.fillRect(0, 0, S, S);
  // Vertical salt/rain weathering streaks
  for (let i = 0; i < 20; i++) {
    const sx = (i * 37) % S;
    const grad = ctx.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0, 'rgba(64, 62, 58, 0.22)');
    grad.addColorStop(0.5, 'rgba(72, 68, 62, 0.06)');
    grad.addColorStop(1, 'rgba(54, 50, 46, 0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, 0, 8 + (i % 4) * 4, S);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Alpha-cutout ukiyo-e scalloped pine needle cluster for 5F */
function createUkiyoePineTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);
  const pads = [
    { x: 128, y: 84, r: 58 },
    { x: 74, y: 122, r: 52 },
    { x: 182, y: 126, r: 52 },
    { x: 126, y: 148, r: 60 },
  ];
  pads.forEach((p, idx) => {
    for (let i = 0; i < 36; i++) {
      const a = -Math.PI + (i / 35) * Math.PI;
      const len = p.r * (0.76 + (i % 4) * 0.08);
      ctx.strokeStyle = i % 3 === 0 ? '#1C3634' : i % 3 === 1 ? '#294B46' : '#3B6259';
      ctx.lineWidth = idx === 0 ? 5 : 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 8);
      ctx.lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len * 0.68);
      ctx.stroke();
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural Hokusai woodblock Mt. Fuji snow-cap texture with indigo gully striations */
function createFujiSnowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#FBF6EC');
  g.addColorStop(0.55, '#EFE7D8');
  g.addColorStop(1, '#314D6D');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Hand-brushed crisp Hokusai indigo snow-ridge gullies sweeping downward
  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * w;
    const len = 78 + ((i * 37) % 124);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(32, 56, 86, 0.72)' : 'rgba(54, 82, 114, 0.44)';
    ctx.lineWidth = 4.5 + (i % 3) * 3.8;
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.quadraticCurveTo(x + (i % 2 === 0 ? 9 : -9), h - len * 0.5, x + ((i * 5) % 12) - 6, h - len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural warm Elizabethan Globe interior wainscoting + candlelit casement bay texture */
function createGlobeGalleryInteriorTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark carved warm timber background
  ctx.fillStyle = '#331D11';
  ctx.fillRect(0, 0, w, h);

  // Soft radial candlelight pools inside twin recessed gallery arches
  for (const cx of [w * 0.27, w * 0.73]) {
    const pool = ctx.createRadialGradient(cx, h * 0.48, 8, cx, h * 0.48, 72);
    pool.addColorStop(0, '#FFD48F');
    pool.addColorStop(0.35, '#C47734');
    pool.addColorStop(0.75, '#5E3219');
    pool.addColorStop(1, 'rgba(44, 24, 14, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, w, h);
  }

  // Warm leaded diamond-pane amber lattice windows matching 6f_hero_target.png
  ctx.strokeStyle = 'rgba(34, 18, 8, 0.58)';
  ctx.lineWidth = 2.6;
  for (let offset = -h; offset < w + h; offset += 24) {
    ctx.beginPath();
    ctx.moveTo(offset, 18);
    ctx.lineTo(offset + h * 0.65, h * 0.78);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(offset + h * 0.65, 18);
    ctx.lineTo(offset, h * 0.78);
    ctx.stroke();
  }
  // Vertical carved oak wainscoting paneling & iron transom bars
  ctx.strokeStyle = 'rgba(26, 13, 6, 0.62)';
  ctx.lineWidth = 4;
  for (let x = 0; x <= w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  for (const ty of [74, 124]) {
    ctx.beginPath();
    ctx.moveTo(0, ty);
    ctx.lineTo(w, ty);
    ctx.stroke();
  }
  // Recessed shadow vignette at bottom sill & top arch soffit
  const bot = ctx.createLinearGradient(0, h * 0.68, 0, h);
  bot.addColorStop(0, 'rgba(20, 10, 6, 0)');
  bot.addColorStop(1, 'rgba(18, 9, 5, 0.72)');
  ctx.fillStyle = bot;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  const top = ctx.createLinearGradient(0, 0, 0, h * 0.24);
  top.addColorStop(0, 'rgba(18, 9, 5, 0.65)');
  top.addColorStop(1, 'rgba(18, 9, 5, 0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, w, h * 0.24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Builds a sculpted fanned multi-petal Monet lotus blossom (replaces chunky sphere-cluster) */
function buildLotusBlossomGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const appendPart = (geo: THREE.BufferGeometry) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const uv = g.attributes.uv;
    const base = positions.length / 3;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      indices.push(base + i);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  };

  // Outer ring: 8 wide gracefully cupped petals splayed outward
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pet = new THREE.SphereGeometry(0.14, 7, 5);
    pet.scale(0.68, 0.22, 1.45);
    pet.rotateX(-0.36);
    pet.translate(0, 0.04, 0.16);
    pet.rotateY(a);
    pet.computeVertexNormals();
    appendPart(pet);
  }
  // Inner ring: 6 raised cupped petals forming delicate blossom chalice
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    const pet = new THREE.SphereGeometry(0.11, 7, 5);
    pet.scale(0.62, 0.24, 1.25);
    pet.rotateX(-0.82);
    pet.translate(0, 0.08, 0.09);
    pet.rotateY(a);
    pet.computeVertexNormals();
    appendPart(pet);
  }
  // Center golden stamen cushion
  const core = new THREE.SphereGeometry(0.065, 7, 5);
  core.scale(1, 0.6, 1);
  core.translate(0, 0.075, 0);
  core.computeVertexNormals();
  appendPart(core);

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/** 5F · 松尾芭蕉 · 浮世道 (Mt. Fuji in vista, curved-kasagi Torii, drum bridge, river lanterns, non-clipping wave bands & notched sakura) */
export const Floor05BashoUkiyoe: React.FC = () => {
  const waveMat = useMemo(() => createHokusaiWaveMaterial(), []);
  const petalTex = useMemo(() => createPetalAlphaTexture(), []);
  const flameTex = useMemo(() => createLanternFlameTexture(), []);
  const foamTex = useMemo(() => createSeaFoamRingTexture(), []);
  const fujiSnowTex = useMemo(() => createFujiSnowTexture(), []);
  const ukiyoePineTex = useMemo(() => createUkiyoePineTex(), []);
  const cloudBandMat = useMemo(() => buildFeatheredMistBandMaterial('#F4ECE0', 0.48), []);
  const waveCrestMistMat = useMemo(() => buildFeatheredMistBandMaterial('#2B5580', 0.34), []);

  const sakuraRef = useRef<THREE.InstancedMesh>(null);
  const riverLanternsRef = useRef<THREE.Group>(null);
  const petalCount = 135;

  const { fujiSlopeGeo, fujiCapGeo, kasagiGeo, petalGeo } = useMemo(() => {
    // Graceful concave volcanic profile for Mt. Fuji (Hokusai silhouette)
    const fPts: THREE.Vector2[] = [];
    const cPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const r = 21.5 * Math.pow(1 - t, 1.52) + 2.4 * t;
      const y = t * 23.5;
      fPts.push(new THREE.Vector2(r, y));
      if (t >= 0.62) {
        cPts.push(new THREE.Vector2(r + 0.18, y + 0.12));
      }
    }
    fPts.push(new THREE.Vector2(0, 23.2));
    cPts.push(new THREE.Vector2(0, 23.45));

    // Gently upturned curved kasagi top lintel for Torii gate
    const kShape = new THREE.Shape();
    kShape.moveTo(-4.15, 0.34);
    kShape.quadraticCurveTo(0, -0.08, 4.15, 0.34);
    kShape.lineTo(3.92, -0.22);
    kShape.quadraticCurveTo(0, -0.56, -3.92, -0.22);
    kShape.closePath();
    const kGeo = new THREE.ExtrudeGeometry(kShape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
      curveSegments: 16,
    });
    kGeo.translate(0, 0, -0.36);

    return {
      fujiSlopeGeo: new THREE.LatheGeometry(fPts, 42),
      fujiCapGeo: new THREE.LatheGeometry(cPts, 42),
      kasagiGeo: kGeo,
      petalGeo: new THREE.PlaneGeometry(0.18, 0.16),
    };
  }, []);

  useDispose([waveMat, cloudBandMat, waveCrestMistMat, fujiSnowTex, ukiyoePineTex, fujiSlopeGeo, fujiCapGeo, kasagiGeo, petalGeo]);

  const petalSeeds = useMemo(
    () =>
      Array.from({ length: petalCount }, (_, i) => ({
        a: (i * 2.39996) % (Math.PI * 2),
        r: 5.8 + ((i * 19) % 100) * 0.15,
        y: (i * 0.37) % 10.2,
        speed: 0.3 + (i % 5) * 0.09,
        phase: i * 0.85,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (!isFloorNear(4, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    waveMat.uniforms.uTime.value = t;
    cloudBandMat.uniforms.uTime.value = t * 0.65;
    waveCrestMistMat.uniforms.uTime.value = t * 0.45;

    if (sakuraRef.current) {
      for (let i = 0; i < petalCount; i++) {
        const p = petalSeeds[i];
        p.y -= p.speed * dt;
        if (p.y < -0.5) p.y = 10.2;
        const driftA = p.a + t * 0.045 + Math.sin(t + p.phase) * 0.065;
        dummy.position.set(Math.cos(driftA) * p.r, p.y, Math.sin(driftA) * p.r);
        dummy.rotation.set(t * 0.8 + p.phase, driftA, Math.sin(t * 0.75 + p.phase));
        dummy.scale.setScalar(0.95 + (i % 3) * 0.2);
        dummy.updateMatrix();
        sakuraRef.current.setMatrixAt(i, dummy.matrix);
      }
      sakuraRef.current.instanceMatrix.needsUpdate = true;
    }

    if (riverLanternsRef.current) {
      riverLanternsRef.current.children.forEach((child, idx) => {
        child.position.y = -2.28 + Math.sin(t * 1.4 + idx * 1.3) * 0.09;
        child.rotation.z = Math.sin(t * 1.05 + idx * 1.9) * 0.06;
        const glow = 0.92 + Math.sin(t * 4.8 + idx * 2.1) * 0.14;
        child.scale.setScalar(glow);
      });
    }
  });

  // Hero Torii framed cleanly on left edge of vista so Mt. Fuji rises unobstructed at 2.68 rad;
  // zero Torii or waves colliding with 3.55 rad right-stair peek.
  const toriiAngles = [2.42, 4.18, 5.42];
  const riverLanternAngles = [2.22, 2.34, 2.52, 2.64, 2.78, 2.94, 3.12, 3.28];

  const { sakuraTransforms, edoRockTransforms } = useMemo(() => {
    const sakuras: NatureInstanceTransform[] = [1.82, 2.12, 3.04, 4.46, 5.12, 5.74].map((a, i) => ({
      position: [Math.cos(a) * (17.2 + (i % 2) * 2.4), -2.45, Math.sin(a) * (17.2 + (i % 2) * 2.4)],
      height: 5.8 + (i % 3) * 0.72,
      scaleXZ: 1.05,
      rotationY: a + i * 0.8,
    }));
    const pines: NatureInstanceTransform[] = [1.56, 2.02, 3.16, 4.68, 5.26, 5.95].map((a, i) => ({
      position: [Math.cos(a) * (19.6 + (i % 2) * 2.2), -2.45, Math.sin(a) * (19.6 + (i % 2) * 2.2)],
      height: 6.2 + (i % 3) * 0.85,
      scaleXZ: 0.96,
      rotationY: -a + i * 0.6,
    }));
    const rocks: NatureInstanceTransform[] = [1.72, 2.24, 2.96, 4.12, 4.92, 5.56].map((a, i) => ({
      position: [Math.cos(a) * (15.8 + (i % 3) * 1.4), -2.65, Math.sin(a) * (15.8 + (i % 3) * 1.4)],
      height: 2.1 + (i % 3) * 0.6,
      scaleXZ: 1.35,
      rotationY: i * 1.1,
    }));
    return { sakuraTransforms: sakuras, edoPineTransforms: pines, edoRockTransforms: rocks };
  }, []);

  return (
    <CulledFloor floorIdx={4}>
      {/* Low wave bands + feathered blue sea-mist crest veil (zero straight edge under right stair) */}
      {[21.5, 31.0, 41.0].map((r, idx) => (
        <mesh key={`wave-${idx}`} position={[0, -3.75 + idx * 0.25, 0]}>
          <cylinderGeometry args={[r, r + 1.0, 1.9 + idx * 0.5, 56, 1, true]} />
          <primitive object={waveMat} attach="material" />
        </mesh>
      ))}
      <mesh position={[0, -2.05, 0]}>
        <cylinderGeometry args={[24.0, 24.0, 3.8, 48, 1, true]} />
        <primitive object={waveCrestMistMat} attach="material" />
      </mesh>
      <mesh position={[0, -2.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 84, 64]} />
        <meshStandardMaterial color="#183656" roughness={0.94} metalness={0.0} />
      </mesh>
      {/* Subtle woodblock sea-foam lace accent */}
      <mesh position={[0, -2.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.5, 23.0, 56]} />
        <meshBasicMaterial map={foamTex} color="#EAF2FA" transparent opacity={0.28} depthWrite={false} />
      </mesh>

      {/* 2.5D Hokusai woodblock pine-ridge & striped-cloud parallax horizon (CMA 1930.189 CC0) */}
      <ParallaxHorizonBand
        textureUrl="/textures/backdrops/backdrop_5f_fuji.webp"
        floorIdx={4}
        radius={44}
        height={18}
        yOffset={3.6}
        opacity={0.72}
        repeatX={2}
        parallaxY={0.7}
        parallaxRot={0.03}
      />
      {/* Iconic snow-capped Mt. Fuji w/ Hokusai indigo gully striations + soft mid-slope cloud collar */}
      <group position={[Math.cos(2.68) * 52, -4.4, Math.sin(2.68) * 52]} scale={[1.05, 0.86, 1.05]}>
        <mesh geometry={fujiSlopeGeo}>
          <meshStandardMaterial color="#2C4563" roughness={0.95} metalness={0.0} />
        </mesh>
        <mesh geometry={fujiCapGeo}>
          <meshStandardMaterial map={fujiSnowTex} color="#FAF4E8" roughness={0.94} metalness={0.0} />
        </mesh>
      </group>
      {/* Delicate floating cloud collar wrapping Mt. Fuji mid-slope */}
      <mesh position={[0, 7.6, 0]}>
        <cylinderGeometry args={[48.0, 48.0, 4.4, 36, 1, true]} />
        <primitive object={cloudBandMat} attach="material" />
      </mesh>

      {/* Soft feathered Ukiyo-e cloud band floating across Mt. Fuji base */}
      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[28.5, 28.5, 5.2, 48, 1, true]} />
        <primitive object={cloudBandMat} attach="material" />
      </mesh>

      {/* Arched vermilion wooden drum bridge (太鼓桥) with vertical balusters matching 5f_hero_target.png */}
      <group position={[Math.cos(2.08) * 14.2, -0.55, Math.sin(2.08) * 14.2]} rotation={[0, -2.08 + Math.PI * 0.5, 0]}>
        <mesh>
          <torusGeometry args={[4.4, 0.42, 8, 28, Math.PI]} />
          <meshStandardMaterial color="#B83226" roughness={0.52} />
        </mesh>
        {[-0.42, 0.42].map((rz, ri) => (
          <group key={`br-${ri}`} position={[0, 0, rz]}>
            <mesh position={[0, 0.65, 0]}>
              <torusGeometry args={[4.4, 0.085, 6, 28, Math.PI]} />
              <meshStandardMaterial color="#CC3E2E" roughness={0.48} />
            </mesh>
            {[0.28, 0.55, 0.82, 1.09, 1.36, 1.57, 1.78, 2.05, 2.32, 2.59, 2.86].map((ba, bi) => (
              <mesh key={bi} position={[Math.cos(ba) * 4.4, Math.sin(ba) * 4.4 + 0.33, 0]}>
                <cylinderGeometry args={[0.045, 0.052, 0.68, 6]} />
                <meshStandardMaterial color="#A82C22" roughness={0.58} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Delicate white woodblock foam rings wrapping submerged right-stair sakura & pine trunks */}
      {[3.04, 3.16].map((fa, fi) => {
        const fr = 17.2 + fi * 2.4;
        return (
          <mesh key={`tf-${fi}`} position={[Math.cos(fa) * fr, -2.4, Math.sin(fa) * fr]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[3.4, 3.4]} />
            <meshBasicMaterial map={foamTex} color="#EAF2FA" transparent opacity={0.56} depthWrite={false} />
          </mesh>
        );
      })}

      {/* Floating paper river lanterns (灯笼流) glowing & reflecting across the indigo water */}
      <group ref={riverLanternsRef}>
        {riverLanternAngles.map((a, idx) => {
          const r = 12.6 + (idx % 3) * 1.45;
          return (
            <group key={`river-l-${idx}`} position={[Math.cos(a) * r, -2.28, Math.sin(a) * r]}>
              <mesh position={[0, -0.1, 0]}>
                <boxGeometry args={[0.42, 0.05, 0.42]} />
                <meshStandardMaterial color="#4B3426" roughness={0.9} />
              </mesh>
              <mesh position={[0, 0.12, 0]}>
                <boxGeometry args={[0.28, 0.34, 0.28]} />
                <meshStandardMaterial color="#FFEBC2" emissive="#FFA84A" emissiveIntensity={1.4} />
              </mesh>
              <mesh position={[0, -0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[1.35, 1.35]} />
                <meshBasicMaterial map={flameTex} color="#FFBE62" transparent opacity={0.34} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Carved stone Toro lanterns with warm flame halos */}
      {[1.68, 2.86, 4.75].map((a, idx) => (
        <group key={`toro-${idx}`} position={[Math.cos(a) * 12.4, -1.25, Math.sin(a) * 12.4]}>
          <mesh position={[0, 1.4, 0]}>
            <cylinderGeometry args={[0.24, 0.34, 2.6, 6]} />
            <meshStandardMaterial color="#9A968D" roughness={0.94} />
          </mesh>
          <mesh position={[0, 2.95, 0]}>
            <boxGeometry args={[0.68, 0.62, 0.68]} />
            <meshStandardMaterial color="#FFE2B0" emissive="#FFB058" emissiveIntensity={1.18} />
          </mesh>
          <mesh position={[0, 2.98, 0.42]}>
            <planeGeometry args={[1.1, 1.1]} />
            <meshBasicMaterial map={flameTex} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 3.45, 0]}>
            <coneGeometry args={[0.78, 0.52, 6]} />
            <meshStandardMaterial color="#7E7A72" roughness={0.94} />
          </mesh>
        </group>
      ))}

      {/* Vermilion Torii gates with curved upturned kasagi lintels, shimenawa rope & paper shide */}
      {toriiAngles.map((a, idx) => (
        <group key={`torii-${idx}`} position={[Math.cos(a) * 15.8, -1.15, Math.sin(a) * 15.8]} rotation={[0, -a + Math.PI * 0.5, 0]}>
          {[-2.3, 2.3].map((px, pIdx) => (
            <group key={pIdx} position={[px, 0, 0]}>
              <mesh position={[0, 0.45, 0]}>
                <cylinderGeometry args={[0.38, 0.48, 0.9, 14]} />
                <meshStandardMaterial color="#272426" roughness={0.9} />
              </mesh>
              <mesh position={[0, 3.8, 0]}>
                <cylinderGeometry args={[0.28, 0.34, 6.2, 16]} />
                <meshStandardMaterial color="#C23528" roughness={0.44} />
              </mesh>
            </group>
          ))}
          {/* Lower nuki crossbeam */}
          <mesh position={[0, 5.4, 0]}>
            <boxGeometry args={[6.4, 0.38, 0.36]} />
            <meshStandardMaterial color="#C23528" roughness={0.44} />
          </mesh>
          {/* Braided shimenawa rope + zigzag paper shide pendants */}
          <mesh position={[0, 5.05, 0.24]}>
            <torusGeometry args={[2.1, 0.08, 6, 20, Math.PI]} />
            <meshStandardMaterial color="#C9AD74" roughness={0.92} />
          </mesh>
          {[-1.3, 0, 1.3].map((sx, si) => (
            <mesh key={si} position={[sx, 4.78 - (si === 1 ? 0.14 : 0), 0.28]}>
              <boxGeometry args={[0.14, 0.42, 0.03]} />
              <meshStandardMaterial color="#F8F4EC" roughness={0.9} />
            </mesh>
          ))}
          {/* Curved upturned kasagi lintel + weathered slate-charcoal lacquer cap */}
          <mesh geometry={kasagiGeo} position={[0, 6.72, 0]}>
            <meshStandardMaterial color="#C23528" roughness={0.4} />
          </mesh>
          <mesh geometry={kasagiGeo} position={[0, 7.05, 0]} scale={[1.03, 0.34, 1.15]}>
            <meshStandardMaterial color="#323842" roughness={0.58} />
          </mesh>
          <mesh position={[0, 6.02, 0]}>
            <boxGeometry args={[0.72, 1.12, 0.24]} />
            <meshStandardMaterial color="#2C323B" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Iconic framing twisted pine boughs + layered right pine (replaces chunky teal stacked cones!) */}
      {[
        { a: 1.88, r: 14.5, y: 4.8, s: 4.8, lean: -0.22 },
        { a: 3.16, r: 18.8, y: 2.2, s: 5.4, lean: 0.16 },
      ].map((pt, pi) => (
        <group key={`upine-${pi}`} position={[Math.cos(pt.a) * pt.r, pt.y, Math.sin(pt.a) * pt.r]} rotation={[0, -pt.a - Math.PI * 0.5, 0]}>
          <mesh position={[pt.lean * -1.4, -2.1, 0]} rotation={[0, 0, pt.lean]}>
            <cylinderGeometry args={[0.13, 0.26, 4.8, 7]} />
            <meshStandardMaterial color="#42362C" roughness={0.94} />
          </mesh>
          <mesh position={[0, 0.5, 0.15]}>
            <planeGeometry args={[pt.s, pt.s * 0.85]} />
            <meshStandardMaterial map={ukiyoePineTex} alphaTest={0.28} transparent roughness={0.92} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[-0.7, 1.3, 0.05]} rotation={[0, 0.45, 0.08]}>
            <planeGeometry args={[pt.s * 0.8, pt.s * 0.7]} />
            <meshStandardMaterial map={ukiyoePineTex} alphaTest={0.28} transparent roughness={0.92} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.commonTree1}
        transforms={sakuraTransforms}
        materialOverride={{ foliageColor: '#F3BCCB', trunkColor: '#3D2C26', roughness: 0.9 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rock1}
        transforms={edoRockTransforms}
        materialOverride={{ tintAll: '#314252', roughness: 0.92 }}
      />

      <instancedMesh ref={sakuraRef} args={[petalGeo, undefined, petalCount]} frustumCulled={false}>
        <meshBasicMaterial
          map={petalTex}
          color="#FCE0E8"
          side={THREE.DoubleSide}
          transparent
          opacity={0.88}
          depthWrite={false}
        />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 6F · 莎士比亚 · 环球幕 (Instanced 3-tier Elizabethan "Wooden O" colonnade, "Heavens" stage canopy, draped velvet banners & brass chandeliers — ~16 draw calls!) */
export const Floor06ShakespeareGlobe: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const plasterTex = useMemo(() => createTudorTimberPlasterTexture(), []);
  const galleryTex = useMemo(() => createGlobeGalleryInteriorTexture(), []);
  const flameTex = useMemo(() => createLanternFlameTexture(), []);
  const starTex = useMemo(() => createGlareNodeTexture(), []);

  const wallArchRef = useRef<THREE.InstancedMesh>(null);
  const backingRef = useRef<THREE.InstancedMesh>(null);
  const hBeamRef = useRef<THREE.InstancedMesh>(null);
  const vPostRef = useRef<THREE.InstancedMesh>(null);
  const spindleRef = useRef<THREE.InstancedMesh>(null);
  const bannerRef = useRef<THREE.InstancedMesh>(null);
  const bannerTrimRef = useRef<THREE.InstancedMesh>(null);
  const chainRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.InstancedMesh>(null);
  const taperRef = useRef<THREE.InstancedMesh>(null);
  const flameRef = useRef<THREE.InstancedMesh>(null);
  const pennantRef = useRef<THREE.Mesh>(null);

  const tiers = useMemo(() => [0.2, 3.4, 6.6], []);
  const segments = 16;
  const totalBays = tiers.length * segments;
  const spindlesPerBay = 7;
  const bannerCount = 8;
  const chandCount = 8;
  const candlesPerChand = 6;

  const {
    colonnadeWallGeo,
    backingGeo,
    hBeamGeo,
    vPostGeo,
    spindleGeo,
    roofEaveGeo,
    bannerGeo,
    bannerTrimGeo,
    chainGeo,
    chandRingGeo,
    taperGeo,
    flameGeo,
  } = useMemo(() => {
    // True arched Tudor double-bay gallery facade with recessed openings (zero flat checkerboard!)
    const wall = new THREE.Shape();
    wall.moveTo(-3.45, 0);
    wall.lineTo(3.45, 0);
    wall.lineTo(3.45, 3.0);
    wall.lineTo(-3.45, 3.0);
    wall.closePath();

    for (const cx of [-1.62, 1.62]) {
      const hole = new THREE.Path();
      hole.moveTo(cx - 1.12, 0.85);
      hole.lineTo(cx + 1.12, 0.85);
      hole.lineTo(cx + 1.12, 1.98);
      hole.quadraticCurveTo(cx + 0.92, 2.58, cx, 2.68);
      hole.quadraticCurveTo(cx - 0.92, 2.58, cx - 1.12, 1.98);
      hole.closePath();
      wall.holes.push(hole);
    }
    const cWallGeo = new THREE.ExtrudeGeometry(wall, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
      curveSegments: 14,
    });
    cWallGeo.translate(0, 0, -0.21);

    // Swallowtail crimson velvet stage banner
    const bShape = new THREE.Shape();
    bShape.moveTo(-0.78, 1.85);
    bShape.lineTo(0.78, 1.85);
    bShape.lineTo(0.78, -1.65);
    bShape.lineTo(0, -1.12);
    bShape.lineTo(-0.78, -1.65);
    bShape.closePath();
    const bGeo = new THREE.ExtrudeGeometry(bShape, { depth: 0.06, bevelEnabled: false });
    bGeo.translate(0, 0, -0.03);

    // Sloped inward-pitching thatched "Wooden O" gallery overhang roof
    const rPts = [
      new THREE.Vector2(15.6, 0.0),
      new THREE.Vector2(17.9, 1.55),
      new THREE.Vector2(18.6, 1.48),
      new THREE.Vector2(18.6, 1.25),
      new THREE.Vector2(15.75, -0.18),
    ];
    const rGeo = new THREE.LatheGeometry(rPts, 32);
    rGeo.computeVertexNormals();

    return {
      colonnadeWallGeo: cWallGeo,
      // Overlap tier backing slightly (3.45m) so ZERO royal-blue sky leaks horizontally between tiers!
      backingGeo: new THREE.BoxGeometry(6.95, 3.45, 0.28),
      hBeamGeo: new THREE.BoxGeometry(7.05, 0.34, 0.38),
      vPostGeo: new THREE.BoxGeometry(0.34, 3.12, 0.38),
      spindleGeo: new THREE.CylinderGeometry(0.055, 0.068, 0.78, 6),
      roofEaveGeo: rGeo,
      bannerGeo: bGeo,
      bannerTrimGeo: new THREE.BoxGeometry(1.74, 0.14, 0.12),
      chainGeo: new THREE.CylinderGeometry(0.03, 0.03, 4.2, 6),
      chandRingGeo: new THREE.TorusGeometry(0.92, 0.055, 8, 22),
      taperGeo: new THREE.CylinderGeometry(0.045, 0.05, 0.32, 7),
      flameGeo: new THREE.PlaneGeometry(0.38, 0.48),
    };
  }, []);

  useDispose([
    galleryTex,
    colonnadeWallGeo,
    backingGeo,
    hBeamGeo,
    vPostGeo,
    spindleGeo,
    roofEaveGeo,
    bannerGeo,
    bannerTrimGeo,
    chainGeo,
    chandRingGeo,
    taperGeo,
    flameGeo,
  ]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    let bayIdx = 0;
    let hIdx = 0;
    let vIdx = 0;
    let sIdx = 0;
    let bIdx = 0;
    const r = 17.5;

    tiers.forEach((ty, ti) => {
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const rotY = -a - Math.PI * 0.5;
        const px = cosA * r;
        const pz = sinA * r;
        // Normal pointing inward toward center stage
        const inX = -cosA;
        const inZ = -sinA;
        const tanX = -sinA;
        const tanZ = cosA;

        if (wallArchRef.current) {
          dummy.position.set(px, ty, pz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          wallArchRef.current.setMatrixAt(bayIdx, dummy.matrix);
        }
        if (backingRef.current) {
          dummy.position.set(px - inX * 0.65, ty + 1.5, pz - inZ * 0.65);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          backingRef.current.setMatrixAt(bayIdx, dummy.matrix);
        }
        bayIdx++;

        // Horizontal Tudor lintel + continuous handrail + sill beams (shifted +0.28m to prevent z-fighting!)
        for (const oy of [0.1, 0.92, 2.94]) {
          if (hBeamRef.current) {
            dummy.position.set(px + inX * 0.28, ty + oy, pz + inZ * 0.28);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, oy === 0.92 ? 0.42 : 1, oy === 0.92 ? 0.65 : 1);
            dummy.updateMatrix();
            hBeamRef.current.setMatrixAt(hIdx++, dummy.matrix);
          }
        }
        // Vertical corner & center posts
        for (const tx of [-3.3, 0, 3.3]) {
          if (vPostRef.current) {
            dummy.position.set(px + inX * 0.24 + tanX * tx, ty + 1.5, pz + inZ * 0.24 + tanZ * tx);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            vPostRef.current.setMatrixAt(vIdx++, dummy.matrix);
          }
        }
        // Turned oak balustrade spindles lining lower gallery openings
        for (let k = 0; k < spindlesPerBay; k++) {
          const sx = -2.75 + (k / (spindlesPerBay - 1)) * 5.5;
          if (Math.abs(sx) < 0.25) continue;
          if (spindleRef.current) {
            dummy.position.set(px + inX * 0.26 + tanX * sx, ty + 0.56, pz + inZ * 0.26 + tanZ * sx);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            spindleRef.current.setMatrixAt(sIdx++, dummy.matrix);
          }
        }

        // Crimson velvet swallowtail banners on alternating mid-tier bays
        if (ti === 1 && i % 2 === 0 && bIdx < bannerCount) {
          if (bannerRef.current) {
            dummy.position.set(px + inX * 0.52, ty + 0.45, pz + inZ * 0.52);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            bannerRef.current.setMatrixAt(bIdx, dummy.matrix);
          }
          if (bannerTrimRef.current) {
            dummy.position.set(px + inX * 0.54, ty + 2.3, pz + inZ * 0.54);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            bannerTrimRef.current.setMatrixAt(bIdx, dummy.matrix);
          }
          bIdx++;
        }
      }
    });

    if (wallArchRef.current) wallArchRef.current.instanceMatrix.needsUpdate = true;
    if (backingRef.current) backingRef.current.instanceMatrix.needsUpdate = true;
    if (hBeamRef.current) hBeamRef.current.instanceMatrix.needsUpdate = true;
    if (vPostRef.current) vPostRef.current.instanceMatrix.needsUpdate = true;
    if (spindleRef.current) {
      spindleRef.current.count = sIdx;
      spindleRef.current.instanceMatrix.needsUpdate = true;
    }
    if (bannerRef.current) bannerRef.current.instanceMatrix.needsUpdate = true;
    if (bannerTrimRef.current) bannerTrimRef.current.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < chandCount; i++) {
      const a = (i / chandCount) * Math.PI * 2 + 0.18;
      const cx = Math.cos(a) * 13.8;
      const cz = Math.sin(a) * 13.8;
      if (chainRef.current) {
        dummy.position.set(cx, 7.2, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        chainRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (ringRef.current) {
        dummy.position.set(cx, 5.1, cz);
        dummy.rotation.set(Math.PI * 0.5, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ringRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (taperRef.current) {
        for (let k = 0; k < candlesPerChand; k++) {
          const ka = (k / candlesPerChand) * Math.PI * 2;
          dummy.position.set(cx + Math.cos(ka) * 0.92, 5.28, cz + Math.sin(ka) * 0.92);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          taperRef.current.setMatrixAt(i * candlesPerChand + k, dummy.matrix);
        }
      }
    }
    if (chainRef.current) chainRef.current.instanceMatrix.needsUpdate = true;
    if (ringRef.current) ringRef.current.instanceMatrix.needsUpdate = true;
    if (taperRef.current) taperRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy, tiers]);

  useFrame((state) => {
    if (!isFloorNear(5, 0.85)) return;
    const t = state.clock.elapsedTime;
    if (flameRef.current) {
      for (let i = 0; i < chandCount; i++) {
        const a = (i / chandCount) * Math.PI * 2 + 0.18;
        const cx = Math.cos(a) * 13.8;
        const cz = Math.sin(a) * 13.8;
        for (let k = 0; k < candlesPerChand; k++) {
          const idx = i * candlesPerChand + k;
          const ka = (k / candlesPerChand) * Math.PI * 2;
          const flicker = 0.88 + Math.sin(t * 7.8 + idx * 1.2) * 0.14;
          dummy.position.set(cx + Math.cos(ka) * 0.92, 5.56, cz + Math.sin(ka) * 0.92);
          dummy.lookAt(state.camera.position);
          dummy.scale.set(flicker, flicker * 1.12, 1);
          dummy.updateMatrix();
          flameRef.current.setMatrixAt(idx, dummy.matrix);
        }
      }
      flameRef.current.instanceMatrix.needsUpdate = true;
    }
    if (pennantRef.current) {
      pennantRef.current.rotation.y = Math.sin(t * 2.2) * 0.14;
    }
  });

  const stageA = 2.58;

  return (
    <CulledFloor floorIdx={5}>
      {/* Instanced 3-tier Elizabethan "Wooden O" arched colonnade */}
      <instancedMesh ref={wallArchRef} args={[colonnadeWallGeo, undefined, totalBays]} frustumCulled={false}>
        <meshStandardMaterial map={plasterTex} normalMap={pbr.plasterNormal} color="#E6D6BC" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={backingRef} args={[backingGeo, undefined, totalBays]} frustumCulled={false}>
        <meshStandardMaterial
          map={galleryTex}
          emissiveMap={galleryTex}
          emissive="#FFB86C"
          emissiveIntensity={0.85}
          roughness={0.9}
        />
      </instancedMesh>
      <instancedMesh ref={hBeamRef} args={[hBeamGeo, undefined, totalBays * 3]} frustumCulled={false}>
        <meshStandardMaterial map={pbr.oakAlbedo} color="#4A301D" roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={vPostRef} args={[vPostGeo, undefined, totalBays * 3]} frustumCulled={false}>
        <meshStandardMaterial map={pbr.oakAlbedo} color="#3B2415" roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={spindleRef} args={[spindleGeo, undefined, totalBays * spindlesPerBay]} frustumCulled={false}>
        <meshStandardMaterial color="#5E3E26" roughness={0.82} />
      </instancedMesh>

      {/* Overhanging pitched thatched "Wooden O" gallery eave roof with textured oak grain */}
      <mesh geometry={roofEaveGeo} position={[0, 9.55, 0]}>
        <meshStandardMaterial map={pbr.oakAlbedo} normalMap={pbr.plasterNormal} color="#786248" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>

      {/* Star-painted "Heavens" Elizabethan stage canopy centered in hero vista (2.58 rad) */}
      <group position={[Math.cos(stageA) * 14.2, 0.2, Math.sin(stageA) * 14.2]} rotation={[0, -stageA + Math.PI * 0.5, 0]}>
        {[-2.25, 2.25].map((px, i) => (
          <group key={i} position={[px, 0, 0]}>
            <mesh position={[0, 3.15, 0]}>
              <cylinderGeometry args={[0.24, 0.28, 6.2, 12]} />
              <meshStandardMaterial map={pbr.oakAlbedo} color="#5D3D24" roughness={0.8} />
            </mesh>
            <mesh position={[0, 6.25, 0]}>
              <boxGeometry args={[0.72, 0.28, 0.72]} />
              <meshStandardMaterial color={BRUSHED_BRASS_HEX} metalness={0.84} roughness={0.34} />
            </mesh>
          </group>
        ))}
        {/* Canopy roof + midnight-blue star-painted underside */}
        <mesh position={[0, 6.55, 0]}>
          <boxGeometry args={[5.8, 0.36, 4.2]} />
          <meshStandardMaterial color="#18223A" roughness={0.7} />
        </mesh>
        <mesh position={[0, 6.34, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[1.45, 0.06, 8, 32]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} emissive="#D4A64A" emissiveIntensity={0.35} metalness={0.88} roughness={0.3} />
        </mesh>
        {[-1.4, -0.5, 0.5, 1.4, 0].map((sx, si) => (
          <mesh key={si} position={[sx, 6.32, si % 2 === 0 ? -0.6 : 0.6]} rotation={[Math.PI * 0.5, 0, 0]}>
            <planeGeometry args={[0.62, 0.62]} />
            <meshBasicMaterial map={starTex} color="#FFE4A0" transparent blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {/* Playhouse gable roof with subtle oak shingle grain & fluttering crimson theater pennant */}
        <mesh position={[0, 7.65, 0]} rotation={[0, Math.PI * 0.25, 0]}>
          <coneGeometry args={[3.4, 1.9, 4]} />
          <meshStandardMaterial map={pbr.oakAlbedo} normalMap={pbr.plasterNormal} color="#786147" roughness={0.94} />
        </mesh>
        <mesh position={[0, 9.2, 0]}>
          <cylinderGeometry args={[0.04, 0.05, 1.9, 6]} />
          <meshStandardMaterial color="#3B2A1E" roughness={0.8} />
        </mesh>
        <mesh position={[0, 10.18, 0]}>
          <sphereGeometry args={[0.09, 8, 6]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} metalness={0.9} roughness={0.28} />
        </mesh>
        <mesh ref={pennantRef} position={[0.82, 9.75, 0]}>
          <planeGeometry args={[1.65, 0.62]} />
          <meshStandardMaterial color="#A82030" emissive="#2B080D" emissiveIntensity={0.28} roughness={0.8} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Instanced crimson velvet swallowtail banners with gold trim bar */}
      <instancedMesh ref={bannerRef} args={[bannerGeo, undefined, bannerCount]} frustumCulled={false}>
        <meshStandardMaterial color="#9E2232" emissive="#34080E" emissiveIntensity={0.3} roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={bannerTrimRef} args={[bannerTrimGeo, undefined, bannerCount]} frustumCulled={false}>
        <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.32} metalness={0.88} />
      </instancedMesh>

      {/* Solid circular oak plank pit floor spanning fully under right stairs (zero blue void bottom-right!) */}
      <mesh position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[21.0, 48]} />
        <meshStandardMaterial map={pbr.oakAlbedo} color="#6E4E34" roughness={0.86} />
      </mesh>

      {/* Instanced brass theatrical chandeliers with flickering flames */}
      <instancedMesh ref={chainRef} args={[chainGeo, undefined, chandCount]} frustumCulled={false}>
        <meshStandardMaterial color="#58462A" metalness={0.8} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={ringRef} args={[chandRingGeo, undefined, chandCount]} frustumCulled={false}>
        <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.32} metalness={0.88} />
      </instancedMesh>
      <instancedMesh ref={taperRef} args={[taperGeo, undefined, chandCount * candlesPerChand]} frustumCulled={false}>
        <meshStandardMaterial color="#F2E7CF" roughness={0.78} />
      </instancedMesh>
      <instancedMesh ref={flameRef} args={[flameGeo, undefined, chandCount * candlesPerChand]} frustumCulled={false}>
        <meshBasicMaterial map={flameTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** Alpha-feathered hanging wisteria raceme curtain texture for 7F Giverny wrought-iron pergolas */
function createWisteriaCurtainTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Soft curved leafy vine crown across top
  for (let i = 0; i < 28; i++) {
    const lx = (i / 27) * w + Math.sin(i * 3.1) * 6;
    const ly = 16 + Math.sin(i * 2.2) * 10;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 114, 72, 0.90)' : 'rgba(96, 138, 86, 0.85)';
    ctx.beginPath();
    ctx.ellipse(lx, ly, 15, 7.5, Math.sin(i) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tapering hanging lavender, lilac & blush wisteria flower racemes
  const racemes = [
    { x: 24, len: 138, hue: '#B49BD6' },
    { x: 54, len: 184, hue: '#D8B2D4' },
    { x: 86, len: 152, hue: '#A78FD1' },
    { x: 118, len: 214, hue: '#E6BFD0' },
    { x: 148, len: 172, hue: '#B89FD9' },
    { x: 178, len: 196, hue: '#CEAEDD' },
    { x: 208, len: 146, hue: '#E7C4D6' },
    { x: 234, len: 120, hue: '#A690CE' },
  ];
  for (const r of racemes) {
    const steps = 16;
    for (let s = 0; s < steps; s++) {
      const f = s / (steps - 1);
      const y = 26 + f * r.len;
      const spread = (1 - f * 0.72) * 12;
      const count = f < 0.65 ? 3 : 2;
      for (let k = 0; k < count; k++) {
        const ox = Math.sin(s * 2.7 + k * 2.1 + r.x) * spread;
        const rad = (1 - f * 0.48) * (7.2 - k * 1.1);
        ctx.fillStyle = s % 3 === 0 ? 'rgba(248, 236, 246, 0.86)' : r.hue;
        ctx.globalAlpha = 0.9 - f * 0.25;
        ctx.beginPath();
        ctx.ellipse(r.x + ox, y + k * 2, rad * 0.9, rad * 1.15, (k - 1) * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** 7F · 普鲁斯特 · 花园 (Giverny Monet lily pond + sage arched footbridge + CC0 weeping willows, shrubs & flowers + 2.5D Monet parallax horizon) */
// ============================================================================
// 7F Private Botanical Helpers (Painterly Impressionist Willow Canopies & Shrubs)
// ============================================================================

/** Painterly 512×512 weeping-willow branchlet & lance-leaf alpha curtain texture (zero Play-Doh blobs!) */
function createWillowFrondTexture(): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  const rand = (seed: number) => {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Draw 18 graceful hanging willow shoots with alternating sunlit & cool-olive tapered lance leaves
  const strands = 18;
  for (let i = 0; i < strands; i++) {
    const x0 = 28 + (i / (strands - 1)) * (S - 56) + (rand(i * 11.3) - 0.5) * 18;
    const len = 290 + rand(i * 17.7) * 205;
    const sway = (rand(i * 23.1) - 0.5) * 44;

    ctx.strokeStyle = 'rgba(72, 92, 58, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.quadraticCurveTo(x0 + sway * 0.45, len * 0.48, x0 + sway, len);
    ctx.stroke();

    const leafCount = 24 + Math.floor(rand(i * 31.7) * 12);
    for (let j = 0; j < leafCount; j++) {
      const t = 0.04 + (j / leafCount) * 0.94;
      const it = 1 - t;
      const px = it * it * x0 + 2 * it * t * (x0 + sway * 0.45) + t * t * (x0 + sway);
      const py = 2 * it * t * (len * 0.48) + t * t * len;
      const side = j % 2 === 0 ? -1 : 1;
      const ang = side * (0.38 + rand(i * 7 + j * 13) * 0.52) + Math.PI * 0.5;
      const lw = 6.5 + rand(i * 19 + j * 5) * 5.0;
      const ll = 28 + rand(i * 29 + j * 7) * 22 * (1 - t * 0.35);

      const tone = rand(i * 41 + j * 17);
      if (tone > 0.72) ctx.fillStyle = 'rgba(162, 192, 128, 0.94)'; // Sunlit chartreuse tip
      else if (tone > 0.38) ctx.fillStyle = 'rgba(116, 150, 102, 0.96)'; // Mid Monet sage
      else ctx.fillStyle = 'rgba(78, 112, 82, 0.96)'; // Cool blue-green shadow

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(ll * 0.45, 0, ll * 0.55, lw * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Painterly 256×256 Monet garden shrub & lavender/blush hydrangea cluster alpha card */
function createGivernyShrubTexture(): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  const rand = (seed: number) => {
    const s = Math.sin(seed * 91.7 + 193.3) * 43758.5453;
    return s - Math.floor(s);
  };

  for (let i = 0; i < 165; i++) {
    const a = rand(i * 3.7) * Math.PI * 2;
    const rad = Math.pow(rand(i * 7.3), 0.65) * 96;
    const px = S * 0.5 + Math.cos(a) * rad * 1.15;
    const py = S * 0.64 + Math.sin(a) * rad * 0.72;
    if (py > S - 6 || py < 14) continue;
    const t = rand(i * 19.1);
    const rw = 10 + rand(i * 11.3) * 14;
    const rh = 6 + rand(i * 13.7) * 9;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((rand(i * 5.9) - 0.5) * 2.4);
    if (py < S * 0.42 && t > 0.78) {
      ctx.fillStyle = t > 0.90 ? 'rgba(226, 198, 224, 0.92)' : 'rgba(176, 186, 226, 0.92)';
    } else if (t > 0.55) {
      ctx.fillStyle = 'rgba(116, 152, 102, 0.95)';
    } else if (t > 0.25) {
      ctx.fillStyle = 'rgba(84, 120, 78, 0.95)';
    } else {
      ctx.fillStyle = 'rgba(58, 92, 64, 0.95)';
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Sculpted gnarled Giverny willow trunk + 5 arching weeping primary boughs (normalized height ≈ 1.0, min.y = 0) */
function buildGivernyWillowTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const norm = (g: THREE.BufferGeometry) => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    if (!out.getAttribute('normal')) out.computeVertexNormals();
    if (!out.getAttribute('uv')) {
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
    }
    for (const k of Object.keys(out.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') out.deleteAttribute(k);
    }
    g.dispose();
    return out;
  };

  // Gnarled curved root trunk rising to fork at y = 0.52
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.0, 0.0),
    new THREE.Vector3(0.025, 0.18, -0.015),
    new THREE.Vector3(-0.02, 0.38, 0.02),
    new THREE.Vector3(0.0, 0.54, 0.0),
  ]);
  parts.push(norm(new THREE.TubeGeometry(trunkCurve, 12, 0.058, 8, false)));

  // Flared root buttresses grounding cleanly into the garden soil
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + 0.3;
    const rc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.02, 0.14, Math.sin(a) * 0.02),
      new THREE.Vector3(Math.cos(a) * 0.09, 0.03, Math.sin(a) * 0.09),
      new THREE.Vector3(Math.cos(a) * 0.14, 0.0, Math.sin(a) * 0.14),
    ]);
    parts.push(norm(new THREE.TubeGeometry(rc, 6, 0.024, 6, false)));
  }

  // 5 graceful arching weeping primary boughs tucked cleanly INSIDE foliage curtains (zero poking brown stubs!)
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + (b % 2) * 0.18;
    const reach = 0.21 + (b % 2) * 0.04;
    const peak = 0.76 + (b % 3) * 0.04;
    const bc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.50, 0),
      new THREE.Vector3(Math.cos(a) * reach * 0.4, 0.68, Math.sin(a) * reach * 0.4),
      new THREE.Vector3(Math.cos(a) * reach * 0.85, peak, Math.sin(a) * reach * 0.85),
    ]);
    parts.push(norm(new THREE.TubeGeometry(bc, 8, 0.02, 6, false)));
  }

  const merged = mergeGeometries(parts, false) ?? parts[0];
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  return merged;
}

export const Floor07ProustGarden: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const rippleNormal = useMemo(() => createWaterRippleNormalTexture(), []);
  const pondNormalScale = useMemo(() => new THREE.Vector2(0.35, 0.35), []);
  const petalTex = useMemo(() => createPetalAlphaTexture(), []);
  const wisteriaTex = useMemo(() => createWisteriaCurtainTexture(), []);
  const willowFrondTex = useMemo(() => createWillowFrondTexture(), []);
  const shrubCardTex = useMemo(() => createGivernyShrubTexture(), []);

  const lilyPadsRef = useRef<THREE.InstancedMesh>(null);
  const lilyBloomsRef = useRef<THREE.InstancedMesh>(null);
  const petalsRef = useRef<THREE.InstancedMesh>(null);
  const willowTrunksRef = useRef<THREE.InstancedMesh>(null);
  const willowCurtainsRef = useRef<THREE.InstancedMesh>(null);
  const shrubCardsRef = useRef<THREE.InstancedMesh>(null);

  const lilyCount = 56;
  const bloomCount = 20;
  const petalCount = 48;

  const {
    planterCurbGeo,
    lilyPadGeo,
    lotusGeo,
    petalGeo,
    willowTrunkGeo,
    willowCurtainGeo,
    shrubCardGeo,
    pavTransforms,
    willowSpecs,
    willowCurtainMats,
    willowCurtainColors,
    shrubCardMats,
    shrubCardColors,
    flowerTransforms,
  } = useMemo(() => {
    // Classic notched Monet lily pad silhouette
    const lp = new THREE.Shape();
    lp.moveTo(0, 0);
    lp.absarc(0, 0, 0.42, 0.22, Math.PI * 2 - 0.22, false);
    lp.closePath();
    const lpGeo = new THREE.ShapeGeometry(lp, 16);
    lpGeo.rotateX(-Math.PI * 0.5);

    // Wider gracefully curved willow frond cards (cuts overdraw by 45% while reading fuller & softer!)
    const wcGeo = new THREE.PlaneGeometry(1.95, 2.85, 3, 4);
    const wcPos = wcGeo.attributes.position;
    for (let i = 0; i < wcPos.count; i++) {
      const x = wcPos.getX(i);
      const y = wcPos.getY(i);
      const normY = 0.5 - y / 2.85;
      wcPos.setZ(i, Math.sin((x / 0.975) * Math.PI * 0.5) * -0.22 + normY * normY * 0.28);
    }
    wcGeo.computeVertexNormals();

    // Gently cupped Monet garden shrub alpha card
    const scGeo = new THREE.PlaneGeometry(1.38, 1.15, 3, 2);
    const scPos = scGeo.attributes.position;
    for (let i = 0; i < scPos.count; i++) {
      const x = scPos.getX(i);
      scPos.setZ(i, -(x * x) * 0.16);
    }
    scGeo.computeVertexNormals();

    // 14 Giverny weeping willow positions around outer pond & background vista (NO Play-Doh glb blobs!)
    const wAngles = [
      { a: 1.66, r: 17.6, h: 5.8 },
      { a: 1.92, r: 18.4, h: 5.5 },
      { a: 2.08, r: 18.2, h: 6.1 },
      { a: 2.94, r: 18.2, h: 5.9 },
      { a: 3.24, r: 18.8, h: 5.5 },
      { a: 3.74, r: 18.0, h: 6.0 },
      { a: 4.22, r: 18.4, h: 5.6 },
      { a: 4.78, r: 18.2, h: 6.0 },
      { a: 5.18, r: 18.8, h: 5.4 },
      { a: 5.62, r: 18.2, h: 5.9 },
      { a: 6.02, r: 18.6, h: 5.5 },
      { a: 0.35, r: 22.8, h: 6.6 },
      { a: 1.25, r: 23.4, h: 6.4 },
      { a: 2.52, r: 24.4, h: 6.8 },
    ];

    const cMats: THREE.Matrix4[] = [];
    const cCols: THREE.Color[] = [];
    const frondPalette = [
      new THREE.Color('#E8F2D6'), // Sunlit warm-sage frond
      new THREE.Color('#D4E6C4'),
      new THREE.Color('#B8D0B2'), // Mid olive-sage
      new THREE.Color('#9ABAA0'), // Cool shadow inner curtain
    ];
    const dObj = new THREE.Object3D();

    wAngles.forEach((ws, ti) => {
      const tx = Math.cos(ws.a) * ws.r;
      const tz = Math.sin(ws.a) * ws.r;
      const curtainsPerTree = 12;
      for (let ci = 0; ci < curtainsPerTree; ci++) {
        const ringFrac = ci < 5 ? 0.54 : ci < 9 ? 0.9 : 1.15;
        const ang = (ci / curtainsPerTree) * Math.PI * 2 + ti * 0.7;
        const rad = ws.h * 0.34 * ringFrac;
        const cy = -0.25 + ws.h * (ci < 5 ? 0.72 : 0.62) - (ci % 3) * 0.22;
        dObj.position.set(tx + Math.cos(ang) * rad, cy, tz + Math.sin(ang) * rad);
        dObj.rotation.set(0.08 + (ci % 3) * 0.04, -ang + Math.PI * 0.5, (ci % 2 === 0 ? 1 : -1) * 0.06);
        const sc = (ws.h / 5.6) * (0.9 + (ci % 3) * 0.14);
        dObj.scale.set(sc * (0.95 + (ci % 2) * 0.16), sc, 1);
        dObj.updateMatrix();
        cMats.push(dObj.matrix.clone());
        cCols.push(frondPalette[ci < 3 ? 3 : (ci + ti) % 3]);
      }
    });

    // Crossed painterly Monet hydrangea & garden shrub clusters (2 crossed planes = -33% overdraw!)
    const sMats: THREE.Matrix4[] = [];
    const sCols: THREE.Color[] = [];
    const shrubPalette = [
      new THREE.Color('#E6EDE0'),
      new THREE.Color('#DCE6D4'),
      new THREE.Color('#C8DAC0'),
      new THREE.Color('#CFD6E2'),
    ];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + 0.05;
      const r = 14.32 + (i % 3) * 0.38;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      const sc = 0.92 + (i % 3) * 0.18;
      for (const yawOff of [0, 1.57]) {
        dObj.position.set(sx, 0.30 * sc, sz);
        dObj.rotation.set(-0.08, -a + yawOff, 0);
        dObj.scale.setScalar(sc);
        dObj.updateMatrix();
        sMats.push(dObj.matrix.clone());
        sCols.push(shrubPalette[(i + Math.round(yawOff)) % shrubPalette.length]);
      }
    }

    // 28 Monet pastel lavender/rose flower clusters tucked along the curb
    const flowers: NatureInstanceTransform[] = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2 + 0.11;
      const r = 14.12 + (i % 3) * 0.32;
      return {
        position: [Math.cos(a) * r, -0.16, Math.sin(a) * r],
        height: 0.56 + (i % 3) * 0.14,
        scaleXZ: 1.15,
        rotationY: i * 0.85,
      };
    });

    return {
      planterCurbGeo: buildCleanRingSlabGeometry(13.65, 13.98, 0.46, 0.04, 0, Math.PI * 2, 44, 0.14),
      lilyPadGeo: lpGeo,
      lotusGeo: buildLotusBlossomGeo(),
      petalGeo: new THREE.PlaneGeometry(0.16, 0.14),
      willowTrunkGeo: buildGivernyWillowTrunkGeo(),
      willowCurtainGeo: wcGeo,
      shrubCardGeo: scGeo,
      pavTransforms: [42, 145, 225, 315].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return {
          position: [Math.cos(a) * 19.5, 0, Math.sin(a) * 19.5],
          rotation: [0, -a + Math.PI * 0.5, 0],
          scale: 1.15,
        };
      }) as PavilionTransform[],
      willowSpecs: wAngles,
      willowCurtainMats: cMats,
      willowCurtainColors: cCols,
      shrubCardMats: sMats,
      shrubCardColors: sCols,
      flowerTransforms: flowers,
    };
  }, []);

  useDispose([
    planterCurbGeo,
    lilyPadGeo,
    lotusGeo,
    petalGeo,
    wisteriaTex,
    willowFrondTex,
    shrubCardTex,
    willowTrunkGeo,
    willowCurtainGeo,
    shrubCardGeo,
  ]);

  const petalSeeds = useMemo(
    () =>
      Array.from({ length: petalCount }, (_, i) => ({
        a: 1.7 + (i * 2.39996) % (Math.PI * 1.6),
        r: 9.8 + (i % 6) * 0.9,
        y: 1.2 + (i * 0.29) % 5.6,
        speed: 0.16 + (i % 4) * 0.05,
        phase: i * 0.9,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (willowTrunksRef.current) {
      willowSpecs.forEach((ws, i) => {
        dummy.position.set(Math.cos(ws.a) * ws.r, -0.25, Math.sin(ws.a) * ws.r);
        dummy.rotation.set(0, -ws.a + i * 0.95, 0);
        dummy.scale.set(ws.h * 0.98, ws.h, ws.h * 0.98);
        dummy.updateMatrix();
        willowTrunksRef.current!.setMatrixAt(i, dummy.matrix);
      });
      willowTrunksRef.current.instanceMatrix.needsUpdate = true;
    }
    if (willowCurtainsRef.current) {
      willowCurtainMats.forEach((m, i) => {
        willowCurtainsRef.current!.setMatrixAt(i, m);
        willowCurtainsRef.current!.setColorAt(i, willowCurtainColors[i]);
      });
      willowCurtainsRef.current.instanceMatrix.needsUpdate = true;
      if (willowCurtainsRef.current.instanceColor) willowCurtainsRef.current.instanceColor.needsUpdate = true;
    }
    if (shrubCardsRef.current) {
      shrubCardMats.forEach((m, i) => {
        shrubCardsRef.current!.setMatrixAt(i, m);
        shrubCardsRef.current!.setColorAt(i, shrubCardColors[i]);
      });
      shrubCardsRef.current.instanceMatrix.needsUpdate = true;
      if (shrubCardsRef.current.instanceColor) shrubCardsRef.current.instanceColor.needsUpdate = true;
    }
    // Monet lily pads floating on turquoise pond
    if (lilyPadsRef.current) {
      const cols = [new THREE.Color('#476F4E'), new THREE.Color('#5A845C'), new THREE.Color('#3F6248')];
      for (let i = 0; i < lilyCount; i++) {
        const a = (i * 2.39996) % (Math.PI * 2);
        const r = 10.3 + (i % 7) * 0.42;
        dummy.position.set(Math.cos(a) * r, -0.14, Math.sin(a) * r);
        dummy.rotation.set(0, a + i * 1.1, 0);
        dummy.scale.setScalar(0.75 + (i % 4) * 0.25);
        dummy.updateMatrix();
        lilyPadsRef.current.setMatrixAt(i, dummy.matrix);
        lilyPadsRef.current.setColorAt(i, cols[i % cols.length]);
      }
      lilyPadsRef.current.instanceMatrix.needsUpdate = true;
      if (lilyPadsRef.current.instanceColor) lilyPadsRef.current.instanceColor.needsUpdate = true;
    }
    if (lilyBloomsRef.current) {
      const bCols = [new THREE.Color('#F8E8EE'), new THREE.Color('#F2B8C8'), new THREE.Color('#FFF4D6')];
      for (let i = 0; i < bloomCount; i++) {
        const a = (i * 2.39996 * 1.7) % (Math.PI * 2);
        const r = 10.45 + (i % 5) * 0.55;
        dummy.position.set(Math.cos(a) * r, -0.08, Math.sin(a) * r);
        dummy.rotation.set(0, i * 0.8, 0);
        dummy.scale.setScalar(0.8 + (i % 3) * 0.18);
        dummy.updateMatrix();
        lilyBloomsRef.current.setMatrixAt(i, dummy.matrix);
        lilyBloomsRef.current.setColorAt(i, bCols[i % bCols.length]);
      }
      lilyBloomsRef.current.instanceMatrix.needsUpdate = true;
      if (lilyBloomsRef.current.instanceColor) lilyBloomsRef.current.instanceColor.needsUpdate = true;
    }
  }, [dummy, willowSpecs, willowCurtainMats, willowCurtainColors, shrubCardMats, shrubCardColors]);

  useFrame((state, delta) => {
    if (!isFloorNear(6, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    rippleNormal.offset.x = (t * 0.025) % 1;
    rippleNormal.offset.y = (t * 0.018) % 1;

    if (petalsRef.current) {
      for (let i = 0; i < petalCount; i++) {
        const p = petalSeeds[i];
        p.y -= p.speed * dt;
        if (p.y < 0.1) p.y = 6.2;
        const a = p.a + Math.sin(t * 0.45 + p.phase) * 0.08;
        dummy.position.set(Math.cos(a) * p.r, p.y, Math.sin(a) * p.r);
        dummy.rotation.set(t * 0.65 + p.phase, a, Math.sin(t * 0.9 + p.phase));
        dummy.scale.setScalar(0.88 + (i % 3) * 0.16);
        dummy.updateMatrix();
        petalsRef.current.setMatrixAt(i, dummy.matrix);
      }
      petalsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const bridgeA = 2.44;

  return (
    <CulledFloor floorIdx={6}>
      {/* Single lean Monet Giverny parallax garden horizon (saves full-screen overdraw for >= 55 FPS!) */}
      <ParallaxHorizonBand
        textureUrl="/textures/backdrops/backdrop_7f_giverny.webp"
        floorIdx={6}
        radius={36}
        height={18}
        yOffset={5.8}
        opacity={0.82}
        repeatX={2}
        parallaxY={0.85}
        parallaxRot={0.035}
      />
      {/* Soft mossy Impressionist Giverny garden turf (eliminates stark beige-white foreground corner!) */}
      <mesh position={[0, -0.25, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[8.5, 32, 56]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={SOFT_CURB_NORMAL_SCALE} color="#8BA076" roughness={0.94} />
      </mesh>
      {/* Animated Monet water-lily pond with richer reflective blue-teal tone */}
      <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.4, 14.1, 48]} />
        <meshStandardMaterial
          normalMap={rippleNormal}
          normalScale={pondNormalScale}
          color="#3A6E7A"
          roughness={0.18}
          metalness={0.34}
        />
      </mesh>
      <mesh geometry={planterCurbGeo} position={[0, 0.24, 0]} receiveShadow>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#E4DBCA" roughness={0.92} />
      </mesh>

      {/* Instanced floating lily pads & cream/blush lotus blossoms */}
      <instancedMesh ref={lilyPadsRef} args={[lilyPadGeo, undefined, lilyCount]} frustumCulled={false}>
        <meshStandardMaterial color="#FFFFFF" roughness={0.78} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={lilyBloomsRef} args={[lotusGeo, undefined, bloomCount]} frustumCulled={false}>
        <meshStandardMaterial color="#FFFFFF" roughness={0.56} />
      </instancedMesh>

      {/* Iconic sage-green arched Giverny Japanese wooden footbridge lifted clearly above credenza */}
      <group position={[Math.cos(bridgeA) * 13.4, 1.18, Math.sin(bridgeA) * 13.4]} rotation={[0, -bridgeA + Math.PI * 0.5, 0]}>
        <mesh>
          <torusGeometry args={[4.0, 0.27, 8, 28, Math.PI]} />
          <meshStandardMaterial color="#587D6A" roughness={0.78} />
        </mesh>
        {[-0.68, 0.68].map((rz, ri) => (
          <group key={ri} position={[0, 0, rz]}>
            <mesh position={[0, 0.82, 0]}>
              <torusGeometry args={[4.0, 0.075, 6, 28, Math.PI]} />
              <meshStandardMaterial color="#678F79" roughness={0.72} />
            </mesh>
            {[0.3, 0.7, 1.1, 1.57, 2.04, 2.44, 2.84].map((ba, bi) => (
              <mesh key={bi} position={[Math.cos(ba) * 4.0, Math.sin(ba) * 4.0 + 0.41, 0]}>
                <cylinderGeometry args={[0.044, 0.048, 0.82, 6]} />
                <meshStandardMaterial color="#5A806B" roughness={0.78} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Flanking wrought-iron rose & cascading wisteria pergolas with stone plinths, collars & knee-brackets */}
      {[1.92, 2.26, 2.9, 3.28].map((a, idx) => (
        <group key={`pergola-${idx}`} position={[Math.cos(a) * 14.3, 0.2, Math.sin(a) * 14.3]} rotation={[0, -a + Math.PI * 0.5, 0]}>
          <mesh position={[0, 3.6, 0]}>
            <torusGeometry args={[2.1, 0.075, 8, 28, Math.PI]} />
            <meshStandardMaterial color="#304438" roughness={0.56} metalness={0.58} />
          </mesh>
          {[-2.1, 2.1].map((px) => (
            <group key={`post-${px}`} position={[px, 0, 0]}>
              {/* Moulded stone plinth base grounding pergola post */}
              <mesh position={[0, -0.04, 0]}>
                <boxGeometry args={[0.34, 0.36, 0.34]} />
                <meshStandardMaterial color="#D8CEBC" roughness={0.92} />
              </mesh>
              <mesh position={[0, 0.17, 0]}>
                <boxGeometry args={[0.26, 0.10, 0.26]} />
                <meshStandardMaterial color="#E2D9C8" roughness={0.90} />
              </mesh>
              {/* Wrought-iron post with decorative collar rings & arch springing bracket */}
              <mesh position={[0, 1.88, 0]}>
                <cylinderGeometry args={[0.068, 0.078, 3.44, 10]} />
                <meshStandardMaterial color="#304438" roughness={0.56} metalness={0.58} />
              </mesh>
              <mesh position={[0, 3.35, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                <torusGeometry args={[0.095, 0.018, 6, 14]} />
                <meshStandardMaterial color="#25362C" roughness={0.48} metalness={0.68} />
              </mesh>
              <mesh position={[px < 0 ? 0.22 : -0.22, 3.32, 0]} rotation={[0, 0, px < 0 ? -0.78 : 0.78]}>
                <boxGeometry args={[0.04, 0.56, 0.04]} />
                <meshStandardMaterial color="#2B3E33" roughness={0.52} metalness={0.62} />
              </mesh>
            </group>
          ))}
          {/* Lush cascading Giverny wisteria curtains fully draping the wrought-iron arch (9 clusters!) */}
          {[0.32, 0.64, 0.96, 1.26, 1.57, 1.88, 2.18, 2.5, 2.82].map((ga, gi) => (
            <group
              key={gi}
              position={[Math.cos(ga) * 2.1, 3.6 + Math.sin(ga) * 2.1 - 0.62, 0]}
              rotation={[0, 0, (ga - Math.PI * 0.5) * 0.14]}
            >
              <mesh position={[0, 0, 0.1]}>
                <planeGeometry args={[1.65, 1.72]} />
                <meshBasicMaterial
                  map={wisteriaTex}
                  transparent
                  alphaTest={0.04}
                  opacity={0.96}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[0.05, -0.06, -0.14]} rotation={[0, 0.55, 0]}>
                <planeGeometry args={[1.38, 1.48]} />
                <meshBasicMaterial
                  map={wisteriaTex}
                  color="#E8DAF2"
                  transparent
                  alphaTest={0.04}
                  opacity={0.86}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      <InstancedFormaPavilions transforms={pavTransforms} tintHex="#F2E4CC" hideStele />
      {/* Gnarled willow trunks + arching boughs + airy alpha-leaf weeping willow curtains (ZERO Play-Doh green blobs!) */}
      <instancedMesh ref={willowTrunksRef} args={[willowTrunkGeo, undefined, willowSpecs.length]} frustumCulled={false}>
        <meshStandardMaterial
          map={pbr.oakAlbedo}
          normalMap={pbr.oakNormal}
          normalScale={new THREE.Vector2(0.45, 0.45)}
          color="#6C5846"
          roughness={0.92}
        />
      </instancedMesh>
      <instancedMesh ref={willowCurtainsRef} args={[willowCurtainGeo, undefined, willowCurtainMats.length]} frustumCulled={false}>
        <meshStandardMaterial
          map={willowFrondTex}
          alphaTest={0.28}
          roughness={0.88}
          metalness={0.0}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      {/* Painterly Monet garden shrub clusters lining the travertine planter curb */}
      <instancedMesh ref={shrubCardsRef} args={[shrubCardGeo, undefined, shrubCardMats.length]} frustumCulled={false}>
        <meshStandardMaterial
          map={shrubCardTex}
          alphaTest={0.30}
          roughness={0.90}
          metalness={0.0}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.flowers}
        transforms={flowerTransforms}
        materialOverride={{ roughness: 0.88 }}
      />
      <instancedMesh ref={petalsRef} args={[petalGeo, undefined, petalCount]} frustumCulled={false}>
        <meshBasicMaterial map={petalTex} color="#FBE2EA" transparent opacity={0.84} side={THREE.DoubleSide} depthWrite={false} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 8F · 雨果 · 暴风海岬 (Masonry Eddystone lighthouse, soft Fresnel beam, stormy wave swell, surf foam lace, rain streaks, keeper's cottage & moon halo) */
export const Floor08HugoStorm: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const lhMasonryTex = useMemo(() => createLighthouseMasonryTex(), []);
  const foamTex = useMemo(() => createSeaFoamRingTexture(), []);
  const glareTex = useMemo(() => createGlareNodeTexture(), []);
  const moonHaloTex = useMemo(() => createSoftGlowTexture('#F0F6FF', '#7DA4D6'), []);
  const moonBeamMat = useMemo(() => createVolumetricBeamMaterial('#B8D0F0', 0.085, 2.6), []);
  const lightSweepMat = useMemo(() => createSoftLighthouseBeamMaterial('#FFE6A8', 0.28), []);
  const oceanMat = useMemo(() => createStormOceanMaterial(), []);
  const cloudMat = useMemo(() => buildFeatheredMistBandMaterial('#1E2C3E', 0.62), []);

  const sweepRef = useRef<THREE.Group>(null);
  const rainRef = useRef<THREE.InstancedMesh>(null);
  const glareRef = useRef<THREE.Mesh>(null);
  const moonHaloRef = useRef<THREE.Mesh>(null);
  const surfRingRef = useRef<THREE.Mesh>(null);
  const rainCount = 42;

  const { towerGeo, stripeGeo, rainGeo, oceanGeo } = useMemo(() => {
    // Graceful curved hyperbolic masonry profile (Cordouan / Eddystone lighthouse)
    const tPts: THREE.Vector2[] = [];
    const sPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
      const v = i / 12;
      const r = 2.45 * Math.pow(1 - v * 0.42, 1.35) + 0.15;
      const y = v * 7.6;
      tPts.push(new THREE.Vector2(r, y));
      if (v >= 0.42 && v <= 0.7) {
        sPts.push(new THREE.Vector2(r + 0.045, y));
      }
    }
    return {
      towerGeo: new THREE.LatheGeometry(tPts, 20),
      stripeGeo: new THREE.LatheGeometry(sPts, 20),
      rainGeo: new THREE.CylinderGeometry(0.006, 0.006, 0.85, 3),
      // Lean 22x22 storm swell grid (same wave drama, higher FPS!)
      oceanGeo: new THREE.PlaneGeometry(148, 148, 22, 22),
    };
  }, []);

  useDispose([moonBeamMat, lightSweepMat, oceanMat, cloudMat, lhMasonryTex, towerGeo, stripeGeo, rainGeo, oceanGeo]);

  const rainSeeds = useMemo(
    () =>
      Array.from({ length: rainCount }, (_, i) => ({
        x: ((i * 37.3) % 44) - 22,
        y: (i * 0.73) % 16,
        z: ((i * 53.7) % 44) - 22,
        speed: 14 + (i % 6) * 2.1,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (!isFloorNear(7, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    oceanMat.uniforms.uTime.value = t;
    cloudMat.uniforms.uTime.value = t * 1.1;

    if (sweepRef.current) {
      sweepRef.current.rotation.y += dt * 0.36;
    }
    if (glareRef.current) {
      glareRef.current.lookAt(state.camera.position);
    }
    if (moonHaloRef.current) {
      moonHaloRef.current.lookAt(state.camera.position);
    }
    if (surfRingRef.current) {
      const pulse = 1.0 + Math.sin(t * 1.55) * 0.06;
      surfRingRef.current.scale.set(pulse, pulse, 1);
      surfRingRef.current.rotation.z = t * 0.06;
    }
    if (rainRef.current) {
      for (let i = 0; i < rainCount; i++) {
        const r = rainSeeds[i];
        r.y -= r.speed * dt;
        if (r.y < -1.5) r.y = 14.5;
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0.14, 0, -0.22);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rainRef.current.setMatrixAt(i, dummy.matrix);
      }
      rainRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  // Distant sculpted basalt sea stacks kept well clear of BOTH the 2.64 rad Fresnel beam sweep and 3.55 rad stair stringer
  const { stacks, stackRocks1, stackRocks4 } = useMemo(() => {
    const list = [0.45, 1.38, 1.98, 4.18, 4.86, 5.58].map((a, i) => ({
      x: Math.cos(a) * (24.0 + (i % 3) * 4.2),
      z: Math.sin(a) * (24.0 + (i % 3) * 4.2),
      r: 1.95 + (i % 3) * 0.65,
      h: 6.2 + (i % 3) * 1.4,
      rot: i * 0.65,
    }));
    const r1: NatureInstanceTransform[] = [];
    const r4: NatureInstanceTransform[] = [];
    list.forEach((s, i) => {
      const tf: NatureInstanceTransform = {
        position: [s.x, -2.05, s.z],
        height: s.h,
        scaleXZ: 0.72 + (i % 2) * 0.16,
        rotationY: s.rot,
      };
      if (i % 2 === 0) r1.push(tf);
      else r4.push(tf);
    });
    return { stacks: list, stackRocks1: r1, stackRocks4: r4 };
  }, []);

  const lhA = 2.64;
  const lhX = Math.cos(lhA) * 21.5;
  const lhZ = Math.sin(lhA) * 21.5;

  return (
    <CulledFloor floorIdx={7}>
      {/* Animated stormy ocean swell */}
      <mesh geometry={oceanGeo} position={[0, -1.65, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <primitive object={oceanMat} attach="material" />
      </mesh>
      {/* Drifting storm cloud horizon veil */}
      <mesh position={[0, 7.2, 0]}>
        <cylinderGeometry args={[36, 36, 11.5, 28, 1, true]} />
        <primitive object={cloudMat} attach="material" />
      </mesh>

      {/* Hero Masonry Normandy Coastal Lighthouse framed dead-center at 2.64 rad */}
      <group position={[lhX, -1.25, lhZ]}>
        {/* Stratified rocky headland crag + pulsing dual-layer breaking surf foam lace */}
        <mesh position={[0, 1.25, 0]}>
          <cylinderGeometry args={[3.5, 5.1, 3.4, 12]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} normalScale={STONE_NORMAL_SCALE} color="#343D48" roughness={0.94} />
        </mesh>
        <mesh position={[0, -0.22, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[14.5, 14.5]} />
          <meshBasicMaterial map={foamTex} color="#DCEAF8" transparent opacity={0.56} depthWrite={false} />
        </mesh>
        <mesh ref={surfRingRef} position={[0, -0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[11.2, 11.2]} />
          <meshBasicMaterial map={foamTex} color="#F2F8FF" transparent opacity={0.62} depthWrite={false} />
        </mesh>

        {/* Weathered granite masonry shaft + aged crimson storm band */}
        <mesh geometry={towerGeo} position={[0, 2.2, 0]}>
          <meshStandardMaterial map={lhMasonryTex} normalMap={pbr.plasterNormal} color="#DDD6C6" roughness={0.94} />
        </mesh>
        <mesh geometry={stripeGeo} position={[0, 2.2, 0]}>
          <meshStandardMaterial map={lhMasonryTex} color="#8E2A2A" roughness={0.86} />
        </mesh>

        {/* Corbeled gallery cornice + wrought-iron railing */}
        <mesh position={[0, 9.85, 0]}>
          <cylinderGeometry args={[2.05, 1.52, 0.45, 22]} />
          <meshStandardMaterial color="#252A30" metalness={0.68} roughness={0.44} />
        </mesh>
        <mesh position={[0, 10.42, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[1.92, 0.05, 6, 24]} />
          <meshStandardMaterial color="#1E2228" metalness={0.78} roughness={0.42} />
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((ri) => {
          const ra = (ri / 8) * Math.PI * 2;
          return (
            <mesh key={ri} position={[Math.cos(ra) * 1.92, 10.22, Math.sin(ra) * 1.92]}>
              <cylinderGeometry args={[0.032, 0.032, 0.48, 5]} />
              <meshStandardMaterial color="#1E2228" metalness={0.75} roughness={0.44} />
            </mesh>
          );
        })}

        {/* Glazed Fresnel lantern room + iron mullions + soft bright core flare */}
        <mesh position={[0, 10.72, 0]}>
          <cylinderGeometry args={[1.1, 1.1, 1.45, 16]} />
          <meshStandardMaterial color="#FFF3C8" emissive="#FFD178" emissiveIntensity={1.65} roughness={0.14} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((mi) => {
          const ma = (mi / 6) * Math.PI * 2;
          return (
            <mesh key={mi} position={[Math.cos(ma) * 1.13, 10.72, Math.sin(ma) * 1.13]}>
              <boxGeometry args={[0.08, 1.5, 0.08]} />
              <meshStandardMaterial color="#1E2228" metalness={0.78} roughness={0.38} />
            </mesh>
          );
        })}
        <mesh ref={glareRef} position={[0, 10.72, 0]}>
          <planeGeometry args={[5.2, 5.2]} />
          <meshBasicMaterial map={glareTex} color="#FFE9B4" transparent opacity={0.68} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>

        {/* Patinated copper cupola & lightning finial */}
        <mesh position={[0, 11.88, 0]}>
          <coneGeometry args={[1.42, 1.25, 16]} />
          <meshStandardMaterial color="#2C3E3B" metalness={0.62} roughness={0.45} />
        </mesh>
        <mesh position={[0, 12.8, 0]}>
          <cylinderGeometry args={[0.025, 0.04, 0.9, 6]} />
          <meshStandardMaterial color="#3A4046" metalness={0.8} roughness={0.35} />
        </mesh>

        {/* Smooth soft-edged volumetric rotating Fresnel light sweep (leaner 10 segs) */}
        <group ref={sweepRef} position={[0, 10.72, 0]}>
          <mesh position={[10.5, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.55, 3.8, 21, 10, 1, true]} />
            <primitive object={lightSweepMat} attach="material" />
          </mesh>
          <mesh position={[-10.5, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]}>
            <cylinderGeometry args={[0.55, 3.8, 21, 10, 1, true]} />
            <primitive object={lightSweepMat} attach="material" />
          </mesh>
        </group>
      </group>

      {/* Stone keeper's cottage on coastal basalt crag at world 2.36 rad, r=18.2m (facing camera inside hero vista) */}
      <group
        position={[Math.cos(2.36) * 18.2, 4.95, Math.sin(2.36) * 18.2]}
        rotation={[0, -2.36 - Math.PI * 0.5, 0]}
      >
        {/* Tall stratified slate basalt crag grounding cottage cleanly into storm sea */}
        <mesh position={[0, -3.7, 0]}>
          <cylinderGeometry args={[2.1, 3.55, 6.4, 10]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} normalScale={STONE_NORMAL_SCALE} color="#586472" roughness={0.95} />
        </mesh>
        <mesh position={[0, -6.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[11.0, 11.0]} />
          <meshBasicMaterial map={foamTex} color="#DCEAF8" transparent opacity={0.44} depthWrite={false} />
        </mesh>
        <mesh>
          <boxGeometry args={[2.4, 1.55, 1.85]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#767F8B" roughness={0.92} />
        </mesh>
        {/* Pitched slate roof with overhanging gable eaves */}
        <mesh position={[0, 1.18, 0]} rotation={[0, Math.PI * 0.25, 0]}>
          <coneGeometry args={[1.95, 1.15, 4]} />
          <meshStandardMaterial color="#27303A" roughness={0.88} />
        </mesh>
        {/* Stone chimney stack (removed circular smoke bokeh dots that overlapped the left beam!) */}
        <mesh position={[-0.7, 1.58, -0.25]}>
          <boxGeometry args={[0.38, 0.85, 0.38]} />
          <meshStandardMaterial color="#525B68" roughness={0.94} />
        </mesh>
        {/* Warm lit gable dormer window facing Pilgrim */}
        <group position={[0.28, 1.04, 0.62]}>
          <mesh>
            <boxGeometry args={[0.6, 0.52, 0.58]} />
            <meshStandardMaterial color="#626B78" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.36, 0]} rotation={[0, Math.PI * 0.25, 0]}>
            <coneGeometry args={[0.52, 0.35, 4]} />
            <meshStandardMaterial color="#242C36" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.0, 0.3]}>
            <planeGeometry args={[0.34, 0.36]} />
            <meshStandardMaterial color="#FFE8AE" emissive="#FFA842" emissiveIntensity={1.8} />
          </mesh>
        </group>
        {/* Lower cottage glowing window & timber door */}
        <mesh position={[0.52, 0.08, 0.94]}>
          <planeGeometry args={[0.44, 0.5]} />
          <meshStandardMaterial color="#FFE4A4" emissive="#FFA842" emissiveIntensity={1.65} />
        </mesh>
        <mesh position={[-0.5, -0.22, 0.94]}>
          <planeGeometry args={[0.36, 0.62]} />
          <meshStandardMaterial color="#3A281E" roughness={0.92} />
        </mesh>
      </group>

      {/* Sculpted wet basalt coastal sea stacks ringed by pulsing surf foam */}
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rock1}
        transforms={stackRocks1}
        materialOverride={{ tintAll: '#2F3946', roughness: 0.88 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rock4}
        transforms={stackRocks4}
        materialOverride={{ tintAll: '#2F3946', roughness: 0.88 }}
      />
      {stacks.map((s, i) => (
        <mesh key={i} position={[s.x, -1.53, s.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[s.r * 3.6, s.r * 3.6]} />
          <meshBasicMaterial map={foamTex} color="#CBDCEB" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      ))}

      {/* Fine wind-driven diagonal storm rain streaks (subtle opacity, no thick white laser wire!) */}
      <instancedMesh ref={rainRef} args={[rainGeo, undefined, rainCount]} frustumCulled={false}>
        <meshBasicMaterial color="#B8D2E8" transparent opacity={0.18} depthWrite={false} />
      </instancedMesh>

      {/* Soft backlit storm moon + halo glow (dropped redundant full-screen moonBeamMat cylinder to boost FPS >= 55!) */}
      <group position={[-18, 22, 24]}>
        <mesh>
          <sphereGeometry args={[3.1, 22, 18]} />
          <meshBasicMaterial color="#EBF3FD" fog={false} />
        </mesh>
        <mesh ref={moonHaloRef} position={[0, 0, -0.5]}>
          <planeGeometry args={[18, 18]} />
          <meshBasicMaterial map={moonHaloTex} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </CulledFloor>
  );
};
